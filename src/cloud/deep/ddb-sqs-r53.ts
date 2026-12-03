import { kv, list, objTable, stats, table } from '../../engine/panels';
import { bytes, fnv1a, num, rid } from '../../engine/sim/util';
import type { PacketSpec, Tracer } from '../../engine/tracer';
import { defineLab, type Ctx, type Input, type KvEntry, type ListItem } from '../../engine/types';
import { edges, n } from '../../labs/common';

/* ================================================================== */
/* DynamoDB: partitions, capacity units, throttling, GSI              */
/* ================================================================== */

interface Item {
  customerId: string;
  orderId: string;
  status: string;
  amount: number;
}
interface DdbWorld {
  items: Item[];
  gsi: boolean;
  consumed: { rcu: number; wcu: number; throttled: number };
  log: ListItem[];
}

const PARTS = 4;
const partOf = (pk: string) => fnv1a(pk) % PARTS;
const sizeKb = (it: Item) => Math.max(1, Math.ceil(bytes(JSON.stringify(it)) / 1024));
const seed = (): Item[] =>
  ['asha', 'ben', 'chen', 'dara', 'eve'].flatMap((c, k) =>
    [1, 2].map((o) => ({ customerId: c, orderId: `2026-12-0${o}#${100 + k * 10 + o}`, status: o === 1 ? 'SHIPPED' : 'PENDING', amount: 500 + k * 100 + o })),
  );

