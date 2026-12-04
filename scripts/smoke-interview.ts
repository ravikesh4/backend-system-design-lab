/**
 * Checks for the interview prep content: every question is complete, every link points at
 * something that exists, and every cloud category and service has interview questions.
 */
import { CLOUD_CATEGORIES } from '../src/cloud/catalog';
import { CATEGORY_QA, serviceQA } from '../src/cloud/interview';
import { SERVICES } from '../src/cloud/services';
import { INCIDENTS, POSTMORTEMS } from '../src/incidents/data';
import { COMPANIES, CONCEPTS, FRAMEWORK, SHEETS } from '../src/interview/content';
import { estimate } from '../src/interview/estimate';
import { themeQuestion } from '../src/interview/themes';
import { QUESTION, QUESTIONS } from '../src/interview/questions';
import { labs } from '../src/labs';
import { LAB_LEVEL, LAB_PREREQS, LEVELS } from '../src/progress/levels';
import { buildPath, nextSteps } from '../src/interview/Progress';
import { offlineFollowUp, offlineReview, referenceFor, STEPS } from '../src/interview/review';
import { TEMPLATES } from '../src/studio/templates';

export interface InterviewReport {
  failures: string[];
  questions: number;
  labQA: number;
  cloudQA: number;
  incidents: number;
  postmortems: number;
}

