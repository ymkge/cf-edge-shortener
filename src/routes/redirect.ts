import { Hono } from 'hono';
import type { Bindings } from '../types';

export const redirectRoutes = new Hono<{ Bindings: Bindings }>();

redirectRoutes.get('/:code', async (c) => {
  const code = c.req.param('code');
  const originalUrl = await c.env.URLS_KV.get(code);

  if (originalUrl === null) {
    return c.json({ error: '指定された短縮URLは見つかりませんでした。' }, 404);
  }

  return c.redirect(originalUrl, 302);
});