export const dynamoLab = defineLab({
  id: 'dynamodb',
  title: 'DynamoDB: partition keys, capacity, throttling, indexes',
  category: 'Databases',
  topics: [],
  summary: 'An Orders table with partition key customerId and sort key orderId, spread over 4 partitions by hashing the partition key. Every request shows which partition it hits and how many capacity units it costs. Burst a hot key against provisioned capacity to see throttling, and compare Query, Scan and a GSI.',
  learn: [],
  tryThis: ['Query one customer: cheap, one partition.', 'Scan the table: reads everything, every partition.', 'Query by status without a GSI (not possible), create the GSI, try again.', 'Set capacity to provisioned 10 WCU and burst 50 writes to one customer.'],
  nodes: [n('app', 'App', 'server', 0, 50), n('router', 'Request router', 'router', 30, 50, 'hash(partition key)'), ...Array.from({ length: PARTS }, (_, k) => n(`p${k}`, `Partition ${k}`, 'shard', 92, (k / (PARTS - 1)) * 100))],
  edges: [{ from: 'app', to: 'router' }, ...Array.from({ length: PARTS }, (_, k) => ({ from: 'router', to: `p${k}` }))],
  settings: [{ name: 'mode', label: 'Capacity mode', type: 'select', options: ['on-demand', 'provisioned: 10 WCU / 10 RCU'] }],
  init: (): DdbWorld => ({ items: seed(), gsi: false, consumed: { rcu: 0, wcu: 0, throttled: 0 }, log: [] }),
  view: (w) => {
    const sorted = [...w.items].sort((a, b) => partOf(a.customerId) - partOf(b.customerId) || a.customerId.localeCompare(b.customerId) || a.orderId.localeCompare(b.orderId));
    return {
      panels: [
        table('🗂️ Orders table (PK customerId · SK orderId)', ['partition', 'customerId', 'orderId', 'status', 'amount', 'size'], sorted.map((i) => [`P${partOf(i.customerId)}`, i.customerId, i.orderId, i.status, i.amount, `${sizeKb(i)} KB`]), sorted.map((i) => `${i.customerId}#${i.orderId}`), 'Items with the same partition key live together, sorted by the sort key.', true),
        stats('📊 Capacity consumed', { 'read units': w.consumed.rcu, 'write units': w.consumed.wcu, 'throttled requests': w.consumed.throttled, 'GSI status-index': w.gsi ? 'ACTIVE' : 'none' }, { 'throttled requests': w.consumed.throttled ? 'err' : 'ok' }),
        list('📜 Requests', w.log.slice(0, 12)),
      ],
      nodes: Object.fromEntries(Array.from({ length: PARTS }, (_, k) => [`p${k}`, { badge: `${w.items.filter((i) => partOf(i.customerId) === k).length} items`, tone: 'db' as const }])),
    };
  },
  actions: [
    {
      id: 'put',
      label: 'PutItem',
      kind: 'primary',
      fields: [
        { name: 'cust', label: 'customerId', default: 'asha' },
        { name: 'amount', label: 'amount', type: 'number', default: '799' },
      ],
      run: (t, w, i) => {
        const it: Item = { customerId: i.cust, orderId: `2026-12-03#${rid(3)}`, status: 'PENDING', amount: num(i.amount, 799) };
        const p = partOf(it.customerId);
        const wcu = sizeKb(it) * (w.gsi ? 2 : 1);
        t.send('app', 'router', `PutItem ${it.customerId} / ${it.orderId}`, { tone: 'db', ms: 2, detail: it });
        t.work('router', `hash("${it.customerId}") % ${PARTS} = ${p}`, { caption: 'The partition key alone decides where the item lives. Good keys spread traffic evenly.' });
        w.items.push(it);
        w.consumed.wcu += wcu;
        w.log.unshift({ key: rid(), text: `PutItem ${it.customerId} → P${p}`, meta: `${wcu} WCU`, tone: 'db' });
        t.call('router', `p${p}`, 'write (replicated to 3 AZs)', `OK · ${wcu} WCU`, { tone: 'db', ms: 5, caption: `1 write unit per 1 KB of item.${w.gsi ? ' The GSI is updated too, which costs another write unit.' : ''}` });
      },
    },
    {
      id: 'query',
      label: 'Query one customer',
      fields: [{ name: 'cust', label: 'customerId', default: 'asha' }],
      run: (t, w, i) => {
        const p = partOf(i.cust);
        const hits = w.items.filter((x) => x.customerId === i.cust);
        const kb = hits.reduce((s, x) => s + bytes(JSON.stringify(x)), 0) / 1024;
        const rcu = Math.max(0.5, Math.ceil(kb / 4) * 0.5);
        w.consumed.rcu += rcu;
        w.log.unshift({ key: rid(), text: `Query customerId=${i.cust} → ${hits.length} items`, meta: `${rcu} RCU`, tone: 'ok' });
        t.send('app', 'router', `Query customerId = "${i.cust}"`, { tone: 'db', ms: 2 });
        t.call('router', `p${p}`, 'read item collection', `${hits.length} items · ${rcu} RCU`, { tone: 'db', ms: 4, caption: 'Query touches exactly one partition and reads only that customer’s items, already sorted by orderId. Eventually consistent reads cost 0.5 RCU per 4 KB.' });
      },
    },
    {
      id: 'scan',
      label: 'Scan the whole table',
      kind: 'ghost',
      run: (t, w) => {
        const kb = w.items.reduce((s, x) => s + bytes(JSON.stringify(x)), 0) / 1024;
        const rcu = Math.ceil(kb / 4) * 0.5 + PARTS * 0.5;
        w.consumed.rcu += rcu;
        w.log.unshift({ key: rid(), text: `Scan → ${w.items.length} items`, meta: `${rcu} RCU`, tone: 'warn' });
        t.send('app', 'router', 'Scan Orders', { tone: 'db', ms: 2 });
        t.many(
          Array.from({ length: PARTS }, (_, k) => ['router', `p${k}`, 'read every item', 'db', 'all items'] as PacketSpec),
          { ms: 20, tone: 'warn', caption: `Scan reads every partition and every item, then filters. Here ${rcu} RCU; on a 100 GB table it would read 100 GB. Design keys so you Query instead.` },
        );
      },
    },
    {
      id: 'bystatus',
      label: 'Find all PENDING orders',
      run: (t, w) => {
        t.send('app', 'router', w.gsi ? 'Query status-index: status = "PENDING"' : 'Query status = "PENDING" ?', { tone: 'db', ms: 2 });
        if (!w.gsi) {
          t.reply('router', 'app', '400 ValidationException', { ms: 2, caption: 'status is not a key of the table, so Query cannot use it. Your options: Scan with a filter (expensive) or add a global secondary index on status.' });
          return;
        }
        const hits = w.items.filter((x) => x.status === 'PENDING');
        w.consumed.rcu += Math.ceil(hits.length / 8) * 0.5 || 0.5;
        t.call('router', `p${partOf('PENDING')}`, 'GSI partition for "PENDING"', `${hits.length} items`, { tone: 'db', ms: 4, caption: 'The GSI is a second copy of the data keyed by status, kept up to date asynchronously. Queries on it are cheap; writes now cost more.' });
      },
    },
    {
      id: 'gsi',
      label: 'Create GSI on status',
      kind: 'ghost',
      run: (t, w) => {
        w.gsi = true;
        t.call('app', 'router', 'UpdateTable: add GSI status-index (PK status)', 'CREATING → ACTIVE', { tone: 'db', ms: 2000, caption: 'DynamoDB backfills the index from existing items. Plan indexes from your access patterns up front.' });
      },
    },
    {
      id: 'hot',
      label: 'Burst: 50 writes in 1 s to one customer',
      kind: 'danger',
      fields: [{ name: 'cust', label: 'customerId', default: 'celebrity' }],
      run: (t, w, i) => {
        const provisioned = i.mode.startsWith('provisioned');
        const p = partOf(i.cust);
        const burst = provisioned ? 10 + 20 : 50;
        const ok = Math.min(50, burst);
        const throttled = 50 - ok;
        for (let k = 0; k < ok; k++) w.items.length < 60 && w.items.push({ customerId: i.cust, orderId: `2026-12-03#h${k}`, status: 'PENDING', amount: 1 });
        w.consumed.wcu += ok;
        w.consumed.throttled += throttled;
        t.many(
          Array.from({ length: 10 }, () => ['app', 'router', `PutItem ${i.cust}`, 'db'] as PacketSpec),
          { ms: 10, caption: '50 writes per second for the same partition key.' },
        );
        t.many(
          Array.from({ length: 6 }, (_, k) => ['router', `p${p}`, 'write', k < 6 * (ok / 50) ? 'db' : 'err', k < 6 * (ok / 50) ? 'OK' : 'throttled'] as PacketSpec),
          {
            ms: 1000,
            tone: throttled ? 'warn' : 'db',
            caption: provisioned
              ? `Provisioned 10 WCU: about 30 writes succeed (10/s plus saved burst capacity), ${throttled} get ProvisionedThroughputExceededException. The SDK retries with backoff.`
              : 'On-demand absorbs the burst. Note: one partition still caps at about 1,000 WCU/s, so a single very hot key can be throttled even on-demand.',
          },
        );
        w.log.unshift({ key: rid(), text: `burst on ${i.cust} → ${ok} ok, ${throttled} throttled`, tone: throttled ? 'err' : 'ok' });
      },
    },
  ],
});

