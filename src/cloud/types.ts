import type { Lab } from '../engine/types';

/** g = great fit, a = works with caveats, r = poor fit. */
export type Fit = 'g' | 'a' | 'r';
export type Provider = 'aws' | 'azure' | 'gcp';
export type Status = 'ga' | 'preview' | 'maintenance' | 'sunset' | 'retired';

/**
 * Animated flow for a service.
 * nodes: "id=Label(kind)[sub]@x,y, …" ([sub] and @x,y optional).
 * scenarios: name → steps, see parseStep in flow.ts.
 */
export interface FlowSpec {
  nodes: string;
  scenarios: Record<string, string[]>;
  /** State operations applied when the lab starts, e.g. "[+Bucket: index.html]". */
  seed?: string[];
}

/** Compact authoring format. List fields are "|"-separated strings; alts are "Name: effect | Name: effect". */
export interface ServiceDef {
  id: string;
  name: string;
  provider?: Provider;
  cat: string;
  what: string;
  use?: string;
  avoid?: string;
  /** Fit at small / medium / large scale, e.g. "gga". */
  fit?: string;
  /** Operational effort: g = little, a = some, r = a lot. */
  ops?: Fit;
  /** Why the ratings are what they are. */
  why?: string;
  price?: string;
  alts?: string;
  az?: string;
  gcp?: string;
  aws?: string;
  status?: Status;
  /** Status details and what to use instead. */
  note?: string;
  flow?: FlowSpec;
  /** A hand-built lab with real logic, used instead of the generated flow lab. */
  deep?: Lab;
}

export interface CloudService {
  id: string;
  name: string;
  provider: Provider;
  cat: string;
  what: string;
  use: string[];
  avoid: string[];
  fit: [Fit, Fit, Fit] | null;
  ops: Fit | null;
  why: string;
  price: string;
  alts: { name: string; effect: string }[];
  az?: string;
  gcp?: string;
  aws?: string;
  status: Status;
  note?: string;
  lab: Lab;
  deep: boolean;
}
