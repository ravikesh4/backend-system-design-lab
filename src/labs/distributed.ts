import { kv, list, stats, table } from '../engine/panels';
import { num, pick } from '../engine/sim/util';
import type { PacketSpec, Tracer } from '../engine/tracer';
import { defineLab, type NodeState } from '../engine/types';
import { edges, n } from './common';

const CAT = 'Distributed systems';

/* ------------------------------------------------------------------ */
/* Unique ID generation                                                */
/* ------------------------------------------------------------------ */

const ID_STRATS = ['Snowflake (time + machine + sequence)', 'Database auto-increment', 'UUID v4 (random)', 'UUID v7 (time-ordered)'];
const EPOCH = Date.UTC(2020, 0, 1);

interface IdWorld {
  ids: { id: string; by: string; order: number; note: string }[];
  last: Record<string, { ts: number; seq: number }>;
  skew: Record<string, number>;
  dbNext: number;
  made: number;
  waits: number;
}

function snowflake(w: IdWorld, gen: string, nowMs: number): { id: string; note: string; waited: boolean } {
  const machine = Number(gen.slice(3));
  let ts = nowMs - EPOCH + (w.skew[gen] ?? 0);
  const st = w.last[gen] ?? { ts: 0, seq: -1 };
  let waited = false;
  if (ts < st.ts) {
    // clock went backwards: keep using the last timestamp (never reuse an old one)
    ts = st.ts;
    waited = true;
  }
  let seq = ts === st.ts ? st.seq + 1 : 0;
  if (seq > 4095) {
    ts = st.ts + 1; // sequence exhausted: wait for the next millisecond
    seq = 0;
    waited = true;
  }
  w.last[gen] = { ts, seq };
  const id = (BigInt(ts) << 22n) | (BigInt(machine) << 12n) | BigInt(seq);
  return { id: id.toString(), note: `time ${ts} ms · machine ${machine} · seq ${seq}`, waited };
}

