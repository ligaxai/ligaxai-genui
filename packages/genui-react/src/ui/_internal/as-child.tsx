'use client';

import * as React from 'react';
import { mergeProps } from '@base-ui/react/merge-props';

/**
 * The `asChild` seam between Radix's composition model and Base UI's.
 *
 * Radix composed with `asChild` (the child element *is* the rendered element); Base UI composes with
 * a `render` prop (the element to render, with the part's own children inside it). Business code
 * uses `asChild` in 117 places, so the wrappers in `ui/` keep accepting it and translate here —
 * one seam instead of 117 edits, and the two models never leak into a page.
 */

type AnyElement = React.ReactElement<Record<string, unknown>>;

/**
 * Split a Radix-style `asChild` child into Base UI's `render` element + inner children.
 *
 * `<Trigger asChild><Link href="/x">Go</Link></Trigger>` becomes
 * `<Trigger render={<Link href="/x" />}>Go</Trigger>`. The element is re-created *without* its
 * children on purpose: if the render element kept them and the part also passed `children`, the
 * two would race, and which one wins is an implementation detail of `mergeProps`.
 */
export function splitAsChild(
  asChild: boolean | undefined,
  children: React.ReactNode,
): {
  render?: React.ReactElement;
  children: React.ReactNode;
  nativeButton: boolean;
} {
  if (!asChild || !React.isValidElement(children)) {
    return { children, nativeButton: true };
  }
  const element = children as AnyElement;
  const { children: inner, ...rest } = element.props;
  // A string tag tells us exactly what is rendered. For a component we cannot know, so an `href`
  // is taken as "this is a link" — `next/link` and `<a>` are the two non-button composables in
  // this codebase, and both carry one.
  const nativeButton =
    typeof element.type === 'string' ? element.type === 'button' : !('href' in rest);
  return {
    render: React.createElement(element.type, { ...rest, key: element.key }),
    children: inner as React.ReactNode,
    nativeButton,
  };
}

/**
 * Drop-in for `@radix-ui/react-slot`'s `Slot` for the wrappers that are plain HTML (Button, Badge,
 * Item, Breadcrumb…): renders the single child with the slot's props merged in. Child props win
 * on conflict; `className` concatenates; event handlers both run (child's first).
 */
export function Slot({ children, ...slotProps }: React.PropsWithChildren<Record<string, unknown>>) {
  // A Client Component child written in a *Server* Component (`<Button asChild><Link>` in a
  // page) reaches the client as a lazy Flight reference, not an element, and its props cannot
  // be read synchronously. `React.Children.only` would fail with a message that names none of
  // this; say what to do instead: put the variant classes on the element itself
  // (`<Link className={buttonVariants({ size })}>`), which is the idiomatic server-safe form.
  if (!React.isValidElement(children)) {
    throw new Error(
      '`asChild` needs a single element created on the client. From a Server Component, pass the ' +
        'variant classes to the element directly (e.g. `<Link className={buttonVariants({ size })}>`) ' +
        'instead of wrapping it in `asChild`.',
    );
  }
  const element = children as AnyElement;
  const merged = mergeProps(slotProps, element.props);
  return React.createElement(element.type, { ...merged, key: element.key });
}
