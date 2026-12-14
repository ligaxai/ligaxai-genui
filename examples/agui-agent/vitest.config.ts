import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'example-agui-agent',
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    // The first render in a fresh jsdom is slow (module graph, React); the streams themselves are not.
    testTimeout: 20_000,
  },
});
