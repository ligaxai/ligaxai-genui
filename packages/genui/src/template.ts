/**
 * `{{expression}}` inside text: "EMI is {{fmt(emi, 'inr')}}".
 *
 * A template whose expression fails shows "—" in its place rather than the raw braces: the person
 * should see that a value is missing, not the machinery that was meant to produce it.
 */

import type { Value } from './expr/ast';
import { tryEvaluate, type Lookup } from './expr/evaluate';
import { EMPTY_VALUE, formatValue } from './format';

const TEMPLATE = /\{\{([^{}]{1,500})\}\}/g;

export function hasTemplate(text: string): boolean {
  TEMPLATE.lastIndex = 0;
  return TEMPLATE.test(text);
}

/** The expressions a text holds, for compiling ahead of time. */
export function templateExpressions(text: string): string[] {
  return [...text.matchAll(TEMPLATE)].map((match) => match[1].trim());
}

export function renderTemplate(text: string, lookup: Lookup): string {
  if (!text.includes('{{')) return text;
  return text.replace(TEMPLATE, (_, source: string) => {
    const { value } = tryEvaluate(source.trim(), lookup);
    return value === undefined ? EMPTY_VALUE : displayValue(value);
  });
}

/** A value as text, with numbers given a sensible default format. */
export function displayValue(value: Value, fmt?: string): string {
  if (typeof value === 'string' && !fmt) return value;
  return formatValue(value, fmt);
}
