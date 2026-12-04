import type { InterviewQA } from '../engine/types';

export interface Exercise {
  id: string;
  title: string;
  icon: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  /** What to build, one paragraph per entry. */
  task: string[];
  starter: string;
  solution: string;
  /** Test code: calls test(name, fn) with eq, ok, near, throws, hash and rand. */
  tests: string;
  hints: string[];
  /** Shown once all tests pass: complexity and what interviewers look for. */
  notes: string[];
  labs: string[];
  followUps: InterviewQA[];
}

const js = String.raw;
const qa = (q: string, a: string): InterviewQA => ({ q, a });

export const EXERCISES: Exercise[] = [
  {
    id: 'lru-cache',
    title: 'LRU cache',
    icon: '🗂️',
    level: 'Beginner',
    summary: 'A fixed-size cache that throws out the least recently used key. Every cache library and many interview loops start here.',
    task: [
      'Build LRUCache(capacity). get(key) returns the value, or undefined if the key is missing, and marks the key as just used. put(key, value) inserts or updates a key and marks it as just used; if the cache then holds more than capacity keys, remove the least recently used one.',
      'Both operations must take O(1) time. One test runs 200,000 operations on a cache of 50,000 keys.',
    ],
    starter: js`class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    // TODO: choose a data structure
  }

  /** The value for key, or undefined. Marks key as recently used. */
  get(key) {
    // TODO
  }

  /** Insert or update key. Evicts the least recently used key when over capacity. */
  put(key, value) {
    // TODO
  }

  /** Number of keys stored. */
  get size() {
    // TODO
  }
}
`,
    solution: js`class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    // A JavaScript Map remembers insertion order, so the first key is the least recently used.
    this.map = new Map();
  }

  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key); // move to the end: most recently used
    this.map.set(key, value);
    return value;
  }

  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value);
  }

  get size() {
    return this.map.size;
  }
}
`,
    tests: js`test('returns undefined for a missing key', () => {
  const c = new LRUCache(2);
  c.put('a', 1);
  eq(c.get('x'), undefined);
  eq(c.get('a'), 1, 'a key that is there');
});
test('stores and reads values', () => {
  const c = new LRUCache(2);
  c.put('a', 1);
  c.put('b', 2);
  eq(c.get('a'), 1);
  eq(c.get('b'), 2);
  eq(c.size, 2, 'size');
});
test('evicts the least recently used key', () => {
  const c = new LRUCache(2);
  c.put('a', 1);
  c.put('b', 2);
  c.put('c', 3);
  eq(c.get('a'), undefined, 'a should be evicted');
  eq(c.get('b'), 2);
  eq(c.get('c'), 3);
  eq(c.size, 2, 'size');
});
test('get() makes a key recently used', () => {
  const c = new LRUCache(2);
  c.put('a', 1);
  c.put('b', 2);
  c.get('a');
  c.put('c', 3);
  eq(c.get('b'), undefined, 'b should be evicted, not a');
  eq(c.get('a'), 1);
});
test('put() on an existing key updates it without evicting', () => {
  const c = new LRUCache(2);
  c.put('a', 1);
  c.put('b', 2);
  c.put('a', 10);
  eq(c.size, 2, 'size');
  eq(c.get('a'), 10);
  c.put('c', 3);
  eq(c.get('b'), undefined, 'b was least recently used');
});
test('works with capacity 1', () => {
  const c = new LRUCache(1);
  c.put('a', 1);
  c.put('b', 2);
  eq(c.get('a'), undefined);
  eq(c.get('b'), 2);
});
test('matches a simple model over 5,000 random operations', () => {
  const r = rand(42);
  const c = new LRUCache(5);
  const model = [];
  for (let i = 0; i < 5000; i++) {
    const k = 'k' + Math.floor(r() * 9);
    const at = model.findIndex((e) => e[0] === k);
    if (r() < 0.5) {
      const want = at < 0 ? undefined : model[at][1];
      if (at >= 0) model.push(model.splice(at, 1)[0]);
      eq(c.get(k), want, 'get(' + k + ') at step ' + i);
    } else {
      if (at >= 0) model.splice(at, 1);
      model.push([k, i]);
      if (model.length > 5) model.shift();
      c.put(k, i);
    }
  }
});
test('is fast: 200,000 operations on 50,000 keys in under 1.5 s', () => {
  const c = new LRUCache(50000);
  const r = rand(7);
  const t0 = Date.now();
  for (let i = 0; i < 200000; i++) {
    const k = Math.floor(r() * 80000);
    if (i % 2) c.get(k);
    else c.put(k, i);
  }
  const ms = Date.now() - t0;
  eq(c.size, 50000, 'size after the run');
  ok(ms < 1500, 'took ' + ms + ' ms. Is get() or put() scanning a list?');
});
`,
    hints: [
      'You need two things: find a key fast (a hash map) and know which key was used least recently (an ordering).',
      'In JavaScript a Map keeps keys in insertion order. Deleting a key and setting it again moves it to the end.',
      'The classic language-neutral answer is a hash map from key to a node in a doubly linked list: move a node to the head on use, drop the tail on eviction.',
    ],
    notes: [
      'get and put are O(1); memory is O(capacity).',
      'Interviewers usually want the hash map plus doubly linked list version. Say that a JavaScript Map or Java LinkedHashMap gives the same thing built in.',
      'Real caches add a TTL per key, size limits in bytes rather than key counts, and locking or sharding for concurrent access.',
    ],
    labs: ['cache-eviction', 'cache-aside'],
    followUps: [
      qa('How would you make this LRU cache safe for many threads?', 'Simplest: one lock around get and put; get also writes (it moves the key) so a read-write lock does not help much. For high concurrency, shard the cache into N independent LRUs by hash(key) % N, each with its own lock. Libraries like Caffeine use a concurrent map plus buffered access records to avoid locking on every read.'),
      qa('When is LRU a bad eviction policy?', 'When a one-time scan (a batch job reading every key once) pushes out the hot keys. LFU, or hybrids like segmented LRU and TinyLFU, keep frequently used keys through scans. Redis offers allkeys-lru and allkeys-lfu for this reason.'),
      qa('How does Redis implement LRU?', 'Approximately. It does not keep a linked list; it samples a few keys (5 by default) and evicts the least recently used among the sample. That uses far less memory and is close to true LRU in practice.'),
    ],
  },
  {
    id: 'token-bucket',
    title: 'Token-bucket rate limiter',
    icon: '🪣',
    level: 'Beginner',
    summary: 'The algorithm behind most API rate limits: steady refill, bursts up to the bucket size.',
    task: [
      'Build TokenBucket({ capacity, refillPerSec }). The bucket starts full with capacity tokens. Tokens are added continuously at refillPerSec, but the bucket never holds more than capacity.',
      'allow(now, cost = 1) receives the current time in milliseconds. If at least cost tokens are available it takes them and returns true; otherwise it takes nothing and returns false. tokens(now) returns how many tokens are available at that time.',
      'The time is passed in instead of read from a clock, so tests can control it. If time goes backwards (clock skew), do not add tokens.',
    ],
    starter: js`class TokenBucket {
  constructor({ capacity, refillPerSec }) {
    this.capacity = capacity;
    this.refillPerSec = refillPerSec;
    // TODO
  }

  /** true (and take cost tokens) if enough tokens are available at time now (ms). */
  allow(now, cost = 1) {
    // TODO
  }

  /** Tokens available at time now. */
  tokens(now) {
    // TODO
  }
}
`,
    solution: js`class TokenBucket {
  constructor({ capacity, refillPerSec }) {
    this.capacity = capacity;
    this.refillPerSec = refillPerSec;
    this.level = capacity; // starts full
    this.last = null; // time of the last refill
  }

  refill(now) {
    if (this.last !== null && now > this.last) {
      const added = ((now - this.last) * this.refillPerSec) / 1000;
      this.level = Math.min(this.capacity, this.level + added);
    }
    if (this.last === null || now > this.last) this.last = now;
  }

  allow(now, cost = 1) {
    this.refill(now);
    if (this.level < cost) return false;
    this.level -= cost;
    return true;
  }

  tokens(now) {
    this.refill(now);
    return this.level;
  }
}
`,
    tests: js`test('starts full and allows a burst up to capacity', () => {
  const b = new TokenBucket({ capacity: 5, refillPerSec: 1 });
  for (let i = 0; i < 5; i++) eq(b.allow(0), true, 'request ' + (i + 1));
  eq(b.allow(0), false, 'request 6');
});
test('refills over time', () => {
  const b = new TokenBucket({ capacity: 5, refillPerSec: 2 });
  for (let i = 0; i < 5; i++) b.allow(0);
  eq(b.allow(499), false, 'after 499 ms only 0.998 tokens');
  eq(b.allow(501), true, 'after 501 ms there is 1 token');
  eq(b.allow(502), false);
});
test('never holds more than capacity', () => {
  const b = new TokenBucket({ capacity: 3, refillPerSec: 10 });
  b.allow(0);
  near(b.tokens(3600000), 3, 1e-9, 'after an hour idle');
  let n = 0;
  while (n < 100 && b.allow(3600000)) n++;
  eq(n, 3, 'burst after an hour');
});
test('supports requests that cost more than one token', () => {
  const b = new TokenBucket({ capacity: 5, refillPerSec: 1 });
  eq(b.allow(0, 3), true);
  eq(b.allow(0, 3), false, 'only 2 left');
  near(b.tokens(0), 2, 1e-9);
});
test('a rejected request takes no tokens', () => {
  const b = new TokenBucket({ capacity: 2, refillPerSec: 1 });
  b.allow(0, 2);
  for (let i = 0; i < 10; i++) b.allow(100);
  near(b.tokens(1000), 1, 1e-9, 'one token after one second');
});
test('time going backwards does not add tokens', () => {
  const b = new TokenBucket({ capacity: 5, refillPerSec: 1 });
  for (let i = 0; i < 5; i++) b.allow(10000);
  near(b.tokens(5000), 0, 1e-9, 'clock went back 5 s');
  near(b.tokens(11000), 1, 1e-9, 'one second after the last real time');
});
test('the long-run rate matches refillPerSec', () => {
  const b = new TokenBucket({ capacity: 1, refillPerSec: 10 });
  let n = 0;
  for (let t = 0; t <= 10000; t += 7) if (b.allow(t)) n++;
  ok(n >= 90 && n <= 102, 'allowed ' + n + ' in 10 s at 10/s (expected about 100, a little less because calls come every 7 ms)');
});
`,
    hints: [
      'You do not need a timer. Store the token count and the time you last updated it; on each call add (now - last) × rate first.',
      'Cap the count at capacity after adding.',
      'Only move last forward. If now is earlier than last, add nothing.',
    ],
    notes: [
      'O(1) time and memory per bucket. One bucket per user or API key.',
      'Token bucket allows bursts up to capacity and an average of refillPerSec. Leaky bucket smooths output to a constant rate instead.',
      'In a cluster, keep the bucket in Redis and update it atomically with a Lua script (or use a library like redis-cell), otherwise two servers can both spend the last token.',
    ],
    labs: ['rate-limiting'],
    followUps: [
      qa('How do you rate limit across 50 API servers?', 'Keep the counters in a shared store such as Redis, keyed by user or API key, and do the read-refill-take as one atomic Lua script. To avoid a network call per request, some systems give each server a local share of the limit and sync periodically, trading accuracy for latency.'),
      qa('Token bucket or sliding window?', 'Token bucket allows controlled bursts and is cheap (two numbers per key); it is what AWS API Gateway and Stripe describe. A sliding window gives a stricter "no more than N per minute" guarantee. Pick by what the product promises.'),
      qa('What should the API return when a client is limited?', 'HTTP 429 Too Many Requests with a Retry-After header, and ideally RateLimit headers showing the limit and what is left, so well-behaved clients can slow down instead of retrying blindly.'),
    ],
  },
  {
    id: 'backoff-jitter',
    title: 'Retries with exponential backoff and jitter',
    icon: '🔁',
    level: 'Beginner',
    summary: 'Retry the right errors, wait longer each time, and add randomness so clients do not retry in sync.',
    task: [
      'backoff(attempt, { baseMs, capMs }, random) returns the delay before retry number attempt (starting at 0), using full jitter: a random value between 0 and min(capMs, baseMs × 2^attempt). Use random() (it defaults to Math.random) so tests can control it.',
      'retry(fn, { retries, baseMs, capMs }, sleep, random) calls fn(attempt) until it succeeds and returns its result. It retries only errors with err.retryable === true, at most retries extra times, and waits await sleep(backoff(...)) between tries. When it gives up it throws the last error. fn and sleep may return promises.',
    ],
    starter: js`/** Delay in ms before retry number attempt (0, 1, 2, ...), with full jitter. */
function backoff(attempt, { baseMs, capMs }, random = Math.random) {
  // TODO
}

/** Call fn until it succeeds, retrying only retryable errors. */
async function retry(fn, { retries, baseMs, capMs }, sleep, random = Math.random) {
  // TODO
}
`,
    solution: js`function backoff(attempt, { baseMs, capMs }, random = Math.random) {
  return random() * Math.min(capMs, baseMs * 2 ** attempt);
}

async function retry(fn, { retries, baseMs, capMs }, sleep, random = Math.random) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      const retryable = err && err.retryable === true;
      if (!retryable || attempt >= retries) throw err;
      await sleep(backoff(attempt, { baseMs, capMs }, random));
    }
  }
}
`,
    tests: js`const opts = { baseMs: 100, capMs: 10000 };
const failing = (msg, retryable) => Object.assign(new Error(msg), { retryable });
test('the upper bound doubles with every attempt', () => {
  const top = () => 1;
  eq(backoff(0, opts, top), 100);
  eq(backoff(1, opts, top), 200);
  eq(backoff(3, opts, top), 800);
});
test('the delay is capped', () => {
  eq(backoff(20, opts, () => 1), 10000);
});
test('uses full jitter: a random share of the upper bound', () => {
  eq(backoff(2, opts, () => 0.5), 200);
  eq(backoff(2, opts, () => 0), 0);
});
test('retry returns the first success', async () => {
  const sleeps = [];
  let calls = 0;
  const out = await retry(async () => {
    calls++;
    if (calls < 3) throw failing('busy', true);
    return 'ok';
  }, { retries: 5, ...opts }, async (ms) => { sleeps.push(ms); }, () => 1);
  eq(out, 'ok');
  eq(calls, 3, 'calls');
  eq(sleeps, [100, 200], 'waits between tries');
});
test('does not retry errors that are not retryable', async () => {
  let calls = 0;
  let err;
  try {
    await retry(async () => { calls++; throw failing('bad request', false); }, { retries: 5, ...opts }, async () => {}, () => 1);
  } catch (e) {
    err = e;
  }
  ok(err, 'retry should throw');
  eq(err.message, 'bad request');
  eq(calls, 1, 'calls');
});
test('gives up after retries and throws the last error', async () => {
  let calls = 0;
  const sleeps = [];
  let err;
  try {
    await retry(async (attempt) => { calls++; throw failing('fail ' + attempt, true); }, { retries: 3, ...opts }, async (ms) => { sleeps.push(ms); }, () => 1);
  } catch (e) {
    err = e;
  }
  ok(err, 'retry should throw');
  eq(calls, 4, 'one try plus 3 retries');
  eq(err.message, 'fail 3', 'the last error');
  eq(sleeps, [100, 200, 400], 'delays');
});
test('works with a function that is not async', async () => {
  eq(await retry(() => 42, { retries: 1, ...opts }, async () => {}), 42);
});
`,
    hints: [
      'backoff is one line: random() times the smaller of capMs and baseMs * 2 ** attempt.',
      'In retry, loop with an attempt counter. Use try/catch around await fn(attempt).',
      'Rethrow at once when the error is not retryable or attempt has reached retries.',
    ],
    notes: [
      'Without jitter, all clients that failed together retry together and hit the service in waves. Full jitter spreads them out (AWS Architecture Blog, "Exponential Backoff And Jitter").',
      'Only retry errors that might succeed next time: timeouts, 429, 503. Never retry a 400. Retrying writes needs idempotency keys.',
      'Limit retries per request and per client (a retry budget), or retries multiply load during an outage: 3 layers retrying 3 times each is 27 calls.',
    ],
    labs: ['retries-backoff', 'idempotency', 'circuit-breaker'],
    followUps: [
      qa('Why is jitter so important?', 'Clients that fail at the same moment (a deploy, a brief outage) would otherwise retry at exactly the same times, creating synchronized spikes that keep the service down. Random delays spread the retries out so load recovers smoothly.'),
      qa('Which errors should be retried, and how do you make retries of writes safe?', 'Retry transient failures: timeouts, connection resets, 429 (respecting Retry-After) and 503. Do not retry validation errors or 4xx in general. For writes, send an idempotency key so the server can return the first result instead of doing the work twice.'),
      qa('What is a retry storm and how do you prevent one?', 'When a dependency slows down, every layer retries, multiplying traffic exactly when the dependency is weakest. Prevent it with backoff and jitter, retrying at only one layer, retry budgets (for example at most 10% extra traffic), timeouts and circuit breakers.'),
    ],
  },
  {
    id: 'sliding-window',
    title: 'Sliding-window rate limiter',
    icon: '🪟',
    level: 'Intermediate',
    summary: 'Count requests per key in a rolling window without storing every timestamp, and without the burst at window edges that fixed windows allow.',
    task: [
      'Build SlidingWindowLimiter({ limit, windowMs }) with allow(key, now). It uses the sliding window counter approach: keep a count for the current fixed window and the previous one, and estimate the requests in the last windowMs as previous × (share of the previous window still inside the rolling window) + current.',
      'Windows are aligned to multiples of windowMs (window number = floor(now / windowMs)). If the estimate is already at or above limit, return false and count nothing. Otherwise count the request and return true. Each key has its own counters.',
    ],
    starter: js`class SlidingWindowLimiter {
  constructor({ limit, windowMs }) {
    this.limit = limit;
    this.windowMs = windowMs;
    // TODO
  }

  /** true if this request from key fits in the limit at time now (ms). */
  allow(key, now) {
    // TODO
  }
}
`,
    solution: js`class SlidingWindowLimiter {
  constructor({ limit, windowMs }) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.keys = new Map(); // key -> { win, curr, prev }
  }

  allow(key, now) {
    const win = Math.floor(now / this.windowMs);
    let s = this.keys.get(key);
    if (!s) {
      s = { win, curr: 0, prev: 0 };
      this.keys.set(key, s);
    }
    if (win !== s.win) {
      s.prev = win === s.win + 1 ? s.curr : 0; // an older window no longer overlaps
      s.curr = 0;
      s.win = win;
    }
    const intoWindow = (now - win * this.windowMs) / this.windowMs;
    const estimate = s.prev * (1 - intoWindow) + s.curr;
    if (estimate >= this.limit) return false;
    s.curr++;
    return true;
  }
}
`,
    tests: js`const make = () => new SlidingWindowLimiter({ limit: 10, windowMs: 1000 });
const count = (l, key, now, tries) => {
  let n = 0;
  for (let i = 0; i < tries; i++) if (l.allow(key, now)) n++;
  return n;
};
test('allows up to the limit in one window', () => {
  const l = make();
  for (let i = 0; i < 10; i++) eq(l.allow('u', i), true, 'request ' + (i + 1));
  eq(l.allow('u', 10), false, 'request 11');
});
test('keys are counted separately', () => {
  const l = make();
  eq(count(l, 'a', 0, 20), 10, 'a');
  eq(count(l, 'b', 0, 20), 10, 'b');
});
test('no double burst at the window edge', () => {
  const l = make();
  eq(count(l, 'u', 999, 10), 10, 'at 999 ms');
  eq(count(l, 'u', 1000, 10), 0, 'at 1000 ms the previous window still counts fully');
});
test('the previous window counts by how much it overlaps', () => {
  const l = make();
  eq(count(l, 'u', 900, 10), 10);
  eq(count(l, 'u', 1500, 10), 5, 'half of the previous 10 still counts');
});
test('rejected requests are not counted', () => {
  const l = make();
  eq(count(l, 'u', 0, 15), 10);
  eq(count(l, 'u', 1500, 10), 5, 'if rejected ones counted, prev would be 15');
});
test('a gap longer than a window clears the history', () => {
  const l = make();
  count(l, 'u', 0, 10);
  eq(count(l, 'u', 2500, 20), 10);
});
test('limits a steady stream to about the limit per second', () => {
  const l = make();
  let n = 0;
  for (let t = 0; t < 60000; t += 10) if (l.allow('u', t)) n++;
  ok(n >= 560 && n <= 640, 'allowed ' + n + ' in 60 s (expected about 600)');
});
`,
    hints: [
      'Per key, store the current window number and two counters: this window and the previous one.',
      'When the window number changes, the old current becomes previous, but only if it is exactly one window older; otherwise previous is 0.',
      'Weight of the previous window = 1 - (time into the current window / windowMs).',
    ],
    notes: [
      'O(1) time and two counters per key, instead of one timestamp per request for a sliding log.',
      'It is an estimate that assumes requests in the previous window were spread evenly. Cloudflare reported it was very close to exact in their traffic.',
      'Fixed windows let a client send 2 × limit around a boundary (end of one window plus start of the next). The test "no double burst" shows the sliding counter does not.',
    ],
    labs: ['rate-limiting'],
    followUps: [
      qa('Compare fixed window, sliding log, sliding window counter and token bucket.', 'Fixed window: one counter, simple, allows bursts at edges. Sliding log: exact, stores every timestamp, memory heavy. Sliding window counter: two counters, a close estimate, no edge burst. Token bucket: allows bursts up to a size and a steady average rate. All are O(1) except the log.'),
      qa('How would you store these counters in Redis?', 'Use a key per user and window, for example rl:user:window, with INCR and an expiry of two windows. Read the previous and current keys, compute the estimate, and do it in a Lua script so the check and increment are atomic.'),
    ],
  },
  {
    id: 'circuit-breaker',
    title: 'Circuit breaker',
    icon: '🔌',
    level: 'Intermediate',
    summary: 'Stop calling a failing dependency, then test it carefully before trusting it again.',
    task: [
      'Build CircuitBreaker({ failureThreshold, resetMs }) with a state of closed, open or half-open. While closed, requests are allowed; failureThreshold failures in a row open the circuit (a success resets the count).',
      'While open, canRequest(now) returns false until resetMs have passed since it opened. Then the breaker moves to half-open and lets exactly one trial request through; other calls return false while that trial is in flight. A successful trial closes the circuit; a failed trial opens it again, starting a new resetMs wait.',
      'The state getter returns the state as of the last call. onSuccess(now) and onFailure(now) report the result of a request.',
    ],
    starter: js`class CircuitBreaker {
  constructor({ failureThreshold, resetMs }) {
    this.failureThreshold = failureThreshold;
    this.resetMs = resetMs;
    // TODO
  }

  /** 'closed', 'open' or 'half-open'. */
  get state() {
    // TODO
  }

  /** May we call the dependency at time now (ms)? */
  canRequest(now) {
    // TODO
  }

  onSuccess(now) {
    // TODO
  }

  onFailure(now) {
    // TODO
  }
}
`,
    solution: js`class CircuitBreaker {
  constructor({ failureThreshold, resetMs }) {
    this.failureThreshold = failureThreshold;
    this.resetMs = resetMs;
    this.current = 'closed';
    this.failures = 0;
    this.openedAt = 0;
    this.trialInFlight = false;
  }

  get state() {
    return this.current;
  }

  canRequest(now) {
    if (this.current === 'closed') return true;
    if (this.current === 'open') {
      if (now - this.openedAt < this.resetMs) return false;
      this.current = 'half-open';
      this.trialInFlight = false;
    }
    if (this.trialInFlight) return false;
    this.trialInFlight = true;
    return true;
  }

  onSuccess() {
    this.current = 'closed';
    this.failures = 0;
    this.trialInFlight = false;
  }

  onFailure(now) {
    if (this.current === 'half-open') {
      this.open(now);
      return;
    }
    this.failures++;
    if (this.failures >= this.failureThreshold) this.open(now);
  }

  open(now) {
    this.current = 'open';
    this.openedAt = now;
    this.failures = 0;
    this.trialInFlight = false;
  }
}
`,
    tests: js`const make = () => new CircuitBreaker({ failureThreshold: 3, resetMs: 5000 });
const openAt = (b, t) => { b.onFailure(t); b.onFailure(t); b.onFailure(t); };
test('starts closed and allows requests', () => {
  const b = make();
  eq(b.state, 'closed');
  eq(b.canRequest(0), true);
});
test('opens after N failures in a row', () => {
  const b = make();
  b.onFailure(0);
  b.onFailure(0);
  eq(b.state, 'closed', 'after 2 failures');
  b.onFailure(0);
  eq(b.state, 'open', 'after 3 failures');
  eq(b.canRequest(10), false);
});
test('a success resets the failure count', () => {
  const b = make();
  b.onFailure(0);
  b.onFailure(0);
  b.onSuccess(0);
  b.onFailure(0);
  b.onFailure(0);
  eq(b.state, 'closed');
});
test('after resetMs it lets exactly one trial request through', () => {
  const b = make();
  openAt(b, 1000);
  eq(b.canRequest(5999), false, 'before resetMs');
  eq(b.canRequest(6000), true, 'the trial');
  eq(b.state, 'half-open');
  eq(b.canRequest(6001), false, 'a second request during the trial');
});
test('a successful trial closes the circuit', () => {
  const b = make();
  openAt(b, 0);
  b.canRequest(5000);
  b.onSuccess(5100);
  eq(b.state, 'closed');
  eq(b.canRequest(5101), true);
  eq(b.canRequest(5102), true);
});
test('a failed trial opens it again for another resetMs', () => {
  const b = make();
  openAt(b, 1000);
  b.canRequest(6000);
  b.onFailure(6100);
  eq(b.state, 'open');
  eq(b.canRequest(11000), false, '4.9 s after the failed trial');
  eq(b.canRequest(11100), true, '5 s after the failed trial');
});
test('after closing, it takes N new failures to open again', () => {
  const b = make();
  openAt(b, 0);
  b.canRequest(5000);
  b.onSuccess(5000);
  b.onFailure(5001);
  b.onFailure(5002);
  eq(b.state, 'closed');
});
`,
    hints: [
      'Keep: the state, a count of consecutive failures, the time it opened, and whether a half-open trial is in flight.',
      'The move from open to half-open happens inside canRequest, when enough time has passed.',
      'In half-open, the first canRequest returns true and sets the trial flag; later calls return false.',
    ],
    notes: [
      'All operations are O(1). One breaker per dependency (or per host), not one per request.',
      'Real breakers (Resilience4j, Polly, Envoy outlier detection) usually open on a failure rate over a rolling window with a minimum number of calls, which works better than "N in a row" at high traffic.',
      'Pair it with timeouts (a slow call should count as a failure) and a fallback (cached data, a default, or a clear error).',
    ],
    labs: ['circuit-breaker', 'retries-backoff', 'backpressure'],
    followUps: [
      qa('What should happen when the circuit is open?', 'Fail fast and return a fallback: cached or stale data, a default value, a degraded response (hide recommendations), or a clear error. The point is to stop tying up threads and to give the dependency room to recover.'),
      qa('Why is half-open needed instead of just closing after the timeout?', 'If the dependency is still down, closing at once would send full traffic to it and fail again. Half-open sends one or a few trial requests and closes only if they succeed.'),
      qa('Circuit breaker vs retries: how do they work together?', 'Retries handle brief, random failures; the breaker handles sustained failure. Put the breaker around the retries so that when the dependency is down, calls stop immediately instead of each retrying several times.'),
    ],
  },
  {
    id: 'consistent-hashing',
    title: 'Consistent hashing ring',
    icon: '💍',
    level: 'Intermediate',
    summary: 'Spread keys across servers so adding or removing one moves only a small share of keys.',
    task: [
      'Build HashRing({ vnodes = 100 }) with addNode(name), removeNode(name) and getNode(key). Each node is placed on a ring of 32-bit numbers at vnodes points: virtual node i of node N sits at hash(N + "#" + i). A key belongs to the first point clockwise from hash(key) (the smallest point at or above it, wrapping to the lowest point). getNode returns null for an empty ring.',
      'A function hash(str) is provided: it returns an unsigned 32-bit integer. Lookups must be fast: one test does 200,000 of them on a ring with 10,000 points.',
    ],
    starter: js`// hash(str) is provided and returns an unsigned 32-bit integer.
class HashRing {
  constructor({ vnodes = 100 } = {}) {
    this.vnodes = vnodes;
    // TODO
  }

  addNode(name) {
    // TODO: add vnodes points at hash(name + '#' + i)
  }

  removeNode(name) {
    // TODO
  }

  /** The node that owns key, or null if the ring is empty. */
  getNode(key) {
    // TODO
  }
}
`,
    solution: js`class HashRing {
  constructor({ vnodes = 100 } = {}) {
    this.vnodes = vnodes;
    this.points = []; // sorted by position: { at, node }
  }

  addNode(name) {
    for (let i = 0; i < this.vnodes; i++) this.points.push({ at: hash(name + '#' + i), node: name });
    this.points.sort((a, b) => a.at - b.at);
  }

  removeNode(name) {
    this.points = this.points.filter((p) => p.node !== name);
  }

  getNode(key) {
    if (!this.points.length) return null;
    const h = hash(key);
    let lo = 0;
    let hi = this.points.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.points[mid].at < h) lo = mid + 1;
      else hi = mid;
    }
    return this.points[lo === this.points.length ? 0 : lo].node;
  }
}
`,
    tests: js`const keys = (n) => Array.from({ length: n }, (_, i) => 'user:' + i);
test('an empty ring returns null', () => {
  eq(new HashRing().getNode('x'), null);
});
test('one node owns every key', () => {
  const r = new HashRing();
  r.addNode('a');
  ok(keys(100).every((k) => r.getNode(k) === 'a'));
});
test('a key belongs to the first point clockwise from hash(key)', () => {
  const r = new HashRing({ vnodes: 10 });
  const names = ['a', 'b', 'c'];
  names.forEach((n) => r.addNode(n));
  const pts = [];
  for (const n of names) for (let i = 0; i < 10; i++) pts.push([hash(n + '#' + i), n]);
  pts.sort((x, y) => x[0] - y[0]);
  for (const k of keys(500)) {
    const h = hash(k);
    const want = (pts.find((p) => p[0] >= h) || pts[0])[1];
    eq(r.getNode(k), want, k);
  }
});
test('virtual nodes spread keys evenly', () => {
  const r = new HashRing({ vnodes: 200 });
  ['a', 'b', 'c', 'd'].forEach((n) => r.addNode(n));
  const counts = {};
  for (const k of keys(20000)) counts[r.getNode(k)] = (counts[r.getNode(k)] || 0) + 1;
  for (const n of ['a', 'b', 'c', 'd']) {
    const share = (counts[n] || 0) / 20000;
    ok(share > 0.18 && share < 0.32, 'node ' + n + ' has ' + (share * 100).toFixed(1) + '% of keys');
  }
});
test('removing a node moves only the keys it owned', () => {
  const r = new HashRing();
  ['a', 'b', 'c', 'd', 'e'].forEach((n) => r.addNode(n));
  const before = new Map(keys(5000).map((k) => [k, r.getNode(k)]));
  ok([...before.values()].includes('c'), 'some keys should be on c before it is removed');
  r.removeNode('c');
  for (const [k, n] of before) {
    if (n === 'c') ok(r.getNode(k) !== 'c', k + ' still on removed node c');
    else eq(r.getNode(k), n, k + ' moved but was not on c');
  }
});
test('adding a node moves about 1/n of the keys, all to the new node', () => {
  const r = new HashRing();
  ['a', 'b', 'c', 'd'].forEach((n) => r.addNode(n));
  const ks = keys(10000);
  const before = ks.map((k) => r.getNode(k));
  r.addNode('e');
  let moved = 0;
  ks.forEach((k, i) => {
    const now = r.getNode(k);
    if (now !== before[i]) {
      moved++;
      eq(now, 'e', k + ' moved to an old node');
    }
  });
  ok(moved > 1000 && moved < 3000, moved + ' of 10,000 keys moved (expected about 2,000)');
});
test('lookups are fast: 200,000 on 10,000 points in under 1 s', () => {
  const r = new HashRing({ vnodes: 100 });
  for (let i = 0; i < 100; i++) r.addNode('node' + i);
  const hit = new Set();
  const t0 = Date.now();
  for (let i = 0; i < 200000; i++) hit.add(r.getNode('k' + i));
  const ms = Date.now() - t0;
  eq(hit.size, 100, 'distinct nodes returned');
  ok(ms < 1000, 'took ' + ms + ' ms. Use binary search on the sorted points.');
});
`,
    hints: [
      'Keep all points in one array sorted by position, each with its node name.',
      'getNode: binary search for the first point with position >= hash(key). If there is none, wrap around to points[0].',
      'removeNode can rebuild the array without that node: removal is rare, lookups are constant.',
    ],
    notes: [
      'Lookup is O(log(nodes × vnodes)); adding a node is O(P log P) here, or O(P) with a merge.',
      'With N nodes, adding one moves about 1/(N+1) of keys. With hash(key) % N, almost every key would move.',
      'Used by DynamoDB and Cassandra partitioning, Memcached clients (ketama), and load balancers that want sticky routing (Maglev and rendezvous hashing are alternatives).',
    ],
    labs: ['sharding', 'quorum-kv', 'load-balancing'],
    followUps: [
      qa('Why not just use hash(key) % N?', 'Changing N remaps almost every key: going from 4 to 5 servers moves about 80% of keys, which empties a cache or forces a huge data migration. Consistent hashing moves only about 1/N.'),
      qa('What are virtual nodes for?', 'With one point per server, the arcs between points are very uneven, so some servers get far more keys. Many points per server average this out, and let a bigger server take more points. When a server leaves, its load spreads over many others instead of one neighbour.'),
      qa('How do you replicate data on a ring?', 'Store each key on the first R distinct physical nodes clockwise (Dynamo calls this the preference list), skipping extra virtual nodes of a node already chosen, and preferably spreading across zones.'),
    ],
  },
  {
    id: 'bloom-filter',
    title: 'Bloom filter',
    icon: '🌸',
    level: 'Intermediate',
    summary: 'A small bit array that says "definitely not seen" or "probably seen". Databases use it to skip disk reads.',
    task: [
      'Build BloomFilter(m, k) with m bits and k hash functions. add(item) sets k bit positions; mightContain(item) returns true only if all k positions are set. It must never return false for an added item.',
      'Get k positions from two hashes with double hashing: position i = (h1 + i × h2) mod m, with h1 = hash(item, 1) and h2 = hash(item, 2). hash(str, seed) is provided. Store the bits compactly in this.bits, a Uint8Array of m / 8 bytes (not one array slot per bit).',
      'Also write BloomFilter.optimal(n, p), which returns { m, k } for n items and a false-positive rate p: m = ceil(-n × ln p / (ln 2)²) and k = round(m / n × ln 2).',
    ],
    starter: js`// hash(str, seed) is provided and returns an unsigned 32-bit integer.
class BloomFilter {
  constructor(m, k) {
    this.m = m;
    this.k = k;
    // TODO: this.bits = a Uint8Array with room for m bits
  }

  add(item) {
    // TODO
  }

  /** false = definitely not added. true = probably added. */
  mightContain(item) {
    // TODO
  }

  /** { m, k } for n items and false-positive rate p. */
  static optimal(n, p) {
    // TODO
  }
}
`,
    solution: js`class BloomFilter {
  constructor(m, k) {
    this.m = m;
    this.k = k;
    this.bits = new Uint8Array(Math.ceil(m / 8));
  }

  positions(item) {
    const h1 = hash(item, 1);
    const h2 = hash(item, 2);
    const out = [];
    for (let i = 0; i < this.k; i++) out.push((h1 + i * h2) % this.m);
    return out;
  }

  add(item) {
    for (const p of this.positions(item)) this.bits[p >> 3] |= 1 << (p & 7);
  }

  mightContain(item) {
    return this.positions(item).every((p) => (this.bits[p >> 3] & (1 << (p & 7))) !== 0);
  }

  static optimal(n, p) {
    const m = Math.ceil((-n * Math.log(p)) / Math.LN2 ** 2);
    return { m, k: Math.max(1, Math.round((m / n) * Math.LN2)) };
  }
}
`,
    tests: js`test('an empty filter contains nothing', () => {
  const f = new BloomFilter(1000, 3);
  eq(f.mightContain('a'), false);
  eq(f.mightContain(''), false);
});
test('never a false negative', () => {
  const f = new BloomFilter(20000, 5);
  for (let i = 0; i < 2000; i++) f.add('item' + i);
  for (let i = 0; i < 2000; i++) eq(f.mightContain('item' + i), true, 'item' + i);
});
test('optimal() sizes the filter', () => {
  eq(BloomFilter.optimal(1000, 0.01), { m: 9586, k: 7 });
  eq(BloomFilter.optimal(1000000, 0.001), { m: 14377588, k: 10 });
});
test('the false-positive rate is close to the target', () => {
  const { m, k } = BloomFilter.optimal(1000, 0.01);
  const f = new BloomFilter(m, k);
  for (let i = 0; i < 1000; i++) f.add('in' + i);
  let fp = 0;
  for (let i = 0; i < 20000; i++) if (f.mightContain('out' + i)) fp++;
  const rate = fp / 20000;
  ok(rate < 0.02, 'false-positive rate ' + (rate * 100).toFixed(2) + '% (target 1%)');
});
test('one add sets one bit per distinct double-hashing position', () => {
  const f = new BloomFilter(101, 3);
  f.add('x');
  const h1 = hash('x', 1);
  const h2 = hash('x', 2);
  const distinct = new Set([0, 1, 2].map((i) => (h1 + i * h2) % 101)).size;
  let set = 0;
  for (const byte of f.bits || []) for (let b = 0; b < 8; b++) if (byte & (1 << b)) set++;
  eq(set, distinct, 'bits set after adding one item');
});
test('stores bits compactly', () => {
  const f = new BloomFilter(80000, 3);
  ok(f.bits instanceof Uint8Array, 'this.bits should be a Uint8Array');
  eq(f.bits.length, 10000, 'bytes for 80,000 bits');
});
`,
    hints: [
      'Bit p lives in byte p >> 3, at bit p & 7. Set it with |= 1 << (p & 7).',
      'positions(item): compute h1 and h2 once, then (h1 + i * h2) % m for i from 0 to k - 1.',
      'For optimal, Math.log is the natural log and Math.LN2 is ln 2.',
    ],
    notes: [
      'add and mightContain are O(k). 1% false positives costs about 9.6 bits per item, whatever the item size.',
      'You cannot delete from a plain Bloom filter (clearing a bit may remove other items). Counting Bloom filters and cuckoo filters support deletes.',
      'Used by LSM-tree databases (RocksDB, Cassandra, HBase) to skip SSTables that cannot hold a key, by CDNs and browsers for "have I seen this URL", and by crawlers.',
    ],
    labs: ['bloom-filter', 'lsm-tree'],
    followUps: [
      qa('Where would you use a Bloom filter in a system design?', 'In front of an expensive lookup that usually misses: an LSM tree checking SSTables, a cache checking "does this key exist at all" to stop cache-penetration attacks, a crawler checking seen URLs, or a username availability check. A false positive only costs one extra lookup.'),
      qa('What happens when you add more items than the filter was sized for?', 'More bits are set, so the false-positive rate climbs quickly toward 100%. You must size for the expected count, rebuild a bigger filter, or use a scalable Bloom filter that adds new layers.'),
    ],
  },
  {
    id: 'snowflake-id',
    title: 'Snowflake ID generator',
    icon: '❄️',
    level: 'Intermediate',
    summary: 'Unique, roughly time-sorted 64-bit ids made on many machines without coordination.',
    task: [
      'Build Snowflake({ machineId, epoch }). next(now) returns a BigInt id made of 41 bits of milliseconds since epoch, 10 bits of machine id and 12 bits of sequence: (now - epoch) << 22 | machineId << 12 | sequence.',
      'The sequence starts at 0 in each new millisecond and counts up within the same millisecond. After 4,096 ids in one millisecond, next returns null so the caller can wait for the next millisecond. If now is earlier than the last time used, throw an Error (the clock moved backwards). The constructor throws if machineId is not between 0 and 1023.',
      'Also write Snowflake.parse(id, epoch), which returns { time, machineId, sequence }.',
    ],
    starter: js`class Snowflake {
  constructor({ machineId, epoch }) {
    // TODO: validate machineId (0..1023)
  }

  /** A BigInt id, or null if this millisecond has no ids left. */
  next(now) {
    // TODO
  }

  /** { time, machineId, sequence } */
  static parse(id, epoch) {
    // TODO
  }
}
`,
    solution: js`class Snowflake {
  constructor({ machineId, epoch }) {
    if (!Number.isInteger(machineId) || machineId < 0 || machineId > 1023) throw new Error('machineId must be 0..1023');
    this.machineId = BigInt(machineId);
    this.epoch = epoch;
    this.last = -1;
    this.seq = 0;
  }

  next(now) {
    if (now < this.last) throw new Error('clock moved backwards');
    if (now === this.last) {
      if (this.seq === 4095) return null;
      this.seq++;
    } else {
      this.last = now;
      this.seq = 0;
    }
    return (BigInt(now - this.epoch) << 22n) | (this.machineId << 12n) | BigInt(this.seq);
  }

  static parse(id, epoch) {
    return {
      time: Number(id >> 22n) + epoch,
      machineId: Number((id >> 12n) & 1023n),
      sequence: Number(id & 4095n),
    };
  }
}
`,
    tests: js`const EPOCH = 1288834974657; // the epoch Twitter used
test('packs time, machine id and sequence', () => {
  const g = new Snowflake({ machineId: 5, epoch: EPOCH });
  eq(g.next(EPOCH + 1000), (1000n << 22n) | (5n << 12n));
});
test('the sequence counts up within a millisecond and resets in the next', () => {
  const g = new Snowflake({ machineId: 1, epoch: EPOCH });
  const t = EPOCH + 50;
  const a = g.next(t);
  const b = g.next(t);
  const c = g.next(t + 1);
  eq(Snowflake.parse(a, EPOCH).sequence, 0);
  eq(Snowflake.parse(b, EPOCH).sequence, 1);
  eq(Snowflake.parse(c, EPOCH).sequence, 0, 'new millisecond');
});
test('returns null after 4,096 ids in one millisecond', () => {
  const g = new Snowflake({ machineId: 1, epoch: EPOCH });
  let made = 0;
  while (made < 5000 && g.next(EPOCH + 7) !== null) made++;
  eq(made, 4096);
  ok(g.next(EPOCH + 8) !== null, 'the next millisecond works');
});
test('ids are unique and increasing', () => {
  const g = new Snowflake({ machineId: 9, epoch: EPOCH });
  const r = rand(3);
  let t = EPOCH + 1;
  let prev = -1n;
  const seen = new Set();
  for (let i = 0; i < 10000; i++) {
    if (r() < 0.3) t++;
    let id = g.next(t);
    for (let wait = 0; id === null && wait < 10; wait++) id = g.next(++t);
    ok(id > prev, 'id ' + i + ' is not larger than the one before');
    ok(!seen.has(id), 'duplicate id');
    seen.add(id);
    prev = id;
  }
});
test('parse() reverses next()', () => {
  const g = new Snowflake({ machineId: 1023, epoch: EPOCH });
  const t = EPOCH + 123456789;
  g.next(t);
  eq(Snowflake.parse(g.next(t), EPOCH), { time: t, machineId: 1023, sequence: 1 });
});
test('two machines never make the same id at the same time', () => {
  const a = new Snowflake({ machineId: 1, epoch: EPOCH });
  const b = new Snowflake({ machineId: 2, epoch: EPOCH });
  ok(a.next(EPOCH + 5) !== b.next(EPOCH + 5));
});
test('rejects bad machine ids', () => {
  throws(() => new Snowflake({ machineId: 1024, epoch: EPOCH }), 'machineId 1024 should throw');
  throws(() => new Snowflake({ machineId: -1, epoch: EPOCH }), 'machineId -1 should throw');
});
test('throws when the clock moves backwards', () => {
  const g = new Snowflake({ machineId: 1, epoch: EPOCH });
  g.next(EPOCH + 100);
  throws(() => g.next(EPOCH + 99));
});
`,
    hints: [
      'Use BigInt for the id: numbers lose precision above 2^53. Shift with << 22n and combine with |.',
      'Remember the last millisecond used and the sequence. Same millisecond: sequence + 1 (or null at 4095). New millisecond: sequence 0.',
      'parse: id >> 22n gives the time part; (id >> 12n) & 1023n the machine; id & 4095n the sequence.',
    ],
    notes: [
      'O(1) per id, no network calls. 4,096 ids per millisecond per machine is about 4 million per second.',
      '41 bits of milliseconds last about 69 years from the chosen epoch.',
      'Machine ids must be unique: assign them from config, ZooKeeper or a database lease. Clock jumps backwards are the main risk; NTP slewing and refusing to issue ids help.',
    ],
    labs: ['unique-ids'],
    followUps: [
      qa('Why not use UUIDs or a database auto-increment?', 'Auto-increment needs one database to hand out every id, a bottleneck and single point of failure. Random UUIDv4 is 128 bits and not time-ordered, which spreads B-tree inserts across the index. Snowflake ids are 64-bit, sortable by time and made locally. UUIDv7 is a standard time-ordered alternative.'),
      qa('What do you do if the clock moves backwards?', 'Refuse to issue ids until the clock passes the last timestamp used (wait if it is a few milliseconds, alert and stop if it is more), or keep using the last timestamp and the sequence. Never reuse a past timestamp with a reset sequence, which can create duplicates.'),
    ],
  },
  {
    id: 'geohash',
    title: 'Geohash encode and decode',
    icon: '🗺️',
    level: 'Intermediate',
    summary: 'Turn a latitude and longitude into a short string where a shared prefix means "close together".',
    task: [
      'encode(lat, lon, precision) returns a geohash of precision characters. Start with latitude range [-90, 90] and longitude range [-180, 180]. Produce bits alternately, starting with longitude: if the value is at or above the middle of its range, emit 1 and keep the upper half; otherwise emit 0 and keep the lower half. Every 5 bits become one character of BASE32.',
      'decode(geohash) reverses it and returns { lat, lon, latErr, lonErr }: the center of the cell and half its height and width. Throw an Error for a character that is not in BASE32.',
    ],
    starter: js`const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** A geohash string of precision characters. */
function encode(lat, lon, precision) {
  // TODO
}

/** { lat, lon, latErr, lonErr }: the cell center and half its size. */
function decode(geohash) {
  // TODO
}
`,
    solution: js`const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

function encode(lat, lon, precision) {
  let latLo = -90, latHi = 90, lonLo = -180, lonHi = 180;
  let out = '';
  let bits = 0;
  let ch = 0;
  let even = true; // even bits are longitude
  while (out.length < precision) {
    if (even) {
      const mid = (lonLo + lonHi) / 2;
      if (lon >= mid) { ch = ch * 2 + 1; lonLo = mid; } else { ch = ch * 2; lonHi = mid; }
    } else {
      const mid = (latLo + latHi) / 2;
      if (lat >= mid) { ch = ch * 2 + 1; latLo = mid; } else { ch = ch * 2; latHi = mid; }
    }
    even = !even;
    if (++bits === 5) {
      out += BASE32[ch];
      bits = 0;
      ch = 0;
    }
  }
  return out;
}

function decode(geohash) {
  let latLo = -90, latHi = 90, lonLo = -180, lonHi = 180;
  let even = true;
  for (const c of geohash) {
    const v = BASE32.indexOf(c);
    if (v < 0) throw new Error('not a geohash character: ' + c);
    for (let b = 4; b >= 0; b--) {
      const bit = (v >> b) & 1;
      if (even) {
        const mid = (lonLo + lonHi) / 2;
        if (bit) lonLo = mid; else lonHi = mid;
      } else {
        const mid = (latLo + latHi) / 2;
        if (bit) latLo = mid; else latHi = mid;
      }
      even = !even;
    }
  }
  return { lat: (latLo + latHi) / 2, lon: (lonLo + lonHi) / 2, latErr: (latHi - latLo) / 2, lonErr: (lonHi - lonLo) / 2 };
}
`,
    tests: js`test('encodes the example from Wikipedia', () => {
  eq(encode(57.64911, 10.40744, 11), 'u4pruydqqvj');
});
test('encodes (0, 0)', () => {
  eq(encode(0, 0, 5), 's0000');
});
test('a shorter hash is a prefix of a longer one', () => {
  const long = encode(40.6892, -74.0445, 9);
  for (let p = 1; p < 9; p++) eq(encode(40.6892, -74.0445, p), long.slice(0, p), 'precision ' + p);
});
test('points a few metres apart can have different prefixes', () => {
  eq(encode(0.0001, 0.0001, 1), 's');
  eq(encode(-0.0001, -0.0001, 1), '7');
});
test('decode returns the center of the cell', () => {
  const d = decode('u4pruydqqvj');
  near(d.lat, 57.64911, d.latErr, 'lat');
  near(d.lon, 10.40744, d.lonErr, 'lon');
  near(decode('s').lat, 22.5, 1e-9, 'cell s lat');
  near(decode('s').lon, 22.5, 1e-9, 'cell s lon');
});
test('each character shrinks the cell', () => {
  const d = decode('u4pruy');
  near(d.lonErr * 2, 360 / 2 ** 15, 1e-12, 'cell width');
  near(d.latErr * 2, 180 / 2 ** 15, 1e-12, 'cell height');
});
test('every point is inside the cell of its own geohash', () => {
  const r = rand(11);
  for (let i = 0; i < 500; i++) {
    const lat = r() * 180 - 90;
    const lon = r() * 360 - 180;
    const d = decode(encode(lat, lon, 8));
    ok(Math.abs(d.lat - lat) <= d.latErr + 1e-12 && Math.abs(d.lon - lon) <= d.lonErr + 1e-12, 'point ' + lat + ', ' + lon);
  }
});
test('rejects characters that are not in BASE32', () => {
  throws(() => decode('abc'), 'a is not a geohash character');
});
`,
    hints: [
      'Keep four numbers (latLo, latHi, lonLo, lonHi) and a flag for whether the next bit is longitude.',
      'Build each character as a number: ch = ch * 2 + bit. After 5 bits, append BASE32[ch] and reset.',
      'decode: for each character, read its 5 bits from the highest (v >> 4 & 1) to the lowest and narrow the same ranges.',
    ],
    notes: [
      'Encode and decode are O(precision). 6 characters is a cell about 1.2 km × 0.6 km; 8 is about 38 m × 19 m.',
      'Nearby points can fall on opposite sides of a cell edge, so a "nearby" search checks the cell and its 8 neighbours.',
      'Stored as a string, a geohash turns a 2-D search into prefix scans on a normal B-tree or key-value index. Redis GEO uses a 52-bit geohash in a sorted set; Uber H3 and Google S2 are alternatives with better shapes.',
    ],
    labs: ['geo-index'],
    followUps: [
      qa('How would you find restaurants within 2 km using geohashes?', 'Pick a precision whose cell is a bit larger than 2 km (5 characters, about 4.9 km × 4.9 km), compute the cell of the user and its 8 neighbours, fetch places with those prefixes, then compute the exact distance and filter. Precompute the geohash column and index it.'),
      qa('Geohash, quadtree, H3 or S2?', 'Geohash is simple and works with any key-value index but has edge effects and uneven cell sizes near the poles. A quadtree adapts to density (split busy cells). S2 and H3 have more uniform cells; H3 hexagons have equal-distance neighbours, which is why Uber uses it for supply and demand.'),
    ],
  },
  {
    id: 'vector-clock',
    title: 'Vector clocks and conflicts',
    icon: '🕰️',
    level: 'Advanced',
    summary: 'Tell whether one version of a value replaced another, or whether two writes happened at the same time and conflict.',
    task: [
      'A clock is a plain object mapping node id to a counter, such as { a: 2, b: 1 }. Missing entries count as 0. increment(clock, node) returns a new clock with that node\'s counter plus one; merge(a, b) returns a new clock with the larger counter for every node. Never change the input objects.',
      'compare(a, b) returns "before" if a happened before b (every counter in a is at most the one in b, and at least one is smaller), "after" for the reverse, "equal" if all are the same, and "concurrent" otherwise.',
      'siblings(versions) receives an array of { clock, value } and returns the versions that no other version replaces (drop any version that is "before" another, and keep only one of versions with equal clocks). This is what a Dynamo-style store returns to the client as conflicting siblings.',
    ],
    starter: js`function increment(clock, node) {
  // TODO
}

function merge(a, b) {
  // TODO
}

/** 'before' | 'after' | 'equal' | 'concurrent' */
function compare(a, b) {
  // TODO
}

/** Versions that no other version replaces. */
function siblings(versions) {
  // TODO
}
`,
    solution: js`function increment(clock, node) {
  return { ...clock, [node]: (clock[node] || 0) + 1 };
}

function merge(a, b) {
  const out = { ...a };
  for (const [node, n] of Object.entries(b)) out[node] = Math.max(out[node] || 0, n);
  return out;
}

function compare(a, b) {
  let smaller = false;
  let larger = false;
  for (const node of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[node] || 0;
    const y = b[node] || 0;
    if (x < y) smaller = true;
    if (x > y) larger = true;
  }
  if (smaller && larger) return 'concurrent';
  if (smaller) return 'before';
  if (larger) return 'after';
  return 'equal';
}

function siblings(versions) {
  const out = [];
  for (const v of versions) {
    if (versions.some((w) => compare(v.clock, w.clock) === 'before')) continue;
    if (out.some((w) => compare(v.clock, w.clock) === 'equal')) continue;
    out.push(v);
  }
  return out;
}
`,
    tests: js`test('increment returns a new clock and leaves the input alone', () => {
  const c = { a: 1 };
  eq(increment(c, 'a'), { a: 2 });
  eq(increment(c, 'b'), { a: 1, b: 1 });
  eq(c, { a: 1 }, 'input changed');
});
test('merge takes the larger counter for every node', () => {
  const a = { a: 3, b: 1 };
  const b = { b: 4, c: 2 };
  eq(merge(a, b), { a: 3, b: 4, c: 2 });
  eq(a, { a: 3, b: 1 }, 'input changed');
});
test('compare: equal, with missing entries counted as 0', () => {
  eq(compare({ a: 1 }, { a: 1, b: 0 }), 'equal');
  eq(compare({}, {}), 'equal');
});
test('compare: before and after', () => {
  eq(compare({ a: 1 }, { a: 2 }), 'before');
  eq(compare({ a: 1 }, { a: 1, b: 1 }), 'before');
  eq(compare({ a: 3, b: 2 }, { a: 1, b: 2 }), 'after');
});
test('compare: concurrent writes', () => {
  eq(compare({ a: 2, b: 1 }, { a: 1, b: 2 }), 'concurrent');
  eq(compare({ a: 1 }, { b: 1 }), 'concurrent');
});
test('siblings: a newer version replaces an older one', () => {
  const v1 = { clock: { a: 1 }, value: 'milk' };
  const v2 = { clock: { a: 2 }, value: 'milk, eggs' };
  eq(siblings([v1, v2]), [v2]);
  eq(siblings([v2, v1]), [v2]);
});
test('siblings: concurrent writes are both kept', () => {
  const base = { a: 1 };
  const x = { clock: increment(base, 'a'), value: 'milk, eggs' };
  const y = { clock: increment(base, 'b'), value: 'milk, bread' };
  eq(siblings([{ clock: base, value: 'milk' }, x, y]), [x, y]);
});
test('siblings: a write that saw both siblings replaces them', () => {
  const x = { clock: { a: 2 }, value: 'milk, eggs' };
  const y = { clock: { a: 1, b: 1 }, value: 'milk, bread' };
  const z = { clock: increment(merge(x.clock, y.clock), 'a'), value: 'milk, eggs, bread' };
  eq(siblings([x, y, z]), [z]);
});
test('siblings: equal clocks are kept once', () => {
  const v = { clock: { a: 1 }, value: 'x' };
  eq(siblings([v, { clock: { a: 1 }, value: 'x' }]).length, 1);
});
`,
    hints: [
      'Spread the object ({ ...clock }) to copy it, then change the copy.',
      'compare: walk every node in either clock. Track whether you saw a smaller counter and whether you saw a larger one.',
      'siblings: keep v unless some other version is "after" it (compare(v, w) === "before"), and skip it if an equal clock is already kept.',
    ],
    notes: [
      'compare and merge are O(number of nodes in the clocks). Clocks grow with the number of writers, so systems prune old entries or use dotted version vectors.',
      'The client reads all siblings with their merged clock, resolves them (merge the cart, or ask the user) and writes back with that clock, which replaces them.',
      'Last-write-wins with timestamps is simpler but silently drops one of two concurrent writes. Amazon\'s Dynamo paper used vector clocks for the shopping cart; Riak did too. CRDTs merge automatically for some data types.',
    ],
    labs: ['quorum-kv', 'replication', 'collab-editing'],
    followUps: [
      qa('Why not just use timestamps to decide which write wins?', 'Clocks on different machines drift, so "latest" can be wrong, and last-write-wins silently discards one of two concurrent updates. Vector clocks detect that two writes were concurrent so the application can merge them instead of losing data.'),
      qa('How does a Dynamo-style store use vector clocks on read and write?', 'A read returns all versions that are not replaced by another (siblings) and a context that is their merged clock. The client resolves the conflict and writes back with that context; the store increments its own entry, and the new version replaces all siblings it saw.'),
    ],
  },
  {
    id: 'raft-vote',
    title: 'Raft leader election (votes)',
    icon: '🗳️',
    level: 'Advanced',
    summary: 'Implement the voting rules that make Raft elect at most one leader per term, and only one with an up-to-date log.',
    task: [
      'handleRequestVote(state, req) handles a RequestVote message on a follower. state is { currentTerm, votedFor (null or a node id), log: [{ term }] } where log[0] is index 1. req is { term, candidateId, lastLogIndex, lastLogTerm }. Return { state, reply: { term, voteGranted } } as new objects; do not change the input.',
      'Rules from the Raft paper: if req.term is older than currentTerm, refuse. If req.term is newer, adopt it and clear votedFor. Then grant the vote only if votedFor is null or already this candidate, and the candidate\'s log is at least as up to date: its last term is higher, or the same with a last index at least as large. Record the vote. The reply carries the (possibly updated) current term.',
      'handleVoteReply(candidate, from, reply, clusterSize) runs on the candidate, whose state is { currentTerm, role: "candidate", votes: [ids] } (it starts with its own vote). If the reply has a higher term, step down: role "follower", that term, no votes. Ignore replies for another term, refusals and duplicate voters. Become "leader" when votes are a majority of clusterSize.',
    ],
    starter: js`function handleRequestVote(state, req) {
  // TODO: return { state, reply: { term, voteGranted } }
}

function handleVoteReply(candidate, from, reply, clusterSize) {
  // TODO: return the new candidate state
}
`,
    solution: js`function handleRequestVote(state, req) {
  let currentTerm = state.currentTerm;
  let votedFor = state.votedFor;
  if (req.term < currentTerm) return { state, reply: { term: currentTerm, voteGranted: false } };
  if (req.term > currentTerm) {
    currentTerm = req.term;
    votedFor = null;
  }
  const myLastIndex = state.log.length;
  const myLastTerm = myLastIndex ? state.log[myLastIndex - 1].term : 0;
  const upToDate = req.lastLogTerm > myLastTerm || (req.lastLogTerm === myLastTerm && req.lastLogIndex >= myLastIndex);
  const canVote = votedFor === null || votedFor === req.candidateId;
  const voteGranted = canVote && upToDate;
  if (voteGranted) votedFor = req.candidateId;
  return { state: { ...state, currentTerm, votedFor }, reply: { term: currentTerm, voteGranted } };
}

function handleVoteReply(candidate, from, reply, clusterSize) {
  if (reply.term > candidate.currentTerm) return { ...candidate, currentTerm: reply.term, role: 'follower', votes: [] };
  if (candidate.role !== 'candidate' || reply.term !== candidate.currentTerm) return candidate;
  if (!reply.voteGranted || candidate.votes.includes(from)) return candidate;
  const votes = [...candidate.votes, from];
  return { ...candidate, votes, role: votes.length * 2 > clusterSize ? 'leader' : 'candidate' };
}
`,
    tests: js`const follower = (over) => ({ currentTerm: 3, votedFor: null, log: [{ term: 1 }, { term: 1 }, { term: 2 }], ...over });
const ask = (over) => ({ term: 3, candidateId: 'c', lastLogIndex: 3, lastLogTerm: 2, ...over });
test('grants a vote to an up-to-date candidate', () => {
  const out = handleRequestVote(follower(), ask());
  eq(out.reply, { term: 3, voteGranted: true });
  eq(out.state.votedFor, 'c');
});
test('refuses a candidate from an older term', () => {
  const out = handleRequestVote(follower(), ask({ term: 2 }));
  eq(out.reply, { term: 3, voteGranted: false });
  eq(out.state.votedFor, null);
});
test('a newer term is adopted and clears the old vote', () => {
  const out = handleRequestVote(follower({ votedFor: 'b' }), ask({ term: 5 }));
  eq(out.state.currentTerm, 5);
  eq(out.reply, { term: 5, voteGranted: true });
  eq(out.state.votedFor, 'c');
});
test('votes for at most one candidate per term', () => {
  const s = follower({ votedFor: 'b' });
  eq(handleRequestVote(s, ask()).reply.voteGranted, false, 'already voted for b');
  eq(handleRequestVote(s, ask({ candidateId: 'b' })).reply.voteGranted, true, 'b asking again');
});
test('refuses a candidate whose last log term is older', () => {
  const out = handleRequestVote(follower(), ask({ lastLogIndex: 9, lastLogTerm: 1 }));
  eq(out.reply.voteGranted, false, 'a longer log with an older last term is not more up to date');
});
test('with the same last term, the longer log wins', () => {
  eq(handleRequestVote(follower(), ask({ lastLogIndex: 2 })).reply.voteGranted, false, 'candidate log shorter');
  eq(handleRequestVote(follower(), ask({ lastLogIndex: 4 })).reply.voteGranted, true, 'candidate log longer');
});
test('a newer last term wins even with a shorter log', () => {
  eq(handleRequestVote(follower(), ask({ lastLogIndex: 1, lastLogTerm: 3 })).reply.voteGranted, true);
});
test('a refused vote in a newer term still adopts the term', () => {
  const out = handleRequestVote(follower(), ask({ term: 4, lastLogTerm: 1 }));
  eq(out.reply, { term: 4, voteGranted: false });
  eq(out.state.currentTerm, 4);
  eq(out.state.votedFor, null);
});
test('does not change the input state', () => {
  const s = follower();
  const out = handleRequestVote(s, ask({ term: 9 }));
  eq(out.state.currentTerm, 9, 'the new state');
  eq(s, follower(), 'input changed');
});
const cand = () => ({ currentTerm: 4, role: 'candidate', votes: ['me'] });
test('becomes leader with a majority (3 of 5)', () => {
  let c = cand();
  c = handleVoteReply(c, 'b', { term: 4, voteGranted: true }, 5);
  eq(c.role, 'candidate', 'after 2 votes');
  c = handleVoteReply(c, 'd', { term: 4, voteGranted: true }, 5);
  eq(c.role, 'leader', 'after 3 votes');
});
test('duplicate votes and refusals do not count', () => {
  let c = cand();
  c = handleVoteReply(c, 'b', { term: 4, voteGranted: true }, 5);
  c = handleVoteReply(c, 'b', { term: 4, voteGranted: true }, 5);
  c = handleVoteReply(c, 'd', { term: 4, voteGranted: false }, 5);
  eq(c.role, 'candidate');
  eq(c.votes.length, 2);
});
test('steps down when a reply has a higher term', () => {
  const c = handleVoteReply(cand(), 'b', { term: 6, voteGranted: false }, 5);
  eq(c.role, 'follower');
  eq(c.currentTerm, 6);
});
test('ignores votes from an older term', () => {
  const c = handleVoteReply(cand(), 'b', { term: 3, voteGranted: true }, 3);
  eq(c.role, 'candidate');
  eq(c.votes, ['me']);
});
`,
    hints: [
      'Copy currentTerm and votedFor into local variables, apply the term rules, then build the new state with { ...state, currentTerm, votedFor }.',
      'Last log term is log[log.length - 1].term, or 0 for an empty log. Last index is log.length.',
      'Majority: votes.length * 2 > clusterSize.',
    ],
    notes: [
      'One vote per term plus a majority means two leaders can never win the same term: any two majorities share at least one voter.',
      'The up-to-date check guarantees the new leader has every committed entry, because a committed entry is on a majority and the winner needs a vote from that majority.',
      'Randomized election timeouts (for example 150 to 300 ms) make split votes rare. Real implementations also persist currentTerm and votedFor before replying.',
    ],
    labs: ['raft', 'distributed-lock', 'quorum-kv'],
    followUps: [
      qa('Why must currentTerm and votedFor be saved to disk before replying?', 'If a node votes, crashes and restarts having forgotten, it could vote again for a different candidate in the same term, allowing two leaders. Persisting them first keeps the one-vote-per-term promise across crashes.'),
      qa('What prevents an endless series of split votes?', 'Each follower waits a random election timeout before becoming a candidate, so usually one node times out first, asks for votes and wins before others start. If a vote splits, the candidates time out again with new random values.'),
      qa('Why can a node with a longer log lose an election?', 'Raft compares the term of the last entry first. A long log ending in an old term may contain entries that were never committed and were overwritten by a later leader; a log ending in a newer term is more up to date.'),
    ],
  },
  {
    id: 'count-min-sketch',
    title: 'Count-min sketch and top-K',
    icon: '📈',
    level: 'Advanced',
    summary: 'Count how often items appear in a huge stream with fixed memory, then find the heavy hitters.',
    task: [
      'Build CountMinSketch(width, depth): this.rows holds depth rows of width counters, each a Uint32Array. add(item, count = 1) adds count to one counter in each row: row i uses column hash(item, i) % width. estimate(item) returns the smallest of those counters. It can overestimate (collisions) but never underestimates.',
      'Write topK(stream, k, width = 2000, depth = 4): read an array of strings once, keep a sketch and at most k candidate items with their estimates, and return the top items as [item, estimate] pairs, highest first. When a new item\'s estimate beats the smallest candidate, it replaces that candidate.',
    ],
    starter: js`// hash(str, seed) is provided and returns an unsigned 32-bit integer.
class CountMinSketch {
  constructor(width, depth) {
    this.width = width;
    this.depth = depth;
    // TODO: this.rows = depth Uint32Arrays of width counters
  }

  add(item, count = 1) {
    // TODO
  }

  /** Never below the true count. */
  estimate(item) {
    // TODO
  }
}

/** [[item, estimate], ...] for the k most frequent items, highest first. */
function topK(stream, k, width = 2000, depth = 4) {
  // TODO
}
`,
    solution: js`class CountMinSketch {
  constructor(width, depth) {
    this.width = width;
    this.depth = depth;
    this.rows = Array.from({ length: depth }, () => new Uint32Array(width));
  }

  add(item, count = 1) {
    for (let i = 0; i < this.depth; i++) this.rows[i][hash(item, i) % this.width] += count;
  }

  estimate(item) {
    let min = Infinity;
    for (let i = 0; i < this.depth; i++) min = Math.min(min, this.rows[i][hash(item, i) % this.width]);
    return min;
  }
}

function topK(stream, k, width = 2000, depth = 4) {
  const sketch = new CountMinSketch(width, depth);
  const top = new Map(); // at most k candidates: item -> estimate
  for (const item of stream) {
    sketch.add(item);
    const est = sketch.estimate(item);
    if (top.has(item) || top.size < k) {
      top.set(item, est);
      continue;
    }
    let minItem = null;
    let min = Infinity;
    for (const [it, c] of top) if (c < min) { min = c; minItem = it; }
    if (est > min) {
      top.delete(minItem);
      top.set(item, est);
    }
  }
  return [...top].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
`,
    tests: js`const zipf = (n, distinct, seed) => {
  const r = rand(seed);
  const out = [];
  for (let i = 0; i < n; i++) out.push('item' + Math.floor(distinct ** r()) );
  return out;
};
const truth = (stream) => {
  const m = new Map();
  for (const x of stream) m.set(x, (m.get(x) || 0) + 1);
  return m;
};
test('an empty sketch estimates 0', () => {
  eq(new CountMinSketch(100, 3).estimate('x'), 0);
});
test('counts a single item exactly', () => {
  const s = new CountMinSketch(100, 3);
  s.add('x');
  s.add('x', 4);
  eq(s.estimate('x'), 5);
});
test('never underestimates', () => {
  const stream = zipf(20000, 1000, 5);
  const s = new CountMinSketch(500, 4);
  for (const x of stream) s.add(x);
  for (const [item, n] of truth(stream)) ok(s.estimate(item) >= n, item + ': estimate ' + s.estimate(item) + ' < true ' + n);
});
test('a wide sketch is close for almost every item', () => {
  const stream = zipf(20000, 1000, 9);
  const s = new CountMinSketch(2000, 4);
  for (const x of stream) s.add(x);
  const t = truth(stream);
  let close = 0;
  for (const [item, n] of t) if (s.estimate(item) - n <= 20) close++;
  ok(close / t.size >= 0.95, (close / t.size * 100).toFixed(1) + '% of items within 20 of the true count');
});
test('uses typed arrays of fixed size', () => {
  const s = new CountMinSketch(1000, 5);
  for (let i = 0; i < 50000; i++) s.add('u' + i);
  ok(Array.isArray(s.rows) && s.rows.length === 5, 'this.rows should hold 5 rows');
  ok(s.rows.every((r) => r instanceof Uint32Array && r.length === 1000), 'each row is a Uint32Array of width 1000');
});
test('topK finds the heavy hitters', () => {
  const r = rand(21);
  const stream = [];
  for (const [item, n] of [['a', 500], ['b', 400], ['c', 300]]) for (let i = 0; i < n; i++) stream.push(item);
  for (let i = 0; i < 5000; i++) stream.push('noise' + Math.floor(r() * 3000));
  for (let i = stream.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const tmp = stream[i];
    stream[i] = stream[j];
    stream[j] = tmp;
  }
  const top = topK(stream, 3);
  eq(top.map((p) => p[0]), ['a', 'b', 'c']);
  ok(top[0][1] >= 500, 'estimate for a is at least its true count');
});
test('topK returns at most k pairs, highest first', () => {
  const top = topK(zipf(5000, 200, 2), 5);
  eq(top.length, 5);
  for (let i = 1; i < top.length; i++) ok(top[i - 1][1] >= top[i][1], 'not sorted at position ' + i);
});
`,
    hints: [
      'rows = Array.from({ length: depth }, () => new Uint32Array(width)).',
      'estimate takes the minimum over the rows: collisions only ever add, so the smallest counter is the least wrong.',
      'For topK, a Map of at most k items is enough. Find its smallest entry by looping (k is small) or keep a min-heap.',
    ],
    notes: [
      'add and estimate are O(depth); memory is width × depth counters whatever the stream size. Error is at most about e/width × total count with probability 1 - e^-depth.',
      'Heavy hitters use the sketch plus a small heap of candidates. At scale, compute per-minute sketches on many machines and merge them by adding the counters.',
      'Used for trending topics, top searched queries, abuse detection (requests per IP) and network monitoring. Redis has CMS.* and TOPK.* commands in Redis Stack.',
    ],
    labs: ['stream-processing', 'bloom-filter'],
    followUps: [
      qa('How would you compute the top 100 trending hashtags of the last hour across many servers?', 'Each server keeps a count-min sketch and a top-K heap per minute. A Flink or Kafka Streams job merges sketches (add counters) and candidate sets across servers, and combines the last 60 minutes. Serve the result from a cache that updates every few seconds. If exact counts are needed later, run a batch job over the raw logs.'),
      qa('Why does a count-min sketch never underestimate?', 'Every time an item is added, all its counters go up by its count. Other items can only add to the same counters through collisions. So each counter is at least the true count, and the minimum is too.'),
    ],
  },
];

export const EXERCISE = new Map(EXERCISES.map((e) => [e.id, e]));
