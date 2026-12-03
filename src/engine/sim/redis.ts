import type { KvEntry } from '../types';

export type EvictionPolicy = 'lru' | 'lfu' | 'fifo';

interface Entry {
  v: string;
  exp: number | null;
  ttl0?: number;
  hits: number;
  last: number;
  created: number;
}

/**
 * A small in-memory Redis: strings with TTL, INCR, SET NX, EXPIRE, TTL,
 * lazy + active expiry and optional maxkeys eviction (LRU / LFU / FIFO).
 */
export class MiniRedis {
  data = new Map<string, Entry>();
  maxKeys = Infinity;
  policy: EvictionPolicy = 'lru';
  onExpire?: (key: string) => void;

  constructor(
    private now: () => number,
    opts: { maxKeys?: number; policy?: EvictionPolicy; onExpire?: (key: string) => void } = {},
  ) {
    if (opts.maxKeys) this.maxKeys = opts.maxKeys;
    if (opts.policy) this.policy = opts.policy;
    this.onExpire = opts.onExpire;
  }

  private live(k: string): Entry | undefined {
    const e = this.data.get(k);
    if (!e) return undefined;
    if (e.exp !== null && e.exp <= this.now()) {
      this.data.delete(k);
      this.onExpire?.(k);
      return undefined;
    }
    return e;
  }

  get size() {
    return [...this.data.values()].filter((e) => e.exp === null || e.exp > this.now()).length;
  }

  has(k: string) {
    return !!this.live(k);
  }

  /** GET: returns null on a miss. Counts as an access for LRU/LFU. */
  get(k: string): string | null {
    const e = this.live(k);
    if (!e) return null;
    e.hits++;
    e.last = this.now();
    return e.v;
  }

  /** SET key value [EX seconds] [NX]. Returns which key was evicted, if any. */
  set(k: string, v: string, ttlSec?: number, opts: { nx?: boolean } = {}): { ok: boolean; evicted?: string } {
    const cur = this.live(k);
    if (opts.nx && cur) return { ok: false };
    let evicted: string | undefined;
    if (!cur && this.size >= this.maxKeys) evicted = this.evict();
    const now = this.now();
    this.data.set(k, {
      v,
      exp: ttlSec ? now + ttlSec * 1000 : null,
      ttl0: ttlSec ? ttlSec * 1000 : undefined,
      hits: cur?.hits ?? 0,
      last: now,
      created: cur?.created ?? now,
    });
    return { ok: true, evicted };
  }

  /** Picks a victim using the eviction policy and removes it. */
  evict(): string | undefined {
    this.sweep();
    let victim: string | undefined;
    let best = Infinity;
    for (const [k, e] of this.data) {
      const score = this.policy === 'lru' ? e.last : this.policy === 'lfu' ? e.hits * 1e13 + e.last : e.created;
      if (score < best) {
        best = score;
        victim = k;
      }
    }
    if (victim) this.data.delete(victim);
    return victim;
  }

  del(...keys: string[]): number {
    let n = 0;
    for (const k of keys) if (this.live(k) && this.data.delete(k)) n++;
    return n;
  }

  incr(k: string, by = 1): number {
    const e = this.live(k);
    const n = (e ? Number(e.v) : 0) + by;
    if (e) {
      e.v = String(n);
      e.last = this.now();
    } else {
      const now = this.now();
      this.data.set(k, { v: String(n), exp: null, hits: 0, last: now, created: now });
    }
    return n;
  }

  expire(k: string, sec: number): boolean {
    const e = this.live(k);
    if (!e) return false;
    e.exp = this.now() + sec * 1000;
    e.ttl0 = sec * 1000;
    return true;
  }

  /** TTL: seconds left, -1 if no expiry, -2 if the key does not exist. */
  ttl(k: string): number {
    const e = this.live(k);
    if (!e) return -2;
    if (e.exp === null) return -1;
    return Math.max(0, Math.ceil((e.exp - this.now()) / 1000));
  }

  /** Active expiry: removes every key whose TTL has passed. */
  sweep(): string[] {
    const gone: string[] = [];
    for (const k of [...this.data.keys()]) if (!this.live(k)) gone.push(k);
    return gone;
  }

  flush() {
    this.data.clear();
  }

  keys(): string[] {
    return [...this.data.entries()].filter(([, e]) => e.exp === null || e.exp > this.now()).map(([k]) => k);
  }

  /** Entries for a kv panel. Does not change access stats. */
  entries(meta?: (key: string, e: { hits: number; last: number }) => string): KvEntry[] {
    const now = this.now();
    return [...this.data.entries()]
      .filter(([, e]) => e.exp === null || e.exp > now)
      .map(([key, e]) => ({
        key,
        value: e.v,
        expiresAt: e.exp,
        ttlTotal: e.ttl0,
        meta: meta ? meta(key, e) : e.hits ? `${e.hits} hit${e.hits === 1 ? '' : 's'}` : undefined,
      }));
  }
}
