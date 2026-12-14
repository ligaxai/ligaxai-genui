/**
 * The user-facing docs (the READMEs, docs/guides, the API reference and troubleshooting) are written
 * by hand, so these checks keep them true to the code:
 *
 * - every ```ligax-ui example parses against the LigaX catalogue with no issues, including one
 *   nested in a ````md fence;
 * - the guides' claim that a catalogue extending LIGAX_CATALOG is over LigaX's inline limit, and
 *   that one of only your own components fits, still holds;
 * - every name a code sample imports from a package is a real export of that entry point;
 * - every relative link, and every absolute link into this repository, names a file that exists,
 *   and a `#heading` anchor names a heading in it.
 *
 * A failure here means a reader would copy something that does not work.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

import * as core from '../src/index';
import { a2uiCatalog, defineCatalog, sanitizeInlineCatalog } from '../src/index';
import * as adapters from '../src/adapters/index';
import * as server from '../src/server/index';
import { z } from 'zod';

import { LIGAX_CATALOG } from '../src/catalog';
import { parseSurface } from '../src/parse-pure';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const REPO_URL = 'https://github.com/ligaxai/ligaxai-genui/blob/main/';

const DOCS = [
  'README.md',
  'packages/genui/README.md',
  'packages/genui-react/README.md',
  'docs/README.md',
  'docs/API.md',
  'docs/TROUBLESHOOTING.md',
  ...readdirSync(join(ROOT, 'docs/guides'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/guides/${f}`),
];

const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** Fenced code blocks with their language. Handles ```` fences around ``` examples. */
function codeBlocks(md: string): { lang: string; body: string }[] {
  const out: { lang: string; body: string }[] = [];
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const open = /^(`{3,})(\S*)\s*$/.exec(lines[i]!);
    if (!open) continue;
    const fence = open[1]!;
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length && lines[j] !== fence; j++) body.push(lines[j]!);
    const lang = open[2]!;
    out.push({ lang, body: body.join('\n') });
    // An example of a whole answer (```` ```md ````) holds its own fenced blocks: check those too.
    if (lang === 'md' || lang === 'markdown') out.push(...codeBlocks(body.join('\n')));
    i = j;
  }
  return out;
}

/** Names an entry file exports by name, types included, read from its source text. */
function namedExports(file: string): Set<string> {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const names = new Set<string>();
  for (const block of src.matchAll(/export\s*(?:type\s*)?\{([^}]*)\}/g))
    for (const part of block[1]!.split(','))
      names.add(
        part
          .replace(/^\s*type\s+/, '')
          .split(/\s+as\s+/)
          .pop()!
          .trim(),
      );
  names.delete('');
  return names;
}

/** Runtime exports (which follow `export *`) plus every named export, types included. */
const both = (runtime: object, file: string) =>
  new Set([...Object.keys(runtime), ...namedExports(file)]);

const ENTRY_EXPORTS: Record<string, Set<string>> = {
  '@ligaxai/genui': both(core, 'packages/genui/src/index.ts'),
  '@ligaxai/genui/server': both(server, 'packages/genui/src/server/index.ts'),
  '@ligaxai/genui/adapters': both(adapters, 'packages/genui/src/adapters/index.ts'),
  // Read from source: this suite runs without React.
  '@ligaxai/genui-react': namedExports('packages/genui-react/src/index.ts'),
};

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to dashes. */
function anchors(md: string): Set<string> {
  const out = new Set<string>();
  let inFence = false;
  for (const line of md.split('\n')) {
    if (/^`{3,}/.test(line)) inFence = !inFence;
    const h = !inFence && /^#{1,6}\s+(.*)$/.exec(line);
    if (!h) continue;
    out.add(
      h[1]!
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s/g, '-'),
    );
  }
  return out;
}

describe('user docs', () => {
  test('the docs contain ligax-ui examples, nested ones included', () => {
    const count = (file: string) =>
      codeBlocks(read(file)).filter(({ lang }) => lang === 'ligax-ui').length;
    expect(count('README.md')).toBeGreaterThan(0);
    expect(count('docs/guides/how-views-work.md')).toBeGreaterThan(0);
  });

  test('inline catalogue: only your own components fit; with extends: LIGAX_CATALOG it is refused', () => {
    const components = {
      OrderCard: {
        description: 'One customer order with its status and total.',
        props: z.object({ orderId: z.string(), status: z.enum(['pending', 'shipped']) }),
        actions: { track: 'Open the tracking page for this order.' },
      },
    };
    const own = defineCatalog({ id: 'example.com:shop/v1', components });
    const full = defineCatalog({ id: 'example.com:shop/v1', extends: LIGAX_CATALOG, components });
    expect(() => sanitizeInlineCatalog(a2uiCatalog(own))).not.toThrow();
    expect(() => sanitizeInlineCatalog(a2uiCatalog(full))).toThrow();
  });

  test.each(DOCS)('%s: every ligax-ui example parses with no issues', (file) => {
    for (const { lang, body } of codeBlocks(read(file))) {
      if (lang !== 'ligax-ui') continue;
      const def = parseSurface(body, { catalog: LIGAX_CATALOG });
      expect(def.issues, `${file}: ${JSON.stringify(def.issues)}`).toEqual([]);
    }
  });

  test.each(DOCS)('%s: code samples import only real exports', (file) => {
    for (const { lang, body } of codeBlocks(read(file))) {
      if (!['ts', 'tsx', 'js', 'jsx'].includes(lang)) continue;
      for (const m of body.matchAll(
        /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'(@ligaxai\/[^']+)'/g,
      )) {
        const exported = ENTRY_EXPORTS[m[2]!];
        expect(exported, `${file}: unknown entry point ${m[2]}`).toBeDefined();
        for (const raw of m[1]!.split(',')) {
          const name = raw
            .replace(/^\s*type\s+/, '')
            .split(/\s+as\s+/)[0]!
            .trim();
          if (name)
            expect(exported!.has(name), `${file}: ${m[2]} has no export ${name}`).toBe(true);
        }
      }
    }
  });

  test.each(DOCS)('%s: links name files and headings that exist', (file) => {
    const md = read(file);
    // Links in markdown and in the HTML <img src> / <a href> the README uses.
    const targets = [
      ...[...md.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]!),
      ...[...md.matchAll(/(?:src|href|srcset)="([^"]+)"/g)].map((m) => m[1]!),
    ];
    for (const target of targets) {
      let path: string;
      if (target.startsWith(REPO_URL)) path = target.slice(REPO_URL.length);
      else if (target.startsWith('https://raw.githubusercontent.com/ligaxai/ligaxai-genui/main/'))
        path = target.slice('https://raw.githubusercontent.com/ligaxai/ligaxai-genui/main/'.length);
      else if (/^[a-z]+:/i.test(target))
        continue; // another site
      else if (target.startsWith('#')) path = `${relative(ROOT, join(ROOT, file))}${target}`;
      else path = relative(ROOT, join(ROOT, dirname(file), target));

      const [filePart, anchor] = path.split('#') as [string, string | undefined];
      expect(
        existsSync(join(ROOT, filePart)),
        `${file}: ${target} → ${filePart} does not exist`,
      ).toBe(true);
      if (anchor && filePart.endsWith('.md'))
        expect(
          anchors(read(filePart)).has(anchor),
          `${file}: ${target} → no heading #${anchor} in ${filePart}`,
        ).toBe(true);
    }
  });
});
