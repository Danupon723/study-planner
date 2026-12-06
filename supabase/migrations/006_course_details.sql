-- 006_course_details.sql : extra course fields from Google Classroom (section, description, link)
-- Run in Supabase SQL Editor after 005_timetable_slot_nullable_course.sql.
-- Uses "add column if not exists" so it is safe to re-run.
--
-- RLS / GRANT are intentionally NOT changed:
--   * the courses policies (001) are row-level (user_id = auth.uid()), so they cover new columns automatically
--   * the grants in 001 are table-level (authenticated only; "revoke all ... from anon, public"), so new columns
--     get the same privileges and anon still has none
-- The existing courses.teacher column (001) is reused for teacher full names; no e-mail or photo is stored.

begin;

alter table public.courses
  add column if not exists section             text check (section is null or char_length(section) <= 100),
  add column if not exists description_heading text check (description_heading is null or char_length(description_heading) <= 300),
  add column if not exists description         text check (description is null or char_length(description) <= 5000),
  add column if not exists link_url            text check (
    link_url is null
    or (char_length(link_url) <= 2048 and link_url ~ '^https://classroom\.google\.com/[^[:space:]]*$')
  );

commit;
