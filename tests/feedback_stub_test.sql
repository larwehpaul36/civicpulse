-- Self-checking test for migration 032 (feedback) on a throwaway Postgres.
-- From the project root:  createdb civic_fb && psql -v ON_ERROR_STOP=1 -q -d civic_fb -f tests/feedback_stub_test.sql
\set QUIET on
create role anon nologin; create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create table moderators (user_id uuid primary key);
create function is_moderator() returns boolean language sql stable security definer as $$ select exists (select 1 from moderators where user_id = auth.uid()) $$;
create function assert_moderator() returns void language plpgsql as $$ begin if not is_moderator() then raise exception 'not_moderator' using errcode='42501'; end if; end $$;
insert into moderators values ('11111111-1111-1111-1111-111111111111');
\i 032_feedback.sql
\i 032_feedback.sql

create function expect(name text, ok boolean) returns void language plpgsql as $$ begin
  if ok then raise notice 'PASS %', name; else raise exception 'FAIL %', name; end if; end $$;
create function throws(name text, sql text, needle text) returns void language plpgsql as $$ begin
  begin execute sql; raise exception 'FAIL % (no error)', name;
  exception when others then
    if sqlerrm like 'FAIL %' then raise; end if;
    if position(needle in sqlerrm) > 0 then raise notice 'PASS %', name; else raise exception 'FAIL % (got: %)', name, sqlerrm; end if;
  end; end $$;
grant execute on function expect(text, boolean), throws(text, text, text) to anon, authenticated;

select expect('the table is closed to everyone, the box is open to anyone',
  not has_table_privilege('anon', 'feedback', 'select') and not has_table_privilege('authenticated', 'feedback', 'select')
  and has_function_privilege('anon', 'send_feedback(text, text, text, text)', 'execute')
  and not has_function_privilege('anon', 'admin_list_feedback(boolean)', 'execute') and has_function_privilege('authenticated', 'admin_list_feedback(boolean)', 'execute')
  and not has_function_privilege('anon', 'admin_delete_feedback(uuid)', 'execute') and not has_function_privilege('anon', 'admin_set_feedback_done(uuid, boolean)', 'execute'));

set role anon; reset request.jwt.claim.sub;
select send_feedback('problem', '  The map does not load on my phone  ', '/issues/abc?token=SECRET#top', null);
select send_feedback('idea', 'Please add a way to follow a report', '/', '  Ama@Example.com ');
select send_feedback('praise', 'It works well, thank you', null, '');
select throws('an unknown kind is refused', $$select send_feedback('spam', 'hello there friend', null, null)$$, 'bad_kind');
select throws('a null kind is refused', $$select send_feedback(null, 'hello there friend', null, null)$$, 'bad_kind');
select throws('a note that is too short is refused', $$select send_feedback('idea', '  hi ', null, null)$$, 'too_short');
select throws('an empty note is refused', $$select send_feedback('idea', null, null, null)$$, 'too_short');
select throws('a wrong email is refused', $$select send_feedback('idea', 'hello there friend', null, 'not an email')$$, 'bad_contact');
select throws('anyone cannot read the notes', 'select * from admin_list_feedback()', 'permission');
select throws('anyone cannot read the table', 'select * from feedback', 'permission');
select send_feedback('idea', repeat('x', 3000), null, null);
reset role;
select expect('the message is tidied, the address after ? is cut, nothing identifies the sender',
  exists (select 1 from feedback where message = 'The map does not load on my phone' and path = '/issues/abc' and contact is null)
  and (select count(*) from information_schema.columns where table_name = 'feedback' and column_name in ('user_id', 'ip', 'reporter_id')) = 0);
select expect('an email is kept only when given, lower-cased and trimmed', exists (select 1 from feedback where kind = 'idea' and contact = 'ama@example.com') and exists (select 1 from feedback where kind = 'praise' and contact is null));
select expect('long text is cut at 1000', exists (select 1 from feedback where char_length(message) = 1000));

-- the hourly limit: 4 notes so far, fill to 60, the next one is refused
insert into feedback (kind, message) select 'idea', 'filler note ' || g from generate_series(1, 56) g;
set role anon;
select throws('the 61st note in an hour is refused', $$select send_feedback('idea', 'one note too many', null, null)$$, 'rate');
reset role;
update feedback set created_at = now() - interval '2 hours' where message like 'filler note%';
set role anon; select send_feedback('idea', 'allowed again after an hour', null, null); reset role;
select expect('after the hour, notes are accepted again', exists (select 1 from feedback where message = 'allowed again after an hour'));

-- moderators
select id as praise_id from feedback where kind = 'praise' \gset
select id as ama_id from feedback where contact = 'ama@example.com' \gset
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select throws('a resident cannot list', 'select * from admin_list_feedback()', 'not_moderator');
select throws('a resident cannot mark done', $$select admin_set_feedback_done(gen_random_uuid())$$, 'not_moderator');
select throws('a resident cannot delete', $$select admin_delete_feedback(gen_random_uuid())$$, 'not_moderator');
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select expect('a moderator lists open notes, newest first', (select count(*) from admin_list_feedback()) > 0 and (select message from admin_list_feedback() limit 1) = 'allowed again after an hour');
select admin_set_feedback_done(:'praise_id');
select expect('done notes leave the open list but show with "include done"',
  not exists (select 1 from admin_list_feedback() where kind = 'praise') and exists (select 1 from admin_list_feedback(true) where kind = 'praise' and done_at is not null));
select admin_set_feedback_done(:'praise_id', false);
select expect('a note can be reopened', exists (select 1 from admin_list_feedback() where kind = 'praise'));
select admin_delete_feedback(:'ama_id');
reset role;
select expect('a moderator can delete a note, address and all', not exists (select 1 from feedback where contact = 'ama@example.com'));

-- clean-up of old rows happens when a new note arrives
insert into feedback (kind, message, created_at) values ('idea', 'ancient note', now() - interval '400 days');
insert into feedback (kind, message, created_at, done_at) values ('idea', 'old done note', now() - interval '100 days', now() - interval '95 days');
insert into feedback (kind, message, created_at, done_at) values ('idea', 'recent done note', now() - interval '100 days', now() - interval '5 days');
set role anon; select send_feedback('idea', 'this triggers the clean-up', null, null); reset role;
select expect('notes older than a year and notes done more than 90 days ago are deleted', not exists (select 1 from feedback where message in ('ancient note', 'old done note')) and exists (select 1 from feedback where message = 'recent done note'));
