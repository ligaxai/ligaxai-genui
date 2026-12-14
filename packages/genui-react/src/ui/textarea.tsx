'use client';

import * as React from 'react';

import { cn } from './utils';

/**
 * The platform's textarea without its voice-input mic: a generated view's text box is not a place to
 * ship a speech dependency, and the host decides the page's input methods.
 */
export interface TextareaProps extends React.ComponentProps<'textarea'> {
  variant?: 'default' | 'plain';
}

export function Textarea({ className, variant = 'default', ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      data-variant={variant}
      className={cn(
        variant === 'default' && 'field-control field-control-textarea',
        variant === 'plain' &&
          'field-control-plain outline-none focus:outline-none focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  );
}
