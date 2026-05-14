# Slack簡易版（chat）

要件は [docs/requirements-slack-lite.md](docs/requirements-slack-lite.md) を正とします。

**リポジトリ**: https://github.com/Bippa123/slack-lite-chat

## 構成

- **server** — Express + SQLite（better-sqlite3）+ WebSocket（`ws`）。REST API は `/api` 配下。
- **client** — Vite + React + TypeScript。日本語 UI。

## 必要環境

- Node.js 20 以上推奨（`npm` が PATH に通っていること）
- npm 10 以上
- Windows で `better-sqlite3` をビルドする場合、Visual Studio の「C++ によるデスクトップ開発」ワークロード（または Build Tools）が必要なことがあります。

## 開発

リポジトリ直下で依存関係を入れ、開発サーバを起動します。

```bash
npm install
npm run dev
```

- フロント: http://localhost:5173 （API / WS は Vite のプロキシ経由）
- API 単体: http://localhost:3001/api/health

別ターミナルでなく **1 コマンド**で両方起動します（`concurrently`）。

## 本番ビルド

```bash
npm run build
npm start
```

`client/dist` をビルドしたうえで、`server` がポート `PORT`（既定 3001）で静的ファイルと API / WebSocket を同じオリジンから配信します。

## 環境変数

| 変数 | 説明 |
|------|------|
| `PORT` | サーバーポート（既定: 3001） |
| `JWT_SECRET` | JWT 署名鍵（本番では必ず強いランダム文字列に変更） |
| `DATABASE_PATH` | SQLite ファイルパス（省略時は `server/data/app.db`） |

`.env` はサーバー実行時に手動で読み込む実装にはしていません。本番では `JWT_SECRET` をプロセス環境に設定してください。

## ライセンス

MIT
