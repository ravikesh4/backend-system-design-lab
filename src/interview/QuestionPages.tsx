import { useEffect, useMemo, useState } from 'react';
import { CLOUD_CATEGORIES } from '../cloud/catalog';
import { CATEGORY_QA } from '../cloud/interview';
import { SERVICES } from '../cloud/services';
import type { InterviewQA } from '../engine/types';
import { EXERCISES } from '../exercises/data';
import { LLD } from '../lld/data';
import { STAFF_QA } from '../staff/data';
import { POSTMORTEMS } from '../incidents/data';
import { labs } from '../labs';
import { simulate } from '../studio/sim';
import { TEMPLATES, templateDesign } from '../studio/templates';
import { snapshotOf } from '../studio/trace';
import { Diagram } from '../ui/Diagram';
import { QAList } from '../ui/QA';
import { FRAMEWORK } from './content';
import { estimate } from './estimate';
import { Page, Rubric } from './Hub';
import { Q_CATEGORIES, QUESTION, QUESTIONS, type DesignQuestion } from './questions';

const LEVELS = ['Easy', 'Medium', 'Hard'] as const;

/** Link and title for a lab reference: a backend lab id, or "cloud:<service id>". */
export function labRef(ref: string): { href: string; title: string } | null {
  if (ref.startsWith('cloud:')) {
    const s = SERVICES.find((x) => x.id === ref.slice(6));
    return s ? { href: `#/cloud/${s.id}`, title: `☁️ ${s.name}` } : null;
  }
  const l = labs.find((x) => x.id === ref);
  return l ? { href: `#/${l.id}`, title: `🧪 ${l.title}` } : null;
}

const templateOf = (q: DesignQuestion) => (q.template ? TEMPLATES.find((t) => t.id === q.template) : undefined);

const matches = (q: DesignQuestion, query: string) => !query || [q.title, q.also ?? '', q.prompt, q.category, ...q.notes].some((s) => s.toLowerCase().includes(query));

export function QuestionBank({ query }: { query: string }) {
  const [level, setLevel] = useState<string>('all');
  const [cat, setCat] = useState<string>('all');
  const ql = query.trim().toLowerCase();
  const shown = QUESTIONS.filter((q) => (level === 'all' || q.level === level) && (cat === 'all' || q.category === cat) && matches(q, ql));
  return (
    <Page crumb="Question bank" title="❓ Question bank" summary={`${QUESTIONS.length} commonly asked system design questions, each with requirements, estimates, API, data model, high-level design, deep dives with trade-offs, follow-up questions and notes to remember. Try each one yourself in practice mode before reading the reference.`}>
      <div className="filter-row">
        <div className="preset-row">
          {['all', ...LEVELS].map((l) => (
            <button key={l} className={level === l ? 'on' : ''} onClick={() => setLevel(l)}>
              {l === 'all' ? 'All levels' : l}
            </button>
          ))}
        </div>
        <div className="preset-row">
          {['all', ...Q_CATEGORIES].map((c) => (
            <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
              {c === 'all' ? 'All topics' : c}
            </button>
          ))}
        </div>
      </div>
      {ql && <p className="muted small">Filtered by “{query}” from the sidebar search.</p>}
      {Q_CATEGORIES.map((c) => {
        const items = shown.filter((q) => q.category === c);
        if (!items.length) return null;
        return (
          <section key={c}>
            <h3 className="bank-cat">{c}</h3>
            <div className="tpl-grid">
              {items.map((q) => (
                <a key={q.id} className="tpl-card q-card" href={`#/interview/q/${q.id}`}>
                  <div className="tpl-title">
                    {q.icon} {q.title}
                  </div>
                  <div className="tpl-chips">
                    <span className={`chip lvl-${q.level === 'Easy' ? 'beginner' : q.level === 'Medium' ? 'intermediate' : 'advanced'}`}>{q.level}</span>
                    {templateOf(q) && <span className="chip">🧱 studio example</span>}
                  </div>
                  {q.also && <div className="muted small">Also: {q.also}</div>}
                  <div className="tpl-sum">{q.prompt}</div>
                  <span className="tpl-go">Open the walkthrough →</span>
                </a>
              ))}
            </div>
          </section>
        );
      })}
      {!shown.length && <div className="empty">No question matches these filters.</div>}
    </Page>
  );
}

