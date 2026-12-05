import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { KINDS, MAX, contactProblem, messageProblem, pathFrom, sendFeedback } from '../lib/feedback.js';
import { guideMarkdown } from '../scripts/build-guide-doc.mjs';
import { RULES } from '../lib/followUp.js';
import { strings } from '../lib/strings.js';

const here = (f) => new URL(f, import.meta.url);
const read = (f) => readFileSync(here(f), 'utf8');

function fake(error = null) {
  const calls = [];
  return { calls, rpc: async (name, args) => { calls.push([name, args]); return { error }; } };
}

test('a note needs 5 characters; spaces do not count; the email is optional but must be right', () => {
  assert.equal(messageProblem(''), 'empty'); assert.equal(messageProblem('   '), 'empty'); assert.equal(messageProblem(null), 'empty');
  assert.equal(messageProblem(' hi  '), 'short'); assert.equal(messageProblem('hello'), null);
  assert.equal(contactProblem(''), null); assert.equal(contactProblem('  '), null); assert.equal(contactProblem(undefined), null);
  assert.equal(contactProblem('ama@'), 'bad'); assert.equal(contactProblem('ama@example.com'), null);
  assert.deepEqual(KINDS, ['problem', 'idea', 'praise']); assert.equal(MAX, 1000);
});

test('only the page on this site is kept, as a path, and never the form page itself', () => {
  assert.equal(pathFrom('https://civic.gh/issues/abc?token=1#x', 'https://civic.gh'), '/issues/abc');
  assert.equal(pathFrom('https://evil.example/page', 'https://civic.gh'), null);
  assert.equal(pathFrom('https://civic.gh/feedback', 'https://civic.gh'), null);
  assert.equal(pathFrom('', 'https://civic.gh'), null); assert.equal(pathFrom('not a url', 'https://civic.gh'), null);
  assert.equal(pathFrom(`https://civic.gh/${'a'.repeat(300)}`, 'https://civic.gh').length, 120);
});

test('a good note is sent trimmed, with the optional parts as null', async () => {
  const f = fake();
  assert.deepEqual(await sendFeedback({ supabase: f, kind: 'idea', message: '  Add a map filter  ', contact: '  ', path: '/tracker' }), { ok: true });
  assert.deepEqual(f.calls, [['send_feedback', { p_kind: 'idea', p_message: 'Add a map filter', p_path: '/tracker', p_contact: null }]]);
  const g = fake(); await sendFeedback({ supabase: g, kind: 'praise', message: 'x'.repeat(1500), contact: 'a@b.gh' });
  assert.equal(g.calls[0][1].p_message.length, 1000); assert.equal(g.calls[0][1].p_contact, 'a@b.gh'); assert.equal(g.calls[0][1].p_path, null);
});

test('bad input and no signal never reach the network', async () => {
  const f = fake();
  assert.deepEqual(await sendFeedback({ supabase: f, kind: 'idea', message: 'hi' }), { error: 'short' });
  assert.deepEqual(await sendFeedback({ supabase: f, kind: 'idea', message: '' }), { error: 'empty' });
  assert.deepEqual(await sendFeedback({ supabase: f, kind: 'idea', message: 'hello there', contact: 'x@' }), { error: 'contact' });
  assert.deepEqual(await sendFeedback({ supabase: f, kind: 'weird', message: 'hello there' }), { error: 'failed' });
  assert.deepEqual(await sendFeedback({ supabase: f, kind: 'idea', message: 'hello there', online: false }), { error: 'offline' });
  assert.equal(f.calls.length, 0);
});

