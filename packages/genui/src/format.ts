/**
 * How a value is written for a person: `fmt` names in a spec, resolved to `Intl` formatters.
 *
 * Currencies drop their minor units at a thousand and above — "₹16,396", not "₹16,396.27", which is
 * how the money in a calculator is read — and keep them below, where they carry meaning. `inr` always
 * uses Indian grouping (₹1,00,000) whatever the browser's locale, because that is what the code asks
 * for. A value that is not a finite number formats as "—", never as `NaN` or `Infinity`.
 *
 * Pure, and the `Intl` objects are cached: a slider drags through hundreds of values a second and
 * every stat on the surface formats on each one.
 */

import type { Value } from './expr/ast';

export const FORMAT_NAMES = [
  'num',
  'int',
  'pct',
  'ratio',
  'inr',
  'usd',
  'eur',
  'gbp',
  'aed',
  'sar',
  'compact',
  'date',
  'months',
  'years',
] as const;

const CURRENCY: Record<string, { code: string; locale?: string }> = {
  inr: { code: 'INR', locale: 'en-IN' },
  usd: { code: 'USD' },
  eur: { code: 'EUR' },
  gbp: { code: 'GBP', locale: 'en-GB' },
  aed: { code: 'AED' },
  sar: { code: 'SAR' },
};

export const EMPTY_VALUE = '—';

const cache = new Map<string, Intl.NumberFormat>();

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = cache.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(locale, options);
    } catch {
      // An unknown currency code or locale: fall back to a plain number rather than throw in render.
      formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
    }
    cache.set(key, formatter);
  }
  return formatter;
}

/** Whether `fmt` is a name this module understands (including `cur:XXX`). */
export function isFormatName(fmt: string): boolean {
  return (FORMAT_NAMES as readonly string[]).includes(fmt) || /^cur:[A-Za-z]{3}$/.test(fmt);
}

export function formatValue(value: Value | undefined, fmt?: string, locale = 'en-US'): string {
  if (value === undefined) return EMPTY_VALUE;
  if (Array.isArray(value)) return value.map((item) => formatValue(item, fmt, locale)).join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string') {
    if (fmt === 'date') return formatDate(value, locale);
    return value;
  }
  if (!Number.isFinite(value)) return EMPTY_VALUE;

  const currency = fmt ? (CURRENCY[fmt] ?? currencyCode(fmt)) : undefined;
  if (currency) {
    const big = Math.abs(value) >= 1000 || Number.isInteger(value);
    return numberFormat(currency.locale ?? locale, {
      style: 'currency',
      currency: currency.code,
      minimumFractionDigits: big ? 0 : 2,
      maximumFractionDigits: big ? 0 : 2,
    }).format(value);
  }

  switch (fmt) {
    case 'int':
      return numberFormat(locale, { maximumFractionDigits: 0 }).format(value);
    case 'pct':
      return `${numberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`;
    case 'ratio':
      return `${numberFormat(locale, { maximumFractionDigits: 1 }).format(value * 100)}%`;
    case 'compact':
      return numberFormat(locale, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(value);
    case 'date':
      return formatDate(value, locale);
    case 'months': {
      const n = Math.round(value);
      return `${numberFormat(locale, {}).format(n)} ${n === 1 ? 'month' : 'months'}`;
    }
    case 'years': {
      const n = Math.round(value * 10) / 10;
      return `${numberFormat(locale, { maximumFractionDigits: 1 }).format(n)} ${n === 1 ? 'year' : 'years'}`;
    }
    default:
      return numberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  }
}

function currencyCode(fmt: string): { code: string } | undefined {
  const match = /^cur:([A-Za-z]{3})$/.exec(fmt);
  return match ? { code: match[1].toUpperCase() } : undefined;
}

function formatDate(value: string | number, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
