import { useMemo, useState } from 'react';
import { labs } from '../labs';
import { CAPACITY, COMPANIES, CONCEPTS, FRAMEWORK, HANDY, LATENCY, LEVELS, MISTAKES, NINES, POWERS, RUBRIC, SHEETS, STUDY_PLAN } from './content';
import { estimate, PRESETS, type EstimateInput } from './estimate';

export const SECTIONS: { id: string; icon: string; name: string }[] = [
  { id: '', icon: '🏁', name: 'Start here' },
  { id: 'framework', icon: '🧭', name: 'How to answer' },
  { id: 'estimation', icon: '🧮', name: 'Estimation' },
  { id: 'cheatsheets', icon: '📋', name: 'Cheat sheets' },
  { id: 'companies', icon: '🏢', name: 'Company notes' },
];

const labTitle = (id: string) => labs.find((l) => l.id === id)?.title ?? id;

export function Page({ crumb, title, summary, children }: { crumb: string; title: string; summary?: string; children: React.ReactNode }) {
  return (
    <div className="lab iv">
      <header className="lab-head">
        <div>
          <div className="crumbs">
            <a href="#/interview">Interview prep</a>
            {crumb && ` · ${crumb}`}
          </div>
          <h2>{title}</h2>
          {summary && <p className="summary">{summary}</p>}
        </div>
      </header>
      {children}
    </div>
  );
}

