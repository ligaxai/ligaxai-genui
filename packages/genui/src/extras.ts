/**
 * The extra catalogue: built-in components an app opts into per run, at no cost to the always-on
 * guidance (REQ-2026-12-17 R3).
 *
 * **Why a second catalogue and not more LigaX entries.** Every turn pays for the LigaX catalogue's
 * signatures, and that text is held to a budget (`catalog-prompt.test.ts`). These components matter
 * to some apps a great deal — an approval inbox, a schedule board — and to most chats not at all. So
 * they are drawn, validated and mapped to A2UI exactly like the LigaX types, but a model only learns
 * the ones its host names for that run (`extrasFor`), as part of the host's own catalogue. A
 * technician's screen that never shows a schedule never pays for `gantt`.
 *
 * **Why the host's catalogue carries them.** A platform that builds the guidance from its own copy of
 * this library (LigaX's public API does) learns new types only when it upgrades; an app's inline
 * catalogue reaches the model today. Each entry therefore spells its props out in `propRules`, the
 * one-line rules an inline catalogue keeps, so a model can write them from the inline text alone.
 */

import { z } from 'zod';

import { catalogSchemas, createCatalog, type Catalog, type CatalogEntry } from './catalog';

const { label, text, num, fmt, tone, stateKey } = catalogSchemas;

