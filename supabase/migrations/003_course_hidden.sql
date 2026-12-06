-- 003_course_hidden.sql : let users hide a course (e.g. an old Classroom course)
-- Run in Supabase SQL Editor after 002_classroom_sync.sql. Run once.
-- RLS / GRANT untouched: row-level policies and table-level grants cover the new column.
-- Sync never sends this column, so a hidden course stays hidden after re-sync.

alter table public.courses
  add column hidden boolean not null default false;
