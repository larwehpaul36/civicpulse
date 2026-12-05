// Numbers for the moderator dashboard. Pure functions over the list the desk already loads, so nothing new is asked of the database.
const OPEN_NEEDS = ['reported', 'verified'];
const OPEN_ACTIVE = ['sent', 'in_progress'];
const RANK = { hazard: 0, high: 1, medium: 2, low: 3 };
const DAY = 86400000;

export function statusCounts(issues) {
  const out = { needs: 0, active: 0, resolved: 0, rejected: 0, total: 0 };
  for (const i of issues) {
    out.total += 1;
    if (OPEN_NEEDS.includes(i.status)) out.needs += 1;
    else if (OPEN_ACTIVE.includes(i.status)) out.active += 1;
    else if (i.status === 'resolved') out.resolved += 1;
    else if (i.status === 'rejected') out.rejected += 1;
  }
  return out;
}

// New reports per day for the last `days` days, oldest first, in the viewer's own calendar days.
export function dailyCounts(issues, now = new Date(), days = 14) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)).getTime();
  const out = Array.from({ length: days }, (_, k) => ({ date: new Date(start + k * DAY), count: 0 }));
  for (const i of issues) {
    const t = new Date(i.created_at).getTime();
    if (!Number.isFinite(t) || t < start) continue;
    const k = Math.floor((new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate()).getTime() - start) / DAY);
    if (k >= 0 && k < days) out[k].count += 1;
  }
  return out;
}

// Average days from report to fixed, over reports that are fixed. null when there are none.
export function avgDaysToResolve(issues) {
  const done = issues.filter((i) => i.status === 'resolved' && Number.isFinite(i.days_open));
  if (!done.length) return null;
  return Math.round((done.reduce((n, i) => n + i.days_open, 0) / done.length) * 10) / 10;
}

export function topCategories(issues, names, n = 5) {
  const by = new Map();
  for (const i of issues) by.set(i.category_id, (by.get(i.category_id) ?? 0) + 1);
  return [...by.entries()]
    .map(([id, count]) => ({ id, name: names[id] ?? '', count }))
    .filter((x) => x.name)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, n);
}

export function severityCounts(issues) {
  const out = { hazard: 0, high: 0, medium: 0, low: 0 };
  for (const i of issues) if (OPEN_NEEDS.includes(i.status) || OPEN_ACTIVE.includes(i.status)) if (i.severity in out) out[i.severity] += 1;
  return out;
}

// Reports that need a moderator first: not yet sent, most serious, most confirmed, oldest.
export function attentionList(issues, n = 5) {
  return issues
    .filter((i) => OPEN_NEEDS.includes(i.status))
    .sort((a, b) => (RANK[a.severity] ?? 9) - (RANK[b.severity] ?? 9) || b.confirmation_count - a.confirmation_count || new Date(a.created_at) - new Date(b.created_at))
    .slice(0, n);
}

export const oldestOpenDays = (issues) => issues.filter((i) => OPEN_NEEDS.includes(i.status)).reduce((m, i) => Math.max(m, i.days_open ?? 0), 0);

// "ama.mensah@x.gh" -> "Ama Mensah" ; "AM" for the avatar.
export function nameFromEmail(email) {
  const local = String(email ?? '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+/g, '').trim();
  return local.split(' ').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}
export function initials(email) {
  const parts = nameFromEmail(email).split(' ').filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts.at(-1)[0]).toUpperCase();
}
export const dayPart = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening');

// Search over what a moderator can see on a card.
export function matchesQuery(issue, q, names = {}) {
  const needle = String(q ?? '').trim().toLowerCase();
  if (!needle) return true;
  const hay = [issue.description, names.category?.[issue.category_id], issue.party_name, issue.status, issue.severity].filter(Boolean).join(' ').toLowerCase();
  return needle.split(/\s+/).every((w) => hay.includes(w));
}
