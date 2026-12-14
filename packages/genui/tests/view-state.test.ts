import { describe, expect, it, vi } from 'vitest';
import { ligaxViewState, localViewState } from '../src/adapters';

const state = { overrides: { amount: 250000 }, ui: { tab: 'monthly' } };

function fakeFetch(responses: Response[]) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return responses.shift() ?? new Response('{}', { status: 500 });
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('ligaxViewState', () => {
  it('loads saved views and keeps only well-formed ones', async () => {
    const { fetch, calls } = fakeFetch([
      json({ object: 'ui_state', run_id: 'r1', surfaces: { loan: state, bad: { overrides: 1 } } }),
    ]);
    const views = ligaxViewState({
      url: '/api/ligax/runs/r1/ui_state',
      fetch,
      endUserId: 'officer 1',
    });
    expect(await views.load()).toEqual({ loan: state });
    expect(calls[0]!.url).toBe('/api/ligax/runs/r1/ui_state?end_user_id=officer%201');
  });

  it('a 404 is nothing saved; any other failure is an error', async () => {
    const { fetch } = fakeFetch([json({}, 404), json({}, 500)]);
    const views = ligaxViewState({ url: '/x', fetch });
    expect(await views.load()).toEqual({});
    await expect(views.load()).rejects.toThrow(/500/);
  });

  it('saves one view as the public API expects', async () => {
    const { fetch, calls } = fakeFetch([json({ object: 'ui_state', surfaces: { loan: state } })]);
    const views = ligaxViewState({
      url: 'https://enterprise.ligax.ai/api/public/v1/runs/r1/ui_state',
      fetch,
      headers: () => ({ Authorization: 'Bearer lgx_ct_abc' }),
    });
    await views.save('loan', state);
    const init = calls[0]!.init!;
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer lgx_ct_abc');
    expect(JSON.parse(String(init.body))).toEqual({ surface_id: 'loan', state });
  });

  it('a refused save rejects', async () => {
    const { fetch } = fakeFetch([json({ error: { code: 'ui_state_full' } }, 400)]);
    await expect(ligaxViewState({ url: '/x', fetch }).save('ninth', state)).rejects.toThrow(/400/);
  });

  it('refuses a secret key in a browser, before any request', async () => {
    const { fetch, calls } = fakeFetch([]);
    vi.stubGlobal('window', {});
    try {
      const views = ligaxViewState({
        url: '/x',
        fetch,
        headers: { Authorization: 'Bearer lgx_sk_live_abc' },
      });
      await expect(views.load()).rejects.toThrow(/secret key/);
      await expect(views.save('loan', state)).rejects.toThrow(/secret key/);
      expect(calls).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('localViewState', () => {
  it('keeps views per key on the device', async () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    };
    const a = localViewState('answer-a', storage);
    await a.save('loan', state);
    expect(await a.load()).toEqual({ loan: state });
    expect(await localViewState('answer-b', storage).load()).toEqual({});
    map.set('answer-c', 'not json');
    expect(await localViewState('answer-c', storage).load()).toEqual({});
  });
});