function TemplateDiagram({ q }: { q: DesignQuestion }) {
  const t = templateOf(q);
  const snap = useMemo(() => {
    if (!t) return null;
    const d = templateDesign(t);
    return snapshotOf(d, simulate(d));
  }, [t]);
  if (!t || !snap) return null;
  return (
    <div className="q-diagram">
      <div className="diagram-card">
        <Diagram snap={snap} step={null} p={1} />
      </div>
      <p className="muted small">
        A version of this design in the studio, with load at its example traffic. <a href={`#/cloud/studio/${t.id}`}>Open it in the System Design Studio</a> to change it, raise traffic until it breaks, and watch requests flow.
      </p>
    </div>
  );
}

export function QuestionPage({ q }: { q: DesignQuestion }) {
  const est = useMemo(() => (q.estimate ? estimate(q.estimate) : []), [q]);
  const t = templateOf(q);
  const refs = q.labs.map(labRef).filter((x): x is { href: string; title: string } => !!x);
  return (
    <Page crumb={`Question bank · ${q.category}`} title={`${q.icon} Design: ${q.title}`}>
      <div className="q-meta">
        <span className={`chip lvl-${q.level === 'Easy' ? 'beginner' : q.level === 'Medium' ? 'intermediate' : 'advanced'}`}>{q.level}</span>
        <span className="chip">{q.category}</span>
        {q.also && <span className="muted small">Also asked as: {q.also}</span>}
      </div>
      <blockquote className="say prompt">Interviewer: “{q.prompt}”</blockquote>
      <div className="q-actions">
        <a className="btn primary" href={`#/interview/practice/${q.id}`}>
          ⏱ Practice it first (timed)
        </a>
        {t && (
          <a className="btn" href={`#/cloud/studio/${t.id}`}>
            🧱 Open the design in the studio
          </a>
        )}
      </div>

      <section className="learn">
        <h3>1. Clarify</h3>
        <p className="muted small">Questions to ask before designing:</p>
        <ul>
          {q.clarify.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        <div className="fw-grid">
          <div>
            <h4>Functional requirements</h4>
            <ul>
              {q.functional.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
            <h4>Out of scope (say it)</h4>
            <ul className="muted">
              {q.outOfScope.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Non-functional requirements</h4>
            <ul>
              {q.nonFunctional.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {est.length > 0 && (
        <section className="learn">
          <h3>2. Estimate</h3>
          {q.estimateNote && <p className="ex-what">{q.estimateNote}</p>}
          <ol className="est-out compact">
            {est.map((l) => (
              <li key={l.label} className={l.tone === 'warn' ? 'warn' : ''}>
                <div className="est-head">
                  <b>{l.label}</b>
                  <span className="est-val">{l.value}</span>
                </div>
                <div className="est-formula">{l.formula}</div>
                {l.meaning && <div className="est-meaning">→ {l.meaning}</div>}
              </li>
            ))}
          </ol>
          <p className="muted small">
            Change the assumptions in the <a href="#/interview/estimation">estimation calculator</a>.
          </p>
        </section>
      )}

      <section className="learn">
        <h3>{est.length ? 3 : 2}. Entities and API</h3>
        <div className="fw-grid">
          <div>
            <h4>Core entities</h4>
            <ul className="write">
              {q.entities.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4>API</h4>
            <ul className="write">
              {q.api.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="learn">
        <h3>{est.length ? 4 : 3}. High-level design</h3>
        <ol className="ex-steps">
          {q.design.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ol>
        <TemplateDiagram q={q} />
      </section>

      <section className="learn">
        <h3>{est.length ? 5 : 4}. Deep dives</h3>
        {q.deepDives.map((d) => (
          <div key={d.topic} className="dd">
            <h4>{d.topic}</h4>
            <p>
              <b>Problem:</b> {d.problem}
            </p>
            <ul>
              {d.options.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
            <p className="dd-choice">
              <b>Choose:</b> {d.choice}
            </p>
          </div>
        ))}
      </section>

      <QAList items={q.followUps} title="🎤 Follow-up questions the interviewer may ask" />

      <section className="learn">
        <h3>📝 Notes to remember</h3>
        <ul className="write notes">
          {q.notes.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        {refs.length > 0 && (
          <>
            <h4>Learn the concepts in the labs</h4>
            <div className="concept-labs">
              {refs.map((r) => (
                <a key={r.href} className="chip" href={r.href}>
                  {r.title}
                </a>
              ))}
            </div>
          </>
        )}
        {q.sources && (
          <p className="muted small">
            Further reading:{' '}
            {q.sources.map(([title, u], i) => (
              <span key={u}>
                {i > 0 && ' · '}
                <a href={u} target="_blank" rel="noreferrer">
                  {title}
                </a>
              </span>
            ))}
          </p>
        )}
      </section>
    </Page>
  );
}

/* ---------------- practice ---------------- */

const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function Practice({ id }: { id?: string }) {
  const q = id ? QUESTION.get(id) : undefined;
  if (!q)
    return (
      <Page crumb="Practice" title="⏱ Practice mode" summary="A timed mock interview: pick a question, work through the six steps against the clock, write notes as you would on a whiteboard, then compare with the reference answer and grade yourself.">
        <div className="q-actions">
          <a className="btn primary" href={`#/interview/practice/${QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)].id}`}>
            🎲 Random question
          </a>
        </div>
        <div className="tpl-grid">
          {QUESTIONS.map((x) => (
            <a key={x.id} className="tpl-card q-card" href={`#/interview/practice/${x.id}`}>
              <div className="tpl-title">
                {x.icon} {x.title}
              </div>
              <div className="tpl-chips">
                <span className={`chip lvl-${x.level === 'Easy' ? 'beginner' : x.level === 'Medium' ? 'intermediate' : 'advanced'}`}>{x.level}</span>
                {localStorage.getItem(`iv-practice-${x.id}`) && <span className="chip">✎ notes saved</span>}
              </div>
            </a>
          ))}
        </div>
      </Page>
    );
  return <PracticeSession key={q.id} q={q} />;
}

function PracticeSession({ q }: { q: DesignQuestion }) {
  const key = `iv-practice-${q.id}`;
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}');
    } catch {
      return {};
    }
  });
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const total = FRAMEWORK.reduce((s, f) => s + f.minutes, 0) * 60;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  const save = (phase: string, text: string) =>
    setNotes((n) => {
      const next = { ...n, [phase]: text };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage full */
      }
      return next;
    });

  let acc = 0;
  const phases = FRAMEWORK.map((f) => {
    const start = acc;
    acc += f.minutes * 60;
    return { ...f, start, end: acc };
  });
  const current = phases.find((p) => elapsed < p.end) ?? phases[phases.length - 1];
  const reference: Record<string, string[]> = {
    requirements: [...q.functional.map((x) => `F: ${x}`), ...q.nonFunctional.map((x) => `NF: ${x}`)],
    estimate: q.estimate ? estimate(q.estimate).map((l) => `${l.label}: ${l.value}`) : ['(not needed for this question)'],
    api: [...q.entities, ...q.api],
    design: q.design,
    deep: q.deepDives.map((d) => `${d.topic}: ${d.choice}`),
    wrap: q.notes,
  };

  return (
    <Page crumb="Practice" title={`⏱ Practice: ${q.title}`}>
      <blockquote className="say prompt">Interviewer: “{q.prompt}”</blockquote>
      <div className="timer-bar">
        <div className={`timer${elapsed > total ? ' over' : ''}`}>{fmtClock(elapsed)}</div>
        <span className="muted small">of {fmtClock(total)}</span>
        <button className="primary" onClick={() => setRunning((r) => !r)}>
          {running ? '❚❚ Pause' : elapsed ? '▶ Resume' : '▶ Start the clock'}
        </button>
        <button
          onClick={() => {
            setElapsed(0);
            setRunning(false);
          }}
        >
          ↺ Reset clock
        </button>
        <span className="grow" />
        <button
          onClick={() => {
            setRunning(false);
            setDone(true);
            setTimeout(() => document.getElementById('review')?.scrollIntoView({ behavior: 'smooth' }), 50);
          }}
        >
          ✅ I’m done: compare with the reference
        </button>
      </div>
      <div className="phase-bar">
        {phases.map((p) => (
          <div key={p.id} className={`phase${p.id === current.id && (running || elapsed) ? ' on' : ''}${elapsed >= p.end ? ' past' : ''}`} style={{ flexGrow: p.minutes }}>
            <b>{p.name}</b>
            <span>{p.minutes} min</span>
          </div>
        ))}
      </div>
      {phases.map((p) => (
        <section key={p.id} className={`learn practice-step${p.id === current.id && (running || elapsed) ? ' on' : ''}`}>
          <h3>
            {p.name} <span className="muted small">· {fmtClock(p.start)}–{fmtClock(p.end)}</span>
          </h3>
          <div className="fw-grid">
            <div>
              <ul className="muted small">
                {p.do.slice(0, 3).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              {p.id === 'requirements' && (
                <details className="hint">
                  <summary>Hint: questions worth asking</summary>
                  <ul>
                    {q.clarify.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <textarea className="notes-box" rows={6} placeholder={`Your notes for “${p.name}”: what you would say and write on the board`} value={notes[p.id] ?? ''} onChange={(e) => save(p.id, e.target.value)} />
          </div>
          {done && (
            <div className="ref-box">
              <b>Reference:</b>
              <ul>
                {reference[p.id].map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}
      {done && (
        <section className="learn" id="review">
          <h3>Grade yourself</h3>
          <Rubric store={`iv-rubric-${q.id}`} />
          <p>
            <a href={`#/interview/q/${q.id}`}>Read the full walkthrough with deep dives and follow-up questions →</a>
          </p>
        </section>
      )}
    </Page>
  );
}

/* ---------------- flashcards ---------------- */

interface Card {
  key: string;
  deck: string;
  source: string;
  href: string;
  qa: InterviewQA;
}

const BOX_DAYS = [0, 1, 3, 7, 21];

export function allCards(extra: Card[] = []): Card[] {
  const out: Card[] = [];
  for (const l of labs) (l.explain?.interview ?? []).forEach((qa, k) => out.push({ key: `lab:${l.id}:${k}`, deck: `Labs · ${l.category}`, source: l.title, href: `#/${l.id}`, qa }));
  for (const q of QUESTIONS) q.followUps.forEach((qa, k) => out.push({ key: `q:${q.id}:${k}`, deck: 'Design questions', source: q.title, href: `#/interview/q/${q.id}`, qa }));
  for (const x of EXERCISES) x.followUps.forEach((qa, k) => out.push({ key: `ex:${x.id}:${k}`, deck: 'Build it', source: x.title, href: `#/interview/exercise/${x.id}`, qa }));
  for (const d of LLD) d.followUps.forEach((qa, k) => out.push({ key: `lld:${d.id}:${k}`, deck: 'Low-level design', source: d.title, href: `#/interview/lld/${d.id}`, qa }));
  STAFF_QA.forEach((qa, k) => out.push({ key: `staff:${k}`, deck: 'Senior & staff', source: 'Senior and staff skills', href: '#/interview/staff', qa }));
  for (const pm of POSTMORTEMS) pm.questions.forEach((qa, k) => out.push({ key: `pm:${pm.id}:${k}`, deck: 'Postmortems', source: `${pm.company} ${pm.date}`, href: '#/interview/postmortems', qa }));
  for (const c of CLOUD_CATEGORIES) (CATEGORY_QA[c.id] ?? []).forEach((qa, k) => out.push({ key: `cloud:${c.id}:${k}`, deck: 'Cloud services', source: c.name, href: `#/cloud/cat/${c.id}`, qa }));
  return [...out, ...extra];
}

export function Flashcards({ extra }: { extra?: Card[] }) {
  const cards = useMemo(() => allCards(extra), [extra]);
  const decks = useMemo(() => [...new Set(cards.map((c) => c.deck))], [cards]);
  const [deck, setDeck] = useState('all');
  const [progress, setProgress] = useState<Record<string, { box: number; due: number }>>(() => {
    try {
      return JSON.parse(localStorage.getItem('iv-cards') ?? '{}');
    } catch {
      return {};
    }
  });
  const [show, setShow] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const pool = cards.filter((c) => deck === 'all' || c.deck === deck);
  const due = pool.filter((c) => !progress[c.key] || progress[c.key].due <= now);
  const learned = pool.filter((c) => (progress[c.key]?.box ?? 0) >= 3).length;
  const card = due.sort((a, b) => (progress[a.key]?.due ?? 0) - (progress[b.key]?.due ?? 0))[0];

  const grade = (ok: boolean) => {
    if (!card) return;
    const box = ok ? Math.min(BOX_DAYS.length - 1, (progress[card.key]?.box ?? 0) + 1) : 0;
    const t = Date.now();
    const next = { ...progress, [card.key]: { box, due: t + (ok ? BOX_DAYS[box] * 86400000 : 60000) } };
    setProgress(next);
    try {
      localStorage.setItem('iv-cards', JSON.stringify(next));
    } catch {
      /* storage full */
    }
    setShow(false);
    setNow(t + 1);
  };

  return (
    <Page crumb="Flashcards" title="🃏 Flashcards" summary={`${cards.length} interview questions from every lab and design question. Answer out loud, reveal, and be honest: “Again” brings a card back in a minute, “Got it” spaces it out over days.`}>
      <div className="preset-row">
        {['all', ...decks].map((d) => (
          <button key={d} className={deck === d ? 'on' : ''} onClick={() => (setDeck(d), setShow(false))}>
            {d === 'all' ? 'All decks' : d}
          </button>
        ))}
      </div>
      <div className="fc-stats muted small">
        {due.length} due now · {learned} learned · {pool.length} in this deck
        <button
          className="link-btn"
          onClick={() => {
            if (!confirm('Reset all flashcard progress?')) return;
            setProgress({});
            localStorage.removeItem('iv-cards');
          }}
        >
          reset progress
        </button>
      </div>
      {card ? (
        <div className="fc-card">
          <div className="fc-src">
            <a href={card.href}>{card.source}</a> · {card.deck}
          </div>
          <div className="fc-q">{card.qa.q}</div>
          {show ? (
            <>
              <div className="fc-a">{card.qa.a}</div>
              {card.qa.points && (
                <ul className="write">
                  {card.qa.points.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              )}
              <div className="fc-btns">
                <button className="danger" onClick={() => grade(false)}>
                  ↺ Again
                </button>
                <button className="primary" onClick={() => grade(true)}>
                  ✓ Got it
                </button>
              </div>
            </>
          ) : (
            <div className="fc-btns">
              <button className="primary" onClick={() => setShow(true)}>
                Show answer
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="empty">Nothing due in this deck. Come back tomorrow, or pick another deck.</div>
      )}
    </Page>
  );
}