function uuid7(nowMs: number): string {
  const hex = nowMs.toString(16).padStart(12, '0');
  const r = crypto.randomUUID().replace(/-/g, '');
  const s = `${hex}7${r.slice(13, 16)}${((parseInt(r[16], 16) & 0x3) | 0x8).toString(16)}${r.slice(17, 32)}`;
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

function makeId(w: IdWorld, strat: string, gen: string, nowMs: number) {
  w.made++;
  if (strat === ID_STRATS[0]) return snowflake(w, gen, nowMs);
  if (strat === ID_STRATS[1]) return { id: String(w.dbNext++), note: 'next value of the sequence', waited: false };
  if (strat === ID_STRATS[2]) return { id: crypto.randomUUID(), note: '122 random bits', waited: false };
  return { id: uuid7(nowMs), note: '48-bit ms time + random', waited: false };
}

const isSorted = (w: IdWorld, strat: string) => {
  const byCreation = [...w.ids].sort((a, b) => a.order - b.order).map((x) => x.id);
  const byId = [...w.ids].sort((a, b) => (strat === ID_STRATS[0] || strat === ID_STRATS[1] ? (BigInt(a.id) < BigInt(b.id) ? -1 : 1) : a.id < b.id ? -1 : 1)).map((x) => x.id);
  return byCreation.every((x, k) => x === byId[k]);
};

export const uniqueIds = defineLab({
  id: 'unique-ids',
  title: 'Unique IDs: Snowflake vs auto-increment vs UUID',
  category: CAT,
  topics: [],
  summary: 'Generate ids on several machines at once. See which methods need coordination, which ids sort by time, what happens in a burst of thousands of ids per millisecond and when a clock jumps backwards.',
  learn: [
    'A single database sequence is simple and ordered, but every id is a round trip to one primary: a bottleneck and a single point of failure.',
    'UUID v4 needs no coordination but is random: 128 bits, not sortable, and new rows land on random index pages.',
    'Snowflake packs 41 bits of milliseconds, 10 bits of machine id and 12 bits of sequence into 64 bits: no coordination per id, roughly time-ordered.',
    'Each machine can make 4,096 ids per millisecond; after that it waits for the next millisecond.',
    'UUID v7 puts the time first, so it sorts by creation time like Snowflake but needs no machine ids.',
  ],
  tryThis: ['Generate ids with each strategy, then press "Check the order".', 'Run the burst with Snowflake and read how many times it waited.', 'Make machine 2\'s clock go back, then generate again.'],
  nodes: [
    n('app', 'Services', 'client', 0, 50, 'need new ids'),
    n('gen1', 'Machine 1', 'server', 45, 8, 'id generator'),
    n('gen2', 'Machine 2', 'server', 45, 50, 'id generator'),
    n('gen3', 'Machine 3', 'server', 45, 92, 'id generator'),
    n('db', 'Database', 'db', 95, 50, 'AUTO_INCREMENT'),
    n('ntp', 'Time source', 'clock', 95, 92, 'NTP'),
  ],
  edges: edges('app-gen1', 'app-gen2', 'app-gen3', '~app-db', '~gen3-ntp'),
  settings: [{ name: 'strategy', label: 'Strategy', type: 'select', options: ID_STRATS, reset: true }],
  init: (): IdWorld => ({ ids: [], last: {}, skew: {}, dbNext: 1001, made: 0, waits: 0 }),
  view: (w, ctx) => {
    const strat = ctx.settings.strategy ?? ID_STRATS[0];
    const nodes: Record<string, NodeState> = {};
    for (const g of ['gen1', 'gen2', 'gen3']) if (w.skew[g]) nodes[g] = { badge: `clock ${w.skew[g]} ms`, tone: 'warn' };
    return {
      nodes,
      panels: [
        table('🔢 Generated ids (newest first)', ['id', 'made by', 'what is inside'], w.ids.slice(-12).reverse().map((x) => [x.id, x.by, x.note])),
        stats('📊 This strategy', {
          'ids made': w.made,
          'bits per id': strat === ID_STRATS[0] ? 64 : strat === ID_STRATS[1] ? 64 : 128,
          'coordination per id': strat === ID_STRATS[1] ? 'yes (DB round trip)' : 'none',
          'sorted by time': w.ids.length > 1 ? (isSorted(w, strat) ? 'yes' : 'no') : '—',
          'waited for next ms': w.waits,
        }),
      ],
    };
  },
  actions: [
    {
      id: 'gen',
      label: 'Generate 6 ids on random machines',
      kind: 'primary',
      run: (t, w, i) => {
        const strat = i.strategy;
        const pk: PacketSpec[] = [];
        for (let k = 0; k < 6; k++) {
          const gen = pick(['gen1', 'gen2', 'gen3']);
          const r = makeId(w, strat, gen, Date.now() + k);
          w.ids.push({ id: r.id, by: strat === ID_STRATS[1] ? 'database' : gen.replace('gen', 'machine '), order: w.made, note: r.note });
          if (r.waited) w.waits++;
          pk.push(strat === ID_STRATS[1] ? ['app', 'db', `INSERT … RETURNING id → ${r.id}`, 'db'] : ['app', gen, `next_id() → ${r.id.length > 20 ? r.id.slice(0, 13) + '…' : r.id}`, 'req']);
        }
        if (strat === ID_STRATS[1]) t.many(pk.slice(0, 6), { ms: 5, caption: 'Every id is a round trip to the one database primary that owns the sequence. Simple and ordered, but it caps throughput and fails if the primary is down.' });
        else t.many(pk, { ms: 0.01, caption: strat === ID_STRATS[0] ? 'Each machine builds the id locally from its clock, its machine id and a counter. No network call: the generator is a library inside each service.' : strat === ID_STRATS[2] ? 'Random 122-bit values: collisions are practically impossible without any coordination, but the ids have no order.' : 'UUID v7 starts with the millisecond timestamp, then random bits: sortable by time and still coordination-free.' });
      },
    },
    {
      id: 'burst',
      label: 'Burst: 5,000 ids in the same millisecond on machine 1',
      run: (t, w, i) => {
        const strat = i.strategy;
        if (strat !== ID_STRATS[0]) {
          w.made += 5000;
          if (strat === ID_STRATS[1]) w.dbNext += 5000;
          t.call('app', strat === ID_STRATS[1] ? 'db' : 'gen1', '5,000 ids', strat === ID_STRATS[1] ? '5,000 round trips' : 'done', {
            ms: strat === ID_STRATS[1] ? 5000 * 0.5 : 2,
            tone: strat === ID_STRATS[1] ? 'warn' : 'ok',
            caption: strat === ID_STRATS[1] ? 'The sequence handles it, but 5,000 network round trips to one primary take seconds unless ids are fetched in blocks (each server reserves 1,000 at a time).' : 'Random and time-ordered UUIDs need no counter, so a burst is just CPU work.',
          });
          return;
        }
        const now = Date.now();
        let waits = 0;
        let lastNote = '';
        for (let k = 0; k < 5000; k++) {
          const r = snowflake(w, 'gen1', now);
          w.made++;
          if (r.waited) waits++;
          if (k === 4095 || k === 4096 || k === 4999) w.ids.push({ id: r.id, by: 'machine 1', order: w.made, note: r.note });
          lastNote = r.note;
        }
        w.waits += waits;
        t.work('gen1', `4,096 ids, then wait for the next ms (${waits}×)`, {
          ms: 1 + waits,
          tone: 'warn',
          caption: `The 12-bit sequence allows 4,096 ids per millisecond per machine. Id 4,097 had to wait for the next millisecond (sequence back to 0). Last id: ${lastNote}. More throughput means more machines, not a bigger counter.`,
        });
      },
    },
    {
      id: 'skew',
      label: 'Machine 2\'s clock jumps back 5 ms (NTP correction)',
      kind: 'danger',
      run: (t, w, i) => {
        w.skew.gen2 = (w.skew.gen2 ?? 0) - 5;
        t.send('ntp', 'gen2', 'set clock −5 ms', { tone: 'warn', caption: 'An NTP correction moves machine 2\'s clock backwards.' });
        if (i.strategy !== ID_STRATS[0]) {
          t.note(i.strategy === ID_STRATS[3] ? 'UUID v7: the next ids sort a few ms earlier than ones already made, so time order is slightly off, but they stay unique because of the random bits.' : 'This strategy does not use the machine clock for uniqueness, so nothing breaks.', { tone: 'ok' });
          return;
        }
        const r = snowflake(w, 'gen2', Date.now());
        w.made++;
        w.ids.push({ id: r.id, by: 'machine 2', order: w.made, note: r.note });
        if (r.waited) w.waits++;
        t.work('gen2', r.waited ? 'clock is behind last id: reuse last timestamp' : 'clock still ahead of last id', {
          tone: r.waited ? 'warn' : 'ok',
          caption: r.waited
            ? 'The generator remembers the last timestamp it used. Because the clock is now behind it, it keeps using the last timestamp and increments the sequence instead of going back, so no id can repeat. For a big jump, real generators stop and alert.'
            : 'The last id on this machine is older than the corrected clock, so it is safe.',
        });
      },
    },
    {
      id: 'order',
      label: 'Check the order',
      kind: 'ghost',
      run: (t, w, i) => {
        if (w.ids.length < 2) {
          t.note('Generate some ids first.');
          return;
        }
        const ok = isSorted(w, i.strategy);
        t.work('app', ok ? 'sorting ids = creation order' : 'sorted ids ≠ creation order', {
          tone: ok ? 'ok' : 'warn',
          caption: ok
            ? 'Sorting by id gives creation order, so you can paginate and sort by id, and new rows append to the end of the index.'
            : i.strategy === ID_STRATS[2]
              ? 'Random UUIDs have no order: sorting them scrambles creation time, and inserts scatter across the B-tree index.'
              : 'Ids from different machines interleave within the same millisecond, so the order is only roughly by time (k-sorted). That is usually fine.',
        });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Quorum replication (Dynamo-style key-value store)                   */
/* ------------------------------------------------------------------ */

const RING = ['a', 'b', 'c', 'd', 'e'];
interface Ver {
  value: string;
  ts: number;
  by: string;
}
interface QWorld {
  data: Record<string, Ver | null>;
  down: string[];
  hints: { holder: string; target: string; v: Ver }[];
  clock: number;
  lastRead: string;
}
const PREF = ['a', 'b', 'c'];

export const quorumKv = defineLab({
  id: 'quorum-kv',
  title: 'Quorum replication: N, R, W, hinted handoff, read repair',
  category: CAT,
  topics: [],
  summary: 'A Dynamo-style key-value store keeps each key on 3 of 5 nodes. Choose how many replicas must answer a write (W) and a read (R), take nodes down, and see when reads return stale data and how the replicas heal.',
  learn: [
    'Each key lives on N nodes (here 3: its preference list on the ring).',
    'A write succeeds after W replicas confirm; a read waits for R replies and returns the newest version.',
    'If R + W > N, every read overlaps at least one replica that has the latest successful write.',
    'With a node down, a neighbour stores the write with a hint and hands it over when the node returns (hinted handoff).',
    'A read that sees different versions sends the newest one to the stale replicas (read repair).',
    'Concurrent writes with last-writer-wins keep only the later timestamp: the other write is silently lost.',
  ],
  tryThis: ['W=1, R=1: write, take node a down, write again, bring a back and read from it.', 'Set W=2, R=2 (R+W>N) and repeat.', 'Run "Two writes at once" and see which value survives.'],
  nodes: [
    n('client', 'Client', 'client', 0, 50, 'put / get cart:42'),
    n('a', 'Node A', 'db', 45, 0, 'replica 1'),
    n('b', 'Node B', 'db', 80, 22, 'replica 2'),
    n('c', 'Node C', 'db', 80, 78, 'replica 3'),
    n('d', 'Node D', 'db', 45, 100, 'not a replica'),
    n('e', 'Node E', 'db', 25, 50, 'not a replica'),
  ],
  edges: edges('client-a', 'client-b', 'client-c', '~a-b', '~b-c', '~c-d', '~d-e', '~e-a'),
  settings: [
    { name: 'w', label: 'W (writes must reach)', type: 'select', options: ['1', '2', '3'], default: '2' },
    { name: 'r', label: 'R (reads must hear from)', type: 'select', options: ['1', '2', '3'], default: '2' },
  ],
  init: (): QWorld => ({ data: { a: null, b: null, c: null, d: null, e: null }, down: [], hints: [], clock: 0, lastRead: '—' }),
  view: (w, ctx) => {
    const W = num(ctx.settings.w, 2);
    const R = num(ctx.settings.r, 2);
    const nodes: Record<string, NodeState> = {};
    for (const id of RING) {
      const v = w.data[id];
      nodes[id] = { badge: w.down.includes(id) ? 'down' : v ? `${v.value} (t${v.ts})` : PREF.includes(id) ? 'empty' : undefined, tone: w.down.includes(id) ? 'err' : 'info', down: w.down.includes(id) };
    }
    return {
      nodes,
      panels: [
        kv('🗄️ cart:42 on each node', RING.map((id) => ({ key: `node ${id.toUpperCase()}${PREF.includes(id) ? ' (replica)' : ''}`, value: w.data[id] ? `${w.data[id]!.value}  · version t${w.data[id]!.ts} by ${w.data[id]!.by}` : '(nothing)', meta: w.down.includes(id) ? 'DOWN' : '' }))),
        list('📮 Hints waiting for handoff', w.hints.map((h) => ({ text: `${h.holder.toUpperCase()} holds "${h.v.value}" for ${h.target.toUpperCase()}`, tone: 'warn' }))),
        stats('📊 Quorum', { N: 3, W, R, 'R + W > N': R + W > 3 ? 'yes: reads see the latest write' : 'no: reads can be stale', 'last read': w.lastRead }, { 'R + W > N': R + W > 3 ? 'ok' : 'warn' }),
      ],
    };
  },
  actions: [
    {
      id: 'put',
      label: 'Write cart:42',
      kind: 'primary',
      fields: [{ name: 'value', label: 'value', default: 'shoes' }],
      run: (t, w, i) => {
        const W = num(i.w, 2);
        const v: Ver = { value: i.value || 'shoes', ts: ++w.clock, by: 'client' };
        const pk: PacketSpec[] = [];
        let acks = 0;
        const spare = RING.filter((x) => !PREF.includes(x) && !w.down.includes(x));
        for (const rep of PREF) {
          if (w.down.includes(rep)) {
            const holder = spare.shift();
            if (holder) {
              w.data[holder] = v;
              w.hints.push({ holder, target: rep, v });
              pk.push(['client', holder, `PUT (hint for ${rep.toUpperCase()})`, 'warn']);
              acks++;
            }
            continue;
          }
          w.data[rep] = v;
          pk.push(['client', rep, `PUT ${v.value} t${v.ts}`, 'db']);
          acks++;
        }
        t.many(pk, { ms: 3, caption: `The write goes to all 3 replicas of cart:42${pk.some((p) => p[3] === 'warn') ? '; a down replica\'s copy goes to a spare node with a hint (sloppy quorum)' : ''}.` });
        t.note(acks >= W ? `${acks} replicas confirmed, W = ${W}: write succeeds.` : `Only ${acks} confirmations, W = ${W}: write fails.`, { tone: acks >= W ? 'ok' : 'err', title: acks >= W ? 'write OK' : 'write failed' });
      },
    },
    {
      id: 'get',
      label: 'Read cart:42',
      fields: [{ name: 'from', label: 'ask first', type: 'select', options: ['A', 'B', 'C'], default: 'A' }],
      run: (t, w, i) => {
        const R = num(i.r, 2);
        const start = PREF.indexOf((i.from || 'A').toLowerCase());
        const order = [...PREF.slice(start), ...PREF.slice(0, start)].filter((x) => !w.down.includes(x)).slice(0, R);
        if (order.length < R) {
          w.lastRead = 'failed (not enough replicas)';
          t.note(`Only ${order.length} replicas are up, R = ${R}: the read fails.`, { tone: 'err' });
          return;
        }
        const replies = order.map((x) => ({ node: x, v: w.data[x] }));
        t.many(replies.map((r) => [r.node, 'client', r.v ? `${r.v.value} t${r.v.ts}` : 'not found', 'res'] as PacketSpec), { ms: 3, caption: `The client waits for R = ${R} replies.` });
        const newest = replies.reduce<Ver | null>((m, r) => (r.v && (!m || r.v.ts > m.ts) ? r.v : m), null);
        const stale = replies.filter((r) => (r.v?.ts ?? 0) < (newest?.ts ?? 0));
        w.lastRead = newest ? `${newest.value} (t${newest.ts})` : 'not found';
        // is the result the latest write anywhere?
        const latest = Object.values(w.data).reduce<number>((m, v) => Math.max(m, v?.ts ?? 0), 0);
        t.work('client', `result: ${w.lastRead}`, {
          tone: (newest?.ts ?? 0) < latest ? 'warn' : 'ok',
          caption: (newest?.ts ?? 0) < latest ? 'STALE: the newest write exists on other replicas, but none of the R replicas asked had it. That happens when R + W ≤ N.' : 'The newest version among the replies is returned.',
        });
        if (stale.length && newest) {
          for (const s of stale) w.data[s.node] = newest;
          t.many(stale.map((s) => ['client', s.node, `read repair → t${newest.ts}`, 'warn'] as PacketSpec), { caption: 'Read repair: replicas that answered with an older version get the newest one.' });
        }
      },
    },
    {
      id: 'toggle',
      label: 'Take a node down / bring it back',
      kind: 'danger',
      fields: [{ name: 'node', label: 'node', type: 'select', options: ['A', 'B', 'C'], default: 'A' }],
      run: (t, w, i) => {
        const id = (i.node || 'A').toLowerCase();
        if (!w.down.includes(id)) {
          w.down.push(id);
          t.work(id, 'node down', { tone: 'err', caption: `Node ${id.toUpperCase()} stops answering. Gossip spreads the news; writes for it go to a spare node with a hint.` });
          return;
        }
        w.down = w.down.filter((x) => x !== id);
        t.work(id, 'node back', { tone: 'ok', caption: `Node ${id.toUpperCase()} is back, but it missed writes while it was away.` });
        const mine = w.hints.filter((h) => h.target === id);
        if (mine.length) {
          for (const h of mine) if (!w.data[id] || w.data[id]!.ts < h.v.ts) w.data[id] = h.v;
          w.hints = w.hints.filter((h) => h.target !== id);
          t.many(mine.map((h) => [h.holder, id, `hinted handoff: ${h.v.value} t${h.v.ts}`, 'event'] as PacketSpec), { caption: 'Hinted handoff: the spare node sends the writes it kept for this node, then deletes its copy.' });
        } else t.note('No hints were stored for it, so it may still hold an old version until a read repair or anti-entropy (Merkle tree) sync fixes it.', { tone: 'warn' });
      },
    },
    {
      id: 'conflict',
      label: 'Two writes at once (last writer wins)',
      run: (t, w) => {
        const v1: Ver = { value: 'shoes', ts: ++w.clock, by: 'phone' };
        const v2: Ver = { value: 'shoes + hat', ts: ++w.clock, by: 'laptop' };
        w.data.a = v1;
        w.data.b = v2;
        w.data.c = v1;
        t.many(
          [
            ['client', 'a', `phone: ${v1.value} t${v1.ts}`, 'db'],
            ['client', 'b', `laptop: ${v2.value} t${v2.ts}`, 'db'],
          ],
          { caption: 'Two devices write the same key at almost the same time through different replicas.' },
        );
        for (const id of PREF) w.data[id] = v2;
        t.note(`Last writer wins: every replica converges to "${v2.value}" because t${v2.ts} > t${v1.ts}. Here that happens to keep both items, but if the laptop had written "hat" alone, the phone's "shoes" would be lost without an error. Version vectors detect concurrent writes and keep both for the app to merge (Dynamo's shopping cart); CRDTs merge automatically.`, { tone: 'warn', title: 'conflict resolved by timestamp' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Raft consensus                                                      */
/* ------------------------------------------------------------------ */

const RAFT = ['s1', 's2', 's3', 's4', 's5'];
interface RNode {
  role: 'follower' | 'candidate' | 'leader';
  term: number;
  voted: string | null;
  log: { term: number; cmd: string }[];
  commit: number;
  down: boolean;
}
interface RaftWorld {
  nodes: Record<string, RNode>;
  writes: number;
}
const leaderOf = (w: RaftWorld) => RAFT.find((s) => w.nodes[s].role === 'leader' && !w.nodes[s].down);
const upToDate = (a: RNode, b: RNode) => {
  const la = a.log[a.log.length - 1]?.term ?? 0;
  const lb = b.log[b.log.length - 1]?.term ?? 0;
  return la > lb || (la === lb && a.log.length >= b.log.length);
};

function elect(t: Tracer, w: RaftWorld, why: string) {
  const live = RAFT.filter((s) => !w.nodes[s].down);
  const cand = live.filter((s) => w.nodes[s].role !== 'leader').sort((a, b) => w.nodes[b].log.length - w.nodes[a].log.length || (Math.random() < 0.5 ? -1 : 1))[0];
  if (!cand) return;
  const c = w.nodes[cand];
  const term = Math.max(...RAFT.map((s) => w.nodes[s].term)) + 1;
  c.role = 'candidate';
  c.term = term;
  c.voted = cand;
  t.work(cand, `election timeout → candidate, term ${term}`, { tone: 'warn', caption: `${why} ${cand.toUpperCase()}'s randomized election timer fires first. It becomes a candidate, increments the term to ${term} and votes for itself.` });
  const votes: PacketSpec[] = [];
  let got = 1;
  for (const s of RAFT) {
    if (s === cand) continue;
    const x = w.nodes[s];
    if (x.down) continue;
    const grant = term > x.term || (term === x.term && (x.voted === null || x.voted === cand));
    const ok = grant && upToDate(c, x);
    if (term > x.term) {
      x.term = term;
      x.role = 'follower';
      x.voted = null;
    }
    if (ok) {
      x.voted = cand;
      got++;
    }
    votes.push([cand, s, 'RequestVote', 'req', ok ? 'vote YES' : 'NO (my log is newer)']);
  }
  t.many(votes, { ms: 5, caption: `RequestVote(term ${term}) goes to every node. A node votes once per term, and only for a candidate whose log is at least as up to date as its own.` });
  if (got >= 3) {
    c.role = 'leader';
    for (const s of RAFT) if (s !== cand && !w.nodes[s].down) w.nodes[s].role = 'follower';
    t.work(cand, `LEADER of term ${term} (${got}/5 votes)`, { tone: 'ok', caption: `${got} of 5 votes is a majority. ${cand.toUpperCase()} is leader and starts sending heartbeats so nobody else starts an election.` });
  } else {
    c.role = 'follower';
    t.note(`Only ${got} votes: no majority (3 of 5 needed), so there is no leader. The cluster cannot accept writes until a majority of nodes is reachable.`, { tone: 'err', title: 'no leader' });
  }
}

export const raft = defineLab({
  id: 'raft',
  title: 'Consensus with Raft: leader election and log replication',
  category: CAT,
  topics: [],
  summary: 'Five servers agree on one ordered log, even when some crash. Elect a leader, replicate writes, crash the leader and watch a new one take over without losing committed data.',
  learn: [
    'Raft keeps the same ordered log on every server; each server applies it to the same state machine.',
    'One leader per term handles all writes. Followers that stop hearing heartbeats start an election.',
    'A candidate needs votes from a majority (3 of 5) and only gets them if its log is at least as up to date.',
    'An entry is committed once a majority has stored it; committed entries survive any minority of failures.',
    'With 3 of 5 servers down, there is no majority: the cluster stays safe but cannot accept writes (CP).',
  ],
  tryThis: ['Elect a leader and make 2 writes.', 'Crash the leader, then write again.', 'Crash 3 servers and try to write.'],
  nodes: [
    n('client', 'Client', 'client', 0, 50, 'SET x = …'),
    n('s1', 'Server 1', 'server', 40, 0),
    n('s2', 'Server 2', 'server', 85, 15),
    n('s3', 'Server 3', 'server', 100, 70),
    n('s4', 'Server 4', 'server', 55, 100),
    n('s5', 'Server 5', 'server', 25, 70),
  ],
  edges: edges('~s1-s2', '~s2-s3', '~s3-s4', '~s4-s5', '~s5-s1', '~s1-s3', '~s2-s4', 'client-s5', 'client-s1'),
  init: (): RaftWorld => ({ nodes: Object.fromEntries(RAFT.map((s) => [s, { role: 'follower', term: 0, voted: null, log: [], commit: 0, down: false } as RNode])), writes: 0 }),
  view: (w) => {
    const nodes: Record<string, NodeState> = {};
    for (const s of RAFT) {
      const x = w.nodes[s];
      nodes[s] = { badge: x.down ? 'crashed' : `${x.role} · t${x.term} · log ${x.log.length}`, tone: x.down ? 'err' : x.role === 'leader' ? 'ok' : x.role === 'candidate' ? 'warn' : 'info', down: x.down };
    }
    const L = leaderOf(w);
    return {
      nodes,
      panels: [
        table(
          '🧾 Logs',
          ['server', 'role', 'term', 'log (term:command)', 'committed'],
          RAFT.map((s) => {
            const x = w.nodes[s];
            return [s, x.down ? 'crashed' : x.role, x.term, x.log.map((e) => `${e.term}:${e.cmd}`).join('  ') || '—', x.commit];
          }),
          RAFT,
        ),
        stats('📊 Cluster', { leader: L ?? 'none', 'servers up': RAFT.filter((s) => !w.nodes[s].down).length, 'majority needed': 3, 'committed entries': L ? w.nodes[L].commit : Math.max(...RAFT.map((s) => w.nodes[s].commit)) }, { leader: L ? 'ok' : 'warn' }),
      ],
    };
  },
  actions: [
    {
      id: 'elect',
      label: 'Start the cluster (elect a leader)',
      kind: 'primary',
      run: (t, w) => {
        if (leaderOf(w)) {
          t.note(`There is already a leader: ${leaderOf(w)}.`);
          return;
        }
        elect(t, w, 'No heartbeats are arriving.');
      },
    },
    {
      id: 'write',
      label: 'Client write',
      fields: [{ name: 'cmd', label: 'command', default: '' }],
      run: (t, w, i) => {
        const L = leaderOf(w);
        if (!L) {
          t.send('client', 's1', 'SET', { tone: 'err', caption: 'No leader: the write is rejected. Elect a leader first (or bring servers back).' });
          return;
        }
        const cmd = i.cmd || `x=${++w.writes}`;
        const leader = w.nodes[L];
        leader.log.push({ term: leader.term, cmd });
        t.send('client', L, `SET ${cmd}`, { caption: `Writes always go to the leader (${L}). It appends the entry to its log at index ${leader.log.length}.` });
        const pk: PacketSpec[] = [];
        let stored = 1;
        for (const s of RAFT) {
          if (s === L) continue;
          const x = w.nodes[s];
          if (x.down) continue;
          x.log = leader.log.map((e) => ({ ...e }));
          x.term = leader.term;
          stored++;
          pk.push([L, s, `AppendEntries #${leader.log.length}`, 'req', 'stored']);
        }
        if (pk.length) t.many(pk, { ms: 5, caption: 'The leader sends the entry (and anything a follower is missing) to every follower. Each one checks it matches the leader\'s log and stores it.' });
        if (stored >= 3) {
          leader.commit = leader.log.length;
          for (const s of RAFT) if (!w.nodes[s].down) w.nodes[s].commit = leader.commit;
          t.work(L, `committed #${leader.commit} (${stored}/5 have it)`, { tone: 'ok', caption: 'A majority stored it, so it is committed: it will be in every future leader\'s log. The leader applies it and answers the client.' });
          t.reply(L, 'client', 'OK');
        } else t.note(`Only ${stored} servers stored it: not a majority, so it is not committed and the client gets no OK.`, { tone: 'err', title: 'not committed' });
      },
    },
    {
      id: 'crash-leader',
      label: 'Crash the leader',
      kind: 'danger',
      run: (t, w) => {
        const L = leaderOf(w);
        if (!L) {
          t.note('There is no leader right now.');
          return;
        }
        w.nodes[L].down = true;
        w.nodes[L].role = 'follower';
        t.work(L, 'crashed', { tone: 'err', caption: `${L} crashes. Followers stop receiving heartbeats.` });
        elect(t, w, 'Heartbeats stopped.');
      },
    },
    {
      id: 'toggle',
      label: 'Crash / restore a server',
      fields: [{ name: 's', label: 'server', type: 'select', options: RAFT, default: 's2' }],
      run: (t, w, i) => {
        const s = i.s || 's2';
        const x = w.nodes[s];
        x.down = !x.down;
        if (x.down) {
          const wasLeader = x.role === 'leader';
          x.role = 'follower';
          t.work(s, 'crashed', { tone: 'err', caption: `${s} crashes. ${RAFT.filter((y) => !w.nodes[y].down).length} of 5 are still up.` });
          if (wasLeader) elect(t, w, 'The leader crashed.');
          return;
        }
        const L = leaderOf(w);
        t.work(s, 'restarted', { tone: 'ok', caption: `${s} comes back with the log it had on disk.` });
        if (L) {
          const missing = w.nodes[L].log.length - x.log.length;
          x.log = w.nodes[L].log.map((e) => ({ ...e }));
          x.term = w.nodes[L].term;
          x.commit = w.nodes[L].commit;
          t.send(L, s, missing > 0 ? `AppendEntries: ${missing} missing entries` : 'heartbeat', { tone: 'event', caption: 'The leader finds where the follower\'s log diverges and sends what it is missing, so it catches up.' });
        } else if (RAFT.filter((y) => !w.nodes[y].down).length >= 3) elect(t, w, 'A majority is up again.');
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Distributed locks and fencing tokens                                */
/* ------------------------------------------------------------------ */

const FENCE = ['Without fencing tokens', 'With fencing tokens'];
interface LockWorld {
  holder: string | null;
  token: number;
  expiresAt: number;
  nextToken: number;
  value: string;
  lastToken: number;
  history: string[];
}

export const distributedLock = defineLab({
  id: 'distributed-lock',
  title: 'Distributed locks: leases and fencing tokens',
  category: CAT,
  topics: [],
  summary: 'Two workers must not process the same job at once. A lock with a lease (expiry) prevents a crashed holder from blocking forever, but a paused holder can wake up after its lease expired. Fencing tokens make the storage reject it.',
  learn: [
    'A lock in Redis (SET key owner NX PX 10000) or etcd/ZooKeeper gives one worker the right to proceed.',
    'Every lock needs a lease: if the holder crashes, the lock frees itself after the timeout.',
    'A holder can pause longer than its lease (GC pause, network delay) and keep working, thinking it still holds the lock.',
    'A fencing token is a number that increases with every grant. The storage remembers the highest token it saw and rejects writes with lower ones.',
    'Release must only delete the lock if you still own it (compare-and-delete), or you may free someone else\'s lock.',
  ],
  tryThis: ['Run "Worker A pauses past its lease" without fencing tokens, then switch to fencing tokens and run it again.'],
  nodes: [
    n('a', 'Worker A', 'worker', 0, 15, 'process invoice 7'),
    n('b', 'Worker B', 'worker', 0, 85, 'process invoice 7'),
    n('lock', 'Lock service', 'key', 50, 50, 'Redis / etcd'),
    n('store', 'Storage', 'db', 100, 50, 'invoice 7'),
  ],
  edges: edges('a-lock', 'b-lock', 'a-store', 'b-store'),
  settings: [{ name: 'fencing', label: 'Storage checks', type: 'select', options: FENCE, reset: true }],
  init: (): LockWorld => ({ holder: null, token: 0, expiresAt: 0, nextToken: 33, value: 'invoice 7: unpaid', lastToken: 0, history: [] }),
  view: (w, ctx) => ({
    nodes: { lock: { badge: w.holder && w.expiresAt > ctx.now() ? `held by ${w.holder} · token ${w.token}` : 'free', tone: w.holder && w.expiresAt > ctx.now() ? 'warn' : 'ok' } },
    panels: [
      kv('🔑 Lock', [{ key: 'lock:invoice:7', value: w.holder && w.expiresAt > ctx.now() ? `owner=${w.holder} token=${w.token}` : '(free)', expiresAt: w.holder ? w.expiresAt : null, ttlTotal: 10000 }]),
      kv('🗄️ Storage', [
        { key: 'invoice 7', value: w.value },
        { key: 'highest token seen', value: ctx.settings.fencing === FENCE[1] ? String(w.lastToken || '—') : '(not tracked)' },
      ]),
      list('📜 What happened', w.history.slice(-8).map((h) => ({ text: h, tone: h.includes('✖') ? 'err' : 'info' }))),
    ],
  }),
  actions: [
    {
      id: 'normal',
      label: 'Worker A takes the lock, writes, releases',
      kind: 'primary',
      run: (t, w, i, ctx) => {
        if (w.holder && w.expiresAt > ctx.now()) {
          t.send('a', 'lock', 'SET lock NX PX 10000', { tone: 'err', caption: `Already held by ${w.holder}: NX means "only if not exists", so the request fails.` });
          return;
        }
        w.holder = 'A';
        w.token = w.nextToken++;
        w.expiresAt = ctx.now() + 10000;
        t.call('a', 'lock', 'SET lock:invoice:7 A NX PX 10000', `OK · token ${w.token}`, { tone: 'cache', caption: 'NX: set only if the key does not exist. PX 10000: the lease expires in 10 s even if A crashes. The lock service also hands out an increasing fencing token.' });
        w.value = `invoice 7: paid by A (token ${w.token})`;
        w.lastToken = Math.max(w.lastToken, w.token);
        t.call('a', 'store', `write with token ${w.token}`, 'OK', { tone: 'db' });
        w.history.push(`A wrote with token ${w.token}`);
        w.holder = null;
        t.call('a', 'lock', 'release if owner = A (Lua)', 'deleted', { tone: 'cache', caption: 'Release with compare-and-delete: only delete the key if its value is still A. A plain DEL could remove a lock that expired and was taken by someone else.' });
      },
    },
    {
      id: 'contend',
      label: 'B tries while A holds the lock',
      run: (t, w, _i, ctx) => {
        w.holder = 'A';
        w.token = w.nextToken++;
        w.expiresAt = ctx.now() + 10000;
        t.call('a', 'lock', 'SET lock NX PX 10000', `OK · token ${w.token}`, { tone: 'cache' });
        t.call('b', 'lock', 'SET lock NX PX 10000', 'nil (held by A)', { tone: 'warn', caption: 'B does not get the lock. It retries later with backoff, or skips the job.' });
        w.history.push(`A holds the lock (token ${w.token}); B refused`);
      },
    },
    {
      id: 'pause',
      label: 'Worker A pauses past its lease (GC pause)',
      kind: 'danger',
      run: (t, w, i, ctx) => {
        const fencing = i.fencing === FENCE[1];
        const tA = w.nextToken++;
        w.holder = 'A';
        w.token = tA;
        w.expiresAt = ctx.now() + 10000;
        t.call('a', 'lock', 'SET lock NX PX 10000', `OK · token ${tA}`, { tone: 'cache', caption: 'A gets the lock with a 10-second lease.' });
        t.work('a', 'stop-the-world GC pause: 15 s', { tone: 'warn', ms: 15000, caption: 'A freezes for 15 seconds (garbage collection, a VM pause or a slow network). It does not know time passed.' });
        const tB = w.nextToken++;
        w.holder = 'B';
        w.token = tB;
        w.expiresAt = ctx.now() + 25000;
        t.call('b', 'lock', 'SET lock NX PX 10000', `OK · token ${tB}`, { tone: 'cache', caption: 'A\'s lease expired, so B gets the lock legitimately, with a higher token.' });
        w.value = `invoice 7: paid by B (token ${tB})`;
        w.lastToken = Math.max(w.lastToken, tB);
        t.call('b', 'store', `write with token ${tB}`, 'OK', { tone: 'db' });
        w.history.push(`B wrote with token ${tB}`);
        if (fencing) {
          t.call('a', 'store', `write with token ${tA}`, `REJECTED: ${tA} < ${tB}`, { tone: 'err', backTone: 'ok', caption: `A wakes up and writes, still believing it holds the lock. The storage has already seen token ${tB}, so it rejects token ${tA}. The data stays correct.` });
          w.history.push(`✔ A's late write (token ${tA}) was rejected`);
        } else {
          w.value = `invoice 7: paid by A (token ${tA})  ← overwrote B`;
          t.call('a', 'store', 'write', 'OK', { tone: 'err', caption: 'A wakes up and writes, still believing it holds the lock. Nothing stops it: A overwrites B\'s work. Two workers processed the same invoice.' });
          w.history.push('✖ A overwrote B after its lease expired');
        }
      },
    },
  ],
});
