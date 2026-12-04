import { useMemo, useState } from 'react';
import { INCIDENTS, POSTMORTEMS, type Incident } from '../incidents/data';
import { Chart } from '../studio/TimeView';
import { QAList } from '../ui/QA';
import { Page } from './Hub';
import { labRef } from './QuestionPages';

const KEY = 'iv-incidents';
type Solved = Record<string, { solved: boolean; tries: number }>;
const loadSolved = (): Solved => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};

const clock = (start: string, t: number) => {
  const [h, m] = start.split(':').map(Number);
  const total = (h * 60 + m + t) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
/** Stable pseudo-random order, so the right answer is not always in the same place. */
const hash = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
};
export const optionOrder = (x: Incident) => x.options.map((_, k) => k).sort((a, b) => hash(`${x.id}#${a}`) - hash(`${x.id}#${b}`));
const COLORS = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24'];
const unitFmt = (unit: string) => (v: number) => (unit === '%' ? `${v.toFixed(v < 10 ? 1 : 0)}%` : unit === 'ms' ? `${Math.round(v)} ms` : v >= 1000 ? `${(v / 1000).toFixed(1)}k${unit}` : `${Math.round(v * 10) / 10}${unit}`);

export function IncidentList() {
  const solved = loadSolved();
  return (
    <Page crumb="Incidents" title="🚨 Incident drills" summary="Senior engineers are judged by how they debug under pressure. Each drill gives you the page you were woken up by, the dashboards, logs and traces. Find the root cause before reading the answer, then learn how to mitigate it now and prevent it next time.">
      <div className="q-actions">
        <a className="btn" href="#/interview/postmortems">
          📚 Real postmortems from AWS, GitHub, Cloudflare, Meta, CrowdStrike, Roblox
        </a>
      </div>
      <div className="tpl-grid">
        {INCIDENTS.map((x) => (
          <a key={x.id} className="tpl-card q-card" href={`#/interview/incident/${x.id}`}>
            <div className="tpl-title">
              {x.icon} {x.title}
            </div>
            <div className="tpl-chips">
              <span className={`chip lvl-${x.level.toLowerCase()}`}>{x.level}</span>
              {solved[x.id]?.solved && <span className="chip">✔ solved</span>}
            </div>
            <div className="tpl-sum alert-line">{x.alert}</div>
            <span className="tpl-go">Start the drill →</span>
          </a>
        ))}
      </div>
      <section className="learn">
        <h3>How to debug an incident</h3>
        <ol className="ex-steps">
          <li>Stabilize first: if a deploy or config change lines up with the start, roll it back before you understand everything.</li>
          <li>Find the time it started and ask what changed then: deploys, config, traffic, maintenance, a dependency.</li>
          <li>Follow the request: which endpoints fail, which dependency is slow, where in the trace the time goes.</li>
          <li>Separate symptoms from causes: retries, timeouts and high CPU are often effects of something upstream.</li>
          <li>Confirm with evidence (a log line, a metric that matches the timing), then fix and verify the metric recovers.</li>
          <li>Afterwards, write a blameless postmortem: timeline, impact, root cause, what went well, actions with owners.</li>
        </ol>
      </section>
    </Page>
  );
}