test('database refusals become short keys with a sentence each, and nothing throws', async () => {
  assert.equal((await sendFeedback({ supabase: fake({ message: 'rate' }), kind: 'idea', message: 'hello there' })).error, 'rate');
  assert.equal((await sendFeedback({ supabase: fake({ message: 'bad_contact' }), kind: 'idea', message: 'hello there' })).error, 'contact');
  assert.equal((await sendFeedback({ supabase: fake({ message: 'too_short' }), kind: 'idea', message: 'hello there' })).error, 'short');
  assert.equal((await sendFeedback({ supabase: fake({ message: 'boom' }), kind: 'idea', message: 'hello there' })).error, 'failed');
  assert.equal((await sendFeedback({ supabase: { rpc: () => { throw new Error('down'); } }, kind: 'idea', message: 'hello there' })).error, 'failed');
  const F = strings.feedback;
  for (const k of ['short', 'contact', 'rate', 'offline', 'failed']) assert.ok(F.errors[k].length > 10, k);
  for (const k of ['empty', 'short', 'contact']) assert.ok(F.problems[k], k);
  for (const k of KINDS) assert.ok(F.kinds[k] && F.placeholder[k], k);
});

test('the form is reachable from the footer, the phone menu and the error page, and the page exists', () => {
  assert.ok(existsSync(here('../app/feedback/page.js')));
  assert.match(read('../components/SiteFooter.js'), /href="\/feedback"/);
  assert.match(read('../lib/menuItems.js'), /'\/feedback'/);
  assert.match(read('../app/error.js'), /href="\/feedback"/);
  assert.ok(strings.footer.feedback && strings.errorPage.tellUs);
});

test('the form uses our own messages, marks the required box, and cannot be sent while sending', () => {
  const c = read('../components/FeedbackForm.js');
  assert.match(c, /noValidate/); assert.match(c, /<Req \/>/); assert.match(c, /disabled=\{busy\}/);
  assert.doesNotMatch(c, /\.rpc\(/);                       // the call lives in lib/feedback.js
  assert.match(c, /aria-describedby/);
});

test('the desk has a Feedback tab (with a count) and a guide, and asks for notes without breaking if 032 is missing', () => {
  const page = read('../app/admin/page.js');
  assert.match(page, /admin_list_feedback/); assert.match(page, /<AdminGuide onView=\{goto\}/); assert.match(page, /<AdminFeedback /);
  assert.match(page, /feedbackMissing/);
  const shell = read('../components/AdminShell.js');
  assert.match(shell, /items: \['feedback', 'errors', 'guide'\]/);
  for (const k of ['feedback', 'guide']) assert.ok(strings.admin.views[k], k);
  const T = strings.admin.feedback;
  for (const k of ['title', 'intro', 'none', 'missing', 'markDone', 'reopen', 'remove', 'removeSure', 'showDone', 'reply', 'noContact']) assert.ok(T[k], k);
  for (const k of KINDS) assert.ok(T.kinds[k], k);
});

test('the guide: every section has steps, every button goes to a real screen, and the numbers match the follow-up rules', () => {
  const G = strings.admin.guide;
  assert.ok(G.sections.length >= 6);
  for (const sec of G.sections) {
    assert.ok(sec.title && sec.items.length > 0, sec.key);
    for (const [view] of sec.go) assert.ok(strings.admin.views[view], `guide button to unknown screen ${view}`);
  }
  const all = G.sections.flatMap((x) => x.items).join(' ');
  assert.ok(all.includes(`After ${RULES.remindAfter} days`) && all.includes(`after ${RULES.escalateAfter} days`), 'guide quotes the follow-up days');
  assert.ok(all.includes(strings.severityOptions?.hazard ?? 'Dangerous right now'));
  assert.ok(all.includes(`“${strings.admin.markSent}”`), 'guide names the real Mark as sent button');
  assert.ok(all.includes(`“${strings.admin.reject}”`), 'guide names the real reject button');
  assert.ok(all.includes(strings.admin.remember), 'guide names the real remember tick-box');
  assert.ok(all.includes(strings.admin.feedback.remove), 'guide names the real delete-note button');
  assert.ok(all.includes('112'));
});

test('the printed guide is exactly what the desk shows (no drift)', () => {
  assert.equal(read('../docs/moderator-guide.md'), guideMarkdown());
});
