import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Bindings } from '../src/types';

const TEST_PASSCODE = 'test-passcode-123';
const testEnv = env as unknown as Bindings;

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Admin-Passcode': TEST_PASSCODE,
    ...extra,
  };
}

describe('cf-edge-shortener', () => {
  it('GET / はステータス 200 で HTML を返す', async () => {
    const res = await SELF.fetch('http://localhost:8787/');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('Edge Shortener');
    expect(html).toContain('auth-section');
    expect(html).toContain('auth-form');
    expect(html).toContain('app-section');
    expect(html).toContain('logout-btn');
    expect(html).toContain('ログアウト');
    expect(html).toContain('shorten-form');
    expect(html).toContain('passcode-input');
    expect(html).toContain('ttl-select');
    expect(html).toContain('note-input');
    expect(html).toContain('admin-panel-title');
    expect(html).toContain('import-btn');
    expect(html).toContain('import-file-input');
    expect(html).toContain('export-btn');
    expect(html).toContain('panel-summary');
    expect(html).toContain('search-input');
    expect(html).toContain('sort-select');
    expect(html).toContain('url-list');
  });

  it('GET /api/health は認証なしで { status: "ok" } を返す', async () => {
    const res = await SELF.fetch('http://localhost:8787/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('GET /api/auth/verify はパスコード検証を行い 401 または 200 を返す', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/auth/verify');
    expect(noAuthRes.status).toBe(401);

    const wrongRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
      headers: { 'X-Admin-Passcode': 'wrong-passcode' },
    });
    expect(wrongRes.status).toBe(401);

    const okRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ authenticated: true });
  });

  it('POST /api/shorten はパスコード未指定または不正時に 401 Unauthorized を返す', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    expect(noAuthRes.status).toBe(401);

    const wrongAuthRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Passcode': 'wrong-passcode',
      },
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    expect(wrongAuthRes.status).toBe(401);
  });

  it('POST /api/shorten は Authorization: Bearer でも認証できる', async () => {
    const res = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${TEST_PASSCODE}`,
      },
      body: JSON.stringify({ url: 'https://example.com/bearer-test' }),
    });
    expect(res.status).toBe(201);
  });

  it('POST /api/shorten で短縮コードを生成し(201)、GET /:code は認証なしで 302 リダイレクトされる', async () => {
    const targetUrl = 'https://example.com/very/long/path?foo=bar';
    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ url: targetUrl }),
    });

    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      code: string;
      shortUrl: string;
      originalUrl: string;
      clicks: number;
      createdAt: string;
      expiresAt: string | null;
    };

    expect(created.code).toMatch(/^[a-zA-Z0-9]{6}$/);
    expect(created.shortUrl).toBe(`http://localhost:8787/${created.code}`);
    expect(created.originalUrl).toBe(targetUrl);
    expect(created.clicks).toBe(0);
    expect(Number.isNaN(Date.parse(created.createdAt))).toBe(false);
    expect(created.expiresAt).toBeNull();

    const redirectRes = await SELF.fetch(`http://localhost:8787/${created.code}`, {
      redirect: 'manual',
    });
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get('location')).toBe(targetUrl);
  });

  it('customCode 指定時は正常登録(201)し、重複時は 409 Conflict を返す', async () => {
    const targetUrl = 'https://developers.cloudflare.com/workers/';
    const customCode = 'my-custom-link';

    const firstRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ url: targetUrl, customCode }),
    });
    expect(firstRes.status).toBe(201);
    const firstBody = (await firstRes.json()) as {
      code: string;
      shortUrl: string;
      originalUrl: string;
    };
    expect(firstBody.code).toBe(customCode);
    expect(firstBody.shortUrl).toBe(`http://localhost:8787/${customCode}`);

    const duplicateRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/other', customCode }),
    });
    expect(duplicateRes.status).toBe(409);

    const redirectRes = await SELF.fetch(`http://localhost:8787/${customCode}`, {
      redirect: 'manual',
    });
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get('location')).toBe(targetUrl);
  });

  it('不正な URL (javascript: 等) は 400 Bad Request を返す', async () => {
    const invalidUrls = [
      'javascript:alert(1)',
      'ftp://example.com/file',
      'not-a-url',
      '',
      'http://localhost:8787/loop',
    ];

    for (const url of invalidUrls) {
      const res = await SELF.fetch('http://localhost:8787/api/shorten', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ url }),
      });
      expect(res.status).toBe(400);
    }
  });

  it('予約語や不正形式の customCode は 400 Bad Request を返す', async () => {
    const invalidCodes = ['api', 'health', 'favicon.ico', 'API', 'ab', 'invalid_code', 'a'.repeat(21)];

    for (const customCode of invalidCodes) {
      const res = await SELF.fetch('http://localhost:8787/api/shorten', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ url: 'https://example.com', customCode }),
      });
      expect(res.status).toBe(400);
    }
  });

  it('不正な JSON ボディの場合は 400 Bad Request を返す', async () => {
    const res = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: '{invalid-json',
    });
    expect(res.status).toBe(400);
  });

  it('存在しない短縮コードへのアクセスは 404 Not Found を返す（ブラウザ向け HTML / API 向け JSON）', async () => {
    const defaultRes = await SELF.fetch('http://localhost:8787/nonexistent-code-999');
    expect(defaultRes.status).toBe(404);
    expect(defaultRes.headers.get('content-type')).toContain('application/json');

    const jsonRes = await SELF.fetch('http://localhost:8787/nonexistent-code-999', {
      headers: { Accept: 'application/json' },
    });
    expect(jsonRes.status).toBe(404);
    expect(jsonRes.headers.get('content-type')).toContain('application/json');

    const htmlRes = await SELF.fetch('http://localhost:8787/%3Cscript%3Ealert(1)%3C%2Fscript%3E', {
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    expect(htmlRes.status).toBe(404);
    expect(htmlRes.headers.get('content-type')).toContain('text/html');
    const html = await htmlRes.text();
    expect(html).toContain('リンクが見つかりませんでした');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('GET /api/urls は認証なし/不正時に 401 を返し、認証済みで登録一覧とページネーションを返す', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/urls');
    expect(noAuthRes.status).toBe(401);

    const wrongAuthRes = await SELF.fetch('http://localhost:8787/api/urls', {
      headers: { 'X-Admin-Passcode': 'wrong-passcode' },
    });
    expect(wrongAuthRes.status).toBe(401);

    const entries = [
      { url: 'https://example.com/list-1', customCode: 'list-item-1' },
      { url: 'https://example.com/list-2', customCode: 'list-item-2' },
      { url: 'https://example.com/list-3', customCode: 'list-item-3' },
    ];
    for (const entry of entries) {
      const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(entry),
      });
      expect(createRes.status).toBe(201);
    }

    const page1Res = await SELF.fetch('http://localhost:8787/api/urls?limit=2', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(page1Res.status).toBe(200);
    const page1 = (await page1Res.json()) as {
      items: Array<{ code: string; shortUrl: string; originalUrl: string }>;
      listComplete: boolean;
      cursor: string | null;
    };
    expect(page1.items.length).toBe(2);
    expect(page1.listComplete).toBe(false);
    expect(typeof page1.cursor).toBe('string');

    const collected = [...page1.items];
    let cursor = page1.cursor;
    let listComplete = page1.listComplete;

    while (!listComplete && cursor) {
      const nextRes = await SELF.fetch(
        `http://localhost:8787/api/urls?limit=2&cursor=${encodeURIComponent(cursor)}`,
        { headers: { 'X-Admin-Passcode': TEST_PASSCODE } }
      );
      expect(nextRes.status).toBe(200);
      const nextPage = (await nextRes.json()) as {
        items: Array<{ code: string; shortUrl: string; originalUrl: string }>;
        listComplete: boolean;
        cursor: string | null;
      };
      expect(nextPage.items.length).toBeLessThanOrEqual(2);
      collected.push(...nextPage.items);
      cursor = nextPage.cursor;
      listComplete = nextPage.listComplete;
    }

    expect(listComplete).toBe(true);
    expect(cursor).toBeNull();

    const collectedMap = new Map(collected.map((item) => [item.code, item]));
    expect(collectedMap.get('list-item-1')?.originalUrl).toBe('https://example.com/list-1');
    expect(collectedMap.get('list-item-2')?.originalUrl).toBe('https://example.com/list-2');
    expect(collectedMap.get('list-item-3')?.originalUrl).toBe('https://example.com/list-3');
  });

  it('DELETE /api/urls/:code は認証・存在確認を行い、削除後は GET /:code が 404 になる', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/urls/some-code', {
      method: 'DELETE',
    });
    expect(noAuthRes.status).toBe(401);

    const notFoundRes = await SELF.fetch('http://localhost:8787/api/urls/missing-code-123', {
      method: 'DELETE',
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(notFoundRes.status).toBe(404);

    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/to-delete', customCode: 'delete-me' }),
    });
    expect(createRes.status).toBe(201);

    const deleteRes = await SELF.fetch('http://localhost:8787/api/urls/delete-me', {
      method: 'DELETE',
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({ deleted: 'delete-me' });

    const afterDeleteRes = await SELF.fetch('http://localhost:8787/delete-me');
    expect(afterDeleteRes.status).toBe(404);
  });

  it('ttlSeconds 指定時は有効期限付きで登録(201)され、GET /api/urls でも expiresAt が取得できる', async () => {
    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/with-ttl',
        customCode: 'ttl-link-1',
        ttlSeconds: 3600,
      }),
    });

    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      code: string;
      expiresAt: string | null;
    };
    expect(created.code).toBe('ttl-link-1');
    expect(typeof created.expiresAt).toBe('string');
    expect(Number.isNaN(Date.parse(created.expiresAt!))).toBe(false);

    const listRes = await SELF.fetch('http://localhost:8787/api/urls?limit=100', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ code: string; expiresAt: string | null }>;
    };
    const found = listBody.items.find((item) => item.code === 'ttl-link-1');
    expect(found).toBeDefined();
    expect(typeof found?.expiresAt).toBe('string');
  });

  it('不正な ttlSeconds は 400 Bad Request を返す', async () => {
    const invalidTtls: unknown[] = [59, 0, -10, 1.5, '3600', 31_536_001];

    for (const ttlSeconds of invalidTtls) {
      const res = await SELF.fetch('http://localhost:8787/api/shorten', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          url: 'https://example.com/invalid-ttl',
          ttlSeconds,
        }),
      });
      expect(res.status).toBe(400);
    }
  });

  it('リダイレクト時に waitUntil でクリック数が加算され、TTL も維持される', async () => {
    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/click-track',
        customCode: 'click-test-1',
        ttlSeconds: 3600,
      }),
    });
    expect(createRes.status).toBe(201);

    const r1 = await SELF.fetch('http://localhost:8787/click-test-1', { redirect: 'manual' });
    expect(r1.status).toBe(302);
    expect(r1.headers.get('location')).toBe('https://example.com/click-track');

    const r2 = await SELF.fetch('http://localhost:8787/click-test-1', { redirect: 'manual' });
    expect(r2.status).toBe(302);

    const listRes = await SELF.fetch('http://localhost:8787/api/urls?limit=100', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ code: string; clicks: number; expiresAt: string | null }>;
    };
    const found = listBody.items.find((item) => item.code === 'click-test-1');
    expect(found).toBeDefined();
    expect(found?.clicks).toBe(2);
    expect(typeof found?.expiresAt).toBe('string');
  });

  it('既存のプレーン URL 文字列データ（後方互換）もリダイレクトとクリック計測できる', async () => {
    await testEnv.URLS_KV.put('legacy-link', 'https://example.com/legacy-target');

    const redirectRes = await SELF.fetch('http://localhost:8787/legacy-link', {
      redirect: 'manual',
    });
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get('location')).toBe('https://example.com/legacy-target');

    const listRes = await SELF.fetch('http://localhost:8787/api/urls?limit=100', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      items: Array<{ code: string; originalUrl: string; clicks: number }>;
    };
    const found = listBody.items.find((item) => item.code === 'legacy-link');
    expect(found?.originalUrl).toBe('https://example.com/legacy-target');
    expect(found?.clicks).toBe(1);
  });

  it('GET /api/qr/:code は登録済み短縮URLの QR コード SVG を返し、未登録時は 404 を返す', async () => {
    const notFoundRes = await SELF.fetch('http://localhost:8787/api/qr/missing-qr-999');
    expect(notFoundRes.status).toBe(404);

    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/qr-target',
        customCode: 'qr-sample-1',
      }),
    });
    expect(createRes.status).toBe(201);

    const qrRes = await SELF.fetch('http://localhost:8787/api/qr/qr-sample-1');
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get('content-type')).toContain('image/svg+xml');
    const svg = await qrRes.text();
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');

    const downloadRes = await SELF.fetch('http://localhost:8787/api/qr/qr-sample-1?download=1');
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get('content-disposition')).toBe(
      'attachment; filename="qr-qr-sample-1.svg"'
    );
  });

  it('PUT /api/urls/:code は認証・存在・バリデーションを検証し、クリック数を維持して URL と TTL を更新する', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/urls/edit-target', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/updated' }),
    });
    expect(noAuthRes.status).toBe(401);

    const notFoundRes = await SELF.fetch('http://localhost:8787/api/urls/nonexistent-edit-999', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/updated' }),
    });
    expect(notFoundRes.status).toBe(404);

    // 1. TTL 付きで新規登録
    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/before-edit',
        customCode: 'edit-target',
        ttlSeconds: 3600,
      }),
    });
    expect(createRes.status).toBe(201);

    // 2. 一度リダイレクトしてクリック数を 1 にする
    const clickRes = await SELF.fetch('http://localhost:8787/edit-target', { redirect: 'manual' });
    expect(clickRes.status).toBe(302);

    // 3. 不正 URL / 不正 TTL は 400
    const badUrlRes = await SELF.fetch('http://localhost:8787/api/urls/edit-target', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'javascript:alert(1)' }),
    });
    expect(badUrlRes.status).toBe(400);

    const badTtlRes = await SELF.fetch('http://localhost:8787/api/urls/edit-target', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/after-edit', ttlSeconds: 59 }),
    });
    expect(badTtlRes.status).toBe(400);

    // 4. ttlSeconds 未指定で URL のみ更新 → clicks=1 と expiresAt が維持される
    const updateUrlRes = await SELF.fetch('http://localhost:8787/api/urls/edit-target', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/after-edit' }),
    });
    expect(updateUrlRes.status).toBe(200);
    const updated1 = (await updateUrlRes.json()) as {
      originalUrl: string;
      clicks: number;
      expiresAt: string | null;
    };
    expect(updated1.originalUrl).toBe('https://example.com/after-edit');
    expect(updated1.clicks).toBe(1);
    expect(typeof updated1.expiresAt).toBe('string');

    // リダイレクト先が更新されていることを確認
    const redirectRes = await SELF.fetch('http://localhost:8787/edit-target', {
      redirect: 'manual',
    });
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get('location')).toBe('https://example.com/after-edit');

    // 5. ttlSeconds: null で無期限に更新（クリック数は 2 に増えている）
    const clearTtlRes = await SELF.fetch('http://localhost:8787/api/urls/edit-target', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/after-edit-2', ttlSeconds: null }),
    });
    expect(clearTtlRes.status).toBe(200);
    const updated2 = (await clearTtlRes.json()) as {
      originalUrl: string;
      clicks: number;
      expiresAt: string | null;
    };
    expect(updated2.originalUrl).toBe('https://example.com/after-edit-2');
    expect(updated2.clicks).toBe(2);
    expect(updated2.expiresAt).toBeNull();
  });

  it('GET /api/urls は q（検索）および sort（クリック数順・作成日順）に対応する', async () => {
    await testEnv.URLS_KV.put(
      'search-alpha',
      JSON.stringify({
        url: 'https://example.com/Docs/Alpha',
        clicks: 5,
        createdAt: '2026-12-20T10:00:00.000Z',
      })
    );
    await testEnv.URLS_KV.put(
      'search-beta',
      JSON.stringify({
        url: 'https://example.com/blog/beta',
        clicks: 20,
        createdAt: '2026-12-22T10:00:00.000Z',
      })
    );
    await testEnv.URLS_KV.put(
      'search-gamma',
      JSON.stringify({
        url: 'https://example.com/docs/gamma',
        clicks: 1,
        createdAt: '2026-12-21T10:00:00.000Z',
      })
    );

    // 1. q で URL 部分一致（大文字小文字を区別しない）
    const qUrlRes = await SELF.fetch('http://localhost:8787/api/urls?q=docs', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(qUrlRes.status).toBe(200);
    const qUrlBody = (await qUrlRes.json()) as { items: Array<{ code: string }> };
    expect(qUrlBody.items.map((i) => i.code).sort()).toEqual(['search-alpha', 'search-gamma']);

    // 2. q でコード部分一致 + クリック数多い順
    const clicksDescRes = await SELF.fetch(
      'http://localhost:8787/api/urls?q=search-&sort=clicks_desc',
      { headers: { 'X-Admin-Passcode': TEST_PASSCODE } }
    );
    expect(clicksDescRes.status).toBe(200);
    const clicksDescBody = (await clicksDescRes.json()) as { items: Array<{ code: string }> };
    expect(clicksDescBody.items.map((i) => i.code)).toEqual([
      'search-beta',
      'search-alpha',
      'search-gamma',
    ]);

    // 3. クリック数少ない順
    const clicksAscRes = await SELF.fetch(
      'http://localhost:8787/api/urls?q=search-&sort=clicks_asc',
      { headers: { 'X-Admin-Passcode': TEST_PASSCODE } }
    );
    expect(clicksAscRes.status).toBe(200);
    const clicksAscBody = (await clicksAscRes.json()) as { items: Array<{ code: string }> };
    expect(clicksAscBody.items.map((i) => i.code)).toEqual([
      'search-gamma',
      'search-alpha',
      'search-beta',
    ]);

    // 4. 作成日新しい順 / 古い順
    const createdDescRes = await SELF.fetch(
      'http://localhost:8787/api/urls?q=search-&sort=created_desc',
      { headers: { 'X-Admin-Passcode': TEST_PASSCODE } }
    );
    expect(createdDescRes.status).toBe(200);
    const createdDescBody = (await createdDescRes.json()) as { items: Array<{ code: string }> };
    expect(createdDescBody.items.map((i) => i.code)).toEqual([
      'search-beta',
      'search-gamma',
      'search-alpha',
    ]);

    const createdAscRes = await SELF.fetch(
      'http://localhost:8787/api/urls?q=search-&sort=created_asc',
      { headers: { 'X-Admin-Passcode': TEST_PASSCODE } }
    );
    expect(createdAscRes.status).toBe(200);
    const createdAscBody = (await createdAscRes.json()) as { items: Array<{ code: string }> };
    expect(createdAscBody.items.map((i) => i.code)).toEqual([
      'search-alpha',
      'search-gamma',
      'search-beta',
    ]);
  });

  it('note（メモ）の登録・バリデーション・更新・検索が正しく動作する', async () => {
    // 1. 101文字以上のメモまたは非文字列は 400
    const tooLongRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/note-too-long',
        note: 'あ'.repeat(101),
      }),
    });
    expect(tooLongRes.status).toBe(400);

    const nonStringRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/note-non-string',
        note: 12345,
      }),
    });
    expect(nonStringRes.status).toBe(400);

    // 2. メモ付きで登録
    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/profile-page',
        customCode: 'note-test-1',
        note: '  Xプロフィール用  ',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { code: string; note: string | null };
    expect(created.note).toBe('Xプロフィール用');

    // 3. メモをキーワード検索（大文字・小文字を区別しない）
    const searchRes = await SELF.fetch(
      `http://localhost:8787/api/urls?q=${encodeURIComponent('xプロフィール')}`,
      { headers: { 'X-Admin-Passcode': TEST_PASSCODE } }
    );
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as {
      items: Array<{ code: string; note: string | null }>;
    };
    expect(searchBody.items.map((i) => i.code)).toContain('note-test-1');
    expect(searchBody.items.find((i) => i.code === 'note-test-1')?.note).toBe('Xプロフィール用');

    // 4. PUT で note 未指定時は維持される
    const keepNoteRes = await SELF.fetch('http://localhost:8787/api/urls/note-test-1', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/profile-v2' }),
    });
    expect(keepNoteRes.status).toBe(200);
    const kept = (await keepNoteRes.json()) as { note: string | null };
    expect(kept.note).toBe('Xプロフィール用');

    // 5. PUT で note を更新し、null で解除できる
    const updateNoteRes = await SELF.fetch('http://localhost:8787/api/urls/note-test-1', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/profile-v2', note: '資料共有' }),
    });
    expect(updateNoteRes.status).toBe(200);
    expect(((await updateNoteRes.json()) as { note: string | null }).note).toBe('資料共有');

    const clearNoteRes = await SELF.fetch('http://localhost:8787/api/urls/note-test-1', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ url: 'https://example.com/profile-v2', note: null }),
    });
    expect(clearNoteRes.status).toBe(200);
    expect(((await clearNoteRes.json()) as { note: string | null }).note).toBeNull();
  });

  it('GET /api/export は認証チェックを行い、全登録データの JSON バックアップを返す', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/export');
    expect(noAuthRes.status).toBe(401);

    const wrongAuthRes = await SELF.fetch('http://localhost:8787/api/export', {
      headers: { 'X-Admin-Passcode': 'wrong-passcode' },
    });
    expect(wrongAuthRes.status).toBe(401);

    await testEnv.URLS_KV.put(
      'export-sample',
      JSON.stringify({
        url: 'https://example.com/export-target',
        clicks: 7,
        createdAt: '2026-12-28T00:00:00.000Z',
        note: 'バックアップ検証',
      })
    );

    const exportRes = await SELF.fetch('http://localhost:8787/api/export', {
      headers: { 'X-Admin-Passcode': TEST_PASSCODE },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('content-type')).toContain('application/json');
    expect(exportRes.headers.get('cache-control')).toBe('no-store');
    expect(exportRes.headers.get('content-disposition')).toMatch(
      /^attachment; filename="cf-edge-shortener-backup-\d{4}-\d{2}-\d{2}\.json"$/
    );

    const backup = (await exportRes.json()) as {
      exportedAt: string;
      totalUrls: number;
      totalClicks: number;
      items: Array<{
        code: string;
        originalUrl: string;
        clicks: number;
        note: string | null;
      }>;
    };

    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(backup.totalUrls).toBe(backup.items.length);
    expect(backup.totalClicks).toBeGreaterThanOrEqual(7);
    const found = backup.items.find((item) => item.code === 'export-sample');
    expect(found).toBeDefined();
    expect(found?.originalUrl).toBe('https://example.com/export-target');
    expect(found?.clicks).toBe(7);
    expect(found?.note).toBe('バックアップ検証');
  });

  it('POST /api/import は認証・バリデーションを行い、skip/overwrite モードでバックアップを復元できる', async () => {
    const noAuthRes = await SELF.fetch('http://localhost:8787/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    });
    expect(noAuthRes.status).toBe(401);

    const badPayloadRes = await SELF.fetch('http://localhost:8787/api/import', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ mode: 'invalid', items: [] }),
    });
    expect(badPayloadRes.status).toBe(400);

    const notArrayRes = await SELF.fetch('http://localhost:8787/api/import', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ items: 'not-an-array' }),
    });
    expect(notArrayRes.status).toBe(400);

    // 既存データを1件用意
    await testEnv.URLS_KV.put(
      'import-existing',
      JSON.stringify({
        url: 'https://example.com/original-existing',
        clicks: 10,
        createdAt: '2026-12-20T00:00:00.000Z',
        note: '既存メモ',
      })
    );

    const futureIso = new Date(Date.now() + 3600 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 60 * 1000).toISOString();

    // 1. skip モード：新規復元 + 既存スキップ + 期限切れスキップ + 不正項目を failed へ
    const skipRes = await SELF.fetch('http://localhost:8787/api/import', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        mode: 'skip',
        items: [
          {
            code: 'import-new-1',
            originalUrl: 'https://example.com/restored-1',
            note: '復元メモ',
            clicks: 42,
            createdAt: '2026-12-25T12:00:00.000Z',
            expiresAt: futureIso,
          },
          {
            code: 'import-existing',
            originalUrl: 'https://example.com/should-not-overwrite',
            clicks: 99,
          },
          {
            code: 'import-expired',
            originalUrl: 'https://example.com/expired',
            expiresAt: pastIso,
          },
          {
            code: 'api',
            originalUrl: 'https://example.com/reserved',
          },
          {
            code: 'import-bad-url',
            originalUrl: 'javascript:alert(1)',
          },
        ],
      }),
    });
    expect(skipRes.status).toBe(200);
    const skipResult = (await skipRes.json()) as {
      imported: number;
      skipped: number;
      failed: Array<{ code: string; error: string }>;
    };
    expect(skipResult.imported).toBe(1);
    expect(skipResult.skipped).toBe(2); // existing + expired
    expect(skipResult.failed.map((f) => f.code).sort()).toEqual(['api', 'import-bad-url']);

    // 復元されたリンクでリダイレクトできること
    const redirectRes = await SELF.fetch('http://localhost:8787/import-new-1', {
      redirect: 'manual',
    });
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get('location')).toBe('https://example.com/restored-1');

    // 既存リンクは上書きされていないこと
    const existingRedirectRes = await SELF.fetch('http://localhost:8787/import-existing', {
      redirect: 'manual',
    });
    expect(existingRedirectRes.headers.get('location')).toBe('https://example.com/original-existing');

    // 2. overwrite モード：既存コードが上書きされること
    const overwriteRes = await SELF.fetch('http://localhost:8787/api/import', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        mode: 'overwrite',
        items: [
          {
            code: 'import-existing',
            originalUrl: 'https://example.com/overwritten',
            note: '上書きメモ',
            clicks: 55,
          },
        ],
      }),
    });
    expect(overwriteRes.status).toBe(200);
    const overwriteResult = (await overwriteRes.json()) as {
      imported: number;
      skipped: number;
      failed: Array<{ code: string; error: string }>;
    };
    expect(overwriteResult).toEqual({ imported: 1, skipped: 0, failed: [] });

    const afterOverwriteRes = await SELF.fetch('http://localhost:8787/import-existing', {
      redirect: 'manual',
    });
    expect(afterOverwriteRes.headers.get('location')).toBe('https://example.com/overwritten');
  });

  it('パスコード認証を連続5回失敗すると 429 Too Many Requests でブロックされ、別IPは影響を受けない', async () => {
    const blockedIp = '203.0.113.10';
    const otherIp = '203.0.113.20';

    // 1〜4回目の失敗は 401
    for (let i = 0; i < 4; i++) {
      const failRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
        headers: {
          'CF-Connecting-IP': blockedIp,
          'X-Admin-Passcode': 'wrong-passcode',
        },
      });
      expect(failRes.status).toBe(401);
    }

    // 5回目の失敗で 429
    const fifthRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
      headers: {
        'CF-Connecting-IP': blockedIp,
        'X-Admin-Passcode': 'wrong-passcode',
      },
    });
    expect(fifthRes.status).toBe(429);
    expect(Number(fifthRes.headers.get('retry-after'))).toBeGreaterThan(0);

    // ブロック中は正しいパスコードでも 429
    const blockedValidRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
      headers: {
        'CF-Connecting-IP': blockedIp,
        'X-Admin-Passcode': TEST_PASSCODE,
      },
    });
    expect(blockedValidRes.status).toBe(429);

    // 別 IP からは 3回失敗後に成功するとカウントがリセットされる
    for (let i = 0; i < 3; i++) {
      const otherFailRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
        headers: {
          'CF-Connecting-IP': otherIp,
          'X-Admin-Passcode': 'wrong-passcode',
        },
      });
      expect(otherFailRes.status).toBe(401);
    }

    const otherOkRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
      headers: {
        'CF-Connecting-IP': otherIp,
        'X-Admin-Passcode': TEST_PASSCODE,
      },
    });
    expect(otherOkRes.status).toBe(200);

    // 成功でリセットされたため、再度 4 回失敗しても 429 にならない
    for (let i = 0; i < 4; i++) {
      const retryFailRes = await SELF.fetch('http://localhost:8787/api/auth/verify', {
        headers: {
          'CF-Connecting-IP': otherIp,
          'X-Admin-Passcode': 'wrong-passcode',
        },
      });
      expect(retryFailRes.status).toBe(401);
    }

    // 内部レート制限キーが一覧・エクスポートに混入しないこと
    const listRes = await SELF.fetch('http://localhost:8787/api/urls?limit=100', {
      headers: {
        'CF-Connecting-IP': '203.0.113.30',
        'X-Admin-Passcode': TEST_PASSCODE,
      },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { items: Array<{ code: string }> };
    expect(listBody.items.some((item) => item.code.startsWith('__ratelimit:'))).toBe(false);

    const exportRes = await SELF.fetch('http://localhost:8787/api/export', {
      headers: {
        'CF-Connecting-IP': '203.0.113.30',
        'X-Admin-Passcode': TEST_PASSCODE,
      },
    });
    expect(exportRes.status).toBe(200);
    const exportBody = (await exportRes.json()) as { items: Array<{ code: string }> };
    expect(exportBody.items.some((item) => item.code.startsWith('__ratelimit:'))).toBe(false);
  });

  it('PUT /api/urls/:code で一時停止（disabled: true）と再開（disabled: false）を切り替えられる', async () => {
    const createRes = await SELF.fetch('http://localhost:8787/api/shorten', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        url: 'https://example.com/pause-target',
        customCode: 'pause-test-1',
        note: '一時停止テスト',
      }),
    });
    expect(createRes.status).toBe(201);
    expect(((await createRes.json()) as { disabled: boolean }).disabled).toBe(false);

    // 1回アクセスして clicks=1 にする
    const activeRes = await SELF.fetch('http://localhost:8787/pause-test-1', {
      redirect: 'manual',
    });
    expect(activeRes.status).toBe(302);

    // 一時停止（url 未指定で disabled のみ更新）
    const pauseRes = await SELF.fetch('http://localhost:8787/api/urls/pause-test-1', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ disabled: true }),
    });
    expect(pauseRes.status).toBe(200);
    const pausedBody = (await pauseRes.json()) as {
      disabled: boolean;
      clicks: number;
      note: string | null;
    };
    expect(pausedBody.disabled).toBe(true);
    expect(pausedBody.clicks).toBe(1);
    expect(pausedBody.note).toBe('一時停止テスト');

    // 停止中は 404（JSON / HTML）になり、clicks も増えない
    const pausedJsonRes = await SELF.fetch('http://localhost:8787/pause-test-1');
    expect(pausedJsonRes.status).toBe(404);

    const pausedHtmlRes = await SELF.fetch('http://localhost:8787/pause-test-1', {
      headers: { Accept: 'text/html' },
    });
    expect(pausedHtmlRes.status).toBe(404);
    expect(await pausedHtmlRes.text()).toContain('一時停止中');

    // 再開
    const resumeRes = await SELF.fetch('http://localhost:8787/api/urls/pause-test-1', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ disabled: false }),
    });
    expect(resumeRes.status).toBe(200);
    const resumedBody = (await resumeRes.json()) as { disabled: boolean; clicks: number };
    expect(resumedBody.disabled).toBe(false);
    expect(resumedBody.clicks).toBe(1);

    // 再開後は再び 302 リダイレクトされる
    const resumedRedirectRes = await SELF.fetch('http://localhost:8787/pause-test-1', {
      redirect: 'manual',
    });
    expect(resumedRedirectRes.status).toBe(302);
    expect(resumedRedirectRes.headers.get('location')).toBe('https://example.com/pause-target');
  });
});
