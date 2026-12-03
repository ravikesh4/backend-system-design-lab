import { code, list, objTable, stats } from '../engine/panels';
import { fmtMs, num } from '../engine/sim/util';
import type { PacketSpec } from '../engine/tracer';
import { defineLab, type EdgeDef, type Input, type ListItem, type NodeDef } from '../engine/types';
import { edges, n, WAN } from './common';

/* ------------------------------------------------------------------ */
/* Monolith vs microservices                                           */
/* ------------------------------------------------------------------ */

const ARCH = ['microservices + API gateway', 'monolith'];

interface MsWorld {
  rows: Record<string, string | number>[];
}

export const microservices = defineLab({
  id: 'microservices',
  title: 'Monolith vs microservices (with an API gateway)',
  category: 'Architecture',
  topics: ['Monolithic Apps', 'Microservices', 'SOA', 'Service Mesh', 'Twelve-Factor Apps'],
  summary: 'Place the same order in a monolith (function calls in one process, one database transaction) and in microservices (network calls through an API gateway, a database per service, compensation when a step fails).',
  learn: [
    'A monolith is one deployable unit. Calls between modules are in-process (nanoseconds) and one DB transaction covers everything.',
    'Microservices split by business capability. Each team deploys and scales its service independently and owns its data.',
    'The price: network latency on every hop, partial failures, no cross-service transactions (you need sagas/compensation), and much more operational work.',
    'An API gateway is the single entry point: auth, rate limiting, routing, TLS. A service mesh (Istio, Linkerd) adds retries, mTLS and metrics between services via sidecars.',
    'Twelve-factor apps (config in env vars, stateless processes, logs as streams) make services easy to run anywhere.',
  ],
  tryThis: ['Place an order in both architectures and compare hops and latency.', 'Set payments down and place an order in microservices: inventory is reserved, then released.'],
  nodes: (_w: MsWorld, s: Input): NodeDef[] =>
    s.arch === ARCH[1]
      ? [n('client', 'Mobile app', 'mobile', 0, 50), n('mono', 'Monolith', 'server', 45, 50, 'users · orders · inventory · payments'), n('db', 'One database', 'db', 92, 50), n('psp', 'Card network', 'external', 92, 95, 'external')]
      : [
          n('client', 'Mobile app', 'mobile', 0, 50),
          n('gw', 'API gateway', 'gateway', 24, 50, 'auth · rate limit · routing'),
          n('orders', 'Order service', 'service', 55, 50, 'own DB'),
          n('users', 'User service', 'service', 55, 5, 'own DB'),
          n('inv', 'Inventory service', 'service', 55, 95, 'own DB'),
          n('pay', 'Payment service', 'service', 95, 50, 'own DB'),
        ],
  edges: (_w: MsWorld, s: Input): EdgeDef[] =>
    s.arch === ARCH[1] ? edges('client-mono', 'mono-db', 'mono-psp') : edges('client-gw', 'gw-orders', 'gw-users', 'orders-users', 'orders-inv', 'orders-pay'),
  settings: [
    { name: 'arch', label: 'Architecture', type: 'select', options: ARCH },
    { name: 'pay', label: 'Payments', type: 'select', options: ['up', 'down'] },
  ],
  init: (): MsWorld => ({ rows: [] }),
  view: (w) => ({
    panels: [
      { kind: 'table', title: '📊 Comparison (last runs)', columns: ['architecture', 'result', 'network hops', 'latency', 'deploy units', 'databases'], rows: w.rows.map((r) => [r.arch, r.result, r.hops, r.latency, r.units, r.dbs]), keys: w.rows.map((r) => `${r.arch}${r.result}`), wide: true },
    ],
  }),
  actions: [
    {
      id: 'order',
      label: 'POST /orders (place an order)',
      kind: 'primary',
      run: (t, w, i) => {
        const payUp = i.pay === 'up';
        let hops = 0;
        if (i.arch === ARCH[1]) {
          t.send('client', 'mono', 'POST /orders', { ms: WAN });
          hops++;
          t.work('mono', 'UsersModule.get(7)', { ms: 0.01, caption: 'A plain function call inside the same process.' });
          t.work('mono', 'Inventory.reserve(sku, 1)', { ms: 0.01 });
          t.call('mono', 'psp', 'charge card', payUp ? 'approved' : '✖ timeout', { ms: 120, backTone: payUp ? 'ok' : 'err' });
          hops++;
          if (payUp) t.call('mono', 'db', 'BEGIN; INSERT order; UPDATE stock; INSERT payment; COMMIT', 'OK', { tone: 'db', ms: 8, caption: 'One transaction covers order, stock and payment. All or nothing, for free.' });
          else t.note('Payment failed: nothing was written, so there is nothing to undo.', { tone: 'warn', title: 'Simple failure handling' });
          hops++;
          t.reply('mono', 'client', payUp ? '201 Created' : '502 payment failed', { ms: WAN });
          w.rows.unshift({ arch: 'monolith', result: payUp ? '201' : '502', hops: hops + 1, latency: fmtMs(t.elapsed), units: 1, dbs: 1 });
          return;
        }
        t.send('client', 'gw', 'POST /orders', { ms: WAN });
        t.work('gw', 'verify JWT · rate limit · route', { ms: 2, caption: 'The gateway handles cross-cutting concerns once, then routes /orders to the order service.' });
        t.send('gw', 'orders', 'POST /orders', { ms: 3 });
        t.call('orders', 'users', 'GET /users/7', '200 {active}', { ms: 15, caption: 'Network call 1: is the user allowed to order?' });
        t.call('orders', 'inv', 'POST /reservations', '201 reserved', { ms: 20, caption: 'Network call 2: reserve stock in the inventory service’s own database.' });
        hops += 5;
        if (!payUp) {
          t.call('orders', 'pay', 'POST /charges', '503 unavailable', { ms: 1000, backTone: 'err', caption: 'Network call 3 fails. Stock is already reserved in another service; there is no shared transaction to roll back.' });
          t.call('orders', 'inv', 'DELETE /reservations/r-91', '204 released', { tone: 'warn', ms: 20, caption: 'Compensation: explicitly undo the earlier step. (See the Saga lab for the event-driven version.)' });
          t.reply('orders', 'gw', '503', { ms: 3 });
          t.reply('gw', 'client', '503 try again later', { ms: WAN });
          w.rows.unshift({ arch: 'microservices', result: '503 (compensated)', hops: hops + 4, latency: fmtMs(t.elapsed), units: 5, dbs: 4 });
          return;
        }
        t.call('orders', 'pay', 'POST /charges', '201 charged', { ms: 140 });
        t.reply('orders', 'gw', '201', { ms: 3 });
        t.reply('gw', 'client', '201 Created', { ms: WAN });
        w.rows.unshift({ arch: 'microservices', result: '201', hops: hops + 3, latency: fmtMs(t.elapsed), units: 5, dbs: 4 });
      },
    },
    {
      id: 'profile',
      label: 'GET /users/7 (simple read)',
      run: (t, _w, i) => {
        if (i.arch === ARCH[1]) {
          t.send('client', 'mono', 'GET /users/7', { ms: WAN });
          t.call('mono', 'db', 'SELECT … FROM users', '1 row', { tone: 'db', ms: 5 });
          t.reply('mono', 'client', '200 OK', { ms: WAN });
          return;
        }
        t.send('client', 'gw', 'GET /users/7', { ms: WAN });
        t.work('gw', 'route /users → user-service', { ms: 1 });
        t.call('gw', 'users', 'GET /users/7', '200', { ms: 10 });
        t.reply('gw', 'client', '200 OK', { ms: WAN });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Saga                                                                */
/* ------------------------------------------------------------------ */

interface SagaWorld {
  orders: { id: number; status: string }[];
  stock: number;
  events: ListItem[];
  seq: number;
}

export const saga = defineLab({
  id: 'saga',
  title: 'Saga: a distributed transaction with compensation',
  category: 'Architecture',
  topics: ['Microservices', 'Integration Patterns', 'Message Brokers'],
  summary: 'An order spans three services that each own their data. They coordinate through events on a bus. If the payment is declined, earlier steps are undone with compensating actions instead of a rollback.',
  learn: [
    'You cannot run one ACID transaction across services with separate databases. A saga is a sequence of local transactions.',
    'Each step publishes an event that triggers the next step (choreography), or a coordinator tells each service what to do (orchestration).',
    'If a step fails, compensating actions undo previous steps: release the stock, cancel the order.',
    'In between, the system is temporarily inconsistent (order PENDING, stock reserved). That is eventual consistency.',
  ],
  tryThis: ['Place an order that succeeds.', 'Set payment to declined and place another: watch the compensation events.'],
  nodes: [
    n('orders', 'Order service', 'service', 0, 50),
    n('bus', 'Event bus', 'broker', 38, 50, 'Kafka / RabbitMQ'),
    n('inv', 'Inventory service', 'service', 88, 5),
    n('pay', 'Payment service', 'service', 88, 50),
    n('ship', 'Shipping service', 'service', 88, 95),
  ],
  edges: edges('orders-bus', 'bus-inv', 'bus-pay', 'bus-ship'),
  settings: [{ name: 'payment', label: 'Payment result', type: 'select', options: ['card is charged', 'card is declined'] }],
  init: (): SagaWorld => ({ orders: [], stock: 5, events: [], seq: 1000 }),
  view: (w) => ({
    panels: [
      objTable('🗄️ Order service DB', w.orders.map((o) => ({ order: o.id, status: o.status })), 'order'),
      stats('📦 Inventory service DB', { 'KB-101 in stock': w.stock }),
      list('📨 Events on the bus', w.events.slice(0, 14)),
    ],
  }),
  actions: [
    {
      id: 'place',
      label: 'Place an order',
      kind: 'primary',
      run: (t, w, i) => {
        const id = ++w.seq;
        const ev = (name: string, tone: ListItem['tone'] = 'event') => w.events.unshift({ key: `${id}-${name}`, text: `${name} {order: ${id}}`, tone });
        const order = { id, status: 'PENDING' };
        w.orders.unshift(order);
        t.work('orders', `INSERT order ${id} status=PENDING`, { tone: 'db', caption: 'Local transaction 1: the order service saves the order as PENDING. Nothing is final yet.' });
        ev('OrderCreated');
        t.send('orders', 'bus', 'OrderCreated', { tone: 'event', ms: 5 });
        t.send('bus', 'inv', 'OrderCreated', { tone: 'event', ms: 5 });
        w.stock--;
        t.work('inv', 'reserve 1 × KB-101', { tone: 'db', caption: 'Local transaction 2: inventory reserves stock in its own database.' });
        ev('StockReserved');
        t.send('inv', 'bus', 'StockReserved', { tone: 'event', ms: 5 });
        t.send('bus', 'pay', 'StockReserved', { tone: 'event', ms: 5 });
        if (i.payment.includes('declined')) {
          t.work('pay', 'charge card ✖ declined', { tone: 'err', caption: 'Local transaction 3 fails. Steps 1 and 2 are already committed in other databases.' });
          ev('PaymentFailed', 'err');
          t.send('pay', 'bus', 'PaymentFailed', { tone: 'err', ms: 5 });
          t.many(
            [
              ['bus', 'inv', 'PaymentFailed', 'err'],
              ['bus', 'orders', 'PaymentFailed', 'err'],
            ],
            { ms: 5, caption: 'Services that already did work listen for the failure.' },
          );
          w.stock++;
          order.status = 'CANCELLED';
          ev('StockReleased', 'warn');
          ev('OrderCancelled', 'warn');
          t.work(['inv', 'orders'], 'compensate: release stock · cancel order', { tone: 'warn', caption: 'Compensating transactions undo the earlier steps. The end state is consistent again, without a global rollback.' });
          return;
        }
        t.work('pay', 'charge card ✔', { tone: 'ok' });
        ev('PaymentCompleted', 'ok');
        t.send('pay', 'bus', 'PaymentCompleted', { tone: 'event', ms: 5 });
        t.many(
          [
            ['bus', 'ship', 'PaymentCompleted', 'event'],
            ['bus', 'orders', 'PaymentCompleted', 'event'],
          ],
          { ms: 5 },
        );
        order.status = 'CONFIRMED';
        ev('ShipmentScheduled', 'ok');
        t.work(['ship', 'orders'], 'schedule shipment · order CONFIRMED', { tone: 'ok', caption: 'The saga is complete. Every service committed its own part.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Event sourcing + CQRS                                               */
/* ------------------------------------------------------------------ */

interface Ev {
  seq: number;
  type: 'MoneyDeposited' | 'MoneyWithdrawn';
  amount: number;
}
interface EsWorld {
  events: Ev[];
  read: { balance: number; count: number; projected: number };
}

const fold = (evs: Ev[]) => evs.reduce((b, e) => b + (e.type === 'MoneyDeposited' ? e.amount : -e.amount), 0);

export const eventSourcing = defineLab({
  id: 'event-sourcing',
  title: 'Event sourcing + CQRS',
  category: 'Architecture',
  topics: ['Architectural Patterns', 'Integration Patterns', 'Message Brokers'],
  summary: 'Instead of storing the current balance, store every change as an immutable event. The write side validates commands and appends events; a projector builds a separate read model for queries. Replay events to rebuild it or see the past.',
  learn: [
    'Event sourcing: the event log is the source of truth. Current state = fold(all events). Nothing is updated or deleted.',
    'You get a full audit trail and "time travel": the state as of any event.',
    'CQRS (Command Query Responsibility Segregation): writes and reads use different models, each optimized for its job, often in different databases.',
    'The read model is updated asynchronously, so it can lag behind the write side (eventual consistency).',
  ],
  tryThis: ['Deposit and withdraw a few times.', 'Withdraw more than the balance: the command is rejected, no event.', 'Rebuild the read model and time-travel to event #2.'],
  nodes: [
    n('client', 'Banking app', 'mobile', 0, 50),
    n('cmd', 'Command API', 'server', 38, 5, 'write side'),
    n('store', 'Event store', 'db', 90, 5, 'append-only log'),
    n('proj', 'Projector', 'worker', 90, 95, 'consumes events'),
    n('read', 'Read model', 'db', 38, 95, 'query side'),
  ],
  edges: edges('client-cmd', 'cmd-store', 'store-proj', 'proj-read', 'client-read'),
  init: (): EsWorld => ({ events: [], read: { balance: 0, count: 0, projected: 0 } }),
  view: (w) => ({
    panels: [
      list('📜 Event store (append-only)', w.events.map((e) => ({ key: `e${e.seq}`, text: `#${e.seq} ${e.type} ₹${e.amount}`, tone: e.type === 'MoneyDeposited' ? ('ok' as const) : ('warn' as const) }))),
      stats('📖 Read model (account_summary)', { balance: `₹${w.read.balance}`, transactions: w.read.count, 'projected up to event': `#${w.read.projected}` }),
      code('🧮 How state is computed', 'balance = events.reduce(\n  (b, e) => e.type === "MoneyDeposited" ? b + e.amount : b - e.amount,\n  0)'),
    ],
  }),
  actions: [
    {
      id: 'dep',
      label: 'Deposit',
      kind: 'primary',
      fields: [{ name: 'amount', label: 'Amount', type: 'number', default: '500' }],
      run: (t, w, i) => {
        const amt = num(i.amount, 500);
        t.send('client', 'cmd', `POST /deposit ${amt}`, { ms: WAN });
        const ev: Ev = { seq: w.events.length + 1, type: 'MoneyDeposited', amount: amt };
        w.events.push(ev);
        t.call('cmd', 'store', `append #${ev.seq} MoneyDeposited`, 'ok', { tone: 'event', ms: 5, caption: 'The command becomes a fact. Events are never changed afterwards.' });
        t.reply('cmd', 'client', '202 Accepted', { ms: WAN, caption: 'Accepted: the read model will catch up in a moment.' });
        t.send('store', 'proj', `event #${ev.seq}`, { tone: 'event', ms: 50 });
        w.read = { balance: w.read.balance + amt, count: w.read.count + 1, projected: ev.seq };
        t.send('proj', 'read', 'UPDATE account_summary', { tone: 'db', ms: 5, caption: 'The projector applies the event to the query-optimized read model.' });
      },
    },
    {
      id: 'wd',
      label: 'Withdraw',
      fields: [{ name: 'amount', label: 'Amount', type: 'number', default: '200' }],
      run: (t, w, i) => {
        const amt = num(i.amount, 200);
        t.send('client', 'cmd', `POST /withdraw ${amt}`, { ms: WAN });
        const bal = fold(w.events);
        t.call('cmd', 'store', 'load events for account', `${w.events.length} events → ₹${bal}`, { tone: 'event', ms: 5, caption: 'To validate, the write side rebuilds the current state by replaying this account’s events.' });
        if (amt > bal) {
          t.reply('cmd', 'client', '409 insufficient funds', { ms: WAN, caption: 'Rejected commands produce no event.' });
          return;
        }
        const ev: Ev = { seq: w.events.length + 1, type: 'MoneyWithdrawn', amount: amt };
        w.events.push(ev);
        t.call('cmd', 'store', `append #${ev.seq} MoneyWithdrawn`, 'ok', { tone: 'event', ms: 5 });
        t.reply('cmd', 'client', '202 Accepted', { ms: WAN });
        t.send('store', 'proj', `event #${ev.seq}`, { tone: 'event', ms: 50 });
        w.read = { balance: w.read.balance - amt, count: w.read.count + 1, projected: ev.seq };
        t.send('proj', 'read', 'UPDATE account_summary', { tone: 'db', ms: 5 });
      },
    },
    {
      id: 'q',
      label: 'GET /balance (query side)',
      run: (t, w) => {
        t.call('client', 'read', 'GET /balance', `₹${w.read.balance}`, { tone: 'db', ms: WAN, caption: 'Reads never touch the event store. They hit the read model, which is shaped for this query.' });
      },
    },
    {
      id: 'rebuild',
      label: 'Rebuild read model from events',
      kind: 'ghost',
      run: (t, w) => {
        w.read = { balance: 0, count: 0, projected: 0 };
        t.work('read', 'TRUNCATE account_summary', { tone: 'warn', caption: 'Throw the read model away. It can always be rebuilt (new features, bug fixes, new query shapes).' });
        if (!w.events.length) return;
        t.many(
          w.events.slice(0, 10).map((e) => ['store', 'proj', `#${e.seq}`, 'event'] as PacketSpec),
          { ms: 20, caption: `Replay all ${w.events.length} events from the beginning.` },
        );
        w.read = { balance: fold(w.events), count: w.events.length, projected: w.events.length };
        t.send('proj', 'read', `balance = ₹${w.read.balance}`, { tone: 'db', ms: 5 });
      },
    },
    {
      id: 'tt',
      label: 'Time travel: balance as of event #N',
      kind: 'ghost',
      fields: [{ name: 'n', label: 'Event #', type: 'number', default: '2' }],
      run: (t, w, i) => {
        const k = Math.min(num(i.n, 2), w.events.length);
        const bal = fold(w.events.slice(0, k));
        t.call('cmd', 'store', `replay events 1..${k}`, `₹${bal}`, { tone: 'event', ms: 5, caption: `Folding only the first ${k} events gives the exact balance at that point in history. Auditors love this.` });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Serverless                                                          */
/* ------------------------------------------------------------------ */

interface Inst {
  id: string;
  lastUsed: number;
  invocations: number;
}
interface FnWorld {
  inst: Inst[];
  cold: number;
  warm: number;
  seq: number;
}

export const serverless = defineLab({
  id: 'serverless',
  title: 'Serverless functions: cold starts & scale to zero',
  category: 'Architecture',
  topics: ['Serverless', 'Building for Scale'],
  summary: 'Each request runs a function instance. If none is warm, the platform starts one (cold start). Concurrent requests get their own instances. Idle instances are removed after a timeout, so you pay nothing at zero traffic.',
  learn: [
    'Serverless (AWS Lambda, Cloud Functions, Vercel) runs your code per request. No servers to manage; you pay per invocation and duration.',
    'Cold start: download code, start the runtime, run init code. Hundreds of ms to seconds. Warm instances reuse all that.',
    'Each instance handles one request at a time, so concurrency = number of instances. The platform scales them automatically.',
    'Instances are removed after idling (scale to zero). Keep functions stateless; use databases/caches for state and watch DB connection counts.',
  ],
  tryThis: ['Invoke once (cold), then again (warm).', 'Invoke 5 at once and watch instances appear.', 'Wait for the idle timeout (⏩ +60 s) and invoke again.'],
  nodes: (w: FnWorld): NodeDef[] => [
    n('client', 'Clients', 'user', 0, 50),
    n('gw', 'API Gateway', 'gateway', 35, 50, 'triggers the function'),
    ...(w.inst.length ? w.inst.map((x, k) => n(x.id, x.id, 'fn', 90, w.inst.length === 1 ? 50 : (k / (w.inst.length - 1)) * 100, `${x.invocations} invocations`)) : [n('none', 'no instances', 'cloud', 90, 50, 'scaled to zero')]),
  ],
  edges: (w: FnWorld): EdgeDef[] => [{ from: 'client', to: 'gw' }, ...w.inst.map((x) => ({ from: 'gw', to: x.id, dashed: true }))],
  settings: [{ name: 'idle', label: 'Idle timeout (s)', type: 'number', default: '20' }],
  init: (): FnWorld => ({ inst: [], cold: 0, warm: 0, seq: 0 }),
  view: (w, ctx) => ({
    panels: [
      objTable(
        'λ Instances',
        w.inst.map((x) => ({ instance: x.id, invocations: x.invocations, 'idle for': `${Math.round((ctx.now() - x.lastUsed) / 1000)} s`, 'removed in': `${Math.max(0, num(ctx.settings.idle, 20) - Math.round((ctx.now() - x.lastUsed) / 1000))} s` })),
        'instance',
      ),
      stats('📊 Invocations', { 'cold starts': w.cold, 'warm starts': w.warm, 'live instances': w.inst.length }),
    ],
  }),
  tick: (w, ctx) => {
    const idle = num(ctx.settings.idle, 20) * 1000;
    for (const x of [...w.inst])
      if (ctx.now() - x.lastUsed > idle) {
        w.inst.splice(w.inst.indexOf(x), 1);
        ctx.log(`💤 ${x.id} idle for ${idle / 1000} s → removed (scale to zero)`, 'info');
      }
  },
  actions: [
    {
      id: 'one',
      label: 'Invoke once',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        t.send('client', 'gw', 'GET /thumbnail', { ms: WAN });
        let x = w.inst[0];
        if (!x) {
          x = { id: `λ-${++w.seq}`, lastUsed: ctx.now(), invocations: 0 };
          w.inst.push(x);
          w.cold++;
          t.work(x.id, 'cold start: fetch code, boot runtime, run init', { tone: 'warn', ms: 800, caption: 'No warm instance exists, so the platform creates one. The user waits for this.' });
        } else {
          w.warm++;
          t.note(`${x.id} is warm: no startup cost.`, { tone: 'ok', title: 'Warm start' });
        }
        x.invocations++;
        x.lastUsed = ctx.now();
        t.call('gw', x.id, 'invoke handler(event)', '200', { ms: 45 });
        t.reply('gw', 'client', `200 OK (${fmtMs(t.elapsed + WAN)})`, { ms: WAN });
      },
    },
    {
      id: 'five',
      label: '5 concurrent invocations',
      run: (t, w, _i, ctx) => {
        const need = 5;
        const newOnes: Inst[] = [];
        while (w.inst.length < need) {
          const x = { id: `λ-${++w.seq}`, lastUsed: ctx.now(), invocations: 0 };
          w.inst.push(x);
          newOnes.push(x);
        }
        w.cold += newOnes.length;
        w.warm += need - newOnes.length;
        t.many(
          Array.from({ length: need }, (_, k) => ['client', 'gw', `req ${k + 1}`] as PacketSpec),
          { ms: WAN, caption: '5 requests at the same moment. Each instance handles one request at a time.' },
        );
        if (newOnes.length) t.work(newOnes.map((x) => x.id), 'cold start', { tone: 'warn', ms: 800, caption: `${newOnes.length} new instance(s) start in parallel. Already-warm ones answer immediately.` });
        for (const x of w.inst.slice(0, need)) {
          x.invocations++;
          x.lastUsed = ctx.now();
        }
        t.many(
          w.inst.slice(0, need).map((x) => ['gw', x.id, 'invoke', 'req', '200'] as PacketSpec),
          { ms: 45 },
        );
        t.many(
          Array.from({ length: need }, () => ['gw', 'client', '200 OK'] as PacketSpec),
          { ms: WAN },
        );
      },
    },
  ],
});

export const architectureLabs = [microservices, saga, eventSourcing, serverless];
