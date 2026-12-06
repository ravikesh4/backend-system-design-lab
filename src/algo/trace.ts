/**
 * Step recorder for the algorithm visualizer.
 *
 * Every algorithm and solution is written once, as plain JavaScript with recording lines that start
 * with `t.` (for example `t.s('compare', { i, j }, t.arr('nums', a, { marks: { [i]: 'compare' } }))`).
 * `prepare()` removes those lines for display and tags each one with a displayed line number:
 * `t.s(...)` highlights the line that runs next, `t.d(...)` the line that just ran. The displayed code is
 * the same code minus the recording lines, and the smoke test runs it to prove the answers are right.
 */

export type Mark = 'compare' | 'swap' | 'done' | 'active' | 'pivot' | 'found' | 'visited' | 'frontier' | 'path' | 'dim' | 'min' | 'bad';

export interface ArrayView {
  kind: 'array';
  title: string;
  values: (number | string | null)[];
  marks: Record<number, Mark>;
  ptr: Record<string, number>;
  bars: boolean;
  range?: [number, number];
}
export interface KvView {
  kind: 'kv';
  title: string;
  entries: { key: string; value: string; mark?: Mark }[];
}
export interface ListView {
  kind: 'list';
  title: string;
  items: string[];
  style: 'stack' | 'queue' | 'list';
  hi?: number;
}
export interface GridView {
  kind: 'grid';
  title: string;
  rows: (string | number | null)[][];
  marks: Record<string, Mark>;
  rowLabels?: string[];
  colLabels?: string[];
}
export interface GNode {
  id: string;
  x: number;
  y: number;
  label?: string;
}
export interface GEdge {
  from: string;
  to: string;
  w?: number | string;
}
export interface GraphView {
  kind: 'graph';
  title: string;
  nodes: (GNode & { mark?: Mark; note?: string })[];
  edges: (GEdge & { mark?: Mark })[];
  directed: boolean;
}
export interface TNode {
  label: string;
  children: (TNode | null)[];
  mark?: Mark;
  note?: string;
}
export interface TreeView {
  kind: 'tree';
  title: string;
  root: TNode | null;
}
export interface PlotView {
  kind: 'plot';
  title: string;
  points: { x: number; y: number; c?: number; mark?: Mark; label?: string }[];
  lines: { x1: number; y1: number; x2: number; y2: number; c?: number; dash?: boolean }[];
  xr: [number, number];
  yr: [number, number];
}
export interface TextView {
  kind: 'text';
  title: string;
  text: string;
}
export type View = ArrayView | KvView | ListView | GridView | GraphView | TreeView | PlotView | TextView;

export interface Frame {
  line: number;
  note: string;
  vars: [string, string][];
  views: View[];
  ops: Record<string, number>;
}

/** Short, readable value for the variables panel. */
export function show(v: unknown, depth = 0): string {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v === Infinity ? '∞' : v === -Infinity ? '-∞' : String(Math.round(v * 1000) / 1000);
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'boolean') return String(v);
  if (depth > 2) return '…';
  if (Array.isArray(v)) {
    const inner = v.slice(0, 12).map((x) => show(x, depth + 1)).join(', ');
    return `[${inner}${v.length > 12 ? ', …' : ''}]`;
  }
  if (v instanceof Map) return `Map{${[...v].slice(0, 8).map(([k, x]) => `${show(k, depth + 1)}: ${show(x, depth + 1)}`).join(', ')}${v.size > 8 ? ', …' : ''}}`;
  if (v instanceof Set) return `Set{${[...v].slice(0, 10).map((x) => show(x, depth + 1)).join(', ')}${v.size > 10 ? ', …' : ''}}`;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('val' in o && ('left' in o || 'right' in o || 'next' in o)) return `node(${show(o.val, depth + 1)})`;
    const keys = Object.keys(o).slice(0, 8);
    return `{${keys.map((k) => `${k}: ${show(o[k], depth + 1)}`).join(', ')}${Object.keys(o).length > 8 ? ', …' : ''}}`;
  }
  return String(v);
}

type BinNode = { val: unknown; left?: BinNode | null; right?: BinNode | null } | null | undefined;

