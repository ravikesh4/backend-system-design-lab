/**
 * Simulated interviewer and reviewer: compares practice notes with a question's reference answer
 * using rules written in code (no AI model, no network).
 * It looks for the system design concepts the reference uses, step by step, and picks follow-up
 * questions about the concepts the notes do not mention.
 */
import type { InterviewQA } from '../engine/types';
import { estimate } from './estimate';
import type { DesignQuestion } from './questions/types';

/** Concept name and the patterns that count as mentioning it. */
const CONCEPTS: [string, RegExp][] = [
  ['cache', /\bcach(e|es|ed|ing)\b|\bredis\b|memcache/],
  ['CDN', /\bcdn\b|edge cach|cloudfront/],
  ['load balancer', /load.?balanc|\balb\b|\bnlb\b/],
  ['API gateway', /api.?gateway/],
  ['queue', /\bqueue|\bsqs\b|rabbit/],
  ['Kafka / event stream', /kafka|event stream|\bstream(s|ing)?\b|kinesis/],
  ['pub/sub', /pub.?sub|\bsns\b|fan.?out/],
  ['database', /\bdatabase|\bdb\b|postgres|mysql|\bsql\b/],
  ['NoSQL / key-value', /nosql|dynamo|cassandra|key.?value|wide.?column/],
  ['object storage', /object storage|\bs3\b|\bblob/],
  ['search index', /search index|elastic|opensearch|inverted index/],
  ['sharding / partitioning', /shard|partition/],
  ['partition key', /partition key|shard key|hash key/],
  ['replication', /replica|replicat/],
  ['consistency', /consisten|eventual|read.?your.?writes|linearizab/],
  ['availability', /availab|uptime|99\.9/],
  ['latency', /latenc|\bp9\d\b|\bms\b|millisecond/],
  ['throughput / QPS', /\bqps\b|requests? per second|\brps\b|throughput|\/s\b/],
  ['storage estimate', /\b(tb|gb|pb)\b|terabyte|petabyte|gigabyte/],
  ['rate limiting', /rate.?limit|throttl/],
  ['idempotency', /idempoten|dedup|exactly.?once/],
  ['retries and backoff', /retr(y|ies)|backoff/],
  ['timeouts', /timeout/],
  ['circuit breaker', /circuit.?breaker/],
  ['pagination', /paginat|cursor/],
  ['WebSocket / SSE', /websocket|\bsse\b|server.?sent|long.?poll|push/],
  ['authentication', /\bauth|token|jwt|oauth|session/],
  ['encryption / security', /encrypt|tls|https|secur/],
  ['monitoring / alerts', /monitor|alert|metric|observab|dashboard/],
  ['autoscaling', /auto.?scal|scale out|horizontal/],
  ['TTL / expiry', /\bttl\b|expir/],
  ['hot keys / hot spots', /hot (key|spot|partition|shard)|celebrit|skew/],
  ['consistent hashing', /consistent hash/],
  ['locks / concurrency', /\block|optimistic|pessimistic|concurren|race/],
  ['transactions', /transaction|\bacid\b|atomic/],
  ['geospatial index', /geohash|quadtree|\bh3\b|\bs2\b|geo.?index/],
  ['counters / aggregation', /counter|aggregat|count-min|top.?k/],
  ['batch / offline jobs', /batch|offline|nightly|cron|spark/],
  ['ranking / ML model', /rank|model|feature store|embedding/],
  ['trade-offs', /trade.?off|instead of|because|downside|cost/],
];
const STEP_NAMES: Record<string, string> = { requirements: 'Requirements', estimate: 'Estimate', api: 'Entities and API', design: 'High-level design', deep: 'Deep dives', wrap: 'Wrap up' };
export const STEPS = Object.keys(STEP_NAMES);
const conceptsIn = (text: string) => CONCEPTS.filter(([, re]) => re.test(text.toLowerCase())).map(([c]) => c);
const hasNumbers = (text: string) => /\d[\d,.]*\s*(k|m|b|million|billion|thousand|qps|rps|\/s|per second|gb|tb|pb|%|ms)\b/i.test(text);

