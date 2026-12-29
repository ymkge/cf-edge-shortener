export type UrlRecord = {
  url: string;
  clicks: number;
  createdAt: string | null;
  expiration?: number;
  note?: string | null;
  disabled?: boolean;
};

/**
 * KV から取得した文字列を UrlRecord に変換する。
 * 既存のプレーン URL 文字列データとの後方互換性を維持する。
 */
export function parseUrlRecord(raw: string): UrlRecord {
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as Partial<UrlRecord>;
      if (typeof parsed.url === 'string' && parsed.url.length > 0) {
        return {
          url: parsed.url,
          clicks: typeof parsed.clicks === 'number' && Number.isFinite(parsed.clicks) ? parsed.clicks : 0,
          createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : null,
          expiration: typeof parsed.expiration === 'number' ? parsed.expiration : undefined,
          note: typeof parsed.note === 'string' && parsed.note.length > 0 ? parsed.note : null,
          disabled: Boolean(parsed.disabled),
        };
      }
    } catch {
      // JSON パース失敗時はプレーン文字列として扱う
    }
  }

  return {
    url: raw,
    clicks: 0,
    createdAt: null,
    note: null,
    disabled: false,
  };
}

/**
 * UrlRecord を KV 保存用の JSON 文字列にシリアライズする。
 */
export function serializeUrlRecord(record: UrlRecord): string {
  return JSON.stringify(record);
}

/**
 * リダイレクト時にクリック数をインクリメントして KV へ保存する（waitUntil 用）。
 * 有効期限（expiration）がある場合は元の期限を引き継ぐ。
 */
export async function incrementClickCount(
  kv: KVNamespace,
  code: string,
  record: UrlRecord
): Promise<void> {
  const updated: UrlRecord = {
    ...record,
    clicks: record.clicks + 1,
  };

  try {
    if (typeof record.expiration === 'number') {
      const nowSeconds = Math.floor(Date.now() / 1000);
      // Workers KV の expiration は現在時刻より 60 秒以上先である必要がある
      if (record.expiration <= nowSeconds + 60) {
        return;
      }
      await kv.put(code, serializeUrlRecord(updated), { expiration: record.expiration });
      return;
    }

    await kv.put(code, serializeUrlRecord(updated));
  } catch {
    // クリック数記録の失敗でリダイレクト自体は妨げない
  }
}
