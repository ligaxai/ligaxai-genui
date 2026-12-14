/**
 * `genui init` (R8), run from source against throwaway apps in a temp folder: what it detects, the
 * files it writes for each source, that it never overwrites without `--force`, that `.env.example`
 * gets names and never values, and the catalogue it drafts from a component's props.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { unlayeredResets } from '../src/cli/css-reset';
import { findPropsDeclaration } from '../src/cli/props';
import { runInit, type Prompt } from '../src/cli/init';
import { main } from '../src/cli/main';

const made: string[] = [];

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'genui-init-'));
  made.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const nextApp = (extra: Record<string, string> = {}) =>
  app({
    'package.json': JSON.stringify({ dependencies: { next: '16.0.0', react: '19.0.0' } }),
    'src/app/page.tsx': 'export default function Page() { return null; }\n',
    ...extra,
  });

async function run(cwd: string, argv: string[], prompt?: Prompt) {
  let output = '';
  const code = await runInit({
    cwd,
    argv,
    stdout: { write: (text: string) => (output += text) },
    ...(prompt ? { prompt } : {}),
  });
  return { code, output };
}

const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

afterEach(() => {
  for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
});

/**
 * The generated route, run: its library import pointed at the source, written beside the project, and
 * imported. Proves the caller check and the ask handling by behaviour, not by reading the text.
 */
async function loadRoute(root: string, path: string, edit: (source: string) => string = (x) => x) {
  const src = pathToFileURL(join(__dirname, '..', 'src', 'index.ts')).href;
  const text = edit(read(root, path)).replace("from '@ligaxai/genui'", `from '${src}'`);
  const file = pathToFileURL(join(root, `route-under-test-${Date.now()}.ts`)).href;
  writeFileSync(new URL(file), text);
  return (await import(file)) as { POST: (request: Request) => Promise<Response> };
}

describe('genui init — the generated route refuses who it should', () => {
  const ENV = ['LIGAX_BASE_URL', 'LIGAX_API_KEY', 'LIGAX_PROFILE_ID'] as const;
  afterEach(() => {
    for (const name of ENV) delete process.env[name];
    vi.unstubAllGlobals();
  });

  test('until currentUserId is filled in, every request is 401 and nothing reaches LigaX', async () => {
    const root = nextApp();
    await run(root, ['--yes']);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    process.env.LIGAX_BASE_URL = 'https://ligax.test';
    process.env.LIGAX_API_KEY = 'test-key-name-only';
    process.env.LIGAX_PROFILE_ID = 'prf_test';
    const { POST } = await loadRoute(root, 'src/app/api/genui/route.ts');
    const res = await POST(
      new Request('https://app.test/api/genui', {
        method: 'POST',
        body: JSON.stringify({ message: 'hi' }),
      }),
    );
    expect(res.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('a cross-site POST is 403; a signed-in user runs as their own end user, ask values written server-side', async () => {
    const root = nextApp();
    await run(root, ['--yes']);
    const sent: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)));
        return new Response('data: {}\n\n', { headers: { 'x-run-id': 'r1' } });
      }),
    );
    process.env.LIGAX_BASE_URL = 'https://ligax.test';
    process.env.LIGAX_API_KEY = 'test-key-name-only';
    process.env.LIGAX_PROFILE_ID = 'prf_test';
    const { POST } = await loadRoute(root, 'src/app/api/genui/route.ts', (text) =>
      text.replace('return null; // TODO', "return 'user-42'; // TODO"),
    );

    const cross = await POST(
      new Request('https://app.test/api/genui', {
        method: 'POST',
        headers: { origin: 'https://evil.test' },
        body: JSON.stringify({ message: 'hi' }),
      }),
    );
    expect(cross.status).toBe(403);

    const ask = {
      surfaceId: 'loan',
      sourceId: 'next',
      action: 'Recommend next steps',
      values: { months: 72 },
    };
    const ok = await POST(
      new Request('https://app.test/api/genui', {
        method: 'POST',
        headers: { origin: 'https://app.test' },
        body: JSON.stringify({ message: 'Recommend next steps', ask }),
      }),
    );
    expect(ok.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.end_user).toEqual({ id: 'user-42' });
    expect(String(sent[0]!.input)).toContain('months');
    expect(String(sent[0]!.input)).toContain('72');

    const bad = await POST(
      new Request('https://app.test/api/genui', {
        method: 'POST',
        body: JSON.stringify({ message: 'x', ask: { nonsense: true } }),
      }),
    );
    expect(bad.status).toBe(400);
  });

  test('a NEXT_PUBLIC_ env name is refused', async () => {
    const root = nextApp();
    const answers = ['ligax', 'LIGAX_BASE_URL', 'NEXT_PUBLIC_LIGAX_API_KEY'];
    const { output } = await run(root, [], async () => answers.shift() ?? '');
    expect(output).toContain('would be sent to the browser');
    expect(read(root, 'src/app/api/genui/route.ts')).toContain('process.env.LIGAX_API_KEY');
  });
});

