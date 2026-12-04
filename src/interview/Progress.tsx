import { useMemo, useRef, useState } from 'react';
import { EXERCISES } from '../exercises/data';
import { INCIDENTS } from '../incidents/data';
import { labs } from '../labs';
import { API_REVIEWS, LLD } from '../lld/data';
import { LAB_LEVEL, LAB_PREREQS, LEVEL_INFO, LEVELS, levelClass, questionLevel, type Level } from '../progress/levels';
import { exportProgress, importProgress, loadProgress, resetProgress, type Progress } from '../progress/store';
import { DOC_REVIEWS } from '../staff/data';
import { Page } from './Hub';
import { QUESTIONS } from './questions';

type Kind = 'lab' | 'exercise' | 'design' | 'question' | 'incident' | 'review';
export interface PathItem {
  kind: Kind;
  id: string;
  title: string;
  href: string;
  level: Level;
  done: boolean;
  /** Titles of prerequisite labs not tried yet. */
  missing: string[];
}
const KIND: Record<Kind, { icon: string; name: string; verb: string }> = {
  lab: { icon: '🧪', name: 'Labs', verb: 'run' },
  exercise: { icon: '🛠', name: 'Build-it exercises', verb: 'solved' },
  design: { icon: '🧩', name: 'Low-level designs', verb: 'read' },
  question: { icon: '❓', name: 'Design questions', verb: 'practised' },
  incident: { icon: '🚨', name: 'Incident drills', verb: 'solved' },
  review: { icon: '📝', name: 'API and doc reviews', verb: 'done' },
};
const ORDER: Kind[] = ['lab', 'exercise', 'design', 'question', 'incident', 'review'];

/** The whole path, in learning order within each level. */
export function buildPath(p: Progress): PathItem[] {
  const title = new Map(labs.map((l) => [l.id, l.title]));
  const out: PathItem[] = [];
  for (const l of labs) {
    const level = LAB_LEVEL[l.id];
    if (!level) continue;
    out.push({ kind: 'lab', id: l.id, title: l.title, href: `#/${l.id}`, level, done: p.labs.has(l.id), missing: (LAB_PREREQS[l.id] ?? []).filter((x) => !p.labs.has(x)).map((x) => title.get(x) ?? x) });
  }
  for (const x of EXERCISES) out.push({ kind: 'exercise', id: x.id, title: x.title, href: `#/interview/exercise/${x.id}`, level: x.level, done: p.exercises.has(x.id), missing: [] });
  for (const d of LLD) out.push({ kind: 'design', id: d.id, title: d.title, href: `#/interview/lld/${d.id}`, level: d.level, done: p.designs.has(d.id), missing: [] });
  for (const q of QUESTIONS) out.push({ kind: 'question', id: q.id, title: q.title, href: `#/interview/practice/${q.id}`, level: questionLevel(q.level), done: p.questions.has(q.id), missing: q.labs.filter((x) => !x.startsWith('cloud:') && !p.labs.has(x)).slice(0, 2).map((x) => title.get(x) ?? x) });
  for (const x of INCIDENTS) out.push({ kind: 'incident', id: x.id, title: x.title, href: `#/interview/incident/${x.id}`, level: x.level, done: p.incidents.has(x.id), missing: [] });
  for (const r of API_REVIEWS) out.push({ kind: 'review', id: r.id, title: `API: ${r.title}`, href: `#/interview/api/${r.id}`, level: r.level, done: p.reviews.has(r.id), missing: [] });
  for (const r of DOC_REVIEWS) out.push({ kind: 'review', id: r.id, title: `Doc: ${r.title}`, href: `#/interview/doc/${r.id}`, level: r.level, done: p.reviews.has(r.id), missing: [] });
  return out;
}

/** Suggestions: the lowest level that is not mostly done, ready items first, mixing kinds. */
export function nextSteps(path: PathItem[], count = 6): PathItem[] {
  const current = LEVELS.find((lv) => {
    const items = path.filter((x) => x.level === lv);
    return items.filter((x) => x.done).length < items.length * 0.8;
  }) ?? 'Advanced';
  const open = path.filter((x) => !x.done && x.level === current);
  const ready = open.filter((x) => !x.missing.length);
  const picked: PathItem[] = [];
  for (const kind of ORDER) {
    const first = ready.find((x) => x.kind === kind && !picked.includes(x));
    if (first) picked.push(first);
  }
  for (const x of [...ready, ...open]) if (picked.length < count && !picked.includes(x)) picked.push(x);
  return picked.slice(0, count);
}

