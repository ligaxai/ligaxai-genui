import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

import { handleChat } from './server/handler';
import { recordedModel } from './server/recorded-model';

/**
 * `/api/chat` runs the real handler. With `AI_MODEL` set (a gateway id such as `openai/gpt-5`, with
 * `AI_GATEWAY_API_KEY`) it calls that model; without it the recorded answer stands in for the model.
 */
function chat(): Plugin {
  return {
    name: 'ai-sdk',
    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res) => {
        const body = await new Promise<string>((resolve) => {
          let data = '';
          req.on('data', (c) => (data += c));
          req.on('end', () => resolve(data));
        });
        const model =
          process.env.AI_MODEL ??
          recordedModel(readFileSync(new URL('./recorded/answer.md', import.meta.url), 'utf8'));
        const response = await handleChat(
          new Request('http://local/api/chat', { method: 'POST', body }),
          model,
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
