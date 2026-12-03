import { blockOf, optionOf } from "./blocks";

export interface DNode {
  id: string;
  type: string;
  option?: string;
  label?: string;
  /** Position in percent of the canvas (same mapping as the lab diagrams). */
  x: number;
  y: number;
  units: number;
  autoscale?: boolean;
  maxUnits?: number;
  multiAz?: boolean;
  /** Cache/CDN hit rate 0..1. */
  hit?: number;
}

export interface DEdge {
  id: string;
  from: string;
  to: string;
  /** Calls per request reaching `from` (1 = every request, 0.3 = 30%, 2 = two calls). */
  share: number;
  /** async = the caller does not wait (set automatically after queues, topics and streams). */
  async?: boolean;
}

export interface Traffic {
  dau: number;
  /** Requests each user makes per day. */
  rpu: number;
  /** Busiest hour versus the daily average. */
  peak: number;
  /** Extra multiplier for an event (sale, Tatkal opening, live match). */
  spike: number;
}

export interface Design {
  name: string;
  nodes: DNode[];
  edges: DEdge[];
  traffic: Traffic;
}

export interface NodeResult {
  id: string;
  load: number;
  capacity: number;
  units: number;
  util: number;
  served: number;
  dropped: number;
  backlog: number;
  waiting: number;
  latency: number;
  cost: number;
  status: "idle" | "ok" | "warn" | "over";
}

export interface Fix {
  label: string;
  apply: (d: Design) => Design;
}

export interface Advice {
  level: "err" | "warn" | "tip";
  text: string;
  node?: string;
  fix?: Fix;
}

export interface SimResult {
  peakRps: number;
  avgRps: number;
  nodes: Record<string, NodeResult>;
  /** Average time a user request takes at peak (weighted by each source's traffic), not counting the waiting room. */
  userLatency: number;
  errorRate: number;
  /** Average seconds spent in a waiting room if the rush lasts RUSH_MINUTES. 0 if nobody waits. */
  queueWait: number;
  /** Nodes the user waits for (reached over synchronous edges from a source). */
  syncPath: string[];
  monthlyCost: number;
  advice: Advice[];
  order: string[];
}

export const peakRps = (t: Traffic) =>
  ((t.dau * t.rpu) / 86400) * t.peak * t.spike;

/** How long a rush is assumed to last when estimating time in a waiting room. */
export const RUSH_MINUTES = 10;

export const nodeLabel = (n: DNode) => n.label || blockOf(n.type).name;

const isAsyncSource = (n: DNode | undefined) =>
  !!n && blockOf(n.type).role === "async";

/** Effective async flag of an edge: anything leaving a queue/topic/stream is asynchronous. */
export const edgeAsync = (d: Design, e: DEdge) =>
  e.async ?? isAsyncSource(d.nodes.find((n) => n.id === e.from));

/** Latency multiplier: flat until 60% busy, then requests start to queue inside the service. */
function slowdown(u: number) {
  if (u < 0.6) return 1;
  if (u < 1) return 1 + 2 * ((u - 0.6) / 0.4) ** 2;
  return 5;
}

const upd = (d: Design, id: string, patch: Partial<DNode>): Design => ({
  ...d,
  nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
});

