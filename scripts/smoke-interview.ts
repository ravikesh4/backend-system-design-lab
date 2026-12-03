/**
 * Checks for the interview prep content: every question is complete, every link points at
 * something that exists, and every cloud category and service has interview questions.
 */
import { CLOUD_CATEGORIES } from '../src/cloud/catalog';
import { CATEGORY_QA, serviceQA } from '../src/cloud/interview';
import { SERVICES } from '../src/cloud/services';
import { COMPANIES, CONCEPTS, FRAMEWORK, SHEETS } from '../src/interview/content';
import { estimate } from '../src/interview/estimate';
import { themeQuestion } from '../src/interview/Interview';
import { QUESTION, QUESTIONS } from '../src/interview/questions';
import { labs } from '../src/labs';
import { TEMPLATES } from '../src/studio/templates';

export interface InterviewReport {
  failures: string[];
  questions: number;
  labQA: number;
  cloudQA: number;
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
  const labQA = labs.reduce((s, l) => s + (l.explain?.interview?.length ?? 0), 0);
  return { failures: f, questions: QUESTIONS.length, labQA, cloudQA };
}
