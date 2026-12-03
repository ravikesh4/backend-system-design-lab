import { list, objTable, stats, table } from '../engine/panels';
import { fmtMs, fnv1a, num } from '../engine/sim/util';
import type { PacketSpec, Tracer } from '../engine/tracer';
import { defineLab, type Ctx, type EdgeDef, type Input, type ListItem, type NodeDef } from '../engine/types';
import { edges, n } from './common';

/* ------------------------------------------------------------------ */
/* Load balancing                                                      */
/* ------------------------------------------------------------------ */

const LB_ALGOS = ['round robin', 'least connections', 'IP hash (sticky)'];
const IPS = ['10.0.0.5', '10.0.0.9', '10.0.0.23', '10.0.0.41', '10.0.0.77', '10.0.0.88'];

interface Srv {
  id: string;
  up: boolean;
  known: boolean;
  handled: number;
}
interface LbWorld {
  servers: Srv[];
  rr: number;
  last: string;
}

function pickServer(w: LbWorld, algo: string, ip: string, active: Map<string, number>): Srv | undefined {
  const cands = w.servers.filter((s) => s.known);
  if (!cands.length) return undefined;
  if (algo === LB_ALGOS[1]) return cands.reduce((a, b) => ((active.get(b.id) ?? 0) < (active.get(a.id) ?? 0) ? b : a));
  if (algo === LB_ALGOS[2]) return cands[fnv1a(ip) % cands.length];
  return cands[w.rr++ % cands.length];
}

/** Routes one request; marks dead servers as down after a failed attempt (passive health check). */
function route(w: LbWorld, algo: string, ip: string, active: Map<string, number>): { failed: Srv[]; srv?: Srv } {
  const failed: Srv[] = [];
  for (let k = 0; k < w.servers.length; k++) {
    const s = pickServer(w, algo, ip, active);
    if (!s) return { failed };
    if (s.up) return { failed, srv: s };
    s.known = false;
    failed.push(s);
  }
  return { failed };
}

