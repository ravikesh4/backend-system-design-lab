import { code, kv, list, stats } from '../engine/panels';
import { MiniRedis } from '../engine/sim/redis';
import { SqlDb, timed } from '../engine/sim/sql';
import { bytes, fmtBytes, fmtMs, hmacSha256, num, rid, toHex } from '../engine/sim/util';
import type { Tracer } from '../engine/tracer';
import { defineLab, type Ctx, type ListItem } from '../engine/types';
import { edges, LAN, n, WAN } from './common';

const STATUS: Record<number, string> = {
  200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
  404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 422: 'Unprocessable Entity', 429: 'Too Many Requests',
  500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable',
};
export const status = (c: number) => `${c} ${STATUS[c] ?? ''}`.trim();

/* ------------------------------------------------------------------ */
/* REST CRUD                                                           */
/* ------------------------------------------------------------------ */

const OPENAPI = `paths:
  /users:
    get:   { summary: List users,  responses: { 200: User[] } }
    post:
      requestBody: { $ref: NewUser }
      responses: { 201: User, 400: ValidationError, 409: EmailTaken }
  /users/{id}:
    get:    { responses: { 200: User, 404: NotFound } }
    patch:  { responses: { 200: User, 400, 404 } }
    delete: { responses: { 204: empty, 404: NotFound } }
components:
  NewUser:
    name:  { type: string, minLength: 2, maxLength: 40 }
    email: { type: string, format: email }`;

interface RestWorld {
  db: SqlDb;
  counts: Record<string, number>;
  last: string;
}

function respond(t: Tracer, w: RestWorld, req: string, code: number, body?: unknown, caption?: string) {
  w.counts[String(code)] = (w.counts[String(code)] ?? 0) + 1;
  const json = body === undefined ? '' : JSON.stringify(body, null, 2);
  w.last = `${req}\n\n──── response ────\nHTTP/1.1 ${status(code)}\n${body === undefined ? '' : 'Content-Type: application/json\n'}\n${json}`;
  t.reply('api', 'client', status(code), { ms: WAN, detail: json || '(no body)', caption: caption ?? status(code) });
}

function validate(name: string | undefined, email: string | undefined, partial: boolean): string[] {
  const errs: string[] = [];
  if (!partial || name !== undefined) if (!name || name.trim().length < 2 || name.length > 40) errs.push('name must be 2-40 characters');
  if (!partial || email !== undefined) if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.push('email must be a valid address');
  return errs;
}

