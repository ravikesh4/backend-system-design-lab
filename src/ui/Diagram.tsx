import type { NodeDef, Packet, Snapshot, Step, Tone } from '../engine/types';
import { ARRIVE, RT_BACK, RT_OUT } from './usePlayer';

export const W = 1000;
export const H = 520;
export const BW = 160;
export const BH = 58;

export const TONE: Record<Tone, string> = {
  req: '#60a5fa',
  res: '#a78bfa',
  ok: '#34d399',
  err: '#f87171',
  warn: '#fbbf24',
  cache: '#f472b6',
  db: '#22d3ee',
  event: '#fb923c',
  info: '#94a3b8',
  secure: '#4ade80',
};

export const ICON: Record<string, string> = {
  client: '💻', browser: '🌐', user: '👤', mobile: '📱', server: '🖥️', api: '🖥️', cache: '⚡', db: '🗄️',
  replica: '📀', queue: '📬', broker: '📨', worker: '⚙️', lb: '⚖️', gateway: '🚪', cdn: '🌍', dns: '📖',
  auth: '🔐', service: '🧩', external: '🏦', attacker: '🕵️', proxy: '🛡️', search: '🔎', fn: 'λ', ai: '🧠',
  vector: '🧭', storage: '📦', ci: '🔧', registry: '🐳', pod: '📦', monitor: '📈', tool: '🛠️', disk: '💾',
  cloud: '☁️', router: '📡', mail: '✉️', pool: '🏊', shard: '🧱', clock: '⏰', git: '🌿', dev: '🧑‍💻', bank: '🏦',
  vm: '💻', container: '🐳', stream: '🌊', warehouse: '🏢', key: '🔑', shield: '🛡️', policy: '📜', device: '📟',
  video: '🎬', desktop: '🖱️', net: '🕸️', phone: '☎️', cost: '💵', satellite: '🛰️', quantum: '⚛️', game: '🎮',
  health: '🩺', robot: '🤖', chart: '📊', onprem: '🏢', file: '📁', backup: '🧯', log: '🪵', chat: '💬', map: '🗺️', ledger: '📒',
};

export const KIND_COLOR: Record<string, string> = {
  cache: '#f472b6', db: '#22d3ee', replica: '#22d3ee', shard: '#22d3ee', queue: '#fb923c', broker: '#fb923c',
  attacker: '#f87171', auth: '#4ade80', lb: '#facc15', gateway: '#facc15', proxy: '#facc15', cdn: '#38bdf8',
  ai: '#c084fc', vector: '#c084fc', fn: '#fb923c', worker: '#a3e635', monitor: '#a3e635', search: '#fbbf24',
  storage: '#34d399', file: '#34d399', backup: '#34d399', stream: '#fb923c', warehouse: '#22d3ee', key: '#4ade80',
  shield: '#f87171', policy: '#4ade80', vm: '#fb923c', container: '#38bdf8', net: '#facc15', log: '#a3e635', cost: '#fbbf24',
};

export interface Pt {
  x: number;
  y: number;
}

export const center = (n: { x: number; y: number }): Pt => ({ x: 90 + (n.x / 100) * (W - 180), y: 52 + (n.y / 100) * (H - 104) });

export function exitPoint(a: Pt, b: Pt, pad = 7): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (!dx && !dy) return a;
  const tx = dx ? (BW / 2 + pad) / Math.abs(dx) : Infinity;
  const ty = dy ? (BH / 2 + pad) / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty, 0.49);
  return { x: a.x + dx * t, y: a.y + dy * t };
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const textW = (s: string, px: number) => s.length * px * 0.56 + 18;

interface Props {
  snap: Snapshot;
  step: Step | null;
  p: number;
  /** Called when a node is clicked (to show what it is). */
  onNode?: (id: string) => void;
  selected?: string | null;
}

interface Placed {
  packet: Packet;
  a: Pt;
  b: Pt;
  off: Pt;
  /** Position inside its group of packets on the same path, and the group size. */
  k: number;
  size: number;
}

