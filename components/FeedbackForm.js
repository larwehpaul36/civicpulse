'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { KINDS, MAX, contactProblem, messageProblem, pathFrom, sendFeedback } from '@/lib/feedback';
import { strings as s } from '@/lib/strings';
import { Req } from '@/components/Req';
import '@/components/forms.css';

const F = s.feedback;

export default function FeedbackForm() {
  const [kind, setKind] = useState('problem');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const [path, setPath] = useState(null);
  const msgRef = useRef(null);
  const contactRef = useRef(null);

  useEffect(() => { setPath(pathFrom(document.referrer, window.location.origin)); }, []);

  const msgBad = messageProblem(message);
  const contactBad = contactProblem(contact);
  const msgText = tried && msgBad ? F.problems[msgBad] : null;
  const contactText = tried && contactBad ? F.problems.contact : null;

  async function submit(e) {
    e.preventDefault();
    setTried(true); setError('');
    if (msgBad) { msgRef.current?.focus(); return; }
    if (contactBad) { contactRef.current?.focus(); return; }
    setBusy(true);
    const r = await sendFeedback({ supabase, kind, message, contact, path, online: navigator.onLine !== false });
    setBusy(false);
    if (r.error) { setError(F.errors[r.error] ?? F.errors.failed); return; }
    setSent({ contact: contact.trim() });
  }

  if (sent) {
    return (
      <section className="panel" aria-live="polite">
        <h2>{F.thanksTitle}</h2>
        <p>{F.thanks}</p>
        {sent.contact && <p>{F.thanksContact(sent.contact)}</p>}
        <p className="cta-row"><Link className="cta" href="/">{F.back}</Link></p>
      </section>
    );
  }

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <fieldset className="plain-fieldset">
        <legend>{F.kindLabel}</legend>
        {KINDS.map((k) => (
          <label key={k} className="choice"><input type="radio" name="feedback-kind" checked={kind === k} onChange={() => setKind(k)} /> {F.kinds[k]}</label>
        ))}
      </fieldset>

      <label><span>{F.messageLabel}<Req /></span>
        <textarea ref={msgRef} rows={6} maxLength={MAX} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={F.placeholder[kind]}
          aria-required="true" aria-invalid={msgText ? 'true' : undefined} aria-describedby={msgText ? 'fb-msg-err' : 'fb-msg-hint'} />
        {msgText ? <span id="fb-msg-err" className="fielderr">{msgText}</span> : <span id="fb-msg-hint" className="hint">{F.messageHint(MAX - message.length)}</span>}
      </label>

      <label><span>{F.contactLabel}</span>
        <input ref={contactRef} type="email" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email"
          aria-invalid={contactText ? 'true' : undefined} aria-describedby={contactText ? 'fb-contact-err' : 'fb-contact-hint'} />
        {contactText ? <span id="fb-contact-err" className="fielderr">{contactText}</span> : <span id="fb-contact-hint" className="hint">{F.contactHint}</span>}
      </label>

      <p className="hint">{F.privacy} <Link href="/privacy">{F.privacyLink}</Link></p>
      <button type="submit" disabled={busy}>{busy ? F.sending : F.send}</button>
      {error && <p className="warn" role="alert">{error}</p>}
    </form>
  );
}
