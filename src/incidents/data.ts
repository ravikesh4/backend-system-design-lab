import type { InterviewQA } from '../engine/types';

export interface Metric {
  name: string;
  unit: string;
  values: number[];
  /** Alarm threshold drawn as a dashed line. */
  alarm?: number;
}

export interface LogLine {
  t: number;
  level: 'INFO' | 'WARN' | 'ERROR';
  service: string;
  msg: string;
}

export interface Span {
  service: string;
  op: string;
  start: number;
  dur: number;
  error?: boolean;
}

export interface Incident {
  id: string;
  title: string;
  icon: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  system: string;
  alert: string;
  /** Minute of the dashboards that counts as "now" (00 = start time). */
  start: string;
  panels: Metric[][];
  logs: LogLine[];
  traces: { name: string; spans: Span[] }[];
  options: { text: string; correct?: boolean; why: string }[];
  hints: string[];
  rootCause: string;
  mitigate: string[];
  prevent: string[];
  labs: string[];
}

/** Deterministic noise so the dashboards look the same on every visit. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const N = 40;
const series = (seed: number, f: (t: number, r: () => number) => number) => {
  const r = rng(seed);
  return Array.from({ length: N }, (_, t) => Math.max(0, f(t, r)));
};
const between = (t: number, a: number, b: number) => t >= a && t < b;
const ramp = (t: number, a: number, b: number) => (t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a));

export const INCIDENTS: Incident[] = [
  {
    id: 'pool-exhaustion',
    title: 'Checkout errors right after a deploy',
    icon: '🧾',
    level: 'Beginner',
    system: 'Checkout API (ECS, 12 tasks) → PostgreSQL (RDS, max_connections 500). Version 2.31 was deployed at 10:14.',
    alert: 'PAGE · checkout-api 5xx rate 18% (threshold 1%) · since 10:16',
    start: '10:00',
    panels: [
      [
        { name: 'Requests/s', unit: '/s', values: series(1, (t, r) => 1200 + r() * 80) },
        { name: '5xx errors', unit: '%', values: series(2, (t, r) => (t < 15 ? r() * 0.2 : t < 31 ? 14 + r() * 8 : r() * 0.3)), alarm: 1 },
      ],
      [{ name: 'p99 latency', unit: 'ms', values: series(3, (t, r) => (t < 15 ? 180 + r() * 30 : t < 31 ? 5000 + r() * 200 : 190 + r() * 30)), alarm: 1000 }],
      [
        { name: 'DB connections', unit: '', values: series(4, (t, r) => (t < 14 ? 140 + r() * 10 : t < 31 ? Math.min(500, 140 + (t - 14) * 120) : 145 + r() * 10)), alarm: 450 },
        { name: 'DB CPU', unit: '%', values: series(5, (t, r) => (t < 14 ? 35 + r() * 5 : t < 31 ? 42 + r() * 6 : 34 + r() * 5)) },
      ],
    ],
    logs: [
      { t: 14, level: 'INFO', service: 'deploy', msg: 'checkout-api v2.31 rolling out: 12/12 tasks healthy' },
      { t: 16, level: 'ERROR', service: 'checkout-api', msg: 'TimeoutError: could not acquire a connection from the pool within 5000 ms (pool: 50 active, 0 idle, 212 waiting)' },
      { t: 16, level: 'ERROR', service: 'postgres', msg: 'FATAL: remaining connection slots are reserved for non-replication superuser connections' },
      { t: 17, level: 'WARN', service: 'checkout-api', msg: 'GET /cart/123 took 5012 ms' },
      { t: 18, level: 'ERROR', service: 'checkout-api', msg: 'POST /checkout 500: TimeoutError acquiring connection' },
      { t: 19, level: 'INFO', service: 'postgres', msg: 'connection authorized: user=checkout application_name=checkout-api (x380 in last minute)' },
      { t: 22, level: 'WARN', service: 'checkout-api', msg: 'pool: 50 active, 0 idle; transaction in progress for 600 s (held by request a91f, GET /promotions)' },
      { t: 30, level: 'INFO', service: 'deploy', msg: 'rollback to checkout-api v2.30 started by on-call' },
      { t: 31, level: 'INFO', service: 'checkout-api', msg: 'pool: 8 active, 42 idle' },
    ],
    traces: [
      { name: 'POST /checkout (10:20, failed)', spans: [{ service: 'checkout-api', op: 'POST /checkout', start: 0, dur: 5010, error: true }, { service: 'checkout-api', op: 'pool.acquire()', start: 2, dur: 5000, error: true }] },
      { name: 'GET /promotions (10:20)', spans: [{ service: 'checkout-api', op: 'GET /promotions', start: 0, dur: 140 }, { service: 'checkout-api', op: 'BEGIN transaction', start: 5, dur: 600000 }, { service: 'postgres', op: 'SELECT promotions', start: 8, dur: 12 }] },
    ],
    options: [
      { text: 'The new release sends heavier queries, so the database is overloaded and needs a bigger instance class.', why: 'DB CPU barely moved (35% → 45%). The database is not busy; requests are waiting before they reach it.' },
      { text: 'v2.31 leaks connections: GET /promotions opens a transaction and never closes it, so pools run dry.', correct: true, why: 'Errors started 2 minutes after the deploy, the pool shows 50 active / 0 idle with hundreds waiting, and a trace shows a transaction held open for 10 minutes by GET /promotions. Each task fills its pool, then requests time out waiting for a connection.' },
      { text: 'Postgres max_connections (500) is too low for 12 tasks; raise it to 1,000 and the errors will stop.', why: 'Before the deploy, 140 connections were enough for the same traffic. The pools are full of transactions that never finish, so a higher limit only lets more leaked connections pile up.' },
      { text: 'Traffic grew past what 12 tasks can serve, so requests queue for a connection and time out after 5 s.', why: 'Requests per second stayed flat at about 1,200, the same as before the deploy.' },
    ],
    hints: ['What changed just before the errors started?', 'Is the database actually busy? Compare DB CPU with DB connections.', 'Read the pool log line and the GET /promotions trace.'],
    rootCause: 'Version 2.31 added a "read promotions" path that begins a transaction and returns without committing or releasing the connection on one code path. Every such request leaks a pooled connection. Within minutes each task\'s pool of 50 is full of idle-in-transaction connections, new requests wait 5 s for a connection and fail. The database itself is fine.',
    mitigate: ['Roll back to v2.30 (done at 10:30; errors stopped within a minute).', 'If rollback is slow: restart tasks to reset pools, and terminate idle-in-transaction sessions on the database.'],
    prevent: ['Use a "with connection" / try-finally pattern so connections are always released.', 'Set idle_in_transaction_session_timeout on PostgreSQL and a statement timeout.', 'Alert on pool wait time and idle-in-transaction count, not only on 5xx.', 'Canary deploys with automatic rollback on error-rate alarms.'],
    labs: ['connection-pool', 'transactions', 'ci-cd', 'observability'],
  },
  {
    id: 'cache-stampede',
    title: 'Homepage slow after a Redis restart',
    icon: '🧹',
    level: 'Intermediate',
    system: 'Product API (24 servers) → Redis cache (hit rate normally 95%) → PostgreSQL primary + 2 replicas.',
    alert: 'PAGE · product-api p99 > 2 s for 5 min · since 10:08',
    start: '10:00',
    panels: [
      [
        { name: 'Cache hit rate', unit: '%', values: series(11, (t, r) => (t < 6 ? 95 + r() : 95 * (1 - Math.exp(-(t - 6) / 5)) + r())) },
        { name: 'Redis memory', unit: 'GB', values: series(12, (t, r) => (t < 6 ? 11.8 + r() * 0.1 : Math.min(11.8, 11.8 * (1 - Math.exp(-(t - 6) / 6))))) },
      ],
      [
        { name: 'DB CPU', unit: '%', values: series(13, (t, r) => (t < 6 ? 30 + r() * 4 : Math.max(30, 100 * Math.exp(-(t - 6) / 9)) + r() * 3)), alarm: 80 },
        { name: 'DB queries/s', unit: '/s', values: series(14, (t, r) => (t < 6 ? 2000 + r() * 100 : Math.max(2000, 38000 * Math.exp(-(t - 6) / 6)))) },
      ],
      [{ name: 'p99 latency', unit: 'ms', values: series(15, (t, r) => (t < 6 ? 120 + r() * 20 : Math.max(120, 6000 * Math.exp(-(t - 6) / 7)) + r() * 50)), alarm: 2000 }],
    ],
    logs: [
      { t: 6, level: 'INFO', service: 'redis', msg: 'Maintenance: node product-cache-001 restarted (engine patch). Dataset empty after restart.' },
      { t: 6, level: 'WARN', service: 'product-api', msg: 'cache miss rate 100% (key product:*), falling back to database' },
      { t: 7, level: 'WARN', service: 'postgres', msg: 'duration: 3812 ms statement: SELECT … FROM products WHERE id = $1 (x24,000 in last minute)' },
      { t: 7, level: 'ERROR', service: 'product-api', msg: 'statement timeout after 5000 ms for product:7781 (412 concurrent loads of the same key)' },
      { t: 9, level: 'WARN', service: 'product-api', msg: 'the same key product:7781 (home page hero) requested 9,800 times while missing' },
      { t: 15, level: 'INFO', service: 'product-api', msg: 'cache hit rate 78%' },
      { t: 26, level: 'INFO', service: 'product-api', msg: 'cache hit rate 94%' },
    ],
    traces: [{ name: 'GET /home (10:08)', spans: [{ service: 'product-api', op: 'GET /home', start: 0, dur: 4300 }, { service: 'redis', op: 'MGET 40 keys', start: 3, dur: 1 }, { service: 'postgres', op: 'SELECT products (miss)', start: 6, dur: 4200 }] }],
    options: [
      { text: 'The product query switched to a bad plan (a sequential scan), so each lookup now takes seconds.', why: 'The same queries were fast before 10:06 and get fast again as the cache warms. Nothing changed in the queries.' },
      { text: 'Redis restarted empty, so a stampede of misses for the same hot keys hit the database all at once.', correct: true, why: 'Hit rate dropped to 0 at the restart, DB queries jumped about 19×, the logs show thousands of concurrent loads of the same key, and everything recovers as the hit rate climbs back.' },
      { text: 'Redis is overloaded: its CPU is saturated, so cache reads time out and fall back to the database.', why: 'Redis answers in about 1 ms; it is not slow, just empty after the restart.' },
      { text: 'A marketing campaign sent a traffic spike bigger than the primary and two replicas can handle.', why: 'Nothing points to more user traffic; the extra load is database queries caused by misses.' },
    ],
    hints: ['What happened at 10:06?', 'Compare the cache hit rate with DB queries per second.', 'Look for the same key being loaded many times.'],
    rootCause: 'A maintenance restart emptied the cache node. With a 95% hit rate, the database normally sees 5% of reads; with 0% it sees 20× as many, and hot keys are loaded by thousands of requests at the same time. The database saturates, queries time out, so the cache fills slowly, prolonging the incident.',
    mitigate: ['Shed or rate limit non-critical traffic to let the database recover.', 'Serve stale content where possible; warm the hottest keys first.'],
    prevent: ['Request coalescing (single flight) or a lock per key so one request rebuilds a missing value.', 'Use a cluster with replicas and fail over instead of restarting a single node with all the data.', 'Warm caches before shifting traffic; TTL jitter to avoid mass expiry.', 'Load test the "cold cache" case.'],
    labs: ['cache-stampede', 'cache-aside', 'backpressure'],
  },
  {
    id: 'retry-storm',
    title: 'Everything fails while the payment provider is slow',
    icon: '🌪️',
    level: 'Intermediate',
    system: 'Order service (shared thread pool of 200 per instance) → payment provider API, plus inventory and profile services.',
    alert: 'PAGE · order-service 5xx 45% on ALL endpoints · since 10:11',
    start: '10:00',
    panels: [
      [
        { name: 'Calls to payment provider/s', unit: '/s', values: series(21, (t, r) => (t < 9 ? 300 + r() * 20 : t < 28 ? 300 + Math.min(900, (t - 9) * 160) + r() * 40 : 300 + r() * 20)) },
        { name: 'Payment provider latency', unit: 'ms', values: series(22, (t, r) => (t < 9 ? 300 + r() * 40 : t < 28 ? 4000 + r() * 300 : 320 + r() * 40)) },
      ],
      [
        { name: 'Busy threads', unit: '', values: series(23, (t, r) => (t < 9 ? 40 + r() * 8 : t < 28 ? 200 : 42 + r() * 8)), alarm: 180 },
        { name: '5xx (all endpoints)', unit: '%', values: series(24, (t, r) => (t < 10 ? r() * 0.3 : t < 28 ? 30 + ramp(t, 10, 16) * 20 + r() * 5 : r() * 0.3)), alarm: 1 },
      ],
    ],
    logs: [
      { t: 9, level: 'WARN', service: 'order-service', msg: 'payment-provider POST /charges took 4012 ms' },
      { t: 10, level: 'WARN', service: 'order-service', msg: 'retrying POST /charges (attempt 2/4) immediately' },
      { t: 11, level: 'ERROR', service: 'order-service', msg: 'GET /orders/991 (no payment involved) rejected: thread pool exhausted (200/200 busy)' },
      { t: 12, level: 'ERROR', service: 'order-service', msg: 'payment-provider 429 Too Many Requests' },
      { t: 13, level: 'WARN', service: 'order-service', msg: 'retrying POST /charges (attempt 4/4) immediately' },
      { t: 20, level: 'INFO', service: 'status', msg: 'Payment provider status page: "Elevated latency in region eu-west, investigating"' },
      { t: 28, level: 'INFO', service: 'status', msg: 'Payment provider: "Resolved"' },
    ],
    traces: [
      { name: 'GET /orders/991 (10:12, failed)', spans: [{ service: 'order-service', op: 'GET /orders/991', start: 0, dur: 30, error: true }, { service: 'order-service', op: 'waiting for a thread', start: 0, dur: 30, error: true }] },
      { name: 'POST /orders (10:12)', spans: [{ service: 'order-service', op: 'POST /orders', start: 0, dur: 16100, error: true }, { service: 'payment-provider', op: 'POST /charges #1', start: 10, dur: 4000, error: true }, { service: 'payment-provider', op: 'POST /charges #2', start: 4012, dur: 4000, error: true }, { service: 'payment-provider', op: 'POST /charges #3', start: 8015, dur: 4000, error: true }, { service: 'payment-provider', op: 'POST /charges #4', start: 12020, dur: 4000, error: true }] },
    ],
    options: [
      { text: 'The payment provider is down, and there is nothing to do on our side except wait for it to recover.', why: 'The provider is slow, not down, and our own behaviour turned a slow dependency into a total outage of unrelated endpoints.' },
      { text: 'No timeouts plus immediate retries: calls to the slow provider multiplied and filled the shared pool.', correct: true, why: 'Provider latency rose to 4 s, our calls to it tripled (retries), all 200 threads were busy, and GET /orders, which never calls payments, failed with "thread pool exhausted".' },
      { text: 'The order service ran out of CPU and needs more instances to handle its normal traffic.', why: 'Threads are busy waiting on network calls, not computing. More instances would send even more retries to the provider.' },
      { text: 'A database deadlock blocks order inserts, so requests hang and the thread pool fills up.', why: 'No database errors appear; the traces show time spent waiting for the provider.' },
    ],
    hints: ['Which endpoints fail? Do they all call the payment provider?', 'How many calls do we make to the provider per order?', 'What are the threads doing?'],
    rootCause: 'The provider\'s latency rose from 300 ms to 4 s. Each order call waited up to 4 s and was retried up to 3 more times immediately, so every order held a thread for about 16 s and calls to the provider tripled, earning 429s. With one shared pool of 200 threads, all threads were soon waiting on payments and every endpoint failed.',
    mitigate: ['Shorten the payment timeout and turn off retries (config flag); return "payment pending" and finish asynchronously.', 'Open a circuit breaker on the provider so other endpoints recover.'],
    prevent: ['Timeouts on every outbound call, set from the dependency\'s p99.', 'Exponential backoff with jitter and a retry budget; retry only idempotent calls with idempotency keys.', 'Bulkheads: a separate, bounded pool for each dependency.', 'Circuit breaker with a fallback (queue the charge, show pending).'],
    labs: ['retries-backoff', 'circuit-breaker', 'backpressure', 'idempotency'],
  },
  {
    id: 'hot-partition',
    title: 'Throttling on one viral post',
    icon: '🔥',
    level: 'Intermediate',
    system: 'Likes service → DynamoDB table "post_stats" (on-demand), partition key post_id.',
    alert: 'TICKET · likes-service ThrottlingException 9% · since 10:20',
    start: '10:00',
    panels: [
      [
        { name: 'Consumed write units/s (table)', unit: '/s', values: series(31, (t, r) => 4000 + ramp(t, 15, 22) * 3000 + r() * 300) },
        { name: 'Throttled writes/s', unit: '/s', values: series(32, (t, r) => (t < 19 ? 0 : 1800 + r() * 400)), alarm: 10 },
      ],
      [{ name: 'Writes to post#9001/s', unit: '/s', values: series(33, (t, r) => 20 + ramp(t, 15, 22) * 2900 + r() * 60) }],
    ],
    logs: [
      { t: 15, level: 'INFO', service: 'feed', msg: 'post#9001 (celebrity) trending: 2.1M impressions in 5 min' },
      { t: 19, level: 'ERROR', service: 'likes-service', msg: 'ProvisionedThroughputExceededException / ThrottlingException on UpdateItem post_stats pk=post#9001' },
      { t: 20, level: 'WARN', service: 'likes-service', msg: 'retrying UpdateItem pk=post#9001 (SDK backoff)' },
      { t: 21, level: 'INFO', service: 'likes-service', msg: 'other posts: 0 throttles' },
      { t: 24, level: 'INFO', service: 'cloudwatch', msg: 'Contributor Insights: top key post#9001 = 71% of writes' },
    ],
    traces: [{ name: 'POST /posts/9001/like (10:22)', spans: [{ service: 'likes-service', op: 'POST like', start: 0, dur: 820, error: true }, { service: 'dynamodb', op: 'UpdateItem pk=post#9001 (throttled ×3)', start: 4, dur: 800, error: true }] }],
    options: [
      { text: 'The table is out of capacity: switch it to provisioned mode with much higher write limits.', why: 'The table uses about 7,000 write units/s, far below its limits. More table capacity does not raise the limit of one partition.' },
      { text: 'A hot partition: one post gets about 2,900 writes/s, nearly 3x what a single partition can take.', correct: true, why: 'Only post#9001 is throttled, Contributor Insights shows it gets 71% of writes, and table-level usage is modest.' },
      { text: 'The SDK retries failed writes in a tight loop, and those retries are what cause the throttling.', why: 'Retries are a symptom: the first write is throttled before any retry happens, and only one key is affected.' },
      { text: 'DynamoDB is having a regional problem, so writes to every table in the region are throttled.', why: 'Other posts and other tables write fine with no throttling.' },
    ],
    hints: ['Is the whole table throttled, or one key?', 'What is the write limit of a single DynamoDB partition?'],
    rootCause: 'Every like increments a counter on the same item. A partition handles about 1,000 write units per second, so one viral post overloads its partition even though the table is far from its limits.',
    mitigate: ['Buffer likes for hot posts in Redis or a queue and write aggregated counts every second.'],
    prevent: ['Write sharding for counters: spread a hot counter over N items (post#9001#0..9) and sum on read.', 'Batch and aggregate counts asynchronously instead of one write per like.', 'Monitor per-key heat with Contributor Insights.'],
    labs: ['sharding', 'normalization', 'stream-processing'],
  },
  {
    id: 'gc-pauses',
    title: 'p99 latency spikes every few minutes',
    icon: '♻️',
    level: 'Advanced',
    system: 'Search API on the JVM (8 GB heap, 6 instances). Version 4.2 added an in-memory cache of query results.',
    alert: 'TICKET · search-api p99 SLO burn rate 6× · p50 normal',
    start: '09:00',
    panels: [
      [
        { name: 'p50 latency', unit: 'ms', values: series(41, (t, r) => 40 + r() * 6) },
        { name: 'p99 latency', unit: 'ms', values: series(42, (t, r) => (t > 8 && t % 5 === 0 ? 1500 + r() * 300 : 120 + r() * 30)), alarm: 500 },
      ],
      [
        { name: 'Heap used after GC', unit: 'GB', values: series(43, (t, r) => 2 + Math.min(5.6, t * 0.16) + r() * 0.1), alarm: 7 },
        { name: 'GC pause (max)', unit: 'ms', values: series(44, (t, r) => (t > 8 && t % 5 === 0 ? 1400 + r() * 200 : 20 + r() * 10)) },
      ],
    ],
    logs: [
      { t: 0, level: 'INFO', service: 'deploy', msg: 'search-api v4.2 deployed (adds QueryResultCache)' },
      { t: 10, level: 'WARN', service: 'search-api', msg: '[gc] Pause Full (G1 Compaction Pause) 7.1G->6.8G(8.0G) 1432 ms' },
      { t: 15, level: 'WARN', service: 'search-api', msg: '[gc] Pause Full 7.4G->7.1G(8.0G) 1518 ms' },
      { t: 20, level: 'WARN', service: 'search-api', msg: 'QueryResultCache size 1,840,221 entries (no max size configured)' },
      { t: 25, level: 'WARN', service: 'search-api', msg: '[gc] Pause Full 7.7G->7.5G(8.0G) 1690 ms' },
    ],
    traces: [{ name: 'GET /search?q=shoes (09:15)', spans: [{ service: 'search-api', op: 'GET /search', start: 0, dur: 1580 }, { service: 'search-api', op: '(no work recorded: JVM paused)', start: 10, dur: 1500 }, { service: 'opensearch', op: 'query', start: 1520, dur: 35 }] }],
    options: [
      { text: 'OpenSearch got slower after the 4.2 release, and the search API waits on it for seconds.', why: 'The trace shows OpenSearch answering in 35 ms; the time is spent inside our process doing nothing.' },
      { text: 'The new unbounded query cache fills the heap, and full GC pauses freeze each process for about 1.5 s.', correct: true, why: 'Heap after GC grows steadily since v4.2, the cache has no size limit, full GC pauses of 1.4–1.7 s line up exactly with the p99 spikes, and p50 is unaffected.' },
      { text: 'Packet loss between the API and OpenSearch makes some requests wait for TCP retransmits.', why: 'It would not line up with GC pauses or grow with heap usage.' },
      { text: 'Six instances are too few for the peak traffic, so requests queue on busy servers and time out.', why: 'p50 is fine and CPU is not the bottleneck; adding instances only delays each one filling its heap.' },
    ],
    hints: ['p50 is fine but p99 spikes at a regular rhythm. What runs periodically?', 'Look at heap after GC over time.'],
    rootCause: 'The new query-result cache has no maximum size, so retained memory grows until the heap is nearly full. The collector then runs long full compacting pauses that stop every thread for about 1.5 s; requests that arrive during a pause see that delay, which shows up as p99 spikes.',
    mitigate: ['Roll back or disable the cache with a feature flag; rolling restarts buy time.'],
    prevent: ['Bound in-process caches (max entries or bytes, LRU, TTL) or use an external cache.', 'Alert on heap after GC and GC pause time.', 'Load test long enough to reach steady-state memory.'],
    labs: ['cache-eviction', 'observability', 'gc-pauses'],
  },
  {
    id: 'poison-message',
    title: 'New orders are missing from search',
    icon: '☠️',
    level: 'Intermediate',
    system: 'Orders DB → CDC (Debezium) → Kafka topic orders.changes → indexer consumer group → OpenSearch.',
    alert: 'TICKET · indexer consumer lag 180,000 messages and growing',
    start: '10:00',
    panels: [
      [{ name: 'Consumer lag (messages)', unit: '', values: series(51, (t, r) => (t < 7 ? 20 + r() * 20 : (t - 7) * 6000 + r() * 500)), alarm: 10000 }],
      [
        { name: 'Indexer restarts', unit: '/min', values: series(52, (t, r) => (t < 7 ? 0 : 6)) },
        { name: 'Docs indexed/s', unit: '/s', values: series(53, (t, r) => (t < 7 ? 100 + r() * 10 : 0)) },
      ],
    ],
    logs: [
      { t: 7, level: 'ERROR', service: 'indexer', msg: 'Failed to deserialize record at partition 3 offset 88123: unknown enum value "GIFT_CARD" for field payment_type' },
      { t: 7, level: 'ERROR', service: 'indexer', msg: 'consumer crashed; restarting (attempt 1)' },
      { t: 8, level: 'ERROR', service: 'indexer', msg: 'Failed to deserialize record at partition 3 offset 88123 (attempt 7)' },
      { t: 6, level: 'INFO', service: 'deploy', msg: 'orders-service v8.0: adds payment_type GIFT_CARD' },
      { t: 12, level: 'WARN', service: 'indexer', msg: 'partition 3 stuck at offset 88123; other partitions owned by the same consumer also stalled after rebalance' },
    ],
    traces: [],
    options: [
      { text: 'OpenSearch is rejecting the indexer\'s writes, so the consumer keeps retrying the same batch.', why: 'The indexer never reaches OpenSearch: it crashes while reading the record.' },
      { text: 'A poison message: the indexer cannot parse a new enum value and crashes on the same offset forever.', correct: true, why: 'Lag grows from 10:07, the indexer restarts every 10 seconds on partition 3 offset 88123, and the producer deployed a new enum value at 10:06.' },
      { text: 'The Kafka brokers are out of disk and have stopped accepting change events from Debezium.', why: 'Producers keep writing (lag grows), so the brokers accept data.' },
      { text: 'The consumer group is too small for the write rate; add members to work through the backlog.', why: 'More consumers would crash on the same record; the problem is one bad message, not throughput.' },
    ],
    hints: ['When did lag start growing, and what was deployed just before?', 'Is the indexer making any progress at all?'],
    rootCause: 'The producer added a new enum value without a compatible schema change. The indexer cannot deserialize that record, crashes, restarts and reads the same record again, a crash loop that stops all progress on the partition.',
    mitigate: ['Deploy an indexer that tolerates unknown values, or skip the offset and park the record for replay.'],
    prevent: ['Send records that fail repeatedly to a dead-letter topic instead of crashing.', 'Schema registry with compatibility checks in CI (backward and forward compatible changes).', 'Alert on consumer lag and on crash loops.'],
    labs: ['kafka', 'message-queue', 'cdc'],
  },
  {
    id: 'cert-expiry',
    title: 'All calls to the fraud service fail at midnight',
    icon: '🔒',
    level: 'Beginner',
    system: 'Payments API → internal fraud-scoring service over mutual TLS (certificate issued manually a year ago).',
    alert: 'PAGE · payments-api fraud checks failing 100% · since 00:00',
    start: '23:50',
    panels: [
      [
        { name: 'Fraud check success', unit: '%', values: series(61, (t, r) => (t < 10 ? 99.9 : t < 33 ? 0 : 99.9)), alarm: 99 },
        { name: 'Payments approved/s', unit: '/s', values: series(62, (t, r) => (t < 10 ? 120 + r() * 10 : t < 33 ? 4 + r() * 2 : 118 + r() * 10)) },
      ],
    ],
    logs: [
      { t: 10, level: 'ERROR', service: 'payments-api', msg: 'x509: certificate has expired or is not yet valid: current time 00:00:04 is after 00:00:00 (fraud.internal)' },
      { t: 10, level: 'WARN', service: 'payments-api', msg: 'fraud check unavailable → failing closed (declining payment)' },
      { t: 30, level: 'INFO', service: 'security', msg: 'new certificate for fraud.internal issued and deployed' },
    ],
    traces: [{ name: 'POST /payments (00:02)', spans: [{ service: 'payments-api', op: 'POST /payments', start: 0, dur: 25, error: true }, { service: 'fraud', op: 'TLS handshake', start: 3, dur: 5, error: true }] }],
    options: [
      { text: 'The fraud service crashed at midnight, and its instances are no longer answering requests.', why: 'Requests fail during the TLS handshake, before reaching the service; it is healthy.' },
      { text: 'The fraud service\'s TLS certificate expired at midnight, so every mutual TLS handshake fails.', correct: true, why: 'The failure starts exactly at 00:00 and the log says the certificate has expired.' },
      { text: 'Clock drift on the payments servers makes them reject the fraud service\'s certificate as not yet valid.', why: 'The clocks are right; the certificate\'s validity ended at 00:00.' },
      { text: 'A batch job that starts at midnight overloaded the fraud service, so calls to it time out.', why: 'Traffic did not change, and success dropped to 0 instantly. Overload shows rising latency first, not handshake errors.' },
    ],
    hints: ['The failure began at exactly 00:00. What is time-based?', 'Read the first error line.'],
    rootCause: 'A manually issued certificate reached its expiry time. Every mutual TLS handshake to the fraud service failed, and the payments API failed closed, declining payments.',
    mitigate: ['Issue and deploy a new certificate.'],
    prevent: ['Automated issuance and renewal (ACM, cert-manager, a private CA with short-lived certificates).', 'Alert 30, 14 and 7 days before any certificate expires.', 'Decide deliberately whether to fail open or closed when the fraud check is unavailable, and test it.'],
    labs: ['https-mitm', 'circuit-breaker'],
  },
  {
    id: 'replica-lag',
    title: 'Users see their old profile after saving',
    icon: '🕰️',
    level: 'Intermediate',
    system: 'Profile API: writes to the MySQL primary, reads from 3 replicas behind a reader endpoint.',
    alert: 'TICKET · support: "my changes disappear after saving" (×140 today)',
    start: '14:00',
    panels: [
      [
        { name: 'Replica lag', unit: 's', values: series(71, (t, r) => (t < 8 ? 0.2 + r() * 0.3 : t < 30 ? 30 + (t - 8) * 4 + r() * 3 : 0.3 + r() * 0.2)), alarm: 5 },
        { name: 'Replica CPU', unit: '%', values: series(72, (t, r) => (t < 8 ? 25 + r() * 5 : t < 30 ? 92 + r() * 5 : 24 + r() * 5)) },
      ],
      [{ name: 'Primary writes/s', unit: '/s', values: series(73, (t, r) => 800 + r() * 50) }],
    ],
    logs: [
      { t: 8, level: 'INFO', service: 'analytics', msg: 'nightly export moved to 14:00: SELECT … FROM profiles JOIN activity … (running on replica-2)' },
      { t: 12, level: 'WARN', service: 'mysql', msg: 'replica-2: Seconds_Behind_Source = 46' },
      { t: 20, level: 'INFO', service: 'profile-api', msg: 'PUT /profile 200 (primary) → GET /profile 200 (replica-2, stale)' },
      { t: 30, level: 'INFO', service: 'analytics', msg: 'export finished; query time 22 min' },
    ],
    traces: [],
    options: [
      { text: 'Writes are being lost: the primary acknowledges the update but does not keep it.', why: 'The primary has the new data; reads come from a replica that is behind.' },
      { text: 'A long analytics query made one replica fall behind, so reads routed to it return old profile data.', correct: true, why: 'Replica lag rose to minutes while the export ran on that replica, then dropped back as soon as it finished.' },
      { text: 'The browser or the CDN caches the old profile response, so users keep seeing stale data.', why: 'The server logs show the stale response coming from the replica.' },
      { text: 'The primary is overloaded and applies writes late, so every reader sees old data for a while.', why: 'Primary writes are steady; it is the replica that is busy.' },
    ],
    hints: ['Where do reads go after a write?', 'What made one replica busy at 14:08?'],
    rootCause: 'A heavy analytics export ran on a serving replica. Replication applied changes slowly while the replica was saturated, so lag grew to minutes. Users who read right after writing were routed to that replica and saw their old data.',
    mitigate: ['Stop or move the export; take the lagging replica out of the reader pool.'],
    prevent: ['Read-your-writes: read from the primary (or a caught-up replica) for a short time after a user writes.', 'Run analytics on a dedicated replica or the warehouse, never on serving replicas.', 'Remove replicas from the pool automatically when lag passes a threshold.'],
    labs: ['replication', 'cap-theorem'],
  },
];

export interface Postmortem {
  id: string;
  company: string;
  title: string;
  date: string;
  duration: string;
  summary: string;
  trigger: string;
  spread: string;
  recovery: string;
  lessons: string[];
  labs: string[];
  source: [string, string];
  questions: InterviewQA[];
}

const q = (question: string, a: string): InterviewQA => ({ q: question, a });

export const POSTMORTEMS: Postmortem[] = [
  {
    id: 'aws-s3-2017',
    company: 'AWS',
    title: 'Amazon S3 outage in us-east-1',
    date: '28 February 2017',
    duration: 'About 4 hours (9:37 to 13:54 PST)',
    summary: 'An engineer debugging the S3 billing system ran an established playbook command with a wrong input. It removed far more servers than intended, including the index and placement subsystems that every S3 request depends on.',
    trigger: 'A human typo in a command that removes capacity.',
    spread: 'Both subsystems needed a full restart, which had not been done in the largest regions for years and took much longer than expected. Services that depend on S3 (EC2 launches, EBS snapshots, Lambda, even the AWS status dashboard) were affected.',
    recovery: 'Index subsystem back by 13:18, placement by 13:54; dependent services then worked through backlogs.',
    lessons: ['Tools must refuse dangerous inputs: remove capacity slowly and never below a minimum.', 'Practice restarts of critical subsystems; recovery that is never exercised is slow.', 'Split large services into cells to reduce blast radius and speed recovery.', 'Your status page must not depend on the thing that is down.'],
    labs: ['multi-region', 'observability', 'ci-cd'],
    source: ['AWS: summary of the Amazon S3 service disruption', 'https://aws.amazon.com/message/41926/'],
    questions: [q('What guardrail would have prevented the S3 outage?', 'The capacity-removal tool should remove capacity slowly and refuse to take any subsystem below its minimum required capacity, which is exactly what AWS added. More generally: make operational tools validate inputs, limit blast radius and require confirmation for large changes.'), q('Why did recovery take hours?', 'The index and placement subsystems had to be fully restarted, which had not happened in years at that scale, and safety checks on the metadata took long. Untested recovery paths are slow; cells make recovery smaller and testable.')],
  },
  {
    id: 'github-2018',
    company: 'GitHub',
    title: 'Network partition leads to a cross-coast database failover',
    date: '21 October 2018',
    duration: '24 hours 11 minutes of degraded service',
    summary: 'Replacing failing optical equipment cut connectivity between the US East Coast hub and the primary East Coast data center for 43 seconds. Orchestrator, which manages MySQL failover using Raft, promoted West Coast primaries during that window.',
    trigger: 'A 43-second network partition during routine maintenance.',
    spread: 'Both coasts now had writes the other did not. Applications on the East Coast could not cope with cross-country write latency, so the site was degraded. GitHub chose to protect data integrity: it paused webhooks and Pages builds, restored from backups and let replication catch up.',
    recovery: 'Restoring terabytes from remote backups took hours; replicas caught up more slowly than estimated (it followed a decay curve, not a straight line) as daily traffic grew.',
    lessons: ['Automated failover must match what the application can actually run with (latency, topology).', 'A short partition can create a long incident when both sides accept writes.', 'Measure how long restores from backup really take at full size.', 'Choosing consistency over availability can be the right call; say so explicitly.'],
    labs: ['raft', 'replication', 'cap-theorem', 'multi-region'],
    source: ['GitHub: October 21 post-incident analysis', 'https://github.blog/news-insights/company-news/oct21-post-incident-analysis/'],
    questions: [q('Why did a 43-second partition cause a day-long outage?', 'Failover promoted primaries on the other coast during the partition, so each side had writes the other lacked. Reconciling them safely required restoring from backups and replaying, which took many hours. Fast automatic failover across regions trades a short outage for possible split-brain and a long recovery.'), q('What would you change in such a failover setup?', 'Keep automatic failover within a region, require human approval or stricter conditions for cross-region promotion, make applications tolerate the resulting topology, and rehearse full-cluster restores.')],
  },
  {
    id: 'cloudflare-2019',
    company: 'Cloudflare',
    title: 'A regular expression takes down the network',
    date: '2 July 2019',
    duration: '27 minutes',
    summary: 'A new WAF managed rule contained a regular expression that backtracked enormously. It was pushed to every server at once and drove the CPUs that serve HTTP and HTTPS to nearly 100%, causing 502 errors worldwide.',
    trigger: 'A rule change deployed globally in one step, as the WAF process allowed.',
    spread: 'Every edge server ran the same rule, so the whole network was affected within seconds.',
    recovery: 'Engineers disabled the WAF globally, then re-enabled it once the rule was fixed.',
    lessons: ['Stage every change, including configuration and rules, with canaries and automatic rollback.', 'Put CPU limits on rule evaluation; prefer regex engines with linear-time guarantees.', 'Keep an emergency kill switch that does not depend on the failing system.'],
    labs: ['ci-cd', 'backpressure', 'circuit-breaker'],
    source: ['Cloudflare: details of the July 2, 2019 outage', 'https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/'],
    questions: [q('How do you safely deploy configuration that runs on every server?', 'Treat it like code: test it (including performance tests on pathological inputs), roll it out to a small canary set first, watch CPU and error metrics, and roll forward in stages with automatic rollback. Have a global kill switch.'), q('How can one regular expression use 100% CPU?', 'Backtracking regex engines try every way to match patterns like .*.*=.* against a long input, and the number of ways grows very fast with input length. Cloudflare moved to engines with linear-time guarantees and limits on CPU per request. In an interview, mention that untrusted input plus a backtracking regex is a known denial-of-service risk (ReDoS).')],
  },
  {
    id: 'roblox-2021',
    company: 'Roblox',
    title: '73-hour outage from Consul contention',
    date: '28–31 October 2021',
    duration: '73 hours',
    summary: 'Roblox relies on HashiCorp Consul for service discovery and configuration. Enabling a relatively new streaming feature under unusually high read and write load caused heavy contention, and the load also triggered a pathological performance issue in BoltDB, Consul\'s storage engine.',
    trigger: 'A new feature in a core coordination system, under unusual load.',
    spread: 'Almost every service depends on Consul, so when it became unhealthy the whole platform went down. Monitoring and tooling also depended on it, which slowed diagnosis.',
    recovery: 'Engineers disabled the streaming feature on all Consul systems, added a process that stopped slow leaders from staying elected, and later compacted BoltDB with HashiCorp. Players were let back in gradually using DNS steering.',
    lessons: ['A coordination service that everything depends on is a single point of failure: isolate it and limit what depends on it.', 'Roll out new features of critical infrastructure gradually and with a quick way back.', 'Observability must not depend on the system it observes.', 'Bring traffic back gradually after a full outage.'],
    labs: ['raft', 'observability', 'backpressure'],
    source: ['Roblox: return to service, 10/28–10/31 2021', 'https://about.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021'],
    questions: [q('What is the risk of a shared coordination service like Consul or ZooKeeper?', 'It becomes a hidden single point of failure: discovery, config and locks for every service go through it. Keep its load low (cache reads, avoid chatty clients), separate clusters per domain, and make services survive its short outages with cached data.'), q('Why did it take Roblox 73 hours to recover?', 'The cause was hard to see: the telemetry that would have shown it depended on Consul itself, and there were two problems at once (contention in the new streaming feature and a slow BoltDB freelist). After the fix, a cold start of every service and the returning players had to be managed carefully, so access was opened in stages.')],
  },
  {
    id: 'facebook-2021',
    company: 'Meta',
    title: 'Facebook, Instagram and WhatsApp disappear from the internet',
    date: '4 October 2021',
    duration: 'Several hours; services were back the same day',
    summary: 'During routine maintenance, a command meant to assess global backbone capacity took down all backbone connections. An audit tool that should have stopped it had a bug.',
    trigger: 'A maintenance command plus a bug in the safety check that should have blocked it.',
    spread: 'DNS servers that could no longer reach data centers withdrew their BGP announcements, as designed, so the rest of the internet could not find Facebook. Internal tools also depended on the same DNS and network, and secure physical access slowed onsite fixes.',
    recovery: 'Engineers restored the backbone onsite, then brought services back carefully to avoid power and cache surges, helped by their "storm" drills.',
    lessons: ['Safety tooling needs its own tests: a broken guardrail is worse than a visible gap.', 'Out-of-band access and emergency tools must not depend on the production network or DNS.', 'Health checks that withdraw service can turn a partial failure into a total one.', 'Practice large-scale recovery (storm drills).'],
    labs: ['request-lifecycle', 'multi-region', 'observability'],
    source: ['Meta engineering: more details about the October 4 outage', 'https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/'],
    questions: [q('Why did DNS servers withdraw themselves, and what is the lesson?', 'They were designed to stop announcing themselves if they could not reach data centers, a sensible local health rule. When the whole backbone was down, every DNS server did it at once, making the outage total and hiding healthy parts. Health-based removal needs limits (never remove everything) and a way to override.'), q('Why was it hard for engineers to fix the outage quickly?', 'The internal tools they would normally use depended on the same network and DNS that were down, so remote fixes were impossible. Engineers had to go onsite, and the data centers are hard to get into by design. Emergency access paths must be independent of production and rehearsed.')],
  },
  {
    id: 'crowdstrike-2024',
    company: 'CrowdStrike',
    title: 'A content update crashes Windows machines worldwide',
    date: '19 July 2024',
    duration: 'Defective update live 04:09–05:27 UTC; recovery of affected machines took days',
    summary: 'A Rapid Response Content update for the Falcon Windows sensor (Channel File 291) passed a buggy content validator. When loaded, it caused an out-of-bounds memory read in the sensor and crashed Windows hosts.',
    trigger: 'A configuration-style content update deployed to all sensors at once.',
    spread: 'The sensor runs at the kernel level on many machines, so the crash took down hosts directly; many needed manual recovery.',
    recovery: 'The update was reverted after 78 minutes; machines that had crashed needed fixes, often hands-on.',
    lessons: ['Content and configuration updates need staged, canary rollouts just like code.', 'Validators and parsers must handle unexpected input safely (fuzzing, bounds checks).', 'Give customers control over when updates reach their fleets.'],
    labs: ['ci-cd', 'observability'],
    source: ['CrowdStrike: preliminary post incident review', 'https://www.crowdstrike.com/en-us/blog/falcon-content-update-preliminary-post-incident-report/'],
    questions: [q('How would you roll out updates to millions of devices safely?', 'Stage them: internal fleet, then a small canary percentage, then growing waves, with automatic health signals (crash rates) that stop the rollout. Test parsers with fuzzing, keep a fast rollback, and let customers choose update rings.'), q('Why did a bad data file crash the whole operating system?', 'The sensor runs as a kernel driver. An out-of-bounds read in user space crashes one process; in the kernel it crashes the machine, and because the driver loads at boot, machines kept crashing on restart. Code that runs with that much privilege needs the strictest input validation and the slowest, most staged rollouts.')],
  },
  {
    id: 'aws-dynamodb-2025',
    company: 'AWS',
    title: 'DynamoDB DNS race condition in us-east-1',
    date: '19–20 October 2025',
    duration: 'About 14.5 hours end to end (11:48 PM to 2:20 PM PDT)',
    summary: 'A latent race condition between two instances of DynamoDB\'s DNS automation (the DNS Enactors) let a delayed, older plan overwrite a newer one, then a clean-up step deleted it, leaving the regional endpoint with an empty DNS record.',
    trigger: 'A rare timing interaction in automation designed for resilience.',
    spread: 'Everything that resolved dynamodb.us-east-1.amazonaws.com failed, including internal AWS services. EC2\'s droplet lease manager could not keep up after DynamoDB returned and entered congestive collapse; NLB health checks then flapped and removed capacity.',
    recovery: 'DNS was restored manually by 2:25 AM; EC2 needed throttling and selective restarts; NLB automatic failover was disabled to bring capacity back.',
    lessons: ['Check that a plan is still newest at the moment you apply it, not only when you start (stale checks cause races).', 'Recovery paths can collapse under backlog: throttle work by queue size.', 'Limit how much capacity automatic health checks may remove (velocity control).', 'Critical internal dependencies on one regional service widen the blast radius.'],
    labs: ['distributed-lock', 'request-lifecycle', 'backpressure'],
    source: ['AWS: summary of the DynamoDB service disruption in us-east-1', 'https://aws.amazon.com/message/101925/'],
    questions: [q('What is congestive collapse and how do you prevent it?', 'When a system recovering from an outage has so much queued work that tasks time out and are retried before finishing, it makes no progress at all. Prevent it with admission control (throttle by queue size), backoff, and processing work in priority order; AWS restarted hosts and throttled incoming work to recover.'), q('What race condition caused the empty DNS record?', 'Two automation workers applied DNS plans. One was delayed, and by the time it applied an older plan, the other had applied a newer one and then cleaned up old plans, deleting the plan now in use. The check "is my plan newer?" was done once at the start and was stale by the time of the write. Fix: check and write atomically (compare-and-set) or use fencing tokens.')],
  },
];