describe('genui init — Next.js', () => {
  test('ligax: route, chat and .env.example names with no values', async () => {
    const root = nextApp();
    const { code, output } = await run(root, ['--yes']);
    expect(code).toBe(0);

    const route = read(root, 'src/app/api/genui/route.ts');
    expect(route).toContain("import { askEventForModel, parseAskEvent } from '@ligaxai/genui';");
    expect(route).toContain('export async function POST(request: Request)');
    expect(route).toContain('end_user: { id: userId }');
    expect(route).toContain('process.env.LIGAX_BASE_URL');
    expect(route).toContain('process.env.LIGAX_API_KEY');
    expect(route).toContain('process.env.LIGAX_PROFILE_ID');
    expect(route).toContain('/api/public/v1/runs');
    expect(route).toContain("mode: 'stream'");
    expect(route).toContain("ui: { mode: 'auto' }");
    expect(route).not.toContain('NEXT_PUBLIC_LIGAX');

    const chat = read(root, 'src/components/genui-chat.tsx');
    expect(chat.startsWith("'use client';")).toBe(true);
    expect(chat).toContain("import { fromLigaxRun } from '@ligaxai/genui/adapters';");
    expect(chat).toContain("from '@ligaxai/genui-react';");
    expect(chat).toContain("import '@ligaxai/genui-react/styles.css';");
    expect(chat).toContain("'/api/genui'");
    expect(chat).not.toContain('process.env');

    const env = read(root, '.env.example');
    expect(env).toMatch(/^LIGAX_BASE_URL=$/m);
    expect(env).toMatch(/^LIGAX_API_KEY=$/m);
    expect(env).toMatch(/^LIGAX_PROFILE_ID=$/m);
    // Names only: every assignment is empty.
    for (const line of env.split('\n').filter((l) => l.includes('='))) expect(line).toMatch(/=$/);
    expect(existsSync(join(root, '.env'))).toBe(false);
    expect(existsSync(join(root, '.env.local'))).toBe(false);

    expect(output).toContain('pnpm add @ligaxai/genui @ligaxai/genui-react zod');
    expect(output).toContain("import { GenUiChat } from '../components/genui-chat'");
  });

  test('ag-ui: forwards to the agent URL; the page reads AG-UI', async () => {
    const root = app({
      'package.json': JSON.stringify({ dependencies: { next: '16.0.0' } }),
      'app/layout.tsx': '',
    });
    const { code } = await run(root, ['--yes', '--source', 'ag-ui']);
    expect(code).toBe(0);
    const route = read(root, 'app/api/genui/route.ts');
    expect(route).toContain('process.env.AGUI_URL');
    expect(route).toContain('forwardedProps');
    const chat = read(root, 'components/genui-chat.tsx');
    expect(chat).toContain("import { agUiActionInput, fromAgUi } from '@ligaxai/genui/adapters';");
    expect(read(root, '.env.example')).toBe(
      '# @ligaxai/genui (server only: never prefix these with NEXT_PUBLIC_)\nAGUI_URL=\n',
    );
  });

  test('model: your own model through createUiStream, with names asked for', async () => {
    const root = nextApp({ '.env.example': 'DATABASE_URL=\nMODEL_NAME=\n' });
    const answers: Record<string, string> = {
      'Env name for the model base URL': 'OLLAMA_URL',
      'Env name for the model API key': 'not a name',
    };
    const asked: string[] = [];
    const { code, output } = await run(root, ['--source=model'], async (question, fallback) => {
      asked.push(question);
      return answers[question] ?? fallback;
    });
    expect(code).toBe(0);
    expect(asked).toContain('Wrap your existing components? (y/N)');
    const route = read(root, 'src/app/api/genui/route.ts');
    expect(route).toContain(
      "import { createUiStream, genuiInstructions, toSseStream } from '@ligaxai/genui/server';",
    );
    expect(route).toContain("import { fromModelStream } from '@ligaxai/genui/adapters';");
    expect(route).toContain('process.env.OLLAMA_URL');
    expect(route).toContain('process.env.MODEL_API_KEY');
    expect(route).toContain('process.env.MODEL_NAME');
    expect(output).toContain('"not a name" is not an env name');
    expect(read(root, 'src/components/genui-chat.tsx')).toContain('fromAgUi(response)');
    // Existing names are kept and not repeated.
    const env = read(root, '.env.example');
    expect(env.startsWith('DATABASE_URL=\nMODEL_NAME=\n\n# @ligaxai/genui')).toBe(true);
    expect(env.match(/MODEL_NAME=/g)).toHaveLength(1);
    expect(env).toMatch(/^OLLAMA_URL=$/m);
  });

  test('an existing file is skipped without --force, overwritten with it', async () => {
    const root = nextApp({ 'src/app/api/genui/route.ts': '// mine\n' });
    const first = await run(root, ['--yes']);
    expect(first.code).toBe(0);
    expect(read(root, 'src/app/api/genui/route.ts')).toBe('// mine\n');
    expect(first.output).toContain('skipped  src/app/api/genui/route.ts');
    expect(existsSync(join(root, 'src/components/genui-chat.tsx'))).toBe(true);

    const forced = await run(root, ['--yes', '--force']);
    expect(forced.code).toBe(0);
    expect(read(root, 'src/app/api/genui/route.ts')).toContain('export async function POST');
    // A second run adds no env names twice.
    expect(read(root, '.env.example').match(/LIGAX_API_KEY=/g)).toHaveLength(1);
  });
});

