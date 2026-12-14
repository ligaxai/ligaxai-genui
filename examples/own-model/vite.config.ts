import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

import { handleChat } from './server/handler';

/**
 * `/api/chat` runs the real server handler. With `MODEL_BASE_URL` and `MODEL_NAME` set it calls your
 * model; without them the handler's model call is answered from `recorded/openai-chat.sse`, so the
 * whole path (guidance, adapter, AG-UI stream) still runs.
 */
function chat(): Plugin {
  return {
    name: 'own-model',
    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res) => {
        const body = await new Promise<string>((resolve) => {
          let data = '';
          req.on('data', (c) => (data += c));
          req.on('end', () => resolve(data));
        });
        const live = process.env.MODEL_BASE_URL && process.env.MODEL_NAME;
        const recorded: typeof fetch = async () =>
          new Response(
            readFileSync(new URL('./recorded/openai-chat.sse', import.meta.url), 'utf8'),
          );
        const response = await handleChat(
          new Request('http://local/api/chat', { method: 'POST', body }),
          {
            MODEL_BASE_URL: process.env.MODEL_BASE_URL ?? 'http://recorded',
            MODEL_API_KEY: process.env.MODEL_API_KEY,
            MODEL_NAME: process.env.MODEL_NAME ?? 'recorded',
          },
          live ? fetch : recorded,
        );
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        for await (const chunk of response.body!) res.write(chunk);
        res.end();
      });
    },
  };
}

export default defineConfig({ plugins: [chat()] });
