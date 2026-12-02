-- 002_classroom_sync.sql : columns for read-only Google Classroom sync
-- Run in Supabase SQL Editor after 001_init.sql. Run once (add column is not idempotent here).
--
-- RLS / GRANT are intentionally NOT touched:
--   * policies are row-level (user_id = auth.uid()), so they cover new columns automatically
--   * grants in 001 are table-level, so authenticated gets the new columns; anon still has none

begin;

-- ---------------------------------------------------------------- courses

alter table public.courses
  add column source         text not null default 'manual' check (source in ('manual', 'classroom')),
  add column external_id    text,
  add column last_synced_at timestamptz;

-- ------------------------------------------------------------ assignments

alter table public.assignments
  add column source           text    not null default 'manual' check (source in ('manual', 'classroom')),
  add column external_id      text,
  add column submission_state text,
  add column is_late          boolean not null default false,
  add column link_url         text,
  add column hidden           boolean not null default false, -- user-hidden; sync must never overwrite
  add column last_synced_at   timestamptz;

-- ------------------------------------------------- unique keys for upsert
-- Deliberately NOT partial (no "where external_id is not null"):
-- PostgREST/supabase-js upsert(onConflict: 'user_id,source,external_id') cannot supply an index
-- predicate, so Postgres would reject a partial index with "no unique or exclusion constraint
-- matching the ON CONFLICT specification". A plain unique index gives the same guarantee, because
-- NULLs are distinct: manual rows (external_id is null) never collide with each other.

create unique index courses_user_source_external_uidx
  on public.courses (user_id, source, external_id);

create unique index assignments_user_source_external_uidx
  on public.assignments (user_id, source, external_id);

commit;
