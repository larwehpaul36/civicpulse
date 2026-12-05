'use client';
import { strings as s } from '@/lib/strings';
import { initials, nameFromEmail } from '@/lib/adminStats';

const A = s.admin;
const ICONS = {
  overview: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  needs: 'M12 8v5m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  active: 'M4 12h12m0 0l-4-4m4 4l-4 4M20 5v14',
  flagged: 'M5 21V4m0 0h12l-2 4 2 4H5',
  resolved: 'M5 13l4 4L19 7',
  rejected: 'M6 6l12 12M18 6L6 18',
  disputed: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 17h.01',
  suspicious: 'M11 4a7 7 0 105 12l4 4M11 8v3m0 3h.01',
  followup: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
  promises: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  directory: 'M4 5h16M4 12h16M4 19h10',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  staff: 'M16 20v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 20v-1a4 4 0 00-3-3.9M16 4.1a3.5 3.5 0 010 6.8',
  offices: 'M3 21h18M5 21V8l7-4 7 4v13M9 21v-6h6v6',
  errors: 'M4 4h16v12H8l-4 4V4zM12 8v3m0 3h.01',
  feedback: 'M21 12a8 8 0 01-11.5 7.2L4 20l1-4.6A8 8 0 1121 12zM8.5 11h7M8.5 14h4',
  guide: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5zM4 19a2 2 0 012-2h13M9 8h6',
};
export function Icon({ name }) {
  return (
    <svg className="adm-ico" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name] ?? ICONS.directory} />
    </svg>
  );
}

// Groups of the desk's screens. Keys match `view` in the admin page. `alert` ones glow when there is something to do.
export const NAV = [
  { group: 'overview', items: ['overview'] },
  { group: 'reports', items: ['needs', 'active', 'flagged', 'resolved', 'rejected'] },
  { group: 'review', items: ['disputed', 'suspicious', 'followup'], alert: ['suspicious', 'followup'] },
  { group: 'records', items: ['promises', 'directory', 'activity'] },
  { group: 'team', items: ['staff', 'offices'] },
  { group: 'system', items: ['feedback', 'errors', 'guide'], alert: ['feedback', 'errors'] },
];
export const ALERT_ALWAYS = ['needs'];

// The frame around every screen of the desk: a menu on the left (a scrolling strip on phones),
// who is signed in at the top, and the screen itself.
export default function AdminShell({ view, onView, counts, email, onSignOut, onRefresh, updatedAt, query, onQuery, searchable, children }) {
  const name = nameFromEmail(email) || email;
  const hour = new Date().getHours();
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const label = (k) => (k === 'overview' ? A.shell.nav.overview : A.views[k]);
  return (
    <div className="adm">
      <aside className="adm-side">
        <p className="adm-brand"><span className="adm-logo" aria-hidden="true">★</span>{A.shell.brand}</p>
        <div className="adm-me">
          <span className="adm-avatar" aria-hidden="true">{initials(email)}</span>
          <div className="adm-me-text">
            <p className="adm-me-name">{name}</p>
            <p className="adm-me-mail">{email}</p>
            <p><span className="adm-role">{A.shell.role}</span></p>
          </div>
        </div>
        <nav aria-label={A.shell.menu}>
          {NAV.map((g) => (
            <div className="adm-group" key={g.group}>
              <p className="adm-group-title">{A.shell.groups[g.group]}</p>
              <ul>
                {g.items.map((k) => {
                  const n = counts[k];
                  const hot = n > 0 && ((g.alert ?? []).includes(k) || ALERT_ALWAYS.includes(k));
                  return (
                    <li key={k}>
                      <button type="button" className="adm-link" aria-current={view === k ? 'page' : undefined} onClick={() => onView(k)}>
                        <Icon name={k} />
                        <span className="adm-link-text">{label(k)}</span>
                        {n !== undefined && k !== 'overview' && <span className={hot ? 'adm-badge hot' : 'adm-badge'}>{n}<span className="sr-only"> {hot ? A.shell.needsYou : ''}</span></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <section className="adm-main">
        <header className="adm-top">
          <div className="adm-top-text">
            <p className="adm-eyebrow">{A.shell.greet[part]}, {name.split(' ')[0] || ''}</p>
            <h1 className="adm-title">{label(view) ?? A.title}</h1>
          </div>
          <div className="adm-top-tools">
            {searchable && (
              <label className="adm-search">
                <span className="sr-only">{A.shell.search}</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
                <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder={A.shell.search} />
              </label>
            )}
            <button type="button" className="secondary adm-btn" onClick={onRefresh}>{A.shell.refresh}</button>
            <button type="button" className="secondary adm-btn" onClick={onSignOut}>{A.signOut}</button>
          </div>
          {updatedAt && <p className="adm-updated hint">{A.shell.refreshed(updatedAt)}</p>}
        </header>
        <div className="adm-body">{children}</div>
      </section>
    </div>
  );
}