export function simulate(d: Design): SimResult {
  const peak = peakRps(d.traffic);
  const avgFactor = Math.max(1, d.traffic.peak * d.traffic.spike);
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const out = new Map<string, DEdge[]>();
  const inc = new Map<string, DEdge[]>();
  const valid = d.edges.filter(
    (e) => byId.has(e.from) && byId.has(e.to) && e.from !== e.to,
  );
  for (const e of valid) {
    out.set(e.from, [...(out.get(e.from) ?? []), e]);
    inc.set(e.to, [...(inc.get(e.to) ?? []), e]);
  }

  // Order: Kahn's algorithm; nodes on a loop are processed last with whatever load reached them.
  const indeg = new Map(d.nodes.map((n) => [n.id, 0]));
  for (const e of valid) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const queue = d.nodes
    .filter((n) => (indeg.get(n.id) ?? 0) === 0)
    .map((n) => n.id);
  const order: string[] = [];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
    for (const e of out.get(id) ?? []) {
      indeg.set(e.to, (indeg.get(e.to) ?? 1) - 1);
      if ((indeg.get(e.to) ?? 0) <= 0) queue.push(e.to);
    }
  }
  const inCycle = d.nodes.filter((n) => !seen.has(n.id)).map((n) => n.id);
  order.push(...inCycle);

  const load = new Map<string, number>(d.nodes.map((n) => [n.id, 0]));
  const res: Record<string, NodeResult> = {};
  for (const id of order) {
    const n = byId.get(id)!;
    const b = blockOf(n.type);
    const opt = optionOf(n.type, n.option);
    let l = load.get(id) ?? 0;
    if (b.role === "source") l = peak * (n.units || 1);
    let units = Math.max(1, n.units || 1);
    if (n.autoscale && !opt.serverless && b.role !== "source") {
      const need = Math.ceil(l / (opt.perUnit * 0.7));
      units = Math.min(
        Math.max(n.units || 1, need),
        n.maxUnits ?? Math.max(50, (n.units || 1) * 4),
      );
    }
    const capacity =
      b.role === "source" || b.role === "passive"
        ? Infinity
        : units * opt.perUnit;
    const util = capacity === Infinity ? 0 : l / capacity;
    let served = Math.min(l, capacity);
    let dropped = 0;
    let waiting = 0;
    let backlog = 0;
    if (b.role === "gate") waiting = Math.max(0, l - capacity);
    else if (b.role !== "source" && b.role !== "passive")
      dropped = Math.max(0, l - capacity);
    // A consumer fed by a queue/topic/stream builds a backlog instead of failing users.
    const fromAsync = (inc.get(id) ?? []).some((e) => edgeAsync(d, e));
    if (fromAsync && dropped > 0) {
      backlog = dropped;
      dropped = 0;
    }
    if (b.role === "async") served = l;
    const outs = out.get(id) ?? [];
    const forward =
      b.role === "cache" ? served * (1 - (n.hit ?? b.hit ?? 0.8)) : served;
    if (b.role === "async" && !b.fanout && outs.length > 1) {
      // A queue shares its messages between consumers.
      const total = outs.reduce((s, e) => s + e.share, 0) || 1;
      for (const e of outs)
        load.set(e.to, (load.get(e.to) ?? 0) + forward * (e.share / total));
    } else
      for (const e of outs)
        load.set(e.to, (load.get(e.to) ?? 0) + forward * e.share);

    const avgLoad = l / avgFactor;
    const avgUnits =
      n.autoscale && !opt.serverless
        ? Math.max(n.units || 1, Math.ceil(avgLoad / (opt.perUnit * 0.7)))
        : units;
    const standby = b.multiAz === "standby" && n.multiAz ? 2 : 1;
    const cost =
      b.role === "source"
        ? 0
        : opt.fixed +
          avgUnits * opt.unitCost * standby +
          ((avgLoad * 2592000) / 1e6) * opt.perMillion;
    const status: NodeResult["status"] =
      b.role === "source" || b.role === "passive"
        ? "ok"
        : l === 0
          ? "idle"
          : util >= 1 && b.role !== "gate"
            ? "over"
            : util >= 0.8 && b.role !== "gate"
              ? "warn"
              : "ok";
    res[id] = {
      id,
      load: l,
      capacity,
      units,
      util,
      served,
      dropped,
      backlog,
      waiting,
      latency: opt.latency * slowdown(b.role === "gate" ? 0 : util),
      cost,
      status,
    };
  }

  // User latency, failures and waiting-room time, following synchronous edges.
  const memo = new Map<string, [number, number, number]>();
  const stack = new Set<string>();
  const walk = (id: string): [number, number, number] => {
    const m = memo.get(id);
    if (m) return m;
    if (stack.has(id)) return [0, 0, 0];
    stack.add(id);
    const n = byId.get(id)!;
    const b = blockOf(n.type);
    const r = res[id];
    const keep = b.role === "cache" ? 1 - (n.hit ?? b.hit ?? 0.8) : 1;
    let lat = r.latency;
    // If arrivals exceed the admit rate for the whole rush, the line grows steadily, so the
    // average person waits half of the final line divided by the admit rate.
    let wait =
      b.role === "gate" && r.waiting > 0
        ? ((r.waiting / Math.max(1, r.capacity)) * RUSH_MINUTES * 60) / 2
        : 0;
    const dropFrac = r.load > 0 ? r.dropped / r.load : 0;
    let childFail = 0;
    for (const e of out.get(id) ?? []) {
      if (edgeAsync(d, e) || b.role === "async") continue;
      const [cl, cf, cw] = walk(e.to);
      // Beyond two calls per request, calls are assumed to run in parallel or in batches.
      lat += keep * Math.min(e.share, 2) * cl;
      childFail += keep * Math.min(1, e.share) * cf;
      wait = Math.max(wait, cw);
    }
    const fail = Math.min(
      1,
      dropFrac + (1 - dropFrac) * Math.min(1, childFail),
    );
    stack.delete(id);
    const v: [number, number, number] = [lat, fail, wait];
    memo.set(id, v);
    return v;
  };
  const sources = d.nodes.filter((n) => blockOf(n.type).role === "source");
  // Weighted by each source's traffic, so a tiny internal source (a nightly scheduler) does not dominate.
  let wsum = 0;
  let userLatency = 0;
  let errorRate = 0;
  let queueWait = 0;
  for (const s of sources) {
    const [l, f, w] = walk(s.id);
    const weight = res[s.id]?.load || 0;
    wsum += weight;
    userLatency += l * weight;
    errorRate += f * weight;
    queueWait += w * weight;
  }
  if (wsum > 0) {
    userLatency /= wsum;
    errorRate /= wsum;
    queueWait /= wsum;
  }
  const sync = new Set<string>();
  const todo = sources.map((s) => s.id);
  while (todo.length) {
    const id = todo.pop()!;
    if (sync.has(id)) continue;
    sync.add(id);
    if (blockOf(byId.get(id)!.type).role === "async") continue;
    for (const e of out.get(id) ?? []) if (!edgeAsync(d, e)) todo.push(e.to);
  }
  const monthlyCost = Object.values(res).reduce((s, r) => s + r.cost, 0);
  const result: SimResult = {
    peakRps: peak,
    avgRps: peak / avgFactor,
    nodes: res,
    userLatency,
    errorRate,
    queueWait,
    syncPath: [...sync],
    monthlyCost,
    advice: [],
    order,
  };
  result.advice = advise(d, result, inc, inCycle);
  return result;
}