export class Tracer {
  /** Displayed line number that runs next; set by the prepared source before every recording line. */
  L = 0;
  on: boolean;
  frames: Frame[] = [];
  ops: Record<string, number> = {};
  stack: string[] = [];
  truncated = false;
  constructor(
    record = true,
    readonly max = 1500,
  ) {
    this.on = record;
  }
  /** Count an operation (comparisons, swaps, steps…). Counted even when frames are not recorded. */
  c(key = 'steps', n = 1) {
    this.ops[key] = (this.ops[key] ?? 0) + n;
  }
  /** Record a frame: a note, the variables to show, and any number of views. */
  s(note: string, vars?: Record<string, unknown> | null, ...views: (View | null)[]) {
    if (!this.on) return;
    if (this.frames.length >= this.max) {
      // Stop recording: the view builders now return null at once, and only the counters keep running.
      this.truncated = true;
      this.on = false;
      return;
    }
    const vs = views.filter((v): v is View => !!v);
    if (this.stack.length) vs.push({ kind: 'list', title: 'Call stack', items: [...this.stack].reverse(), style: 'stack', hi: 0 });
    this.frames.push({ line: this.L, note, vars: Object.entries(vars ?? {}).map(([k, v]) => [k, show(v)]), views: vs, ops: { ...this.ops } });
  }
  /** Same as s(), but highlights the line that just ran. */
  d(note: string, vars?: Record<string, unknown> | null, ...views: (View | null)[]) {
    this.s(note, vars, ...views);
  }
  /** Marks for a range of indexes. */
  r(lo: number, hi: number, mark: Mark = 'done'): Record<number, Mark> {
    const out: Record<number, Mark> = {};
    if (!this.on) return out;
    for (let k = lo; k <= hi; k++) out[k] = mark;
    return out;
  }
  /** Merges mark objects; later ones win. */
  m(...objs: (Record<string | number, Mark> | undefined | null | false)[]): Record<string, Mark> {
    if (!this.on) return {};
    return Object.assign({}, ...objs.filter(Boolean));
  }
  /** Marks for a list of keys (node ids, indexes or "i,j" cells). */
  ks(keys: Iterable<unknown>, mark: Mark = 'visited'): Record<string, Mark> {
    const out: Record<string, Mark> = {};
    if (!this.on) return out;
    for (const k of keys) out[String(k)] = mark;
    return out;
  }
  /** Scratch storage for drawings only (values computed so far, marks), so the shown code needs no extra variables. */
  private scratch: Record<string, Record<string, unknown>> = {};
  set(ns: string, key: string, value: unknown) {
    (this.scratch[ns] ??= {})[key] = value;
  }
  setMany(ns: string, keys: string[], value: unknown) {
    for (const k of keys) this.set(ns, k, value);
  }
  get<T = unknown>(ns: string): Record<string, T> {
    return (this.scratch[ns] ?? {}) as Record<string, T>;
  }
  push(label: string) {
    this.stack.push(label);
    this.c('calls');
  }
  pop() {
    this.stack.pop();
  }

