import { Hono } from 'hono';
import { renderSVG } from 'uqr';
import type { Bindings } from '../types';
import { isInternalKey, requireAdminPasscode } from '../utils/auth';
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
    body?.ttlSeconds,
    body?.note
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
    note: validation.note ?? null,
    disabled: false,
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
      note: record.note,
      disabled: false,
    },
    201
  );
});

type UrlListItem = {
  code: string;
  shortUrl: string;
  originalUrl: string;
  clicks: number;
  createdAt: string | null;
  expiresAt: string | null;
  note: string | null;
  disabled: boolean;
};

type SortOption = 'default' | 'clicks_desc' | 'clicks_asc' | 'created_desc' | 'created_asc' | 'code_asc';

function sortUrlItems(items: UrlListItem[], sort: SortOption): UrlListItem[] {
  return [...items].sort((a, b) => {
    switch (sort) {
      case 'clicks_desc':
        return b.clicks - a.clicks || a.code.localeCompare(b.code);
      case 'clicks_asc':
        return a.clicks - b.clicks || a.code.localeCompare(b.code);
      case 'created_desc': {
        const aTime = a.createdAt ? Date.parse(a.createdAt) : -Infinity;
        const bTime = b.createdAt ? Date.parse(b.createdAt) : -Infinity;
        return bTime - aTime || a.code.localeCompare(b.code);
      }
      case 'created_asc': {
        const aTime = a.createdAt ? Date.parse(a.createdAt) : Infinity;
        const bTime = b.createdAt ? Date.parse(b.createdAt) : Infinity;
        return aTime - bTime || a.code.localeCompare(b.code);
      }
      case 'code_asc':
      default:
        return a.code.localeCompare(b.code);
    }
  });
}

async function fetchUrlItemsByKeys(
  kv: KVNamespace,
  keys: KVNamespaceListKey<unknown, string>[],
  requestOrigin: string
): Promise<UrlListItem[]> {
  const publicKeys = keys.filter((key) => !isInternalKey(key.name));
  const entries = await Promise.all(
    publicKeys.map(async (key) => {
      const raw = await kv.get(key.name);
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
        note: record.note ?? null,
        disabled: Boolean(record.disabled),
      };
    })
  );
  return entries.filter((item): item is UrlListItem => item !== null);
}

async function listAllUrlItems(
  kv: KVNamespace,
  requestOrigin: string
): Promise<UrlListItem[]> {
  const allKeys: KVNamespaceListKey<unknown, string>[] = [];
  let scanCursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const listResult = await kv.list({ limit: 100, cursor: scanCursor });
    allKeys.push(...listResult.keys);
    if (listResult.list_complete) {
      break;
    }
    scanCursor = listResult.cursor;
  }
  return fetchUrlItemsByKeys(kv, allKeys, requestOrigin);
}

apiRoutes.get('/urls', requireAdminPasscode, async (c) => {
  const rawLimit = Number(c.req.query('limit') ?? '50');
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 50;
  const cursor = c.req.query('cursor') || undefined;
  const query = (c.req.query('q') ?? '').trim().toLowerCase();
  const rawSort = c.req.query('sort') ?? 'default';
  const validSorts: SortOption[] = [
    'default',
    'clicks_desc',
    'clicks_asc',
    'created_desc',
    'created_asc',
    'code_asc',
  ];
  const sort: SortOption = validSorts.includes(rawSort as SortOption)
    ? (rawSort as SortOption)
    : 'default';

  const requestOrigin = new URL(c.req.url).origin;

  if (!query && sort === 'default') {
    const listResult = await c.env.URLS_KV.list({ limit, cursor });
    const items = await fetchUrlItemsByKeys(c.env.URLS_KV, listResult.keys, requestOrigin);

    return c.json(
      {
        items,
        listComplete: listResult.list_complete,
        cursor: listResult.list_complete ? null : listResult.cursor,
      },
      200
    );
  }

  let items = await listAllUrlItems(c.env.URLS_KV, requestOrigin);

  if (query) {
    items = items.filter(
      (item) =>
        item.code.toLowerCase().includes(query) ||
        item.originalUrl.toLowerCase().includes(query) ||
        (item.note ? item.note.toLowerCase().includes(query) : false)
    );
  }

  if (sort !== 'default') {
    items = sortUrlItems(items, sort);
  }

  return c.json(
    {
      items,
      listComplete: true,
      cursor: null,
    },
    200
  );
});

apiRoutes.get('/export', requireAdminPasscode, async (c) => {
  const requestOrigin = new URL(c.req.url).origin;
  const items = sortUrlItems(
    await listAllUrlItems(c.env.URLS_KV, requestOrigin),
    'code_asc'
  );
  const totalClicks = items.reduce((sum, item) => sum + item.clicks, 0);
  const exportedAt = new Date().toISOString();
  const datePart = exportedAt.slice(0, 10);

  const payload = JSON.stringify(
    {
      exportedAt,
      totalUrls: items.length,
      totalClicks,
      items,
    },
    null,
    2
  );

  return c.body(payload, 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': `attachment; filename="cf-edge-shortener-backup-${datePart}.json"`,
    'Cache-Control': 'no-store',
  });
});

const MAX_IMPORT_ITEMS = 500;

