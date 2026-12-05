// The feedback box. The rules here match 032_feedback.sql: a note of 5 to 1000 characters, a kind, and an optional email.
import { emailProblem } from './formRules.js';

export const KINDS = ['problem', 'idea', 'praise'];
export const MAX = 1000;
export const MIN = 5;

// null = fine. 'empty' and 'short' are shown next to the box.
export function messageProblem(text) {
  const t = String(text ?? '').trim();
  if (!t) return 'empty';
  return t.length < MIN ? 'short' : null;
}

// The email is optional: a blank box is fine, a wrong one is not.
export function contactProblem(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  return emailProblem(t);
}

// Which page the person was on before they opened the form. Only the path, and only from this site; never what follows a ?.
export function pathFrom(referrer, origin) {
  try {
    if (!referrer) return null;
    const u = new URL(referrer);
    if (u.origin !== origin) return null;
    const p = u.pathname;
    return p && p !== '/feedback' ? p.slice(0, 120) : null;
  } catch { return null; }
}

const keyFor = (err) => {
  const m = String(err?.message ?? err ?? '');
  if (m.includes('too_short')) return 'short';
  if (m.includes('bad_contact')) return 'contact';
  if (m.includes('rate')) return 'rate';
  return 'failed';
};

// Returns { ok: true } or { error: 'empty'|'short'|'contact'|'rate'|'offline'|'failed' }. Nothing is queued: an offline
// person is asked to try again, so a note is never sent later without them knowing.
export async function sendFeedback({ supabase, kind, message, contact, path, online = true }) {
  if (!KINDS.includes(kind)) return { error: 'failed' };
  const bad = messageProblem(message);
  if (bad) return { error: bad };
  if (contactProblem(contact)) return { error: 'contact' };
  if (!online) return { error: 'offline' };
  try {
    const { error } = await supabase.rpc('send_feedback', {
      p_kind: kind, p_message: String(message).trim().slice(0, MAX), p_path: path ?? null, p_contact: String(contact ?? '').trim() || null,
    });
    return error ? { error: keyFor(error) } : { ok: true };
  } catch (e) { return { error: keyFor(e) }; }
}
