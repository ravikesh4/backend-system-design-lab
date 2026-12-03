import { memo } from 'react';
import type { Cell, Panel, Snapshot } from '../engine/types';
import { TONE } from './Diagram';

/** Makes keys unique by suffixing repeats (#2, #3…), so tables without a unique first column still work. */
function uniq(raw: string[]): string[] {
  const seen = new Map<string, number>();
  return raw.map((k) => {
    const c = (seen.get(k) ?? 0) + 1;
    seen.set(k, c);
    return c === 1 ? k : `${k}#${c}`;
  });
}

const tableKeys = (p: Extract<Panel, { kind: 'table' }>) => uniq(p.rows.map((r, i) => p.keys?.[i] ?? JSON.stringify(r[0])));
const listKeys = (p: Extract<Panel, { kind: 'list' }>) => uniq(p.items.map((it, i) => it.key ?? `${i}:${it.text}`));
const kvKeys = (p: Extract<Panel, { kind: 'kv' }>) => uniq(p.entries.map((e) => e.key));

/** Serialises each item of a panel so changes between two snapshots can be highlighted. */
function items(panel: Panel): Map<string, string> {
  const m = new Map<string, string>();
  switch (panel.kind) {
    case 'table': {
      const ks = tableKeys(panel);
      panel.rows.forEach((r, i) => m.set(ks[i], JSON.stringify(r)));
      break;
    }
    case 'kv': {
      const ks = kvKeys(panel);
      panel.entries.forEach((e, i) => m.set(ks[i], `${e.value}|${e.expiresAt}|${e.meta}|${e.tone}`));
      break;
    }
    case 'list': {
      const ks = listKeys(panel);
      panel.items.forEach((it, i) => m.set(ks[i], `${it.text}|${it.meta}|${it.tone}`));
      break;
    }
    case 'stats':
      panel.items.forEach((it) => m.set(it.label, String(it.value)));
      break;
    case 'bars':
      panel.items.forEach((it) => m.set(`${it.label}@${it.start}`, `${it.dur}|${it.tone}`));
      break;
    case 'code':
      m.set('code', panel.text);
      break;
  }
  return m;
}

function changed(cur: Snapshot, prev: Snapshot | null): Set<string> {
  const out = new Set<string>();
  if (!prev) return out;
  const before = new Map(prev.panels.map((p) => [p.title, items(p)]));
  for (const p of cur.panels) {
    const old = before.get(p.title);
    for (const [k, v] of items(p)) if (!old || old.get(k) !== v) out.add(`${p.title}::${k}`);
  }
  return out;
}

const fmtCell = (c: Cell) => {
  if (c === null || c === undefined) return <i className="null">NULL</i>;
  if (typeof c === 'boolean') return c ? 'true' : 'false';
  const s = String(c);
  return s.length > 60 ? <span title={s}>{s.slice(0, 59)}…</span> : s;
};

