import { list } from '../engine/panels';
import { toneFor, type PacketSpec, type Tracer } from '../engine/tracer';
import type { EdgeDef, Lab, NodeDef, Tone } from '../engine/types';
import type { FlowSpec } from './types';

/**
 * Flow step language (one string per step):
 *   a>b label :: caption            message from a to b
 *   a>b,c label :: caption          same message to several nodes at once
 *   a<>b label / reply :: caption   round trip
 *   @a label :: caption             a does work (@a,b for several nodes)
 *   ! caption                       narration
 * Optional tags anywhere in the line:
 *   [+Panel: item]  [-Panel: item]  [=Panel: key = value]  [ms 40]  [t:err]
 */

const TONES = new Set(['req', 'res', 'ok', 'err', 'warn', 'cache', 'db', 'event', 'info', 'secure']);

interface Op {
  op: '+' | '-' | '=';
  panel: string;
  item: string;
}

export interface ParsedStep {
  kind: 'send' | 'call' | 'work' | 'note';
  from?: string;
  /** Several senders at once ("a,b>c"). */
  froms?: string[];
  to: string[];
  label: string;
  back?: string;
  caption?: string;
  ms?: number;
  tone?: Tone;
  ops: Op[];
}

/** Default positions by node count: first node on the left, a hub in the middle, the rest fanned out on the right. */
const LAYOUTS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[0, 50], [100, 50]],
  3: [[0, 50], [50, 50], [100, 50]],
  4: [[0, 50], [42, 50], [95, 8], [95, 92]],
  5: [[0, 50], [32, 50], [68, 6], [68, 94], [100, 50]],
  6: [[0, 50], [28, 50], [60, 6], [60, 94], [97, 6], [97, 94]],
  7: [[0, 50], [24, 50], [56, 4], [56, 50], [56, 96], [97, 22], [97, 78]],
  8: [[0, 50], [22, 50], [50, 4], [50, 50], [50, 96], [80, 4], [80, 96], [100, 50]],
};

export function parseNodes(spec: string): NodeDef[] {
  const parts = spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const raw = parts.map((p) => {
    const m = /^([\w-]+)=([^([@]+?)\s*\(([\w-]+)\)(?:\[([^\]]*)\])?(?:@(-?\d+),(-?\d+))?$/.exec(p);
    if (!m) throw new Error(`bad node "${p}"`);
    return { id: m[1], label: m[2].trim(), kind: m[3], sub: m[4], x: m[5] ? Number(m[5]) : undefined, y: m[6] ? Number(m[6]) : undefined };
  });
  const n = raw.length;
  const preset = LAYOUTS[n];
  return raw.map((r, i) => {
    let [x, y] = preset ? preset[i] : [(i / Math.max(1, n - 1)) * 100, i % 2 ? 88 : 12];
    if (r.x !== undefined) x = r.x;
    if (r.y !== undefined) y = r.y;
    return { id: r.id, label: r.label, kind: r.kind, sub: r.sub, x, y };
  });
}

export function parseStep(line: string): ParsedStep {
  const ops: Op[] = [];
  let ms: number | undefined;
  let tone: Tone | undefined;
  let s = line.replace(/\[([+\-=])([^:\]]+):\s*([^\]]*)\]/g, (_, op: '+' | '-' | '=', panel: string, item: string) => {
    ops.push({ op, panel: panel.trim(), item: item.trim() });
    return '';
  });
  s = s.replace(/\[ms\s+([\d.]+)\]/, (_, v: string) => {
    ms = Number(v);
    return '';
  });
  s = s.replace(/\[t:(\w+)\]/, (_, v: string) => {
    if (!TONES.has(v)) throw new Error(`unknown tone "${v}"`);
    tone = v as Tone;
    return '';
  });
  s = s.trim();
  const [head, ...rest] = s.split(' :: ');
  const caption = rest.length ? rest.join(' :: ').trim() : undefined;
  const h = head.trim();
  if (h.startsWith('!')) return { kind: 'note', to: [], label: '', caption: h.slice(1).trim() || caption, ms, tone, ops };
  if (h.startsWith('@')) {
    const m = /^@([\w-]+(?:,[\w-]+)*)\s+(.+)$/.exec(h);
    if (!m) throw new Error(`bad work step "${line}"`);
    return { kind: 'work', to: m[1].split(','), label: m[2], caption, ms, tone, ops };
  }
  const m = /^([\w-]+(?:,[\w-]+)*)(<>|>)([\w-]+(?:,[\w-]+)*)\s+(.+)$/.exec(h);
  if (!m) {
    if (!h && ops.length) return { kind: 'note', to: [], label: '', caption: caption ?? 'State updated.', ms, tone, ops };
    throw new Error(`bad step "${line}"`);
  }
  const froms = m[1].split(',');
  if (m[2] === '<>') {
    if (froms.length > 1) throw new Error(`round trip needs one sender: "${line}"`);
    const [label, back] = m[4].split(' / ');
    return { kind: 'call', from: m[1], to: [m[3]], label: label.trim(), back: (back ?? 'OK').trim(), caption, ms, tone, ops };
  }
  return { kind: 'send', from: froms[0], froms, to: m[3].split(','), label: m[4], caption, ms, tone, ops };
}

