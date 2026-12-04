import { useEffect, useState } from 'react';
import { markSeen } from '../progress/store';
import { API_CHECKLIST, API_REVIEWS, LLD, LLD_METHOD, type ApiReview, type LldClass, type LldDesign } from '../lld/data';
import { QUESTION } from './questions';
import { QAList } from '../ui/QA';
import { Page } from './Hub';
import { labRef } from './QuestionPages';

/** The real TypeScript files, so the page shows exactly the code that the smoke test runs. */
const SOURCES = import.meta.glob('../lld/code/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const sourceOf = (name: string) => SOURCES[`../lld/code/${name}.ts`] ?? '';

const REVIEW_KEY = (id: string) => `api-review-${id}`;
type ReviewState = { notes: string; revealed: boolean; caught: number[] };
const loadReview = (id: string): ReviewState => {
  try {
    return { notes: '', revealed: false, caught: [], ...JSON.parse(localStorage.getItem(REVIEW_KEY(id)) ?? '{}') };
  } catch {
    return { notes: '', revealed: false, caught: [] };
  }
};

const Refs = ({ refs }: { refs: string[] }) => {
  const items = refs.map(labRef).filter((r): r is { href: string; title: string } => !!r);
  if (!items.length) return null;
  return (
    <div className="concept-labs">
      {items.map((r) => (
        <a key={r.href} className="chip" href={r.href}>
          {r.title}
        </a>
      ))}
    </div>
  );
};

export function LldList() {
  return (
    <Page crumb="Low-level and API design" title="🧩 Low-level and API design" summary="Some loops replace or add to system design with an object-oriented design round (classes, patterns, working code) or an API review. Each design here has the classes, the patterns and why, a runnable code sketch, the concurrency questions and follow-ups. The API reviews show a flawed API: find the problems first, then compare with the review.">
      <section className="learn">
        <h3>How to run a low-level design round</h3>
        <ol className="ex-steps">
          {LLD_METHOD.map((s, k) => (
            <li key={k}>{s}</li>
          ))}
        </ol>
      </section>
      <section className="learn">
        <h3>Designs</h3>
        <div className="tpl-grid">
          {LLD.map((d) => (
            <a key={d.id} className="tpl-card q-card" href={`#/interview/lld/${d.id}`}>
              <div className="tpl-title">
                {d.icon} {d.title}
              </div>
              <div className="tpl-chips">
                <span className={`chip lvl-${d.level.toLowerCase()}`}>{d.level}</span>
                {d.patterns.slice(0, 2).map((p) => (
                  <span key={p.name} className="chip">
                    {p.name}
                  </span>
                ))}
              </div>
              <div className="tpl-sum">{d.summary}</div>
              <span className="tpl-go">Open the design →</span>
            </a>
          ))}
        </div>
      </section>
      <section className="learn">
        <h3>API design reviews</h3>
        <div className="tpl-grid">
          {API_REVIEWS.map((r) => {
            const st = loadReview(r.id);
            return (
              <a key={r.id} className="tpl-card q-card" href={`#/interview/api/${r.id}`}>
                <div className="tpl-title">
                  {r.icon} {r.title}
                </div>
                <div className="tpl-chips">
                  <span className={`chip lvl-${r.level.toLowerCase()}`}>{r.level}</span>
                  <span className="chip">{r.issues.length} problems</span>
                  {st.revealed && (
                    <span className="chip">
                      ✔ caught {st.caught.length}/{r.issues.length}
                    </span>
                  )}
                </div>
                <div className="tpl-sum">{r.context}</div>
                <span className="tpl-go">Review it →</span>
              </a>
            );
          })}
        </div>
      </section>
      <Checklist />
    </Page>
  );
}

function Checklist() {
  return (
    <section className="learn" id="api-checklist">
      <h3>API review checklist</h3>
      <div className="fw-grid">
        {API_CHECKLIST.map((g) => (
          <div key={g.area}>
            <h4>{g.area}</h4>
            <ul>
              {g.items.map((i, k) => (
                <li key={k}>{i}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const KIND_LABEL: Record<NonNullable<LldClass['kind']>, string> = { class: '', interface: '«interface»', type: '«data»' };
const REL: Record<string, string> = { has: '◆ has', uses: '→ uses', implements: '▷ implements', creates: '✚ creates' };

function ClassDiagram({ classes }: { classes: LldClass[] }) {
  const relations = classes.flatMap((c) => (c.relations ?? []).map((r) => ({ from: c.name, ...r })));
  return (
    <>
      <div className="uml-grid">
        {classes.map((c) => (
          <div key={c.name} className={`uml-box uml-${c.kind ?? 'class'}`}>
            <div className="uml-name">
              {c.kind && c.kind !== 'class' && <span className="uml-kind">{KIND_LABEL[c.kind]}</span>}
              {c.name}
            </div>
            {!!c.fields?.length && (
              <ul className="uml-fields">
                {c.fields.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            {!!c.methods.length && (
              <ul className="uml-methods">
                {c.methods.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {relations.length > 0 && (
        <ul className="uml-rels">
          {relations.map((r, k) => (
            <li key={k}>
              <b>{r.from}</b> <span className={`uml-rel rel-${r.type}`}>{REL[r.type]}</span> <b>{r.to}</b>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function LldPage({ d }: { d: LldDesign }) {
  const [showCode, setShowCode] = useState(true);
  useEffect(() => markSeen(`lld:${d.id}`), [d.id]);
  const q = d.question ? QUESTION.get(d.question) : undefined;
  return (
    <Page crumb="Low-level design" title={`${d.icon} Low-level design: ${d.title}`} summary={d.summary}>
      <div className="q-meta">
        <span className={`chip lvl-${d.level.toLowerCase()}`}>{d.level}</span>
        {d.patterns.map((p) => (
          <span key={p.name} className="chip">
            {p.name}
          </span>
        ))}
        {q && (
          <a className="chip" href={`#/interview/q/${q.id}`}>
            ↗ System design: {q.title}
          </a>
        )}
      </div>
      <div className="fw-grid">
        <section className="learn">
          <h3>Ask first</h3>
          <ul>
            {d.clarify.map((c, k) => (
              <li key={k}>{c}</li>
            ))}
          </ul>
        </section>
        <section className="learn">
          <h3>Requirements we agree on</h3>
          <ul>
            {d.requirements.map((c, k) => (
              <li key={k}>{c}</li>
            ))}
          </ul>
        </section>
      </div>
      <section className="learn">
        <h3>Plan for the 45 minutes</h3>
        <ol className="ex-steps">
          {d.steps.map((s, k) => (
            <li key={k}>{s}</li>
          ))}
        </ol>
      </section>
      <section className="learn">
        <h3>Classes</h3>
        <ClassDiagram classes={d.classes} />
      </section>
      <section className="learn">
        <h3>Patterns and why</h3>
        <ul>
          {d.patterns.map((p) => (
            <li key={p.name}>
              <b>{p.name}:</b> {p.where}
            </li>
          ))}
        </ul>
      </section>
      <section className="learn">
        <div className="bx-bar">
          <h3>Code sketch (TypeScript)</h3>
          <button onClick={() => setShowCode((v) => !v)}>{showCode ? 'Hide' : 'Show'} code</button>
        </div>
        <p className="muted small">This is the file the project's checks run through a scenario, so it works as written. In the interview, write the core methods and describe the rest.</p>
        {showCode && <pre className="bx-src lld-src">{sourceOf(d.code)}</pre>}
      </section>
      <div className="fw-grid">
        <section className="learn">
          <h3>Concurrency and scale</h3>
          <ul>
            {d.concurrency.map((c, k) => (
              <li key={k}>{c}</li>
            ))}
          </ul>
        </section>
        <section className="learn">
          <h3>Common mistakes</h3>
          <ul>
            {d.mistakes.map((c, k) => (
              <li key={k}>{c}</li>
            ))}
          </ul>
        </section>
      </div>
      <section className="learn">
        <h3>Related labs</h3>
        <Refs refs={d.labs} />
      </section>
      <QAList items={d.followUps} title="🎤 Follow-up questions" />
    </Page>
  );
}

/** The API text with each issue's text marked and numbered. */
function Marked({ r }: { r: ApiReview }) {
  const ranges = r.issues
    .map((i, n) => ({ n, start: r.before.indexOf(i.find), end: r.before.indexOf(i.find) + i.find.length, sev: i.severity }))
    .filter((x) => x.start >= 0)
    .sort((a, b) => a.start - b.start);
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const x of ranges) {
    if (x.start < at) continue;
    out.push(r.before.slice(at, x.start));
    out.push(
      <mark key={x.n} className={`api-mark sev-${x.sev}`}>
        {r.before.slice(x.start, x.end)}
        <sup>{x.n + 1}</sup>
      </mark>,
    );
    at = x.end;
  }
  out.push(r.before.slice(at));
  return <pre className="bx-src api-src">{out}</pre>;
}

export function ApiReviewPage({ r, kind = 'api' }: { r: ApiReview; kind?: 'api' | 'doc' }) {
  const doc = kind === 'doc';
  const [st, setSt] = useState(() => loadReview(r.id));
  const save = (next: ReviewState) => {
    setSt(next);
    localStorage.setItem(REVIEW_KEY(r.id), JSON.stringify(next));
  };
  const high = r.issues.map((i, n) => ({ i, n })).filter((x) => x.i.severity === 'high');
  return (
    <Page crumb={doc ? 'Design doc review' : 'API design review'} title={`${r.icon} ${doc ? 'Review' : 'API review'}: ${r.title}`} summary={r.context}>
      <div className="q-meta">
        <span className={`chip lvl-${r.level.toLowerCase()}`}>{r.level}</span>
        <span className="chip">{r.issues.length} problems to find</span>
      </div>
      <section className="learn">
        <h3>{doc ? 'The doc' : 'The proposed API'}</h3>
        {st.revealed ? <Marked r={r} /> : <pre className="bx-src api-src">{r.before}</pre>}
      </section>
      <section className="learn">
        <h3>Your review</h3>
        <p className="muted small">
          {doc ? 'Write the comments you would leave on this doc: what is missing, what is risky, what you would ask the author to change.' : 'Write down every problem you see and how you would fix it, as you would in a design review. Think about security, retries, data shape, performance and how the API will change.'}
        </p>
        {!doc && (
          <details className="hint">
            <summary>Stuck? Open the API review checklist</summary>
            <Checklist />
          </details>
        )}
        <textarea className="notes-box api-notes" value={st.notes} placeholder="1. …" onChange={(e) => save({ ...st, notes: e.target.value })} />
        {!st.revealed && (
          <div className="q-actions">
            <button className="primary" onClick={() => save({ ...st, revealed: true })}>
              Compare with the review
            </button>
          </div>
        )}
      </section>
      {st.revealed && (
        <>
          <section className="learn">
            <h3>The review</h3>
            <p className="muted small">Tick the problems your notes caught. Numbers match the marks in the {doc ? 'doc' : 'API'} above.</p>
            <div className="bx-sum ok">
              You caught {st.caught.length} of {r.issues.length} problems, {high.filter((x) => st.caught.includes(x.n)).length} of {high.length} high severity.
            </div>
            <ol className="api-issues">
              {r.issues.map((i, n) => (
                <li key={n}>
                  <label className="api-issue-head">
                    <input type="checkbox" checked={st.caught.includes(n)} onChange={(e) => save({ ...st, caught: e.target.checked ? [...st.caught, n] : st.caught.filter((c) => c !== n) })} />
                    <span className={`chip sev-${i.severity}`}>{i.severity}</span>
                    <b>{i.title}</b>
                  </label>
                  <p className="small-p">{i.why}</p>
                  <p className="small-p">
                    <b>Fix:</b> {i.fix}
                  </p>
                </li>
              ))}
            </ol>
            <div className="q-actions">
              <button onClick={() => save({ notes: st.notes, revealed: false, caught: [] })}>Hide the review and try again</button>
            </div>
          </section>
          <section className="learn">
            <h3>A better version</h3>
            <pre className="bx-src api-src">{r.after}</pre>
          </section>
        </>
      )}
      <section className="learn">
        <h3>Related labs</h3>
        <Refs refs={r.labs} />
      </section>
    </Page>
  );
}
