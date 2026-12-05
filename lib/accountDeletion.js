// "Delete my account": ask the database what would happen, remove the photos of any reports the person chose to remove,
// then delete. Photos go FIRST and the account LAST, so a failure in between never leaves a person without their account
// but with their photos gone. Everything is passed in, so it can be tested without a network.

export const ERROR_KEYS = ['signedOut', 'moderator', 'photos', 'failed'];

const keyFor = (err) => {
  const m = String(err?.message ?? err ?? '');
  if (m.includes('not_signed_in')) return 'signedOut';
  if (m.includes('moderator')) return 'moderator';
  return 'failed';
};

// What would be removed and what would stay? Returns { plan } or { error }.
export async function loadPlan(supabase) {
  try {
    const { data, error } = await supabase.rpc('my_deletion_plan');
    if (error || !data) return { error: keyFor(error) };
    return { plan: {
      isModerator: data.is_moderator === true,
      total: Number(data.total) || 0,
      removable: Number(data.removable) || 0,
      kept: Number(data.kept) || 0,
      removableIds: Array.isArray(data.removable_ids) ? data.removable_ids : [],
      photoPaths: Array.isArray(data.photo_paths) ? data.photo_paths : [],
    } };
  } catch (e) { return { error: keyFor(e) }; }
}

// Delete. removeReports=true also removes the reports the plan listed as removable (and their photos).
// Returns { removed, kept } or { error }. onDone runs after the account is gone (sign out on this phone).
export async function deleteAccount({ supabase, removeReports, plan, onDone }) {
  try {
    const p = plan ?? (await loadPlan(supabase)).plan;
    if (!p) return { error: 'failed' };
    if (p.isModerator) return { error: 'moderator' };
    const ids = removeReports ? p.removableIds : [];
    if (ids.length && p.photoPaths.length) {
      const { error } = await supabase.storage.from('issue-photos').remove(p.photoPaths);
      if (error) return { error: 'photos' };       // nothing has been deleted yet
    }
    const { data, error } = await supabase.rpc('delete_my_account', { p_remove_ids: ids });
    if (error) return { error: keyFor(error) };
    try { await onDone?.(); } catch { /* the account is already gone; signing out here is only tidying */ }
    return { removed: Number(data?.removed) || 0, kept: Number(data?.kept) || 0 };
  } catch (e) { return { error: keyFor(e) }; }
}
