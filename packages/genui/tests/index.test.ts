import { describe, expect, it } from 'vitest';
import { PROTOCOLS, VERSION } from '../src/index.js';

describe('@ligaxai/genui scaffold', () => {
  it('exposes its version and protocol versions', () => {
    expect(VERSION).toBe('0.0.0-test');
    expect(PROTOCOLS).toEqual({ a2ui: '1.0', agui: '1.0' });
  });
});
