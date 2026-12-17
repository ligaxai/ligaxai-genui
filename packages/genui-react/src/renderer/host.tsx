'use client';

import * as React from 'react';

import type { AskEvent, RunActivity, SurfaceRuntime, Value } from '@ligaxai/genui';

/**
 * What the page hosting a surface lends it — the only way a surface reaches the rest of the app.
 *
 * `src/components/genui` imports nothing app-specific (a structural test holds it to that), so it can
 * become a package. Everything that *is* the app — asking the agent, saving state, the side panel,
 * markdown with citations, diagrams — arrives through this context. A surface rendered with no host
 * (a file preview, an artifact body) still works locally: sliders move and values recompute; the
 * actions that need the app are shown disabled with a reason.
 */
export interface GenUiHost {
  /** Scopes surface state: one conversation (or other container) per scope. */
  scope: string;
  /** The message the surface sits in — its state is per message. */
  messageId?: string;
  /** Send an `ask` as the next turn. Absent → ask buttons are disabled. */
  onAsk?: (event: AskEvent, message: string) => void;
  /** Whether a turn is in flight (ask buttons wait for it). */
  busy?: boolean;
  /** Saved state for this surface on this message, if any. */
  savedState?: (surfaceId: string) => Pick<SurfaceRuntime, 'overrides' | 'ui'> | undefined;
  /** Save state (already debounced by the caller of this hook). */
  onPersist?: (
    surfaceId: string,
    saved: { overrides: Record<string, Value>; ui: Record<string, Value> },
  ) => void;
  /**
   * The side panel, lent to surfaces. A surface opens it with its key and portals its own live view into
   * `target` — so a surface opened mid-stream keeps streaming in the panel. Absent → no Expand control.
   */
  panel?: {
    activeId: string | null;
    target: HTMLElement | null;
    open: (id: string, title: string) => void;
    close: (id: string) => void;
  };
  /** Ask the agent to repair a view that did not fully render. */
  onFix?: (surfaceId: string, problems: string[]) => void;
  /** Markdown the app's way (citations, icons). Fallback: a minimal safe renderer. */
  renderMarkdown?: (text: string) => React.ReactNode;
  /** A Mermaid diagram the app's way. Fallback: the source. */
  renderDiagram?: (source: string, streaming?: boolean) => React.ReactNode;
  /**
   * A flowchart the person can run, step by step — the workflow simulator (n8n / Gemini-style canvas;
   * PLAN-2026-11-16-genui-diagrams-simulator). Fallback: `renderDiagram`, then the source.
   */
  renderFlow?: (props: FlowRenderProps) => React.ReactNode;
  /**
   * `none`: the page draws the frame (a section card of its own) and the surface sits in it without
   * its border, padding and background — Runtime intelligence's sections (PLAN-2026-11-17-runtime-
   * intelligence). Default `card`.
   */
  frame?: 'card' | 'none';
  /** The view as a PNG, copied or saved (B1). Absent: the view offers no image. */
  exportImage?: (
    element: HTMLElement,
    mode: 'copy' | 'download',
    title?: string,
  ) => Promise<'copied' | 'saved' | 'failed'>;
  /** `en-US` by default. */
  locale?: string;
  /**
   * Hosts a generated link may open (`example.com`, `*.example.com`). Absent: any https host, after a
   * confirmation that names it. Present: only these.
   */
  allowedLinkHosts?: readonly string[];
  /** Hosts images and media may load from. Absent or empty: none load; the alt text is shown. */
  allowedImageHosts?: readonly string[];
  /**
   * An action from an app component (`defineCatalog` … `actions`). Return `true` when the app handled
   * it itself (opened a page, say); otherwise it goes to the agent like an `ask`, through `onAsk`.
   */
  onAction?: (action: GenUiAction) => boolean | void;
  /**
   * A person's decision on an `approval` card (REQ-2026-12-17 R3.1). The host records it **on its
   * server** — its own approval record, or an agent's interrupt answered with the server's key — and
   * resolves with who decided and when, which the card shows at once. Reject (throw) to show the
   * card's error and leave it pending. Absent: approval cards are read-only, with a reason.
   */
  onApproval?: (
    decision: ApprovalDecision,
  ) => Promise<ApprovalOutcome | void> | ApprovalOutcome | void;
  /** This turn's real helper agents, for `steps` with `source: "run"`. */
  activity?: RunActivity;
}

