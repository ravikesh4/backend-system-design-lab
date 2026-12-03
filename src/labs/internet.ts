import { kv, list, stats } from '../engine/panels';
import { aesEncrypt, fmtMs, rid } from '../engine/sim/util';
import { defineLab, type ListItem } from '../engine/types';
import { edges, n } from './common';

/* ------------------------------------------------------------------ */
/* What happens when you open a URL                                    */
/* ------------------------------------------------------------------ */

const DOMAINS: Record<string, { ip: string; ns: string; tld: string }> = {
  'example.com': { ip: '93.184.215.14', ns: 'a.iana-servers.net', tld: 'com' },
  'shop.dev': { ip: '34.117.59.81', ns: 'ns1.shop.dev', tld: 'dev' },
  'api.myapp.io': { ip: '172.67.1.10', ns: 'ns-cloud-a1.googledomains.com', tld: 'io' },
};
const BROWSER_TTL = 30;
const RESOLVER_TTL = 120;

interface NetWorld {
  browserDns: Map<string, { ip: string; exp: number }>;
  resolverDns: Map<string, { ip: string; exp: number }>;
  conns: Map<string, number>;
  last: Record<string, string>;
}

export const requestLifecycle = defineLab({
  id: 'request-lifecycle',
  title: 'What happens when you open a URL',
  category: 'Internet',
  topics: ['How does the internet work?', 'What is HTTP?', 'What is Domain Name?', 'DNS and how it works?', 'HTTPS', 'SSL/TLS', 'Browsers and how they work?'],
  summary:
    'Follow one page load: DNS turns the name into an IP address (with caching at every level), TCP opens a connection, TLS encrypts it, then the HTTP request and response travel and the browser renders.',
  learn: [
    'DNS is a distributed phone book: root servers point to TLD servers (.com), which point to the domain’s own authoritative servers.',
    'Every DNS answer has a TTL. Browsers, operating systems and resolvers cache it, so the full lookup is rare.',
    'TCP needs a handshake (SYN, SYN-ACK, ACK) before data flows: one round trip.',
    'TLS 1.3 adds one more round trip to agree on keys and prove the server’s identity with a certificate.',
    'Keep-alive reuses an open connection, so the next request skips both handshakes.',
  ],
  tryThis: [
    'Visit example.com: full DNS lookup + handshakes.',
    'Visit it again: DNS from browser cache and connection reused.',
    'Clear browser DNS + close connections, visit again: the resolver still has it cached.',
    'Switch to plain HTTP and compare the round trips.',
  ],
  nodes: [
    n('browser', 'Browser', 'browser', 0, 55, 'Chrome'),
    n('resolver', 'DNS resolver', 'dns', 28, 8, 'ISP or 1.1.1.1'),
    n('root', 'Root DNS server', 'dns', 62, 0, '"." zone'),
    n('tld', 'TLD DNS server', 'dns', 100, 12, '.com / .dev / .io'),
    n('auth', 'Authoritative DNS', 'dns', 100, 52, "the domain's NS"),
    n('server', 'Web server', 'server', 55, 95, 'the site itself'),
  ],
  edges: edges('browser-resolver', 'resolver-root', 'resolver-tld', 'resolver-auth', 'browser-server'),
  settings: [{ name: 'proto', label: 'Protocol', type: 'select', options: ['HTTPS (TLS 1.3)', 'HTTP (no encryption)'] }],
  init: (): NetWorld => ({ browserDns: new Map(), resolverDns: new Map(), conns: new Map(), last: {} }),
  view: (w, ctx) => {
    const now = ctx.now();
    const map = (m: Map<string, { ip: string; exp: number }>, ttl: number) =>
      [...m.entries()].filter(([, v]) => v.exp > now).map(([k, v]) => ({ key: k, value: `A ${v.ip}`, expiresAt: v.exp, ttlTotal: ttl * 1000 }));
    return {
      panels: [
        kv('📖 Browser DNS cache', map(w.browserDns, BROWSER_TTL)),
        kv('📖 Resolver DNS cache', map(w.resolverDns, RESOLVER_TTL)),
        kv(
          '🔌 Open keep-alive connections',
          [...w.conns.entries()].filter(([, e]) => e > now).map(([k, e]) => ({ key: k, value: 'TCP + TLS ready', expiresAt: e, ttlTotal: 20000 })),
        ),
        stats('⏱️ Last page load', { DNS: w.last.dns ?? '—', 'TCP + TLS': w.last.conn ?? '—', 'HTTP request': w.last.http ?? '—', total: w.last.total ?? '—' }),
      ],
    };
  },
  actions: [
    {
      id: 'visit',
      label: 'Open https://<domain>/',
      kind: 'primary',
      fields: [{ name: 'domain', label: 'Domain', type: 'select', options: Object.keys(DOMAINS) }],
      run: (t, w, i, ctx) => {
        const d = i.domain;
        const info = DOMAINS[d];
        const https = i.proto.startsWith('HTTPS');
        const now = ctx.now();
        const t0 = t.elapsed;
        const cached = w.browserDns.get(d);
        if (cached && cached.exp > now) {
          t.work('browser', `DNS cache hit: ${cached.ip}`, {
            tone: 'ok',
            caption: `The browser already knows ${d} = ${cached.ip} (TTL ${Math.ceil((cached.exp - now) / 1000)} s left). No DNS traffic at all.`,
          });
        } else {
          t.work('browser', 'DNS cache: miss', { caption: 'The browser (and OS) have no fresh entry, so they ask the configured DNS resolver.' });
          t.send('browser', 'resolver', `A? ${d}`, { tone: 'event', ms: 10, detail: `;; QUESTION SECTION:\n;${d}.  IN  A` });
          const rc = w.resolverDns.get(d);
          if (rc && rc.exp > now) {
            t.work('resolver', 'resolver cache hit', { tone: 'ok', caption: 'Another user of this resolver looked it up recently, so it answers from its cache.' });
          } else {
            t.call('resolver', 'root', `who handles .${info.tld}?`, `ask the .${info.tld} TLD servers`, {
              tone: 'event',
              ms: 25,
              caption: 'The root servers do not know the IP. They only know which servers are responsible for each top-level domain.',
            });
            t.call('resolver', 'tld', `who handles ${d}?`, `ask ${info.ns}`, {
              tone: 'event',
              ms: 25,
              caption: `The .${info.tld} servers know which name servers the domain owner registered.`,
            });
            t.call('resolver', 'auth', `A? ${d}`, `${info.ip} TTL ${RESOLVER_TTL}`, {
              tone: 'event',
              ms: 25,
              caption: 'The authoritative server has the real record and returns the IP with a TTL that says how long it may be cached.',
              detail: `;; ANSWER SECTION:\n${d}.  ${RESOLVER_TTL}  IN  A  ${info.ip}`,
            });
            w.resolverDns.set(d, { ip: info.ip, exp: now + RESOLVER_TTL * 1000 });
          }
          w.browserDns.set(d, { ip: info.ip, exp: now + BROWSER_TTL * 1000 });
          t.reply('resolver', 'browser', `${d} = ${info.ip}`, { tone: 'event', ms: 10, caption: `The browser caches the answer for ${BROWSER_TTL} s.` });
        }
        const t1 = t.elapsed;
        const conn = w.conns.get(d);
        if (conn && conn > now) {
          t.note('An open connection to this server already exists (keep-alive), so TCP and TLS handshakes are skipped.', { title: 'Reuse connection', tone: 'ok' });
        } else {
          t.send('browser', 'server', 'TCP SYN', { ms: 15, caption: `Open a TCP connection to ${info.ip}:${https ? 443 : 80}. Step 1 of the three-way handshake.` });
          t.reply('server', 'browser', 'SYN-ACK', { ms: 15, caption: 'The server agrees and acknowledges.' });
          t.send('browser', 'server', 'ACK', { ms: 0, caption: 'The browser acknowledges. The connection is open after one round trip.' });
          if (https) {
            t.send('browser', 'server', 'TLS ClientHello', {
              tone: 'secure',
              ms: 15,
              caption: 'The browser lists the ciphers it supports and sends its half of an ECDHE key exchange.',
              detail: `TLS 1.3 ClientHello\n  server_name (SNI): ${d}\n  cipher_suites: TLS_AES_128_GCM_SHA256, TLS_CHACHA20_POLY1305_SHA256\n  key_share: x25519 <public key>`,
            });
            t.reply('server', 'browser', 'ServerHello + Certificate', {
              tone: 'secure',
              ms: 15,
              caption: 'The server picks a cipher, sends its key share and its certificate. From here everything is encrypted.',
              detail: `ServerHello: TLS_AES_128_GCM_SHA256, key_share x25519\nCertificate: CN=${d}\n  issuer: R11 (Let's Encrypt)\n  valid: 2026-01-01 → 2026-04-01\nCertificateVerify, Finished`,
            });
            t.work('browser', 'verify certificate ✔', {
              tone: 'secure',
              ms: 2,
              caption: `The browser checks the certificate is for ${d}, signed by a trusted authority and not expired. Both sides now derive the same session keys.`,
            });
          }
          w.conns.set(d, ctx.now() + 20000);
        }
        const t2 = t.elapsed;
        t.send('browser', 'server', `GET / HTTP/${https ? '2' : '1.1'}`, {
          ms: 15,
          detail: `GET / HTTP/${https ? '2' : '1.1'}\nHost: ${d}\nUser-Agent: Mozilla/5.0\nAccept: text/html\nAccept-Encoding: gzip, br\nCookie: lang=en`,
        });
        t.work('server', 'route → render page', { ms: 30, caption: 'The server matches the route, runs application code, maybe queries a database, and builds the HTML.' });
        t.reply('server', 'browser', '200 OK · text/html', {
          ms: 15,
          detail: 'HTTP/2 200\ncontent-type: text/html; charset=utf-8\ncontent-encoding: br\ncache-control: max-age=0\ncontent-length: 14230\n\n<!doctype html>…',
        });
        t.work('browser', 'parse HTML → DOM → CSS → paint', {
          ms: 40,
          caption: 'The browser parses HTML into the DOM, fetches CSS, JS and images (reusing the connection), lays out the page and paints pixels.',
        });
        w.last = { dns: fmtMs(t1 - t0), conn: fmtMs(t2 - t1), http: fmtMs(t.elapsed - t2), total: fmtMs(t.elapsed - t0) };
        t.note(`Page loaded in ${fmtMs(t.elapsed - t0)}: DNS ${w.last.dns}, connection ${w.last.conn}, request + render ${w.last.http}.`, { title: 'Done', tone: 'ok' });
      },
    },
    {
      id: 'cleardns',
      label: 'Clear browser DNS cache',
      kind: 'ghost',
      run: (t, w) => {
        w.browserDns.clear();
        t.work('browser', 'DNS cache cleared', { caption: 'Like chrome://net-internals/#dns → Clear host cache. The resolver still has its own cache.' });
      },
    },
    {
      id: 'close',
      label: 'Close open connections',
      kind: 'ghost',
      run: (t, w) => {
        w.conns.clear();
        t.work('browser', 'connections closed', { caption: 'The next request must do the TCP and TLS handshakes again.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* HTTP vs HTTPS on public Wi-Fi                                       */
/* ------------------------------------------------------------------ */

interface MitmWorld {
  captured: ListItem[];
}

export const httpsMitm = defineLab({
  id: 'https-mitm',
  title: 'HTTP vs HTTPS on public Wi-Fi',
  category: 'Internet',
  topics: ['HTTPS', 'SSL/TLS', 'Web Security'],
  summary: 'An attacker on the same café Wi-Fi copies every packet. Over HTTP they read your password. Over HTTPS they see only ciphertext, and a fake certificate is rejected by the browser.',
  learn: [
    'HTTP sends everything as plain text. Anyone on the path (Wi-Fi, ISP, proxy) can read or change it.',
    'HTTPS = HTTP inside TLS. The handshake agrees on session keys; after that the traffic is encrypted (here: real AES-GCM in your browser).',
    'The certificate proves the server is really bank.com. A man-in-the-middle cannot get a trusted certificate for a domain it does not control.',
    'Even with HTTPS an observer still sees the server name (SNI), IP addresses and traffic size.',
    'HSTS tells browsers to always use HTTPS for a domain and not let users click through certificate errors.',
  ],
  tryThis: ['Log in over HTTP and read the attacker panel.', 'Log in over HTTPS and compare.', 'Try the fake certificate attack.'],
  nodes: [
    n('browser', 'Your laptop', 'client', 0, 45),
    n('wifi', 'Café Wi-Fi router', 'router', 42, 45),
    n('attacker', 'Attacker', 'attacker', 42, 95, 'same Wi-Fi, sniffing'),
    n('server', 'bank.com', 'bank', 95, 45, 'login server'),
  ],
  edges: edges('browser-wifi', 'wifi-server', '~wifi-attacker'),
  init: (): MitmWorld => ({ captured: [] }),
  view: (w) => ({
    panels: [list('🕵️ What the attacker captured', w.captured, 'Everything that passes through the Wi-Fi router is copied here.', true)],
    nodes: { attacker: { badge: `${w.captured.length} packets captured`, tone: 'err' } },
  }),
  actions: [
    {
      id: 'http',
      label: 'Log in over HTTP',
      kind: 'danger',
      fields: [
        { name: 'user', label: 'Username', default: 'asha' },
        { name: 'pass', label: 'Password', default: 'hunter2' },
      ],
      run: (t, w, i) => {
        const body = `username=${i.user}&password=${i.pass}`;
        const req = `POST /login HTTP/1.1\nHost: bank.com\nContent-Type: application/x-www-form-urlencoded\n\n${body}`;
        t.send('browser', 'wifi', 'POST /login (plain text)', { tone: 'warn', ms: 3, detail: req });
        w.captured.unshift({ key: rid(), text: `🔓 ${body}`, tone: 'err', meta: 'HTTP' });
        t.send('wifi', 'attacker', 'copy of packet', {
          tone: 'err',
          ms: 1,
          caption: 'The attacker sniffs the Wi-Fi (for example with Wireshark). HTTP is plain text, so the password is right there.',
          detail: req,
        });
        t.send('wifi', 'server', 'POST /login', { ms: 15 });
        const sid = rid(16);
        t.reply('server', 'wifi', '200 OK · Set-Cookie: session', { ms: 15, detail: `HTTP/1.1 200 OK\nSet-Cookie: session=${sid}` });
        w.captured.unshift({ key: rid(), text: `🔓 Set-Cookie: session=${sid}`, tone: 'err', meta: 'HTTP' });
        t.send('wifi', 'attacker', 'copy of response', {
          tone: 'err',
          ms: 1,
          caption: 'The session cookie is also visible. The attacker can paste it into their own browser and be logged in as you (session hijacking).',
        });
        t.reply('wifi', 'browser', '200 OK', { ms: 3 });
      },
    },
    {
      id: 'https',
      label: 'Log in over HTTPS',
      kind: 'primary',
      fields: [
        { name: 'user', label: 'Username', default: 'asha' },
        { name: 'pass', label: 'Password', default: 'hunter2' },
      ],
      run: async (t, w, i) => {
        t.call('browser', 'server', 'TLS ClientHello', 'ServerHello + certificate', {
          tone: 'secure',
          ms: 35,
          caption: 'TLS handshake through the router. The attacker sees it, but it only contains public key shares and the certificate.',
        });
        w.captured.unshift({ key: rid(), text: 'TLS handshake: SNI=bank.com, public key shares, certificate (no secrets)', tone: 'info', meta: 'HTTPS' });
        t.work('browser', 'verify certificate ✔', { tone: 'secure', caption: 'Issued for bank.com by a trusted CA and not expired, so this really is the bank.' });
        const body = `username=${i.user}&password=${i.pass}`;
        const { cipherB64, keyHex } = await aesEncrypt(`POST /login HTTP/2\nhost: bank.com\n\n${body}`);
        t.work('browser', 'encrypt with session key', {
          tone: 'secure',
          caption: 'The request is encrypted with AES-GCM using the session key agreed during the handshake. This demo really encrypts it.',
          detail: `session key (only browser and server know it): ${keyHex}\n\nciphertext:\n${cipherB64}`,
        });
        t.send('browser', 'server', 'POST /login (encrypted)', { tone: 'secure', ms: 18, detail: `TLS application_data\n${cipherB64}` });
        w.captured.unshift({ key: rid(), text: `🔒 ${cipherB64.slice(0, 70)}…`, tone: 'ok', meta: 'HTTPS' });
        t.send('wifi', 'attacker', 'copy of packet', {
          tone: 'info',
          ms: 1,
          caption: 'The attacker only gets ciphertext. Without the session key it is random-looking bytes.',
          detail: cipherB64,
        });
        t.reply('server', 'browser', '200 OK (encrypted)', { tone: 'secure', ms: 18 });
      },
    },
    {
      id: 'fake',
      label: 'Attacker presents a fake certificate',
      kind: 'ghost',
      run: (t, w) => {
        t.send('browser', 'attacker', 'TLS ClientHello', {
          tone: 'secure',
          ms: 5,
          caption: 'The attacker uses ARP spoofing so your traffic goes to their machine instead of the router.',
        });
        t.reply('attacker', 'browser', 'certificate "bank.com" (self-signed)', {
          tone: 'err',
          ms: 5,
          detail: 'Certificate: CN=bank.com\n  issuer: CN=bank.com (self-signed)\n  not in the browser trust store',
        });
        t.work('browser', 'verify certificate ✖', {
          tone: 'err',
          caption: 'The certificate is not signed by a trusted authority: NET::ERR_CERT_AUTHORITY_INVALID. The browser stops before sending any data.',
        });
        w.captured.unshift({ key: rid(), text: 'MITM attempt failed: victim refused the fake certificate', tone: 'warn', meta: 'HTTPS' });
      },
    },
  ],
});

export const internetLabs = [requestLifecycle, httpsMitm];
