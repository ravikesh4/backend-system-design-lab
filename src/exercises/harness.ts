/**
 * Test harness for the build-it exercises. It is plain JavaScript source, not compiled code, so the
 * browser (inside a Web Worker) and the Node smoke test run exactly the same thing.
 *
 * `__run(code, tests, onEvent)` evaluates the user's code and then the exercise tests in a block
 * (so test helpers cannot clash with the user's names), then runs every registered test in order. Tests can be async. Helpers available to both:
 * test, eq, ok, near, throws, hash, rand and a console that records output.
 */
export const HARNESS = String.raw`
function __fmt(v) {
  if (v === undefined) return 'undefined';
  if (typeof v === 'bigint') return v + 'n';
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'function') return 'a function';
  if (v instanceof Map) return 'Map(' + v.size + ')';
  if (v instanceof Set) return 'Set(' + v.size + ')';
  try {
    const s = JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x + 'n' : x === undefined ? '(undefined)' : x));
    return s === undefined ? String(v) : s.length > 160 ? s.slice(0, 157) + '...' : s;
  } catch (e) {
    return String(v);
  }
}
function __eq(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => __eq(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => __eq(a[k], b[k]));
}
async function __run(code, tests, onEvent) {
  const emit = onEvent || (() => {});
  class Fail extends Error {}
  const registered = [];
  const test = (name, fn) => registered.push({ name, fn });
  const pre = (msg) => (msg ? msg + ': ' : '');
  const eq = (actual, expected, msg) => {
    if (!__eq(actual, expected)) throw new Fail(pre(msg) + 'expected ' + __fmt(expected) + ', got ' + __fmt(actual));
  };
  const ok = (cond, msg) => {
    if (!cond) throw new Fail(msg || 'expected a true value, got ' + __fmt(cond));
  };
  const near = (actual, expected, tol, msg) => {
    if (typeof actual !== 'number' || !(Math.abs(actual - expected) <= tol)) throw new Fail(pre(msg) + 'expected ' + expected + ' (within ' + tol + '), got ' + __fmt(actual));
  };
  const throws = (fn, msg) => {
    let threw = false;
    try {
      fn();
    } catch (e) {
      threw = true;
    }
    if (!threw) throw new Fail(msg || 'expected an error to be thrown');
  };
  /** FNV-1a with a seed and a final mix: an unsigned 32-bit integer, the same everywhere. */
  const hash = (str, seed = 0) => {
    let h = (2166136261 ^ Math.imul(seed + 1, 2654435761)) >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
  /** A seeded random number generator, so tests are the same on every run. */
  const rand = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const logs = [];
  const say = (...args) => {
    if (logs.length < 200) logs.push(args.map((a) => (typeof a === 'string' ? a : __fmt(a))).join(' '));
    else if (logs.length === 200) logs.push('(more output hidden)');
  };
  const console = { log: say, info: say, warn: say, error: say, debug: say };
  try {
    new Function('"use strict";\n' + code);
  } catch (e) {
    const msg = String(e && e.message);
    const unclosed = msg.indexOf("Unexpected token ')'") >= 0 || msg.indexOf('end of input') >= 0;
    return { error: 'Syntax error in your code: ' + msg + (unclosed ? '. A bracket or brace is probably not closed.' : ''), results: [], logs };
  }
  let fn;
  try {
    fn = new Function('test', 'eq', 'ok', 'near', 'throws', 'hash', 'rand', 'console', '"use strict";\n' + code + '\n;\n{\n' + tests + '\n}');
  } catch (e) {
    return { error: 'Syntax error: ' + (e && e.message), results: [], logs };
  }
  try {
    fn(test, eq, ok, near, throws, hash, rand, console);
  } catch (e) {
    return { error: 'Your code threw while loading: ' + (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e)), results: [], logs };
  }
  const results = [];
  for (const t of registered) {
    emit({ type: 'start', name: t.name });
    const t0 = Date.now();
    let r;
    try {
      await t.fn();
      r = { name: t.name, pass: true, ms: Date.now() - t0 };
    } catch (e) {
      const message = e instanceof Fail ? e.message : (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e));
      r = { name: t.name, pass: false, message, ms: Date.now() - t0 };
    }
    results.push(r);
    emit({ type: 'result', result: r, logs: logs.slice() });
  }
  return { results, logs };
}
`;

export interface TestResult {
  name: string;
  pass: boolean;
  message?: string;
  ms: number;
}
export interface RunResult {
  results: TestResult[];
  logs: string[];
  error?: string;
  /** Name of the test that was running when the time limit hit. */
  timedOut?: string;
  ms: number;
}

/** Runs in the current process. Used by the Node smoke test; no time limit. */
export async function runHere(code: string, tests: string): Promise<RunResult> {
  const run = new Function(`${HARNESS}\nreturn __run;`)() as (c: string, t: string) => Promise<Omit<RunResult, 'ms'>>;
  const t0 = Date.now();
  const out = await run(code, tests);
  return { ...out, ms: Date.now() - t0 };
}
