import { code, kv, list, objTable, stats } from '../engine/panels';
import { MiniRedis } from '../engine/sim/redis';
import { SqlDb } from '../engine/sim/sql';
import { b64, b64url, digest, fmtMs, fromB64url, hmacSha256, num, pbkdf2, rid, toHex } from '../engine/sim/util';
import type { Tracer } from '../engine/tracer';
import { defineLab, type Ctx, type ListItem } from '../engine/types';
import { edges, LAN, n, WAN } from './common';

/* ------------------------------------------------------------------ */
/* Password hashing                                                    */
/* ------------------------------------------------------------------ */

const ALGOS = ['plaintext (never do this)', 'SHA-256, no salt (fast hash)', 'PBKDF2-SHA256 100k iterations + salt (like bcrypt)'];
const DICT = ['123456', 'password', 'qwerty', 'iloveyou', 'admin', 'welcome', 'monkey', 'dragon', 'letmein', 'sunshine', 'hunter2', 'football'];
const ITER = 100_000;

interface PwWorld {
  db: SqlDb;
  algo: string;
  cracked: ListItem[];
  hashMs: string;
}

async function hashPw(algo: string, pw: string): Promise<{ salt: string; hash: string; ms: number }> {
  const t0 = performance.now();
  if (algo === ALGOS[0]) return { salt: '', hash: pw, ms: performance.now() - t0 };
  if (algo === ALGOS[1]) {
    const hash = await digest('SHA-256', pw);
    return { salt: '', hash, ms: performance.now() - t0 };
  }
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await pbkdf2(pw, salt, ITER);
  return { salt, hash, ms: performance.now() - t0 };
}

async function verifyPw(algo: string, pw: string, salt: string, hash: string): Promise<boolean> {
  if (algo === ALGOS[0]) return pw === hash;
  if (algo === ALGOS[1]) return (await digest('SHA-256', pw)) === hash;
  return (await pbkdf2(pw, salt, ITER)) === hash;
}

