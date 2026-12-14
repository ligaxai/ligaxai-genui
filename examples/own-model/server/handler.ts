/**
 * The server half, for any OpenAI-compatible model (vLLM, Ollama, LM Studio, OpenRouter, a gateway):
 *
 * 1. the system prompt gets `genuiInstructions()` — what the model needs to draw;
 * 2. the model's stream comes back through `fromModelStream`;
 * 3. `createUiStream` turns it into AG-UI events (views also as A2UI surfaces), sent as SSE.
 *
 * The browser reads it with `fromAgUi`. Keys stay here, on the server.
 */
import { LIGAX_CATALOG } from '@ligaxai/genui';
import { fromModelStream } from '@ligaxai/genui/adapters';
import { createUiStream, genuiInstructions, toSseStream } from '@ligaxai/genui/server';

export interface ModelEnv {
  MODEL_BASE_URL: string;
  MODEL_API_KEY?: string | undefined;
  MODEL_NAME: string;
}

export const SYSTEM_PROMPT = `You are a helpful lending assistant.\n\n${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`;

export async function handleChat(
  request: Request,
  env: ModelEnv,
  fetchModel: typeof fetch = fetch,
): Promise<Response> {
  const { message } = (await request.json()) as { message: string };
  const upstream = await fetchModel(`${env.MODEL_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(env.MODEL_API_KEY ? { authorization: `Bearer ${env.MODEL_API_KEY}` } : {}),
    },
    body: JSON.stringify({
      model: env.MODEL_NAME,
      stream: true,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message },
      ],
    }),
  });
  if (!upstream.ok || !upstream.body)
    return new Response(JSON.stringify({ error: `model returned ${upstream.status}` }), {
      status: 502,
    });
  return new Response(toSseStream(createUiStream(fromModelStream(upstream))), {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
  });
}
