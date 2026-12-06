-- 004_course_posts.sql : announcements + course materials from Google Classroom, topic names on assignments
-- Run in Supabase SQL Editor after 003_course_hidden.sql. Run once (add column / create table are not idempotent here).
-- Stores plain text only: no HTML, no file contents, no e-mail addresses. Attachments are kept as
-- {type, title, url|null} link metadata (https + allow-listed hosts only; enforced in app code).

begin;

-- ------------------------------------------------ assignments.topic_name

alter table public.assignments
  add column topic_name text check (topic_name is null or char_length(topic_name) <= 200);

-- ------------------------------------------------------------- course_posts

create table public.course_posts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id         uuid not null references public.courses(id) on delete cascade,
  kind              text not null check (kind in ('announcement', 'material')),
  source            text not null default 'classroom' check (source in ('classroom')),
  external_id       text not null,
  title             text not null check (char_length(title) <= 300),
  body              text not null default '' check (char_length(body) <= 20000),
  materials         jsonb not null default '[]'::jsonb
                    check (jsonb_typeof(materials) = 'array' and octet_length(materials::text) <= 20000),
  topic_name        text check (topic_name is null or char_length(topic_name) <= 200),
  link_url          text check (link_url is null or char_length(link_url) <= 2048),
  source_created_at timestamptz,
  source_updated_at timestamptz,
  hidden            boolean not null default false, -- user-hidden; sync must never overwrite
  last_synced_at    timestamptz,
  created_at        timestamptz default now()
);

-- Plain unique constraint (not partial) so PostgREST upsert(onConflict) can target it. See 002 for why.
alter table public.course_posts
  add constraint course_posts_user_source_external_key unique (user_id, source, external_id);

create index course_posts_user_id_idx on public.course_posts (user_id);
create index course_posts_course_kind_idx
  on public.course_posts (course_id, kind, source_updated_at desc);

-- ------------------------------------------------------------------- RLS

alter table public.course_posts enable row level security;

create policy course_posts_select on public.course_posts for select to authenticated
  using ((select auth.uid()) = user_id);

create policy course_posts_insert on public.course_posts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid()))
  );

create policy course_posts_update on public.course_posts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.courses c where c.id = course_id and c.user_id = (select auth.uid()))
  );

create policy course_posts_delete on public.course_posts for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- grants
-- Supabase default privileges may grant broadly on new tables; reset explicitly, then grant the minimum.

revoke all on public.course_posts from anon, public, authenticated;
grant select, insert, update, delete on public.course_posts to authenticated;
-- (truncate / references / trigger are covered by "revoke all ... from authenticated" above)

commit;
