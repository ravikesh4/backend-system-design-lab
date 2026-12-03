import { parseStep, runSteps, type FlowWorld } from '../cloud/flow';
import { list, stats } from '../engine/panels';
import { Tracer, type PacketSpec } from '../engine/tracer';
import type { NodeState, Snapshot, Trace } from '../engine/types';
import { blockOf, optionOf } from './blocks';
import { edgeAsync, nodeLabel, type Design, type SimResult } from './sim';

let seq = 1000;

export const fmtN = (x: number) => (!Number.isFinite(x) ? '∞' : x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}k` : `${Math.round(x)}`);

export function snapshotOf(d: Design, r: SimResult | null, world?: FlowWorld): Snapshot {
  const nodes: Record<string, NodeState> = {};
  if (r)
    for (const n of d.nodes) {
      const res = r.nodes[n.id];
      const b = blockOf(n.type);
      if (!res || b.role === 'passive') continue;
      if (b.role === 'source') nodes[n.id] = { badge: `${fmtN(res.load)} req/s`, tone: 'req' };
      else
        nodes[n.id] = {
          badge: `${fmtN(res.load)}/s · ${Number.isFinite(res.capacity) ? Math.round(res.util * 100) + '%' : 'ok'}`,
          tone: res.status === 'over' ? 'err' : res.status === 'warn' ? 'warn' : res.status === 'idle' ? 'info' : 'ok',
        };
    }
  const panels = [
    ...(r
      ? [
          stats('📊 At peak', {
            'requests/s': fmtN(r.peakRps),
            'user latency': `${Math.round(r.userLatency)} ms`,
            'failed requests': `${(r.errorRate * 100).toFixed(1)}%`,
            'monthly cost (est.)': `$${fmtN(r.monthlyCost)}`,
          }, { 'failed requests': r.errorRate > 0.01 ? 'err' : 'ok' }),
        ]
      : []),
    ...(world?.panels ?? []).map((p) => list(p.title, p.items.map((it) => ({ key: it.key, text: it.text })))),
  ];
  return {
    panels,
    nodes,
    nodeDefs: d.nodes.map((n) => {
      const opt = optionOf(n.type, n.option);
      const b = blockOf(n.type);
      return { id: n.id, label: nodeLabel(n), kind: b.kind, x: n.x, y: n.y, sub: b.role === 'source' ? undefined : opt.name.replace(/\s*\(.*\)$/, '') };
    }),
    edgeDefs: d.edges.map((e) => ({
      from: e.from,
      to: e.to,
      dashed: edgeAsync(d, e),
      label: r ? `${fmtN((r.nodes[e.from]?.served ?? 0) * (blockOf(d.nodes.find((n) => n.id === e.from)?.type ?? 'users').role === 'cache' ? 1 - (d.nodes.find((n) => n.id === e.from)?.hit ?? 0.8) : 1) * e.share)}/s` : e.share !== 1 ? `×${e.share}` : undefined,
    })),
  };
}

/** Plays flow-language steps over the design. */
export function journeyTrace(d: Design, r: SimResult | null, name: string, lines: string[]): Trace {
  const world: FlowWorld = { panels: [] };
  const t = new Tracer(() => structuredClone(snapshotOf(d, r, world)), Date.now());
  const initial = structuredClone(snapshotOf(d, r, world));
  const ids = new Set(d.nodes.map((n) => n.id));
  const steps = lines.map(parseStep).filter((s) => [s.from, ...s.to, ...(s.froms ?? [])].every((x) => !x || ids.has(x)));
  runSteps(t, world, steps);
  if (!t.steps.length) t.note('Nothing to play: connect some blocks first.');
  return { id: ++seq, label: name, steps: t.steps, initial, clock: Date.now(), total: t.elapsed };
}

/** All traffic at once, with load on every connection. */
export function overviewTrace(d: Design, r: SimResult): Trace {
  const t = new Tracer(() => structuredClone(snapshotOf(d, r)), Date.now());
  const initial = structuredClone(snapshotOf(d, r));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const order = r.order;
  const levels = new Map<string, number>();
  for (const id of order) {
    const preds = d.edges.filter((e) => e.to === id).map((e) => levels.get(e.from) ?? 0);
    levels.set(id, preds.length ? Math.max(...preds) + 1 : 0);
  }
  const maxLevel = Math.max(0, ...levels.values());
  t.note(`Peak traffic: ${fmtN(r.peakRps)} requests per second enter the system (${fmtN(d.traffic.dau)} daily users × ${d.traffic.rpu} requests each, × ${d.traffic.peak} at the busiest hour${d.traffic.spike > 1 ? `, × ${d.traffic.spike} during the event` : ''}).`, { title: 'Peak traffic' });
  for (let lv = 0; lv <= maxLevel; lv++) {
    const es = d.edges.filter((e) => (levels.get(e.from) ?? 0) === lv && byId.has(e.to));
    if (!es.length) continue;
    const pk = es.map((e) => {
      const from = byId.get(e.from)!;
      const b = blockOf(from.type);
      const rate = (r.nodes[e.from]?.served ?? 0) * (b.role === 'cache' ? 1 - (from.hit ?? b.hit ?? 0.8) : 1) * e.share;
      return [e.from, e.to, `${fmtN(rate)}/s`, edgeAsync(d, e) ? 'event' : 'req'] as PacketSpec;
    });
    const hot = es.map((e) => r.nodes[e.to]).filter((x) => x && x.status === 'over');
    t.many(pk, {
      ms: 5,
      title: `Layer ${lv + 1}: ${es.map((e) => nodeLabel(byId.get(e.to)!)).join(', ')}`,
      tone: hot.length ? 'warn' : undefined,
      caption: es
        .map((e) => {
          const n = byId.get(e.to)!;
          const res = r.nodes[e.to];
          const b = blockOf(n.type);
          if (!res) return '';
          const cap = Number.isFinite(res.capacity) ? ` of ${fmtN(res.capacity)} capacity (${Math.round(res.util * 100)}%, ${res.units} unit${res.units === 1 ? '' : 's'})` : '';
          return `${nodeLabel(n)} receives ${fmtN(res.load)}/s${cap}${b.role === 'cache' ? `, answers ${Math.round((n.hit ?? b.hit ?? 0.8) * 100)}% from memory` : ''}${res.status === 'over' ? ' → OVERLOADED' : ''}${edgeAsync(d, d.edges.find((x) => x.to === e.to)!) ? ' (asynchronous)' : ''}.`;
        })
        .filter(Boolean)
        .join(' '),
    });
    for (const h of hot) t.work(h.id, `overloaded: ${fmtN(h.dropped)}/s fail`, { tone: 'err', caption: `${nodeLabel(byId.get(h.id)!)} needs about ${Math.ceil(h.load / (optionOf(byId.get(h.id)!.type, byId.get(h.id)!.option).perUnit * 0.7))} units to run at a healthy 70%.` });
  }
  t.note(`Result: users wait about ${Math.round(r.userLatency)} ms, ${(r.errorRate * 100).toFixed(1)}% of requests fail, estimated cost $${fmtN(r.monthlyCost)} per month.`, { title: 'Result', tone: r.errorRate > 0.01 ? 'err' : 'ok' });
  return { id: ++seq, label: 'Traffic overview', steps: t.steps, initial, clock: Date.now(), total: t.elapsed };
}

/** Follows one request through the design you built, explaining each block. */
export function autoJourney(d: Design, r: SimResult | null): string[] {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const start = d.nodes.find((n) => n.type === 'users');
  if (!start) return ['! Add a Users block and connect it to see a request travel.'];
  const lines: string[] = [];
  const path: string[] = [start.id];
  const asyncBranches: [string, string][] = [];
  let cur = start.id;
  for (let guard = 0; guard < 12; guard++) {
    const outs = d.edges.filter((e) => e.from === cur && byId.has(e.to)).sort((a, b) => b.share - a.share);
    for (const e of outs.filter((x) => edgeAsync(d, x))) asyncBranches.push([e.from, e.to]);
    const sync = outs.filter((x) => !edgeAsync(d, x));
    for (const e of sync.slice(1)) {
      const tb = blockOf(byId.get(e.to)!.type);
      if (tb.role === 'async') asyncBranches.push([e.from, e.to]);
    }
    const next = sync.find((x) => blockOf(byId.get(x.to)!.type).role !== 'async') ?? sync[0];
    if (!next || path.includes(next.to)) break;
    const n = byId.get(next.to)!;
    const b = blockOf(n.type);
    const res = r?.nodes[n.id];
    const at = res ? ` At peak it handles ${fmtN(res.load)}/s${Number.isFinite(res.capacity) ? ` (${Math.round(res.util * 100)}% of capacity)` : ''}.` : '';
    const ms = Math.round(res?.latency ?? optionOf(n.type, n.option).latency);
    if (b.role === 'cache') {
      const hit = n.hit ?? b.hit ?? 0.8;
      const isHit = Math.random() < hit;
      lines.push(`${cur}>${n.id} request [ms ${ms}] :: ${nodeLabel(n)}: ${b.guide.split('. ')[0]}. ${Math.round(hit * 100)}% of requests are hits; this one is a ${isHit ? 'HIT' : 'MISS'}.${at}`);
      path.push(n.id);
      if (isHit) {
        lines.push(`@${n.id} HIT · answer from cache [t:ok]`);
        break;
      }
      lines.push(`@${n.id} MISS · ask the next layer [t:warn]`);
    } else {
      lines.push(`${cur}>${n.id} ${b.role === 'async' ? 'enqueue' : 'request'} [ms ${ms}]${b.role === 'async' ? ' [t:event]' : ''} :: ${nodeLabel(n)}: ${b.guide.split('. ').slice(0, 2).join('. ')}.${at}`);
      path.push(n.id);
    }
    if (res?.status === 'over') lines.push(`@${n.id} over capacity: some requests fail here [t:err]`);
    cur = n.id;
  }
  for (let k = path.length - 1; k > 0; k--) lines.push(`${path[k]}>${path[k - 1]} response [ms 2]`);
  for (const [from, to] of asyncBranches.slice(0, 4)) {
    lines.push(`${from}>${to} message (no waiting) [t:event] :: Asynchronous: ${nodeLabel(byId.get(to)!)} takes the work, so the user already has the response.`);
    for (const e of d.edges.filter((x) => x.from === to).slice(0, 2)) lines.push(`${to}>${e.to} process later [t:event] :: ${nodeLabel(byId.get(e.to)!)}: ${blockOf(byId.get(e.to)!.type).guide.split('. ')[0]}.`);
  }
  return lines;
}

/** Requests per second travelling along an edge at peak. */
export function edgeRate(d: Design, r: SimResult, e: { from: string; share: number }): number {
  const from = d.nodes.find((n) => n.id === e.from);
  if (!from) return 0;
  const b = blockOf(from.type);
  return (r.nodes[e.from]?.served ?? 0) * (b.role === 'cache' ? 1 - (from.hit ?? b.hit ?? 0.8) : 1) * e.share;
}

/** How a new version reaches production, for designs with a CI/CD block. */
export function deployJourney(d: Design): string[] | null {
  const ci = d.nodes.find((n) => n.type === 'cicd');
  if (!ci) return null;
  const lines = [`@${ci.id} git push → run tests, build [ms 120000] :: Every change goes through the same pipeline: tests first, then build, then deploy. Nobody copies files to servers by hand.`];
  const storage = d.nodes.find((n) => n.type === 'storage');
  const cdn = d.nodes.find((n) => n.type === 'cdn' && optionOf(n.type, n.option).id === 'cloudfront');
  for (const n of d.nodes.filter((x) => x.type === 'compute' || x.type === 'worker').slice(0, 3)) {
    const opt = optionOf(n.type, n.option).id;
    if (opt === 'lambda' || opt === 'lambda-w')
      lines.push(`${ci.id}>${n.id} publish new version · alias shifts 10% of traffic [t:event] [ms 60000] :: Lambda traffic shifting (CodeDeploy): 10% of requests use the new version first.`, `@${n.id} no alarms for 10 min → 100% on the new version [t:ok]`);
    else
      lines.push(`${ci.id}>${n.id} push image to ECR · start new tasks [t:event] [ms 90000] :: Rolling deployment: new copies start next to the old ones.`, `@${n.id} health checks pass → old copies drained and stopped [t:ok] :: If health checks or alarms fail, the deployment stops and rolls back on its own.`);
  }
  if (storage && !d.nodes.some((x) => x.type === 'compute'))
    lines.push(`${ci.id}>${storage.id} aws s3 sync dist/ s3://site --delete [t:event] :: Upload the built files. Hashed names (app.3f9a.js) mean old and new files can live side by side.`);
  if (cdn) lines.push(`${ci.id}>${cdn.id} create-invalidation /index.html [t:event] :: Tell the CDN to fetch the new index.html; everything else has a new file name.`);
  lines.push('! The new version is live. Monitoring compares error rates and latency with the previous version.');
  return lines;
}
