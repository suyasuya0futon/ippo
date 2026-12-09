-- IPPO のテーブル定義（Supabase の SQL Editor に貼って実行）
-- 他アプリ(public スキーマ)と衝突しないよう、専用スキーマ "ippo" に作る。
-- 実行後、ダッシュボードで Settings → API → Exposed schemas に "ippo" を追加すること。
-- 何度実行しても安全。

create extension if not exists "pgcrypto";

create schema if not exists ippo;
grant usage on schema ippo to anon, authenticated, service_role;

-- アイテム（やること）
create table if not exists ippo.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  tag text,
  recurring boolean not null default false,
  repeat_days integer not null default 127 check (repeat_days between 1 and 127),
  exclude_holidays boolean not null default false,
  bucket text not null default 'someday',
  scheduled_date date,
  sort_order double precision not null default 0,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  done_at timestamptz
);

-- 手順
create table if not exists ippo.steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null references ippo.items (id) on delete cascade,
  title text not null,
  sort_order int not null default 0,
  done boolean not null default false,
  done_at timestamptz
);

-- 今日やること
create table if not exists ippo.today_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null references ippo.items (id) on delete cascade,
  date date not null,
  sort_order int not null default 0
);

-- できたことログ（アイテムを消しても残す。item への外部キーは張らない）
create table if not exists ippo.done_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  ref_type text not null,
  ref_id uuid not null,
  title text not null,
  tag text,
  done_at timestamptz not null default now()
);

-- 1日のメモ（ユーザーごとに1日1件）
create table if not exists ippo.day_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  note text not null default '',
  condition text check (condition in ('danger', 'wave', 'coping', 'calm', 'energetic')),
  mood_migrated boolean not null default false,
  unique (user_id, date)
);

-- 時刻付きの調子投稿。時刻不明は旧日別記録の移行分に限る。
create table if not exists ippo.mood_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  recorded_at timestamptz,
  condition text not null check (condition in ('danger', 'wave', 'coping', 'calm', 'energetic')),
  note text not null default '',
  created_at timestamptz not null default now(),
  source_day_note_id uuid unique,
  check (recorded_at is not null or source_day_note_id is not null)
);

-- ユーザー設定（フラグの自動繰り上げ判定などに使う。ユーザーごとに1件）
create table if not exists ippo.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  last_promote_date date
);

-- OpenAI Realtime の開始セッション記録（上限チェック用）
create table if not exists ippo.ai_realtime_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  model text not null,
  max_seconds integer not null default 180,
  estimated_cost_usd numeric(10, 4) not null default 0.0166
);

-- AI会話ログ（音声は保存せず、文字起こしとAIの発話だけをタスクごとに残す）
create table if not exists ippo.ai_conversation_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null references ippo.items (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- Keep メモ（画像本体は private な Storage bucket に保存）
create table if not exists ippo.keep_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(text) <= 20000)
);

create table if not exists ippo.keep_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null references ippo.keep_notes (id) on delete cascade,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/webp', 'image/jpeg', 'image/png')),
  file_size bigint not null check (file_size > 0 and file_size <= 5242880),
  created_at timestamptz not null default now()
);

create index if not exists idx_items_user on ippo.items (user_id);
create index if not exists idx_steps_item on ippo.steps (item_id);
create index if not exists idx_today_user_date on ippo.today_items (user_id, date);
create index if not exists idx_logs_user_date on ippo.done_logs (user_id, date);
create index if not exists mood_entries_user_date_idx on ippo.mood_entries (user_id, date, recorded_at);
create index if not exists ai_realtime_sessions_started_at_idx
  on ippo.ai_realtime_sessions (started_at);
create index if not exists ai_realtime_sessions_user_started_at_idx
  on ippo.ai_realtime_sessions (user_id, started_at);
create index if not exists ai_conversation_messages_item_created_at_idx
  on ippo.ai_conversation_messages (item_id, created_at);
create index if not exists keep_notes_user_created_idx on ippo.keep_notes (user_id, created_at desc);
create index if not exists keep_attachments_note_idx on ippo.keep_attachments (note_id, created_at);

-- PostgREST 経由で読み書きできるよう権限を付与（行の制御は RLS が行う）
grant all on all tables in schema ippo to anon, authenticated, service_role;
alter default privileges in schema ippo grant all on tables to anon, authenticated, service_role;

-- 行レベルセキュリティ（RLS）
alter table ippo.items enable row level security;
alter table ippo.steps enable row level security;
alter table ippo.today_items enable row level security;
alter table ippo.done_logs enable row level security;
alter table ippo.day_notes enable row level security;
alter table ippo.mood_entries enable row level security;
alter table ippo.user_settings enable row level security;
alter table ippo.ai_realtime_sessions enable row level security;
alter table ippo.ai_conversation_messages enable row level security;
alter table ippo.keep_notes enable row level security;
alter table ippo.keep_attachments enable row level security;

drop policy if exists "own items" on ippo.items;
create policy "own items" on ippo.items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own steps" on ippo.steps;
create policy "own steps" on ippo.steps
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own today" on ippo.today_items;
create policy "own today" on ippo.today_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own logs" on ippo.done_logs;
create policy "own logs" on ippo.done_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own day_notes" on ippo.day_notes;
create policy "own day_notes" on ippo.day_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own mood entries" on ippo.mood_entries;
create policy "own mood entries" on ippo.mood_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own user_settings" on ippo.user_settings;
create policy "own user_settings" on ippo.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own ai realtime sessions" on ippo.ai_realtime_sessions;
create policy "own ai realtime sessions" on ippo.ai_realtime_sessions
  for select using (auth.uid() = user_id);

drop policy if exists "own ai conversation messages" on ippo.ai_conversation_messages;
create policy "own ai conversation messages" on ippo.ai_conversation_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own keep notes" on ippo.keep_notes;
create policy "own keep notes" on ippo.keep_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own keep attachments" on ippo.keep_attachments;
create policy "own keep attachments" on ippo.keep_attachments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ippo-keep', 'ippo-keep', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ippo keep select own files" on storage.objects;
create policy "ippo keep select own files" on storage.objects
  for select to authenticated
  using (bucket_id = 'ippo-keep' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "ippo keep insert own files" on storage.objects;
create policy "ippo keep insert own files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ippo-keep' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "ippo keep delete own files" on storage.objects;
create policy "ippo keep delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'ippo-keep' and (storage.foldername(name))[1] = auth.uid()::text);
