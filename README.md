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

- `supabase/migrations/20261209010000_add_mood_entries.sql`
  - 調子を1日に何度でも投稿できる `mood_entries` を追加します。
  - 下記2つの調子関連migrationの後、アプリ更新前に実行してください。
  - 旧日別記録は時刻未記録の投稿へコピーします。元データ・完了履歴は保持します。
  - 時刻のなかった記録はグラフへ配置せず、履歴から日時を追加できます。
  - 調子のない旧メモは「以前の日別メモ」として表示します。

- `supabase/migrations/20261209000000_expand_day_conditions.sql`
  - 調子を5段階へ拡張します。現在の表示名は「危険・厳しい・耐えてる・穏やか・元気」です。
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

きろく帳では日付を選び、調子を1タップで時刻付きの投稿として記録します。同じボタンも別の投稿になります。
今日は1タップで現在時刻に投稿します。今日以外の日付では入力画面を開き、空欄から時刻を指定して保存します。
入力画面ではひとことも任意で添えられ、キャンセルした場合は投稿されません。保存後も日時を編集できます。
「ひとこと」は投稿後に任意で添えられます。文章だけの新規投稿はできません。
日別グラフは横軸が0〜24時、縦軸が5段階の調子です。1件ならアイコンだけ、複数件なら薄い線で結びます。
カレンダーはその日の最多の調子を表示し、同数ならその候補の中で最後の投稿を採用します。時刻未記録の旧投稿は時刻付き投稿より前として扱います。
グラフのアイコンまたは履歴を押すと、調子・ひとこと・記録日時の編集、確認後の削除ができます。
編集・削除の保存が成功すると、グラフとカレンダーを再集計します。キャンセルは変更を保存しません。
メモのある日は日付の背景で示します。
「できたこと」はタスクの完了履歴を表示します。

## 初期データ

新規ログインユーザーのデータが空の場合、`src/seed.ts` のダミー初期データが投入されます。
既存ユーザーに対して再投入はされません。
