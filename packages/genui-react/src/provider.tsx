'use client';

import * as React from 'react';

import {
  BRIDGE_ENTRIES,
  LIGAX_CATALOG,
  combineCatalogs,
  createCatalog,
  type Catalog,
} from '@ligaxai/genui';

import { BASIC_RENDERERS } from './basic-renderers';
import { customRenderers, type GenUiComponents } from './custom';
import { GenUiHostProvider, useGenUiHost, type GenUiHost } from './renderer/host';
import { EXTRA_RENDERERS, LIGAX_RENDERERS } from './renderer/ligax-renderers';
import { RenderersContext, type NodeRenderer } from './renderer/node';

export interface GenUiConfig {
  /** The components a view may use. */
  catalog: Catalog;
}

/** The basic-catalogue bridge types (image, icon, media, modal) added to a catalogue lacking them. */
export function withBridge(base: Catalog): Catalog {
  const missing = BRIDGE_ENTRIES.filter((entry) => !base.get(entry.type));
  if (!missing.length) return base;
  // The base goes last so an app's own `image` (say) wins over the bridge's.
  return combineCatalogs(base.id, [createCatalog('ligax.ai:genui/bridge/v1', missing), base]);
}

/** What a surface draws with when no provider says otherwise. */
export const DEFAULT_RENDERERS: Readonly<Record<string, NodeRenderer>> = {
  ...LIGAX_RENDERERS,
  ...EXTRA_RENDERERS,
  ...BASIC_RENDERERS,
};

const DEFAULT_CONFIG: GenUiConfig = { catalog: withBridge(LIGAX_CATALOG) };
const ConfigContext = React.createContext<GenUiConfig>(DEFAULT_CONFIG);

export function useGenUiConfig(): GenUiConfig {
  return React.useContext(ConfigContext);
}

export interface GenUiProviderProps extends Partial<Omit<GenUiHost, 'scope'>> {
  /**
   * The catalogue views are checked against. Default: the LigaX catalogue. An app's own
   * (`defineCatalog`) is usually defined with `extends: LIGAX_CATALOG`, so both kinds work in one view.
   */
  catalog?: Catalog;
  /** The app's own components, by type: drawn headless, with the app's look. */
  components?: GenUiComponents;
  /**
   * Renderers for types the app draws with full access to the view (`useSurface`) — the platform's
   * page components. Most apps want `components` instead.
   */
  renderers?: Record<string, NodeRenderer>;
  /** Scopes saved view state: one conversation per scope. Default `local`. */
  scope?: string;
  children?: React.ReactNode;
}

/**
 * Where an app sets up generated views once: the catalogue, its own components, the allow-lists and
 * what the agent receives. Nest a second provider for a second catalogue on the same page (a chat
 * with LigaX components and a copilot with the app's own): neither sees the other's components.
 */
export function GenUiProvider({
  catalog,
  components,
  renderers,
  children,
  scope,
  ...host
}: GenUiProviderProps) {
  const outer = useGenUiHost();
  const outerRenderers = React.useContext(RenderersContext);
  const outerConfig = React.useContext(ConfigContext);
  // The basic-catalogue bridge types are always drawable, so an A2UI surface written for the basic
  // catalogue shows; they are never taught to a model (they are `surfaceOnly`).
  const resolvedCatalog = React.useMemo(
    () => (catalog ? withBridge(catalog) : outerConfig.catalog),
    [catalog, outerConfig],
  );
  const config = React.useMemo<GenUiConfig>(
    () => ({ catalog: resolvedCatalog }),
    [resolvedCatalog],
  );
  const map = React.useMemo(
    () => ({
      ...(outerRenderers ?? DEFAULT_RENDERERS),
      ...(renderers ?? {}),
      ...(components ? customRenderers(components, resolvedCatalog) : {}),
    }),
    [outerRenderers, renderers, components, resolvedCatalog],
  );
  // The same host object while its fields are the same: surfaces key effects on it, and an app that
  // writes `<GenUiProvider onAsk={…}>` with stable callbacks should not re-render every surface.
  const next: GenUiHost = { ...outer, ...(scope ? { scope } : {}), ...defined(host) };
  const hostRef = React.useRef<GenUiHost>(next);
  if (!shallowEqual(hostRef.current, next)) hostRef.current = next;
  const mergedHost = hostRef.current;
  return (
    <ConfigContext.Provider value={config}>
      <RenderersContext.Provider value={map}>
        <GenUiHostProvider host={mergedHost}>{children}</GenUiHostProvider>
      </RenderersContext.Provider>
    </ConfigContext.Provider>
  );
}

function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function shallowEqual(a: object, b: object): boolean {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]);
}
