'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Download, PanelRightOpen, RotateCcw, Sparkles, Undo2, Wrench } from '../ui/icons';

import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Skeleton } from '../ui/skeleton';
import {
  persistable,
  resolveValues,
  SurfaceParser,
  topLevel,
  type RuntimeAction,
  type SurfaceDefinition,
} from '@ligaxai/genui';
import { cn } from '../ui/utils';

import { SurfaceContext, type SurfaceContextValue } from './context';
import { useGenUiHost } from './host';
import { NodeList, RenderersContext } from './node';
import { DEFAULT_RENDERERS, useGenUiConfig } from '../provider';
import {
  newerRevisionExists,
  onRevisionsChanged,
  revisionOf,
  storeFor,
  surfaceKey,
} from './surface-store';

const PERSIST_DEBOUNCE_MS = 500;

/**
 * One interactive answer: a ```ligax-ui block, drawn as it streams and kept alive after.
 *
 * **What a person sees while it streams:** the frame at its reserved height (`h`), the title as soon
 * as the header line lands, and a placeholder for every component the layout names but the model has
 * not written yet — filled in line by line. Nothing is focused, nothing announces itself until the
 * block is complete (one `role="status"` line), because the answer around it is a live region and a
 * screen reader must not read JSON growing (WCAG 2.2 SC 4.1.3).
 *
 * **What it keeps:** the person's changes live in the surface store, outside React — they survive the
 * live turn becoming a stored message, and are saved to the message (debounced) when the host can.
 */
export function GenUiSurface(props: GenUiSurfaceProps) {
  // Outside any provider (the platform lends only a host): the LigaX and bridge renderers.
  const renderers = React.useContext(RenderersContext);
  if (renderers) return <SurfaceBody {...props} />;
  return (
    <RenderersContext.Provider value={DEFAULT_RENDERERS}>
      <SurfaceBody {...props} />
    </RenderersContext.Provider>
  );
}

export type GenUiSurfaceProps =
  | {
      /** The ```ligax-ui block's text so far. */
      source: string;
      /** Its closing fence has arrived. */
      complete: boolean;
      /** Only for a page the server compiled itself (`SURFACE_LIMITS.compiledPageBytes`); chat keeps the default. */
      maxBytes?: number;
      definition?: undefined;
    }
  | {
      /** A surface already parsed — from `A2uiSurfaceProcessor`, say. */
      definition: SurfaceDefinition;
      source?: undefined;
      complete?: undefined;
      maxBytes?: undefined;
    };

