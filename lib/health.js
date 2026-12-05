// The address /api/health answers when an uptime checker (a free service that opens a web address every few minutes) asks
// "is the app alive?". It also reads one row from the database, which counts as activity, so Supabase does not pause a
// project that has had no visitors for a week. It returns no data and nothing private.
export async function checkHealth(supabase) {
  const at = new Date().toISOString();
  try {
    const { error } = await supabase.from('categories').select('id', { head: true, count: 'exact' }).limit(1);
    if (error) return { status: 503, body: { ok: false, database: false, at } };
    return { status: 200, body: { ok: true, database: true, at } };
  } catch {
    return { status: 503, body: { ok: false, database: false, at } };
  }
}
