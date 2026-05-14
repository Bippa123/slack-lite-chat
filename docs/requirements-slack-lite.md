# Slack簡易版アプリ — ベース要件定義

| 項目 | 内容 |
|------|------|
| 文書バージョン | 1.1 |
| 最終更新 | 2026-05-14 |
| 正本の場所 | 本リポジトリ（`chat`）の `docs/requirements-slack-lite.md` |

---

## 0. MVP 確定事項（スコープロック）

実装に入る前の前提を以下に固定する。変更する場合は本節と受け入れ基準をあわせて更新する。

| 論点 | 確定内容 | 備考 |
|------|----------|------|
| フェーズA（MVP）のリアルタイム | **含める**（計画 F-A7） | 新規メッセージを他クライアントへ即時配信する。第一選択は **WebSocket**。インフラで不可の場合は **SSE**、開発初期のみ **短間隔ポーリング（例: 3〜5 秒）** を暫定フォールバックとしてよい。 |
| MVP の認証 | **メールアドレス + パスワード** | ソーシャルログイン（OAuth）はフェーズB候補。 |
| ワークスペース | **単一ワークスペース** | 全ユーザーが同一スペースに所属。マルチテナントはフェーズC。 |
| クライアント | **Web のみ**（日本語UI） | レスポンシブ対応は推奨だがネイティブアプリは対象外。 |
| ホスティングと WebSocket | 長寿命接続が前提 | サーバレスのみで WS が困難な場合は、別途マネージドリアルタイム（Pusher 等）または常時起動バックエンドを要件に追加して再評価する。 |

---

## 1. 文書の位置づけ

- **目的**: チーム内の非同期／準同期コミュニケーションを、チャンネルとDMで行うWebアプリの**最小実装から拡張**までの共通言語を定義する。
- **スコープ**: 本書は「Slackのコアに近い部分」に限定。ワークフロー連携、ビデオ通話、高度な検索・コンプライアンス等は**拡張**として別枠。
- **前提**: 上記「0. MVP 確定事項」に従う。

---

## 2. ステークホルダーと利用シナリオ

| 役割 | 主な目的 |
|------|----------|
| 一般ユーザー | チャンネルで情報共有、DMで1対1連絡、未読把握 |
| 管理者 | メンバー招待、チャンネル作成・公開範囲の調整（必要なら） |

**代表的シナリオ**

1. ユーザーがログインし、所属ワークスペースのホーム（チャンネル一覧・DM）を見る。
2. チャンネルを選び、メッセージを投稿・閲覧する。
3. 別ユーザーにDMを送る。
4. 新着メッセージがあるチャンネル／DMが分かる（未読・バッジ等）。

---

## 3. 機能要件

### 3.1 フェーズA（MVP）

| ID | 要件 | 詳細 |
|----|------|------|
| F-A1 | アカウント | メール＋パスワード。セッションCookieまたはアクセストークンで認証状態を維持。 |
| F-A2 | ワークスペース | 1ワークスペース固定。全ユーザーが同一スペースに所属。 |
| F-A3 | プロフィール | 表示名、アバター（任意）。 |
| F-A4 | チャンネル | 作成、一覧、参加（公開チャンネルは全員閲覧可／参加は「入室」操作でよい）。 |
| F-A5 | メッセージ | テキスト投稿、時系列表示、同一チャンネル内の履歴取得（ページングまたは無限スクロール）。 |
| F-A6 | DM | 1対1の会話。相手ユーザーとのみ閲覧可能。 |
| F-A7 | リアルタイム | 新規メッセージを他クライアントに即時反映（WebSocket優先）。同一ユーザーの複数タブでも整合。 |
| F-A8 | 未読 | チャンネル／DMごとの「最後に読んだ位置」または「未読件数」のいずれか。 |

### 3.2 フェーズB

