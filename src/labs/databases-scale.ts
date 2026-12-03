import { bars, code, kv, list, objTable, stats } from '../engine/panels';
import { SqlDb } from '../engine/sim/sql';
import { fnv1a, num, pick } from '../engine/sim/util';
import type { PacketSpec, Tracer } from '../engine/tracer';
import { defineLab, type BarItem, type Ctx, type EdgeDef, type ListItem, type NodeDef } from '../engine/types';
import { edges, n } from './common';

/* ------------------------------------------------------------------ */
/* Replication                                                         */
/* ------------------------------------------------------------------ */

const DBS = ['db1', 'db2', 'db3'];
const REPL = ['async replication (replicas lag 3-5 s)', 'sync replication (wait for replicas)'];
const READS = ['reads go to a replica', 'read-your-writes (read primary right after a write)'];

interface ReplNode {
  up: boolean;
  lsn: number;
  value: string;
}
interface ReplWorld {
  primary: string;
  nodes: Record<string, ReplNode>;
  pending: { node: string; lsn: number; value: string; at: number }[];
  lastWriteAt: number;
  rr: number;
  lost: number;
}

export const replication = defineLab({
  id: 'replication',
  title: 'Replication: primary, replicas, lag, failover',
  category: 'Databases',
  topics: ['Data Replication', 'Scaling Databases', 'Failure modes'],
  summary: 'Writes go to the primary and are shipped to replicas through the write-ahead log. With async replication replicas lag behind, so a read right after a write can return old data. Kill the primary to watch a failover.',
  learn: [
    'Replication copies every change (WAL / binlog entries, numbered by LSN) from the primary to replicas.',
    'Async: the primary answers immediately and replicas catch up later. Fast writes, but stale reads and possible data loss on failover.',
    'Sync: the primary waits for replicas to confirm. No lag, but every write is slower and blocked if a replica is down.',
    'Read-your-writes: route a user’s reads to the primary for a few seconds after they write.',
    'Failover promotes the most up-to-date replica. With async replication, writes it had not received yet are lost.',
  ],
  tryThis: [
    'Async: update the name, then immediately read it: stale. Wait 5 s (or ⏩ +10 s) and read again.',
    'Switch reads to read-your-writes and repeat.',
    'Update the name, then crash the primary before replicas catch up: the write is lost after failover.',
  ],
  nodes: [n('app', 'App server', 'server', 0, 50), n('db1', 'DB node 1', 'db', 48, 50), n('db2', 'DB node 2', 'replica', 96, 10), n('db3', 'DB node 3', 'replica', 96, 90)],
  edges: (w: ReplWorld) => [
    { from: 'app', to: 'db1' },
    { from: 'app', to: 'db2', dashed: true },
    { from: 'app', to: 'db3', dashed: true },
    ...DBS.filter((d) => d !== w.primary).map((d) => ({ from: w.primary, to: d, label: 'WAL stream', tone: 'event' as const })),
  ],
  settings: [
    { name: 'mode', label: 'Replication', type: 'select', options: REPL },
    { name: 'reads', label: 'Read routing', type: 'select', options: READS },
  ],
  init: (): ReplWorld => ({
    primary: 'db1',
    nodes: Object.fromEntries(DBS.map((d) => [d, { up: true, lsn: 1, value: 'Asha' }])),
    pending: [],
    lastWriteAt: 0,
    rr: 0,
    lost: 0,
  }),
  view: (w, ctx) => ({
    panels: [
      objTable(
        '🗄️ Nodes',
        DBS.map((d) => ({ node: d, role: d === w.primary ? 'PRIMARY' : 'replica', status: w.nodes[d].up ? 'up' : 'DOWN', 'applied LSN': w.nodes[d].lsn, 'profile.name': w.nodes[d].value })),
        'node',
      ),
      list(
        '📨 WAL entries in flight',
        w.pending.map((p) => ({ key: `${p.node}-${p.lsn}`, text: `lsn ${p.lsn} → ${p.node}: name = "${p.value}"`, meta: `arrives in ${Math.max(0, Math.ceil((p.at - ctx.now()) / 1000))}s`, tone: 'event' as const })),
      ),
      stats('📊 Replication', {
        'primary LSN': w.nodes[w.primary].lsn,
        'max replica lag (entries)': Math.max(...DBS.filter((d) => d !== w.primary && w.nodes[d].up).map((d) => w.nodes[w.primary].lsn - w.nodes[d].lsn), 0),
        'writes lost in failovers': w.lost,
      }),
    ],
    nodes: Object.fromEntries(
      DBS.map((d) => [d, { badge: `${d === w.primary ? 'PRIMARY' : 'replica'} · lsn ${w.nodes[d].lsn} · "${w.nodes[d].value}"`, tone: d === w.primary ? ('ok' as const) : ('db' as const), down: !w.nodes[d].up }]),
    ),
  }),
  tick: (w, ctx) => {
    const now = ctx.now();
    for (const p of [...w.pending])
      if (p.at <= now) {
        w.pending.splice(w.pending.indexOf(p), 1);
        const nd = w.nodes[p.node];
        if (nd.up && p.lsn > nd.lsn) {
          nd.lsn = p.lsn;
          nd.value = p.value;
          ctx.log(`📀 ${p.node} applied WAL lsn ${p.lsn} (name = "${p.value}")`, 'event');
        }
      }
  },
  actions: [
    {
      id: 'write',
      label: 'UPDATE profile name',
      kind: 'primary',
      fields: [{ name: 'name', label: 'New name', default: 'Asha Rao' }],
      run: (t, w, i, ctx) => {
        const p = w.primary;
        if (!w.nodes[p].up) {
          t.send('app', p, 'UPDATE users SET name = ?', { tone: 'db', ms: 5 });
          t.reply(p, 'app', '✖ connection refused', { tone: 'err', ms: 1000, caption: 'The primary is down. Writes fail until a replica is promoted (run failover).' });
          return;
        }
        const pr = w.nodes[p];
        pr.lsn++;
        pr.value = i.name;
        w.lastWriteAt = ctx.now();
        t.send('app', p, 'UPDATE users SET name = ?', { tone: 'db', ms: 5, caption: `The write goes to the primary. It appends WAL entry lsn ${pr.lsn}.` });
        const reps = DBS.filter((d) => d !== p && w.nodes[d].up);
        if (i.mode === REPL[1]) {
          for (const d of reps) {
            w.nodes[d].lsn = pr.lsn;
            w.nodes[d].value = i.name;
          }
          t.many(
            reps.map((d) => [p, d, `WAL lsn ${pr.lsn}`, 'event', 'ack'] as PacketSpec),
            { ms: 30, tone: 'event', caption: 'Sync replication: the primary waits until every replica confirms it has the entry.' },
          );
          t.reply(p, 'app', 'COMMIT OK', { tone: 'db', ms: 5, caption: 'Only now is the write acknowledged. Slower, but every node has the same data.' });
        } else {
          reps.forEach((d, k) => w.pending.push({ node: d, lsn: pr.lsn, value: i.name, at: ctx.now() + 3000 + k * 2000 }));
          t.reply(p, 'app', 'COMMIT OK', { tone: 'db', ms: 5, caption: 'Async: the primary answers immediately, before any replica has the change.' });
          t.many(
            reps.map((d, k) => [p, d, `WAL lsn ${pr.lsn} (in ${3 + k * 2}s)`, 'event'] as PacketSpec),
            { ms: 0, tone: 'event', caption: 'The WAL entries are on their way but arrive 3-5 s later. Watch "WAL entries in flight" and the live events.' },
          );
        }
      },
    },
    {
      id: 'read',
      label: 'Read profile name',
      run: (t, w, i, ctx) => {
        const ryw = i.reads === READS[1] && ctx.now() - w.lastWriteAt < 10000;
        const reps = DBS.filter((d) => d !== w.primary && w.nodes[d].up);
        const target = ryw || !reps.length ? w.primary : reps[w.rr++ % reps.length];
        const v = w.nodes[target].value;
        const truth = w.nodes[w.primary].value;
        const stale = v !== truth;
        t.call('app', target, 'SELECT name FROM users WHERE id = 1', `"${v}"`, {
          tone: 'db',
          backTone: stale ? 'warn' : 'ok',
          ms: 5,
          caption: ryw
            ? 'You wrote recently, so the router sends this read to the primary (read-your-writes).'
            : stale
              ? `STALE READ: ${target} has not applied the latest WAL entry yet. The primary already says "${truth}".`
              : `Read served by ${target === w.primary ? 'the primary' : `replica ${target}`}. It is up to date.`,
        });
      },
    },
    {
      id: 'crash',
      label: 'Primary crashes → failover',
      kind: 'danger',
      run: (t, w, _i, ctx) => {
        const old = w.primary;
        w.nodes[old].up = false;
        w.pending = w.pending.filter((p) => p.node !== old);
        t.work(old, '💥 crashed', { tone: 'err', caption: 'The primary dies. Entries it had not shipped yet exist only on its disk.' });
        const cands = DBS.filter((d) => d !== old && w.nodes[d].up);
        if (!cands.length) {
          t.note('No replica left to promote.', { tone: 'err' });
          return;
        }
        t.many(
          cands.map((d) => ['app', old, 'health check', 'err', '✖ timeout'] as PacketSpec).slice(0, 1),
          { ms: 3000, caption: 'Health checks fail for a few seconds, so the cluster manager (Patroni, RDS, orchestrator) starts a failover.' },
        );
        const best = cands.reduce((a, b) => (w.nodes[b].lsn > w.nodes[a].lsn ? b : a));
        const lost = w.nodes[old].lsn - w.nodes[best].lsn;
        w.lost += lost;
        w.pending = [];
        w.primary = best;
        for (const d of cands) {
          w.nodes[d].lsn = w.nodes[best].lsn;
          w.nodes[d].value = w.nodes[best].value;
        }
        t.work(best, 'promoted to PRIMARY', { tone: 'ok', caption: `${best} has the highest LSN (${w.nodes[best].lsn}), so it becomes the new primary. The other replica now follows it.` });
        if (lost) t.note(`${lost} committed write(s) existed only on the old primary and are LOST. This is the price of async replication.`, { tone: 'err', title: `${lost} write(s) lost` });
        else t.note('No data lost: replicas were fully caught up.', { tone: 'ok', title: 'Clean failover' });
        ctx.log(`🔁 failover: ${best} is the new primary`, 'warn');
      },
    },
    {
      id: 'rejoin',
      label: 'Bring crashed node back as replica',
      kind: 'ghost',
      run: (t, w) => {
        const down = DBS.filter((d) => !w.nodes[d].up);
        if (!down.length) {
          t.note('All nodes are up.');
          return;
        }
        for (const d of down) {
          w.nodes[d] = { up: true, lsn: w.nodes[w.primary].lsn, value: w.nodes[w.primary].value };
          t.call(d, w.primary, 'resync from new primary', `lsn ${w.nodes[w.primary].lsn}`, { tone: 'event', ms: 200, caption: 'The old primary discards its unreplicated entries (pg_rewind) and follows the new primary.' });
        }
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Sharding                                                            */
/* ------------------------------------------------------------------ */

const SHARD_STRATS = ['hash(key) mod N', 'consistent hashing (ring)'];

interface ShardWorld {
  count: number;
  keys: number[];
  place: Map<number, number>;
  lastMove: string;
}

function ringShard(key: string, count: number): number {
  const h = fnv1a(key);
  let best = -1;
  let bestH = Infinity;
  let min = -1;
  let minH = Infinity;
  for (let s = 0; s < count; s++)
    for (let v = 0; v < 120; v++) {
      const vh = fnv1a(`shard-${s}#vnode-${v}`);
      if (vh >= h && vh < bestH) {
        bestH = vh;
        best = s;
      }
      if (vh < minH) {
        minH = vh;
        min = s;
      }
    }
  return best >= 0 ? best : min;
}

const shardOf = (id: number, count: number, strat: string) => (strat === SHARD_STRATS[0] ? fnv1a(`user:${id}`) % count : ringShard(`user:${id}`, count));

export const sharding = defineLab({
  id: 'sharding',
  title: 'Sharding: hash mod N vs consistent hashing',
  category: 'Databases',
  topics: ['Sharding Strategies', 'Scaling Databases'],
  summary: 'Spread users across database shards by hashing their key. Then add a shard: with hash mod N most keys must move; with consistent hashing only about 1/N of them do.',
  learn: [
    'Sharding splits one big dataset across several databases. Each shard holds a subset of the keys.',
    'The router computes the shard from the key, so every request goes to exactly one shard.',
    'hash(key) mod N is simple, but changing N remaps almost every key, which means a massive data migration.',
    'Consistent hashing places shards on a ring (with virtual nodes). Adding a shard only takes over the keys between it and its neighbour.',
    'Cross-shard queries and transactions are hard. Pick a shard key that keeps related data together (e.g. tenant_id).',
  ],
  tryThis: ['Insert 12 users, then add a shard and read how many keys moved.', 'Switch to consistent hashing (resets) and repeat.'],
  nodes: (w: ShardWorld): NodeDef[] => [
    n('router', 'App / shard router', 'router', 0, 50, 'computes the shard'),
    ...Array.from({ length: w.count }, (_, s) => n(`s${s}`, `Shard ${s}`, 'shard', 90, w.count === 1 ? 50 : (s / (w.count - 1)) * 100, `${[...w.place.values()].filter((x) => x === s).length} users`)),
  ],
  edges: (w: ShardWorld): EdgeDef[] => Array.from({ length: w.count }, (_, s) => ({ from: 'router', to: `s${s}` })),
  settings: [{ name: 'strategy', label: 'Strategy', type: 'select', options: SHARD_STRATS, reset: true }],
  init: (): ShardWorld => ({ count: 3, keys: [], place: new Map(), lastMove: '—' }),
  view: (w) => ({
    panels: [
      kv(
        '🧱 Keys per shard',
        Array.from({ length: w.count }, (_, s) => {
          const ks = w.keys.filter((k) => w.place.get(k) === s);
          return { key: `shard ${s}`, value: ks.length ? ks.map((k) => `user:${k}`).join(', ') : '(empty)', meta: `${ks.length} keys` };
        }),
      ),
      stats('📊 Rebalancing', { shards: w.count, keys: w.keys.length, 'last rebalance': w.lastMove }),
    ],
  }),
  actions: [
    {
      id: 'insert',
      label: 'Insert one user',
      kind: 'primary',
      fields: [{ name: 'id', label: 'user id (blank = random)', default: '' }],
      run: (t, w, i) => {
        const id = i.id ? num(i.id, 1) : Math.floor(Math.random() * 9000) + 1000;
        const s = shardOf(id, w.count, i.strategy);
        if (!w.keys.includes(id)) w.keys.push(id);
        w.place.set(id, s);
        t.work('router', `shard = ${s}`, {
          caption: i.strategy === SHARD_STRATS[0] ? `hash("user:${id}") = ${fnv1a(`user:${id}`)}; ${fnv1a(`user:${id}`)} mod ${w.count} = ${s}.` : `hash("user:${id}") lands on the ring; the next virtual node clockwise belongs to shard ${s}.`,
        });
        t.send('router', `s${s}`, `INSERT user:${id}`, { tone: 'db', ms: 5 });
      },
    },
    {
      id: 'bulk',
      label: 'Insert 12 users',
      run: (t, w, i) => {
        const pk: PacketSpec[] = [];
        for (let k = 0; k < 12; k++) {
          const id = Math.floor(Math.random() * 9000) + 1000;
          const s = shardOf(id, w.count, i.strategy);
          w.keys.push(id);
          w.place.set(id, s);
          pk.push(['router', `s${s}`, `user:${id}`, 'db']);
        }
        t.many(pk, { ms: 5, caption: 'Each key goes to the shard its hash points to. The spread is roughly even.' });
      },
    },
    {
      id: 'lookup',
      label: 'Look up a user',
      fields: [{ name: 'id', label: 'user id (blank = random existing)', default: '' }],
      run: (t, w, i) => {
        if (!w.keys.length) {
          t.note('Insert some users first.');
          return;
        }
        const id = i.id ? num(i.id, w.keys[0]) : pick(w.keys);
        const s = shardOf(id, w.count, i.strategy);
        t.work('router', `user:${id} → shard ${s}`, { caption: 'The router computes the same hash, so it knows exactly which shard to ask. No broadcast needed.' });
        t.call('router', `s${s}`, `SELECT user:${id}`, w.place.get(id) === s ? '1 row' : '0 rows', { tone: 'db', ms: 5 });
      },
    },
    {
      id: 'add',
      label: 'Add a shard (rebalance)',
      kind: 'danger',
      run: (t, w, i) => {
        if (w.count >= 6) {
          t.note('Max 6 shards in this demo.');
          return;
        }
        w.count++;
        const moves: PacketSpec[] = [];
        for (const k of w.keys) {
          const from = w.place.get(k)!;
          const to = shardOf(k, w.count, i.strategy);
          if (from !== to) {
            moves.push([`s${from}`, `s${to}`, `user:${k}`, 'warn']);
            w.place.set(k, to);
          }
        }
        const pct = w.keys.length ? Math.round((moves.length / w.keys.length) * 100) : 0;
        w.lastMove = `${moves.length}/${w.keys.length} keys moved (${pct}%)`;
        t.work('router', `now ${w.count} shards: recompute every key`, { caption: `Shard ${w.count - 1} joins. Every key's shard is recomputed.` });
        if (moves.length) t.many(moves.slice(0, 16), { ms: 50, tone: 'warn', caption: `${moves.length} of ${w.keys.length} keys (${pct}%) must be copied to a different shard.` });
        t.note(
          i.strategy === SHARD_STRATS[0]
            ? `hash mod N: changing N from ${w.count - 1} to ${w.count} moved ${pct}% of keys. Expect about ${Math.round((1 - 1 / w.count) * 100)}%.`
            : `Consistent hashing: only ${pct}% moved. Expect about ${Math.round(100 / w.count)}% (1/N).`,
          { tone: pct > 50 ? 'err' : 'ok', title: w.lastMove },
        );
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Connection pooling                                                  */
/* ------------------------------------------------------------------ */

interface PoolWorld {
  timeline: BarItem[];
  result: Record<string, string | number>;
}

export const connectionPool = defineLab({
  id: 'connection-pool',
  title: 'Connection pooling',
  category: 'Databases',
  topics: ['Profiling Performance', 'Scaling Databases', 'PostgreSQL'],
  summary: 'Opening a database connection costs a TCP + TLS + auth handshake, and the server allows only a few. A pool keeps connections open and hands them out; extra requests wait in a queue instead of failing.',
  learn: [
    'Each PostgreSQL connection is a server process using memory. max_connections is usually a few hundred at most.',
    'Without a pool, every request pays the connection setup cost and a traffic spike exhausts max_connections (FATAL: too many clients).',
    'A pool (pg-pool, HikariCP, PgBouncer) keeps N connections open. Requests borrow one and give it back.',
    'Pool too small → requests queue. Pool too big → the database is overloaded. Size it from measurements.',
  ],
  tryThis: ['Run 6 requests with no pool: 2 fail.', 'Use a pool of 2, then 4, and compare the waits in the timeline.'],
  nodes: [n('users', '6 requests at once', 'user', 0, 50), n('api', 'API server', 'server', 32, 50), n('pool', 'Connection pool', 'pool', 64, 50), n('db', 'PostgreSQL', 'db', 96, 50, 'max_connections = 4')],
  edges: edges('users-api', 'api-pool', 'pool-db'),
  settings: [
    { name: 'mode', label: 'Mode', type: 'select', options: ['pool (reuse open connections)', 'no pool (new connection per request)'] },
    { name: 'size', label: 'Pool size', type: 'select', options: ['2', '3', '4'] },
  ],
  init: (): PoolWorld => ({ timeline: [], result: {} }),
  view: (w) => ({
    panels: [bars('⏱️ Per-request timeline (green = query, orange = connect)', w.timeline), stats('📊 Result', Object.keys(w.result).length ? w.result : { 'run it': '—' })],
  }),
  actions: [
    {
      id: 'burst',
      label: 'Send 6 requests at once',
      kind: 'primary',
      run: (t, w, i) => {
        const Q = 50;
        const CONNECT = 30;
        const N = 6;
        t.many(
          Array.from({ length: N }, () => ['users', 'api', 'GET /orders'] as PacketSpec),
          { ms: 5, caption: '6 requests arrive at the same time. Each needs one database query of about 50 ms.' },
        );
        w.timeline = [];
        if (i.mode.startsWith('no pool')) {
          const ok = 4;
          t.many(
            Array.from({ length: N }, (_, k) => ['api', 'db', 'connect (TCP+TLS+auth)', 'warn', k < ok ? 'connected' : 'FATAL: too many clients'] as PacketSpec),
            { ms: CONNECT, tone: 'warn', caption: 'Every request opens its own connection. The server only accepts 4, so the last 2 are refused.' },
          );
          t.many(
            Array.from({ length: ok }, () => ['api', 'db', 'SELECT …', 'db', 'rows'] as PacketSpec),
            { ms: Q, tone: 'db' },
          );
          for (let k = 0; k < N; k++) {
            w.timeline.push({ label: `request ${k + 1} connect`, start: 0, dur: CONNECT, tone: k < ok ? 'event' : 'err', meta: k < ok ? `${CONNECT} ms` : 'refused' });
            if (k < ok) w.timeline.push({ label: `request ${k + 1} query`, start: CONNECT, dur: Q, tone: 'ok' });
          }
          t.many(
            Array.from({ length: N }, (_, k) => ['api', 'users', k < ok ? '200 OK' : '500 DB unavailable'] as PacketSpec),
            { ms: 5, caption: 'Two users get errors and every successful request paid 30 ms extra to connect.' },
          );
          w.result = { mode: 'no pool', succeeded: ok, failed: N - ok, 'slowest response': `${CONNECT + Q + 10} ms` };
          return;
        }
        const P = num(i.size, 2);
        t.many(
          Array.from({ length: N }, () => ['api', 'pool', 'acquire()', 'info'] as PacketSpec),
          { ms: 1, caption: `The pool already holds ${P} open connections (opened once at startup). Each request asks to borrow one.` },
        );
        const waves = Math.ceil(N / P);
        for (let wv = 0; wv < waves; wv++) {
          const batch = Array.from({ length: Math.min(P, N - wv * P) }, (_, k) => wv * P + k);
          const waiting = N - (wv + 1) * P;
          t.many(
            batch.map((k) => ['pool', 'db', `req ${k + 1}: SELECT …`, 'db', 'rows'] as PacketSpec),
            {
              ms: Q,
              tone: 'db',
              at: waiting > 0 ? ['pool'] : [],
              caption: waiting > 0 ? `Wave ${wv + 1}: ${batch.length} requests use the ${P} connections; ${waiting} wait in the pool queue.` : `Wave ${wv + 1}: the last requests run as soon as connections are released.`,
            },
          );
          for (const k of batch) w.timeline.push({ label: `request ${k + 1}`, start: wv * Q, dur: Q, tone: 'ok', meta: wv ? `waited ${wv * Q} ms` : 'no wait' });
        }
        t.many(
          Array.from({ length: N }, () => ['api', 'users', '200 OK'] as PacketSpec),
          { ms: 5, caption: 'Everyone succeeds. Some waited in the queue, but nobody paid the connection cost or got an error.' },
        );
        w.result = { mode: `pool of ${P}`, succeeded: N, failed: 0, 'slowest response': `${waves * Q + 10} ms` };
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* CAP theorem                                                         */
/* ------------------------------------------------------------------ */

const CAP = ['CP: refuse writes during a partition', 'AP: accept writes, reconcile later'];

interface CapWorld {
  a: { v: number; ts: number };
  b: { v: number; ts: number };
  split: boolean;
  bookings: number;
  history: ListItem[];
}

function book(t: Tracer, w: CapWorld, side: 'a' | 'b', mode: string, ctx: Ctx) {
  const me = side === 'a' ? 'na' : 'nb';
  const peer = side === 'a' ? 'nb' : 'na';
  const client = side === 'a' ? 'ca' : 'cb';
  t.send(client, me, 'book 1 seat', { ms: 10 });
  const local = w[side];
  if (local.v <= 0) {
    t.reply(me, client, '409 sold out', { ms: 10 });
    return;
  }
  if (!w.split) {
    w.a = { v: local.v - 1, ts: ctx.now() };
    w.b = { ...w.a };
    w.bookings++;
    t.call(me, peer, 'replicate seats_left', 'ack', { tone: 'event', ms: 80, caption: 'The network is healthy: the node replicates to its peer before confirming.' });
    t.reply(me, client, '200 booked', { ms: 10 });
    w.history.unshift({ key: `${w.history.length}`, text: `booked via ${me}: seats_left=${w.a.v} on both nodes`, tone: 'ok' });
    return;
  }
  t.call(me, peer, 'replicate seats_left', '✖ unreachable', { tone: 'event', backTone: 'err', ms: 2000, caption: 'The link between the data centres is cut. The peer cannot be reached.' });
  if (mode === CAP[0]) {
    t.work(me, 'no quorum → reject', { tone: 'warn', caption: 'CP choice: without confirming with the peer, the node cannot guarantee consistency, so it refuses the write.' });
    t.reply(me, client, '503 try again later', { ms: 10, caption: 'Consistent but not available: users on this side cannot book until the network heals.' });
    w.history.unshift({ key: `${w.history.length}`, text: `${me} refused a booking (partition, CP)`, tone: 'warn' });
    return;
  }
  w[side] = { v: local.v - 1, ts: ctx.now() };
  w.bookings++;
  t.work(me, 'accept locally', { tone: 'warn', caption: 'AP choice: the node accepts the write locally and will sync later. Available, but the two nodes now disagree.' });
  t.reply(me, client, '200 booked (local only)', { ms: 10 });
  w.history.unshift({ key: `${w.history.length}`, text: `booked via ${me} during partition: A=${w.a.v}, B=${w.b.v}`, tone: 'warn' });
}

export const capTheorem = defineLab({
  id: 'cap-theorem',
  title: 'CAP theorem: a network partition',
  category: 'Databases',
  topics: ['CAP Theorem', 'Data Replication', 'Failure modes'],
  summary: 'Two database nodes in different regions sell seats on the same flight. Cut the network between them and choose: refuse writes (consistency) or keep accepting them (availability) and reconcile later.',
  learn: [
    'CAP: when a network Partition happens, a distributed system must choose Consistency or Availability.',
    'CP systems (e.g. etcd, ZooKeeper, a single-primary SQL cluster) reject operations that cannot be confirmed.',
    'AP systems (e.g. Cassandra, DynamoDB) keep serving and resolve conflicts later. Last-write-wins is simple but can silently drop updates; CRDTs merge them.',
    'Without a partition you can have both. PACELC adds: otherwise, you trade Latency vs Consistency.',
  ],
  tryThis: [
    'Book a seat normally: both nodes agree.',
    'Cut the network. In CP mode, booking fails. Switch to AP: both sides can book, and they disagree.',
    'Heal the network and see what last-write-wins does to the seat count.',
  ],
  nodes: [
    n('ca', 'Client · India', 'user', 0, 10),
    n('na', 'DB node A', 'db', 55, 10, 'Mumbai'),
    n('cb', 'Client · USA', 'user', 0, 90),
    n('nb', 'DB node B', 'db', 55, 90, 'Virginia'),
  ],
  edges: (w: CapWorld): EdgeDef[] => [
    { from: 'ca', to: 'na' },
    { from: 'cb', to: 'nb' },
    { from: 'na', to: 'nb', label: w.split ? '✂ network partition' : 'replication link', dashed: w.split, tone: w.split ? 'err' : 'event' },
  ],
  settings: [{ name: 'mode', label: 'During a partition', type: 'select', options: CAP }],
  init: (): CapWorld => ({ a: { v: 10, ts: 0 }, b: { v: 10, ts: 0 }, split: false, bookings: 0, history: [] }),
  view: (w) => ({
    panels: [
      stats(
        '✈️ seats_left',
        { 'node A says': w.a.v, 'node B says': w.b.v, 'seats actually booked': w.bookings, 'true seats left': 10 - w.bookings, network: w.split ? 'PARTITIONED' : 'healthy' },
        { 'node A says': w.a.v !== w.b.v ? 'warn' : 'ok', 'node B says': w.a.v !== w.b.v ? 'warn' : 'ok', network: w.split ? 'err' : 'ok' },
      ),
      list('📜 History', w.history.slice(0, 12)),
    ],
    nodes: { na: { badge: `seats_left = ${w.a.v}`, tone: w.a.v !== w.b.v ? 'warn' : 'db' }, nb: { badge: `seats_left = ${w.b.v}`, tone: w.a.v !== w.b.v ? 'warn' : 'db' } },
  }),
  actions: [
    { id: 'ba', label: 'Book a seat via node A', kind: 'primary', run: (t, w, i, ctx) => book(t, w, 'a', i.mode, ctx) },
    { id: 'bb', label: 'Book a seat via node B', run: (t, w, i, ctx) => book(t, w, 'b', i.mode, ctx) },
    {
      id: 'read',
      label: 'Read seats via node B',
      kind: 'ghost',
      run: (t, w) => {
        t.call('cb', 'nb', 'GET seats_left', String(w.b.v), { tone: 'db', ms: 10, caption: w.a.v !== w.b.v ? `Node B answers ${w.b.v}, but node A says ${w.a.v}. Users see different truths.` : 'Both nodes agree.' });
      },
    },
    {
      id: 'cut',
      label: '✂ Cut the network',
      kind: 'danger',
      run: (t, w) => {
        w.split = true;
        t.note('The link between Mumbai and Virginia is down. Each node is still running and reachable by its local clients.', { tone: 'err', title: 'Network partition' });
      },
    },
    {
      id: 'heal',
      label: 'Heal the network',
      run: (t, w) => {
        if (!w.split) {
          t.note('The network is already healthy.');
          return;
        }
        w.split = false;
        if (w.a.v === w.b.v) {
          t.call('na', 'nb', 'sync', 'already equal', { tone: 'event', ms: 80 });
          return;
        }
        const winner = w.a.ts >= w.b.ts ? 'a' : 'b';
        const before = `A=${w.a.v}, B=${w.b.v}`;
        const val = w[winner].v;
        w.a = { v: val, ts: w[winner].ts };
        w.b = { v: val, ts: w[winner].ts };
        t.call('na', 'nb', 'anti-entropy sync', `last write wins → ${val}`, { tone: 'event', ms: 80, caption: `The nodes compare versions (${before}). Last-write-wins keeps the newer value from node ${winner.toUpperCase()}.` });
        const truth = 10 - w.bookings;
        if (val !== truth)
          t.note(`seats_left is now ${val}, but ${w.bookings} seats were really sold (true value ${truth}). LWW silently dropped a booking: the flight is oversold. A CRDT counter would merge both decrements instead.`, {
            tone: 'err',
            title: 'Conflict: booking lost',
          });
        w.history.unshift({ key: `${w.history.length}`, text: `healed: ${before} → ${val} (LWW)`, tone: val !== truth ? 'err' : 'ok' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* SQL vs document database                                            */
/* ------------------------------------------------------------------ */

interface DocOrder {
  _id: number;
  customer: { name: string; city: string };
  items: { sku: string; name: string; qty: number; price: number }[];
  total: number;
}
interface NoSqlWorld {
  sql: SqlDb;
  docs: DocOrder[];
  last: string;
}

export const sqlVsDocument = defineLab({
  id: 'sql-vs-nosql',
  title: 'SQL vs document database (MongoDB)',
  category: 'Databases',
  topics: ['NoSQL databases', 'MongoDB', 'Relational databases', 'PostgreSQL'],
  summary: 'The same orders stored two ways. SQL splits them into tables and JOINs on read; MongoDB stores each order as one nested document. Reads, updates and analytics cost different amounts in each.',
  learn: [
    'Relational: data is normalized into tables with foreign keys. Flexible queries, JOINs and strong transactions.',
    'Document: data that is read together is stored together. One order = one document, read in a single lookup.',
    'Embedding copies data. Renaming a product means updating every order document that embeds it (or accepting old names).',
    'Other NoSQL families: key-value (Redis, DynamoDB), wide-column (Cassandra), graph (Neo4j), time-series (InfluxDB, TimescaleDB).',
  ],
  nodes: [n('api', 'Order API', 'server', 0, 50), n('pg', 'PostgreSQL', 'db', 75, 10, 'tables + JOINs'), n('mongo', 'MongoDB', 'db', 75, 90, 'documents')],
  edges: edges('api-pg', 'api-mongo'),
  init: (): NoSqlWorld => {
    const sql = new SqlDb(`
      CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
      CREATE TABLE products (sku TEXT PRIMARY KEY, name TEXT, price INT);
      CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INT);
      CREATE TABLE order_items (order_id INT, sku TEXT, qty INT);
      INSERT INTO customers VALUES (1,'Asha','Pune'), (2,'Ben','Lagos');
      INSERT INTO products VALUES ('P1','USB-C Cable',499), ('P2','Wireless Mouse',1299), ('P3','Keyboard',4999);
      INSERT INTO orders VALUES (1001,1), (1002,2), (1003,1);
      INSERT INTO order_items VALUES (1001,'P1',2), (1001,'P2',1), (1001,'P3',1), (1002,'P1',3), (1003,'P1',1);`);
    const docs: DocOrder[] = [
      { _id: 1001, customer: { name: 'Asha', city: 'Pune' }, items: [{ sku: 'P1', name: 'USB-C Cable', qty: 2, price: 499 }, { sku: 'P2', name: 'Wireless Mouse', qty: 1, price: 1299 }, { sku: 'P3', name: 'Keyboard', qty: 1, price: 4999 }], total: 7296 },
      { _id: 1002, customer: { name: 'Ben', city: 'Lagos' }, items: [{ sku: 'P1', name: 'USB-C Cable', qty: 3, price: 499 }], total: 1497 },
      { _id: 1003, customer: { name: 'Asha', city: 'Pune' }, items: [{ sku: 'P1', name: 'USB-C Cable', qty: 1, price: 499 }], total: 499 },
    ];
    return { sql, docs, last: '' };
  },
  view: (w) => ({
    panels: [
      w.sql.panel('products', { title: '🐘 products' }),
      w.sql.panel('order_items', { title: '🐘 order_items' }),
      code('🍃 MongoDB: orders collection', JSON.stringify(w.docs.slice(0, 2), null, 2), undefined, false),
      code('📦 Last result', w.last || '(none yet)'),
    ],
  }),
  actions: [
    {
      id: 'sqlread',
      label: 'Load order 1001 from SQL',
      kind: 'primary',
      run: (t, w) => {
        const q = `SELECT o.id, c.name, c.city, p.name AS product, i.qty, p.price
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN order_items i ON i.order_id = o.id
JOIN products p ON p.sku = i.sku
WHERE o.id = 1001`;
        const rows = w.sql.all(q);
        t.call('api', 'pg', 'SELECT … 3 JOINs WHERE o.id = 1001', `${rows.length} flat rows`, { tone: 'db', ms: 6, detail: q, caption: 'Four tables are joined. The result is flat: order and customer columns repeat on every item row.' });
        t.work('api', 'reshape rows → nested JSON', { caption: 'The application (or ORM) groups the flat rows back into one order object with an items array.' });
        w.last = JSON.stringify(rows, null, 2);
      },
    },
    {
      id: 'mread',
      label: 'Load order 1001 from MongoDB',
      run: (t, w) => {
        const doc = w.docs.find((d) => d._id === 1001);
        t.call('api', 'mongo', 'db.orders.findOne({_id: 1001})', '1 document', { tone: 'db', ms: 3, detail: JSON.stringify(doc, null, 2), caption: 'One lookup by primary key returns the whole nested order, exactly the shape the API needs.' });
        w.last = JSON.stringify(doc, null, 2);
      },
    },
    {
      id: 'rename',
      label: 'Rename product P1 in both',
      fields: [{ name: 'name', label: 'New name', default: 'USB-C Cable 2m' }],
      run: (t, w, i) => {
        const r = w.sql.run('UPDATE products SET name = ? WHERE sku = ?', [i.name, 'P1']);
        t.call('api', 'pg', "UPDATE products SET name = ? WHERE sku = 'P1'", `${r.changes} row`, { tone: 'db', caption: 'SQL: the name lives in one row. Every order sees it through the JOIN.' });
        let m = 0;
        for (const d of w.docs)
          for (const it of d.items)
            if (it.sku === 'P1') {
              it.name = i.name;
              m++;
            }
        t.call('api', 'mongo', 'updateMany({"items.sku":"P1"}, {$set:{"items.$.name":…}})', `modified ${m} docs`, {
          tone: 'db',
          caption: `MongoDB: the name was copied into ${m} order documents, so all of them must be rewritten (or you decide old orders keep the old name).`,
        });
      },
    },
    {
      id: 'agg',
      label: 'Units sold per product (analytics)',
      kind: 'ghost',
      run: (t, w) => {
        const q = 'SELECT p.name, SUM(i.qty) AS units FROM order_items i JOIN products p ON p.sku = i.sku GROUP BY p.name ORDER BY units DESC';
        const rows = w.sql.all(q);
        t.call('api', 'pg', 'SELECT … GROUP BY product', `${rows.length} rows`, { tone: 'db', detail: `${q}\n\n${JSON.stringify(rows, null, 2)}` });
        const agg: Record<string, number> = {};
        for (const d of w.docs) for (const it of d.items) agg[it.name] = (agg[it.name] ?? 0) + it.qty;
        t.call('api', 'mongo', 'aggregate([$unwind items, $group])', `${Object.keys(agg).length} groups`, {
          tone: 'db',
          detail: `db.orders.aggregate([\n  { $unwind: "$items" },\n  { $group: { _id: "$items.name", units: { $sum: "$items.qty" } } }\n])\n\n${JSON.stringify(agg, null, 2)}`,
          caption: 'Both can do it. SQL is usually more natural for ad-hoc analytics across entities.',
        });
        w.last = JSON.stringify(rows, null, 2);
      },
    },
  ],
});

export const databaseScaleLabs = [replication, sharding, connectionPool, capTheorem, sqlVsDocument];
