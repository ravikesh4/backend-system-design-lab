import { code, kv, list, stats, table } from '../engine/panels';
import { SqlDb, timed } from '../engine/sim/sql';
import { fmtMs, fnv1a } from '../engine/sim/util';
import type { Tracer } from '../engine/tracer';
import { defineLab, type InterviewQA, type ListItem, type NodeState } from '../engine/types';
import { edges, n } from './common';

const qa = (q: string, a: string, points?: string[], level?: 'basic' | 'deep'): InterviewQA => ({ q, a, points, level });

/* ------------------------------------------------------------------ */
/* Isolation levels: MVCC, snapshots and write skew                     */
/* ------------------------------------------------------------------ */
const ISO = ['Read committed (PostgreSQL default)', 'Repeatable read (snapshot isolation)', 'Serializable (SSI)'];
interface Version {
  row: string;
  onCall: boolean;
  xmin: number;
  xmax: number | null;
}
interface Tx {
  id: number;
  who: string;
  /** Committed transaction ids visible to this transaction; null = take a new snapshot per statement. */
  snapshot: Set<number> | null;
  status: 'active' | 'committed' | 'aborted';
  reads: Set<string>;
  writes: Set<string>;
  note: string;
}
interface IsoWorld {
  versions: Version[];
  committed: Set<number>;
  next: number;
  txs: Tx[];
  outcome: string;
  outcomeTone: 'ok' | 'err' | 'info';
}
const freshDoctors = (w: IsoWorld) => {
  w.versions = [
    { row: 'alice', onCall: true, xmin: 0, xmax: null },
    { row: 'bob', onCall: true, xmin: 0, xmax: null },
  ];
  w.committed = new Set([0]);
  w.txs = [];
};
const level = (s: Record<string, string>) => Math.max(0, ISO.indexOf(s.iso ?? ISO[0]));
const begin = (w: IsoWorld, who: string, lvl: number): Tx => {
  const tx: Tx = { id: w.next++, who, snapshot: lvl === 0 ? null : new Set(w.committed), status: 'active', reads: new Set(), writes: new Set(), note: '' };
  w.txs.push(tx);
  return tx;
};
const sees = (w: IsoWorld, tx: Tx, id: number) => id === tx.id || (tx.snapshot ? tx.snapshot.has(id) : w.committed.has(id));
const visible = (w: IsoWorld, tx: Tx, v: Version) => sees(w, tx, v.xmin) && !(v.xmax !== null && sees(w, tx, v.xmax));
const readRow = (w: IsoWorld, tx: Tx, row: string) => {
  tx.reads.add(row);
  return w.versions.find((v) => v.row === row && visible(w, tx, v))!;
};
const countOnCall = (w: IsoWorld, tx: Tx) => ['alice', 'bob'].filter((r) => readRow(w, tx, r).onCall).length;
/** UPDATE one row. Returns an error message if the database refuses. */
function updateRow(w: IsoWorld, tx: Tx, row: string, onCall: boolean): string | null {
  const latest = w.versions.find((v) => v.row === row && v.xmax === null)!;
  if (tx.snapshot && !sees(w, tx, latest.xmin)) return 'ERROR 40001: could not serialize access due to concurrent update';
  latest.xmax = tx.id;
  w.versions.push({ row, onCall, xmin: tx.id, xmax: null });
  tx.writes.add(row);
  return null;
}
function abort(w: IsoWorld, tx: Tx, note: string) {
  tx.status = 'aborted';
  tx.note = note;
  w.versions = w.versions.filter((v) => v.xmin !== tx.id);
  for (const v of w.versions) if (v.xmax === tx.id) v.xmax = null;
}
/** COMMIT. Under SSI, refuse if this transaction and a concurrent committed one each read what the other wrote. */
function commit(w: IsoWorld, tx: Tx, lvl: number): string | null {
  if (lvl === 2) {
    const clash = w.txs.find((o) => o !== tx && o.status === 'committed' && !tx.snapshot!.has(o.id) && [...tx.reads].some((r) => o.writes.has(r)) && [...o.reads].some((r) => tx.writes.has(r)));
    if (clash) {
      const msg = 'ERROR 40001: could not serialize access due to read/write dependencies among transactions';
      abort(w, tx, msg);
      return msg;
    }
  }
  tx.status = 'committed';
  w.committed.add(tx.id);
  return null;
}
const committedOnCall = (w: IsoWorld) => w.versions.filter((v) => v.xmax === null && w.committed.has(v.xmin) && v.onCall).length;

