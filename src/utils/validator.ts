export const RESERVED_CODES = new Set(['api', 'health', 'favicon.ico']);

const CUSTOM_CODE_REGEX = /^[a-zA-Z0-9-]{3,20}$/;
const MIN_TTL_SECONDS = 60;
const MAX_TTL_SECONDS = 31_536_000; // 365 days
const MAX_NOTE_LENGTH = 100;

export type ValidationResult =
  | { valid: true; url: string; customCode?: string; ttlSeconds?: number; note?: string | null }
  | { valid: false; error: string };

/**
 * リクエストの URL、任意の customCode、任意の ttlSeconds、任意の note を検証する。
 */
export function validateShortenInput(
  rawUrl: unknown,
  rawCustomCode: unknown,
  requestOrigin: string,
  rawTtlSeconds?: unknown,
  rawNote?: unknown
): ValidationResult {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return { valid: false, error: 'url は必須です。' };
  }

  const trimmedUrl = rawUrl.trim();

  if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
    return {
      valid: false,
      error: 'url は http:// または https:// で始まる有効なURLを指定してください。',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmedUrl);
  } catch {
    return { valid: false, error: '有効なURL形式ではありません。' };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return {
      valid: false,
      error: 'url は http:// または https:// のみ許可されています。',
    };
  }

  // 自ドメインへの無限リダイレクトループを防止
  try {
    const selfUrl = new URL(requestOrigin);
    if (parsedUrl.host.toLowerCase() === selfUrl.host.toLowerCase()) {
      return {
        valid: false,
        error: '自ドメインのURLは短縮できません。',
      };
    }
  } catch {
    // requestOrigin が不正な場合はスキップ
  }

  let ttlSeconds: number | undefined;
  if (rawTtlSeconds !== undefined && rawTtlSeconds !== null && rawTtlSeconds !== '') {
    if (
      typeof rawTtlSeconds !== 'number' ||
      !Number.isInteger(rawTtlSeconds) ||
      rawTtlSeconds < MIN_TTL_SECONDS ||
      rawTtlSeconds > MAX_TTL_SECONDS
    ) {
      return {
        valid: false,
        error: `ttlSeconds は ${MIN_TTL_SECONDS}〜${MAX_TTL_SECONDS} の整数（秒）で指定してください。`,
      };
    }
    ttlSeconds = rawTtlSeconds;
  }

  let note: string | null | undefined;
  if (rawNote === null || rawNote === '') {
    note = null;
  } else if (rawNote !== undefined) {
    if (typeof rawNote !== 'string') {
      return { valid: false, error: 'note は文字列で指定してください。' };
    }
    const trimmedNote = rawNote.trim();
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      return {
        valid: false,
        error: `note は ${MAX_NOTE_LENGTH} 文字以内で指定してください。`,
      };
    }
    note = trimmedNote.length > 0 ? trimmedNote : null;
  }

  if (rawCustomCode === undefined || rawCustomCode === null || rawCustomCode === '') {
    return { valid: true, url: parsedUrl.toString(), ttlSeconds, note };
  }

  if (typeof rawCustomCode !== 'string') {
    return { valid: false, error: 'customCode は文字列で指定してください。' };
  }

  const trimmedCode = rawCustomCode.trim();

  if (RESERVED_CODES.has(trimmedCode.toLowerCase())) {
    return {
      valid: false,
      error: `customCode "${trimmedCode}" は予約語のため使用できません。`,
    };
  }

  if (!CUSTOM_CODE_REGEX.test(trimmedCode)) {
    return {
      valid: false,
      error: 'customCode は英数字とハイフンのみ（3〜20文字）で指定してください。',
    };
  }

  return { valid: true, url: parsedUrl.toString(), customCode: trimmedCode, ttlSeconds, note };
}
