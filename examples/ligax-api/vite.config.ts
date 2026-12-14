import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

import { handleChat } from './server/handler';

/**
 * `/api/chat` runs the real server route. With `LIGAX_BASE_URL`, `LIGAX_API_KEY` and `LIGAX_PROFILE_ID`
 * set it asks your LigaX agent; without them LigaX's answer comes from `recorded/run.sse`, so the whole
 * path (route, stream, renderer) still runs. The example's one user is `example-user`.
 */
function chat(): Plugin {
  return {
    name: 'ligax-api',
    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const body = await new Promise<string>((resolve) => {
          let data = '';
          req.on('data', (c) => (data += c));
          req.on('end', () => resolve(data));
        });
        const live =
          process.env.LIGAX_BASE_URL && process.env.LIGAX_API_KEY && process.env.LIGAX_PROFILE_ID;
        const recorded: typeof fetch = async () =>
          new Response(readFileSync(new URL('./recorded/run.sse', import.meta.url), 'utf8'), {
            headers: { 'content-type': 'text/event-stream', 'x-conversation-id': 'conv_recorded' },
          });
        const response = await handleChat(
          // The browser's own headers and host, so the route's cross-site check sees the real Origin:
          // with a real key set, another page open in the same browser must not be able to spend it.
          new Request(`http://${req.headers.host ?? 'localhost'}/api/chat`, {
            method: 'POST',
            headers: Object.entries(req.headers).flatMap(([name, value]) =>
              typeof value === 'string' ? [[name, value] as [string, string]] : [],
            ),
            body,
          }),
          live
            ? process.env
            : {
                LIGAX_BASE_URL: 'http://recorded',
                LIGAX_API_KEY: 'recorded',
                LIGAX_PROFILE_ID: 'prf_recorded',
              },
          async () => 'example-user',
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