interface PanelState {
  title: string;
  items: { key: string; text: string }[];
}
export interface FlowWorld {
  panels: PanelState[];
}

/** Item matches a key if its key is the key, or starts with the key followed by a space. */
const matches = (itemKey: string, key: string) => itemKey === key || itemKey.startsWith(key + ' ');

/**
 * [+P: text]        add an item
 * [=P: key = text]  set the text of the item whose key starts with "key" (add it if missing)
 * [-P: key]         remove items whose key starts with "key"
 */
function apply(w: FlowWorld, ops: Op[]) {
  for (const o of ops) {
    let p = w.panels.find((x) => x.title === o.panel);
    if (!p) {
      p = { title: o.panel, items: [] };
      w.panels.push(p);
    }
    if (o.op === '+') p.items.push({ key: o.item, text: o.item });
    else if (o.op === '-') p.items = p.items.filter((it) => !matches(it.key, o.item));
    else {
      const [k, ...v] = o.item.split(' = ');
      const key = k.trim();
      const text = v.length ? v.join(' = ').trim() : key;
      const ex = p.items.find((it) => matches(it.key, key));
      if (ex) ex.text = text;
      else p.items.push({ key, text });
    }
  }
}

export function runSteps(t: Tracer, w: FlowWorld, steps: ParsedStep[]) {
  for (const st of steps) {
    apply(w, st.ops);
    const o = { caption: st.caption, ms: st.ms, tone: st.tone };
    if (st.kind === 'note') t.note(st.caption ?? '', { ...o, title: (st.caption ?? '').slice(0, 60) });
    else if (st.kind === 'work') t.work(st.to.length === 1 ? st.to[0] : st.to, st.label, o);
    else if (st.kind === 'call') t.call(st.from!, st.to[0], st.label, st.back!, { ...o, backTone: toneFor(st.back!, 'res') });
    else if (st.to.length === 1 && (st.froms?.length ?? 1) === 1) t.send(st.from!, st.to[0], st.label, o);
    else t.many((st.froms ?? [st.from!]).flatMap((fr) => st.to.map((to) => [fr, to, st.label, st.tone] as PacketSpec)), { ...o, title: st.label });
  }
}

/** Builds a playable lab from a flow spec. */
export function flowLab(id: string, title: string, category: string, summary: string, flow: FlowSpec): Lab<FlowWorld> {
  const nodes = parseNodes(flow.nodes);
  const ids = new Set(nodes.map((n) => n.id));
  const scenarios = Object.entries(flow.scenarios).map(([name, lines]) => ({ name, steps: lines.map(parseStep) }));
  const seed = (flow.seed ?? []).map(parseStep);
  const pairs = new Map<string, EdgeDef>();
  for (const sc of scenarios)
    for (const st of sc.steps) {
      const froms = st.froms ?? (st.from ? [st.from] : []);
      for (const n of [...froms, ...st.to]) if (n && !ids.has(n)) throw new Error(`${id}: step uses unknown node "${n}" in "${sc.name}"`);
      if (st.kind !== 'work')
        for (const fr of froms)
          for (const to of st.to) {
            const k = [fr, to].sort().join('|');
            if (!pairs.has(k)) pairs.set(k, { from: fr, to });
          }
    }
  return {
    id,
    title,
    category,
    topics: [],
    summary,
    learn: [],
    nodes,
    edges: [...pairs.values()],
    init: () => {
      const w: FlowWorld = { panels: [] };
      for (const s of seed) apply(w, s.ops);
      return w;
    },
    view: (w) => ({ panels: w.panels.map((p) => list(p.title, p.items.map((it) => ({ key: it.key, text: it.text })))) }),
    actions: scenarios.map((sc, k) => ({
      id: `s${k}`,
      label: sc.name,
      kind: k === 0 ? ('primary' as const) : undefined,
      run: (t, w) => runSteps(t, w, sc.steps),
    })),
  };
}

/* ---------- templates for common shapes ---------- */

/** App calls a managed API and gets a result. */
export function apiFlow(svcId: string, svcLabel: string, kind: string, call: string, result: string, caption: string, more: string[] = []): FlowSpec {
  return {
    nodes: `app=Your app(server), ${svcId}=${svcLabel}(${kind})`,
    scenarios: { [`Call ${svcLabel}`]: [`app<>${svcId} ${call} / ${result} :: ${caption}`, ...more] },
  };
}
