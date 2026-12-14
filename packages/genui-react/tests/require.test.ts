/**
 * A CommonJS host (the platform's `tsx --test` suite, any Node script) loads the package through
 * `require`. A CommonJS build once handed react-markdown's whole namespace over as its default export,
 * so the first markdown part threw "element type is invalid": this loads the built package the way
 * such a host does and draws markdown.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const CWD = existsSync('packages/genui-react') ? 'packages/genui-react' : '.';

describe('a CommonJS host', () => {
  test('require() loads the build and markdown draws', () => {
    const script = `
      const React = require('react');
      const { renderToStaticMarkup } = require('react-dom/server');
      const { GenUiMessage } = require('@ligaxai/genui-react');
      process.stdout.write(renderToStaticMarkup(React.createElement(GenUiMessage, { text: 'Hello **there**' })));
    `;
    const html = execFileSync(process.execPath, ['-e', script], { cwd: CWD, encoding: 'utf8' });
    expect(html).toMatch(/<strong>there<\/strong>/);
    // A fresh Node loading the whole build: seconds when the full suite runs alongside it.
  }, 30_000);
});
