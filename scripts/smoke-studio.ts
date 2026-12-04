/**
 * Checks for the System Design Studio: every example, every journey and every
 * combination of guided-setup answers must simulate to finite numbers, and every
 * animated step must point at a block that exists.
 */
import { parseStep } from "../src/cloud/flow";
import type { Trace } from "../src/engine/types";
import { BLOCK, optionOf } from "../src/studio/blocks";
import { deployPlan } from "../src/studio/deploy";
import { simulate, type Design } from "../src/studio/sim";
import { TEMPLATES, templateDesign } from "../src/studio/templates";
import { presets, runTimeline } from "../src/studio/timeline";
import {
  autoJourney,
  deployJourney,
  journeyTrace,
  overviewTrace,
} from "../src/studio/trace";
import {
  designFromAnswers,
  QUESTIONS,
  type Answers,
} from "../src/studio/wizard";

export interface StudioReport {
  failures: string[];
  designs: number;
  traces: number;
  steps: number;
  guided: number;
  guidedWithErrors: string[];
}

const finite = (x: number) => Number.isFinite(x);

function checkDesign(d: Design, where: string, out: StudioReport) {
  const ids = new Set<string>();
  for (const n of d.nodes) {
    if (!/^[\w-]+$/.test(n.id))
      out.failures.push(`${where}: bad node id "${n.id}"`);
    if (ids.has(n.id))
      out.failures.push(`${where}: duplicate node id "${n.id}"`);
    ids.add(n.id);
    if (!BLOCK.has(n.type))
      out.failures.push(`${where}: unknown block type "${n.type}"`);
    else if (n.option && optionOf(n.type, n.option).id !== n.option)
      out.failures.push(`${where}: ${n.id} has unknown option "${n.option}"`);
    if (n.x < 0 || n.x > 100 || n.y < 0 || n.y > 100)
      out.failures.push(`${where}: ${n.id} is off the canvas (${n.x}, ${n.y})`);
  }
  for (const e of d.edges)
    if (!ids.has(e.from) || !ids.has(e.to))
      out.failures.push(
        `${where}: edge ${e.from}→${e.to} points at a missing block`,
      );
  const r = simulate(d);
  out.designs++;
  for (const [k, v] of Object.entries({
    peakRps: r.peakRps,
    userLatency: r.userLatency,
    errorRate: r.errorRate,
    monthlyCost: r.monthlyCost,
    queueWait: r.queueWait,
  }))
    if (!finite(v) || v < 0) out.failures.push(`${where}: ${k} = ${v}`);
  for (const n of Object.values(r.nodes))
    for (const [k, v] of Object.entries({
      load: n.load,
      util: n.util,
      latency: n.latency,
      cost: n.cost,
      dropped: n.dropped,
      backlog: n.backlog,
      waiting: n.waiting,
    }))
      if (!finite(v) || v < 0)
        out.failures.push(`${where}: ${n.id}.${k} = ${v}`);
  for (const a of r.advice) {
    if (/undefined|NaN/.test(a.text))
      out.failures.push(`${where}: advice text "${a.text}"`);
    if (a.fix) {
      try {
        simulate(a.fix.apply(d));
      } catch (e) {
        out.failures.push(`${where}: fix "${a.fix.label}" throws ${e}`);
      }
    }
  }
  for (const ph of deployPlan(d))
    for (const s of [...ph.steps, ph.code ?? ""])
      if (/undefined|NaN/.test(s))
        out.failures.push(`${where}: deploy step "${s}"`);
  return r;
}

function checkTrace(t: Trace, d: Design, where: string, out: StudioReport) {
  const ids = new Set(d.nodes.map((n) => n.id));
  out.traces++;
  if (!t.steps.length) out.failures.push(`${where}: no steps`);
  for (const s of t.steps) {
    out.steps++;
    for (const p of s.packets)
      if (!ids.has(p.from) || !ids.has(p.to))
        out.failures.push(
          `${where}: packet ${p.from}→${p.to} points at a missing block`,
        );
    for (const a of s.at)
      if (!ids.has(a))
        out.failures.push(`${where}: work at missing block ${a}`);
    if (/undefined|NaN/.test(`${s.title} ${s.caption}`))
      out.failures.push(`${where}: step text "${s.title} :: ${s.caption}"`);
  }
}

