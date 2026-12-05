import { strings as s } from '@/lib/strings';
import FeedbackForm from '@/components/FeedbackForm';

export default function FeedbackPage() {
  return (
    <main className="wrap">
      <h1 className="page-title">{s.feedback.title}</h1>
      <p className="hint">{s.feedback.intro}</p>
      <FeedbackForm />
    </main>
  );
}
