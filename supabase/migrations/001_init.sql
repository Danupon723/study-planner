-- 001_init.sql : courses, timetable_slots, assignments
-- Run in Supabase SQL Editor. Safe to read top-to-bottom; not idempotent (run once).

begin;

-- ---------------------------------------------------------------- tables

create table public.courses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  teacher    text,
  room       text,
  color      text,
  created_at timestamptz default now()
);

create table public.timetable_slots (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id   uuid not null references public.courses(id) on delete cascade,
  day_of_week int  not null check (day_of_week between 1 and 7), -- 1 = Monday
  start_time  time not null,
  end_time    time not null,
  room        text,
  check (end_time > start_time)
);

create table public.assignments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id   uuid references public.courses(id) on delete set null,
  title       text not null,
  description text,
  due_at      timestamptz,
  status      text not null default 'todo' check (status in ('todo', 'done')),
  created_at  timestamptz default now()
);

-- --------------------------------------------------------------- indexes

create index courses_user_id_idx            on public.courses (user_id);
create index timetable_slots_user_day_idx   on public.timetable_slots (user_id, day_of_week);
create index timetable_slots_course_id_idx  on public.timetable_slots (course_id);
create index assignments_user_due_idx       on public.assignments (user_id, due_at);
create index assignments_course_id_idx      on public.assignments (course_id);

-- ------------------------------------------------------------------- RLS

alter table public.courses         enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.assignments     enable row level security;

-- courses
create policy courses_select on public.courses for select to authenticated
  using ((select auth.uid()) = user_id);
create policy courses_insert on public.courses for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy courses_update on public.courses for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy courses_delete on public.courses for delete to authenticated
  using ((select auth.uid()) = user_id);

-- timetable_slots (course_id must belong to the same user)
create policy timetable_slots_select on public.timetable_slots for select to authenticated
  using ((select auth.uid()) = user_id);
create policy timetable_slots_insert on public.timetable_slots for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid()))
  );
create policy timetable_slots_update on public.timetable_slots for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid()))
  );
create policy timetable_slots_delete on public.timetable_slots for delete to authenticated
  using ((select auth.uid()) = user_id);

-- assignments (course_id, if set, must belong to the same user)
create policy assignments_select on public.assignments for select to authenticated
  using ((select auth.uid()) = user_id);
create policy assignments_insert on public.assignments for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (course_id is null
         or exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid())))
  );
create policy assignments_update on public.assignments for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (course_id is null
         or exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid())))
  );
create policy assignments_delete on public.assignments for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- grants
-- Supabase default privileges may grant to anon on new tables; revoke explicitly.

revoke all on public.courses         from anon, public;
revoke all on public.timetable_slots from anon, public;
revoke all on public.assignments     from anon, public;

grant select, insert, update, delete on public.courses         to authenticated;
grant select, insert, update, delete on public.timetable_slots to authenticated;
grant select, insert, update, delete on public.assignments     to authenticated;

commit;