export const restCrud = defineLab({
  id: 'rest-crud',
  title: 'REST API: CRUD, status codes, validation',
  category: 'APIs',
  topics: ['REST', 'JSON APIs', 'What is HTTP?', 'Open API Specs', 'Relational databases'],
  summary: 'A real REST API over a real SQLite table. Create, read, update and delete users and see the exact SQL, the HTTP status code and the JSON for every request.',
  learn: [
    'REST maps resources to URLs (/users, /users/2) and actions to HTTP methods: GET reads, POST creates, PATCH/PUT updates, DELETE removes.',
    '2xx = success (201 Created returns the new resource, 204 has no body). 4xx = the client made a mistake. 5xx = the server failed.',
    'Validate input at the edge and return 400 with a clear message. Let the database enforce invariants too (UNIQUE email → 409 Conflict).',
    'Always use parameterized SQL (the ? placeholders), never string concatenation.',
    'An OpenAPI document describes every endpoint, input and response so clients and docs can be generated from it.',
  ],
  tryThis: [
    'POST a user, then GET /users to see the new row.',
    'POST with the same email again: 409 Conflict from the UNIQUE constraint.',
    'POST with email "nope": 400 Bad Request, nothing written.',
    'GET /users/99: 404. DELETE /users/2: 204.',
  ],
  nodes: [n('client', 'API client', 'client', 0, 50, 'fetch() / Postman'), n('api', 'REST API', 'server', 48, 50, 'Express router'), n('db', 'Database', 'db', 96, 50, 'SQLite')],
  edges: edges('client-api', 'api-db'),
  init: (): RestWorld => ({
    db: new SqlDb(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
      INSERT INTO users (name, email, created_at) VALUES ('Asha Rao','asha@example.com','2026-01-10'), ('Ben Okafor','ben@example.com','2026-01-12'), ('Chen Wei','chen@example.com','2026-02-01');`),
    counts: {},
    last: '(no request yet)',
  }),
  view: (w) => ({
    panels: [
      w.db.panel('users', { title: '🗄️ users table' }),
      code('📨 Last HTTP exchange', w.last),
      stats('📊 Status codes returned', Object.keys(w.counts).length ? w.counts : { none: 0 }),
      code('📜 OpenAPI spec (excerpt)', OPENAPI),
    ],
  }),
  actions: [
    {
      id: 'create',
      label: 'POST /users',
      kind: 'primary',
      fields: [
        { name: 'name', label: 'name', default: 'Dara Singh' },
        { name: 'email', label: 'email', default: 'dara@example.com' },
      ],
      run: (t, w, i) => {
        const body = { name: i.name, email: i.email };
        const req = `POST /users HTTP/1.1\nContent-Type: application/json\n\n${JSON.stringify(body, null, 2)}`;
        t.send('client', 'api', 'POST /users', { ms: WAN, detail: req });
        const errs = validate(i.name, i.email, false);
        if (errs.length) {
          t.work('api', 'validate ✖', { tone: 'warn', caption: `The request body breaks the schema: ${errs.join('; ')}. The database is never touched.` });
          respond(t, w, req, 400, { error: 'validation_failed', details: errs });
          return;
        }
        t.work('api', 'validate against schema ✔', { caption: 'The body matches the NewUser schema from the OpenAPI spec.' });
        const sql = 'INSERT INTO users (name, email, created_at) VALUES (?, ?, ?)';
        const params = [i.name.trim(), i.email.trim().toLowerCase(), new Date().toISOString().slice(0, 10)];
        try {
          const r = w.db.run(sql, params);
          t.call('api', 'db', 'INSERT INTO users …', `OK id=${r.lastId}`, { tone: 'db', ms: 30, detail: `${sql}\n-- params ${JSON.stringify(params)}` });
          const row = w.db.peek('SELECT * FROM users WHERE id = ?', [r.lastId])[0];
          respond(t, w, req, 201, row, `Created. The response includes the new resource and a Location: /users/${r.lastId} header.`);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          t.call('api', 'db', 'INSERT INTO users …', 'UNIQUE constraint failed', { tone: 'db', backTone: 'err', ms: 30, detail: `${sql}\n-- params ${JSON.stringify(params)}\n\nSQLite error: ${msg}` });
          respond(t, w, req, 409, { error: 'email_taken', message: `${params[1]} is already registered` }, 'The database rejected a duplicate email. The API translates that into 409 Conflict.');
        }
      },
    },
    {
      id: 'list',
      label: 'GET /users',
      run: (t, w) => {
        const req = 'GET /users HTTP/1.1';
        t.send('client', 'api', 'GET /users', { ms: WAN });
        const rows = w.db.all('SELECT * FROM users ORDER BY id');
        t.call('api', 'db', 'SELECT * FROM users ORDER BY id', `${rows.length} rows`, { tone: 'db', ms: 20 });
        respond(t, w, req, 200, rows);
      },
    },
    {
      id: 'get',
      label: 'GET /users/:id',
      fields: [{ name: 'id', label: 'id', type: 'number', default: '1' }],
      run: (t, w, i) => {
        const id = num(i.id, 1);
        const req = `GET /users/${id} HTTP/1.1`;
        t.send('client', 'api', `GET /users/${id}`, { ms: WAN });
        const row = w.db.get('SELECT * FROM users WHERE id = ?', [id]);
        t.call('api', 'db', 'SELECT * FROM users WHERE id = ?', row ? '1 row' : '0 rows', { tone: 'db', ms: 15, detail: `SELECT * FROM users WHERE id = ?\n-- params [${id}]` });
        if (row) respond(t, w, req, 200, row);
        else respond(t, w, req, 404, { error: 'not_found' }, 'No such user: 404 Not Found.');
      },
    },
    {
      id: 'patch',
      label: 'PATCH /users/:id',
      fields: [
        { name: 'id', label: 'id', type: 'number', default: '1' },
        { name: 'name', label: 'new name', default: 'Asha R.' },
      ],
      run: (t, w, i) => {
        const id = num(i.id, 1);
        const req = `PATCH /users/${id} HTTP/1.1\nContent-Type: application/json\n\n{"name": "${i.name}"}`;
        t.send('client', 'api', `PATCH /users/${id}`, { ms: WAN, detail: req });
        const errs = validate(i.name, undefined, true);
        if (errs.length) {
          t.work('api', 'validate ✖', { tone: 'warn' });
          respond(t, w, req, 400, { error: 'validation_failed', details: errs });
          return;
        }
        const r = w.db.run('UPDATE users SET name = ? WHERE id = ?', [i.name, id]);
        t.call('api', 'db', 'UPDATE users SET name = ? WHERE id = ?', `${r.changes} row changed`, { tone: 'db', ms: 25 });
        if (!r.changes) respond(t, w, req, 404, { error: 'not_found' });
        else respond(t, w, req, 200, w.db.peek('SELECT * FROM users WHERE id = ?', [id])[0], 'PATCH changes only the fields you send. PUT would replace the whole resource.');
      },
    },
    {
      id: 'delete',
      label: 'DELETE /users/:id',
      kind: 'ghost',
      fields: [{ name: 'id', label: 'id', type: 'number', default: '2' }],
      run: (t, w, i) => {
        const id = num(i.id, 2);
        const req = `DELETE /users/${id} HTTP/1.1`;
        t.send('client', 'api', `DELETE /users/${id}`, { ms: WAN });
        const r = w.db.run('DELETE FROM users WHERE id = ?', [id]);
        t.call('api', 'db', 'DELETE FROM users WHERE id = ?', `${r.changes} row deleted`, { tone: 'db', ms: 25 });
        if (r.changes) respond(t, w, req, 204, undefined, '204 No Content: it worked and there is nothing to return.');
        else respond(t, w, req, 404, { error: 'not_found' });
      },
    },
    {
      id: 'badmethod',
      label: 'DELETE /users (whole collection)',
      kind: 'ghost',
      run: (t, w) => {
        const req = 'DELETE /users HTTP/1.1';
        t.send('client', 'api', 'DELETE /users', { ms: WAN });
        t.work('api', 'no route for DELETE /users', { tone: 'warn' });
        respond(t, w, req, 405, { error: 'method_not_allowed', allow: 'GET, POST' }, '405 Method Not Allowed with an Allow header listing what is supported.');
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* GraphQL vs REST                                                     */
/* ------------------------------------------------------------------ */

interface GqlWorld {
  db: SqlDb;
  rows: Record<string, string | number>[];
  last: Record<string, string | number>;
  lastBody: string;
}

const RTT = 120;

export const graphqlVsRest = defineLab({
  id: 'graphql-vs-rest',
  title: 'GraphQL vs REST: round trips and over-fetching',
  category: 'APIs',
  topics: ['GraphQL', 'REST', 'JSON APIs'],
  summary: 'A mobile profile screen needs a name, an avatar, the last 3 post titles and a follower count. REST needs three requests that return far more than needed. GraphQL asks for exactly those fields in one request.',
  learn: [
    'Over-fetching: REST endpoints return fixed shapes, so clients download fields they never show.',
    'Under-fetching: one screen often needs several REST calls, and on mobile every round trip costs ~100 ms or more.',
    'GraphQL lets the client describe the shape it needs. The server runs a resolver per field, possibly in parallel.',
    'Trade-offs: GraphQL makes HTTP caching harder (everything is POST /graphql), and resolvers can cause N+1 queries unless you batch them (DataLoader).',
  ],
  tryThis: ['Load the screen via REST and note round trips and bytes.', 'Load it via GraphQL and compare the stats table.'],
  nodes: [n('app', 'Mobile app', 'mobile', 0, 50, `4G · ${RTT} ms RTT`), n('api', 'API server', 'server', 50, 50, 'REST + /graphql'), n('db', 'Database', 'db', 96, 50)],
  edges: edges('app-api', 'api-db'),
  settings: [{ name: 'fields', label: 'GraphQL query asks for', type: 'select', options: ['name, avatar, 3 post titles, follower count', 'name only'] }],
  init: (): GqlWorld => {
    const db = new SqlDb(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, username TEXT, email TEXT, avatar TEXT, bio TEXT, location TEXT, website TEXT, phone TEXT, created_at TEXT, settings_json TEXT);
      CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INT, title TEXT, body TEXT, likes INT, created_at TEXT);
      CREATE TABLE follows (follower_id INT, followee_id INT);
      INSERT INTO users VALUES (1,'Asha Rao','asha','asha@example.com','https://cdn.example/a.png','Backend engineer. Coffee. Distributed systems.','Pune, India','https://asha.dev','+91-9800000000','2024-03-01','{"theme":"dark","emails":true,"lang":"en"}');`);
    for (let k = 1; k <= 8; k++)
      db.run('INSERT INTO posts (user_id, title, body, likes, created_at) VALUES (1, ?, ?, ?, ?)', [`Post ${k}: notes on caching`, 'Lorem ipsum dolor sit amet, '.repeat(12), k * 7, `2026-0${1 + (k % 8)}-01`]);
    for (let k = 2; k <= 41; k++) {
      db.run('INSERT INTO users (id, name, username, avatar) VALUES (?, ?, ?, ?)', [k, `Follower ${k}`, `f${k}`, `https://cdn.example/${k}.png`]);
      db.run('INSERT INTO follows VALUES (?, 1)', [k]);
    }
    return { db, rows: [], last: {}, lastBody: '' };
  },
  view: (w) => ({
    panels: [
      {
        kind: 'table',
        title: '📊 Comparison',
        columns: ['approach', 'round trips', 'bytes downloaded', 'time', 'fields used / sent'],
        rows: w.rows.map((r) => [r.approach, r.trips, r.bytes, r.time, r.fields]),
        keys: w.rows.map((r) => String(r.approach)),
        wide: true,
      },
      code('📦 Last response body', w.lastBody || '(none yet)'),
    ],
  }),
  actions: [
    {
      id: 'rest',
      label: 'Load profile screen via REST',
      kind: 'primary',
      run: (t, w) => {
        let total = 0;
        let sentFields = 0;
        const calls: [string, string, unknown[]][] = [
          ['/users/1', 'SELECT * FROM users WHERE id = 1', []],
          ['/users/1/posts', 'SELECT * FROM posts WHERE user_id = 1', []],
          ['/users/1/followers', 'SELECT u.* FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.followee_id = 1', []],
        ];
        const start = t.elapsed;
        calls.forEach(([path, sql], k) => {
          t.send('app', 'api', `GET ${path}`, { ms: RTT / 2, caption: k ? 'The app needs another request because the first response did not include this data.' : 'Request 1: the user.' });
          const rows = w.db.all(sql);
          t.call('api', 'db', sql.split(' WHERE')[0], `${rows.length} row(s)`, { tone: 'db', ms: 8, detail: sql });
          const body = k === 0 ? rows[0] : rows;
          const b = bytes(JSON.stringify(body));
          total += b;
          sentFields += (k === 0 ? 1 : rows.length) * Object.keys(rows[0] ?? {}).length;
          w.lastBody = JSON.stringify(body, null, 2).slice(0, 1500);
          t.reply('api', 'app', `200 OK · ${fmtBytes(b)}`, {
            ms: RTT / 2,
            detail: JSON.stringify(body, null, 2).slice(0, 800),
            caption:
              k === 0
                ? 'The full user: email, phone, settings… The screen only needs name and avatar (over-fetching).'
                : k === 1
                  ? 'All 8 posts with full bodies. The screen shows only 3 titles.'
                  : '40 follower objects, just to show a number.',
          });
        });
        w.rows = w.rows.filter((r) => r.approach !== 'REST');
        w.rows.push({ approach: 'REST', trips: 3, bytes: fmtBytes(total), time: fmtMs(t.elapsed - start), fields: `6 / ${sentFields}` });
      },
    },
    {
      id: 'gql',
      label: 'Load profile screen via GraphQL',
      run: (t, w, i) => {
        const full = i.fields.startsWith('name,');
        const query = full
          ? 'query Profile {\n  user(id: 1) {\n    name\n    avatar\n    posts(last: 3) { title }\n    followersCount\n  }\n}'
          : 'query Profile {\n  user(id: 1) { name }\n}';
        const start = t.elapsed;
        t.send('app', 'api', 'POST /graphql', { ms: RTT / 2, detail: query, caption: 'One request that describes exactly the fields the screen needs.' });
        t.work('api', 'parse + validate query', { ms: 1, caption: 'The server checks the query against its schema (types, fields, arguments) before running anything.' });
        const user = w.db.get(`SELECT ${full ? 'name, avatar' : 'name'} FROM users WHERE id = 1`);
        let data: Record<string, unknown> = { ...user };
        if (full) {
          const posts = w.db.all('SELECT title FROM posts WHERE user_id = 1 ORDER BY id DESC LIMIT 3');
          const cnt = w.db.get('SELECT COUNT(*) AS c FROM follows WHERE followee_id = 1');
          data = { ...data, posts, followersCount: cnt?.c };
          t.many(
            [
              ['api', 'db', 'user resolver', 'db', '1 row'],
              ['api', 'db', 'posts resolver', 'db', '3 rows'],
              ['api', 'db', 'followersCount', 'db', 'COUNT = 40'],
            ],
            { ms: 8, tone: 'db', caption: 'Each field has a resolver. Independent resolvers run in parallel and select only what was asked.', detail: 'SELECT name, avatar FROM users WHERE id = 1\nSELECT title FROM posts WHERE user_id = 1 ORDER BY id DESC LIMIT 3\nSELECT COUNT(*) FROM follows WHERE followee_id = 1' },
          );
        } else t.call('api', 'db', 'user resolver', '1 row', { tone: 'db', ms: 8 });
        const body = { data: { user: data } };
        const b = bytes(JSON.stringify(body));
        w.lastBody = JSON.stringify(body, null, 2);
        t.reply('api', 'app', `200 OK · ${fmtBytes(b)}`, { ms: RTT / 2, detail: w.lastBody, caption: 'Exactly the requested shape, in one round trip.' });
        const label = full ? 'GraphQL' : 'GraphQL (name only)';
        w.rows = w.rows.filter((r) => r.approach !== label);
        w.rows.push({ approach: label, trips: 1, bytes: fmtBytes(b), time: fmtMs(t.elapsed - start), fields: full ? '6 / 6' : '1 / 1' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* gRPC + Protobuf                                                     */
/* ------------------------------------------------------------------ */

function varint(v: number): number[] {
  const out: number[] = [];
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return out;
}
function protoString(field: number, s: string): number[] {
  const b = [...new TextEncoder().encode(s)];
  return [(field << 3) | 2, ...varint(b.length), ...b];
}
const protoInt = (field: number, v: number) => [(field << 3) | 0, ...varint(v)];
const hex = (b: number[]) => b.map((x) => x.toString(16).padStart(2, '0')).join(' ');

const PROTO = `syntax = "proto3";

service Inventory {
  rpc Reserve (ReserveRequest) returns (ReserveReply);
  rpc WatchStock (StockQuery) returns (stream StockUpdate);
}

message ReserveRequest {
  string sku          = 1;
  int32  quantity     = 2;
  int32  warehouse_id = 3;
}
message ReserveReply {
  bool   ok        = 1;
  int32  remaining = 2;
}`;

interface GrpcWorld {
  stock: number;
  cmp: Record<string, string>;
}

export const grpcLab = defineLab({
  id: 'grpc',
  title: 'gRPC + Protobuf vs JSON',
  category: 'APIs',
  topics: ['gRPC', 'JSON APIs', 'Microservices'],
  summary: 'Two services exchange the same message. JSON sends field names as text; Protobuf sends compact binary using field numbers from a shared .proto contract, over one HTTP/2 connection that also supports streaming.',
  learn: [
    'The .proto file is the contract. Both sides generate typed client/server code from it.',
    'Protobuf encodes each field as (field number, wire type) + value. Field names never travel, so messages are smaller and faster to parse.',
    'gRPC runs on HTTP/2: many calls share one connection, and it supports client, server and bidirectional streaming.',
    'Browsers cannot call gRPC directly without a proxy (gRPC-Web), so it is mostly used between backend services.',
  ],
  nodes: [n('orders', 'Order service', 'service', 0, 50, 'client stub'), n('inv', 'Inventory service', 'service', 96, 50, 'gRPC server')],
  edges: edges('orders-inv'),
  init: (): GrpcWorld => ({ stock: 40, cmp: {} }),
  view: (w) => ({
    panels: [code('📜 inventory.proto (shared contract)', PROTO), stats('📏 Same message, two encodings', Object.keys(w.cmp).length ? w.cmp : { 'run both calls': '—' }), stats('📦 Stock', { 'KB-101 remaining': w.stock })],
  }),
  actions: [
    {
      id: 'json',
      label: 'Reserve via REST + JSON',
      kind: 'primary',
      fields: [
        { name: 'sku', label: 'sku', default: 'KB-101' },
        { name: 'qty', label: 'quantity', type: 'number', default: '2' },
      ],
      run: (t, w, i) => {
        const body = JSON.stringify({ sku: i.sku, quantity: num(i.qty, 1), warehouse_id: 7 });
        t.work('orders', `JSON.stringify → ${bytes(body)} bytes`, { detail: body, caption: 'JSON repeats every field name as text in every message.' });
        t.send('orders', 'inv', `POST /reserve · ${bytes(body)} B`, { ms: 4, detail: `POST /reserve HTTP/1.1\nContent-Type: application/json\nContent-Length: ${bytes(body)}\n\n${body}` });
        t.work('inv', 'JSON.parse (text → object)', { ms: 0.05 });
        w.stock = Math.max(0, w.stock - num(i.qty, 1));
        const reply = JSON.stringify({ ok: true, remaining: w.stock });
        t.reply('inv', 'orders', `200 OK · ${bytes(reply)} B`, { ms: 4, detail: reply });
        w.cmp['JSON request bytes'] = String(bytes(body));
      },
    },
    {
      id: 'grpc',
      label: 'Reserve via gRPC + Protobuf',
      fields: [
        { name: 'sku', label: 'sku', default: 'KB-101' },
        { name: 'qty', label: 'quantity', type: 'number', default: '2' },
      ],
      run: (t, w, i) => {
        const msg = [...protoString(1, i.sku), ...protoInt(2, num(i.qty, 1)), ...protoInt(3, 7)];
        t.work('orders', `protobuf encode → ${msg.length} bytes`, {
          detail: `field 1 (sku, string):  0a ${msg[1].toString(16).padStart(2, '0')} + "${i.sku}"\nfield 2 (quantity):     10 ${hex(varint(num(i.qty, 1)))}\nfield 3 (warehouse_id): 18 07\n\nbytes: ${hex(msg)}`,
          caption: 'Each field is a tag byte (field number << 3 | wire type) and a value. No field names.',
        });
        t.send('orders', 'inv', `Inventory/Reserve · ${msg.length} B`, { ms: 4, tone: 'secure', detail: `HTTP/2 stream 5\n:method POST\n:path /inventory.Inventory/Reserve\ncontent-type: application/grpc\n\n${hex(msg)}` });
        t.work('inv', 'decode binary → typed object', { ms: 0.01 });
        w.stock = Math.max(0, w.stock - num(i.qty, 1));
        const reply = [...protoInt(1, 1), ...protoInt(2, w.stock)];
        t.reply('inv', 'orders', `OK · ${reply.length} B`, { ms: 4, tone: 'secure', detail: `ReserveReply { ok: true, remaining: ${w.stock} }\nbytes: ${hex(reply)}\ngrpc-status: 0` });
        w.cmp['Protobuf request bytes'] = String(msg.length);
      },
    },
    {
      id: 'stream',
      label: 'Server streaming: WatchStock',
      kind: 'ghost',
      run: (t, w) => {
        t.send('orders', 'inv', 'WatchStock(sku=KB-101)', { ms: 4, tone: 'secure', caption: 'One call opens a stream. The server keeps sending messages on the same HTTP/2 stream.' });
        for (let k = 0; k < 3; k++) {
          w.stock = Math.max(0, w.stock - 1);
          t.reply('inv', 'orders', `StockUpdate remaining=${w.stock}`, { ms: 500, tone: 'event', caption: 'Each stock change is pushed to the client immediately, with no new request.' });
        }
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Pagination: offset vs cursor                                        */
/* ------------------------------------------------------------------ */

interface PageWorld {
  db: SqlDb;
  seen: Map<number, string>;
  page: number;
  cursor: number | null;
  result: ListItem[];
  info: Record<string, string>;
}

export const pagination = defineLab({
  id: 'pagination',
  title: 'Pagination: OFFSET vs cursor',
  category: 'APIs',
  topics: ['JSON APIs', 'Profiling Performance', 'Database Indexes'],
  summary: 'Page through 5,000 real rows. OFFSET makes the database walk past every skipped row and shows duplicates when new rows arrive. A cursor (keyset) jumps straight to the right place and stays stable.',
  learn: [
    'LIMIT 10 OFFSET 4490 still reads 4,500 rows and throws 4,490 away. Deep pages get slower.',
    'Keyset/cursor pagination remembers the last id seen and asks for WHERE id < :cursor. The primary key index finds it directly.',
    'With OFFSET, a new row inserted at the top shifts everything down by one, so the next page repeats an item. Cursors do not have this problem.',
    'Cursor pagination cannot jump to "page 37" directly. It suits infinite scroll and APIs; offset suits small admin tables.',
  ],
  tryThis: [
    'Offset: next page twice. Then publish a new post and take the next page: the first item is a duplicate (red).',
    'Start over and repeat with the cursor action: no duplicates.',
    'Compare the query time and plan of "jump to page 450" vs a deep cursor.',
  ],
  nodes: [n('client', 'Feed UI', 'browser', 0, 50, 'infinite scroll'), n('api', 'API server', 'server', 48, 50), n('db', 'Database', 'db', 96, 50, 'SQLite · 5,000 posts')],
  edges: edges('client-api', 'api-db'),
  init: (): PageWorld => {
    const db = new SqlDb('CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL);');
    db.exec('BEGIN');
    const st = db.db.prepare('INSERT INTO posts (title, author) VALUES (?, ?)');
    for (let k = 1; k <= 5000; k++) st.run([`Post #${k}`, ['asha', 'ben', 'chen', 'dara'][k % 4]]);
    st.free();
    db.exec('COMMIT');
    return { db, seen: new Map(), page: 0, cursor: null, result: [], info: {} };
  },
  view: (w) => ({
    panels: [
      {
        kind: 'list',
        title: '📄 Page returned to the client',
        items: w.result,
        note: 'Red = the user already saw this item on an earlier page.',
      },
      stats('🔍 Last query', w.info),
      w.db.panel('posts', { title: '🗄️ posts (newest 6 of 5,000+)', sql: 'SELECT * FROM posts ORDER BY id DESC LIMIT 6' }),
    ],
  }),
  actions: [
    {
      id: 'offset',
      label: 'Offset: next page',
      kind: 'primary',
      run: (t, w) => runPage(t, w, 'offset', w.page + 1),
    },
    {
      id: 'cursor',
      label: 'Cursor: next page',
      run: (t, w) => runPage(t, w, 'cursor', w.page + 1),
    },
    {
      id: 'insert',
      label: 'A new post is published',
      kind: 'ghost',
      run: (t, w) => {
        const r = w.db.run('INSERT INTO posts (title, author) VALUES (?, ?)', ['Breaking: new post', 'eve']);
        t.call('api', 'db', 'INSERT INTO posts …', `id=${r.lastId}`, { tone: 'db', ms: 10, caption: 'Someone publishes a post while you are scrolling. It becomes the newest row, so every offset shifts by one.' });
      },
    },
    {
      id: 'deep',
      label: 'Offset: jump to page 450',
      kind: 'ghost',
      run: (t, w) => runPage(t, w, 'offset', 450),
    },
    {
      id: 'deepc',
      label: 'Cursor: deep page (after id 510)',
      kind: 'ghost',
      run: (t, w) => {
        w.cursor = 510;
        runPage(t, w, 'cursor', 450);
      },
    },
    {
      id: 'reset',
      label: 'Start over at page 1',
      kind: 'ghost',
      run: (t, w) => {
        w.page = 0;
        w.cursor = null;
        w.seen.clear();
        w.result = [];
        t.note('Back to the top of the feed. Seen items are forgotten.', { title: 'Start over' });
      },
    },
  ],
});

function runPage(t: Tracer, w: PageWorld, mode: 'offset' | 'cursor', page: number) {
  const size = 10;
  let sql: string;
  let params: number[];
  if (mode === 'offset') {
    sql = 'SELECT id, title FROM posts ORDER BY id DESC LIMIT ? OFFSET ?';
    params = [size, (page - 1) * size];
  } else if (w.cursor === null || page === 1) {
    sql = 'SELECT id, title FROM posts ORDER BY id DESC LIMIT ?';
    params = [size];
  } else {
    sql = 'SELECT id, title FROM posts WHERE id < ? ORDER BY id DESC LIMIT ?';
    params = [w.cursor, size];
  }
  const url = mode === 'offset' ? `GET /posts?page=${page}` : w.cursor && page > 1 ? `GET /posts?after=${w.cursor}` : 'GET /posts';
  t.send('client', 'api', url, { ms: WAN });
  // run several times for a stable timing
  const { result: rows, ms } = timed(() => {
    let r = w.db.peek(sql, params);
    for (let k = 0; k < 19; k++) r = w.db.peek(sql, params);
    return r;
  });
  w.db.queries++;
  const plan = w.db.plan(sql, params);
  const skipped = mode === 'offset' ? (page - 1) * size : 0;
  t.call('api', 'db', sql.replace('SELECT id, title FROM posts ', '… '), `${rows.length} rows`, {
    tone: 'db',
    ms: Math.max(2, ms / 20),
    detail: `${sql}\n-- params ${JSON.stringify(params)}\n\nEXPLAIN QUERY PLAN:\n${plan}\n\nmeasured: ${fmtMs(ms / 20)} per query (real SQLite)`,
    caption:
      mode === 'offset'
        ? `OFFSET ${skipped}: SQLite reads ${skipped + size} rows in order and discards the first ${skipped}.`
        : w.cursor && page > 1
          ? `The primary key index jumps straight to id < ${w.cursor}. Only ${size} rows are read, however deep the page.`
          : 'First page: newest 10 rows.',
  });
  w.page = page;
  w.result = rows.map((r) => {
    const id = Number(r.id);
    const dup = w.seen.get(id);
    if (!dup) w.seen.set(id, `page ${page}`);
    return { key: `p${id}`, text: `#${id} ${String(r.title)}`, tone: dup ? ('err' as const) : ('ok' as const), meta: dup ? `DUPLICATE (seen on ${dup})` : undefined };
  });
  if (rows.length) w.cursor = Number(rows[rows.length - 1].id);
  w.info = {
    mode: mode === 'offset' ? 'OFFSET' : 'cursor (keyset)',
    page: String(page),
    'rows skipped': String(skipped),
    'query time': fmtMs(ms / 20),
    plan: plan.replace(/\n/g, ' | '),
    'next cursor': mode === 'cursor' ? String(w.cursor) : '—',
  };
  const dups = w.result.filter((r) => r.tone === 'err').length;
  t.reply('api', 'client', `200 OK · ${rows.length} posts`, {
    ms: WAN,
    detail: mode === 'cursor' ? { items: `${rows.length} posts`, next_cursor: w.cursor } : { items: `${rows.length} posts`, page },
    caption: dups ? `⚠ ${dups} item(s) on this page were already shown: the new post shifted the offsets.` : 'Page delivered.',
    tone: dups ? 'warn' : undefined,
  });
}

/* ------------------------------------------------------------------ */
/* Idempotency keys                                                    */
/* ------------------------------------------------------------------ */

interface IdemWorld {
  db: SqlDb;
  redis: MiniRedis;
}

export const idempotency = defineLab({
  id: 'idempotency',
  title: 'Idempotency keys: safe retries for payments',
  category: 'APIs',
  topics: ['REST', 'Failure modes', 'Redis'],
  summary: 'The payment succeeds but the response is lost, so the app retries. Without an idempotency key the customer is charged twice. With one, the server recognises the retry and replays the first response.',
  learn: [
    'GET, PUT and DELETE are idempotent by design: repeating them has the same effect. POST is not.',
    'The client generates a unique Idempotency-Key per operation and sends it on every retry of that operation.',
    'The server stores key → response (here in Redis with a 24 h TTL). A repeated key returns the stored response without doing the work again.',
    'SET NX makes the first claim atomic, so two concurrent retries cannot both charge.',
  ],
  tryThis: ['Run the lost-response scenario with the key ON: one payment row.', 'Switch the key OFF and run it again: two payment rows for one order.'],
  nodes: [n('client', 'Checkout page', 'browser', 0, 50, 'mobile app'), n('api', 'Payments API', 'server', 45, 50), n('redis', 'Redis', 'cache', 92, 10, 'idempotency keys'), n('db', 'Payments DB', 'db', 92, 90)],
  edges: edges('client-api', 'api-redis', 'api-db'),
  settings: [{ name: 'mode', label: 'Client sends', type: 'select', options: ['Idempotency-Key header', 'no idempotency key'] }],
  init: (ctx: Ctx): IdemWorld => ({
    db: new SqlDb('CREATE TABLE payments (id INTEGER PRIMARY KEY, order_id TEXT, amount INT, idempotency_key TEXT);'),
    redis: new MiniRedis(ctx.now),
  }),
  view: (w) => {
    const total = Number(w.db.peek('SELECT COALESCE(SUM(amount),0) AS s FROM payments')[0]?.s ?? 0);
    const dup = w.db.peek('SELECT order_id, COUNT(*) c FROM payments GROUP BY order_id HAVING c > 1').length;
    return {
      panels: [
        w.db.panel('payments', { title: '🗄️ payments table' }),
        kv('⚡ Redis: idempotency keys', w.redis.entries()),
        stats('💳 Customer view', { 'total charged': `₹${total}`, 'orders charged twice': dup }, { 'orders charged twice': dup ? 'err' : 'ok' }),
      ],
    };
  },
  actions: [
    {
      id: 'lost',
      label: 'Pay ₹500, response is lost, app retries',
      kind: 'primary',
      run: (t, w, i) => payFlow(t, w, i.mode.startsWith('Idem'), true),
    },
    {
      id: 'ok',
      label: 'Pay ₹500 (normal)',
      kind: 'ghost',
      run: (t, w, i) => payFlow(t, w, i.mode.startsWith('Idem'), false),
    },
  ],
});

function payFlow(t: Tracer, w: IdemWorld, useKey: boolean, lose: boolean) {
  const order = `ord_${rid(4)}`;
  const key = `idem_${rid(8)}`;
  const attempts = lose ? 2 : 1;
  for (let a = 1; a <= attempts; a++) {
    const headers = `POST /payments HTTP/1.1\nContent-Type: application/json${useKey ? `\nIdempotency-Key: ${key}` : ''}\n\n{"order_id":"${order}","amount":500}`;
    t.send('client', 'api', a === 1 ? 'POST /payments' : 'POST /payments (retry)', { ms: WAN, detail: headers, caption: a === 1 ? 'The app submits the payment.' : 'The app retries the exact same request.' });
    if (useKey) {
      const stored = w.redis.get(`idem:${key}`);
      if (stored) {
        t.call('api', 'redis', `GET idem:${key}`, 'found', { tone: 'cache', ms: LAN, caption: 'This key was already processed. The server returns the saved response and does NOT charge again.' });
        t.reply('api', 'client', '201 Created (replayed)', { ms: WAN, detail: JSON.parse(stored), caption: 'Same response as the first attempt. The customer was charged exactly once.' });
        return;
      }
      w.redis.set(`idem:${key}`, '"processing"', 86400, { nx: true });
      t.call('api', 'redis', `SET idem:${key} processing NX EX 86400`, 'OK', { tone: 'cache', ms: LAN, caption: 'Claim the key atomically. NX fails if another request already claimed it.' });
    }
    const r = w.db.run('INSERT INTO payments (order_id, amount, idempotency_key) VALUES (?, 500, ?)', [order, useKey ? key : null]);
    const body = { payment_id: r.lastId, order_id: order, status: 'succeeded' };
    t.call('api', 'db', 'INSERT INTO payments …', `id=${r.lastId}`, {
      tone: 'db',
      ms: 40,
      caption: a === 2 ? '⚠ No key, so the server cannot tell this is a retry. It charges the card AGAIN.' : 'Card charged and payment saved.',
      backTone: a === 2 ? 'err' : 'res',
    });
    if (useKey) {
      w.redis.set(`idem:${key}`, JSON.stringify(body), 86400);
      t.call('api', 'redis', `SET idem:${key} <response> EX 86400`, 'OK', { tone: 'cache', ms: LAN, caption: 'Save the response under the key for 24 hours.' });
    }
    if (lose && a === 1) {
      t.reply('api', 'client', '201 Created ✖ lost', { tone: 'err', ms: WAN, caption: 'Network glitch: the response never arrives. The app cannot know if the charge happened.' });
      t.work('client', 'timeout → retry', { tone: 'warn', ms: 3000, caption: 'After a timeout the app retries, which is the right thing to do for flaky networks.' });
    } else t.reply('api', 'client', '201 Created', { ms: WAN, detail: body });
  }
}

/* ------------------------------------------------------------------ */
/* Webhooks                                                            */
/* ------------------------------------------------------------------ */

interface HookWorld {
  db: SqlDb;
  pending: { evt: string; attempt: number; nextIn: string }[];
  lastEvent: string | null;
  lastCheck: string;
  seq: number;
}
const SECRET = 'whsec_demo_secret';

async function deliver(t: Tracer, w: HookWorld, payload: string, from: 'provider' | 'attacker', i: Record<string, string>, ctx: Ctx, attempt = 1) {
  const ts = Math.floor(ctx.now() / 1000);
  const evt = JSON.parse(payload) as { id: string; data: { order_id: number } };
  const sig = from === 'provider' ? toHex(await hmacSha256(SECRET, `${ts}.${payload}`)) : 'deadbeef00000000000000000000000000000000000000000000000000000000';
  if (from === 'provider')
    t.work('provider', 'sign: HMAC-SHA256(secret, ts.body)', {
      tone: 'secure',
      detail: `signed_payload = "${ts}." + body\nsignature = HMAC_SHA256("${SECRET}", signed_payload)\n          = ${sig}`,
      caption: 'The provider signs the body with a secret only it and you know.',
    });
  t.send(from, 'hook', `POST /webhooks${attempt > 1 ? ` (retry #${attempt - 1})` : ''}`, {
    tone: from === 'attacker' ? 'err' : 'event',
    ms: 40,
    detail: `POST /webhooks/payments\nPayment-Signature: t=${ts},v1=${sig}\nContent-Type: application/json\n\n${payload}`,
  });
  if (i.endpoint !== 'up') {
    const backoff = ['1 min', '5 min', '30 min', '2 h'][Math.min(attempt - 1, 3)];
    w.pending = w.pending.filter((p) => p.evt !== payload);
    if (from === 'provider') w.pending.push({ evt: payload, attempt: attempt + 1, nextIn: backoff });
    t.reply('hook', from, '503 Service Unavailable', { ms: 40, caption: 'Your endpoint is down (deploy, crash, overload).' });
    if (from === 'provider') {
      ctx.log(`📮 webhook ${evt.id} failed, retry #${attempt} scheduled in ${backoff}`, 'warn');
      t.work('provider', `schedule retry in ${backoff}`, { tone: 'warn', caption: 'Providers retry failed deliveries with exponential backoff for hours or days. Nothing is lost if you recover.' });
    }
    return;
  }
  if (i.verify.startsWith('verify')) {
    const expected = toHex(await hmacSha256(SECRET, `${ts}.${payload}`));
    const ok = expected === sig;
    w.lastCheck = `received:  ${sig}\nexpected:  ${expected}\nmatch: ${ok}`;
    t.work('hook', ok ? 'signature valid ✔' : 'signature mismatch ✖', {
      tone: ok ? 'secure' : 'err',
      detail: w.lastCheck,
      caption: ok ? 'You recompute the HMAC with your copy of the secret. It matches, so the provider really sent this and nobody changed it.' : 'The HMAC does not match. Somebody without the secret sent or modified this request.',
    });
    if (!ok) {
      t.reply('hook', from, '400 Bad Request', { ms: 40 });
      return;
    }
  } else {
    w.lastCheck = 'signature NOT checked';
    t.work('hook', 'no signature check ⚠', { tone: 'warn', caption: 'Without verification, anyone who finds the URL can send fake events.' });
  }
  const seen = w.db.get('SELECT event_id FROM webhook_events WHERE event_id = ?', [evt.id]);
  t.call('hook', 'db', 'SELECT … FROM webhook_events', seen ? 'already processed' : 'new event', { tone: 'db', ms: 5, caption: 'Deliveries are "at least once", so the same event can arrive twice. Check the event id first.' });
  if (seen) {
    t.reply('hook', from, '200 OK (duplicate ignored)', { ms: 40, caption: 'Idempotent consumer: answer 200 so the provider stops retrying, but do nothing.' });
    return;
  }
  w.db.run('INSERT INTO webhook_events (event_id, source) VALUES (?, ?)', [evt.id, from]);
  w.db.run("UPDATE orders SET status = 'paid' WHERE id = ?", [evt.data.order_id]);
  w.pending = w.pending.filter((p) => p.evt !== payload);
  t.call('hook', 'db', "INSERT event; UPDATE orders SET status='paid'", 'OK', { tone: from === 'attacker' ? 'err' : 'db', ms: 10, caption: from === 'attacker' ? '⚠ The forged event marked an unpaid order as paid.' : 'Record the event and update the order in one go.' });
  t.reply('hook', from, '200 OK', { ms: 40, caption: 'Respond quickly with 2xx. Heavy work should go to a background job.' });
}

export const webhooks = defineLab({
  id: 'webhooks',
  title: 'Webhooks: signatures, retries, duplicates',
  category: 'APIs',
  topics: ['Integration Patterns', 'API Security Best Practices', 'Failure modes'],
  summary: 'A payment provider calls your server when a payment succeeds. Verify the HMAC signature (real WebCrypto), ignore duplicate deliveries, and let the provider retry when your endpoint is down.',
  learn: [
    'A webhook is an HTTP POST the other system sends to you when something happens. You are the server.',
    'Verify the signature (HMAC of timestamp + body with a shared secret), otherwise anyone can fake events.',
    'Delivery is at-least-once: store processed event ids and ignore repeats.',
    'If you return an error or time out, the provider retries with backoff. Return 2xx fast and do heavy work asynchronously.',
  ],
  tryThis: [
    'Send a webhook: order 1 becomes paid.',
    'Deliver the same event again: ignored as a duplicate.',
    'Send a forged webhook with verification on (rejected) and off (order wrongly marked paid).',
    'Set the endpoint down, send, set it up again, then fire the provider retries.',
  ],
  nodes: [
    n('provider', 'Payment provider', 'external', 0, 22, 'e.g. Stripe, Razorpay'),
    n('attacker', 'Attacker', 'attacker', 0, 88, 'knows your URL'),
    n('hook', 'Your webhook endpoint', 'server', 50, 50, 'POST /webhooks/payments'),
    n('db', 'Database', 'db', 96, 50),
  ],
  edges: edges('provider-hook', '~attacker-hook', 'hook-db'),
  settings: [
    { name: 'endpoint', label: 'Your endpoint', type: 'select', options: ['up', 'down (503)'] },
    { name: 'verify', label: 'Signature check', type: 'select', options: ['verify HMAC signature', 'skip verification (unsafe)'] },
  ],
  init: (): HookWorld => ({
    db: new SqlDb(`CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT, status TEXT);
      CREATE TABLE webhook_events (event_id TEXT PRIMARY KEY, source TEXT);
      INSERT INTO orders (item, status) VALUES ('Keyboard','pending'), ('Monitor','pending'), ('Mouse','pending');`),
    pending: [],
    lastEvent: null,
    lastCheck: '(nothing verified yet)',
    seq: 100,
  }),
  view: (w) => ({
    panels: [
      w.db.panel('orders', { title: '🗄️ orders' }),
      w.db.panel('webhook_events', { title: '🗄️ webhook_events (processed ids)' }),
      list(
        '📮 Provider retry queue',
        w.pending.map((p) => ({ key: p.evt, text: `${JSON.parse(p.evt).id} → attempt ${p.attempt}`, meta: `next in ${p.nextIn}`, tone: 'warn' as const })),
      ),
      code('🔏 Last signature check', w.lastCheck),
    ],
    nodes: { hook: { badge: 'endpoint up', tone: 'ok' } },
  }),
  actions: [
    {
      id: 'send',
      label: 'Payment succeeds → provider sends webhook',
      kind: 'primary',
      fields: [{ name: 'order', label: 'Order id', type: 'select', options: ['1', '2', '3'] }],
      run: async (t, w, i, ctx) => {
        const payload = JSON.stringify({ id: `evt_${++w.seq}`, type: 'payment.succeeded', data: { order_id: Number(i.order), amount: 4999 } });
        w.lastEvent = payload;
        await deliver(t, w, payload, 'provider', i, ctx);
      },
    },
    {
      id: 'dup',
      label: 'Provider delivers the same event again',
      run: async (t, w, i, ctx) => {
        if (!w.lastEvent) {
          t.note('Send a webhook first.');
          return;
        }
        await deliver(t, w, w.lastEvent, 'provider', i, ctx);
      },
    },
    {
      id: 'retry',
      label: 'Provider runs its scheduled retries',
      kind: 'ghost',
      run: async (t, w, i, ctx) => {
        if (!w.pending.length) {
          t.note('No pending retries.', { title: 'Nothing to retry' });
          return;
        }
        for (const p of [...w.pending]) await deliver(t, w, p.evt, 'provider', i, ctx, p.attempt);
      },
    },
    {
      id: 'forge',
      label: 'Attacker sends a forged "paid" event',
      kind: 'danger',
      fields: [{ name: 'order', label: 'Order id', type: 'select', options: ['2', '3', '1'] }],
      run: async (t, w, i, ctx) => {
        const payload = JSON.stringify({ id: `evt_fake_${rid(4)}`, type: 'payment.succeeded', data: { order_id: Number(i.order), amount: 4999 } });
        await deliver(t, w, payload, 'attacker', i, ctx);
      },
    },
  ],
});

export const apiLabs = [restCrud, graphqlVsRest, grpcLab, pagination, idempotency, webhooks];
