/**
 * The `ask` action: a button that hands the agent what the person is looking at.
 *
 * **Structured, not typed into the composer.** Claude's visuals send a click as machine-written text
 * posted as the user's message, and people have asked for that to stop (SPEC §5.2, research §2). Here
 * a click sends the button's words as the visible message and an **event** beside it — which surface,
 * which button, and only the values the spec named in `include`. The transcript draws the event as a
 * chip; the server, never the browser, writes the text the model reads (`askEventForModel`), so what
 * the model is told about a click cannot be forged into instructions by editing the request.
 *
 * Nothing here calls a tool or writes anywhere. A write the person wants is something they *ask* for,
 * and the agent proposes it through the platform's existing confirmation (DECISIONS 2026-11-14).
 */

import { z } from 'zod';

import type { ActionSpec } from './catalog';
import type { Scalar, Value } from './expr/ast';
import { formatValue } from './format';
import type { SurfaceDefinition } from './parse-pure';
import { renderTemplate } from './template';

const scalar = z.union([z.number().finite(), z.string().max(2000), z.boolean()]);

export const askEventSchema = z.object({
  surfaceId: z.string().regex(/^[a-z][a-z0-9-]{0,47}$/),
  surfaceTitle: z.string().max(200).optional(),
  sourceId: z.string().max(48),
  action: z.string().min(1).max(200),
  revision: z.number().int().min(1).max(1000).optional(),
  values: z.record(
    z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/),
    z.union([scalar, z.array(scalar).max(200)]),
  ),
});

export type AskEvent = z.infer<typeof askEventSchema>;

/** The serialized event's ceiling. Generous for 40 values; small enough to never crowd a turn. */
export const ASK_EVENT_MAX_BYTES = 8 * 1024;

/** The values a button sends: the keys it `include`s, or every state and derived value for `"all"`. */
export function includedValues(
  action: Pick<ActionSpec, 'include'>,
  values: Record<string, Value>,
): Record<string, Value> {
  if (!action.include) return {};
  const keys = action.include === 'all' ? Object.keys(values) : action.include;
  const picked: Record<string, Value> = {};
  for (const key of keys) {
    const value = values[key];
    if (value === undefined) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) continue;
    picked[key] = Array.isArray(value) ? (value.slice(0, 200) as Scalar[]) : value;
  }
  return picked;
}

export function buildAskEvent(input: {
  def: Pick<SurfaceDefinition, 'id' | 'title'>;
  sourceId: string;
  action: Pick<ActionSpec, 'label' | 'include'>;
  values: Record<string, Value>;
  revision?: number;
}): AskEvent {
  return {
    surfaceId: input.def.id,
    surfaceTitle: input.def.title,
    sourceId: input.sourceId,
    action: input.action.label,
    revision: input.revision,
    values: includedValues(input.action, input.values),
  };
}

/** The visible message for an `ask`: its `prompt` (templated) or the button's label. */
export function askMessage(
  action: Pick<ActionSpec, 'label' | 'prompt'>,
  lookup: (name: string) => Value | undefined,
): string {
  return action.prompt ? renderTemplate(action.prompt, lookup) : action.label;
}

/** A validated event, or why it is not one — for the route that receives it. */
export function parseAskEvent(raw: unknown): { event: AskEvent } | { error: string } {
  if (raw === undefined || raw === null) return { error: 'missing' };
  const size = JSON.stringify(raw).length;
  if (size > ASK_EVENT_MAX_BYTES) return { error: `larger than ${ASK_EVENT_MAX_BYTES} bytes` };
  const parsed = askEventSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'invalid' };
  return { event: parsed.data };
}

/**
 * What the model reads about a click, written by the server from a validated event.
 *
 * Plain prose and a value list — models read it reliably, and nothing in it looks like an instruction
 * channel: labels are quoted and truncated, values are formatted, nothing is concatenated raw.
 */
export function askEventForModel(event: AskEvent): string {
  const quote = (text: string) => `"${text.replace(/["\n\r]/g, ' ').slice(0, 120)}"`;
  const where = event.surfaceTitle
    ? `${quote(event.surfaceTitle)} (${event.surfaceId})`
    : event.surfaceId;
  const lines = [`[Interactive answer] The person pressed ${quote(event.action)} in ${where}.`];
  const entries = Object.entries(event.values);
  if (entries.length) {
    lines.push('Current values:');
    for (const [key, value] of entries) {
      const shown = Array.isArray(value)
        ? `[${value
            .slice(0, 20)
            .map((v) => formatValue(v))
            .join(', ')}${value.length > 20 ? ', …' : ''}]`
        : typeof value === 'string'
          ? quote(value)
          : formatValue(value);
      lines.push(`- ${key}: ${shown}`);
    }
  }
  return lines.join('\n');
}

/** The text a `copy` button puts on the clipboard. */
export function copyText(
  action: Pick<ActionSpec, 'text' | 'label'>,
  lookup: (name: string) => Value | undefined,
): string {
  return renderTemplate(action.text ?? action.label, lookup);
}
