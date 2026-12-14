/**
 * `genui init`: set up interactive answers in an existing Next.js (App Router) or React app.
 *
 * It writes a server route (where the keys stay), a chat component that draws the answers, and, when
 * asked to wrap the app's own components, a draft catalogue read from their props. It never overwrites
 * a file unless told to (`--force`), never touches a real `.env*` file (only `.env.example`, with names
 * and no values), and installs nothing: it prints the `pnpm add` line instead.
 *
 * Everything is reachable without a terminal (`prompt` and `stdout` are injectable, every question has a
 * flag), so it is tested from source and can run in scripts.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';

import { globalStylesheets, unlayeredResets } from './css-reset';
import { exportStyle, findPropsDeclaration, type DraftComponent } from './props';
import {
  DEFAULT_ENV,
  catalogFile,
  chatFile,
  envNamesFor,
  routeFile,
  type EnvNames,
  type Source,
  type WrappedComponent,
} from './templates';

export type Prompt = (question: string, defaultValue: string) => Promise<string>;

export interface Output {
  write(text: string): unknown;
}

export interface InitOptions {
  /** Where the command runs; `--cwd` is resolved against it. */
  cwd: string;
  /** The arguments after `init`. */
  argv: readonly string[];
  /** Asks one question; the default answer is used when absent and `--yes` is not set. */
  prompt?: Prompt;
  stdout?: Output;
}

export const INIT_HELP = `Usage: npx @ligaxai/genui init [options]

Set up interactive answers in a Next.js (App Router) or React app: a server route, a chat component,
and (optionally) a draft catalogue of your own components.

Options:
  --source <ligax|ag-ui|model>  Where answers come from (default: ligax)
  --wrap <path>                 A component file whose XProps to draft a catalogue entry from (repeatable)
  --yes, -y                     Accept every default; ask nothing
  --force                       Overwrite files that already exist (otherwise they are skipped)
  --cwd <dir>                   The app's folder (default: the current folder)
  --help, -h                    Show this help
`;

const SOURCES: readonly Source[] = ['ligax', 'ag-ui', 'model'];
const ENV_NAME = /^[A-Z_][A-Z0-9_]*$/;

interface Flags {
  help: boolean;
  yes: boolean;
  force: boolean;
  source?: Source;
  wrap: string[];
  cwd?: string;
}

class UsageError extends Error {}

function parseFlags(argv: readonly string[]): Flags {
  const flags: Flags = { help: false, yes: false, force: false, wrap: [] };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i]!;
    const eq = raw.startsWith('--') ? raw.indexOf('=') : -1;
    const name = eq > 0 ? raw.slice(0, eq) : raw;
    const value = () => {
      if (eq > 0) return raw.slice(eq + 1);
      const next = argv[++i];
      if (next === undefined || next.startsWith('-'))
        throw new UsageError(`${name} needs a value.`);
      return next;
    };
    if (name === '--help' || name === '-h') flags.help = true;
    else if (name === '--yes' || name === '-y') flags.yes = true;
    else if (name === '--force') flags.force = true;
    else if (name === '--cwd') flags.cwd = value();
    else if (name === '--wrap') flags.wrap.push(value());
    else if (name === '--source') {
      const source = value();
      if (!SOURCES.includes(source as Source))
        throw new UsageError(`--source must be one of ${SOURCES.join(', ')} (got "${source}").`);
      flags.source = source as Source;
    } else throw new UsageError(`Unknown option "${raw}". Run with --help to see the options.`);
  }
  return flags;
}

interface Project {
  root: string;
  kind: 'next' | 'react';
  /** `src/` or '' — where components and the catalogue go. */
  base: string;
  /** Next.js App Router folder (`app` or `src/app`), when there is one. */
  appDir?: string;
  /** Why a Next.js app fell back to the plain React layout. */
  note?: string;
}

function detect(root: string): Project {
  const pkgPath = join(root, 'package.json');
  if (!existsSync(pkgPath))
    throw new UsageError(
      `No package.json in ${root}. Run this in your app's folder, or pass --cwd.`,
    );
  let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  try {
    pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as typeof pkg;
  } catch {
    throw new UsageError(`${pkgPath} is not valid JSON.`);
  }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const appDir = ['src/app', 'app'].find((dir) => existsSync(join(root, dir)));
  if ('next' in deps) {
    if (appDir)
      return { root, kind: 'next', appDir, base: appDir.startsWith('src/') ? 'src/' : '' };
    return {
      root,
      kind: 'react',
      base: existsSync(join(root, 'src')) ? 'src/' : '',
      note: 'Next.js found but no app/ folder (App Router), so the route is written as an example to mount yourself.',
    };
  }
  if ('react' in deps)
    return { root, kind: 'react', base: existsSync(join(root, 'src')) ? 'src/' : '' };
  throw new UsageError(
    'Neither Next.js nor React is in package.json. genui init sets up a Next.js (App Router) or React app.',
  );
}