  /* ---------- view builders (return null when not recording, so they cost nothing) ---------- */
  arr(title: string, values: ArrayLike<unknown>, o: { marks?: Record<number, Mark>; ptr?: Record<string, number | undefined>; bars?: boolean; range?: [number, number] } = {}): ArrayView | null {
    if (!this.on) return null;
    const ptr: Record<string, number> = {};
    for (const [k, v] of Object.entries(o.ptr ?? {})) if (typeof v === 'number' && v >= -1 && v <= values.length) ptr[k] = v;
    return { kind: 'array', title, values: Array.from(values, (x) => (x === undefined ? null : typeof x === 'number' || typeof x === 'string' ? x : x === null ? null : show(x))), marks: { ...(o.marks ?? {}) }, ptr, bars: !!o.bars, range: o.range };
  }
  map(title: string, m: Map<unknown, unknown> | Record<string, unknown> | Set<unknown>, hi?: unknown): KvView | null {
    if (!this.on) return null;
    const entries = m instanceof Map ? [...m] : m instanceof Set ? [...m].map((x) => [x, '✓'] as [unknown, unknown]) : Object.entries(m);
    return { kind: 'kv', title, entries: entries.slice(0, 40).map(([k, v]) => ({ key: typeof k === 'string' ? k : show(k), value: typeof v === 'string' ? v : show(v), mark: hi !== undefined && k === hi ? 'active' : undefined })) };
  }
  list(title: string, items: unknown[], style: 'stack' | 'queue' | 'list' = 'list', hi?: number): ListView | null {
    if (!this.on) return null;
    return { kind: 'list', title, items: items.slice(0, 40).map((x) => (typeof x === 'string' ? x : show(x))), style, hi };
  }
  grid(title: string, rows: ArrayLike<ArrayLike<unknown>>, o: { marks?: Record<string, Mark>; rowLabels?: string[]; colLabels?: string[] } = {}): GridView | null {
    if (!this.on) return null;
    const cell = (x: unknown) => (x === undefined || x === null ? null : typeof x === 'number' ? (Number.isFinite(x) ? Math.round(x * 100) / 100 : x > 0 ? '∞' : '-∞') : typeof x === 'string' ? x : x === true ? 'T' : x === false ? 'F' : show(x));
    return { kind: 'grid', title, rows: Array.from(rows, (r) => Array.from(r, cell)), marks: { ...(o.marks ?? {}) }, rowLabels: o.rowLabels, colLabels: o.colLabels };
  }
  graph(title: string, nodes: GNode[], edges: GEdge[], o: { marks?: Record<string, Mark>; edgeMarks?: Record<string, Mark>; notes?: Record<string, unknown>; directed?: boolean } = {}): GraphView | null {
    if (!this.on) return null;
    return {
      kind: 'graph',
      title,
      directed: !!o.directed,
      nodes: nodes.map((n) => ({ ...n, mark: o.marks?.[n.id], note: o.notes?.[n.id] === undefined ? undefined : show(o.notes[n.id]).replace(/^"|"$/g, '') })),
      edges: edges.map((e) => ({ ...e, mark: o.edgeMarks?.[`${e.from}-${e.to}`] ?? (o.directed ? undefined : o.edgeMarks?.[`${e.to}-${e.from}`]) })),
    };
  }
  /** Graph with nodes 0..n-1 (or the given ids) placed on a circle; edges are [from, to, weight?]. */
  cg(title: string, nodes: number | ArrayLike<unknown>, edges: ArrayLike<ArrayLike<unknown>>, o: { marks?: Record<string, Mark>; edgeMarks?: Record<string, Mark>; notes?: Record<string, unknown>; directed?: boolean } = {}): GraphView | null {
    if (!this.on) return null;
    const ids = typeof nodes === 'number' ? Array.from({ length: nodes }, (_, k) => String(k)) : Array.from(nodes, String);
    const N = ids.length;
    const pts = ids.map((id, k) => (N === 1 ? { id, x: 50, y: 35 } : { id, x: 50 + 42 * Math.cos(-Math.PI / 2 + (2 * Math.PI * k) / N), y: 35 + 29 * Math.sin(-Math.PI / 2 + (2 * Math.PI * k) / N) }));
    return this.graph(title, pts, Array.from(edges, (e) => ({ from: String(e[0]), to: String(e[1]), w: e.length > 2 ? (e[2] as number) : undefined })), o);
  }
  /** Trie of { next: { [char]: node }, end } nodes; nodes on the path are marked. */
  trie(title: string, root: { next: Record<string, unknown>; end?: boolean }, path = '', mark: Mark = 'active'): TreeView | null {
    if (!this.on) return null;
    type TN = { next: Record<string, TN>; end?: boolean };
    const conv = (n: TN, label: string, prefix: string, depth: number): TNode => ({
      label: n.end ? `${label}•` : label,
      mark: prefix && path.startsWith(prefix) ? mark : undefined,
      children: depth > 7 ? [] : Object.keys(n.next).sort().map((ch) => conv(n.next[ch], ch, prefix + ch, depth + 1)),
    });
    return { kind: 'tree', title, root: conv(root as TN, 'root', '', 0) };
  }
  /** Tree from nested arrays (leaves are values). Paths are "r", "r.0", "r.0.1"…; labels and notes are keyed by path. */
  nested(title: string, v: unknown, o: { marks?: Record<string, Mark>; labels?: Record<string, unknown>; notes?: Record<string, unknown> } = {}): TreeView | null {
    if (!this.on) return null;
    const conv = (x: unknown, path: string, dim: boolean): TNode => {
      const mark = dim ? 'dim' : o.marks?.[path];
      const kids = Array.isArray(x) ? x.map((c, k) => conv(c, `${path}.${k}`, mark === 'dim')) : [];
      const label = Array.isArray(x) ? (o.labels?.[path] === undefined ? '?' : show(o.labels[path])) : show(x);
      return { label, children: kids, mark, note: o.notes?.[path] === undefined ? undefined : String(o.notes[path]) };
    };
    return { kind: 'tree', title, root: conv(v, 'r', false) };
  }
  /** Linked list of { val, next } nodes drawn as cells. ptrs names nodes (null = past the end); marks colour the node a pointer names. */
  ll(title: string, head: unknown, ptrs: Record<string, unknown> = {}, marks: Record<string, Mark> = {}): ArrayView | null {
    if (!this.on) return null;
    type N = { val: unknown; next: N | null };
    const nodes: N[] = [];
    for (let n = head as N | null, k = 0; n && k < 40; n = n.next, k++) nodes.push(n);
    const ptr: Record<string, number> = {};
    const mk: Record<number, Mark> = {};
    for (const [name, node] of Object.entries(ptrs)) {
      const i = node === null ? nodes.length : nodes.indexOf(node as N);
      if (i < 0) continue;
      ptr[name] = i;
      if (marks[name] && i < nodes.length) mk[i] = marks[name];
    }
    return { kind: 'array', title, values: nodes.map((n) => (typeof n.val === 'number' || typeof n.val === 'string' ? n.val : show(n.val))), marks: mk, ptr, bars: false };
  }
  /** Binary heap stored in an array (children of i are 2i+1 and 2i+2); only the first size items. Marks by index. */
  heap(title: string, a: ArrayLike<unknown>, size: number = a.length, marks: Record<number, Mark> = {}): TreeView | null {
    if (!this.on) return null;
    const conv = (i: number): TNode | null => {
      if (i >= size) return null;
      const kids = [conv(2 * i + 1), conv(2 * i + 2)];
      return { label: String(a[i]), mark: marks[i], children: kids[0] || kids[1] ? kids : [] };
    };
    return { kind: 'tree', title, root: conv(0) };
  }
  /** Binary tree from { val, left, right } nodes. Marks and notes are keyed by node value. */
  btree(title: string, root: BinNode, o: { marks?: Record<string, Mark>; notes?: Record<string, unknown> } = {}): TreeView | null {
    if (!this.on) return null;
    const conv = (n: BinNode, depth: number): TNode | null => {
      if (!n || depth > 8) return null;
      const key = String(n.val);
      const kids = [conv(n.left, depth + 1), conv(n.right, depth + 1)];
      return { label: key, children: kids[0] || kids[1] ? kids : [], mark: o.marks?.[key], note: o.notes?.[key] === undefined ? undefined : show(o.notes[key]) };
    };
    return { kind: 'tree', title, root: conv(root, 0) };
  }
  /** Any tree given as nested { label, children } (tries, recursion trees). */
  tree(title: string, root: TNode | null): TreeView | null {
    if (!this.on) return null;
    return { kind: 'tree', title, root };
  }
  plot(title: string, p: { points?: PlotView['points']; lines?: PlotView['lines']; xr: [number, number]; yr: [number, number] }): PlotView | null {
    if (!this.on) return null;
    return { kind: 'plot', title, points: (p.points ?? []).map((x) => ({ ...x })), lines: (p.lines ?? []).map((x) => ({ ...x })), xr: p.xr, yr: p.yr };
  }
  /** Scatter plot whose axes fit the points. eq draws lines a·x + b·y + c = 0 across the plot. */
  scatter(title: string, points: PlotView['points'], o: { lines?: PlotView['lines']; eq?: { a: number; b: number; c: number; color?: number }[] } = {}): PlotView | null {
    if (!this.on) return null;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const span = (v: number[]): [number, number] => {
      if (!v.length) return [0, 1];
      const lo = Math.min(...v);
      const hi = Math.max(...v);
      const pad = hi - lo ? (hi - lo) * 0.1 : 1;
      return [lo - pad, hi + pad];
    };
    const [x0, x1] = span(xs);
    const [y0, y1] = span(ys);
    const lines = [...(o.lines ?? [])];
    for (const e of o.eq ?? []) {
      if (Math.abs(e.b) > 1e-9) lines.push({ x1: x0, y1: -(e.a * x0 + e.c) / e.b, x2: x1, y2: -(e.a * x1 + e.c) / e.b, c: e.color });
      else if (Math.abs(e.a) > 1e-9) lines.push({ x1: -e.c / e.a, y1: y0, x2: -e.c / e.a, y2: y1, c: e.color });
    }
    return { kind: 'plot', title, points: points.map((p) => ({ ...p })), lines, xr: [x0, x1], yr: [y0, y1] };
  }
  text(title: string, text: string): TextView | null {
    if (!this.on) return null;
    return { kind: 'text', title, text };
  }
}

