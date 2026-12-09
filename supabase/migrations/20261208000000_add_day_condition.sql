-- 日付別のひとことは既存の day_notes.note をそのまま使う。
-- 未記録は NULL。既存のメモと done_logs は変更しない。
begin;

create table if not exists ippo.day_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  note text not null default '',
  unique (user_id, date)
);

alter table ippo.day_notes
  add column if not exists condition text check (condition in ('wave', 'calm'));

grant all on ippo.day_notes to anon, authenticated, service_role;
alter table ippo.day_notes enable row level security;
drop policy if exists "own day_notes" on ippo.day_notes;
create policy "own day_notes" on ippo.day_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
commit;
