/**
 * Checks for the algorithms section: the displayed code of every approach returns the expected
 * answer for every example, the recorded run agrees with it, approaches agree with each other on
 * random inputs, the best/worst case measurements run, and every link and id resolves.
 */
import { COMPANY_NOTES } from '../src/algo/companies';
import { ITEMS, SECTIONS } from '../src/algo';
import { growth, normalize, presetSize, runDisplay, same, traceItem } from '../src/algo/run';
import { prepared, rng } from '../src/algo/trace';
import { testsFor } from '../src/algo/tests';
import { runHere } from '../src/exercises/harness';

export interface AlgoReport {
  failures: string[];
  items: number;
  approaches: number;
  runs: number;
  frames: number;
  bySection: Record<string, number>;
}

const fmt = (x: unknown) => {
  const s = JSON.stringify(x);
  return s === undefined ? String(x) : s.length > 160 ? `${s.slice(0, 160)}…` : s;
};

export async function checkAlgo(only?: string): Promise<AlgoReport> {
  const f: string[] = [];
  const ids = new Set<string>();
  let approaches = 0;
  let runs = 0;
  let frames = 0;
  for (const x of ITEMS) {
    if (ids.has(x.id)) f.push(`${x.id}: duplicate id`);
    ids.add(x.id);
  }
  for (const x of ITEMS) {
    if (only && x.id !== only) continue;
    const at = `algo ${x.id}`;
    if (!SECTIONS.some((s) => s.id === x.section)) f.push(`${at}: unknown section ${x.section}`);
    if (!x.idea.length || !x.summary || !x.examples.length || !x.approaches.length) f.push(`${at}: needs a summary, idea steps, examples and an approach`);
    if (x.section !== 'algorithms' && (!x.statement?.length || !x.source)) f.push(`${at}: problems need a statement and a source link`);
    if (x.source && !/^https:\/\//.test(x.source.url)) f.push(`${at}: source must be an https URL`);
    if (x.section !== 'algorithms' && x.approaches.length > 1 && !x.gen) f.push(`${at}: several approaches but no gen() to compare them`);
    for (const r of x.related ?? []) if (!ITEMS.some((y) => y.id === r)) f.push(`${at}: related id "${r}" does not exist`);
    for (const [k, e] of x.examples.entries()) if (e.args.length !== x.params.length) f.push(`${at}: example ${k + 1} has ${e.args.length} args for ${x.params.length} params`);
    for (const [a, ap] of x.approaches.entries()) {
      approaches++;
      const p = prepared(ap.src);
      const name = `${at} [${ap.name}]`;
      if (/\bt\.\w+\(/.test(p.display)) f.push(`${name}: a recording call is left in the displayed code (recording lines must be whole lines)`);
      if (!/function solve\(/.test(p.display)) f.push(`${name}: no function solve(...)`);
      const inputs: { label: string; args: unknown[]; out?: unknown }[] = x.examples.map((e, k) => ({ label: `example ${k + 1}`, args: e.args, out: e.out }));
      const pn = presetSize(x);
      for (const c of x.cases ?? []) inputs.push({ label: `case "${c.label}"`, args: c.make(pn, rng(5)) });
      if (x.gen) inputs.push({ label: 'random input', args: x.gen(pn, rng(11)) });
      for (const inp of inputs) {
        runs++;
        let shown: unknown;
        try {
          shown = normalize(x, runDisplay(x, a, inp.args));
        } catch (e) {
          f.push(`${name} ${inp.label}: displayed code throws: ${e instanceof Error ? e.message : e}`);
          continue;
        }
        if (inp.out !== undefined && !same(shown, normalize(x, inp.out))) f.push(`${name} ${inp.label}: returned ${fmt(shown)}, expected ${fmt(normalize(x, inp.out))}`);
        const tr = traceItem(x, a, inp.args);
        frames += tr.frames.length;
        if (tr.error) f.push(`${name} ${inp.label}: recorded run throws: ${tr.error}`);
        else if (!same(normalize(x, tr.result), shown)) f.push(`${name} ${inp.label}: recorded run returned ${fmt(tr.result)} but the displayed code returned ${fmt(shown)}`);
        if (!tr.frames.length) f.push(`${name} ${inp.label}: no steps recorded`);
        for (const fr of tr.frames)
          if (fr.line < 1 || fr.line > p.lines) {
            f.push(`${name} ${inp.label}: a step highlights line ${fr.line} of ${p.lines}`);
            break;
          }
      }
    }
    if (x.gen && x.approaches.length > 1)
      for (const n of x.sizes ? x.sizes.slice(0, 3) : [5, 9, 14]) {
        const args = x.gen(n, rng(n * 7 + 1));
        let first: unknown;
        for (let a = 0; a < x.approaches.length; a++) {
          try {
            const out = normalize(x, runDisplay(x, a, args));
            if (a === 0) first = out;
            else if (!same(out, first)) f.push(`${at}: "${x.approaches[a].name}" returned ${fmt(out)} but "${x.approaches[0].name}" returned ${fmt(first)} for ${fmt(args)}`);
          } catch (e) {
            f.push(`${at}: "${x.approaches[a].name}" throws on a random input of size ${n}: ${e instanceof Error ? e.message : e}`);
          }
        }
      }
    if (x.cases?.length || (x.gen && x.approaches.length > 1)) {
      try {
        const g = growth(x);
        const last = g.rows[g.rows.length - 1];
        if (!last || last.values.some((v) => v === null)) f.push(`${at}: the growth measurement fails for some column`);
        else if (x.cases?.length) {
          if ((last.values[last.values.length - 1] as number) < (last.values[0] as number)) f.push(`${at}: the last case ("${x.cases[x.cases.length - 1].label}") should cost at least as much as the first`);
        } else {
          const best = x.best ?? x.approaches.length - 1;
          if ((last.values[best] as number) > (last.values[0] as number)) f.push(`${at}: the recommended approach does more work than "${x.approaches[0].name}" at n = ${last.n}`);
        }
      } catch (e) {
        f.push(`${at}: growth throws: ${e instanceof Error ? e.message : e}`);
      }
    }
    const best = x.best ?? x.approaches.length - 1;
    const res = await runHere(prepared(x.approaches[best].src).display, testsFor(x));
    if (res.error) f.push(`${at}: "write it yourself" tests fail to load with the reference code: ${res.error}`);
    for (const r of res.results) if (!r.pass) f.push(`${at}: "write it yourself" test fails with the reference code: ${r.name}: ${r.message}`);
  }
  for (const c of COMPANY_NOTES) {
    for (const id of c.practice) if (!ids.has(id)) f.push(`company ${c.id}: practice id "${id}" does not exist`);
    for (const [, url] of c.sources) if (!/^https:\/\//.test(url)) f.push(`company ${c.id}: source must be https`);
  }
  const bySection = Object.fromEntries(SECTIONS.map((s) => [s.id, ITEMS.filter((x) => x.section === s.id).length]));
  return { failures: f, items: ITEMS.length, approaches, runs, frames, bySection };
}

if (process.argv[1]?.endsWith('smoke-algo.ts')) {
  const r = await checkAlgo(process.argv[2]);
  for (const x of r.failures) console.log('✖', x);
  console.log(`algorithms: ${r.items} items (${Object.entries(r.bySection).map(([k, v]) => `${k} ${v}`).join(', ')}), ${r.approaches} approaches, ${r.runs} runs, ${r.frames} recorded steps, ${r.failures.length} failures`);
  process.exit(r.failures.length ? 1 : 0);
}