export const fmtWait = (s: number) =>
  s < 90
    ? `${Math.round(s)} s`
    : s < 5400
      ? `${Math.round(s / 60)} min`
      : `${(s / 3600).toFixed(1)} h`;

/** "Add units" fix, worded for what a unit means for this block. */
function unitsFix(type: string, id: string, need: number): Fix {
  if (type === "sqldb") {
    const u = Math.min(16, need);
    return { label: need > 16 ? "Use 16 instances (1 primary + 15 replicas, the maximum)" : `Use ${u} instances (${u - 1} read replicas)`, apply: (x) => upd(x, id, { units: u }) };
  }
  if (type === "external") return { label: `Ask the partner for ${need * 100} req/s`, apply: (x) => upd(x, id, { units: need }) };
  const u = Math.min(2000, need);
  return { label: `Use ${u} units`, apply: (x) => upd(x, id, { units: u }) };
}

function advise(
  d: Design,
  r: SimResult,
  inc: Map<string, DEdge[]>,
  inCycle: string[],
): Advice[] {
  const a: Advice[] = [];
  const types = new Set(d.nodes.map((n) => n.type));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const onSync = new Set(r.syncPath);
  const fmt = (x: number) =>
    x >= 1e6
      ? `${(x / 1e6).toFixed(1)}M`
      : x >= 1e3
        ? `${(x / 1e3).toFixed(1)}k`
        : `${Math.round(x)}`;
  const fromType = (id: string, type: string) =>
    (inc.get(id) ?? []).some((e) => byId.get(e.from)?.type === type);
  if (!d.nodes.length)
    return [
      {
        level: "tip",
        text: "Start by adding Users, then what users talk to first (DNS, CDN, load balancer or API gateway). Or open an example or the guided setup.",
      },
    ];
  if (!types.has("users"))
    a.push({
      level: "err",
      text: "There is no Users block, so no traffic enters the system. Add Users and connect them to your entry point.",
    });
  if (inCycle.length)
    a.push({
      level: "warn",
      text: `Connections form a loop (${inCycle.map((i) => nodeLabel(byId.get(i)!)).join(", ")}). Requests should flow one way; remove the connection that points back.`,
    });

  for (const n of d.nodes) {
    const b = blockOf(n.type);
    const res = r.nodes[n.id];
    const opt = optionOf(n.type, n.option);
    const name = nodeLabel(n);
    if (
      b.role !== "source" &&
      b.role !== "passive" &&
      !(inc.get(n.id) ?? []).length
    )
      a.push({
        level: "warn",
        text: `${name} is not connected to anything upstream, so it receives no traffic.`,
        node: n.id,
      });
    if (!res) continue;
    if (res.status === "over") {
      const need = Math.ceil(res.load / (opt.perUnit * 0.7));
      const canScale = !opt.serverless && b.role !== "gate";
      const hint =
        b.type === "sqldb"
          ? need > 16
            ? " More than 15 read replicas would be needed: put a cache in front, move hot data to a NoSQL table, or split the data across databases (sharding)."
            : " Add read replicas, a cache in front, or move hot keys to a NoSQL table."
          : b.type === "external"
            ? " You cannot scale a partner: queue the calls, retry with backoff, or route across several providers."
            : "";
      a.push({
        level: "err",
        node: n.id,
        text: `${name} is overloaded: ${fmt(res.load)} req/s against a capacity of ${fmt(res.capacity)}. About ${Math.round((res.dropped / Math.max(1, res.load)) * 100)}% of its requests fail or are throttled.${hint}`,
        fix: canScale
          ? n.autoscale
            ? {
                label: `Raise max to ${Math.min(2000, need)} units`,
                apply: (x) => upd(x, n.id, { maxUnits: Math.min(2000, need) }),
              }
            : b.autoscale !== undefined
              ? {
                  label: "Turn on autoscaling",
                  apply: (x) =>
                    upd(x, n.id, {
                      autoscale: true,
                      maxUnits: Math.max(need, 10),
                    }),
                }
              : unitsFix(b.type, n.id, need)
          : opt.serverless
            ? {
                label: `Raise quota to ${Math.ceil(res.load / opt.perUnit / 0.8)} units`,
                apply: (x) =>
                  upd(x, n.id, {
                    units: Math.ceil(res.load / opt.perUnit / 0.8),
                  }),
              }
            : undefined,
      });
    } else if (res.status === "warn")
      a.push({
        level: "warn",
        node: n.id,
        text: `${name} runs at ${Math.round(res.util * 100)}% of capacity at peak. Little headroom for a bigger spike.`,
      });
    if (res.backlog > 0)
      a.push({
        level: "warn",
        node: n.id,
        text: `${name} cannot keep up: ${fmt(res.backlog)} jobs/s pile up in the queue during the peak. Users are not blocked, but work is delayed. Add workers or enable autoscaling.`,
        fix: {
          label: "Autoscale workers",
          apply: (x) =>
            upd(x, n.id, {
              autoscale: true,
              maxUnits: Math.ceil(res.load / (opt.perUnit * 0.7)) + 2,
            }),
        },
      });
    if (res.waiting > 0)
      a.push({
        level: "tip",
        node: n.id,
        text: `${name} holds back ${fmt(res.waiting)} req/s at peak instead of overloading the back end. If the rush lasts ${RUSH_MINUTES} minutes, people wait about ${fmtWait(r.queueWait)} on average. Raise the admit rate only if everything behind it has spare capacity.`,
      });
    const spof =
      !opt.serverless &&
      (n.autoscale ? (n.units || 1) < 2 : res.units < 2) &&
      (b.type === "compute" ||
        b.type === "cache" ||
        b.type === "search" ||
        b.type === "worker");
    if (spof)
      a.push({
        level: "warn",
        node: n.id,
        text: `${name} runs a single unit: one failure takes it down. Run at least 2, in different Availability Zones.`,
        fix: { label: "Use 2 units", apply: (x) => upd(x, n.id, { units: 2 }) },
      });
    if (b.type === "sqldb" && !opt.serverless && !n.multiAz)
      a.push({
        level: "warn",
        node: n.id,
        text: `${name} has no Multi-AZ standby. If its Availability Zone fails, writes stop until it is restored.`,
        fix: {
          label: "Enable Multi-AZ",
          apply: (x) => upd(x, n.id, { multiAz: true }),
        },
      });
    if (b.type === "compute" && fromType(n.id, "users") && opt.id !== "lambda")
      a.push({
        level: "warn",
        node: n.id,
        text: `Users reach ${name} directly. Put a load balancer or API gateway in front so traffic is spread across servers and unhealthy ones are skipped.`,
      });
    if (
      (b.type === "sqldb" || b.type === "nosql" || b.type === "cache") &&
      fromType(n.id, "users")
    )
      a.push({
        level: "err",
        node: n.id,
        text: `Users connect straight to ${name}. Databases and caches must only be reachable from your own servers.`,
      });
    if (b.type === "storage" && fromType(n.id, "users"))
      a.push({
        level: "tip",
        node: n.id,
        text: `Users download from ${name} directly. A CDN in front makes it faster for distant users and cheaper (fewer requests and lower transfer prices).`,
      });
    if (b.type === "sqldb" && !fromType(n.id, "cache") && res.util > 0.5)
      a.push({
        level: "tip",
        node: n.id,
        text: `${name} serves every read itself. A cache in front could absorb most repeated reads.`,
      });
    if (b.type === "external" && onSync.has(n.id) && opt.latency >= 250)
      a.push({
        level: "tip",
        node: n.id,
        text: `${name} is called while the user waits (${opt.latency} ms or more, and it can fail). Use timeouts, retries with idempotency keys, and move non-urgent calls behind a queue.`,
      });
    const nodeBased = b.options.filter((x) => !x.serverless);
    if (
      opt.serverless &&
      opt.perMillion > 0 &&
      res.cost > 20000 &&
      nodeBased.length
    )
      a.push({
        level: "tip",
        node: n.id,
        text: `${name} costs about $${fmt(res.cost)} a month, mostly per-request charges. At this volume a node-based option (${nodeBased.map((x) => x.name).join(", ")}) is usually cheaper, but you size and run it yourself.`,
      });
    else if (opt.serverless && opt.perMillion > 0 && res.cost > 50000)
      a.push({
        level: "tip",
        node: n.id,
        text: `${name} costs about $${fmt(res.cost)} a month in per-request charges. At this scale companies often negotiate private pricing or run their own servers for this part.`,
      });
    if (b.type === "ml" && opt.latency >= 500 && onSync.has(n.id))
      a.push({
        level: "tip",
        node: n.id,
        text: `${name} adds about ${opt.latency} ms to the user’s request. Stream the answer, cache results or precompute where you can.`,
      });
  }
  if (d.nodes.length >= 3 && !types.has("monitor"))
    a.push({
      level: "tip",
      text: "Add Monitoring (CloudWatch): metrics, logs and alarms tell you when something breaks before users do.",
      fix: {
        label: "Add monitoring",
        apply: (x) => ({
          ...x,
          nodes: [
            ...x.nodes,
            {
              id: `monitor-${Date.now() % 100000}`,
              type: "monitor",
              x: 96,
              y: 96,
              units: 1,
            },
          ],
        }),
      },
    });
  if (r.userLatency > 1000)
    a.push({
      level: "warn",
      text: `User requests take about ${Math.round(r.userLatency)} ms at peak. Look for slow calls the user waits for (external APIs, AI models, overloaded parts).`,
    });
  if (r.errorRate > 0.01)
    a.push({
      level: "err",
      text: `About ${Math.round(r.errorRate * 100)}% of user requests fail at peak because something on their path is over capacity.`,
    });
  const rank = { err: 0, warn: 1, tip: 2 };
  return a.sort((x, y) => rank[x.level] - rank[y.level]);
}