apiRoutes.post('/import', requireAdminPasscode, async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'リクエストボディは有効なJSON形式で指定してください。' }, 400);
  }

  const mode = body?.mode ?? 'skip';
  if (mode !== 'skip' && mode !== 'overwrite') {
    return c.json({ error: 'mode は "skip" または "overwrite" を指定してください。' }, 400);
  }

  if (!Array.isArray(body?.items)) {
    return c.json({ error: 'items は配列で指定してください。' }, 400);
  }

  if (body.items.length > MAX_IMPORT_ITEMS) {
    return c.json(
      { error: `1回のインポートで指定できる件数は最大 ${MAX_IMPORT_ITEMS} 件です。` },
      400
    );
  }

  const requestOrigin = new URL(c.req.url).origin;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const nowIso = new Date(nowSeconds * 1000).toISOString();

  let imported = 0;
  let skipped = 0;
  const failed: Array<{ code: string; error: string }> = [];

  for (const rawItem of body.items) {
    if (!rawItem || typeof rawItem !== 'object') {
      failed.push({ code: '', error: '項目がオブジェクト形式ではありません。' });
      continue;
    }

    const item = rawItem as Record<string, unknown>;
    const rawCode = item.code;
    const rawUrl = item.originalUrl ?? item.url;

    if (typeof rawCode !== 'string' || rawCode.trim().length === 0) {
      failed.push({ code: '', error: 'code が指定されていません。' });
      continue;
    }

    const validation = validateShortenInput(rawUrl, rawCode, requestOrigin, undefined, item.note);
    if (!validation.valid || !validation.customCode) {
      failed.push({
        code: rawCode.trim(),
        error: validation.valid ? 'code が不正です。' : validation.error,
      });
      continue;
    }

    const code = validation.customCode;

    let expiration: number | undefined;
    let putOptions: KVNamespacePutOptions | undefined;
    if (typeof item.expiresAt === 'string' && item.expiresAt.trim().length > 0) {
      const parsedExpMs = Date.parse(item.expiresAt);
      if (Number.isNaN(parsedExpMs)) {
        failed.push({ code, error: 'expiresAt の日時形式が不正です。' });
        continue;
      }
      const expSeconds = Math.floor(parsedExpMs / 1000);
      if (expSeconds <= nowSeconds + 60) {
        skipped++;
        continue;
      }
      expiration = expSeconds;
      putOptions = { expiration };
    }

    if (mode === 'skip') {
      const existing = await c.env.URLS_KV.get(code);
      if (existing !== null) {
        skipped++;
        continue;
      }
    }

    const clicks =
      typeof item.clicks === 'number' && Number.isInteger(item.clicks) && item.clicks >= 0
        ? item.clicks
        : 0;
    const createdAt =
      typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : nowIso;

    const record = {
      url: validation.url,
      clicks,
      createdAt,
      expiration,
      note: validation.note ?? null,
      disabled: Boolean(item.disabled),
    };

    await c.env.URLS_KV.put(code, serializeUrlRecord(record), putOptions);
    imported++;
  }

  return c.json({ imported, skipped, failed }, 200);
});

apiRoutes.put('/urls/:code', requireAdminPasscode, async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'リクエストボディは有効なJSON形式で指定してください。' }, 400);
  }

  if (body?.disabled !== undefined && typeof body?.disabled !== 'boolean') {
    return c.json({ error: 'disabled は boolean で指定してください。' }, 400);
  }

  const code = c.req.param('code');
  const existingRaw = isInternalKey(code) ? null : await c.env.URLS_KV.get(code);

  if (existingRaw === null) {
    return c.json({ error: '指定された短縮URLは見つかりませんでした。' }, 404);
  }

  const existingRecord = parseUrlRecord(existingRaw);
  const requestOrigin = new URL(c.req.url).origin;
  const nowSeconds = Math.floor(Date.now() / 1000);

  const isToggleOnly = body?.url === undefined && typeof body?.disabled === 'boolean';

  let nextUrl = existingRecord.url;
  let nextNote = existingRecord.note ?? null;
  let nextExpiration: number | undefined;
  let putOptions: KVNamespacePutOptions | undefined;

  if (!isToggleOnly) {
    const validation = validateShortenInput(
      body?.url,
      undefined,
      requestOrigin,
      body?.ttlSeconds,
      body?.note
    );

    if (!validation.valid) {
      return c.json({ error: validation.error }, 400);
    }

    nextUrl = validation.url;
    if (validation.note !== undefined) {
      nextNote = validation.note;
    }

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
  } else if (
    typeof existingRecord.expiration === 'number' &&
    existingRecord.expiration > nowSeconds + 60
  ) {
    nextExpiration = existingRecord.expiration;
    putOptions = { expiration: existingRecord.expiration };
  }

  const nextDisabled =
    typeof body?.disabled === 'boolean' ? body.disabled : Boolean(existingRecord.disabled);

  const updatedRecord = {
    url: nextUrl,
    clicks: existingRecord.clicks,
    createdAt: existingRecord.createdAt,
    expiration: nextExpiration,
    note: nextNote,
    disabled: nextDisabled,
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
      note: updatedRecord.note,
      disabled: updatedRecord.disabled,
    },
    200
  );
});

apiRoutes.delete('/urls/:code', requireAdminPasscode, async (c) => {
  const code = c.req.param('code');
  const existing = isInternalKey(code) ? null : await c.env.URLS_KV.get(code);

  if (existing === null) {
    return c.json({ error: '指定された短縮URLは見つかりませんでした。' }, 404);
  }

  await c.env.URLS_KV.delete(code);
  return c.json({ deleted: code }, 200);
});

apiRoutes.get('/qr/:code', async (c) => {
  const code = c.req.param('code');
  const existing = isInternalKey(code) ? null : await c.env.URLS_KV.get(code);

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
