-- Self-checking test for migration 031 (delete my account, usage numbers) on a throwaway Postgres.
-- From the project root:  createdb civic_del && psql -v ON_ERROR_STOP=1 -q -d civic_del -f tests/account_deletion_stub_test.sql
\set QUIET on
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, metadata jsonb);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
grant usage on schema public, auth, storage to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create type issue_status as enum ('reported','verified','sent','in_progress','resolved','rejected');
create table moderators (user_id uuid primary key references auth.users(id) on delete cascade);
create function is_moderator() returns boolean language sql stable security definer as $$ select exists (select 1 from moderators where user_id = auth.uid()) $$;
create function assert_moderator() returns void language plpgsql as $$ begin if not is_moderator() then raise exception 'not_moderator' using errcode='42501'; end if; end $$;
create table responsible_parties (id uuid primary key default gen_random_uuid(), name text, created_by uuid references auth.users(id));
create table issues (id uuid primary key default gen_random_uuid(), reporter_id uuid references auth.users(id), status issue_status not null default 'reported',
  sent_at timestamptz, confirmation_count int not null default 0, duplicate_of uuid references issues(id), description text);
create table issue_photos (id uuid primary key default gen_random_uuid(), issue_id uuid not null references issues(id) on delete cascade, kind text, storage_path text, uploaded_by uuid references auth.users(id));
create table confirmations (issue_id uuid references issues(id) on delete cascade, user_id uuid references auth.users(id), primary key (issue_id, user_id));
create table flags (issue_id uuid references issues(id) on delete cascade, user_id uuid references auth.users(id), primary key (issue_id, user_id));
create table fix_checks (issue_id uuid references issues(id) on delete cascade, user_id uuid not null references auth.users(id), cycle int not null default 0, answer text, primary key (issue_id, user_id, cycle));
create table auth_email_log (id bigint generated always as identity primary key, user_id uuid not null);
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade);
create table profiles (id uuid primary key references auth.users(id) on delete cascade, display_name text);
\i 031_account_deletion.sql
\i 031_account_deletion.sql

create function expect(name text, ok boolean) returns void language plpgsql as $$ begin
  if ok then raise notice 'PASS %', name; else raise exception 'FAIL %', name; end if; end $$;
create function throws(name text, sql text, needle text) returns void language plpgsql as $$ begin
  begin execute sql; raise exception 'FAIL % (no error)', name;
  exception when others then
    if sqlerrm like 'FAIL %' then raise; end if;
    if position(needle in sqlerrm) > 0 then raise notice 'PASS %', name; else raise exception 'FAIL % (got: %)', name, sqlerrm; end if;
  end; end $$;
grant execute on function expect(text, boolean), throws(text, text, text) to anon, authenticated;

