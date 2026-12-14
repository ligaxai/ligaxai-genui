/**
 * The `genui` command's dispatcher. Only `init` exists today; anything else prints the help.
 * Kept apart from `bin.ts` so tests can call it without a process to exit.
 */

import { createInterface } from 'node:readline/promises';

import { INIT_HELP, runInit, type Output, type Prompt } from './init';

const HELP = `Usage: npx @ligaxai/genui <command>

Commands:
  init    Set up interactive answers in a Next.js or React app (run "init --help" for options)
`;

/** A prompt on the terminal; null when stdin is not a terminal (then the defaults are used). */
function terminalPrompt(): { prompt: Prompt; close: () => void } | null {
  if (!process.stdin.isTTY) return null;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return {
    prompt: (question, fallback) => rl.question(`${question}${fallback ? ` (${fallback})` : ''}: `),
    close: () => rl.close(),
  };
}

export async function main(
  argv: readonly string[],
  options: { cwd?: string; stdout?: Output } = {},
): Promise<number> {
  const out = options.stdout ?? { write: (text: string) => process.stdout.write(text) };
  const [command, ...rest] = argv;
  if (command !== 'init') {
    out.write(
      command === undefined || command === '--help' || command === '-h'
        ? HELP
        : `Unknown command "${command}".\n\n${HELP}`,
    );
    return command === undefined || command === '--help' || command === '-h' ? 0 : 1;
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    out.write(INIT_HELP);
    return 0;
  }
  const terminal = rest.includes('--yes') || rest.includes('-y') ? null : terminalPrompt();
  try {
    return await runInit({
      cwd: options.cwd ?? process.cwd(),
      argv: rest,
      stdout: out,
      ...(terminal ? { prompt: terminal.prompt } : {}),
    });
  } finally {
    terminal?.close();
  }
}
