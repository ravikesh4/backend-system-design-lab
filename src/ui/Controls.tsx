import { useEffect, useRef, useState } from 'react';
import type { Action, Field, Input, Trace } from '../engine/types';
import { fmtMs } from '../engine/sim/util';
import { TONE } from './Diagram';
import { SPEEDS, type Player } from './usePlayer';

export function PlayerBar({ trace, player, live }: { trace: Trace | null; player: Player; live: boolean }) {
  const n = trace?.steps.length ?? 0;
  const step = trace && player.i >= 0 ? trace.steps[player.i] : null;
  return (
    <div className="player">
      <div className="pbtns">
        <button title="Replay from the start" onClick={player.restart} disabled={!trace}>
          ⟲ Replay
        </button>
        <button title="Previous step (←)" onClick={player.back} disabled={!trace || player.i < 0}>
          ◀
        </button>
        <button className="play" title="Play / pause (space)" onClick={player.toggle} disabled={!trace}>
          {player.playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button title="Next step (→)" onClick={player.fwd} disabled={!trace || player.atEnd}>
          ▶|
        </button>
        <button title="Jump to the end" onClick={player.end} disabled={!trace}>
          ⏭
        </button>
      </div>
      <div className="speeds">
        <span className="muted">Speed</span>
        {SPEEDS.map((s) => (
          <button key={s} className={player.speed === s ? 'on' : ''} onClick={() => player.setSpeed(s)}>
            {s}×
          </button>
        ))}
        <label className="chk" title="Pause after every step so you can read it">
          <input type="checkbox" checked={player.stepMode} onChange={(e) => player.setStepMode(e.target.checked)} /> pause each step
        </label>
      </div>
      <div className="scrub">
        {trace ? (
          <>
            <div className="ticks">
              {trace.steps.map((s, k) => (
                <button
                  key={k}
                  title={`${k + 1}. ${s.title}`}
                  className={`tick${k < player.i || (k === player.i && player.p >= 1) ? ' done' : ''}${k === player.i ? ' cur' : ''}`}
                  style={{ background: k <= player.i ? TONE[s.tone] : undefined }}
                  onClick={() => player.jump(k)}
                />
              ))}
            </div>
            <div className="pmeta">
              <span>
                Step {Math.max(0, player.i + 1)}/{n}
              </span>
              {step && <span>+{fmtMs(step.ms)}</span>}
              <span>elapsed {fmtMs(step?.t ?? 0)}</span>
              <span>total {fmtMs(trace.total)}</span>
              {live ? <span className="live">● LIVE</span> : <span className="replay">⏪ REPLAY · time frozen</span>}
            </div>
          </>
        ) : (
          <div className="pmeta">
            <span className="live">● LIVE</span>
            <span className="muted">Run an action on the right. Every step is recorded so you can replay it slowly.</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function Caption({ trace, i }: { trace: Trace | null; i: number }) {
  const step = trace && i >= 0 ? trace.steps[i] : null;
  if (!trace) return null;
  if (!step)
    return (
      <div className="caption">
        <div className="cap-title">Ready: {trace.label}</div>
        <div className="cap-text muted">Press play or step forward to start.</div>
      </div>
    );
  return (
    <div className="caption" style={{ borderLeftColor: TONE[step.tone] }}>
      <div className="cap-title">
        <span className="cap-num" style={{ background: TONE[step.tone] }}>
          {i + 1}
        </span>
        {step.title}
        {step.ms > 0 && <span className="cap-ms">+{fmtMs(step.ms)}</span>}
      </div>
      <div className="cap-text">{step.caption}</div>
      {step.detail && <pre className="code cap-detail">{step.detail}</pre>}
    </div>
  );
}

export function Timeline({ trace, player }: { trace: Trace | null; player: Player }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('li.cur');
    if (box && el) {
      const top = el.offsetTop - box.offsetTop;
      if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = top - 60;
    }
  }, [player.i]);
  if (!trace) return <div className="empty">No run yet.</div>;
  return (
    <ol className="timeline" ref={ref}>
      {trace.steps.map((s, k) => {
        const icon = s.packets.length ? (s.packets.some((x) => x.back) ? '⇄' : s.packets.length > 1 ? '⇉' : '→') : s.at.length ? '⚙' : 'ℹ';
        const route = s.packets.length ? `${s.packets[0].from} ${icon} ${s.packets[0].to}${s.packets.length > 1 ? ` (+${s.packets.length - 1})` : ''}` : s.at.join(', ');
        return (
          <li key={k} className={`${k === player.i ? 'cur' : ''}${k > player.i ? ' future' : ''}`} onClick={() => player.jump(k)}>
            <span className="tl-dot" style={{ background: TONE[s.tone] }} />
            <span className="tl-n">{k + 1}</span>
            <span className="tl-body">
              <span className="tl-title">{s.title}</span>
              {route && <span className="tl-route">{route}</span>}
            </span>
            <span className="tl-ms">{s.ms ? fmtMs(s.ms) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

function FieldInput({ f, value, onChange }: { f: Field; value: string; onChange: (v: string) => void }) {
  if (f.type === 'select')
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {(f.options ?? []).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  if (f.type === 'textarea')
    return <textarea value={value} rows={Math.min(14, Math.max(2, value.split('\n').length))} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
  return <input type={f.type === 'number' ? 'number' : 'text'} value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function Settings({ fields, values, onChange }: { fields: Field[]; values: Input; onChange: (f: Field, v: string) => void }) {
  if (!fields.length) return null;
  return (
    <div className="settings">
      <h4>Lab settings</h4>
      {fields.map((f) => (
        <label key={f.name} className="field">
          <span>
            {f.label}
            {f.reset && <em title="Changing this resets the lab"> ↺</em>}
          </span>
          <FieldInput f={f} value={values[f.name] ?? ''} onChange={(v) => onChange(f, v)} />
        </label>
      ))}
    </div>
  );
}

export function ActionCard({ action, busy, onRun }: { action: Action<any>; busy: boolean; onRun: (input: Input) => void }) {
  const [vals, setVals] = useState<Input>(() => Object.fromEntries((action.fields ?? []).map((f) => [f.name, f.default ?? f.options?.[0] ?? ''])));
  return (
    <form
      className={`action ${action.kind ?? ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        onRun(vals);
      }}
    >
      {(action.fields ?? []).map((f) => (
        <label key={f.name} className="field">
          <span>{f.label}</span>
          <FieldInput f={f} value={vals[f.name] ?? ''} onChange={(v) => setVals((s) => ({ ...s, [f.name]: v }))} />
        </label>
      ))}
      <button type="submit" disabled={busy}>
        {action.label}
      </button>
      {action.hint && <div className="hint">{action.hint}</div>}
    </form>
  );
}
