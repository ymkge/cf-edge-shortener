import type { MiddlewareHandler } from 'hono';
import type { Bindings } from '../types';

export const RATE_LIMIT_KEY_PREFIX = '__ratelimit:auth:';
export const MAX_AUTH_ATTEMPTS = 5;
export const RATE_LIMIT_WINDOW_SECONDS = 300;

type RateLimitRecord = {
  count: number;
  resetAt: number;
};

/**
 * レート制限などの内部管理用キーかどうかを判定する。
 */
export function isInternalKey(key: string): boolean {
  return key.startsWith(RATE_LIMIT_KEY_PREFIX);
}

/**
 * 定数時間比較でパスコードを検証する（タイミング攻撃対策）。
 */
export function verifyPasscode(provided: string | undefined, expected: string | undefined): boolean {
  if (!expected || !provided) {
    return false;
  }

  const encoder = new TextEncoder();
  const a = encoder.encode(provided);
  const b = encoder.encode(expected);

  if (a.byteLength !== b.byteLength) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * リクエストヘッダー（X-Admin-Passcode または Authorization: Bearer）からパスコードを取得する。
 */
export function extractPasscode(headers: Headers): string | undefined {
  const headerPasscode = headers.get('X-Admin-Passcode');
  if (headerPasscode) {
    return headerPasscode;
  }

  const authHeader = headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }

  return undefined;
}

/**
 * リクエスト元クライアント IP アドレスを取得する。
 */
export function getClientIp(headers: Headers): string {
  const cfIp = headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) {
    return cfIp;
  }

  const forwardedFor = headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (forwardedFor) {
    return forwardedFor;
  }

  return 'unknown';
}

function parseRateLimitRecord(raw: string | null): RateLimitRecord | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<RateLimitRecord>;
    if (
      typeof parsed.count === 'number' &&
      Number.isFinite(parsed.count) &&
      typeof parsed.resetAt === 'number' &&
      Number.isFinite(parsed.resetAt)
    ) {
      return { count: parsed.count, resetAt: parsed.resetAt };
    }
  } catch {
    // パース不可時は null 扱い
  }
  return null;
}

/**
 * 管理者パスコードおよびクライアント IP 単位のレート制限を検証する Hono ミドルウェア。
 */
export const requireAdminPasscode: MiddlewareHandler<{ Bindings: Bindings }> = async (c, next) => {
  const expectedPasscode = c.env.ADMIN_PASSCODE;
  if (!expectedPasscode) {
    return c.json({ error: 'サーバーのパスコード設定が未完了です。' }, 503);
  }

  const clientIp = getClientIp(c.req.raw.headers);
  const rateLimitKey = `${RATE_LIMIT_KEY_PREFIX}${clientIp}`;
  const nowSeconds = Math.floor(Date.now() / 1000);

  const existingRecord = parseRateLimitRecord(await c.env.URLS_KV.get(rateLimitKey));
  if (
    existingRecord &&
    existingRecord.count >= MAX_AUTH_ATTEMPTS &&
    existingRecord.resetAt > nowSeconds
  ) {
    const retryAfter = Math.max(1, existingRecord.resetAt - nowSeconds);
    return c.json(
      { error: '認証の失敗回数が上限に達しました。しばらく待ってから再試行してください。' },
      429,
      { 'Retry-After': String(retryAfter) }
    );
  }

  const providedPasscode = extractPasscode(c.req.raw.headers);
  if (!verifyPasscode(providedPasscode, expectedPasscode)) {
    const activeCount =
      existingRecord && existingRecord.resetAt > nowSeconds ? existingRecord.count : 0;
    const nextCount = activeCount + 1;
    const resetAt =
      existingRecord && existingRecord.resetAt > nowSeconds
        ? existingRecord.resetAt
        : nowSeconds + RATE_LIMIT_WINDOW_SECONDS;

    const ttlSeconds = Math.max(60, resetAt - nowSeconds);
    await c.env.URLS_KV.put(
      rateLimitKey,
      JSON.stringify({ count: nextCount, resetAt }),
      { expirationTtl: ttlSeconds }
    );

    if (nextCount >= MAX_AUTH_ATTEMPTS) {
      const retryAfter = Math.max(1, resetAt - nowSeconds);
      return c.json(
        { error: '認証の失敗回数が上限に達しました。しばらく待ってから再試行してください。' },
        429,
        { 'Retry-After': String(retryAfter) }
      );
    }

    return c.json({ error: '認証エラー：パスコードが正しくありません。' }, 401);
  }

  if (existingRecord) {
    await c.env.URLS_KV.delete(rateLimitKey);
  }

  await next();
};
