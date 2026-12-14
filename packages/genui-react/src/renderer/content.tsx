'use client';

import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AlertTriangle, CheckCircle2, Info, OctagonX } from '../ui/icons';

import { formatValue, inlineEmphasis, type ComponentNode, type Value } from '@ligaxai/genui';
import { cn } from '../ui/utils';
import { linkAllowed } from '../security';

import { TONE_BAR, TONE_SOFT, TONE_TEXT, useResolvers, useSurface, type Tone } from './context';

type P<T> = { node: ComponentNode & { props: T } };

/**
 * The fallback markdown: no images, no raw HTML, links only over https (and to the host's allowed
 * sites, when it names them) and in a new tab.
 */
const MD_PLUGINS = [remarkGfm];
export const markdownComponents = (allowedLinkHosts?: readonly string[]) => ({
  img: ({ alt }: { alt?: string }) => (alt ? <>{alt}</> : null),
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) =>
    linkAllowed(href, allowedLinkHosts) ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="text-link underline underline-offset-2"
      >
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  p: ({ children }: { children?: React.ReactNode }) => (
    <p className="leading-6 text-foreground">{children}</p>
  ),
  // Tailwind's reset removes list markers; without these a list read as loose lines (2026-11-16).
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul className="list-disc space-y-1 pl-5">{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol className="list-decimal space-y-1 pl-5">{children}</ol>
  ),
  // A model's markdown table is often wider than a chat column or a side drawer: without its own
  // scroll box it ran off the edge with no way to read the last columns (BankingOS copilot, live on
  // dev, 2026-12-10). The box scrolls sideways and is focusable, so a keyboard can scroll it too.
  table: ({ children }: { children?: React.ReactNode }) => (
    <div
      className="max-w-full overflow-x-auto rounded-md border border-border"
      tabIndex={0}
      role="region"
      aria-label="Table"
    >
      <table className="w-max min-w-full border-collapse text-left text-body-sm">{children}</table>
    </div>
  ),
  th: ({ children }: { children?: React.ReactNode }) => (
    <th className="border-b border-border bg-muted px-3 py-2 align-bottom font-semibold text-foreground">
      {children}
    </th>
  ),
  td: ({ children }: { children?: React.ReactNode }) => (
    <td className="max-w-[28rem] border-b border-border px-3 py-2 align-top text-foreground">
      {children}
    </td>
  ),
});

export function Md({ node }: P<{ text: string }>) {
  const { host } = useSurface();
  const { text } = useResolvers();
  const resolved = text(node.props.text);
  const components = React.useMemo(
    () => markdownComponents(host.allowedLinkHosts),
    [host.allowedLinkHosts],
  );
  if (host.renderMarkdown) return <div className="min-w-0">{host.renderMarkdown(resolved)}</div>;
  return (
    <div className="min-w-0 space-y-2 text-body-sm">
      <ReactMarkdown
        remarkPlugins={MD_PLUGINS}
        components={components}
        disallowedElements={['img']}
        skipHtml
      >
        {resolved}
      </ReactMarkdown>
    </div>
  );
}

export function Heading({ node }: P<{ text: string; level?: 2 | 3 | 4; sub?: string }>) {
  const { text } = useResolvers();
  const level = node.props.level ?? 3;
  const Tag = (level === 2 ? 'h3' : level === 3 ? 'h4' : 'h5') as 'h3';
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <Tag
        className={cn(
          'font-semibold tracking-tight text-foreground',
          level === 2 ? 'text-lg' : 'text-sm',
        )}
      >
        {text(node.props.text)}
      </Tag>
      {node.props.sub && (
        <span className="shrink-0 text-caption text-muted-foreground">{text(node.props.sub)}</span>
      )}
    </div>
  );
}

const TONE_ICON: Partial<
  Record<Tone, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>>
> = {
  info: Info,
  brand: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: OctagonX,
};

/** Bold, italic and code in a one-line text (`inlineEmphasis`): never links, images or HTML. */
export function Emphasis({ text }: { text: string }) {
  return (
    <>
      {inlineEmphasis(text).map((piece, i) =>
        piece.kind === 'strong' ? (
          <strong key={i} className="font-semibold">
            {piece.text}
          </strong>
        ) : piece.kind === 'em' ? (
          <em key={i}>{piece.text}</em>
        ) : piece.kind === 'code' ? (
          <code key={i} className="rounded bg-muted px-1 font-mono text-[0.9em]">
            {piece.text}
          </code>
        ) : (
          <React.Fragment key={i}>{piece.text}</React.Fragment>
        ),
      )}
    </>
  );
}