export function Diagram({ snap, step, p, onNode, selected }: Props) {
  const byId = new Map(snap.nodeDefs.map((n) => [n.id, n]));
  const pos = (id: string) => {
    const n = byId.get(id);
    return n ? center(n) : { x: W / 2, y: H / 2 };
  };

  const active = new Set<string>();
  const landed = new Set<string>();
  const placed: Placed[] = [];
  if (step) {
    step.at.forEach((id) => active.add(id));
    const groups = new Map<string, Packet[]>();
    for (const pk of step.packets) {
      const k = [pk.from, pk.to].sort().join('|');
      groups.set(k, [...(groups.get(k) ?? []), pk]);
    }
    for (const pk of step.packets) {
      active.add(pk.from);
      active.add(pk.to);
      const ca = pos(pk.from);
      const cb = pos(pk.to);
      const g = groups.get([pk.from, pk.to].sort().join('|'))!;
      const k = g.indexOf(pk);
      const len = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
      const spread = (k - (g.length - 1) / 2) * (g.length > 6 ? 12 : 18);
      const off = { x: (-(cb.y - ca.y) / len) * spread, y: ((cb.x - ca.x) / len) * spread };
      placed.push({ packet: pk, a: exitPoint(ca, cb), b: exitPoint(cb, ca), off, k, size: g.length });
      const arrived = pk.back ? p >= RT_OUT : p >= ARRIVE;
      if (arrived) landed.add(pk.back && p >= RT_BACK ? pk.from : pk.to);
    }
  }

  const tones = Object.keys(TONE) as Tone[];

  return (
    <svg className="diagram" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      <defs>
        {tones.map((t) => (
          <marker key={t} id={`arrow-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={TONE[t]} />
          </marker>
        ))}
        <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#1e293b" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#grid)" opacity="0.6" />

      {snap.edgeDefs.map((e, idx) => {
        const a = pos(e.from);
        const b = pos(e.to);
        const color = e.tone ? TONE[e.tone] : '#334155';
        return (
          <g key={`e${idx}`}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={e.tone ? 2.5 : 2} strokeDasharray={e.dashed ? '7 7' : undefined} />
            {e.label && (
              <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 8} className="edge-label" fill={e.tone ? TONE[e.tone] : '#64748b'}>
                {e.label}
              </text>
            )}
          </g>
        );
      })}

      {placed.map(({ packet, a, b, off }, idx) => (
        <line
          key={`path${idx}`}
          className="flow-line"
          x1={a.x + off.x}
          y1={a.y + off.y}
          x2={b.x + off.x}
          y2={b.y + off.y}
          stroke={TONE[packet.tone]}
          strokeWidth={2.5}
          markerEnd={`url(#arrow-${packet.tone})`}
          markerStart={packet.back ? `url(#arrow-${packet.backTone ?? 'res'})` : undefined}
        />
      ))}

      {snap.nodeDefs.map((n) => {
        const c = center(n);
        const st = snap.nodes[n.id];
        const color = KIND_COLOR[n.kind] ?? '#64748b';
        const isActive = active.has(n.id);
        const label = trunc(n.label, 19);
        const fs = label.length > 15 ? 11.5 : 13;
        return (
          <g
            key={n.id}
            className={`node${isActive ? ' active' : ''}${landed.has(n.id) ? ' landed' : ''}${st?.down ? ' down' : ''}${selected === n.id ? ' selected' : ''}`}
            onClick={() => onNode?.(n.id)}
          >
            <title>{`${n.label}: click to see what it does`}</title>
            <g transform={`translate(${c.x - BW / 2}, ${c.y - BH / 2})`}>
              <rect width={BW} height={BH} rx={12} className="node-box" stroke={isActive ? '#e2e8f0' : color} filter={isActive ? 'url(#glow)' : undefined} />
              <rect width={5} height={BH - 20} x={0} y={10} rx={2} fill={color} />
              <text x={14} y={37} fontSize={22}>
                {n.icon ?? ICON[n.kind] ?? '🔷'}
              </text>
              <text x={46} y={n.sub ? 25 : 33} className="node-label" fontSize={fs}>
                {label}
              </text>
              {n.sub && (
                <text x={46} y={42} className="node-sub">
                  {trunc(n.sub, 21)}
                </text>
              )}
              {st?.down && (
                <g className="down-x">
                  <line x1={BW - 26} y1={8} x2={BW - 10} y2={24} />
                  <line x1={BW - 10} y1={8} x2={BW - 26} y2={24} />
                </g>
              )}
            </g>
            {st?.badge && (
              <g transform={`translate(${c.x}, ${c.y + BH / 2 + 13})`}>
                <rect x={-textW(trunc(st.badge, 30), 11) / 2} y={-10} width={textW(trunc(st.badge, 30), 11)} height={20} rx={10} className="badge-bg" stroke={TONE[st.tone ?? 'info']} />
                <text className="badge-text" fill={TONE[st.tone ?? 'info']} y={4}>
                  {trunc(st.badge, 30)}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {step?.workLabel &&
        step.at.map((id) => {
          const c = pos(id);
          const txt = trunc(`⚙ ${step.workLabel}`, 46);
          const w = textW(txt, 12.5);
          const top = c.y < 120;
          const y = top ? c.y + BH / 2 + 44 : c.y - BH / 2 - 22;
          return (
            <g key={`w${id}`} className="work-bubble" transform={`translate(${c.x}, ${y})`}>
              <rect x={-w / 2} y={-13} width={w} height={26} rx={13} fill="#0b1220" stroke={TONE[step.tone]} />
              <text y={4.5} fill={TONE[step.tone]} className="bubble-text">
                {txt}
              </text>
            </g>
          );
        })}

      {placed.map(({ packet, a, b, off, k, size }, idx) => {
        let q: number;
        let label = packet.label;
        let tone = packet.tone;
        let from = a;
        let to = b;
        if (packet.back) {
          if (p < RT_OUT) q = p / RT_OUT;
          else {
            from = b;
            to = a;
            label = packet.back;
            tone = packet.backTone ?? 'res';
            q = Math.min(1, (p - RT_OUT) / (RT_BACK - RT_OUT));
          }
        } else q = Math.min(1, p / ARRIVE);
        const e = ease(q);
        const x = from.x + (to.x - from.x) * e + off.x;
        const y = from.y + (to.y - from.y) * e + off.y;
        // In a group of parallel packets on one path, only the first carries a label (with a +N count).
        const txt = trunc(label, 32) + (size > 1 ? `  +${size - 1}` : '');
        const w = textW(txt, 12);
        if (k > 0)
          return (
            <g key={`pk${idx}`} transform={`translate(${x}, ${y})`} className="packet">
              <circle r={6} fill={TONE[tone]} />
            </g>
          );
        // Label sits above the centre of the group, clear of all its dots.
        const plen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const half = ((size - 1) / 2) * (size > 6 ? 12 : 18) * Math.abs((b.x - a.x) / plen);
        return (
          <g key={`pk${idx}`} transform={`translate(${x}, ${y})`} className="packet">
            <circle r={7} fill={TONE[tone]} />
            <g transform={`translate(${-off.x},${-off.y - 22 - half})`}>
              <rect x={-w / 2} y={-12} width={w} height={24} rx={12} fill="#020617" stroke={TONE[tone]} strokeWidth={1.5} />
              <text y={4} fill={TONE[tone]} className="packet-text">
                {txt}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