/* ================================================================== */
/* SQS: visibility timeout, retries, dead-letter queue (live)         */
/* ================================================================== */

interface Msg {
  id: string;
  body: string;
  receives: number;
  invisibleUntil: number;
  holder?: string;
}
interface SqsWorld {
  queue: Msg[];
  dlq: Msg[];
  done: ListItem[];
  seq: number;
}

function receive(t: Tracer, w: SqsWorld, who: 'ca' | 'cb', i: Input, ctx: Ctx): Msg | null {
  const vt = num(i.vt, 20);
  const max = num(i.max, 3);
  const now = ctx.now();
  t.send(who, 'q', 'ReceiveMessage (WaitTimeSeconds=20)', { ms: 5, caption: 'Long polling: if the queue is empty the call waits up to 20 s instead of returning empty immediately.' });
  for (const m of [...w.queue]) {
    if (m.invisibleUntil > now) continue;
    if (m.receives >= max) {
      w.queue.splice(w.queue.indexOf(m), 1);
      w.dlq.push(m);
      t.send('q', 'dlq', `move ${m.id} to DLQ (received ${m.receives}×)`, { tone: 'err', ms: 2, caption: `maxReceiveCount is ${max}: the message failed too often, so the redrive policy moves it to the dead-letter queue.` });
      continue;
    }
    m.receives++;
    m.invisibleUntil = now + vt * 1000;
    m.holder = who;
    t.reply('q', who, `${m.id} "${m.body}" (receive #${m.receives})`, { tone: 'event', ms: 5, caption: `The message is now invisible to other consumers for the ${vt} s visibility timeout. If it is not deleted in time, it reappears.` });
    return m;
  }
  t.reply('q', who, 'no messages', { ms: 20000, caption: 'Nothing visible right now (empty, or every message is in flight).' });
  return null;
}

