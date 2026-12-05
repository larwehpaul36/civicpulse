import test from 'node:test';
import assert from 'node:assert/strict';
import { statusCounts, dailyCounts, avgDaysToResolve, topCategories, severityCounts, attentionList, oldestOpenDays, nameFromEmail, initials, matchesQuery } from '../lib/adminStats.js';
import { strings } from '../lib/strings.js';

const mk = (o) => ({ id: Math.random().toString(36).slice(2), status: 'reported', severity: 'low', confirmation_count: 0, days_open: 0, created_at: new Date().toISOString(), category_id: 'c1', ...o });

test('status counts add up', () => {
  const c = statusCounts([mk({}), mk({ status: 'verified' }), mk({ status: 'sent' }), mk({ status: 'in_progress' }), mk({ status: 'resolved' }), mk({ status: 'rejected' })]);
  assert.deepEqual(c, { needs: 2, active: 2, resolved: 1, rejected: 1, total: 6 });
  assert.equal(statusCounts([]).total, 0);
});
test('daily counts cover 14 days, oldest first, and ignore older or bad dates', () => {
  const now = new Date(2026, 11, 3, 15, 0);
  const rows = [mk({ created_at: new Date(2026, 11, 3, 9).toISOString() }), mk({ created_at: new Date(2026, 11, 3, 1).toISOString() }),
    mk({ created_at: new Date(2026, 11, 1, 12).toISOString() }), mk({ created_at: new Date(2026, 10, 20, 12).toISOString() }), mk({ created_at: new Date(2026, 10, 19, 12).toISOString() }), mk({ created_at: 'nonsense' })];
  const d = dailyCounts(rows, now);
  assert.equal(d.length, 14); assert.equal(d.at(-1).count, 2); assert.equal(d.at(-3).count, 1); assert.equal(d[0].count, 1);
  assert.equal(d.reduce((n, x) => n + x.count, 0), 4);
});
test('average days to fix', () => {
  assert.equal(avgDaysToResolve([mk({})]), null);
  assert.equal(avgDaysToResolve([mk({ status: 'resolved', days_open: 3 }), mk({ status: 'resolved', days_open: 4 }), mk({ status: 'sent', days_open: 99 })]), 3.5);
});
test('top categories are ranked and unnamed ones dropped', () => {
  const r = topCategories([mk({}), mk({}), mk({ category_id: 'c2' }), mk({ category_id: 'zz' })], { c1: 'Drainage', c2: 'Roads' });
  assert.deepEqual(r.map((x) => [x.name, x.count]), [['Drainage', 2], ['Roads', 1]]);
});
test('severity counts only open reports', () => {
  assert.deepEqual(severityCounts([mk({ severity: 'hazard' }), mk({ severity: 'hazard', status: 'resolved' }), mk({ severity: 'low', status: 'sent' })]), { hazard: 1, high: 0, medium: 0, low: 1 });
});
test('attention list: hazards first, then confirmations, then oldest; only unsent', () => {
  const a = mk({ severity: 'low', created_at: '2026-01-01' }), b = mk({ severity: 'hazard', created_at: '2026-03-01' }), c = mk({ severity: 'low', confirmation_count: 5, created_at: '2026-02-01' }), d = mk({ status: 'sent', severity: 'hazard' });
  assert.deepEqual(attentionList([a, b, c, d], 3).map((x) => x.id), [b.id, c.id, a.id]);
  assert.equal(attentionList([a, b, c], 2).length, 2);
  assert.equal(oldestOpenDays([mk({ days_open: 4 }), mk({ days_open: 9 }), mk({ status: 'sent', days_open: 50 })]), 9);
});
test('names from emails', () => {
  assert.equal(nameFromEmail('ama.mensah@x.gh'), 'Ama Mensah');
  assert.equal(initials('ama.mensah@x.gh'), 'AM'); assert.equal(initials('larwehpaul36@gmail.com'), 'LA'); assert.equal(initials(''), '?'); assert.equal(initials(undefined), '?');
});
test('search matches words in any order across fields', () => {
  const i = mk({ description: 'Open drain behind the market', party_name: 'Ga East Assembly' });
  const names = { category: { c1: 'Drainage' } };
  assert.equal(matchesQuery(i, '', names), true); assert.equal(matchesQuery(i, 'market drain', names), true);
  assert.equal(matchesQuery(i, 'drainage ga', names), true); assert.equal(matchesQuery(i, 'streetlight', names), false);
});
test('every dashboard string exists', () => {
  const A = strings.admin;
  for (const k of ['needs', 'active', 'resolved', 'review']) assert.ok(A.overview.kpi[k]);
  assert.equal(A.overview.kpi.needsSub(0), 'Nothing waiting'); assert.match(A.overview.kpi.needsSub(1), /1 day$/);
  for (const g of ['overview', 'reports', 'review', 'records', 'team', 'system']) assert.ok(A.shell.groups[g]);
  for (const k of ['overview', 'offices', 'needs', 'errors', 'activity']) assert.ok(A.views[k]);
});