export function Home({ extra }: { extra?: React.ReactNode }) {
  const qaCount = labs.reduce((s, l) => s + (l.explain?.interview?.length ?? 0), 0);
  return (
    <Page
      crumb=""
      title="🎤 System design interview prep"
      summary="Everything here is built so you can pass system design rounds at companies like Amazon, Google, Meta, Microsoft and Netflix: a way to structure your answer, the numbers to know, the concepts with live labs, a bank of real questions with full walkthroughs, timed practice and flashcards."
    >
      <div className="iv-cards">
        <a className="iv-card" href="#/interview/framework">
          <b>🧭 How to answer</b>
          <span>The 6 steps of a 45-minute interview, what to say and write at each, and how you are graded.</span>
        </a>
        <a className="iv-card" href="#/interview/estimation">
          <b>🧮 Estimation</b>
          <span>Latency numbers, capacities, availability nines and a calculator that shows its working.</span>
        </a>
        <a className="iv-card" href="#/interview/cheatsheets">
          <b>📋 Cheat sheets</b>
          <span>Data stores, queues vs streams, consistency, caching, recurring patterns, trade-offs, failures.</span>
        </a>
        <a className="iv-card" href="#/interview/companies">
          <b>🏢 Company notes</b>
          <span>What Amazon, Google, Meta, Microsoft and Netflix say about their interviews, and what candidates report.</span>
        </a>
        {extra}
      </div>
      <p className="muted small">
        {labs.length} live labs carry {qaCount} interview questions with model answers. Open any lab and press <b>🎤 Interview Q&amp;A</b>.
      </p>

      <section className="learn">
        <h3>A 4-week study path</h3>
        <div className="plan-grid">
          {STUDY_PLAN.map((w) => (
            <div key={w.week} className="ex-card">
              <h4>
                {w.week}: {w.focus}
              </h4>
              <ul>
                {w.tasks.map((t, k) => (
                  <li key={k}>{t}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="muted small">Short on time? Read “How to answer”, the estimation page and the patterns cheat sheet, then do three timed practice questions.</p>
      </section>

      <section className="learn">
        <h3>What you need to know, and where to learn it here</h3>
        <div className="concept-grid">
          {CONCEPTS.map((g) => (
            <div key={g.group} className="ex-card">
              <h4>{g.group}</h4>
              <ul className="concept-list">
                {g.items.map((c) => (
                  <li key={c.name}>
                    <b>{c.name}</b>
                    <span className="muted small"> · {c.why}</span>
                    <div className="concept-labs">
                      {c.labs.map((id) => (
                        <a key={id} className="chip" href={`#/${id}`}>
                          🧪 {labTitle(id)}
                        </a>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </Page>
  );
}

export function Framework() {
  const total = FRAMEWORK.reduce((s, f) => s + f.minutes, 0);
  return (
    <Page crumb="How to answer" title="🧭 How to answer a system design question" summary="Interviewers want to see you drive an open problem to a working design, make choices with reasons and go deep where it matters. This structure keeps you on track when you are nervous.">
      <div className="fw-bar" title={`${total} minutes in total`}>
        {FRAMEWORK.map((f) => (
          <a key={f.id} href={`#fw-${f.id}`} style={{ flexGrow: f.minutes }} className="fw-seg" onClick={(e) => (e.preventDefault(), document.getElementById(`fw-${f.id}`)?.scrollIntoView({ behavior: 'smooth' }))}>
            <b>{f.name}</b>
            <span>~{f.minutes} min</span>
          </a>
        ))}
      </div>
      {FRAMEWORK.map((f, k) => (
        <section key={f.id} id={`fw-${f.id}`} className="learn fw-step">
          <h3>
            {k + 1}. {f.name} <span className="muted small">· about {f.minutes} minutes</span>
          </h3>
          <p className="ex-what">{f.goal}</p>
          <div className="fw-grid">
            <div>
              <h4>Do</h4>
              <ul>
                {f.do.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              <h4>Avoid</h4>
              <ul className="avoid">
                {f.avoid.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Say it like this</h4>
              {f.say.map((x, i) => (
                <blockquote key={i} className="say">
                  {x}
                </blockquote>
              ))}
              <h4>Write on the board</h4>
              <ul className="write">
                {f.write.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ))}
      <section className="learn">
        <h3>What each level is expected to show</h3>
        <div className="plan-grid">
          {LEVELS.map((l) => (
            <div key={l.level} className="ex-card">
              <h4>
                {l.level} <span className="muted small">· {l.titles}</span>
              </h4>
              <ul>
                {l.bar.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="learn">
        <h3>Common mistakes</h3>
        <ul>
          {MISTAKES.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      </section>
      <section className="learn">
        <h3>How you are graded (use it to review yourself)</h3>
        <Rubric />
      </section>
    </Page>
  );
}

export function Rubric({ store }: { store?: string }) {
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    if (!store) return {};
    try {
      return JSON.parse(localStorage.getItem(store) ?? '{}');
    } catch {
      return {};
    }
  });
  const toggle = (k: string) =>
    setDone((d) => {
      const next = { ...d, [k]: !d[k] };
      if (store) localStorage.setItem(store, JSON.stringify(next));
      return next;
    });
  const total = RUBRIC.reduce((s, r) => s + r.checks.length, 0);
  const got = Object.values(done).filter(Boolean).length;
  return (
    <div className="rubric">
      <div className="plan-grid">
        {RUBRIC.map((r) => (
          <div key={r.area} className="ex-card">
            <h4>{r.area}</h4>
            {r.checks.map((c) => (
              <label key={c} className="chk rubric-chk">
                <input type="checkbox" checked={!!done[c]} onChange={() => toggle(c)} /> {c}
              </label>
            ))}
          </div>
        ))}
      </div>
      <p className="muted small">
        {got} of {total} checked. Below 8 means more practice on the unchecked areas; 11 or 12 is a strong answer.
      </p>
    </div>
  );
}

const NUM_FIELDS: { key: keyof EstimateInput; label: string; step: number }[] = [
  { key: 'dau', label: 'Daily active users', step: 1000000 },
  { key: 'writesPerUser', label: 'Items created per user per day', step: 0.1 },
  { key: 'readsPerUser', label: 'Reads per user per day', step: 1 },
  { key: 'bytesPerWrite', label: 'Bytes stored per item (row + metadata)', step: 100 },
  { key: 'blobBytes', label: 'Media bytes per item (0 if none)', step: 100000 },
  { key: 'bytesPerRead', label: 'Bytes returned per read', step: 100 },
  { key: 'years', label: 'Years to keep data', step: 1 },
  { key: 'replication', label: 'Database copies (replication)', step: 1 },
  { key: 'peak', label: 'Peak ÷ average', step: 0.5 },
  { key: 'hotFraction', label: 'Share of reads worth caching (0–1)', step: 0.05 },
  { key: 'serverRps', label: 'Requests/s per app server', step: 500 },
];

export function Estimation() {
  const [input, setInput] = useState<EstimateInput>(PRESETS[1].input);
  const [preset, setPreset] = useState(1);
  const lines = useMemo(() => estimate(input), [input]);
  const [avail, setAvail] = useState({ each: 99.9, serial: 3, copies: 1 });
  const one = 1 - Math.pow(1 - avail.each / 100, Math.max(1, avail.copies));
  const chain = Math.pow(one, Math.max(1, avail.serial)) * 100;
  const down = (1 - chain / 100) * 365 * 24 * 60;
  return (
    <Page crumb="Estimation" title="🧮 Back-of-the-envelope estimation" summary="Estimation is not about precision. You need the order of magnitude of requests per second, storage and bandwidth, and you must say what each number means for the design.">
      <section className="learn">
        <h3>Calculator</h3>
        <div className="preset-row">
          {PRESETS.map((p, k) => (
            <button
              key={p.name}
              className={preset === k ? 'on' : ''}
              onClick={() => {
                setPreset(k);
                setInput(p.input);
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        {preset >= 0 && <p className="muted small">Assumptions: {PRESETS[preset].note}</p>}
        <div className="est-grid">
          <div className="est-inputs">
            {NUM_FIELDS.map((f) => (
              <label key={f.key} className="field">
                <span>{f.label}</span>
                <input
                  type="number"
                  value={input[f.key]}
                  step={f.step}
                  min={0}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) {
                      setPreset(-1);
                      setInput((s) => ({ ...s, [f.key]: v }));
                    }
                  }}
                />
              </label>
            ))}
          </div>
          <ol className="est-out">
            {lines.map((l) => (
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
        </div>
        <p className="muted small">In the interview, say each line out loud with its meaning, round aggressively (86,400 ≈ 100,000) and move on within 3–5 minutes.</p>
      </section>

      <section className="learn">
        <h3>Availability of a chain of components</h3>
        <div className="avail-row">
          <label className="field">
            <span>Availability of each component (%)</span>
            <input type="number" step={0.01} min={0} max={100} value={avail.each} onChange={(e) => setAvail((a) => ({ ...a, each: Math.min(100, Math.max(0, Number(e.target.value))) }))} />
          </label>
          <label className="field">
            <span>Components in series (all must work)</span>
            <input type="number" min={1} value={avail.serial} onChange={(e) => setAvail((a) => ({ ...a, serial: Math.max(1, Math.round(Number(e.target.value))) }))} />
          </label>
          <label className="field">
            <span>Redundant copies of each (any one works)</span>
            <input type="number" min={1} value={avail.copies} onChange={(e) => setAvail((a) => ({ ...a, copies: Math.max(1, Math.round(Number(e.target.value))) }))} />
          </label>
          <div className="traffic-result">
            = <b>{chain.toFixed(4)}%</b> overall, about {down >= 120 ? `${(down / 60).toFixed(1)} hours` : `${Math.round(down)} minutes`} of downtime a year
          </div>
        </div>
        <p className="muted small">Series multiplies availabilities (each dependency lowers the total). Redundant copies multiply the failure chances (two 99.9% copies fail together 0.0001% of the time), assuming they fail independently.</p>
      </section>

      <section className="learn">
        <h3>Numbers to know</h3>
        <div className="num-grid">
          <div className="ex-card">
            <h4>Latency</h4>
            <table className="num-table">
              <tbody>
                {LATENCY.map(([a, b]) => (
                  <tr key={a}>
                    <td>{a}</td>
                    <td className="r">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">Memory is about 100× faster than SSD; a cross-continent round trip is about 300× a data-center round trip. Source: the “latency numbers every programmer should know” (Jeff Dean, via the System Design Primer).</p>
          </div>
          <div className="ex-card">
            <h4>Handy conversions</h4>
            <table className="num-table">
              <tbody>
                {HANDY.map(([a, b]) => (
                  <tr key={a}>
                    <td>{a}</td>
                    <td className="r">{b}</td>
                  </tr>
                ))}
                {POWERS.map(([p, n, u]) => (
                  <tr key={p}>
                    <td>
                      {p} ≈ 1 {n}
                    </td>
                    <td className="r">{u}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ex-card">
            <h4>Availability (“nines”)</h4>
            <table className="num-table">
              <thead>
                <tr>
                  <th>Availability</th>
                  <th>Downtime / year</th>
                  <th>Downtime / month</th>
                </tr>
              </thead>
              <tbody>
                {NINES.map(([a, y, m]) => (
                  <tr key={a}>
                    <td>{a}</td>
                    <td>{y}</td>
                    <td>{m}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <h4>Rough capacity of common components</h4>
        <div className="table-wrap tall">
          <table className="alt-table">
            <thead>
              <tr>
                <th>Component</th>
                <th>Order of magnitude</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {CAPACITY.map(([a, b, c]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td>{b}</td>
                  <td className="small">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">The DynamoDB and S3 figures are documented AWS limits; the others are planning figures that vary a lot with hardware and workload. In an interview, state your assumption and move on.</p>
      </section>
    </Page>
  );
}

export function CheatSheets() {
  return (
    <Page crumb="Cheat sheets" title="📋 Cheat sheets" summary="One-page summaries to review before an interview.">
      <div className="toc">
        {SHEETS.map((s) => (
          <a key={s.id} className="chip" href={`#sheet-${s.id}`} onClick={(e) => (e.preventDefault(), document.getElementById(`sheet-${s.id}`)?.scrollIntoView({ behavior: 'smooth' }))}>
            {s.title}
          </a>
        ))}
      </div>
      {SHEETS.map((s) => (
        <section key={s.id} id={`sheet-${s.id}`} className="learn">
          <h3>{s.title}</h3>
          <p className="muted small">{s.intro}</p>
          <div className="table-wrap tall">
            <table className="alt-table sheet">
              <thead>
                <tr>
                  {s.head.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </Page>
  );
}

export function Companies({ themeLinks }: { themeLinks?: (theme: string) => string | undefined }) {
  return (
    <Page
      crumb="Company notes"
      title="🏢 Company notes"
      summary="What each company publishes about its interviews, kept separate from what candidates report on public prep sites. Formats change and differ by team and level, so confirm the details with your recruiter."
    >
      {COMPANIES.map((c) => (
        <section key={c.id} id={`co-${c.id}`} className="learn">
          <h3>{c.name}</h3>
          <div className="fw-grid">
            <div>
              <h4>From the company</h4>
              <ul>
                {c.official.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              <h4>Candidates report</h4>
              <ul>
                {c.reported.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>How to stand out</h4>
              <ul>
                {c.tips.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              <h4>Question themes candidates mention</h4>
              <div className="concept-labs">
                {c.themes.map((t) => {
                  const href = themeLinks?.(t);
                  return href ? (
                    <a key={t} className="chip" href={href}>
                      {t}
                    </a>
                  ) : (
                    <span key={t} className="chip">
                      {t}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
          <p className="muted small">
            Sources:{' '}
            {c.sources.map(([t, u], i) => (
              <span key={u}>
                {i > 0 && ' · '}
                <a href={u} target="_blank" rel="noreferrer">
                  {t}
                </a>
              </span>
            ))}
          </p>
        </section>
      ))}
    </Page>
  );
}
