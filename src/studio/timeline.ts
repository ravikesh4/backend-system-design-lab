/**
 * Minute-by-minute model of a design under changing traffic and faults. It builds on the
 * capacity model in sim.ts and adds what a single snapshot cannot show: autoscaling takes
 * minutes, queues build up and drain, caches warm up after a flush, cold starts hit new
 * serverless capacity, and failed requests come back as retries.
 */
import { blockOf, optionOf } from './blocks';
import { edgeAsync, nodeLabel, simulate, type Design, type NodeResult, type SimResult } from './sim';

export type FaultType = 'zone' | 'slow-db' | 'hot-key' | 'cache-flush' | 'dep-down' | 'retry-storm';
export type Shape = 'steady' | 'ramp' | 'spike';
export type RetryPolicy = 'none' | 'immediate' | 'backoff';

export interface Fault {
  id: string;
  type: FaultType;
  /** Target block for faults that hit one block. */
  node?: string;
  start: number;
  duration: number;
}

export interface RunConfig {
  minutes: number;
  shape: Shape;
  retry: RetryPolicy;
  faults: Fault[];
}

export const FAULTS: Record<FaultType, { name: string; icon: string; help: string; target?: (type: string) => boolean }> = {
  zone: { name: 'Availability Zone outage', icon: '🌩️', help: 'One of three zones fails: servers there are lost, a single-zone database is down, a Multi-AZ database fails over (about a minute). Autoscaled services replace lost servers after their launch delay.' },
  'slow-db': { name: 'Slow database', icon: '🐢', help: 'Queries take 8× longer (a bad query plan, a missing index, a noisy neighbour). Each connection is held longer, so the database can serve only a quarter as many requests per second.', target: (t) => ['sqldb', 'nosql', 'search', 'tsdb'].includes(t) },
  'hot-key': { name: 'Hot key', icon: '🔥', help: '30% of the traffic to this block is for one key (a viral post, a flash-sale item). That key lives on one partition or node, which caps the whole block\'s useful throughput.', target: (t) => ['nosql', 'cache', 'sqldb'].includes(t) },
  'cache-flush': { name: 'Cache flush', icon: '🧹', help: 'The cache is emptied (a restart or a bad deploy). Every request misses until it warms up again over a few minutes, so the database behind it takes the full load.', target: (t) => ['cache', 'cdn'].includes(t) },
  'dep-down': { name: 'Dependency outage', icon: '⛔', help: 'This block stops answering (a partner API, a model endpoint, a region of a service you depend on).', target: (t) => !['users', 'monitor', 'cicd'].includes(t) },
  'retry-storm': { name: 'Retry storm', icon: '🌪️', help: 'Clients retry every failed request three times at once, with no backoff. Combine it with another fault: failures turn into extra load, which causes more failures.' },
};

export interface MinuteNode {
  load: number;
  served: number;
  capacity: number;
  units: number;
  pending: number;
  util: number;
  dropped: number;
  backlog: number;
  latency: number;
  p99: number;
  hit?: number;
  down: boolean;
  status: NodeResult['status'];
}

export interface Minute {
  t: number;
  offered: number;
  retries: number;
  served: number;
  errorRate: number;
  p50: number;
  p99: number;
  /** Seconds spent in a waiting room, if any. */
  wait: number;
  costPerHour: number;
  nodes: Record<string, MinuteNode>;
}

export interface TimelineEvent {
  t: number;
  text: string;
  tone: 'err' | 'warn' | 'ok' | 'info';
  node?: string;
}

export interface TimelineResult {
  minutes: Minute[];
  events: TimelineEvent[];
  summary: { badMinutes: number; worstError: number; worstP99: number; maxBacklog: number; cost: number; recoveredAt: number | null; firstBad: number | null };
}

/** Minutes until new capacity of each option is serving traffic. */
export function launchDelay(option: string): number {
  if (['fargate', 'fargate-w'].includes(option)) return 2;
  if (['ec2', 'eks'].includes(option)) return 4;
  if (option === 'batch-w') return 5;
  if (['valkey', 'geo-redis'].includes(option)) return 8;
  if (['rds-pg', 'aurora', 'aurora-sl', 'timestream'].includes(option)) return 10;
  if (['opensearch', 'msk'].includes(option)) return 15;
  if (option === 'kinesis') return 1;
  if (['sagemaker', 'fraud-model'].includes(option)) return 6;
  return 3;
}