export function Callout({ node }: P<{ text: string; title?: string; tone?: string }>) {
  const { text, tone } = useResolvers();
  const t = tone(node.props.tone, 'info');
  const Icon = TONE_ICON[t] ?? Info;
  return (
    <div
      role={t === 'danger' || t === 'warning' ? 'note' : undefined}
      className={cn('flex gap-3 rounded-xl px-4 py-3', TONE_SOFT[t])}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 text-body-sm">
        {node.props.title && <p className="font-semibold">{text(node.props.title)}</p>}
        <p className="leading-6">
          <Emphasis text={text(node.props.text)} />
        </p>
      </div>
    </div>
  );
}

export function BadgeNode({ node }: P<{ text: string; tone?: string }>) {
  const { text, tone } = useResolvers();
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-caption font-medium',
        TONE_SOFT[tone(node.props.tone)],
      )}
    >
      {text(node.props.text)}
    </span>
  );
}

/** A value for display: a literal, or an expression's result, through its format. */
function useDisplay() {
  const { value } = useResolvers();
  const { host } = useSurface();
  return (raw: unknown, fmt?: string): string => {
    const resolved = value(raw);
    if (resolved === undefined) return '—';
    if (typeof resolved === 'string' && !fmt) return resolved;
    return formatValue(resolved as Value, fmt, host.locale);
  };
}

export function Kv({
  node,
}: P<{
  items: { label: string; value: unknown; fmt?: string }[];
  title?: string;
}>) {
  const { text } = useResolvers();
  const display = useDisplay();
  return (
    <div className="min-w-0">
      {node.props.title && (
        <p className="mb-2 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
          {text(node.props.title)}
        </p>
      )}
      <dl className="divide-y divide-border">
        {node.props.items.map((item, i) => (
          <div key={i} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-body-sm text-muted-foreground">{text(item.label)}</dt>
            <dd className="text-right text-body-sm font-semibold tabular-nums text-foreground">
              {display(item.value, item.fmt)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

interface StatProps {
  label: string;
  value: unknown;
  fmt?: string;
  sub?: string;
  tone?: string;
}

function StatTile({ stat }: { stat: StatProps }) {
  const { text, tone } = useResolvers();
  const display = useDisplay();
  const t = tone(stat.tone);
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card px-4 py-3">
      <p className="truncate text-caption font-medium uppercase tracking-wide text-muted-foreground">
        {text(stat.label)}
      </p>
      {/* `<output>`: a result computed from the inputs above — what it is, semantically. */}
      <output
        className={cn('mt-1 block text-xl font-semibold tabular-nums tracking-tight', TONE_TEXT[t])}
      >
        {display(stat.value, stat.fmt)}
      </output>
      {stat.sub && (
        <p className="mt-0.5 truncate text-caption text-muted-foreground">{text(stat.sub)}</p>
      )}
    </div>
  );
}

export function Stat({ node }: P<StatProps>) {
  return <StatTile stat={node.props} />;
}

export function Stats({ node }: P<{ items: StatProps[] }>) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 @xs/genui:grid-cols-2 @3xl/genui:grid-cols-4">
      {node.props.items.map((item, i) => (
        <StatTile key={i} stat={item} />
      ))}
    </div>
  );
}

export function ProgressNode({
  node,
}: P<{
  value: unknown;
  max?: unknown;
  limit?: unknown;
  label?: string;
  fmt?: string;
  tone?: string;
}>) {
  const { value, text, tone } = useResolvers();
  const display = useDisplay();
  const current = Number(value(node.props.value) ?? 0);
  const max = Number(value(node.props.max ?? 100)) || 100;
  const limitRaw = node.props.limit === undefined ? undefined : Number(value(node.props.limit));
  const limit = limitRaw !== undefined && Number.isFinite(limitRaw) ? limitRaw : undefined;
  const t = tone(node.props.tone, limit !== undefined && current > limit ? 'danger' : 'brand');
  const percent = Number.isFinite(current) ? Math.min(100, Math.max(0, (current / max) * 100)) : 0;
  const label = node.props.label ? text(node.props.label) : undefined;
  const shown = display(node.props.value, node.props.fmt);
  const shownLimit = limit !== undefined ? display(limit, node.props.fmt) : undefined;
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-body-sm">
        {label && <span className="font-medium text-foreground">{label}</span>}
        <span className="tabular-nums text-muted-foreground">
          {shown}
          {shownLimit !== undefined && ` / ${shownLimit}`}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label ?? 'Progress'}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Number.isFinite(current) ? current : 0}
        aria-valuetext={shownLimit ? `${shown} against a limit of ${shownLimit}` : shown}
        className="relative h-2 w-full overflow-visible rounded-full bg-muted"
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-(--dur-base) motion-reduce:transition-none',
            TONE_BAR[t],
          )}
          style={{ width: `${percent}%` }}
        />
        {limit !== undefined && (
          <div
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 rounded-full bg-foreground/70"
            style={{
              left: `${Math.min(100, Math.max(0, (limit / max) * 100))}%`,
            }}
          />
        )}
      </div>
    </div>
  );
}
