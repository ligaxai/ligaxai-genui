'use client';

import * as React from 'react';
import { ChevronDown } from '../ui/icons';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import type { ComponentNode } from '@ligaxai/genui';
import { cn } from '../ui/utils';

import { TONE_SOFT, useResolvers, useSurface } from './context';
import { NodeList } from './node';

type P<T> = { node: ComponentNode & { props: T } };

const GAP = { sm: 'gap-2', md: 'gap-4', lg: 'gap-6' } as const;

export function Stack({ node }: P<{ c: string[]; dir?: 'row' | 'col'; gap?: keyof typeof GAP }>) {
  const { c, dir, gap = 'md' } = node.props;
  return (
    <div
      className={cn(
        'flex min-w-0',
        GAP[gap],
        dir === 'row' ? 'flex-row flex-wrap items-start' : 'flex-col',
      )}
    >
      <NodeList ids={c} />
    </div>
  );
}

/**
 * Columns that follow the **surface's** width, not the window's (Volt: container queries). A chat
 * column at 600 px on a wide laptop lays out like a phone; the side panel gets more columns.
 */
const COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 @md/genui:grid-cols-2',
  3: 'grid-cols-1 @md/genui:grid-cols-2 @3xl/genui:grid-cols-3',
  4: 'grid-cols-1 @md/genui:grid-cols-2 @3xl/genui:grid-cols-4',
};

export function Grid({ node }: P<{ c: string[]; cols?: number }>) {
  return (
    <div className={cn('grid min-w-0 gap-4', COLS[node.props.cols ?? 2])}>
      <NodeList ids={node.props.c} />
    </div>
  );
}

export function Card({
  node,
}: P<{ c?: string[]; title?: string; subtitle?: string; tone?: string }>) {
  const { text, tone } = useResolvers();
  const t = tone(node.props.tone);
  return (
    <section
      className={cn(
        'min-w-0 rounded-xl border bg-card p-4',
        t === 'neutral' ? 'border-border' : cn('border-transparent', TONE_SOFT[t].split(' ')[0]),
      )}
    >
      {(node.props.title || node.props.subtitle) && (
        <header className="mb-3">
          {node.props.title && (
            <h4 className="text-sm font-semibold text-foreground">{text(node.props.title)}</h4>
          )}
          {node.props.subtitle && (
            <p className="text-caption text-muted-foreground">{text(node.props.subtitle)}</p>
          )}
        </header>
      )}
      <div className="flex flex-col gap-3">
        <NodeList ids={node.props.c ?? []} />
      </div>
    </section>
  );
}

export function Section({ node }: P<{ c: string[]; title?: string; subtitle?: string }>) {
  const { text } = useResolvers();
  return (
    <section className="flex min-w-0 flex-col gap-3">
      {(node.props.title || node.props.subtitle) && (
        <header>
          {node.props.title && (
            <h4 className="text-sm font-semibold text-foreground">{text(node.props.title)}</h4>
          )}
          {node.props.subtitle && (
            <p className="text-caption text-muted-foreground">{text(node.props.subtitle)}</p>
          )}
        </header>
      )}
      <NodeList ids={node.props.c} />
    </section>
  );
}

export function TabsNode({ node }: P<{ tabs: { label: string; c: string[] }[] }>) {
  const { text } = useResolvers();
  const { runtime, dispatch } = useSurface();
  const tabs = node.props.tabs;
  // The open tab lives in `ui`, so a `goto` action can switch it (REQ-2026-11-25-D, D2.3).
  const key = `tabs:${node.id}`;
  const raw = Number(runtime.ui[key] ?? 0);
  const open = Number.isInteger(raw) && raw >= 0 && raw < tabs.length ? raw : 0;
  return (
    <Tabs
      value={String(open)}
      onValueChange={(value) => dispatch({ type: 'ui', key, value: Number(value) })}
      className="min-w-0 scroll-mt-4"
      data-genui-node={node.id}
    >
      <TabsList>
        {tabs.map((tab, i) => (
          <TabsTrigger key={i} value={String(i)}>
            {text(tab.label)}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab, i) => (
        <TabsContent key={i} value={String(i)} className="flex flex-col gap-3 pt-3">
          <NodeList ids={tab.c} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

export function CollapsibleNode({ node }: P<{ title: string; c: string[]; open?: boolean }>) {
  const { text } = useResolvers();
  const { runtime, dispatch } = useSurface();
  // Open or closed lives in `ui`, so a `goto` action can open it (the business page, 2026-11-25).
  const key = `collapsible:${node.id}`;
  const stored = runtime.ui[key];
  const open = typeof stored === 'boolean' ? stored : Boolean(node.props.open);
  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => dispatch({ type: 'ui', key, value: next })}
      className="min-w-0 scroll-mt-4 rounded-xl border border-border"
      data-genui-node={node.id}
    >
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 rounded-xl px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
        {text(node.props.title)}
        <ChevronDown
          className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-3 px-4 pb-4">
        <NodeList ids={node.props.c} />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function Divider() {
  return <hr className="border-border" />;
}