export const loadBalancing = defineLab({
  id: 'load-balancing',
  title: 'Load balancing & horizontal scaling',
  category: 'Scaling & reliability',
  topics: ['Building for Scale', 'Horizontal/Vertical Scaling', 'Nginx', 'Graceful Degradation'],
  summary: 'A load balancer spreads requests over several identical servers. Compare round robin, least connections and IP hash; kill a server and watch health checks route around it; add servers to scale out.',
  learn: [
    'Horizontal scaling = more identical servers behind a load balancer. Vertical scaling = a bigger machine. Horizontal needs stateless servers (sessions in Redis, files in object storage).',
    'Round robin takes turns. Least connections prefers the least busy server, which helps when one server is slow.',
    'IP hash sends the same client to the same server (sticky sessions). Simple, but load can be uneven.',
    'Health checks remove dead servers. Passive checks notice failures on real traffic; active checks probe /health periodically.',
  ],
  tryThis: ['Send 6 requests with round robin, then least connections (server 1 is slow): compare who handled what.', 'Kill server 2, send requests: the first one hits the dead server and is retried.', 'Add a server and send a burst again.'],
  nodes: (w: LbWorld): NodeDef[] => [
    n('users', 'Users', 'user', 0, 50, 'many clients'),
    n('lb', 'Load balancer', 'lb', 38, 50, 'Nginx / AWS ALB'),
    ...w.servers.map((s, k) => n(s.id, `Server ${k + 1}`, 'server', 92, w.servers.length === 1 ? 50 : (k / (w.servers.length - 1)) * 100, k === 0 ? 'slow: 300 ms' : '60 ms')),
  ],
  edges: (w: LbWorld): EdgeDef[] => [{ from: 'users', to: 'lb' }, ...w.servers.map((s) => ({ from: 'lb', to: s.id, dashed: !s.known }))],
  settings: [{ name: 'algo', label: 'Algorithm', type: 'select', options: LB_ALGOS }],
  init: (): LbWorld => ({ servers: [1, 2, 3].map((k) => ({ id: `s${k}`, up: true, known: true, handled: 0 })), rr: 0, last: '—' }),
  view: (w) => ({
    panels: [
      objTable(
        '🖥️ Server pool',
        w.servers.map((s, k) => ({ server: `Server ${k + 1}`, actually: s.up ? 'up' : 'DOWN', 'LB thinks': s.known ? 'healthy' : 'removed', 'requests handled': s.handled })),
        'server',
      ),
      stats('📊 Last burst', { distribution: w.last }),
    ],
    nodes: Object.fromEntries(w.servers.map((s) => [s.id, { badge: `${s.handled} handled${s.known ? '' : ' · out of pool'}`, tone: s.up ? ('ok' as const) : ('err' as const), down: !s.up }])),
  }),
  actions: [
    {
      id: 'one',
      label: 'Send 1 request',
      kind: 'primary',
      fields: [{ name: 'ip', label: 'Client IP', type: 'select', options: IPS }],
      run: (t, w, i) => {
        t.send('users', 'lb', `GET /products (from ${i.ip})`, { ms: 10 });
        const { failed, srv } = route(w, i.algo, i.ip, new Map());
        for (const f of failed) {
          t.call('lb', f.id, 'GET /products', '✖ connection refused', { backTone: 'err', ms: 5, caption: `${f.id} is dead but the LB did not know yet. The attempt fails, the LB removes it from the pool (passive health check) and retries another server.` });
        }
        if (!srv) {
          t.reply('lb', 'users', '503 no healthy upstream', { ms: 10 });
          return;
        }
        srv.handled++;
        const k = w.servers.indexOf(srv);
        t.call('lb', srv.id, 'GET /products', '200 OK', {
          ms: k === 0 ? 300 : 60,
          caption: i.algo === LB_ALGOS[2] ? `hash(${i.ip}) picks server ${k + 1}. This client always lands here while the pool is unchanged.` : `${i.algo} picks server ${k + 1}.`,
        });
        t.reply('lb', 'users', '200 OK', { ms: 10 });
      },
    },
    {
      id: 'burst',
      label: 'Send 6 requests (different users)',
      run: (t, w, i) => {
        const inflight: { id: string; end: number }[] = [];
        const assign: [string, string][] = [];
        const fails: PacketSpec[] = [];
        IPS.forEach((ip, k) => {
          const now = k * 20;
          const active = new Map<string, number>();
          for (const f of inflight) if (f.end > now) active.set(f.id, (active.get(f.id) ?? 0) + 1);
          const { failed, srv } = route(w, i.algo, ip, active);
          failed.forEach((f) => fails.push(['lb', f.id, `req ${k + 1}`, 'req', '✖ refused']));
          if (srv) {
            srv.handled++;
            inflight.push({ id: srv.id, end: now + (srv.id === w.servers[0].id ? 300 : 60) });
            assign.push([ip, srv.id]);
          }
        });
        t.many(IPS.map((ip, k) => ['users', 'lb', `req ${k + 1}`] as PacketSpec), { ms: 10, caption: '6 requests arrive 20 ms apart.' });
        if (fails.length) t.many(fails, { ms: 5, caption: 'Requests sent to the dead server fail and are retried elsewhere. The LB now keeps it out of the pool.' });
        t.many(
          assign.map(([, id], k) => ['lb', id, `req ${k + 1}`, 'req', '200'] as PacketSpec),
          {
            ms: 300,
            caption:
              i.algo === LB_ALGOS[1]
                ? 'Least connections: server 1 is slow, so its requests stay open longer and it gets fewer new ones.'
                : i.algo === LB_ALGOS[2]
                  ? 'IP hash: each client IP always maps to the same server, so the split depends on the IPs.'
                  : 'Round robin: strict turns, regardless of how busy each server is.',
          },
        );
        const counts = new Map<string, number>();
        assign.forEach(([, id]) => counts.set(id, (counts.get(id) ?? 0) + 1));
        w.last = w.servers.map((s, k) => `S${k + 1}: ${counts.get(s.id) ?? 0}`).join(' · ');
        t.many(assign.map((_, k) => ['lb', 'users', `200 (req ${k + 1})`] as PacketSpec), { ms: 10, caption: `Split for this burst: ${w.last}.` });
      },
    },
    {
      id: 'kill',
      label: 'Kill a server',
      kind: 'danger',
      fields: [{ name: 'srv', label: 'Server', type: 'select', options: ['2', '1', '3', '4', '5'] }],
      run: (t, w, i) => {
        const s = w.servers[num(i.srv, 2) - 1];
        if (!s) {
          t.note('No such server.');
          return;
        }
        s.up = false;
        t.work(s.id, '💥 crashed', { tone: 'err', caption: 'The process died. The load balancer does not know yet.' });
      },
    },
    {
      id: 'health',
      label: 'Run active health checks',
      kind: 'ghost',
      run: (t, w) => {
        t.many(
          w.servers.map((s) => ['lb', s.id, 'GET /health', 'info', s.up ? '200' : '✖ timeout'] as PacketSpec),
          { ms: 1000, caption: 'Every few seconds the LB probes each server. Failing servers leave the pool; recovered ones rejoin.' },
        );
        for (const s of w.servers) s.known = s.up;
      },
    },
    {
      id: 'revive',
      label: 'Revive all servers',
      kind: 'ghost',
      run: (t, w) => {
        for (const s of w.servers) s.up = true;
        t.note('All processes restarted. Run health checks so the LB adds them back.', { title: 'Servers restarted' });
      },
    },
    {
      id: 'add',
      label: 'Add a server (scale out)',
      run: (t, w) => {
        if (w.servers.length >= 5) {
          t.note('Max 5 servers in this demo.');
          return;
        }
        const s = { id: `s${w.servers.length + 1}`, up: true, known: true, handled: 0 };
        w.servers.push(s);
        t.call('lb', s.id, 'GET /health', '200', { ms: 50, caption: 'A new instance boots (autoscaling), passes its health check and joins the pool.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Circuit breaker                                                     */
/* ------------------------------------------------------------------ */

interface CbWorld {
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  failures: number;
  openedAt: number;
  providerUp: boolean;
  log: ListItem[];
  calls: number;
  fastFails: number;
  announced: boolean;
}

function checkout(t: Tracer, w: CbWorld, i: Input, base: number, k: number) {
  const now = base + t.elapsed;
  const threshold = num(i.threshold, 3);
  const cool = num(i.cooldown, 10) * 1000;
  t.send('client', 'api', `POST /checkout #${k}`, { ms: 20 });
  if (w.state === 'OPEN' && now - w.openedAt >= cool) {
    w.state = 'HALF_OPEN';
    t.work('api', 'cooldown over → HALF-OPEN', { tone: 'warn', caption: 'The breaker lets ONE trial request through to see whether the provider has recovered.' });
  }
  const fallback = (why: string) => {
    t.call('api', 'fb', 'enqueue order for later', 'queued', { tone: 'event', ms: 2, caption: `${why} Graceful degradation: accept the order and charge the card later from a queue.` });
    t.reply('api', 'client', '202 order received, payment pending', { ms: 20 });
  };
  if (w.state === 'OPEN') {
    w.fastFails++;
    t.work('api', 'breaker OPEN → skip the call', { tone: 'warn', ms: 0, caption: `No call to the provider at all. Fails in ~0 ms instead of waiting for a 3 s timeout. Retry allowed in ${Math.ceil((cool - (now - w.openedAt)) / 1000)} s.` });
    fallback('Fast fail.');
    return;
  }
  w.calls++;
  if (w.providerUp) {
    t.call('api', 'pay', 'POST /charge', '200 charged', { ms: 120 });
    if (w.state === 'HALF_OPEN') {
      w.log.unshift({ key: `${w.log.length}`, text: 'trial succeeded → CLOSED', tone: 'ok' });
      t.work('api', 'trial ok → CLOSED', { tone: 'ok', caption: 'The provider is healthy again. Normal traffic resumes.' });
    }
    w.state = 'CLOSED';
    w.failures = 0;
    t.reply('api', 'client', '200 paid', { ms: 20 });
    return;
  }
  w.failures++;
  t.call('api', 'pay', 'POST /charge', '✖ timeout after 3 s', { backTone: 'err', ms: 3000, caption: `The provider is down. The request hangs until the timeout. Consecutive failures: ${w.failures}/${threshold}.` });
  if (w.state === 'HALF_OPEN' || w.failures >= threshold) {
    w.state = 'OPEN';
    w.openedAt = base;
    w.announced = false;
    w.log.unshift({ key: `${w.log.length}`, text: `${w.failures} failures → OPEN for ${cool / 1000}s`, tone: 'err' });
    t.work('api', '⚡ breaker trips → OPEN', { tone: 'err', caption: `Threshold reached. For the next ${cool / 1000} s the breaker fails fast instead of piling up slow requests (and threads) on a dead dependency.` });
  }
  fallback('The call failed.');
}

export const circuitBreaker = defineLab({
  id: 'circuit-breaker',
  title: 'Circuit breaker + graceful degradation',
  category: 'Scaling & reliability',
  topics: ['Circuit Breaker', 'Graceful Degradation', 'Failure modes'],
  summary: 'When the payment provider dies, every checkout waits 3 s for a timeout. After a few failures the breaker opens and fails fast with a fallback. After a cooldown it sends one trial request (half-open) and closes again if it works.',
  learn: [
    'CLOSED: calls go through and failures are counted. OPEN: calls are skipped immediately. HALF-OPEN: one trial call decides.',
    'Failing fast protects your own service: threads, connections and memory are not tied up waiting on a dead dependency.',
    'Pair it with a fallback (graceful degradation): cached data, a queue for later, or a simpler feature.',
    'Libraries: resilience4j (Java), Polly (.NET), opossum (Node); service meshes like Istio can do it too.',
  ],
  tryThis: ['Make the provider down, send 5 requests: watch it trip after 3.', 'Make it healthy, wait 10 s (⏩), send 1: HALF-OPEN trial → CLOSED.'],
  nodes: [n('client', 'Shoppers', 'user', 0, 50), n('api', 'Checkout service', 'server', 42, 50, 'with circuit breaker'), n('pay', 'Payment provider', 'external', 92, 10), n('fb', 'Fallback queue', 'queue', 92, 90, 'charge later')],
  edges: (w: CbWorld): EdgeDef[] => [
    { from: 'client', to: 'api' },
    { from: 'api', to: 'pay', dashed: w.state === 'OPEN', tone: w.state === 'OPEN' ? 'err' : w.state === 'HALF_OPEN' ? 'warn' : undefined, label: w.state === 'OPEN' ? 'circuit open' : undefined },
    { from: 'api', to: 'fb', dashed: true },
  ],
  settings: [
    { name: 'threshold', label: 'Failures before opening', type: 'number', default: '3' },
    { name: 'cooldown', label: 'Open duration (s)', type: 'number', default: '10' },
  ],
  init: (): CbWorld => ({ state: 'CLOSED', failures: 0, openedAt: 0, providerUp: true, log: [], calls: 0, fastFails: 0, announced: true }),
  view: (w, ctx) => ({
    panels: [
      stats(
        '⚡ Breaker',
        { state: w.state, 'consecutive failures': w.failures, provider: w.providerUp ? 'healthy' : 'DOWN', 'calls made': w.calls, 'fast fails': w.fastFails, 'open for': w.state === 'OPEN' ? `${Math.max(0, Math.ceil((num(ctx.settings.cooldown, 10) * 1000 - (ctx.now() - w.openedAt)) / 1000))} s more` : '—' },
        { state: w.state === 'CLOSED' ? 'ok' : w.state === 'OPEN' ? 'err' : 'warn', provider: w.providerUp ? 'ok' : 'err' },
      ),
      list('📜 State changes', w.log.slice(0, 10)),
    ],
    nodes: { api: { badge: `breaker ${w.state}`, tone: w.state === 'CLOSED' ? 'ok' : w.state === 'OPEN' ? 'err' : 'warn' }, pay: { badge: w.providerUp ? 'healthy' : 'down', tone: w.providerUp ? 'ok' : 'err', down: !w.providerUp } },
  }),
  tick: (w, ctx) => {
    if (w.state === 'OPEN' && !w.announced && ctx.now() - w.openedAt >= num(ctx.settings.cooldown, 10) * 1000) {
      w.announced = true;
      ctx.log('⏱️ cooldown over: the next request will be a HALF-OPEN trial', 'warn');
    }
  },
  actions: [
    { id: 'one', label: 'Checkout request', kind: 'primary', run: (t, w, i, ctx) => checkout(t, w, i, ctx.now(), 1) },
    {
      id: 'five',
      label: 'Send 5 checkout requests',
      run: (t, w, i, ctx) => {
        const base = ctx.now();
        for (let k = 1; k <= 5; k++) checkout(t, w, i, base, k);
      },
    },
    {
      id: 'toggle',
      label: 'Toggle payment provider up / down',
      kind: 'danger',
      run: (t, w) => {
        w.providerUp = !w.providerUp;
        t.work('pay', w.providerUp ? 'recovered ✔' : '💥 outage', { tone: w.providerUp ? 'ok' : 'err' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Retries with exponential backoff                                    */
/* ------------------------------------------------------------------ */

const RETRY = ['no retry', 'immediate retries', 'exponential backoff + jitter'];

interface RetryWorld {
  attempts: ListItem[];
  herd: { client: string; times: string }[];
  peak: Record<string, string | number>;
}

const delayFor = (strategy: string, attempt: number) => (strategy === RETRY[1] ? 0 : Math.round(100 * 2 ** (attempt - 1) * (0.5 + Math.random())));

export const retries = defineLab({
  id: 'retries-backoff',
  title: 'Retries, exponential backoff and jitter',
  category: 'Scaling & reliability',
  topics: ['Failure modes', 'Throttling', 'Building for Scale'],
  summary: 'Transient failures are normal, so clients retry. Immediate retries hammer a struggling service at the same instant. Exponential backoff with random jitter spreads retries out and gives the service room to recover.',
  learn: [
    'Retry only safe operations: idempotent ones, or ones protected by an idempotency key.',
    'Exponential backoff: wait 100 ms, 200 ms, 400 ms, … between attempts, and cap the number of attempts.',
    'Jitter (randomness) prevents many clients that failed together from retrying together (synchronized retry storms).',
    'Always use timeouts, and stop retrying when the error is permanent (400, 401, 404).',
  ],
  tryThis: ['Call the API a few times with each strategy at 60% failure.', 'Run "10 clients retry at once" with immediate retries, then with backoff + jitter, and compare the peak.'],
  nodes: [n('client', 'Order service', 'service', 0, 50, 'HTTP client'), n('svc', 'Shipping API', 'external', 90, 50, 'flaky')],
  edges: edges('client-svc'),
  settings: [
    { name: 'strategy', label: 'Retry strategy', type: 'select', options: RETRY },
    { name: 'fail', label: 'Failure rate', type: 'select', options: ['60%', '30%', '90%'] },
    { name: 'max', label: 'Max attempts', type: 'number', default: '4' },
  ],
  init: (): RetryWorld => ({ attempts: [], herd: [], peak: {} }),
  view: (w) => ({
    panels: [
      list('📜 Last call', w.attempts),
      table('🌊 10 clients retrying (attempt times, ms)', ['client', 'attempts at'], w.herd.map((h) => [h.client, h.times]), w.herd.map((h) => h.client)),
      stats('📈 Load on the shipping API', Object.keys(w.peak).length ? w.peak : { 'run the herd': '—' }),
    ],
  }),
  actions: [
    {
      id: 'call',
      label: 'Call the shipping API',
      kind: 'primary',
      run: (t, w, i) => {
        const rate = num(i.fail.replace('%', ''), 60) / 100;
        const max = i.strategy === RETRY[0] ? 1 : num(i.max, 4);
        w.attempts = [];
        for (let a = 1; a <= max; a++) {
          const ok = Math.random() >= rate;
          t.call('client', 'svc', `POST /shipments (attempt ${a})`, ok ? '201 Created' : '503 Service Unavailable', { ms: 80 });
          w.attempts.push({ key: `a${a}`, text: `attempt ${a}: ${ok ? '201' : '503'}`, tone: ok ? 'ok' : 'warn', meta: `t=${Math.round(t.elapsed)} ms` });
          if (ok) {
            t.note(`Succeeded after ${a} attempt(s), ${fmtMs(t.elapsed)} total.`, { tone: 'ok', title: 'Success' });
            return;
          }
          if (a < max) {
            const d = delayFor(i.strategy, a);
            t.work('client', d ? `wait ${d} ms (backoff)` : 'retry immediately', { tone: 'warn', ms: d, caption: d ? `Backoff: base 100 ms × 2^${a - 1}, randomized (jitter). The service gets time to recover.` : 'No wait at all: the next attempt hits the service while it is still struggling.' });
          }
        }
        t.note(`Gave up after ${max} attempt(s). Return an error or queue the work for later.`, { tone: 'err', title: 'Gave up' });
      },
    },
    {
      id: 'herd',
      label: '10 clients fail at once and retry',
      run: (t, w, i) => {
        const strat = i.strategy === RETRY[0] ? RETRY[1] : i.strategy;
        const times: number[][] = [];
        for (let c = 0; c < 10; c++) {
          const ts = [0];
          let at = 0;
          for (let a = 1; a < 4; a++) {
            at += delayFor(strat, a) + (strat === RETRY[1] ? 1 : 0);
            ts.push(at);
          }
          times.push(ts);
        }
        w.herd = times.map((ts, c) => ({ client: `client ${c + 1}`, times: ts.join(', ') }));
        const buckets = new Map<number, number>();
        times.flat().forEach((x) => buckets.set(Math.floor(x / 100), (buckets.get(Math.floor(x / 100)) ?? 0) + 1));
        const peak = Math.max(...buckets.values());
        w.peak = { strategy: strat, 'total requests': times.flat().length, 'peak requests in one 100 ms slot': peak };
        const sorted = [...buckets.entries()].sort((a, b) => a[0] - b[0]).slice(0, 8);
        let prev = 0;
        for (const [b, count] of sorted) {
          t.many(
            Array.from({ length: Math.min(count, 12) }, () => ['client', 'svc', 'retry', 'warn'] as PacketSpec),
            { ms: (b - prev) * 100, title: `${b * 100}-${b * 100 + 99} ms: ${count} requests`, caption: count >= 10 ? `${count} requests in the same 100 ms: a retry storm that keeps the service overloaded.` : `${count} request(s) in this slot. Jitter spreads the load.` },
          );
          prev = b;
        }
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Backpressure, load shedding, load shifting                          */
/* ------------------------------------------------------------------ */

const BP = ['unbounded queue (no backpressure)', 'bounded: reject with 503 (load shedding)', 'bounded: 429 + Retry-After (slow the producer)'];

interface BpWorld {
  queue: { id: number; at: number }[];
  accepted: number;
  rejected: number;
  done: number;
  lastDone: number;
  scheduled: ListItem[];
  seq: number;
}

export const backpressure = defineLab({
  id: 'backpressure',
  title: 'Backpressure, load shedding & load shifting',
  category: 'Scaling & reliability',
  topics: ['Backpressure', 'Throttling', 'Loadshifting', 'Graceful Degradation'],
  summary: 'A traffic spike sends jobs faster than the worker can process them (1 job every 2 s, live). An unbounded queue grows without limit; a bounded one pushes back with 503 or 429; non-urgent work can be shifted to off-peak hours.',
  learn: [
    'If producers are faster than consumers forever, an unbounded queue grows until memory runs out, and every job waits longer.',
    'Backpressure: tell the producer to slow down (429 + Retry-After, TCP flow control, reactive streams).',
    'Load shedding: drop or reject excess work early (503) so the work you do accept finishes on time.',
    'Load shifting: move non-urgent jobs (reports, batch emails) to off-peak hours when capacity is free.',
  ],
  tryThis: ['Spike with the unbounded queue and watch it drain live (1 job / 2 s).', 'Reset, pick load shedding, spike again.'],
  nodes: [n('producer', 'Traffic spike', 'user', 0, 50), n('api', 'Ingest API', 'server', 30, 50), n('queue', 'Job queue', 'queue', 62, 50), n('worker', 'Worker', 'worker', 95, 50, '1 job / 2 s')],
  edges: edges('producer-api', 'api-queue', 'queue-worker'),
  settings: [
    { name: 'policy', label: 'When the queue is full', type: 'select', options: BP },
    { name: 'size', label: 'Queue limit', type: 'number', default: '5' },
  ],
  init: (): BpWorld => ({ queue: [], accepted: 0, rejected: 0, done: 0, lastDone: 0, scheduled: [], seq: 0 }),
  view: (w, ctx) => ({
    panels: [
      list(
        '📬 Queue',
        w.queue.map((j, k) => ({ key: `j${j.id}`, text: `job #${j.id}`, meta: `waiting ${Math.round((ctx.now() - j.at) / 1000)}s · done in ~${(k + 1) * 2}s`, tone: k >= num(ctx.settings.size, 5) ? ('err' as const) : ('event' as const) })),
      ),
      stats('📊 Flow', { accepted: w.accepted, rejected: w.rejected, processed: w.done, 'queue length': w.queue.length, 'memory (≈2 MB/job)': `${w.queue.length * 2} MB` }, { 'queue length': w.queue.length > num(ctx.settings.size, 5) ? 'err' : 'ok' }),
      list('🌙 Shifted to off-peak (02:00)', w.scheduled),
    ],
    nodes: { queue: { badge: `${w.queue.length} waiting`, tone: w.queue.length > num(ctx.settings.size, 5) ? 'err' : 'event' } },
  }),
  tick: (w, ctx) => {
    const now = ctx.now();
    if (w.queue.length && now - w.lastDone >= 2000) {
      const j = w.queue.shift()!;
      w.done++;
      w.lastDone = now;
      ctx.log(`⚙️ worker finished job #${j.id} after waiting ${Math.round((now - j.at) / 1000)} s`, 'ok');
    }
  },
  actions: [
    {
      id: 'spike',
      label: 'Spike: 10 jobs arrive at once',
      kind: 'primary',
      run: (t, w, i, ctx: Ctx) => {
        const size = num(i.size, 5);
        const bounded = i.policy !== BP[0];
        const now = ctx.now();
        const ids = Array.from({ length: 10 }, () => ++w.seq);
        t.many(ids.map((id) => ['producer', 'api', `job #${id}`] as PacketSpec), { ms: 10, caption: '10 jobs in a second. The worker handles one every 2 seconds.' });
        const ok: number[] = [];
        const no: number[] = [];
        for (const id of ids) {
          if (!bounded || w.queue.length < size) {
            w.queue.push({ id, at: now });
            ok.push(id);
          } else no.push(id);
        }
        w.accepted += ok.length;
        w.rejected += no.length;
        if (ok.length) t.many(ok.map((id) => ['api', 'queue', `enqueue #${id}`, 'event'] as PacketSpec), { ms: 2, caption: bounded ? `The queue accepts up to ${size} jobs.` : `Everything is accepted. The last job will wait about ${w.queue.length * 2} s, and memory keeps growing during a long spike.` });
        const code = i.policy === BP[2] ? '429 Retry-After: 10' : '503 overloaded';
        t.many(
          [...ok.map((id) => ['api', 'producer', `202 #${id}`] as PacketSpec), ...no.map((id) => ['api', 'producer', `${code} #${id}`] as PacketSpec)],
          { ms: 10, caption: no.length ? (i.policy === BP[2] ? 'Backpressure: the producer is told to slow down and retry later.' : 'Load shedding: excess work is rejected immediately, so accepted jobs still finish quickly.') : 'All accepted (202).' },
        );
      },
    },
    {
      id: 'shift',
      label: 'Shift 3 report jobs to off-peak',
      kind: 'ghost',
      run: (t, w) => {
        for (const r of ['daily sales report', 'search reindex', 'invoice PDFs']) w.scheduled.push({ key: r, text: r, meta: 'run at 02:00', tone: 'info' });
        t.send('api', 'queue', 'schedule 3 jobs at 02:00', { tone: 'event', caption: 'Load shifting: heavy but non-urgent work is delayed to the night, when the worker is idle and compute may be cheaper.' });
      },
    },
  ],
});

export const scalingLabs = [loadBalancing, circuitBreaker, retries, backpressure];
