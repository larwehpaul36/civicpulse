'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { disablePush } from '@/lib/notifications';
import { deleteAccount, loadPlan } from '@/lib/accountDeletion';
import { strings as s } from '@/lib/strings';

const D = s.deleteAccount;

// "Delete my account": shown only to someone who has an account on this phone. Nothing happens until they have seen what will
// be erased and what will stay, picked what to do with reports that can be removed, and ticked the box.
export default function DeleteAccount() {
  const [signedIn, setSignedIn] = useState(false);
  const [plan, setPlan] = useState(null);
  const [remove, setRemove] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) setSignedIn(Boolean(data?.session)); }).catch(() => {});
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => { if (alive) setSignedIn(Boolean(session)); });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  async function look() {
    setBusy('look'); setError('');
    const r = await loadPlan(supabase);
    setBusy('');
    if (r.error) { setError(D.errors[r.error] ?? D.errors.failed); return; }
    setPlan(r.plan); setRemove(false); setSure(false);
  }

  async function erase() {
    setBusy('delete'); setError('');
    const r = await deleteAccount({
      supabase, plan, removeReports: remove,
      onDone: async () => { await disablePush().catch(() => {}); await supabase.auth.signOut({ scope: 'local' }); },
    });
    setBusy('');
    if (r.error) { setError(D.errors[r.error] ?? D.errors.failed); return; }
    setDone(D.done(r.removed, r.kept)); setPlan(null);
  }

  if (done) return <section className="panel"><h2>{D.title}</h2><p aria-live="polite"><strong>{done}</strong></p></section>;
  if (!signedIn) return null;

  return (
    <section className="panel">
      <details>
        <summary><strong>{D.title}</strong></summary>
        <p>{D.intro}</p>
        {!plan && <button type="button" className="secondary" disabled={busy === 'look'} onClick={look}>{busy === 'look' ? D.checking : D.check}</button>}
        {plan && (
          <div className="panel">
            {plan.total === 0 ? <p>{D.nothing}</p> : <p>{D.willErase}</p>}
            {plan.kept > 0 && <p>{D.willKeep(plan.kept)}</p>}
            {plan.removable > 0 && (
              <fieldset className="del-choices">
                <legend>{D.choice(plan.removable)}</legend>
                <label className="choice"><input type="radio" name="del-reports" checked={!remove} onChange={() => setRemove(false)} /> {D.keepThem}</label>
                <label className="choice"><input type="radio" name="del-reports" checked={remove} onChange={() => setRemove(true)} /> {D.removeThem}</label>
              </fieldset>
            )}
            <label className="choice"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> {D.sure}</label>
            <button type="button" className="danger" disabled={!sure || busy === 'delete' || plan.isModerator} onClick={erase}>{busy === 'delete' ? D.deleting : D.button}</button>
            <button type="button" className="secondary" disabled={busy === 'delete'} onClick={() => { setPlan(null); setSure(false); setError(''); }}>{D.cancel}</button>
            {plan.isModerator && <p className="warn">{D.errors.moderator}</p>}
          </div>
        )}
        {error && <p className="warn" role="alert">{error}</p>}
      </details>
    </section>
  );
}
