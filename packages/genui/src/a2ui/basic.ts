/**
 * The A2UI basic catalogue, drawn with our components.
 *
 * Most basic components have a direct LigaX equivalent (Text → md, Row/Column/List → stack, Card →
 * card, Tabs → tabs, TextField → text/number, CheckBox → checkbox, ChoicePicker → select/segmented,
 * Slider → slider, DateTimeInput → date, Button → an actions row, Divider → divider). Four have none,
 * so they get bridge types here: `image`, `icon`, `media` (Video, AudioPlayer) and `modal`. They are
 * `surfaceOnly`: drawn when an A2UI agent sends them, never taught to our models.
 *
 * Remote media is a leak channel (an image URL can carry data out), so the renderer loads none of it
 * unless the host lists the host name in `allowedImageHosts`; the schema here only insists on https.
 */

import { z } from 'zod';

import type { CatalogEntry } from '../catalog';

const https = z.union([
  z
    .string()
    .max(2000)
    .regex(/^https:\/\//i, 'media must be https'),
  z.string().regex(/^=/, 'an expression starts with "="'),
]);
const label = z.string().max(200);

export const BRIDGE_ENTRIES: readonly CatalogEntry[] = [
  {
    type: 'image',
    category: 'content',
    summary: 'An image (A2UI basic Image). Drawn only from hosts the app allows.',
    sig: 'url alt? fit? variant?',
    props: z.object({
      url: https,
      alt: label.optional(),
      fit: z.enum(['contain', 'cover', 'fill', 'none', 'scaleDown']).optional(),
      variant: z
        .enum(['icon', 'avatar', 'smallFeature', 'mediumFeature', 'largeFeature', 'header'])
        .optional(),
    }),
    surfaceOnly: true,
  },
  {
    type: 'icon',
    category: 'content',
    summary: 'A named icon (A2UI basic Icon).',
    sig: 'name',
    props: z.object({ name: z.string().max(60) }),
    surfaceOnly: true,
  },
  {
    type: 'media',
    category: 'content',
    summary:
      'A video or audio player (A2UI basic Video, AudioPlayer). Drawn only from hosts the app allows.',
    sig: 'kind url poster? alt?',
    props: z.object({
      kind: z.enum(['video', 'audio']),
      url: https,
      poster: https.optional(),
      alt: label.optional(),
    }),
    surfaceOnly: true,
  },
  {
    type: 'modal',
    category: 'layout',
    summary:
      'A trigger that opens content in a dialog (A2UI basic Modal): c is [trigger, content].',
    sig: 'c',
    props: z.object({ c: z.array(z.string()).min(1).max(2) }),
    container: 'c',
    surfaceOnly: true,
  },
];