| ID | 要件 | 詳細 |
|----|------|------|
| F-B1 | スレッド | メッセージへの返信をスレッドとして束ねる。 |
| F-B2 | リアクション | 絵文字リアクション（件数表示）。 |
| F-B3 | メンション | `@displayName` または `@all` — 通知方針とセットで定義。 |
| F-B4 | ファイル | 画像・小容量ファイルのアップロードとメッセージへの添付。 |
| F-B5 | 編集・削除 | 自分のメッセージの編集／削除（削除ポリシーは製品で選択）。 |
| F-B6 | プライベートチャンネル | 招待メンバーのみ。 |
| F-B7 | 通知 | ブラウザ通知、メール通知（任意）。 |
| F-B8 | ソーシャルログイン | OAuth 等（F-A1 の拡張）。 |

### 3.3 フェーズC

- マルチワークスペース、ゲスト、App／Bot、ワークフロー、高度な検索、監査ログ、データエクスポート、SSO 等。

---

## 4. 非機能要件（ベースライン）

| 区分 | 要件 |
|------|------|
| 性能 | MVPは同時接続数十〜数百程度を想定。メッセージ送受信の体感遅延を小さく（目安: P95 数百ms以内、実値はサーバ・ネットワーク依存）。 |
| 可用性 | 単一サーバ構成でも可。本番ではバックアップ方針を文書化。 |
| セキュリティ | HTTPS、パスワードハッシュ（bcrypt等）、CSRF対策（Cookieセッション時）、XSS対策（出力エスケープ／CSP検討）。 |
| プライバシー | DMは当事者のみ。ログ・分析の取り扱いを方針として記載する。 |
| 互換性 | 最新Chrome／Edge／Safari／Firefoxの各最新メジャーをサポート対象とする。 |

---

## 5. データモデル（論理）

```mermaid
erDiagram
  Workspace ||--o{ Membership : has
  User ||--o{ Membership : has
  User ||--o{ Message : writes
  Channel ||--o{ Message : contains
  Conversation ||--o{ Message : contains
  User ||--o{ ConversationParticipant : in
  Conversation ||--o{ ConversationParticipant : has

  Workspace { uuid id string name }
  User { uuid id string email string displayName }
  Membership { uuid workspaceId uuid userId }
  Channel { uuid id uuid workspaceId string name bool isPrivate }
  Conversation { uuid id string type }
  ConversationParticipant { uuid conversationId uuid userId }
  Message { uuid id uuid authorId uuid channelId optional uuid conversationId string body timestamp createdAt }
```

- **Channel**: ワークスペース配下。`channelId` が付くメッセージはチャンネル投稿。
- **Conversation + ConversationParticipant**: DM用。2人の参加者で1会話を特定（または userId のソート済みペアでユニーク制約）。

---

## 6. 画面／ルーティング（案）

| 画面 | 主な要素 |
|------|----------|
| ログイン／登録 | フォーム、エラー表示 |
| メイン（3ペイン） | 左: ワークスペース名、チャンネル一覧、DM一覧。中央: メッセージリスト＋入力。右: 省略可（メンバー一覧など） |
| チャンネル作成 | 名前、公開／非公開（フェーズB以降なら） |

**URL例**: `/login`, `/register`, `/channels/:channelId`, `/dm/:conversationId`（または `/dm/:userId` でサーバが会話を解決）。

---

## 7. 画面遷移（1枚）

未ログイン時は認証系のみ。ログイン後はメインレイアウト内でチャンネル／DM／チャンネル作成を切り替える（フルページ遷移でも SPA でも可）。

```mermaid
flowchart TD
  subgraph public [未認証]
    Landing["/ または /login"]
    Login["/login"]
    Register["/register"]
  end
  subgraph app [認証後]
    Main["メインレイアウト /app"]
    Channel["/channels/:channelId"]
    DM["/dm/:conversationId"]
    NewChannel["/channels/new"]
  end
  Landing --> Login
  Landing --> Register
  Register --> Login
  Login --> Main
  Main --> Channel
  Main --> DM
  Main --> NewChannel
  NewChannel --> Main
  Channel --> Main
  DM --> Main
```