const slowdown = (u: number) => (u < 0.6 ? 1 : u < 1 ? 1 + 2 * ((u - 0.6) / 0.4) ** 2 : 5);
const tailFactor = (u: number) => {
  const x = Math.min(u, 0.95);
  return Math.min(6, 1.5 + (0.5 * x) / (1 - x));
};
/** Client timeout: a call to a dead or overloaded block gives up after this long. */
export const TIMEOUT_MS = 3000;
const fmt = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}k` : `${Math.round(x)}`);

interface NodeState {
  running: number;
  pending: { at: number; n: number }[];
  backlog: number;
  line: number;
  lastLoad: number;
  below: number;
  flushedAt: number | null;
  lost: number;
  /** Time a request spends in this block and everything it waits for: baseline and last minute. */
  refPath: number;
  lastPath: number;
}

export function runTimeline(d: Design, cfg: RunConfig): TimelineResult {
  const snap = simulate(d);
  const order = snap.order;
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const out = new Map<string, typeof d.edges>();
  const inc = new Map<string, typeof d.edges>();
  for (const e of d.edges) {
    if (!byId.has(e.from) || !byId.has(e.to) || e.from === e.to) continue;
    out.set(e.from, [...(out.get(e.from) ?? []), e]);
    inc.set(e.to, [...(inc.get(e.to) ?? []), e]);
  }
  const base = ((d.traffic.dau * d.traffic.rpu) / 86400) * d.traffic.peak;
  const spikeX = Math.max(3, d.traffic.spike);
  const st = new Map<string, NodeState>();
  for (const n of d.nodes) {
    // start each autoscaled block at what the normal traffic needs, so minute 0 is a healthy steady state
    const opt = optionOf(n.type, n.option);
    const start = snap.nodes[n.id] && n.autoscale && !opt.serverless ? Math.max(n.units, Math.min(snap.nodes[n.id].units, Math.ceil(((snap.nodes[n.id].load / Math.max(1, d.traffic.spike)) / (opt.perUnit * 0.7)) || 1))) : Math.max(1, n.units || 1);
    st.set(n.id, { running: start, pending: [], backlog: 0, line: 0, lastLoad: (snap.nodes[n.id]?.load ?? 0) / Math.max(1, d.traffic.spike), below: 0, flushedAt: null, lost: 0, refPath: 0, lastPath: 0 });
  }
  const minutes: Minute[] = [];
  const events: TimelineEvent[] = [];
  const log = (t: number, text: string, tone: TimelineEvent['tone'], node?: string) => {
    if (events.length < 60) events.push({ t, text, tone, node });
  };
  let prevFailed = 0;
  let refP99 = 0;
  let wasBad = false;
  let lastLaunchLog = new Map<string, number>();
  const backlogSeen = new Set<string>();

  for (let t = 0; t < cfg.minutes; t++) {
    const active = cfg.faults.filter((f) => t >= f.start && t < f.start + f.duration);
    const has = (type: FaultType, node?: string) => active.some((f) => f.type === type && (!node || f.node === node));
    for (const f of cfg.faults) {
      if (f.start === t) log(t, `${FAULTS[f.type].icon} ${FAULTS[f.type].name} starts${f.node && byId.get(f.node) ? ` on ${nodeLabel(byId.get(f.node)!)}` : ''} (for ${f.duration} min).`, 'err', f.node);
      if (f.start + f.duration === t) log(t, `${FAULTS[f.type].name} ends.`, 'ok', f.node);
    }
    const shapeX = cfg.shape === 'ramp' ? 0.3 + 0.7 * Math.min(1, t / Math.max(1, cfg.minutes / 2)) : cfg.shape === 'spike' && t >= 10 && t < 20 ? spikeX : 1;
    const baseNow = base * shapeX;
    const policy: RetryPolicy = has('retry-storm') ? 'immediate' : cfg.retry;
    // each user request is tried at most 4 times, so retries can at most triple the load
    const retries = policy === 'immediate' ? Math.min(prevFailed * 3, baseNow * 3) : policy === 'backoff' ? Math.min(prevFailed * 0.5, baseNow * 0.1) : 0;
    const offered = baseNow + retries;
    if (retries > baseNow * 0.3) log(t, `Retries add ${fmt(retries)} req/s on top of ${fmt(baseNow)} normal traffic.`, 'warn');

    // zone outage starts / ends
    for (const f of cfg.faults.filter((x) => x.type === 'zone')) {
      if (f.start === t)
        for (const n of d.nodes) {
          const b = blockOf(n.type);
          const opt = optionOf(n.type, n.option);
          if (opt.serverless || n.type === 'external' || b.role === 'source' || b.role === 'passive' || b.role === 'async' || b.role === 'gate') continue;
          const s = st.get(n.id)!;
          const lose = s.running >= 2 ? Math.floor(s.running / 3) || 1 : 0;
          s.lost = lose;
          s.running -= lose;
          if (lose) log(t, `${nodeLabel(n)} loses ${lose} of ${s.running + lose} units in the failed zone.`, 'warn', n.id);
        }
      if (f.start + f.duration === t)
        for (const n of d.nodes) {
          const s = st.get(n.id)!;
          if (s.lost) {
            s.running += s.lost;
            s.lost = 0;
          }
        }
    }

    const load = new Map<string, number>(d.nodes.map((n) => [n.id, 0]));
    const nodes: Record<string, MinuteNode> = {};
    let costPerHour = 0;
    for (const id of order) {
      const n = byId.get(id)!;
      const b = blockOf(n.type);
      const opt = optionOf(n.type, n.option);
      const s = st.get(id)!;
      // capacity that finished launching is now serving
      const ready = s.pending.filter((p) => p.at <= t);
      if (ready.length) {
        s.running += ready.reduce((a, p) => a + p.n, 0);
        s.pending = s.pending.filter((p) => p.at > t);
      }
      let l = load.get(id) ?? 0;
      if (b.role === 'source') l = offered * (n.units || 1);
      const units = opt.serverless ? Math.max(1, n.units || 1) : s.running;
      let cap = b.role === 'source' || b.role === 'passive' ? Infinity : units * opt.perUnit;
      let slow = 1;
      let down = false;
      const zoneNow = has('zone');
      const zoneStart = cfg.faults.some((f) => f.type === 'zone' && f.start === t);
      if (zoneNow && !opt.serverless && b.multiAz === 'standby') {
        if (!n.multiAz) down = true;
        else if (zoneStart) down = true; // failover to the standby takes about a minute
      }
      if (zoneNow && !opt.serverless && b.role !== 'source' && b.role !== 'passive' && b.role !== 'async' && b.role !== 'gate' && b.multiAz !== 'standby' && s.running === 0) down = true;
      if (has('dep-down', id)) down = true;
      if (has('slow-db', id)) {
        slow = 8;
        cap /= 4;
      }
      if (has('hot-key', id)) {
        const partition = n.type === 'nosql' ? 3000 : opt.perUnit;
        cap = Math.min(cap, partition / 0.3);
      }
      // Little's law: a server holds a worker for the whole request, so if the requests it waits on
      // take longer, the same servers finish fewer requests per second.
      if ((n.type === 'compute' || n.type === 'worker') && s.lastPath > s.refPath * 1.1 + 5 && cap !== Infinity) {
        const f = (opt.latency + s.refPath) / (opt.latency + s.lastPath);
        cap *= f;
        if (f < 0.7 && t > 0 && (lastLaunchLog.get(`slow-${id}`) ?? -10) < t - 4) {
          log(t, `${nodeLabel(n)} is waiting on slow calls: each request now waits ${Math.round(s.lastPath)} ms on downstream calls instead of ${Math.round(s.refPath)} ms, so the same servers handle only ${Math.round(f * 100)}% as many requests (Little's law).`, 'warn', id);
          lastLaunchLog.set(`slow-${id}`, t);
        }
      }
      if (down) cap = 0;
      // cache hit rate, warming after a flush
      let hit: number | undefined;
      if (b.role === 'cache') {
        const target = n.hit ?? b.hit ?? 0.8;
        if (cfg.faults.some((f) => f.type === 'cache-flush' && f.node === id && f.start === t)) s.flushedAt = t;
        hit = s.flushedAt === null ? target : target * (1 - Math.exp(-(t - s.flushedAt + 0.5) / 3));
        if (s.flushedAt !== null && hit > target * 0.97) {
          log(t, `${nodeLabel(n)} is warm again (${Math.round(hit * 100)}% hits).`, 'ok', id);
          s.flushedAt = null;
        }
      }
      const fromAsync = (inc.get(id) ?? []).some((e) => edgeAsync(d, e));
      let served: number;
      let dropped = 0;
      if (b.role === 'source' || b.role === 'passive') served = l;
      else if (b.role === 'async') served = l;
      else if (fromAsync) {
        const avail = l + s.backlog;
        served = Math.min(avail, cap);
        s.backlog = Math.max(0, avail - served);
      } else if (b.role === 'gate') {
        const avail = l + s.line / 60;
        served = Math.min(avail, cap);
        s.line = Math.max(0, (avail - served) * 60);
      } else {
        served = Math.min(l, cap);
        dropped = l - served;
      }
      const util = cap === Infinity ? 0 : cap === 0 ? (l > 0 ? 1 : 0) : Math.min(2, l / cap);
      // forward to the next blocks
      const outs = out.get(id) ?? [];
      const forward = b.role === 'cache' ? served * (1 - (hit ?? 0)) : served;
      if (b.role === 'async' && !b.fanout && outs.length > 1) {
        const total = outs.reduce((a, e) => a + e.share, 0) || 1;
        for (const e of outs) load.set(e.to, (load.get(e.to) ?? 0) + forward * (e.share / total));
      } else for (const e of outs) load.set(e.to, (load.get(e.to) ?? 0) + forward * e.share);
      // latency, cold starts
      let lat = b.role === 'source' || b.role === 'passive' ? 0 : opt.latency * slowdown(Math.min(util, 1)) * slow;
      let p99 = lat * tailFactor(Math.min(util, 1));
      if (down) {
        // callers wait for their timeout, then fail
        lat = TIMEOUT_MS;
        p99 = TIMEOUT_MS;
      }
      if (opt.serverless && (n.type === 'compute' || n.type === 'worker') && opt.id.startsWith('lambda') && l > s.lastLoad * 1.05 && l > 0) {
        const cold = Math.min(1, (l - s.lastLoad) / l);
        lat += cold * 600;
        p99 = Math.max(p99, lat + 600);
        if (cold > 0.3 && t > 0) log(t, `${nodeLabel(n)}: ${Math.round(cold * 100)}% of requests land on new execution environments (cold starts, about +600 ms).`, 'warn', id);
      }
      s.lastLoad = l;
      // autoscaling with launch delay
      let pendingN = s.pending.reduce((a, p) => a + p.n, 0);
      if (n.autoscale && !opt.serverless && b.role !== 'source') {
        const max = n.maxUnits ?? Math.max(50, (n.units || 1) * 4);
        const desired = Math.min(max, Math.max(n.units || 1, Math.ceil(l / (opt.perUnit * 0.7))));
        if (desired > s.running + pendingN) {
          const add = desired - s.running - pendingN;
          const at = t + launchDelay(opt.id);
          s.pending.push({ at, n: add });
          pendingN += add;
          if ((lastLaunchLog.get(id) ?? -10) < t - 2) log(t, `Autoscaler starts ${add} more ${nodeLabel(n)} unit${add > 1 ? 's' : ''} (now ${s.running}); ready at minute ${at}.`, 'info', id);
          lastLaunchLog.set(id, t);
        } else if (desired < s.running && pendingN === 0) {
          s.below++;
          if (s.below >= 5) {
            s.running = Math.max(desired, s.running - Math.max(1, Math.ceil(s.running * 0.1)));
            s.below = 0;
          }
        } else s.below = 0;
      }
      if (s.backlog > 0 && !backlogSeen.has(id) && s.backlog > Math.max(10, l * 0.05)) {
        backlogSeen.add(id);
        log(t, `${nodeLabel(n)} falls behind: work is piling up in its queue.`, 'warn', id);
      } else if (backlogSeen.has(id) && s.backlog < 1) {
        backlogSeen.delete(id);
        log(t, `${nodeLabel(n)} has caught up: the queue is empty again.`, 'ok', id);
      }
      const standby = b.multiAz === 'standby' && n.multiAz ? 2 : 1;
      if (b.role !== 'source') costPerHour += opt.fixed / 730 + (units * opt.unitCost * standby) / 730 + ((served * 3600) / 1e6) * opt.perMillion;
      const status: NodeResult['status'] = b.role === 'source' || b.role === 'passive' ? 'ok' : down ? 'over' : l === 0 ? 'idle' : dropped > l * 0.01 ? 'over' : util >= 0.8 || s.backlog > l * 0.05 ? 'warn' : 'ok';
      nodes[id] = { load: l, served, capacity: cap, units, pending: pendingN, util, dropped, backlog: s.backlog, latency: lat, p99, hit, down, status };
    }

    // user-facing error rate and latency along synchronous paths
    const memo = new Map<string, [number, number, number, number]>();
    const stack = new Set<string>();
    const walk = (id: string): [number, number, number, number] => {
      const m = memo.get(id);
      if (m) return m;
      if (stack.has(id)) return [0, 0, 0, 0];
      stack.add(id);
      const n = byId.get(id)!;
      const b = blockOf(n.type);
      const r = nodes[id];
      const keep = b.role === 'cache' ? 1 - (r.hit ?? 0) : 1;
      let lat = r.latency;
      let p99 = r.p99;
      let childLat = 0;
      let wait = b.role === 'gate' && r.capacity > 0 ? st.get(id)!.line / Math.max(1, r.capacity) : 0;
      const dropFrac = r.load > 0 ? r.dropped / r.load : 0;
      let childFail = 0;
      let childP99 = 0;
      for (const e of out.get(id) ?? []) {
        if (edgeAsync(d, e) || b.role === 'async') continue;
        const [cl, cf, cw, cp] = walk(e.to);
        lat += keep * Math.min(e.share, 2) * cl;
        childLat += keep * Math.min(e.share, 2) * cl;
        childP99 = Math.max(childP99, keep > 0.05 ? cp : 0);
        childFail += keep * Math.min(1, e.share) * cf;
        wait = Math.max(wait, cw);
      }
      p99 = Math.min(TIMEOUT_MS * 3, p99 + childP99);
      lat = Math.min(TIMEOUT_MS * 3, lat);
      st.get(id)!.lastPath = Math.min(TIMEOUT_MS * 3, childLat);
      if (t === 0) st.get(id)!.refPath = st.get(id)!.lastPath;
      const fail = Math.min(1, dropFrac + (1 - dropFrac) * Math.min(1, childFail));
      stack.delete(id);
      const v: [number, number, number, number] = [lat, fail, wait, p99];
      memo.set(id, v);
      return v;
    };
    let w = 0;
    let p50 = 0;
    let p99 = 0;
    let err = 0;
    let wait = 0;
    const sources = d.nodes.filter((x) => blockOf(x.type).role === 'source');
    const totalW = sources.reduce((a, n) => a + (nodes[n.id].load || 0), 0);
    for (const n of sources) {
      const [l, f, wt, p] = walk(n.id);
      const weight = nodes[n.id].load || 0;
      w += weight;
      p50 += l * weight;
      err += f * weight;
      wait += wt * weight;
      // internal sources with a tiny share of traffic (nightly jobs) do not define what users feel
      if (weight >= totalW * 0.01) p99 = Math.max(p99, p);
    }
    if (w > 0) {
      p50 /= w;
      err /= w;
      wait /= w;
    }
    const failed = offered * err;
    prevFailed = failed;
    if (t === 0) refP99 = p99;
    const bad = err > 0.01 || p99 > Math.max(2000, refP99 * 2);
    if (bad && !wasBad) log(t, `Users notice: ${(err * 100).toFixed(1)}% of requests fail, p99 ${Math.round(p99)} ms.`, 'err');
    if (!bad && wasBad) log(t, `Recovered: errors ${(err * 100).toFixed(1)}%, p99 ${Math.round(p99)} ms.`, 'ok');
    wasBad = bad;
    minutes.push({ t, offered, retries, served: offered - failed, errorRate: err, p50, p99, wait, costPerHour, nodes });
  }
  const badList = minutes.filter((m) => m.errorRate > 0.01 || m.p99 > Math.max(2000, refP99 * 2));
  const last = badList[badList.length - 1];
  return {
    minutes,
    events: events.sort((a, b) => a.t - b.t),
    summary: {
      badMinutes: badList.length,
      worstError: Math.max(0, ...minutes.map((m) => m.errorRate)),
      worstP99: Math.max(0, ...minutes.map((m) => m.p99)),
      maxBacklog: Math.max(0, ...minutes.flatMap((m) => Object.values(m.nodes).map((x) => x.backlog))),
      cost: minutes.reduce((a, m) => a + m.costPerHour / 60, 0),
      firstBad: badList[0]?.t ?? null,
      recoveredAt: last ? (last.t + 1 < cfg.minutes ? last.t + 1 : null) : null,
    },
  };
}

