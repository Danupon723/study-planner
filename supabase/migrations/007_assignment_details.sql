-- 007_assignment_details.sql : extra assignment fields from Google Classroom
-- Run in Supabase SQL Editor after 006_course_details.sql. Uses "add column if not exists", so it is safe to re-run.
--
-- Not repeated here (already written in earlier migrations, run those first if you have not):
--   * 004_course_posts.sql    : table course_posts (+ RLS, 4 policies, index, grants) and assignments.topic_name
--   * 006_course_details.sql  : courses.section / description_heading / description / link_url
--
-- RLS / GRANT for public.assignments are intentionally NOT changed:
--   * policies (001) are row-level (user_id = auth.uid()) and cover new columns automatically
--   * grants (001) are table-level (authenticated only, "revoke all ... from anon, public"), so anon still has none
--
-- Sync must never write is_done_local or hidden (user-owned flags); the app code will omit both from upserts.

begin;

alter table public.assignments
  -- attachments as plain link metadata: [{type, title, url|null}] (https + allow-listed hosts; no file contents)
  add column if not exists materials         jsonb not null default '[]'::jsonb
    check (jsonb_typeof(materials) = 'array' and octet_length(materials::text) <= 20000),
  add column if not exists max_points        numeric
    check (max_points is null or (max_points >= 0 and max_points <= 1000000)),
  -- score the student received (studentSubmissions.assignedGrade) when Classroom has one
  add column if not exists assigned_grade    numeric
    check (assigned_grade is null or (assigned_grade >= 0 and assigned_grade <= 1000000)),
  -- courseWork.workType, e.g. ASSIGNMENT / SHORT_ANSWER_QUESTION / MULTIPLE_CHOICE_QUESTION
  add column if not exists work_type         text
    check (work_type is null or (char_length(work_type) <= 50 and work_type ~ '^[A-Z_]+$')),
  add column if not exists source_created_at timestamptz,
  add column if not exists source_updated_at timestamptz,
  -- "done in this app" flag set by the user; independent of the Classroom submission state
  add column if not exists is_done_local     boolean not null default false;

commit;
