import type { Tracer } from "./tracer";

/** Colour family of a packet, node badge or panel item. */
export type Tone =
  | "req"
  | "res"
  | "ok"
  | "err"
  | "warn"
  | "cache"
  | "db"
  | "event"
  | "info"
  | "secure";

/** A box on the diagram. x and y are percentages of the canvas (0..100). */
export interface NodeDef {
  id: string;
  label: string;
  kind: string;
  x: number;
  y: number;
  sub?: string;
  icon?: string;
}

export interface EdgeDef {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  tone?: Tone;
}

/** Live status of a node, shown as a badge under it. */
export interface NodeState {
  badge?: string;
  tone?: Tone;
  down?: boolean;
}

export type Cell = string | number | null | boolean | undefined;

export interface KvEntry {
  key: string;
  value: string;
  /** Absolute clock time (ms) when the key expires. */
  expiresAt?: number | null;
  /** Original TTL in ms, used to draw the countdown bar. */
  ttlTotal?: number;
  meta?: string;
  tone?: Tone;
}

export interface ListItem {
  key?: string;
  text: string;
  tone?: Tone;
  meta?: string;
}

export interface StatItem {
  label: string;
  value: string | number;
  tone?: Tone;
}

export interface BarItem {
  label: string;
  start: number;
  dur: number;
  tone?: Tone;
  meta?: string;
}

interface PanelBase {
  title: string;
  note?: string;
  wide?: boolean;
}

export type Panel =
  | (PanelBase & {
      kind: "table";
      columns: string[];
      rows: Cell[][];
      keys?: string[];
    })
  | (PanelBase & { kind: "kv"; entries: KvEntry[] })
  | (PanelBase & { kind: "list"; items: ListItem[] })
  | (PanelBase & { kind: "stats"; items: StatItem[] })
  | (PanelBase & { kind: "code"; text: string })
  | (PanelBase & { kind: "bars"; items: BarItem[] });

/** What a lab returns from view(): its state panels and node badges. */
export interface View {
  panels: Panel[];
  nodes?: Record<string, NodeState>;
}

/** A frozen copy of everything the UI shows at one moment. */
export interface Snapshot {
  panels: Panel[];
  nodes: Record<string, NodeState>;
  nodeDefs: NodeDef[];
  edgeDefs: EdgeDef[];
}

/** A message travelling between two nodes. `back` makes it a round trip. */
export interface Packet {
  from: string;
  to: string;
  label: string;
  tone: Tone;
  back?: string;
  backTone?: Tone;
}

export interface Step {
  packets: Packet[];
  /** Nodes doing internal work during this step. */
  at: string[];
  workLabel?: string;
  title: string;
  caption: string;
  detail?: string;
  tone: Tone;
  /** Simulated duration of this step in ms. */
  ms: number;
  /** Simulated elapsed time at the end of this step. */
  t: number;
  /** Clock value at the end of this step (for TTL countdowns in replays). */
  clock: number;
  snap: Snapshot;
}

export interface Trace {
  id: number;
  label: string;
  steps: Step[];
  initial: Snapshot;
  clock: number;
  total: number;
}

export interface Field {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "textarea";
  options?: string[];
  default?: string;
  placeholder?: string;
  /** Settings only: re-create the lab world when this setting changes. */
  reset?: boolean;
}

export type Input = Record<string, string>;

export interface Ctx {
  now: () => number;
  log: (text: string, tone?: Tone) => void;
  settings: Input;
}

export interface Action<W> {
  id: string;
  label: string;
  fields?: Field[];
  kind?: "primary" | "danger" | "ghost";
  hint?: string;
  run: (t: Tracer, w: W, input: Input, ctx: Ctx) => void | Promise<void>;
}

/** Long-form reading for a lab, shown under "How it works". */
export interface Explain {
  /** The idea in plain words. */
  what: string;
  /** How it works, step by step, in the same order as the animation. */
  how: string[];
  /** Where this shows up in real systems and tools. */
  real: string[];
  /** Common mistakes. */
  mistakes: string[];
  /** Key terms and their meaning. */
  terms: Record<string, string>;
  /** Role of specific diagram nodes in this lab (node id → text). */
  parts?: Record<string, string>;
  /** Interview questions about this topic, with model answers. */
  interview?: InterviewQA[];
}

/** One interview question with a model answer. */
export interface InterviewQA {
  q: string;
  /** Model answer, in the words you would say out loud. */
  a: string;
  /** Short points worth writing down or drawing. */
  points?: string[];
  /** basic: expected from everyone; deep: a senior follow-up. */
  level?: "basic" | "deep";
}

export interface Lab<W = any> {
  id: string;
  title: string;
  category: string;
  /** Topic names from the roadmap.sh backend roadmap that this lab demonstrates. */
  topics: string[];
  summary: string;
  learn: string[];
  tryThis?: string[];
  explain?: Explain;
  nodes: NodeDef[] | ((w: W, s: Input) => NodeDef[]);
  edges?: EdgeDef[] | ((w: W, s: Input) => EdgeDef[]);
  settings?: Field[];
  init: (ctx: Ctx) => W | Promise<W>;
  view: (w: W, ctx: Ctx) => View;
  actions: Action<W>[];
  /** Called twice a second while the lab is open (TTL expiry, background workers). */
  tick?: (w: W, ctx: Ctx) => void;
}

/** Identity helper that gives each lab's callbacks the type of its world. */
export function defineLab<W>(lab: Lab<W>): Lab<any> {
  return lab;
}
