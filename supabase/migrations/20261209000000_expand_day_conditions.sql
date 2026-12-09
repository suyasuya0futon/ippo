-- 5段階に拡張。既存の wave / calm、未記録の NULL はそのまま保持する。
begin;

alter table ippo.day_notes drop constraint if exists day_notes_condition_check;
alter table ippo.day_notes add constraint day_notes_condition_check
  check (condition in ('danger', 'wave', 'coping', 'calm', 'energetic'));

notify pgrst, 'reload schema';
commit;
