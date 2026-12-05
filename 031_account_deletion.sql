-- 031: a resident can delete their own account, and moderators can see how full the free plan is. Run after 030. Safe to run twice.
--
-- DELETE MY ACCOUNT (what happens, in plain words)
--   * The account itself is erased: the sign-in record (email, phone), the saved settings, update notices, push
--     subscriptions and the optional notice email all go with it.
--   * Reports already sent to an office, confirmed by a neighbour, or used as the original of a duplicate are a public record
--     of whether an office did its job, so they STAY, with the link to the person cut. Nothing on them says who made them.
--   * Reports that nobody else relies on (not sent, no confirmation) can be removed too, if the person chooses. Their photos
--     are removed from storage by the app first (see "delete own folder" below).
--   * The person's own confirmations, flags and "is it fixed?" answers are erased. Reports keep the confirmation NUMBER they
--     already had (a number is not personal), so a report does not lose standing because one neighbour left.
--   * A moderator account cannot delete itself here: another moderator must remove it first.
--   * Nothing is logged about who deleted; the database simply no longer knows the person.
--
-- USAGE NUMBERS: admin_system_usage() gives moderators the database size, photo storage size and counts, so the dashboard can
-- warn before the free plan's limits are reached.

-- A person may delete files in their own photo folder (the app uses this just before deleting the account).
drop policy if exists "delete own folder" on storage.objects;
create policy "delete own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'issue-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Which of my reports can go completely? Not sent, nobody confirmed it, and no other report points at it as the original.
create or replace function public.removable_reports(p_user uuid)
returns table (id uuid)
language sql stable security definer set search_path = public as $$
  select i.id from issues i
   where i.reporter_id = p_user
     and i.status = 'reported' and i.sent_at is null and i.confirmation_count = 0
     and not exists (select 1 from issues d where d.duplicate_of = i.id);
$$;
revoke all on function public.removable_reports(uuid) from public, anon, authenticated;

-- What would happen? The screen shows this before anything is deleted. The photo paths let the app remove those files first.
create or replace function public.my_deletion_plan()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_total int; v_ids uuid[]; v_paths text[];
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  select count(*) into v_total from issues where reporter_id = v_uid;
  select coalesce(array_agg(r.id), '{}') into v_ids from removable_reports(v_uid) r;
  select coalesce(array_agg(p.storage_path), '{}') into v_paths from issue_photos p where p.issue_id = any(v_ids);
  return jsonb_build_object(
    'is_moderator', exists (select 1 from moderators m where m.user_id = v_uid),
    'total', v_total,
    'removable_ids', to_jsonb(v_ids),
    'removable', coalesce(array_length(v_ids, 1), 0),
    'kept', v_total - coalesce(array_length(v_ids, 1), 0),
    'photo_paths', to_jsonb(v_paths));
end $$;
revoke all on function public.my_deletion_plan() from public, anon;
grant execute on function public.my_deletion_plan() to authenticated;

-- Delete the account. p_remove_ids = reports the person chose to remove (only those that are still removable are removed).
create or replace function public.delete_my_account(p_remove_ids uuid[] default '{}')
returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
  v_removed int := 0; v_kept int := 0;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if exists (select 1 from moderators m where m.user_id = v_uid) then
    raise exception 'moderator' using errcode = '42501';
  end if;

  with gone as (
    delete from issues i
     where i.id = any(coalesce(p_remove_ids, '{}'))
       and i.id in (select r.id from removable_reports(v_uid) r)
    returning i.id)
  select count(*) into v_removed from gone;

  select count(*) into v_kept from issues where reporter_id = v_uid;
  update issues set reporter_id = null where reporter_id = v_uid;
  update issue_photos set uploaded_by = null where uploaded_by = v_uid;
  update responsible_parties set created_by = null where created_by = v_uid;
  delete from confirmations where user_id = v_uid;
  delete from flags where user_id = v_uid;
  delete from fix_checks where user_id = v_uid;
  delete from auth_email_log where user_id = v_uid;

  delete from auth.users where id = v_uid;   -- the rest (profile, notices, push, notice email, merge tickets) goes with it
  return jsonb_build_object('removed', v_removed, 'kept', v_kept);
end $$;
revoke all on function public.delete_my_account(uuid[]) from public, anon;
grant execute on function public.delete_my_account(uuid[]) to authenticated;

-- Moderators only: how full is the free plan?
create or replace function public.admin_system_usage()
returns jsonb
language plpgsql stable security definer set search_path = public, auth, storage as $$
begin
  perform assert_moderator();
  return jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'photo_bytes', coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o where o.bucket_id = 'issue-photos'), 0),
    'users', (select count(*) from auth.users),
    'reports', (select count(*) from issues),
    'photos', (select count(*) from issue_photos));
end $$;
revoke all on function public.admin_system_usage() from public, anon;
grant execute on function public.admin_system_usage() to authenticated;

-- CHECK (expect: false, true, false, true, true):
--   select has_function_privilege('anon', 'delete_my_account(uuid[])', 'execute') as anon_cannot_delete,
--          has_function_privilege('authenticated', 'delete_my_account(uuid[])', 'execute') as signed_in_can,
--          has_function_privilege('anon', 'admin_system_usage()', 'execute') as anon_cannot_see_usage,
--          has_function_privilege('authenticated', 'admin_system_usage()', 'execute') as signed_in_can_call,
--          exists (select 1 from pg_policies where tablename = 'objects' and policyname = 'delete own folder') as folder_policy;
