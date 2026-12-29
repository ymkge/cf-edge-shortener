import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Bindings } from '../types';
import { isInternalKey } from '../utils/auth';
import { incrementClickCount, parseUrlRecord } from '../utils/storage';
import { renderNotFoundPage } from '../views/notFound';

export const redirectRoutes = new Hono<{ Bindings: Bindings }>();

function notFoundResponse(c: Context<{ Bindings: Bindings }>, code: string, message: string) {
  const accept = c.req.header('accept') ?? '';
  if (accept.includes('text/html')) {
    return c.html(renderNotFoundPage(code), 404);
  }
  return c.json({ error: message }, 404);
}

redirectRoutes.get('/:code', async (c) => {
  const code = c.req.param('code');
  const raw = isInternalKey(code) ? null : await c.env.URLS_KV.get(code);

  if (raw === null) {
    return notFoundResponse(c, code, '指定された短縮URLは見つかりませんでした。');
  }

  const record = parseUrlRecord(raw);
  if (record.disabled) {
    return notFoundResponse(c, code, 'この短縮URLは現在一時停止中です。');
  }

  const updatePromise = incrementClickCount(c.env.URLS_KV, code, record);

  try {
    c.executionCtx.waitUntil(updatePromise);
  } catch {
    // executionCtx が存在しない実行環境では待機せずにフォールバック
    await updatePromise;
  }

  return c.redirect(record.url, 302);
});
