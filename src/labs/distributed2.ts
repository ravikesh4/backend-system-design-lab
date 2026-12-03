import { kv, list, stats, table } from '../engine/panels';
import type { PacketSpec } from '../engine/tracer';
import { defineLab, type NodeState } from '../engine/types';
import { edges, n } from './common';

const CAT = 'Distributed systems';

/* ------------------------------------------------------------------ */
/* Two-phase commit                                                    */
/* ------------------------------------------------------------------ */

const PARTS = ['orders', 'payments', 'stock'];
type PState = 'idle' | 'prepared' | 'committed' | 'aborted';
interface TpcWorld {
  state: Record<string, PState>;
  coordLog: string[];
  coordDown: boolean;
  txn: number;
}

export const twoPhaseCommit = defineLab({
  id: 'two-phase-commit',
  title: 'Two-phase commit: atomic across databases, and why it blocks',
  category: CAT,
  topics: [],
  summary: 'A coordinator asks three databases to prepare a transaction, then tells them to commit or abort. See the happy path, a "no" vote, and the classic problem: the coordinator crashes after everyone prepared, leaving locks held.',
  learn: [
    'Phase 1 (prepare): each participant does the work, writes it durably, locks the rows and votes yes or no.',
    'Phase 2 (commit): if every vote is yes, the coordinator logs COMMIT and tells everyone; any no means abort.',
    'A participant that voted yes must wait for the decision: it cannot commit or abort on its own.',
    'If the coordinator crashes after prepare, participants stay "in doubt" with locks held until it recovers. This blocking is why microservices prefer sagas.',
    'Consensus-based commit (Spanner, Percolator-style systems) replicates the coordinator so a crash does not block.',
  ],
  tryThis: ['Commit with all yes votes.', 'Make the stock database vote no.', 'Crash the coordinator after prepare, then recover it.'],
  nodes: [
    n('app', 'Checkout', 'client', 0, 50, 'place order'),
    n('coord', 'Coordinator', 'service', 35, 50, 'transaction manager'),
    n('orders', 'Orders DB', 'db', 85, 5),
    n('payments', 'Payments DB', 'db', 100, 50),
    n('stock', 'Stock DB', 'db', 85, 95),
  ],
  edges: edges('app-coord', 'coord-orders', 'coord-payments', 'coord-stock'),
  init: (): TpcWorld => ({ state: { orders: 'idle', payments: 'idle', stock: 'idle' }, coordLog: [], coordDown: false, txn: 100 }),
  view: (w) => {
    const nodes: Record<string, NodeState> = { coord: { badge: w.coordDown ? 'crashed' : 'up', tone: w.coordDown ? 'err' : 'ok', down: w.coordDown } };
    for (const p of PARTS) nodes[p] = { badge: w.state[p], tone: w.state[p] === 'prepared' ? 'warn' : w.state[p] === 'committed' ? 'ok' : w.state[p] === 'aborted' ? 'err' : 'info' };
    return {
      nodes,
      panels: [
        table('🗄️ Participants', ['database', 'state', 'locks held'], PARTS.map((p) => [p, w.state[p], w.state[p] === 'prepared' ? 'yes (rows locked)' : 'no'])),
        list('📜 Coordinator log (on disk)', w.coordLog.slice(-8)),
        stats('📊', { 'in-doubt participants': PARTS.filter((p) => w.state[p] === 'prepared').length, coordinator: w.coordDown ? 'crashed' : 'up' }, { 'in-doubt participants': PARTS.some((p) => w.state[p] === 'prepared') ? 'warn' : 'ok' }),
      ],
    };
  },
  actions: [
    {
      id: 'commit',
      label: 'Run a transaction (everyone votes yes)',
      kind: 'primary',
      run: (t, w) => {
        if (w.coordDown) {
          t.note('The coordinator is down. Recover it first.', { tone: 'err' });
          return;
        }
        const id = ++w.txn;
        for (const p of PARTS) w.state[p] = 'prepared';
        w.coordLog.push(`T${id} PREPARE sent`);
        t.send('app', 'coord', `BEGIN T${id}: order + charge + reserve`);
        t.many(PARTS.map((p) => ['coord', p, `PREPARE T${id}`, 'req', 'YES'] as PacketSpec), { ms: 10, title: 'Phase 1: prepare', caption: 'Each database does its part, writes it to its log, locks the rows and votes YES. After voting yes it may not change its mind.' });
        w.coordLog.push(`T${id} COMMIT (decision)`);
        t.work('coord', 'all YES → write COMMIT to log', { tone: 'ok', caption: 'The decision is durable once it is in the coordinator\'s log. That moment is the commit point.' });
        for (const p of PARTS) w.state[p] = 'committed';
        t.many(PARTS.map((p) => ['coord', p, `COMMIT T${id}`, 'ok', 'ack'] as PacketSpec), { ms: 10, title: 'Phase 2: commit', caption: 'Everyone commits and releases locks. The transaction is atomic across three databases.' });
        t.reply('coord', 'app', 'committed');
      },
    },
    {
      id: 'abort',
      label: 'Stock database votes no',
      run: (t, w) => {
        if (w.coordDown) {
          t.note('The coordinator is down. Recover it first.', { tone: 'err' });
          return;
        }
        const id = ++w.txn;
        w.state.orders = 'prepared';
        w.state.payments = 'prepared';
        w.state.stock = 'aborted';
        t.many(
          [
            ['coord', 'orders', `PREPARE T${id}`, 'req', 'YES'],
            ['coord', 'payments', `PREPARE T${id}`, 'req', 'YES'],
            ['coord', 'stock', `PREPARE T${id}`, 'req', 'NO: out of stock'],
          ],
          { ms: 10, title: 'Phase 1: prepare', caption: 'Stock cannot reserve the item and votes NO.' },
        );
        w.coordLog.push(`T${id} ABORT (decision)`);
        for (const p of PARTS) w.state[p] = 'aborted';
        t.many(PARTS.map((p) => ['coord', p, `ABORT T${id}`, 'err', 'ack'] as PacketSpec), { title: 'Phase 2: abort', caption: 'One NO means everyone rolls back. Nothing is half done.' });
      },
    },
    {
      id: 'crash',
      label: 'Coordinator crashes after prepare',
      kind: 'danger',
      run: (t, w) => {
        if (w.coordDown) {
          t.note('Already crashed. Recover it.');
          return;
        }
        const id = ++w.txn;
        for (const p of PARTS) w.state[p] = 'prepared';
        w.coordLog.push(`T${id} PREPARE sent`);
        w.coordLog.push(`T${id} COMMIT (decision)`);
        t.many(PARTS.map((p) => ['coord', p, `PREPARE T${id}`, 'req', 'YES'] as PacketSpec), { ms: 10, title: 'Phase 1: prepare' });
        t.work('coord', 'logs COMMIT… then crashes', { tone: 'err', caption: 'The coordinator writes its decision and crashes before telling anyone.' });
        w.coordDown = true;
        t.many(PARTS.map((p) => [p, 'coord', 'decision?', 'warn'] as PacketSpec), { ms: 30000, tone: 'warn', caption: 'Every participant voted yes, so it cannot abort (others may have committed) and cannot commit (the decision might be abort). Rows stay locked: other transactions on those rows wait. This is the blocking problem of 2PC.' });
      },
    },
    {
      id: 'recover',
      label: 'Recover the coordinator',
      run: (t, w) => {
        if (!w.coordDown) {
          t.note('The coordinator is running.');
          return;
        }
        w.coordDown = false;
        const last = w.coordLog[w.coordLog.length - 1] ?? '';
        const commit = last.includes('COMMIT');
        t.work('coord', `restart · read log: "${last}"`, { tone: 'ok', caption: 'On restart the coordinator reads its log to find decisions it had not finished sending.' });
        const inDoubt = PARTS.filter((p) => w.state[p] === 'prepared');
        for (const p of inDoubt) w.state[p] = commit ? 'committed' : 'aborted';
        if (inDoubt.length) t.many(inDoubt.map((p) => ['coord', p, commit ? 'COMMIT' : 'ABORT', commit ? 'ok' : 'err', 'ack'] as PacketSpec), { caption: 'It resends the decision; participants finish and release their locks. Everything waited for the whole outage.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Multi-region and disaster recovery                                  */
/* ------------------------------------------------------------------ */

const DR = ['Backup and restore', 'Warm standby (async replica)', 'Active-active (both regions serve)'];
interface DrWorld {
  writes: { id: number; inA: boolean; inB: boolean; region: string }[];
  aDown: boolean;
  active: 'A' | 'B';
  lastRpo: number | null;
  lastRto: string;
  next: number;
  backupAt: number;
}

export const multiRegion = defineLab({
  id: 'multi-region',
  title: 'Multi-region and disaster recovery: RPO and RTO',
  category: CAT,
  topics: [],
  summary: 'A whole region fails. Compare three strategies: restore from backups, promote a warm standby, or run active-active. Count the writes you lose (RPO) and how long users are down (RTO), and see what each one costs.',
  learn: [
    'RPO (recovery point objective): how much recent data you can lose. RTO (recovery time objective): how long recovery may take.',
    'Backup and restore is cheapest; you lose everything since the last backup and need hours to rebuild.',
    'A warm standby keeps an asynchronous replica and a scaled-down copy of the app in another region: minutes of downtime, seconds of lost writes.',
    'Active-active serves users from both regions all the time: failover in seconds, but every write must replicate both ways and conflicting writes need a rule.',
    'DNS health checks (Route 53 failover) or a global load balancer move users to the healthy region.',
  ],
  tryThis: ['Make writes, fail region A and read the RPO and RTO for each strategy.'],
  nodes: [
    n('users', 'Users', 'user', 0, 50),
    n('dns', 'DNS failover', 'dns', 22, 50, 'health checks'),
    n('appA', 'App · us-east-1', 'server', 52, 12, 'region A'),
    n('dbA', 'Primary DB · A', 'db', 92, 12),
    n('appB', 'App · eu-west-1', 'server', 52, 88, 'region B'),
    n('dbB', 'DB · B', 'replica', 92, 88),
    n('bk', 'Backups', 'backup', 100, 50, 'nightly snapshots'),
  ],
  edges: edges('users-dns', 'dns-appA', 'dns-appB', 'appA-dbA', 'appB-dbB', '~dbA-dbB', '~dbA-bk'),
  settings: [{ name: 'dr', label: 'Strategy', type: 'select', options: DR, reset: true }],
  init: (): DrWorld => ({ writes: [], aDown: false, active: 'A', lastRpo: null, lastRto: '—', next: 1, backupAt: 0 }),
  view: (w, ctx) => {
    const s = ctx.settings.dr ?? DR[0];
    const cost = s === DR[0] ? '≈ 1.1× (backups only)' : s === DR[1] ? '≈ 1.3–1.5× (small standby)' : '≈ 2× (two full regions)';
    return {
      nodes: {
        appA: { badge: w.aDown ? 'REGION DOWN' : w.active === 'A' || s === DR[2] ? 'serving' : 'idle', tone: w.aDown ? 'err' : 'ok', down: w.aDown },
        dbA: { badge: w.aDown ? 'unreachable' : `${w.writes.filter((x) => x.inA).length} writes`, tone: w.aDown ? 'err' : 'db', down: w.aDown },
        appB: { badge: w.active === 'B' || s === DR[2] ? 'serving' : s === DR[0] ? 'not running' : 'standby', tone: w.active === 'B' || s === DR[2] ? 'ok' : 'info' },
        dbB: { badge: s === DR[0] && w.active === 'A' ? 'none' : `${w.writes.filter((x) => x.inB).length} writes`, tone: 'db' },
      },
      panels: [
        table('✍️ Writes and where they exist', ['write', 'made in', 'in region A', 'in region B'], w.writes.slice(-12).map((x) => [`#${x.id}`, x.region, x.inA ? '✔' : '✖', x.inB ? '✔' : '✖'])),
        stats('📊 Disaster recovery', { strategy: s.split(' (')[0], 'writes lost (RPO)': w.lastRpo ?? '—', 'downtime (RTO)': w.lastRto, 'relative cost': cost }, { 'writes lost (RPO)': (w.lastRpo ?? 0) > 0 ? 'err' : 'ok' }),
      ],
    };
  },
  actions: [
    {
      id: 'writes',
      label: 'Normal traffic: 6 writes',
      kind: 'primary',
      run: (t, w, i) => {
        const s = i.dr;
        const pk: PacketSpec[] = [];
        for (let k = 0; k < 6; k++) {
          const region = s === DR[2] && k % 2 ? 'B' : w.active;
          if (region === 'A' && w.aDown) continue;
          const id = w.next++;
          w.writes.push({ id, region, inA: region === 'A', inB: region === 'B' });
          pk.push(['dns', region === 'A' ? 'appA' : 'appB', `write #${id}`, 'req']);
        }
        t.many(pk, { caption: s === DR[2] ? 'Both regions take writes; DNS sends each user to the nearest healthy region.' : `All writes go to region ${w.active}.` });
        // replication
        const recent = w.writes.slice(-6);
        if (s === DR[0]) {
          t.note('Backups are taken nightly. These writes exist only in region A until the next backup.', { tone: 'warn', title: 'no replication' });
        } else {
          const lagging = s === DR[1] ? recent.slice(-2) : recent.slice(-1);
          for (const x of w.writes) if (!lagging.includes(x)) {
            x.inA = x.inA || !w.aDown;
            x.inB = true;
          }
          t.send(w.active === 'A' ? 'dbA' : 'dbB', w.active === 'A' ? 'dbB' : 'dbA', 'async replication', { tone: 'event', caption: `Replication is asynchronous, so the newest ${lagging.length} write(s) are not in the other region yet (replication lag of a second or so).` });
        }
      },
    },
    {
      id: 'backup',
      label: 'Take a backup now',
      kind: 'ghost',
      run: (t, w) => {
        for (const x of w.writes) if (x.inA) x.inB = true;
        w.backupAt = w.writes.length;
        t.send('dbA', 'bk', 'snapshot → copy to region B', { tone: 'event', caption: 'Snapshots copied to another region are the base of any DR plan, even with replicas (they protect against bad deletes too).' });
      },
    },
    {
      id: 'fail',
      label: 'Region A fails',
      kind: 'danger',
      run: (t, w, i) => {
        if (w.aDown) {
          t.note('Region A is already down.');
          return;
        }
        const s = i.dr;
        w.aDown = true;
        t.work(['appA', 'dbA'], 'region outage', { tone: 'err', caption: 'Region A becomes unreachable.' });
        t.call('dns', 'appA', 'health check', 'timeout', { tone: 'err', caption: 'DNS health checks fail for region A.' });
        const lost = w.writes.filter((x) => !x.inB).length;
        w.lastRpo = lost;
        w.active = 'B';
        if (s === DR[0]) {
          w.lastRto = 'hours';
          t.work(['appB', 'dbB'], 'restore snapshot, deploy app, warm caches', { tone: 'warn', ms: 4 * 3600 * 1000, caption: 'With backup and restore, region B has nothing running. Restore the latest snapshot, create the infrastructure (IaC helps), deploy, then switch DNS. Typically hours.' });
        } else if (s === DR[1]) {
          w.lastRto = 'minutes';
          t.work('dbB', 'promote replica to primary', { tone: 'warn', ms: 5 * 60 * 1000, caption: 'The warm standby promotes its replica and scales up the small app fleet. Typically minutes.' });
        } else {
          w.lastRto = 'seconds';
          t.work('appB', 'already serving: absorb all traffic', { tone: 'ok', ms: 30000, caption: 'Region B was already serving half the users, so DNS just stops sending anyone to A. It must have capacity for 100% of traffic.' });
        }
        t.send('dns', 'appB', 'all users → region B', { tone: 'ok' });
        t.note(`RPO: ${lost} write(s) lost (they were only in region A). RTO: ${w.lastRto}.`, { tone: lost ? 'err' : 'ok', title: `lost ${lost}, down for ${w.lastRto}` });
      },
    },
    {
      id: 'recover',
      label: 'Region A recovers (fail back)',
      run: (t, w) => {
        if (!w.aDown) {
          t.note('Region A is healthy.');
          return;
        }
        w.aDown = false;
        const stranded = w.writes.filter((x) => x.inA && !x.inB).length;
        for (const x of w.writes) {
          x.inA = true;
          x.inB = true;
        }
        w.active = 'A';
        t.send('dbB', 'dbA', 'resync from B', { tone: 'event', caption: `Region A comes back and is rebuilt from B.${stranded ? ` ${stranded} write(s) that only A had are found again: someone must decide whether to replay or discard them, because B moved on without them.` : ''}` });
        t.send('dns', 'appA', 'shift traffic back gradually', { tone: 'ok' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Collaborative editing: last writer wins vs OT                       */
/* ------------------------------------------------------------------ */

const COLLAB = ['Last writer wins (send the whole text)', 'Operational transformation (send operations)'];
type Op = { type: 'ins'; pos: number; text: string; user: string } | { type: 'del'; pos: number; len: number; user: string };
interface CollabWorld {
  server: string;
  alice: string;
  bob: string;
  version: number;
  lost: number;
  log: string[];
}

const apply = (s: string, o: Op) => (o.type === 'ins' ? s.slice(0, o.pos) + o.text + s.slice(o.pos) : s.slice(0, o.pos) + s.slice(o.pos + o.len));

/** Transform op a so it applies after op b (both made on the same base). */
export function transform(a: Op, b: Op): Op {
  if (a.type === 'ins' && b.type === 'ins') {
    const shift = b.pos < a.pos || (b.pos === a.pos && b.user < a.user);
    return shift ? { ...a, pos: a.pos + b.text.length } : a;
  }
  if (a.type === 'ins' && b.type === 'del') {
    if (a.pos <= b.pos) return a;
    if (a.pos >= b.pos + b.len) return { ...a, pos: a.pos - b.len };
    // inside the deleted range: the delete wins, so the insert disappears (the other side extends its delete over it)
    return { ...a, pos: b.pos, text: "" };
  }
  if (a.type === 'del' && b.type === 'ins') {
    if (b.pos <= a.pos) return { ...a, pos: a.pos + b.text.length };
    if (b.pos >= a.pos + a.len) return a;
    return { ...a, len: a.len + b.text.length };
  }
  // del vs del: remove the overlap
  const d = a as Extract<Op, { type: 'del' }>;
  const e = b as Extract<Op, { type: 'del' }>;
  const aEnd = d.pos + d.len;
  const bEnd = e.pos + e.len;
  if (aEnd <= e.pos) return d;
  if (d.pos >= bEnd) return { ...d, pos: d.pos - e.len };
  const overlap = Math.min(aEnd, bEnd) - Math.max(d.pos, e.pos);
  return { ...d, pos: Math.min(d.pos, e.pos), len: d.len - overlap };
}

const SCENARIOS: Record<string, { base: string; a: Op; b: Op; say: string }> = {
  'Different places': { base: 'Hello world', a: { type: 'ins', pos: 6, text: 'big ', user: 'alice' }, b: { type: 'ins', pos: 11, text: '!', user: 'bob' }, say: 'Alice inserts "big " before "world"; Bob adds "!" at the end.' },
  'Same position': { base: 'cat', a: { type: 'ins', pos: 0, text: 'A ', user: 'alice' }, b: { type: 'ins', pos: 0, text: 'The ', user: 'bob' }, say: 'Both insert at the very start at the same moment.' },
  'Delete vs insert': { base: 'Hello brave new world', a: { type: 'del', pos: 6, len: 6, user: 'alice' }, b: { type: 'ins', pos: 16, text: 'wide ', user: 'bob' }, say: 'Alice deletes "brave "; Bob inserts "wide " before "world".' },
};

export const collabEditing = defineLab({
  id: 'collab-editing',
  title: 'Collaborative editing: last-writer-wins vs operational transformation',
  category: CAT,
  topics: [],
  summary: 'Alice and Bob edit the same document at the same moment. Sending the whole text loses one person\'s change. Sending operations and transforming them against each other keeps both and makes everyone converge, which is how Google Docs works.',
  learn: [
    'Each client applies its own edit immediately (it feels instant) and sends it to the server.',
    'If clients send the whole document, the last one to arrive overwrites the other edit.',
    'With operations (insert "big " at 6), the server orders them and transforms each against the ones it already applied, shifting positions.',
    'Ties at the same position are broken by a rule (here the user id), so every copy makes the same choice.',
    'CRDTs reach the same goal differently: every character gets a unique id, so merges never need a central server.',
  ],
  tryThis: ['Run "Both edit at once" with last-writer-wins, then switch to operational transformation.'],
  nodes: [
    n('alice', 'Alice', 'desktop', 0, 15, 'editing'),
    n('bob', 'Bob', 'desktop', 0, 85, 'editing'),
    n('server', 'Document server', 'server', 60, 50, 'orders edits'),
    n('db', 'Op log', 'log', 100, 50, 'history'),
  ],
  edges: edges('alice-server', 'bob-server', 'server-db'),
  settings: [{ name: 'method', label: 'Method', type: 'select', options: COLLAB, reset: true }],
  init: (): CollabWorld => ({ server: 'Hello world', alice: 'Hello world', bob: 'Hello world', version: 1, lost: 0, log: [] }),
  view: (w) => {
    const same = w.alice === w.bob && w.bob === w.server;
    return {
      nodes: {
        alice: { badge: w.alice, tone: same ? 'ok' : 'warn' },
        bob: { badge: w.bob, tone: same ? 'ok' : 'warn' },
        server: { badge: `v${w.version}`, tone: 'info' },
      },
      panels: [
        kv('📝 Copies of the document', [
          { key: 'server', value: w.server, meta: `v${w.version}` },
          { key: 'Alice sees', value: w.alice },
          { key: 'Bob sees', value: w.bob },
        ]),
        list('📜 Operation log', w.log.slice(-8)),
        stats('📊', { 'all copies equal': same ? 'yes' : 'no', 'edits lost': w.lost }, { 'all copies equal': same ? 'ok' : 'warn', 'edits lost': w.lost ? 'err' : 'ok' }),
      ],
    };
  },
  actions: [
    {
      id: 'both',
      label: 'Both edit at once',
      kind: 'primary',
      fields: [{ name: 'case', label: 'scenario', type: 'select', options: Object.keys(SCENARIOS), default: 'Different places' }],
      run: (t, w, i) => {
        const sc = SCENARIOS[i.case] ?? SCENARIOS['Different places'];
        const lww = i.method === COLLAB[0];
        w.server = w.alice = w.bob = sc.base;
        const v0 = ++w.version;
        const aliceText = apply(sc.base, sc.a);
        const bobText = apply(sc.base, sc.b);
        w.alice = aliceText;
        w.bob = bobText;
        t.work(['alice', 'bob'], 'both edit locally', { caption: `${sc.say} Each sees their own change at once. Alice: "${aliceText}". Bob: "${bobText}".` });
        if (lww) {
          w.server = aliceText;
          t.send('alice', 'server', `whole text: "${aliceText}"`, { caption: 'Alice\'s client sends the full document.' });
          w.server = bobText;
          t.send('bob', 'server', `whole text: "${bobText}"`, { tone: 'warn', caption: 'Bob\'s arrives a moment later and replaces it.' });
          w.alice = w.bob = w.server;
          w.version++;
          w.lost++;
          w.log.push(`v${w.version}: whole text from Bob (Alice's edit overwritten)`);
          t.many(
            [
              ['server', 'alice', `"${w.server}"`, 'res'],
              ['server', 'bob', `"${w.server}"`, 'res'],
            ],
            { tone: 'err', caption: 'Everyone converges, but on Bob\'s text: Alice\'s edit is gone without any error.' },
          );
          return;
        }
        // OT: server receives Alice first, then Bob (both based on v0)
        w.server = apply(w.server, sc.a);
        w.version++;
        w.log.push(`v${w.version}: ${sc.a.type === 'ins' ? `insert "${sc.a.text}" at ${sc.a.pos}` : `delete ${sc.a.len} at ${sc.a.pos}`} (alice)`);
        t.send('alice', 'server', sc.a.type === 'ins' ? `insert "${sc.a.text}" at ${sc.a.pos}, base v${v0}` : `delete ${sc.a.len} chars at ${sc.a.pos}, base v${v0}`, { caption: 'Alice sends an operation, not the whole text. The server applies it: version ' + w.version + '.' });
        const bT = transform(sc.b, sc.a);
        t.send('bob', 'server', sc.b.type === 'ins' ? `insert "${sc.b.text}" at ${sc.b.pos}, base v${v0}` : `delete ${sc.b.len} at ${sc.b.pos}, base v${v0}`, { caption: `Bob's operation was made on v${v0}, but the server is now at v${w.version}.` });
        t.work('server', bT.type === 'ins' ? `transform → insert at ${bT.pos}` : `transform → delete ${bT.len} at ${bT.pos}`, {
          tone: 'ok',
          caption: `The server transforms Bob's operation against Alice's, which it already applied: positions after Alice's change shift${sc.a.pos === sc.b.pos ? '; at the same position the tie goes to the lower user id ("alice")' : ''}.`,
        });
        w.server = apply(w.server, bT);
        w.version++;
        w.log.push(`v${w.version}: Bob's op transformed (pos ${sc.b.pos} → ${bT.pos})`);
        const aT = transform(sc.a, sc.b);
        w.alice = apply(w.alice, bT);
        w.bob = apply(w.bob, aT);
        t.many(
          [
            ['server', 'alice', `Bob's op as ${bT.type === 'ins' ? `insert at ${bT.pos}` : `delete at ${bT.pos}`}`, 'res'],
            ['server', 'bob', `Alice's op as ${aT.type === 'ins' ? `insert at ${aT.pos}` : `delete at ${aT.pos}`}`, 'res'],
          ],
          { tone: 'ok', caption: `Each client applies the other's operation, transformed against its own. Server: "${w.server}". Alice: "${w.alice}". Bob: "${w.bob}". ${w.alice === w.bob && w.bob === w.server ? 'All three match, and both edits survived.' : 'They differ: the transform rules have a bug.'}` },
        );
      },
    },
  ],
});
