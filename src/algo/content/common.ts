import { randArray, randInt } from '../trace';
import type { CaseDef } from '../types';

/** Shared input builders for the content files. */
export const ascending = (n: number) => Array.from({ length: n }, (_, k) => k + 1);
export const descending = (n: number) => Array.from({ length: n }, (_, k) => n - k);
export const randomArr = (lo = 1, hi = 99) => (n: number, r: () => number) => [randArray(r, n, lo, hi)];
export const sortedCase = (label: string, why: string): CaseDef => ({ label, why, make: (n) => [ascending(n)] });
export const reversedCase = (label: string, why: string): CaseDef => ({ label, why, make: (n) => [descending(n)] });
export const randomCase = (label = 'Average: random order', why = 'Values in random order: the typical case.', lo = 1, hi = 99): CaseDef => ({ label, why, make: (n, r) => [randArray(r, n, lo, hi)] });
export const equalCase = (label: string, why: string): CaseDef => ({ label, why, make: (n) => [Array.from({ length: n }, () => 7)] });
/** A random string of n letters from the first k letters of the alphabet. */
export const randWord = (r: () => number, n: number, k = 4) => Array.from({ length: n }, () => String.fromCharCode(97 + randInt(r, 0, k - 1))).join('');
/** Random sorted array of distinct values. */
export const sortedDistinct = (r: () => number, n: number) => {
  const out: number[] = [];
  let v = randInt(r, -5, 5);
  for (let k = 0; k < n; k++) out.push((v += randInt(r, 1, 4)));
  return out;
};
/** Sorts an array of arrays (or values) so answers in any order compare equal. */
export const SORT_ALL = '(x) => (Array.isArray(x) ? x.map((y) => (Array.isArray(y) ? [...y].sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)) : y)).sort((a, b) => (JSON.stringify(a) > JSON.stringify(b) ? 1 : -1)) : x)';
export const SORT_FLAT = '(x) => (Array.isArray(x) ? [...x].sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)) : x)';
export const ROUND2 = '(x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)))';
