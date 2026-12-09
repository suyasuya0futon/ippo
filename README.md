# IPPO

AI サポート付きのタスク管理アプリです。

## 開発

```bash
npm install
npm run dev
```

本番ビルド確認:

```bash
npm run build
```

lint:

```bash
npm run lint
```

## 環境変数

`.env.example` をコピーして `.env.local` を作成します。

```bash
VITE_SUPABASE_URL=https://YOUR-PROJECT-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

`VITE_SUPABASE_ANON_KEY` は Supabase の anon public key です。service role key はクライアントに置かないでください。

## Supabase セットアップ

IPPO のテーブルは `ippo` スキーマに作ります。

新規 Supabase プロジェクトで初めて作る場合:

1. Supabase SQL Editor で `supabase/schema.sql` を実行する
2. Supabase Dashboard の Settings -> API -> Exposed schemas に `ippo` を追加する
3. アプリを起動して GitHub ログインを確認する

## 既存DBの migration

`schema.sql` は `create table if not exists` を使っているため、既存テーブルへ後から列を追加する用途には使えません。
既存DBを更新するときは、必要な migration SQL を Supabase SQL Editor で実行してください。

現在の migration:

- `supabase/migrations/20261209000000_expand_day_conditions.sql`
  - 調子を「危険・波が激しい・耐えれてる・おだやか・元気」の5段階へ拡張します。
  - 上記の順に、爆発・ギザギザ・細かい波・横線・きらめき付き横線のSVGで表示します。
  - 既存環境では `20261208000000_add_day_condition.sql` の後、アプリ更新前に実行してください。
  - 既存の調子・メモ・完了履歴は保持します。

- `supabase/migrations/20261208000000_add_day_condition.sql`
  - きろく帳の月別カレンダー用に `day_notes.condition` を追加します。
  - 既存環境ではアプリ更新前に実行してください。既存のメモ・完了履歴は保持します。

- `supabase/migrations/20260818000000_add_keep.sql`
  - Keep メモ用テーブルと、非公開画像バケット・アクセス制御を追加します。

- `supabase/migrate_tag.sql`
  - 旧 `items.tags text[]` を `items.tag text` に移行します。
- `supabase/migrate_tag_and_notes.sql`
  - `done_logs.tag` を追加します。
  - 旧 `done_logs.memo` を廃止します。
  - `day_notes` テーブルを作成します。

migration を実行した後、必要に応じてアプリを再読み込みしてください。

きろく帳では月をめくって日付を選び、調子を1タップで記録できます。同じボタンで解除できます。
「ひとこと」は任意で、入力後に保存ボタンを押します。空欄にして保存するとメモだけ消せます。
「できたこと」はタスクの完了履歴を表示します。

## 初期データ

新規ログインユーザーのデータが空の場合、`src/seed.ts` のダミー初期データが投入されます。
既存ユーザーに対して再投入はされません。