const bad = (s: string) => /undefined|NaN|\[object /.test(s);

export function checkInterview(): InterviewReport {
  const f: string[] = [];
  const labIds = new Set(labs.map((l) => l.id));
  const svcIds = new Set(SERVICES.map((s) => s.id));
  const tplIds = new Set(TEMPLATES.map((t) => t.id));
  const ref = (r: string) => (r.startsWith('cloud:') ? svcIds.has(r.slice(6)) : labIds.has(r));

  const seen = new Set<string>();
  for (const q of QUESTIONS) {
    const where = `question ${q.id}`;
    if (seen.has(q.id)) f.push(`${where}: duplicate id`);
    seen.add(q.id);
    const need: [string, number, number][] = [
      ['clarify', q.clarify.length, 2],
      ['functional', q.functional.length, 2],
      ['nonFunctional', q.nonFunctional.length, 2],
      ['entities', q.entities.length, 1],
      ['api', q.api.length, 1],
      ['design', q.design.length, 3],
      ['deepDives', q.deepDives.length, 1],
      ['followUps', q.followUps.length, 1],
      ['notes', q.notes.length, 3],
      ['labs', q.labs.length, 1],
    ];
    for (const [k, n, min] of need) if (n < min) f.push(`${where}: ${k} has ${n} items (need ${min})`);
    for (const d of q.deepDives) if (d.options.length < 2 || !d.choice) f.push(`${where}: deep dive "${d.topic}" needs 2+ options and a choice`);
    for (const r of q.labs) if (!ref(r)) f.push(`${where}: unknown lab or service "${r}"`);
    if (q.template && !tplIds.has(q.template)) f.push(`${where}: unknown studio example "${q.template}"`);
    if (q.estimate) for (const l of estimate(q.estimate)) if (bad(l.value) || bad(l.formula)) f.push(`${where}: estimate line "${l.label}" = ${l.value}`);
    const text = [q.prompt, ...q.clarify, ...q.functional, ...q.nonFunctional, ...q.design, ...q.notes, ...q.deepDives.flatMap((d) => [d.problem, d.choice, ...d.options]), ...q.followUps.flatMap((x) => [x.q, x.a])].join(' ');
    if (bad(text)) f.push(`${where}: text contains undefined/NaN`);
  }
  for (const g of CONCEPTS) for (const c of g.items) for (const id of c.labs) if (!labIds.has(id)) f.push(`concept "${c.name}": unknown lab "${id}"`);
  for (const c of COMPANIES) for (const t of c.themes) {
    const qid = themeQuestion(t);
    if (qid && !QUESTION.has(qid)) f.push(`company ${c.id}: theme "${t}" links to unknown question "${qid}"`);
  }
  if (FRAMEWORK.reduce((s, x) => s + x.minutes, 0) > 50) f.push('framework timings add up to more than 50 minutes');
  for (const s of SHEETS) for (const r of s.rows) if (r.length !== s.head.length) f.push(`cheat sheet ${s.id}: row "${r[0]}" has ${r.length} cells, header has ${s.head.length}`);

  let cloudQA = 0;
  for (const c of CLOUD_CATEGORIES) {
    const n = CATEGORY_QA[c.id]?.length ?? 0;
    cloudQA += n;
    if (n < 2) f.push(`cloud category ${c.id}: ${n} interview questions (need 2)`);
  }
  for (const k of Object.keys(CATEGORY_QA)) if (!CLOUD_CATEGORIES.some((c) => c.id === k)) f.push(`cloud Q&A for unknown category "${k}"`);
  for (const s of SERVICES) {
    const items = serviceQA(s);
    cloudQA += items.length;
    if (items.length < 2) f.push(`cloud service ${s.id}: only ${items.length} generated questions`);
    for (const x of items) if (bad(x.q) || bad(x.a)) f.push(`cloud service ${s.id}: generated text "${x.q}"`);
  }
  const incidentIds = new Set<string>();
  for (const x of INCIDENTS) {
    const where = `incident ${x.id}`;
    if (incidentIds.has(x.id)) f.push(`${where}: duplicate id`);
    incidentIds.add(x.id);
    const right = x.options.filter((o) => o.correct).length;
    if (right !== 1) f.push(`${where}: ${right} correct options (need exactly 1)`);
    if (x.options.length < 3) f.push(`${where}: only ${x.options.length} options`);
    const longestWrong = Math.max(...x.options.filter((o) => !o.correct).map((o) => o.text.length));
    const correctLen = x.options.find((o) => o.correct)?.text.length ?? 0;
    if (correctLen > longestWrong * 1.25) f.push(`${where}: the right answer is much longer than the others (${correctLen} vs ${longestWrong} characters), which gives it away`);
    if (!x.hints.length || !x.mitigate.length || !x.prevent.length) f.push(`${where}: missing hints, mitigation or prevention`);
    const metrics = x.panels.flat();
    const len = metrics[0]?.values.length ?? 0;
    if (!len) f.push(`${where}: no metrics`);
    for (const m of metrics) {
      if (m.values.length !== len) f.push(`${where}: metric "${m.name}" has ${m.values.length} points, others have ${len}`);
      if (m.values.some((v) => !Number.isFinite(v) || v < 0)) f.push(`${where}: metric "${m.name}" has a bad value`);
    }
    for (const l of x.logs) if (l.t < 0 || l.t >= len) f.push(`${where}: log at minute ${l.t} is outside the dashboards`);
    for (const t of x.traces) for (const sp of t.spans) if (sp.dur <= 0 || sp.start < 0) f.push(`${where}: trace "${t.name}" has a bad span ${sp.service}`);
    for (const r of x.labs) if (!ref(r)) f.push(`${where}: unknown lab or service "${r}"`);
    const text = [x.title, x.system, x.alert, x.rootCause, ...x.hints, ...x.mitigate, ...x.prevent, ...x.options.flatMap((o) => [o.text, o.why]), ...x.logs.map((l) => l.msg)].join(' ');
    if (bad(text)) f.push(`${where}: text contains undefined/NaN`);
  }
  for (const p of POSTMORTEMS) {
    const where = `postmortem ${p.id}`;
    if (!/^https:\/\//.test(p.source[1])) f.push(`${where}: source is not an https link`);
    if (p.questions.length < 2) f.push(`${where}: ${p.questions.length} interview questions (need 2)`);
    if (!p.labs.length) f.push(`${where}: no linked labs`);
    for (const r of p.labs) if (!ref(r)) f.push(`${where}: unknown lab or service "${r}"`);
    const text = [p.summary, p.trigger, p.spread, p.recovery, ...p.lessons, ...p.questions.flatMap((x) => [x.q, x.a])].join(' ');
    if (bad(text)) f.push(`${where}: text contains undefined/NaN`);
  }
  for (const l of labs) if (!LAB_LEVEL[l.id]) f.push(`lab ${l.id}: no level in progress/levels.ts`);
  for (const id of Object.keys(LAB_LEVEL)) if (!labIds.has(id)) f.push(`levels: unknown lab "${id}"`);
  for (const [id, pre] of Object.entries(LAB_PREREQS)) {
    if (!labIds.has(id)) f.push(`prerequisites: unknown lab "${id}"`);
    for (const p of pre) {
      if (!labIds.has(p)) f.push(`prerequisites of ${id}: unknown lab "${p}"`);
      else if (LEVELS.indexOf(LAB_LEVEL[p]) > LEVELS.indexOf(LAB_LEVEL[id])) f.push(`prerequisite ${p} (${LAB_LEVEL[p]}) is harder than ${id} (${LAB_LEVEL[id]})`);
    }
  }
  const visiting = new Set<string>();
  const finished = new Set<string>();
  const visit = (id: string, trail: string[]) => {
    if (finished.has(id)) return;
    if (visiting.has(id)) {
      f.push(`prerequisite cycle: ${[...trail, id].join(' → ')}`);
      return;
    }
    visiting.add(id);
    for (const p of LAB_PREREQS[id] ?? []) visit(p, [...trail, id]);
    visiting.delete(id);
    finished.add(id);
  };
  for (const id of Object.keys(LAB_PREREQS)) visit(id, []);
  const empty = { labs: new Set<string>(), questions: new Set<string>(), exercises: new Set<string>(), incidents: new Set<string>(), reviews: new Set<string>(), designs: new Set<string>(), cards: { reviewed: 0, learned: 0 } };
  const path = buildPath(empty);
  const first = nextSteps(path);
  if (first.length < 6 || first.some((x) => x.level !== 'Beginner' || x.missing.length)) f.push(`progress: a new learner should get 6 ready beginner steps, got ${first.map((x) => `${x.kind}:${x.id}`).join(', ')}`);
  for (const lv of LEVELS) if (path.filter((x) => x.level === lv).length < 15) f.push(`progress: level ${lv} has fewer than 15 items`);
  for (const q of QUESTIONS) {
    const none = offlineReview(q, {});
    if (none.overall !== 0) f.push(`offline review ${q.id}: empty notes score ${none.overall}`);
    const ref = referenceFor(q);
    const full = offlineReview(q, Object.fromEntries(STEPS.map((s) => [s, `${ref[s].join('\n')}\n${s === 'deep' ? q.deepDives.map((d) => `${d.problem} ${d.options.join(' ')} trade-off`).join('\n') : ''}${s === 'wrap' ? 'trade-offs because of cost; monitoring and alerts' : ''}`])));
    if (full.overall < 0.9) f.push(`offline review ${q.id}: the reference itself scores only ${Math.round(full.overall * 100)}%`);
    for (const s of STEPS) if (!offlineFollowUp(q, {}, s, []).q) f.push(`offline review ${q.id}: no follow-up for ${s}`);
    if (none.followUps.length < 2) f.push(`offline review ${q.id}: fewer than 2 follow-ups suggested`);
  }
  const labQA = labs.reduce((s, l) => s + (l.explain?.interview?.length ?? 0), 0);
  return { failures: f, questions: QUESTIONS.length, labQA, cloudQA, incidents: INCIDENTS.length, postmortems: POSTMORTEMS.length };
}
