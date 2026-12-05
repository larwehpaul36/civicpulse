'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { strings as s } from '@/lib/strings';

const T = s.admin.feedback;
const when = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Notes from the feedback page. Nothing identifies the sender; an email is shown only if they chose to leave one.
export default function AdminFeedback({ rows, missing, showDone, onShowDone, onChanged }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState('');
  async function call(id, fn, args) {
    setBusy(id); setMsg('');
    const { error } = await supabase.rpc(fn, args);
    setBusy(''); setSure('');
    if (error) setMsg(s.failed); else await onChanged();
  }
  return (
    <section>
      <h2>{T.title}</h2>
      <p className="hint">{T.intro}</p>
      {missing && <p className="warn">{T.missing}</p>}
      <label className="choice"><input type="checkbox" checked={showDone} onChange={(e) => onShowDone(e.target.checked)} /> {T.showDone}</label>
      {!missing && rows.length === 0 && <p>{T.none}</p>}
      {msg && <p role="status"><strong>{msg}</strong></p>}
      <ul className="cards">
        {rows.map((r) => (
          <li key={r.id}>
            <article className="admin-card">
              <p><span className="chip">{T.kinds[r.kind] ?? r.kind}</span>{' '}
                <span className="hint">{when(r.created_at)}{r.path ? ` · ${T.from} ${r.path}` : ''}{r.done_at ? ` · ${T.done}` : ''}</span></p>
              <p className="fbmsg">{r.message}</p>
              <p className="hint">{r.contact ? <a href={`mailto:${r.contact}`}>{T.reply}: {r.contact}</a> : T.noContact}</p>
              <p className="cta-row">
                {r.done_at
                  ? <button type="button" className="secondary" disabled={busy === r.id} onClick={() => call(r.id, 'admin_set_feedback_done', { p_id: r.id, p_done: false })}>{T.reopen}</button>
                  : <button type="button" disabled={busy === r.id} onClick={() => call(r.id, 'admin_set_feedback_done', { p_id: r.id, p_done: true })}>{T.markDone}</button>}
                <button type="button" className="secondary" disabled={busy === r.id}
                  onClick={() => (sure === r.id ? call(r.id, 'admin_delete_feedback', { p_id: r.id }) : setSure(r.id))}>{sure === r.id ? T.removeSure : T.remove}</button>
              </p>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
