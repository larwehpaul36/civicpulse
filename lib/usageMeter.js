// How full is the free plan? The limits are Supabase's free-plan numbers (checked December 2026 on supabase.com/pricing).
// If the plan changes, change them here. They only colour the bars on the dashboard; they never block anything.
export const LIMITS = { db: 500 * 1024 * 1024, photos: 1024 * 1024 * 1024, users: 50000 };
export const WARN_AT = 0.7;
export const BAD_AT = 0.9;

export function fmtBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return '–';
  if (v < 1024 * 1024) return `${Math.max(0, Math.round(v / 1024))} KB`;
  if (v < 1024 * 1024 * 1024) return `${(v / 1048576).toFixed(v < 10485760 ? 1 : 0)} MB`;
  return `${(v / 1073741824).toFixed(2)} GB`;
}

const level = (pct) => (pct >= BAD_AT ? 'bad' : pct >= WARN_AT ? 'warn' : 'ok');

// usage = the answer of admin_system_usage(), or null when migration 031 has not been run.
export function meters(usage) {
  if (!usage || typeof usage !== 'object') return [];
  const rows = [
    ['db', Number(usage.db_bytes), LIMITS.db, fmtBytes],
    ['photos', Number(usage.photo_bytes), LIMITS.photos, fmtBytes],
    ['users', Number(usage.users), LIMITS.users, (n) => String(Math.round(n))],
  ];
  return rows.filter(([, used]) => Number.isFinite(used) && used >= 0).map(([key, used, limit, fmt]) => {
    const pct = used / limit;
    return { key, used: fmt(used), limit: fmt(limit), pct: Math.min(1, pct), percent: Math.round(pct * 100), level: level(pct) };
  });
}