export function referenceFor(q: DesignQuestion): Record<string, string[]> {
  return {
    requirements: [...q.functional.map((x) => `F: ${x}`), ...q.nonFunctional.map((x) => `NF: ${x}`)],
    estimate: q.estimate ? estimate(q.estimate).map((l) => `${l.label}: ${l.value}`) : ['(not needed for this question)'],
    api: [...q.entities, ...q.api],
    design: q.design,
    deep: q.deepDives.map((d) => `${d.topic}: ${d.choice}`),
    wrap: q.notes,
  };
}

export interface StepReview {
  step: string;
  name: string;
  expected: string[];
  covered: string[];
  /** Mentioned, but in another step's notes. */
  elsewhere: string[];
  missing: string[];
  score: number;
  tips: string[];
}
export interface OfflineReview {
  steps: StepReview[];
  rubric: { area: string; score: number; why: string }[];
  overall: number;
  followUps: InterviewQA[];
}

/** Step text for concept matching: the reference lines, plus deep-dive problems and options. */
function expectedText(q: DesignQuestion, step: string) {
  const ref = referenceFor(q)[step].join(' ');
  if (step === 'deep') return `${ref} ${q.deepDives.map((d) => `${d.problem} ${d.options.join(' ')}`).join(' ')}`;
  if (step === 'estimate') return q.estimate ? `${ref} qps storage tb gb requests per second` : '';
  return ref;
}

export function offlineReview(q: DesignQuestion, notes: Record<string, string>): OfflineReview {
  const all = Object.values(notes).join('\n');
  const steps: StepReview[] = STEPS.map((step) => {
    const mine = notes[step] ?? '';
    const raw = conceptsIn(expectedText(q, step));
    const expected = step === 'wrap' ? ['trade-offs', 'monitoring / alerts'] : step === 'estimate' ? raw.filter((c) => ['throughput / QPS', 'storage estimate', 'cache'].includes(c)) : raw;
    const here = new Set(conceptsIn(mine));
    const anywhere = new Set(conceptsIn(all));
    const covered = expected.filter((c) => here.has(c));
    const elsewhere = expected.filter((c) => !here.has(c) && anywhere.has(c));
    const missing = expected.filter((c) => !anywhere.has(c));
    const tips: string[] = [];
    if (!mine.trim()) tips.push('No notes for this step yet.');
    if ((step === 'requirements' || step === 'estimate') && mine.trim() && !hasNumbers(mine) && (step === 'requirements' || q.estimate)) tips.push('Put numbers on it: users, requests per second, data size, latency target.');
    if (step === 'requirements' && mine.trim() && !/out of scope|not in scope|won'?t|non.?goal/i.test(mine)) tips.push('Say what is out of scope.');
    if (step === 'deep' && mine.trim() && !/trade.?off|instead|option|vs\.?|versus|because/i.test(mine)) tips.push('Compare at least two options and say why you chose one.');
    if (step === 'design' && mine.trim().split(/\n|→|->/).length < 3) tips.push('Walk a request through the components, one step per line.');
    const score = expected.length ? (covered.length + 0.5 * elsewhere.length) / expected.length : mine.trim() ? 1 : 0;
    return { step, name: STEP_NAMES[step], expected, covered, elsewhere, missing, score: Math.min(1, score), tips };
  });
  const byStep = Object.fromEntries(steps.map((s) => [s.step, s]));
  const numbers = hasNumbers(`${notes.requirements ?? ''} ${notes.estimate ?? ''}`);
  const four = (x: number) => Math.max(1, Math.min(4, Math.round(1 + 3 * x)));
  const rubric = [
    { area: 'Problem navigation', score: four(byStep.requirements.score * 0.7 + (numbers ? 0.3 : 0)), why: `${byStep.requirements.covered.length} of ${byStep.requirements.expected.length} requirement concepts${numbers ? ', with numbers' : ', no numbers yet'}.` },
    { area: 'Solution design', score: four((byStep.api.score + byStep.design.score) / 2), why: `API and design cover ${byStep.api.covered.length + byStep.design.covered.length} of ${byStep.api.expected.length + byStep.design.expected.length} concepts from the reference.` },
    { area: 'Technical depth', score: four(byStep.deep.score * 0.8 + (q.estimate ? (byStep.estimate.score > 0 ? 0.2 : 0) : 0.2)), why: `Deep dives touch ${byStep.deep.covered.length} of ${byStep.deep.expected.length} concepts the reference discusses.` },
    { area: 'Communication', score: four(byStep.wrap.score * 0.6 + (/trade.?off|because|instead|risk/i.test(all) ? 0.4 : 0)), why: /trade.?off|because|instead|risk/i.test(all) ? 'You explain reasons and trade-offs.' : 'Say why, not only what: trade-offs, risks, alternatives.' },
  ];
  const missingAll = new Set(steps.flatMap((s) => s.missing));
  const candidates: InterviewQA[] = [...q.deepDives.map((d) => ({ q: `How would you handle ${d.topic.toLowerCase()}? ${d.problem}`, a: `${d.choice} Options: ${d.options.join('; ')}.` })), ...q.followUps];
  const followUps = candidates
    .map((c) => ({ c, gap: conceptsIn(`${c.q} ${c.a}`).filter((x) => missingAll.has(x)).length }))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 3)
    .map((x) => x.c);
  const overall = steps.reduce((s, x) => s + x.score, 0) / steps.length;
  return { steps, rubric, overall, followUps };
}