export const isolationLevels = defineLab({
  id: 'isolation-levels',
  title: 'Isolation levels: MVCC, snapshots and write skew',
  category: 'Databases',
  topics: ['Transactions', 'ACID'],
  summary: 'A hospital rule says at least one doctor must be on call. Alice and Bob are both on call and both ask to leave at the same moment. Each transaction checks the rule and sees it is fine. Whether the database lets both commit depends on the isolation level.',
  learn: [
    'PostgreSQL and most modern databases use MVCC: an UPDATE writes a new version of the row and keeps the old one, so readers never wait for writers.',
    'Each transaction reads from a snapshot: under read committed a new snapshot per statement, under repeatable read one snapshot for the whole transaction.',
    'Snapshot isolation stops dirty and non-repeatable reads but still allows write skew: two transactions read the same data, then each updates a different row, and together they break a rule.',
    'Serializable (SSI in PostgreSQL) tracks what each transaction read and wrote and aborts one of them when the result could not have happened in any one-at-a-time order.',
    'The fixes: SERIALIZABLE with retries, or lock the rows you base the decision on (SELECT … FOR UPDATE), or a constraint the database can check.',
  ],
  tryThis: ['Run "Alice and Bob both go off call" under each isolation level and compare how many doctors are left.', 'Run it again with SELECT … FOR UPDATE.', 'Run "Read twice during another commit" under read committed, then repeatable read.'],
  nodes: [n('a', 'Alice (Tx 1)', 'client', 0, 18, 'leaving'), n('b', 'Bob (Tx 2)', 'client', 0, 82, 'leaving'), n('db', 'PostgreSQL', 'db', 72, 50, 'MVCC')],
  edges: edges('a-db', 'b-db'),
  settings: [{ name: 'iso', label: 'Isolation level', type: 'select', options: ISO, reset: true }],
  init: (): IsoWorld => {
    const w: IsoWorld = { versions: [], committed: new Set(), next: 100, txs: [], outcome: 'run a scenario', outcomeTone: 'info' };
    freshDoctors(w);
    return w;
  },
  view: (w, ctx) => {
    const lvl = level(ctx.settings);
    const state = (v: Version) => (!w.committed.has(v.xmin) ? 'not committed yet' : v.xmax !== null && w.committed.has(v.xmax) ? 'dead (old version)' : 'live');
    const left = committedOnCall(w);
    return {
      panels: [
        table('🩺 doctors (committed)', ['name', 'on_call'], ['alice', 'bob'].map((r) => [r, w.versions.find((v) => v.row === r && v.xmax === null && w.committed.has(v.xmin))?.onCall ?? w.versions.find((v) => v.row === r && w.committed.has(v.xmin) && (v.xmax === null || !w.committed.has(v.xmax)))?.onCall ?? '?'])),
        table('🧬 Row versions (MVCC)', ['row', 'on_call', 'created by', 'replaced by', 'state'], w.versions.map((v) => [v.row, v.onCall, v.xmin === 0 ? 'setup' : `T${v.xmin}`, v.xmax === null ? '' : `T${v.xmax}`, state(v)]), undefined, 'PostgreSQL stores these as xmin and xmax on every row version.'),
        list('🔁 Transactions', [...w.txs].reverse().slice(0, 6).map((t) => ({ text: `T${t.id} ${t.who}: ${t.status}${t.note ? ` · ${t.note}` : ''}`, meta: `read {${[...t.reads].join(', ')}} wrote {${[...t.writes].join(', ')}}`, tone: t.status === 'aborted' ? 'err' : t.status === 'committed' ? 'ok' : 'info' }))),
        stats('📊 Result', { isolation: ['read committed', 'repeatable read', 'serializable'][lvl], 'doctors on call': left, 'last scenario': w.outcome }, { 'doctors on call': left === 0 ? 'err' : 'ok', 'last scenario': w.outcomeTone }),
      ],
      nodes: { db: { badge: `${left} on call`, tone: left === 0 ? 'err' : 'ok' } },
    };
  },
  actions: [
    {
      id: 'skew',
      label: 'Alice and Bob both go off call',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        const lvl = level(ctx.settings);
        freshDoctors(w);
        const t1 = begin(w, 'Alice', lvl);
        const t2 = begin(w, 'Bob', lvl);
        const c1 = countOnCall(w, t1);
        const c2 = countOnCall(w, t2);
        t.many(
          [
            ['a', 'db', 'BEGIN; SELECT count(*) … WHERE on_call', 'req', `${c1} on call`],
            ['b', 'db', 'BEGIN; SELECT count(*) … WHERE on_call', 'req', `${c2} on call`],
          ],
          { title: 'Both check the rule', caption: `Both transactions start at the same moment and count the doctors on call. Each sees ${c1}, so each decides it is safe to leave.`, detail: "BEGIN ISOLATION LEVEL …;\nSELECT count(*) FROM doctors WHERE on_call;", ms: 4 },
        );
        updateRow(w, t1, 'alice', false);
        updateRow(w, t2, 'bob', false);
        t.many(
          [
            ['a', 'db', "UPDATE … SET on_call = false WHERE name = 'alice'", 'db'],
            ['b', 'db', "UPDATE … SET on_call = false WHERE name = 'bob'", 'db'],
          ],
          { title: 'Each updates its own row', caption: 'They update different rows, so there is no row lock conflict. MVCC writes a new version of each row and keeps the old one for anyone still reading.', ms: 3 },
        );
        commit(w, t1, lvl);
        t.call('a', 'db', 'COMMIT', 'OK', { tone: 'ok', caption: 'Alice commits first.' });
        const err = commit(w, t2, lvl);
        t.call('b', 'db', 'COMMIT', err ? 'ERROR 40001' : 'OK', {
          tone: err ? 'err' : 'ok',
          caption: err ? 'Under SERIALIZABLE, PostgreSQL saw that each transaction read a row the other changed: no one-at-a-time order gives this result, so it aborts Bob\'s transaction. His app retries, sees only 1 doctor on call, and refuses.' : 'Bob commits too. Neither transaction saw the other\'s change, and they touched different rows, so nothing stopped them.',
          detail: err ?? undefined,
        });
        const left = committedOnCall(w);
        w.outcome = left === 0 ? 'write skew: nobody on call' : 'prevented: 1 on call';
        w.outcomeTone = left === 0 ? 'err' : 'ok';
        t.note(left === 0 ? `Nobody is on call. This is write skew: both transactions were correct on their own, but together they broke the rule. ${lvl === 0 ? 'Read committed' : 'Snapshot isolation (repeatable read)'} does not prevent it.` : 'One doctor is still on call. Serializable isolation turned the race into a retry.', { tone: left === 0 ? 'err' : 'ok', title: left === 0 ? 'Write skew' : 'Prevented' });
      },
    },
    {
      id: 'skew-lock',
      label: 'Same, with SELECT … FOR UPDATE',
      run: (t, w, _i, ctx) => {
        const lvl = level(ctx.settings);
        freshDoctors(w);
        const t1 = begin(w, 'Alice', lvl);
        const c1 = countOnCall(w, t1);
        t.call('a', 'db', 'SELECT … WHERE on_call FOR UPDATE', `${c1} on call (rows locked)`, { tone: 'db', caption: 'Alice reads the doctors on call and locks those rows, because her decision depends on them.' });
        const t2 = begin(w, 'Bob', lvl);
        t.send('b', 'db', 'SELECT … WHERE on_call FOR UPDATE', { tone: 'warn', caption: 'Bob runs the same locking read. The rows are locked by Alice, so his statement waits.' });
        updateRow(w, t1, 'alice', false);
        commit(w, t1, lvl);
        t.call('a', 'db', "UPDATE alice off; COMMIT", 'OK', { tone: 'ok', caption: 'Alice goes off call and commits, which releases the locks.' });
        if (lvl === 0) {
          t2.snapshot = null;
          const c2 = countOnCall(w, t2);
          t.reply('db', 'b', `${c2} on call`, { tone: 'res', caption: `Under read committed, Bob's waiting statement re-reads the latest committed rows after the lock is released: ${c2} on call.` });
          commit(w, t2, lvl);
          t2.note = 'refused to leave';
          t.work('b', 'only 1 on call → stay on call', { tone: 'ok', caption: 'Bob\'s app sees he is the last doctor and does not update. The rule holds.' });
        } else {
          abort(w, t2, 'serialization failure, retried');
          t.reply('db', 'b', 'ERROR 40001', { tone: 'err', caption: 'Under repeatable read or serializable, the locked row changed after Bob\'s snapshot was taken, so PostgreSQL refuses: "could not serialize access due to concurrent update".' });
          const t3 = begin(w, 'Bob (retry)', lvl);
          const c3 = countOnCall(w, t3);
          commit(w, t3, lvl);
          t3.note = 'refused to leave';
          t.call('b', 'db', 'retry: BEGIN; SELECT … FOR UPDATE', `${c3} on call`, { tone: 'ok', caption: 'His app retries the whole transaction, sees 1 doctor on call, and does not leave.' });
        }
        w.outcome = 'prevented with a lock';
        w.outcomeTone = 'ok';
      },
    },
    {
      id: 'nonrepeat',
      label: 'Read twice during another commit',
      run: (t, w, _i, ctx) => {
        const lvl = level(ctx.settings);
        freshDoctors(w);
        const t1 = begin(w, 'Alice (report)', lvl);
        const first = countOnCall(w, t1);
        t.call('a', 'db', 'BEGIN; SELECT count(*) WHERE on_call', `${first}`, { tone: 'db', caption: 'Alice starts a report and counts the doctors on call.' });
        const t2 = begin(w, 'Bob', lvl);
        updateRow(w, t2, 'bob', false);
        commit(w, t2, lvl);
        t.call('b', 'db', "UPDATE bob off; COMMIT", 'OK', { tone: 'ok', caption: 'Meanwhile Bob goes off call and commits.' });
        const second = countOnCall(w, t1);
        commit(w, t1, lvl);
        t.call('a', 'db', 'SELECT count(*) WHERE on_call (again)', `${second}`, {
          tone: first === second ? 'ok' : 'warn',
          caption: first === second ? `${lvl === 2 ? 'Serializable' : 'Repeatable read'}: Alice\'s transaction keeps reading from the snapshot taken at its first statement, so the report is consistent (2 and 2). The new version of Bob\'s row exists, but it is newer than her snapshot.` : 'Read committed: each statement takes a fresh snapshot, so the same query returns a different answer inside one transaction (2, then 1). This is a non-repeatable read.',
        });
        w.outcome = first === second ? 'same answer twice' : 'non-repeatable read';
        w.outcomeTone = first === second ? 'ok' : 'err';
      },
    },
    {
      id: 'vacuum',
      label: 'VACUUM old row versions',
      kind: 'ghost',
      run: (t, w) => {
        const active = w.txs.some((x) => x.status === 'active');
        const dead = w.versions.filter((v) => v.xmax !== null && w.committed.has(v.xmax));
        if (active || !dead.length) {
          t.note(active ? 'A transaction is still active and may need old versions; VACUUM must keep them.' : 'There are no dead versions to remove. Run a scenario first.');
          return;
        }
        w.versions = w.versions.filter((v) => !dead.includes(v));
        t.work('db', `remove ${dead.length} dead version${dead.length > 1 ? 's' : ''}`, { tone: 'ok', caption: `VACUUM removes row versions that no running transaction can see any more (${dead.length} here). Autovacuum does this in the background. A transaction left open for hours stops it, and tables bloat.` });
      },
    },
  ],
  explain: {
    what: 'Isolation decides what a transaction can see of other transactions running at the same time. Stronger isolation prevents more anomalies but can abort more transactions. MVCC is how most databases provide it without making readers wait for writers.',
    how: ['Every UPDATE creates a new row version stamped with the transaction id that created it (xmin); the old version is marked with the id that replaced it (xmax).', 'A transaction reads from a snapshot: the set of transactions that had committed when the snapshot was taken. It sees a version only if its creator is in the snapshot and its replacer is not.', 'Read committed takes a new snapshot for each statement; repeatable read keeps one snapshot for the whole transaction.', 'Two transactions that update the same row conflict: under repeatable read the later one fails with a serialization error.', 'Two transactions that update different rows do not conflict, so a decision based on a read can be broken by the other: write skew.', 'Serializable (SSI) also tracks reads and aborts a transaction when the read and write dependencies form a cycle.'],
    real: ['PostgreSQL: read committed by default; repeatable read is snapshot isolation; serializable uses SSI (since 9.1)', 'MySQL InnoDB: repeatable read by default, with next-key locks', 'Oracle "serializable" is snapshot isolation and allows write skew', 'CockroachDB and Spanner default to serializable'],
    mistakes: ['Assuming "inside a transaction" means "safe from races": at read committed it does not.', 'Using SERIALIZABLE without retrying on error 40001.', 'Long-running transactions that block VACUUM and bloat tables.', 'Checking a rule in application code without locking or a constraint.'],
    terms: { MVCC: 'Multi-version concurrency control: writers create new row versions instead of overwriting.', Snapshot: 'The set of committed transactions a statement or transaction can see.', 'Write skew': 'Two transactions read the same data, update different rows, and together break a rule.', 'Non-repeatable read': 'The same query returns different results within one transaction.', SSI: 'Serializable snapshot isolation: snapshot isolation plus detection of dangerous read/write dependencies.', VACUUM: 'PostgreSQL process that removes row versions no one can see any more.' },
    parts: { a: 'Transaction 1: Alice asking to go off call.', b: 'Transaction 2: Bob asking at the same time.', db: 'PostgreSQL with MVCC row versions.' },
    interview: [
      qa('What is write skew and how do you prevent it?', 'Two transactions read the same data, each decides based on it, and each updates a different row, so together they break a rule that each checked: two doctors both going off call, or two bookings for the same room in different rows. Snapshot isolation allows it because there is no write-write conflict. Prevent it with SERIALIZABLE isolation and retries, by locking the rows the decision depends on (SELECT … FOR UPDATE), or with a constraint the database enforces (a unique or exclusion constraint).', ['Read same data, write different rows', 'SERIALIZABLE + retry', 'FOR UPDATE or a constraint']),
      qa('What is MVCC and why do readers not block writers?', 'With multi-version concurrency control an UPDATE writes a new version of the row instead of overwriting it, and every version records which transaction created and replaced it. A reader uses its snapshot to pick the version it should see, so it never waits for a writer and a writer never waits for readers. The cost is old versions that must be cleaned up later (VACUUM in PostgreSQL, undo logs in MySQL).', ['New version per update', 'Snapshot picks the version', 'Cleanup: VACUUM / undo']),
      qa('Compare read committed, repeatable read and serializable in PostgreSQL.', 'Read committed takes a new snapshot for every statement: no dirty reads, but the same query can return different rows within a transaction. Repeatable read keeps one snapshot for the whole transaction (snapshot isolation): consistent reads, and concurrent updates to the same row fail, but write skew is possible. Serializable adds tracking of read/write dependencies and aborts a transaction when the outcome could not happen serially. Higher levels need the application to retry on error 40001.', ['RC: snapshot per statement', 'RR: one snapshot, write skew possible', 'Serializable: SSI, retry 40001'], 'deep'),
      qa('Why are long-running transactions a problem in PostgreSQL?', 'Old row versions can only be removed when no running transaction might still need them. A transaction open for hours (an idle session, a big report) stops VACUUM from cleaning up across the database, so tables and indexes bloat, queries slow down, and in extreme cases transaction id wraparound becomes a risk. Set idle_in_transaction_session_timeout and keep transactions short.', ['Blocks VACUUM', 'Bloat', 'Timeouts']),
      qa('Your service gets serialization failures under SERIALIZABLE. What should it do?', 'Retry the whole transaction from the start, with a small random backoff, because the failure means another transaction changed what this one depended on. The retry must re-read everything. Keep transactions short to make conflicts rare, and limit retries so a hot spot does not loop forever.', ['Retry whole transaction', 'Re-read, backoff, cap'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Query plans with real SQLite EXPLAIN                                 */
/* ------------------------------------------------------------------ */
const QUERIES: Record<string, string> = {
  'Orders of one customer': 'SELECT * FROM orders WHERE customer_id = 4242',
  'Latest 10 orders': 'SELECT * FROM orders ORDER BY created_at DESC LIMIT 10',
  'Paid orders since June, newest first': "SELECT id, total FROM orders WHERE status = 'paid' AND created_at >= '2025-06-01' ORDER BY created_at DESC",
  'Join: orders of customers in one country': "SELECT o.id, c.email FROM customers c JOIN orders o ON o.customer_id = c.id WHERE c.country = 'NZ'",
  'Function on a column: lower(email)': "SELECT * FROM customers WHERE lower(email) = 'user77@mail.com'",
  'Count orders by status': 'SELECT status, COUNT(*) AS n FROM orders GROUP BY status',
};
const INDEXES: Record<string, string> = {
  'orders(customer_id)': 'CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id)',
  'orders(created_at)': 'CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at)',
  'orders(status, created_at)': 'CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at)',
  'orders(created_at, status)': 'CREATE INDEX IF NOT EXISTS idx_orders_created_status ON orders(created_at, status)',
  'customers(country)': 'CREATE INDEX IF NOT EXISTS idx_customers_country ON customers(country)',
  'customers(email)': 'CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email)',
  'customers(lower(email)) expression index': 'CREATE INDEX IF NOT EXISTS idx_customers_lower_email ON customers(lower(email))',
};
const CUSTOMERS = 5000;
const ORDERS = 60000;
const COUNTRIES = ['IN', 'US', 'DE', 'BR', 'JP', 'NG', 'GB', 'FR', 'ID', 'NZ'];
const STATUSES = ['paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
interface PlanWorld {
  db: SqlDb;
  plan: string;
  meaning: ListItem[];
  last: Record<string, string>;
  history: ListItem[];
}
/** Turns SQLite plan lines into plain words. */
export function explainPlan(plan: string, sql = ''): ListItem[] {
  return plan.split('\n').filter(Boolean).map((line) => {
    const tbl = /(?:SCAN|SEARCH) (\w+)/.exec(line)?.[1] ?? '';
    if (/AUTOMATIC/.test(line)) return { text: `${line}: no usable index, so SQLite builds a temporary one for this query only. A sign that a real index is missing.`, tone: 'warn' };
    if (/COVERING INDEX/.test(line)) return { text: `${line}: answered from the index alone; the table rows are never read.`, tone: 'ok' };
    if (/INTEGER PRIMARY KEY/.test(line)) return { text: `${line}: one primary-key lookup in ${tbl} per row (the inner side of a nested loop join).`, tone: 'ok' };
    if (/^SEARCH/.test(line)) return { text: `${line}: jumps into the index and reads only matching rows of ${tbl}.`, tone: 'ok' };
    if (/^SCAN/.test(line) && /USING INDEX/.test(line)) return /\bLIMIT\b/i.test(sql) ? { text: `${line}: walks ${tbl} in index order and stops after the LIMIT rows: no sort, no full read.`, tone: 'ok' } : { text: `${line}: reads all of ${tbl}, in index order (saves a sort, but still every row).`, tone: 'warn' };
    if (/^SCAN/.test(line)) return { text: `${line}: reads every row of ${tbl} (full table scan).`, tone: 'err' };
    if (/TEMP B-TREE/.test(line)) return { text: `${line}: the rows are sorted after they are read. With an index in the right order, no sort is needed.`, tone: 'warn' };
    return { text: line, tone: 'info' };
  });
}
function runPlan(t: Tracer, w: PlanWorld, sql: string, name: string) {
  let plan: string;
  try {
    plan = w.db.plan(sql);
  } catch (e) {
    t.note(`SQLite rejected the query: ${e instanceof Error ? e.message : e}`, { tone: 'err' });
    return;
  }
  const { result, ms } = timed(() => {
    let rows = w.db.peek(sql);
    for (let k = 0; k < 2; k++) rows = w.db.peek(sql);
    return rows;
  });
  const per = ms / 3;
  w.plan = plan;
  w.meaning = explainPlan(plan, sql);
  const bad = w.meaning.some((m) => m.tone === 'err' || m.tone === 'warn');
  w.last = { query: name, rows: String(result.length), time: fmtMs(per), plan: plan.split('\n')[0] };
  w.history.unshift({ text: `${name}: ${fmtMs(per)}`, meta: plan.split('\n').join(' · '), tone: bad ? 'warn' : 'ok' });
  w.history = w.history.slice(0, 12);
  t.call('api', 'db', `EXPLAIN QUERY PLAN ${name}`, plan.split('\n')[0], { tone: 'db', ms: 1, detail: `EXPLAIN QUERY PLAN\n${sql};\n\n${plan}`, caption: 'Ask SQLite how it will run the query before running it. The plan lists, for each table, whether it scans every row or searches an index.' });
  t.call('api', 'db', sql.length > 60 ? `${sql.slice(0, 57)}…` : sql, `${result.length} rows · ${fmtMs(per)}`, { tone: bad ? 'warn' : 'ok', ms: Math.max(1, per), detail: sql, caption: w.meaning.map((m) => m.text).join(' ') });
}
export const queryPlans = defineLab({
  id: 'query-plans',
  title: 'Query plans: reading EXPLAIN',
  category: 'Databases',
  topics: ['Profiling Performance', 'Database Indexes', 'SQLite'],
  summary: `A real SQLite database with ${CUSTOMERS.toLocaleString()} customers and ${ORDERS.toLocaleString()} orders. Run typical queries, read the plan SQLite chooses, add indexes and watch the plan and the time change: joins, sorting, composite index order, functions on columns, covering indexes.`,
  learn: [
    'EXPLAIN shows the plan the database will use: which table it reads first, and for each table whether it scans every row or searches an index.',
    'An index helps only if the query can use its leftmost columns: (status, created_at) serves "status = ? AND created_at > ?", while (created_at, status) serves that query much less well.',
    'Wrapping an indexed column in a function (lower(email)) hides it from the index; use an expression index or store the normalized value.',
    'ORDER BY … LIMIT is fast when an index already has the rows in that order; otherwise every matching row is read and sorted.',
    'A covering index contains every column the query needs, so the table is never touched.',
  ],
  tryThis: ['Run "Orders of one customer", add orders(customer_id), run it again.', 'Run "Paid orders since June" with orders(created_at, status), then with orders(status, created_at).', 'Run the lower(email) query with customers(email), then with the expression index.'],
  nodes: [n('api', 'API server', 'server', 0, 50), n('db', 'Database', 'db', 70, 50, `SQLite · ${(CUSTOMERS + ORDERS).toLocaleString()} rows`)],
  edges: edges('api-db'),
  init: (): PlanWorld => {
    const db = new SqlDb('CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL, country TEXT NOT NULL); CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INT NOT NULL, status TEXT NOT NULL, total INT NOT NULL, created_at TEXT NOT NULL);');
    db.exec('BEGIN');
    const c = db.db.prepare('INSERT INTO customers (email, country) VALUES (?, ?)');
    for (let k = 1; k <= CUSTOMERS; k++) c.run([`User${k}@Mail.com`, COUNTRIES[(k * 7) % COUNTRIES.length]]);
    c.free();
    const o = db.db.prepare('INSERT INTO orders (customer_id, status, total, created_at) VALUES (?, ?, ?, ?)');
    for (let k = 1; k <= ORDERS; k++) {
      const day = (k * 37) % 365;
      const date = new Date(Date.UTC(2025, 0, 1 + day)).toISOString().slice(0, 10);
      o.run([1 + ((k * 7919) % CUSTOMERS), STATUSES[(k * 13) % STATUSES.length], 100 + ((k * 31) % 9000), date]);
    }
    o.free();
    db.exec('COMMIT');
    db.exec('ANALYZE');
    return { db, plan: '', meaning: [], last: {}, history: [] };
  },
  view: (w) => {
    const idx = w.db.peek("SELECT sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name");
    return {
      panels: [
        code('🧭 EXPLAIN QUERY PLAN', w.plan || '(run a query)'),
        list('📖 What the plan means', w.meaning.length ? w.meaning : [{ text: 'Run a query to see its plan explained.' }]),
        stats('⏱ Last query', Object.keys(w.last).length ? w.last : { 'run a query': '—' }),
        code('🌳 Secondary indexes', idx.length ? idx.map((r) => String(r.sql)).join(';\n') + ';' : '(none yet: only the primary keys)'),
        list('🕘 History', w.history),
      ],
      nodes: { db: { badge: `${idx.length} index${idx.length === 1 ? '' : 'es'}`, tone: idx.length ? 'ok' : 'warn' } },
    };
  },
  actions: [
    {
      id: 'run',
      label: 'Run a query',
      kind: 'primary',
      fields: [{ name: 'query', label: 'query', type: 'select', options: Object.keys(QUERIES) }],
      run: (t, w, i) => runPlan(t, w, QUERIES[i.query] ?? Object.values(QUERIES)[0], i.query || Object.keys(QUERIES)[0]),
    },
    {
      id: 'index',
      label: 'Create an index',
      fields: [{ name: 'index', label: 'index', type: 'select', options: Object.keys(INDEXES) }],
      run: (t, w, i) => {
        const name = i.index || Object.keys(INDEXES)[0];
        const sql = INDEXES[name];
        const { ms } = timed(() => w.db.run(sql));
        w.db.exec('ANALYZE');
        t.call('api', 'db', sql.replace('IF NOT EXISTS ', ''), 'OK', { tone: 'db', ms, caption: `Building the index read the table once and wrote a sorted B-tree (${fmtMs(ms)}). Every INSERT and UPDATE now also updates it. Run the query again to see whether the plan uses it.` });
      },
    },
    {
      id: 'custom',
      label: 'EXPLAIN your own query',
      fields: [{ name: 'sql', label: 'SELECT …', type: 'textarea', default: "SELECT c.country, COUNT(*) AS orders FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status = 'refunded' GROUP BY c.country" }],
      run: (t, w, i) => {
        const sql = (i.sql ?? '').trim().replace(/;\s*$/, '');
        if (!/^(select|with)\b/i.test(sql) || sql.includes(';')) {
          t.note('Enter one SELECT (or WITH … SELECT) statement.', { tone: 'warn' });
          return;
        }
        runPlan(t, w, sql, 'your query');
      },
    },
    {
      id: 'drop',
      label: 'Drop all secondary indexes',
      kind: 'ghost',
      run: (t, w) => {
        const names = w.db.peek("SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL").map((r) => String(r.name));
        for (const nm of names) w.db.run(`DROP INDEX ${nm}`);
        w.db.exec('ANALYZE');
        t.call('api', 'db', names.length ? `DROP INDEX ${names.join(', ')}` : 'nothing to drop', 'OK', { tone: 'db', ms: 1 });
      },
    },
  ],
  explain: {
    what: 'The query planner decides how to run a query: which table to read first, which index to use, how to join and whether to sort. EXPLAIN shows that decision, which is the first thing to look at when a query is slow.',
    how: ['Run EXPLAIN (EXPLAIN QUERY PLAN in SQLite, EXPLAIN ANALYZE in PostgreSQL to also run it and show real row counts and times).', 'For each table, check whether it is a full scan or an index search, and which index.', 'For joins, see which table drives the loop and whether the inner side uses an index.', 'Look for sorts (TEMP B-TREE, Sort) and temporary indexes: often an index in the right order removes them.', 'Add or change an index, update statistics (ANALYZE) and compare the new plan and timing.'],
    real: ['PostgreSQL: EXPLAIN (ANALYZE, BUFFERS), pg_stat_statements to find the slowest queries', 'MySQL: EXPLAIN and EXPLAIN ANALYZE, the slow query log', 'ORMs: log the generated SQL and EXPLAIN it; tools such as pganalyze or auto_explain'],
    mistakes: ['Adding an index on every column instead of the ones queries filter and sort on.', 'Composite indexes with the range column first, so the equality column cannot narrow the search.', 'Functions or type casts on indexed columns in WHERE.', 'Trusting a plan from a tiny development database: the planner chooses differently with real data sizes and statistics.'],
    terms: { 'Full table scan': 'Reading every row of a table.', 'Index search': 'Walking a B-tree to the matching rows.', 'Covering index': 'An index that contains every column the query needs.', 'Nested loop join': 'For each row of the outer table, look up matching rows in the inner table.', Selectivity: 'The share of rows a condition matches; low selectivity makes an index worth using.', ANALYZE: 'Collects statistics that the planner uses to estimate row counts.' },
    parts: { api: 'Your application sending SQL.', db: 'SQLite with real tables; plans and timings are real.' },
    interview: [
      qa('A query got slow in production. How do you investigate?', 'Find it first: slow query log or pg_stat_statements, sorted by total time. Then run EXPLAIN ANALYZE on a realistic copy and look for full scans of big tables, bad row estimates (statistics out of date), sorts and nested loops over many rows. Fix with the right index, a rewritten query, or updated statistics, then compare plans and latency. Also check whether it is the query or waiting on locks or connections.', ['Find: pg_stat_statements / slow log', 'EXPLAIN ANALYZE', 'Index, rewrite, ANALYZE']),
      qa('Why does WHERE lower(email) = ? not use the index on email?', 'The index stores email values as they are, sorted. The database cannot search it for lower(email) without computing the function for every row. Create an expression index on lower(email), store a normalized column, or use a case-insensitive type or collation (citext in PostgreSQL).', ['Index on raw values', 'Expression index or normalized column']),
      qa('How does column order in a composite index matter?', 'A B-tree on (a, b) is sorted by a, then by b within each a. A query with a = ? AND b > ? can jump to the a group and read a range of b. A query only on b cannot use it well, and an index on (b, a) for a = ? AND b > ? has to scan the whole b range checking a. Put equality columns first, then the range or sort column.', ['Leftmost prefix', 'Equality first, then range/sort']),
      qa('What is a covering index?', 'An index that contains every column a query reads, so the database answers from the index without visiting the table. It is faster because the index is smaller and avoids random reads. PostgreSQL shows an Index Only Scan, SQLite USING COVERING INDEX; PostgreSQL can add extra columns with INCLUDE.', ['Index-only scan', 'INCLUDE columns']),
      qa('What are nested loop, hash and merge joins, and when is each chosen?', 'Nested loop: for each outer row, look up inner rows, which is good when the outer side is small and the inner side has an index. Hash join: build a hash table on the smaller input and probe it with the other, which is good for large unsorted inputs with equality joins. Merge join: walk two inputs sorted on the join key, which is good when both are already sorted (by indexes). The planner picks from estimated row counts, so bad statistics lead to bad joins.', ['Nested loop: small outer + index', 'Hash: big, equality', 'Merge: both sorted'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* Change data capture                                                  */
/* ------------------------------------------------------------------ */
const CDC_MODES = ['CDC: read the database log (Debezium)', 'Dual write: the app also publishes to Kafka', 'Transactional outbox + CDC'];
interface TopicMsg {
  offset: number;
  key: string;
  op: string;
  value: string | null;
  from: string;
}
interface CdcWorld {
  db: SqlDb;
  topic: TopicMsg[];
  index: Record<string, string>;
  consumed: number;
  indexerUp: boolean;
  relayed: number;
  nextId: number;
}
const cdcMode = (s: Record<string, string>) => Math.max(0, CDC_MODES.indexOf(s.mode ?? CDC_MODES[0]));
const docOf = (status: string, total: number) => `${status} · ₹${total}`;
/** CDC connector: read new log rows (table changes or outbox rows) and publish them in commit order. */
function relay(t: Tracer, w: CdcWorld, outbox: boolean) {
  const rows = outbox ? w.db.peek('SELECT id AS lsn, aggregate_id AS row_id, type AS op, payload AS after FROM outbox WHERE id > ? ORDER BY id', [w.relayed]) : w.db.peek("SELECT lsn, op, row_id, after FROM wal WHERE lsn > ? AND tbl = 'orders' ORDER BY lsn", [w.relayed]);
  if (!rows.length) return;
  w.relayed = Math.max(...rows.map((r) => Number(r.lsn)));
  if (outbox) w.db.run('UPDATE outbox SET relayed = 1 WHERE id <= ?', [w.relayed]);
  for (const r of rows) w.topic.push({ offset: w.topic.length, key: String(r.row_id), op: String(r.op), value: r.after === null ? null : String(r.after), from: outbox ? 'outbox' : `LSN ${r.lsn}` });
  t.send('db', 'cdc', `${outbox ? 'outbox rows' : 'WAL'}: ${rows.map((r) => `${r.op} ${r.row_id}`).join(', ')}`, { tone: 'db', caption: outbox ? 'The connector reads new outbox rows from the log in commit order. The app chose the event shape, so consumers do not depend on the table layout.' : 'Debezium reads committed changes from the write-ahead log (logical decoding in PostgreSQL, the binlog in MySQL), in commit order, with the position (LSN) of each change.' });
  t.send('cdc', 'kafka', `${rows.length} event${rows.length > 1 ? 's' : ''} → orders.changes (key = order id)`, { tone: 'event', caption: 'Each change becomes an event keyed by order id, so all changes to one order land in the same partition, in order.' });
}
/** Indexer: apply events from its offset onward (idempotent upserts). */
function consume(t: Tracer, w: CdcWorld) {
  if (!w.indexerUp) return;
  const msgs = w.topic.slice(w.consumed);
  if (!msgs.length) return;
  for (const m of msgs) {
    if (m.value === null) delete w.index[m.key];
    else {
      const v = JSON.parse(m.value) as { status: string; total: number };
      w.index[m.key] = docOf(v.status, v.total);
    }
  }
  w.consumed = w.topic.length;
  t.send('kafka', 'search', `offsets ${msgs[0].offset}–${msgs[msgs.length - 1].offset}: upsert ${msgs.map((m) => m.key).join(', ')}`, { tone: 'event', caption: 'The indexer reads from its last committed offset and upserts each order into the search index. Upserts are idempotent, so reading an event twice after a crash is harmless.' });
}
function changeOrder(t: Tracer, w: CdcWorld, mode: number, from: string, sql: string, params: (string | number)[], label: string, event: () => { key: string; op: string; value: string | null }, crash = false) {
  if (mode === 2) {
    w.db.exec('BEGIN');
    w.db.run(sql, params);
    const ev = event();
    w.db.run('INSERT INTO outbox (aggregate_id, type, payload) VALUES (?, ?, ?)', [ev.key, ev.op, ev.value]);
    w.db.exec('COMMIT');
    t.call(from, 'db', `BEGIN; ${label}; INSERT INTO outbox …; COMMIT`, 'OK', { tone: 'db', caption: 'The order change and its event are written in the same transaction: both are saved or neither is.', detail: `BEGIN;\n${sql};\nINSERT INTO outbox (aggregate_id, type, payload) VALUES ('${ev.key}', '${ev.op}', '${ev.value}');\nCOMMIT;` });
    if (crash) t.work(from, '💥 crash after COMMIT', { tone: 'err', caption: 'The server crashes right after the commit. Nothing is lost: the event is already in the outbox table.' });
    return;
  }
  w.db.run(sql, params);
  t.call(from, 'db', label, 'COMMIT OK', { tone: 'db', detail: sql });
  if (mode === 0) {
    if (crash) t.work(from, '💥 crash after COMMIT', { tone: 'err', caption: 'The server crashes right after the commit. That is fine: the change is in the database log, and the connector will read it.' });
    return;
  }
  if (crash) {
    t.work(from, '💥 crash before publishing', { tone: 'err', caption: 'The server crashes after the database commit but before it publishes the event. The database has the change; Kafka never hears about it.' });
    return;
  }
  const ev = event();
  w.topic.push({ offset: w.topic.length, ...ev, from: `app ${from}` });
  t.send(from, 'kafka', `publish ${ev.op} ${ev.key}`, { tone: 'event', caption: 'The app publishes the event itself, as a second write to a second system.' });
}
export const cdc = defineLab({
  id: 'cdc',
  title: 'Change data capture: streaming database changes',
  category: 'Data processing',
  topics: [],
  summary: 'Orders live in a database, and a search index must follow every change. Compare publishing events from the app (dual write), reading the database\'s own change log (CDC with Debezium), and the transactional outbox. Crash a server, race two updates and take the consumer down to see which one stays correct.',
  learn: [
    'Writing to the database and then publishing to Kafka is two writes to two systems: a crash in between, or two servers racing, leaves them disagreeing (the dual-write problem).',
    'CDC reads committed changes from the database log (PostgreSQL WAL through logical decoding, MySQL binlog), so every committed change is published exactly in commit order.',
    'The transactional outbox writes the business change and an event row in one transaction; CDC relays the outbox. Consumers get events designed by the app instead of raw table rows.',
    'Events are keyed by entity id, so all changes to one order stay in order within one Kafka partition. Consumers track an offset and apply changes idempotently.',
    'A new consumer starts from a snapshot of the table, then follows the log from the snapshot position.',
  ],
  tryThis: ['In each mode, run "Update status, then the server crashes" and compare the mismatch count.', 'Run "Two servers update the same order" in dual-write mode, then in CDC mode.', 'Take the indexer down and bring it back.'],
  nodes: [
    n('app', 'Order service A', 'server', 0, 25),
    n('app2', 'Order service B', 'server', 0, 78),
    n('db', 'PostgreSQL', 'db', 28, 50, 'orders + WAL'),
    n('cdc', 'Debezium', 'worker', 50, 14, 'CDC connector'),
    n('kafka', 'Kafka', 'broker', 70, 50, 'orders.changes'),
    n('search', 'Search indexer', 'search', 96, 50, 'OpenSearch'),
  ],
  edges: edges('app-db', 'app2-db', 'db-cdc', 'cdc-kafka', 'kafka-search', '~app-kafka', '~app2-kafka'),
  settings: [{ name: 'mode', label: 'How changes reach other systems', type: 'select', options: CDC_MODES, reset: true }],
  init: (): CdcWorld => {
    const db = new SqlDb(`
      CREATE TABLE orders (id TEXT PRIMARY KEY, customer TEXT, status TEXT, total INT);
      CREATE TABLE wal (lsn INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, op TEXT, row_id TEXT, after TEXT);
      CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, aggregate_id TEXT, type TEXT, payload TEXT, relayed INT DEFAULT 0);
      CREATE TRIGGER orders_c AFTER INSERT ON orders BEGIN INSERT INTO wal (tbl, op, row_id, after) VALUES ('orders', 'c', NEW.id, json_object('status', NEW.status, 'total', NEW.total)); END;
      CREATE TRIGGER orders_u AFTER UPDATE ON orders BEGIN INSERT INTO wal (tbl, op, row_id, after) VALUES ('orders', 'u', NEW.id, json_object('status', NEW.status, 'total', NEW.total)); END;
      CREATE TRIGGER orders_d AFTER DELETE ON orders BEGIN INSERT INTO wal (tbl, op, row_id, after) VALUES ('orders', 'd', OLD.id, NULL); END;
      CREATE TRIGGER outbox_log AFTER INSERT ON outbox BEGIN INSERT INTO wal (tbl, op, row_id, after) VALUES ('outbox', 'c', NEW.id, NEW.payload); END;
    `);
    return { db, topic: [], index: {}, consumed: 0, indexerUp: true, relayed: 0, nextId: 1001 };
  },
  view: (w, ctx) => {
    const mode = cdcMode(ctx.settings);
    const orders = w.db.peek('SELECT id, status, total FROM orders ORDER BY id');
    const mismatched = orders.filter((o) => w.index[String(o.id)] !== docOf(String(o.status), Number(o.total))).length + Object.keys(w.index).filter((k) => !orders.some((o) => String(o.id) === k)).length;
    const lag = w.topic.length - w.consumed;
    const nodes: Record<string, NodeState> = {
      cdc: mode === 1 ? { badge: 'not used', tone: 'info' } : { badge: `read up to ${w.relayed}`, tone: 'ok' },
      kafka: { badge: `${w.topic.length} events`, tone: 'event' },
      search: w.indexerUp ? { badge: lag ? `lag ${lag}` : 'up to date', tone: lag ? 'warn' : 'ok' } : { badge: 'down', tone: 'err', down: true },
      db: { badge: `${orders.length} orders`, tone: 'db' },
    };
    return {
      nodes,
      panels: [
        w.db.panel('orders', { title: '🗄 orders (database)', sql: 'SELECT id, customer, status, total FROM orders ORDER BY id' }),
        w.db.panel('wal', { title: mode === 2 ? '📜 Database log (orders and outbox)' : '📜 Database log (WAL)', sql: 'SELECT lsn, tbl, op, row_id, after FROM wal ORDER BY lsn DESC LIMIT 8', note: 'SQLite does not expose its log, so triggers record each change here to play the role of the WAL.' }),
        list('📨 Kafka orders.changes', [...w.topic].reverse().slice(0, 8).map((m) => ({ text: `#${m.offset} key=${m.key} ${m.op} ${m.value ?? '(tombstone)'}`, meta: m.from, tone: m.offset < w.consumed ? 'ok' : 'event' }))),
        kv('🔎 Search index', Object.entries(w.index).sort().map(([k, v]) => ({ key: k, value: v }))),
        stats('📊 Consistency', { mode: ['CDC', 'dual write', 'outbox + CDC'][mode], 'consumer offset': `${w.consumed} of ${w.topic.length}`, 'search disagrees with the database on': `${mismatched} order${mismatched === 1 ? '' : 's'}` }, { 'search disagrees with the database on': mismatched ? 'err' : 'ok' }),
      ],
    };
  },
  actions: [
    {
      id: 'create',
      label: 'Place an order',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        const mode = cdcMode(ctx.settings);
        const id = String(w.nextId++);
        const total = 500 + ((Number(id) * 37) % 4000);
        changeOrder(t, w, mode, 'app', 'INSERT INTO orders (id, customer, status, total) VALUES (?, ?, ?, ?)', [id, 'asha', 'paid', total], `INSERT order ${id}`, () => ({ key: id, op: 'c', value: JSON.stringify({ status: 'paid', total }) }));
        if (mode !== 1) relay(t, w, mode === 2);
        consume(t, w);
      },
    },
    {
      id: 'crash',
      label: 'Update status, then the server crashes',
      run: (t, w, _i, ctx) => {
        const mode = cdcMode(ctx.settings);
        const row = w.db.peek("SELECT id, total FROM orders WHERE status = 'paid' ORDER BY id LIMIT 1")[0];
        if (!row) {
          t.note('Place an order first.');
          return;
        }
        const id = String(row.id);
        changeOrder(t, w, mode, 'app', "UPDATE orders SET status = 'shipped' WHERE id = ?", [id], `UPDATE order ${id} → shipped`, () => ({ key: id, op: 'u', value: JSON.stringify({ status: 'shipped', total: Number(row.total) }) }), true);
        if (mode !== 1) relay(t, w, mode === 2);
        consume(t, w);
        t.note(mode === 1 ? `Order ${id} is shipped in the database but still paid in search, and nothing will ever fix it. Retrying the publish on restart does not help either: the server no longer knows it had something to send.` : `Order ${id} is shipped in both places. The event came from the database, so a crash of the app cannot lose it.`, { tone: mode === 1 ? 'err' : 'ok', title: mode === 1 ? 'Lost event' : 'No event lost' });
      },
    },
    {
      id: 'race',
      label: 'Two servers update the same order',
      run: (t, w, _i, ctx) => {
        const mode = cdcMode(ctx.settings);
        const id = String(w.nextId++);
        changeOrder(t, w, mode, 'app', 'INSERT INTO orders (id, customer, status, total) VALUES (?, ?, ?, ?)', [id, 'ben', 'paid', 1200], `INSERT order ${id}`, () => ({ key: id, op: 'c', value: JSON.stringify({ status: 'paid', total: 1200 }) }));
        if (mode !== 1) relay(t, w, mode === 2);
        consume(t, w);
        if (mode === 1) {
          w.db.run("UPDATE orders SET status = 'shipped' WHERE id = ?", [id]);
          t.call('app', 'db', `UPDATE ${id} → shipped`, 'COMMIT OK (1st)', { tone: 'db', caption: 'Server A ships the order and commits first.' });
          w.db.run("UPDATE orders SET status = 'cancelled' WHERE id = ?", [id]);
          t.call('app2', 'db', `UPDATE ${id} → cancelled`, 'COMMIT OK (2nd)', { tone: 'db', caption: 'Server B cancels it and commits second, so the database says cancelled.' });
          w.topic.push({ offset: w.topic.length, key: id, op: 'u', value: JSON.stringify({ status: 'cancelled', total: 1200 }), from: 'app B' });
          t.send('app2', 'kafka', `publish u ${id} cancelled`, { tone: 'event', caption: 'Server B happens to publish first (a GC pause or a slow network on server A).' });
          w.topic.push({ offset: w.topic.length, key: id, op: 'u', value: JSON.stringify({ status: 'shipped', total: 1200 }), from: 'app A' });
          t.send('app', 'kafka', `publish u ${id} shipped`, { tone: 'event', caption: 'Server A\'s older event arrives last.' });
          consume(t, w);
          t.note(`The database says cancelled; search says shipped. The events were published in a different order from the commits.`, { tone: 'err', title: 'Out of order' });
          return;
        }
        changeOrder(t, w, mode, 'app', "UPDATE orders SET status = 'shipped' WHERE id = ?", [id], `UPDATE ${id} → shipped`, () => ({ key: id, op: 'u', value: JSON.stringify({ status: 'shipped', total: 1200 }) }));
        changeOrder(t, w, mode, 'app2', "UPDATE orders SET status = 'cancelled' WHERE id = ?", [id], `UPDATE ${id} → cancelled`, () => ({ key: id, op: 'u', value: JSON.stringify({ status: 'cancelled', total: 1200 }) }));
        relay(t, w, mode === 2);
        consume(t, w);
        t.note('The log has the changes in commit order (shipped, then cancelled), so search ends with cancelled, like the database.', { tone: 'ok', title: 'Commit order kept' });
      },
    },
    {
      id: 'down',
      label: 'Indexer down while 3 orders arrive',
      run: (t, w, _i, ctx) => {
        const mode = cdcMode(ctx.settings);
        w.indexerUp = false;
        t.work('search', '💤 indexer stopped (deploy)', { tone: 'warn', caption: 'The search indexer is stopped for a deploy.' });
        for (let k = 0; k < 3; k++) {
          const id = String(w.nextId++);
          changeOrder(t, w, mode, 'app', 'INSERT INTO orders (id, customer, status, total) VALUES (?, ?, ?, ?)', [id, 'chen', 'paid', 800 + k], `INSERT order ${id}`, () => ({ key: id, op: 'c', value: JSON.stringify({ status: 'paid', total: 800 + k }) }));
        }
        if (mode !== 1) relay(t, w, mode === 2);
        t.note(`Kafka keeps the events. The indexer is ${w.topic.length - w.consumed} events behind (consumer lag).`, { tone: 'warn' });
        w.indexerUp = true;
        t.work('search', 'back up, resume from offset ' + w.consumed, { tone: 'ok', caption: 'The indexer restarts from the last offset it committed, not from the beginning and not from the end.' });
        consume(t, w);
      },
    },
    {
      id: 'delete',
      label: 'Delete an order',
      kind: 'ghost',
      run: (t, w, _i, ctx) => {
        const mode = cdcMode(ctx.settings);
        const row = w.db.peek('SELECT id FROM orders ORDER BY id LIMIT 1')[0];
        if (!row) {
          t.note('Place an order first.');
          return;
        }
        const id = String(row.id);
        changeOrder(t, w, mode, 'app', 'DELETE FROM orders WHERE id = ?', [id], `DELETE order ${id}`, () => ({ key: id, op: 'd', value: null }));
        if (mode !== 1) relay(t, w, mode === 2);
        consume(t, w);
        t.note('A delete becomes an event with the key and no value (a tombstone). Consumers remove the document, and Kafka log compaction can later drop older events for that key.', { tone: 'info' });
      },
    },
  ],
  explain: {
    what: 'Change data capture turns every committed change in a database into an event, by reading the database\'s own log. Other systems (search, caches, warehouses, other services) follow those events instead of the application writing to each of them.',
    how: ['The application writes only to its database.', 'The database records each committed change in its log (WAL or binlog), in commit order.', 'A connector such as Debezium reads the log through logical replication and turns each change into an event with the key, the new values and the log position.', 'Events go to a Kafka topic keyed by the row\'s primary key, so changes to one row stay in order.', 'Consumers read from their saved offset, apply changes idempotently and commit the new offset.', 'With the outbox pattern the application writes an event row in the same transaction, and the connector relays only those rows.'],
    real: ['Debezium for PostgreSQL, MySQL, SQL Server, MongoDB and others, on Kafka Connect', 'AWS DMS and DynamoDB Streams; Aurora zero-ETL to Redshift', 'Uses: search indexing, cache invalidation, data lake loading, microservice events, replacing a legacy system step by step'],
    mistakes: ['Publishing events from application code after the commit (dual write).', 'Exposing raw table rows as the public event contract; schema changes then break consumers (use the outbox for public events).', 'Consumers that are not idempotent, so a replay after a crash double-applies changes.', 'Forgetting that a replication slot keeps WAL on disk while the connector is down, which can fill the database disk.'],
    terms: { CDC: 'Change data capture: events made from a database\'s change log.', WAL: 'Write-ahead log: PostgreSQL\'s record of every change, also used for replication.', 'Logical decoding': 'PostgreSQL feature that turns WAL records into row changes for consumers.', Outbox: 'A table of events written in the same transaction as the business change.', 'Consumer offset': 'How far a consumer has read in a Kafka partition.', Tombstone: 'An event with a key and no value, meaning "deleted".' },
    parts: { app: 'Order service instance A.', app2: 'Order service instance B (for the race).', db: 'Orders database; its log is the source of truth for changes.', cdc: 'Debezium connector reading the log.', kafka: 'Kafka topic orders.changes, keyed by order id.', search: 'Search indexer that keeps OpenSearch in sync.' },
    interview: [
      qa('What is change data capture and why use it instead of publishing events from the application?', 'CDC reads committed changes from the database log and publishes them as events. Because the log is written as part of the commit, every committed change is captured, in commit order, even if the application crashes right after committing. Publishing from the application is a second write that can be lost or reordered. CDC also captures changes made by scripts and other services that write the same tables.', ['Reads WAL / binlog', 'Nothing lost, commit order', 'Captures all writers']),
      qa('What is the dual-write problem?', 'An application that writes to two systems, such as a database and Kafka or a database and a search index, cannot make both writes atomic. A crash between them leaves one updated and the other not, and two servers racing can apply changes in different orders in each system. The fix is to write to one place and derive the other from it: CDC, the outbox pattern, or event sourcing.', ['Two writes, no atomicity', 'Crash or race → divergence', 'Write once, derive the rest']),
      qa('What is the transactional outbox pattern?', 'In the same database transaction as the business change, insert a row into an outbox table describing the event. A relay (polling or CDC on the outbox table) publishes those rows to the message broker and marks them sent. The event exists if and only if the change committed. Delivery is at least once, so consumers de-duplicate with an event id.', ['Event row in the same transaction', 'Relay publishes', 'At least once → idempotent consumers']),
      qa('How do consumers of a change stream handle duplicates and ordering?', 'Kafka keeps order within a partition, so key events by entity id to keep all changes to one row in order. Delivery is at least once, so consumers make updates idempotent: upsert the latest state, or keep the last applied log position or version per key and ignore older ones. Offsets are committed after the change is applied.', ['Key by id → per-key order', 'Idempotent upserts', 'Track version or LSN'], 'deep'),
      qa('How do you start a new consumer, such as a new search index, from an existing database?', 'Take a consistent snapshot of the table and load it, recording the log position at which the snapshot was taken, then stream changes from that position. Debezium does this automatically (snapshot events have op "r"), and incremental snapshots can do it without locking the table. Alternatively, replay a compacted Kafka topic that holds the latest value for every key.', ['Snapshot + log position', 'Then stream', 'Or a compacted topic'], 'deep'),
    ],
  },
});

/* ------------------------------------------------------------------ */
/* DynamoDB data modeling                                               */
/* ------------------------------------------------------------------ */
const DDB_MODELS = ['Single-table design (PK + SK + GSI)', 'One table per entity, like SQL'];
type Item = Record<string, string | number>;
interface DdbWorld {
  items: Item[];
  last: Record<string, string>;
  returned: Item[];
  request: string;
  history: ListItem[];
}
const NAMED = [
  { id: 42, name: 'Asha', email: 'asha@example.com' },
  { id: 7, name: 'Ben', email: 'ben@example.com' },
  { id: 13, name: 'Chen', email: 'chen@example.com' },
];
const DDB_STATUS = ['PLACED', 'SHIPPED', 'DELIVERED'];
const sizeOf = (it: Item) => Object.entries(it).reduce((s, [k, v]) => s + k.length + String(v).length, 0);
const rcu = (bytes: number) => Math.max(0.5, Math.ceil(bytes / 4096) * 0.5);
const PARTS = ['p1', 'p2', 'p3'];
const partOf = (pk: string) => PARTS[fnv1a(pk) % PARTS.length];
const model = (s: Record<string, string>) => Math.max(0, DDB_MODELS.indexOf(s.model ?? DDB_MODELS[0]));
function buildItems(single: boolean): Item[] {
  const out: Item[] = [];
  let orderNo = 1000;
  const customers = [...NAMED, ...Array.from({ length: 197 }, (_, k) => ({ id: 100 + k, name: `Customer ${100 + k}`, email: `c${100 + k}@example.com` }))];
  for (const c of customers) {
    out.push(single ? { PK: `CUSTOMER#${c.id}`, SK: 'PROFILE', name: c.name, email: c.email } : { table: 'customers', id: c.id, name: c.name, email: c.email });
    for (let k = 0; k < 10; k++) {
      const no = ++orderNo;
      const date = new Date(Date.UTC(2025, 2, 1 + ((no * 13) % 120))).toISOString().slice(0, 10);
      const status = DDB_STATUS[(no * 7) % 3];
      const total = 300 + ((no * 97) % 9000);
      out.push(single ? { PK: `CUSTOMER#${c.id}`, SK: `ORDER#${date}#${no}`, status, total, GSI1PK: `STATUS#${status}`, GSI1SK: `${date}#${no}` } : { table: 'orders', order_id: no, customer_id: c.id, date, status, total });
      for (let line = 1; line <= 2; line++) out.push(single ? { PK: `ORDER#${no}`, SK: `ITEM#${line}`, product: `P${(no * line) % 50}`, qty: line, price: 100 * line } : { table: 'order_items', order_id: no, line, product: `P${(no * line) % 50}`, qty: line, price: 100 * line });
    }
  }
  return out;
}
const pkOf = (it: Item) => String(it.PK ?? `${it.table}#${it.id ?? it.order_id}`);
function record(t: Tracer, w: DdbWorld, name: string, op: string, request: object, read: Item[], returned: Item[], parts: string[], caption: string, efficient: boolean) {
  const bytes = read.reduce((s, it) => s + sizeOf(it), 0);
  const units = op === 'GetItem' ? rcu(sizeOf(read[0] ?? {})) : op === 'Scan' ? Math.ceil(bytes / 4096) * 0.5 : rcu(bytes);
  w.returned = returned;
  w.request = JSON.stringify(request, null, 2);
  w.last = { 'access pattern': name, operation: op, 'items read': String(read.length), 'items returned': String(returned.length), 'read units (eventually consistent)': String(units), partitions: String(new Set(parts).size) };
  w.history.unshift({ text: `${name}: ${op}`, meta: `read ${read.length}, returned ${returned.length}, ${units} RCU`, tone: efficient ? 'ok' : 'err' });
  w.history = w.history.slice(0, 10);
  const uniq = [...new Set(parts)];
  if (uniq.length > 1) t.many(uniq.map((p) => ['router', p, `${op} segment`, 'warn', `${read.filter((it) => partOf(pkOf(it)) === p).length} items`]), { title: `${op} reads every partition`, caption, ms: 40 });
  else t.call('router', uniq[0] ?? 'p1', `${op} ${(request as { KeyConditionExpression?: string }).KeyConditionExpression ? 'by key' : ''}`.trim(), `${returned.length} items`, { tone: efficient ? 'db' : 'warn', caption, ms: 6 });
  t.reply('router', 'app', `${returned.length} items · ${units} RCU`, { tone: efficient ? 'ok' : 'warn', detail: request });
}
export const dynamoModeling = defineLab({
  id: 'dynamodb-modeling',
  title: 'DynamoDB data modeling: design for access patterns',
  category: 'Databases',
  topics: ['NoSQL databases', 'Key-Value'],
  summary: 'An online shop with 200 customers, 2,000 orders and 4,000 order lines. Model it two ways: one table per entity as you would in SQL, or a single table whose keys are designed for the queries. Run the access patterns and compare items read, read units and partitions touched. Then flood one key and fix the hot partition.',
  learn: [
    'DynamoDB finds data only by key: the partition key picks the partition (by hash), the sort key orders items inside it. Queries must name the partition key.',
    'So you list the access patterns first and design keys for them: CUSTOMER#42 with sort keys PROFILE and ORDER#date#id returns a customer and their newest orders in one Query.',
    'A Scan reads the whole table and filters afterwards: you pay for every item read, not every item returned.',
    'A global secondary index (GSI) is a second key layout maintained automatically, for patterns the main keys cannot serve (orders by status).',
    'Each partition serves at most 3,000 read units and 1,000 write units per second. One very busy key throttles even if the table has capacity; spread it with write sharding.',
  ],
  tryThis: ['Run "Customer page" in both models.', 'Run "Orders by status" in both models.', 'Run the flash sale with one counter, then with 10 sharded counters.'],
  nodes: [n('app', 'App', 'server', 0, 50), n('router', 'DynamoDB router', 'router', 35, 50, 'hash(PK) → partition'), n('p1', 'Partition 1', 'shard', 80, 14), n('p2', 'Partition 2', 'shard', 80, 50), n('p3', 'Partition 3', 'shard', 80, 86)],
  edges: edges('app-router', 'router-p1', 'router-p2', 'router-p3'),
  settings: [{ name: 'model', label: 'Data model', type: 'select', options: DDB_MODELS, reset: true }],
  init: (ctx): DdbWorld => ({ items: buildItems(model(ctx.settings) === 0), last: {}, returned: [], request: '', history: [] }),
  view: (w, ctx) => {
    const single = model(ctx.settings) === 0;
    const shown = single ? w.items.filter((it) => /^(CUSTOMER#(42|7)|ORDER#100[1-3])$/.test(String(it.PK))).slice(0, 14) : w.items.filter((it) => [42, 7].includes(Number(it.customer_id ?? it.id)) && it.table !== 'order_items').slice(0, 14);
    const cols = single ? ['PK', 'SK', 'status / name', 'total', 'GSI1PK', 'GSI1SK'] : ['table', 'key', 'customer_id', 'date', 'status / name', 'total'];
    const rows = shown.map((it) => (single ? [it.PK, it.SK, it.status ?? it.name ?? it.product, it.total ?? it.price ?? '', it.GSI1PK ?? '', it.GSI1SK ?? ''] : [it.table, it.order_id ?? it.id, it.customer_id ?? '', it.date ?? '', it.status ?? it.name, it.total ?? '']));
    const counts: Record<string, number> = { p1: 0, p2: 0, p3: 0 };
    for (const it of w.items) counts[partOf(pkOf(it))]++;
    return {
      panels: [
        table(single ? '🗂 Items (base table, a few customers)' : '🗂 Items (customers and orders tables)', cols, rows, undefined, `${w.items.length.toLocaleString()} items in total.`, true),
        stats('📊 Last request', Object.keys(w.last).length ? w.last : { 'run an access pattern': '—' }),
        code('📤 Request', w.request || '(run an access pattern)'),
        list('📥 Returned items', w.returned.slice(0, 6).map((it) => ({ text: Object.entries(it).map(([k, v]) => `${k}=${v}`).join('  ') }))),
        list('🕘 History', w.history),
      ],
      nodes: Object.fromEntries(PARTS.map((p) => [p, { badge: `${counts[p].toLocaleString()} items`, tone: 'db' }])),
    };
  },
  actions: [
    {
      id: 'profile',
      label: 'Customer page: profile + 3 newest orders',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        if (model(ctx.settings) === 0) {
          const read = w.items.filter((it) => it.PK === 'CUSTOMER#42').sort((a, b) => String(b.SK).localeCompare(String(a.SK))).slice(0, 4);
          t.send('app', 'router', 'Query PK = CUSTOMER#42, newest first, Limit 4', { tone: 'req' });
          record(t, w, 'customer page', 'Query', { TableName: 'shop', KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': 'CUSTOMER#42' }, ScanIndexForward: false, Limit: 4 }, read, read, [partOf('CUSTOMER#42')], 'One partition, one sorted read. Sort keys sort as text: PROFILE comes after ORDER#…, so reading backwards returns the profile first, then the newest orders.', true);
          return;
        }
        const prof = w.items.filter((it) => it.table === 'customers' && it.id === 42);
        t.send('app', 'router', 'GetItem customers id = 42', { tone: 'req' });
        record(t, w, 'customer profile', 'GetItem', { TableName: 'customers', Key: { id: 42 } }, prof, prof, [partOf(pkOf(prof[0]))], 'The profile is a cheap key lookup.', true);
        const all = w.items.filter((it) => it.table === 'orders');
        const mine = all.filter((it) => it.customer_id === 42).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3);
        t.send('app', 'router', 'Scan orders, FilterExpression customer_id = 42', { tone: 'warn' });
        record(t, w, 'customer orders', 'Scan', { TableName: 'orders', FilterExpression: 'customer_id = :c', ExpressionAttributeValues: { ':c': 42 } }, all, mine, all.map(pkOf).map(partOf), 'The orders table is keyed by order_id, so there is no way to ask for "orders of customer 42". A Scan reads all 2,000 orders on every partition, then throws away the rest; the app sorts and cuts to 3 itself.', false);
      },
    },
    {
      id: 'items',
      label: 'Order details: all lines of order 1003',
      run: (t, w, _i, ctx) => {
        const single = model(ctx.settings) === 0;
        const read = single ? w.items.filter((it) => it.PK === 'ORDER#1003') : w.items.filter((it) => it.table === 'order_items' && it.order_id === 1003);
        t.send('app', 'router', single ? 'Query PK = ORDER#1003' : 'Query order_items order_id = 1003', { tone: 'req' });
        record(t, w, 'order lines', 'Query', single ? { TableName: 'shop', KeyConditionExpression: 'PK = :pk AND begins_with(SK, :i)', ExpressionAttributeValues: { ':pk': 'ORDER#1003', ':i': 'ITEM#' } } : { TableName: 'order_items', KeyConditionExpression: 'order_id = :o', ExpressionAttributeValues: { ':o': 1003 } }, read, read, [partOf(single ? 'ORDER#1003' : pkOf(read[0]))], 'Items that are read together share a partition key (an item collection), so one Query returns them all. Both models handle this pattern well.', true);
      },
    },
    {
      id: 'status',
      label: 'Operations: 5 newest SHIPPED orders',
      run: (t, w, _i, ctx) => {
        if (model(ctx.settings) === 0) {
          const read = w.items.filter((it) => it.GSI1PK === 'STATUS#SHIPPED').sort((a, b) => String(b.GSI1SK).localeCompare(String(a.GSI1SK))).slice(0, 5);
          t.send('app', 'router', 'Query GSI1 PK = STATUS#SHIPPED, newest first, Limit 5', { tone: 'req' });
          record(t, w, 'shipped orders', 'Query', { TableName: 'shop', IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :s', ExpressionAttributeValues: { ':s': 'STATUS#SHIPPED' }, ScanIndexForward: false, Limit: 5 }, read, read, [partOf('STATUS#SHIPPED')], 'The base table cannot find orders by status, so the order items carry GSI1PK = STATUS#… and GSI1SK = date. DynamoDB keeps that index up to date on every write. A status with millions of orders would make GSI1PK a hot key; then add a suffix such as STATUS#SHIPPED#3.', true);
          return;
        }
        const all = w.items.filter((it) => it.table === 'orders');
        const out = all.filter((it) => it.status === 'SHIPPED').sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
        t.send('app', 'router', 'Scan orders, FilterExpression status = SHIPPED', { tone: 'warn' });
        record(t, w, 'shipped orders', 'Scan', { TableName: 'orders', FilterExpression: '#s = :s', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':s': 'SHIPPED' } }, all, out, all.map(pkOf).map(partOf), 'Without a key or index for status, the only option is a Scan of every order. It gets slower and more expensive as the table grows.', false);
      },
    },
    {
      id: 'range',
      label: 'Orders of customer 42 in April',
      run: (t, w, _i, ctx) => {
        if (model(ctx.settings) === 0) {
          const read = w.items.filter((it) => it.PK === 'CUSTOMER#42' && String(it.SK) >= 'ORDER#2025-04-01' && String(it.SK) <= 'ORDER#2025-04-30~');
          t.send('app', 'router', 'Query PK = CUSTOMER#42 AND SK BETWEEN ORDER#2025-04-01 AND ORDER#2025-04-30~', { tone: 'req' });
          record(t, w, 'orders in April', 'Query', { TableName: 'shop', KeyConditionExpression: 'PK = :pk AND SK BETWEEN :a AND :b', ExpressionAttributeValues: { ':pk': 'CUSTOMER#42', ':a': 'ORDER#2025-04-01', ':b': 'ORDER#2025-04-30~' } }, read, read, [partOf('CUSTOMER#42')], 'Putting the date at the start of the sort key turns "orders in a date range" into a range read on sorted keys. The order of parts in a sort key decides which queries are possible.', true);
          return;
        }
        const all = w.items.filter((it) => it.table === 'orders');
        const out = all.filter((it) => it.customer_id === 42 && String(it.date).startsWith('2025-04'));
        t.send('app', 'router', 'Scan orders, filter customer and date', { tone: 'warn' });
        record(t, w, 'orders in April', 'Scan', { TableName: 'orders', FilterExpression: 'customer_id = :c AND begins_with(#d, :m)', ExpressionAttributeNames: { '#d': 'date' }, ExpressionAttributeValues: { ':c': 42, ':m': '2025-04' } }, all, out, all.map(pkOf).map(partOf), 'Another full Scan. You could add a GSI on customer_id with date as sort key, which is exactly what the single-table design builds in.', false);
      },
    },
    {
      id: 'hot',
      label: 'Flash sale: 2,400 likes/s on one counter',
      fields: [{ name: 'shards', label: 'counter shards', type: 'select', options: ['1 (one item)', '10 (PRODUCT#9#0 … #9)'] }],
      run: (t, w, i) => {
        const shards = (i.shards ?? '1').startsWith('10') ? 10 : 1;
        const perKey = 2400 / shards;
        const keys = Array.from({ length: shards }, (_, k) => (shards === 1 ? 'PRODUCT#9' : `PRODUCT#9#${k}`));
        const parts = keys.map(partOf);
        const perPart: Record<string, number> = {};
        for (const p of parts) perPart[p] = (perPart[p] ?? 0) + perKey;
        const worst = Math.max(...Object.values(perPart));
        const throttled = Math.max(0, worst - 1000);
        w.request = JSON.stringify({ TableName: 'shop', Key: { PK: keys[0], SK: 'LIKES' }, UpdateExpression: 'ADD likes :one', ExpressionAttributeValues: { ':one': 1 } }, null, 2);
        w.last = { 'access pattern': 'flash sale writes', 'writes per second': '2,400', 'keys': String(shards), 'busiest partition': `${Math.round(worst)} writes/s`, 'limit per partition': '1,000 writes/s', throttled: throttled ? `${Math.round(throttled)} writes/s` : 'none' };
        w.returned = [];
        t.send('app', 'router', `UpdateItem ADD likes 1 × 2,400/s → ${shards} key${shards > 1 ? 's' : ''}`, { tone: 'req' });
        t.many(Object.entries(perPart).map(([p, r]) => ['router', p, `${Math.round(r)} writes/s`, r > 1000 ? 'err' : 'ok']), { title: shards === 1 ? 'One partition takes all writes' : 'Writes spread over partitions', caption: shards === 1 ? 'Every write goes to the same item, so the same partition. One partition accepts about 1,000 write units per second, so about 1,400 writes per second are throttled (ProvisionedThroughputExceededException), however much capacity the table has. Adaptive capacity can move a hot item to its own partition, but one item can never take more than 1,000 writes per second.' : 'With a random suffix 0–9, writes spread over ten keys and several partitions. Reading the total now means summing 10 items (or keeping a separate total updated by a stream).', ms: 50 });
        w.history.unshift({ text: `flash sale, ${shards} key${shards > 1 ? 's' : ''}`, meta: throttled ? `${Math.round(throttled)} writes/s throttled` : 'no throttling', tone: throttled ? 'err' : 'ok' });
        t.reply('router', 'app', throttled ? `throttled ${Math.round(throttled)}/s` : 'all accepted', { tone: throttled ? 'err' : 'ok' });
      },
    },
  ],
  explain: {
    what: 'DynamoDB is fast at any scale because every request names a key, which picks one partition. The price is that you design the keys for your queries up front, instead of normalizing data and writing any query later as in SQL.',
    how: ['List every access pattern with its parameters and sort order (customer page, order lines, orders by status).', 'Choose the partition key so each pattern reads one partition and load spreads evenly.', 'Choose the sort key so items read together are adjacent and in the needed order; prefixes such as ORDER# and dates make ranges.', 'Store different entities in the same table when they are read together (an item collection under one partition key).', 'Add a GSI for patterns that need a different key, by putting extra key attributes on the items.', 'Check each pattern: one Query or GetItem, no Scan, no hot keys.'],
    real: ['Amazon retail and AWS services run on DynamoDB with single-table and multi-table designs', 'Alex DeBrie\'s The DynamoDB Book and Rick Houlihan\'s re:Invent talks made single-table design popular', 'Same ideas apply to Cassandra (partition key + clustering columns) and Bigtable (row key design)'],
    mistakes: ['Copying a normalized SQL schema and then using Scans and FilterExpressions.', 'Low-cardinality partition keys (status, date) that create hot partitions.', 'Expecting FilterExpression to reduce cost: you pay for items read before filtering.', 'Single-table design for a small app with changing queries, where its rigidity costs more than it saves.'],
    terms: { 'Partition key': 'Hashed to choose the partition; every Query must give it.', 'Sort key': 'Orders items within a partition and allows ranges and begins_with.', 'Item collection': 'All items with the same partition key.', GSI: 'Global secondary index: another key layout over the same items, updated asynchronously.', RCU: 'Read capacity unit: one strongly consistent read of up to 4 KB per second (two eventually consistent).', 'Write sharding': 'Adding a suffix to a hot key to spread writes over partitions.' },
    parts: { app: 'Your service calling the DynamoDB API.', router: 'Request router: hashes the partition key to find the partition.', p1: 'A partition: a slice of the key space on its own storage nodes.', p2: 'Another partition.', p3: 'Another partition.' },
    interview: [
      qa('How do you design a DynamoDB table?', 'Start from the access patterns, not the entities: write down every query the application makes, with its filters and sort order. Then pick a partition key that spreads load and that each query can supply, and a sort key that keeps items read together adjacent and in order, often with prefixes such as ORDER#2025-06-03. Add GSIs for patterns that need another key. Every pattern should be a GetItem or a Query on one partition, never a Scan.', ['Access patterns first', 'PK spreads load, SK orders', 'GSI for other patterns']),
      qa('What is the difference between Query and Scan, and why is Scan a problem?', 'Query reads one partition key, optionally a sort-key range, and returns items in order. Scan reads every item in the table and only then applies the filter, so you pay read units for everything read, latency grows with table size, and it competes with production traffic. Scans are for occasional exports or analytics, not request paths.', ['Query: one partition', 'Scan: whole table, filter after', 'Pay for items read']),
      qa('What is a hot partition and how do you fix it?', 'A partition serves about 3,000 read units and 1,000 write units per second. If one key gets more (a viral product counter, a status key, today\'s date), requests to it are throttled even when the table has spare capacity. Fix it with a higher-cardinality key, write sharding (add a random or calculated suffix and sum on read), caching reads with DAX, or moving the counter aggregation to a stream.', ['1,000 WCU / 3,000 RCU per partition', 'Write sharding', 'Cache or aggregate'], 'deep'),
      qa('What is a GSI and what should you watch out for?', 'A global secondary index stores the items again under a different partition and sort key, so you can query by another attribute. DynamoDB updates it asynchronously, so reads from a GSI are eventually consistent. Each GSI costs extra writes and storage, and if the GSI is throttled it can throttle writes to the base table, so its key needs the same care against hot partitions.', ['Another key layout', 'Eventually consistent', 'Extra write cost, can throttle']),
      qa('Single-table or one table per entity in DynamoDB?', 'Single-table design stores related entities under shared keys so one Query fetches them together, which minimizes requests and suits high-scale, well-known access patterns. It is harder to read, to change when access patterns change, and to export for analytics. Separate tables are simpler and fine when entities are not fetched together or the app is small. Either way, keys come from access patterns.', ['Single: fewer requests, rigid', 'Multi: simpler, more requests'], 'deep'),
    ],
  },
});

export const databaseLabs2 = [isolationLevels, queryPlans, dynamoModeling, cdc];
