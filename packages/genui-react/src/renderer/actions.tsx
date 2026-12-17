'use client';

import * as React from 'react';
import { Check, Copy, ExternalLink, MessageSquareReply, Play, RotateCcw, Undo2 } from '../ui/icons';

import { Button } from '../ui/button';
import {
  askMessage,
  buildAskEvent,
  copyText,
  type ActionSpec,
  type ComponentNode,
  type Value,
} from '@ligaxai/genui';
import { cn } from '../ui/utils';
import { linkAllowed } from '../security';

import { useResolvers, useSurface } from './context';

const ICONS: Partial<Record<ActionSpec['do'], React.ComponentType<{ className?: string }>>> = {
  ask: MessageSquareReply,
  copy: Copy,
  reset: RotateCcw,
  undo: Undo2,
  run: Play,
  link: ExternalLink,
};

/** The host a link goes to, decoded (punycode shown as written) — what the person is agreeing to open. */
function linkHost(href: string): string | null {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' ? url.hostname : null;
  } catch {
    return null;
  }
}

export function ActionButton({
  action,
  sourceId,
  size = 'sm',
  row,
}: {
  action: ActionSpec;
  sourceId: string;
  /** `default` for a page's opening actions; everywhere else a surface's buttons stay small. */
  size?: 'sm' | 'default';
  /**
   * A table row's values and its name, for a button on that row: an `ask` sends them with the
   * question and names the row in the message, so the agent knows which row was meant.
   */
  row?: { values: Record<string, Value>; label: string };
}) {
  const surface = useSurface();
  const { def, values, dispatch, host, runtime } = surface;
  const { lookup, value, text } = useResolvers();
  const [confirming, setConfirming] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const label = text(action.label);
  let disabledReason: string | undefined;
  if (action.do === 'ask' && !host.onAsk) disabledReason = 'Available in a chat';
  if (action.do === 'ask' && host.busy) disabledReason = 'Waiting for the current answer';
  if (action.do === 'undo' && !runtime.history.length) disabledReason = 'Nothing to undo';
  if (action.do === 'expand' && !surface.expand) disabledReason = 'Already open';
  if (action.do === 'run' && action.target && !def.components[action.target])
    disabledReason = 'Nothing to run';
  if (action.do === 'link' && (!action.href || !linkHost(action.href)))
    disabledReason = 'Only secure (https) links open';
  else if (action.do === 'link' && !linkAllowed(action.href, host.allowedLinkHosts))
    disabledReason = 'This app does not open links to that site';
  if (action.do === 'goto' && (!action.target || !def.components[action.target]))
    disabledReason = 'Nothing to show';
  if (surface.streaming && (action.do === 'ask' || action.do === 'run'))
    disabledReason = 'Still being written';

  const perform = () => {
    switch (action.do) {
      case 'ask': {
        const event = buildAskEvent({ def, sourceId, action, values });
        if (row) {
          host.onAsk?.(
            { ...event, values: { ...event.values, ...row.values } },
            `${askMessage(action, lookup)} (${row.label})`,
          );
          return;
        }
        host.onAsk?.(event, askMessage(action, lookup));
        return;
      }
      case 'set': {
        const changes: Record<string, Value> = {};
        for (const [key, raw] of Object.entries(action.set ?? {})) {
          const resolved = value(raw);
          if (resolved !== undefined) changes[key] = resolved;
        }
        dispatch({ type: 'setMany', values: changes });
        return;
      }
      case 'reset':
        dispatch({ type: 'reset' });
        return;
      case 'undo':
        dispatch({ type: 'undo' });
        return;
      case 'run': {
        const target =
          action.target ??
          def.order.find((id) => ['steps', 'flow'].includes(def.components[id].type)) ??
          '';
        const kind = def.components[target]?.type;
        if (kind === 'flow' || kind === 'steps') {
          // Simulators and step lists play from their own clock (`flow.tsx`): start it from the beginning.
          dispatch({ type: 'ui', key: `${kind}:${target}:t`, value: 0 });
          dispatch({ type: 'ui', key: `${kind}:${target}:t0`, value: Date.now() });
        }
        return;
      }
      case 'copy':
        void navigator.clipboard?.writeText(copyText(action, lookup)).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
        return;
      case 'expand':
        surface.expand?.();
        return;
      case 'goto': {
        // A tab of a `tabs` (REQ-2026-11-25-D, D2.3): the tabs read their open tab from `ui`, so
        // this switches it; then the target scrolls into view.
        const target = action.target!;
        const kind = def.components[target]?.type;
        if (kind === 'tabs' && action.tab !== undefined)
          dispatch({ type: 'ui', key: `tabs:${target}`, value: action.tab });
        // The business page (2026-11-25): a folded part opens, and a step's example opens at the
        // step asked for. The example is asked for by a counter, not a flag, so a saved `ui` never
        // reopens it on the next visit (`StepCardsNode`).
        if (kind === 'collapsible')
          dispatch({ type: 'ui', key: `collapsible:${target}`, value: true });
        if (kind === 'stepcards') {
          dispatch({ type: 'ui', key: `stepcards:${target}:at`, value: action.tab ?? 0 });
          dispatch({
            type: 'ui',
            key: `stepcards:${target}:go`,
            value: Number(runtime.ui[`stepcards:${target}:go`] ?? 0) + 1,
          });
        }
        scrollToNode(target);
        return;
      }
      case 'link':
        // Checked again here, not only on the button: the disabled state is a courtesy, this is the rule.
        if (action.href && linkAllowed(action.href, host.allowedLinkHosts))
          window.open(action.href, '_blank', 'noopener,noreferrer');
        return;
    }
  };

  // Links and buttons that say `confirm` ask once, inline, before acting.
  const needsConfirm = action.do === 'link' || Boolean(action.confirm);
  if (confirming) {
    const prompt =
      action.do === 'link'
        ? `Open ${linkHost(action.href ?? '') ?? 'this link'}?`
        : text(action.confirm ?? 'Continue?');
    return (
      <div
        role="group"
        aria-label={prompt}
        className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-1.5"
      >
        <span className="text-body-sm text-foreground">{prompt}</span>
        <Button
          size="sm"
          onClick={() => {
            setConfirming(false);
            perform();
          }}
        >
          {action.do === 'link' ? 'Open' : 'Confirm'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  const Icon = copied ? Check : ICONS[action.do];
  const variant =
    action.tone === 'danger'
      ? 'destructive'
      : action.variant === 'primary'
        ? 'default'
        : action.variant === 'ghost'
          ? 'ghost'
          : 'outline';
  return (
    <Button
      size={size}
      variant={variant}
      disabled={Boolean(disabledReason)}
      title={disabledReason}
      aria-description={disabledReason}
      onClick={() => (needsConfirm ? setConfirming(true) : perform())}
      className="pointer-coarse:h-11"
    >
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {copied ? 'Copied' : label}
    </Button>
  );
}

/**
 * Scrolls a surface node into view by its `data-genui-node` mark, after the frame a tab switch
 * renders in. Smooth unless the person asked for less motion.
 */
function scrollToNode(id: string) {
  if (typeof document === 'undefined') return;
  window.requestAnimationFrame(() => {
    const el = document.querySelector(`[data-genui-node="${CSS.escape(id)}"]`);
    const reduce =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.motion === 'reduce';
    el?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  });
}

export function ActionsNode({
  node,
}: {
  node: ComponentNode & {
    props: { items: ActionSpec[]; align?: 'start' | 'end' };
  };
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-2',
        node.props.align === 'end' && 'justify-end',
      )}
    >
      {node.props.items.map((action, i) => (
        <ActionButton key={i} action={action} sourceId={node.id} />
      ))}
    </div>
  );
}