const PRODUCT_CARD = `import * as React from 'react';

/** A product tile. */
export interface ProductCardProps {
  title: string;
  price: number;
  inStock?: boolean;
  badge: 'new' | 'sale' | "limited";
  tags: string[];
  sizes?: Array<'S' | 'M' | 'L'>;
  rating: number | undefined;
  image: { src: string; alt: string };
  onBuy: () => void;
}

export function ProductCard({ title }: ProductCardProps) {
  return <div>{title}</div>;
}
`;

describe('genui init — wrap your components', () => {
  test('reads ProductCardProps tolerantly', () => {
    const draft = findPropsDeclaration(PRODUCT_CARD, 'ProductCard')!;
    expect(draft.name).toBe('ProductCard');
    const byName = Object.fromEntries(draft.props.map((p) => [p.name, p]));
    expect(byName.title).toMatchObject({ zod: 'z.string()', optional: false });
    expect(byName.price).toMatchObject({ zod: 'z.number()', optional: false });
    expect(byName.inStock).toMatchObject({ zod: 'z.boolean()', optional: true });
    expect(byName.badge!.zod).toBe("z.enum(['new', 'sale', 'limited'])");
    expect(byName.tags!.zod).toBe('z.array(z.string())');
    expect(byName.sizes).toMatchObject({ zod: "z.array(z.enum(['S', 'M', 'L']))", optional: true });
    expect(byName.rating).toMatchObject({ zod: 'z.number()', optional: true });
    expect(byName.image).toMatchObject({
      zod: 'z.unknown()',
      todo: '{ src: string; alt: string }',
    });
    expect(byName.onBuy!.zod).toBe('z.unknown()');
  });

  test('--wrap drafts a catalogue, and the route and chat use it', async () => {
    const root = nextApp({ 'src/components/ProductCard.tsx': PRODUCT_CARD });
    const { code, output } = await run(root, [
      '--yes',
      '--wrap',
      'src/components/ProductCard.tsx',
      '--wrap',
      'src/components/Missing.tsx',
    ]);
    expect(code).toBe(0);
    expect(output).toContain('Skipped src/components/Missing.tsx: no such file.');

    const catalog = read(root, 'src/genui/catalog.ts');
    expect(catalog).toContain('DRAFT — review before use');
    expect(catalog).toContain("import { LIGAX_CATALOG, defineCatalog } from '@ligaxai/genui';");
    expect(catalog).toContain("import { z } from 'zod';");
    expect(catalog).toContain('ProductCard: {');
    expect(catalog).toContain("description: 'TODO: describe ProductCard.'");
    expect(catalog).toContain('title: z.string(),');
    expect(catalog).toContain('inStock: z.boolean().optional(),');
    expect(catalog).toContain("badge: z.enum(['new', 'sale', 'limited']),");
    expect(catalog).toMatch(/image: z\.unknown\(\), \/\/ TODO/);
    expect(catalog).toContain('export const appCatalog = defineCatalog(');

    const route = read(root, 'src/app/api/genui/route.ts');
    expect(route).toContain(
      "import { LIGAX_CATALOG_ID, a2uiCatalog, askEventForModel, parseAskEvent } from '@ligaxai/genui';",
    );
    expect(route).toContain("import { appComponents } from '../../../genui/catalog';");
    expect(route).toContain('inline_catalog:');

    const chat = read(root, 'src/components/genui-chat.tsx');
    expect(chat).toContain("import { appCatalog } from '../genui/catalog';");
    expect(chat).toContain("import { ProductCard } from './ProductCard';");
    expect(chat).toContain('catalog={appCatalog}');
    expect(chat).toContain('components={COMPONENTS}');
  });

  test('the drafted catalogue is valid: it loads and defines the component', async () => {
    const root = nextApp({ 'src/components/ProductCard.tsx': PRODUCT_CARD });
    await run(root, ['--yes', '--wrap', 'src/components/ProductCard.tsx']);
    // Evaluate the drafted entries with the real defineCatalog and zod.
    const { z } = await import('zod');
    const { defineCatalog } = await import('../src/define-catalog');
    const { LIGAX_CATALOG } = await import('../src/catalog');
    const source = read(root, 'src/genui/catalog.ts')
      .replace(/^import .*$/gm, '')
      .replace(/^export /gm, '')
      .replace(/\/\*\*[\s\S]*?\*\//g, '');
    const build = new Function(
      'z',
      'defineCatalog',
      'LIGAX_CATALOG',
      `${source}\nreturn appCatalog;`,
    ) as (...args: unknown[]) => { get(type: string): unknown };
    const catalog = build(z, defineCatalog, LIGAX_CATALOG);
    expect(catalog.get('ProductCard')).toBeTruthy();
  });
});

describe('genui init — other apps', () => {
  test('plain React (Vite): the chat plus an example server route', async () => {
    const root = app({
      'package.json': JSON.stringify({
        dependencies: { react: '19.0.0' },
        devDependencies: { vite: '8' },
      }),
      'src/main.tsx': '',
    });
    const { code, output } = await run(root, ['--yes', '--source', 'model']);
    expect(code).toBe(0);
    const chat = read(root, 'src/components/genui-chat.tsx');
    expect(chat.startsWith("'use client'")).toBe(false);
    expect(chat).toContain('export function GenUiChat()');
    const example = read(root, 'src/genui/server-route.example.ts');
    expect(example).toContain('export async function POST(request: Request)');
    expect(example).toContain('process.env.MODEL_BASE_URL');
    expect(existsSync(join(root, 'src/app'))).toBe(false);
    expect(output).toContain('Serve src/genui/server-route.example.ts at POST /api/genui');
  });

  test('no package.json → a plain error and a non-zero exit', async () => {
    const root = app({});
    const { code, output } = await run(root, ['--yes']);
    expect(code).toBe(1);
    expect(output).toContain('No package.json');
  });

  test('neither Next nor React → a plain error and a non-zero exit', async () => {
    const root = app({ 'package.json': JSON.stringify({ dependencies: { express: '5' } }) });
    const { code, output } = await run(root, ['--yes']);
    expect(code).toBe(1);
    expect(output).toContain('Neither Next.js nor React');
    expect(existsSync(join(root, '.env.example'))).toBe(false);
  });

  test('--cwd, --help and bad flags', async () => {
    const root = nextApp();
    const parent = dirname(root);
    expect((await run(parent, ['--yes', '--cwd', root])).code).toBe(0);
    expect(existsSync(join(root, 'src/app/api/genui/route.ts'))).toBe(true);

    const help = await run(root, ['--help']);
    expect(help.code).toBe(0);
    expect(help.output).toContain('--source <ligax|ag-ui|model>');

    const bad = await run(root, ['--source', 'openai']);
    expect(bad.code).toBe(1);
    expect(bad.output).toContain('--source must be one of');

    let out = '';
    expect(await main(['nope'], { cwd: root, stdout: { write: (t: string) => (out += t) } })).toBe(
      1,
    );
    expect(out).toContain('Unknown command');
  });
});

describe('genui init — a global reset that would strip every view’s spacing', () => {
  // create-next-app's default globals.css, as generated on 2026-12-10.
  const NEXT_DEFAULT = `:root {\n  --background: #ffffff;\n}\n\n* {\n  box-sizing: border-box;\n  padding: 0;\n  margin: 0;\n}\n\nhtml,\nbody {\n  max-width: 100vw;\n}\n`;

  test('an unlayered * reset is found; a layered one, other selectors and at-rules are not', () => {
    expect(unlayeredResets(NEXT_DEFAULT)).toEqual(['*']);
    expect(unlayeredResets('*, *::before, *::after { margin: 0 }')).toEqual([
      '*, *::before, *::after',
    ]);
    expect(unlayeredResets('@layer base { * { padding: 0; margin: 0; } }')).toEqual([]);
    expect(unlayeredResets('* { box-sizing: border-box; }')).toEqual([]);
    expect(unlayeredResets('.card * { margin: 0 }')).toEqual([]);
    expect(unlayeredResets('@media (min-width: 1px) { * { margin: 0 } }')).toEqual([]);
    expect(unlayeredResets('/* * { margin: 0 } */ body { margin: 0 }')).toEqual([]);
    expect(unlayeredResets('@import "x.css";\n* { padding: 0 }')).toEqual(['*']);
  });

  test('common reset variants are found; pseudo-element-only and nested rules are not', () => {
    expect(unlayeredResets('* { all: unset }')).toEqual(['*']);
    expect(
      unlayeredResets(
        '*:where(:not(html, iframe, canvas, img, svg, video)) { all: unset; display: revert }',
      ),
    ).toEqual(['*:where(:not(html, iframe, canvas, img, svg, video))']);
    expect(unlayeredResets('* { margin-block: 0; padding-inline: 0 }')).toEqual(['*']);
    expect(unlayeredResets(':where(*) { margin: 0 }')).toEqual([':where(*)']);
    expect(unlayeredResets('html * { padding: 0 }')).toEqual(['html *']);
    expect(unlayeredResets('*::before, *::after { margin: 0 }')).toEqual([]);
    expect(unlayeredResets('*:focus { padding: 0 }')).toEqual([]);
    expect(unlayeredResets('* { & > p { margin: 0 } }')).toEqual([]);
  });

  test('init notes the reset and its one-line fix, and leaves the stylesheet untouched', async () => {
    const root = nextApp({ 'src/app/globals.css': NEXT_DEFAULT });
    const { code, output } = await run(root, ['--yes']);
    expect(code).toBe(0);
    expect(output).toContain(
      'src/app/globals.css: `* { ... }` resets padding/margin outside any @layer',
    );
    expect(output).toContain('Wrap that rule in `@layer base { ... }`');
    expect(read(root, 'src/app/globals.css')).toBe(NEXT_DEFAULT);
  });

  test('no note once the reset is layered', async () => {
    const root = nextApp({
      'src/app/globals.css': '@layer base { * { padding: 0; margin: 0; } }\n',
    });
    const { output } = await run(root, ['--yes']);
    expect(output).not.toContain('@layer base { ... }');
  });
});
