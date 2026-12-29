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
      max-width: 640px;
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
    input[type="password"],
    select {
      width: 100%;
      padding: 11px 14px;
      font-size: 0.95rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      outline: none;
      background: #fff;
      color: var(--text);
      transition: border-color 0.15s;
    }
    input:focus,
    select:focus {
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
    .divider {
      margin: 28px 0 24px;
      border: 0;
      border-top: 1px solid var(--border);
    }
    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }
    .panel-title {
      margin: 0;
      font-size: 1.08rem;
    }
    .secondary-btn {
      padding: 8px 12px;
      font-size: 0.84rem;
      font-weight: 600;
      color: var(--text);
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 8px;
      cursor: pointer;
      white-space: nowrap;
    }
    .secondary-btn:hover {
      background: #f8fafc;
    }
    .secondary-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .panel-note {
      margin: 0 0 12px;
      font-size: 0.78rem;
      color: var(--muted);
    }
    .url-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .url-item {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      background: #fcfcfd;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .url-item-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .url-item-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--primary-hover);
      text-decoration: none;
    }
    .url-item-code:hover {
      text-decoration: underline;
    }
    .url-item-actions {
      display: flex;
      gap: 6px;
    }
    .danger-btn {
      padding: 6px 10px;
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--error);
      background: #fff;
      border: 1px solid #fecaca;
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
    }
    .danger-btn:hover {
      background: var(--error-bg);
    }
    .danger-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .url-item-original {
      font-size: 0.82rem;
      color: var(--muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .url-item-meta {
      font-size: 0.76rem;
      color: var(--muted);
    }
    .empty-state {
      padding: 16px;
      text-align: center;
      font-size: 0.88rem;
      color: var(--muted);
      border: 1px dashed var(--border);
      border-radius: 10px;
    }
    .load-more-wrap {
      margin-top: 12px;
      text-align: center;
    }
    .qr-preview {
      margin-top: 10px;
      padding: 12px;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 8px;
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .qr-preview img {
      width: 120px;
      height: 120px;
      display: block;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: #fff;
    }
    .qr-download-link {
      display: inline-block;
      padding: 7px 12px;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text);
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 6px;
      text-decoration: none;
    }
    .qr-download-link:hover {
      background: #f1f5f9;
    }
    .auth-card {
      padding: 20px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #f8fafc;
    }
    .auth-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 14px;
      margin-bottom: 20px;
      background: var(--success-bg);
      border: 1px solid var(--success-border);
      border-radius: 10px;
      font-size: 0.85rem;
    }
    .auth-badge {
      font-weight: 600;
      color: #166534;
    }
    .edit-form {
      margin-top: 8px;
      padding: 12px;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 8px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .edit-form label {
      font-size: 0.78rem;
      margin-bottom: 4px;
    }
    .edit-form input,
    .edit-form select {
      padding: 8px 10px;
      font-size: 0.86rem;
    }
    .edit-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }
    .save-btn {
      padding: 7px 14px;
      font-size: 0.82rem;
      font-weight: 600;
      color: #fff;
      background: var(--primary);
      border: none;
      border-radius: 6px;
      cursor: pointer;
    }
    .save-btn:hover {
      background: var(--primary-hover);
    }
    .save-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .panel-controls {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .panel-controls input[type="search"] {
      flex: 1 1 220px;
      padding: 9px 12px;
      font-size: 0.88rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      outline: none;
    }
    .panel-controls input[type="search"]:focus {
      border-color: var(--primary);
    }
    .panel-controls select {
      flex: 0 1 200px;
      padding: 9px 12px;
      font-size: 0.88rem;
    }
    .url-item-note {
      display: inline-block;
      align-self: flex-start;
      padding: 2px 8px;
      font-size: 0.76rem;
      font-weight: 600;
      color: #9a3412;
      background: #ffedd5;
      border-radius: 999px;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .panel-header-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .panel-summary {
      margin: 0 0 12px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 0.82rem;
      color: var(--text);
      font-weight: 600;
    }
    .import-panel {
      margin-bottom: 14px;
      padding: 14px;
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 10px;
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .import-panel-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .import-panel-row input[type="file"] {
      flex: 1 1 200px;
      font-size: 0.84rem;
    }
    .import-panel-row select {
      flex: 0 1 210px;
      padding: 8px 10px;
      font-size: 0.85rem;
    }
    .url-item.is-disabled {
      opacity: 0.72;
      background: #f8fafc;
    }
    .url-item-code-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .status-badge-paused {
      display: inline-block;
      padding: 2px 7px;
      font-size: 0.72rem;
      font-weight: 700;
      color: #475569;
      background: #e2e8f0;
      border-radius: 999px;
    }
  </style>
</head>
<body>
  <main class="container">
    <h1>Edge Shortener</h1>
    <p class="subtitle">Cloudflare Workers + Workers KV で動作する高速 URL 短縮サービス</p>

    <section id="auth-section" class="auth-card" aria-labelledby="auth-title">
      <h2 id="auth-title" class="panel-title" style="margin-bottom: 10px;">管理者認証</h2>
      <form id="auth-form">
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
          <div class="hint">認証後、URL短縮と登録済みURL管理が利用できます（タブを閉じるまで保持されます）。</div>
        </div>
        <button id="auth-btn" type="submit">認証して利用開始</button>
      </form>
      <div id="auth-error" class="message" role="status" aria-live="polite"></div>
    </section>

    <div id="app-section" style="display: none;">
      <div class="auth-bar">
        <span class="auth-badge">管理者認証済み（タブを閉じるまで保持）</span>
        <button
          id="logout-btn"
          type="button"
          class="secondary-btn"
          title="認証を解除してパスコード入力画面に戻ります"
        >
          ログアウト
        </button>
      </div>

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
          <label for="ttl-select">有効期限（任意）</label>
          <select id="ttl-select" name="ttlSeconds">
            <option value="">無期限</option>
            <option value="3600">1時間</option>
            <option value="86400">24時間</option>
            <option value="604800">7日間</option>
            <option value="2592000">30日間</option>
          </select>
          <div class="hint">期限を設定すると、経過後に自動で無効化・削除されます。</div>
        </div>

        <div class="field">
          <label for="note-input">メモ（任意）</label>
          <input
            id="note-input"
            name="note"
            type="text"
            placeholder="例: Xプロフィール用、資料共有"
            maxlength="100"
          />
          <div class="hint">管理パネルでの識別・検索に使えるメモです（100文字以内）。</div>
        </div>

        <button id="submit-btn" type="submit">短縮する</button>
      </form>

      <div id="result-box" class="message" role="status" aria-live="polite"></div>

      <hr class="divider" />

      <section aria-labelledby="admin-panel-title">
        <div class="panel-header">
          <h2 id="admin-panel-title" class="panel-title">登録済み URL 一覧（管理パネル）</h2>
          <div class="panel-header-actions">
            <button id="import-btn" type="button" class="secondary-btn">JSON インポート</button>
            <button id="export-btn" type="button" class="secondary-btn">JSON バックアップ</button>
            <button id="refresh-list-btn" type="button" class="secondary-btn">一覧を読み込む</button>
          </div>
        </div>
        <div id="import-panel" class="import-panel">
          <div style="font-size: 0.84rem; font-weight: 600;">バックアップ JSON から復元</div>
          <div class="import-panel-row">
            <input id="import-file-input" type="file" accept=".json,application/json" />
            <select id="import-mode-select" aria-label="重複時の動作">
              <option value="skip">重複時はスキップ（既存を保護）</option>
              <option value="overwrite">重複時は上書き</option>
            </select>
            <button id="run-import-btn" type="button" class="save-btn">復元を実行</button>
          </div>
          <div id="import-status" class="message" style="margin-top: 4px;" role="status" aria-live="polite"></div>
        </div>
        <div class="panel-controls">
          <input
            id="search-input"
            type="search"
            placeholder="コード・URL・メモで検索..."
            aria-label="コード・URL・メモで検索"
          />
          <select id="sort-select" aria-label="並び替え">
            <option value="default">デフォルト（コード順）</option>
            <option value="clicks_desc">クリック数が多い順</option>
            <option value="clicks_asc">クリック数が少ない順</option>
            <option value="created_desc">作成日が新しい順</option>
            <option value="created_asc">作成日が古い順</option>
          </select>
        </div>
        <div id="panel-summary" class="panel-summary" style="display: none;"></div>
        <p class="panel-note">※ Workers KV の結果整合性により、作成・削除やクリック数の反映には数秒かかる場合があります。</p>
        <div id="list-status" class="message" role="status" aria-live="polite"></div>
        <div id="url-list" class="url-list"></div>
        <div id="load-more-wrap" class="load-more-wrap" style="display: none;">
          <button id="load-more-btn" type="button" class="secondary-btn">さらに読み込む</button>
        </div>
      </section>
    </div>
  </main>

  <script>
    const authSection = document.getElementById('auth-section');
    const authForm = document.getElementById('auth-form');
    const authBtn = document.getElementById('auth-btn');
    const authError = document.getElementById('auth-error');
    const passcodeInput = document.getElementById('passcode-input');
    const appSection = document.getElementById('app-section');
    const logoutBtn = document.getElementById('logout-btn');

    const form = document.getElementById('shorten-form');
    const urlInput = document.getElementById('url-input');
    const customCodeInput = document.getElementById('custom-code-input');
    const ttlSelect = document.getElementById('ttl-select');
    const noteInput = document.getElementById('note-input');
    const submitBtn = document.getElementById('submit-btn');
    const resultBox = document.getElementById('result-box');
    const refreshListBtn = document.getElementById('refresh-list-btn');
    const importBtn = document.getElementById('import-btn');
    const importPanel = document.getElementById('import-panel');
    const importFileInput = document.getElementById('import-file-input');
    const importModeSelect = document.getElementById('import-mode-select');
    const runImportBtn = document.getElementById('run-import-btn');
    const importStatus = document.getElementById('import-status');
    const exportBtn = document.getElementById('export-btn');
    const panelSummary = document.getElementById('panel-summary');
    const searchInput = document.getElementById('search-input');
    const sortSelect = document.getElementById('sort-select');
    const listStatus = document.getElementById('list-status');
    const urlListEl = document.getElementById('url-list');
    const loadMoreWrap = document.getElementById('load-more-wrap');
    const loadMoreBtn = document.getElementById('load-more-btn');

    let nextCursor = null;
    let renderedItems = [];
    let currentPasscode = sessionStorage.getItem('adminPasscode') || '';

    function showAuthError(message) {
      authError.className = 'message error';
      authError.textContent = message;
    }

    function clearAuthError() {
      authError.className = 'message';
      authError.textContent = '';
    }

    function unlockApp(passcode) {
      currentPasscode = passcode;
      sessionStorage.setItem('adminPasscode', passcode);
      passcodeInput.value = '';
      clearAuthError();
      authSection.style.display = 'none';
      appSection.style.display = 'block';
      loadUrls(true);
    }

    function lockApp(message) {
      currentPasscode = '';
      sessionStorage.removeItem('adminPasscode');
      appSection.style.display = 'none';
      authSection.style.display = 'block';
      resultBox.className = 'message';
      resultBox.textContent = '';
      urlListEl.innerHTML = '';
      loadMoreWrap.style.display = 'none';
      panelSummary.style.display = 'none';
      importPanel.style.display = 'none';
      importStatus.className = 'message';
      importStatus.textContent = '';
      renderedItems = [];
      if (message) {
        showAuthError(message);
      } else {
        clearAuthError();
      }
    }

    async function verifyPasscode(passcode) {
      const res = await fetch('/api/auth/verify', {
        headers: { 'X-Admin-Passcode': passcode },
      });
      if (res.ok) {
        return { ok: true };
      }
      const data = await res.json().catch(() => ({}));
      return { ok: false, error: data.error || '認証に失敗しました。' };
    }

    authForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const passcode = passcodeInput.value;
      if (!passcode) {
        showAuthError('パスコードを入力してください。');
        return;
      }

      authBtn.disabled = true;
      clearAuthError();

      try {
        const result = await verifyPasscode(passcode);
        if (!result.ok) {
          showAuthError(result.error);
          return;
        }
        unlockApp(passcode);
      } catch {
        showAuthError('通信エラーが発生しました。');
      } finally {
        authBtn.disabled = false;
      }
    });

    logoutBtn.addEventListener('click', () => lockApp());

    function showError(message) {
      resultBox.className = 'message error';
      resultBox.textContent = message;
    }

    function formatExpiresAt(expiresAt) {
      if (!expiresAt) {
        return '無期限';
      }
      const date = new Date(expiresAt);
      if (Number.isNaN(date.getTime())) {
        return expiresAt;
      }
      return date.toLocaleString('ja-JP');
    }

    function createQrPreviewElement(code) {
      const wrap = document.createElement('div');
      wrap.className = 'qr-preview';

      const qrUrl = '/api/qr/' + encodeURIComponent(code);
      const img = document.createElement('img');
      img.src = qrUrl;
      img.alt = '/' + code + ' の QR コード';

      const downloadLink = document.createElement('a');
      downloadLink.className = 'qr-download-link';
      downloadLink.href = qrUrl + '?download=1';
      downloadLink.download = 'qr-' + code + '.svg';
      downloadLink.textContent = 'SVG ダウンロード';

      wrap.appendChild(img);
      wrap.appendChild(downloadLink);
      return wrap;
    }

    function showSuccess(shortUrl, expiresAt, code) {
      resultBox.className = 'message success';
      resultBox.innerHTML = '';

      const label = document.createElement('div');
      label.textContent = expiresAt
        ? '短縮URLを発行しました（有効期限: ' + formatExpiresAt(expiresAt) + '）：'
        : '短縮URLを発行しました：';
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

      const qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'copy-btn';
      qrBtn.textContent = 'QRコード';

      let qrWrap = null;
      qrBtn.addEventListener('click', () => {
        if (qrWrap) {
          qrWrap.remove();
          qrWrap = null;
          qrBtn.textContent = 'QRコード';
          return;
        }
        qrWrap = createQrPreviewElement(code);
        resultBox.appendChild(qrWrap);
        qrBtn.textContent = 'QRを閉じる';
      });

      row.appendChild(link);
      row.appendChild(copyBtn);
      row.appendChild(qrBtn);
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
      if (ttlSelect.value) {
        payload.ttlSeconds = Number(ttlSelect.value);
      }
      const noteValue = noteInput.value.trim();
      if (noteValue) {
        payload.note = noteValue;
      }

      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Passcode': currentPasscode,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!res.ok) {
          if (res.status === 401) {
            lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
            return;
          }
          showError(data.error || '短縮URLの発行に失敗しました。');
          return;
        }

        showSuccess(data.shortUrl, data.expiresAt, data.code);
        loadUrls(true);
      } catch {
        showError('通信エラーが発生しました。');
      } finally {
        submitBtn.disabled = false;
      }
    });

    function showListError(message) {
      listStatus.className = 'message error';
      listStatus.textContent = message;
    }

    function clearListStatus() {
      listStatus.className = 'message';
      listStatus.textContent = '';
    }

    function renderEmptyState(text) {
      urlListEl.innerHTML = '';
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = text;
      urlListEl.appendChild(empty);
    }

    function createUrlItemElement(item) {
      const card = document.createElement('div');
      card.className = 'url-item' + (item.disabled ? ' is-disabled' : '');

      const top = document.createElement('div');
      top.className = 'url-item-top';

      const codeWrap = document.createElement('div');
      codeWrap.className = 'url-item-code-wrap';

      const codeLink = document.createElement('a');
      codeLink.className = 'url-item-code';
      codeLink.href = item.shortUrl;
      codeLink.target = '_blank';
      codeLink.rel = 'noopener noreferrer';
      codeLink.textContent = '/' + item.code;

      const pausedBadge = document.createElement('span');
      pausedBadge.className = 'status-badge-paused';
      pausedBadge.textContent = '停止中';
      pausedBadge.style.display = item.disabled ? 'inline-block' : 'none';

      codeWrap.appendChild(codeLink);
      codeWrap.appendChild(pausedBadge);

      const actions = document.createElement('div');
      actions.className = 'url-item-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-btn';
      copyBtn.style.padding = '6px 10px';
      copyBtn.style.fontSize = '0.8rem';
      copyBtn.textContent = 'コピー';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(item.shortUrl);
          copyBtn.textContent = 'コピー済み';
          setTimeout(() => {
            copyBtn.textContent = 'コピー';
          }, 2000);
        } catch {
          copyBtn.textContent = '失敗';
        }
      });

      const qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'copy-btn';
      qrBtn.style.padding = '6px 10px';
      qrBtn.style.fontSize = '0.8rem';
      qrBtn.textContent = 'QRコード';

      let qrWrap = null;
      qrBtn.addEventListener('click', () => {
        if (qrWrap) {
          qrWrap.remove();
          qrWrap = null;
          qrBtn.textContent = 'QRコード';
          return;
        }
        qrWrap = createQrPreviewElement(item.code);
        card.appendChild(qrWrap);
        qrBtn.textContent = 'QRを閉じる';
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'copy-btn';
      editBtn.style.padding = '6px 10px';
      editBtn.style.fontSize = '0.8rem';
      editBtn.textContent = '編集';

      let editForm = null;

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'copy-btn';
      toggleBtn.style.padding = '6px 10px';
      toggleBtn.style.fontSize = '0.8rem';
      toggleBtn.textContent = item.disabled ? '再開' : '一時停止';
      toggleBtn.addEventListener('click', async () => {
        toggleBtn.disabled = true;
        clearListStatus();
        try {
          const res = await fetch('/api/urls/' + encodeURIComponent(item.code), {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Passcode': currentPasscode,
            },
            body: JSON.stringify({ disabled: !item.disabled }),
          });
          const data = await res.json();
          if (!res.ok) {
            if (res.status === 401) {
              lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
              return;
            }
            showListError(data.error || '状態の切り替えに失敗しました。');
            return;
          }

          item.disabled = Boolean(data.disabled);
          card.className = 'url-item' + (item.disabled ? ' is-disabled' : '');
          pausedBadge.style.display = item.disabled ? 'inline-block' : 'none';
          toggleBtn.textContent = item.disabled ? '再開' : '一時停止';
        } catch {
          showListError('状態切り替え中に通信エラーが発生しました。');
        } finally {
          toggleBtn.disabled = false;
        }
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'danger-btn';
      deleteBtn.textContent = '削除';
      deleteBtn.addEventListener('click', async () => {
        if (!confirm('短縮URL「/' + item.code + '」を削除しますか？')) {
          return;
        }
        deleteBtn.disabled = true;
        clearListStatus();
        try {
          const res = await fetch('/api/urls/' + encodeURIComponent(item.code), {
            method: 'DELETE',
            headers: { 'X-Admin-Passcode': currentPasscode },
          });
          const data = await res.json();
          if (!res.ok) {
            if (res.status === 401) {
              lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
              return;
            }
            showListError(data.error || '削除に失敗しました。');
            deleteBtn.disabled = false;
            return;
          }
          card.remove();
          renderedItems = renderedItems.filter((entry) => entry.code !== item.code);
          updatePanelSummary();
          if (urlListEl.children.length === 0) {
            renderEmptyState('登録されている短縮URLはありません。');
          }
        } catch {
          showListError('削除中に通信エラーが発生しました。');
          deleteBtn.disabled = false;
        }
      });

      actions.appendChild(copyBtn);
      actions.appendChild(qrBtn);
      actions.appendChild(editBtn);
      actions.appendChild(toggleBtn);
      actions.appendChild(deleteBtn);
      top.appendChild(codeWrap);
      top.appendChild(actions);

      const original = document.createElement('div');
      original.className = 'url-item-original';
      original.title = item.originalUrl;
      original.textContent = item.originalUrl;

      const noteEl = document.createElement('div');
      noteEl.className = 'url-item-note';
      const updateNoteEl = () => {
        if (item.note) {
          noteEl.textContent = item.note;
          noteEl.title = item.note;
          noteEl.style.display = 'inline-block';
        } else {
          noteEl.textContent = '';
          noteEl.style.display = 'none';
        }
      };
      updateNoteEl();

      const meta = document.createElement('div');
      meta.className = 'url-item-meta';
      const updateMetaText = () => {
        const clickCount = typeof item.clicks === 'number' ? item.clicks : 0;
        meta.textContent =
          'クリック数: ' + clickCount + ' 回 ｜ 有効期限: ' + formatExpiresAt(item.expiresAt);
      };
      updateMetaText();

      editBtn.addEventListener('click', () => {
        if (editForm) {
          editForm.remove();
          editForm = null;
          editBtn.textContent = '編集';
          return;
        }

        editForm = document.createElement('form');
        editForm.className = 'edit-form';

        const urlWrap = document.createElement('div');
        const urlLabel = document.createElement('label');
        urlLabel.textContent = 'リダイレクト先 URL';
        const urlField = document.createElement('input');
        urlField.type = 'url';
        urlField.required = true;
        urlField.value = item.originalUrl;
        urlWrap.appendChild(urlLabel);
        urlWrap.appendChild(urlField);

        const ttlWrap = document.createElement('div');
        const ttlLabel = document.createElement('label');
        ttlLabel.textContent = '有効期限';
        const ttlField = document.createElement('select');
        const ttlOptions = [
          { value: 'keep', label: '変更しない（現在の期限を維持）' },
          { value: 'none', label: '無期限にする' },
          { value: '3600', label: '今から 1時間' },
          { value: '86400', label: '今から 24時間' },
          { value: '604800', label: '今から 7日間' },
          { value: '2592000', label: '今から 30日間' },
        ];
        for (const opt of ttlOptions) {
          const optionEl = document.createElement('option');
          optionEl.value = opt.value;
          optionEl.textContent = opt.label;
          ttlField.appendChild(optionEl);
        }
        ttlWrap.appendChild(ttlLabel);
        ttlWrap.appendChild(ttlField);

        const noteWrap = document.createElement('div');
        const noteLabel = document.createElement('label');
        noteLabel.textContent = 'メモ（任意）';
        const noteField = document.createElement('input');
        noteField.type = 'text';
        noteField.maxLength = 100;
        noteField.placeholder = '例: Xプロフィール用、資料共有';
        noteField.value = item.note || '';
        noteWrap.appendChild(noteLabel);
        noteWrap.appendChild(noteField);

        const editError = document.createElement('div');
        editError.className = 'message';

        const editActions = document.createElement('div');
        editActions.className = 'edit-actions';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'secondary-btn';
        cancelBtn.textContent = 'キャンセル';
        cancelBtn.addEventListener('click', () => {
          editForm.remove();
          editForm = null;
          editBtn.textContent = '編集';
        });

        const saveBtn = document.createElement('button');
        saveBtn.type = 'submit';
        saveBtn.className = 'save-btn';
        saveBtn.textContent = '保存';

        editActions.appendChild(cancelBtn);
        editActions.appendChild(saveBtn);

        editForm.appendChild(urlWrap);
        editForm.appendChild(ttlWrap);
        editForm.appendChild(noteWrap);
        editForm.appendChild(editError);
        editForm.appendChild(editActions);

        editForm.addEventListener('submit', async (event) => {
          event.preventDefault();
          saveBtn.disabled = true;
          editError.className = 'message';
          editError.textContent = '';

          const payload = {
            url: urlField.value.trim(),
            note: noteField.value.trim() || null,
          };
          if (ttlField.value === 'none') {
            payload.ttlSeconds = null;
          } else if (ttlField.value !== 'keep') {
            payload.ttlSeconds = Number(ttlField.value);
          }

          try {
            const res = await fetch('/api/urls/' + encodeURIComponent(item.code), {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'X-Admin-Passcode': currentPasscode,
              },
              body: JSON.stringify(payload),
            });
            const data = await res.json();

            if (!res.ok) {
              if (res.status === 401) {
                lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
                return;
              }
              editError.className = 'message error';
              editError.textContent = data.error || '更新に失敗しました。';
              saveBtn.disabled = false;
              return;
            }

            item.originalUrl = data.originalUrl;
            item.expiresAt = data.expiresAt;
            item.clicks = data.clicks;
            item.note = data.note;
            original.title = data.originalUrl;
            original.textContent = data.originalUrl;
            updateNoteEl();
            updateMetaText();

            editForm.remove();
            editForm = null;
            editBtn.textContent = '編集';
          } catch {
            editError.className = 'message error';
            editError.textContent = '更新中に通信エラーが発生しました。';
            saveBtn.disabled = false;
          }
        });

        card.appendChild(editForm);
        editBtn.textContent = '編集を閉じる';
      });

      card.appendChild(top);
      card.appendChild(noteEl);
      card.appendChild(original);
      card.appendChild(meta);
      return card;
    }

    function updatePanelSummary() {
      if (renderedItems.length === 0) {
        panelSummary.style.display = 'none';
        panelSummary.textContent = '';
        return;
      }
      const totalClicks = renderedItems.reduce(
        (sum, entry) => sum + (typeof entry.clicks === 'number' ? entry.clicks : 0),
        0
      );
      panelSummary.textContent =
        '表示中: ' + renderedItems.length + ' 件 ｜ 合計クリック数: ' + totalClicks + ' 回';
      panelSummary.style.display = 'block';
    }

    async function loadUrls(reset) {
      if (!currentPasscode) {
        lockApp('管理者パスコードを入力してください。');
        return;
      }

      clearListStatus();
      refreshListBtn.disabled = true;
      loadMoreBtn.disabled = true;

      if (reset) {
        nextCursor = null;
      }

      const params = new URLSearchParams({ limit: '50' });
      const searchQuery = searchInput.value.trim();
      const sortValue = sortSelect.value;
      if (searchQuery) {
        params.set('q', searchQuery);
      }
      if (sortValue && sortValue !== 'default') {
        params.set('sort', sortValue);
      }
      if (!reset && nextCursor) {
        params.set('cursor', nextCursor);
      }

      try {
        const res = await fetch('/api/urls?' + params.toString(), {
          headers: { 'X-Admin-Passcode': currentPasscode },
        });
        const data = await res.json();

        if (!res.ok) {
          if (res.status === 401) {
            lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
            return;
          }
          showListError(data.error || '一覧の取得に失敗しました。');
          return;
        }

        if (reset) {
          urlListEl.innerHTML = '';
          renderedItems = [];
        }

        if (reset && data.items.length === 0) {
          renderEmptyState(
            searchQuery ? '条件に一致する短縮URLはありません。' : '登録されている短縮URLはありません。'
          );
        } else {
          for (const item of data.items) {
            renderedItems.push(item);
            urlListEl.appendChild(createUrlItemElement(item));
          }
        }

        updatePanelSummary();
        nextCursor = data.cursor;
        loadMoreWrap.style.display = data.listComplete ? 'none' : 'block';
      } catch {
        showListError('一覧取得中に通信エラーが発生しました。');
      } finally {
        refreshListBtn.disabled = false;
        loadMoreBtn.disabled = false;
      }
    }

    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      if (searchTimer) {
        clearTimeout(searchTimer);
      }
      searchTimer = setTimeout(() => {
        loadUrls(true);
      }, 250);
    });
    sortSelect.addEventListener('change', () => loadUrls(true));
    refreshListBtn.addEventListener('click', () => loadUrls(true));
    loadMoreBtn.addEventListener('click', () => loadUrls(false));

    exportBtn.addEventListener('click', async () => {
      if (!currentPasscode) {
        lockApp('管理者パスコードを入力してください。');
        return;
      }

      clearListStatus();
      exportBtn.disabled = true;
      const originalText = exportBtn.textContent;
      exportBtn.textContent = '出力中...';

      try {
        const res = await fetch('/api/export', {
          headers: { 'X-Admin-Passcode': currentPasscode },
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
            return;
          }
          showListError(data.error || 'バックアップの出力に失敗しました。');
          return;
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const datePart = new Date().toISOString().slice(0, 10);
        a.download = 'cf-edge-shortener-backup-' + datePart + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch {
        showListError('バックアップ出力中に通信エラーが発生しました。');
      } finally {
        exportBtn.disabled = false;
        exportBtn.textContent = originalText;
      }
    });

    importBtn.addEventListener('click', () => {
      const isOpen = importPanel.style.display === 'flex';
      importPanel.style.display = isOpen ? 'none' : 'flex';
    });

    runImportBtn.addEventListener('click', async () => {
      if (!currentPasscode) {
        lockApp('管理者パスコードを入力してください。');
        return;
      }

      const file = importFileInput.files && importFileInput.files[0];
      if (!file) {
        importStatus.className = 'message error';
        importStatus.textContent = '復元する JSON ファイルを選択してください。';
        return;
      }

      runImportBtn.disabled = true;
      importStatus.className = 'message';
      importStatus.textContent = '';

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const items = Array.isArray(parsed) ? parsed : parsed && parsed.items;
        if (!Array.isArray(items)) {
          importStatus.className = 'message error';
          importStatus.textContent = 'JSON ファイル内に items 配列が見つかりませんでした。';
          return;
        }

        const res = await fetch('/api/import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Passcode': currentPasscode,
          },
          body: JSON.stringify({
            mode: importModeSelect.value,
            items,
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          if (res.status === 401) {
            lockApp(data.error || '認証が無効です。再度パスコードを入力してください。');
            return;
          }
          importStatus.className = 'message error';
          importStatus.textContent = data.error || 'インポートに失敗しました。';
          return;
        }

        const failedCount = Array.isArray(data.failed) ? data.failed.length : 0;
        importStatus.className = 'message success';
        importStatus.textContent =
          '復元完了：登録・更新 ' +
          data.imported +
          ' 件 ／ スキップ ' +
          data.skipped +
          ' 件 ／ エラー ' +
          failedCount +
          ' 件';
        importFileInput.value = '';
        loadUrls(true);
      } catch {
        importStatus.className = 'message error';
        importStatus.textContent = 'JSON ファイルの読み込みまたは通信に失敗しました。';
      } finally {
        runImportBtn.disabled = false;
      }
    });

    if (currentPasscode) {
      verifyPasscode(currentPasscode)
        .then((result) => {
          if (result.ok) {
            unlockApp(currentPasscode);
          } else {
            lockApp();
          }
        })
        .catch(() => lockApp());
    }
  </script>
</body>
</html>`;
}
