import { code, list, stats } from '../engine/panels';
import { SqlDb, timed } from '../engine/sim/sql';
import { fmtMs, num } from '../engine/sim/util';
import type { Tracer } from '../engine/tracer';
import { defineLab, type ListItem } from '../engine/types';
import { edges, LAN, n } from './common';

/* ------------------------------------------------------------------ */
/* Indexes                                                             */
/* ------------------------------------------------------------------ */

const ROWS = 40000;
const CITIES = ['Pune', 'Delhi', 'Austin', 'Lagos', 'Berlin', 'Osaka', 'Lima', 'Perth'];

interface IdxWorld {
  db: SqlDb;
  history: ListItem[];
  last: Record<string, string>;
}

function runQuery(t: Tracer, w: IdxWorld, sql: string, params: (string | number)[], label: string) {
  const plan = w.db.plan(sql, params);
  const { result, ms } = timed(() => {
    let r = w.db.peek(sql, params);
    for (let k = 0; k < 4; k++) r = w.db.peek(sql, params);
    return r;
  });
  w.db.queries++;
  const per = ms / 5;
  const scan = /\bSCAN\b/.test(plan) && !/COVERING INDEX|USING INDEX/.test(plan);
  const examined = scan ? ROWS : Math.ceil(Math.log2(ROWS)) + result.length;
  t.send('api', 'db', label, { tone: 'db', ms: LAN, detail: `${sql}\n-- params ${JSON.stringify(params)}` });
  t.work('db', scan ? `full table scan: reading ${ROWS.toLocaleString()} rows` : 'B-tree index lookup', {
    tone: scan ? 'warn' : 'ok',
    ms: Math.max(0.01, per),
    detail: `EXPLAIN QUERY PLAN\n${plan}\n\nmeasured: ${fmtMs(per)} (real SQLite, average of 5 runs)`,
    caption: scan
      ? `No usable index, so SQLite checks every one of the ${ROWS.toLocaleString()} rows ("SCAN users"). Cost grows with table size.`
      : `SQLite walks the index B-tree: about log₂(${ROWS.toLocaleString()}) ≈ ${Math.ceil(Math.log2(ROWS))} steps, then reads only the matching rows ("SEARCH … USING INDEX").`,
  });
  w.last = { plan: plan.replace(/\n/g, ' | '), 'query time': fmtMs(per), 'rows examined (≈)': examined.toLocaleString(), 'rows returned': String(result.length) };
  w.history.unshift({ key: `${w.history.length}`, text: `${label} → ${plan.split('\n')[0]}`, meta: fmtMs(per), tone: scan ? 'warn' : 'ok' });
  t.reply('db', 'api', `${result.length} row(s) in ${fmtMs(per)}`, { tone: 'db', ms: LAN, detail: result.slice(0, 3) });
}