export function checkStudio(): StudioReport {
  const out: StudioReport = {
    failures: [],
    designs: 0,
    traces: 0,
    steps: 0,
    guided: 0,
    guidedWithErrors: [],
  };
  for (const t of TEMPLATES) {
    const d = templateDesign(t);
    const r = checkDesign(d, t.id, out);
    if (r.errorRate > 0.01)
      out.failures.push(
        `${t.id}: the example itself fails ${Math.round(r.errorRate * 100)}% of requests at its own traffic`,
      );
    // blocks are 160×58 on a 820×416 drawing area: closer than this and boxes or badges overlap
    t.nodes.forEach((a, i) =>
      t.nodes.slice(i + 1).forEach((b) => {
        if (Math.abs(a.x - b.x) < 20 && Math.abs(a.y - b.y) < 18)
          out.failures.push(
            `${t.id}: blocks ${a.id} and ${b.id} overlap on the canvas`,
          );
      }),
    );
    checkTrace(overviewTrace(d, r), d, `${t.id}/overview`, out);
    for (let k = 0; k < 5; k++)
      checkTrace(
        journeyTrace(d, r, "auto", autoJourney(d, r)),
        d,
        `${t.id}/follow-one-request`,
        out,
      );
    const dj = deployJourney(d);
    if (dj)
      checkTrace(journeyTrace(d, r, "deploy", dj), d, `${t.id}/deploy`, out);
    for (const j of t.journeys) {
      const tr = journeyTrace(d, r, j.name, j.steps);
      checkTrace(tr, d, `${t.id}/${j.name}`, out);
      // journeyTrace silently skips steps with unknown blocks; in an example none may be skipped
      const ids = new Set(d.nodes.map((n) => n.id));
      for (const line of j.steps) {
        const s = parseStep(line);
        for (const x of [s.from, ...s.to, ...(s.froms ?? [])])
          if (x && !ids.has(x))
            out.failures.push(
              `${t.id}/${j.name}: step uses missing block "${x}": ${line}`,
            );
      }
    }
    // over time: steady traffic must stay healthy; every preset must give finite numbers
    const steady = runTimeline(d, { minutes: 30, shape: 'steady', retry: 'backoff', faults: [] });
    if (steady.summary.badMinutes) out.failures.push(`${t.id}: ${steady.summary.badMinutes} bad minutes over time with no faults`);
    for (const p of presets(d)) {
      const tl = runTimeline(d, { minutes: 30, ...p.cfg });
      out.designs++;
      for (const m of tl.minutes) {
        for (const [k, v] of Object.entries({ offered: m.offered, errorRate: m.errorRate, p50: m.p50, p99: m.p99, cost: m.costPerHour }))
          if (!Number.isFinite(v) || v < 0) out.failures.push(`${t.id} over time "${p.name}" minute ${m.t}: ${k} = ${v}`);
        if (m.errorRate > 1) out.failures.push(`${t.id} over time "${p.name}": error rate above 100%`);
      }
      for (const e of tl.events) if (/undefined|NaN/.test(e.text)) out.failures.push(`${t.id} over time event: ${e.text}`);
    }
    // much more traffic must still give finite numbers
    for (const f of [10, 100])
      checkDesign(
        { ...d, traffic: { ...d.traffic, dau: d.traffic.dau * f } },
        `${t.id}×${f}`,
        out,
      );
  }
  // every combination of guided-setup answers
  const combos: Answers[] = [{}];
  for (const q of QUESTIONS) {
    const next: Answers[] = [];
    for (const a of combos)
      for (const o of q.options) next.push({ ...a, [q.id]: o.value });
    combos.splice(0, combos.length, ...next);
  }
  for (const a of combos) {
    const where = `guide ${Object.values(a).join("/")}`;
    const { design, why } = designFromAnswers(a);
    for (const w of why)
      if (/undefined|NaN/.test(w)) out.failures.push(`${where}: reason "${w}"`);
    const r = checkDesign(design, where, out);
    out.guided++;
    if (r.errorRate > 0.01)
      out.guidedWithErrors.push(
        `${where}: ${Math.round(r.errorRate * 100)}% fail`,
      );
  }
  return out;
}
