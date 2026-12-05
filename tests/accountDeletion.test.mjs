import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deleteAccount, loadPlan } from '../lib/accountDeletion.js';
import { LIMITS, fmtBytes, meters } from '../lib/usageMeter.js';
import { checkHealth } from '../lib/health.js';
import { strings } from '../lib/strings.js';

const PLAN = { is_moderator: false, total: 3, removable: 1, kept: 2, removable_ids: ['r1'], photo_paths: ['u/p1.jpg'] };
function fake({ plan = PLAN, planError = null, removeError = null, deleteError = null } = {}) {
  const calls = [];
  return {
    calls,
    rpc: async (name, args) => {
      calls.push(['rpc', name, args]);
      if (name === 'my_deletion_plan') return planError ? { data: null, error: planError } : { data: plan, error: null };
      return deleteError ? { data: null, error: deleteError } : { data: { removed: args.p_remove_ids.length, kept: 2 }, error: null };
    },
    storage: { from: (b) => ({ remove: async (paths) => { calls.push(['remove', b, paths]); return { error: removeError }; } }) },
  };
}

test('the plan is read into plain numbers', async () => {
  const r = await loadPlan(fake());
  assert.deepEqual(r.plan, { isModerator: false, total: 3, removable: 1, kept: 2, removableIds: ['r1'], photoPaths: ['u/p1.jpg'] });
});
test('a plan that cannot be read, or a signed-out person, gives a key and never throws', async () => {
  assert.equal((await loadPlan(fake({ planError: { message: 'not_signed_in' } }))).error, 'signedOut');
  assert.equal((await loadPlan(fake({ planError: { message: 'boom' } }))).error, 'failed');
  assert.equal((await loadPlan({ rpc: () => { throw new Error('offline'); } })).error, 'failed');
});
test('keeping the reports: nothing is removed from storage, and no report is listed for removal', async () => {
  const f = fake(); let out = false;
  const r = await deleteAccount({ supabase: f, removeReports: false, onDone: () => { out = true; } });
  assert.deepEqual(r, { removed: 0, kept: 2 });
  assert.deepEqual(f.calls.filter((c) => c[0] === 'remove'), []);
  assert.deepEqual(f.calls.at(-1), ['rpc', 'delete_my_account', { p_remove_ids: [] }]);
  assert.equal(out, true);
});
test('removing the reports: the photos go first, then the account', async () => {
  const f = fake();
  const r = await deleteAccount({ supabase: f, removeReports: true });
  assert.deepEqual(r, { removed: 1, kept: 2 });
  const order = f.calls.map((c) => c[0] === 'rpc' ? c[1] : c[0]);
  assert.deepEqual(order, ['my_deletion_plan', 'remove', 'delete_my_account']);
  assert.deepEqual(f.calls[1], ['remove', 'issue-photos', ['u/p1.jpg']]);
});
test('if the photos cannot be removed, nothing is deleted', async () => {
  const f = fake({ removeError: { message: 'x' } });
  assert.deepEqual(await deleteAccount({ supabase: f, removeReports: true }), { error: 'photos' });
  assert.equal(f.calls.some((c) => c[1] === 'delete_my_account'), false);
});
test('a moderator is turned away before anything happens', async () => {
  const f = fake({ plan: { ...PLAN, is_moderator: true } });
  assert.deepEqual(await deleteAccount({ supabase: f, removeReports: true }), { error: 'moderator' });
  assert.equal(f.calls.some((c) => c[0] === 'remove' || c[1] === 'delete_my_account'), false);
});
test('a database refusal is a key, and a failing sign-out afterwards does not undo a good deletion', async () => {
  assert.equal((await deleteAccount({ supabase: fake({ deleteError: { message: 'moderator' } }), removeReports: false })).error, 'moderator');
  assert.equal((await deleteAccount({ supabase: fake({ deleteError: { message: 'weird' } }), removeReports: false })).error, 'failed');
  const r = await deleteAccount({ supabase: fake(), removeReports: false, onDone: () => { throw new Error('storage blocked'); } });
  assert.deepEqual(r, { removed: 0, kept: 2 });
});
test('every error key has a sentence, and the screen text reads well', () => {
  const D = strings.deleteAccount;
  for (const k of ['signedOut', 'moderator', 'photos', 'failed']) assert.ok(D.errors[k].length > 10, k);
  assert.match(D.done(2, 1), /2 reports were removed/);
  assert.match(D.done(0, 1), /^Your account is deleted\. 1 report stays/);
  assert.match(D.willKeep(1), /1 of your report stays/);
  assert.match(strings.privacy.sections.at(-1)[1], /delete your account yourself/);
});
test('the My reports page offers it, and only the component touches the database', () => {
  assert.match(readFileSync(new URL('../app/my/page.js', import.meta.url), 'utf8'), /<DeleteAccount \/>/);
  const c = readFileSync(new URL('../components/DeleteAccount.js', import.meta.url), 'utf8');
  assert.match(c, /disabled=\{!sure/);       // the button stays off until the box is ticked
  assert.doesNotMatch(c, /\.rpc\(/);          // calls go through lib/accountDeletion.js
});

test('usage bars: sizes, percentages and colours', () => {
  assert.equal(fmtBytes(512), '1 KB'); assert.equal(fmtBytes(5 * 1048576), '5.0 MB'); assert.equal(fmtBytes(250 * 1048576), '250 MB'); assert.equal(fmtBytes(1.5 * 1073741824), '1.50 GB'); assert.equal(fmtBytes(-1), '–');
  const m = meters({ db_bytes: LIMITS.db * 0.5, photo_bytes: LIMITS.photos * 0.75, users: 49000 });
  assert.deepEqual(m.map((x) => [x.key, x.percent, x.level]), [['db', 50, 'ok'], ['photos', 75, 'warn'], ['users', 98, 'bad']]);
  assert.equal(meters({ db_bytes: LIMITS.db * 3, photo_bytes: 0, users: 0 })[0].pct, 1);   // a bar never grows past full
});
test('no usage numbers (migration 031 not run) means no bars, not an error', () => {
  assert.deepEqual(meters(null), []); assert.deepEqual(meters(undefined), []); assert.deepEqual(meters('x'), []);
  assert.deepEqual(meters({ db_bytes: 'nonsense' }), []);
  assert.ok(strings.admin.overview.usageMissing);
});
test('the dashboard shows the bars and its strings exist', () => {
  const O = strings.admin.overview;
  for (const k of ['usage', 'usageDb', 'usagePhotos', 'usageUsers', 'usageWarn', 'usageBad', 'usageMissing']) assert.ok(O[k], k);
  assert.equal(O.usageOf('1 MB', '500 MB'), '1 MB of 500 MB');
  assert.match(readFileSync(new URL('../app/admin/page.js', import.meta.url), 'utf8'), /admin_system_usage/);
});

test('the health address says ok only when the database answers, and gives nothing private', async () => {
  const ok = await checkHealth({ from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) });
  assert.equal(ok.status, 200); assert.deepEqual(Object.keys(ok.body).sort(), ['at', 'database', 'ok']);
  const bad = await checkHealth({ from: () => ({ select: () => ({ limit: async () => ({ error: { message: 'paused' } }) }) }) });
  assert.equal(bad.status, 503); assert.equal(bad.body.ok, false);
  assert.equal((await checkHealth({ from: () => { throw new Error('down'); } })).status, 503);
});
test('the health route is never saved and is not cached by the offline service worker', () => {
  const r = readFileSync(new URL('../app/api/health/route.js', import.meta.url), 'utf8');
  assert.match(r, /force-dynamic/); assert.match(r, /no-store/);
});
