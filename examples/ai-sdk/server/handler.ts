/**
 * The server half, with the Vercel AI SDK: `streamText` with `genuiInstructions()` in the system
 * prompt, sent as the SDK's own UI message stream. Nothing LigaX-specific crosses the wire — the
 * browser reads that stream with `fromAiSdk`. Any AI SDK model works: a provider package, or a
 * gateway id string such as `'openai/gpt-5'`.
 */
import { streamText, type LanguageModel } from 'ai';

import { LIGAX_CATALOG } from '@ligaxai/genui';
import { genuiInstructions } from '@ligaxai/genui/server';

export const SYSTEM_PROMPT = `You are a helpful pricing assistant.\n\n${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`;

export async function handleChat(request: Request, model: LanguageModel): Promise<Response> {
  const { message } = (await request.json()) as { message: string };
  return streamText({ model, system: SYSTEM_PROMPT, prompt: message }).toUIMessageStreamResponse();
}
