import { bars, code, list, stats, table } from '../engine/panels';
import { defineLab, type BarItem, type Cell, type InterviewQA, type ListItem, type NodeState } from '../engine/types';
import { edges, n } from './common';

const qa = (q: string, a: string, points?: string[], level?: 'basic' | 'deep'): InterviewQA => ({ q, a, points, level });
/** Seeded random numbers, so every run of a scenario shows the same result. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pct = (sorted: number[], p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0);
const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 2)} s` : `${v < 10 ? v.toFixed(1) : Math.round(v)} ms`);
const sortNum = (a: number[]) => [...a].sort((x, y) => x - y);
/** Min-heap of numbers (worker or thread free times). */
class MinHeap {
  a: number[] = [];
  push(v: number) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p] <= a[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l] < a[m]) m = l;
        if (r < a.length && a[r] < a[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
  get min() {
    return this.a[0];
  }
}

/* ------------------------------------------------------------------ */
/* Tail latency and fan-out                                            */
/* ------------------------------------------------------------------ */
const FANOUT = ['1 backend call', '10 parallel calls', '50 parallel calls', '100 parallel calls'];
const MITIGATION = ['none', 'hedged requests (resend after 40 ms)', 'deadline 100 ms, return partial results'];
const fanOf = (s: Record<string, string>) => [1, 10, 50, 100][Math.max(0, FANOUT.indexOf(s.fanout ?? FANOUT[0]))];
const mitOf = (s: Record<string, string>) => Math.max(0, MITIGATION.indexOf(s.mitigation ?? MITIGATION[0]));
/** One backend call: usually fast, sometimes slow (GC, queueing, a busy disk). */
const callMs = (r: () => number) => {
  const x = r();
  return x < 0.98 ? 12 + 10 * r() : x < 0.995 ? 80 + 220 * r() : 400 + 800 * r();
};
interface TailWorld {
  result: Record<string, string>;
  pcts: BarItem[];
  calls: BarItem[];
  history: ListItem[];
  seed: number;
}
function samplePage(r: () => number, fan: number, mit: number) {
  const calls: number[] = [];
  let partial = false;
  let hedges = 0;
  for (let k = 0; k < fan; k++) {
    let c = callMs(r);
    if (mit === 1 && c > 40) {
      hedges++;
      c = Math.min(c, 40 + callMs(r));
    }
    if (mit === 2 && c > 100) {
      partial = true;
      c = 100;
    }
    calls.push(c);
  }
  return { page: 5 + Math.max(...calls), calls, partial, hedges };
}
export const tailLatency = defineLab({
  id: 'tail-latency',
  title: 'Tail latency: p99, fan-out and hedged requests',
  category: 'Performance',
  topics: [],
  summary: 'A page calls many backends in parallel and waits for all of them. Each backend is fast 98% of the time. Send 2,000 page requests and see how the rare slow call becomes the common case as fan-out grows, then try hedged requests and deadlines.',
  learn: [
    'Averages hide the slow requests users notice. Percentiles show them: p99 is the latency that 1% of requests exceed.',
    'When a request waits for N parallel calls, it is as slow as the slowest one. If 2% of calls are slow, a page with 100 calls has a slow call 87% of the time (1 − 0.98^100).',
    'Hedged requests send a second copy of a call that has not answered by about its p95, and take whichever answers first. A few percent extra load removes most of the tail.',
    'Deadlines cap how long a request may take; with partial results the page skips the missing part instead of waiting.',
    'A latency budget splits the target (say 300 ms at p99) across the steps of a request, and the remaining time is passed down with each call.',
  ],
  tryThis: ['Run 2,000 requests with 1, then 10, then 100 parallel calls and compare p99.', 'Keep 100 calls and switch on hedged requests.', 'Try the deadline with partial results and look at the share of partial pages.'],
  nodes: [n('user', 'User', 'browser', 0, 50), n('api', 'Page aggregator', 'server', 30, 50, 'waits for all calls'), ...[1, 2, 3, 4, 5].map((k) => n(`b${k}`, `Backends ${k}`, 'service', 78, 10 + (k - 1) * 20, 'shard group'))],
  edges: edges('user-api', 'api-b1', 'api-b2', 'api-b3', 'api-b4', 'api-b5'),
  settings: [
    { name: 'fanout', label: 'Calls per page', type: 'select', options: FANOUT },
    { name: 'mitigation', label: 'Tail protection', type: 'select', options: MITIGATION },
  ],
  init: (): TailWorld => ({ result: {}, pcts: [], calls: [], history: [], seed: 1 }),
  view: (w) => ({
    panels: [
      stats('📊 2,000 page requests', Object.keys(w.result).length ? w.result : { 'run it': '—' }),
      bars('📈 Page latency percentiles', w.pcts, 'Each bar is a percentile of page latency.'),
      bars('🔍 Calls of the last watched page (slowest first)', w.calls),
      table('🎲 Chance that a page waits for a slow call (2% of calls are slow)', ['calls per page', 'chance'], [1, 10, 50, 100].map((k) => [k, `${Math.round((1 - 0.98 ** k) * 100)}%`])),
      list('🕘 Runs', w.history),
    ],
  }),
  actions: [
    {
      id: 'run',
      label: 'Send 2,000 page requests',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        const fan = fanOf(ctx.settings);
        const mit = mitOf(ctx.settings);
        const r = seeded(42);
        const pages: number[] = [];
        let partial = 0;
        let hedges = 0;
        for (let k = 0; k < 2000; k++) {
          const s = samplePage(r, fan, mit);
          pages.push(s.page);
          if (s.partial) partial++;
          hedges += s.hedges;
        }
        const single = sortNum(Array.from({ length: 2000 }, () => 5 + callMs(r)));
        const sorted = sortNum(pages);
        const avg = pages.reduce((a, b) => a + b, 0) / pages.length;
        w.result = { 'calls per page': String(fan), protection: MITIGATION[mit], average: ms(avg), p50: ms(pct(sorted, 50)), p99: ms(pct(sorted, 99)), 'p99.9': ms(pct(sorted, 99.9)), 'one call alone, p99': ms(pct(single, 99)) };
        if (mit === 1) w.result['extra calls from hedging'] = `${((hedges / (2000 * fan)) * 100).toFixed(1)}%`;
        if (mit === 2) w.result['pages with partial results'] = `${((partial / 2000) * 100).toFixed(1)}%`;
        w.pcts = [50, 90, 99, 99.9].map((p) => ({ label: `p${p}`, start: 0, dur: pct(sorted, p), tone: pct(sorted, p) > 200 ? 'err' : pct(sorted, p) > 50 ? 'warn' : 'ok' }));
        w.history.unshift({ text: `${fan} call${fan > 1 ? 's' : ''}, ${MITIGATION[mit]}: p50 ${ms(pct(sorted, 50))}, p99 ${ms(pct(sorted, 99))}`, tone: pct(sorted, 99) > 200 ? 'err' : 'ok' });
        w.history = w.history.slice(0, 8);
        t.send('user', 'api', '2,000 page requests', { tone: 'req', ms: 1 });
        t.many([1, 2, 3, 4, 5].map((k) => ['api', `b${k}`, `${Math.ceil(fan / 5)} call${fan > 5 ? 's' : ''} each`, 'req'] as [string, string, string, 'req']).slice(0, Math.min(5, fan)), { title: `Fan out to ${fan} backend call${fan > 1 ? 's' : ''}`, caption: `Each page calls ${fan} backend${fan > 1 ? 's' : ''} in parallel and must wait for every answer.`, ms: 2 });
        t.reply('api', 'user', `p50 ${ms(pct(sorted, 50))} · p99 ${ms(pct(sorted, 99))}`, {
          tone: pct(sorted, 99) > 200 ? 'err' : 'ok',
          caption: fan === 1 ? `With one call, the page is as fast as the call: p99 ${ms(pct(sorted, 99))}. Most requests never meet a slow backend.` : mit === 0 ? `One call alone has p99 ${ms(pct(single, 99))}, but with ${fan} calls the page p99 is ${ms(pct(sorted, 99))}. The tail of one call became the median experience of the page${pct(sorted, 50) > 50 ? ', even the p50 is slow' : ''}.` : mit === 1 ? `Hedging resends only the calls slower than 40 ms (${w.result['extra calls from hedging']} extra calls). The second copy is usually fast, so p99 drops to ${ms(pct(sorted, 99))}.` : `No page waits more than about 100 ms, but ${w.result['pages with partial results']} of pages are missing some results. That trade is fine for a feed or search, not for a payment.`,
        });
      },
    },
    {
      id: 'one',
      label: 'Watch one page request',
      run: (t, w, _i, ctx) => {
        const fan = fanOf(ctx.settings);
        const mit = mitOf(ctx.settings);
        const r = seeded(w.seed++);
        let s = samplePage(r, fan, mit);
        for (let k = 0; k < 50 && fan > 1 && Math.max(...s.calls) < 60 && mit === 0; k++) s = samplePage(r, fan, mit);
        const order = s.calls.map((c, k) => ({ c, k })).sort((a, b) => b.c - a.c);
        w.calls = order.slice(0, 10).map(({ c, k }) => ({ label: `call ${k + 1}`, start: 0, dur: c, tone: c >= 100 ? 'err' : c > 40 ? 'warn' : 'ok' }));
        const slow = order[0];
        t.send('user', 'api', 'GET /home', { tone: 'req' });
        t.many([1, 2, 3, 4, 5].slice(0, Math.min(5, fan)).map((k) => ['api', `b${k}`, `${Math.ceil(fan / 5)} call(s)`, 'req', `${ms(Math.max(...s.calls.filter((_, i) => i % 5 === k - 1)))}`] as [string, string, string, 'req', string]), { title: 'Parallel calls', caption: `${fan} calls go out at once. ${fan - 1 > 0 ? `${s.calls.filter((c) => c < 30).length} answer in under 30 ms; ` : ''}the slowest takes ${ms(slow.c)}.`, ms: slow.c });
        t.reply('api', 'user', `page in ${ms(s.page)}`, { tone: s.page > 100 ? 'warn' : 'ok', caption: `The page is done when the slowest call is done: ${ms(s.page)}.${s.partial ? ' Some calls missed the deadline; the page shows what it has.' : ''}` });
      },
    },
    {
      id: 'budget',
      label: 'Split a 300 ms budget for checkout',
      run: (t, w) => {
        const steps: [string, string, number][] = [['b1', 'auth + session', 15], ['b2', 'cart', 25], ['b3', 'pricing and tax', 40], ['b4', 'inventory (10 warehouses)', 70], ['b5', 'payment provider', 120]];
        let used = 10;
        w.calls = [{ label: 'gateway + TLS', start: 0, dur: 10, tone: 'info' }];
        t.send('user', 'api', 'POST /checkout (deadline 300 ms)', { tone: 'req', ms: 10, caption: 'The edge sets a deadline of 300 ms at p99 for the whole request and passes the remaining time down with every call (gRPC deadlines, or a header such as X-Request-Deadline).' });
        for (const [node, name, b] of steps) {
          w.calls.push({ label: name, start: used, dur: b, tone: b >= 70 ? 'warn' : 'ok' });
          used += b;
          t.call('api', node, `${name}: budget ${b} ms`, `${300 - used} ms left`, { tone: 'req', ms: b, caption: `${name} gets ${b} ms of the budget. If it is about to run out, it fails fast instead of doing work nobody will wait for.` });
        }
        w.calls.push({ label: 'render + respond', start: used, dur: 20, tone: 'info' });
        used += 20;
        t.reply('api', 'user', `${used} ms of 300 ms planned`, { tone: 'ok', caption: `The budgets add up to ${used} ms, leaving ${300 - used} ms of slack. Adding p99s is pessimistic (rarely is every step at its p99 at once), which makes it a safe plan. The payment provider takes the biggest share, so it gets a timeout and a clear error path.` });
      },
    },
  ],
  explain: {
    what: 'Tail latency is the latency of the slowest requests, such as the p99 or p99.9. It matters because users see it, because big systems fan out to many servers, and because a request that waits for many calls is only as fast as the slowest one.',
    how: ['Measure percentiles (p50, p95, p99, p99.9) from histograms, not averages.', 'For a request that waits on N parallel calls, P(slow) = 1 − (1 − p)^N where p is the share of slow calls.', 'Reduce variability at the source: avoid GC pauses, noisy neighbours, background jobs and queueing.', 'Hedge: after about the p95 of a call, send a duplicate to another replica and use the first answer; cancel the other.', 'Set deadlines and return partial results when the product allows it.', 'Plan latency budgets per step and propagate the remaining deadline downstream.'],
    real: ['Dean and Barroso, "The Tail at Scale" (CACM 2013) describes hedged and tied requests at Google', 'gRPC deadlines and Envoy retry/hedging policies', 'Cassandra speculative retry, Elasticsearch adaptive replica selection'],
    mistakes: ['Alerting on average latency.', 'Averaging percentiles across servers (you must merge histograms).', 'Hedging non-idempotent writes, or hedging without a cap so a slow cluster gets double load.', 'Each layer setting its own long timeout, so the total is longer than the user will wait.'],
    terms: { p99: 'The latency below which 99% of requests finish.', 'Fan-out': 'One request calling many backends in parallel.', 'Hedged request': 'A duplicate request sent after a delay, using whichever answer comes first.', Deadline: 'The time by which a request must finish, passed down to every call.', 'Latency budget': 'The share of the end-to-end target each step may use.' },
    parts: { user: 'The user waiting for the page.', api: 'Aggregator that calls the backends and waits for all of them.', b1: 'A group of backend shards.', b2: 'A group of backend shards.', b3: 'A group of backend shards.', b4: 'A group of backend shards.', b5: 'A group of backend shards.' },
    interview: [
      qa('Why do we look at p99 instead of average latency?', 'An average mixes the fast majority with the slow minority, so a service can have a 20 ms average while 1 in 100 requests takes 2 seconds. Those slow requests hit real users, often the most active ones, and big pages make many requests, so most users meet the tail. Percentiles such as p99 and p99.9 measure that directly; SLOs are usually written on them.', ['Averages hide the tail', 'Active users hit it most', 'SLOs on percentiles']),
      qa('A page fans out to 100 backends. Each has a p99 of 200 ms. What is the page p99?', 'Much worse than 200 ms at p99: the chance that at least one of 100 calls is slower than its own p99 is 1 − 0.99^100, about 63%. So the page median is already near the backends\' p99, and the page p99 is closer to the backends\' p99.99. Fan-out turns rare slowness into the common case, which is why tail latency must be fixed at the backends or masked with hedging.', ['1 − 0.99^100 ≈ 63%', 'Page p50 ≈ backend p99']),
      qa('What are hedged requests and what are the risks?', 'After waiting about the p95 latency of a call, send the same request to another replica and use whichever answers first, cancelling the other. Google reported large p99.9 improvements for a few percent extra load. Risks: extra load when the whole cluster is slow (cap hedging to a small share and disable it under overload), and duplicates for non-idempotent operations, so hedge only reads or idempotent calls.', ['Duplicate after p95', 'Cap extra load', 'Only idempotent'], 'deep'),
      qa('How do you set timeouts in a chain of services?', 'Start from the user-facing target and give each step a budget. Propagate a deadline (absolute time or remaining time) with each request so a downstream service stops when the caller has already given up. Each timeout should be shorter than its caller\'s. Combine with limited retries inside the remaining budget, and fail fast when the budget is nearly used up.', ['Budget from the top', 'Propagate deadlines', 'Inner < outer timeouts']),
      qa('How do you compute p99 across 50 servers?', 'Not by averaging each server\'s p99: percentiles do not average. Record latency histograms (HDR histograms, Prometheus histogram buckets, t-digest) on each server and merge the histograms, then read the percentile from the merged one. Prometheus does this with histogram_quantile over summed buckets.', ['Merge histograms', 'Never average percentiles'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Queues and Little's law                                              */
/* ------------------------------------------------------------------ */
const WORKERS = ['4 workers', '8 workers', '16 workers'];
const LOADS = ['50%', '70%', '80%', '90%', '95%', '99%'];
const SERVICE_MS = 50;
const workersOf = (s: Record<string, string>) => [4, 8, 16][Math.max(0, WORKERS.indexOf(s.workers ?? WORKERS[0]))];
interface QueueWorld {
  result: Record<string, string>;
  sweep: Cell[][];
  windows: Cell[][];
  pbars: BarItem[];
  history: ListItem[];
  util: number;
  wait: number;
}
/** FIFO queue with c workers, random (Poisson) arrivals and service times of 30 ms plus a random part averaging 20 ms. */
export function simulateQueue(c: number, rate: (t: number) => number, seconds: number, seed = 7) {
  const r = seeded(seed);
  const free = new MinHeap();
  for (let k = 0; k < c; k++) free.push(0);
  const reqs: { arrive: number; start: number; done: number }[] = [];
  let t = 0;
  for (;;) {
    t += -Math.log(1 - r()) / rate(t);
    if (t >= seconds * 1000) break;
    const at = free.pop();
    const start = Math.max(t, at);
    const done = start + 30 + -Math.log(1 - r()) * (SERVICE_MS - 30);
    free.push(done);
    reqs.push({ arrive: t, start, done });
  }
  return reqs;
}
function summarize(reqs: { arrive: number; start: number; done: number }[], seconds: number) {
  const W = reqs.map((q) => q.done - q.arrive);
  const sorted = sortNum(W);
  const lambda = reqs.length / seconds;
  const avgW = W.reduce((a, b) => a + b, 0) / Math.max(1, W.length);
  const avgWait = reqs.reduce((a, q) => a + q.start - q.arrive, 0) / Math.max(1, reqs.length);
  // Count requests in the system at 600 moments and average: the measured L.
  let inSystem = 0;
  for (let k = 0; k < 600; k++) {
    const at = ((k + 0.5) / 600) * seconds * 1000;
    inSystem += reqs.filter((q) => q.arrive <= at && q.done > at).length;
  }
  return { lambda, avgW, avgWait, p99: pct(sorted, 99), L: inSystem / 600 };
}
export const littlesLaw = defineLab({
  id: 'littles-law',
  title: "Queues and Little's law: why 90% busy is slow",
  category: 'Performance',
  topics: [],
  summary: "A service has a fixed number of workers, each request takes about 50 ms, and requests queue when all workers are busy. Run it at different loads, check Little's law (requests in the system = arrival rate × time in the system), and watch waiting time explode as utilization approaches 100%.",
  learn: [
    "Little's law: L = λ × W. The average number of requests in a system equals the arrival rate times the average time each spends there. It holds for any stable system.",
    'Utilization ρ = arrival rate × service time ÷ workers. At 50% the queue is usually empty; at 90% requests often wait; near 100% the wait grows without limit.',
    'Waiting time is roughly proportional to ρ / (1 − ρ): going from 80% to 90% doubles it and 90% to 99% multiplies it by ten.',
    'More workers at the same utilization queue less (pooling), which is why one big pool beats many small ones.',
    'After a spike, a queue drains only with the spare capacity, so a system at 90% takes a long time to recover.',
  ],
  tryThis: ['Run at 50%, 80%, 95% and compare the average wait.', 'Run the sweep and look at the p99 column.', 'Switch to 16 workers and run the sweep again.', 'Run the spike and watch how long the backlog lasts.'],
  nodes: [n('users', 'Clients', 'user', 0, 50), n('q', 'Request queue', 'queue', 38, 50, 'FIFO'), n('pool', 'Workers', 'pool', 76, 50, '~50 ms per request')],
  edges: edges('users-q', 'q-pool'),
  settings: [{ name: 'workers', label: 'Workers', type: 'select', options: WORKERS, reset: true }],
  init: (): QueueWorld => ({ result: {}, sweep: [], windows: [], pbars: [], history: [], util: 0, wait: 0 }),
  view: (w, ctx) => {
    const c = workersOf(ctx.settings);
    const nodes: Record<string, NodeState> = { q: { badge: w.result.p99 ? `wait ${ms(w.wait)}` : 'empty', tone: w.wait > 100 ? 'err' : w.wait > 20 ? 'warn' : 'ok' }, pool: { badge: `${c} workers · ${Math.round(w.util * 100)}% busy`, tone: w.util > 0.9 ? 'err' : w.util > 0.75 ? 'warn' : 'ok' } };
    return {
      nodes,
      panels: [
        stats("📊 Last run (Little's law check)", Object.keys(w.result).length ? w.result : { 'run it': '—' }),
        table('📈 Load sweep', ['utilization', 'arrivals/s', 'avg wait', 'avg time W', 'p99', 'requests inside L'], w.sweep, undefined, 'Same workers, more traffic.'),
        bars('⏱ p99 by utilization', w.pbars),
        table('🌊 Spike: per 5 seconds', ['seconds', 'arrivals/s', 'queued at end', 'p99 of arrivals'], w.windows),
        list('🕘 Runs', w.history),
      ],
    };
  },
  actions: [
    {
      id: 'run',
      label: 'Run 60 seconds at a load',
      kind: 'primary',
      fields: [{ name: 'load', label: 'utilization', type: 'select', options: LOADS, default: '80%' }],
      run: (t, w, i, ctx) => {
        const c = workersOf(ctx.settings);
        const rho = Number((i.load || '80%').replace('%', '')) / 100;
        const lambda = (rho * c * 1000) / SERVICE_MS;
        const s = summarize(simulateQueue(c, () => lambda / 1000, 60), 60);
        w.util = rho;
        w.wait = s.avgWait;
        w.result = { workers: String(c), capacity: `${(c * 1000) / SERVICE_MS} req/s`, 'arrival rate λ': `${s.lambda.toFixed(0)} req/s`, utilization: `${Math.round(rho * 100)}%`, 'avg wait in queue': ms(s.avgWait), 'avg time in system W': ms(s.avgW), p99: ms(s.p99), 'measured requests inside L': s.L.toFixed(1), 'λ × W': ((s.lambda * s.avgW) / 1000).toFixed(1) };
        w.history.unshift({ text: `${c} workers at ${Math.round(rho * 100)}%: wait ${ms(s.avgWait)}, p99 ${ms(s.p99)}`, tone: s.avgWait > 100 ? 'err' : s.avgWait > 20 ? 'warn' : 'ok' });
        w.history = w.history.slice(0, 8);
        t.send('users', 'q', `${s.lambda.toFixed(0)} req/s for 60 s`, { tone: 'req', ms: 2 });
        t.send('q', 'pool', `${c} at a time`, { tone: s.avgWait > 20 ? 'warn' : 'ok', ms: 2, caption: `${c} workers can serve ${(c * 1000) / SERVICE_MS} requests per second; the arrivals use ${Math.round(rho * 100)}% of that. Arrivals are random, so sometimes several come at once and wait.` });
        t.note(`Little's law: measured L = ${s.L.toFixed(1)} requests inside, and λ × W = ${s.lambda.toFixed(0)}/s × ${ms(s.avgW)} = ${((s.lambda * s.avgW) / 1000).toFixed(1)}. The same number. Use it the other way round too: to keep W at 100 ms with 2,000 req/s, you need room for 200 requests in flight.`, { tone: 'ok', title: "Little's law holds" });
        t.note(rho >= 0.9 ? `At ${Math.round(rho * 100)}% busy the average request waits ${ms(s.avgWait)} before a worker even starts, and p99 is ${ms(s.p99)}. The work is still 50 ms; the rest is queueing.` : `At ${Math.round(rho * 100)}% busy most requests find a free worker: average wait ${ms(s.avgWait)}.`, { tone: rho >= 0.9 ? 'err' : 'info', title: 'Queueing delay' });
      },
    },
    {
      id: 'sweep',
      label: 'Sweep load from 50% to 99%',
      run: (t, w, _i, ctx) => {
        const c = workersOf(ctx.settings);
        w.sweep = [];
        w.pbars = [];
        for (const load of LOADS) {
          const rho = Number(load.replace('%', '')) / 100;
          const lambda = (rho * c * 1000) / SERVICE_MS;
          const s = summarize(simulateQueue(c, () => lambda / 1000, 60, 11), 60);
          w.sweep.push([load, Math.round(s.lambda), ms(s.avgWait), ms(s.avgW), ms(s.p99), s.L.toFixed(1)]);
          w.pbars.push({ label: load, start: 0, dur: s.p99, tone: s.p99 > 500 ? 'err' : s.p99 > 200 ? 'warn' : 'ok' });
          w.util = rho;
          w.wait = s.avgWait;
        }
        t.many([['users', 'q', 'more and more traffic', 'req'], ['q', 'pool', `${c} workers`, 'warn']], { title: 'Load sweep', caption: 'The same service at six loads. The work per request does not change, only how busy the workers are.', ms: 3 });
        t.note(`The curve is a hockey stick: p99 is ${w.sweep[0][4]} at 50% and ${w.sweep[LOADS.length - 1][4]} at 99%. Plan capacity so the busiest hour stays around 60–75%, leaving room for spikes and for losing a server.`, { tone: 'warn', title: 'The hockey stick' });
      },
    },
    {
      id: 'spike',
      label: 'Traffic doubles for 10 seconds',
      run: (t, w, _i, ctx) => {
        const c = workersOf(ctx.settings);
        const base = (0.7 * c * 1000) / SERVICE_MS;
        const rate = (tm: number) => (tm >= 20000 && tm < 30000 ? 2 * base : base) / 1000;
        const reqs = simulateQueue(c, rate, 60, 5);
        w.windows = [];
        let lastBusy = 0;
        for (let s = 0; s < 60; s += 5) {
          const end = (s + 5) * 1000;
          const arrivals = reqs.filter((q) => q.arrive >= s * 1000 && q.arrive < end);
          const queued = reqs.filter((q) => q.arrive < end && q.start > end).length;
          if (queued > c) lastBusy = s + 5;
          w.windows.push([`${s}–${s + 5}`, Math.round(arrivals.length / 5), queued, ms(pct(sortNum(arrivals.map((q) => q.done - q.arrive)), 99))]);
        }
        w.util = 0.7;
        t.send('users', 'q', `${Math.round(base)} req/s (70%)`, { tone: 'req', ms: 2 });
        t.send('users', 'q', `spike: ${Math.round(2 * base)} req/s for 10 s`, { tone: 'err', ms: 2, caption: 'From 20 s to 30 s traffic doubles to 140% of capacity. The extra 40% piles up in the queue.' });
        t.send('q', 'pool', 'drain with 30% spare capacity', { tone: 'warn', ms: 2, caption: `After the spike, the queue drains only with the 30% spare capacity: about ${Math.round(((0.4 * 10) / 0.3))} s for 10 s of overload. The backlog lasted until about ${lastBusy} s.` });
        t.note('This is why systems shed load or queue with a limit during spikes: a queue that grows without bound turns a 10-second spike into a minute of slow responses. The closer to 100% you normally run, the longer recovery takes.', { tone: 'info', title: 'Recovery takes longer than the spike' });
      },
    },
    {
      id: 'capacity',
      label: 'Size workers for 400 req/s, p99 under 130 ms',
      run: (t, w) => {
        const lambda = 400;
        let c = Math.ceil((lambda * SERVICE_MS) / 1000);
        let s = summarize(simulateQueue(c, () => lambda / 1000, 30, 3), 30);
        const tried: string[] = [];
        while (s.p99 > 130 && c < 80) {
          tried.push(`${c}: ${ms(s.p99)}`);
          c++;
          s = summarize(simulateQueue(c, () => lambda / 1000, 30, 3), 30);
        }
        tried.push(`${c}: ${ms(s.p99)}`);
        const rho = (lambda * SERVICE_MS) / 1000 / c;
        w.result = { target: '400 req/s, p99 < 130 ms', 'minimum workers (100% busy)': String(Math.ceil((lambda * SERVICE_MS) / 1000)), 'workers needed': String(c), utilization: `${Math.round(rho * 100)}%`, p99: ms(s.p99), 'tried (workers: p99)': tried.slice(-4).join(', ') };
        w.util = rho;
        w.wait = s.avgWait;
        t.work('pool', `try ${tried.length} pool sizes`, { tone: 'info', caption: `λ × service time = 400 × 50 ms = 20 workers fully busy, so 20 is the absolute minimum and would queue forever. Adding workers until p99 is under 130 ms gives ${c}, about ${Math.round(rho * 100)}% busy. Then add headroom for a lost server and growth.` });
      },
    },
  ],
  explain: {
    what: "Every server, thread pool, connection pool and database is a queue. Little's law links three numbers you can measure: requests in flight, throughput and latency. Queueing theory explains why latency rises slowly with load and then very fast near full utilization.",
    how: ["Little's law: L = λW. If 200 requests per second each spend 0.5 s in the system, there are 100 in flight on average.", 'Utilization ρ = λ × S / c, with S the service time and c the number of workers.', 'At low ρ requests rarely wait; as ρ → 1 the expected wait grows like ρ / (1 − ρ).', 'Randomness causes the queue: with perfectly regular arrivals and service times nothing would wait until 100%.', 'Larger pools at the same utilization queue less, because a free worker is more likely to exist.'],
    real: ['Sizing thread pools and connection pools: pool size ≈ throughput × time each request holds the resource', 'Kubernetes autoscaling targets of 60–70% CPU', 'Kafka consumer lag and SQS queue age as signs that arrival rate exceeds service rate'],
    mistakes: ['Running servers at 90%+ CPU at peak to "save money", then seeing p99 explode on any spike.', 'Unbounded queues that hide overload until memory or latency gives out.', 'Sizing a pool by guess instead of by λ × holding time.', 'Measuring only service time and ignoring time spent waiting in queues.'],
    terms: { "Little's law": 'L = λW: items in the system = arrival rate × time in the system.', Utilization: 'Share of time workers are busy: λS/c.', 'Service time': 'Time a worker spends on one request.', 'Queueing delay': 'Time a request waits before a worker starts on it.', 'M/G/c': 'A queue with random arrivals, a general service-time distribution and c workers.' },
    parts: { users: 'Clients sending requests at random times.', q: 'Requests waiting for a free worker.', pool: 'A fixed number of workers, each about 50 ms per request.' },
    interview: [
      qa("What is Little's law and how do you use it?", "L = λW: the average number of items in a system equals the arrival rate times the average time each spends inside. It holds for any stable system. Use it to size pools (a database serving 2,000 queries per second at 5 ms each has about 10 in flight, so a pool of 10–20 is enough), to sanity-check metrics, and to see that latency rises when concurrency is capped.", ['L = λ × W', 'Size pools', 'Check metrics']),
      qa('Why does latency explode as utilization approaches 100%?', 'Arrivals and service times vary, so short bursts arrive faster than the workers can serve them and requests wait. The busier the workers, the less spare capacity there is to absorb a burst, and the expected wait grows roughly like ρ / (1 − ρ): about 4 service times at 80%, 9 at 90% and 99 at 99% for a single server. That is why capacity is planned for 60–75% at peak.', ['Variability causes queues', 'ρ / (1 − ρ)', 'Plan for 60–75%']),
      qa('How big should a database connection pool be?', 'By Little\'s law, connections in use = queries per second × time each query holds a connection. 1,000 queries per second at 10 ms each needs about 10. Add headroom for spikes, but keep it small: the database has a limited number of cores and disks, and too many concurrent queries slow each other down. Many small pools across many app servers add up, so a pooler such as PgBouncer is common.', ['λ × hold time', 'Small pool, headroom', 'Sum across servers'], 'deep'),
      qa('Traffic spiked for one minute and latency stayed high for ten. Why?', 'During the spike arrivals exceeded capacity, so a backlog built up. After the spike the queue drains only at the rate of spare capacity: at 90% normal load, 10% spare capacity drains a backlog ten times slower than it was built. Fix it with more headroom, faster autoscaling, load shedding or bounded queues so stale requests are dropped instead of served late.', ['Backlog drains with spare capacity', 'Headroom, shedding, bounded queues'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Thread pools vs event loops                                          */
/* ------------------------------------------------------------------ */
const MODELS = ['Thread pool (200 threads, 4 cores)', 'Event loop (Node.js, 1 thread)', 'Virtual threads (Java 21 or Go, 4 cores)'];
const modelOf = (s: Record<string, string>) => Math.max(0, MODELS.indexOf(s.model ?? MODELS[0]));
interface ConcWorld {
  result: Record<string, string>;
  history: Cell[][];
}
interface ConcRun {
  p50: number;
  p99: number;
  throughput: number;
  peak: number;
  waiting: number;
  memoryMb: number;
}
/** Requests arrive evenly; each needs `slots` (threads), then CPU on one of `lanes`, then waits for I/O. */
export function runConcurrency(model: number, rps: number, seconds: number, cpu: (k: number) => number, io: number): ConcRun {
  const slots = model === 0 ? 200 : Infinity;
  const lanes = model === 1 ? 1 : 4;
  const slotFree = new MinHeap();
  const laneFree = new MinHeap();
  for (let k = 0; k < lanes; k++) laneFree.push(0);
  const lat: number[] = [];
  const events: [number, number][] = [];
  let done = 0;
  let waiting = 0;
  const total = rps * seconds;
  const end = seconds * 1000;
  for (let k = 0; k < total; k++) {
    const arrive = (k * 1000) / rps;
    let start = arrive;
    if (slots !== Infinity && slotFree.size >= slots) start = Math.max(arrive, slotFree.pop());
    const lane = laneFree.pop();
    const cpuStart = Math.max(start, lane);
    const cpuEnd = cpuStart + cpu(k);
    laneFree.push(cpuEnd);
    const finish = cpuEnd + io;
    if (slots !== Infinity) slotFree.push(finish);
    lat.push(finish - arrive);
    events.push([arrive, 1], [finish, -1]);
    if (finish > end / 2 && finish <= end) done++;
    if (start > end) waiting++;
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let peak = 0;
  for (const [, d] of events) {
    cur += d;
    peak = Math.max(peak, cur);
  }
  const inSlots = Math.min(peak, slots);
  const memoryMb = model === 0 ? 200 * 1 + peak * 0.05 : model === 1 ? 40 + peak * 0.02 : 60 + inSlots * 0.005 + peak * 0.02;
  const sorted = sortNum(lat);
  return { p50: pct(sorted, 50), p99: pct(sorted, 99), throughput: done / (seconds / 2), peak, waiting, memoryMb };
}
const SCENARIOS: Record<string, { rps: number; cpu: (k: number) => number; io: number; text: string }> = {
  io: { rps: 500, cpu: () => 0.5, io: 100, text: '500 req/s, 0.5 ms CPU + 100 ms database each' },
  slowdb: { rps: 500, cpu: () => 0.5, io: 2000, text: '500 req/s, database slows to 2 s' },
  cpu: { rps: 500, cpu: (k) => (k % 500 === 250 ? 300 : 0.5), io: 100, text: '500 req/s, 1 in 500 needs 300 ms of CPU' },
};
function concAction(id: string, label: string, kind: 'primary' | undefined, captionFor: (m: number, r: ConcRun) => string) {
  return {
    id,
    label,
    kind,
    run: (t: import('../engine/tracer').Tracer, w: ConcWorld, _i: Record<string, string>, ctx: { settings: Record<string, string> }) => {
      const m = modelOf(ctx.settings);
      const sc = SCENARIOS[id];
      const r = runConcurrency(m, sc.rps, 10, sc.cpu, sc.io);
      w.result = { model: MODELS[m], scenario: sc.text, throughput: `${Math.round(r.throughput)} req/s`, p50: ms(r.p50), p99: ms(r.p99), 'peak requests in flight': String(r.peak), 'waiting for a thread at 10 s': String(r.waiting), 'memory (estimate)': `${Math.round(r.memoryMb)} MB` };
      w.history.unshift([['thread pool', 'event loop', 'virtual threads'][m], sc.text, Math.round(r.throughput), ms(r.p50), ms(r.p99), r.peak, `${Math.round(r.memoryMb)} MB`]);
      w.history = w.history.slice(0, 9);
      const bad = r.p99 > sc.io * 1.5 + 50 || r.waiting > 0;
      t.send('users', 'srv', `${sc.rps} req/s for 10 s`, { tone: 'req', ms: 2 });
      t.many([['srv', 'db', `${Math.min(r.peak, m === 0 ? 200 : r.peak)} queries waiting`, 'db']], { title: 'Requests wait on I/O', caption: m === 0 ? `Each request holds one of 200 threads for its whole life, including the ${ms(sc.io)} it waits for the database.` : m === 1 ? 'One thread runs JavaScript. While a request waits for the database, the event loop handles other requests; the waiting costs only a small callback object.' : 'Each request gets its own virtual thread. When it blocks on I/O, the runtime parks it and runs another on the same OS thread.', ms: Math.min(sc.io, 400) });
      t.reply('srv', 'users', `p99 ${ms(r.p99)} · ${Math.round(r.throughput)} req/s`, { tone: bad ? 'err' : 'ok', caption: captionFor(m, r) });
    },
  };
}
export const threadsVsEventLoop = defineLab({
  id: 'threads-vs-event-loop',
  title: 'Thread pools vs event loops vs virtual threads',
  category: 'Performance',
  topics: [],
  summary: 'The same server built three ways: a pool of 200 threads, a single-threaded event loop (Node.js), and virtual threads (Java 21, Go). Run normal I/O-heavy traffic, a slow database and a request that hogs the CPU, and compare throughput, p99 and memory.',
  learn: [
    'Most backend requests spend their time waiting on I/O (database, other services), not on the CPU.',
    'A thread per request is simple, but each OS thread costs memory (a stack reserved per thread) and a pool caps concurrency: when the database slows down, every thread waits and new requests queue.',
    'An event loop runs many requests on one thread by never blocking on I/O. It handles huge concurrency cheaply, but any CPU-heavy work blocks every other request.',
    'Virtual threads and goroutines look like blocking code but park cheaply on I/O, giving the concurrency of an event loop with the programming model of threads.',
    "By Little's law, concurrency needed = throughput × time per request: 500 req/s × 2 s = 1,000 requests in flight.",
  ],
  tryThis: ['Run each scenario with the thread pool, then switch the model and run them again; compare in the table.', 'Look at "Database slows to 2 s" with the thread pool.', 'Look at "One request hogs the CPU" with the event loop.'],
  nodes: [n('users', 'Clients', 'user', 0, 50), n('srv', 'API server', 'server', 42, 50, 'one process'), n('db', 'Database', 'db', 84, 50, '100 ms per query')],
  edges: edges('users-srv', 'srv-db'),
  settings: [{ name: 'model', label: 'Concurrency model', type: 'select', options: MODELS }],
  init: (): ConcWorld => ({ result: {}, history: [] }),
  view: (w) => ({
    panels: [
      stats('📊 Last run', Object.keys(w.result).length ? w.result : { 'run a scenario': '—' }),
      table('🧪 Compare runs', ['model', 'scenario', 'req/s', 'p50', 'p99', 'in flight', 'memory'], w.history, undefined, 'req/s is measured over the last 5 seconds. Memory: about 1 MB of stack per OS thread, a few KB per virtual thread, under 1 KB of callbacks per pending request in Node.js, plus request data.', true),
    ],
  }),
  actions: [
    concAction('io', 'Normal traffic: I/O-heavy requests', 'primary', (m, r) => (m === 0 ? `About ${r.peak} requests are in flight (500/s × 0.1 s, Little's law), well under 200 threads. Thread-per-request works fine here.` : m === 1 ? `The event loop is busy only ${Math.round(500 * 0.5 / 10)}% of the time; the rest is waiting on the database, which costs nothing. p99 ${ms(r.p99)}.` : `Virtual threads behave like the thread pool here, with less memory per request.`)),
    concAction('slowdb', 'Database slows to 2 s per query', undefined, (m, r) => (m === 0 ? `Now 500/s × 2 s = 1,000 requests want to be in flight, but there are only 200 threads. Throughput drops to ${Math.round(r.throughput)} req/s, ${r.waiting.toLocaleString()} requests are still waiting for a thread after 10 s and p99 is ${ms(r.p99)} (if clients wait that long): thread pool exhaustion. The server looks dead though its CPU is idle.` : m === 1 ? `About ${r.peak} requests wait at once, and that is fine for an event loop: each is a small object. Responses take 2 s because the database does, not because the server is stuck.` : `Virtual threads park about ${r.peak} waiting requests cheaply. Latency follows the database (${ms(r.p50)}); nothing queues inside the server.`)),
    concAction('cpu', 'One request in 500 hogs the CPU for 300 ms', undefined, (m, r) => (m === 1 ? `Every 300 ms CPU job blocks the only thread, so every request that arrives meanwhile waits: p99 rises to ${ms(r.p99)}. In Node.js move CPU work to worker threads or another service, and watch event-loop lag.` : `The slow job occupies one core of four for 300 ms; other requests keep running on the other cores. p99 stays at ${ms(r.p99)}.`)),
  ],
  explain: {
    what: 'A server must handle many requests at once while most of them wait on I/O. Thread pools, event loops and virtual threads are three ways to do that, with different limits on concurrency, memory use and sensitivity to CPU-heavy work.',
    how: ['Thread pool: each request runs on an OS thread from a fixed pool; blocking I/O blocks that thread.', 'Concurrency is capped by the pool size; when all threads wait (slow database), new requests queue.', 'Event loop: one thread runs callbacks; I/O is non-blocking and completion events schedule the next callback.', 'CPU work in a callback delays every other callback (event-loop lag).', 'Virtual threads or goroutines: the runtime multiplexes many lightweight threads on a few OS threads and parks them on blocking I/O.'],
    real: ['Thread pools: classic Java servlet containers (Tomcat), Spring MVC, Ruby Puma, Python gunicorn sync workers', 'Event loops: Node.js, Nginx, Netty, Python asyncio, Redis (single-threaded command execution)', 'Lightweight threads: Go goroutines, Java 21 virtual threads (Project Loom), Erlang processes, Kotlin coroutines'],
    mistakes: ['Synchronous CPU-heavy code (bcrypt, image resizing, big JSON parsing) on the Node.js event loop.', 'Raising the thread pool to thousands to survive a slow dependency, instead of timeouts and bulkheads.', 'Blocking calls inside an async framework (a sync database driver in asyncio).', 'Pinning virtual threads with long synchronized blocks around blocking I/O (Java 21).'],
    terms: { 'Thread pool': 'A fixed set of OS threads that take requests from a queue.', 'Event loop': 'A single thread that runs callbacks as I/O events complete.', 'Virtual thread': 'A lightweight thread managed by the runtime, parked cheaply on blocking I/O.', 'Event-loop lag': 'How late callbacks run because the loop was busy.', 'Thread pool exhaustion': 'All threads busy (often waiting), so new work queues.', Bulkhead: 'Separate pools per dependency so one slow dependency cannot use all threads.' },
    parts: { users: 'Clients sending requests.', srv: 'The API server with the selected concurrency model.', db: 'The database each request waits on.' },
    interview: [
      qa('Thread-per-request or event loop: what are the trade-offs?', 'Thread-per-request code is simple and blocking, and uses all cores, but each OS thread costs memory and scheduling, so concurrency is limited to the pool size and a slow dependency can exhaust it. An event loop handles very high concurrency with little memory because waiting requests are just callbacks, but it runs on one thread per process, so CPU-heavy work blocks everything and code must be non-blocking. Virtual threads or goroutines combine blocking-style code with cheap concurrency.', ['Threads: simple, capped, memory', 'Event loop: cheap waiting, CPU blocks all', 'Virtual threads: both']),
      qa('Your Java service with 200 threads stops responding when a downstream service slows down, while CPU is idle. What happened and how do you fix it?', 'Thread pool exhaustion: every thread is blocked waiting for the slow dependency, so new requests queue even though the CPU is idle (Little\'s law: in-flight requests = rate × latency, which jumped). Fix with short timeouts on the dependency, a circuit breaker, a bulkhead (a separate small pool or semaphore per dependency), and load shedding; virtual threads remove the thread cap but not the need for timeouts.', ['Threads all waiting', 'Timeouts, breaker, bulkhead', 'Shed load'], 'deep'),
      qa('Why is CPU-heavy work dangerous in Node.js, and what do you do instead?', 'JavaScript runs on one thread, so a 300 ms CPU task delays every other request on that process by up to 300 ms, and the health check too. Measure event-loop lag, and move CPU work to worker threads, a separate service or a queue of background workers, or use native async libraries (for example async bcrypt, which uses the libuv thread pool). Scale out with one process per core.', ['One JS thread', 'Worker threads / separate service', 'Watch event-loop lag']),
      qa('What do Java virtual threads change for backend services?', 'They let each request run on its own cheap thread with ordinary blocking code; when it blocks on I/O the JVM unmounts it from the carrier OS thread. A service can have hundreds of thousands of concurrent requests without a reactive framework. Limits remain elsewhere: database connection pools, downstream capacity and CPU. Watch for pinning (synchronized blocks around blocking calls in Java 21) and for thread-local caches sized per thread.', ['Cheap blocking threads', 'Limits move to pools and CPU', 'Pinning'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Garbage-collection pauses                                            */
/* ------------------------------------------------------------------ */
const COLLECTORS = ['G1 (Java default)', 'Parallel (throughput)', 'ZGC (concurrent, low pause)'];
const CACHES = ['unbounded query cache (release 4.2)', 'bounded LRU cache (400 MB)'];
interface Pause {
  t: number;
  dur: number;
  kind: string;
}
interface GcRun {
  pauses: Pause[];
  log: string[];
  oom: number | null;
  windows: Cell[][];
  lat: number[];
  errors: number;
  liveEnd: number;
  peakLive: number;
  downtime: number;
}
export function simulateGc(collector: number, unbounded: boolean, heapGb: number, seconds = 180): GcRun {
  const H = heapGb * 1024;
  const Y = H * 0.25;
  const O = H - Y;
  const BASE = 1500;
  const ALLOC = 600;
  const dt = 0.1;
  const pauses: Pause[] = [];
  const log: string[] = [];
  let eden = 0;
  let cache = 0;
  let garbage = 0;
  let marking = -1;
  let nextFull = 0;
  let crashedUntil = -1;
  let oom: number | null = null;
  let downtime = 0;
  let gcN = 0;
  const say = (t: number, s: string) => log.push(`[${t.toFixed(1)}s][gc] GC(${gcN++}) ${s}`);
  const fmt = (mb: number) => `${Math.round(mb)}M`;
  const liveAt: number[] = [];
  let peakLive = 0;
  for (let step = 0; step < seconds / dt; step++) {
    const t = step * dt;
    if (crashedUntil > 0) {
      downtime += dt;
      if (t >= crashedUntil) {
        crashedUntil = -1;
        eden = 0;
        cache = 0;
        garbage = 0;
        log.push(`[${t.toFixed(1)}s] service restarted by the orchestrator (cold JVM, empty cache)`);
      }
      liveAt.push(0);
      continue;
    }
    cache = unbounded ? cache + 30 * dt : Math.min(400, cache + 30 * dt);
    const live = BASE + cache;
    liveAt.push(live);
    peakLive = Math.max(peakLive, live);
    eden += ALLOC * dt;
    if (eden >= Y) {
      const dur = collector === 2 ? 0.4 : 8 + 0.004 * Y;
      pauses.push({ t, dur, kind: collector === 2 ? 'ZGC pause (mark start)' : 'young' });
      if (collector !== 2) say(t, `Pause Young (Normal) ${fmt(eden + live + garbage)}->${fmt(live + garbage + 15)}(${fmt(H)}) ${dur.toFixed(1)}ms`);
      eden = 0;
      garbage += 15;
    }
    const old = live + garbage;
    const limit = collector === 2 ? H * 0.98 : O;
    if (live > limit) {
      oom = oom ?? t;
      log.push(`[${t.toFixed(1)}s] java.lang.OutOfMemoryError: Java heap space (live ${fmt(live)} > ${fmt(limit)})`);
      pauses.push({ t, dur: 0, kind: 'OutOfMemoryError' });
      crashedUntil = t + 30;
      continue;
    }
    if (collector === 0) {
      if (marking < 0 && old > 0.45 * H) {
        marking = t + 3;
        say(t, `Concurrent Mark Cycle started (old ${fmt(old)}, over 45% of heap)`);
      }
      if (marking >= 0 && t >= marking) {
        marking = -1;
        for (let k = 0; k < 3; k++) pauses.push({ t: t + k, dur: 35 + live / 200, kind: 'mixed' });
        say(t, `Pause Young (Mixed) ×3 reclaim ${fmt(garbage)} of old garbage, ${(35 + live / 200).toFixed(0)}ms each`);
        garbage = 0;
      }
      if (old > 0.95 * O && t >= nextFull) {
        const dur = 200 + (600 * live) / 1024;
        pauses.push({ t, dur, kind: 'FULL GC' });
        say(t, `Pause Full (G1 Compaction Pause) ${fmt(old)}->${fmt(live)}(${fmt(H)}) ${dur.toFixed(0)}ms`);
        garbage = 0;
        nextFull = t + dur / 1000 + 1;
      }
    } else if (collector === 1) {
      if (old > 0.98 * O && t >= nextFull) {
        const dur = 150 + (900 * live) / 1024;
        pauses.push({ t, dur, kind: 'FULL GC' });
        say(t, `Pause Full (Ergonomics) ${fmt(old)}->${fmt(live)}(${fmt(H)}) ${dur.toFixed(0)}ms`);
        garbage = 0;
        nextFull = t + dur / 1000 + 1;
      }
    } else {
      if (marking < 0 && old > 0.7 * H) {
        marking = t + 2;
        say(t, `Garbage Collection (Proactive) concurrent, pauses under 1 ms`);
      }
      if (marking >= 0 && t >= marking) {
        marking = -1;
        garbage = 0;
      }
      if (live > 0.8 * H && step % 10 === 0) {
        pauses.push({ t, dur: 300, kind: 'allocation stall' });
        if (step % 50 === 0) log.push(`[${t.toFixed(1)}s][gc] Allocation Stall (http-nio-8080-exec) 300ms: heap almost full of live data`);
      }
    }
  }
  // Requests: 300 per second, about 25 ms of work each; a request that arrives during a pause waits it out.
  const r = seeded(99);
  const lat: number[] = [];
  let errors = 0;
  const windows: Cell[][] = [];
  const sortedPauses = [...pauses].filter((p) => p.dur > 0).sort((a, b) => a.t - b.t);
  let pi = 0;
  let winLat: number[] = [];
  let winErr = 0;
  const crashes = pauses.filter((p) => p.kind === 'OutOfMemoryError').map((p) => p.t);
  for (let k = 0; k < seconds * 300; k++) {
    const at = k / 300;
    if (crashes.some((c) => at >= c && at < c + 30)) {
      errors++;
      winErr++;
    } else {
      while (pi < sortedPauses.length && sortedPauses[pi].t + sortedPauses[pi].dur / 1000 < at) pi++;
      let l = 18 + 14 * r();
      for (let j = pi; j < sortedPauses.length && sortedPauses[j].t <= at; j++) {
        const p = sortedPauses[j];
        if (at >= p.t && at < p.t + p.dur / 1000) l += (p.t + p.dur / 1000 - at) * 1000;
      }
      if (l > 1000) {
        errors++;
        winErr++;
      }
      lat.push(Math.min(l, 1000));
      winLat.push(l);
    }
    if ((k + 1) % (300 * 20) === 0) {
      const s = Math.round(at - 19.99);
      windows.push([`${s}–${s + 20} s`, `${Math.round(liveAt[Math.min(liveAt.length - 1, Math.round((at * 10)))] ?? 0)} MB`, ms(pct(sortNum(winLat), 99)), winErr]);
      winLat = [];
      winErr = 0;
    }
  }
  return { pauses, log, oom, windows, lat: sortNum(lat), errors, liveEnd: liveAt[liveAt.length - 1] ?? 0, peakLive, downtime };
}
interface GcWorld {
  result: Record<string, string>;
  longest: BarItem[];
  windows: Cell[][];
  log: string;
  histo: string;
  down: boolean;
}
const gcCollector = (s: Record<string, string>) => Math.max(0, COLLECTORS.indexOf(s.collector ?? COLLECTORS[0]));
const gcUnbounded = (s: Record<string, string>) => Math.max(0, CACHES.indexOf(s.cache ?? CACHES[0])) === 0;
export const gcPauses = defineLab({
  id: 'gc-pauses',
  title: 'Garbage-collection pauses and memory leaks',
  category: 'Performance',
  topics: [],
  summary: 'A JVM search service gets slow every few minutes and then crashes. Run 3 minutes of traffic, read the GC log, take a heap histogram, and see how the collector, the heap size and an unbounded cache change the pauses your users feel.',
  learn: [
    'Garbage-collected runtimes (JVM, .NET, Go, Node.js) free memory automatically, but some of that work stops the application threads: a pause.',
    'Young collections are frequent and short because most objects die young. Objects that survive are promoted to the old generation.',
    'If live data keeps growing (an unbounded cache, a leak), the old generation fills, the collector runs full collections with long stop-the-world pauses, and finally the process dies with OutOfMemoryError.',
    'Requests that arrive during a pause wait for it: p50 looks fine while p99 and timeouts jump. A long pause can also fail health checks.',
    'Low-pause collectors (ZGC, Shenandoah) do most work concurrently, but they cannot save a heap full of live data. A bigger heap only delays the crash.',
  ],
  tryThis: ['Run with G1 and the unbounded cache; read the GC log and the heap histogram.', 'Switch to the bounded cache and run again.', 'Try ZGC with the unbounded cache, then a 16 GB heap.'],
  nodes: [n('users', 'Users', 'user', 0, 50), n('lb', 'Load balancer', 'lb', 24, 50, 'health check 2 s'), n('svc', 'Search API (JVM)', 'server', 52, 50, '300 req/s'), n('heap', 'Heap', 'pool', 52, 12, 'young + old'), n('os', 'OpenSearch', 'search', 84, 50, '~20 ms')],
  edges: edges('users-lb', 'lb-svc', 'svc-os', '~svc-heap'),
  settings: [
    { name: 'collector', label: 'Garbage collector', type: 'select', options: COLLECTORS },
    { name: 'cache', label: 'Query cache', type: 'select', options: CACHES },
  ],
  init: (): GcWorld => ({ result: {}, longest: [], windows: [], log: '', histo: '', down: false }),
  view: (w) => ({
    nodes: { svc: w.down ? { badge: 'OutOfMemoryError', tone: 'err', down: true } : { badge: w.result['longest pause'] ? `longest pause ${w.result['longest pause']}` : 'ready', tone: w.result['longest pause'] ? 'warn' : 'ok' }, heap: { badge: w.result['peak live data'] ? `live ${w.result['peak live data']}` : 'run it', tone: 'info' } },
    panels: [
      stats('📊 3 minutes of traffic', Object.keys(w.result).length ? w.result : { 'run it': '—' }),
      bars('⏸ Longest pauses', w.longest, 'Stop-the-world time; every request that arrives meanwhile waits.'),
      table('🕒 Every 20 seconds', ['window', 'live data in heap', 'p99 latency', 'failed requests'], w.windows),
      code('📜 GC log (-Xlog:gc)', w.log || '(run traffic first)'),
      code('🔬 Heap histogram (jmap -histo:live)', w.histo || '(take one after running traffic)'),
    ],
  }),
  actions: [
    {
      id: 'run',
      label: 'Run 3 minutes of traffic',
      kind: 'primary',
      fields: [{ name: 'heap', label: 'heap size (-Xmx)', type: 'select', options: ['8 GB', '16 GB'] }],
      run: (t, w, i, ctx) => {
        const col = gcCollector(ctx.settings);
        const unb = gcUnbounded(ctx.settings);
        const heap = (i.heap ?? '8 GB').startsWith('16') ? 16 : 8;
        const g = simulateGc(col, unb, heap);
        const young = g.pauses.filter((p) => p.kind === 'young' || p.kind.startsWith('ZGC'));
        const full = g.pauses.filter((p) => p.kind === 'FULL GC');
        const stalls = g.pauses.filter((p) => p.kind === 'allocation stall');
        const longest = [...g.pauses].sort((a, b) => b.dur - a.dur);
        const paused = g.pauses.reduce((s, p) => s + p.dur, 0) / 1000;
        w.down = g.oom !== null;
        w.result = { collector: COLLECTORS[col], heap: `${heap} GB`, cache: unb ? 'unbounded' : 'bounded', 'young pauses': `${young.length} × ~${ms(young[0]?.dur ?? 0)}`, 'full GCs': String(full.length), 'allocation stalls': String(stalls.length), 'longest pause': ms(longest[0]?.dur ?? 0), 'time paused': `${((paused / 180) * 100).toFixed(1)}%`, p50: ms(pct(g.lat, 50)), p99: ms(pct(g.lat, 99)), 'failed requests': g.errors.toLocaleString(), 'peak live data': `${(g.peakLive / 1024).toFixed(1)} GB`, OutOfMemoryError: g.oom === null ? 'no' : `at ${g.oom.toFixed(0)} s` };
        w.longest = longest.slice(0, 8).filter((p) => p.dur > 0).map((p) => ({ label: `${p.kind} at ${p.t.toFixed(0)} s`, start: 0, dur: p.dur, tone: p.dur > 1000 ? 'err' : p.dur > 100 ? 'warn' : 'ok' }));
        w.windows = g.windows;
        w.log = [...g.log.filter((l) => !l.includes('Pause Young (Normal)')).slice(-10), ...g.log.filter((l) => l.includes('Pause Young (Normal)')).slice(-2)].sort((a, b) => parseFloat(a.slice(1)) - parseFloat(b.slice(1))).join('\n');
        w.histo = '';
        t.many([['users', 'lb', '300 req/s', 'req'], ['lb', 'svc', 'forward', 'req'], ['svc', 'os', 'search ~20 ms', 'db']], { title: '3 minutes of traffic', caption: 'Each request allocates objects: parsed queries, results, JSON. About 600 MB of short-lived objects per second.', ms: 3 });
        t.work('heap', `${young.length} young collections`, { tone: 'ok', caption: col === 2 ? 'ZGC collects concurrently with the application; its pauses stay under a millisecond.' : `Eden fills every few seconds; a young collection copies the few live objects and frees the rest in about ${ms(young[0]?.dur ?? 0)}. These are cheap.` });
        if (full.length) t.work('svc', `⏸ ${full.length} full GC${full.length > 1 ? 's' : ''}, up to ${ms(full.reduce((m, p) => Math.max(m, p.dur), 0))}`, { tone: 'err', caption: `The old generation filled up with live cache entries, so the collector had to stop every thread and compact the whole old generation. Requests that arrived during the pause waited up to ${ms(longest[0].dur)}; p99 is ${ms(pct(g.lat, 99))} while p50 is still ${ms(pct(g.lat, 50))}.` });
        if (stalls.length) t.work('svc', `${stalls.length} allocation stalls`, { tone: 'warn', caption: 'ZGC kept pauses short, but the heap was nearly full of live data, so threads had to wait for memory (allocation stalls). Low-pause collectors do not fix a leak.' });
        if (longest[0] && longest[0].dur > 2000) t.send('lb', 'svc', 'health check timed out', { tone: 'err', caption: 'A pause longer than the 2 s health-check timeout makes the load balancer think the server is dead, which moves its traffic to the others and can spread the problem.' });
        if (g.oom !== null) t.work('svc', `💥 OutOfMemoryError at ${g.oom.toFixed(0)} s`, { tone: 'err', caption: `Live data grew to more than the old generation can hold, so the JVM died and was restarted 30 s later with an empty cache. ${g.errors.toLocaleString()} requests failed. ${heap === 8 ? 'A 16 GB heap would only delay this.' : ''}` });
        t.reply('svc', 'users', `p50 ${ms(pct(g.lat, 50))} · p99 ${ms(pct(g.lat, 99))}`, { tone: full.length || g.oom !== null || stalls.length ? 'err' : 'ok', caption: !unb ? 'With a bounded cache, live data stays flat: only cheap young collections and an occasional mixed collection. Same code, no pauses to speak of.' : g.oom === null && !full.length ? 'No crash in these 3 minutes, but live data is still climbing. Look at the live data column: this is a leak that will fail later.' : 'The root cause is not the collector: it is the cache that never evicts. Fix the leak first, then tune GC.' });
      },
    },
    {
      id: 'histo',
      label: 'Take a heap histogram',
      run: (t, w, _i, ctx) => {
        const unb = gcUnbounded(ctx.settings);
        const cacheMb = unb ? 4200 : 400;
        w.histo = [' num     #instances         #bytes  class name', '----------------------------------------------', `   1:      ${unb ? '21,504,117' : ' 2,048,000'}   ${String(Math.round(cacheMb * 1048576 * 0.45)).padStart(13)}  com.example.search.QueryCache$Entry`, `   2:      ${unb ? '21,504,117' : ' 2,048,000'}   ${String(Math.round(cacheMb * 1048576 * 0.35)).padStart(13)}  [B (byte arrays: cached JSON)`, `   3:       ${unb ? '1,212,334' : '1,190,220'}     ${String(110 * 1048576)}  java.util.HashMap$Node`, '   4:         402,118      48,254,160  java.lang.String', '   5:          51,200      24,576,000  org.opensearch.client.Response', `Total live: ${((1500 + cacheMb) / 1024).toFixed(1)} GB`].join('\n');
        t.call('svc', 'heap', 'jmap -histo:live <pid>', unb ? 'QueryCache$Entry: 21.5M instances' : 'nothing unusual', { tone: unb ? 'err' : 'ok', caption: unb ? 'Most of the heap is QueryCache entries: 21 million of them, never evicted. Release 4.2 added a cache keyed by the full query string, and users rarely repeat queries exactly. Fix: a bounded cache (Caffeine with maximumSize or maximumWeight, and an expiry), plus a heap-usage alert on live data after GC.' : 'The cache stays at its limit; the largest classes are normal request objects.' });
      },
    },
  ],
  explain: {
    what: 'A garbage collector finds memory the program no longer uses and frees it. Part of that work pauses the application. Short, frequent pauses are normal; long pauses and growing live data are performance bugs that show up as p99 spikes, timeouts and crashes.',
    how: ['New objects are allocated in the young generation (eden); most die quickly.', 'A young collection copies the survivors and frees everything else; it is short because few objects survive.', 'Objects that survive several collections are promoted to the old generation.', 'The old generation is collected less often: concurrently in G1 and ZGC, with a stop-the-world compaction in Parallel or when G1 runs out of space (Full GC).', 'If live data keeps growing, collections free less each time, run more often, and finally the heap is full of live objects: OutOfMemoryError.', 'Requests arriving during a pause wait until it ends.'],
    real: ['JVM collectors: G1 (default since Java 9), Parallel, ZGC and Shenandoah for sub-millisecond pauses', 'Go has a concurrent collector tuned by GOGC and GOMEMLIMIT; .NET has workstation and server GC; V8 in Node.js has a generational collector', 'Tools: GC logs (-Xlog:gc*), jmap and jcmd heap dumps, Eclipse MAT, async-profiler allocation profiling, JFR'],
    mistakes: ['Raising the heap size to "fix" a leak, which only makes the crash later and the full GCs longer.', 'Unbounded caches and maps keyed by user input.', 'Only alerting on CPU and average latency; watch GC pause time, heap after GC and p99.', 'Health-check timeouts shorter than possible pauses without understanding the cascade.'],
    terms: { 'Stop-the-world pause': 'Time when all application threads are stopped for the collector.', 'Young generation': 'Area for new objects, collected often and quickly.', 'Old generation': 'Area for long-lived objects.', 'Full GC': 'Collection of the whole heap, usually with a long pause.', 'Live data': 'Memory still reachable after a collection; if it keeps growing, there is a leak.', 'Allocation stall': 'A thread waits because the heap has no free memory yet.' },
    parts: { users: 'Users sending search requests.', lb: 'Load balancer with health checks.', svc: 'The JVM service; pauses stop all its request threads.', heap: 'The Java heap: young and old generations.', os: 'OpenSearch backend, fast (about 20 ms).' },
    interview: [
      qa('Your service has a fine p50 but terrible p99, and spikes every few minutes. How do you investigate?', 'Check whether the spikes line up with pauses: GC logs or GC pause metrics, and heap used after each collection. If pauses match, look at whether live data grows over time (a leak) or the allocation rate is very high. Take a heap histogram or dump to find what is retained, and an allocation profile to find who allocates. Also rule out other periodic causes such as cron jobs, cache expiry waves and compactions.', ['Correlate with GC logs', 'Heap after GC trend', 'Histogram / dump, allocation profile']),
      qa('What causes long GC pauses and how do you reduce them?', 'Long pauses come from collecting a large old generation stop-the-world (full GCs), very large live data sets, or huge allocation rates. Reduce allocation (reuse buffers, avoid needless copies), fix leaks so live data stays bounded, size the heap for live data plus headroom, and use a low-pause collector (G1 tuned with a pause goal, ZGC or Shenandoah) when latency matters more than throughput.', ['Full GC of big old gen', 'Allocate less, fix leaks', 'Low-pause collector']),
      qa('Would increasing the heap from 8 GB to 16 GB fix a memory leak?', 'No. It delays the OutOfMemoryError, and with a stop-the-world full collection the pauses get longer because there is more to scan. The fix is to find what keeps growing (a heap histogram usually shows it) and bound it: a cache with a size limit and expiry, removing listeners, closing resources. Then size the heap for the real live set.', ['Delays the crash', 'Longer full GCs', 'Bound what grows']),
      qa('How can a GC pause on one server cause a wider outage?', 'During a long pause the server answers nothing, so load balancer health checks time out and the server is removed, and its traffic moves to the other servers, which may already be near capacity. Clients time out and retry, adding load. If several servers pause together, the cascade spreads. Use health-check timeouts that tolerate short pauses, limit retries, and fix the pauses.', ['Health checks fail', 'Traffic shifts, retries', 'Cascade'], 'deep'),
    ],
  },
});

export const performanceLabs = [tailLatency, littlesLaw, threadsVsEventLoop, gcPauses];
