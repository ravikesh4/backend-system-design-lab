import { kv, list, objTable, stats } from '../engine/panels';
import { MiniRedis, type EvictionPolicy } from '../engine/sim/redis';
import { SqlDb, type Row } from '../engine/sim/sql';
import { fmtBytes, fmtMs, num } from '../engine/sim/util';
import type { PacketSpec, Tracer } from '../engine/tracer';
import { defineLab, type Ctx, type Input, type KvEntry } from '../engine/types';
import { edges, LAN, n, redisCli, WAN } from './common';

/* ------------------------------------------------------------------ */
/* 1. Cache-aside with Redis + SQL database                            */
/* ------------------------------------------------------------------ */

const STRATS = ['cache-aside: delete on write', 'write-through: update cache on write', 'no invalidation (stale-data bug)'];

interface CacheWorld {
  db: SqlDb;
  redis: MiniRedis;
  hits: number;
  misses: number;
  last: string;
  lastMs: number;
}

function afterWrite(t: Tracer, w: CacheWorld, i: Input, id: number, row: Row | null) {
  const ttl = num(i.ttl, 30);
  const key = `product:${id}`;
  if (i.strategy === STRATS[2]) {
    t.note(
      '⚠ No invalidation: Redis is not touched. Any cached copy of this product or of the product list keeps the OLD data until its TTL runs out. Do a GET now to see stale data.',
      { tone: 'warn', title: 'Cache NOT updated (bug on purpose)' },
    );
    return;
  }
  if (i.strategy === STRATS[1] && row) {
    const json = JSON.stringify(row);
    w.redis.set(key, json, ttl);
    w.redis.del('products:all');
    t.call('api', 'redis', `SET ${key} … EX ${ttl}`, 'OK', {
      tone: 'cache',
      ms: LAN,
      caption: 'Write-through: the API writes the fresh row into Redis immediately, so the next read is a HIT with correct data. The list key is deleted because it is now out of date.',
      detail: `redis> SET ${key} '${json}' EX ${ttl}\nOK\nredis> DEL products:all\n(integer) 1`,
    });
    return;
  }
  const removed = w.redis.del(key, 'products:all');
  t.call('api', 'redis', `DEL ${key} products:all`, `(integer) ${removed}`, {
    tone: 'cache',
    ms: LAN,
    caption: 'Invalidate: the API deletes the cached copies. The next GET will miss, read the new data from the database and cache it again.',
    detail: `redis> DEL ${key} products:all\n(integer) ${removed}`,
  });
}

function readThrough(t: Tracer, w: CacheWorld, i: Input, key: string, path: string, sql: string, params: number[], many: boolean) {
  const ttl = num(i.ttl, 30);
  t.send('client', 'api', `GET ${path}`, {
    ms: WAN,
    caption: 'The browser asks the API for data.',
    detail: `GET ${path} HTTP/1.1\nHost: api.shop.local\nAccept: application/json`,
  });
  const cached = w.redis.get(key);
  t.call('api', 'redis', `GET ${key}`, cached ? 'HIT' : '(nil) MISS', {
    tone: 'cache',
    backTone: cached ? 'ok' : 'warn',
    ms: LAN,
    caption: cached
      ? `The API checks Redis first. "${key}" is in memory, so Redis returns it in about 1 ms.`
      : `The API checks Redis first. "${key}" is not there (never cached, deleted, or its TTL expired), so this is a cache MISS.`,
    detail: cached ? `redis> GET ${key}\n"${cached}"\nredis> TTL ${key}\n(integer) ${w.redis.ttl(key)}` : `redis> GET ${key}\n(nil)`,
  });
  if (cached) {
    w.hits++;
    w.last = 'Redis (HIT)';
    w.lastMs = t.elapsed + WAN;
    t.reply('api', 'client', '200 OK · X-Cache: HIT', {
      ms: WAN,
      detail: JSON.parse(cached),
      caption: `Served from Redis. The database was not touched. Total ≈ ${fmtMs(t.elapsed + WAN)}. The key still expires in ${w.redis.ttl(key)} s.`,
    });
    return;
  }
  w.misses++;
  const rows = w.db.all(sql, params);
  t.call('api', 'db', many ? 'SELECT * FROM products' : 'SELECT … WHERE id = ?', `${rows.length} row${rows.length === 1 ? '' : 's'}`, {
    tone: 'db',
    ms: 40,
    caption: 'On a miss the API reads the source of truth, the database. This is the slow part: network, query planning and disk.',
    detail: `${sql}\n-- params: ${JSON.stringify(params)}\n\n${JSON.stringify(many ? rows : rows[0] ?? null, null, 2)}`,
  });
  if (!many && !rows.length) {
    w.last = 'Database (404)';
    w.lastMs = t.elapsed + WAN;
    t.reply('api', 'client', '404 Not Found', {
      ms: WAN,
      detail: { error: 'product not found' },
      caption: 'No row, so the API answers 404. Some systems also cache "not found" for a few seconds to protect the database from repeated misses.',
    });
    return;
  }
  const body = many ? rows : rows[0];
  const json = JSON.stringify(body);
  w.redis.set(key, json, ttl);
  t.call('api', 'redis', `SET ${key} … EX ${ttl}`, 'OK', {
    tone: 'cache',
    ms: LAN,
    caption: `The API stores the result in Redis with a ${ttl} s TTL. Watch the countdown in the Redis panel. Until it reaches 0, reads are HITs.`,
    detail: `redis> SET ${key} '${json}' EX ${ttl}\nOK`,
  });
  w.last = 'Database (MISS)';
  w.lastMs = t.elapsed + WAN;
  t.reply('api', 'client', '200 OK · X-Cache: MISS', {
    ms: WAN,
    detail: body,
    caption: `Response sent. Total ≈ ${fmtMs(t.elapsed + WAN)}, mostly the database trip. Run the same GET again to get a HIT.`,
  });
}

