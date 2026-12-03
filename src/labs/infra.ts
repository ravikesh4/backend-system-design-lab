import { bars, code, kv, list, objTable, stats } from '../engine/panels';
import { fmtMs, num, rid } from '../engine/sim/util';
import type { PacketSpec, Tracer } from '../engine/tracer';
import { defineLab, type BarItem, type EdgeDef, type ListItem, type NodeDef } from '../engine/types';
import { edges, n, WAN } from './common';

/* ------------------------------------------------------------------ */
/* Nginx reverse proxy                                                 */
/* ------------------------------------------------------------------ */

const NGINX_CONF = `server {
  listen 443 ssl http2;
  server_name shop.example;
  ssl_certificate /etc/letsencrypt/live/shop.example/fullchain.pem;
  gzip on;

  location / {                       # static files
    root /var/www/shop;
    try_files $uri /index.html;
  }
  location /api/products {           # cached for 10 s
    proxy_cache api_cache;
    proxy_cache_valid 200 10s;
    proxy_pass http://app;
  }
  location /api/ {
    proxy_pass http://app;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto https;
    proxy_next_upstream error timeout;
  }
  location /admin { allow 10.0.0.0/8; deny all; }
}
upstream app { server 127.0.0.1:3000; server 127.0.0.1:3001; }`;

interface ProxyWorld {
  rr: number;
  cache: Map<string, number>;
  access: ListItem[];
  app1Up: boolean;
}

