# cf-edge-shortener

Cloudflare Workers + Workers KV（Hono）で構築したURL短縮サービスです。  
現在は Cloudflare アカウント未作成の前提で、ローカルの Miniflare エミュレータ環境のみで開発・動作確認・自動テストが完結する構成になっています。

## 技術スタック

- **ランタイム**: Cloudflare Workers
- **言語**: TypeScript
- **Webフレームワーク**: Hono
- **データストア**: Cloudflare Workers KV（Binding名: `URLS_KV`）
- **ローカル実行・デプロイCLI**: Wrangler
- **テスト**: Vitest + `@cloudflare/vitest-pool-workers`

## セットアップ

```bash
npm install
```

## ローカル開発（動作確認）

ローカル実行時は、リポジトリルートに `.dev.vars` を作成して作成保護用パスコードを設定します（`.gitignore` により Git には含まれません）：

```ini
ADMIN_PASSCODE=local-dev-passcode
```

```bash
npm run dev
```

起動後、ブラウザで `http://localhost:8787` にアクセスすると、URL短縮用のWeb UIが表示されます。

- `GET /`: 動作確認用 Web UI
- `GET /api/health`: ヘルスチェック（`{ "status": "ok" }`）
- `POST /api/shorten`: 短縮URL発行 API（`X-Admin-Passcode` または `Authorization: Bearer <passcode>` ヘッダー必須）
  ```json
  {
    "url": "https://example.com/very/long/path",
    "customCode": "my-link"
  }
  ```
- `GET /:code`: 元のURLへ `302 Found` リダイレクト

## 自動テスト・型チェック

```bash
# 統合テスト（Workers ランタイム / Miniflare 上で実行）
npm test

# TypeScript 型チェック
npx tsc --noEmit
```

## 今後の本番デプロイ手順（Cloudflare アカウント作成後）

1. **Cloudflare にログイン**
   ```bash
   npx wrangler login
   ```
2. **本番用の Workers KV Namespace を作成**
   ```bash
   npx wrangler kv namespace create URLS_KV
   ```
3. **`wrangler.jsonc` の更新**  
   コマンド出力に表示された `id` を、`wrangler.jsonc` の `kv_namespaces[0].id`（現在は `local-dev-placeholder-id`）に置き換えます。
4. **管理者パスコード（Secret）を登録**
   ```bash
   npx wrangler secret put ADMIN_PASSCODE
   ```
5. **デプロイ**
   ```bash
   npx wrangler deploy
   ```

## 補足

- 設計の詳細は [DESIGN_PLAN.md](./DESIGN_PLAN.md) を参照してください。
- `wrangler.jsonc` の `compatibility_date` は、導入済み `@cloudflare/vitest-pool-workers` が同梱する `workerd` バイナリが対応する最新日付（`2026-08-22`）に設定しています。