/** An import specifier from one project file to another, without the extension. */
function importFrom(fromFile: string, toFile: string): string {
  let path = relative(dirname(fromFile), toFile).split(sep).join('/');
  path = path.slice(0, path.length - extname(path).length);
  return path.startsWith('.') ? path : `./${path}`;
}

/** The env names in a `.env.example`, whatever their values. */
function envNamesIn(text: string): Set<string> {
  const names = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (match) names.add(match[1]!);
  }
  return names;
}

export async function runInit(options: InitOptions): Promise<number> {
  const out = options.stdout ?? { write: (text: string) => process.stdout.write(text) };
  const say = (line = '') => out.write(`${line}\n`);
  try {
    return await init(options, say);
  } catch (error) {
    if (error instanceof UsageError) {
      say(`genui init: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

async function init(options: InitOptions, say: (line?: string) => void): Promise<number> {
  const flags = parseFlags(options.argv);
  if (flags.help) {
    say(INIT_HELP);
    return 0;
  }
  const root = resolve(options.cwd, flags.cwd ?? '.');
  const project = detect(root);

  // Questions: a flag answers one, `--yes` takes every default, otherwise the prompt asks.
  const prompt = options.prompt;
  const ask = async (question: string, fallback: string) =>
    flags.yes || !prompt ? fallback : (await prompt(question, fallback)).trim() || fallback;
  const askEnv = async (label: string, fallback: string) => {
    const answer = await ask(`Env name for ${label}`, fallback);
    // Next.js inlines NEXT_PUBLIC_* into the browser bundle: never a home for a key, and nothing the
    // generated routes read belongs in the page.
    if (/^NEXT_PUBLIC_/.test(answer)) {
      say(`  "${answer}" would be sent to the browser (NEXT_PUBLIC_); using ${fallback}.`);
      return fallback;
    }
    if (ENV_NAME.test(answer)) return answer;
    say(`  "${answer}" is not an env name (A-Z, 0-9, _); using ${fallback}.`);
    return fallback;
  };

  say(
    project.kind === 'next'
      ? `Next.js App Router app (${project.appDir}/).`
      : `React app${project.note ? ` — ${project.note}` : '.'}`,
  );

  let source = flags.source;
  while (!source) {
    const answer = (
      await ask('Where do answers come from? ligax | ag-ui | model', 'ligax')
    ).toLowerCase();
    if (SOURCES.includes(answer as Source)) source = answer as Source;
    else if (flags.yes || !prompt) source = 'ligax';
    else say(`  Choose one of ${SOURCES.join(', ')}.`);
  }

  const env: EnvNames = structuredClone(DEFAULT_ENV);
  if (source === 'ligax') {
    env.ligax.baseUrl = await askEnv('the LigaX URL', env.ligax.baseUrl);
    env.ligax.apiKey = await askEnv('the LigaX API key', env.ligax.apiKey);
    env.ligax.profileId = await askEnv('the LigaX API profile id', env.ligax.profileId);
  } else if (source === 'ag-ui') {
    env.agUi.url = await askEnv('the AG-UI agent URL', env.agUi.url);
  } else {
    env.model.baseUrl = await askEnv('the model base URL', env.model.baseUrl);
    env.model.apiKey = await askEnv('the model API key', env.model.apiKey);
    env.model.name = await askEnv('the model name', env.model.name);
  }

  let wrapPaths = flags.wrap;
  if (!wrapPaths.length && !flags.yes && prompt) {
    const wrap = await ask('Wrap your existing components? (y/N)', 'n');
    if (/^y(es)?$/i.test(wrap)) {
      const paths = await ask('Component file paths, separated by commas', '');
      wrapPaths = paths
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
    }
  }

  // Where things go.
  const chatPath = `${project.base}components/genui-chat.tsx`;
  const catalogPath = `${project.base}genui/catalog.ts`;
  const routePath =
    project.kind === 'next'
      ? `${project.appDir}/api/genui/route.ts`
      : `${project.base}genui/server-route.example.ts`;

  // Read the wrapped components' props.
  const wrapped: WrappedComponent[] = [];
  for (const path of wrapPaths) {
    const abs = resolve(root, path);
    const file = relative(root, abs).split(sep).join('/');
    if (!existsSync(abs)) {
      say(`  Skipped ${path}: no such file.`);
      continue;
    }
    const text = readFileSync(abs, 'utf8');
    const stem = basename(abs, extname(abs));
    const draft: DraftComponent | null = findPropsDeclaration(text, stem);
    if (!draft) {
      say(`  Skipped ${file}: no \`interface XProps\` or \`type XProps = { … }\` found.`);
      continue;
    }
    if (wrapped.some((w) => w.draft.name === draft.name)) {
      say(`  Skipped ${file}: ${draft.name} is already wrapped from another file.`);
      continue;
    }
    wrapped.push({
      draft,
      file,
      importPath: importFrom(chatPath, file),
      exportStyle: exportStyle(text, draft.name),
    });
  }
  const wrap = wrapped.length > 0;

  const files: { path: string; content: string }[] = [
    {
      path: routePath,
      content: routeFile({
        source,
        env,
        flavour: project.kind === 'next' ? 'next' : 'example',
        ...(wrap ? { catalogImport: importFrom(routePath, catalogPath) } : {}),
      }),
    },
    {
      path: chatPath,
      content: chatFile({
        source,
        useClient: project.kind === 'next',
        wrapped,
        ...(wrap ? { catalogImport: importFrom(chatPath, catalogPath) } : {}),
      }),
    },
  ];
  if (wrap) files.push({ path: catalogPath, content: catalogFile(wrapped.map((w) => w.draft)) });

  const written: string[] = [];
  const skipped: string[] = [];
  for (const file of files) {
    const abs = join(root, file.path);
    if (existsSync(abs) && !flags.force) {
      skipped.push(file.path);
      continue;
    }
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, file.content);
    written.push(file.path);
  }

  // `.env.example` only: names, no values. Real `.env*` files are the developer's to fill.
  const envNames = envNamesFor(source, env);
  const examplePath = join(root, '.env.example');
  const existing = existsSync(examplePath) ? readFileSync(examplePath, 'utf8') : null;
  const present = envNamesIn(existing ?? '');
  const missing = envNames.filter((name) => !present.has(name));
  if (missing.length) {
    const block = `# @ligaxai/genui (server only: never prefix these with NEXT_PUBLIC_)\n${missing.map((n) => `${n}=`).join('\n')}\n`;
    const separator =
      existing === null || existing === '' ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
    writeFileSync(examplePath, `${existing ?? ''}${separator}${block}`);
  }

  say();
  for (const path of written) say(`  wrote    ${path}`);
  for (const path of skipped) say(`  skipped  ${path} (already exists; --force to overwrite)`);
  if (missing.length)
    say(`  ${existing === null ? 'created' : 'updated'}  .env.example (${missing.join(', ')})`);

  // An unlayered `* { padding: 0; margin: 0 }` (create-next-app's default) strips every view's spacing:
  // the package's styles are layered and lose to it. Reported with its one-line fix, never rewritten.
  const resets = globalStylesheets(project.kind, project.base, project.appDir).flatMap((path) => {
    // Advisory only: a stylesheet that cannot be read never fails the command after it has written.
    try {
      const abs = join(root, path);
      return existsSync(abs)
        ? unlayeredResets(readFileSync(abs, 'utf8')).map((rule) => ({ path, rule }))
        : [];
    } catch {
      return [];
    }
  });
  for (const { path, rule } of resets) {
    say();
    say(`  note     ${path}: \`${rule} { ... }\` resets padding/margin outside any @layer, so it`);
    say(
      '           removes the spacing inside every view. Wrap that rule in `@layer base { ... }`.',
    );
  }

  // Next steps, short.
  const envFile = project.kind === 'next' ? '.env.local' : 'your server environment';
  const steps = [
    'pnpm add @ligaxai/genui @ligaxai/genui-react zod',
    `Set ${envNames.join(', ')} in ${envFile} (names are in .env.example; keep the key on the server).`,
  ];
  if (project.kind === 'next') {
    const page = `${project.appDir}/page.tsx`;
    steps.push(
      `Show the chat: in ${page} (or any page), \`import { GenUiChat } from '${importFrom(page, chatPath)}';\` and render <GenUiChat />.`,
    );
  } else {
    steps.push(
      `Serve ${routePath} at POST /api/genui from your server (this app has no server routes of its own).`,
      `Show the chat: \`import { GenUiChat } from '${importFrom(`${project.base}App.tsx`, chatPath)}';\` and render <GenUiChat /> (path shown from ${project.base}App.tsx).`,
    );
  }
  if (wrap)
    steps.push(`Review ${catalogPath}: it is a draft. Write the descriptions and fill every TODO.`);
  if (source === 'ligax')
    steps.push('Turn on interactive answers on the LigaX API profile, or answers stay plain text.');
  say();
  say('Next steps:');
  steps.forEach((step, i) => say(`  ${i + 1}. ${step}`));
  return 0;
}
