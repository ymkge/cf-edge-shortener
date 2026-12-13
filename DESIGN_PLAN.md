# 設計計画書：Cloudflare Workers + KV 超高速URL短縮サービス

## 1. プロジェクト概要と目的
- **目的**: Cloudflare のエッジコンピューティング（Cloudflare Workers）と分散キーバリューストア（Workers KV）の仕組み、およびローカル開発ツール（Wrangler）のワークフローを実践的に習得する。
- **前提条件**: 
  - Cloudflare アカウント作成・本番デプロイは後続フェーズで実施するため、本フェーズでは **ローカル環境（`wrangler dev`）での完全動作と自動テストのパス** を完了条件とする。
  - ローカル実行時は Wrangler が提供するエミュレータ（Miniflare）を使用し、KV の読み書きもローカルで完結させる。

## 2. 技術スタック
- **ランタイム**: Cloudflare Workers
- **言語**: TypeScript
- **Webフレームワーク**: Hono（Cloudflare Workers 最適化済みの軽量ルーター）
- **データストア**: Cloudflare Workers KV（Binding名: `URLS_KV`）
- **パッケージマネージャ**: npm
- **ビルド・ローカル実行CLI**: Wrangler (`wrangler`)
- **テストフレームワーク**: Vitest + `@cloudflare/vitest-pool-workers`（Workers ランタイム上での統合テスト用）

## 3. ディレクトリ構成
```text
cf-edge-shortener/
├── src/
│   ├── index.ts          # エントリポイント（Hono アプリケーション・ルーティング定義）
│   ├── routes/
│   │   ├── api.ts        # 短縮URL生成 API (POST /api/shorten)
│   │   └── redirect.ts   # リダイレクト処理 (GET /:code)
│   ├── utils/
│   │   ├── id.ts         # ランダム短縮コード生成ロジック（衝突回避考慮）
│   │   └── validator.ts  # URL形式・セキュリティバリデーション
│   └── views/
│       └── home.ts       # シンプルな動作確認用Web UI（HTMLテンプレート）
├── test/
│   └── index.spec.ts     # API・リダイレクト・バリデーションの統合テスト
├── wrangler.jsonc        # Cloudflare Workers & KV バインディング設定
├── package.json
├── tsconfig.json
└── README.md             # セットアップ・ローカル起動・今後のデプロイ手順
```

## 4. 機能要件・API仕様

### 4.1 動作確認用 Web UI (`GET /`)
- ブラウザからアクセスした際、URL入力フォームと「短縮する」ボタンを表示する。
- JavaScript（`fetch`）で `POST /api/shorten` を呼び出し、発行された短縮URLとワンクリックコピーボタンを画面に表示する。
- 外部CSSフレームワークには依存せず、インラインのクリーンな最小限のCSSで完結させる。

### 4.2 短縮URL発行 API (`POST /api/shorten`)
- **リクエスト Body (JSON)**:
  ```json
  {
    "url": "https://example.com/very/long/path",
    "customCode": "my-link"
  }
  ```
  ※ `customCode` は任意項目（未指定時は6文字の英数字を自動生成）。
- **バリデーション仕様**:
  - `url` が必須であること。
  - `http://` または `https://` で始まる有効なURL形式であること（`javascript:` 等のスキームによるオープンリダイレクト・XSSを防止）。
  - 自ドメインへの無限リダイレクトループを防ぐチェックを行うこと。
  - `customCode` 指定時は、英数字とハイフンのみ（3〜20文字）を許可し、予約語（`api`, `health`, `favicon.ico`）を弾くこと。
- **KV 保存仕様**:
  - Key: 短縮コード（例: `aB3x9Z`）
  - Value: 元URLの文字列（またはメタデータを含むJSON文字列）
  - すでに同じキーが存在する場合、自動生成時は最大3回まで再生成を試み、`customCode` 指定時は `409 Conflict` を返す。
- **レスポンス (201 Created)**:
  ```json
  {
    "code": "aB3x9Z",
    "shortUrl": "http://localhost:8787/aB3x9Z",
    "originalUrl": "https://example.com/very/long/path"
  }
  ```

### 4.3 リダイレクト処理 (`GET /:code`)
- パスパラメータ `code` をキーとして `URLS_KV.get(code)` を実行する。
- **存在する場合**: HTTPステータス `302 Found`（キャッシュ挙動の検証がしやすい一時リダイレクト）で元URLへリダイレクトする。
- **存在しない場合**: HTTPステータス `404 Not Found` と分かりやすいエラーメッセージ（JSONまたはHTML）を返す。

### 4.4 ヘルスチェック (`GET /api/health`)
- Workers の稼働状態を確認するため `{ "status": "ok" }`（200 OK）を返す。

## 5. 設定ファイル仕様 (`wrangler.jsonc`)
- Cloudflare アカウント未作成でもローカル開発・テストがエラーなく動作するよう、ダミーの `id` を設定した KV バインディングを定義する。
```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "cf-edge-shortener",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "kv_namespaces": [
    {
      "binding": "URLS_KV",
      "id": "local-dev-placeholder-id"
    }
  ]
}
```

## 6. Antigravity 実装ステップ（順序厳守）
1. **プロジェクト初期化**: `npm init` および必要パッケージ（`hono`, `wrangler`, `typescript`, `@cloudflare/workers-types`, `vitest`, `@cloudflare/vitest-pool-workers`）のインストール。
2. **設定ファイル作成**: `tsconfig.json` と `wrangler.jsonc` の作成。
3. **コアロジック実装**: `src/utils/validator.ts` および `src/utils/id.ts` の実装。
4. **ルーティング・UI実装**: `src/views/home.ts`, `src/routes/api.ts`, `src/routes/redirect.ts`, `src/index.ts` の実装。
5. **統合テスト作成と実行**: `test/index.spec.ts` を作成し、`npx vitest run` で全テストケース（正常系・異常系バリデーション・404・重複キー）がパスすることを確認。
6. **README整備**: ローカル起動コマンド（`npm run dev`）および将来 Cloudflare アカウント作成後に本番KVを作成してデプロイする手順を `README.md` に記載。
