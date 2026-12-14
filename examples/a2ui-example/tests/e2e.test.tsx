/**
 * AT-5 (a): official A2UI v1.0 examples, unchanged, drawn by the same library the platform uses.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { clearSurfaceStores } from '@ligaxai/genui-react';

import { App } from '../src/App';

afterEach(() => {
  cleanup();
  clearSurfaceStores();
});

describe('official A2UI examples', () => {
  test('flight status: data-bound text and formatted dates', () => {
    render(<App />);
    expect(screen.getByText('OS 87')).toBeTruthy();
    expect(screen.getByText('On Time')).toBeTruthy();
    expect(screen.getAllByText('Dec 15, 2025').length).toBeGreaterThan(0);
    expect(screen.queryByText(/could not be shown/)).toBeNull();
  });

  test('switching to the coffee order: a list template and currency', () => {
    render(<App />);
    fireEvent.change(screen.getByRole('combobox', { name: /Example/ }), {
      target: { value: 'Coffee order' },
    });
    expect(screen.getByText('Sunrise Coffee')).toBeTruthy();
    expect(screen.getByText('Oat Milk Latte')).toBeTruthy();
    expect(screen.getByText('Chocolate Croissant')).toBeTruthy();
    expect(screen.getByText('$11.66')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Purchase' })).toBeTruthy();
  });

  test('account balance', () => {
    render(<App initial="Account balance" />);
    expect(screen.getByText('Primary Checking')).toBeTruthy();
    // LigaX's money style shows whole units from 1,000 up; the A2UI value is 12458.32.
    expect(screen.getByText('$12,458')).toBeTruthy();
  });
});
