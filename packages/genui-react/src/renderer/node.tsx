'use client';

import * as React from 'react';

import { Skeleton } from '../ui/skeleton';
import type { ComponentNode } from '@ligaxai/genui';

import { useResolvers, useSurface } from './context';
import { partialStringField } from './flow';

export type NodeRenderer = React.ComponentType<{ node: ComponentNode }>;

/**
 * Renderers by catalog type, lent by the nearest `GenUiProvider` (or `GenUiSurface`'s default).
 *
 * A context rather than an import: containers render `NodeView` for their children, and `NodeView`
 * needs the renderers — importing in both directions would be a cycle. A context rather than a
 * module-level registry: two providers on one page (the LigaX catalogue in chat, an app's own in a
 * copilot) must not see each other's components.
 */
export const RenderersContext = React.createContext<Readonly<Record<string, NodeRenderer>> | null>(
  null,
);

export function useRenderers(): Readonly<Record<string, NodeRenderer>> {
  return React.useContext(RenderersContext) ?? {};
}

function CouldNotShow({ text = 'This part of the view could not be shown.' }: { text?: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border px-3 py-2 text-caption text-muted-foreground">
      {text}
    </div>
  );
}

/** One component that failed to render costs only itself. */
class NodeBoundary extends React.Component<
  { id: string; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <CouldNotShow />;
    return this.props.children;
  }
}

/** A component by id: its renderer, its `if`, a placeholder while it is still being written. */
export function NodeView({ id }: { id: string }) {
  const { def, streaming, pendingLine, host } = useSurface();
  const { condition } = useResolvers();
  const renderers = useRenderers();
  const node = def.components[id];

  if (!node) {
    if (!streaming) return null;
    // A simulator still being written draws its diagram as it arrives, not a grey bar: its `src` is
    // read out of the line in progress (PLAN-2026-11-16-genui-diagrams-simulator).
    if (
      host.renderDiagram &&
      pendingLine.includes(`"${id}"`) &&
      /"t"\s*:\s*"(flow|diagram|mermaid|simulator|simulation|flowchart|canvas)"/.test(pendingLine)
    ) {
      const src = partialStringField(pendingLine, 'src');
      if (src && src.includes('\n'))
        return <div className="min-w-0">{host.renderDiagram(src, true)}</div>;
    }
    // Named by a container but not written yet: a placeholder while the block streams.
    return <Skeleton className="h-10 w-full" aria-hidden />;
  }
  if (!condition(node.when)) return null;

  if (node.type === 'invalid') {
    return <CouldNotShow text={streaming ? 'Preparing…' : undefined} />;
  }

  // A type the parser accepted but nobody draws (a catalogue entry with no component): said, not hidden.
  const Renderer = renderers[node.type];
  if (!Renderer) return <CouldNotShow />;
  return (
    <NodeBoundary id={id}>
      <Renderer node={node} />
    </NodeBoundary>
  );
}

export function NodeList({ ids }: { ids: readonly string[] }) {
  return (
    <>
      {ids.map((id) => (
        <NodeView key={id} id={id} />
      ))}
    </>
  );
}