export const passwordHashing = defineLab({
  id: 'password-hashing',
  title: 'Password hashing: plaintext vs SHA vs bcrypt-style',
  category: 'Authentication',
  topics: ['bcrypt', 'scrypt', 'SHA', 'MD5', 'Web Security'],
  summary: 'Sign up and log in with real hashing in your browser (WebCrypto). Then leak the database and watch an attacker crack it: instantly for plaintext, with a lookup table for unsalted SHA-256, and one slow guess at a time for salted PBKDF2.',
  learn: [
    'Never store passwords. Store a hash: a one-way function of the password. At login, hash the attempt and compare.',
    'Fast hashes (MD5, SHA-1, SHA-256) are bad for passwords: GPUs try billions per second, and unsalted hashes can be looked up in precomputed tables.',
    'A random salt per user makes identical passwords produce different hashes and kills precomputed tables.',
    'Slow, tunable hashes (bcrypt, scrypt, Argon2, PBKDF2) make every guess expensive. Here each guess costs ~100,000 SHA-256 rounds.',
    'Weak passwords still fall to a dictionary attack, just much more slowly. Combine hashing with rate limits and MFA.',
  ],
  tryThis: ['Leak the DB with each algorithm (changing it resets) and compare the cracking time.', 'Sign up two users with the same password under SHA-256 and PBKDF2: compare their hashes.'],
  nodes: [
    n('user', 'Signup / login form', 'user', 0, 40),
    n('api', 'Auth API', 'auth', 42, 40),
    n('db', 'users table', 'db', 92, 40),
    n('attacker', 'Attacker', 'attacker', 92, 95, 'has a copy of the DB'),
  ],
  edges: edges('user-api', 'api-db', '~db-attacker'),
  settings: [{ name: 'algo', label: 'Storage algorithm', type: 'select', options: ALGOS, reset: true }],
  init: async (ctx: Ctx): Promise<PwWorld> => {
    const algo = ctx.settings.algo;
    const db = new SqlDb('CREATE TABLE users (username TEXT PRIMARY KEY, salt TEXT, password_hash TEXT);');
    for (const [u, p] of [
      ['ben', '123456'],
      ['chen', 'password'],
      ['dara', 'Tr0ub4dor&3-horse-battery'],
      ['eve', '123456'],
    ]) {
      const h = await hashPw(algo, p);
      db.run('INSERT INTO users VALUES (?, ?, ?)', [u, h.salt, h.hash]);
    }
    return { db, algo, cracked: [], hashMs: '—' };
  },
  view: (w) => ({
    panels: [
      w.db.panel('users', { title: `🗄️ users (stored with ${w.algo.split(' (')[0]})`, wide: true }),
      list('🕵️ Attacker results', w.cracked),
      stats('⏱️ Cost', { 'one hash takes': w.hashMs, algorithm: w.algo.split(' (')[0] }),
    ],
  }),
  actions: [
    {
      id: 'signup',
      label: 'Sign up',
      kind: 'primary',
      fields: [
        { name: 'user', label: 'Username', default: 'asha' },
        { name: 'pass', label: 'Password', default: 'hunter2' },
      ],
      run: async (t, w, i) => {
        t.send('user', 'api', 'POST /signup', { ms: WAN, detail: { username: i.user, password: '••••••' } });
        const h = await hashPw(w.algo, i.pass);
        w.hashMs = fmtMs(h.ms);
        t.work('api', w.algo === ALGOS[0] ? 'store as-is ⚠' : `hash password (${fmtMs(h.ms)})`, {
          tone: w.algo === ALGOS[2] ? 'secure' : 'warn',
          ms: h.ms,
          detail: w.algo === ALGOS[2] ? `salt = ${h.salt} (16 random bytes)\nhash = PBKDF2(SHA-256, password, salt, ${ITER.toLocaleString()} iterations)\n     = ${h.hash}` : `stored value = ${h.hash}`,
          caption:
            w.algo === ALGOS[0]
              ? 'Plaintext: anyone who can read the table (backups, logs, a SQL injection) sees every password.'
              : w.algo === ALGOS[1]
                ? 'SHA-256 is one-way but fast and unsalted: the same password always gives the same hash.'
                : `A fresh random salt plus ${ITER.toLocaleString()} iterations. This hash really took ${fmtMs(h.ms)} in your browser, and so will every attacker guess.`,
        });
        w.db.run('INSERT OR REPLACE INTO users VALUES (?, ?, ?)', [i.user, h.salt, h.hash]);
        t.call('api', 'db', 'INSERT INTO users …', 'OK', { tone: 'db', ms: 10 });
        t.reply('api', 'user', '201 Created', { ms: WAN });
      },
    },
    {
      id: 'login',
      label: 'Log in',
      fields: [
        { name: 'user', label: 'Username', default: 'asha' },
        { name: 'pass', label: 'Password', default: 'hunter2' },
      ],
      run: async (t, w, i) => {
        t.send('user', 'api', 'POST /login', { ms: WAN });
        const row = w.db.get('SELECT * FROM users WHERE username = ?', [i.user]);
        t.call('api', 'db', 'SELECT salt, password_hash …', row ? '1 row' : '0 rows', { tone: 'db', ms: 10 });
        if (!row) {
          t.reply('api', 'user', '401 Unauthorized', { ms: WAN, caption: 'Same error for "no such user" and "wrong password", so attackers cannot discover usernames.' });
          return;
        }
        const t0 = performance.now();
        const ok = await verifyPw(w.algo, i.pass, String(row.salt), String(row.password_hash));
        t.work('api', ok ? 'hash(attempt) == stored ✔' : 'hash(attempt) ≠ stored ✖', {
          tone: ok ? 'ok' : 'warn',
          ms: performance.now() - t0,
          caption: 'The server hashes the attempt with the stored salt and compares in constant time. It never needs the original password.',
        });
        t.reply('api', 'user', ok ? '200 OK' : '401 Unauthorized', { ms: WAN });
      },
    },
    {
      id: 'leak',
      label: '💥 Database leaks: attacker cracks it',
      kind: 'danger',
      run: async (t, w) => {
        const rows = w.db.all('SELECT * FROM users');
        t.send('db', 'attacker', `dump: ${rows.length} rows`, { tone: 'err', ms: 0, caption: 'A backup is exposed or an injection dumps the table. The attacker now has every stored value.' });
        w.cracked = [];
        const t0 = performance.now();
        if (w.algo === ALGOS[0]) {
          for (const r of rows) w.cracked.push({ key: String(r.username), text: `${r.username}: "${r.password_hash}"`, tone: 'err', meta: 'read directly' });
          t.work('attacker', 'nothing to crack', { tone: 'err', caption: 'Plaintext: every password is readable instantly, including ones people reuse on other sites.' });
          return;
        }
        if (w.algo === ALGOS[1]) {
          const table = new Map<string, string>();
          for (const d of DICT) table.set(await digest('SHA-256', d), d);
          const ms = performance.now() - t0;
          t.work('attacker', `precompute ${DICT.length} hashes (${fmtMs(ms)})`, { tone: 'err', caption: 'Without salts the attacker hashes a dictionary ONCE and reuses it for every user (real attackers use tables with billions of entries).' });
          for (const r of rows) {
            const hit = table.get(String(r.password_hash));
            w.cracked.push({ key: String(r.username), text: `${r.username}: ${hit ? `"${hit}"` : 'not in dictionary'}`, tone: hit ? 'err' : 'ok', meta: hit ? 'table lookup' : '' });
          }
          t.work('attacker', 'look up each hash', { tone: 'err', caption: 'ben and eve have the same hash, so the attacker knows they share a password before even cracking it.' });
          return;
        }
        let guesses = 0;
        for (const r of rows) {
          let found: string | null = null;
          for (const d of DICT) {
            guesses++;
            if ((await pbkdf2(d, String(r.salt), ITER)) === r.password_hash) {
              found = d;
              break;
            }
          }
          w.cracked.push({ key: String(r.username), text: `${r.username}: ${found ? `"${found}"` : 'survived the dictionary'}`, tone: found ? 'warn' : 'ok', meta: found ? 'dictionary guess' : '' });
        }
        const ms = performance.now() - t0;
        w.hashMs = fmtMs(ms / guesses);
        t.work('attacker', `${guesses} guesses in ${fmtMs(ms)}`, {
          tone: 'warn',
          ms,
          caption: `Each user has a unique salt, so every guess must be computed per user at ${fmtMs(ms / guesses)} each. A 10-million-word list would take ~${Math.round((ms / guesses) * 1e7 / 3.6e6)} CPU-hours per user. Very common passwords (123456) still fall.`,
        });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* HTTP Basic auth                                                     */
/* ------------------------------------------------------------------ */

interface BasicWorld {
  header: string;
  counts: { ok: number; denied: number };
}

export const basicAuth = defineLab({
  id: 'basic-auth',
  title: 'HTTP Basic authentication',
  category: 'Authentication',
  topics: ['Basic Authentication', 'HTTPS', 'Authentication'],
  summary: 'The simplest scheme: the client sends "username:password" base64-encoded in the Authorization header on every request. See how trivially it decodes and why it needs HTTPS.',
  learn: [
    'Base64 is an encoding, not encryption. Anyone who sees the header can decode it instantly.',
    'Credentials travel on every request, so they must only ever go over HTTPS.',
    'The server answers 401 with WWW-Authenticate: Basic to ask for credentials; browsers show a login popup.',
    'There is no logout or expiry. Fine for internal tools and service-to-service calls with API keys; not for user-facing apps.',
  ],
  nodes: [n('client', 'Browser / curl', 'client', 0, 50), n('api', 'Admin API', 'auth', 50, 50, 'GET /admin/reports'), n('db', 'users', 'db', 96, 50)],
  edges: edges('client-api', 'api-db'),
  init: (): BasicWorld => ({ header: '(no request yet)', counts: { ok: 0, denied: 0 } }),
  view: (w) => ({ panels: [code('🔎 Authorization header', w.header), stats('📊 Results', { '200 OK': w.counts.ok, '401': w.counts.denied })] }),
  actions: [
    {
      id: 'noauth',
      label: 'Request without credentials',
      run: (t, w) => {
        t.send('client', 'api', 'GET /admin/reports', { ms: WAN });
        w.counts.denied++;
        t.reply('api', 'client', '401 Unauthorized', { ms: WAN, detail: 'HTTP/1.1 401 Unauthorized\nWWW-Authenticate: Basic realm="admin", charset="UTF-8"', caption: 'The server challenges the client. A browser now shows its built-in username/password popup.' });
      },
    },
    {
      id: 'auth',
      label: 'Request with Basic credentials',
      kind: 'primary',
      fields: [
        { name: 'user', label: 'Username', default: 'admin' },
        { name: 'pass', label: 'Password', default: 's3cret' },
      ],
      run: (t, w, i) => {
        const enc = b64(`${i.user}:${i.pass}`);
        w.header = `Authorization: Basic ${enc}\n\nbase64 decode → "${i.user}:${i.pass}"`;
        t.work('client', 'base64("user:pass")', { detail: `"${i.user}:${i.pass}" → ${enc}`, caption: 'The client joins username and password with a colon and base64-encodes them.' });
        t.send('client', 'api', 'GET /admin/reports', { ms: WAN, detail: `GET /admin/reports HTTP/1.1\nAuthorization: Basic ${enc}`, caption: 'The header is sent on every single request.' });
        t.work('api', `decode → "${i.user}:${i.pass}"`, { tone: 'warn', caption: 'Decoding needs no key. Anyone who captures this header (logs, proxies, plain HTTP) has the password.' });
        const ok = i.user === 'admin' && i.pass === 's3cret';
        t.call('api', 'db', 'check password hash', ok ? 'match' : 'no match', { tone: 'db', ms: 10 });
        if (ok) w.counts.ok++;
        else w.counts.denied++;
        t.reply('api', 'client', ok ? '200 OK' : '401 Unauthorized', { ms: WAN, detail: ok ? { reports: ['Q1', 'Q2'] } : 'WWW-Authenticate: Basic realm="admin"' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Session cookies                                                     */
/* ------------------------------------------------------------------ */

interface SessWorld {
  redis: MiniRedis;
  cookies: Map<string, string>;
  db: SqlDb;
}

export const sessionCookies = defineLab({
  id: 'session-cookies',
  title: 'Cookie sessions with a Redis session store',
  category: 'Authentication',
  topics: ['Cookie Based Auth', 'Redis', 'Authentication'],
  summary: 'Log in and the server creates a random session id, stores the session in Redis with a TTL and sets it as an HttpOnly cookie. Every request looks the session up. Logout or revoke deletes it instantly.',
  learn: [
    'The cookie holds only a random id. The real data (user id, roles) stays on the server.',
    'HttpOnly stops JavaScript (and XSS) from reading the cookie. Secure sends it only over HTTPS. SameSite limits cross-site sending (CSRF).',
    'Sliding expiration: each request resets the TTL, so active users stay logged in and idle ones are logged out.',
    'Because the server owns the session, logout and "log out everywhere" take effect immediately. The cost is a store lookup per request.',
  ],
  tryThis: ['Log in, call GET /me, then wait for the TTL to run out (⏩ +60 s) and call it again.', 'Log in, then use "revoke all sessions" and call GET /me.'],
  nodes: [n('browser', 'Browser', 'browser', 0, 50, 'cookie jar'), n('api', 'Web app', 'server', 45, 50), n('redis', 'Redis', 'cache', 92, 10, 'session store'), n('db', 'users', 'db', 92, 90)],
  edges: edges('browser-api', 'api-redis', 'api-db'),
  settings: [{ name: 'ttl', label: 'Session idle timeout (s)', type: 'number', default: '60' }],
  init: (ctx: Ctx): SessWorld => ({
    redis: new MiniRedis(ctx.now, { onExpire: (k) => ctx.log(`⏰ session ${k} expired`, 'warn') }),
    cookies: new Map(),
    db: new SqlDb("CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, name TEXT); INSERT INTO users VALUES (42, 'asha', 'Asha Rao');"),
  }),
  view: (w) => ({
    panels: [
      kv('🍪 Browser cookies', [...w.cookies.entries()].map(([k, v]) => ({ key: k, value: v, meta: 'HttpOnly; Secure; SameSite=Lax' }))),
      kv('⚡ Redis sessions', w.redis.entries()),
      w.db.panel('users', { title: '🗄️ users' }),
    ],
  }),
  tick: (w) => {
    w.redis.sweep();
  },
  actions: [
    {
      id: 'login',
      label: 'POST /login',
      kind: 'primary',
      fields: [
        { name: 'user', label: 'Username', default: 'asha' },
        { name: 'pass', label: 'Password', default: 'correct horse' },
      ],
      run: (t, w, i) => {
        t.send('browser', 'api', 'POST /login', { ms: WAN, detail: { username: i.user, password: '••••' } });
        const u = w.db.get('SELECT * FROM users WHERE username = ?', [i.user]);
        t.call('api', 'db', 'SELECT … WHERE username = ?', u ? '1 row (hash ok)' : '0 rows', { tone: 'db', ms: 15 });
        if (!u) {
          t.reply('api', 'browser', '401 Unauthorized', { ms: WAN });
          return;
        }
        const sid = rid(24);
        const ttl = num(i.ttl, 60);
        w.redis.set(`sess:${sid}`, JSON.stringify({ userId: u.id, name: u.name }), ttl);
        t.call('api', 'redis', `SET sess:${sid.slice(0, 8)}… EX ${ttl}`, 'OK', { tone: 'cache', ms: LAN, caption: 'A long random id that cannot be guessed. The session data stays on the server, in Redis, with an idle TTL.' });
        w.cookies.set('sid', sid);
        t.reply('api', 'browser', '200 OK · Set-Cookie: sid', { ms: WAN, detail: `HTTP/1.1 200 OK\nSet-Cookie: sid=${sid}; HttpOnly; Secure; SameSite=Lax; Path=/`, caption: 'The browser stores the cookie and attaches it to every request to this site automatically.' });
      },
    },
    {
      id: 'me',
      label: 'GET /me',
      run: (t, w, i) => {
        const sid = w.cookies.get('sid');
        t.send('browser', 'api', 'GET /me', { ms: WAN, detail: sid ? `GET /me\nCookie: sid=${sid}` : 'GET /me\n(no cookie)' });
        if (!sid) {
          t.reply('api', 'browser', '401 Unauthorized', { ms: WAN });
          return;
        }
        const s = w.redis.get(`sess:${sid}`);
        t.call('api', 'redis', `GET sess:${sid.slice(0, 8)}…`, s ? 'session found' : '(nil)', { tone: 'cache', backTone: s ? 'ok' : 'warn', ms: LAN, caption: s ? 'Valid session.' : 'No session: it expired, was logged out or revoked.' });
        if (!s) {
          w.cookies.delete('sid');
          t.reply('api', 'browser', '401 Unauthorized', { ms: WAN, detail: 'Set-Cookie: sid=; Max-Age=0' });
          return;
        }
        const ttl = num(i.ttl, 60);
        w.redis.expire(`sess:${sid}`, ttl);
        t.call('api', 'redis', `EXPIRE sess:… ${ttl}`, '1', { tone: 'cache', ms: LAN, caption: 'Sliding expiration: activity resets the idle timer.' });
        t.reply('api', 'browser', '200 OK', { ms: WAN, detail: JSON.parse(s) });
      },
    },
    {
      id: 'logout',
      label: 'POST /logout',
      kind: 'ghost',
      run: (t, w) => {
        const sid = w.cookies.get('sid');
        t.send('browser', 'api', 'POST /logout', { ms: WAN });
        if (sid) w.redis.del(`sess:${sid}`);
        t.call('api', 'redis', 'DEL sess:…', sid ? '(integer) 1' : '(integer) 0', { tone: 'cache', ms: LAN, caption: 'Deleting the server-side session logs the user out immediately, even if someone copied the cookie.' });
        w.cookies.delete('sid');
        t.reply('api', 'browser', '204 · Set-Cookie: sid=; Max-Age=0', { ms: WAN });
      },
    },
    {
      id: 'revoke',
      label: 'Admin: revoke all of Asha’s sessions',
      kind: 'danger',
      run: (t, w) => {
        const keys = w.redis.keys().filter((k) => k.startsWith('sess:'));
        w.redis.del(...keys);
        t.call('api', 'redis', 'DEL sess:* (for user 42)', `(integer) ${keys.length}`, { tone: 'cache', ms: LAN, caption: 'Password changed or account compromised: every session ends now. This is hard to do with stateless JWTs.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* JWT                                                                 */
/* ------------------------------------------------------------------ */

const JWT_SECRET = 'demo-secret-change-me';

interface JwtWorld {
  token: string | null;
  exp: number;
  explain: string;
}

async function signJwt(payload: object): Promise<string> {
  const h = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64url(JSON.stringify(payload));
  const sig = b64url(await hmacSha256(JWT_SECRET, `${h}.${p}`));
  return `${h}.${p}.${sig}`;
}

async function verifyJwt(token: string, now: number): Promise<{ ok: boolean; reason: string; payload?: Record<string, unknown> }> {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return { ok: false, reason: 'malformed token' };
  const expected = b64url(await hmacSha256(JWT_SECRET, `${h}.${p}`));
  if (expected !== s) return { ok: false, reason: 'invalid signature' };
  const payload = JSON.parse(fromB64url(p)) as Record<string, unknown>;
  if (Number(payload.exp) * 1000 < now) return { ok: false, reason: 'jwt expired', payload };
  return { ok: true, reason: 'valid', payload };
}

function explainJwt(token: string): string {
  const [h, p, s] = token.split('.');
  return `${token}\n\nHEADER    ${fromB64url(h)}\nPAYLOAD   ${fromB64url(p)}\nSIGNATURE ${s}\n          = HMAC-SHA256(secret, header + "." + payload)`;
}

async function callApi(t: Tracer, w: JwtWorld, path: string, needAdmin: boolean, ctx: Ctx) {
  if (!w.token) {
    t.send('browser', 'api', `GET ${path}`, { ms: WAN });
    t.reply('api', 'browser', '401 Unauthorized', { ms: WAN, detail: 'no Authorization header' });
    return;
  }
  t.send('browser', 'api', `GET ${path} · Bearer`, { ms: WAN, detail: `GET ${path}\nAuthorization: Bearer ${w.token.slice(0, 40)}…` });
  const v = await verifyJwt(w.token, ctx.now());
  t.work('api', v.ok ? 'signature ✔ · exp ✔' : `✖ ${v.reason}`, {
    tone: v.ok ? 'secure' : 'err',
    caption: v.ok
      ? 'The API recomputes the HMAC with the shared secret and checks exp. No database or session lookup: the token itself carries the identity (stateless).'
      : v.reason === 'invalid signature'
        ? 'The recomputed signature does not match. The payload was changed by someone who does not know the secret.'
        : 'The signature is valid but the exp time has passed. The client must get a new token (usually with a refresh token).',
  });
  if (!v.ok) {
    t.reply('api', 'browser', '401 Unauthorized', { ms: WAN, detail: { error: v.reason } });
    return;
  }
  if (needAdmin && v.payload?.role !== 'admin') {
    t.reply('api', 'browser', '403 Forbidden', { ms: WAN, caption: 'Authenticated (we know who you are) but not authorized (role is not admin).' });
    return;
  }
  t.reply('api', 'browser', '200 OK', { ms: WAN, detail: needAdmin ? { users: 1312 } : { orders: [{ id: 7, total: 4999 }] } });
}

export const jwtAuth = defineLab({
  id: 'jwt',
  title: 'JWT: sign, verify, tamper, expire',
  category: 'Authentication',
  topics: ['JWT', 'Token Authentication', 'Authentication'],
  summary: 'Log in to get a real HS256 JSON Web Token, signed with WebCrypto. The API verifies it without any database lookup. Edit the payload to make yourself admin and watch the signature check fail.',
  learn: [
    'A JWT is header.payload.signature, each base64url-encoded. The payload is readable by anyone: never put secrets in it.',
    'The signature (HMAC or RSA/ECDSA) proves the token was issued by the server and not modified.',
    'Verification is local and fast, so any service with the key can check it (stateless auth).',
    'The catch: you cannot revoke a JWT before exp. Keep access tokens short-lived (minutes) and use refresh tokens or a denylist.',
    '401 = not authenticated (no/invalid token). 403 = authenticated but not allowed.',
  ],
  tryThis: ['Log in, then GET /orders.', 'Tamper the role to admin, then GET /admin: 401 invalid signature.', 'Wait for expiry (⏩ +60 s) and GET /orders again.'],
  nodes: [n('browser', 'Browser / SPA', 'browser', 0, 50, 'stores the token'), n('auth', 'Auth service', 'auth', 50, 8, 'signs tokens'), n('api', 'Orders API', 'server', 50, 92, 'verifies tokens'), n('db', 'users', 'db', 96, 8)],
  edges: edges('browser-auth', 'browser-api', 'auth-db'),
  settings: [{ name: 'life', label: 'Token lifetime (s)', type: 'number', default: '30' }],
  init: (): JwtWorld => ({ token: null, exp: 0, explain: '(no token yet)' }),
  view: (w) => ({
    panels: [
      code('🎫 Token (decoded)', w.explain, 'Anyone can decode the payload. Only the signature protects it.', true),
      kv('💾 Browser storage', w.token ? [{ key: 'access_token', value: w.token, expiresAt: w.exp, ttlTotal: undefined }] : []),
    ],
  }),
  actions: [
    {
      id: 'login',
      label: 'POST /login → get a JWT',
      kind: 'primary',
      run: async (t, w, i, ctx) => {
        t.send('browser', 'auth', 'POST /login', { ms: WAN, detail: { username: 'asha', password: '••••' } });
        t.call('auth', 'db', 'check password', 'ok · user 42, role=user', { tone: 'db', ms: 15 });
        const life = num(i.life, 30);
        const iat = Math.floor(ctx.now() / 1000);
        const token = await signJwt({ sub: '42', name: 'Asha', role: 'user', iat, exp: iat + life });
        w.token = token;
        w.exp = (iat + life) * 1000;
        w.explain = explainJwt(token);
        t.work('auth', 'sign JWT (HS256)', { tone: 'secure', detail: w.explain, caption: 'The auth service puts the identity in the payload and signs header + payload with its secret.' });
        t.reply('auth', 'browser', '200 { access_token }', { ms: WAN, caption: `The token is valid for ${life} s. The browser keeps it in memory and sends it as "Authorization: Bearer …".` });
      },
    },
    { id: 'orders', label: 'GET /orders with the token', run: (t, w, _i, ctx) => callApi(t, w, '/orders', false, ctx) },
    { id: 'admin', label: 'GET /admin with the token', run: (t, w, _i, ctx) => callApi(t, w, '/admin', true, ctx) },
    {
      id: 'tamper',
      label: 'Tamper: change role to "admin"',
      kind: 'danger',
      run: (t, w) => {
        if (!w.token) {
          t.note('Log in first.');
          return;
        }
        const [h, p, s] = w.token.split('.');
        const payload = JSON.parse(fromB64url(p)) as Record<string, unknown>;
        payload.role = 'admin';
        w.token = `${h}.${b64url(JSON.stringify(payload))}.${s}`;
        w.explain = explainJwt(w.token);
        t.work('browser', 'edit payload: role = "admin"', {
          tone: 'err',
          detail: w.explain,
          caption: 'Decoding and re-encoding the payload is easy. But the attacker cannot produce a matching signature without the secret, so the old one stays.',
        });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* OAuth 2.0 + OpenID Connect                                          */
/* ------------------------------------------------------------------ */

interface OAuthWorld {
  access: string | null;
  accessExp: number;
  refresh: string | null;
  idClaims: string;
  knows: ListItem[];
}

export const oauthOidc = defineLab({
  id: 'oauth-oidc',
  title: 'OAuth 2.0 + OpenID Connect: "Log in with Google"',
  category: 'Authentication',
  topics: ['OAuth', 'OpenID', 'SAML', 'Token Authentication'],
  summary: 'Follow the authorization-code flow with PKCE: redirect to Google, consent, get a one-time code, swap it for tokens on the back channel, read who the user is from the ID token, then call an API with the access token.',
  learn: [
    'OAuth 2.0 is delegated authorization: the user lets an app access an API on their behalf without giving the app their password.',
    'OpenID Connect adds authentication on top: an ID token (a JWT) says who the user is.',
    'The browser only carries a short-lived one-time code. The app exchanges it for tokens server-to-server.',
    'state protects against CSRF on the callback. PKCE (code_verifier/code_challenge) stops a stolen code from being used by someone else.',
    'Access tokens are short-lived; refresh tokens get new ones without asking the user again. SAML is the older XML-based enterprise SSO standard with the same idea.',
  ],
  nodes: [
    n('user', 'You (browser)', 'user', 0, 50),
    n('app', 'PhotoPrint app', 'server', 42, 8, 'OAuth client'),
    n('google', 'Google accounts', 'auth', 96, 8, 'authorization server'),
    n('photos', 'Google Photos API', 'service', 96, 92, 'resource server'),
  ],
  edges: edges('user-app', 'user-google', 'app-google', 'app-photos'),
  init: (): OAuthWorld => ({ access: null, accessExp: 0, refresh: null, idClaims: '(not logged in)', knows: [] }),
  view: (w) => ({
    panels: [
      kv(
        '🎫 Tokens held by the app (server side)',
        [
          ...(w.access ? [{ key: 'access_token', value: w.access, expiresAt: w.accessExp, ttlTotal: 60000, meta: 'scope: photos.readonly' }] : []),
          ...(w.refresh ? [{ key: 'refresh_token', value: w.refresh, expiresAt: null, meta: 'long-lived, stored encrypted' }] : []),
        ],
      ),
      code('🪪 ID token claims (OpenID Connect)', w.idClaims),
      list('🔐 Who knows what', w.knows),
    ],
  }),
  actions: [
    {
      id: 'login',
      label: 'Log in with Google',
      kind: 'primary',
      run: async (t, w, _i, ctx) => {
        const verifier = rid(43);
        const challenge = b64url(Uint8Array.from((await digest('SHA-256', verifier)).match(/../g)!.map((h) => parseInt(h, 16))));
        const state = rid(12);
        const code = rid(20);
        t.send('user', 'app', 'click "Log in with Google"', { ms: WAN });
        t.work('app', 'create state + PKCE verifier', { tone: 'secure', detail: `state          = ${state}\ncode_verifier  = ${verifier}\ncode_challenge = BASE64URL(SHA256(verifier)) = ${challenge}`, caption: 'The app keeps the verifier secret and sends only its hash (the challenge).' });
        const url = `https://accounts.google.com/o/oauth2/v2/auth\n  ?response_type=code\n  &client_id=photoprint-123.apps.googleusercontent.com\n  &redirect_uri=https://photoprint.app/callback\n  &scope=openid email photos.readonly\n  &state=${state}\n  &code_challenge=${challenge}&code_challenge_method=S256`;
        t.reply('app', 'user', '302 redirect to Google', { ms: WAN, detail: url });
        t.send('user', 'google', 'GET /authorize?…', { ms: WAN });
        t.reply('google', 'user', 'login + consent screen', { ms: WAN, caption: 'Google asks the user to log in (to Google, not the app) and to approve: "PhotoPrint wants to see your email and view your photos".' });
        t.send('user', 'google', 'Allow', { ms: WAN, tone: 'ok' });
        t.reply('google', 'user', '302 → /callback?code=…&state=…', { ms: WAN, detail: `https://photoprint.app/callback?code=${code}&state=${state}`, caption: 'The browser carries only a one-time code, valid for about a minute.' });
        t.send('user', 'app', 'GET /callback?code=…', { ms: WAN });
        t.work('app', 'state matches ✔', { tone: 'secure', caption: 'The returned state equals the one the app generated, so this callback belongs to a login it started.' });
        t.send('app', 'google', 'POST /token (code + verifier + secret)', {
          ms: 40,
          tone: 'secure',
          detail: `POST https://oauth2.googleapis.com/token\ngrant_type=authorization_code\ncode=${code}\ncode_verifier=${verifier}\nclient_id=photoprint-123\nclient_secret=••••••`,
          caption: 'Back channel: server to server. The tokens never pass through the browser.',
        });
        t.work('google', 'SHA256(verifier) == challenge ✔', { tone: 'secure', caption: 'PKCE: only the party that started the flow knows the verifier. A stolen code alone is useless.' });
        w.access = `ya29.${rid(24)}`;
        w.accessExp = ctx.now() + 60000;
        w.refresh = `1//${rid(20)}`;
        const claims = { iss: 'https://accounts.google.com', sub: '1098765432', email: 'asha@gmail.com', email_verified: true, aud: 'photoprint-123', iat: Math.floor(ctx.now() / 1000), exp: Math.floor(ctx.now() / 1000) + 3600 };
        w.idClaims = JSON.stringify(claims, null, 2);
        t.reply('google', 'app', '200 access + id + refresh tokens', { ms: 40, tone: 'secure', detail: { access_token: w.access, expires_in: 60, refresh_token: w.refresh, id_token: 'eyJhbGciOiJSUzI1NiJ9.<claims>.<signature>' } });
        t.work('app', 'verify id_token → asha@gmail.com', { tone: 'secure', detail: w.idClaims, caption: 'OpenID Connect: the app checks the ID token signature (Google public keys), issuer, audience and expiry. Now it knows who the user is.' });
        t.reply('app', 'user', '200 logged in (session cookie)', { ms: WAN });
        w.knows = [
          { key: 'pw', text: 'Your Google password: only you and Google', tone: 'ok' },
          { key: 'code', text: 'Authorization code: passed through the browser, single-use, useless without the PKCE verifier', tone: 'info' },
          { key: 'tok', text: 'Access + refresh tokens: only PhotoPrint’s server', tone: 'secure' },
          { key: 'scope', text: 'PhotoPrint can read photos but cannot read your Gmail (scope)', tone: 'ok' },
        ];
      },
    },
    {
      id: 'api',
      label: 'App calls the Photos API',
      run: (t, w, _i, ctx) => {
        if (!w.access) {
          t.note('Log in first.');
          return;
        }
        const valid = w.accessExp > ctx.now();
        t.send('app', 'photos', 'GET /v1/mediaItems · Bearer', { ms: 40, detail: `Authorization: Bearer ${w.access}` });
        t.work('photos', valid ? 'token valid, scope photos.readonly ✔' : 'token expired ✖', { tone: valid ? 'secure' : 'err' });
        t.reply('photos', 'app', valid ? '200 OK · 24 photos' : '401 invalid_token', { ms: 40, caption: valid ? 'The API trusts the token issued by Google.' : 'Access tokens are short-lived. Use the refresh token.' });
      },
    },
    {
      id: 'refresh',
      label: 'Refresh the access token',
      kind: 'ghost',
      run: (t, w, _i, ctx) => {
        if (!w.refresh) {
          t.note('Log in first.');
          return;
        }
        t.send('app', 'google', 'POST /token grant_type=refresh_token', { ms: 40, tone: 'secure' });
        w.access = `ya29.${rid(24)}`;
        w.accessExp = ctx.now() + 60000;
        t.reply('google', 'app', '200 new access_token', { ms: 40, tone: 'secure', caption: 'A fresh access token without bothering the user. Revoking the refresh token at Google ends the app’s access.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Authorization: RBAC                                                 */
/* ------------------------------------------------------------------ */

const ROLES: Record<string, string | null> = { 'anonymous (no token)': null, 'alice (admin)': 'admin', 'bob (editor)': 'editor', 'carol (viewer)': 'viewer' };
const REQS = ['GET /posts', 'POST /posts', 'DELETE /posts/1 (Bob’s post)', 'DELETE /posts/2 (Alice’s post)', 'GET /admin/users'];
const PERMS: Record<string, string[]> = {
  admin: ['posts:read', 'posts:create', 'posts:delete:any', 'users:read'],
  editor: ['posts:read', 'posts:create', 'posts:delete:own'],
  viewer: ['posts:read'],
};

interface RbacWorld {
  db: SqlDb;
  decisions: ListItem[];
}

export const rbac = defineLab({
  id: 'rbac',
  title: 'Authorization: roles, permissions, 401 vs 403',
  category: 'Authentication',
  topics: ['Authentication', 'API Security Best Practices', 'OWASP Risks'],
  summary: 'Authentication answers "who are you?"; authorization answers "may you do this?". Send requests as different users and watch the middleware decide using roles, permissions and ownership.',
  learn: [
    'Authenticate first (valid session/token) → 401 if not. Then authorize the specific action → 403 if not allowed.',
    'RBAC: users have roles, roles have permissions. Check permissions in code, not role names, so roles can change.',
    'Ownership checks matter: "editor may delete OWN posts". Forgetting them is Broken Access Control, #1 in the OWASP Top 10.',
    'Enforce on the server for every request. Hiding a button in the UI is not security.',
  ],
  nodes: [n('client', 'Client', 'client', 0, 50), n('api', 'API', 'auth', 48, 50, 'authn → authz → handler'), n('db', 'Database', 'db', 96, 50)],
  edges: edges('client-api', 'api-db'),
  init: (): RbacWorld => ({
    db: new SqlDb("CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT, owner TEXT); INSERT INTO posts (title, owner) VALUES ('Bob on caching','bob'), ('Alice on queues','alice'), ('Carol on DNS','carol');"),
    decisions: [],
  }),
  view: (w) => ({
    panels: [
      objTable('🛂 Permissions per role', Object.entries(PERMS).map(([role, ps]) => ({ role, permissions: ps.join(', ') })), 'role'),
      w.db.panel('posts', { title: '🗄️ posts' }),
      list('📜 Decisions', w.decisions.slice(0, 12)),
    ],
  }),
  actions: [
    {
      id: 'req',
      label: 'Send request',
      kind: 'primary',
      fields: [
        { name: 'who', label: 'As user', type: 'select', options: Object.keys(ROLES) },
        { name: 'req', label: 'Request', type: 'select', options: REQS },
      ],
      run: (t, w, i) => {
        const role = ROLES[i.who];
        const user = i.who.split(' ')[0];
        const route = i.req.split(' (')[0];
        t.send('client', 'api', route, { ms: WAN, detail: role ? `${route}\nAuthorization: Bearer <token for ${user}>` : `${route}\n(no Authorization header)` });
        if (!role) {
          t.work('api', 'authenticate ✖ no token', { tone: 'warn' });
          w.decisions.unshift({ key: `${w.decisions.length}`, text: `${user} → ${route}: 401`, tone: 'warn' });
          t.reply('api', 'client', '401 Unauthorized', { ms: WAN, caption: 'We do not know who you are. Log in and send a token.' });
          return;
        }
        t.work('api', `authenticate ✔ ${user} (role ${role})`, { tone: 'ok' });
        const perms = PERMS[role];
        let need = 'posts:read';
        let ok = false;
        let why = '';
        if (i.req.startsWith('GET /posts')) ok = perms.includes((need = 'posts:read'));
        else if (i.req.startsWith('POST')) ok = perms.includes((need = 'posts:create'));
        else if (i.req.startsWith('GET /admin')) ok = perms.includes((need = 'users:read'));
        else {
          const id = i.req.includes('/1') ? 1 : 2;
          const owner = String(w.db.get('SELECT owner FROM posts WHERE id = ?', [id])?.owner ?? '');
          if (perms.includes('posts:delete:any')) {
            ok = true;
            need = 'posts:delete:any';
          } else if (perms.includes('posts:delete:own')) {
            need = 'posts:delete:own';
            ok = owner === user;
            why = ok ? ` (owner is ${user})` : ` (owner is ${owner}, not ${user})`;
          } else need = 'posts:delete:*';
        }
        t.work('api', `authorize: needs ${need} → ${ok ? 'allow' : 'deny'}${why}`, { tone: ok ? 'ok' : 'warn', caption: ok ? 'The role grants this permission.' : `Role "${role}" lacks ${need}${why}.` });
        w.decisions.unshift({ key: `${w.decisions.length}`, text: `${user} → ${route}: ${ok ? 'allowed' : '403'}${why}`, tone: ok ? 'ok' : 'warn' });
        if (!ok) {
          t.reply('api', 'client', '403 Forbidden', { ms: WAN, caption: 'We know who you are, and you may not do this.' });
          return;
        }
        if (i.req.startsWith('DELETE')) {
          const id = i.req.includes('/1') ? 1 : 2;
          const r = w.db.run('DELETE FROM posts WHERE id = ?', [id]);
          t.call('api', 'db', `DELETE FROM posts WHERE id = ${id}`, `${r.changes} row`, { tone: 'db' });
          t.reply('api', 'client', r.changes ? '204 No Content' : '404 Not Found', { ms: WAN });
        } else if (i.req.startsWith('POST')) {
          w.db.run('INSERT INTO posts (title, owner) VALUES (?, ?)', [`New post by ${user}`, user]);
          t.call('api', 'db', 'INSERT INTO posts …', 'OK', { tone: 'db' });
          t.reply('api', 'client', '201 Created', { ms: WAN });
        } else {
          t.call('api', 'db', 'SELECT …', 'rows', { tone: 'db' });
          t.reply('api', 'client', '200 OK', { ms: WAN });
        }
      },
    },
  ],
});

export const authLabs = [passwordHashing, basicAuth, sessionCookies, jwtAuth, oauthOidc, rbac];
