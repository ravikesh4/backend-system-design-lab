import { bars, list, stats, table } from '../engine/panels';
import { defineLab, type BarItem, type Cell, type EdgeDef, type InterviewQA, type ListItem, type NodeDef, type NodeState } from '../engine/types';
import { edges, n } from './common';
import { seeded } from './performance';

const qa = (q: string, a: string, points?: string[], level?: 'basic' | 'deep'): InterviewQA => ({ q, a, points, level });
const money = (v: number) => `$${v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(2)}`;

/* ------------------------------------------------------------------ */
/* SLOs and error budgets                                               */
/* ------------------------------------------------------------------ */
const SLO = 0.999;
const WINDOW_DAYS = 30;
const MIN_PER_DAY = 1440;
const RPM = 2000; // requests per minute
const BASE_BAD = 0.0003;
interface Episode {
  start: number;
  dur: number;
  bad: number;
  name: string;
}
interface SloWorld {
  now: number;
  episodes: Episode[];
  log: ListItem[];
  used: BarItem[];
  paged: number;
  tickets: number;
}
/** Bad share of requests in [from, to) minutes, from the baseline plus episodes. */
function badRate(w: SloWorld, from: number, to: number) {
  const len = Math.max(1, to - from);
  let extra = 0;
  for (const e of w.episodes) {
    const a = Math.max(from, e.start);
    const b = Math.min(to, e.start + e.dur);
    if (b > a) extra += (b - a) * (e.bad - BASE_BAD);
  }
  return BASE_BAD + extra / len;
}
const burn = (w: SloWorld, minutes: number) => badRate(w, Math.max(0, w.now - minutes), w.now) / (1 - SLO);
const budgetUsed = (w: SloWorld) => {
  const from = Math.max(0, w.now - WINDOW_DAYS * MIN_PER_DAY);
  const total = (w.now - from) * RPM;
  const bad = badRate(w, from, w.now) * total;
  return bad / ((1 - SLO) * WINDOW_DAYS * MIN_PER_DAY * RPM);
};
/** Multi-window, multi-burn-rate alerts from the Google SRE workbook. */
const RULES = [
  { name: 'Page: fast burn', long: 60, short: 5, rate: 14.4, page: true },
  { name: 'Page: medium burn', long: 360, short: 30, rate: 6, page: true },
  { name: 'Ticket: slow burn', long: 3 * MIN_PER_DAY, short: 360, rate: 1, page: false },
];
const policy = (left: number) => (left <= 0 ? 'freeze: only reliability fixes ship' : left < 0.25 ? 'slow down: risky launches need review' : 'normal: ship features');
function advance(t: import('../engine/tracer').Tracer, w: SloWorld, minutes: number, ep?: Omit<Episode, 'start'>) {
  const before = budgetUsed(w);
  if (ep) w.episodes.push({ ...ep, start: w.now });
  w.now += minutes;
  const fired = RULES.filter((r) => burn(w, r.long) >= r.rate && burn(w, r.short) >= r.rate);
  const after = budgetUsed(w);
  const delta = after - before;
  if (ep) w.used.push({ label: ep.name, start: 0, dur: Math.max(0, delta * 100), tone: delta > 0.5 ? 'err' : delta > 0.1 ? 'warn' : 'ok', meta: `${(delta * 100).toFixed(1)}% of budget` });
  w.log.unshift({ text: `day ${(w.now / MIN_PER_DAY).toFixed(1)}: ${ep ? ep.name : `${(minutes / MIN_PER_DAY).toFixed(0)} normal days`}`, meta: `budget used ${(after * 100).toFixed(1)}%${fired.length ? ` · ${fired.map((f) => f.name).join(', ')}` : ''}`, tone: fired.some((f) => f.page) ? 'err' : fired.length ? 'warn' : 'ok' });
  w.log = w.log.slice(0, 10);
  if (fired.some((f) => f.page)) w.paged++;
  else if (fired.length) w.tickets++;
  t.many([['users', 'api', `${(minutes * RPM).toLocaleString()} requests`, 'req'], ['api', 'mon', `${((ep?.bad ?? BASE_BAD) * 100).toFixed(2)}% bad`, ep && ep.bad > 0.01 ? 'err' : 'event']], { title: ep ? ep.name : 'Normal days', caption: ep ? `${ep.name}: ${(ep.bad * 100).toFixed(2)}% of requests are bad (errors or slower than 300 ms) for ${minutes >= 120 ? `${(minutes / 60).toFixed(0)} hours` : `${minutes} minutes`}. That is a burn rate of ${(ep.bad / (1 - SLO)).toFixed(1)}: the budget is being spent ${(ep.bad / (1 - SLO)).toFixed(1)} times faster than the SLO allows.` : `Normal traffic: 0.03% of requests are bad, a burn rate of 0.3. The budget lasts longer than the 30-day window.`, ms: 5 });
  if (fired.length) t.send('mon', 'pager', fired.map((f) => f.name).join(' + '), { tone: fired.some((f) => f.page) ? 'err' : 'warn', caption: fired.some((f) => f.page) ? `An alert pages the on-call engineer: the burn rate is over the threshold in both the long and the short window, so it is real and still happening. ${delta > 0 ? `This episode used ${(delta * 100).toFixed(1)}% of the monthly budget.` : ''}` : 'Too slow to page anyone at night, but it would use up the budget within days: open a ticket for working hours.' });
  else if (ep) t.note(`No alert: the burn rate never stayed above any threshold long enough. ${ep.bad / (1 - SLO) < 1 ? 'Within budget.' : 'A blip this short is cheaper to absorb than to wake someone for.'}`, { tone: 'info' });
  t.work('mon', `budget used ${(after * 100).toFixed(1)}%`, { tone: after >= 1 ? 'err' : after > 0.75 ? 'warn' : 'ok', caption: `Release policy: ${policy(1 - after)}.` });
}
export const sloErrorBudget = defineLab({
  id: 'slo-error-budget',
  title: 'SLOs, error budgets and burn-rate alerts',
  category: 'Operations',
  topics: [],
  summary: 'The checkout API promises that 99.9% of requests succeed in under 300 ms over 30 days. That leaves an error budget of 0.1%. Play out a normal week, a bad deploy, a slow leak and a database outage, and see which ones page someone, which open a ticket, and when the team must stop shipping features.',
  learn: [
    'An SLI measures what users feel (share of requests that succeed fast enough); an SLO is the target for it (99.9% over 30 days); an SLA is a contract with penalties, set looser than the SLO.',
    'The error budget is what the SLO allows to go wrong: 0.1% of requests, about 43 minutes of full outage in 30 days.',
    'Burn rate = how fast the budget is being spent. 1 means it lasts exactly the window; 14.4 means a 30-day budget is gone in about 2 days.',
    'Alert on burn rate over two windows (for example over 14.4 in the last hour and the last 5 minutes): that catches big problems fast and ignores short blips.',
    'The budget is a decision tool: with budget left, ship and take risks; when it is spent, prioritize reliability work.',
  ],
  tryThis: ['Run a normal week, then a bad deploy, and look at which alert fired.', 'Run the slow leak: no page, but a ticket.', 'Run the database outage and look at the release policy.'],
  nodes: [n('users', 'Customers', 'user', 0, 50), n('api', 'Checkout API', 'server', 30, 50), n('mon', 'SLO monitor', 'monitor', 62, 50, '99.9% / 30 days'), n('pager', 'On-call', 'phone', 92, 50)],
  edges: edges('users-api', 'api-mon', 'mon-pager'),
  init: (): SloWorld => ({ now: 0, episodes: [], log: [], used: [], paged: 0, tickets: 0 }),
  view: (w) => {
    const used = budgetUsed(w);
    const total = WINDOW_DAYS * MIN_PER_DAY * RPM;
    return {
      nodes: { mon: { badge: `budget ${Math.round((1 - used) * 100)}% left`, tone: used >= 1 ? 'err' : used > 0.75 ? 'warn' : 'ok' }, pager: { badge: `${w.paged} page${w.paged === 1 ? '' : 's'}, ${w.tickets} ticket${w.tickets === 1 ? '' : 's'}`, tone: w.paged ? 'err' : 'info' } },
      panels: [
        stats('🎯 SLO and budget', { SLO: '99.9% good (success in < 300 ms)', window: '30 days rolling', 'requests per 30 days': total.toLocaleString(), 'bad requests allowed': Math.round(total * (1 - SLO)).toLocaleString(), 'budget used': `${(used * 100).toFixed(1)}%`, 'budget left': `${Math.max(0, (1 - used) * 100).toFixed(1)}%`, 'release policy': policy(1 - used), day: (w.now / MIN_PER_DAY).toFixed(1) }, { 'budget left': used >= 1 ? 'err' : used > 0.75 ? 'warn' : 'ok', 'release policy': used >= 1 ? 'err' : used > 0.75 ? 'warn' : 'ok' }),
        table('🚨 Burn-rate alert rules', ['rule', 'long window', 'short window', 'threshold', 'now (long / short)', 'firing'], RULES.map((r) => [r.name, r.long >= MIN_PER_DAY ? `${r.long / MIN_PER_DAY} days` : `${r.long / 60} h`, r.short >= 60 ? `${r.short / 60} h` : `${r.short} min`, `× ${r.rate}`, `${burn(w, r.long).toFixed(1)} / ${burn(w, r.short).toFixed(1)}`, burn(w, r.long) >= r.rate && burn(w, r.short) >= r.rate ? 'YES' : 'no'])),
        bars('🔥 Budget spent per episode (% of the monthly budget)', w.used),
        list('🕘 What happened', w.log),
      ],
    };
  },
  actions: [
    { id: 'week', label: 'A normal week', kind: 'primary', run: (t, w) => advance(t, w, 7 * MIN_PER_DAY) },
    { id: 'deploy', label: 'Bad deploy: 5% errors for 20 minutes', run: (t, w) => advance(t, w, 20, { dur: 20, bad: 0.05, name: 'bad deploy (5% errors, 20 min)' }) },
    { id: 'leak', label: 'Slow leak: 0.2% bad for 3 days', run: (t, w) => advance(t, w, 3 * MIN_PER_DAY, { dur: 3 * MIN_PER_DAY, bad: 0.002, name: 'slow leak (0.2% bad, 3 days)' }) },
    { id: 'latency', label: 'Latency regression: 3% slow for 2 hours', run: (t, w) => advance(t, w, 120, { dur: 120, bad: 0.03, name: 'latency regression (3% slow, 2 h)' }) },
    { id: 'outage', label: 'Database outage for 45 minutes', kind: 'danger', run: (t, w) => advance(t, w, 45, { dur: 45, bad: 1, name: 'database outage (100%, 45 min)' }) },
    {
      id: 'blip',
      label: 'Blip: 20% errors for 2 minutes',
      kind: 'ghost',
      run: (t, w) => advance(t, w, 2, { dur: 2, bad: 0.2, name: 'blip (20% errors, 2 min)' }),
    },
  ],
  explain: {
    what: 'A service level objective (SLO) is a target for how reliable a service should be, measured from the user\'s point of view. The error budget is the amount of unreliability the SLO allows. Teams spend it on releases and experiments, and alert when it burns too fast.',
    how: ['Pick an SLI that matches user experience: the share of valid requests that succeed within a latency threshold.', 'Set the SLO from what users need and what the dependencies can give (99.9% over 30 days).', 'Error budget = 1 − SLO of all requests in the window.', 'Burn rate = observed bad share ÷ allowed bad share.', 'Alert when the burn rate exceeds a threshold in a long and a short window at once: page for fast burns, ticket for slow ones.', 'Agree a policy: what changes when the budget is low or spent (freeze risky launches, prioritize fixes, postmortems).'],
    real: ['Google SRE book and SRE workbook (chapter "Alerting on SLOs": 14.4× over 1 h and 5 min, 6× over 6 h and 30 min, 1× over 3 days)', 'Tools: Prometheus with Sloth or Pyrra, Datadog and New Relic SLOs, Google Cloud and AWS CloudWatch Application Signals SLOs', 'Public SLAs such as 99.9% or 99.99% monthly uptime credits for cloud services'],
    mistakes: ['SLOs on internal metrics (CPU) instead of what users feel.', '100% targets: they leave no budget for change and are not achievable through dependencies.', 'Alerting on every error spike instead of on budget burn, which causes alert fatigue.', 'An error budget with no agreed policy, so nothing changes when it is spent.'],
    terms: { SLI: 'Service level indicator: the measured quantity, such as the share of good requests.', SLO: 'Service level objective: the target for the SLI over a window.', SLA: 'Service level agreement: a contract with consequences, looser than the SLO.', 'Error budget': 'The allowed amount of bad events: (1 − SLO) × all events.', 'Burn rate': 'How many times faster than allowed the budget is being used.' },
    parts: { users: 'Customers using checkout.', api: 'Checkout API; each request is good or bad.', mon: 'Computes the SLI, budget and burn rates.', pager: 'The on-call engineer who gets pages and tickets.' },
    interview: [
      qa('What is the difference between an SLI, an SLO and an SLA?', 'The SLI is the measurement, such as the share of checkout requests that succeed in under 300 ms. The SLO is the internal target for it, such as 99.9% over 30 days. The SLA is an external contract, usually looser (99.5%), with credits or penalties if it is missed. You run the service to the SLO so the SLA is never at risk.', ['SLI measures', 'SLO targets', 'SLA contracts, looser']),
      qa('How much downtime does 99.9% allow, and how about 99.99%?', '99.9% over 30 days allows 0.1% of the time: about 43 minutes. 99.99% allows about 4.3 minutes, and 99.999% about 26 seconds. Each extra nine costs much more: automated failover, multi-region, slower careful releases. Pick the target users actually need, and remember that a service cannot be more available than the dependencies it calls in series.', ['99.9% ≈ 43 min / 30 days', '99.99% ≈ 4.3 min', 'Each nine costs more']),
      qa('Why alert on burn rate instead of error rate?', 'A fixed error-rate threshold either pages for short harmless blips or misses slow problems that quietly spend the whole budget. Burn rate ties alerts to the SLO: a 14.4× burn over the last hour (and still over the last 5 minutes) means 2% of the monthly budget gone in an hour, so page; a 1× burn over 3 days is worth a ticket. The short window makes the alert stop soon after the problem is fixed.', ['Tied to the SLO', 'Long + short window', 'Page fast, ticket slow'], 'deep'),
      qa('What happens when a team runs out of error budget?', 'It follows the agreed error budget policy: feature launches that add risk pause, and the team works on reliability (fixing the causes from postmortems, better tests, safer rollouts) until the budget recovers in the rolling window. The point is a shared, data-based rule between product and engineering, not a punishment. If the budget is always spent, the SLO or the architecture needs a rethink.', ['Pause risky launches', 'Reliability work', 'Agreed policy']),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Capacity and cost planning                                           */
/* ------------------------------------------------------------------ */
const DAUS = ['1 million', '10 million', '100 million'];
interface CostWorld {
  dau: number;
  cache: boolean;
  cdn: boolean;
  savings: boolean;
  graviton: boolean;
  zones: number;
  decisions: ListItem[];
}
const PRICE = { serverX86: 73.6, serverArm: 59.6, dbPrimary: 700, dbReplica: 350, cacheNode: 160, s3GbMonth: 0.023, s3Get: 0.0004 / 1000, alb: 25 };
/** Price per GB falls with volume. Rough US list prices: [GB in tier, $/GB]. */
const EGRESS_TIERS: [number, number][] = [[10_240, 0.09], [40_960, 0.085], [102_400, 0.07], [Infinity, 0.05]];
const CDN_TIERS: [number, number][] = [[10_240, 0.085], [40_960, 0.08], [102_400, 0.06], [358_400, 0.04], [536_576, 0.03], [4_194_304, 0.025], [Infinity, 0.02]];
const tiered = (gb: number, tiers: [number, number][]) => {
  let left = gb;
  let cost = 0;
  for (const [size, price] of tiers) {
    const used = Math.min(left, size);
    cost += used * price;
    left -= used;
    if (left <= 0) break;
  }
  return cost;
};
function plan(w: CostWorld) {
  const rps = (w.dau * 30) / 86400;
  const peak = rps * 3;
  const perServer = 400 * 0.6;
  const forPeak = Math.ceil(peak / perServer);
  const servers = Math.ceil((forPeak * w.zones) / (w.zones - 1) / w.zones) * w.zones;
  const reads = peak * 0.7 * (w.cache ? 0.2 : 1);
  const writes = peak * 0.08;
  const replicas = Math.max(0, Math.ceil(reads / 3000) - 1);
  const cacheNodes = w.cache ? Math.max(2, Math.ceil((w.dau * 2_000) / 13e9)) : 0;
  const uploadsGbPerMonth = (w.dau * 0.1 * 2 * 30) / 1024;
  const storedGb = uploadsGbPerMonth * 6.5; // average over the first year
  const views = w.dau * 10 * 30;
  const imageGb = (views * 0.15) / 1024;
  const apiGb = (w.dau * 30 * 30 * 0.03) / 1024;
  const serverPrice = (w.graviton ? PRICE.serverArm : PRICE.serverX86) * (w.savings ? 0.7 : 1);
  const lines: [string, string, string, number][] = [
    ['App servers', `${servers} × 2 vCPU (${w.graviton ? 'Graviton' : 'x86'})`, `${money(serverPrice)} each`, servers * serverPrice],
    ['Load balancer', '1 + traffic', '~$25 + capacity units', PRICE.alb + peak * 0.02],
    ['Database primary (Multi-AZ)', '1 × 4 vCPU, 32 GB', `${money(PRICE.dbPrimary * (w.savings ? 0.7 : 1))}`, PRICE.dbPrimary * (w.savings ? 0.7 : 1)],
    ['Read replicas', String(replicas), `${money(PRICE.dbReplica * (w.savings ? 0.7 : 1))} each`, replicas * PRICE.dbReplica * (w.savings ? 0.7 : 1)],
    ['Cache nodes', String(cacheNodes), `${money(PRICE.cacheNode)} each`, cacheNodes * PRICE.cacheNode],
    ['Photo storage (S3)', `${Math.round(storedGb).toLocaleString()} GB`, '$0.023 / GB-month', storedGb * PRICE.s3GbMonth],
    ['Photo GET requests', `${Math.round(views * (w.cdn ? 0.05 : 1) / 1e6).toLocaleString()} M`, '$0.0004 / 1,000', views * (w.cdn ? 0.05 : 1) * PRICE.s3Get],
    ...(w.cdn ? [['CDN data out (photos)', `${Math.round(imageGb).toLocaleString()} GB`, '$0.085 → $0.02 / GB by volume', tiered(imageGb, CDN_TIERS)] as [string, string, string, number], ['Data out (API)', `${Math.round(apiGb).toLocaleString()} GB`, '$0.09 → $0.05 / GB by volume', tiered(apiGb, EGRESS_TIERS)] as [string, string, string, number]] : [['Data out to the internet', `${Math.round(imageGb + apiGb).toLocaleString()} GB`, '$0.09 → $0.05 / GB by volume', tiered(imageGb + apiGb, EGRESS_TIERS)] as [string, string, string, number]]),
  ];
  const total = lines.reduce((s, l) => s + l[3], 0);
  return { rps, peak, forPeak, servers, reads, writes, replicas, cacheNodes, lines, total };
}
function costStep(t: import('../engine/tracer').Tracer, w: CostWorld, change: string, caption: string) {
  const p = plan(w);
  w.decisions.unshift({ text: `${change}: ${money(p.total)} per month`, meta: `${p.servers} servers, ${p.replicas} replicas, ${p.cacheNodes} cache nodes` });
  w.decisions = w.decisions.slice(0, 10);
  t.work('plan', `${money(p.total)} / month`, { tone: 'ok', caption });
}
export const capacityCost = defineLab({
  id: 'capacity-cost',
  title: 'Capacity and cost planning',
  category: 'Operations',
  topics: [],
  summary: 'Plan the infrastructure for a photo-sharing API from first principles: traffic from daily users, servers for the peak with room to lose a zone, database replicas, storage and bandwidth, and the monthly bill. Then pull the usual cost levers (cache, CDN, ARM servers, a savings plan) and see what each saves.',
  learn: [
    'Start from users: daily active users × requests per user ÷ 86,400 = average requests per second; multiply by a peak factor (often 2–3) for the busiest hour.',
    'Size servers for the peak at a target utilization (about 60%) and add enough to lose a whole availability zone (N+1 at the zone level).',
    'Caching changes the shape of the bill: every cache hit is a database read you do not need a replica for.',
    'For media-heavy products, bandwidth and storage often cost more than servers; a CDN cuts origin requests and load.',
    'Commitments (savings plans, reserved instances) and cheaper CPU architectures (ARM) lower the price of the same capacity; they are the last step, after the architecture is right.',
  ],
  tryThis: ['Plan for 10 million users and read the line items.', 'Add the cache, then the CDN, and compare the history.', 'Switch to ARM and a savings plan.', 'Plan for 100 million users and look at the database line.'],
  nodes: [n('users', 'Users', 'user', 0, 50), n('plan', 'Capacity plan', 'chart', 40, 50, 'servers, data, bill'), n('aws', 'Cloud bill', 'cost', 82, 50, 'per month')],
  edges: edges('users-plan', 'plan-aws'),
  init: (): CostWorld => ({ dau: 10_000_000, cache: false, cdn: false, savings: false, graviton: false, zones: 3, decisions: [] }),
  view: (w) => {
    const p = plan(w);
    return {
      nodes: { aws: { badge: `${money(p.total)} / month`, tone: 'info' }, plan: { badge: `${p.servers} servers`, tone: 'ok' } },
      panels: [
        stats('📐 Traffic and capacity', { 'daily active users': w.dau.toLocaleString(), 'average req/s': Math.round(p.rps).toLocaleString(), 'peak req/s (×3)': Math.round(p.peak).toLocaleString(), 'servers for the peak (60% busy)': p.forPeak, [`servers to survive losing 1 of ${w.zones} zones`]: p.servers, 'database reads/s at peak': Math.round(p.reads).toLocaleString(), 'database writes/s at peak': Math.round(p.writes).toLocaleString() }, { 'database writes/s at peak': p.writes > 5000 ? 'err' : 'ok' }),
        table('💵 Monthly cost (rough us-east-1 list prices)', ['item', 'quantity', 'unit price', 'per month'], [...p.lines.map((l) => [l[0], l[1], l[2], money(l[3])] as Cell[]), ['Total', '', '', money(p.total)]], undefined, 'Teaching numbers, not a quote: use the AWS Pricing Calculator for real estimates.', true),
        list('🕘 Plans', w.decisions),
      ],
    };
  },
  actions: [
    {
      id: 'plan',
      label: 'Plan for N daily users',
      kind: 'primary',
      fields: [{ name: 'dau', label: 'daily active users', type: 'select', options: DAUS, default: '10 million' }],
      run: (t, w, i) => {
        w.dau = { '1 million': 1e6, '10 million': 1e7, '100 million': 1e8 }[i.dau || '10 million'] ?? 1e7;
        const p = plan(w);
        t.send('users', 'plan', `${w.dau.toLocaleString()} users × 30 requests / day`, { tone: 'req', caption: `${w.dau.toLocaleString()} × 30 ÷ 86,400 ≈ ${Math.round(p.rps).toLocaleString()} requests per second on average, ${Math.round(p.peak).toLocaleString()} at the evening peak (× 3).` });
        t.work('plan', `${p.forPeak} → ${p.servers} servers`, { tone: 'info', caption: `One server handles about 400 req/s; at 60% busy that is 240, so the peak needs ${p.forPeak}. To survive losing one of three zones, the other two must carry the peak: ${p.servers} servers in total.` });
        t.work('plan', `${p.replicas} read replica${p.replicas === 1 ? '' : 's'}`, { tone: p.writes > 5000 ? 'err' : 'info', caption: `70% of requests read the database: ${Math.round(p.reads).toLocaleString()} reads/s at peak. At about 3,000 per instance that is the primary plus ${p.replicas} replica${p.replicas === 1 ? '' : 's'}. ${p.writes > 5000 ? `Writes reach ${Math.round(p.writes).toLocaleString()}/s, more than one primary should take: time to shard or move write-heavy data to a store that scales out.` : `Writes are ${Math.round(p.writes).toLocaleString()}/s, fine for one primary.`}` });
        costStep(t, w, `${i.dau || '10 million'} users`, `Total about ${money(p.total)} per month. Look at which line is biggest: that is where to optimize first.`);
      },
    },
    {
      id: 'cache',
      label: 'Add a cache (80% hit rate)',
      run: (t, w) => {
        const before = plan(w);
        w.cache = !w.cache;
        const after = plan(w);
        const saved = before.total - after.total;
        costStep(t, w, w.cache ? 'cache on' : 'cache off', w.cache ? `With 80% of reads served from Redis, the database sees a fifth of the reads: replicas go from ${before.replicas} to ${after.replicas}, and ${after.cacheNodes} cache nodes are added. ${saved > 0 ? `That saves ${money(saved)} a month and makes reads faster.` : `At this size that costs ${money(-saved)} more a month: there were few replicas to remove. A cache can still be worth it for latency, but it is not a cost saving yet.`}` : 'Cache removed.');
      },
    },
    { id: 'cdn', label: 'Serve photos through a CDN', run: (t, w) => { w.cdn = !w.cdn; costStep(t, w, w.cdn ? 'CDN on' : 'CDN off', w.cdn ? 'The CDN serves 95% of photo views from its edge caches: origin GET requests fall by 95%, users far away get photos faster, and CDN transfer gets cheaper per GB with volume (and with committed-use contracts). Transfer from S3 to the CDN is free.' : 'CDN removed.'); } },
    { id: 'graviton', label: 'Use ARM (Graviton) servers', run: (t, w) => { w.graviton = !w.graviton; costStep(t, w, w.graviton ? 'ARM servers' : 'x86 servers', w.graviton ? 'The same 2 vCPU size on ARM costs about 19% less per hour and often performs as well or better for web services. Needs ARM builds of your images and native dependencies.' : 'Back to x86.'); } },
    { id: 'savings', label: 'Commit to a 1-year savings plan', run: (t, w) => { w.savings = !w.savings; costStep(t, w, w.savings ? 'savings plan' : 'on-demand', w.savings ? 'Committing to a steady amount of compute for a year cuts its price by roughly 30% (more for 3 years or paying upfront). Commit only to the baseline you always run; keep peaks on demand or spot.' : 'Back to on-demand prices.'); } },
  ],
  explain: {
    what: 'Capacity planning turns expected usage into the resources you need, with headroom for peaks and failures. Cost modelling turns those resources into a monthly bill, so architecture choices can be compared in money as well as in latency and reliability.',
    how: ['Traffic: users × actions per user ÷ seconds per day, then a peak factor.', 'Compute: peak ÷ (capacity per server × target utilization), then N+1 for losing a zone.', 'Database: reads and writes per second at peak after caching; replicas for reads, sharding when writes outgrow one primary.', 'Storage: items per day × size × retention, with replication and growth.', 'Bandwidth: responses per day × size; media dominates.', 'Price each line, find the biggest, change the architecture there, and only then buy commitments.'],
    real: ['AWS Pricing Calculator, Google Cloud Pricing Calculator, Azure Pricing Calculator', 'FinOps practices: tagging, cost per customer or per request, budgets and anomaly alerts (AWS Cost Explorer, Cost Anomaly Detection)', 'Savings Plans and Reserved Instances, Spot for batch work, Graviton or Ampere ARM instances'],
    mistakes: ['Sizing for average load instead of the peak.', 'Forgetting zone failure: three servers at 90% each cannot lose one.', 'Ignoring data transfer and request charges, which can exceed compute for media products.', 'Buying 3-year commitments before the architecture is stable.'],
    terms: { 'Peak factor': 'Busiest-hour traffic divided by the daily average.', Headroom: 'Spare capacity kept for spikes and failures.', 'N+1': 'Enough capacity to lose one unit (server, zone) and still serve the load.', 'Savings plan': 'A commitment to spend a fixed amount per hour on compute in exchange for a discount.', Egress: 'Data sent out of the cloud provider\'s network, usually charged per GB.' },
    parts: { users: 'Daily active users and their behaviour.', plan: 'The capacity plan: servers, databases, caches, storage.', aws: 'The monthly bill.' },
    interview: [
      qa('Estimate how many servers you need for 10 million daily users.', 'Requests: 10M users × 30 requests ÷ 86,400 s ≈ 3,500 req/s average; with a peak factor of 3, about 10,000 req/s. If a server handles about 400 req/s and we keep it at 60% for headroom, that is 240 per server, so about 44 servers for the peak. To lose one of three zones, the remaining two must carry it, so about 66 servers. Then check the database, which is usually the real limit.', ['Users → avg → peak', 'Per server at 60%', 'N+1 per zone']),
      qa('What are the biggest levers to reduce a cloud bill?', 'Fix the architecture first: cache hot reads, put media behind a CDN, delete or tier cold data (S3 lifecycle to infrequent access or Glacier), right-size over-provisioned instances, and autoscale with demand. Then lower the unit price: ARM instances, spot for interruptible work, and savings plans or reserved instances for the steady baseline. Measure cost per request or per customer so changes are visible.', ['Architecture first', 'Right-size, autoscale, tier data', 'Then ARM, spot, commitments']),
      qa('Why plan for losing a whole availability zone?', 'Zones fail as a unit (power, network, a bad deployment to one zone). If you run at 70% across three zones and lose one, the other two would need to run at 105%, so they fall over too. Planning N+1 at the zone level means the surviving zones can carry the peak, which is also what autoscaling and load balancers assume during a failover.', ['Zones fail as a unit', 'Survivors carry the peak'], 'deep'),
      qa('How would you explain cost in a system design interview?', 'Briefly and with the dominant terms: estimate the main resources (servers at peak, database size and replicas, storage growth, bandwidth), say which one dominates (for a video product, storage and bandwidth), and name the trade-off you would make, for example caching to cut database replicas or a CDN to cut origin load. Interviewers want to see that cost is a design input, not exact prices.', ['Dominant terms only', 'Name the trade-off'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Strangler fig migration                                              */
/* ------------------------------------------------------------------ */
const DUAL = ['application dual write (best effort)', 'CDC from the legacy database (log-based)'];
interface MigWorld {
  legacy: Map<number, string>;
  fresh: Map<number, string>;
  proxy: boolean;
  dual: boolean;
  backfilled: boolean;
  shadow: boolean;
  readNew: number;
  newIsSource: boolean;
  retired: boolean;
  bigBang: boolean;
  mismatches: number;
  readErrors: number;
  done: ListItem[];
  nextId: number;
  seed: number;
}
const STEPS = ['Put a facade in front (all traffic still to the monolith)', 'Write to both databases', 'Backfill old rows and verify', 'Shadow-read and compare', 'Serve reads from the new service', 'Make the new database the source of truth', 'Retire the legacy table'];
const diffCount = (w: MigWorld) => {
  let d = 0;
  for (const [k, v] of w.legacy) if (w.fresh.get(k) !== v) d++;
  for (const k of w.fresh.keys()) if (!w.legacy.has(k)) d++;
  return d;
};
function traffic(t: import('../engine/tracer').Tracer, w: MigWorld, cdc: boolean) {
  const r = seeded(w.seed++);
  let lostNew = 0;
  let readsNew = 0;
  let missing = 0;
  let shadowDiff = 0;
  for (let k = 0; k < 20; k++) {
    const update = w.legacy.size > 0 && r() < 0.6;
    const id = update ? [...w.legacy.keys()][Math.floor(r() * w.legacy.size)] : w.nextId++;
    const value = `${update ? 'renamed' : 'user'}-${id}-${w.seed}`;
    if (w.newIsSource) {
      w.fresh.set(id, value);
      if (!w.retired) w.legacy.set(id, value);
      continue;
    }
    if (!w.retired) w.legacy.set(id, value);
    if (w.dual) {
      if (!cdc && r() < 0.05) lostNew++;
      else w.fresh.set(id, value);
    }
  }
  for (let k = 0; k < 50; k++) {
    const keys = [...(w.newIsSource ? w.fresh : w.legacy).keys()];
    const id = keys[Math.floor(r() * keys.length)];
    const fromNew = w.newIsSource || r() * 100 < w.readNew;
    if (fromNew) {
      readsNew++;
      if (!w.fresh.has(id)) missing++;
    } else if (w.shadow && w.fresh.get(id) !== w.legacy.get(id)) shadowDiff++;
  }
  w.readErrors += missing;
  w.mismatches = diffCount(w);
  const writeTo = w.newIsSource ? (w.retired ? 'new DB only' : 'new DB, copied back to legacy') : w.dual ? (cdc ? 'legacy DB, copied to new by CDC' : 'legacy DB and new DB') : 'legacy DB';
  t.send('client', w.proxy ? 'proxy' : 'mono', '20 writes, 50 reads', { tone: 'req', caption: w.proxy ? 'All requests go through the facade, which decides where each one goes.' : 'Requests go straight to the monolith.' });
  if (w.proxy && (w.readNew > 0 || w.newIsSource)) t.many([['proxy', 'svc', `${readsNew} reads${w.newIsSource ? ' + writes' : ''}`, 'req'], ['proxy', 'mono', `${50 - readsNew} reads${w.newIsSource ? '' : ' + 20 writes'}`, 'req']], { title: 'The facade splits traffic', caption: `${w.newIsSource ? 'The new service owns users now.' : `${w.readNew}% of reads go to the new service.`}`, ms: 5 });
  else if (w.proxy) t.send('proxy', 'mono', 'all requests', { tone: 'req' });
  t.many([...(w.retired ? [] : [['mono', 'legacy', 'writes', 'db'] as [string, string, string, 'db']]), ...(w.dual || w.newIsSource ? [[cdc && !w.newIsSource ? 'recon' : 'svc', 'newdb', w.newIsSource ? 'writes' : cdc ? 'changes from the log' : `writes (${lostNew} failed)`, lostNew ? 'err' : 'db'] as [string, string, string, 'err' | 'db']] : [])], { title: `Writes go to: ${writeTo}`, caption: !w.dual && !w.newIsSource ? 'Only the legacy database is written.' : w.newIsSource ? 'The new database is the source of truth.' : cdc ? 'CDC reads the legacy database log and applies every committed change to the new database, in order. Nothing can be skipped.' : `The monolith writes the legacy database, then calls the new service. ${lostNew ? `${lostNew} of those second writes failed (timeouts), and nobody retried them.` : 'All second writes happened to succeed this time.'}`, ms: 5 });
  if (w.shadow && !w.readNew && !w.newIsSource) t.work('proxy', `shadow compare: ${shadowDiff} difference${shadowDiff === 1 ? '' : 's'} in 50 reads`, { tone: shadowDiff ? 'warn' : 'ok', caption: shadowDiff ? `The facade also read the new service for every read and compared answers (users still get the legacy answer). ${shadowDiff} differed: data the dual write lost, or a bug in the new code. Fix and re-run before switching.` : 'Shadow reads matched the legacy answers. Confidence to start switching reads.' });
  if (missing) t.reply('svc', 'client', `${missing} reads: 404 user not found`, { tone: 'err', caption: `${missing} reads from the new service failed because those users were never copied. Reads were switched before the data was complete.` });
}
const stepDone = (w: MigWorld, k: number) => w.done.push({ text: `☑ ${k + 1}. ${STEPS[k]}`, tone: 'ok' });
export const stranglerMigration = defineLab({
  id: 'strangler-migration',
  title: 'Safe migrations: strangler fig, dual writes and backfill',
  category: 'Operations',
  topics: [],
  summary: 'Move user accounts out of a monolith and its MySQL database into a new user service with its own PostgreSQL, while the site stays up. Do it step by step behind a facade (dual write, backfill, shadow reads, gradual switch), or skip steps and see what breaks. Compare a best-effort dual write with CDC.',
  learn: [
    'The strangler fig pattern replaces a legacy system piece by piece: a facade routes each capability to the old or the new system, and the old one shrinks until it can be removed.',
    'Data moves in a fixed order: start writing to both (or stream changes with CDC), backfill the existing rows, verify, then move reads, then move the source of truth.',
    'Application-level dual writes are not atomic and lose writes on failures; CDC from the old database log or a reconciliation job closes the gaps.',
    'Shadow reads compare old and new answers on real traffic before any user depends on the new system.',
    'Every step is reversible until the very last one, which is why each step is small and verified.',
  ],
  tryThis: ['Do steps 1 to 7 in order, sending traffic after each.', 'Reset and switch reads to the new service right after step 1.', 'Compare the two dual-write settings at step 4.', 'Try the big-bang cutover.'],
  nodes: [
    n('client', 'Clients', 'user', 0, 50),
    n('proxy', 'Facade (router)', 'proxy', 22, 50),
    n('mono', 'Monolith', 'server', 46, 22),
    n('legacy', 'Legacy MySQL', 'db', 72, 10, 'users table'),
    n('svc', 'User service', 'service', 46, 78),
    n('newdb', 'New PostgreSQL', 'db', 72, 88),
    n('recon', 'CDC / reconciler', 'worker', 92, 50),
  ],
  edges: edges('client-proxy', 'proxy-mono', 'proxy-svc', 'mono-legacy', 'svc-newdb', '~mono-svc', '~legacy-recon', '~recon-newdb'),
  settings: [{ name: 'dual', label: 'How the new database gets changes', type: 'select', options: DUAL, reset: true }],
  init: (): MigWorld => {
    const legacy = new Map<number, string>();
    for (let k = 1; k <= 200; k++) legacy.set(k, `user-${k}`);
    return { legacy, fresh: new Map(), proxy: false, dual: false, backfilled: false, shadow: false, readNew: 0, newIsSource: false, retired: false, bigBang: false, mismatches: 0, readErrors: 0, done: [], nextId: 201, seed: 1 };
  },
  view: (w) => {
    const diff = diffCount(w);
    const nodes: Record<string, NodeState> = {
      legacy: w.retired ? { badge: 'retired', tone: 'info', down: true } : { badge: `${w.legacy.size} users`, tone: w.newIsSource ? 'info' : 'db' },
      newdb: { badge: `${w.fresh.size} users`, tone: w.fresh.size ? 'db' : 'info' },
      proxy: w.proxy ? { badge: w.newIsSource ? 'users → new' : `reads ${w.readNew}% new`, tone: 'ok' } : { badge: 'not yet', tone: 'info' },
    };
    return {
      nodes,
      panels: [
        stats('📊 Migration state', { 'writes go to': w.newIsSource ? (w.retired ? 'new only' : 'new (copied back to legacy)') : w.dual ? 'legacy + new' : 'legacy only', 'reads from new': w.newIsSource ? '100%' : `${w.readNew}%`, 'shadow reads': w.shadow ? 'on' : 'off', 'legacy rows': w.retired ? '—' : w.legacy.size, 'new rows': w.fresh.size, 'rows that differ': w.retired ? '—' : diff, 'failed user reads so far': w.readErrors }, { 'rows that differ': diff && !w.retired ? 'err' : 'ok', 'failed user reads so far': w.readErrors ? 'err' : 'ok' }),
        list('🧭 Steps done', w.done.length ? w.done : [{ text: 'Nothing yet: everything runs on the monolith.' }]),
        table('🔎 Sample rows (legacy vs new)', ['id', 'legacy', 'new'], [1, 2, 3, 150, 199, w.nextId - 1].map((id) => [id, w.legacy.get(id) ?? (w.retired ? '(retired)' : '—'), w.fresh.get(id) ?? '—'])),
      ],
    };
  },
  actions: [
    { id: 'traffic', label: 'Send traffic (20 writes, 50 reads)', kind: 'primary', run: (t, w, _i, ctx) => traffic(t, w, (ctx.settings.dual ?? DUAL[0]) === DUAL[1]) },
    {
      id: 'step',
      label: 'Do the next step',
      run: (t, w, _i, ctx) => {
        const cdc = (ctx.settings.dual ?? DUAL[0]) === DUAL[1];
        if (w.bigBang) {
          t.note('This world did a big-bang cutover. Reset the lab to try the step-by-step path.', { tone: 'warn' });
          return;
        }
        if (!w.proxy) {
          w.proxy = true;
          stepDone(w, 0);
          t.send('client', 'proxy', 'all traffic', { tone: 'req', caption: 'Step 1: put a routing layer (API gateway, reverse proxy or a module in the monolith) in front. It sends everything to the monolith for now. Nothing changes for users, but now each route can be moved on its own.' });
        } else if (!w.dual) {
          w.dual = true;
          stepDone(w, 1);
          t.send(cdc ? 'recon' : 'mono', cdc ? 'newdb' : 'svc', cdc ? 'stream changes from the binlog' : 'also write every change', { tone: 'db', caption: cdc ? 'Step 2: a CDC connector (Debezium) reads the legacy MySQL binlog and applies every committed user change to the new database. The legacy database stays the source of truth.' : 'Step 2: the monolith writes the legacy database first (source of truth) and then calls the new service to write the same change. If that second call fails, the new database misses it.' });
        } else if (!w.backfilled) {
          for (const [k, v] of w.legacy) w.fresh.set(k, v);
          w.backfilled = true;
          stepDone(w, 2);
          t.send('legacy', 'recon', `copy ${w.legacy.size} existing rows in batches`, { tone: 'db', caption: 'Step 3: backfill. Writes are already flowing to both, so copying the old rows now leaves no gap. Copy in small batches with throttling so the legacy database is not overloaded, and skip rows that changed meanwhile (compare updated_at).' });
          t.send('recon', 'newdb', `upsert ${w.legacy.size} rows · verify checksums`, { tone: 'ok', caption: `Then verify: compare counts and per-range checksums between the two databases. Rows that differ now: ${diffCount(w)}.` });
        } else if (!w.shadow) {
          w.shadow = true;
          stepDone(w, 3);
          t.send('proxy', 'svc', 'shadow reads (results discarded)', { tone: 'warn', caption: 'Step 4: for every read, the facade also asks the new service and compares the answers, but users still get the legacy answer. Send traffic to see the comparison.' });
          if (!cdc) {
            for (const [k, v] of w.legacy) w.fresh.set(k, v);
            t.work('recon', 'nightly reconciliation job', { tone: 'ok', caption: 'Because the best-effort dual write can lose changes, also run a reconciliation job that compares rows and repairs the new database. It fixed the differences found so far.' });
          }
        } else if (w.readNew < 100) {
          w.readNew = w.readNew === 0 ? 10 : 100;
          if (w.readNew === 100) stepDone(w, 4);
          t.send('proxy', 'svc', `${w.readNew}% of reads`, { tone: 'ok', caption: w.readNew === 10 ? 'Step 5a: send 10% of reads to the new service and watch errors and latency. If anything looks wrong, the facade switches back in seconds.' : 'Step 5b: all reads now come from the new service. The legacy database is still written, so rolling back is still easy.' });
        } else if (!w.newIsSource) {
          w.newIsSource = true;
          stepDone(w, 5);
          t.send('proxy', 'svc', 'writes and reads', { tone: 'ok', caption: 'Step 6: the new service owns user data and takes writes. Changes are copied back to the legacy database (reverse sync) for a while, so the monolith\'s remaining code and a rollback keep working.' });
        } else if (!w.retired) {
          w.retired = true;
          w.legacy.clear();
          stepDone(w, 6);
          t.work('legacy', 'drop the users table (after a backup)', { tone: 'ok', caption: 'Step 7: when nothing reads the legacy table any more (check query logs) and the new system has been stable for a while, stop the reverse sync, back up and drop the old table. This is the only step you cannot undo, so it comes last.' });
        } else t.note('The migration is complete. Send traffic to see it running on the new service.', { tone: 'ok' });
      },
    },
    {
      id: 'skip',
      label: 'Mistake: switch all reads right after step 1',
      kind: 'danger',
      run: (t, w) => {
        w.proxy = true;
        w.readNew = 100;
        t.send('proxy', 'svc', '100% of reads, new database still empty', { tone: 'err', caption: 'Switching reads before the data has been copied: every user that is not in the new database gets "not found". Send traffic to see it. This is why the order is writes, backfill, verify, then reads.' });
      },
    },
    {
      id: 'bigbang',
      label: 'Instead: big-bang cutover over a weekend',
      kind: 'ghost',
      run: (t, w) => {
        w.bigBang = true;
        const changedDuringExport = 37;
        for (const [k, v] of w.legacy) w.fresh.set(k, v);
        w.proxy = true;
        w.newIsSource = true;
        w.readNew = 100;
        for (let k = 1; k <= changedDuringExport; k++) w.legacy.set(k * 5, `changed-during-export-${k}`);
        t.work('mono', 'maintenance page: site down', { tone: 'err', ms: 4 * 3600_000, caption: 'Big bang: take the site down, export everything, import it into the new database, switch over, and hope. The export, import and checks take 4 hours of downtime.' });
        t.send('legacy', 'newdb', 'export + import', { tone: 'warn', caption: `A batch job that started before the site went fully read-only kept writing: ${changedDuringExport} rows changed after they were exported and are now different in the two databases. Nobody notices until users complain.` });
        t.note('If the new system has a bug, there is no gradual way back: rolling back means another outage and losing every write made since the switch. The step-by-step path costs more weeks, but each step is small, verified and reversible.', { tone: 'err', title: 'No way back' });
      },
    },
  ],
  explain: {
    what: 'Large rewrites fail when they switch everything at once. The strangler fig pattern moves one capability at a time behind a routing facade, and data moves with dual writes or change data capture, a backfill, verification and a gradual switch of reads and then writes.',
    how: ['Add a facade that routes requests; at first everything goes to the old system.', 'Start sending every change to the new database (CDC from the old log, or dual writes plus reconciliation). The old system stays the source of truth.', 'Backfill existing data in throttled batches, then verify with counts and checksums.', 'Shadow-read: query both and compare, while users get the old answer.', 'Move reads gradually (1%, 10%, 100%) with quick rollback.', 'Move the source of truth to the new system, optionally syncing back to the old one for a while.', 'When nothing uses the old path, remove it.'],
    real: ['Martin Fowler, "StranglerFigApplication" (2004)', 'GitHub\'s migration of MySQL data with gh-ost and Scientist (shadow comparisons)', 'Expand and contract (parallel change) for schema changes: add the new column, write both, backfill, switch reads, drop the old'],
    mistakes: ['Switching reads before backfill and verification.', 'Best-effort dual writes with no reconciliation, so the databases slowly drift.', 'Backfills that overload the production database (no throttling).', 'Deleting the old path before you are sure nothing uses it.'],
    terms: { 'Strangler fig': 'Gradually replacing a system by routing more and more of it to a new one.', Facade: 'A routing layer in front of the old and new systems.', 'Dual write': 'Writing each change to two stores; not atomic.', Backfill: 'Copying existing data to the new store.', 'Shadow read': 'Reading from the new system to compare, without using the result.', 'Expand and contract': 'Schema change in backward-compatible steps: add, migrate, then remove.' },
    parts: { client: 'Users and apps.', proxy: 'The facade that routes each request.', mono: 'The legacy monolith.', legacy: 'The legacy MySQL users table.', svc: 'The new user service.', newdb: 'The new PostgreSQL database.', recon: 'CDC connector or reconciliation job that copies and repairs data.' },
    interview: [
      qa('How would you migrate a large table to a new database with no downtime?', 'Start capturing changes into the new database (CDC from the old database\'s log, or dual writes with a reconciliation job), backfill existing rows in throttled batches, and verify with counts and checksums. Then shadow-read and compare, move reads gradually with a quick rollback, move writes so the new database is the source of truth, optionally sync back for a while, and only then remove the old table.', ['Capture changes', 'Backfill + verify', 'Shadow, then reads, then writes', 'Remove last']),
      qa('What is the strangler fig pattern?', 'A way to replace a legacy system incrementally: put a facade in front, then move one capability at a time to the new system, routing its requests there, until the old system has nothing left and can be retired. Each step is small and reversible and delivers value, instead of one risky big-bang rewrite.', ['Facade', 'One capability at a time', 'Retire at the end']),
      qa('Why are dual writes dangerous, and what do you use instead?', 'The application writes two systems one after the other, so a crash, timeout or bug between them leaves them different, and concurrent writers can apply changes in different orders. Prefer CDC from the source database log, the transactional outbox, or keep dual writes but add a reconciliation job that compares and repairs, and verify before trusting the new copy.', ['Not atomic, reorders', 'CDC or outbox', 'Reconcile and verify'], 'deep'),
      qa('How do you rename a column used by a running application?', 'Expand and contract: add the new column, deploy code that writes both and reads the old, backfill the new column, deploy code that reads the new one, stop writing the old one, then drop it in a later release. Every step is compatible with the code running before and after it, so deploys and rollbacks never break.', ['Add, write both, backfill', 'Read new, stop old', 'Drop later']),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Multi-tenancy                                                        */
/* ------------------------------------------------------------------ */
const TENANCY = ['Pool: shared tables with tenant_id', 'Bridge: one schema per tenant', 'Silo: one database per tenant'];
const RLS = ['row-level security on', 'off (each query adds WHERE tenant_id)'];
const LIMITS = ['per-tenant limits on', 'off'];
interface Tenant {
  name: string;
  plan: string;
  p99: number;
  status: string;
}
interface MtWorld {
  tenants: Tenant[];
  extra: number;
  log: ListItem[];
  migrationTime: string;
}
const tmodel = (s: Record<string, string>) => Math.max(0, TENANCY.indexOf(s.model ?? TENANCY[0]));
const mtNodes = (_w: MtWorld, s: Record<string, string>): NodeDef[] => {
  const m = tmodel(s);
  const base = [n('acme', 'Acme Corp (enterprise)', 'user', 0, 15), n('beta', 'Beta Ltd', 'user', 0, 50), n('shop', 'Corner Shop', 'user', 0, 85), n('app', 'SaaS app', 'server', 36, 50, 'shared code')];
  return m === 2 ? [...base, n('db1', 'Acme DB', 'db', 80, 15), n('db2', 'Beta DB', 'db', 80, 50), n('db3', 'Corner Shop DB', 'db', 80, 85)] : [...base, n('db', m === 0 ? 'Shared database' : 'Shared database (3 schemas)', 'db', 80, 50)];
};
const mtEdges = (_w: MtWorld, s: Record<string, string>): EdgeDef[] => (tmodel(s) === 2 ? edges('acme-app', 'beta-app', 'shop-app', 'app-db1', 'app-db2', 'app-db3') : edges('acme-app', 'beta-app', 'shop-app', 'app-db'));
const freshTenants = (): Tenant[] => [
  { name: 'Acme Corp', plan: 'enterprise', p99: 120, status: 'ok' },
  { name: 'Beta Ltd', plan: 'pro', p99: 90, status: 'ok' },
  { name: 'Corner Shop', plan: 'free', p99: 80, status: 'ok' },
];
const dbOf = (s: Record<string, string>, k: number) => (tmodel(s) === 2 ? `db${k + 1}` : 'db');
export const multiTenancy = defineLab({
  id: 'multi-tenancy',
  title: 'Multi-tenancy: isolation, noisy neighbours and cost',
  category: 'Operations',
  topics: [],
  summary: 'A SaaS app serves many companies from one code base. Store tenants in shared tables, a schema each, or a database each, and see the trade-offs: one tenant\'s heavy export slowing everyone, a query that forgets the tenant filter, onboarding 1,000 tenants, a schema migration, and the bill per tenant.',
  learn: [
    'Pool: all tenants share tables and every row has a tenant_id. Cheapest and simplest to operate, but isolation depends on every query filtering correctly, and tenants share capacity.',
    'Bridge: one schema per tenant in a shared database. Easier per-tenant backup and export; migrations run once per schema.',
    'Silo: a database (or account) per tenant. Strong isolation and per-tenant tuning or region, at the highest cost and operational load.',
    'Row-level security in the database (PostgreSQL RLS) enforces the tenant filter even when application code forgets it.',
    'Noisy neighbours are handled with per-tenant rate limits, quotas, separate queues for heavy jobs, and moving big tenants to their own resources (tiering).',
  ],
  tryThis: ['In the pool model, run the heavy export with limits off, then on.', 'Run the forgotten filter with RLS off, then on.', 'Compare onboarding and migrations across the three models.'],
  nodes: mtNodes,
  edges: mtEdges,
  settings: [
    { name: 'model', label: 'Tenancy model', type: 'select', options: TENANCY, reset: true },
    { name: 'rls', label: 'Row-level security', type: 'select', options: RLS },
    { name: 'limits', label: 'Per-tenant limits', type: 'select', options: LIMITS },
  ],
  init: (): MtWorld => ({ tenants: freshTenants(), extra: 0, log: [], migrationTime: '—' }),
  view: (w, ctx) => {
    const m = tmodel(ctx.settings);
    const count = 3 + w.extra;
    const infra = m === 0 ? 900 + count * 2 : m === 1 ? 1100 + count * 4 : count * 180;
    return {
      nodes: Object.fromEntries(w.tenants.map((tn, k) => [['acme', 'beta', 'shop'][k], { badge: `p99 ${tn.p99} ms${tn.status !== 'ok' ? ` · ${tn.status}` : ''}`, tone: tn.status !== 'ok' ? 'err' : tn.p99 > 500 ? 'err' : tn.p99 > 200 ? 'warn' : 'ok' } as NodeState])),
      panels: [
        table('🏢 Tenants', ['tenant', 'plan', 'p99 latency', 'status'], w.tenants.map((tn) => [tn.name, tn.plan, `${tn.p99} ms`, tn.status])),
        stats('⚖️ Trade-offs of this model', { model: TENANCY[m].split(':')[0], tenants: count.toLocaleString(), 'infra per month (rough)': money(infra), 'cost per tenant': money(infra / count), isolation: ['logical (tenant_id + RLS)', 'schema level', 'separate databases'][m], 'blast radius of a bad query': ['all tenants', 'all tenants on the database', 'one tenant'][m], 'last migration': w.migrationTime }),
        list('🕘 Events', w.log),
      ],
    };
  },
  actions: [
    {
      id: 'export',
      label: 'Acme runs a huge report export',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        const m = tmodel(ctx.settings);
        const limits = (ctx.settings.limits ?? LIMITS[0]) === LIMITS[0];
        w.tenants = freshTenants();
        const shared = m !== 2;
        w.tenants[0].p99 = limits ? 400 : 2500;
        if (shared && !limits) {
          w.tenants[1].p99 = 1800;
          w.tenants[2].p99 = 1700;
        } else if (shared) {
          w.tenants[1].p99 = 140;
          w.tenants[2].p99 = 120;
        }
        w.log.unshift({ text: `heavy export, ${TENANCY[m].split(':')[0]}, limits ${limits ? 'on' : 'off'}`, meta: w.tenants.map((x) => `${x.name} ${x.p99} ms`).join(', '), tone: shared && !limits ? 'err' : 'ok' });
        t.send('acme', 'app', 'export 2 years of orders', { tone: 'warn' });
        t.send('app', dbOf(ctx.settings, 0), limits ? 'export as a background job, 2 queries at a time' : '40 big queries in parallel', { tone: limits ? 'ok' : 'err', caption: limits ? 'Per-tenant limits: the export runs as a background job in a queue with at most 2 concurrent queries for this tenant, so it takes longer but cannot take the whole database.' : 'Acme\'s export fires 40 heavy queries at once.' });
        t.many(
          [
            ['beta', 'app', 'normal requests', 'req'],
            ['shop', 'app', 'normal requests', 'req'],
            ['app', dbOf(ctx.settings, 1), shared && !limits ? 'waits for CPU' : 'fast', shared && !limits ? 'err' : 'ok'],
          ],
          { title: 'Other tenants', caption: !shared ? 'In the silo model, Acme\'s database is busy but Beta and Corner Shop have their own databases: they do not notice anything.' : limits ? 'Other tenants share the database but the export is throttled, so they see only a small slowdown.' : 'Beta and Corner Shop share the database, which is at 100% CPU because of Acme\'s export: their p99 goes from about 100 ms to almost 2 seconds. This is the noisy-neighbour problem.', ms: 10 },
        );
      },
    },
    {
      id: 'leak',
      label: 'A new report query forgets the tenant filter',
      run: (t, w, _i, ctx) => {
        const m = tmodel(ctx.settings);
        const rls = (ctx.settings.rls ?? RLS[0]) === RLS[0];
        const leaked = m === 0 && !rls;
        w.tenants[2].status = leaked ? 'saw other tenants\' data' : 'ok';
        w.log.unshift({ text: `query without tenant filter, ${TENANCY[m].split(':')[0]}${m === 0 ? `, RLS ${rls ? 'on' : 'off'}` : ''}`, meta: leaked ? 'cross-tenant data leak' : 'only own rows returned', tone: leaked ? 'err' : 'ok' });
        t.send('shop', 'app', 'GET /reports/top-customers', { tone: 'req' });
        t.call('app', dbOf(ctx.settings, 2), 'SELECT name, total FROM customers ORDER BY total DESC LIMIT 10', leaked ? '10 rows from Acme and Beta' : '10 rows of Corner Shop', {
          tone: leaked ? 'err' : 'ok',
          detail: m === 0 ? (rls ? "-- every connection runs: SET app.tenant_id = 'corner-shop';\nCREATE POLICY tenant_isolation ON customers\n  USING (tenant_id = current_setting('app.tenant_id'));\nALTER TABLE customers ENABLE ROW LEVEL SECURITY;" : '-- missing: WHERE tenant_id = $1') : m === 1 ? "SET search_path = tenant_corner_shop;" : '-- connection string points at the Corner Shop database',
          caption: m === 0 ? (rls ? 'Row-level security: the database adds the tenant condition to every query on the table, based on the tenant set for the connection. The forgotten WHERE clause does not matter.' : 'The developer forgot WHERE tenant_id = ?. In a shared table that returns other companies\' customers: a data breach that must be reported. Code review and tests catch some of these; RLS catches all of them.') : m === 1 ? 'With a schema per tenant, the connection\'s search_path points at Corner Shop\'s schema, so an unqualified table name can only see its tables.' : 'With a database per tenant, the connection can only reach Corner Shop\'s data.',
        });
      },
    },
    {
      id: 'onboard',
      label: 'Onboard 1,000 new tenants',
      run: (t, w, _i, ctx) => {
        const m = tmodel(ctx.settings);
        w.extra += 1000;
        const time = ['seconds (insert rows)', 'about 30 minutes (create 1,000 schemas)', 'about 2 days (provision 1,000 databases)'][m];
        w.log.unshift({ text: `onboarded 1,000 tenants: ${time}`, tone: m === 2 ? 'warn' : 'ok' });
        t.work('app', `1,000 sign-ups: ${time}`, { tone: m === 2 ? 'warn' : 'ok', caption: m === 0 ? 'In the pool model a new tenant is a row in the tenants table. Sign-up is instant and costs almost nothing, which is why most SaaS products put free and small tenants in a pool.' : m === 1 ? 'Each tenant needs a schema with all tables and indexes. Fine for hundreds; with tens of thousands the database catalog grows and tools slow down.' : 'Each tenant needs its own database: provisioning, backups, monitoring and a minimum monthly cost each. Automation (infrastructure as code) is a must, and the cost per small tenant is high.' });
      },
    },
    {
      id: 'migrate',
      label: 'Run a schema migration (add a column)',
      run: (t, w, _i, ctx) => {
        const m = tmodel(ctx.settings);
        const count = 3 + w.extra;
        w.migrationTime = ['1 migration', `${count.toLocaleString()} schemas, one by one`, `${count.toLocaleString()} databases, in waves`][m];
        w.log.unshift({ text: `migration: ${w.migrationTime}`, tone: m === 0 ? 'ok' : 'warn' });
        t.work(m === 2 ? 'db1' : 'db', w.migrationTime, { tone: m === 0 ? 'ok' : 'warn', caption: m === 0 ? 'One ALTER TABLE for everyone (use an online migration on big tables). Simple, but it affects every tenant at once.' : m === 1 ? `The same migration must run in ${count.toLocaleString()} schemas. Some will fail halfway; the tooling must track which schemas are on which version and retry.` : `${count.toLocaleString()} databases to migrate. Teams do it in waves (internal tenants, then small, then enterprise), which also limits the blast radius of a bad migration.` });
      },
    },
    {
      id: 'tier',
      label: 'Acme asks for its own database in the EU',
      kind: 'ghost',
      run: (t, w, _i, ctx) => {
        const m = tmodel(ctx.settings);
        w.log.unshift({ text: 'Acme moves to a dedicated database (tiering)', tone: 'ok' });
        t.note(m === 2 ? 'Acme already has its own database; move it to an EU region and tell them where their data lives.' : 'A common answer is tiering: small tenants stay in the pool, enterprise tenants get a silo (own database, region, backup policy, maybe their own encryption keys) for a higher price. The app routes by tenant through a tenant catalog that says where each tenant lives. Moving a tenant is a migration with a short write freeze or CDC.', { tone: 'info', title: 'Tiered tenancy' });
      },
    },
  ],
  explain: {
    what: 'Multi-tenancy means one deployment of a product serves many customers (tenants). The main design choice is how much tenants share: tables, databases or nothing. Sharing more is cheaper; sharing less isolates tenants better.',
    how: ['Every request is tied to a tenant from authentication (tenant id in the token).', 'Pool: rows carry tenant_id; the database enforces the filter with row-level security.', 'Bridge: each tenant has a schema; the connection selects it.', 'Silo: each tenant has its own database or account; a tenant catalog maps tenants to locations.', 'Per-tenant rate limits, quotas and job queues stop one tenant from using all shared capacity.', 'Big or regulated tenants move to dedicated resources (tiering).'],
    real: ['PostgreSQL row-level security, Citus for distributing tenant_id-sharded tables', 'AWS SaaS Lens and SaaS Factory guidance (silo, pool, bridge models)', 'Slack, Salesforce and Shopify publications on pod and cell architectures that group tenants'],
    mistakes: ['Relying only on application code to add tenant filters.', 'No per-tenant limits, so one big customer slows everyone.', 'A database per tenant for thousands of small tenants, so cost and migrations explode.', 'Caches and search indexes keyed without the tenant id, leaking data across tenants.'],
    terms: { Tenant: 'One customer organization using the product.', Pool: 'Tenants share the same tables and resources.', Silo: 'Each tenant has dedicated resources.', 'Row-level security': 'Database policies that filter rows per user or tenant automatically.', 'Noisy neighbour': 'A tenant whose heavy usage degrades others on shared resources.', 'Tenant catalog': 'A registry of where each tenant\'s data lives.' },
    parts: { acme: 'A large enterprise tenant.', beta: 'A mid-size tenant.', shop: 'A small free-plan tenant.', app: 'The shared application code; it knows each request\'s tenant from the login token and connects to that tenant\'s data.' },
    interview: [
      qa('How would you design data isolation for a multi-tenant SaaS?', 'Choose per tier: a pool for most tenants with tenant_id on every row, enforced with row-level security so a forgotten filter cannot leak data; schemas or databases per tenant for enterprise or regulated customers. Put the tenant id in the auth token, propagate it to every service, include it in cache keys, search indexes and object storage paths, and test isolation explicitly.', ['Pool + RLS for most', 'Silo for enterprise', 'Tenant id everywhere']),
      qa('How do you handle noisy neighbours?', 'Measure usage per tenant first. Then apply per-tenant rate limits and quotas, run heavy work (exports, imports, reports) as background jobs with per-tenant concurrency limits, keep separate queues or worker pools for big tenants, and move the heaviest tenants to dedicated resources or a separate cell. Price plans so heavy usage pays for its capacity.', ['Per-tenant metrics', 'Limits and job queues', 'Move big tenants']),
      qa('Pool, bridge or silo: what are the trade-offs?', 'Pool shares everything: lowest cost, fastest onboarding and one migration, but weaker isolation and shared capacity. Bridge gives each tenant a schema: easier per-tenant export and restore, but migrations and catalog size grow with tenants. Silo gives each tenant a database: strongest isolation, per-tenant region and tuning, highest cost and operational work. Many products mix them by plan.', ['Pool: cheap, weak isolation', 'Bridge: middle', 'Silo: strong, expensive'], 'deep'),
      qa('What is a cell-based architecture and how does it relate to tenancy?', 'A cell is a complete, independent copy of the stack (services, databases, queues) serving a subset of tenants. A thin routing layer sends each tenant to its cell. A bad deploy or overload then affects only one cell, cells can be added to scale, and big tenants can get their own. AWS, Slack and others use cells to limit blast radius.', ['Independent stack copies', 'Route tenant → cell', 'Limits blast radius'], 'deep'),
    ],
  },
});

export const operationsLabs = [sloErrorBudget, capacityCost, stranglerMigration, multiTenancy];
