#!/usr/bin/env node
/**
 * `npx @ligaxai/genui init`: the published bin. The shebang above is kept by the bundler at the top of
 * `dist/cli.mjs`; all the work is in `main.ts`.
 */
import { main } from './main';

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`genui: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  },
);