function TableView({ panel, hl }: { panel: Extract<Panel, { kind: 'table' }>; hl: (k: string) => boolean }) {
  if (!panel.rows.length) return <div className="empty">no rows</div>;
  const ks = tableKeys(panel);
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {panel.columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {panel.rows.map((r, i) => (
            <tr key={ks[i]} className={hl(ks[i]) ? 'chg' : ''}>
              {r.map((c, j) => (
                <td key={j}>{fmtCell(c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function KvView({ panel, hl, now }: { panel: Extract<Panel, { kind: 'kv' }>; hl: (k: string) => boolean; now: number }) {
  if (!panel.entries.length) return <div className="empty">empty</div>;
  const ks = kvKeys(panel);
  return (
    <div className="kv">
      {panel.entries.map((e, i) => {
        const left = e.expiresAt ? Math.max(0, e.expiresAt - now) : null;
        const frac = left !== null && e.ttlTotal ? Math.min(1, left / e.ttlTotal) : null;
        const warn = left !== null && left < 5000;
        return (
          <div key={ks[i]} className={`kv-row${hl(ks[i]) ? ' chg' : ''}`}>
            <div className="kv-top">
              <span className="kv-key" style={e.tone ? { color: TONE[e.tone] } : undefined}>
                {e.key}
              </span>
              {left !== null ? (
                <span className={`ttl${warn ? ' warn' : ''}`}>⏳ {left > 0 ? `${Math.ceil(left / 1000)}s` : 'expired'}</span>
              ) : e.expiresAt === null ? (
                <span className="ttl none">no TTL</span>
              ) : null}
            </div>
            <div className="kv-val" title={e.value}>
              {e.value.length > 140 ? e.value.slice(0, 139) + '…' : e.value}
            </div>
            {frac !== null && (
              <div className="ttl-bar">
                <div style={{ width: `${frac * 100}%`, background: warn ? TONE.warn : TONE.cache }} />
              </div>
            )}
            {e.meta && <div className="kv-meta">{e.meta}</div>}
          </div>
        );
      })}
    </div>
  );
}

function ListView({ panel, hl }: { panel: Extract<Panel, { kind: 'list' }>; hl: (k: string) => boolean }) {
  if (!panel.items.length) return <div className="empty">empty</div>;
  const ks = listKeys(panel);
  return (
    <ul className="plist">
      {panel.items.map((it, i) => (
        <li key={ks[i]} className={hl(ks[i]) ? 'chg' : ''}>
          <span className="dot" style={{ background: TONE[it.tone ?? 'info'] }} />
          <span className="ltext">{it.text}</span>
          {it.meta && <span className="lmeta">{it.meta}</span>}
        </li>
      ))}
    </ul>
  );
}

function StatsView({ panel, hl }: { panel: Extract<Panel, { kind: 'stats' }>; hl: (k: string) => boolean }) {
  return (
    <div className="stats">
      {panel.items.map((it) => (
        <div key={it.label} className={`stat${hl(it.label) ? ' chg' : ''}`}>
          <div className="stat-v" style={it.tone ? { color: TONE[it.tone] } : undefined}>
            {it.value}
          </div>
          <div className="stat-l">{it.label}</div>
        </div>
      ))}
    </div>
  );
}

function BarsView({ panel }: { panel: Extract<Panel, { kind: 'bars' }> }) {
  if (!panel.items.length) return <div className="empty">empty</div>;
  const max = Math.max(1, ...panel.items.map((b) => b.start + b.dur));
  return (
    <div className="bars">
      {panel.items.map((b, i) => (
        <div key={i} className="bar-row">
          <div className="bar-label" title={b.label}>
            {b.label}
          </div>
          <div className="bar-track">
            <div
              className="bar"
              style={{ left: `${(b.start / max) * 100}%`, width: `${Math.max(0.6, (b.dur / max) * 100)}%`, background: TONE[b.tone ?? 'req'] }}
            />
          </div>
          <div className="bar-meta">{b.meta ?? `${Math.round(b.dur)} ms`}</div>
        </div>
      ))}
      <div className="bar-axis">
        <span>0 ms</span>
        <span>{Math.round(max)} ms</span>
      </div>
    </div>
  );
}

interface Props {
  snap: Snapshot;
  prev: Snapshot | null;
  now: number;
}

export const Panels = memo(function Panels({ snap, prev, now }: Props) {
  const diff = changed(snap, prev);
  return (
    <div className="panels">
      {snap.panels.map((p) => {
        const hl = (k: string) => diff.has(`${p.title}::${k}`);
        const codeChanged = p.kind === 'code' && hl('code');
        return (
          <section key={p.title} className={`panel${p.wide ? ' wide' : ''}${codeChanged ? ' chg' : ''}`}>
            <h4>{p.title}</h4>
            {p.kind === 'table' && <TableView panel={p} hl={hl} />}
            {p.kind === 'kv' && <KvView panel={p} hl={hl} now={now} />}
            {p.kind === 'list' && <ListView panel={p} hl={hl} />}
            {p.kind === 'stats' && <StatsView panel={p} hl={hl} />}
            {p.kind === 'code' && <pre className="code">{p.text}</pre>}
            {p.kind === 'bars' && <BarsView panel={p} />}
            {p.note && <p className="pnote">{p.note}</p>}
          </section>
        );
      })}
    </div>
  );
});
