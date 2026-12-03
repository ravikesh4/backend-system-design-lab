import { Tracer } from './tracer';
import type { Action, Ctx, EdgeDef, Input, Lab, NodeDef, Snapshot, Tone, Trace } from './types';

/** Shared clock. `offset` lets the user jump ahead in time to watch TTLs expire. */
export const clock = {
  offset: 0,
  now: (): number => Date.now() + clock.offset,
};

export interface LogEvent {
  id: number;
  at: number;
  text: string;
  tone: Tone;
}

let eventSeq = 0;
let traceSeq = 0;

function resolve<T, W>(v: T[] | ((w: W, s: Input) => T[]) | undefined, w: W, s: Input): T[] {
  if (!v) return [];
  return typeof v === 'function' ? v(w, s) : v;
}

/** Holds one lab's world, settings, run history and live event log. */
export class LabRuntime {
  world: any = null;
  settings: Input;
  traces: Trace[] = [];
  events: LogEvent[] = [];
  ready = false;
  error: string | null = null;
  ctx: Ctx;

  constructor(public lab: Lab) {
    this.settings = {};
    for (const f of lab.settings ?? []) this.settings[f.name] = f.default ?? f.options?.[0] ?? '';
    this.ctx = {
      now: clock.now,
      settings: this.settings,
      log: (text, tone = 'info') => {
        this.events.unshift({ id: ++eventSeq, at: clock.now(), text, tone });
        if (this.events.length > 80) this.events.length = 80;
      },
    };
  }

  private pending: Promise<void> | null = null;

  /** Initialises once, even if called again while starting (React StrictMode). */
  ensure(): Promise<void> {
    if (this.ready) return Promise.resolve();
    if (!this.pending) this.pending = this.init().finally(() => (this.pending = null));
    return this.pending;
  }

  async init() {
    this.ready = false;
    try {
      this.events.length = 0;
      this.traces = [];
      this.world = await this.lab.init(this.ctx);
      this.ready = true;
      this.error = null;
    } catch (e) {
      console.error(e);
      this.error = e instanceof Error ? e.message : String(e);
    }
  }

  snapshot(): Snapshot {
    const v = this.lab.view(this.world, this.ctx);
    const snap: Snapshot = {
      panels: v.panels,
      nodes: v.nodes ?? {},
      nodeDefs: resolve<NodeDef, any>(this.lab.nodes, this.world, this.settings),
      edgeDefs: resolve<EdgeDef, any>(this.lab.edges, this.world, this.settings),
    };
    return structuredClone(snap);
  }

  async run(action: Action<any>, input: Input): Promise<Trace> {
    const initial = this.snapshot();
    const start = clock.now();
    const t = new Tracer(() => this.snapshot(), start);
    try {
      await action.run(t, this.world, { ...this.settings, ...input }, this.ctx);
    } catch (e) {
      console.error(e);
      t.note(`Lab error: ${e instanceof Error ? e.message : String(e)}`, { tone: 'err', title: 'Lab error' });
    }
    if (t.steps.length === 0) t.note('Nothing to show for this action.', { title: 'Done' });
    const shown = (action.fields ?? [])
      .map((f) => input[f.name])
      .filter((v) => v !== undefined && v !== '')
      .map((v) => (v.length > 24 ? v.slice(0, 24) + '…' : v));
    const trace: Trace = {
      id: ++traceSeq,
      label: shown.length ? `${action.label} (${shown.join(', ')})` : action.label,
      steps: t.steps,
      initial,
      clock: start,
      total: t.elapsed,
    };
    this.traces.unshift(trace);
    if (this.traces.length > 15) this.traces.length = 15;
    return trace;
  }

  tick() {
    if (!this.ready || !this.lab.tick) return;
    try {
      this.lab.tick(this.world, this.ctx);
    } catch (e) {
      console.error(e);
    }
  }
}
