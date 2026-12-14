'use client';

import * as React from 'react';

import {
  TONES,
  renderTemplate,
  tryEvaluate,
  type RuntimeAction,
  type SurfaceDefinition,
  type SurfaceRuntime,
  type Value,
} from '@ligaxai/genui';

import type { GenUiHost } from './host';

export type Tone = (typeof TONES)[number];

export interface SurfaceContextValue {
  def: SurfaceDefinition;
  runtime: SurfaceRuntime;
  /** State, overrides and derived values together. */
  values: Record<string, Value>;
  /** Derived names that failed, with why. */
  errors: Record<string, string>;
  dispatch: (action: RuntimeAction) => void;
  /** The block is still arriving: missing children show placeholders. */
  streaming: boolean;
  host: GenUiHost;
  /** While streaming: the line still arriving (a `flow` previews its diagram from it). */
  pendingLine: string;
  /** The surface is drawn in the side panel (more room, no Expand). */
  inPanel: boolean;
  /** Open this surface in the side panel; absent when there is no panel or it is already there. */
  expand?: () => void;
}

export const SurfaceContext = React.createContext<SurfaceContextValue | null>(null);

export function useSurface(): SurfaceContextValue {
  const context = React.useContext(SurfaceContext);
  if (!context) throw new Error('A genui component rendered outside a surface');
  return context;
}

export function lookupIn(values: Record<string, Value>) {
  return (name: string): Value | undefined =>
    Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined;
}

/**
 * Resolvers bound to the surface's current values: `=expr` → its value, `{{expr}}` → filled text,
 * a tone (or an expression choosing one) → a known tone.
 */
export function useResolvers() {
  const { values } = useSurface();
  return React.useMemo(() => {
    const lookup = lookupIn(values);
    const value = (raw: unknown): Value | undefined => {
      if (typeof raw === 'string' && raw.startsWith('='))
        return tryEvaluate(raw.slice(1), lookup).value;
      if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'string')
        return raw;
      return undefined;
    };
    const text = (raw: unknown): string => {
      if (typeof raw !== 'string') return raw === undefined || raw === null ? '' : String(raw);
      if (raw.startsWith('=')) {
        const result = value(raw);
        return result === undefined ? '—' : String(result);
      }
      return renderTemplate(raw, lookup);
    };
    const tone = (raw: unknown, fallback: Tone = 'neutral'): Tone => {
      const resolved = typeof raw === 'string' && raw.startsWith('=') ? value(raw) : raw;
      return typeof resolved === 'string' && (TONES as readonly string[]).includes(resolved)
        ? (resolved as Tone)
        : fallback;
    };
    /**
     * A condition's three answers. `error` is not `false`: a rule that cannot be evaluated has not
     * passed — treating it as false showed "All checks pass" on a loan whose credit check had failed
     * (live on dev, 2026-11-15). A leading `=` is accepted, as everywhere else in the spec.
     */
    const check = (source: string | undefined): 'true' | 'false' | 'error' => {
      if (!source) return 'true';
      const expression = source.startsWith('=') ? source.slice(1) : source;
      const { value: result } = tryEvaluate(expression, lookup);
      if (result === undefined) return 'error';
      return Boolean(Array.isArray(result) ? result.length : result) ? 'true' : 'false';
    };
    /** For visibility (`if`): shown only when it evaluates true. */
    const condition = (source: string | undefined): boolean => check(source) === 'true';
    return { lookup, value, text, tone, condition, check };
  }, [values]);
}

/** Text and surface classes per tone — Volt step-11/strong text tokens on tinted surfaces (AA in both themes). */
export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-foreground',
  info: 'text-info-strong',
  success: 'text-success-strong',
  warning: 'text-warning-strong',
  danger: 'text-destructive-strong',
  brand: 'text-link',
};

export const TONE_SOFT: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-info/12 text-info-strong dark:bg-info/15',
  success: 'bg-success/12 text-success-strong dark:bg-success/15',
  warning: 'bg-warning/12 text-warning-strong dark:bg-warning/15',
  danger: 'bg-destructive/12 text-destructive-strong dark:bg-destructive/15',
  brand: 'bg-primary/10 text-link dark:bg-primary/18',
};

export const TONE_BAR: Record<Tone, string> = {
  neutral: 'bg-foreground/60',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  brand: 'bg-primary',
};