export const cacheAside = defineLab({
  id: 'cache-aside',
  title: 'Redis cache in front of a database',
  category: 'Caching',
  topics: ['Caching', 'Redis', 'Server side caching', 'Relational databases'],
  summary:
    'Create, read and update products. Every response tells you where it came from: Redis (memory, ~1 ms) or the database (~40 ms). Cached keys count down their TTL live and disappear when they expire.',
  learn: [
    'Cache-aside (lazy loading): read the cache first; on a miss read the DB and fill the cache. Only data that is actually requested gets cached.',
    'TTL (time to live) bounds how stale data can get. Short TTL means fresher data but more DB load. Long TTL means fewer DB reads but older data.',
    'After a write you must invalidate (DEL) or update (write-through) the cache, otherwise readers see old data until the TTL ends.',
    'Lists are harder than single rows: one new product changes the "all products" result, so products:all must be invalidated too.',
    'Hit ratio = hits / (hits + misses). Real systems watch it closely. A falling hit ratio usually means more DB load.',
  ],
  tryThis: [
    'GET /products/1 twice. The first is a MISS (database), the second a HIT (Redis).',
    'Press ⏩ +60 s, then GET again. The key expired, so it is a MISS again.',
    'Set the write strategy to "no invalidation", PUT a new price, then GET. You get the old price: stale cache.',
    'POST a new product, then GET /products. The list cache was invalidated, so it reloads from the DB.',
    'Use the Redis CLI action: KEYS *, TTL product:1, FLUSHALL.',
  ],
  nodes: [
    n('client', 'Browser', 'browser', 0, 50, 'your UI'),
    n('api', 'API server', 'server', 42, 50, 'Node.js / Express'),
    n('redis', 'Redis', 'cache', 88, 12, 'in-memory cache'),
    n('db', 'Database', 'db', 88, 88, 'SQLite · real SQL'),
  ],
  edges: edges('client-api', 'api-redis', 'api-db'),
  settings: [
    { name: 'ttl', label: 'Cache TTL (seconds)', type: 'number', default: '30' },
    { name: 'strategy', label: 'Write strategy', type: 'select', options: STRATS },
  ],
  init: (ctx: Ctx): CacheWorld => ({
    db: new SqlDb(`
      CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT 0, updated_at TEXT);
      INSERT INTO products (name, price, stock, updated_at) VALUES
        ('USB-C Cable', 499, 120, 'seed'), ('Wireless Mouse', 1299, 40, 'seed'), ('27" Monitor', 18999, 8, 'seed');`),
    redis: new MiniRedis(ctx.now, { onExpire: (k) => ctx.log(`⏰ Redis: "${k}" expired (TTL reached) and was removed`, 'warn') }),
    hits: 0,
    misses: 0,
    last: '—',
    lastMs: 0,
  }),
  view: (w) => {
    const total = w.hits + w.misses;
    return {
      panels: [
        kv('⚡ Redis keys', w.redis.entries(), 'TTL counts down in real time. ⏩ +10 s moves the clock forward.'),
        w.db.panel('products', { title: '🗄️ products table (database)' }),
        stats(
          '📊 Cache stats',
          {
            hits: w.hits,
            misses: w.misses,
            'hit ratio': total ? `${Math.round((w.hits / total) * 100)}%` : '—',
            'last response from': w.last,
            'last response time': w.lastMs ? fmtMs(w.lastMs) : '—',
          },
          { hits: 'ok', misses: 'warn', 'last response from': w.last.startsWith('Redis') ? 'cache' : 'db' },
        ),
      ],
      nodes: {
        redis: { badge: `${w.redis.size} key${w.redis.size === 1 ? '' : 's'}`, tone: 'cache' },
        db: { badge: `${w.db.queries} queries so far`, tone: 'db' },
      },
    };
  },
  tick: (w) => {
    w.redis.sweep();
  },
  actions: [
    {
      id: 'get',
      label: 'GET /products/:id',
      kind: 'primary',
      fields: [{ name: 'id', label: 'Product id', type: 'number', default: '1' }],
      run: (t, w, i) => {
        const id = num(i.id, 1);
        readThrough(t, w, i, `product:${id}`, `/products/${id}`, 'SELECT * FROM products WHERE id = ?', [id], false);
      },
    },
    {
      id: 'list',
      label: 'GET /products (list)',
      run: (t, w, i) => readThrough(t, w, i, 'products:all', '/products', 'SELECT * FROM products ORDER BY id', [], true),
    },
    {
      id: 'create',
      label: 'POST /products (create)',
      fields: [
        { name: 'name', label: 'Name', default: 'Mechanical Keyboard' },
        { name: 'price', label: 'Price (₹)', type: 'number', default: '4999' },
        { name: 'stock', label: 'Stock', type: 'number', default: '25' },
      ],
      run: (t, w, i, ctx) => {
        const name = (i.name ?? '').trim();
        const price = Number(i.price);
        const stock = num(i.stock, 0);
        t.send('client', 'api', 'POST /products', { ms: WAN, detail: { name, price, stock }, caption: 'The browser sends the form data as JSON.' });
        if (!name || !Number.isFinite(price) || price <= 0) {
          t.work('api', 'validate body ✖', { tone: 'warn', caption: 'Validation failed: name is required and price must be a positive number. Nothing is written.' });
          t.reply('api', 'client', '400 Bad Request', { ms: WAN, detail: { error: 'name is required and price must be > 0' } });
          return;
        }
        t.work('api', 'validate body ✔', { caption: 'The API validates input before touching the database.' });
        const sql = 'INSERT INTO products (name, price, stock, updated_at) VALUES (?, ?, ?, ?)';
        const at = new Date(ctx.now()).toISOString().slice(11, 19);
        const r = w.db.run(sql, [name, price, stock, at]);
        t.call('api', 'db', 'INSERT INTO products …', `OK id=${r.lastId}`, {
          tone: 'db',
          ms: 45,
          caption: 'Writes always go to the database, the source of truth. The new row appears in the products table.',
          detail: `${sql}\n-- params: ${JSON.stringify([name, price, stock, at])}\n-- inserted id ${r.lastId}`,
        });
        const row = w.db.peek('SELECT * FROM products WHERE id = ?', [r.lastId])[0] ?? null;
        afterWrite(t, w, i, r.lastId, row);
        t.reply('api', 'client', '201 Created', { ms: WAN, detail: row, caption: `Created product ${r.lastId}. Location: /products/${r.lastId}` });
      },
    },
    {
      id: 'update',
      label: 'PUT /products/:id (change price)',
      fields: [
        { name: 'id', label: 'Product id', type: 'number', default: '1' },
        { name: 'price', label: 'New price (₹)', type: 'number', default: '399' },
      ],
      run: (t, w, i, ctx) => {
        const id = num(i.id, 1);
        const price = num(i.price, 399);
        t.send('client', 'api', `PUT /products/${id}`, { ms: WAN, detail: { price } });
        const sql = 'UPDATE products SET price = ?, updated_at = ? WHERE id = ?';
        const at = new Date(ctx.now()).toISOString().slice(11, 19);
        const r = w.db.run(sql, [price, at, id]);
        t.call('api', 'db', 'UPDATE products SET price = ? …', `${r.changes} row changed`, {
          tone: 'db',
          ms: 45,
          caption: r.changes ? 'The database now has the new price.' : 'No product with that id.',
          detail: `${sql}\n-- params: ${JSON.stringify([price, at, id])}`,
        });
        if (!r.changes) {
          t.reply('api', 'client', '404 Not Found', { ms: WAN });
          return;
        }
        const row = w.db.peek('SELECT * FROM products WHERE id = ?', [id])[0] ?? null;
        afterWrite(t, w, i, id, row);
        t.reply('api', 'client', '200 OK', { ms: WAN, detail: row });
      },
    },
    {
      id: 'delete',
      label: 'DELETE /products/:id',
      kind: 'ghost',
      fields: [{ name: 'id', label: 'Product id', type: 'number', default: '3' }],
      run: (t, w, i) => {
        const id = num(i.id, 3);
        t.send('client', 'api', `DELETE /products/${id}`, { ms: WAN });
        const r = w.db.run('DELETE FROM products WHERE id = ?', [id]);
        t.call('api', 'db', 'DELETE FROM products WHERE id = ?', `${r.changes} row deleted`, { tone: 'db', ms: 40 });
        if (!r.changes) {
          t.reply('api', 'client', '404 Not Found', { ms: WAN });
          return;
        }
        afterWrite(t, w, { ...i, strategy: i.strategy === STRATS[2] ? STRATS[2] : STRATS[0] }, id, null);
        t.reply('api', 'client', '204 No Content', { ms: WAN, caption: 'Deleted. 204 means success with no response body.' });
      },
    },
    {
      id: 'cli',
      label: 'Run a Redis command',
      kind: 'ghost',
      fields: [{ name: 'cmd', label: 'redis-cli', default: 'KEYS *', placeholder: 'TTL product:1' }],
      run: (t, w, i) => {
        const out = redisCli(w.redis, i.cmd ?? '');
        t.call('api', 'redis', i.cmd ?? '', out.split('\n')[0], {
          tone: 'cache',
          ms: LAN,
          caption: 'A raw Redis command, as you would type it in redis-cli.',
          detail: `redis> ${i.cmd}\n${out}`,
        });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* 2. Eviction policies                                                */
/* ------------------------------------------------------------------ */

const POLICIES = ['LRU (least recently used)', 'LFU (least frequently used)', 'FIFO (oldest first)'];
const policyOf = (s: string): EvictionPolicy => (s.startsWith('LFU') ? 'lfu' : s.startsWith('FIFO') ? 'fifo' : 'lru');

interface EvictWorld {
  redis: MiniRedis;
  hits: number;
  misses: number;
  evicted: string[];
}

function evictGet(t: Tracer, w: EvictWorld, key: string, ctx: Ctx) {
  const v = w.redis.get(key);
  t.call('api', 'redis', `GET ${key}`, v ? 'HIT' : '(nil) MISS', { tone: 'cache', backTone: v ? 'ok' : 'warn', ms: LAN });
  if (v) {
    w.hits++;
    return;
  }
  w.misses++;
  t.call('api', 'db', `SELECT … ${key}`, '1 row', { tone: 'db', ms: 30, caption: `Miss: load ${key} from the database.` });
  const { evicted } = w.redis.set(key, `{"name":"${key.replace(':', ' #')}"}`);
  if (evicted) {
    w.evicted.unshift(`${evicted} (evicted by ${w.redis.policy.toUpperCase()})`);
    ctx.log(`🗑️ evicted ${evicted} to make room for ${key}`, 'warn');
    t.work('redis', `full → evict ${evicted}`, {
      tone: 'warn',
      caption:
        w.redis.policy === 'lru'
          ? `The cache is full. LRU removes "${evicted}", the key that was used longest ago.`
          : w.redis.policy === 'lfu'
            ? `The cache is full. LFU removes "${evicted}", the key with the fewest hits.`
            : `The cache is full. FIFO removes "${evicted}", the key that was added first, even if it is popular.`,
    });
  }
  t.call('api', 'redis', `SET ${key}`, 'OK', { tone: 'cache', ms: LAN });
}

export const cacheEviction = defineLab({
  id: 'cache-eviction',
  title: 'Cache eviction: LRU, LFU, FIFO',
  category: 'Caching',
  topics: ['Caching', 'Redis', 'Memcached'],
  summary: 'Memory is limited. Fill a small cache and watch which key gets thrown out when a new one arrives, under each eviction policy.',
  learn: [
    'When Redis hits maxmemory it evicts keys according to maxmemory-policy (allkeys-lru, allkeys-lfu, volatile-ttl, …). Memcached uses LRU.',
    'LRU keeps recently used keys. It works well when recent use predicts future use.',
    'LFU keeps frequently used keys, so a burst of one-off reads does not push out your hot keys.',
    'FIFO ignores usage completely. It is simple but can evict your most popular key.',
    'The panel lists keys in eviction order: the top one goes next.',
  ],
  tryThis: [
    'Run the default access pattern with LRU, then switch to LFU and Reset + run again. Compare the evicted keys.',
    'Read user:1 many times, then load 4 new keys. With LFU user:1 survives; with FIFO it is the first to go.',
  ],
  nodes: [n('api', 'API server', 'server', 0, 50), n('redis', 'Redis', 'cache', 65, 15, 'maxmemory reached?'), n('db', 'Database', 'db', 65, 85)],
  edges: edges('api-redis', 'api-db'),
  settings: [
    { name: 'policy', label: 'Eviction policy', type: 'select', options: POLICIES },
    { name: 'capacity', label: 'Capacity (keys)', type: 'number', default: '4', reset: true },
  ],
  init: (ctx: Ctx): EvictWorld => ({ redis: new MiniRedis(ctx.now, { maxKeys: num(ctx.settings.capacity, 4) }), hits: 0, misses: 0, evicted: [] }),
  view: (w, ctx) => {
    w.redis.policy = policyOf(ctx.settings.policy);
    const now = ctx.now();
    const order = [...w.redis.data.entries()].sort(([, a], [, b]) =>
      w.redis.policy === 'lru' ? a.last - b.last : w.redis.policy === 'lfu' ? a.hits - b.hits || a.last - b.last : a.created - b.created,
    );
    const entries: KvEntry[] = order.map(([key, e], idx) => ({
      key,
      value: e.v,
      meta: `${idx === 0 && w.redis.data.size >= w.redis.maxKeys ? '⬅ next to evict · ' : ''}used ${Math.round((now - e.last) / 1000)}s ago · ${e.hits} hits · added ${Math.round((now - e.created) / 1000)}s ago`,
      tone: idx === 0 && w.redis.data.size >= w.redis.maxKeys ? 'warn' : undefined,
    }));
    return {
      panels: [
        kv(`⚡ Redis (${w.redis.data.size}/${w.redis.maxKeys} keys, ${w.redis.policy.toUpperCase()})`, entries, 'Sorted by eviction order: the first key is evicted next.'),
        list('🗑️ Evicted keys', w.evicted.map((text, k) => ({ key: `${w.evicted.length - k}`, text, tone: 'warn' as const }))),
        stats('📊 Stats', { hits: w.hits, misses: w.misses, evictions: w.evicted.length }),
      ],
      nodes: { redis: { badge: `${w.redis.data.size}/${w.redis.maxKeys} keys`, tone: w.redis.data.size >= w.redis.maxKeys ? 'warn' : 'cache' } },
    };
  },
  actions: [
    {
      id: 'get',
      label: 'GET one key',
      kind: 'primary',
      fields: [{ name: 'key', label: 'Key', type: 'select', options: ['user:1', 'user:2', 'user:3', 'user:4', 'user:5', 'user:6', 'user:7', 'user:8'] }],
      run: (t, w, i, ctx) => {
        w.redis.policy = policyOf(i.policy);
        evictGet(t, w, i.key, ctx);
      },
    },
    {
      id: 'pattern',
      label: 'Run an access pattern',
      fields: [{ name: 'pattern', label: 'User ids, in order', default: '1 2 3 1 1 4 5 1 6 2' }],
      hint: 'Each number is a GET user:N.',
      run: (t, w, i, ctx) => {
        w.redis.policy = policyOf(i.policy);
        const ids = (i.pattern ?? '').split(/[\s,]+/).filter(Boolean).slice(0, 20);
        for (const id of ids) evictGet(t, w, `user:${id}`, ctx);
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* 3. Cache stampede                                                   */
/* ------------------------------------------------------------------ */

const USERS = ['u1', 'u2', 'u3', 'u4'];

interface StampedeWorld {
  redis: MiniRedis;
  dbQueries: number;
  lastBurst: number;
}

export const cacheStampede = defineLab({
  id: 'cache-stampede',
  title: 'Cache stampede (thundering herd)',
  category: 'Caching',
  topics: ['Caching', 'Redis', 'Failure modes'],
  summary: 'A popular key expires and many requests miss at the same moment. Without protection they all hit the database at once. A lock lets one request rebuild while the rest wait.',
  learn: [
    'A stampede happens when a hot key expires and many concurrent requests all rebuild it.',
    'Mutex fix: SET lock:key 1 NX EX 5. Only the request that gets OK rebuilds; others wait briefly and re-read the cache.',
    'Other fixes: refresh the key before it expires, add random jitter to TTLs so keys do not expire together, or serve stale data while one worker refreshes.',
  ],
  tryThis: ['Run the burst with protection "none" and count DB queries.', 'Switch to "mutex lock" and run it again.'],
  nodes: [
    ...USERS.map((id, k) => n(id, `User ${'ABCD'[k]}`, 'user', 0, 8 + k * 28)),
    n('api', 'API servers', 'server', 42, 50, '4 concurrent requests'),
    n('redis', 'Redis', 'cache', 88, 12),
    n('db', 'Database', 'db', 88, 88, 'heavy query: 300 ms'),
  ],
  edges: edges(...USERS.map((u) => `${u}-api`), 'api-redis', 'api-db'),
  settings: [{ name: 'protection', label: 'Protection', type: 'select', options: ['none', 'mutex lock (SET NX)'] }],
  init: (ctx: Ctx): StampedeWorld => {
    const redis = new MiniRedis(ctx.now);
    redis.set('trending', '["post:91","post:12","post:7"]', 60);
    return { redis, dbQueries: 0, lastBurst: 0 };
  },
  view: (w) => ({
    panels: [
      kv('⚡ Redis', w.redis.entries()),
      stats('📊 Database load', { 'DB queries in last burst': w.lastBurst, 'DB queries total': w.dbQueries }, { 'DB queries in last burst': w.lastBurst > 1 ? 'err' : 'ok' }),
    ],
    nodes: { db: { badge: w.lastBurst > 1 ? `🔥 ${w.lastBurst} identical heavy queries` : `${w.dbQueries} queries`, tone: w.lastBurst > 1 ? 'err' : 'db' } },
  }),
  tick: (w) => {
    w.redis.sweep();
  },
  actions: [
    {
      id: 'burst',
      label: 'Hot key expires + 4 users request it',
      kind: 'primary',
      run: (t, w, i) => {
        const value = '["post:91","post:12","post:7"]';
        w.redis.del('trending');
        w.lastBurst = 0;
        t.work('redis', '"trending" TTL expired', { tone: 'warn', caption: 'The popular key "trending" just expired. Many users are reading it every second.' });
        t.many(
          USERS.map((u) => [u, 'api', 'GET /trending'] as PacketSpec),
          { ms: WAN, caption: '4 users ask for the trending page at the same moment.' },
        );
        t.many(
          USERS.map(() => ['api', 'redis', 'GET trending', 'cache', '(nil)'] as PacketSpec),
          { ms: LAN, tone: 'cache', caption: 'All 4 cache reads miss, because nobody has rebuilt the key yet.' },
        );
        if (i.protection === 'none') {
          w.lastBurst = 4;
          w.dbQueries += 4;
          t.many(
            USERS.map(() => ['api', 'db', 'heavy SELECT', 'db', 'rows'] as PacketSpec),
            {
              ms: 900,
              tone: 'err',
              caption: 'Thundering herd: all 4 requests run the same expensive query at once. They compete for CPU, so each takes longer. With 10,000 users this can take the database down.',
            },
          );
          w.redis.set('trending', value, 60);
          t.many(USERS.map(() => ['api', 'redis', 'SET trending EX 60', 'cache', 'OK'] as PacketSpec), { ms: LAN, tone: 'cache', caption: 'All 4 write the same value back. 3 of those writes were wasted.' });
        } else {
          t.many(
            USERS.map((_, k) => ['api', 'redis', 'SET lock:trending NX EX 5', 'cache', k === 0 ? 'OK' : '(nil)'] as PacketSpec),
            { ms: LAN, tone: 'cache', caption: 'Each request tries to take a lock with SET NX (only set if Not eXists). Exactly one gets OK.' },
          );
          w.redis.set('lock:trending', '1', 5);
          w.lastBurst = 1;
          w.dbQueries += 1;
          t.call('api', 'db', 'heavy SELECT (lock holder only)', 'rows', { tone: 'db', ms: 300, caption: 'Only the lock holder queries the database. The other 3 wait about 50 ms and retry the cache.' });
          w.redis.set('trending', value, 60);
          w.redis.del('lock:trending');
          t.call('api', 'redis', 'SET trending EX 60; DEL lock', 'OK', { tone: 'cache', ms: LAN });
          t.many(
            [1, 2, 3].map(() => ['api', 'redis', 'GET trending (retry)', 'cache', 'HIT'] as PacketSpec),
            { ms: LAN, tone: 'cache', caption: 'The waiting requests re-read the cache and now get a HIT.' },
          );
        }
        t.many(
          USERS.map((u) => ['api', u, '200 OK'] as PacketSpec),
          { ms: WAN, caption: `All users get the page. The database ran ${w.lastBurst} heavy quer${w.lastBurst === 1 ? 'y' : 'ies'}.` },
        );
      },
    },
    {
      id: 'warm',
      label: 'Warm the cache (SET trending EX 60)',
      kind: 'ghost',
      run: (t, w) => {
        w.redis.set('trending', '["post:91","post:12","post:7"]', 60);
        t.call('api', 'redis', 'SET trending … EX 60', 'OK', { tone: 'cache', ms: LAN });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* 4. HTTP caching in the browser                                      */
/* ------------------------------------------------------------------ */

interface Resource {
  size: number;
  version: number;
  cc: string;
  maxAge: number;
  etag: boolean;
}
interface BrowserEntry {
  etag: string;
  storedAt: number;
  maxAge: number;
  version: number;
}
interface HttpCacheWorld {
  server: Record<string, Resource>;
  cache: Map<string, BrowserEntry>;
  bytes: number;
  requests: number;
  fromCache: number;
  notModified: number;
}

const etagOf = (r: Resource) => `"v${r.version}"`;

export const httpCaching = defineLab({
  id: 'http-caching',
  title: 'HTTP caching: Cache-Control, ETag, 304',
  category: 'Caching',
  topics: ['HTTP Caching', 'Client side caching', 'What is HTTP?'],
  summary: 'The browser keeps its own cache. Response headers decide whether it can reuse a copy without asking (max-age), must check first (ETag → 304), or must never store it (no-store).',
  learn: [
    'Cache-Control: max-age=30 lets the browser reuse the response for 30 s without any network request.',
    'ETag is a version fingerprint. The browser sends If-None-Match; if nothing changed the server replies 304 Not Modified with no body.',
    'no-cache does not mean "do not cache". It means "store it, but check with the server before using it".',
    'no-store means never keep it: use it for sensitive data such as bank balances.',
    'Static files often use long max-age plus a versioned filename (app.3f9a.js) so a deploy changes the URL.',
  ],
  tryThis: [
    'GET /logo.png twice: the second one costs 0 bytes. Wait 30 s (or ⏩ +60 s) and GET again.',
    'GET /api/profile twice: the second is a 304. Publish a new version, then GET: 200 with the new body.',
    'GET /api/balance twice: it is never stored.',
  ],
  nodes: [n('browser', 'Browser', 'browser', 0, 60, 'your tab'), n('bcache', 'Browser HTTP cache', 'cache', 35, 10, 'disk / memory'), n('server', 'Web server', 'server', 92, 60)],
  edges: edges('browser-bcache', 'browser-server'),
  init: (): HttpCacheWorld => ({
    server: {
      '/logo.png': { size: 48000, version: 1, cc: 'public, max-age=30', maxAge: 30, etag: true },
      '/api/profile': { size: 2400, version: 1, cc: 'no-cache', maxAge: 0, etag: true },
      '/api/balance': { size: 300, version: 1, cc: 'no-store', maxAge: 0, etag: false },
    },
    cache: new Map(),
    bytes: 0,
    requests: 0,
    fromCache: 0,
    notModified: 0,
  }),
  view: (w) => ({
    panels: [
      kv(
        '🧠 Browser cache',
        [...w.cache.entries()].map(([path, e]) => ({
          key: path,
          value: `ETag ${e.etag} · body v${e.version}`,
          expiresAt: e.maxAge ? e.storedAt + e.maxAge * 1000 : undefined,
          ttlTotal: e.maxAge ? e.maxAge * 1000 : undefined,
          meta: e.maxAge ? `fresh for max-age=${e.maxAge}s, then must revalidate` : 'no-cache: always revalidate before use',
        })),
        'When the countdown ends the copy is stale but kept: the browser revalidates with If-None-Match.',
      ),
      objTable(
        '🖥️ Server resources',
        Object.entries(w.server).map(([path, r]) => ({ path, 'Cache-Control': r.cc, ETag: r.etag ? etagOf(r) : '—', size: fmtBytes(r.size) })),
        'path',
      ),
      stats('📊 Network', { 'bytes downloaded': fmtBytes(w.bytes), 'requests to server': w.requests, 'served from cache': w.fromCache, '304 responses': w.notModified }),
    ],
  }),
  actions: [
    {
      id: 'get',
      label: 'Browser: GET resource',
      kind: 'primary',
      fields: [{ name: 'path', label: 'Resource', type: 'select', options: ['/logo.png', '/api/profile', '/api/balance'] }],
      run: (t, w, i, ctx) => {
        const path = i.path;
        const res = w.server[path];
        const entry = w.cache.get(path);
        const now = ctx.now();
        const age = entry ? Math.round((now - entry.storedAt) / 1000) : 0;
        const fresh = !!entry && entry.maxAge > 0 && age < entry.maxAge;
        t.call('browser', 'bcache', `lookup ${path}`, entry ? (fresh ? 'fresh copy' : 'stale copy') : 'not cached', {
          tone: 'cache',
          ms: 1,
          caption: entry
            ? fresh
              ? `Found a copy stored ${age}s ago with max-age=${entry.maxAge}. It is still fresh.`
              : `Found a copy, but it must be revalidated (${entry.maxAge ? `age ${age}s ≥ max-age ${entry.maxAge}s` : 'Cache-Control: no-cache'}).`
            : 'Nothing cached for this URL.',
        });
        if (fresh) {
          w.fromCache++;
          t.work('browser', 'use cached copy · 0 bytes', { tone: 'ok', caption: 'The browser uses its copy and sends no request at all. This is the fastest possible response.' });
          return;
        }
        const headers = [`GET ${path} HTTP/2`, 'Host: shop.example'];
        if (entry) headers.push(`If-None-Match: ${entry.etag}`);
        w.requests++;
        t.send('browser', 'server', entry ? `GET ${path} · If-None-Match` : `GET ${path}`, { ms: 30, detail: headers.join('\n') });
        if (entry && res.etag && entry.etag === etagOf(res)) {
          w.notModified++;
          w.bytes += 200;
          entry.storedAt = now;
          t.reply('server', 'browser', '304 Not Modified', {
            ms: 30,
            detail: `HTTP/2 304 Not Modified\nETag: ${etagOf(res)}\nCache-Control: ${res.cc}\n\n(no body)`,
            caption: 'The ETag matches, so the server sends only headers. The browser reuses its stored body and saves the download.',
          });
          return;
        }
        w.bytes += res.size;
        t.reply('server', 'browser', `200 OK · ${fmtBytes(res.size)}`, {
          ms: 30 + Math.round(res.size / 2000),
          detail: `HTTP/2 200 OK\nCache-Control: ${res.cc}${res.etag ? `\nETag: ${etagOf(res)}` : ''}\nContent-Length: ${res.size}\n\n<body v${res.version}>`,
          caption: entry ? 'The resource changed (new ETag), so the full body is downloaded again.' : 'Full response with body.',
        });
        if (res.cc === 'no-store') {
          t.work('browser', 'no-store → do not keep it', { tone: 'warn', caption: 'Cache-Control: no-store. The browser must not store this response. Every view downloads it again.' });
          return;
        }
        w.cache.set(path, { etag: etagOf(res), storedAt: now, maxAge: res.maxAge, version: res.version });
        t.call('browser', 'bcache', `store ${path}`, 'stored', { tone: 'cache', ms: 1, caption: `Stored with ETag ${etagOf(res)}${res.maxAge ? ` and max-age=${res.maxAge}` : ''}.` });
      },
    },
    {
      id: 'publish',
      label: 'Server: publish new version',
      fields: [{ name: 'path', label: 'Resource', type: 'select', options: ['/logo.png', '/api/profile'] }],
      run: (t, w, i) => {
        w.server[i.path].version++;
        t.work('server', `${i.path} → ${etagOf(w.server[i.path])}`, {
          caption: `The server now has a new version, so the ETag changed. Browsers with a fresh max-age copy will not notice until it goes stale.`,
        });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* 5. CDN                                                              */
/* ------------------------------------------------------------------ */

const CITIES = [
  { id: 'mum', city: 'Mumbai', rtt: 220 },
  { id: 'ny', city: 'New York', rtt: 15 },
  { id: 'lon', city: 'London', rtt: 80 },
];

interface CdnWorld {
  version: Record<string, number>;
  caches: Record<string, Map<string, { version: number; exp: number }>>;
  originHits: number;
  edgeHits: number;
  last: Record<string, string>;
}

export const cdn = defineLab({
  id: 'cdn',
  title: 'CDN edge caching',
  category: 'Caching',
  topics: ['CDN', 'Caching', 'What is hosting?'],
  summary: 'Users talk to the nearest CDN edge instead of the faraway origin. The first request in each city is slow (MISS); the next ones are served locally (HIT) until the TTL ends or you purge.',
  learn: [
    'A CDN stores copies of responses in many cities (points of presence). Latency drops because the data travels a shorter distance.',
    'Each edge has its own cache. A HIT in New York does not help Mumbai.',
    'After a deploy, edges keep serving the old file until the TTL ends. Fix it with a purge/invalidation, or with versioned filenames (app.v2.js).',
    'The origin is protected: most traffic never reaches it.',
  ],
  tryThis: [
    'Request /app.js from Mumbai twice and compare the response times.',
    'Deploy a new /app.js, then request it from a city that has it cached: you still get the old version.',
    'Purge the CDN and request again.',
  ],
  nodes: [
    ...CITIES.map((c, k) => n(`u_${c.id}`, `User · ${c.city}`, 'user', 0, 10 + k * 40)),
    ...CITIES.map((c, k) => n(`e_${c.id}`, `Edge · ${c.city}`, 'cdn', 42, 10 + k * 40, 'CDN point of presence')),
    n('origin', 'Origin server', 'server', 92, 50, 'Virginia, USA'),
  ],
  edges: edges(...CITIES.map((c) => `u_${c.id}-e_${c.id}`), ...CITIES.map((c) => `e_${c.id}-origin`)),
  settings: [{ name: 'ttl', label: 'Edge TTL (seconds)', type: 'number', default: '60' }],
  init: (): CdnWorld => ({
    version: { '/app.js': 1, '/video.mp4': 1, '/index.html': 1 },
    caches: { mum: new Map(), ny: new Map(), lon: new Map() },
    originHits: 0,
    edgeHits: 0,
    last: {},
  }),
  view: (w, ctx) => {
    const now = ctx.now();
    const entries: KvEntry[] = [];
    for (const c of CITIES)
      for (const [path, e] of w.caches[c.id])
        if (e.exp > now)
          entries.push({
            key: `${c.city} ${path}`,
            value: `v${e.version}${e.version < w.version[path] ? '  ⚠ stale: origin has v' + w.version[path] : ''}`,
            expiresAt: e.exp,
            ttlTotal: num(ctx.settings.ttl, 60) * 1000,
            tone: e.version < w.version[path] ? 'warn' : undefined,
          });
    return {
      panels: [
        kv('🌍 Edge caches', entries),
        objTable('🖥️ Origin files', Object.entries(w.version).map(([path, v]) => ({ path, version: `v${v}` })), 'path'),
        stats('📊 Traffic', { 'edge hits': w.edgeHits, 'origin requests': w.originHits, ...Object.fromEntries(CITIES.map((c) => [`last ${c.city}`, w.last[c.id] ?? '—'])) }),
      ],
      nodes: Object.fromEntries(CITIES.map((c) => [`e_${c.id}`, { badge: `${[...w.caches[c.id].values()].filter((e) => e.exp > now).length} cached`, tone: 'cache' as const }])),
    };
  },
  actions: [
    {
      id: 'req',
      label: 'Request a file',
      kind: 'primary',
      fields: [
        { name: 'city', label: 'User in', type: 'select', options: CITIES.map((c) => c.city) },
        { name: 'path', label: 'File', type: 'select', options: ['/app.js', '/video.mp4', '/index.html'] },
      ],
      run: (t, w, i, ctx) => {
        const c = CITIES.find((x) => x.city === i.city) ?? CITIES[0];
        const u = `u_${c.id}`;
        const e = `e_${c.id}`;
        const cache = w.caches[c.id];
        const hit = cache.get(i.path);
        t.send(u, e, `GET ${i.path}`, { ms: 8, caption: `DNS sends the user in ${c.city} to the nearest edge server, only a few milliseconds away.` });
        if (hit && hit.exp > ctx.now()) {
          w.edgeHits++;
          const stale = hit.version < w.version[i.path];
          w.last[c.id] = `HIT ${t.elapsed + 8} ms`;
          t.reply(e, u, `200 OK · X-Cache: HIT (v${hit.version})`, {
            ms: 8,
            tone: stale ? 'warn' : 'ok',
            caption: stale
              ? `HIT, but this is the OLD v${hit.version}. The origin already has v${w.version[i.path]}. The edge will not know until its TTL ends or you purge.`
              : `Served by the ${c.city} edge in ${t.elapsed + 8} ms. The origin was not contacted.`,
          });
          return;
        }
        t.work(e, 'MISS', { tone: 'warn', caption: `The ${c.city} edge has no fresh copy, so it must fetch from the origin in Virginia.` });
        w.originHits++;
        t.call(e, 'origin', `GET ${i.path}`, `200 v${w.version[i.path]}`, {
          ms: c.rtt * 2,
          caption: `Round trip ${c.city} ↔ Virginia ≈ ${c.rtt * 2} ms. This is the cost the CDN saves on later requests.`,
        });
        const ttl = num(i.ttl, 60);
        cache.set(i.path, { version: w.version[i.path], exp: ctx.now() + ttl * 1000 });
        w.last[c.id] = `MISS ${t.elapsed + 8} ms`;
        t.reply(e, u, `200 OK · X-Cache: MISS`, { ms: 8, caption: `The edge stores the file for ${ttl} s and returns it. Total ${t.elapsed + 8} ms.` });
      },
    },
    {
      id: 'deploy',
      label: 'Deploy a new version to origin',
      fields: [{ name: 'path', label: 'File', type: 'select', options: ['/app.js', '/video.mp4', '/index.html'] }],
      run: (t, w, i) => {
        w.version[i.path]++;
        t.work('origin', `${i.path} is now v${w.version[i.path]}`, { caption: 'The origin has the new file, but edges still hold the old copy.' });
      },
    },
    {
      id: 'purge',
      label: 'Purge the CDN (all edges)',
      kind: 'ghost',
      run: (t, w) => {
        for (const c of CITIES) w.caches[c.id].clear();
        t.many(
          CITIES.map((c) => ['origin', `e_${c.id}`, 'PURGE /*', 'warn'] as PacketSpec),
          { caption: 'An invalidation request tells every edge to drop its copies. The next requests are MISSes.' },
        );
      },
    },
  ],
});

export const cachingLabs = [cacheAside, cacheEviction, cacheStampede, httpCaching, cdn];
