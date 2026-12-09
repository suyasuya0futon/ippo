-- きろく帳：時刻付きの調子投稿。既存の日別記録も失わずに引き継ぐ。
begin;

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

create index if not exists mood_entries_user_date_idx on ippo.mood_entries (user_id, date, recorded_at);
grant all on ippo.mood_entries to anon, authenticated, service_role;
alter table ippo.mood_entries enable row level security;
drop policy if exists "own mood entries" on ippo.mood_entries;
create policy "own mood entries" on ippo.mood_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 過去の時刻は推測しない。旧データはそのまま残し、調子とメモを投稿へコピーする。
-- 移行済みフラグにより、移行後に削除した投稿もSQL再実行で復活しない。
alter table ippo.day_notes add column if not exists mood_migrated boolean not null default false;
insert into ippo.mood_entries (user_id, date, condition, note, source_day_note_id)
select user_id, date, condition, note, id from ippo.day_notes
where condition is not null and not mood_migrated
on conflict (source_day_note_id) do nothing;
update ippo.day_notes set mood_migrated = true where condition is not null and not mood_migrated;

notify pgrst, 'reload schema';
commit;
