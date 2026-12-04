// Rate limiter library: rules from config, pluggable algorithms and storage, an injectable clock.

export interface Decision {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number; // 0 when allowed
}

/** Where limiter state lives: a Map here, Redis (with an atomic Lua script) in production. */
export interface Store<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
}
export class MemoryStore<T> implements Store<T> {
  private m = new Map<string, T>();
  get(key: string) {
    return this.m.get(key);
  }
  set(key: string, value: T) {
    this.m.set(key, value);
  }
}

/** Strategy: one limiting algorithm. */
export interface Algorithm {
  tryAcquire(key: string, now: number, cost: number): Decision;
}

export class TokenBucket implements Algorithm {
  constructor(
    private capacity: number,
    private perSecond: number,
    private store: Store<{ tokens: number; at: number }> = new MemoryStore(),
  ) {}
  tryAcquire(key: string, now: number, cost = 1): Decision {
    const s = this.store.get(key) ?? { tokens: this.capacity, at: now };
    const tokens = Math.min(this.capacity, s.tokens + (Math.max(0, now - s.at) * this.perSecond) / 1000);
    const allowed = tokens >= cost;
    const left = allowed ? tokens - cost : tokens;
    this.store.set(key, { tokens: left, at: Math.max(now, s.at) });
    const retryAfterMs = allowed ? 0 : Math.ceil(((cost - tokens) / this.perSecond) * 1000);
    return { allowed, remaining: Math.floor(left), retryAfterMs };
  }
}

export class FixedWindow implements Algorithm {
  constructor(
    private limit: number,
    private windowMs: number,
    private store: Store<{ window: number; count: number }> = new MemoryStore(),
  ) {}
  tryAcquire(key: string, now: number, cost = 1): Decision {
    const window = Math.floor(now / this.windowMs);
    const s = this.store.get(key);
    const count = s && s.window === window ? s.count : 0;
    const allowed = count + cost <= this.limit;
    const next = allowed ? count + cost : count;
    this.store.set(key, { window, count: next });
    return { allowed, remaining: this.limit - next, retryAfterMs: allowed ? 0 : (window + 1) * this.windowMs - now };
  }
}

export interface Rule {
  name: string;
  match: (req: Request) => boolean;
  key: (req: Request) => string;
  algorithm: Algorithm;
}
export interface Request {
  route: string;
  userId?: string;
  ip: string;
}
export interface Clock {
  now(): number;
}

export type RuleConfig = { name: string; route: string; per: 'user' | 'ip' } & ({ type: 'token-bucket'; capacity: number; perSecond: number } | { type: 'fixed-window'; limit: number; windowMs: number });

/** Factory: build rules from plain config, so limits change without code changes. */
export function rulesFromConfig(config: RuleConfig[]): Rule[] {
  return config.map((c) => ({
    name: c.name,
    match: (r) => c.route === '*' || r.route === c.route,
    key: (r) => `${c.name}:${c.per === 'user' ? (r.userId ?? r.ip) : r.ip}`,
    algorithm: c.type === 'token-bucket' ? new TokenBucket(c.capacity, c.perSecond) : new FixedWindow(c.limit, c.windowMs),
  }));
}

export class RateLimiter {
  constructor(
    private rules: Rule[],
    private clock: Clock = { now: () => Date.now() },
  ) {}

  /** Every matching rule must allow the request. The tightest one decides the headers. */
  check(req: Request, cost = 1): Decision & { rule?: string } {
    const now = this.clock.now();
    let result: Decision & { rule?: string } = { allowed: true, remaining: Infinity, retryAfterMs: 0 };
    for (const rule of this.rules) {
      if (!rule.match(req)) continue;
      const d = rule.algorithm.tryAcquire(rule.key(req), now, cost);
      if (!d.allowed) return { ...d, rule: rule.name };
      if (d.remaining < result.remaining) result = { ...d, rule: rule.name };
    }
    return result;
  }
}
