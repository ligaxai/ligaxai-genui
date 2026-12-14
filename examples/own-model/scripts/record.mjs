// Captures a real stream from your model into recorded/openai-chat.sse (raw SSE, unchanged).
//   MODEL_BASE_URL=… MODEL_NAME=… MODEL_API_KEY=… node scripts/record.mjs "your question"
// Uses the handler's own system prompt (build the packages first: pnpm -w build).
import { writeFileSync } from 'node:fs';
import { LIGAX_CATALOG } from '@ligaxai/genui';
import { genuiInstructions } from '@ligaxai/genui/server';

const base = process.env.MODEL_BASE_URL?.replace(/\/$/, '');
if (!base || !process.env.MODEL_NAME) throw new Error('set MODEL_BASE_URL and MODEL_NAME');
const response = await fetch(`${base}/chat/completions`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(process.env.MODEL_API_KEY ? { authorization: `Bearer ${process.env.MODEL_API_KEY}` } : {}),
  },
  body: JSON.stringify({
    model: process.env.MODEL_NAME,
    stream: true,
    messages: [
      {
        role: 'system',
        content: `You are a helpful lending assistant.\n\n${genuiInstructions({ catalogs: [LIGAX_CATALOG] })}`,
      },
      {
        role: 'user',
        content: process.argv[2] ?? 'Can I afford a ₹6 lakh loan on ₹1 lakh a month?',
      },
    ],
  }),
});
writeFileSync(new URL('../recorded/openai-chat.sse', import.meta.url), await response.text());
console.log('recorded', response.status);
