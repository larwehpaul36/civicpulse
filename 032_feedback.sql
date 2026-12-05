-- 032: a feedback box for residents, and a Feedback tab for moderators. Run after 031. Safe to run twice. Free.
--   * Anyone can send a note: what is wrong, an idea, or something that works well. No account is needed, and NOTHING that
--     identifies the sender is saved: no user id, no IP address. The page is stored as a path only (never what follows a ?).
--   * An email address is saved only if the person chooses to give one, so a moderator can answer. It is private.
--   * At most 60 notes are accepted per hour in total and each is cut at 1000 characters, so it cannot fill the database.
--   * Only moderators can read the notes, mark them done, or delete one (for example if someone asks for their address to go).
--   * Done notes are deleted after 90 days and all notes after a year.

create table if not exists feedback (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind       text not null check (kind in ('problem', 'idea', 'praise')),
  message    text not null,
  path       text,
  contact    text,
  done_at    timestamptz,
  done_by    uuid
);
create index if not exists feedback_created_idx on feedback (created_at desc);
alter table feedback enable row level security;
revoke all on feedback from anon, authenticated;

-- Errors raised for the app to turn into words: bad_kind, too_short, bad_contact, rate.
create or replace function public.send_feedback(p_kind text, p_message text, p_path text default null, p_contact text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_msg text := left(btrim(coalesce(p_message, '')), 1000);
  v_contact text := nullif(lower(btrim(coalesce(p_contact, ''))), '');
  v_path text := nullif(left(split_part(coalesce(p_path, ''), '?', 1), 120), '');
begin
  if p_kind is null or p_kind not in ('problem', 'idea', 'praise') then raise exception 'bad_kind'; end if;
  if char_length(v_msg) < 5 then raise exception 'too_short'; end if;
  if v_contact is not null and (char_length(v_contact) > 120 or v_contact !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then raise exception 'bad_contact'; end if;
  if (select count(*) from feedback where created_at > now() - interval '1 hour') >= 60 then raise exception 'rate'; end if;   -- LIMIT: notes per hour, overall
  delete from feedback where created_at < now() - interval '365 days' or (done_at is not null and done_at < now() - interval '90 days');
  insert into feedback (kind, message, path, contact) values (p_kind, v_msg, v_path, v_contact);
end $$;

create or replace function public.admin_list_feedback(p_include_done boolean default false)
returns table (id uuid, created_at timestamptz, kind text, message text, path text, contact text, done_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_moderator();
  return query
    select f.id, f.created_at, f.kind, f.message, f.path, f.contact, f.done_at
      from feedback f
     where p_include_done or f.done_at is null
     order by f.created_at desc
     limit 200;
end $$;

create or replace function public.admin_set_feedback_done(p_id uuid, p_done boolean default true)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform assert_moderator();
  update feedback set done_at = case when p_done then now() else null end, done_by = case when p_done then auth.uid() else null end where id = p_id;
end $$;

create or replace function public.admin_delete_feedback(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform assert_moderator();
  delete from feedback where id = p_id;
end $$;

revoke all on function public.send_feedback(text, text, text, text) from public;
revoke all on function public.admin_list_feedback(boolean) from public, anon;
revoke all on function public.admin_set_feedback_done(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_feedback(uuid) from public, anon;
grant execute on function public.send_feedback(text, text, text, text) to anon, authenticated;
grant execute on function public.admin_list_feedback(boolean) to authenticated;
grant execute on function public.admin_set_feedback_done(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_feedback(uuid) to authenticated;

-- CHECK (expect: false, true, false, true):
--   select has_table_privilege('anon', 'feedback', 'select') as table_closed,
--          has_function_privilege('anon', 'send_feedback(text, text, text, text)', 'execute') as anyone_can_send,
--          has_function_privilege('anon', 'admin_list_feedback(boolean)', 'execute') as anon_cannot_read,
--          has_function_privilege('authenticated', 'admin_list_feedback(boolean)', 'execute') as moderators_can_read;
