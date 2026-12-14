import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * `/api/agent`: the recorded AG-UI stream, sent event by event with a short pause so it streams like
 * the live agent did. Set `AGUI_AGENT_URL` to proxy to a running AG-UI agent instead.
 */
function agent(): Plugin {
  return {
    name: 'agui-agent',
    configureServer(server) {
      server.middlewares.use('/api/agent', async (req, res) => {
        res.setHeader('content-type', 'text/event-stream');
        const live = process.env.AGUI_AGENT_URL;
        if (live) {
          const body = await new Promise<string>((resolve) => {
            let data = '';
            req.on('data', (c) => (data += c));
            req.on('end', () => resolve(data));
          });
          const upstream = await fetch(live, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body,
          });
          for await (const chunk of upstream.body!) res.write(chunk);
          return res.end();
        }
        const run =
          new URL(req.url ?? '', 'http://x').searchParams.get('run') === 'update'
            ? 'update'
            : 'create';
        const events = readFileSync(
          new URL(`./recorded/adk-${run}.sse`, import.meta.url),
          'utf8',
        ).split('\n\n');
        for (const event of events) {
          if (!event.trim()) continue;
          res.write(event + '\n\n');
          await new Promise((r) => setTimeout(r, 120));
        }
        res.end();
      });
    },
  };
}

export default defineConfig({ plugins: [agent()] });
