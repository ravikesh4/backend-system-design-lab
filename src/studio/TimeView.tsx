import { useEffect, useMemo, useState } from 'react';
import { Diagram } from '../ui/Diagram';
import { blockOf, optionOf } from './blocks';
import { nodeLabel, type Design } from './sim';
import { FAULTS, launchDelay, minuteAsSim, presets, runTimeline, TIMEOUT_MS, type Fault, type FaultType, type RetryPolicy, type RunConfig, type Shape } from './timeline';
import { fmtN, snapshotOf } from './trace';

const SHAPES: [Shape, string][] = [
  ['steady', 'Steady busy hour'],
  ['ramp', 'Morning ramp (30% → 100%)'],
  ['spike', 'Spike at minutes 10–20'],
];
const RETRIES: [RetryPolicy, string][] = [
  ['backoff', 'Backoff + jitter + retry budget'],
  ['immediate', 'Retry 3× immediately'],
  ['none', 'No retries'],
];

interface Series {
  name: string;
  color: string;
  values: number[];
}

export function Chart({ title, series, fmt, faults, cursor, onPick, minutes, max, alarms = [] }: { title: string; series: Series[]; fmt: (v: number) => string; faults: Fault[]; cursor: number; onPick: (t: number) => void; minutes: number; max?: number; alarms?: number[] }) {
  const W = 600;
  const H = 130;
  const top = Math.max(max ?? 0, ...series.flatMap((s) => s.values), 1e-9) * 1.1;
  const x = (t: number) => 34 + (t / Math.max(1, minutes - 1)) * (W - 44);
  const y = (v: number) => H - 18 - (Math.min(v, top) / top) * (H - 30);
  return (
    <div className="tchart">
      <div className="tchart-head">
        <b>{title}</b>
        {series.map((s) => (
          <span key={s.name} className="tchart-key">
            <i style={{ background: s.color }} /> {s.name}: {fmt(s.values[cursor] ?? 0)}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="tchart-svg"
        onClick={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          onPick(Math.max(0, Math.min(minutes - 1, Math.round(((px - 34) / (W - 44)) * (minutes - 1)))));
        }}
      >
        {faults.map((f) => (
          <rect key={f.id} x={x(f.start)} y={8} width={Math.max(2, x(Math.min(minutes - 1, f.start + f.duration)) - x(f.start))} height={H - 26} className="tchart-fault" />
        ))}
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={34} x2={W - 10} y1={y(top * k)} y2={y(top * k)} className="tchart-grid" />
            <text x={30} y={y(top * k) + 4} className="tchart-axis" textAnchor="end">
              {fmt(top * k)}
            </text>
          </g>
        ))}
        {alarms.map((a) => (
          <line key={`alarm-${a}`} x1={34} x2={W - 10} y1={y(a)} y2={y(a)} className="tchart-alarm" />
        ))}
        {series.map((s) => (
          <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={2} points={s.values.map((v, t) => `${x(t)},${y(v)}`).join(' ')} />
        ))}
        <line x1={x(cursor)} x2={x(cursor)} y1={6} y2={H - 16} className="tchart-cursor" />
        {[0, Math.floor(minutes / 2), minutes - 1].map((t) => (
          <text key={t} x={x(t)} y={H - 4} className="tchart-axis" textAnchor="middle">
            {t}m
          </text>
        ))}
      </svg>
    </div>
  );
}

let faultSeq = 0;