export const sqlIndexes = defineLab({
  id: 'sql-indexes',
  title: 'Database indexes: scan vs B-tree lookup',
  category: 'Databases',
  topics: ['Database Indexes', 'Profiling Performance', 'Relational databases', 'SQLite'],
  summary: `A real SQLite table with ${ROWS.toLocaleString()} users. Search by email without an index (full scan), create one, and search again. The plan and timings come from SQLite itself.`,
  learn: [
    'Without an index the database must read every row to find matches (a full table scan).',
    'An index is a sorted B-tree of (column value → row id). Lookups take O(log n) steps instead of O(n).',
    'Composite indexes (city, age) help queries that filter on the leftmost columns. A "covering" index contains every column the query needs, so the table is not read at all.',
    'Indexes are not free: they use disk and slow down every INSERT/UPDATE because the tree must be updated too.',
    'Use EXPLAIN (EXPLAIN ANALYZE in PostgreSQL) to see whether a query uses an index.',
  ],
  tryThis: ['Find by email: SCAN. Create the email index (note how long building it takes), then find again: SEARCH.', 'Count by city and age before and after the composite index.'],
  nodes: [n('api', 'API server', 'server', 0, 50), n('db', 'Database', 'db', 70, 50, `SQLite · ${ROWS.toLocaleString()} rows`)],
  edges: edges('api-db'),
  init: (): IdxWorld => {
    const db = new SqlDb('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, city TEXT NOT NULL, age INT NOT NULL);');
    db.exec('BEGIN');
    const st = db.db.prepare('INSERT INTO users (email, city, age) VALUES (?, ?, ?)');
    for (let k = 1; k <= ROWS; k++) st.run([`user${(k * 7919) % ROWS}@mail.com`, CITIES[k % CITIES.length], 18 + ((k * 31) % 60)]);
    st.free();
    db.exec('COMMIT');
    return { db, history: [], last: {} };
  },
  view: (w) => {
    const idx = w.db.peek("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL");
    return {
      panels: [
        stats('🔍 Last query', Object.keys(w.last).length ? w.last : { 'run a query': '—' }),
        code('🌳 Indexes on users', idx.length ? idx.map((r) => String(r.sql)).join(';\n') + ';' : '(only the primary key on id)'),
        list('🕘 Query history', w.history.slice(0, 12)),
        w.db.panel('users', { title: '🗄️ users (first 5 rows)', sql: 'SELECT * FROM users LIMIT 5' }),
      ],
      nodes: { db: { badge: idx.length ? `${idx.length} index(es)` : 'no secondary index', tone: idx.length ? 'ok' : 'warn' } },
    };
  },
  actions: [
    {
      id: 'email',
      label: 'Find user by email',
      kind: 'primary',
      fields: [{ name: 'email', label: 'email', default: 'user31337@mail.com' }],
      run: (t, w, i) => runQuery(t, w, 'SELECT * FROM users WHERE email = ?', [i.email], 'SELECT * WHERE email = ?'),
    },
    {
      id: 'mkidx',
      label: 'CREATE INDEX on email',
      run: (t, w) => {
        const exists = w.db.peek("SELECT 1 FROM sqlite_master WHERE name = 'idx_users_email'").length;
        if (exists) {
          t.note('The index already exists.');
          return;
        }
        const { ms } = timed(() => w.db.run('CREATE INDEX idx_users_email ON users(email)'));
        t.call('api', 'db', 'CREATE INDEX idx_users_email ON users(email)', 'OK', {
          tone: 'db',
          ms,
          caption: `SQLite reads every row once and builds a sorted B-tree. That took ${fmtMs(ms)}. On big production tables, use CREATE INDEX CONCURRENTLY (PostgreSQL) so writes are not blocked.`,
        });
      },
    },
    {
      id: 'dropidx',
      label: 'DROP the email index',
      kind: 'ghost',
      run: (t, w) => {
        w.db.run('DROP INDEX IF EXISTS idx_users_email');
        t.call('api', 'db', 'DROP INDEX idx_users_email', 'OK', { tone: 'db', ms: 1 });
      },
    },
    {
      id: 'city',
      label: 'Count users by city and age',
      fields: [
        { name: 'city', label: 'city', type: 'select', options: CITIES },
        { name: 'age', label: 'age >', type: 'number', default: '60' },
      ],
      run: (t, w, i) => runQuery(t, w, 'SELECT COUNT(*) AS n FROM users WHERE city = ? AND age > ?', [i.city, num(i.age, 60)], 'COUNT(*) WHERE city = ? AND age > ?'),
    },
    {
      id: 'mkcomp',
      label: 'CREATE INDEX on (city, age)',
      kind: 'ghost',
      run: (t, w) => {
        const { ms } = timed(() => w.db.run('CREATE INDEX IF NOT EXISTS idx_users_city_age ON users(city, age)'));
        t.call('api', 'db', 'CREATE INDEX idx_users_city_age ON users(city, age)', 'OK', { tone: 'db', ms, caption: 'A composite index sorted by city, then age. The count query can be answered from the index alone (covering index).' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Transactions & ACID                                                 */
/* ------------------------------------------------------------------ */

interface TxWorld {
  db: SqlDb;
  log: ListItem[];
}

function sqlStep(t: Tracer, w: TxWorld, sql: string, params: (string | number)[] = [], caption?: string): boolean {
  try {
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) w.db.exec(sql);
    else w.db.run(sql, params);
    w.log.unshift({ key: `${w.log.length}`, text: sql + (params.length ? `  -- ${JSON.stringify(params)}` : ''), tone: 'db' });
    t.call('api', 'db', sql.length > 44 ? sql.slice(0, 43) + '…' : sql, 'OK', { tone: 'db', ms: 5, detail: `${sql}\n-- params ${JSON.stringify(params)}`, caption });
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    w.log.unshift({ key: `${w.log.length}`, text: `${sql}  ✖ ${msg}`, tone: 'err' });
    t.call('api', 'db', sql.slice(0, 43), `ERROR: ${msg}`, { tone: 'db', backTone: 'err', ms: 5, detail: `${sql}\n\nSQLite error: ${msg}` });
    return false;
  }
}

export const transactions = defineLab({
  id: 'transactions',
  title: 'Transactions & ACID: the bank transfer',
  category: 'Databases',
  topics: ['Transactions', 'ACID', 'Relational databases'],
  summary: 'Move money from Alice to Bob in two UPDATEs. Crash the server between them. Without a transaction the money disappears; with BEGIN … COMMIT the real SQLite engine rolls the half-done work back.',
  learn: [
    'Atomicity: all statements in a transaction succeed together or none of them happen.',
    'Consistency: constraints (here CHECK balance >= 0) are enforced; a violating transaction is rejected.',
    'Isolation: other sessions do not see half-finished work. Durability: once COMMIT returns, the change survives a crash.',
    'The invariant to watch: total money in the bank must stay ₹1,500.',
  ],
  tryThis: [
    'Transfer ₹200 with "no transaction" and "crash after debit": total drops to ₹1,300.',
    'Reset, switch to "inside a transaction" and repeat: ROLLBACK, total stays ₹1,500.',
    'Transfer ₹5,000: the CHECK constraint fails and the transaction is rolled back.',
  ],
  nodes: [n('api', 'Bank API', 'server', 0, 50, 'transfer handler'), n('db', 'Database', 'db', 70, 50, 'SQLite')],
  edges: edges('api-db'),
  settings: [
    { name: 'mode', label: 'Run the two UPDATEs', type: 'select', options: ['inside a transaction (BEGIN … COMMIT)', 'without a transaction (autocommit)'] },
    { name: 'crash', label: 'Failure', type: 'select', options: ['server crashes after the debit', 'no crash'] },
  ],
  init: (): TxWorld => ({
    db: new SqlDb(`CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INT NOT NULL CHECK (balance >= 0));
      INSERT INTO accounts (owner, balance) VALUES ('Alice', 1000), ('Bob', 500);`),
    log: [],
  }),
  view: (w) => {
    const total = Number(w.db.peek('SELECT SUM(balance) AS s FROM accounts')[0]?.s ?? 0);
    return {
      panels: [
        w.db.panel('accounts', { title: '🗄️ accounts' }),
        stats('🏦 Invariant', { 'total money': `₹${total}`, expected: '₹1500', status: total === 1500 ? 'consistent ✔' : 'MONEY LOST ✖' }, { status: total === 1500 ? 'ok' : 'err', 'total money': total === 1500 ? 'ok' : 'err' }),
        list('📜 SQL executed', w.log.slice(0, 14)),
      ],
    };
  },
  actions: [
    {
      id: 'transfer',
      label: 'Transfer money',
      kind: 'primary',
      fields: [
        { name: 'from', label: 'From', type: 'select', options: ['Alice', 'Bob'] },
        { name: 'to', label: 'To', type: 'select', options: ['Bob', 'Alice'] },
        { name: 'amount', label: 'Amount', type: 'number', default: '200' },
      ],
      run: (t, w, i) => {
        const amt = num(i.amount, 200);
        const tx = i.mode.startsWith('inside');
        const crash = i.crash.startsWith('server');
        if (tx && !sqlStep(t, w, 'BEGIN', [], 'Start a transaction. Changes stay private until COMMIT.')) return;
        const okDebit = sqlStep(t, w, 'UPDATE accounts SET balance = balance - ? WHERE owner = ?', [amt, i.from], `Debit ${i.from} ₹${amt}.`);
        if (!okDebit) {
          if (tx) sqlStep(t, w, 'ROLLBACK', [], 'The CHECK constraint failed (balance would go negative), so the whole transaction is rolled back.');
          t.note(`Transfer rejected: ${i.from} does not have ₹${amt}. No money moved.`, { tone: 'warn', title: 'Rejected (consistency)' });
          return;
        }
        if (crash) {
          t.work('api', '💥 process crashed', { tone: 'err', ms: 0, caption: 'The server dies (out of memory, deploy, power cut) after the debit and before the credit.' });
          if (tx) {
            w.db.exec('ROLLBACK');
            w.log.unshift({ key: `${w.log.length}`, text: 'ROLLBACK (automatic: connection lost mid-transaction)', tone: 'ok' });
            t.work('db', 'connection lost → ROLLBACK', {
              tone: 'ok',
              caption: 'The database sees the connection drop with an open transaction and undoes the debit. Atomicity: all or nothing. Total money is unchanged.',
            });
          } else {
            t.note(`The debit was already committed on its own. ₹${amt} left ${i.from} and never reached ${i.to}. Check the invariant panel.`, { tone: 'err', title: 'Money vanished' });
          }
          return;
        }
        sqlStep(t, w, 'UPDATE accounts SET balance = balance + ? WHERE owner = ?', [amt, i.to], `Credit ${i.to} ₹${amt}.`);
        if (tx) sqlStep(t, w, 'COMMIT', [], 'COMMIT makes both updates visible and durable at the same moment.');
        t.note('Transfer complete. Total money is unchanged.', { tone: 'ok', title: 'Done' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Race conditions                                                     */
/* ------------------------------------------------------------------ */

const RACE = ['naive: read → check → write', 'atomic UPDATE … WHERE balance >= 80', 'row lock: SELECT … FOR UPDATE'];

interface RaceWorld {
  db: SqlDb;
  paid: number;
  start: number;
}

export const raceConditions = defineLab({
  id: 'race-conditions',
  title: 'Race conditions: two withdrawals at once',
  category: 'Databases',
  topics: ['Transactions', 'Failure modes', 'ACID'],
  summary: 'Two devices withdraw ₹80 from a ₹100 account at the same moment. The naive code lets both through (lost update). An atomic conditional UPDATE or a row lock lets only one win.',
  learn: [
    'A lost update happens when two requests read the same old value, both decide based on it, and the second write overwrites the first.',
    'Fix 1: let the database do the check and the write in one atomic statement: UPDATE … SET balance = balance - 80 WHERE balance >= 80. Check rows affected.',
    'Fix 2: lock the row (SELECT … FOR UPDATE in PostgreSQL/MySQL). The second request waits until the first commits, then sees the new balance.',
    'Fix 3 (not shown): optimistic locking with a version column: UPDATE … WHERE version = 7; retry if 0 rows changed.',
  ],
  tryThis: ['Run with the naive strategy: ₹160 dispensed from ₹100.', 'Reset the balance and try the other two strategies.'],
  nodes: [
    n('phone', 'Request A', 'mobile', 0, 12, 'phone app'),
    n('laptop', 'Request B', 'client', 0, 88, 'laptop'),
    n('s1', 'Server 1', 'server', 42, 12),
    n('s2', 'Server 2', 'server', 42, 88),
    n('db', 'Database', 'db', 92, 50, 'account #1'),
  ],
  edges: edges('phone-s1', 'laptop-s2', 's1-db', 's2-db'),
  settings: [{ name: 'strategy', label: 'Withdraw logic', type: 'select', options: RACE }],
  init: (): RaceWorld => ({ db: new SqlDb('CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT NOT NULL); INSERT INTO accounts VALUES (1, 100);'), paid: 0, start: 100 }),
  view: (w) => {
    const bal = Number(w.db.peek('SELECT balance FROM accounts WHERE id = 1')[0]?.balance ?? 0);
    const created = w.paid - (w.start - bal);
    return {
      panels: [
        w.db.panel('accounts', { title: '🗄️ accounts' }),
        stats('💸 Outcome', { 'cash dispensed': `₹${w.paid}`, balance: `₹${bal}`, 'money created from nothing': `₹${created}` }, { 'money created from nothing': created ? 'err' : 'ok' }),
      ],
      nodes: { db: { badge: `balance ₹${bal}`, tone: 'db' } },
    };
  },
  actions: [
    {
      id: 'race',
      label: 'Withdraw ₹80 from both devices at once',
      kind: 'primary',
      run: (t, w, i) => {
        const bal = () => Number(w.db.get('SELECT balance FROM accounts WHERE id = 1')?.balance ?? 0);
        t.many(
          [
            ['phone', 's1', 'POST /withdraw 80'],
            ['laptop', 's2', 'POST /withdraw 80'],
          ],
          { ms: 20, caption: 'Both requests arrive within the same millisecond on two different servers.' },
        );
        if (i.strategy === RACE[0]) {
          const b = bal();
          t.many(
            [
              ['s1', 'db', 'SELECT balance', 'db', `₹${b}`],
              ['s2', 'db', 'SELECT balance', 'db', `₹${b}`],
            ],
            { ms: 5, tone: 'db', caption: `Both servers read the balance before either has written. Both see ₹${b}.` },
          );
          t.work(['s1', 's2'], `₹${b} ≥ ₹80 ✔ → new balance ₹${b - 80}`, { tone: 'warn', caption: 'Each server checks the stale value it read and computes the new balance in application code.' });
          w.db.run('UPDATE accounts SET balance = ? WHERE id = 1', [b - 80]);
          w.db.run('UPDATE accounts SET balance = ? WHERE id = 1', [b - 80]);
          t.many(
            [
              ['s1', 'db', `UPDATE SET balance = ${b - 80}`, 'db', 'OK'],
              ['s2', 'db', `UPDATE SET balance = ${b - 80}`, 'db', 'OK'],
            ],
            { ms: 5, tone: 'db', caption: 'The second write overwrites the first with the same value. One withdrawal is "lost" from the balance.' },
          );
          w.paid += b >= 80 ? 160 : 0;
          t.many(
            [
              ['s1', 'phone', '200 cash ₹80'],
              ['s2', 'laptop', '200 cash ₹80'],
            ],
            { ms: 20, tone: 'err', caption: '₹160 dispensed from a ₹100 account. This is the classic lost-update race.' },
          );
          return;
        }
        if (i.strategy === RACE[1]) {
          const sql = 'UPDATE accounts SET balance = balance - 80 WHERE id = 1 AND balance >= 80';
          const r1 = w.db.run(sql);
          const r2 = w.db.run(sql);
          t.many(
            [
              ['s1', 'db', 'UPDATE … WHERE balance >= 80', 'db', `${r1.changes} row`],
              ['s2', 'db', 'UPDATE … WHERE balance >= 80', 'db', `${r2.changes} rows`],
            ],
            { ms: 5, tone: 'db', detail: sql, caption: 'The check and the write happen inside one statement. The database runs them one after another, so the second sees the new balance and matches 0 rows.' },
          );
          w.paid += (r1.changes + r2.changes) * 80;
          t.many(
            [
              ['s1', 'phone', r1.changes ? '200 cash ₹80' : '409 insufficient funds'],
              ['s2', 'laptop', r2.changes ? '200 cash ₹80' : '409 insufficient funds'],
            ],
            { ms: 20, caption: 'Exactly one withdrawal succeeds.' },
          );
          return;
        }
        const b = bal();
        t.call('s1', 'db', 'BEGIN; SELECT … FOR UPDATE', `₹${b} 🔒 locked`, { tone: 'db', ms: 5, caption: 'Server 1 locks the row while reading it.' });
        t.send('s2', 'db', 'BEGIN; SELECT … FOR UPDATE', { tone: 'db', ms: 2 });
        t.work('db', 'Server 2 waits for the lock ⏳', { tone: 'warn', ms: 10, caption: 'Server 2 asks for the same row and must wait until Server 1 commits or rolls back.' });
        const ok1 = b >= 80;
        if (ok1) w.db.run('UPDATE accounts SET balance = balance - 80 WHERE id = 1');
        t.call('s1', 'db', ok1 ? `UPDATE SET balance = ${b - 80}; COMMIT` : 'ROLLBACK', 'OK 🔓', { tone: 'db', ms: 5 });
        const b2 = bal();
        t.reply('db', 's2', `lock granted: ₹${b2}`, { tone: 'db', ms: 2, caption: 'The lock is released. Server 2 now reads the committed balance.' });
        const ok2 = b2 >= 80;
        if (ok2) w.db.run('UPDATE accounts SET balance = balance - 80 WHERE id = 1');
        t.work('s2', ok2 ? `₹${b2} ≥ 80 ✔` : `₹${b2} < ₹80 ✖ → ROLLBACK`, { tone: ok2 ? 'ok' : 'warn' });
        w.paid += (Number(ok1) + Number(ok2)) * 80;
        t.many(
          [
            ['s1', 'phone', ok1 ? '200 cash ₹80' : '409 insufficient funds'],
            ['s2', 'laptop', ok2 ? '200 cash ₹80' : '409 insufficient funds'],
          ],
          { ms: 20 },
        );
      },
    },
    {
      id: 'reset',
      label: 'Reset balance to ₹100',
      kind: 'ghost',
      run: (t, w) => {
        w.db.run('UPDATE accounts SET balance = 100 WHERE id = 1');
        w.paid = 0;
        w.start = 100;
        t.call('s1', 'db', 'UPDATE accounts SET balance = 100', 'OK', { tone: 'db' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* N+1 queries                                                         */
/* ------------------------------------------------------------------ */

const LOADING = ['lazy loading (N+1 queries)', 'eager loading (JOIN)', 'batched (WHERE id IN …)'];

interface N1World {
  db: SqlDb;
  log: ListItem[];
  last: Record<string, string | number>;
}

export const nPlusOne = defineLab({
  id: 'n-plus-one',
  title: 'The N+1 query problem (ORMs)',
  category: 'Databases',
  topics: ['N+1 Problem', 'ORMs', 'Profiling Performance'],
  summary: 'List posts with their author names. A lazy ORM runs 1 query for the posts plus 1 per post for its author. Eager loading needs 1 query; batching needs 2. Real SQLite, real query log.',
  learn: [
    'ORMs load relations lazily by default: post.author triggers a SELECT the first time you touch it, inside your loop.',
    'Each query costs a network round trip plus parsing. 1 + N small queries are much slower than 1 or 2 bigger ones.',
    'Fixes: eager loading (JOIN, include/prefetch_related/with) or batching (WHERE id IN (…), the DataLoader pattern in GraphQL).',
    'Spot it in logs: the same query shape repeated with different ids.',
  ],
  tryThis: ['Run with lazy loading and 10 posts, then 50 posts.', 'Switch to JOIN and batched and compare the query count.'],
  nodes: [n('api', 'API + ORM', 'server', 0, 50, 'Post.findAll()'), n('db', 'Database', 'db', 80, 50, '~2 ms per round trip')],
  edges: edges('api-db'),
  settings: [{ name: 'loading', label: 'Loading strategy', type: 'select', options: LOADING }],
  init: (): N1World => {
    const db = new SqlDb('CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT, author_id INT REFERENCES authors(id));');
    ['Asha', 'Ben', 'Chen', 'Dara', 'Eve', 'Femi', 'Gus', 'Hana'].forEach((a) => db.run('INSERT INTO authors (name) VALUES (?)', [a]));
    for (let k = 1; k <= 50; k++) db.run('INSERT INTO posts (title, author_id) VALUES (?, ?)', [`Post ${k}`, 1 + ((k * 3) % 8)]);
    return { db, log: [], last: {} };
  },
  view: (w) => ({
    panels: [
      stats('📊 Last request', Object.keys(w.last).length ? w.last : { 'run it': '—' }, { queries: Number(w.last.queries) > 2 ? 'err' : 'ok' }),
      list('📜 Query log (most recent first)', w.log.slice(0, 60)),
      w.db.panel('posts', { title: '🗄️ posts', limit: 6 }),
      w.db.panel('authors', { title: '🗄️ authors' }),
    ],
  }),
  actions: [
    {
      id: 'load',
      label: 'GET /posts (with author names)',
      kind: 'primary',
      fields: [{ name: 'limit', label: 'Posts on the page', type: 'select', options: ['10', '50'] }],
      run: (t, w, i) => {
        const limit = num(i.limit, 10);
        w.log = [];
        let q = 0;
        const logq = (sql: string) => {
          q++;
          w.log.unshift({ key: `q${q}`, text: `${q}. ${sql}`, tone: q > 2 ? 'warn' : 'db' });
        };
        const RT = 2;
        if (i.loading === LOADING[1]) {
          const sql = `SELECT p.id, p.title, a.name FROM posts p JOIN authors a ON a.id = p.author_id LIMIT ${limit}`;
          const rows = w.db.all(sql);
          logq(sql);
          t.call('api', 'db', 'SELECT … posts JOIN authors', `${rows.length} rows`, { tone: 'db', ms: RT + 1, detail: sql, caption: 'One query returns posts and author names together.' });
        } else {
          const posts = w.db.all(`SELECT id, title, author_id FROM posts LIMIT ${limit}`);
          logq(`SELECT id, title, author_id FROM posts LIMIT ${limit}`);
          t.call('api', 'db', 'SELECT … FROM posts', `${posts.length} rows`, { tone: 'db', ms: RT, caption: 'Query 1: the posts. Author names are not loaded yet.' });
          if (i.loading === LOADING[0]) {
            posts.forEach((p, k) => {
              const sql = `SELECT name FROM authors WHERE id = ${p.author_id}`;
              w.db.all(sql);
              logq(sql);
              if (k < 6)
                t.call('api', 'db', `SELECT name … id = ${p.author_id}`, '1 row', {
                  tone: 'db',
                  backTone: 'warn',
                  ms: RT,
                  caption: k === 0 ? 'The template reads post.author.name, so the ORM fires a query for this post’s author…' : `…and again for post ${k + 1}. Same query shape, different id.`,
                });
            });
            if (posts.length > 6)
              t.call('api', 'db', `…${posts.length - 6} more identical queries`, `${posts.length - 6} × 1 row`, {
                tone: 'warn',
                ms: RT * (posts.length - 6),
                caption: `The loop continues one round trip at a time: ${posts.length - 6} more queries (grouped into one step here so you do not have to watch them all).`,
              });
          } else {
            const ids = [...new Set(posts.map((p) => Number(p.author_id)))];
            const sql = `SELECT id, name FROM authors WHERE id IN (${ids.join(', ')})`;
            w.db.all(sql);
            logq(sql);
            t.call('api', 'db', 'SELECT … WHERE id IN (…)', `${ids.length} rows`, { tone: 'db', ms: RT, detail: sql, caption: 'Query 2: all needed authors at once. The ORM matches them to posts in memory.' });
          }
        }
        w.last = { strategy: i.loading.split(' (')[0], posts: limit, queries: q, 'DB time (≈2 ms per query)': fmtMs(q * RT) };
        t.note(`${q} quer${q === 1 ? 'y' : 'ies'} for ${limit} posts.`, { tone: q > 2 ? 'warn' : 'ok', title: `${q} queries` });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Normalization                                                       */
/* ------------------------------------------------------------------ */

const SCHEMAS = ['denormalized: customer copied into every order', 'normalized: customers table + customer_id'];

interface NormWorld {
  db: SqlDb;
  norm: boolean;
}

export const normalization = defineLab({
  id: 'normalization',
  title: 'Normalization & update anomalies',
  category: 'Databases',
  topics: ['Normalization', 'Relational databases'],
  summary: 'Store the customer’s email inside every order row, then change it in one place: now the database disagrees with itself. Normalized tables keep each fact once and JOIN when reading.',
  learn: [
    'Normalization (1NF, 2NF, 3NF) means each fact lives in exactly one place, referenced by keys.',
    'Update anomaly: duplicated data must be updated everywhere; missing one copy leaves contradictions.',
    'Denormalizing (copying data) can speed up reads and is common in analytics and NoSQL, but you take responsibility for keeping copies in sync.',
  ],
  tryThis: ['Denormalized: change Asha’s email, then count distinct emails for Asha.', 'Switch to normalized (resets) and do the same.'],
  nodes: [n('api', 'App', 'server', 0, 50), n('db', 'Database', 'db', 75, 50, 'SQLite')],
  edges: edges('api-db'),
  settings: [{ name: 'schema', label: 'Schema', type: 'select', options: SCHEMAS, reset: true }],
  init: (ctx): NormWorld => {
    const norm = ctx.settings.schema === SCHEMAS[1];
    const db = norm
      ? new SqlDb(`CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, email TEXT, city TEXT);
          CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT, customer_id INT REFERENCES customers(id));
          INSERT INTO customers VALUES (1,'Asha','asha@old.com','Pune'), (2,'Ben','ben@mail.com','Lagos');
          INSERT INTO orders (item, customer_id) VALUES ('Keyboard',1), ('Monitor',1), ('Mouse',2), ('Desk',1);`)
      : new SqlDb(`CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT, customer_name TEXT, customer_email TEXT, customer_city TEXT);
          INSERT INTO orders (item, customer_name, customer_email, customer_city) VALUES
          ('Keyboard','Asha','asha@old.com','Pune'), ('Monitor','Asha','asha@old.com','Pune'), ('Mouse','Ben','ben@mail.com','Lagos'), ('Desk','Asha','asha@old.com','Pune');`);
    return { db, norm };
  },
  view: (w) => {
    const emails = w.norm
      ? w.db.peek("SELECT DISTINCT email FROM customers WHERE name = 'Asha'")
      : w.db.peek("SELECT DISTINCT customer_email AS email FROM orders WHERE customer_name = 'Asha'");
    return {
      panels: [
        ...(w.norm ? [w.db.panel('customers', { title: '🗄️ customers' })] : []),
        w.db.panel('orders', { title: '🗄️ orders' }),
        stats('🔎 How many emails does Asha have?', { 'distinct emails': emails.length, values: emails.map((e) => String(e.email)).join(', ') }, { 'distinct emails': emails.length > 1 ? 'err' : 'ok' }),
      ],
    };
  },
  actions: [
    {
      id: 'change',
      label: 'Asha changes her email (app updates the latest order)',
      kind: 'primary',
      fields: [{ name: 'email', label: 'New email', default: 'asha@new.com' }],
      run: (t, w, i) => {
        if (w.norm) {
          const r = w.db.run("UPDATE customers SET email = ? WHERE name = 'Asha'", [i.email]);
          t.call('api', 'db', 'UPDATE customers SET email = ? WHERE id = 1', `${r.changes} row`, { tone: 'db', caption: 'One fact, one row. Every order picks up the new email through the customer_id reference.' });
          return;
        }
        const r = w.db.run("UPDATE orders SET customer_email = ? WHERE id = (SELECT MAX(id) FROM orders WHERE customer_name = 'Asha')", [i.email]);
        t.call('api', 'db', 'UPDATE orders SET customer_email = ? WHERE id = 4', `${r.changes} row`, {
          tone: 'db',
          caption: 'The profile screen updated "the customer’s email" on the latest order only. The other two copies still have the old email: an update anomaly.',
        });
        t.note('Asha now has two different emails in the database. Which one should the invoice use?', { tone: 'err', title: 'Database contradicts itself' });
      },
    },
    {
      id: 'fixall',
      label: 'Update every copy (denormalized fix)',
      kind: 'ghost',
      fields: [{ name: 'email', label: 'Email', default: 'asha@new.com' }],
      run: (t, w, i) => {
        if (w.norm) {
          t.note('Normalized: there is only one copy to update.');
          return;
        }
        const r = w.db.run("UPDATE orders SET customer_email = ? WHERE customer_name = 'Asha'", [i.email]);
        t.call('api', 'db', "UPDATE orders SET customer_email = ? WHERE customer_name = 'Asha'", `${r.changes} rows`, { tone: 'db', caption: `Correct, but it rewrites ${r.changes} rows. With millions of orders this is slow and easy to forget.` });
      },
    },
    {
      id: 'read',
      label: 'Load Asha’s orders',
      kind: 'ghost',
      run: (t, w) => {
        const sql = w.norm
          ? "SELECT o.id, o.item, c.name, c.email FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.name = 'Asha'"
          : "SELECT id, item, customer_name, customer_email FROM orders WHERE customer_name = 'Asha'";
        const rows = w.db.all(sql);
        t.call('api', 'db', w.norm ? 'SELECT … orders JOIN customers' : 'SELECT … FROM orders', `${rows.length} rows`, { tone: 'db', detail: `${sql}\n\n${JSON.stringify(rows, null, 2)}` });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Migrations                                                          */
/* ------------------------------------------------------------------ */

const MIGRATIONS = [
  { v: 1, name: '001_create_users', up: "CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO users (name) VALUES ('Asha Rao'), ('Ben Okafor');", down: 'DROP TABLE users;' },
  { v: 2, name: '002_add_email_column', up: 'ALTER TABLE users ADD COLUMN email TEXT;', down: 'ALTER TABLE users DROP COLUMN email;' },
  { v: 3, name: '003_backfill_email', up: "UPDATE users SET email = lower(replace(name, ' ', '.')) || '@example.com' WHERE email IS NULL;", down: 'UPDATE users SET email = NULL;' },
  { v: 4, name: '004_unique_index_email', up: 'CREATE UNIQUE INDEX idx_users_email ON users(email);', down: 'DROP INDEX idx_users_email;' },
];
const BROKEN = { v: 5, name: '005_add_phone (buggy)', up: 'ALTER TABLE users ADD COLUMN phone TEXT; UPDATE user_profiles SET phone = NULL;', down: '' };

interface MigWorld {
  db: SqlDb;
}

function currentVersion(db: SqlDb): number {
  return Number(db.peek('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations')[0]?.v ?? 0);
}

function applyMigration(t: Tracer, w: MigWorld, m: { v: number; name: string; up: string }, ctx: { now: () => number }): boolean {
  t.work('tool', `pending: ${m.name}`, { caption: `Version ${m.v} is newer than the database, so it must run.` });
  try {
    w.db.exec('BEGIN');
    w.db.exec(m.up);
    w.db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [m.v, m.name, new Date(ctx.now()).toISOString().slice(0, 19)]);
    w.db.exec('COMMIT');
    t.call('tool', 'db', `BEGIN; ${m.name}; COMMIT`, 'OK', { tone: 'db', ms: 15, detail: `BEGIN;\n${m.up}\nINSERT INTO schema_migrations VALUES (${m.v}, '${m.name}', now());\nCOMMIT;`, caption: 'The schema change and the version record are committed together.' });
    return true;
  } catch (e) {
    w.db.exec('ROLLBACK');
    const msg = e instanceof Error ? e.message : String(e);
    t.call('tool', 'db', `BEGIN; ${m.name}`, `ERROR: ${msg}`, { tone: 'db', backTone: 'err', ms: 15, detail: `${m.up}\n\nSQLite error: ${msg}\nROLLBACK;` });
    t.note(`The migration failed and was rolled back as a whole: the phone column was NOT added. The database stays at version ${currentVersion(w.db)} and the deploy stops.`, { tone: 'err', title: 'Migration failed → rolled back' });
    return false;
  }
}

export const migrations = defineLab({
  id: 'migrations',
  title: 'Schema migrations',
  category: 'Databases',
  topics: ['Migrations', 'Relational databases', 'CI / CD'],
  summary: 'Database changes ship as numbered migration files. A tool records which ones have run in schema_migrations, applies pending ones in order inside transactions, and can roll back.',
  learn: [
    'Never edit the production schema by hand. Each change is a versioned file in git, reviewed like code.',
    'The tool compares files with the schema_migrations table and runs only the pending ones, in order.',
    'Running each migration in a transaction means a failure leaves no half-applied schema (PostgreSQL and SQLite support transactional DDL; MySQL mostly does not).',
    'For zero downtime use expand → migrate → contract: add the new column, backfill, switch code, and only later drop the old one.',
  ],
  tryThis: ['Migrate up one at a time and watch the schema panel change.', 'Run the broken migration: it rolls back.', 'Roll back the last migration.'],
  nodes: [n('ci', 'CI / deploy job', 'ci', 0, 50, 'npm run migrate'), n('tool', 'Migration tool', 'tool', 45, 50, 'knex / Flyway / Alembic'), n('db', 'Database', 'db', 92, 50)],
  edges: edges('ci-tool', 'tool-db'),
  init: (): MigWorld => ({ db: new SqlDb('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT);') }),
  view: (w) => {
    const schema = w.db.peek("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT IN ('schema_migrations')").map((r) => String(r.sql) + ';');
    const v = currentVersion(w.db);
    const hasUsers = w.db.peek("SELECT 1 FROM sqlite_master WHERE name = 'users'").length > 0;
    return {
      panels: [
        w.db.panel('schema_migrations', { title: '🗄️ schema_migrations' }),
        code('🏗️ Current schema', schema.join('\n') || '(empty database)'),
        list('📁 migrations/ folder', MIGRATIONS.map((m) => ({ key: m.name, text: `${m.name}.sql`, tone: m.v <= v ? ('ok' as const) : ('info' as const), meta: m.v <= v ? 'applied' : 'pending' }))),
        ...(hasUsers ? [w.db.panel('users', { title: '🗄️ users' })] : []),
      ],
      nodes: { db: { badge: `schema v${v}`, tone: 'db' } },
    };
  },
  actions: [
    {
      id: 'up',
      label: 'migrate up (next pending)',
      kind: 'primary',
      run: (t, w, _i, ctx) => {
        t.send('ci', 'tool', 'migrate up', { ms: 5 });
        const v = currentVersion(w.db);
        t.call('tool', 'db', 'SELECT MAX(version) FROM schema_migrations', `v${v}`, { tone: 'db', ms: 3 });
        const next = MIGRATIONS.find((m) => m.v > v);
        if (!next) {
          t.note('Already up to date.', { tone: 'ok', title: 'Nothing to do' });
          return;
        }
        applyMigration(t, w, next, ctx);
      },
    },
    {
      id: 'latest',
      label: 'migrate latest (all pending)',
      run: (t, w, _i, ctx) => {
        t.send('ci', 'tool', 'migrate latest', { ms: 5 });
        const v = currentVersion(w.db);
        t.call('tool', 'db', 'SELECT MAX(version) FROM schema_migrations', `v${v}`, { tone: 'db', ms: 3 });
        const pending = MIGRATIONS.filter((m) => m.v > v);
        if (!pending.length) t.note('Already up to date.', { tone: 'ok', title: 'Nothing to do' });
        for (const m of pending) if (!applyMigration(t, w, m, ctx)) break;
      },
    },
    {
      id: 'down',
      label: 'rollback last migration',
      kind: 'ghost',
      run: (t, w) => {
        const v = currentVersion(w.db);
        const m = MIGRATIONS.find((x) => x.v === v);
        t.send('ci', 'tool', 'migrate down', { ms: 5 });
        if (!m) {
          t.note('Nothing to roll back.');
          return;
        }
        w.db.exec('BEGIN');
        w.db.exec(m.down);
        w.db.run('DELETE FROM schema_migrations WHERE version = ?', [v]);
        w.db.exec('COMMIT');
        t.call('tool', 'db', `BEGIN; down ${m.name}; COMMIT`, 'OK', { tone: 'db', detail: m.down, caption: 'Each migration ships with a "down" script that reverses it.' });
      },
    },
    {
      id: 'broken',
      label: 'Run a broken migration',
      kind: 'danger',
      run: (t, w, _i, ctx) => {
        if (currentVersion(w.db) < 4) {
          t.note('Apply migrations 1-4 first (migrate latest).');
          return;
        }
        t.send('ci', 'tool', 'migrate up', { ms: 5 });
        applyMigration(t, w, BROKEN, ctx);
      },
    },
  ],
});

export const databaseLabs = [sqlIndexes, transactions, raceConditions, nPlusOne, normalization, migrations];
