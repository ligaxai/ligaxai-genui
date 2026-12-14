import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GenUiVersion, PROTOCOLS } from '../src/index.js';

describe('@ligaxai/genui-react scaffold', () => {
  it('re-exports the core and renders a component', () => {
    expect(PROTOCOLS.a2ui).toBe('1.0');
    render(<GenUiVersion />);
    expect(screen.getByText(/^genui /)).toBeTruthy();
  });
});