---

## 8. API 一覧（1枚）

パスは REST 風の例。実装では `/api/v1` プレフィックス等を付けてよい。認証は `Authorization: Bearer` またはセッションCookieのいずれか一方に統一する。

### 8.1 認証・ユーザー

| メソッド | パス | 説明 |
|----------|------|------|
| POST | `/auth/register` | 新規登録（メール・パスワード・表示名） |
| POST | `/auth/login` | ログイン、トークンまたはセッション確立 |
| POST | `/auth/logout` | ログアウト |
| GET | `/auth/me` | 現在ユーザー |

### 8.2 ワークスペース・メンバー（単一WS想定）

| メソッド | パス | 説明 |
|----------|------|------|
| GET | `/workspace` | 現在のワークスペース情報 |
| GET | `/workspace/members` | メンバー一覧（表示名・アバター） |

### 8.3 チャンネル

| メソッド | パス | 説明 |
|----------|------|------|
| GET | `/channels` | 参加中＋閲覧可能チャンネル一覧 |
| POST | `/channels` | チャンネル作成（MVPは公開のみでも可） |
| GET | `/channels/:channelId` | メタ情報 |
| POST | `/channels/:channelId/join` | 未参加なら参加（設計により省略可） |

### 8.4 メッセージ（チャンネル）

| メソッド | パス | 説明 |
|----------|------|------|
| GET | `/channels/:channelId/messages` | クエリ: `cursor`, `limit` — 時系列履歴 |
| POST | `/channels/:channelId/messages` | テキスト本文で投稿 |

### 8.5 DM

| メソッド | パス | 説明 |
|----------|------|------|
| GET | `/conversations` | DM一覧（相手・最終メッセージ・未読） |
| POST | `/conversations` | ボディ: `peerUserId` — 既存会話があればそれを返す |
| GET | `/conversations/:conversationId/messages` | 履歴（cursor/limit） |
| POST | `/conversations/:conversationId/messages` | 投稿 |

### 8.6 既読／未読

| メソッド | パス | 説明 |
|----------|------|------|
| PUT | `/read/channels/:channelId` | 最終既読位置を更新（ボディまたはサーバ時刻） |
| PUT | `/read/conversations/:conversationId` | 同上 |

### 8.7 WebSocket（リアルタイム）

| 項目 | 内容 |
|------|------|
| 接続 | `wss://.../ws`（例）。クエリまたは初回メッセージでトークン認証。 |
| クライアント購読 | 接続後 `subscribe` で `channelIds` / `conversationIds` を登録（またはワークスペース単位でブロードキャストしクライアントでフィルタ）。 |
| サーバーイベント `message.created` | ペイロード: `message`（id, authorId, body, createdAt, channelId または conversationId）。 |
| サーバーイベント `message.updated` | フェーズB（編集）で使用。 |

---

## 9. 受け入れ基準（MVP）

1. ユーザーA・Bが別ブラウザでログインし、同一チャンネルで双方向にメッセージが**即時**表示される。
2. AとBのDMは、第三者Cの画面に**表示されない**。
3. ページリロード後も、直近のメッセージ履歴が**順序どおり**取得できる。
4. 未読（または最終既読位置）が、少なくとも一覧上で区別できる。

---

## 10. 明示的に「やらない」こと（初期）

- 音声・ビデオ通話、画面共有
- メッセージの全文検索Elasticsearch級
- 法令対応の完全なアーカイブ／eDiscovery

---

## 11. 次のアクション（実装フェーズ）

1. 選定したランタイム（Node、Python、Go 等）とDB（PostgreSQL 推奨）でスキーマを物理設計に落とす。
2. WebSocket 認証・ルーム設計を詳細化する（購読単位、切断時の再送要不要）。
3. UI ワイヤーまたはコンポーネント一覧を起票し、F-A4〜A8 の画面から実装する。