export function TimeView({ design }: { design: Design }) {
  const ps = useMemo(() => presets(design), [design]);
  const [cfg, setCfg] = useState<RunConfig>(() => ({ minutes: 30, ...ps[0].cfg }));
  const [preset, setPreset] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const r = useMemo(() => runTimeline(design, cfg), [design, cfg]);
  const m = r.minutes[Math.min(cursor, r.minutes.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setCursor((c) => (c >= cfg.minutes - 1 ? (setPlaying(false), c) : c + 1)), 450);
    return () => clearInterval(id);
  }, [playing, cfg.minutes]);

  const snap = useMemo(() => {
    const s = snapshotOf(design, minuteAsSim(design, m));
    for (const n of design.nodes) {
      const x = m.nodes[n.id];
      if (!x || !s.nodes[n.id]) continue;
      if (x.down) s.nodes[n.id] = { badge: 'DOWN', tone: 'err', down: true };
      else if (x.pending > 0) s.nodes[n.id] = { ...s.nodes[n.id], badge: `${s.nodes[n.id].badge} · +${x.pending} starting` };
      else if (x.backlog > 1) s.nodes[n.id] = { ...s.nodes[n.id], badge: `${fmtN(x.backlog)} queued`, tone: 'warn' };
    }
    return s;
  }, [design, m]);

  const set = (patch: Partial<RunConfig>) => {
    setPreset(-1);
    setCfg((c) => ({ ...c, ...patch }));
  };
  const setFault = (id: string, patch: Partial<Fault>) => set({ faults: cfg.faults.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const targetsFor = (type: FaultType) => design.nodes.filter((n) => FAULTS[type].target?.(n.type));
  const auto = design.nodes.filter((n) => n.autoscale && !optionOf(n.type, n.option).serverless && blockOf(n.type).role !== 'source');
  const queued = design.nodes.filter((n) => r.minutes.some((x) => (x.nodes[n.id]?.backlog ?? 0) > 0));
  const colors = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c'];
  const s = r.summary;

  return (
    <div className="timeview">
      <div className="tv-controls">
        <div className="preset-row">
          {ps.map((p, k) => (
            <button
              key={p.name}
              className={preset === k ? 'on' : ''}
              onClick={() => {
                setPreset(k);
                setCfg({ minutes: cfg.minutes, ...p.cfg, faults: p.cfg.faults.map((f) => ({ ...f })) });
                setCursor(0);
                setPlaying(true);
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="tv-row">
          <label className="field">
            <span>Traffic</span>
            <select value={cfg.shape} onChange={(e) => set({ shape: e.target.value as Shape })}>
              {SHAPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>When a request fails, clients…</span>
            <select value={cfg.retry} onChange={(e) => set({ retry: e.target.value as RetryPolicy })}>
              {RETRIES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Length</span>
            <select value={cfg.minutes} onChange={(e) => (set({ minutes: Number(e.target.value) }), setCursor(0))}>
              <option value={30}>30 minutes</option>
              <option value={60}>60 minutes</option>
            </select>
          </label>
        </div>
        <div className="tv-faults">
          {cfg.faults.map((f) => {
            const targets = targetsFor(f.type);
            return (
              <div key={f.id} className="tv-fault">
                <select value={f.type} onChange={(e) => setFault(f.id, { type: e.target.value as FaultType, node: targetsFor(e.target.value as FaultType)[0]?.id })}>
                  {(Object.keys(FAULTS) as FaultType[]).map((t) => (
                    <option key={t} value={t}>
                      {FAULTS[t].icon} {FAULTS[t].name}
                    </option>
                  ))}
                </select>
                {FAULTS[f.type].target && (
                  <select value={f.node ?? ''} onChange={(e) => setFault(f.id, { node: e.target.value })}>
                    {targets.length ? (
                      targets.map((n) => (
                        <option key={n.id} value={n.id}>
                          {nodeLabel(n)}
                        </option>
                      ))
                    ) : (
                      <option value="">no matching block</option>
                    )}
                  </select>
                )}
                <label>
                  from minute <input type="number" min={0} max={cfg.minutes - 1} value={f.start} onChange={(e) => setFault(f.id, { start: Math.max(0, Math.min(cfg.minutes - 1, Math.round(Number(e.target.value) || 0))) })} />
                </label>
                <label>
                  for <input type="number" min={1} max={cfg.minutes} value={f.duration} onChange={(e) => setFault(f.id, { duration: Math.max(1, Math.round(Number(e.target.value) || 1)) })} /> min
                </label>
                <button className="link-btn" onClick={() => set({ faults: cfg.faults.filter((x) => x.id !== f.id) })}>
                  ✕ remove
                </button>
                <div className="muted small tv-help">{FAULTS[f.type].help}</div>
              </div>
            );
          })}
          <button onClick={() => set({ faults: [...cfg.faults, { id: `f${++faultSeq}`, type: 'zone', start: 5, duration: 10 }] })}>＋ Add a fault</button>
        </div>
      </div>

      <div className="stage studio-stage">
        <div className="stage-main">
          <div className="diagram-card">
            <Diagram snap={snap} step={null} p={1} />
          </div>
          <div className="tv-scrub">
            <button className="primary" onClick={() => (cursor >= cfg.minutes - 1 && setCursor(0), setPlaying((v) => !v))}>
              {playing ? '❚❚ Pause' : '▶ Play'}
            </button>
            <input type="range" min={0} max={cfg.minutes - 1} value={cursor} onChange={(e) => (setPlaying(false), setCursor(Number(e.target.value)))} />
            <span className="tv-min">minute {cursor}</span>
            <span className={`tv-now${m.errorRate > 0.01 ? ' bad' : ''}`}>
              {fmtN(m.offered)} req/s{m.retries > 1 ? ` (${fmtN(m.retries)} retries)` : ''} · {(m.errorRate * 100).toFixed(1)}% failing · p50 {Math.round(m.p50)} ms · p99 {Math.round(m.p99)} ms{m.wait > 1 ? ` · ${Math.round(m.wait)} s in line` : ''}
            </span>
          </div>
          <div className="tv-charts">
            <Chart title="Traffic (req/s)" minutes={cfg.minutes} faults={cfg.faults} cursor={cursor} onPick={setCursor} fmt={fmtN} series={[{ name: 'offered', color: '#60a5fa', values: r.minutes.map((x) => x.offered) }, { name: 'succeeded', color: '#34d399', values: r.minutes.map((x) => x.served) }]} />
            <Chart title="Failed requests (%)" minutes={cfg.minutes} faults={cfg.faults} cursor={cursor} onPick={setCursor} fmt={(v) => `${v.toFixed(v < 10 ? 1 : 0)}%`} max={5} series={[{ name: 'failing', color: '#f87171', values: r.minutes.map((x) => x.errorRate * 100) }]} />
            <Chart title="Latency (ms)" minutes={cfg.minutes} faults={cfg.faults} cursor={cursor} onPick={setCursor} fmt={(v) => `${Math.round(v)}`} series={[{ name: 'p50', color: '#a78bfa', values: r.minutes.map((x) => x.p50) }, { name: 'p99 (estimate)', color: '#fb923c', values: r.minutes.map((x) => x.p99) }]} />
            {auto.length > 0 && <Chart title="Units running (autoscaled)" minutes={cfg.minutes} faults={cfg.faults} cursor={cursor} onPick={setCursor} fmt={(v) => `${Math.round(v)}`} series={auto.slice(0, 5).map((n, k) => ({ name: nodeLabel(n), color: colors[k % colors.length], values: r.minutes.map((x) => x.nodes[n.id]?.units ?? 0) }))} />}
            {queued.length > 0 && <Chart title="Work waiting in queues" minutes={cfg.minutes} faults={cfg.faults} cursor={cursor} onPick={setCursor} fmt={fmtN} series={queued.slice(0, 4).map((n, k) => ({ name: nodeLabel(n), color: colors[(k + 2) % colors.length], values: r.minutes.map((x) => (x.nodes[n.id]?.backlog ?? 0) * 60) }))} />}
            <Chart title="Cost ($ per hour)" minutes={cfg.minutes} faults={cfg.faults} cursor={cursor} onPick={setCursor} fmt={(v) => `$${fmtN(v)}`} series={[{ name: 'cost', color: '#fbbf24', values: r.minutes.map((x) => x.costPerHour) }]} />
          </div>
        </div>
        <aside className="side studio-side">
          <section className="panel">
            <h4>Result</h4>
            <div className={`verdict ${s.badMinutes ? (s.worstError > 0.2 ? 'bad' : 'warn') : 'good'}`}>
              {s.badMinutes ? `Users had a bad experience for ${s.badMinutes} of ${cfg.minutes} minutes${s.firstBad !== null ? `, starting at minute ${s.firstBad}` : ''}${s.recoveredAt !== null ? `, recovered by minute ${s.recoveredAt}` : ', not recovered by the end'}.` : 'Users did not notice: errors stayed under 1% and p99 within twice its normal value.'}
            </div>
            <div className="stats">
              <div className={`stat${s.worstError > 0.01 ? ' s-err' : ''}`}>
                <div className="stat-v">{(s.worstError * 100).toFixed(1)}%</div>
                <div className="stat-l">worst failure rate</div>
              </div>
              <div className={`stat${s.worstP99 > 2000 ? ' s-warn' : ''}`}>
                <div className="stat-v">{fmtN(s.worstP99)} ms</div>
                <div className="stat-l">worst p99</div>
              </div>
              <div className="stat">
                <div className="stat-v">{fmtN(s.maxBacklog * 60)}</div>
                <div className="stat-l">most work queued</div>
              </div>
              <div className="stat">
                <div className="stat-v">${fmtN(s.cost)}</div>
                <div className="stat-l">cost of these {cfg.minutes} min</div>
              </div>
            </div>
          </section>
          <section className="panel">
            <h4>What happened</h4>
            {r.events.length ? (
              <ol className="tv-events">
                {r.events.map((e, k) => (
                  <li key={k} className={`ev-${e.tone}`} onClick={() => (setPlaying(false), setCursor(e.t))}>
                    <span className="tv-t">{e.t}m</span> {e.text}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty">Nothing notable. Add a fault or a spike.</div>
            )}
          </section>
          <section className="panel">
            <h4>How this model works</h4>
            <ul className="tv-notes">
              <li>Every minute, traffic flows through the design as in Build mode, with the faults applied.</li>
              <li>Autoscaling decides every minute but new capacity starts later: {auto.length ? auto.map((n) => `${nodeLabel(n)} ${launchDelay(optionOf(n.type, n.option).id)} min`).join(', ') : 'no autoscaled blocks here'}.</li>
              <li>Work behind a queue waits instead of failing; it drains when consumers catch up.</li>
              <li>Calls to a block that is down wait for a {TIMEOUT_MS / 1000} s timeout. Servers waiting on slow calls serve fewer requests per second (Little's law).</li>
              <li>Lambda pays about 600 ms on cold starts when traffic jumps. Caches warm up over a few minutes after a flush.</li>
              <li>Failed requests come back as retries in the next minute, depending on the retry policy.</li>
              <li>It is a teaching model: real systems also have connection limits, regional dependencies and human response time.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
