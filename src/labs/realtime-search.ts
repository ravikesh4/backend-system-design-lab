import { kv, list } from '../engine/panels';
import { SqlDb } from '../engine/sim/sql';
import { defineLab, type ListItem } from '../engine/types';
import { edges, n } from './common';

/* ------------------------------------------------------------------ */
/* Real-time: polling, long polling, SSE, WebSocket                    */
/* ------------------------------------------------------------------ */

const TECH = ['short polling (every 2 s)', 'long polling', 'Server-Sent Events (SSE)', 'WebSocket'];

interface RtWorld {
  rows: Record<string, Record<string, string | number>>;
}

export const realtime = defineLab({
  id: 'realtime',
  title: 'Real-time: polling, long polling, SSE, WebSockets',
  category: 'Real-time & search',
  topics: ['Real-Time Data', 'Long / Short Polling', 'Server Sent Events', 'WebSockets'],
  summary: 'Your friend sends a chat message at t = 5.5 s. Simulate 10 seconds with each technique and compare how many requests it takes and how late the message arrives.',
  learn: [
    'Short polling: ask every N seconds. Simple, but most responses are empty and delivery is delayed by up to N seconds.',
    'Long polling: the server holds the request open until there is data (or a timeout), then the client immediately asks again.',
    'SSE: one long-lived HTTP response; the server pushes text events down it. One direction (server → client), auto-reconnect built in.',
    'WebSocket: an HTTP Upgrade turns the connection into a full-duplex channel. Both sides send frames any time. Best for chat, games, collaboration.',
    'Persistent connections cost server memory and need sticky load balancing or a pub/sub backplane (e.g. Redis) when you have many servers.',
  ],
  tryThis: ['Run the 10-second simulation with each technique and compare the table.'],
  nodes: [n('you', 'You', 'browser', 0, 10, 'chat client'), n('friend', 'Friend', 'mobile', 0, 90, 'sends at t=5.5 s'), n('server', 'Chat server', 'server', 90, 50)],
  edges: edges('you-server', 'friend-server'),
  settings: [{ name: 'tech', label: 'Technique', type: 'select', options: TECH }],
  init: (): RtWorld => ({ rows: {} }),
  view: (w) => ({
    panels: [
      {
        kind: 'table',
        title: '📊 10 seconds, one message',
        columns: ['technique', 'HTTP requests', 'empty responses', 'delivery delay', 'direction'],
        rows: Object.entries(w.rows).map(([k, r]) => [k, r.requests, r.empty, r.delay, r.dir]),
        keys: Object.keys(w.rows),
        wide: true,
      },
    ],
  }),
  actions: [
    {
      id: 'sim',
      label: 'Simulate 10 s (message at 5.5 s)',
      kind: 'primary',
      run: (t, w, i) => {
        const msg = '"Lunch at 1?"';
        if (i.tech === TECH[0]) {
          let req = 0;
          let empty = 0;
          for (let s = 0; s <= 8; s += 2) {
            req++;
            const has = s === 6;
            if (!has) empty++;
            if (s === 6) t.send('friend', 'server', `POST /messages ${msg}`, { ms: 0, title: 't=5.5 s friend sends', caption: 'The message reaches the server at 5.5 s, but you will not hear about it until your next poll.' });
            t.call('you', 'server', `t=${s}s GET /messages?since=…`, has ? `200 [${msg}]` : '200 []', { ms: s === 0 ? 40 : 2000, backTone: has ? 'ok' : 'info', caption: has ? 'This poll finally picks up the message, 0.5 s after it was sent.' : 'Empty response. A wasted request.' });
          }
          w.rows[TECH[0]] = { requests: req, empty, delay: '0.5 s (up to 2 s)', dir: 'client asks' };
          return;
        }
        if (i.tech === TECH[1]) {
          t.send('you', 'server', 'GET /messages (held open)', { ms: 40 });
          t.work('server', 'hold request until data or 30 s timeout', { ms: 5500, caption: 'The server does not answer yet. It parks the request until something happens.' });
          t.send('friend', 'server', `POST /messages ${msg}`, { ms: 0 });
          t.reply('server', 'you', `200 [${msg}]`, { ms: 20, tone: 'ok', caption: 'As soon as the message arrives, the held request is answered. Almost no delay.' });
          t.send('you', 'server', 'GET /messages (held open again)', { ms: 20, caption: 'The client immediately opens the next long poll.' });
          w.rows[TECH[1]] = { requests: 2, empty: 0, delay: '~20 ms', dir: 'client asks, server waits' };
          return;
        }
        if (i.tech === TECH[2]) {
          t.send('you', 'server', 'GET /events · Accept: text/event-stream', { ms: 40 });
          t.reply('server', 'you', '200 (stream stays open)', { ms: 20, detail: 'HTTP/1.1 200 OK\nContent-Type: text/event-stream\nCache-Control: no-cache\n\n: connected', caption: 'One response that never ends. The server writes events into it.' });
          t.work('server', 'stream open, idle', { ms: 5440 });
          t.send('friend', 'server', `POST /messages ${msg}`, { ms: 0 });
          t.reply('server', 'you', `data: {"text":${msg}}`, { ms: 20, tone: 'event', detail: `event: message\nid: 42\ndata: {"from":"friend","text":${msg}}\n\n`, caption: 'Pushed instantly down the open stream. If the connection drops, the browser reconnects and sends Last-Event-ID.' });
          t.send('you', 'server', 'POST /messages "Yes!"', { ms: 40, caption: 'To send, the client uses a normal POST: SSE is one-way.' });
          w.rows[TECH[2]] = { requests: 2, empty: 0, delay: '~20 ms', dir: 'server → client' };
          return;
        }
        t.send('you', 'server', 'GET /chat · Upgrade: websocket', { ms: 40, detail: 'GET /chat HTTP/1.1\nUpgrade: websocket\nConnection: Upgrade\nSec-WebSocket-Key: dGhlIHNhbXBsZQ==' });
        t.reply('server', 'you', '101 Switching Protocols', { ms: 20, caption: 'The HTTP connection is upgraded to a WebSocket. From now on both sides send frames on it.' });
        t.work('server', 'connection open, idle', { ms: 5440 });
        t.send('friend', 'server', `frame ${msg}`, { tone: 'event', ms: 0 });
        t.send('server', 'you', `frame ${msg}`, { tone: 'event', ms: 20, caption: 'The server forwards the frame instantly.' });
        t.send('you', 'server', 'frame "Yes!"', { tone: 'event', ms: 20, caption: 'You reply on the same connection. Full duplex, a few bytes of framing per message.' });
        t.send('server', 'friend', 'frame "Yes!"', { tone: 'event', ms: 20 });
        w.rows[TECH[3]] = { requests: 1, empty: 0, delay: '~20 ms', dir: 'both ways' };
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Full-text search                                                    */
/* ------------------------------------------------------------------ */

const STOP = new Set(['the', 'a', 'an', 'is', 'are', 'in', 'to', 'of', 'and', 'for', 'with', 'on', 'as', 'how', 'what', 'when', 'can', 'do', 'does', 'i', 'my', 'me', 'get', 'many', 'much', 'by', 'it', 'its', 'your', 'there']);
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, (m) => (w.length - m.length >= 4 ? '' : m));
export const analyze = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((x) => x && !STOP.has(x))
    .map(stem);

const SEED_DOCS = [
  ['Caching with Redis', 'Use Redis as a cache in front of the database to cut latency.'],
  ['Redis as a message broker', 'Redis streams and pub/sub can carry messages between services.'],
  ['Scaling PostgreSQL with replicas', 'Read replicas spread read load; the primary handles writes.'],
  ['Caching strategies for APIs', 'Cache-aside, write-through and TTLs keep cached data fresh.'],
  ['Kafka partitions explained', 'Partitions let Kafka scale consumers and keep per-key order.'],
  ['Searching logs with Elasticsearch', 'An inverted index makes searching millions of log lines fast.'],
];

interface SearchWorld {
  db: SqlDb;
  index: Map<string, Map<number, number>>;
  results: ListItem[];
}

function indexDoc(w: SearchWorld, id: number, title: string, body: string) {
  for (const tok of analyze(`${title} ${body}`)) {
    const post = w.index.get(tok) ?? new Map<number, number>();
    post.set(id, (post.get(id) ?? 0) + 1);
    w.index.set(tok, post);
  }
}

export const fullTextSearch = defineLab({
  id: 'full-text-search',
  title: 'Full-text search: inverted index vs SQL LIKE',
  category: 'Real-time & search',
  topics: ['Search Engines', 'Elasticsearch', 'Solr', 'Database Indexes'],
  summary: 'Index documents the way Elasticsearch does: analyze text into terms (lowercase, drop stop words, stem) and build an inverted index of term → documents. Search returns ranked results; SQL LIKE scans and misses word variants.',
  learn: [
    'An inverted index maps each term to the documents containing it, like the index at the back of a book.',
    'Analyzers normalize text: "Caching" and "cache" both become "cach", so queries match word variants.',
    'Ranking (TF-IDF / BM25) scores documents higher when they contain the query terms often and the terms are rare overall.',
    "LIKE '%term%' cannot use a normal index, scans every row, does not rank and only matches exact substrings.",
    'Search engines are usually a secondary store, fed from the main database via events or change data capture (CDC).',
  ],
  tryThis: ['Search "cache redis" and compare with SQL LIKE.', 'Index a new document, then search for one of its words.'],
  nodes: [n('app', 'App', 'server', 0, 50), n('db', 'Database', 'db', 55, 5, 'source of truth · SQLite'), n('es', 'Search engine', 'search', 55, 95, 'inverted index')],
  edges: [...edges('app-db', 'app-es'), { from: 'db', to: 'es', dashed: true, label: 'sync (CDC / events)' }],
  init: (): SearchWorld => {
    const db = new SqlDb('CREATE TABLE docs (id INTEGER PRIMARY KEY, title TEXT, body TEXT);');
    const w: SearchWorld = { db, index: new Map(), results: [] };
    SEED_DOCS.forEach(([title, body]) => {
      const r = db.run('INSERT INTO docs (title, body) VALUES (?, ?)', [title, body]);
      indexDoc(w, r.lastId, title, body);
    });
    return w;
  },
  view: (w) => ({
    panels: [
      list('🔎 Results', w.results),
      kv(
        '📇 Inverted index (term → doc ids × count)',
        [...w.index.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([term, post]) => ({ key: term, value: [...post.entries()].map(([d, c]) => `doc${d}${c > 1 ? `×${c}` : ''}`).join(', ') })),
      ),
      w.db.panel('docs', { title: '🗄️ docs (database)' }),
    ],
  }),
  actions: [
    {
      id: 'search',
      label: 'Search the index',
      kind: 'primary',
      fields: [{ name: 'q', label: 'Query', default: 'cache redis' }],
      run: (t, w, i) => {
        const terms = analyze(i.q);
        t.send('app', 'es', `search "${i.q}"`, { ms: 5 });
        t.work('es', `analyze → [${terms.join(', ')}]`, { caption: 'The query goes through the same analyzer as the documents, so "caching" and "cache" meet in the middle.' });
        const N = Number(w.db.peek('SELECT COUNT(*) AS c FROM docs')[0]?.c ?? 1);
        const scores = new Map<number, number>();
        const lookups: string[] = [];
        for (const term of terms) {
          const post = w.index.get(term);
          lookups.push(`${term} → ${post ? [...post.keys()].map((d) => `doc${d}`).join(', ') : '(none)'}`);
          if (!post) continue;
          const idf = Math.log(1 + N / post.size);
          for (const [d, tf] of post) scores.set(d, (scores.get(d) ?? 0) + tf * idf);
        }
        t.work('es', 'look up postings', { detail: lookups.join('\n'), caption: 'Each term is a direct lookup in the inverted index. No document is scanned.' });
        const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
        t.work('es', 'score (tf × idf) and sort', { detail: ranked.map(([d, s]) => `doc${d}: ${s.toFixed(2)}`).join('\n') || '(no matches)', caption: 'Documents matching more (and rarer) terms score higher.' });
        w.results = ranked.map(([d, s]) => {
          const row = w.db.peek('SELECT title FROM docs WHERE id = ?', [d])[0];
          return { key: `r${d}`, text: `doc${d}: ${row?.title}`, meta: `score ${s.toFixed(2)}`, tone: 'ok' as const };
        });
        t.reply('es', 'app', `${ranked.length} hits (ranked)`, { ms: 5 });
      },
    },
    {
      id: 'like',
      label: "Search with SQL LIKE '%…%'",
      fields: [{ name: 'q', label: 'Query', default: 'cache redis' }],
      run: (t, w, i) => {
        const sql = 'SELECT id, title FROM docs WHERE title LIKE ? OR body LIKE ?';
        const p = `%${i.q}%`;
        const rows = w.db.all(sql, [p, p]);
        t.call('app', 'db', "SELECT … WHERE title LIKE '%…%'", `${rows.length} rows`, {
          tone: 'db',
          ms: 5,
          detail: `${sql}\n-- params ["${p}", "${p}"]\n\nEXPLAIN QUERY PLAN:\n${w.db.plan(sql, [p, p])}`,
          caption: rows.length ? 'LIKE found exact substring matches, unranked.' : `No row contains the exact text "${i.q}", even though several documents are about caching and Redis. LIKE also scanned every row.`,
        });
        w.results = rows.length ? rows.map((r) => ({ key: `l${r.id}`, text: `doc${r.id}: ${r.title}`, meta: 'LIKE match (unranked)', tone: 'info' as const })) : [{ key: 'none', text: `LIKE: 0 rows for "${i.q}"`, tone: 'warn' }];
      },
    },
    {
      id: 'index',
      label: 'Index a new document',
      kind: 'ghost',
      fields: [
        { name: 'title', label: 'Title', default: 'Rate limiting APIs with Redis' },
        { name: 'body', label: 'Body', default: 'Token buckets in Redis throttle abusive clients.' },
      ],
      run: (t, w, i) => {
        const r = w.db.run('INSERT INTO docs (title, body) VALUES (?, ?)', [i.title, i.body]);
        t.call('app', 'db', 'INSERT INTO docs …', `id=${r.lastId}`, { tone: 'db', ms: 5 });
        t.send('db', 'es', `doc${r.lastId} changed (CDC)`, { tone: 'event', ms: 200, caption: 'A change stream or queue tells the search engine about the new row, usually within a second (near real-time).' });
        const toks = analyze(`${i.title} ${i.body}`);
        indexDoc(w, r.lastId, i.title, i.body);
        t.work('es', `analyze → ${toks.length} terms, update postings`, { detail: toks.join(', ') });
      },
    },
  ],
});

export const realtimeSearchLabs = [realtime, fullTextSearch];
