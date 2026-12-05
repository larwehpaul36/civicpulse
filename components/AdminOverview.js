'use client';
import { useEffect, useMemo, useState } from 'react';
import { meters } from '@/lib/usageMeter';
import { supabase } from '@/lib/supabase';
import { strings as s } from '@/lib/strings';
import { describeActivity, groupActivity } from '@/lib/moderatorTools';
import { attentionList, avgDaysToResolve, dailyCounts, oldestOpenDays, severityCounts, statusCounts, topCategories } from '@/lib/adminStats';
import { Icon } from '@/components/AdminShell';

const O = s.admin.overview;
const T = s.admin.activity;
const short = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const ago = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Kpi({ tone, icon, label, value, sub, onClick }) {
  return (
    <button type="button" className={`adm-kpi ${tone}`} onClick={onClick}>
      <span className="adm-kpi-ico"><Icon name={icon} /></span>
      <span className="adm-kpi-label">{label}</span>
      <span className="adm-kpi-value">{value}</span>
      <span className="adm-kpi-sub">{sub}</span>
    </button>
  );
}

// Bars for the last 14 days. Each bar has a text label for screen readers; the numbers are also in the heading.
function Trend({ days }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((n, d) => n + d.count, 0);
  const marks = [days[0], days[Math.floor(days.length / 2)], days.at(-1)];
  return (
    <figure className="adm-chart">
      <figcaption><strong>{O.trend}</strong><span className="adm-muted">{O.trendTotal(total)}</span></figcaption>
      <ol className="adm-trend" aria-label={`${O.trend}: ${O.trendTotal(total)}`}>
        {days.map((d, k) => (
          <li key={k} title={O.trendDay(short(d.date), d.count)}>
            <span className="sr-only">{O.trendDay(short(d.date), d.count)}</span>
            <span className={d.count ? 'adm-bar' : 'adm-bar zero'} style={{ height: d.count ? `${Math.max(8, (d.count / max) * 100)}%` : '3px' }} aria-hidden="true" />
          </li>
        ))}
      </ol>
      <p className="adm-axis" aria-hidden="true">{marks.map((d, k) => <span key={k}>{short(d.date)}</span>)}</p>
    </figure>
  );
}

function Breakdown({ c }) {
  const parts = ['needs', 'active', 'resolved', 'rejected'];
  const total = Math.max(1, c.total);
  return (
    <figure className="adm-chart">
      <figcaption><strong>{O.status}</strong><span className="adm-muted">{O.statusTotal(c.total)}</span></figcaption>
      <div className="adm-stack" role="img" aria-label={parts.map((k) => `${O.statusLegend[k]}: ${c[k]}`).join(', ')}>
        {parts.map((k) => c[k] > 0 && <span key={k} className={`seg ${k}`} style={{ flexGrow: c[k] / total }} />)}
      </div>
      <ul className="adm-legend">
        {parts.map((k) => <li key={k}><span className={`dot ${k}`} aria-hidden="true" />{O.statusLegend[k]} <strong>{c[k]}</strong></li>)}
      </ul>
    </figure>
  );
}

