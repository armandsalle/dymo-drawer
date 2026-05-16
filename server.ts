import { getRequestListener, serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createServer as createHttpServer } from 'node:http';
import { Hono } from 'hono';
import { z } from 'zod';
import { generateColoringImage } from './lib/ai.ts';

const app = new Hono();
const port = Number(process.env.PORT || 3010);
const isProduction = process.env.NODE_ENV === 'production';

const generateSchema = z.object({
  prompt: z.string().min(1).max(240),
  theme: z.enum(['kawaii', 'space', 'dinosaurs', 'flowers', 'mandala', 'vehicles', 'pirates', 'christmas', 'halloween']),
  complexity: z.enum(['very simple', 'simple', 'medium']).default('simple'),
  labelWidthMm: z.number().min(20).max(120).default(57),
  labelHeightMm: z.number().min(10).max(80).default(32),
});

app.post('/api/generate-image', async (c) => {
  try {
    if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY manquant');
    const input = generateSchema.parse(await c.req.json());
    const imageBase64 = await generateColoringImage(input);
    return c.json({ imageBase64 });
  } catch (error: unknown) {
    const message = error instanceof z.ZodError
      ? error.issues.map((issue) => issue.message).join(', ')
      : error instanceof Error
        ? error.message
        : String(error);

    return c.json({ error: message || 'Erreur génération image' }, 400);
  }
});

if (isProduction) {
  app.use('/assets/*', serveStatic({ root: './dist' }));
  app.use('/*', serveStatic({ root: './dist' }));

  serve({ fetch: app.fetch, port }, () => {
    console.log(`App + API: http://localhost:${port}`);
    console.log('DYMO Web Service attendu: https://127.0.0.1:41951');
  });
} else {
  const honoListener = getRequestListener(app.fetch);
  let vite: Awaited<ReturnType<typeof import('vite').createServer>>;

  const server = createHttpServer((req, res) => {
    if (req.url?.startsWith('/api/')) {
      honoListener(req, res);
      return;
    }

    vite.middlewares(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
  });

  const { createServer: createViteServer } = await import('vite');
  vite = await createViteServer({
    appType: 'spa',
    server: {
      middlewareMode: true,
      hmr: { server },
    },
  });

  server.listen(port, () => {
    console.log(`App + API dev: http://localhost:${port}`);
    console.log('HMR Vite actif');
    console.log('DYMO Web Service attendu: https://127.0.0.1:41951');
  });
}
