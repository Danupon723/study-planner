-- 005_timetable_slot_nullable_course.sql : keep timetable slots when their course is deleted
-- Run in Supabase SQL Editor after 004_course_posts.sql. Run once.
--
-- Before: timetable_slots.course_id was NOT NULL with ON DELETE CASCADE, so deleting a course (for example
-- via "delete all data imported from Classroom") also deleted slots the user created.
-- After: course_id is nullable and ON DELETE SET NULL; the slot survives as a "no course" slot and the
-- user can re-attach it to another course by editing it.
--
-- This applies to ANY course deletion, not only the Classroom import cleanup.
-- The RLS policies are recreated so that an existing slot with course_id = null can still be updated
-- (the old "exists (select ... where c.id = course_id)" check is false for null). New slots still need a course.

begin;

alter table public.timetable_slots
  alter column course_id drop not null;

alter table public.timetable_slots
  drop constraint timetable_slots_course_id_fkey,
  add constraint timetable_slots_course_id_fkey
    foreign key (course_id) references public.courses(id) on delete set null;

-- insert: a course is still required (and must be the user's own)
-- update: course_id may be null (orphan slot); if set it must be the user's own course
drop policy timetable_slots_update on public.timetable_slots;
create policy timetable_slots_update on public.timetable_slots for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (course_id is null
         or exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid())))
  );

commit;
