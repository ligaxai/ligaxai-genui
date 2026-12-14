import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The theme's own type scale (`--text-*` in `src/styles/theme.css`), taught to tailwind-merge.
 *
 * **Without it `cn('text-caption', 'text-muted-foreground')` returned `text-muted-foreground`.**
 * tailwind-merge knows Tailwind's built-in sizes; an unknown `text-<name>` looks like a colour to it,
 * so the size was treated as a colour conflict and dropped — every caption that also set a colour
 * silently rendered at its parent's size (the goal thread's status lines came out larger than the
 * replies they sat under). Naming the scale here makes a size and a colour merge as a size and a
 * colour.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'tiny',
            'caption',
            'mono',
            'body-sm',
            'body',
            'body-l',
            'lead',
            'h1',
            'h2',
            'h3',
            'h4',
            'display-l',
            'display-xl',
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
