export function renderHomePage(): string {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Edge Shortener | Cloudflare Workers URL 短縮</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #0f172a;
      --muted: #64748b;
      --primary: #f38020;
      --primary-hover: #e06d10;
      --border: #e2e8f0;
      --error: #dc2626;
      --error-bg: #fef2f2;
      --success-bg: #f0fdf4;
      --success-border: #bbf7d0;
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
    .container {
      width: 100%;
      max-width: 560px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 32px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
    }
    h1 {
      margin: 0 0 8px;
      font-size: 1.5rem;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 0 0 24px;
      font-size: 0.92rem;
      color: var(--muted);
    }
    .field {
      margin-bottom: 16px;
    }
    label {
      display: block;
      font-size: 0.85rem;
      font-weight: 600;
      margin-bottom: 6px;
    }
    input[type="url"],
    input[type="text"],
    input[type="password"] {
      width: 100%;
      padding: 11px 14px;
      font-size: 0.95rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      outline: none;
      transition: border-color 0.15s;
    }
    input:focus {
      border-color: var(--primary);
    }
    .hint {
      margin-top: 4px;
      font-size: 0.78rem;
      color: var(--muted);
    }
    button[type="submit"] {
      width: 100%;
      padding: 12px 16px;
      font-size: 0.98rem;
      font-weight: 600;
      color: #fff;
      background: var(--primary);
      border: none;
      border-radius: 8px;
      cursor: pointer;
      transition: background 0.15s;
    }
    button[type="submit"]:hover {
      background: var(--primary-hover);
    }
    button[type="submit"]:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .message {
      margin-top: 20px;
      padding: 14px;
      border-radius: 8px;
      font-size: 0.9rem;
      display: none;
    }
    .message.error {
      display: block;
      background: var(--error-bg);
      color: var(--error);
      border: 1px solid #fecaca;
    }
    .message.success {
      display: block;
      background: var(--success-bg);
      border: 1px solid var(--success-border);
    }
    .result-row {
      display: flex;
      gap: 8px;
      margin-top: 8px;
      align-items: center;
    }
    .result-link {
      flex: 1;
      padding: 9px 12px;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--text);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.88rem;
      text-decoration: none;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .copy-btn {
      padding: 9px 14px;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text);
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
    }
    .copy-btn:hover {
      background: #f1f5f9;
    }
  </style>
</head>
<body>
  <main class="container">
    <h1>Edge Shortener</h1>
    <p class="subtitle">Cloudflare Workers + Workers KV で動作する高速 URL 短縮サービス</p>

    <form id="shorten-form">
      <div class="field">
        <label for="url-input">短縮したい URL</label>
        <input
          id="url-input"
          name="url"
          type="url"
          placeholder="https://example.com/very/long/path"
          required
        />
      </div>

      <div class="field">
        <label for="custom-code-input">カスタムコード（任意）</label>
        <input
          id="custom-code-input"
          name="customCode"
          type="text"
          placeholder="my-link"
          minlength="3"
          maxlength="20"
          pattern="[a-zA-Z0-9-]{3,20}"
        />
        <div class="hint">英数字とハイフンのみ（3〜20文字）。未指定時はランダム6文字を自動生成します。</div>
      </div>

      <div class="field">
        <label for="passcode-input">管理者パスコード</label>
        <input
          id="passcode-input"
          name="passcode"
          type="password"
          placeholder="パスコードを入力"
          autocomplete="current-password"
          required
        />
        <div class="hint">自分専用の作成保護用パスコードです（タブを閉じるまで保持されます）。</div>
      </div>

      <button id="submit-btn" type="submit">短縮する</button>
    </form>

    <div id="result-box" class="message" role="status" aria-live="polite"></div>
  </main>

  <script>
    const form = document.getElementById('shorten-form');
    const urlInput = document.getElementById('url-input');
    const customCodeInput = document.getElementById('custom-code-input');
    const passcodeInput = document.getElementById('passcode-input');
    const submitBtn = document.getElementById('submit-btn');
    const resultBox = document.getElementById('result-box');

    const savedPasscode = sessionStorage.getItem('adminPasscode');
    if (savedPasscode) {
      passcodeInput.value = savedPasscode;
    }

    function showError(message) {
      resultBox.className = 'message error';
      resultBox.textContent = message;
    }

    function showSuccess(shortUrl) {
      resultBox.className = 'message success';
      resultBox.innerHTML = '';

      const label = document.createElement('div');
      label.textContent = '短縮URLを発行しました：';
      resultBox.appendChild(label);

      const row = document.createElement('div');
      row.className = 'result-row';

      const link = document.createElement('a');
      link.className = 'result-link';
      link.href = shortUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = shortUrl;

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-btn';
      copyBtn.textContent = 'コピー';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(shortUrl);
          copyBtn.textContent = 'コピー済み';
          setTimeout(() => {
            copyBtn.textContent = 'コピー';
          }, 2000);
        } catch {
          copyBtn.textContent = '失敗';
        }
      });

      row.appendChild(link);
      row.appendChild(copyBtn);
      resultBox.appendChild(row);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submitBtn.disabled = true;
      resultBox.className = 'message';

      const payload = { url: urlInput.value.trim() };
      const customCode = customCodeInput.value.trim();
      if (customCode) {
        payload.customCode = customCode;
      }

      const passcode = passcodeInput.value;

      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Passcode': passcode,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!res.ok) {
          if (res.status === 401) {
            sessionStorage.removeItem('adminPasscode');
          }
          showError(data.error || '短縮URLの発行に失敗しました。');
          return;
        }

        sessionStorage.setItem('adminPasscode', passcode);
        showSuccess(data.shortUrl);
      } catch {
        showError('通信エラーが発生しました。');
      } finally {
        submitBtn.disabled = false;
      }
    });
  </script>
</body>
</html>`;
}
