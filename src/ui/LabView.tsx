import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { clock, LabRuntime } from '../engine/runtime';
import type { Action, Field, Input, Lab, Snapshot, Trace } from '../engine/types';
import { clockTime } from '../engine/sim/util';
import { ActionCard, Caption, PlayerBar, Settings, Timeline } from './Controls';
import { Diagram, TONE } from './Diagram';
import { Explanation, NodeInfo } from './Explain';
import { Panels } from './Panels';
import { applyAt, snapshotAt, usePlayer } from './usePlayer';
import { labs } from '../labs';
import { LAB_LEVEL, LAB_PREREQS, levelClass } from '../progress/levels';
import { loadProgress, markLabTried } from '../progress/store';

const runtimes = new Map<string, LabRuntime>();
function runtimeFor(lab: Lab): LabRuntime {
  let rt = runtimes.get(lab.id);
  if (!rt) {
    rt = new LabRuntime(lab);
    runtimes.set(lab.id, rt);
  }
  return rt;
}

/** Level chip and the labs worth doing first, with a tick for ones already run. */
function LevelLine({ id }: { id: string }) {
  const level = LAB_LEVEL[id];
  const tried = loadProgress().labs;
  const pre = (LAB_PREREQS[id] ?? []).map((p) => labs.find((l) => l.id === p)).filter((l): l is (typeof labs)[number] => !!l);
  return (
    <div className="topics">
      <span className={`chip ${levelClass(level)}`}>{level}</span>
      {pre.length > 0 && <span className="muted">Do first:</span>}
      {pre.map((l) => (
        <a key={l.id} className="chip" href={`#/${l.id}`}>
          {tried.has(l.id) ? '✔ ' : ''}
          {l.title}
        </a>
      ))}
      <a className="muted small pg-link" href="#/interview/progress">
        📈 your path
      </a>
    </div>
  );
}

