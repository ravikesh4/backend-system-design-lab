import type { ArrayView, GraphView, GridView, KvView, ListView, Mark, PlotView, TNode, TreeView, View } from './trace';

export const MARK_COLOR: Record<Mark, string> = {
  compare: '#f59e0b',
  swap: '#ef4444',
  done: '#10b981',
  active: '#3b82f6',
  pivot: '#a855f7',
  found: '#22c55e',
  visited: '#475569',
  frontier: '#0ea5e9',
  path: '#ec4899',
  dim: '#1e293b',
  min: '#f97316',
  bad: '#dc2626',
};
export const MARK_NAME: Record<Mark, string> = {
  compare: 'comparing',
  swap: 'swapping / changed',
  done: 'done / in place',
  active: 'current',
  pivot: 'pivot',
  found: 'found',
  visited: 'visited',
  frontier: 'in the queue / frontier',
  path: 'path',
  dim: 'out of range',
  min: 'smallest so far',
  bad: 'conflict',
};
const PALETTE = ['#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee', '#f87171'];

function ArrayBox({ v }: { v: ArrayView }) {
  const ptrsAt: Record<number, string[]> = {};
  for (const [k, i] of Object.entries(v.ptr)) (ptrsAt[i] ??= []).push(k);
  if (v.bars) {
    const nums = v.values.map((x) => (typeof x === 'number' ? x : 0));
    const max = Math.max(1, ...nums.map(Math.abs));
    const w = 100 / Math.max(1, v.values.length);
    return (
      <div className="av-bars-wrap">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="av-bars">
          {nums.map((x, i) => {
            const h = (Math.abs(x) / max) * 36 + 1;
            return <rect key={i} x={i * w + w * 0.1} y={40 - h} width={w * 0.8} height={h} fill={v.marks[i] ? MARK_COLOR[v.marks[i]] : '#64748b'} />;
          })}
        </svg>
        <div className="av-bar-labels" style={{ gridTemplateColumns: `repeat(${v.values.length}, 1fr)` }}>
          {v.values.map((x, i) => (
            <span key={i} className={v.marks[i] ? 'on' : ''}>
              {String(x ?? '')}
              {ptrsAt[i] && <b className="av-ptr">{ptrsAt[i].join(',')}</b>}
            </span>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="av-array">
      {v.values.map((x, i) => {
        const out = v.range && (i < v.range[0] || i > v.range[1]);
        const mark = v.marks[i] ?? (out ? 'dim' : undefined);
        return (
          <div key={i} className="av-cell-col">
            <div className="av-cell" style={mark ? { background: MARK_COLOR[mark], borderColor: MARK_COLOR[mark], color: mark === 'dim' ? '#64748b' : '#0b1020' } : undefined}>
              {x === null ? '·' : String(x)}
            </div>
            <div className="av-idx">{i}</div>
            <div className="av-ptrs">{ptrsAt[i]?.map((p) => <b key={p}>{p}</b>)}</div>
          </div>
        );
      })}
      {ptrsAt[v.values.length] && (
        <div className="av-cell-col">
          <div className="av-cell ghost">·</div>
          <div className="av-idx">{v.values.length}</div>
          <div className="av-ptrs">{ptrsAt[v.values.length].map((p) => <b key={p}>{p}</b>)}</div>
        </div>
      )}
      {!v.values.length && <span className="muted small">(empty)</span>}
    </div>
  );
}

function KvBox({ v }: { v: KvView }) {
  if (!v.entries.length) return <span className="muted small">(empty)</span>;
  return (
    <div className="av-kv">
      {v.entries.map((e, k) => (
        <div key={k} className={`av-kv-row${e.mark ? ' on' : ''}`}>
          <span>{e.key}</span>
          <span>{e.value}</span>
        </div>
      ))}
    </div>
  );
}

function ListBox({ v }: { v: ListView }) {
  return (
    <div className={`av-list ${v.style}`}>
      {v.style === 'queue' && v.items.length > 0 && <span className="muted small">front →</span>}
      {v.style === 'stack' && v.items.length > 0 && <span className="muted small">top</span>}
      {v.items.map((x, k) => (
        <span key={k} className={`av-chip${k === v.hi ? ' on' : ''}`}>
          {x}
        </span>
      ))}
      {!v.items.length && <span className="muted small">(empty)</span>}
    </div>
  );
}

function GridBox({ v }: { v: GridView }) {
  const cols = Math.max(0, ...v.rows.map((r) => r.length));
  return (
    <div className="av-grid-wrap">
      <table className="av-grid">
        {v.colLabels && (
          <thead>
            <tr>
              {v.rowLabels && <th />}
              {Array.from({ length: cols }, (_, c) => (
                <th key={c}>{v.colLabels![c] ?? ''}</th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {v.rows.map((r, i) => (
            <tr key={i}>
              {v.rowLabels && <th>{v.rowLabels[i] ?? ''}</th>}
              {r.map((x, j) => {
                const m = v.marks[`${i},${j}`];
                return (
                  <td key={j} style={m ? { background: MARK_COLOR[m], color: m === 'dim' || m === 'visited' ? '#e2e8f0' : '#0b1020' } : undefined}>
                    {x === null ? '' : String(x)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GraphBox({ v }: { v: GraphView }) {
  const pos = new Map(v.nodes.map((n) => [n.id, n]));
  return (
    <svg viewBox="-6 -6 112 82" className="av-graph">
      <defs>
        <marker id="av-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
        </marker>
      </defs>
      {v.edges.map((e, k) => {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b) return null;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const pad = 4.2;
        const x1 = a.x + (dx / len) * pad;
        const y1 = a.y + (dy / len) * pad;
        const x2 = b.x - (dx / len) * pad;
        const y2 = b.y - (dy / len) * pad;
        const col = e.mark ? MARK_COLOR[e.mark] : '#475569';
        return (
          <g key={k}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={e.mark ? 1.1 : 0.6} markerEnd={v.directed ? 'url(#av-arrow)' : undefined} />
            {e.w !== undefined && (
              <text x={(a.x + b.x) / 2 + (dy / len) * 2.2} y={(a.y + b.y) / 2 - (dx / len) * 2.2 + 1} className="av-w">
                {String(e.w)}
              </text>
            )}
          </g>
        );
      })}
      {v.nodes.map((n) => (
        <g key={n.id}>
          <circle cx={n.x} cy={n.y} r={4} fill={n.mark ? MARK_COLOR[n.mark] : '#1e293b'} stroke={n.mark ? MARK_COLOR[n.mark] : '#64748b'} strokeWidth={0.6} />
          <text x={n.x} y={n.y + 1.3} className="av-nl" fill={n.mark && n.mark !== 'visited' && n.mark !== 'dim' ? '#0b1020' : '#e2e8f0'}>
            {n.label ?? n.id}
          </text>
          {n.note !== undefined && (
            <text x={n.x} y={n.y + 8.2} className="av-nn">
              {n.note}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

interface Placed {
  n: TNode;
  x: number;
  y: number;
  parent?: Placed;
}
function layout(root: TNode): { placed: Placed[]; width: number; depth: number } {
  const placed: Placed[] = [];
  let next = 0;
  let depth = 0;
  const walk = (n: TNode, d: number, parent?: Placed): Placed => {
    depth = Math.max(depth, d);
    const me: Placed = { n, x: 0, y: d, parent };
    const kids = n.children;
    const binary = kids.length === 2;
    const real = kids.filter((c): c is TNode => !!c);
    if (!real.length) me.x = next++;
    else if (binary) {
      const l = kids[0] ? walk(kids[0], d + 1, me) : null;
      if (!kids[0]) next += 0.5;
      const mid = next;
      const r = kids[1] ? walk(kids[1], d + 1, me) : null;
      if (!kids[1]) next += 0.5;
      me.x = l && r ? (l.x + r.x) / 2 : l ? l.x + 0.5 : r ? r.x - 0.5 : mid;
    } else {
      const xs = real.map((c) => walk(c, d + 1, me).x);
      me.x = (xs[0] + xs[xs.length - 1]) / 2;
    }
    placed.push(me);
    return me;
  };
  walk(root, 0);
  return { placed, width: Math.max(1, next), depth };
}
function TreeBox({ v }: { v: TreeView }) {
  if (!v.root) return <span className="muted small">(empty tree)</span>;
  const { placed, width, depth } = layout(v.root);
  const W = Math.max(60, width * 12);
  const H = (depth + 1) * 14 + 6;
  const px = (x: number) => 6 + (x / Math.max(1, width - 1 || 1)) * (W - 12);
  const py = (y: number) => 7 + y * 14;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="av-tree" style={{ width: `${Math.round(W * 4.2)}px`, maxWidth: '100%' }}>
      {placed.filter((p) => p.parent).map((p, k) => <line key={k} x1={px(p.parent!.x)} y1={py(p.parent!.y)} x2={px(p.x)} y2={py(p.y)} stroke="#475569" strokeWidth={0.6} />)}
      {placed.map((p, k) => (
        <g key={k}>
          <circle cx={px(p.x)} cy={py(p.y)} r={4.4} fill={p.n.mark ? MARK_COLOR[p.n.mark] : '#1e293b'} stroke={p.n.mark ? MARK_COLOR[p.n.mark] : '#64748b'} strokeWidth={0.6} />
          <text x={px(p.x)} y={py(p.y) + 1.3} className="av-nl" fill={p.n.mark && p.n.mark !== 'visited' ? '#0b1020' : '#e2e8f0'}>
            {p.n.label.length > 4 ? p.n.label.slice(0, 4) : p.n.label}
          </text>
          {p.n.note && (
            <text x={px(p.x)} y={py(p.y) + 7.8} className="av-nn">
              {p.n.note}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

function PlotBox({ v }: { v: PlotView }) {
  const [x0, x1] = v.xr;
  const [y0, y1] = v.yr;
  const X = (x: number) => 8 + ((x - x0) / (x1 - x0 || 1)) * 88;
  const Y = (y: number) => 56 - ((y - y0) / (y1 - y0 || 1)) * 52;
  return (
    <svg viewBox="0 0 100 62" className="av-plot">
      <line x1={8} y1={56} x2={96} y2={56} stroke="#334155" strokeWidth={0.4} />
      <line x1={8} y1={4} x2={8} y2={56} stroke="#334155" strokeWidth={0.4} />
      <text x={8} y={61} className="av-ax">{Math.round(x0 * 100) / 100}</text>
      <text x={94} y={61} className="av-ax">{Math.round(x1 * 100) / 100}</text>
      <text x={1} y={57} className="av-ax">{Math.round(y0 * 100) / 100}</text>
      <text x={1} y={6} className="av-ax">{Math.round(y1 * 100) / 100}</text>
      {v.lines.map((l, k) => (
        <line key={k} x1={X(l.x1)} y1={Y(l.y1)} x2={X(l.x2)} y2={Y(l.y2)} stroke={l.c !== undefined ? PALETTE[l.c % PALETTE.length] : '#f472b6'} strokeWidth={0.7} strokeDasharray={l.dash ? '1.5 1' : undefined} />
      ))}
      {v.points.map((p, k) => (
        <g key={k}>
          <circle cx={X(p.x)} cy={Y(p.y)} r={p.mark ? 1.8 : 1.3} fill={p.mark ? MARK_COLOR[p.mark] : p.c !== undefined ? PALETTE[p.c % PALETTE.length] : '#94a3b8'} stroke={p.mark === 'active' ? '#fff' : 'none'} strokeWidth={0.3} />
          {p.label && (
            <text x={X(p.x) + 2} y={Y(p.y) - 1.5} className="av-ax">
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function ViewBox({ v }: { v: View }) {
  return (
    <div className={`av-view av-v-${v.kind}`}>
      <div className="av-title">{v.title}</div>
      {v.kind === 'array' && <ArrayBox v={v} />}
      {v.kind === 'kv' && <KvBox v={v} />}
      {v.kind === 'list' && <ListBox v={v} />}
      {v.kind === 'grid' && <GridBox v={v} />}
      {v.kind === 'graph' && <GraphBox v={v} />}
      {v.kind === 'tree' && <TreeBox v={v} />}
      {v.kind === 'plot' && <PlotBox v={v} />}
      {v.kind === 'text' && <pre className="av-text">{v.text}</pre>}
    </div>
  );
}

/** Legend of the marks that appear in these views. */
export function Legend({ views }: { views: View[] }) {
  const used = new Set<Mark>();
  for (const v of views) {
    if (v.kind === 'array') Object.values(v.marks).forEach((m) => used.add(m));
    if (v.kind === 'grid') Object.values(v.marks).forEach((m) => used.add(m));
    if (v.kind === 'graph') v.nodes.forEach((n) => n.mark && used.add(n.mark));
    if (v.kind === 'tree') {
      const walk = (n: TNode | null) => {
        if (!n) return;
        if (n.mark) used.add(n.mark);
        n.children.forEach(walk);
      };
      walk(v.root);
    }
  }
  if (!used.size) return null;
  return (
    <div className="av-legend">
      {[...used].map((m) => (
        <span key={m}>
          <i style={{ background: MARK_COLOR[m] }} /> {MARK_NAME[m]}
        </span>
      ))}
    </div>
  );
}