/** A SimResult-shaped view of one minute, so the existing diagram code can draw it. */
export function minuteAsSim(d: Design, m: Minute): SimResult {
  const nodes: Record<string, NodeResult> = {};
  for (const n of d.nodes) {
    const x = m.nodes[n.id];
    if (!x) continue;
    nodes[n.id] = { id: n.id, load: x.load, capacity: x.capacity, units: x.units, util: Math.min(x.util, 1.5), served: x.served, dropped: x.dropped, backlog: x.backlog, waiting: 0, latency: x.latency, cost: 0, status: x.status };
  }
  return { peakRps: m.offered, avgRps: m.offered, nodes, userLatency: m.p50, errorRate: m.errorRate, queueWait: m.wait, syncPath: [], monthlyCost: m.costPerHour * 730, advice: [], order: [] };
}

/** Ready-made scenarios that tell a story. */
export function presets(d: Design): { name: string; cfg: Omit<RunConfig, 'minutes'> }[] {
  const first = (types: string[]) => d.nodes.find((n) => types.includes(n.type))?.id;
  const db = first(['sqldb']) ?? first(['nosql']);
  const cache = first(['cache']);
  const dep = first(['external', 'ml']) ?? first(['sqldb', 'nosql']);
  const hot = first(['nosql']) ?? first(['cache']) ?? first(['sqldb']);
  const list: { name: string; cfg: Omit<RunConfig, 'minutes'> }[] = [{ name: '🌩️ Zone outage at minute 5', cfg: { shape: 'steady', retry: 'backoff', faults: [{ id: 'p1', type: 'zone', start: 5, duration: 15 }] } }];
  list.push({ name: '📈 Flash sale ×' + Math.max(3, d.traffic.spike) + ' at minute 10', cfg: { shape: 'spike', retry: 'backoff', faults: [] } });
  if (db) list.push({ name: '🐢 Slow database + retry storm', cfg: { shape: 'steady', retry: 'none', faults: [{ id: 'p2', type: 'slow-db', node: db, start: 5, duration: 8 }, { id: 'p3', type: 'retry-storm', start: 5, duration: 12 }] } });
  if (cache) list.push({ name: '🧹 Cache flush at minute 5', cfg: { shape: 'steady', retry: 'backoff', faults: [{ id: 'p4', type: 'cache-flush', node: cache, start: 5, duration: 1 }] } });
  if (hot) list.push({ name: '🔥 Hot key during a spike', cfg: { shape: 'spike', retry: 'backoff', faults: [{ id: 'p5', type: 'hot-key', node: hot, start: 10, duration: 10 }] } });
  if (dep) list.push({ name: '⛔ Dependency outage, retries without backoff', cfg: { shape: 'steady', retry: 'immediate', faults: [{ id: 'p6', type: 'dep-down', node: dep, start: 5, duration: 6 }] } });
  return list;
}