function Bar({ done, total }: { done: number; total: number }) {
  const p = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="pg-bar" title={`${done} of ${total}`}>
      <div style={{ width: `${p}%` }} />
      <span>
        {done}/{total} · {p}%
      </span>
    </div>
  );
}

export function ProgressPage() {
  const [version, setVersion] = useState(0);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const p = useMemo(() => loadProgress(), [version]);
  const path = useMemo(() => buildPath(p), [p]);
  const next = nextSteps(path);
  const current = next[0]?.level ?? 'Advanced';
  const allDone = path.every((x) => x.done);
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `backend-lab-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Progress file downloaded.');
  };
  const upload = async (f: File) => {
    try {
      const n = importProgress(await f.text());
      setMsg(`Imported ${n} saved items.`);
      setVersion((v) => v + 1);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Page crumb="Progress" title="📈 Your progress: beginner to pro" summary="Everything in Backend Lab sorted into three levels, with what you have done so far. Progress is saved in this browser only; export it to move to another browser or machine.">
      <section className="learn">
        <h3>Overall</h3>
        <div className="pg-kinds">
          {ORDER.map((k) => {
            const items = path.filter((x) => x.kind === k);
            return (
              <div key={k} className="pg-kind">
                <b>
                  {KIND[k].icon} {KIND[k].name}
                </b>
                <Bar done={items.filter((x) => x.done).length} total={items.length} />
                <span className="muted small">{KIND[k].verb}</span>
              </div>
            );
          })}
          <div className="pg-kind">
            <b>🃏 Flashcards</b>
            <div className="pg-num">
              {p.cards.learned} learned · {p.cards.reviewed} seen
            </div>
            <span className="muted small">learned = answered right 3 times in a row</span>
          </div>
        </div>
      </section>
      <section className="learn">
        <h3>{allDone ? '🎉 Everything is done' : `Next steps · ${LEVEL_INFO[current].name}`}</h3>
        {allDone ? (
          <p>You have been through every lab, exercise, design, question, drill and review. Keep the knowledge fresh with flashcards and timed practice.</p>
        ) : (
          <div className="pg-next">
            {next.map((x) => (
              <a key={`${x.kind}:${x.id}`} className="pg-item" href={x.href}>
                <span className="pg-icon">{KIND[x.kind].icon}</span>
                <span>
                  <b>{x.title}</b>
                  <span className="muted small">
                    {KIND[x.kind].name.replace(/s$/, '')}
                    {x.missing.length ? ` · helps to do first: ${x.missing.join(', ')}` : ''}
                  </span>
                </span>
              </a>
            ))}
          </div>
        )}
      </section>
      {LEVELS.map((lv) => {
        const items = path.filter((x) => x.level === lv);
        const done = items.filter((x) => x.done).length;
        return (
          <section key={lv} className="learn">
            <div className="pg-level-head">
              <h3>
                <span className={`chip ${levelClass(lv)}`}>{lv}</span> {LEVEL_INFO[lv].name}
              </h3>
              <Bar done={done} total={items.length} />
            </div>
            <p className="muted small">{LEVEL_INFO[lv].goal}</p>
            <details open={lv === current && !allDone}>
              <summary>Show all {items.length} items</summary>
              <div className="pg-groups">
                {ORDER.map((k) => {
                  const group = items.filter((x) => x.kind === k);
                  if (!group.length) return null;
                  return (
                    <div key={k}>
                      <h4>
                        {KIND[k].icon} {KIND[k].name} ({group.filter((x) => x.done).length}/{group.length})
                      </h4>
                      <ul className="pg-list">
                        {group.map((x) => (
                          <li key={x.id} className={x.done ? 'done' : ''}>
                            <span className="pg-check">{x.done ? '✔' : '○'}</span>
                            <a href={x.href}>{x.title}</a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </details>
          </section>
        );
      })}
      <section className="learn">
        <h3>Your data</h3>
        <p className="muted small">Saved in this browser: labs you ran, practice notes and rubrics, flashcard boxes, solved exercises and drills, review notes and studio designs. Nothing is sent to a server.</p>
        <div className="q-actions">
          <button onClick={download}>⬇ Export progress</button>
          <button onClick={() => file.current?.click()}>⬆ Import progress</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button
            className="danger"
            onClick={() => {
              if (confirm('Delete all saved progress (except studio designs) in this browser?')) {
                resetProgress();
                setVersion((v) => v + 1);
                setMsg('Progress reset.');
              }
            }}
          >
            Reset progress
          </button>
        </div>
        {msg && <p className="small-p">{msg}</p>}
      </section>
    </Page>
  );
}
