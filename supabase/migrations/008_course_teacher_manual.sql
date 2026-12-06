-- 008_course_teacher_manual.sql : teacher name typed by the user, separate from the synced courses.teacher
-- Run in Supabase SQL Editor after 007_assignment_details.sql. "add column if not exists" makes it safe to re-run.
--
-- courses.teacher is overwritten by every Classroom sync; courses.teacher_manual is never written by sync.
-- The app shows teacher_manual when set, otherwise teacher.
--
-- RLS / GRANT are intentionally NOT changed:
--   * courses policies (001) are row-level (user_id = auth.uid()) so they cover the new column automatically
--   * grants (001) are table-level (authenticated only; "revoke all ... from anon, public") so the column gets the same
--     privileges and anon still has none

begin;

alter table public.courses
  add column if not exists teacher_manual text
    check (teacher_manual is null or char_length(teacher_manual) <= 200);

commit;
