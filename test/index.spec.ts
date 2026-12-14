import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

const TEST_PASSCODE = 'test-passcode-123';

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
    expect(html).toContain('shorten-form');
    expect(html).toContain('passcode-input');
  });

  it('GET /api/health は認証なしで { status: "ok" } を返す', async () => {
    const res = await SELF.fetch('http://localhost:8787/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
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
    };

    expect(created.code).toMatch(/^[a-zA-Z0-9]{6}$/);
    expect(created.shortUrl).toBe(`http://localhost:8787/${created.code}`);
    expect(created.originalUrl).toBe(targetUrl);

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

  it('存在しない短縮コードへのアクセスは 404 Not Found を返す', async () => {
    const res = await SELF.fetch('http://localhost:8787/nonexistent-code-999');
    expect(res.status).toBe(404);
  });
});
