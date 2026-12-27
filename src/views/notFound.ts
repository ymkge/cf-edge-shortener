function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderNotFoundPage(code: string): string {
  const safeCode = escapeHtml(code);

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>404 Not Found | Edge Shortener</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #0f172a;
      --muted: #64748b;
      --primary: #f38020;
      --primary-hover: #e06d10;
      --border: #e2e8f0;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Hiragino Sans", sans-serif;
      background: var(--bg);
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 480px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 32px;
      text-align: center;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
      color: #9a3412;
      background: #ffedd5;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 1.35rem;
      letter-spacing: -0.02em;
    }
    p {
      margin: 0 0 16px;
      font-size: 0.92rem;
      line-height: 1.6;
      color: var(--muted);
    }
    .code-box {
      display: inline-block;
      padding: 6px 12px;
      margin-bottom: 24px;
      background: #f1f5f9;
      border: 1px solid var(--border);
      border-radius: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.88rem;
      color: var(--text);
      word-break: break-all;
    }
    .home-link {
      display: inline-block;
      padding: 11px 20px;
      font-size: 0.92rem;
      font-weight: 600;
      color: #fff;
      background: var(--primary);
      border-radius: 8px;
      text-decoration: none;
      transition: background 0.15s;
    }
    .home-link:hover {
      background: var(--primary-hover);
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">404 Not Found</div>
    <h1>リンクが見つかりませんでした</h1>
    <p>ご指定の短縮URLは無効か、有効期限が切れて削除された可能性があります。</p>
    <div class="code-box">/${safeCode}</div>
    <div>
      <a class="home-link" href="/">トップページへ戻る</a>
    </div>
  </main>
</body>
</html>`;
}