export function IncidentPage({ x }: { x: Incident }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [level, setLevel] = useState<'all' | 'WARN' | 'ERROR'>('all');
  const [text, setText] = useState('');
  const [hints, setHints] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [state, setState] = useState(() => loadSolved()[x.id] ?? { solved: false, tries: 0 });
  const answered = pick !== null && !!x.options[pick].correct;
  const reveal = answered || state.solved;
  const logs = useMemo(
    () =>
      [...x.logs]
        .sort((a, b) => a.t - b.t)
        .filter((l) => (level === 'all' || l.level === level || (level === 'WARN' && l.level === 'ERROR')) && (!text || `${l.service} ${l.msg}`.toLowerCase().includes(text.toLowerCase())) && (cursor === null || Math.abs(l.t - cursor) <= 3)),
    [x, level, text, cursor],
  );
  const choose = (k: number) => {
    setPick(k);
    const next = { solved: state.solved || !!x.options[k].correct, tries: state.tries + 1 };
    setState(next);
    const all = loadSolved();
    all[x.id] = next;
    localStorage.setItem(KEY, JSON.stringify(all));
  };
  const order = useMemo(() => optionOrder(x), [x]);
  const refs = x.labs.map(labRef).filter((r): r is { href: string; title: string } => !!r);
  return (
    <Page crumb="Incidents" title={`${x.icon} ${x.title}`}>
      <div className="alert-banner">🚨 {x.alert}</div>
      <p className="summary">
        <b>System:</b> {x.system}
      </p>
      <section className="learn">
        <h3>Dashboards {cursor !== null && <span className="muted small">· showing logs around {clock(x.start, cursor)} (click a chart again elsewhere, or <button className="link-btn" onClick={() => setCursor(null)}>show all</button>)</span>}</h3>
        <div className="tv-charts">
          {x.panels.map((p, k) => (
            <Chart key={k} title={p.map((m) => m.name).join(' · ')} minutes={p[0].values.length} faults={[]} cursor={cursor ?? p[0].values.length - 1} onPick={setCursor} fmt={unitFmt(p[0].unit)} max={Math.max(...p.map((m) => m.alarm ?? 0))} alarms={p.flatMap((m) => (m.alarm === undefined ? [] : [m.alarm]))} series={p.map((m, i) => ({ name: m.name, color: COLORS[i % COLORS.length], values: m.values }))} />
          ))}
        </div>
        <p className="muted small">The x axis is minutes since {x.start}. Dashed red lines are alarm thresholds. Click a chart to see the logs from those minutes.</p>
      </section>
      <section className="learn">
        <h3>Logs</h3>
        <div className="log-tools">
          <div className="preset-row">
            {(['all', 'WARN', 'ERROR'] as const).map((l) => (
              <button key={l} className={level === l ? 'on' : ''} onClick={() => setLevel(l)}>
                {l === 'all' ? 'All' : l === 'WARN' ? 'Warnings and errors' : 'Errors'}
              </button>
            ))}
          </div>
          <input placeholder="Filter logs: pool, timeout, gc…" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="logbox">
          {logs.length ? (
            logs.map((l, k) => (
              <div key={k} className={`logline lv-${l.level.toLowerCase()}`}>
                <span className="lt">{clock(x.start, l.t)}</span>
                <span className="ll">{l.level}</span>
                <span className="ls">{l.service}</span>
                <span className="lm">{l.msg}</span>
              </div>
            ))
          ) : (
            <div className="empty">No log lines match.</div>
          )}
        </div>
      </section>
      {x.traces.length > 0 && (
        <section className="learn">
          <h3>Traces</h3>
          {x.traces.map((tr) => {
            const total = Math.max(...tr.spans.map((s) => s.start + s.dur));
            return (
              <div key={tr.name} className="trace">
                <div className="trace-name">{tr.name}</div>
                {tr.spans.map((s, k) => (
                  <div key={k} className="span-row">
                    <span className="span-label">
                      {s.service} · {s.op}
                    </span>
                    <span className="span-track">
                      <span className={`span-bar${s.error ? ' err' : ''}`} style={{ left: `${(s.start / total) * 100}%`, width: `${Math.max(0.6, (s.dur / total) * 100)}%` }} />
                    </span>
                    <span className="span-dur">{s.dur >= 1000 ? `${(s.dur / 1000).toFixed(s.dur >= 10000 ? 0 : 1)} s` : `${s.dur} ms`}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </section>
      )}
      <section className="learn">
        <h3>What is the root cause?</h3>
        <ol className="diag">
          {order.map((k) => {
            const o = x.options[k];
            return (
            <li key={k}>
              <button className={`diag-opt${pick === k ? (o.correct ? ' right' : ' wrong') : ''}${reveal && o.correct ? ' right' : ''}`} onClick={() => choose(k)}>
                {o.text}
              </button>
              {(pick === k || reveal) && <div className={`diag-why${o.correct ? ' right' : ''}`}>{o.why}</div>}
            </li>
            );
          })}
        </ol>
        {!reveal && (
          <div className="q-actions">
            {hints < x.hints.length && <button onClick={() => setHints((h) => h + 1)}>💡 Show a hint ({hints}/{x.hints.length})</button>}
            {state.tries >= 2 && <button onClick={() => setState({ ...state, solved: true })}>Show the answer</button>}
          </div>
        )}
        {hints > 0 && !reveal && (
          <ul className="hints">
            {x.hints.slice(0, hints).map((h, k) => (
              <li key={k}>💡 {h}</li>
            ))}
          </ul>
        )}
      </section>
      {reveal && (
        <section className="learn">
          <h3>✔ Root cause</h3>
          <p className="ex-what">{x.rootCause}</p>
          <div className="fw-grid">
            <div>
              <h4>Mitigate now</h4>
              <ul>
                {x.mitigate.map((m, k) => (
                  <li key={k}>{m}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Prevent next time</h4>
              <ul>
                {x.prevent.map((m, k) => (
                  <li key={k}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
          {refs.length > 0 && (
            <>
              <h4>Learn the concepts</h4>
              <div className="concept-labs">
                {refs.map((r) => (
                  <a key={r.href} className="chip" href={r.href}>
                    {r.title}
                  </a>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </Page>
  );
}

export function Postmortems() {
  return (
    <Page crumb="Postmortems" title="📚 Real postmortems" summary="What happened in some of the best-documented outages, written from each company's own public report. Read them for the patterns: most big outages start with a routine change, spread through a dependency nobody expected, and take longer to recover from than to cause.">
      <section className="learn">
        <h3>Patterns across these outages</h3>
        <ul>
          <li>The trigger is usually ordinary: a command, a config or rule push, a content update, routine maintenance.</li>
          <li>Changes that go everywhere at once turn a bug into a global outage. Stage them.</li>
          <li>Safety checks fail too (an audit tool bug, a validator bug, a stale "is this newer?" check).</li>
          <li>Hidden dependencies make it worse: status pages, internal tools, DNS and coordination services that everything relies on.</li>
          <li>Recovery is slower than expected: cold restarts, restores from backup, backlogs that cause congestive collapse, and the surge when everyone comes back.</li>
        </ul>
      </section>
      {POSTMORTEMS.map((p) => (
        <section key={p.id} id={p.id} className="learn">
          <h3>
            {p.company}: {p.title}
          </h3>
          <div className="q-meta">
            <span className="chip">{p.date}</span>
            <span className="chip">{p.duration}</span>
          </div>
          <p className="ex-what">{p.summary}</p>
          <div className="fw-grid">
            <div>
              <h4>Trigger</h4>
              <p className="small-p">{p.trigger}</p>
              <h4>Why it spread</h4>
              <p className="small-p">{p.spread}</p>
              <h4>Recovery</h4>
              <p className="small-p">{p.recovery}</p>
            </div>
            <div>
              <h4>Lessons</h4>
              <ul>
                {p.lessons.map((l, k) => (
                  <li key={k}>{l}</li>
                ))}
              </ul>
              <div className="concept-labs">
                {p.labs
                  .map(labRef)
                  .filter((r): r is { href: string; title: string } => !!r)
                  .map((r) => (
                    <a key={r.href} className="chip" href={r.href}>
                      {r.title}
                    </a>
                  ))}
              </div>
            </div>
          </div>
          <QAList items={p.questions} title="🎤 Discuss it in an interview" />
          <p className="muted small">
            Source:{' '}
            <a href={p.source[1]} target="_blank" rel="noreferrer">
              {p.source[0]}
            </a>
          </p>
        </section>
      ))}
    </Page>
  );
}