export const sqsLab = defineLab({
  id: 'sqs',
  title: 'SQS: visibility timeout, retries and dead-letter queues',
  category: 'Application integration',
  topics: [],
  summary: 'Two consumers work through a queue. A received message is hidden for the visibility timeout; deleting it marks success. If a consumer crashes, the message reappears (live, on the real clock) for another consumer. After too many receives it moves to the dead-letter queue.',
  learn: [],
  tryThis: ['Send 3 messages; consumer A receives and deletes one.', 'Consumer A receives one and crashes: wait for the timeout (⏩ +60 s) and let B receive it.', 'Keep crashing on the same message until it lands in the DLQ.'],
  nodes: [n('prod', 'Producer', 'server', 0, 50, 'SendMessage'), n('q', 'SQS queue', 'queue', 42, 50, 'orders'), n('ca', 'Consumer A', 'worker', 92, 8), n('cb', 'Consumer B', 'worker', 92, 92), n('dlq', 'Dead-letter queue', 'queue', 42, 100, 'orders-dlq')],
  edges: [...edges('prod-q', 'q-ca', 'q-cb'), { from: 'q', to: 'dlq', dashed: true, label: 'redrive' }],
  settings: [
    { name: 'vt', label: 'Visibility timeout (s)', type: 'number', default: '20' },
    { name: 'max', label: 'maxReceiveCount', type: 'number', default: '3' },
  ],
  init: (): SqsWorld => ({ queue: [], dlq: [], done: [], seq: 0 }),
  view: (w, ctx) => {
    const now = ctx.now();
    const entries: KvEntry[] = w.queue.map((m) => ({
      key: m.id,
      value: `"${m.body}" · received ${m.receives}×`,
      expiresAt: m.invisibleUntil > now ? m.invisibleUntil : undefined,
      ttlTotal: num(ctx.settings.vt, 20) * 1000,
      meta: m.invisibleUntil > now ? `IN FLIGHT with consumer ${m.holder === 'ca' ? 'A' : 'B'} · reappears when the bar runs out` : 'VISIBLE: any consumer can receive it',
      tone: m.invisibleUntil > now ? 'warn' : 'event',
    }));
    return {
      panels: [
        kv('📬 Queue: orders', entries, 'The countdown is the visibility timeout of in-flight messages.'),
        list('☠️ Dead-letter queue', w.dlq.map((m) => ({ key: m.id, text: `${m.id} "${m.body}"`, meta: `failed ${m.receives}×`, tone: 'err' as const }))),
        list('✅ Processed', w.done.slice(0, 10)),
        stats('📊 Counts', { visible: w.queue.filter((m) => m.invisibleUntil <= now).length, 'in flight': w.queue.filter((m) => m.invisibleUntil > now).length, DLQ: w.dlq.length }),
      ],
    };
  },
  tick: (w, ctx) => {
    for (const m of w.queue)
      if (m.holder && m.invisibleUntil <= ctx.now()) {
        ctx.log(`👀 ${m.id} visibility timeout expired: visible again (no DeleteMessage received)`, 'warn');
        m.holder = undefined;
      }
  },
  actions: [
    {
      id: 'send',
      label: 'Send 3 messages',
      kind: 'primary',
      run: (t, w) => {
        const ms = ['order 1001', 'order 1002', 'order 1003'].map((b) => ({ id: `m${++w.seq}`, body: b, receives: 0, invisibleUntil: 0 }));
        w.queue.push(...ms);
        t.many(ms.map((m) => ['prod', 'q', `SendMessage "${m.body}"`, 'event'] as PacketSpec), { ms: 10, caption: 'Messages are stored redundantly across AZs. Standard queues do not guarantee order; FIFO queues do.' });
      },
    },
    {
      id: 'ok',
      label: 'Consumer A: receive, process, delete',
      run: (t, w, i, ctx) => {
        const m = receive(t, w, 'ca', i, ctx);
        if (!m) return;
        t.work('ca', 'process order ✔', { tone: 'ok', ms: 300 });
        w.queue.splice(w.queue.indexOf(m), 1);
        w.done.unshift({ key: m.id, text: `${m.id} "${m.body}" processed by A`, tone: 'ok' });
        t.send('ca', 'q', `DeleteMessage ${m.id}`, { tone: 'ok', ms: 5, caption: 'Deleting the message is how a consumer says "done". Until then SQS assumes it might have failed.' });
      },
    },
    {
      id: 'crash',
      label: 'Consumer A: receive, then crash',
      kind: 'danger',
      run: (t, w, i, ctx) => {
        const m = receive(t, w, 'ca', i, ctx);
        if (!m) return;
        t.work('ca', '💥 crashed before DeleteMessage', { tone: 'err', caption: `The message is not lost: it stays in the queue, invisible for ${num(i.vt, 20)} s, then becomes visible again for someone else.` });
      },
    },
    {
      id: 'b',
      label: 'Consumer B: receive, process, delete',
      run: (t, w, i, ctx) => {
        const m = receive(t, w, 'cb', i, ctx);
        if (!m) return;
        t.work('cb', 'process order ✔', { tone: 'ok', ms: 300, caption: m.receives > 1 ? 'This is a redelivery. Handlers must be idempotent because the first attempt may have partly run.' : undefined });
        w.queue.splice(w.queue.indexOf(m), 1);
        w.done.unshift({ key: m.id, text: `${m.id} "${m.body}" processed by B${m.receives > 1 ? ` (after ${m.receives} receives)` : ''}`, tone: 'ok' });
        t.send('cb', 'q', `DeleteMessage ${m.id}`, { tone: 'ok', ms: 5 });
      },
    },
    {
      id: 'redrive',
      label: 'Redrive DLQ back to the queue',
      kind: 'ghost',
      run: (t, w) => {
        if (!w.dlq.length) {
          t.note('The DLQ is empty.');
          return;
        }
        const ms = w.dlq.splice(0);
        ms.forEach((m) => {
          m.receives = 0;
          m.invisibleUntil = 0;
          m.holder = undefined;
        });
        w.queue.push(...ms);
        t.many(ms.map((m) => ['dlq', 'q', `redrive ${m.id}`, 'warn'] as PacketSpec), { ms: 10, caption: 'After fixing the bug, StartMessageMoveTask moves dead letters back for another try.' });
      },
    },
  ],
});