/** A decision on an `approval` card, as the host receives it. */
export interface ApprovalDecision {
  surfaceId: string;
  /** The card's id in the view. */
  sourceId: string;
  /** The card's `ref`: the host's id for the approval or interrupt. */
  ref?: string;
  title: string;
  decision: 'approve' | 'return';
  /** Why it was returned (required for `return`). */
  reason?: string;
}

/** What the host reports back once the decision is recorded. */
export interface ApprovalOutcome {
  status: 'approved' | 'returned';
  by?: string;
  at?: string;
}

/** An app component's action, as the host receives it. */
export interface GenUiAction {
  surfaceId: string;
  /** The component's id in the view. */
  sourceId: string;
  /** Its type (`ApplicationCard`). */
  component: string;
  /** The declared action's name (`open`). */
  name: string;
  /** What the action means, as declared. */
  meaning: string;
  context: Record<string, Value>;
}

/** What one step shows when it is clicked (the simulator's inspector). */
export interface FlowStepDetail {
  text?: string;
  in?: Record<string, string | number | boolean> | string;
  out?: Record<string, string | number | boolean> | string;
  kv?: Record<string, string | number | boolean>;
  ev?: string[];
  log?: string[];
  /** Items the step produced, shown as a count bubble when it finishes. */
  n?: number;
  ms?: number;
  fail?: boolean;
}

/**
 * One scenario of a simulator, ready to run: its branches and its steps' details already merged over
 * the shared ones, and every `fail` expression already evaluated.
 */
export interface FlowCase {
  name: string;
  note?: string;
  path?: Record<string, string>;
  details?: Record<string, FlowStepDetail>;
}

/**
 * The simulator's clock, owned by the view (so it is saved with the message and survives a reload):
 * `t0` is the wall-clock moment the run's time zero fell on while playing (null when paused), `t`
 * the run time when paused (-1 = not started), `speed` 0.5, 1 or 2.
 */
export interface FlowClock {
  t0: number | null;
  t: number;
  speed: number;
  set: (patch: { t0?: number | null; t?: number; speed?: number }) => void;
}

export interface FlowRenderProps {
  id: string;
  title?: string;
  /** Mermaid flowchart text. */
  source: string;
  details?: Record<string, FlowStepDetail>;
  path?: Record<string, string>;
  delay?: number;
  /** Start once by itself when complete and on screen (when nothing was played before). */
  autoRun?: boolean;
  streaming: boolean;
  clock: FlowClock;
  /** Drawn in the side panel or full screen: more room, wheel zoom, minimap. */
  expanded: boolean;
  /**
   * Scenarios the person switches between (a dropdown in the run bar). When present, `details` and
   * `path` are the chosen case's; every case is passed so the picker can name each one's outcome.
   */
  cases?: FlowCase[];
  caseIndex?: number;
  /** Switch to another case: the view resets the run and plays the new one. */
  onCase?: (index: number) => void;
  /**
   * Set by a view that drives the canvas itself — Runtime intelligence's decision map
   * (PLAN-2026-11-19-runtime-decision-map), whose player owns the step. The canvas draws these card
   * states (edges follow the cards they leave) and runs nothing of its own: no run bar, no run log,
   * no legend (the view says what its colours mean). `faded` is a card off the case's path: drawn as
   * it is, dimmed, with no badge (the Journey, PLAN-2026-11-19-runtime-journey).
   */
  states?: Record<string, 'idle' | 'running' | 'done' | 'failed' | 'skipped' | 'faded'>;
}

const NO_HOST: GenUiHost = { scope: 'local' };

const HostContext = React.createContext<GenUiHost>(NO_HOST);

export function GenUiHostProvider({
  host,
  children,
}: {
  host: GenUiHost;
  children?: React.ReactNode;
}) {
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}

export function useGenUiHost(): GenUiHost {
  return React.useContext(HostContext);
}
