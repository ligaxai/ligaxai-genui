import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Tests import the source, so the build-time constant needs a value here too.
  define: { __PKG_VERSION__: JSON.stringify('0.0.0-test') },
  test: {
    name: 'genui',
    environment: 'node',
    // The chunking test re-parses every fixture split at every character (by design); node:test, where
    // it grew up, has no timeout. CI's Windows runner is the slowest, hence the room.
    testTimeout: 60_000,
    include: ['tests/**/*.test.ts'],
  },
});