-- people: A (deleting), B (neighbour), M (moderator)
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001', 'a@x.gh'), ('bbbbbbbb-0000-0000-0000-000000000002', 'b@x.gh'), ('cccccccc-0000-0000-0000-000000000003', 'm@x.gh');
insert into moderators values ('cccccccc-0000-0000-0000-000000000003');
insert into profiles values ('aaaaaaaa-0000-0000-0000-000000000001', 'A'), ('bbbbbbbb-0000-0000-0000-000000000002', 'B');
insert into notifications (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002');
insert into responsible_parties (name, created_by) values ('Office', 'aaaaaaaa-0000-0000-0000-000000000001');
-- A's reports: r1 loose (removable), r2 sent, r3 confirmed by B, r4 is the original of a duplicate; B's report r5 is the duplicate of r4
insert into issues (id, reporter_id, status, sent_at, confirmation_count) values
  ('00000001-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'reported', null, 0),
  ('00000002-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'sent', now(), 0),
  ('00000003-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'reported', null, 1),
  ('00000004-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'reported', null, 0),
  ('00000006-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'reported', null, 0);
insert into issues (id, reporter_id, duplicate_of) values ('00000005-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000002', '00000004-0000-0000-0000-000000000000');
insert into issue_photos (issue_id, kind, storage_path, uploaded_by) values
  ('00000001-0000-0000-0000-000000000000', 'before', 'aaaaaaaa-0000-0000-0000-000000000001/p1.jpg', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('00000002-0000-0000-0000-000000000000', 'before', 'aaaaaaaa-0000-0000-0000-000000000001/p2.jpg', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('00000006-0000-0000-0000-000000000000', 'before', 'aaaaaaaa-0000-0000-0000-000000000001/p6.jpg', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into confirmations values ('00000003-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000002'), ('00000005-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into flags values ('00000005-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into fix_checks (issue_id, user_id, answer) values ('00000002-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'fixed');
insert into auth_email_log (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');
insert into storage.objects (bucket_id, name, metadata) values ('issue-photos', 'aaaaaaaa-0000-0000-0000-000000000001/p1.jpg', '{"size": 100000}'), ('issue-photos', 'x/y.jpg', '{"size": 50000}'), ('other', 'z', '{"size": 999}');

select expect('anon cannot plan, delete or read usage',
  not has_function_privilege('anon', 'my_deletion_plan()', 'execute') and not has_function_privilege('anon', 'delete_my_account(uuid[])', 'execute') and not has_function_privilege('anon', 'admin_system_usage()', 'execute'));
select expect('the helper that finds removable reports is private', not has_function_privilege('authenticated', 'removable_reports(uuid)', 'execute'));
select expect('the folder policy exists', exists (select 1 from pg_policies where tablename = 'objects' and policyname = 'delete own folder'));

-- signed out
set role authenticated; reset request.jwt.claim.sub;
select throws('plan needs a signed-in person', 'select my_deletion_plan()', 'not_signed_in');
select throws('delete needs a signed-in person', 'select delete_my_account()', 'not_signed_in');

-- the plan for A
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
select expect('plan: only r1 and r6 can be removed (r2 sent, r3 confirmed, r4 is an original)',
  (select (my_deletion_plan() ->> 'removable')::int = 2 and (my_deletion_plan() ->> 'kept')::int = 3 and (my_deletion_plan() ->> 'total')::int = 5));
select expect('plan: photo paths are those of the removable reports only',
  (select jsonb_array_length(my_deletion_plan() -> 'photo_paths') = 2 and (my_deletion_plan() -> 'photo_paths') ? 'aaaaaaaa-0000-0000-0000-000000000001/p1.jpg' and not ((my_deletion_plan() -> 'photo_paths') ? 'aaaaaaaa-0000-0000-0000-000000000001/p2.jpg')));
select expect('plan: not a moderator', (my_deletion_plan() ->> 'is_moderator')::boolean = false);

-- delete, choosing to remove only r1 (not r6)
select expect('delete answers with what was removed and kept',
  (select (d ->> 'removed')::int = 1 and (d ->> 'kept')::int = 4 from (select delete_my_account(array['00000001-0000-0000-0000-000000000000'::uuid, '00000003-0000-0000-0000-000000000000'::uuid]) d) x));
reset role;
select expect('the account is gone', not exists (select 1 from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'));
select expect('the profile and notices went with it', not exists (select 1 from profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001') and not exists (select 1 from notifications where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'));
select expect('the chosen loose report is removed with its photo row', not exists (select 1 from issues where id = '00000001-0000-0000-0000-000000000000') and not exists (select 1 from issue_photos where storage_path like '%p1.jpg'));
select expect('a confirmed report cannot be removed even if asked for, and stays without a person', exists (select 1 from issues where id = '00000003-0000-0000-0000-000000000000' and reporter_id is null));
select expect('a loose report that was not chosen stays, unlinked', exists (select 1 from issues where id = '00000006-0000-0000-0000-000000000000' and reporter_id is null));
select expect('a sent report stays, unlinked, with its photo', exists (select 1 from issues where id = '00000002-0000-0000-0000-000000000000' and reporter_id is null) and exists (select 1 from issue_photos where storage_path like '%p2.jpg' and uploaded_by is null));
select expect('the original of a duplicate stays', exists (select 1 from issues where id = '00000004-0000-0000-0000-000000000000') and exists (select 1 from issues where id = '00000005-0000-0000-0000-000000000000'));
select expect('their confirmations, flags, fix answers and email log are erased', not exists (select 1 from confirmations where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') and not exists (select 1 from flags where user_id = 'aaaaaaaa-0000-0000-0000-000000000001') and not exists (select 1 from fix_checks) and not exists (select 1 from auth_email_log));
select expect('the confirmation number on a report is not reduced', (select confirmation_count from issues where id = '00000003-0000-0000-0000-000000000000') = 1);
select expect('the office list survives, with no creator', exists (select 1 from responsible_parties where name = 'Office' and created_by is null));
select expect('other people are untouched', exists (select 1 from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000002') and exists (select 1 from notifications where user_id = 'bbbbbbbb-0000-0000-0000-000000000002') and exists (select 1 from confirmations where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'));
select expect('nothing in the issues table still names the deleted person', not exists (select 1 from issues where reporter_id = 'aaaaaaaa-0000-0000-0000-000000000001'));

-- a second try by the same (now gone) person does nothing harmful
set role authenticated; set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
select expect('deleting again is harmless', (select (delete_my_account() ->> 'removed')::int = 0));
-- a moderator is refused
set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
select expect('plan tells a moderator so', (my_deletion_plan() ->> 'is_moderator')::boolean);
select throws('a moderator cannot delete this way', 'select delete_my_account()', 'moderator');
reset role;
select expect('the moderator account is still there', exists (select 1 from auth.users where id = 'cccccccc-0000-0000-0000-000000000003'));

-- usage numbers
set role authenticated; set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
select throws('usage is for moderators only', 'select admin_system_usage()', 'not_moderator');
set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
select expect('usage: photo bytes count only the photo bucket', (admin_system_usage() ->> 'photo_bytes')::bigint = 150000);
select expect('usage: counts and database size are there', (admin_system_usage() ->> 'db_bytes')::bigint > 0 and (admin_system_usage() ->> 'users')::int = 2 and (admin_system_usage() ->> 'reports')::int = 5);
reset role;
