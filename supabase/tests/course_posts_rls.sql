-- course_posts_rls.sql : manual RLS check for public.course_posts
-- Run in the Supabase SQL Editor AFTER 004_course_posts.sql. Everything happens inside a transaction that is
-- rolled back at the end, so no data is kept. Any failed check raises an exception (message says which).
-- It creates two throw-away auth users, so run it with the default (postgres) role, not as a real user.

begin;

do $$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  c1 uuid; c2 uuid; p1 uuid;
  n int;
begin
  insert into auth.users (id, aud, role, email) values
    (u1, 'authenticated', 'authenticated', 'rls-check-1@example.invalid'),
    (u2, 'authenticated', 'authenticated', 'rls-check-2@example.invalid');
  insert into public.courses (user_id, name) values (u1, 'c1') returning id into c1;
  insert into public.courses (user_id, name) values (u2, 'c2') returning id into c2;

  -- ---- act as user 1
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.course_posts (course_id, kind, external_id, title)
    values (c1, 'announcement', 'x:1', 'hello') returning id into p1;

  -- 1) cannot insert into someone else's course
  begin
    insert into public.course_posts (course_id, kind, external_id, title) values (c2, 'announcement', 'x:2', 'nope');
    raise exception 'FAIL: inserted a post into another user''s course';
  exception when insufficient_privilege or check_violation then null; -- RLS rejects (42501)
  end;

  -- 2) cannot forge user_id
  begin
    insert into public.course_posts (user_id, course_id, kind, external_id, title) values (u2, c1, 'announcement', 'x:3', 'forged');
    raise exception 'FAIL: inserted a post with another user''s user_id';
  exception when insufficient_privilege or check_violation then null;
  end;

  -- 3) constraints: title length, materials must be an array
  begin
    insert into public.course_posts (course_id, kind, external_id, title) values (c1, 'announcement', 'x:4', repeat('a', 301));
    raise exception 'FAIL: title > 300 accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.course_posts (course_id, kind, external_id, title, materials) values (c1, 'material', 'x:5', 't', '{}'::jsonb);
    raise exception 'FAIL: non-array materials accepted';
  exception when check_violation then null;
  end;

  -- 4) unique (user_id, source, external_id)
  begin
    insert into public.course_posts (course_id, kind, external_id, title) values (c1, 'announcement', 'x:1', 'dup');
    raise exception 'FAIL: duplicate external_id accepted';
  exception when unique_violation then null;
  end;

  -- 5) cannot move own post to another user's course
  begin
    update public.course_posts set course_id = c2 where id = p1;
    raise exception 'FAIL: moved a post into another user''s course';
  exception when insufficient_privilege or check_violation then null;
  end;

  -- ---- act as user 2: sees nothing of user 1, cannot update/delete it
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated')::text, true);
  select count(*) into n from public.course_posts;
  if n <> 0 then raise exception 'FAIL: user 2 can read % post(s) of user 1', n; end if;
  update public.course_posts set title = 'hacked' where id = p1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: user 2 updated a post of user 1'; end if;
  delete from public.course_posts where id = p1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: user 2 deleted a post of user 1'; end if;

  -- ---- anon has no access at all
  reset role;
  set local role anon;
  begin
    perform 1 from public.course_posts limit 1;
    raise exception 'FAIL: anon can read course_posts';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- ---- authenticated must not hold truncate/references/trigger
  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'course_posts' and grantee = 'authenticated'
      and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')
  ) then raise exception 'FAIL: authenticated holds truncate/references/trigger'; end if;

  raise notice 'course_posts RLS checks: all passed';
end $$;

rollback;