function SurfaceBody({ source, complete, maxBytes, definition }: GenUiSurfaceProps) {
  const host = useGenUiHost();
  const { catalog } = useGenUiConfig();
  const parser = React.useRef<SurfaceParser | null>(null);
  parser.current ??= new SurfaceParser(maxBytes, catalog);
  const parsed = React.useMemo(
    () => (definition ? null : parser.current!.feed(source ?? '', complete ?? false)),
    [definition, source, complete],
  );
  const def = definition ?? parsed!;

  const store = React.useMemo(
    () => storeFor(host.scope, host.messageId, def.id),
    [host.scope, host.messageId, def.id],
  );
  // Seeding is silent and happens before the store is read, so this render already sees it.
  store.seed(def, host.savedState?.(def.id));
  const runtime = React.useSyncExternalStore(store.subscribe, store.get, store.get);

  const key = surfaceKey(host.scope, host.messageId, def.id);
  const superseded = React.useSyncExternalStore(
    onRevisionsChanged,
    () => newerRevisionExists(host.scope, host.messageId, def.id),
    () => false,
  );

  const defRef = React.useRef<SurfaceDefinition>(def);
  defRef.current = def;
  const dispatch = React.useCallback(
    (action: RuntimeAction) => store.dispatch(defRef.current, action),
    [store],
  );

  // ── persistence: debounced, flushed when the page is hidden, and never the same state twice.
  //
  // **Keyed on the person's state, not on the callback.** The host's `onPersist` is a new function
  // whenever the chat re-renders — and a save itself re-renders the chat (the message's saved state is
  // updated), so an effect that listed it re-ran after every save and saved the same state again,
  // every half-second, forever (live on dev, 2026-11-15). It is read through a ref, the effect runs
  // only when the state changes, and the store remembers what it last sent (or restored), so a remount,
  // a re-render or an identical state never sends a request.
  const onPersistRef = React.useRef(host.onPersist);
  onPersistRef.current = host.onPersist;
  React.useEffect(() => {
    if (!onPersistRef.current || !store.touched()) return;
    const saved = persistable(runtime);
    if (!saved) return;
    const key = JSON.stringify(saved);
    if (key === store.lastSaved()) return;
    const save = () => {
      if (key === store.lastSaved()) return;
      store.markSaved(key);
      onPersistRef.current?.(defRef.current.id, saved);
    };
    const timer = window.setTimeout(save, PERSIST_DEBOUNCE_MS);
    const flush = () => {
      window.clearTimeout(timer);
      save();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
    };
  }, [runtime, store]);

  const resolved = React.useMemo(() => resolveValues(def, runtime), [def, runtime]);
  const panel = host.panel;
  const inPanelNow = panel?.activeId === key && Boolean(panel.target);
  const expand = React.useMemo(
    () =>
      panel && !inPanelNow
        ? () => panel.open(key, defRef.current.title ?? 'Interactive view')
        : undefined,
    [panel, inPanelNow, key],
  );

  const base: Omit<SurfaceContextValue, 'inPanel'> = {
    def,
    runtime,
    values: resolved.values,
    errors: resolved.errors,
    dispatch,
    streaming: !def.complete,
    host,
    pendingLine: def.complete || !source ? '' : source.slice(source.lastIndexOf('\n') + 1),
    expand,
  };

  // A `display: panel` surface opens itself in the panel once, while it is first being written.
  const autoOpened = React.useRef(false);
  React.useEffect(() => {
    if (autoOpened.current || def.display !== 'panel' || !panel || def.complete) return;
    if (def.title || def.order.length) {
      autoOpened.current = true;
      panel.open(key, def.title ?? 'Interactive view');
    }
  }, [def, panel, key]);

  if (superseded) {
    return (
      <div
        data-lgx-ui=""
        className="mb-4 flex items-center gap-2 rounded-xl border border-dashed border-border px-4 py-2.5 text-body-sm text-muted-foreground"
      >
        <Sparkles className="size-3.5" aria-hidden />
        {def.title ?? 'This view'} was updated below.
      </div>
    );
  }

  if (inPanelNow && panel?.target) {
    return (
      <>
        <PanelPlaceholder def={def} onClose={() => panel.close(key)} />
        {createPortal(
          <SurfaceContext.Provider value={{ ...base, inPanel: true, expand: undefined }}>
            <SurfaceFrame inPanel />
          </SurfaceContext.Provider>,
          panel.target,
        )}
      </>
    );
  }

  return (
    <SurfaceContext.Provider value={{ ...base, inPanel: false }}>
      <SurfaceFrame inPanel={false} />
    </SurfaceContext.Provider>
  );
}

function PanelPlaceholder({ def, onClose }: { def: SurfaceDefinition; onClose: () => void }) {
  return (
    <div
      data-lgx-ui=""
      className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
    >
      <div className="min-w-0">
        <p className="truncate text-body-sm font-semibold text-foreground">
          {def.title ?? 'Interactive view'}
        </p>
        <p className="text-caption text-muted-foreground">Open in the side panel</p>
      </div>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Show here
      </Button>
    </div>
  );
}

