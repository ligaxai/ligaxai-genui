'use client';

/**
 * App components, drawn headless: the app's own React component receives plain, resolved props and
 * keeps its own look. The library does the rest — streaming, validation (the catalogue already
 * refused bad props), formulas, saved state, and the trip back to the agent.
 *
 * ```tsx
 * <GenUiProvider catalog={bank} components={{ ApplicationCard }} onAsk={send}>
 * function ApplicationCard({ props, sendAction }: GenUiComponentProps<{ applicationId: string; amount: number }>) { … }
 * ```
 */

import * as React from 'react';

import { buildAskEvent, type Catalog, type ComponentNode, type Value } from '@ligaxai/genui';

import { useResolvers, useSurface } from './renderer/context';
import type { GenUiAction } from './renderer/host';
import { NodeList, type NodeRenderer } from './renderer/node';

export interface GenUiComponentProps<P = Record<string, unknown>> {
  /** The props the model wrote, with every `=formula` and `{{template}}` resolved. */
  props: P;
  /** The component's id in the view. */
  id: string;
  /** Its catalogue type. */
  type: string;
  /** Its children, drawn (a `children: true` component). */
  children?: React.ReactNode;
  /** The bound value (an `input: true` component). */
  value?: Value | undefined;
  /** Change the bound value: formulas that read it recompute, and it is saved with the view. */
  setValue?: (value: Value) => void;
  /**
   * Send one of the component's declared actions. Anything not declared is dropped: the catalogue is
   * the contract. The host may handle it (`onAction` returning true); otherwise it goes to the agent.
   */
  sendAction: (name: string, context?: Record<string, unknown>) => void;
  /** The view is still arriving. */
  streaming: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each component types its own props
export type GenUiComponents = Record<string, React.ComponentType<GenUiComponentProps<any>>>;

/** Only what a turn can carry: scalars and lists of scalars, nothing else from an app's context. */
function contextValues(context: Record<string, unknown> | undefined): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const [key, raw] of Object.entries(context ?? {}).slice(0, 40)) {
    if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean')
      out[key] = raw;
    else if (
      Array.isArray(raw) &&
      raw.every((v) => ['string', 'number', 'boolean'].includes(typeof v))
    )
      out[key] = raw as Value;
  }
  return out;
}

function makeRenderer(
  type: string,
  Component: React.ComponentType<GenUiComponentProps>,
  catalog: Catalog,
): NodeRenderer {
  const entry = catalog.get(type);
  const declared = entry?.actions ?? {};
  function AppComponent({ node }: { node: ComponentNode }) {
    const { def, values, dispatch, host, streaming } = useSurface();
    const { value, text } = useResolvers();
    const props: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(node.props)) {
      if (key === 'c' || key === 'bind') continue;
      if (typeof raw === 'string' && raw.startsWith('=')) props[key] = value(raw);
      else if (typeof raw === 'string' && raw.includes('{{')) props[key] = text(raw);
      else props[key] = raw;
    }
    const bind = typeof node.props.bind === 'string' ? node.props.bind : undefined;
    const sendAction = (name: string, context?: Record<string, unknown>) => {
      const meaning = declared[name];
      if (meaning === undefined || streaming) return;
      const action: GenUiAction = {
        surfaceId: def.id,
        sourceId: node.id,
        component: type,
        name,
        meaning,
        context: contextValues(context),
      };
      if (host.onAction?.(action) === true) return;
      if (!host.onAsk) return;
      const event = buildAskEvent({
        def,
        sourceId: node.id,
        action: { label: `${type}: ${meaning}` },
        values: {},
      });
      host.onAsk({ ...event, values: action.context }, `${type}: ${meaning}`);
    };
    return (
      <Component
        props={props}
        id={node.id}
        type={type}
        streaming={streaming}
        sendAction={sendAction}
        {...(entry?.container === 'c' ? { children: <NodeList ids={node.children} /> } : {})}
        {...(bind
          ? {
              value: values[bind],
              setValue: (next: Value) => dispatch({ type: 'set', key: bind, value: next }),
            }
          : {})}
      />
    );
  }
  AppComponent.displayName = `GenUi(${type})`;
  return AppComponent;
}

/** Renderers for an app's components, by catalogue type. A type the catalogue lacks is skipped. */
export function customRenderers(
  components: GenUiComponents,
  catalog: Catalog,
): Record<string, NodeRenderer> {
  const out: Record<string, NodeRenderer> = {};
  for (const [name, Component] of Object.entries(components)) {
    const type = catalog.resolve(name);
    if (type) out[type] = makeRenderer(type, Component, catalog);
  }
  return out;
}
