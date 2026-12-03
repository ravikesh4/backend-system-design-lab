import { useState } from 'react';
import type { InterviewQA } from '../engine/types';

/** Interview questions with answers hidden until revealed, so they work as a self-test. */
export function QAList({ items, title = '🎤 Interview questions', id, intro }: { items: InterviewQA[]; title?: string; id?: string; intro?: string }) {
  const [all, setAll] = useState<boolean | null>(null);
  if (!items.length) return null;
  return (
    <section className="qa" id={id}>
      <div className="qa-head">
        <h3>{title}</h3>
        <span className="muted small">{items.length} questions · try answering out loud first, then reveal</span>
        <span className="grow" />
        <button onClick={() => setAll((v) => !v)}>{all ? 'Hide all answers' : 'Show all answers'}</button>
      </div>
      {intro && <p className="muted small qa-intro">{intro}</p>}
      <ol className="qa-list">
        {items.map((x, k) => (
          <QAItem key={`${k}-${all}`} qa={x} open={!!all} />
        ))}
      </ol>
    </section>
  );
}

function QAItem({ qa, open }: { qa: InterviewQA; open: boolean }) {
  const [shown, setShown] = useState(open);
  return (
    <li className={`qa-item${shown ? ' open' : ''}`}>
      <button className="qa-q" onClick={() => setShown((v) => !v)} aria-expanded={shown}>
        <span className="qa-text">{qa.q}</span>
        {qa.level === 'deep' && <span className="chip qa-deep">senior follow-up</span>}
        <span className="qa-toggle">{shown ? 'Hide' : 'Answer'}</span>
      </button>
      {shown && (
        <div className="qa-a">
          <p>{qa.a}</p>
          {qa.points && qa.points.length > 0 && (
            <div className="qa-points">
              <b>Write down:</b>
              <ul>
                {qa.points.map((p, k) => (
                  <li key={k}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
