/**
 * The server half for a LigaX agent: the route `genui init` writes for LigaX, with the caller check
 * filled in. It holds the key, so it is the only thing that talks to LigaX.
 *
 * 1. Refuse a cross-site POST and anyone not signed in (an open route lets anyone spend the key).
 * 2. Start a streamed run of the API profile, naming the signed-in user (`end_user`) so LigaX keeps
 *    each user's conversations apart, and asking for views (`ui`). LigaX adds the drawing guidance on
 *    its side; neither it nor the key ever reaches the browser.
 * 3. Pass the run's event stream through as it is. The page reads it with `fromLigaxRun`.
 */
import { askEventForModel, parseAskEvent } from '@ligaxai/genui';

export interface LigaxEnv {
  LIGAX_BASE_URL?: string | undefined;
  LIGAX_API_KEY?: string | undefined;
  LIGAX_PROFILE_ID?: string | undefined;
}

const fail = (message: string, status: number) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** A browser POST from another site carries an Origin that is not this one. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function handleChat(
  request: Request,
  env: LigaxEnv,
  /** Who is asking, from your session. The example has one fixed user. */
  currentUserId: (request: Request) => Promise<string | null>,
  fetchLigax: typeof fetch = fetch,
): Promise<Response> {
  if (!sameOrigin(request)) return fail('Cross-site request refused.', 403);
  const userId = await currentUserId(request);
  if (!userId) return fail('Sign in first.', 401);
  const { LIGAX_BASE_URL: baseUrl, LIGAX_API_KEY: apiKey, LIGAX_PROFILE_ID: profileId } = env;
  if (!baseUrl || !apiKey || !profileId)
    return fail(
      'Set LIGAX_BASE_URL, LIGAX_API_KEY and LIGAX_PROFILE_ID in the server environment.',
      503,
    );

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 8000)
    return fail('Send { "message": "…" } (up to 8000 characters).', 400);
  // A button pressed in a view: checked here and written for the model on the server.
  let input = message;
  if (body?.ask !== undefined) {
    const parsed = parseAskEvent(body.ask);
    if ('error' in parsed) return fail(`The view's event was refused: ${parsed.error}`, 400);
    input = `${askEventForModel(parsed.event)}\n\n${message}`;
  }
  const conversationId = typeof body?.conversationId === 'string' ? body.conversationId : undefined;

  const upstream = await fetchLigax(`${baseUrl.replace(/\/+$/, '')}/api/public/v1/runs`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body: JSON.stringify({
      profile_id: profileId,
      input,
      mode: 'stream',
      end_user: { id: userId },
      ...(conversationId ? { conversation_id: conversationId } : {}),
      // The LigaX components. If the API profile has interactive answers off, the answer is plain text.
      ui: { mode: 'auto' },
    }),
  });
  if (!upstream.ok || !upstream.body) {
    // LigaX's own error wording is safe to show; nothing of the key is in it.
    const err = (await upstream.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    return fail(err?.error?.message ?? `LigaX answered ${upstream.status}.`, 502);
  }
  const headers = new Headers({ 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  for (const name of ['x-run-id', 'x-conversation-id']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { headers });
}