/** A time on a schedule: an ISO date-time, or a number of hours (from the chart's `start` if it has one). */
const when = z.union([z.string().max(40), z.number()]);
const https = z
  .string()
  .max(2000)
  .regex(/^https:\/\//i, 'images must be https');

export const APPROVAL_STATUSES = ['pending', 'approved', 'returned'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

const approvalProps = z.object({
  title: label,
  /** The host's id for this approval (an approval record, or an agent interrupt). Sent back on a decision. */
  ref: z.string().max(80).optional(),
  amount: num.optional(),
  fmt: fmt.optional(),
  /** Who must decide, in words ("Plant manager"). */
  approver: label.optional(),
  summary: text.optional(),
  /** The evidence, short: label and value pairs; detail stays behind "Evidence". */
  evidence: z
    .array(z.object({ label, value: z.union([z.string().max(400), z.number()]) }))
    .max(8)
    .optional(),
  status: z.enum(APPROVAL_STATUSES).optional(),
  /** Who decided and when, once decided. */
  by: label.optional(),
  at: label.optional(),
  reason: text.optional(),
  /** `false`: shown to someone who may not decide (read-only, with the approver named). */
  canAct: z.boolean().optional(),
});

const ganttBar = z.object({
  start: when,
  end: when,
  label: label.optional(),
  tone: tone.optional(),
  /** Drawn with the at-risk style (striped, with the words "At risk"). */
  risk: z.boolean().optional(),
  /** In a compare view: the plan before the change, drawn as an outline. */
  before: z.boolean().optional(),
});

const ganttProps = z.object({
  title: label.optional(),
  rows: z
    .array(z.object({ label, bars: z.array(ganttBar).max(12) }))
    .min(1)
    .max(30),
  start: when.optional(),
  end: when.optional(),
  /** Milestones down the chart (a customer call-off, a planned stop). */
  marks: z
    .array(z.object({ at: when, label, tone: tone.optional() }))
    .max(12)
    .optional(),
  /** Show `before` bars beside the new plan, with a Before / After legend. */
  compare: z.boolean().optional(),
});

const heatmapProps = z.object({
  title: label.optional(),
  x: z
    .array(z.union([z.string().max(40), z.number()]))
    .min(1)
    .max(40),
  y: z
    .array(z.union([z.string().max(60), z.number()]))
    .min(1)
    .max(40),
  /** One row per `y`, one number per `x`; `null` for no data. */
  values: z.array(z.array(z.union([z.number(), z.null()])).max(40)).max(40),
  fmt: fmt.optional(),
  /** The hue of the scale; the darker the cell, the higher the value. */
  tone: tone.optional(),
  max: z.number().optional(),
});

export const FISHBONE_WEIGHTS = ['likely', 'possible', 'ruled-out'] as const;

const fishboneProps = z.object({
  /** The problem at the head of the fish. */
  effect: label,
  categories: z
    .array(
      z.object({
        name: label,
        causes: z
          .array(
            z.object({
              text: label,
              weight: z.enum(FISHBONE_WEIGHTS).optional(),
              /** A short evidence reference the host can open ("Trend PR-1 vib"). */
              ev: z.string().max(120).optional(),
            }),
          )
          .max(8),
      }),
    )
    .min(1)
    .max(8),
});

const avatarProps = z.object({
  name: label,
  sub: label.optional(),
  src: https.optional(),
  badges: z.array(label).max(4).optional(),
  tone: tone.optional(),
  size: z.enum(['sm', 'md', 'lg']).optional(),
});

const photoProps = z.object({
  src: https,
  alt: label,
  caption: label.optional(),
  ratio: z.enum(['1:1', '4:3', '16:9', '3:4']).optional(),
});

/** Re-exported for hosts building their own entries in the same dialect. */
export const extraSchemas = {
  approval: approvalProps,
  gantt: ganttProps,
  heatmap: heatmapProps,
  fishbone: fishboneProps,
  avatar: avatarProps,
  photo: photoProps,
  when,
  stateKey,
} as const;

const entries: CatalogEntry[] = [
  {
    type: 'approval',
    category: 'action',
    summary:
      'A decision waiting for a named approver: what, how much, the evidence, and Approve / Return with a reason. The app records the decision; the card only asks for it.',
    sig: 'title ref? amount? fmt? approver? summary? evidence?:[{label,value}] status?:pending|approved|returned by? at? reason? canAct?',
    props: approvalProps,
    propRules: {
      title: 'the decision in a few words ("Approve Saturday repair")',
      ref: "the app's id for this approval, from the data you read; leave out if none",
      amount: 'number, the money at stake',
      approver: 'the role that must decide',
      evidence: 'list of {label, value}, at most 8',
      status: 'one of: pending, approved, returned',
    },
    aliases: ['approval-card', 'decision'],
  },
  {
    type: 'gantt',
    category: 'data',
    summary:
      'A schedule board: rows (lines, cells, people) against time, with bars, milestones and an at-risk style; compare shows the plan before and after a change.',
    sig: 'rows:[{label,bars:[{start,end,label?,tone?,risk?,before?}]}] title? start? end? marks?:[{at,label,tone?}] compare?',
    props: ganttProps,
    propRules: {
      rows: 'list of {label, bars: [{start, end, label?, tone?, risk?, before?}]}; start/end are ISO date-times or hours',
      marks: 'milestones: list of {at, label, tone?}',
      compare: 'true to show bars marked before:true as the old plan',
    },
    aliases: ['schedule', 'schedule-board', 'timeline-gantt'],
  },
  {
    type: 'heatmap',
    category: 'data',
    summary: 'A grid of values coloured by size: assets by week, people by shift.',
    sig: 'x:[label] y:[label] values:[[number|null]] title? fmt? tone? max?',
    props: heatmapProps,
    propRules: {
      x: 'column labels, at most 40',
      y: 'row labels, at most 40',
      values: 'one list per row of y, one number per column of x; null for no data',
    },
  },
  {
    type: 'fishbone',
    category: 'data',
    summary:
      'A cause-and-effect (Ishikawa) diagram: the problem, cause categories and their causes, each marked likely / possible / ruled out, with a link to its evidence.',
    sig: 'effect categories:[{name,causes:[{text,weight?:likely|possible|ruled-out,ev?}]}]',
    props: fishboneProps,
    propRules: {
      effect: 'the problem, a few words',
      categories:
        'list of {name, causes: [{text, weight?: likely|possible|ruled-out, ev?: short evidence reference}]}, at most 8',
    },
    aliases: ['ishikawa', 'cause-effect'],
  },
  {
    type: 'avatar',
    category: 'content',
    summary:
      'A person: name, role, certificates as badges, and a photo from an allowed host (initials otherwise).',
    sig: 'name sub? src? badges?:[label] tone? size?',
    props: avatarProps,
    propRules: {
      sub: 'role or shift',
      src: 'https photo; shown only from hosts the app allows',
      badges: 'up to 4 short labels',
    },
    aliases: ['person', 'profile'],
  },
  {
    type: 'photo',
    category: 'content',
    summary:
      'A picture with a caption (a part at its bin, a nameplate). Shown only from hosts the app allows.',
    sig: 'src alt caption? ratio?',
    props: photoProps,
    propRules: { src: 'https address', alt: 'what the picture shows' },
    aliases: ['picture'],
  },
];

export const EXTRA_CATALOG_ID = 'ligax.ai:genui/extra/v1';

/** The extra components: drawn and validated like LigaX's, taught to a model only when a host opts in. */
export const EXTRA_CATALOG: Catalog = createCatalog(EXTRA_CATALOG_ID, entries, { title: 'Extra' });

export type ExtraType = 'approval' | 'gantt' | 'heatmap' | 'fishbone' | 'avatar' | 'photo';

/**
 * The extra entries a host wants a model to learn this run, ready to add to its own catalogue
 * (`defineCatalog({ … extends })` or `combineCatalogs`). Unknown names throw: a typo should fail at
 * start-up, not leave a model without the component.
 */
export function extrasFor(types: readonly ExtraType[]): CatalogEntry[] {
  return types.map((type) => {
    const entry = EXTRA_CATALOG.get(type);
    if (!entry) throw new Error(`extrasFor: no extra component "${type}"`);
    return entry;
  });
}

/**
 * An agent's approval request (LigaX `interrupt.raised`, or any host's equivalent) as `approval` props.
 * The host shows it with the same card as its own approvals and answers the interrupt from its server
 * when the person decides — the card never writes anything itself.
 */
export function approvalFromInterrupt(payload: {
  interrupt_id?: unknown;
  prompt?: unknown;
  preview?: unknown;
  tool_call?: { tool_name?: unknown } | null;
}): z.infer<typeof approvalProps> {
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
  const tool = str(payload.tool_call?.tool_name, 120);
  const preview =
    typeof payload.preview === 'string'
      ? payload.preview
      : payload.preview && typeof payload.preview === 'object'
        ? JSON.stringify(payload.preview)
        : undefined;
  return {
    title: str(payload.prompt, 200) ?? (tool ? `Allow ${tool}?` : 'Allow this step?'),
    ...(str(payload.interrupt_id, 80) ? { ref: str(payload.interrupt_id, 80) } : {}),
    ...(preview ? { summary: preview.slice(0, 4000) } : {}),
    ...(tool ? { evidence: [{ label: 'Step', value: tool }] } : {}),
    status: 'pending',
  };
}