/* ================================================================== */
/* Route 53: routing policies with health checks                       */
/* ================================================================== */

const POLICIES = ['simple', 'weighted (70% us-east-1 / 30% eu-west-1)', 'latency-based', 'failover (primary us-east-1)', 'geolocation'];
const USERS = [
  { id: 'u_mum', city: 'Mumbai', lat: { us: 210, eu: 120 }, geo: 'Asia' },
  { id: 'u_lon', city: 'London', lat: { us: 75, eu: 12 }, geo: 'Europe' },
  { id: 'u_ny', city: 'New York', lat: { us: 10, eu: 75 }, geo: 'North America' },
];
interface R53World {
  usUp: boolean;
  euUp: boolean;
  answers: Record<string, number>;
  log: ListItem[];
}

function pick(w: R53World, policy: string, u: (typeof USERS)[number]): { region: 'us' | 'eu' | null; why: string } {
  const healthy = (r: 'us' | 'eu') => (r === 'us' ? w.usUp : w.euUp);
  if (policy === POLICIES[0]) return { region: 'us', why: 'simple routing returns the one record, healthy or not' };
  if (policy === POLICIES[1]) {
    const pool = (['us', 'eu'] as const).filter(healthy);
    if (!pool.length) return { region: null, why: 'no healthy weighted record' };
    if (pool.length === 1) return { region: pool[0], why: `only ${pool[0]} is healthy` };
    return Math.random() < 0.7 ? { region: 'us', why: 'weight 70 picked' } : { region: 'eu', why: 'weight 30 picked' };
  }
  if (policy === POLICIES[2]) {
    const order = (['us', 'eu'] as const).slice().sort((a, b) => u.lat[a] - u.lat[b]).filter(healthy);
    return order.length ? { region: order[0], why: `lowest measured latency from ${u.city}: ${u.lat[order[0]]} ms` } : { region: null, why: 'nothing healthy' };
  }
  if (policy === POLICIES[3]) return w.usUp ? { region: 'us', why: 'primary is healthy' } : w.euUp ? { region: 'eu', why: 'primary unhealthy → secondary' } : { region: null, why: 'both down' };
  const r = u.geo === 'Europe' ? 'eu' : u.geo === 'North America' ? 'us' : 'eu';
  return { region: r, why: `${u.geo} → ${u.geo === 'Asia' ? 'default record (eu-west-1)' : r === 'eu' ? 'eu-west-1' : 'us-east-1'}${healthy(r) ? '' : ' (unhealthy!)'}` };
}

