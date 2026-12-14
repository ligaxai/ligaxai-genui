import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __PKG_VERSION__: JSON.stringify('0.0.0-test') },
  test: {
    name: 'genui-react',
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
