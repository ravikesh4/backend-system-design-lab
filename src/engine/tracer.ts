import type { Packet, Snapshot, Step, Tone } from './types';

export interface StepOpts {
  /** Longer explanation shown under the diagram. Defaults to the label. */
  caption?: string;
  /** SQL, command, headers or payload. Objects are pretty-printed as JSON. */
  detail?: unknown;
  tone?: Tone;
  /** Simulated time this step takes. */
  ms?: number;
  /** Short name in the timeline. Defaults to the label. */
  title?: string;
}

export type PacketSpec = [from: string, to: string, label: string, tone?: Tone, back?: string];

const fmt = (d: unknown): string | undefined =>
  d === undefined ? undefined : typeof d === 'string' ? d : JSON.stringify(d, null, 2);

/** Picks a colour from an HTTP status at the start of a label ("404 Not Found"). */
export function toneFor(label: string, fallback: Tone): Tone {
  const m = /^(\d{3})\b/.exec(label.trim());
  if (!m) return fallback;
  const code = Number(m[1]);
  if (code >= 500) return 'err';
  if (code >= 400) return 'warn';
  if (code >= 300) return 'info';
  return 'ok';
}

/**
 * Records what a lab does, one step at a time. Lab code runs its real logic
 * (SQL, cache, hashing...) and calls send/reply/work/note as it goes; every
 * call stores a snapshot of the lab state so the UI can replay it at any speed.
 *
 * Mutate state BEFORE calling the step that represents it: the snapshot is
 * taken when the step is recorded, and the UI shows it when the packet arrives.
 */
export class Tracer {
  steps: Step[] = [];
  elapsed = 0;

  constructor(
    private snap: () => Snapshot,
    private startClock: number,
  ) {}

  private push(s: Omit<Step, 't' | 'clock' | 'snap'>) {
    this.elapsed += s.ms;
    this.steps.push({ ...s, t: this.elapsed, clock: this.startClock + this.elapsed, snap: this.snap() });
  }

  /** A request-like message from one node to another. */
  send(from: string, to: string, label: string, o: StepOpts = {}) {
    const tone = o.tone ?? toneFor(label, 'req');
    this.push({
      packets: [{ from, to, label, tone }],
      at: [],
      title: o.title ?? label,
      caption: o.caption ?? label,
      detail: fmt(o.detail),
      tone,
      ms: o.ms ?? 5,
    });
  }

  /** A response-like message (default colour differs from send). */
  reply(from: string, to: string, label: string, o: StepOpts = {}) {
    this.send(from, to, label, { ...o, tone: o.tone ?? toneFor(label, 'res') });
  }

  /** A round trip: the packet goes to `to` and comes back with `back`. */
  call(from: string, to: string, label: string, back: string, o: StepOpts & { backTone?: Tone } = {}) {
    const tone = o.tone ?? toneFor(label, 'req');
    const packet: Packet = { from, to, label, tone, back, backTone: o.backTone ?? toneFor(back, 'res') };
    this.push({
      packets: [packet],
      at: [],
      title: o.title ?? `${label} → ${back}`,
      caption: o.caption ?? `${label} → ${back}`,
      detail: fmt(o.detail),
      tone,
      ms: o.ms ?? 10,
    });
  }

  /** Several messages moving at the same time (concurrency, fan-out). */
  many(packets: PacketSpec[], o: StepOpts & { at?: string[] } = {}) {
    const ps: Packet[] = packets.map(([from, to, label, tone, back]) => ({
      from,
      to,
      label,
      tone: tone ?? toneFor(label, 'req'),
      back,
      backTone: back ? toneFor(back, 'res') : undefined,
    }));
    this.push({
      packets: ps,
      at: o.at ?? [],
      title: o.title ?? `${ps.length} messages in parallel`,
      caption: o.caption ?? o.title ?? `${ps.length} messages in parallel`,
      detail: fmt(o.detail),
      tone: o.tone ?? ps[0]?.tone ?? 'req',
      ms: o.ms ?? 5,
    });
  }

  /** A node doing internal work (hashing, validating, computing). */
  work(at: string | string[], label: string, o: StepOpts = {}) {
    const tone = o.tone ?? 'info';
    this.push({
      packets: [],
      at: Array.isArray(at) ? at : [at],
      workLabel: label,
      title: o.title ?? label,
      caption: o.caption ?? label,
      detail: fmt(o.detail),
      tone,
      ms: o.ms ?? 1,
    });
  }

  /** A narration step with no movement. */
  note(caption: string, o: StepOpts = {}) {
    this.push({
      packets: [],
      at: [],
      title: o.title ?? caption.slice(0, 60),
      caption,
      detail: fmt(o.detail),
      tone: o.tone ?? 'info',
      ms: o.ms ?? 0,
    });
  }
}
