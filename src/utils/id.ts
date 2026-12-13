const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const DEFAULT_LENGTH = 6;

/**
 * 指定文字数のランダムな英数字短縮コードを生成する。
 * Web Crypto API を使用して偏りを抑える。
 */
export function generateShortCode(length: number = DEFAULT_LENGTH): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);

  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

/**
 * KV 上に存在しない一意な短縮コードを生成する（最大 maxAttempts 回まで再試行）。
 */
export async function generateUniqueShortCode(
  kv: KVNamespace,
  maxAttempts: number = 3,
  length: number = DEFAULT_LENGTH
): Promise<string | null> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = generateShortCode(length);
    const existing = await kv.get(candidate);
    if (existing === null) {
      return candidate;
    }
  }
  return null;
}
