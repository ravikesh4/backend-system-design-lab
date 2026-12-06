import { useEffect, useMemo, useState } from 'react';
import { runInWorker } from '../exercises/runner';
import type { RunResult } from '../exercises/harness';
import { COMPANY_NOTES } from './companies';
import { ITEM, ITEMS, SECTIONS, sectionItems } from './index';
import { growth, growthHint, presetSize, traceItem, type GrowthRow, type TraceResult } from './run';
import { prepared, rng, show } from './trace';
import type { Item } from './types';
import { testsFor } from './tests';
import { Legend, ViewBox } from './views';

const LVL: Record<string, string> = { Easy: 'beginner', Medium: 'intermediate', Hard: 'advanced' };
const sectionName = (id: string) => SECTIONS.find((s) => s.id === id)?.name ?? id;

function Shell({ crumb, title, summary, children }: { crumb: string; title: string; summary?: string; children: React.ReactNode }) {
  return (
    <div className="lab iv">
      <header className="lab-head">
        <div>
          <div className="crumbs">
            <a href="#/algo">Algorithms</a>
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

/* ---------------- home ---------------- */
const CURVES: [string, (n: number) => number, string][] = [
  ['O(1)', () => 1, '#10b981'],
  ['O(log n)', (n) => Math.log2(n), '#22d3ee'],
  ['O(n)', (n) => n, '#60a5fa'],
  ['O(n log n)', (n) => n * Math.log2(n), '#a78bfa'],
  ['O(n²)', (n) => n * n, '#f59e0b'],
  ['O(2ⁿ)', (n) => 2 ** n, '#ef4444'],
];
function BigOChart() {
  const N = 32;
  const cap = 400;
  const X = (n: number) => 8 + (n / N) * 88;
  const Y = (v: number) => 56 - (Math.min(v, cap) / cap) * 52;
  return (
    <svg viewBox="0 0 100 62" className="av-plot bigo">
      <line x1={8} y1={56} x2={96} y2={56} stroke="#334155" strokeWidth={0.4} />
      <line x1={8} y1={4} x2={8} y2={56} stroke="#334155" strokeWidth={0.4} />
      <text x={90} y={61} className="av-ax">n = {N}</text>
      <text x={1} y={6} className="av-ax">{cap}</text>
      {CURVES.map(([name, f, c]) => {
        const pts: string[] = [];
        for (let n = 1; n <= N; n += 0.5) pts.push(`${X(n)},${Y(f(n))}`);
        const lx = Math.min(N, [...Array(N)].map((_, k) => k + 1).find((n) => f(n) >= cap) ?? N);
        return (
          <g key={name}>
            <polyline points={pts.join(' ')} fill="none" stroke={c} strokeWidth={0.8} />
            <text x={X(lx) > 70 ? X(lx) - 1 : X(lx) + 1} y={Math.max(7, Y(f(lx)) - 1)} className="av-ax" fill={c} textAnchor={X(lx) > 70 ? 'end' : 'start'}>
              {name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
const BIGO_TABLE: [string, string, string][] = [
  ['O(1)', 'constant', 'array index, hash map get/put (average), push/pop on a stack'],
  ['O(log n)', 'logarithmic', 'binary search, balanced tree lookup, heap push/pop'],
  ['O(n)', 'linear', 'one pass over the input, linear search, counting'],
  ['O(n log n)', 'linearithmic', 'merge sort, heap sort, sorting then scanning'],
  ['O(n²)', 'quadratic', 'all pairs, bubble/insertion sort in the worst case, 2-D DP on n × n'],
  ['O(2ⁿ)', 'exponential', 'all subsets, naive recursion with overlapping calls'],
  ['O(n!)', 'factorial', 'all permutations, brute-force travelling salesman'],
];
const DS_TABLE: [string, string, string, string, string][] = [
  ['Array', 'O(1)', 'O(n)', 'O(n)', 'O(n) insert in the middle'],
  ['Dynamic array (push at end)', 'O(1)', 'O(n)', 'O(1) amortized', 'O(n) delete in the middle'],
  ['Hash map', '—', 'O(1) avg, O(n) worst', 'O(1) avg', 'O(1) avg'],
  ['Balanced BST', 'O(log n)', 'O(log n)', 'O(log n)', 'O(log n)'],
  ['Binary heap', 'O(1) min/max', 'O(n)', 'O(log n)', 'O(log n) pop'],
  ['Linked list', 'O(n)', 'O(n)', 'O(1) at head', 'O(1) with the node'],
  ['Stack / queue', 'O(1) top', 'O(n)', 'O(1)', 'O(1)'],
  ['Trie (word length L)', '—', 'O(L)', 'O(L)', 'O(L)'],
];
export function AlgoHome() {
  return (
    <Shell crumb="" title="🧮 Algorithms and coding interviews" summary="Every algorithm and every solution here runs in your browser, step by step: watch the data structures change, follow the highlighted line of code, see the variables, and count the work. Compare best and worst case inputs, and a brute-force solution with the optimal one, on the same data.">
      <div className="tpl-grid">
        {SECTIONS.map((s) => (
          <a key={s.id} className="tpl-card q-card" href={`#/algo/s/${s.id}`}>
            <div className="tpl-title">
              {s.icon} {s.name}
            </div>
            <div className="tpl-chips">
              <span className="chip">{sectionItems(s.id).length} items</span>
            </div>
            <div className="tpl-sum">{s.blurb}</div>
            <span className="tpl-go">Open →</span>
          </a>
        ))}
        <a className="tpl-card q-card" href="#/algo/companies">
          <div className="tpl-title">📋 How companies run coding rounds</div>
          <div className="tpl-chips">
            <span className="chip">{COMPANY_NOTES.length} companies</span>
          </div>
          <div className="tpl-sum">What Google, Meta, Amazon and Microsoft publish about their coding rounds, kept apart from what candidates report, with the problems to practise for each.</div>
          <span className="tpl-go">Open →</span>
        </a>
      </div>
      <section className="learn">
        <h3>How fast does the work grow? (Big-O)</h3>
        <div className="fw-grid">
          <BigOChart />
          <div className="table-wrap open">
            <table className="alt-table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Name</th>
                  <th>Typical example</th>
                </tr>
              </thead>
              <tbody>
                {BIGO_TABLE.map((r) => (
                  <tr key={r[0]}>
                    <td>
                      <b>{r[0]}</b>
                    </td>
                    <td>{r[1]}</td>
                    <td>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="muted small">At n = 1,000: O(n log n) is about 10,000 steps, O(n²) a million, O(2ⁿ) more than the number of atoms in the universe. Each algorithm page measures the real step counts for growing n so you can see the shape yourself.</p>
        <h4>Data structure operations</h4>
        <div className="table-wrap open">
          <table className="alt-table">
            <thead>
              <tr>
                <th>Structure</th>
                <th>Access</th>
                <th>Search</th>
                <th>Insert</th>
                <th>Delete</th>
              </tr>
            </thead>
            <tbody>
              {DS_TABLE.map((r) => (
                <tr key={r[0]}>
                  {r.map((c, k) => (
                    <td key={k}>{k === 0 ? <b>{c}</b> : c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="learn">
        <h3>How to use a page</h3>
        <ol className="ex-steps">
          <li>Read the problem and the idea, then pick an approach (for problems: brute force or optimal).</li>
          <li>Press ▶ to play. The highlighted line is the one running; the panels show arrays, maps, stacks, grids, graphs or trees as they change, and the counters show the work done so far.</li>
          <li>Change the input (or pick an example, a best case, a worst case or a random input) and run again.</li>
          <li>Open "Compare" to measure the work for growing inputs: best vs worst case for algorithms, brute force vs optimal for problems.</li>
          <li>Write it yourself: your solution runs against the examples in your browser.</li>
        </ol>
      </section>
    </Shell>
  );
}

/* ---------------- section list ---------------- */
export function SectionPage({ section, q }: { section: string; q: string }) {
  const s = SECTIONS.find((x) => x.id === section) ?? SECTIONS[0];
  const query = q.trim().toLowerCase();
  const items = sectionItems(s.id).filter((x) => !query || [x.title, x.group, x.summary].some((f) => f.toLowerCase().includes(query)));
  const groups = [...new Set(items.map((x) => x.group))];
  return (
    <Shell crumb={s.name} title={`${s.icon} ${s.name}`} summary={s.blurb}>
      {s.note && <p className="muted small">{s.note}</p>}
      {s.id === 'company' && (
        <p className="small">
          <a href="#/algo/companies">📋 How each company runs its coding rounds, and what to practise →</a>
        </p>
      )}
      {groups.map((g) => (
        <section key={g} className="learn">
          <h3>{g}</h3>
          <div className="tpl-grid">
            {items
              .filter((x) => x.group === g)
              .map((x) => {
                const ap = x.approaches[x.best ?? x.approaches.length - 1];
                return (
                  <a key={x.id} className="tpl-card q-card" href={`#/algo/i/${x.id}`}>
                    <div className="tpl-title">{x.title}</div>
                    <div className="tpl-chips">
                      <span className={`chip lvl-${LVL[x.difficulty]}`}>{x.difficulty}</span>
                      <span className="chip">{x.complexity ? x.complexity.average : ap.time}</span>
                      {x.approaches.length > 1 && <span className="chip">{x.approaches.length} approaches</span>}
                    </div>
                    <div className="tpl-sum">{x.summary}</div>
                  </a>
                );
              })}
          </div>
        </section>
      ))}
      {!items.length && <div className="empty">Nothing matches “{q}”.</div>}
    </Shell>
  );
}

/* ---------------- player ---------------- */
function usePlayback(count: number) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setI((k) => (k + 1 < count ? k + 1 : k)), 750 / speed);
    return () => clearInterval(id);
  }, [playing, speed, count]);
  useEffect(() => {
    if (playing && i >= count - 1) setPlaying(false);
  }, [i, count, playing]);
  return { i: Math.min(i, Math.max(0, count - 1)), setI, playing, setPlaying, speed, setSpeed };
}

interface Preset {
  label: string;
  args: unknown[];
  out?: unknown;
}
function presetsFor(item: Item): Preset[] {
  const out: Preset[] = item.examples.map((e, k) => ({ label: `Example ${k + 1}`, args: e.args, out: e.out }));
  const n = presetSize(item);
  for (const c of item.cases ?? []) out.push({ label: `${c.label} (n = ${n})`, args: c.make(n, rng(5)) });
  if (item.gen) out.push({ label: 'Random', args: item.gen(n, rng(Date.now() % 100000)) });
  return out;
}
const fmt = (v: unknown) => {
  try {
    const s = JSON.stringify(v);
    return s === undefined ? String(v) : s;
  } catch {
    return show(v);
  }
};

function Visualizer({ item, ap }: { item: Item; ap: number }) {
  const presets = useMemo(() => presetsFor(item), [item]);
  const [preset, setPreset] = useState(0);
  const [fields, setFields] = useState<string[]>(() => presets[0].args.map(fmt));
  const [res, setRes] = useState<TraceResult | null>(null);
  const [expected, setExpected] = useState<unknown>(presets[0].out);
  const [err, setErr] = useState('');
  const pb = usePlayback(res?.frames.length ?? 0);
  const code = prepared(item.approaches[ap].src).display.split('\n');

  const run = (f = fields, exp = expected) => {
    setErr('');
    const max = item.maxInput ?? 40;
    let args: unknown[];
    try {
      args = f.map((x, k) => {
        if (x.length > 4000) throw new Error(`${item.params[k]} is too long for the visualizer`);
        const v = JSON.parse(x);
        if (Array.isArray(v) && v.length > max) throw new Error(`${item.params[k]} has ${v.length} items; the visualizer takes up to ${max}`);
        if (typeof v === 'string' && v.length > (item.maxString ?? 120)) throw new Error(`${item.params[k]} is ${v.length} characters; the visualizer takes up to ${item.maxString ?? 120}`);
        if (typeof v === 'number' && item.maxNumber !== undefined && Math.abs(v) > item.maxNumber) throw new Error(`${item.params[k]} = ${v} is too big for this approach in the visualizer; use at most ${item.maxNumber}`);
        return v;
      });
    } catch (e) {
      setErr(e instanceof Error ? (e.message.startsWith('Unexpected') || e.message.includes('JSON') ? `Not valid JSON: ${e.message}` : e.message) : String(e));
      return;
    }
    const r = traceItem(item, ap, args);
    setRes(r);
    setExpected(exp);
    pb.setI(0);
    pb.setPlaying(false);
  };
  useEffect(() => {
    run(fields, expected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ap]);

  const pick = (k: number) => {
    setPreset(k);
    const f = presets[k].args.map(fmt);
    setFields(f);
    run(f, presets[k].out);
  };
  const frame = res?.frames[pb.i];
  const outText = res ? (res.error ? `Error: ${res.error}` : fmt(res.result)) : '';
  const matches = res && !res.error && expected !== undefined ? fmt(normOut(item, res.result)) === fmt(normOut(item, expected)) : null;
  return (
    <section className="learn av-vis">
      <div className="av-inputs">
        {item.params.map((p, k) => (
          <label key={p}>
            <span>{p}</span>
            <input value={fields[k] ?? ''} spellCheck={false} onChange={(e) => setFields(fields.map((x, j) => (j === k ? e.target.value : x)))} onKeyDown={(e) => e.key === 'Enter' && run(fields, undefined)} />
          </label>
        ))}
        <select value={preset} onChange={(e) => pick(Number(e.target.value))}>
          {presets.map((p, k) => (
            <option key={k} value={k}>
              {p.label}
            </option>
          ))}
        </select>
        <button className="primary" onClick={() => run(fields, undefined)}>
          ▶ Run
        </button>
      </div>
      {err && <div className="bx-error">{err}</div>}
      {res && (
        <>
          <div className="av-main">
            <div className="av-stage">
              <div className={`av-note${frame ? '' : ' muted'}`}>
                {frame ? (
                  <>
                    <b>
                      Step {pb.i + 1}/{res.frames.length}
                    </b>{' '}
                    {frame.note}
                  </>
                ) : (
                  'No steps recorded for this input.'
                )}
              </div>
              <div className="av-views">{frame?.views.map((v, k) => <ViewBox key={`${v.title}-${k}`} v={v} />)}</div>
              {frame && <Legend views={frame.views} />}
            </div>
            <div className="av-side">
              <div className="av-code">
                {code.map((line, k) => (
                  <div key={k} className={`av-line${frame && frame.line === k + 1 ? ' on' : ''}`}>
                    <span>{k + 1}</span>
                    <code>{line || ' '}</code>
                  </div>
                ))}
              </div>
              {frame && frame.vars.length > 0 && (
                <div className="av-vars">
                  {frame.vars.map(([k, v]) => (
                    <div key={k}>
                      <span>{k}</span>
                      <code>{v}</code>
                    </div>
                  ))}
                </div>
              )}
              {frame && Object.keys(frame.ops).length > 0 && (
                <div className="av-ops">
                  {Object.entries(frame.ops).map(([k, v]) => (
                    <span key={k} className="chip">
                      {k}: {v}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="av-player">
            <button onClick={() => pb.setI(0)} title="First step">
              ⏮
            </button>
            <button onClick={() => pb.setI(Math.max(0, pb.i - 1))} title="Previous step">
              ◀
            </button>
            <button className="primary" onClick={() => (pb.i >= res.frames.length - 1 ? (pb.setI(0), pb.setPlaying(true)) : pb.setPlaying(!pb.playing))}>
              {pb.playing ? '❚❚ Pause' : '▶ Play'}
            </button>
            <button onClick={() => pb.setI(Math.min(res.frames.length - 1, pb.i + 1))} title="Next step">
              ▶|
            </button>
            <button onClick={() => pb.setI(res.frames.length - 1)} title="Last step">
              ⏭
            </button>
            <input type="range" min={0} max={Math.max(0, res.frames.length - 1)} value={pb.i} onChange={(e) => pb.setI(Number(e.target.value))} />
            {[0.5, 1, 2, 4].map((s) => (
              <button key={s} className={pb.speed === s ? 'on' : ''} onClick={() => pb.setSpeed(s)}>
                {s}×
              </button>
            ))}
          </div>
          <div className="av-result">
            <span>
              Output: <code>{outText}</code>
            </span>
            {matches !== null && <span className={matches ? 'ok-text' : 'bad-text'}>{matches ? `✔ matches the expected ${fmt(expected)}` : `✖ expected ${fmt(expected)}`}</span>}
            <span className="muted small">
              total work: {Object.entries(res.ops).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}
              {res.truncated ? ' · recording stopped after 1,500 steps (the counts are complete)' : ''}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
function normOut(item: Item, x: unknown) {
  if (!item.norm) return x;
  try {
    return (new Function(`return (${item.norm});`)() as (y: unknown) => unknown)(JSON.parse(JSON.stringify(x)));
  } catch {
    return x;
  }
}

/* ---------------- growth ---------------- */
const SERIES = ['#10b981', '#f59e0b', '#ef4444', '#60a5fa', '#a78bfa'];
function GrowthChart({ labels, rows }: { labels: string[]; rows: GrowthRow[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => r.values.filter((v): v is number => v !== null)));
  const X = (k: number) => 10 + (k / Math.max(1, rows.length - 1)) * 86;
  const Y = (v: number) => 54 - (v / max) * 50;
  return (
    <svg viewBox="0 0 100 62" className="av-plot growth">
      <line x1={10} y1={54} x2={96} y2={54} stroke="#334155" strokeWidth={0.4} />
      <line x1={10} y1={4} x2={10} y2={54} stroke="#334155" strokeWidth={0.4} />
      <text x={1} y={6} className="av-ax">{max.toLocaleString()}</text>
      {rows.map((r, k) => (
        <text key={k} x={X(k)} y={60} className="av-ax" textAnchor="middle">
          n={r.n}
        </text>
      ))}
      {labels.map((l, s) => (
        <polyline key={l} fill="none" stroke={SERIES[s % SERIES.length]} strokeWidth={0.9} points={rows.map((r, k) => (r.values[s] === null ? '' : `${X(k)},${Y(r.values[s] as number)}`)).filter(Boolean).join(' ')} />
      ))}
    </svg>
  );
}
function Growth({ item }: { item: Item }) {
  const [data, setData] = useState<ReturnType<typeof growth> | null>(null);
  const [busy, setBusy] = useState(false);
  const can = !!item.cases?.length || (!!item.gen && item.approaches.length > 1);
  if (!can) return null;
  const metric = item.metric ? `${item.metric}` : 'all counted operations';
  return (
    <section className="learn">
      <div className="bx-bar">
        <h3>{item.cases?.length ? 'Compare: best case vs worst case' : 'Compare: brute force vs optimal'}</h3>
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setTimeout(() => {
              setData(growth(item));
              setBusy(false);
            }, 20);
          }}
        >
          {busy ? 'Measuring…' : data ? 'Measure again' : '📏 Measure the work'}
        </button>
      </div>
      <p className="muted small">Runs the code (without drawing) on inputs of growing size n and counts {metric}. These are real counts from the same code shown above.</p>
      {item.cases?.length ? (
        <ul className="small">
          {item.cases.map((c) => (
            <li key={c.label}>
              <b>{c.label}:</b> {c.why}
            </li>
          ))}
        </ul>
      ) : null}
      {data && (
        <div className="fw-grid">
          <div>
            <div className="table-wrap open">
              <table className="alt-table">
                <thead>
                  <tr>
                    <th>n</th>
                    {data.labels.map((l, s) => (
                      <th key={l} style={{ color: SERIES[s % SERIES.length] }}>
                        {l}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.n}>
                      <td>{r.n}</td>
                      {r.values.map((v, s) => (
                        <td key={s}>{v === null ? '—' : v.toLocaleString()}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="small">
              {data.labels.map((l, s) => {
                const h = growthHint(data.rows, s);
                return h ? (
                  <li key={l}>
                    <b style={{ color: SERIES[s % SERIES.length] }}>{l}:</b> {h}
                  </li>
                ) : null;
              })}
            </ul>
          </div>
          <GrowthChart labels={data.labels} rows={data.rows} />
        </div>
      )}
    </section>
  );
}

/* ---------------- write it yourself ---------------- */
function TryIt({ item }: { item: Item }) {
  const key = `algo-code-${item.id}`;
  const starter = `function solve(${item.params.join(', ')}) {\n  // your code here\n}\n`;
  const [code, setCode] = useState(() => localStorage.getItem(key) ?? starter);
  const [res, setRes] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (code === starter) localStorage.removeItem(key);
    else localStorage.setItem(key, code);
  }, [code, key, starter]);
  const pass = res?.results.filter((r) => r.pass).length ?? 0;
  return (
    <details className="learn try-it">
      <summary>
        <b>✍ Write it yourself</b> <span className="muted small">your JavaScript runs against the examples in a Web Worker in your browser</span>
      </summary>
      <p className="muted small">
        Define <code>function solve({item.params.join(', ')})</code>.{item.types?.includes('tree') ? ' Tree inputs arrive as { val, left, right } nodes.' : ''}
        {item.types?.includes('list') ? ' List inputs arrive as { val, next } nodes.' : ''}
        {item.types?.includes('lists') ? ' The lists arrive as an array of { val, next } head nodes (null for an empty list).' : ''} Return the answer.
      </p>
      <textarea className="bx-code try-code" value={code} spellCheck={false} onChange={(e) => setCode(e.target.value)} />
      <div className="q-actions">
        <button
          className="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setRes(await runInWorker(code, testsFor(item), 5000));
            setBusy(false);
          }}
        >
          {busy ? 'Running…' : '▶ Run the examples'}
        </button>
        <button onClick={() => (code === starter || confirm('Replace your code with the starter?')) && (setCode(starter), setRes(null))}>↺ Reset</button>
      </div>
      {res && (
        <>
          <div className={`bx-sum ${!res.error && pass === res.results.length && pass > 0 ? 'ok' : 'bad'}`}>
            {pass} / {item.examples.length} examples pass
          </div>
          {res.error && <div className="bx-error">{res.error}</div>}
          <ul className="bx-list">
            {res.results.map((t) => (
              <li key={t.name} className={t.pass ? 'pass' : 'fail'}>
                <span className="bx-mark">{t.pass ? '✔' : '✖'}</span>
                <span>
                  {t.name}
                  {!t.pass && t.message && <span className="bx-msg">{t.message}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

/* ---------------- item page ---------------- */
export function ItemPage({ item }: { item: Item }) {
  const [ap, setAp] = useState(item.best ?? item.approaches.length - 1);
  const related = (item.related ?? []).map((id) => ITEM.get(id)).filter((x): x is Item => !!x);
  return (
    <Shell crumb={`${sectionName(item.section)} · ${item.group}`} title={item.title} summary={item.summary}>
      <div className="q-meta">
        <span className={`chip lvl-${LVL[item.difficulty]}`}>{item.difficulty}</span>
        <span className="chip">{item.group}</span>
        {item.source && (
          <a className="chip" href={item.source.url} target="_blank" rel="noreferrer">
            ↗ {item.source.name}
          </a>
        )}
      </div>
      {item.statement && (
        <section className="learn">
          <h3>Problem</h3>
          {item.statement.map((p, k) => (
            <p key={k} className="bx-task">
              {p}
            </p>
          ))}
          <div className="av-examples">
            {item.examples.map((e, k) => (
              <div key={k} className="av-example">
                <b>Example {k + 1}</b>
                <code>
                  Input: {item.params.map((p, j) => `${p} = ${fmt(e.args[j])}`).join(', ')}
                </code>
                <code>Output: {fmt(e.out)}</code>
                {e.explain && <span className="muted small">{e.explain}</span>}
              </div>
            ))}
          </div>
          {item.source && (
            <p className="muted small">
              Statement written in our own words. Original problem: <a href={item.source.url} target="_blank" rel="noreferrer">{item.source.name}</a>.
            </p>
          )}
        </section>
      )}
      <section className="learn">
        <h3>{item.statement ? 'How to solve it' : 'How it works'}</h3>
        <ol className="ex-steps">
          {item.idea.map((x, k) => (
            <li key={k}>{x}</li>
          ))}
        </ol>
      </section>
      <section className="learn">
        <h3>{item.approaches.length > 1 ? 'Approaches' : 'Complexity'}</h3>
        <div className="table-wrap open">
          <table className="alt-table">
            <thead>
              <tr>
                {item.approaches.length > 1 && <th>Approach</th>}
                {item.complexity ? (
                  <>
                    <th>Best</th>
                    <th>Average</th>
                    <th>Worst</th>
                    <th>Extra space</th>
                    {item.complexity.stable !== undefined && <th>Stable</th>}
                  </>
                ) : (
                  <>
                    <th>Time</th>
                    <th>Space</th>
                    <th>Idea</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {item.complexity ? (
                <tr>
                  {item.approaches.length > 1 && <td>{item.approaches[ap].name}</td>}
                  <td>{item.complexity.best}</td>
                  <td>{item.complexity.average}</td>
                  <td>{item.complexity.worst}</td>
                  <td>{item.complexity.space}</td>
                  {item.complexity.stable !== undefined && <td>{item.complexity.stable ? 'yes' : 'no'}</td>}
                </tr>
              ) : (
                item.approaches.map((a, k) => (
                  <tr key={a.name} className={k === ap ? 'av-row-on' : ''}>
                    {item.approaches.length > 1 && (
                      <td>
                        <button className={`link-btn${k === ap ? ' on' : ''}`} onClick={() => setAp(k)}>
                          {a.name}
                          {k === (item.best ?? item.approaches.length - 1) ? ' ★' : ''}
                        </button>
                      </td>
                    )}
                    <td>
                      <b>{a.time}</b>
                    </td>
                    <td>{a.space}</td>
                    <td>{a.idea}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {item.approaches.length > 1 && (
          <div className="preset-row av-tabs">
            {item.approaches.map((a, k) => (
              <button key={a.name} className={k === ap ? 'on' : ''} onClick={() => setAp(k)}>
                {a.name}
              </button>
            ))}
          </div>
        )}
      </section>
      <Visualizer key={`${item.id}-${ap}`} item={item} ap={ap} />
      <Growth item={item} />
      {(item.notes?.length || item.edge?.length || item.realWorld?.length) && (
        <div className="fw-grid">
          {item.notes?.length ? (
            <section className="learn">
              <h3>Why it works, and the interview follow-ups</h3>
              <ul>
                {item.notes.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {item.edge?.length || item.realWorld?.length ? (
            <section className="learn">
              {item.edge?.length ? (
                <>
                  <h3>Edge cases</h3>
                  <ul>
                    {item.edge.map((x, k) => (
                      <li key={k}>{x}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {item.realWorld?.length ? (
                <>
                  <h3>Where it is used</h3>
                  <ul>
                    {item.realWorld.map((x, k) => (
                      <li key={k}>{x}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
      {related.length > 0 && (
        <section className="learn">
          <h3>Related</h3>
          <div className="concept-labs">
            {related.map((r) => (
              <a key={r.id} className="chip" href={`#/algo/i/${r.id}`}>
                {r.title}
              </a>
            ))}
          </div>
        </section>
      )}
      <TryIt item={item} />
    </Shell>
  );
}

/* ---------------- companies ---------------- */
export function CompaniesPage() {
  return (
    <Shell crumb="How companies run coding rounds" title="📋 How companies run coding rounds" summary="What companies publish about their coding rounds, kept apart from what candidates report. Companies do not publish their question lists; the problems linked below are the patterns these rounds are known for, solved and visualized here.">
      {COMPANY_NOTES.map((c) => (
        <section key={c.id} className="learn">
          <h3>{c.name}</h3>
          <div className="fw-grid">
            <div>
              <h4>What the company says</h4>
              <ul>
                {c.official.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
              <h4>What candidates report</h4>
              <ul>
                {c.reported.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Practise these</h4>
              <div className="concept-labs">
                {c.practice
                  .map((id) => ITEM.get(id))
                  .filter((x): x is Item => !!x)
                  .map((x) => (
                    <a key={x.id} className="chip" href={`#/algo/i/${x.id}`}>
                      {x.title}
                    </a>
                  ))}
              </div>
              <h4>Sources</h4>
              <ul className="small">
                {c.sources.map(([name, url]) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer">
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ))}
      <p className="muted small">Content from these sources was rephrased for compliance with licensing restrictions.</p>
    </Shell>
  );
}

/* ---------------- routing and nav ---------------- */
export function AlgoView({ sub, q }: { sub: string; q: string }) {
  const [page, arg] = sub.split('/');
  if (page === 'i') {
    const item = ITEM.get(arg ?? '');
    if (item) return <ItemPage key={item.id} item={item} />;
  }
  if (page === 's') return <SectionPage key={arg} section={arg ?? ''} q={q} />;
  if (page === 'companies') return <CompaniesPage />;
  return <AlgoHome />;
}

export function AlgoNav({ sub, q }: { sub: string; q: string }) {
  const [page, arg] = sub.split('/');
  const query = q.trim().toLowerCase();
  const current = page === 'i' ? ITEM.get(arg ?? '')?.section : page === 's' ? arg : undefined;
  const shown = ITEMS.filter((x) => (query ? [x.title, x.group, x.summary].some((f) => f.toLowerCase().includes(query)) : x.section === current));
  const groups = [...new Set(shown.map((x) => `${x.section}|${x.group}`))];
  return (
    <>
      <div className="navgroup">
        <div className="navcat">Algorithms and coding</div>
        <a href="#/algo" className={!page ? 'on' : ''}>
          🏠 Start here · Big-O
        </a>
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#/algo/s/${s.id}`} className={page === 's' && arg === s.id ? 'on' : ''}>
            {s.icon} {s.name} <span className="muted small">{sectionItems(s.id).length}</span>
          </a>
        ))}
        <a href="#/algo/companies" className={page === 'companies' ? 'on' : ''}>
          📋 How companies run coding rounds
        </a>
      </div>
      {groups.map((g) => {
        const [sec, grp] = g.split('|');
        return (
          <div key={g} className="navgroup">
            <div className="navcat">{query ? `${sectionName(sec)} · ${grp}` : grp}</div>
            {shown
              .filter((x) => x.section === sec && x.group === grp)
              .map((x) => (
                <a key={x.id} href={`#/algo/i/${x.id}`} className={page === 'i' && arg === x.id ? 'on' : ''}>
                  {x.title}
                  <span className={`navlvl lvl-${LVL[x.difficulty]}`}> {x.difficulty[0]}</span>
                </a>
              ))}
          </div>
        );
      })}
      {query && !shown.length && <div className="empty">Nothing matches “{q}”.</div>}
    </>
  );
}
