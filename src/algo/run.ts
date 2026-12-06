import { clone, compile, compileDisplay, rng, totalOps, Tracer, type Frame } from './trace';
import type { Item, ParamType } from './types';

/* LeetCode-style data structures: trees and lists arrive as arrays and are built before the call. */
export interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}
export interface ListNode {
  val: number;
  next: ListNode | null;
}
/** Level-order array (null = missing child) → binary tree. */
export function buildTree(a: (number | null)[]): TreeNode | null {
  if (!a.length || a[0] === null) return null;
  const root: TreeNode = { val: a[0] as number, left: null, right: null };
  const q = [root];
  let i = 1;
  while (q.length && i < a.length) {
    const n = q.shift()!;
    if (i < a.length && a[i] !== null) q.push((n.left = { val: a[i] as number, left: null, right: null }));
    i++;
    if (i < a.length && a[i] !== null) q.push((n.right = { val: a[i] as number, left: null, right: null }));
    i++;
  }
  return root;
}
export function treeToArray(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const q: (TreeNode | null)[] = [root];
  while (q.length) {
    const n = q.shift()!;
    out.push(n ? n.val : null);
    if (n) q.push(n.left, n.right);
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out;
}
export function buildList(a: number[]): ListNode | null {
  let head: ListNode | null = null;
  for (let i = a.length - 1; i >= 0; i--) head = { val: a[i], next: head };
  return head;
}
export function listToArray(h: ListNode | null): number[] {
  const out: number[] = [];
  for (let n = h, k = 0; n && k < 10000; n = n.next, k++) out.push(n.val);
  return out;
}
const isTree = (x: unknown): x is TreeNode => !!x && typeof x === 'object' && 'val' in x && ('left' in x || 'right' in x);
const isList = (x: unknown): x is ListNode => !!x && typeof x === 'object' && 'val' in x && 'next' in x;

export function toArgs(item: Item, args: unknown[]): unknown[] {
  const types = item.types ?? [];
  return clone(args).map((a, k) => convertIn(types[k] ?? 'json', a));
}
function convertIn(t: ParamType, a: unknown) {
  if (t === 'tree') return buildTree(a as (number | null)[]);
  if (t === 'list') return buildList(a as number[]);
  if (t === 'lists') return (a as number[][]).map(buildList);
  return a;
}
/** Results that are trees or lists are shown as arrays. */
export function fromResult(x: unknown): unknown {
  if (x === null || x === undefined) return x;
  if (isTree(x)) return treeToArray(x);
  if (isList(x)) return listToArray(x);
  return x;
}

export const normalize = (item: Item, x: unknown): unknown => {
  const v = fromResult(x);
  if (!item.norm) return v;
  return (new Function(`return (${item.norm});`)() as (y: unknown) => unknown)(clone(v));
};
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface TraceResult {
  frames: Frame[];
  result: unknown;
  error?: string;
  ops: Record<string, number>;
  truncated: boolean;
  ms: number;
}
export function traceItem(item: Item, approach: number, args: unknown[], max = 1500): TraceResult {
  const t = new Tracer(true, max);
  const t0 = performance.now();
  let result: unknown;
  let error: string | undefined;
  try {
    const solve = compile(item.approaches[approach].src, t);
    result = fromResult(solve(...toArgs(item, args)));
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  return { frames: t.frames, result, error, ops: t.ops, truncated: t.truncated, ms: performance.now() - t0 };
}
export function countItem(item: Item, approach: number, args: unknown[]) {
  const t = new Tracer(false);
  const solve = compile(item.approaches[approach].src, t);
  const result = fromResult(solve(...toArgs(item, args)));
  return { ops: t.ops, total: totalOps(t.ops, item.metric), result };
}
/** The displayed code alone (no tracer): used by the checks to prove the shown code is correct. */
export function runDisplay(item: Item, approach: number, args: unknown[]) {
  return fromResult(compileDisplay(item.approaches[approach].src)(...toArgs(item, args)));
}

/** Input size for the preset cases and random input: small for exponential algorithms. */
export const presetSize = (item: Item) => Math.min(8, item.sizes?.[0] ?? 8);

export interface GrowthRow {
  n: number;
  values: (number | null)[];
}
/** Operation counts for each case (algorithms) or each approach (problems) as n grows. */
export function growth(item: Item): { labels: string[]; rows: GrowthRow[]; note?: string } {
  const sizes = item.sizes ?? [8, 16, 32, 64, 128];
  const best = item.best ?? item.approaches.length - 1;
  if (item.cases?.length) {
    const labels = item.cases.map((c) => c.label);
    const rows = sizes.map((n) => ({ n, values: item.cases!.map((c, k) => safeCount(item, best, c.make(n, rng(n * 31 + k)))) }));
    return { labels, rows };
  }
  if (item.gen && item.approaches.length > 1) {
    const labels = item.approaches.map((a) => a.name);
    const rows = sizes.map((n) => {
      const args = item.gen!(n, rng(n * 17 + 3));
      return { n, values: item.approaches.map((_, k) => safeCount(item, k, args)) };
    });
    return { labels, rows };
  }
  return { labels: [], rows: [] };
}
function safeCount(item: Item, approach: number, args: unknown[]) {
  try {
    return countItem(item, approach, args).total;
  } catch {
    return null;
  }
}
/** "×2 n → ×4 work" style reading of a growth row pair. */
export function growthHint(rows: GrowthRow[], col: number): string {
  const r = rows.filter((x) => x.values[col] !== null && (x.values[col] as number) > 0);
  if (r.length < 2) return '';
  const a = r[r.length - 2];
  const b = r[r.length - 1];
  const ratio = (b.values[col] as number) / (a.values[col] as number);
  const nRatio = b.n / a.n;
  if (Math.abs(nRatio - 2) > 0.01) return `×${ratio.toFixed(1)} work for ×${nRatio.toFixed(1)} input`;
  const shape = ratio < 1.15 ? 'about constant or logarithmic' : ratio < 2.3 ? 'about linear or n log n' : ratio < 5 ? 'about quadratic' : ratio < 10 ? 'about cubic' : 'exponential';
  return `doubling n multiplies the work by ${ratio.toFixed(1)}: ${shape}`;
}