function resolve(t: Tracer, w: R53World, i: Input, u: (typeof USERS)[number], quiet = false) {
  const res = pick(w, i.policy, u);
  const ip = res.region === 'us' ? '3.214.0.10 (us-east-1 ALB)' : res.region === 'eu' ? '52.48.0.20 (eu-west-1 ALB)' : 'SERVFAIL';
  if (res.region) w.answers[res.region] = (w.answers[res.region] ?? 0) + 1;
  w.log.unshift({ key: rid(), text: `${u.city}: api.example.com → ${res.region ?? 'none'}`, meta: res.why, tone: res.region ? 'ok' : 'err' });
  if (quiet) return res;
  t.send(u.id, 'resolver', 'A? api.example.com', { tone: 'event', ms: 5 });
  t.call('resolver', 'r53', 'A? api.example.com (+ client subnet)', ip.split(' ')[0], { tone: 'event', ms: 20, caption: `Route 53 applies the ${i.policy.split(' (')[0]} policy: ${res.why}.` });
  if (res.region) {
    const target = res.region === 'us' ? 'us' : 'eu';
    t.reply('resolver', u.id, `${ip} · TTL 60`, { tone: 'event', ms: 5, caption: 'Clients cache the answer for the TTL, so changes take up to 60 s to reach everyone.' });
    const up = target === 'us' ? w.usUp : w.euUp;
    t.call(u.id, target, 'HTTPS GET /status', up ? '200' : '✖ no response', { ms: u.lat[target] * 2, backTone: up ? 'ok' : 'err', caption: up ? undefined : 'Simple and geolocation routing do not skip unhealthy endpoints unless health checks are attached. Users hit a dead region.' });
  } else t.reply('resolver', u.id, 'SERVFAIL', { ms: 5 });
  return res;
}