export function LabView({ lab, headerExtra, info }: { lab: Lab; headerExtra?: ReactNode; info?: ReactNode }) {
  const rt = useMemo(() => runtimeFor(lab), [lab]);
  const [ready, setReady] = useState(rt.ready);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [live, setLive] = useState<Snapshot | null>(rt.ready ? rt.snapshot() : null);
  const [now, setNow] = useState(clock.now());
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [, setVersion] = useState(0);
  const player = usePlayer(trace);

  const refresh = useCallback(() => {
    setLive(rt.snapshot());
    setNow(clock.now());
    setVersion((v) => v + 1);
  }, [rt]);

  useEffect(() => {
    let alive = true;
    if (!rt.ready) {
      rt.ensure().then(() => {
        if (!alive) return;
        setReady(rt.ready);
        if (rt.ready) refresh();
        else setVersion((v) => v + 1);
      });
    }
    return () => {
      alive = false;
    };
  }, [rt, refresh]);

  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      rt.tick();
      refresh();
    }, 500);
    return () => clearInterval(id);
  }, [rt, ready, refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        player.toggle();
      } else if (e.key === 'ArrowRight') player.fwd();
      else if (e.key === 'ArrowLeft') player.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player]);

  const run = async (a: Action<any>, input: Input) => {
    setBusy(true);
    try {
      const tr = await rt.run(a, input);
      markLabTried(lab.id);
      setTrace(tr);
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const changeSetting = async (f: Field, v: string) => {
    rt.settings[f.name] = v;
    if (f.reset) {
      await rt.init();
      setTrace(null);
    }
    refresh();
  };

  const reset = async () => {
    await rt.init();
    setTrace(null);
    refresh();
  };

  const travel = (sec: number) => {
    clock.offset += sec * 1000;
    rt.tick();
    refresh();
  };

  if (rt.error)
    return (
      <div className="lab">
        <h2>{lab.title}</h2>
        <p className="error">This lab failed to start: {rt.error}</p>
        <button onClick={reset}>Try again</button>
      </div>
    );
  if (!ready || !live) return <div className="lab loading">Starting {lab.title}…</div>;

  const isLive = !trace || (player.atEnd && !player.playing);
  const step = trace && player.i >= 0 ? trace.steps[player.i] : null;
  const snap = isLive || !trace ? live : snapshotAt(trace, player.i, player.p);
  let prev: Snapshot | null = null;
  if (trace) {
    if (isLive) prev = trace.initial;
    else if (step && player.p >= applyAt(step)) prev = player.i > 0 ? trace.steps[player.i - 1].snap : trace.initial;
  }
  const panelNow = isLive || !trace ? now : step?.clock ?? trace.clock;
  const selectedNode = selected ? snap.nodeDefs.find((nd) => nd.id === selected) ?? null : null;

  return (
    <div className="lab">
      <header className="lab-head">
        <div>
          <div className="crumbs">{lab.category}</div>
          <h2>{lab.title}</h2>
          <p className="summary">{lab.summary}</p>
          {lab.topics.length > 0 && (
            <div className="topics">
              <span className="muted">Roadmap topics:</span>
              {lab.topics.map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
          )}
          {LAB_LEVEL[lab.id] && <LevelLine id={lab.id} />}
          {headerExtra}
        </div>
        <div className="head-tools">
          <button className="read-btn" onClick={() => document.getElementById('explain')?.scrollIntoView({ behavior: 'smooth' })} title="Jump to the full explanation">
            📖 How it works
          </button>
          {lab.explain?.interview && (
            <button className="read-btn" onClick={() => document.getElementById("interview")?.scrollIntoView({ behavior: "smooth" })} title="Jump to interview questions about this topic">
              🎤 Interview Q&amp;A
            </button>
          )}
          <div className="clock" title="Lab clock. TTLs and timers use it.">
            🕒 {clockTime(now)}
          </div>
          <button onClick={() => travel(10)} title="Move the clock forward 10 seconds">
            ⏩ +10 s
          </button>
          <button onClick={() => travel(60)} title="Move the clock forward 60 seconds">
            ⏩ +60 s
          </button>
          <button onClick={reset} title="Recreate this lab's data">
            ↺ Reset lab
          </button>
        </div>
      </header>

      <div className="stage">
        <div className="stage-main">
          <div className="diagram-card">
            <Diagram snap={snap} step={isLive ? null : step} p={player.p} onNode={(id) => setSelected((cur) => (cur === id ? null : id))} selected={selected} />
            {selectedNode ? <NodeInfo lab={lab} node={selectedNode} onClose={() => setSelected(null)} /> : <div className="diagram-tip">Click any box to see what it does</div>}
          </div>
          <PlayerBar trace={trace} player={player} live={isLive} />
          <Caption trace={trace} i={player.i} />
        </div>
        <aside className="side">
          <Settings fields={lab.settings ?? []} values={rt.settings} onChange={changeSetting} />
          <div className="actions">
            <h4>Actions</h4>
            {lab.actions.map((a) => (
              <ActionCard key={a.id} action={a} busy={busy} onRun={(input) => run(a, input)} />
            ))}
          </div>
          {rt.traces.length > 0 && (
            <label className="field history">
              <span>Run history (pick one to replay)</span>
              <select
                value={trace?.id ?? ''}
                onChange={(e) => setTrace(rt.traces.find((t) => t.id === Number(e.target.value)) ?? null)}
              >
                {!trace && <option value="">—</option>}
                {rt.traces.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{t.id} {t.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {lab.tryThis && (
            <div className="trythis">
              <h4>Try this</h4>
              <ol>
                {lab.tryThis.map((s, k) => (
                  <li key={k}>{s}</li>
                ))}
              </ol>
            </div>
          )}
        </aside>
      </div>

      <div className="lower">
        <div className="state">
          <h3>
            State{' '}
            <span className={isLive ? 'live' : 'replay'}>
              {isLive ? '● live' : player.i < 0 ? 'before the first step' : `at step ${player.i + 1}`}
            </span>
            <span className="muted small"> · rows and keys that just changed are highlighted</span>
          </h3>
          <Panels snap={snap} prev={prev} now={panelNow} />
        </div>
        <div className="right-col">
          <section className="panel">
            <h4>Timeline {trace && <span className="muted">· {trace.label}</span>}</h4>
            <Timeline trace={trace} player={player} />
          </section>
          <section className="panel">
            <h4>Live events</h4>
            {rt.events.length ? (
              <ul className="plist events">
                {rt.events.slice(0, 30).map((ev) => (
                  <li key={ev.id}>
                    <span className="dot" style={{ background: TONE[ev.tone] }} />
                    <span className="ltext">{ev.text}</span>
                    <span className="lmeta">{clockTime(ev.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">Background events (expiry, retries, workers) appear here.</div>
            )}
          </section>
        </div>
      </div>

      {info ?? <Explanation lab={lab} snap={live} />}
    </div>
  );
}
