/**
 * The renderer, moved from ligax-enterprise (`src/components/genui/genui-renderer.test.ts`), plus
 * the library's own rules (M4): the boundary, the catalogue/renderer agreement, unknown types, the
 * link and image allow-lists.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { LIGAX_CATALOG, parseSurface } from '@ligaxai/genui';

import {
  GenUiHostProvider,
  GenUiProvider,
  GenUiSurface,
  LIGAX_RENDERERS,
  clearSurfaceStores,
  type GenUiHost,
} from '../src/index';
import { storeFor } from '../src/renderer/surface-store';

// jsdom serves the test module from an http: URL, so paths come from the package root instead.
const ROOT = existsSync('packages/genui-react') ? 'packages/genui-react' : '.';
const SRC = join(ROOT, 'src');
const CORE_SRC = join(ROOT, '../genui/src');
const FIXTURES = join(ROOT, '../genui/tests/__fixtures__');
const fixture = (name: string) => readFileSync(join(FIXTURES, name), 'utf8');

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesUnder(join(dir, entry.name))
      : /\.tsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  );
}

const ssr = (source: string, host: Partial<GenUiHost> = {}, complete = true) => {
  clearSurfaceStores();
  return renderToStaticMarkup(
    <GenUiHostProvider host={{ scope: 'test', ...host }}>
      <GenUiSurface source={source} complete={complete} />
    </GenUiHostProvider>,
  );
};

const lines = (...rows: object[]) => rows.map((row) => JSON.stringify(row)).join('\n');

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

describe('the package boundary', () => {
  test('nothing renders model text as HTML or evaluates code', () => {
    for (const file of [...filesUnder(SRC), ...filesUnder(CORE_SRC)]) {
      const source = readFileSync(file, 'utf8');
      expect(/dangerouslySetInnerHTML/.test(source), file).toBe(false);
      expect(/\beval\(|new Function\(/.test(source), file).toBe(false);
    }
  });

  test('the core imports no React and no DOM', () => {
    // `src/cli/` is the `init` command, a separate Node bin: its templates are app code written out as
    // strings (they import React on purpose), and nothing in the core bundle imports them.
    for (const file of filesUnder(CORE_SRC).filter((f) => !/[\\/]src[\\/]cli[\\/]/.test(f))) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/from '([^']+)'/g))
        expect(
          ['react', 'react-dom'].includes(match[1]!) || match[1]!.startsWith('react/'),
          file,
        ).toBe(false);
      expect(/\bdocument\.|\bwindow\./.test(source), file).toBe(false);
    }
  });

  test('the renderer imports only its own files, the core and its declared dependencies', () => {
    const pkg = JSON.parse(readFileSync(join(SRC, '../package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      peerDependencies: Record<string, string>;
    };
    const allowed = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)];
    for (const file of filesUnder(SRC)) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/from '([^']+)'/g)) {
        const spec = match[1]!;
        if (spec.startsWith('.')) continue;
        const name = spec.startsWith('@')
          ? spec.split('/').slice(0, 2).join('/')
          : spec.split('/')[0]!;
        expect(allowed, `${file} imports ${spec}`).toContain(name);
      }
    }
  });
});

describe('the catalogue and the renderer agree', () => {
  test('every LigaX type has a renderer, and every renderer a LigaX type', () => {
    expect(Object.keys(LIGAX_RENDERERS).sort()).toEqual([...LIGAX_CATALOG.types].sort());
  });
});

describe('server render of every fixture', () => {
  test('the underwriting lab shows its title, inputs, computed figures and verdict', () => {
    const html = ssr(fixture('underwriting-lab.jsonl'));
    expect(html).toMatch(/Underwriting decision lab/);
    expect(html).toMatch(/Monthly eligible income/);
    expect(html, 'the EMI is computed').toMatch(/₹16,396/);
    expect(html, 'the FOIR is computed').toMatch(/26\.4%/);
    expect(html).toMatch(/Credit score below sample policy minimum/);
    expect(html).not.toMatch(/Total monthly obligations exceed/);
    expect(html).toMatch(/role="meter"/);
    expect(html).not.toMatch(/aria-label="Undo"/);
    expect(html).not.toMatch(/aria-label="Reset"/);
  });

  test('every fixture renders without throwing', () => {
    for (const file of readdirSync(FIXTURES).filter((f) => f.endsWith('.jsonl')))
      expect(() => ssr(fixture(file)), file).not.toThrow();
  });

  test('a half-written view shows its layout with placeholders, not errors', () => {
    const partial = fixture('underwriting-lab.jsonl').split('\n').slice(0, 5).join('\n');
    const html = ssr(partial, {}, false);
    expect(html).toMatch(/Underwriting decision lab/);
    expect(html).toMatch(/aria-busy="true"/);
    expect(html).not.toMatch(/could not be shown/);
    expect(html).toMatch(/min-height:640px/);
  });

  test('a credential field is never drawn', () => {
    expect(ssr(fixture('malformed.jsonl'))).not.toMatch(/Enter your password/);
  });
});

describe('a type nobody draws', () => {
  test('says it could not show that part, and the rest of the view still draws', () => {
    // A host catalogue type with no renderer: the parser accepts it, the renderer has nothing for it.
    const html = ssr(
      lines(
        { v: 1, id: 'v', title: 'Mixed' },
        { id: 'root', t: 'stack', c: ['h', 'x'] },
        { id: 'h', t: 'heading', text: 'Still here' },
        { id: 'x', t: 'nonsense' },
      ),
    );
    expect(html).toMatch(/Still here/);
    expect(html).toMatch(/could not be shown/);
  });
});

describe('saving view state never loops (live on dev, 2026-11-15)', () => {
  test('the save effect depends on the state, never on the host callback', () => {
    const source = readFileSync(join(SRC, 'renderer/GenUiSurface.tsx'), 'utf8');
    expect(source).toMatch(/onPersistRef\.current = host\.onPersist;/);
    expect(source).toMatch(/\}, \[runtime, store\]\);/);
    expect(source).not.toMatch(/\[runtime, onPersist, store\]/);
    expect(source).toMatch(/if \(key === store\.lastSaved\(\)\) return;/);
  });

  test('a restored state counts as already saved; a new one does not', () => {
    const def = parseSurface(
      '{"v":1,"id":"s","state":{"a":1}}\n{"id":"x","t":"slider","bind":"a","label":"A","min":0,"max":9}',
    );
    const store = storeFor('scope', 'm1', 's');
    store.seed(def, { overrides: { a: 4 }, ui: {} });
    expect(store.lastSaved()).toBe(JSON.stringify({ overrides: { a: 4 }, ui: {} }));
    store.dispatch(def, { type: 'set', key: 'a', value: 5 });
    expect(JSON.stringify({ overrides: store.get().overrides, ui: store.get().ui })).not.toBe(
      store.lastSaved(),
    );
  });
});

describe('checklists never report a pass they could not check (live on dev, 2026-11-15)', () => {
  test('a rule written with a leading "=" is evaluated', () => {
    const html = ssr(
      '{"v":1,"id":"s","state":{"score":590}}\n{"id":"c","t":"checklist","items":[{"text":"Credit score is below the 640 minimum.","when":"=score < 640"}],"pass":"All checks pass."}',
    );
    expect(html).toMatch(/Credit score is below the 640 minimum/);
    expect(html).not.toMatch(/All checks pass/);
  });

  test('a rule that cannot be evaluated shows as unchecked, and there is no pass line', () => {
    const html = ssr(
      '{"v":1,"id":"s","state":{"score":590}}\n{"id":"c","t":"checklist","items":[{"text":"Score below minimum.","when":"creditScore < 640"}],"pass":"All checks pass."}',
    );
    expect(html).toMatch(/Could not check: <\/span>Score below minimum/);
    expect(html).not.toMatch(/All checks pass/);
  });
});

describe('links', () => {
  const view = lines(
    { v: 1, id: 'links' },
    {
      id: 'root',
      t: 'actions',
      items: [
        { label: 'Docs', do: 'link', href: 'https://docs.example.com/a' },
        { label: 'Elsewhere', do: 'link', href: 'https://evil.example.net/x' },
      ],
    },
  );

  test('a link off the allow-list cannot open, and says why', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <GenUiProvider scope="t" allowedLinkHosts={['docs.example.com']}>
        <GenUiSurface source={view} complete />
      </GenUiProvider>,
    );
    const elsewhere = screen.getByRole('button', { name: /Elsewhere/ });
    expect(
      elsewhere.getAttribute('title') ?? elsewhere.getAttribute('aria-disabled') ?? '',
    ).toBeTruthy();
    fireEvent.click(elsewhere);
    expect(screen.queryByText(/Open evil\.example\.net\?/)).toBeNull();
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  test('a link on the list opens after a confirmation that names the site', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <GenUiProvider scope="t" allowedLinkHosts={['*.example.com']}>
        <GenUiSurface source={view} complete />
      </GenUiProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Docs/ }));
    expect(screen.getByText(/Open docs\.example\.com\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Open$/ }));
    expect(open).toHaveBeenCalledWith(
      'https://docs.example.com/a',
      '_blank',
      'noopener,noreferrer',
    );
    open.mockRestore();
  });

  test('markdown links to sites off the list are plain text', () => {
    const html = ssr(
      lines(
        { v: 1, id: 'md' },
        {
          id: 'root',
          t: 'md',
          text: '[ok](https://docs.example.com) [no](https://evil.example.net) [js](javascript:alert(1))',
        },
      ),
      { allowedLinkHosts: ['docs.example.com'] },
    );
    expect(html).toMatch(/href="https:\/\/docs\.example\.com"/);
    expect(html).not.toMatch(/evil\.example\.net/);
    expect(html).not.toMatch(/javascript:/);
  });
});

describe('images and media', () => {
  const a2uiImage = (url: string) =>
    lines({ v: 1, id: 'img' }, { id: 'root', t: 'image', url, alt: 'A chart of rates' });

  test('an image is not loaded by default: the alt text stands in', () => {
    const html = ssr(a2uiImage('https://cdn.example.com/rates.png'));
    expect(html).not.toMatch(/<img/);
    expect(html).toMatch(/A chart of rates/);
  });

  test('an image from an allowed host loads, without a referrer', () => {
    const html = ssr(a2uiImage('https://cdn.example.com/rates.png'), {
      allowedImageHosts: ['cdn.example.com'],
    });
    expect(html).toMatch(/<img[^>]+src="https:\/\/cdn\.example\.com\/rates\.png"/);
    expect(html).toMatch(/referrerPolicy="no-referrer"|referrerpolicy="no-referrer"/);
  });

  test('a markdown image never loads', () => {
    const html = ssr(
      lines(
        { v: 1, id: 'md' },
        { id: 'root', t: 'md', text: '![x](https://cdn.example.com/p.png)' },
      ),
      { allowedImageHosts: ['cdn.example.com'] },
    );
    expect(html).not.toMatch(/<img/);
  });
});

describe('two providers on one page', () => {
  test('each draws with its own renderers', async () => {
    const view = lines({ v: 1, id: 'h' }, { id: 'root', t: 'heading', text: 'Title' });
    function Shout({ node }: { node: { props: Record<string, unknown> } }) {
      return <p>{String(node.props.text).toUpperCase()}!</p>;
    }
    await act(async () => {
      render(
        <>
          <GenUiProvider scope="a">
            <GenUiSurface source={view} complete />
          </GenUiProvider>
          <GenUiProvider scope="b" renderers={{ heading: Shout as never }}>
            <GenUiSurface source={view} complete />
          </GenUiProvider>
        </>,
      );
    });
    expect(screen.getByText('Title')).toBeTruthy();
    expect(screen.getByText('TITLE!')).toBeTruthy();
  });
});
