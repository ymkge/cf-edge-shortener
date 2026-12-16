import type { MiddlewareHandler } from 'hono';
import type { Bindings } from '../types';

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
 * 管理者パスコードを検証する Hono ミドルウェア。
 */
export const requireAdminPasscode: MiddlewareHandler<{ Bindings: Bindings }> = async (c, next) => {
  const expectedPasscode = c.env.ADMIN_PASSCODE;
  if (!expectedPasscode) {
    return c.json({ error: 'サーバーのパスコード設定が未完了です。' }, 503);
  }

  const providedPasscode = extractPasscode(c.req.raw.headers);
  if (!verifyPasscode(providedPasscode, expectedPasscode)) {
    return c.json({ error: '認証エラー：パスコードが正しくありません。' }, 401);
  }

  await next();
};
