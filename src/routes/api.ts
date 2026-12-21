import { Hono } from 'hono';
import { renderSVG } from 'uqr';
import type { Bindings } from '../types';
import { requireAdminPasscode } from '../utils/auth';
import { generateUniqueShortCode } from '../utils/id';
import { parseUrlRecord, serializeUrlRecord } from '../utils/storage';
import { validateShortenInput } from '../utils/validator';

export const apiRoutes = new Hono<{ Bindings: Bindings }>();

apiRoutes.get('/health', (c) => {
  return c.json({ status: 'ok' }, 200);
});

apiRoutes.get('/auth/verify', requireAdminPasscode, (c) => {
  return c.json({ authenticated: true }, 200);
});

apiRoutes.post('/shorten', requireAdminPasscode, async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'リクエストボディは有効なJSON形式で指定してください。' }, 400);
  }

  const requestOrigin = new URL(c.req.url).origin;
  const validation = validateShortenInput(
    body?.url,
    body?.customCode,
    requestOrigin,
    body?.ttlSeconds
  );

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

  const nowMs = Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiration = validation.ttlSeconds
    ? Math.floor(nowMs / 1000) + validation.ttlSeconds
    : undefined;

  const record = {
    url: validation.url,
    clicks: 0,
    createdAt,
    expiration,
  };

  await c.env.URLS_KV.put(
    code,
    serializeUrlRecord(record),
    validation.ttlSeconds ? { expirationTtl: validation.ttlSeconds } : undefined
  );

  const expiresAt = expiration ? new Date(expiration * 1000).toISOString() : null;

  return c.json(
    {
      code,
      shortUrl: `${requestOrigin}/${code}`,
      originalUrl: validation.url,
      clicks: 0,
      createdAt,
      expiresAt,
    },
    201
  );
});

apiRoutes.get('/urls', requireAdminPasscode, async (c) => {
  const rawLimit = Number(c.req.query('limit') ?? '50');
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 50;
  const cursor = c.req.query('cursor') || undefined;

  const listResult = await c.env.URLS_KV.list({ limit, cursor });
  const requestOrigin = new URL(c.req.url).origin;

  const entries = await Promise.all(
    listResult.keys.map(async (key) => {
      const raw = await c.env.URLS_KV.get(key.name);
      if (raw === null) {
        return null;
      }
      const record = parseUrlRecord(raw);
      return {
        code: key.name,
        shortUrl: `${requestOrigin}/${key.name}`,
        originalUrl: record.url,
        clicks: record.clicks,
        createdAt: record.createdAt,
        expiresAt: key.expiration ? new Date(key.expiration * 1000).toISOString() : null,
      };
    })
  );

  return c.json(
    {
      items: entries.filter((item): item is NonNullable<typeof item> => item !== null),
      listComplete: listResult.list_complete,
      cursor: listResult.list_complete ? null : listResult.cursor,
    },
    200
  );
});

apiRoutes.put('/urls/:code', requireAdminPasscode, async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'リクエストボディは有効なJSON形式で指定してください。' }, 400);
  }

  const requestOrigin = new URL(c.req.url).origin;
  const validation = validateShortenInput(
    body?.url,
    undefined,
    requestOrigin,
    body?.ttlSeconds
  );

  if (!validation.valid) {
    return c.json({ error: validation.error }, 400);
  }

  const code = c.req.param('code');
  const existingRaw = await c.env.URLS_KV.get(code);

  if (existingRaw === null) {
    return c.json({ error: '指定された短縮URLは見つかりませんでした。' }, 404);
  }

  const existingRecord = parseUrlRecord(existingRaw);
  const nowSeconds = Math.floor(Date.now() / 1000);

  let nextExpiration: number | undefined;
  let putOptions: KVNamespacePutOptions | undefined;

  if (validation.ttlSeconds !== undefined) {
    nextExpiration = nowSeconds + validation.ttlSeconds;
    putOptions = { expirationTtl: validation.ttlSeconds };
  } else if (body?.ttlSeconds === null || body?.ttlSeconds === '') {
    nextExpiration = undefined;
    putOptions = undefined;
  } else if (
    typeof existingRecord.expiration === 'number' &&
    existingRecord.expiration > nowSeconds + 60
  ) {
    nextExpiration = existingRecord.expiration;
    putOptions = { expiration: existingRecord.expiration };
  }

  const updatedRecord = {
    url: validation.url,
    clicks: existingRecord.clicks,
    createdAt: existingRecord.createdAt,
    expiration: nextExpiration,
  };

  await c.env.URLS_KV.put(code, serializeUrlRecord(updatedRecord), putOptions);

  const expiresAt = nextExpiration ? new Date(nextExpiration * 1000).toISOString() : null;

  return c.json(
    {
      code,
      shortUrl: `${requestOrigin}/${code}`,
      originalUrl: updatedRecord.url,
      clicks: updatedRecord.clicks,
      createdAt: updatedRecord.createdAt,
      expiresAt,
    },
    200
  );
});

apiRoutes.delete('/urls/:code', requireAdminPasscode, async (c) => {
  const code = c.req.param('code');
  const existing = await c.env.URLS_KV.get(code);

  if (existing === null) {
    return c.json({ error: '指定された短縮URLは見つかりませんでした。' }, 404);
  }

  await c.env.URLS_KV.delete(code);
  return c.json({ deleted: code }, 200);
});

apiRoutes.get('/qr/:code', async (c) => {
  const code = c.req.param('code');
  const existing = await c.env.URLS_KV.get(code);

  if (existing === null) {
    return c.json({ error: '指定された短縮URLは見つかりませんでした。' }, 404);
  }

  const requestOrigin = new URL(c.req.url).origin;
  const shortUrl = `${requestOrigin}/${code}`;
  const svg = renderSVG(shortUrl, { border: 2 });

  const headers: Record<string, string> = {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  };

  if (c.req.query('download') === '1') {
    const safeFilename = code.replace(/[^a-zA-Z0-9-]/g, '_');
    headers['Content-Disposition'] = `attachment; filename="qr-${safeFilename}.svg"`;
  }

  return c.body(svg, 200, headers);
});