/** A follow-up for one step, without AI: the deep dive or follow-up whose concepts the notes miss most. */
export type FollowUp = InterviewQA & { generic?: boolean };
export function offlineFollowUp(q: DesignQuestion, notes: Record<string, string>, step: string, asked: string[]): FollowUp {
  const all = Object.values(notes).join('\n').toLowerCase();
  const generic: Record<string, FollowUp> = {
    requirements: { q: 'Which non-functional requirement matters most here, and what number would you put on it?', a: `The reference focuses on: ${q.nonFunctional.join('; ')}.` },
    estimate: { q: 'Which of your numbers drives the design most, and what changes at ten times that?', a: q.estimateNote ?? 'Usually peak requests per second (servers, caching) and total storage (sharding, object storage).' },
    api: { q: 'What is the partition key of your main table, and what query does it make fast?', a: `Reference entities: ${q.entities.join('; ')}.` },
    design: { q: 'Walk me through what happens when the most important dependency in your design is slow or down.', a: 'Name timeouts, retries with backoff, a fallback or degraded mode, and what the user sees.' },
    deep: { q: `Of ${q.deepDives.map((d) => d.topic.toLowerCase()).join(', ')}, which is the hardest part, and what are two ways to solve it?`, a: q.deepDives.map((d) => `${d.topic}: ${d.choice}`).join(' ') },
    wrap: { q: 'If traffic grew ten times next year, what would break first and what would you change?', a: 'Pick the component closest to its limit from your estimates (often the database or a hot key) and say how you would scale it.' },
  };
  const pool: FollowUp[] = step === 'deep' || step === 'design' ? [...q.deepDives.map((d) => ({ q: `How would you handle ${d.topic.toLowerCase()}? ${d.problem}`, a: `${d.choice} Options: ${d.options.join('; ')}.` })), ...q.followUps] : [generic[step] ?? generic.design, ...q.followUps];
  const fresh = pool.filter((x) => !asked.includes(x.q));
  const scored = fresh.map((x) => ({ x, gap: conceptsIn(`${x.q} ${x.a}`).filter((c) => !CONCEPTS.find(([n]) => n === c)![1].test(all)).length }));
  scored.sort((a, b) => b.gap - a.gap);
  const pick = scored[0]?.x ?? generic[step] ?? generic.wrap;
  return Object.values(generic).includes(pick as FollowUp) ? { ...pick, generic: true } : pick;
}

/** How much of a model answer's concepts an answer mentions. */
export function compareAnswer(answer: string, model: string) {
  const want = conceptsIn(model);
  const got = new Set(conceptsIn(answer));
  return { covered: want.filter((c) => got.has(c)), missing: want.filter((c) => !got.has(c)) };
}