export const reverseProxy = defineLab({
  id: 'reverse-proxy',
  title: 'Web server & reverse proxy (Nginx)',
  category: 'Web servers & DevOps',
  topics: ['Learn about Web Servers', 'Nginx', 'Caddy', 'Apache', 'HTTPS'],
  summary: 'One Nginx in front of your app: it terminates TLS, serves static files from disk, compresses responses, caches some API responses, load-balances the rest to app processes and blocks private paths.',
  learn: [
    'A reverse proxy sits in front of your servers. Clients only ever talk to it.',
    'TLS termination: Nginx handles certificates and encryption, so app servers speak plain HTTP on a private network.',
    'Static files are served straight from disk (sendfile), far faster than going through application code.',
    'proxy_cache stores upstream responses; proxy_next_upstream retries another app server when one fails.',
    'Caddy does the same with automatic HTTPS; Apache and IIS are the other classic web servers.',
  ],
  nodes: [
    n('browser', 'Browser', 'browser', 0, 50),
    n('nginx', 'Nginx', 'proxy', 40, 50, ':443 reverse proxy'),
    n('disk', 'Static files', 'disk', 40, 98, '/var/www/shop'),
    n('app1', 'App :3000', 'server', 92, 10),
    n('app2', 'App :3001', 'server', 92, 90),
  ],
  edges: edges('browser-nginx', 'nginx-disk', 'nginx-app1', 'nginx-app2'),
  init: (): ProxyWorld => ({ rr: 0, cache: new Map(), access: [], app1Up: true }),
  view: (w, ctx) => ({
    panels: [
      code('⚙️ nginx.conf', NGINX_CONF),
      kv('🗃️ proxy_cache', [...w.cache.entries()].filter(([, e]) => e > ctx.now()).map(([k, e]) => ({ key: k, value: '200 OK (cached body)', expiresAt: e, ttlTotal: 10000 }))),
      list('📜 access.log', w.access.slice(0, 12)),
    ],
    nodes: { app1: { down: !w.app1Up, badge: w.app1Up ? 'up' : 'down', tone: w.app1Up ? 'ok' : 'err' } },
  }),
  actions: [
    {
      id: 'req',
      label: 'Browser requests a URL',
      kind: 'primary',
      fields: [{ name: 'path', label: 'Path', type: 'select', options: ['/index.html', '/api/products', '/api/orders', '/admin'] }],
      run: (t, w, i, ctx) => {
        const p = i.path;
        const log = (status: number, note: string) => w.access.unshift({ key: rid(), text: `203.0.113.7 "GET ${p}" ${status} ${note}`, tone: status >= 400 ? 'warn' : 'ok' });
        t.send('browser', 'nginx', `GET ${p} (TLS)`, { ms: WAN, tone: 'secure' });
        t.work('nginx', 'decrypt TLS · match location', { tone: 'secure', caption: 'Nginx holds the certificate and decrypts the request, then picks the matching location block.' });
        if (p === '/admin') {
          log(403, 'denied');
          t.reply('nginx', 'browser', '403 Forbidden', { ms: WAN, caption: '"allow 10.0.0.0/8; deny all;" The request never reaches the app.' });
          return;
        }
        if (p === '/index.html') {
          t.call('nginx', 'disk', 'sendfile /var/www/shop/index.html', '14 KB', { tone: 'db', ms: 1, caption: 'Static file straight from disk, no application code involved.' });
          t.work('nginx', 'gzip 14 KB → 4 KB', { ms: 0.5 });
          log(200, 'static');
          t.reply('nginx', 'browser', '200 OK · gzip', { ms: WAN });
          return;
        }
        const cacheable = p === '/api/products';
        if (cacheable && (w.cache.get(p) ?? 0) > ctx.now()) {
          log(200, 'cache HIT');
          t.reply('nginx', 'browser', '200 OK · X-Cache: HIT', { ms: WAN, caption: 'Served from Nginx’s proxy cache; the app servers were not touched.' });
          return;
        }
        const order = w.rr++ % 2 === 0 ? ['app1', 'app2'] : ['app2', 'app1'];
        for (const a of order) {
          const up = a === 'app2' || w.app1Up;
          const port = a === 'app1' ? 3000 : 3001;
          t.call('nginx', a, `GET ${p} · X-Forwarded-For`, up ? '200' : '✖ connection refused', {
            ms: up ? 30 : 2,
            backTone: up ? 'res' : 'err',
            detail: `GET ${p} HTTP/1.1\nHost: shop.example\nX-Forwarded-For: 203.0.113.7\nX-Forwarded-Proto: https`,
            caption: up ? `Proxied over plain HTTP to 127.0.0.1:${port}. The app sees the real client IP in X-Forwarded-For.` : `:${port} is down. proxy_next_upstream retries the other app server.`,
          });
          if (up) break;
        }
        if (cacheable) {
          w.cache.set(p, ctx.now() + 10000);
          t.work('nginx', 'store in proxy_cache (10 s)', { tone: 'cache' });
        }
        log(200, cacheable ? 'cache MISS' : 'proxied');
        t.reply('nginx', 'browser', '200 OK', { ms: WAN });
      },
    },
    {
      id: 'toggle',
      label: 'Toggle App :3000 up / down',
      kind: 'danger',
      run: (t, w) => {
        w.app1Up = !w.app1Up;
        t.work('app1', w.app1Up ? 'restarted ✔' : '💥 crashed', { tone: w.app1Up ? 'ok' : 'err' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* CI/CD pipeline                                                      */
/* ------------------------------------------------------------------ */

const BUGS = ['no bug', 'a unit test fails', 'bug only shows in production'];
const DEPLOY = ['blue-green', 'canary (10% → 100%)'];

interface CiWorld {
  ver: number;
  live: 'blue' | 'green';
  envVer: Record<'blue' | 'green', number>;
  split: Record<'blue' | 'green', number>;
  stages: ListItem[];
}

export const cicd = defineLab({
  id: 'ci-cd',
  title: 'CI/CD: tests, build, blue-green & canary deploys',
  category: 'Web servers & DevOps',
  topics: ['CI / CD', 'Unit Testing', 'Integration Testing', 'Functional Testing', 'Containerization vs Virtualization'],
  summary: 'Push a commit and follow it through the pipeline: lint, unit tests, integration tests against a real database container, Docker image, registry, then a blue-green or canary rollout with automatic rollback.',
  learn: [
    'Continuous integration: every push is built and tested automatically, so broken code is caught in minutes.',
    'Test pyramid: many fast unit tests, fewer integration tests (real DB in a container), a few end-to-end/functional tests.',
    'The build output is an immutable, versioned image (app:v7). The same image goes to staging and production.',
    'Blue-green: deploy to the idle environment, then switch all traffic at once. Rollback = switch back.',
    'Canary: send a small share of traffic to the new version, watch error rates, then increase or roll back automatically.',
  ],
  tryThis: ['Push with no bug (blue-green).', 'Push with a failing unit test: the pipeline stops.', 'Switch to canary and push a production-only bug: automatic rollback at 10%.'],
  nodes: [
    n('dev', 'Developer', 'dev', 0, 50),
    n('repo', 'GitHub', 'git', 20, 50, 'main branch'),
    n('ci', 'CI runner', 'ci', 42, 50, 'GitHub Actions'),
    n('registry', 'Image registry', 'registry', 66, 5),
    n('router', 'Traffic router', 'lb', 66, 92, 'load balancer'),
    n('blue', 'Blue environment', 'server', 96, 60),
    n('green', 'Green environment', 'server', 96, 100),
  ],
  edges: (w: CiWorld): EdgeDef[] => [
    ...edges('dev-repo', 'repo-ci', 'ci-registry', 'ci-blue', 'ci-green'),
    { from: 'router', to: 'blue', label: `${w.split.blue}%`, tone: w.split.blue ? 'ok' : undefined, dashed: !w.split.blue },
    { from: 'router', to: 'green', label: `${w.split.green}%`, tone: w.split.green ? 'ok' : undefined, dashed: !w.split.green },
  ],
  settings: [
    { name: 'bug', label: 'This commit', type: 'select', options: BUGS },
    { name: 'deploy', label: 'Deploy strategy', type: 'select', options: DEPLOY },
  ],
  init: (): CiWorld => ({ ver: 1, live: 'blue', envVer: { blue: 1, green: 0 }, split: { blue: 100, green: 0 }, stages: [] }),
  view: (w) => ({
    panels: [
      list('🔧 Last pipeline run', w.stages),
      stats('🚦 Production', { 'blue runs': w.envVer.blue ? `v${w.envVer.blue}` : '—', 'green runs': w.envVer.green ? `v${w.envVer.green}` : '—', 'traffic → blue': `${w.split.blue}%`, 'traffic → green': `${w.split.green}%` }),
    ],
    nodes: {
      blue: { badge: `${w.envVer.blue ? `v${w.envVer.blue}` : 'empty'} · ${w.split.blue}% traffic`, tone: w.split.blue ? 'ok' : 'info' },
      green: { badge: `${w.envVer.green ? `v${w.envVer.green}` : 'empty'} · ${w.split.green}% traffic`, tone: w.split.green ? 'ok' : 'info' },
    },
  }),
  actions: [
    {
      id: 'push',
      label: 'git push a change',
      kind: 'primary',
      run: (t, w, i) => {
        const sha = rid(7);
        const v = w.ver + 1;
        w.stages = [];
        const stage = (name: string, ok: boolean, meta: string, ms: number, caption?: string) => {
          w.stages.push({ key: name, text: `${ok ? '✔' : '✖'} ${name}`, meta, tone: ok ? 'ok' : 'err' });
          t.work('ci', `${ok ? '✔' : '✖'} ${name}`, { tone: ok ? 'ok' : 'err', ms, caption, detail: meta });
        };
        t.send('dev', 'repo', `git push (commit ${sha})`, { ms: 500 });
        t.send('repo', 'ci', 'webhook: push to main', { tone: 'event', ms: 200, caption: 'GitHub triggers the workflow defined in .github/workflows/ci.yml.' });
        stage('checkout + npm ci', true, 'cache hit on node_modules', 15000);
        stage('lint + typecheck', true, 'eslint, tsc --noEmit', 8000);
        const unitOk = i.bug !== BUGS[1];
        stage('unit tests', unitOk, unitOk ? '214 passed' : '213 passed, 1 failed: cart.total() rounds wrong', 12000, 'Hundreds of fast tests with no network or database.');
        if (!unitOk) {
          t.send('ci', 'repo', 'status: ✖ failed', { tone: 'err', ms: 200 });
          t.send('repo', 'dev', 'PR check failed', { tone: 'err', ms: 200, caption: 'The pipeline stops. Nothing is built or deployed. The developer fixes the test and pushes again.' });
          return;
        }
        stage('integration tests', true, 'postgres:16 service container · 38 passed', 40000, 'Tests run against a real PostgreSQL started as a throwaway container.');
        stage('docker build', true, `app:v${v} (142 MB)`, 30000);
        t.call('ci', 'registry', `docker push app:v${v}`, 'pushed', { ms: 8000, caption: 'The exact image that passed the tests is stored and will be deployed.' });
        const idle = w.live === 'blue' ? 'green' : 'blue';
        w.envVer[idle] = v;
        w.ver = v;
        t.send('ci', idle, `deploy app:v${v}`, { ms: 20000, caption: `The new version goes to the idle ${idle} environment. Users are still on ${w.live}.` });
        t.call('router', idle, 'GET /healthz', '200 ready', { ms: 2000, caption: 'Readiness check before any real traffic arrives.' });
        const prodBug = i.bug === BUGS[2];
        if (i.deploy === DEPLOY[0]) {
          w.split = { blue: idle === 'blue' ? 100 : 0, green: idle === 'green' ? 100 : 0 };
          w.live = idle;
          t.work('router', `switch 100% → ${idle}`, { tone: 'ok', caption: 'Blue-green: all traffic moves at once. The old environment stays up for an instant rollback.' });
          if (prodBug) t.note(`v${v} has a bug only real traffic triggers, and it now hits 100% of users. Use "Roll back" to switch back. Canary would have limited the damage.`, { tone: 'err', title: 'Bug in production' });
          stage('deployed', !prodBug, `v${v} live (blue-green)`, 0);
          return;
        }
        w.split = { blue: idle === 'blue' ? 10 : 90, green: idle === 'green' ? 10 : 90 };
        t.work('router', `canary: 10% → ${idle}`, { tone: 'warn', ms: 300000, caption: 'Only 10% of users get the new version. Error rate and latency are watched for 5 minutes.' });
        if (prodBug) {
          w.split = { blue: idle === 'blue' ? 0 : 100, green: idle === 'green' ? 0 : 100 };
          t.work('router', 'error rate 4.8% > 1% → auto rollback', { tone: 'err', caption: 'The canary is unhealthy, so traffic goes back to the old version automatically. Only 10% of users saw errors, for a few minutes.' });
          stage('canary analysis', false, 'errors 4.8% (threshold 1%) → rolled back', 0);
          return;
        }
        w.split = { blue: idle === 'blue' ? 100 : 0, green: idle === 'green' ? 100 : 0 };
        w.live = idle;
        t.work('router', `canary healthy → 100% ${idle}`, { tone: 'ok' });
        stage('canary analysis', true, 'errors 0.1%, p95 210 ms → promoted', 0);
      },
    },
    {
      id: 'rollback',
      label: 'Roll back (switch traffic)',
      kind: 'ghost',
      run: (t, w) => {
        const other = w.live === 'blue' ? 'green' : 'blue';
        if (!w.envVer[other]) {
          t.note('Nothing to roll back to.');
          return;
        }
        w.live = other;
        w.split = { blue: other === 'blue' ? 100 : 0, green: other === 'green' ? 100 : 0 };
        t.work('router', `switch 100% → ${other} (v${w.envVer[other]})`, { tone: 'warn', caption: 'Rollback takes seconds because the previous version is still running.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Containers & Kubernetes                                             */
/* ------------------------------------------------------------------ */

interface Pod {
  name: string;
  ver: number;
  status: string;
}
interface K8sWorld {
  desired: number;
  ver: number;
  pods: Pod[];
  events: ListItem[];
}

const newPod = (w: K8sWorld, ver: number): Pod => {
  const p = { name: `web-${rid(5)}`, ver, status: 'Pending' };
  w.pods.push(p);
  return p;
};

function startPods(t: Tracer, w: K8sWorld, pods: Pod[]) {
  if (!pods.length) return;
  t.many(
    pods.map((p) => ['cp', p.name, 'schedule on node', 'info'] as PacketSpec),
    { ms: 500, caption: 'The scheduler picks a node for each new pod (status Pending).' },
  );
  pods.forEach((p) => (p.status = 'ContainerCreating'));
  t.work(pods.map((p) => p.name), 'pull image · start container', { ms: 3000, caption: 'The kubelet on each node pulls the image and starts the container.' });
  pods.forEach((p) => (p.status = 'Running'));
  t.work(pods.map((p) => p.name), 'readiness probe ✔ → Running', { tone: 'ok', ms: 2000, caption: 'Only pods that pass their readiness probe receive traffic from the Service.' });
  for (const p of pods) w.events.unshift({ key: `${p.name}-up`, text: `Started pod ${p.name} (v${p.ver})`, tone: 'ok' });
}

export const kubernetes = defineLab({
  id: 'kubernetes',
  title: 'Containers & Kubernetes: self-healing, scaling, rolling updates',
  category: 'Web servers & DevOps',
  topics: ['Containerization vs Virtualization', 'Docker', 'Kubernetes', 'LXC'],
  summary: 'You declare "3 replicas of web:v1". The control plane keeps reality matching that: it replaces crashed pods, adds pods when you scale, and swaps versions one pod at a time during a rolling update.',
  learn: [
    'A container packages the app with its dependencies and runs as an isolated process sharing the host kernel. Lighter than a VM, which has its own OS.',
    'Kubernetes is declarative: you store the desired state; controllers loop forever comparing it with the actual state and fixing differences.',
    'A crashed pod is replaced automatically (self-healing). Scaling is just changing replicas.',
    'Rolling update (maxSurge 1, maxUnavailable 0): start one new pod, wait until ready, stop one old pod, repeat. No downtime.',
  ],
  tryThis: ['Apply the deployment.', 'Kill a pod and watch it come back.', 'Scale to 5, then run a rolling update to v2.'],
  nodes: (w: K8sWorld): NodeDef[] => [
    n('you', 'kubectl', 'dev', 0, 50, 'you'),
    n('cp', 'Control plane', 'gateway', 35, 50, 'API server + controllers'),
    ...w.pods.map((p, k) => {
      const col = w.pods.length > 4 ? k % 2 : 0;
      const rows = w.pods.length > 4 ? Math.ceil(w.pods.length / 2) : w.pods.length;
      const row = w.pods.length > 4 ? Math.floor(k / 2) : k;
      return n(p.name, p.name, 'pod', col ? 98 : 72, rows === 1 ? 50 : (row / (rows - 1)) * 100, `v${p.ver} · ${p.status}`);
    }),
  ],
  edges: (w: K8sWorld): EdgeDef[] => [{ from: 'you', to: 'cp' }, ...w.pods.map((p) => ({ from: 'cp', to: p.name, dashed: p.status !== 'Running' }))],
  init: (): K8sWorld => ({ desired: 0, ver: 1, pods: [], events: [] }),
  view: (w) => ({
    panels: [
      objTable('📦 Pods', w.pods.map((p) => ({ pod: p.name, image: `web:v${p.ver}`, status: p.status })), 'pod'),
      code('📄 deployment.yaml (desired state)', `apiVersion: apps/v1\nkind: Deployment\nmetadata: { name: web }\nspec:\n  replicas: ${w.desired}\n  strategy: { rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }\n  template:\n    spec:\n      containers:\n        - name: web\n          image: web:v${w.ver}\n          readinessProbe: { httpGet: { path: /healthz, port: 8080 } }`),
      list('📜 Events', w.events.slice(0, 12)),
    ],
    nodes: Object.fromEntries(w.pods.map((p) => [p.name, { badge: p.status, tone: p.status === 'Running' ? ('ok' as const) : p.status === 'Terminating' || p.status === 'Error' ? ('err' as const) : ('warn' as const) }])),
  }),
  actions: [
    {
      id: 'apply',
      label: 'kubectl apply (replicas: 3, web:v1)',
      kind: 'primary',
      run: (t, w) => {
        w.desired = 3;
        t.send('you', 'cp', 'kubectl apply -f deployment.yaml', { ms: 200 });
        const missing = w.desired - w.pods.filter((p) => p.status === 'Running').length;
        t.work('cp', `desired ${w.desired}, actual ${w.pods.length} → create ${Math.max(0, missing)}`, { caption: 'The Deployment controller sees the difference between desired and actual state.' });
        startPods(t, w, Array.from({ length: Math.max(0, missing) }, () => newPod(w, w.ver)));
      },
    },
    {
      id: 'kill',
      label: 'Kill a pod (crash)',
      kind: 'danger',
      run: (t, w) => {
        const p = w.pods.find((x) => x.status === 'Running');
        if (!p) {
          t.note('No running pod. Apply the deployment first.');
          return;
        }
        p.status = 'Error';
        t.work(p.name, '💥 container exited (OOMKilled)', { tone: 'err' });
        w.events.unshift({ key: `${p.name}-dead`, text: `Pod ${p.name} crashed`, tone: 'err' });
        w.pods.splice(w.pods.indexOf(p), 1);
        t.work('cp', `desired ${w.desired}, actual ${w.pods.length} → create 1`, { tone: 'warn', caption: 'Nobody pages a human: the controller notices one pod is missing and creates a replacement.' });
        startPods(t, w, [newPod(w, w.ver)]);
      },
    },
    {
      id: 'scale',
      label: 'kubectl scale --replicas=5',
      run: (t, w) => {
        w.desired = 5;
        t.send('you', 'cp', 'kubectl scale deploy/web --replicas=5', { ms: 200 });
        const add = Math.max(0, 5 - w.pods.length);
        t.work('cp', `desired 5, actual ${w.pods.length} → create ${add}`);
        startPods(t, w, Array.from({ length: add }, () => newPod(w, w.ver)));
      },
    },
    {
      id: 'roll',
      label: 'Rolling update to the next version',
      run: (t, w) => {
        if (!w.pods.length) {
          t.note('Apply the deployment first.');
          return;
        }
        w.ver++;
        t.send('you', 'cp', `kubectl set image deploy/web web=web:v${w.ver}`, { ms: 200 });
        const old = w.pods.filter((p) => p.ver < w.ver);
        for (const o of old) {
          startPods(t, w, [newPod(w, w.ver)]);
          o.status = 'Terminating';
          t.work(o.name, 'SIGTERM → drain → stop', { tone: 'warn', ms: 3000, caption: 'Only after the new pod is ready is one old pod stopped. Capacity never drops below the desired count.' });
          w.pods.splice(w.pods.indexOf(o), 1);
          w.events.unshift({ key: `${o.name}-term`, text: `Terminated pod ${o.name} (v${o.ver})`, tone: 'info' });
        }
        t.note(`All pods run web:v${w.ver}. No downtime.`, { tone: 'ok', title: 'Rollout complete' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Observability: traces, logs, metrics, alerts                        */
/* ------------------------------------------------------------------ */

interface ObsWorld {
  spans: BarItem[];
  logs: ListItem[];
  lat: number[];
  errors: number;
  alerts: ListItem[];
}

function p(arr: number[], q: number) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

function traced(t: Tracer | null, w: ObsWorld, slow: boolean, errRate: number, ctx: { log: (s: string, tone?: 'warn' | 'err') => void }) {
  const trace = rid(16);
  const dbMs = 12 + Math.random() * 8;
  const payMs = (slow ? 850 : 70) + Math.random() * 60;
  const failed = Math.random() < errRate;
  const ordersStart = 3;
  const total = ordersStart + 2 + dbMs + payMs + 4;
  w.spans = [
    { label: 'gateway POST /checkout', start: 0, dur: total, tone: failed ? 'err' : 'req' },
    { label: '  orders-svc handle', start: ordersStart, dur: total - 5, tone: 'res' },
    { label: '    db SELECT cart', start: ordersStart + 2, dur: dbMs, tone: 'db' },
    { label: '    payments-svc charge', start: ordersStart + 2 + dbMs, dur: payMs, tone: failed ? 'err' : slow ? 'warn' : 'ok' },
  ];
  w.lat.push(total);
  if (failed) w.errors++;
  w.logs.unshift({ key: `${trace}-1`, text: `{"level":"${failed ? 'error' : 'info'}","svc":"payments","msg":"${failed ? 'charge failed: upstream 500' : 'charge ok'}","trace_id":"${trace}"}`, tone: failed ? 'err' : 'info' });
  w.logs.unshift({ key: `${trace}-0`, text: `{"level":"info","svc":"orders","msg":"checkout ${failed ? 'failed' : 'ok'}","ms":${Math.round(total)},"trace_id":"${trace}"}`, tone: failed ? 'warn' : 'info' });
  if (w.logs.length > 40) w.logs.length = 40;
  const p95 = p(w.lat.slice(-20), 0.95);
  if (p95 > 500 && !w.alerts.some((a) => a.key === 'p95')) {
    w.alerts.unshift({ key: 'p95', text: `🔔 ALERT p95 latency ${Math.round(p95)} ms > 500 ms SLO (payments-svc is the slow span)`, tone: 'err' });
    ctx.log(`🔔 alert fired: p95 ${Math.round(p95)} ms > 500 ms`, 'err');
  }
  if (!t) return;
  const tp = `00-${trace}${trace}-${rid(16)}-01`;
  t.send('client', 'gw', 'POST /checkout', { ms: WAN });
  t.work('gw', 'start trace (root span)', { detail: `traceparent: ${tp}`, caption: 'The gateway starts a trace. Its id travels to every service in the traceparent header (W3C Trace Context).' });
  t.send('gw', 'orders', 'POST /orders · traceparent', { ms: ordersStart, detail: `traceparent: ${tp}` });
  t.call('orders', 'db', 'SELECT cart', 'rows', { tone: 'db', ms: dbMs, caption: 'Each operation becomes a child span with its own start time and duration.' });
  t.call('orders', 'pay', 'POST /charge · traceparent', failed ? '500 error' : '200', { ms: payMs, backTone: failed ? 'err' : 'res', caption: slow ? 'The payments span is slow. In the waterfall it is obviously the bottleneck.' : 'Payments responds normally.' });
  t.reply('orders', 'gw', failed ? '502' : '201', { ms: 2 });
  t.reply('gw', 'client', failed ? '502 Bad Gateway' : '201 Created', { ms: WAN });
  t.many(
    [
      ['gw', 'otel', 'spans', 'info'],
      ['orders', 'otel', 'spans + logs', 'info'],
      ['pay', 'otel', 'spans + metrics', 'info'],
    ],
    { ms: 5, caption: 'Each service exports spans, structured logs (with trace_id) and metrics to an OpenTelemetry collector, which forwards them to Jaeger, Loki and Prometheus.' },
  );
}

export const observability = defineLab({
  id: 'observability',
  title: 'Observability: traces, logs, metrics, alerts',
  category: 'Observability',
  topics: ['Observability', 'Instrumentation', 'Monitoring', 'Telemetry', 'Profiling Performance'],
  summary: 'A checkout touches three services. Distributed tracing shows a waterfall of spans, logs share the trace id, and metrics (p50/p95 latency, error rate) trigger an alert when payments slows down.',
  learn: [
    'Logs: what happened (structured JSON, with a trace_id). Metrics: numbers over time (request rate, error rate, p95 latency). Traces: the path and timing of one request across services.',
    'Context propagation (traceparent header) links spans from different services into one trace.',
    'Percentiles matter more than averages: p95 = 95% of requests are faster than this.',
    'Alert on symptoms users feel (latency, errors vs an SLO), then use traces and logs to find the cause.',
    'OpenTelemetry is the vendor-neutral standard for instrumentation; Prometheus, Grafana, Jaeger, Loki and Datadog consume it.',
  ],
  tryThis: ['Send 10 requests, then set payments to slow and send 10 more: an alert fires.', 'Send one traced request and read the waterfall.'],
  nodes: [
    n('client', 'Client', 'client', 0, 50),
    n('gw', 'API gateway', 'gateway', 25, 50),
    n('orders', 'orders-svc', 'service', 58, 5),
    n('pay', 'payments-svc', 'service', 58, 95),
    n('db', 'orders DB', 'db', 95, 5),
    n('otel', 'OTel collector', 'monitor', 95, 95, '→ Jaeger · Prometheus · Loki'),
  ],
  edges: [...edges('client-gw', 'gw-orders', 'orders-db', 'orders-pay'), { from: 'gw', to: 'otel', dashed: true }, { from: 'orders', to: 'otel', dashed: true }, { from: 'pay', to: 'otel', dashed: true }],
  settings: [
    { name: 'slow', label: 'payments-svc latency', type: 'select', options: ['normal (~80 ms)', 'slow (~900 ms)'] },
    { name: 'err', label: 'payments-svc errors', type: 'select', options: ['0%', '20%'] },
  ],
  init: (): ObsWorld => ({ spans: [], logs: [], lat: [], errors: 0, alerts: [] }),
  view: (w) => ({
    panels: [
      bars('🧵 Last trace (span waterfall)', w.spans),
      stats('📈 Metrics (last 20 requests)', {
        requests: w.lat.length,
        'error rate': w.lat.length ? `${Math.round((w.errors / w.lat.length) * 100)}%` : '—',
        p50: w.lat.length ? fmtMs(p(w.lat.slice(-20), 0.5)) : '—',
        p95: w.lat.length ? fmtMs(p(w.lat.slice(-20), 0.95)) : '—',
      }, { p95: p(w.lat.slice(-20), 0.95) > 500 ? 'err' : 'ok' }),
      list('🔔 Alerts', w.alerts),
      list('🪵 Logs (structured, correlated by trace_id)', w.logs.slice(0, 10), undefined, true),
    ],
  }),
  actions: [
    { id: 'one', label: 'Send one traced request', kind: 'primary', run: (t, w, i, ctx) => traced(t, w, i.slow.startsWith('slow'), num(i.err.replace('%', ''), 0) / 100, ctx) },
    {
      id: 'ten',
      label: 'Send 10 requests (update metrics)',
      run: (t, w, i, ctx) => {
        for (let k = 0; k < 10; k++) traced(null, w, i.slow.startsWith('slow'), num(i.err.replace('%', ''), 0) / 100, ctx);
        t.many(
          Array.from({ length: 10 }, () => ['client', 'gw', 'POST /checkout'] as PacketSpec),
          { ms: 50, caption: '10 requests. Each produces a trace, logs and metric samples.' },
        );
        t.many(
          [
            ['gw', 'otel', 'metrics', 'info'],
            ['orders', 'otel', 'metrics', 'info'],
            ['pay', 'otel', 'metrics', 'info'],
          ],
          { ms: 5, caption: `p95 over the last 20 requests is now ${fmtMs(p(w.lat.slice(-20), 0.95))}.` },
        );
      },
    },
    {
      id: 'ack',
      label: 'Acknowledge alerts',
      kind: 'ghost',
      run: (t, w) => {
        w.alerts = [];
        w.lat = [];
        w.errors = 0;
        t.note('Alerts cleared and metrics window reset.', { title: 'Alerts acknowledged' });
      },
    },
  ],
});

export const infraLabs = [reverseProxy, cicd, kubernetes];
export const observabilityLabs = [observability];
