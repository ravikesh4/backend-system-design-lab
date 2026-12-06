/**
 * Runs every action of every lab under every select setting, in Node, and
 * checks that nothing throws and every packet points at a real node.
 * Usage: npm run smoke [-- lab-id]
 */
import { LabRuntime } from '../src/engine/runtime';
import { loadSql } from '../src/engine/sim/sql';
import type { Input, Lab } from '../src/engine/types';
import { labs } from '../src/labs';
import { COMPONENTS } from '../src/labs/explain/components';
import { SERVICES } from '../src/cloud/services';
import { checkAlgo } from './smoke-algo';
import { checkExercises } from './smoke-exercises';
import { checkInterview } from './smoke-interview';
import { checkLld } from './smoke-lld';
import { checkStudio } from './smoke-studio';
import { INTERVIEW } from '../src/labs/interview';

const only = process.argv[2];
let failures = 0;
let runs = 0;
let steps = 0;

function defaults(fields: { name: string; default?: string; options?: string[] }[] = []): Input {
  return Object.fromEntries(fields.map((f) => [f.name, f.default ?? f.options?.[0] ?? '']));
}

async function exercise(lab: Lab, settings: Input, label: string) {
  const rt = new LabRuntime(lab);
  Object.assign(rt.settings, settings);
  await rt.init();
  if (!rt.ready) throw new Error(`init failed: ${rt.error}`);
  const first = rt.snapshot();
  const ex = lab.explain;
  if (lab.id.startsWith('cloud-')) {
    for (const nd of first.nodeDefs) if (!COMPONENTS[nd.kind]) throw new Error(`no component description for kind "${nd.kind}"`);
  } else if (!ex || !ex.what || !ex.how.length || !ex.real.length || !ex.mistakes.length || !Object.keys(ex.terms).length) throw new Error('missing or incomplete explanation');
  if (!lab.id.startsWith('cloud-')) {
    const iv = ex?.interview ?? [];
    if (iv.length < 4) throw new Error(`only ${iv.length} interview questions (need 4)`);
    for (const x of iv) if (!x.q.trim() || x.a.trim().length < 80) throw new Error(`interview answer too short: "${x.q}"`);
  }
  for (const id of Object.keys(ex?.parts ?? {}))
    if (!first.nodeDefs.some((nd) => nd.id === id)) throw new Error(`explain.parts refers to unknown node "${id}"`);
  for (const nd of first.nodeDefs) if (!COMPONENTS[nd.kind]) throw new Error(`no component description for kind "${nd.kind}"`);
  for (let round = 0; round < 2; round++) {
    for (const a of lab.actions) {
      const tr = await rt.run(a, defaults(a.fields));
      runs++;
      steps += tr.steps.length;
      for (const [k, s] of tr.steps.entries()) {
        if (s.caption.startsWith('Lab error')) throw new Error(`${a.id}: ${s.caption}`);
        const ids = new Set(s.snap.nodeDefs.map((nd) => nd.id));
        for (const p of s.packets)
          for (const id of [p.from, p.to]) if (!ids.has(id)) throw new Error(`${a.id} step ${k + 1}: unknown node "${id}"`);
        for (const id of s.at) if (!ids.has(id)) throw new Error(`${a.id} step ${k + 1}: unknown work node "${id}"`);
      }
      rt.tick();
    }
  }
  void label;
}

await loadSql();
const cloudLabs = SERVICES.map((s) => s.lab);
for (const lab of [...labs, ...cloudLabs]) {
  if (only && lab.id !== only) continue;
  const base = defaults(lab.settings);
  const variants: [string, Input][] = [['defaults', base]];
  for (const f of lab.settings ?? [])
    for (const o of (f.type === 'select' ? f.options ?? [] : []).slice(1)) variants.push([`${f.name}=${o}`, { ...base, [f.name]: o }]);
  for (const [label, s] of variants) {
    try {
      await exercise(lab, s, label);
    } catch (e) {
      failures++;
      console.error(`✖ ${lab.id} [${label}]: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (!failures) process.stdout.write('.');
}
for (const id of Object.keys(INTERVIEW)) if (!labs.some((l) => l.id === id)) {
  failures++;
  console.error(`✖ interview Q&A for unknown lab "${id}"`);
}
const studio = only ? null : checkStudio();
const iv = only ? null : checkInterview();
const ex = only ? null : await checkExercises();
const lld = only ? null : checkLld();
const algo = only ? null : await checkAlgo();
if (lld) {
  for (const x of lld.failures.slice(0, 40)) console.error(`✖ ${x}`);
  failures += lld.failures.length;
}
if (algo) {
  for (const x of algo.failures.slice(0, 40)) console.error(`✖ ${x}`);
  failures += algo.failures.length;
}
if (ex) {
  for (const x of ex.failures.slice(0, 40)) console.error(`✖ ${x}`);
  failures += ex.failures.length;
}
if (iv) {
  for (const x of iv.failures.slice(0, 40)) console.error(`✖ interview: ${x}`);
  failures += iv.failures.length;
}
if (studio) {
  for (const f of [...new Set([...studio.failures, ...studio.guidedWithErrors])].slice(0, 40)) console.error(`✖ studio: ${f}`);
  failures += studio.failures.length + studio.guidedWithErrors.length;
}
console.log(`\n${labs.length} backend labs + ${cloudLabs.length} cloud services, ${runs} action runs, ${steps} steps, ${failures} failures`);
if (studio) console.log(`studio: ${studio.designs} designs simulated (${studio.guided} guided-setup answer combinations), ${studio.traces} animations, ${studio.steps} steps`);
if (iv) console.log(`interview: ${iv.questions} design questions, ${iv.labQA} lab Q&A, ${iv.cloudQA} cloud Q&A, ${iv.incidents} incident drills, ${iv.postmortems} postmortems`);
if (ex) console.log(`build it: ${ex.exercises} exercises, ${ex.tests} tests run against every reference solution and starter`);
if (algo) console.log(`algorithms: ${algo.items} items (${Object.entries(algo.bySection).map(([k, v]) => `${k} ${v}`).join(', ')}), ${algo.approaches} approaches, ${algo.runs} checked runs, ${algo.frames} recorded steps`);
if (lld) console.log(`low-level design: ${lld.designs} designs (${lld.scenarios} code scenarios), ${lld.reviews} API and design doc reviews`);
process.exit(failures ? 1 : 0);
