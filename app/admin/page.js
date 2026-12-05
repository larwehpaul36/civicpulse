'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getCaptchaToken } from '@/lib/captcha';
import { placeLabel } from '@/lib/places';
import { label } from '@/lib/i18n';
import { strings as s } from '@/lib/strings';
import AdminIssue from '@/components/AdminIssue';
import PromiseStats from '@/components/PromiseStats';
import AdminSuggestion from '@/components/AdminSuggestion';
import AdminOfficeStaff from '@/components/AdminOfficeStaff';
import AdminFollowUp from '@/components/AdminFollowUp';
import AdminActivity from '@/components/AdminActivity';
import AdminErrors from '@/components/AdminErrors';
import AdminFeedback from '@/components/AdminFeedback';
import AdminGuide from '@/components/AdminGuide';
import AdminBulkBar from '@/components/AdminBulkBar';
import AdminShell from '@/components/AdminShell';
import AdminOverview from '@/components/AdminOverview';
import { matchesQuery } from '@/lib/adminStats';
import { BULK_MAX, keepVisible, selectShown, toggleId } from '@/lib/moderatorTools';
import { followUpList } from '@/lib/followUp';
import { isDisputed, mergeFixChecks } from '@/lib/adminFix';
import { isSuspicious, mergeSpam } from '@/lib/spamSignals';

const A = s.admin;
const RANK = { hazard: 0, high: 1, medium: 2, low: 3 };
const VIEWS = {
  needs: (i) => ['reported', 'verified'].includes(i.status),
  active: (i) => ['sent', 'in_progress'].includes(i.status),
  flagged: (i) => i.flag_count > 0 && i.status !== 'rejected',
  resolved: (i) => i.status === 'resolved',
  rejected: (i) => i.status === 'rejected',
  disputed: isDisputed,
  suspicious: isSuspicious,
};

function SignIn() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  async function send(e) {
    e.preventDefault();
    let captchaToken;
    try { captchaToken = await getCaptchaToken(); } catch { return setMsg(s.captchaFailed); }
    const { error } = await supabase.auth.signInWithOtp({
      email, options: { emailRedirectTo: `${window.location.origin}/admin`, ...(captchaToken ? { captchaToken } : {}) },
    });
    setMsg(error ? `Could not send the link: ${error.message}` : A.linkSent);
  }
  return (
    <form className="panel" onSubmit={send}>
      <p>{A.signInIntro}</p>
      <label>{A.email}
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <button type="submit">{A.sendLink}</button>
      {msg && <p aria-live="polite"><strong>{msg}</strong></p>}
    </form>
  );
}

