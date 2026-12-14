import { Hono } from 'hono';
import type { Bindings } from '../types';
import { extractPasscode, verifyPasscode } from '../utils/auth';
import { generateUniqueShortCode } from '../utils/id';
import { validateShortenInput } from '../utils/validator';

export const apiRoutes = new Hono<{ Bindings: Bindings }>();

apiRoutes.get('/health', (c) => {
  return c.json({ status: 'ok' }, 200);
});

apiRoutes.post('/shorten', async (c) => {
  const expectedPasscode = c.env.ADMIN_PASSCODE;
  if (!expectedPasscode) {
    return c.json({ error: 'サーバーのパスコード設定が未完了です。' }, 503);
  }

  const providedPasscode = extractPasscode(c.req.raw.headers);
  if (!verifyPasscode(providedPasscode, expectedPasscode)) {
    return c.json({ error: '認証エラー：パスコードが正しくありません。' }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'リクエストボディは有効なJSON形式で指定してください。' }, 400);
  }

  const requestOrigin = new URL(c.req.url).origin;
  const validation = validateShortenInput(body?.url, body?.customCode, requestOrigin);

  if (!validation.valid) {
    return c.json({ error: validation.error }, 400);
  }

  let code: string;
  if (validation.customCode) {
    const existing = await c.env.URLS_KV.get(validation.customCode);
    if (existing !== null) {
      return c.json({ error: `カスタムコード "${validation.customCode}" は既に使用されています。` }, 409);
    }
    code = validation.customCode;
  } else {
    const generated = await generateUniqueShortCode(c.env.URLS_KV, 3);
    if (generated === null) {
      return c.json({ error: '短縮コードの生成に失敗しました。しばらくしてから再試行してください。' }, 500);
    }
    code = generated;
  }

  await c.env.URLS_KV.put(code, validation.url);

  return c.json(
    {
      code,
      shortUrl: `${requestOrigin}/${code}`,
      originalUrl: validation.url,
    },
    201
  );
});
