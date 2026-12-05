'use client';
import { strings as s } from '@/lib/strings';

const G = s.admin.guide;

// The written guide for moderators, inside the desk. The text lives in lib/strings.js (admin.guide) and in docs/moderator-guide.md;
// keep them in step. The buttons jump to the screen a section talks about.
export default function AdminGuide({ onView }) {
  return (
    <section className="adm-guide">
      <p className="hint">{G.intro}</p>
      {G.sections.map((sec) => (
        <article className="adm-card" key={sec.key} aria-labelledby={`guide-${sec.key}`}>
          <h2 id={`guide-${sec.key}`} className="adm-h2">{sec.title}</h2>
          <ul className="adm-guide-list">{sec.items.map((x) => <li key={x}>{x}</li>)}</ul>
          {sec.go.length > 0 && (
            <p className="cta-row">
              {sec.go.map(([view, text]) => (
                <button key={view} type="button" className="secondary adm-btn" onClick={() => onView(view)}>{G.go}: {text}</button>
              ))}
            </p>
          )}
        </article>
      ))}
    </section>
  );
}