function AddParty({ regions, onSaved }) {
  const [f, setF] = useState({ name: '', type: 'government', region: '', email: '', phone: '', whatsapp: '' });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const byId = Object.fromEntries(regions.map((r) => [r.id, r]));

  async function save(e) {
    e.preventDefault();
    const { error } = await supabase.rpc('admin_add_party', {
      p_name: f.name.trim(), p_type: f.type, p_region: f.region || null,
      p_email: f.email.trim(), p_phone: f.phone.trim(), p_whatsapp: f.whatsapp.trim(),
    });
    if (error) return setMsg(s.failed);
    setMsg(A.partySaved);
    setF({ name: '', type: 'government', region: '', email: '', phone: '', whatsapp: '' });
    onSaved();
  }

  return (
    <details className="admin-card">
      <summary><strong>{A.addParty}</strong></summary>
      <form className="panel admin-body" onSubmit={save}>
        <label>{A.name}<input type="text" value={f.name} onChange={set('name')} required /></label>
        <label>{A.type}
          <select value={f.type} onChange={set('type')}>
            {Object.entries(A.typeOptions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>{A.area}
          <select value={f.region} onChange={set('region')}>
            <option value="">{s.choose}</option>
            {regions.filter((r) => r.level === 'region').map((g) => (
              <optgroup key={g.id} label={g.name}>
                <option value={g.id}>{g.name} (whole region)</option>
                {regions.filter((r) => r.parent_id === g.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label>{A.email}<input type="email" value={f.email} onChange={set('email')} /></label>
        <label>{A.phone}<input type="text" inputMode="tel" value={f.phone} onChange={set('phone')} /></label>
        <label>{A.whatsappNumber}<input type="text" inputMode="tel" value={f.whatsapp} onChange={set('whatsapp')} /></label>
        <button type="submit">{A.saveParty}</button>
        {msg && <p aria-live="polite"><strong>{msg}</strong></p>}
      </form>
    </details>
  );
}

export default function AdminPage() {
  const [session, setSession] = useState(undefined); // undefined = still loading
  const [role, setRole] = useState('checking');       // checking | no | yes
  const [issues, setIssues] = useState([]);
  const [cats, setCats] = useState([]);
  const [parties, setParties] = useState([]);
  const [links, setLinks] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [queue, setQueue] = useState([]);
  const [errors, setErrors] = useState([]);
  const [errorsMissing, setErrorsMissing] = useState(false);
  const [usage, setUsage] = useState(null);
  const [feedback, setFeedback] = useState([]);
  const [feedbackMissing, setFeedbackMissing] = useState(false);
  const [showDoneFeedback, setShowDoneFeedback] = useState(false);
  const [regions, setRegions] = useState([]);
  const [view, setView] = useState('overview');
  const [query, setQuery] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [picked, setPicked] = useState([]);       // ticked reports for the bulk bar
  const [pickNote, setPickNote] = useState('');
  const [myId, setMyId] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, sess) => setSession(sess));
    return () => sub.subscription.unsubscribe();
  }, []);

  const signedIn = session && !session.user.is_anonymous;
  useEffect(() => { setMyId(session?.user?.id ?? null); }, [session]);

  const refresh = useCallback(async () => {
    const [i, c, p, r, l, sg, fx, fq, sp, er, us, fb] = await Promise.all([
      supabase.rpc('admin_list_issues'),
      supabase.from('categories').select('id, name'),
      supabase.from('responsible_parties').select('id, name, region_id').eq('verified', true).order('name'),
      supabase.from('regions').select('id, name, level, parent_id').in('level', ['region', 'city', 'area']).order('name'),
      supabase.from('issue_links').select('issue_a, issue_b, relation'),
      supabase.rpc('admin_list_suggestions'),   // empty until 008 has been run
      supabase.rpc('admin_fix_check_summary'),  // empty until 019 and 020 have been run
      supabase.rpc('admin_followup_queue'),     // empty until 027 has been run
      supabase.rpc('admin_spam_review'),        // empty until 029 has been run
      supabase.rpc('admin_list_errors', { p_include_fixed: true }), // empty until 030 has been run
      supabase.rpc('admin_system_usage'),       // nothing until 031 has been run
      supabase.rpc('admin_list_feedback', { p_include_done: true }), // empty until 032 has been run
    ]);
    setUpdatedAt(new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })); setErrors(Array.isArray(er.data) ? er.data : []); setUsage(us.error ? null : us.data ?? null); setFeedback(Array.isArray(fb.data) ? fb.data : []); setFeedbackMissing(!!fb.error); setErrorsMissing(!!er.error); setIssues(mergeSpam(mergeFixChecks(i.data ?? [], fx.data), sp.data)); setCats(c.data ?? []); setParties(p.data ?? []); setRegions(r.data ?? []); setLinks(l.data ?? []); setSuggestions(Array.isArray(sg.data) ? sg.data : []); setQueue(Array.isArray(fq.data) ? fq.data : []);
  }, []);

  useEffect(() => {
    if (!signedIn) { setRole('checking'); return; }
    supabase.rpc('is_moderator').then(({ data }) => {
      setRole(data === true ? 'yes' : 'no');
      if (data === true) refresh();
    });
  }, [signedIn, refresh]);

  const regionName = useMemo(() => {
    const byId = Object.fromEntries(regions.map((r) => [r.id, r]));
    return (id) => { const r = byId[id]; return r ? placeLabel(r, byId) : ''; };
  }, [regions]);
  const catName = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, label(c.name)])), [cats]);
  const counts = useMemo(
    () => ({ ...Object.fromEntries(Object.entries(VIEWS).map(([k, fn]) => [k, issues.filter(fn).length])), directory: suggestions.length, followup: followUpList(queue).length, errors: errors.filter((x) => !x.resolved_at).length, feedback: feedback.filter((x) => !x.done_at).length }),
    [issues, suggestions, queue, errors]
  );
  const shown = useMemo(
    () =>
      (VIEWS[view] ? issues.filter(VIEWS[view]).filter((i) => matchesQuery(i, query, { category: catName })) : []).sort(
        (a, b) =>
          RANK[a.severity] - RANK[b.severity] ||
          b.confirmation_count - a.confirmation_count ||
          new Date(a.created_at) - new Date(b.created_at)
      ),
    [issues, view, query, catName]
  );

  // Ticks only make sense for what is on screen: drop any that left the list (changed status, other tab, refresh).
  const pickedNow = useMemo(() => keepVisible(picked, shown), [picked, shown]);
  const togglePick = (id) => { const r = toggleId(pickedNow, id); setPicked(r.ids); setPickNote(r.full ? A.bulk.limit(BULK_MAX) : ''); };
  const pickAll = () => { const r = selectShown(shown); setPicked(r.ids); setPickNote(r.cut ? A.bulk.cut(r.cut, BULK_MAX) : ''); };
  const clearPicks = () => { setPicked([]); setPickNote(''); };
  const pickedSet = new Set(pickedNow);
  const goto = (k) => { setView(k); clearPicks(); setQuery(''); if (typeof window !== 'undefined') window.scrollTo({ top: 0 }); };

  return (
    <main className={signedIn && role === 'yes' ? 'wrap adm-wrap' : 'wrap wide'}>
      {!(signedIn && role === 'yes') && <h1 className="page-title">{A.title}</h1>}

      {session === undefined && <p className="hint">{s.loading}</p>}
      {session !== undefined && !signedIn && <SignIn />}
      {signedIn && role === 'checking' && <p className="hint">{s.loading}</p>}

      {signedIn && role === 'no' && (
        <>
          <p>{A.notModerator}</p>
          <button type="button" className="secondary" onClick={() => supabase.auth.signOut()}>{A.signOut}</button>
        </>
      )}

      {signedIn && role === 'yes' && (
        <AdminShell view={view} onView={goto} counts={counts} email={session.user.email ?? ''} onSignOut={() => supabase.auth.signOut()}
          onRefresh={refresh} updatedAt={updatedAt} query={query} onQuery={setQuery} searchable={!!VIEWS[view]}>
          {view === 'overview' ? (
            <AdminOverview issues={issues} queue={queue} errors={errors} catName={catName} parties={parties} onView={goto}
              flaggedCount={counts.flagged ?? 0} suspiciousCount={counts.suspicious ?? 0} followCount={counts.followup ?? 0} openErrors={counts.errors ?? 0} usage={usage} />
          ) : view === 'offices' ? (
            <AddParty regions={regions} onSaved={refresh} />
          ) : view === 'promises' ? (
            <PromiseStats rows={issues} names={Object.fromEntries(parties.map((x) => [x.id, x.name]))} />
          ) : view === 'followup' ? (
            <AdminFollowUp rows={queue} categoryNames={catName} parties={parties} onChanged={refresh} />
          ) : view === 'feedback' ? (
            <AdminFeedback rows={showDoneFeedback ? feedback : feedback.filter((x) => !x.done_at)} missing={feedbackMissing} showDone={showDoneFeedback} onShowDone={setShowDoneFeedback} onChanged={refresh} />
          ) : view === 'guide' ? (
            <AdminGuide onView={goto} />
          ) : view === 'errors' ? (
            <AdminErrors rows={errors} missing={errorsMissing} onChanged={refresh} />
          ) : view === 'activity' ? (
            <AdminActivity parties={parties} categoryNames={catName} myId={myId} />
          ) : view === 'staff' ? (
            <AdminOfficeStaff parties={parties} />
          ) : view === 'directory' ? (
            <>
              {suggestions.length === 0 && <p>{A.directory.none}</p>}
              <ul className="cards">
                {suggestions.map((x) => (
                  <AdminSuggestion key={x.id} item={x} catName={catName} regionName={regionName} onChanged={refresh} />
                ))}
              </ul>
            </>
          ) : (
            <>
          {view === 'suspicious' && <p className="hint">{A.spam.intro} {A.spam.hint}</p>}
          {shown.length === 0 && <p>{view === 'suspicious' ? A.spam.none : A.none}</p>}
          {shown.length > 1 && (
            <p className="cta-row">
              <button type="button" className="secondary" onClick={pickAll}>{A.bulk.selectAll}</button>
            </p>
          )}
          {pickNote && <p className="hint" role="status">{pickNote}</p>}
          {pickedNow.length > 0 && (
            <AdminBulkBar ids={pickedNow} parties={parties} onClear={clearPicks} onKeep={setPicked} onChanged={refresh} />
          )}
          <ul className="cards">
            {shown.map((i) => (
              <AdminIssue key={i.id} issue={i} selectable selected={pickedSet.has(i.id)} onToggle={togglePick} categoryName={catName[i.category_id] ?? ''} categoryNames={catName} parties={parties} regions={regions} allIssues={issues} links={links} onChanged={refresh} />
            ))}
          </ul>
            </>
          )}

        </AdminShell>
      )}
    </main>
  );
}