function SurfaceFrame({ inPanel }: { inPanel: boolean }) {
  const context = React.useContext(SurfaceContext)!;
  const { def, runtime, dispatch, streaming, host, expand } = context;
  const roots = topLevel(def);
  const problems = def.complete
    ? def.issues.filter((issue) => issue.level === 'error').map((issue) => issue.message)
    : [];
  // Framed by the page (`frame: 'none'`), a component's own ui state — a player's case and step — has
  // its own controls; only changed values bring Undo and Reset (Runtime intelligence, 2026-11-17).
  const changed =
    Object.keys(runtime.overrides).length > 0 ||
    (host.frame !== 'none' && Object.keys(runtime.ui).length > 0);
  const titleId = React.useId();
  const revision = revisionOf(host.scope, host.messageId, def.id);
  // Only the buttons that do something now (owner, 2026-11-16): Undo and Reset appear once the
  // person has changed something; the view's source is not offered — the answer is the artifact.
  const canUndo = runtime.history.length > 0;
  // A picture of the view, from the side panel (inline the header stays minimal — owner, 2026-11-16).
  const canExport = inPanel && Boolean(host.exportImage) && def.complete;
  const hasTools = canUndo || changed || Boolean(expand) || canExport;
  const sectionRef = React.useRef<HTMLElement>(null);
  const [exported, setExported] = React.useState<string | null>(null);
  const exportAs = async (mode: 'copy' | 'download') => {
    if (!sectionRef.current || !host.exportImage) return;
    const result = await host.exportImage(sectionRef.current, mode, def.title);
    setExported(
      result === 'copied'
        ? 'Image copied'
        : result === 'saved'
          ? 'Image saved'
          : 'Could not make an image of this view',
    );
    window.setTimeout(() => setExported(null), 2500);
  };

  return (
    <section
      ref={sectionRef}
      data-lgx-ui=""
      aria-labelledby={def.title ? titleId : undefined}
      aria-label={def.title ? undefined : 'Interactive view'}
      // The answer around this is a live region; this must not narrate itself while it streams.
      aria-live="off"
      aria-busy={streaming}
      className={cn(
        '@container/genui min-w-0 text-foreground',
        inPanel
          ? 'h-full overflow-y-auto bg-card p-4'
          : host.frame === 'none'
            ? ''
            : 'mb-4 rounded-2xl border border-border bg-card p-4 @md/chat:p-5',
      )}
      style={streaming && def.h && !inPanel ? { minHeight: def.h } : undefined}
    >
      {(def.title || def.subtitle || streaming || hasTools) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {def.title ? (
              <h3
                id={titleId}
                className="flex min-w-0 items-center gap-2 text-base font-semibold tracking-tight text-foreground"
              >
                <span className="truncate">{def.title}</span>
                {revision > 1 && (
                  <span
                    className="shrink-0 rounded-full border border-border px-1.5 text-caption font-medium text-muted-foreground"
                    title={`Version ${revision} of this view`}
                  >
                    v{revision}
                  </span>
                )}
              </h3>
            ) : (
              streaming && <Skeleton className="h-5 w-48" aria-hidden />
            )}
            {def.subtitle && <p className="text-body-sm text-muted-foreground">{def.subtitle}</p>}
          </div>
          <div data-export-ignore className="flex shrink-0 items-center gap-0.5">
            {canUndo && (
              <ToolButton label="Undo" icon={Undo2} onClick={() => dispatch({ type: 'undo' })} />
            )}
            {changed && (
              <ToolButton
                label="Reset"
                icon={RotateCcw}
                onClick={() => dispatch({ type: 'reset' })}
              />
            )}
            {expand && (
              <ToolButton label="Open in side panel" icon={PanelRightOpen} onClick={expand} />
            )}
            {canExport && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    title="Image"
                    aria-label="Image of this view"
                    className="text-muted-foreground pointer-coarse:size-11"
                  >
                    <Download className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => void exportAs('copy')}>
                    Copy image
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void exportAs('download')}>
                    Download PNG
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </header>
      )}

      {roots.length ? (
        <div className="flex min-w-0 flex-col gap-4">
          <NodeList ids={roots} />
        </div>
      ) : (
        streaming && (
          <div className="flex flex-col gap-3" aria-hidden>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )
      )}

      {problems.length > 0 && (
        <details className="mt-4 rounded-lg border border-dashed border-border px-3 py-2 text-caption text-muted-foreground">
          <summary className="cursor-pointer select-none">
            {problems.length === 1 ? 'One part' : `${problems.length} parts`} of this view could not
            be shown
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            {problems.slice(0, 8).map((problem, i) => (
              <li key={i}>{problem}</li>
            ))}
          </ul>
          {host.onFix && (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              disabled={host.busy}
              onClick={() => host.onFix?.(def.id, problems)}
            >
              <Wrench className="size-3.5" aria-hidden />
              Fix this view
            </Button>
          )}
        </details>
      )}

      {exported && (
        <p role="status" data-export-ignore className="mt-2 text-caption text-muted-foreground">
          {exported}
        </p>
      )}
      {/* One announcement, when the view is ready — never while it streams. */}
      <p role="status" className="sr-only">
        {def.complete ? `${def.title ?? 'Interactive view'} is ready.` : ''}
      </p>
    </section>
  );
}

function ToolButton({
  label,
  icon: Icon,
  onClick,
  disabled,
  pressed,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="text-muted-foreground pointer-coarse:size-11"
    >
      <Icon className="size-3.5" />
    </Button>
  );
}