export default function AdminOverview({ issues, queue, errors, catName, parties, onView, flaggedCount, suspiciousCount, followCount, openErrors, usage }) {
  const [recent, setRecent] = useState(null);
  const usageRows = meters(usage);
  useEffect(() => {
    let live = true;
    supabase.rpc('admin_activity', { p_limit: 40 }).then(({ data, error }) => { if (live) setRecent(error ? [] : data ?? []); });
    return () => { live = false; };
  }, [issues.length]);

  const c = useMemo(() => statusCounts(issues), [issues]);
  const days = useMemo(() => dailyCounts(issues), [issues]);
  const avg = useMemo(() => avgDaysToResolve(issues), [issues]);
  const cats = useMemo(() => topCategories(issues, catName), [issues, catName]);
  const sev = useMemo(() => severityCounts(issues), [issues]);
  const first = useMemo(() => attentionList(issues, 5), [issues]);
  const oldest = useMemo(() => oldestOpenDays(issues), [issues]);
  const names = useMemo(() => ({ parties: Object.fromEntries(parties.map((p) => [p.id, p.name])), categories: catName }), [parties, catName]);
  const feed = useMemo(() => groupActivity(recent ?? []).slice(0, 6), [recent]);
  const maxCat = Math.max(1, ...cats.map((x) => x.count));

  return (
    <div className="adm-overview">
      <div className="adm-kpis">
        <Kpi tone="gold" icon="needs" label={O.kpi.needs} value={c.needs} sub={O.kpi.needsSub(oldest)} onClick={() => onView('needs')} />
        <Kpi tone="blue" icon="active" label={O.kpi.active} value={c.active} sub={O.kpi.activeSub(followCount)} onClick={() => onView('active')} />
        <Kpi tone="green" icon="resolved" label={O.kpi.resolved} value={c.resolved} sub={O.kpi.resolvedSub(avg)} onClick={() => onView('resolved')} />
        <Kpi tone="red" icon="suspicious" label={O.kpi.review} value={flaggedCount + suspiciousCount} sub={O.kpi.reviewSub(flaggedCount, suspiciousCount)} onClick={() => onView(suspiciousCount ? 'suspicious' : 'flagged')} />
      </div>

      <div className="adm-grid2">
        <section className="adm-card wide"><Trend days={days} /></section>
        <section className="adm-card"><Breakdown c={c} /></section>
      </div>

      <div className="adm-grid3">
        <section className="adm-card">
          <h2 className="adm-h2">{O.attention}</h2>
          {first.length === 0 ? <p className="adm-muted">{O.attentionNone}</p> : (
            <ul className="adm-list">
              {first.map((i) => (
                <li key={i.id}>
                  <span className={`adm-sev ${i.severity}`}>{O.severityLabels[i.severity] ?? i.severity}</span>
                  <span className="adm-list-main">
                    <strong>{catName[i.category_id] ?? ''} <span className="adm-list-meta">· {s.daysOpen(i.days_open)}</span></strong>
                    <span className="adm-muted">{(i.description ?? '').slice(0, 70)}{(i.description ?? '').length > 70 ? '…' : ''}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="adm-textbtn" onClick={() => onView('needs')}>{O.seeAll} →</button>
        </section>

        <section className="adm-card">
          <h2 className="adm-h2">{O.categories}</h2>
          {cats.length === 0 ? <p className="adm-muted">{O.noCategories}</p> : (
            <ul className="adm-bars">
              {cats.map((x) => (
                <li key={x.id}>
                  <span className="adm-bar-label">{x.name}</span>
                  <span className="adm-bar-track" aria-hidden="true"><span style={{ width: `${(x.count / maxCat) * 100}%` }} /></span>
                  <strong>{x.count}</strong>
                </li>
              ))}
            </ul>
          )}
          <h2 className="adm-h2 sm">{O.severity}</h2>
          <ul className="adm-sevrow">
            {['hazard', 'high', 'medium', 'low'].map((k) => <li key={k}><span className={`adm-sev ${k}`}>{O.severityLabels[k]}</span> <strong>{sev[k]}</strong></li>)}
          </ul>
        </section>

        <section className="adm-card">
          <h2 className="adm-h2">{O.activity}</h2>
          {recent === null && <p className="adm-muted">{O.loading}</p>}
          {recent !== null && feed.length === 0 && <p className="adm-muted">{O.activityNone}</p>}
          <ul className="adm-feed">
            {feed.map((g) => (
              <li key={g.id}>
                <span className="adm-dot" aria-hidden="true" />
                <span><strong>{describeActivity(g, T, names)}</strong><span className="adm-muted"> · {g.moderator_email ?? '—'} · {ago(g.created_at)}</span></span>
              </li>
            ))}
          </ul>
          <button type="button" className="adm-textbtn" onClick={() => onView('activity')}>{O.seeActivity} →</button>
        </section>
      </div>

      <div className="adm-grid2 even">
        <section className="adm-card">
          <h2 className="adm-h2">{O.actions}</h2>
          <div className="adm-actions">
            <button type="button" className="adm-action" onClick={() => onView('needs')}><Icon name="needs" />{O.go.needs}</button>
            <button type="button" className="adm-action" onClick={() => onView('followup')}><Icon name="followup" />{O.go.followup}</button>
            <button type="button" className="adm-action" onClick={() => onView('suspicious')}><Icon name="suspicious" />{O.go.suspicious}</button>
            <button type="button" className="adm-action" onClick={() => onView('staff')}><Icon name="staff" />{O.go.staff}</button>
          </div>
        </section>
        <section className="adm-card">
          <h2 className="adm-h2">{O.health}</h2>
          <p className={openErrors ? 'adm-health bad' : 'adm-health ok'}>
            <span className="adm-dot" aria-hidden="true" />{openErrors ? O.healthBad(openErrors) : O.healthOk}
          </p>
          {openErrors > 0 && <button type="button" className="adm-textbtn" onClick={() => onView('errors')}>{O.seeAll} →</button>}
          <h2 className="adm-h2 sm">{O.usage}</h2>
          {usageRows.length === 0 ? <p className="adm-muted adm-usage-note">{O.usageMissing}</p> : (
            <ul className="adm-usage">
              {usageRows.map((m) => (
                <li key={m.key} className={`lvl-${m.level}`}>
                  <span className="adm-usage-top"><span>{O[m.key === 'db' ? 'usageDb' : m.key === 'photos' ? 'usagePhotos' : 'usageUsers']}</span><span>{O.usageOf(m.used, m.limit)} · {m.percent}%</span></span>
                  <span className="adm-meter" role="img" aria-label={`${O[m.key === 'db' ? 'usageDb' : m.key === 'photos' ? 'usagePhotos' : 'usageUsers']}: ${m.percent}%`}><span style={{ width: `${Math.max(2, m.pct * 100)}%` }} /></span>
                </li>
              ))}
            </ul>
          )}
          {usageRows.some((m) => m.level === 'bad') ? <p className="adm-usage-note"><strong>{O.usageBad}</strong></p> : usageRows.some((m) => m.level === 'warn') ? <p className="adm-usage-note"><strong>{O.usageWarn}</strong></p> : null}
        </section>
      </div>
    </div>
  );
}