export interface Prepared {
  /** Code shown to the reader (recording lines removed). */
  display: string;
  /** Source with recording lines tagged with their display line, ready to compile. */
  instrumented: string;
  lines: number;
}

const T_LINE = /^\s*t\.\w+\(.*\);\s*$/;
/** Splits a source into displayed code and instrumented code. Recording lines must be whole lines. */
export function prepare(src: string): Prepared {
  const raw = src.replace(/^\n+|\s+$/g, '').split('\n');
  const display: string[] = [];
  const target: number[] = raw.map(() => 0);
  let pending: number[] = [];
  raw.forEach((line, k) => {
    if (T_LINE.test(line) && /^\s*t\.d\(/.test(line)) target[k] = Math.max(1, display.length);
    else if (T_LINE.test(line)) pending.push(k);
    else {
      display.push(line);
      for (const p of pending) target[p] = display.length;
      pending = [];
    }
  });
  for (const p of pending) target[p] = display.length;
  const instrumented = raw.map((line, k) => (T_LINE.test(line) ? line.replace(/^(\s*)t\./, `$1t.L = ${target[k]}; t.`) : line)).join('\n');
  return { display: display.join('\n'), instrumented, lines: display.length };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Solve = (...args: any[]) => any;
const cache = new Map<string, Prepared>();
export const prepared = (src: string) => {
  let p = cache.get(src);
  if (!p) {
    p = prepare(src);
    cache.set(src, p);
  }
  return p;
};
/** Compiles the instrumented source into a `solve` bound to a tracer. */
export function compile(src: string, t: Tracer): Solve {
  return new Function('t', `"use strict";\n${prepared(src).instrumented}\nreturn solve;`)(t) as Solve;
}
/** Compiles the displayed code (no tracer at all): what the smoke test checks for correctness. */
export function compileDisplay(src: string): Solve {
  return new Function(`"use strict";\n${prepared(src).display}\nreturn solve;`)() as Solve;
}
export const clone = <T,>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));

/** Runs with recording: frames for the player, and the result. */
export function traceRun(src: string, args: unknown[], max = 1500) {
  const t = new Tracer(true, max);
  const solve = compile(src, t);
  let result: unknown;
  let error: string | undefined;
  try {
    result = solve(...clone(args));
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  return { frames: t.frames, result, error, ops: t.ops, truncated: t.truncated };
}
/** Runs without frames, only counting operations: used for best/worst case and approach comparisons. */
export function countRun(src: string, args: unknown[]) {
  const t = new Tracer(false);
  const solve = compile(src, t);
  const result = solve(...clone(args));
  return { ops: t.ops, result };
}
export const totalOps = (ops: Record<string, number>, key?: string) => (key ? ops[key] ?? 0 : Object.entries(ops).filter(([k]) => k !== 'calls').reduce((s, [, v]) => s + v, 0) || ops.calls || 0);

/** Seeded random numbers for inputs. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export const randArray = (r: () => number, n: number, lo = 1, hi = 99) => Array.from({ length: n }, () => randInt(r, lo, hi));