export const route53Lab = defineLab({
  id: 'route53',
  title: 'Route 53: routing policies and health-checked failover',
  category: 'Networking & content delivery',
  topics: [],
  summary: 'api.example.com points at two regions. Choose a routing policy, resolve the name from users in Mumbai, London and New York, and take a region down to see which policies route around the failure.',
  learn: [],
  tryThis: ['Latency-based: each city gets its closest region.', 'Weighted: resolve 20 times and compare the split with 70/30.', 'Failover: take us-east-1 down and resolve again.', 'Simple: take us-east-1 down. Users still get the dead IP.'],
  nodes: [
    ...USERS.map((u, k) => n(u.id, `User · ${u.city}`, 'user', 0, k * 50)),
    n('resolver', 'DNS resolver', 'dns', 30, 50),
    n('r53', 'Route 53', 'dns', 58, 50, 'hosted zone example.com'),
    n('us', 'us-east-1 ALB', 'lb', 96, 10),
    n('eu', 'eu-west-1 ALB', 'lb', 96, 90),
  ],
  edges: [...USERS.map((u) => ({ from: u.id, to: 'resolver' })), { from: 'resolver', to: 'r53' }, { from: 'r53', to: 'us', dashed: true, label: 'health check' }, { from: 'r53', to: 'eu', dashed: true, label: 'health check' }],
  settings: [{ name: 'policy', label: 'Routing policy', type: 'select', options: POLICIES }],
  init: (): R53World => ({ usUp: true, euUp: true, answers: {}, log: [] }),
  view: (w, ctx) => ({
    panels: [
      objTable('📖 Records for api.example.com', [
        { record: 'A', value: '3.214.0.10', region: 'us-east-1', health: w.usUp ? 'healthy' : 'UNHEALTHY', setting: ctx.settings.policy.split(' (')[0] },
        { record: 'A', value: '52.48.0.20', region: 'eu-west-1', health: w.euUp ? 'healthy' : 'UNHEALTHY', setting: ctx.settings.policy.split(' (')[0] },
      ], 'value'),
      stats('📊 Answers given', { 'us-east-1': w.answers.us ?? 0, 'eu-west-1': w.answers.eu ?? 0 }),
      list('📜 Resolutions', w.log.slice(0, 12)),
    ],
    nodes: { us: { down: !w.usUp, badge: w.usUp ? 'healthy' : 'down', tone: w.usUp ? 'ok' : 'err' }, eu: { down: !w.euUp, badge: w.euUp ? 'healthy' : 'down', tone: w.euUp ? 'ok' : 'err' } },
  }),
  actions: [
    {
      id: 'resolve',
      label: 'Resolve api.example.com',
      kind: 'primary',
      fields: [{ name: 'city', label: 'User in', type: 'select', options: USERS.map((u) => u.city) }],
      run: (t, w, i) => {
        resolve(t, w, i, USERS.find((u) => u.city === i.city) ?? USERS[0]);
      },
    },
    {
      id: 'many',
      label: 'Resolve 20 times (mixed users)',
      run: (t, w, i) => {
        const before = { ...w.answers };
        for (let k = 0; k < 20; k++) resolve(t, w, i, USERS[k % 3], true);
        const us = (w.answers.us ?? 0) - (before.us ?? 0);
        const eu = (w.answers.eu ?? 0) - (before.eu ?? 0);
        t.many(
          [...Array.from({ length: Math.min(us, 10) }, () => ['r53', 'us', 'answer', 'event'] as PacketSpec), ...Array.from({ length: Math.min(eu, 10) }, () => ['r53', 'eu', 'answer', 'event'] as PacketSpec)],
          { ms: 50, caption: `20 lookups: ${us} → us-east-1, ${eu} → eu-west-1.` },
        );
      },
    },
    {
      id: 'toggle',
      label: 'Toggle us-east-1 health',
      kind: 'danger',
      run: (t, w) => {
        w.usUp = !w.usUp;
        t.call('r53', 'us', 'health check GET /health (from 3 locations)', w.usUp ? '200 healthy' : '✖ 3 failures → unhealthy', { backTone: w.usUp ? 'ok' : 'err', ms: 30000, caption: 'Health checkers in several AWS locations probe the endpoint every 10-30 s. After the failure threshold, the record is marked unhealthy.' });
      },
    },
  ],
});
