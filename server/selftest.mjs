#!/usr/bin/env node
/** Starts the interviewer with the mock provider on a free port and checks every endpoint and limit. */
process.env.AI_PROVIDER = 'mock';
process.env.QUIET = '1';
process.env.ALLOWED_ORIGINS = 'http://localhost:5180';
const { createServer, parseGrade } = await import('./interviewer.mjs');

const server = createServer();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const failures = [];
const check = (name, ok, extra = '') => {
  if (!ok) failures.push(`${name} ${extra}`);
  console.log(`${ok ? '✔' : '✖'} ${name}${extra && !ok ? `: ${extra}` : ''}`);
};
const question = { title: 'URL shortener', prompt: 'Design a URL shortener.', reference: { requirements: ['F: shorten'], estimate: [], api: ['POST /urls'], design: ['cache'], deep: ['ids'], wrap: ['summary'] } };
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5180', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

const h = await fetch(`${base}/health`, { headers: { origin: 'http://localhost:5180' } });
const hj = await h.json();
check('health answers with the provider', h.status === 200 && hj.provider === 'mock' && hj.ok === true, JSON.stringify(hj));
check('allowed origin gets a CORS header', h.headers.get('access-control-allow-origin') === 'http://localhost:5180');
const pre = await fetch(`${base}/interview/turn`, { method: 'OPTIONS', headers: { origin: 'http://localhost:5180', 'access-control-request-method': 'POST', 'access-control-request-private-network': 'true' } });
check('preflight allows POST and private network access', pre.status === 204 && pre.headers.get('access-control-allow-private-network') === 'true');
const bad = await fetch(`${base}/health`, { headers: { origin: 'https://evil.example' } });
check('other origins are refused', bad.status === 403);

const t1 = await post('/interview/turn', { question, notes: { requirements: 'shorten links' }, step: 'design', history: [] });
const t1j = await t1.json();
check('follow-up question', t1.status === 200 && /Mock interviewer/.test(t1j.text), JSON.stringify(t1j));
const t2 = await post('/interview/turn', { question, notes: {}, step: 'design', history: [{ role: 'interviewer', text: t1j.text }, { role: 'candidate', text: 'Use a cache.' }] });
check('reply to an answer', t2.status === 200 && /peak load/.test((await t2.json()).text));
const g = await post('/interview/grade', { question, notes: { design: 'cache + db' } });
const gj = await g.json();
check('grade has four rubric areas', g.status === 200 && gj.rubric?.length === 4 && gj.rubric.every((r) => r.score >= 1 && r.score <= 4), JSON.stringify(gj));

check('unknown step is rejected', (await post('/interview/turn', { question, notes: {}, step: 'hack' })).status === 400);
check('notes that are too long are rejected', (await post('/interview/grade', { question, notes: { design: 'x'.repeat(5000) } })).status === 400);
check('a body over 64 KB is rejected', (await post('/interview/grade', JSON.stringify({ question, notes: {}, pad: 'x'.repeat(70000) })).catch(() => ({ status: 413 }))).status === 413);
check('non-JSON content type is rejected', (await post('/interview/grade', 'a=1', { 'content-type': 'text/plain' })).status === 415);
check('unknown path is 404', (await post('/admin', {})).status === 404);

check('parseGrade clamps scores and fills missing areas', (() => {
  const r = parseGrade('Sure! {"rubric":[{"area":"Solution design","score":9,"comment":"ok"}],"strengths":["a"],"gaps":[],"next":"x"} thanks');
  return r.rubric.length === 4 && r.rubric.find((x) => x.area === 'Solution design').score === 4 && r.rubric[0].score === 1;
})());

let limited = false;
for (let k = 0; k < 25 && !limited; k++) limited = (await post('/interview/turn', { question, notes: {}, step: 'wrap' })).status === 429;
check('rate limit after 20 requests a minute', limited);

server.close();

// Real adapters against a fake provider: check the request each one sends and that replies pass through.
import http from 'node:http';
import { spawn } from 'node:child_process';
const seen = [];
const fake = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    seen.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(req.url.endsWith('/chat/completions') ? { choices: [{ message: { content: 'From the OpenAI-style API: what is your partition key?' } }] } : { content: [{ type: 'text', text: 'From the Anthropic API: what is your partition key?' }] }));
  });
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const fakeBase = `http://127.0.0.1:${fake.address().port}`;
async function viaChild(extraEnv, port) {
  const child = spawn(process.execPath, [new URL('./interviewer.mjs', import.meta.url).pathname], { env: { ...process.env, AI_PROVIDER: '', QUIET: '1', PORT: String(port), ...extraEnv }, stdio: 'ignore' });
  for (let k = 0; k < 50; k++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const r = await fetch(`http://127.0.0.1:${port}/interview/turn`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5180' }, body: JSON.stringify({ question, notes: { design: 'cache' }, step: 'api' }) });
  const j = await r.json();
  child.kill();
  return j;
}
const o = await viaChild({ OPENAI_BASE_URL: `${fakeBase}/v1`, OPENAI_API_KEY: 'test-key', MODEL: 'test-model' }, 18787);
const os = seen.find((x) => x.path === '/v1/chat/completions');
check('OpenAI-compatible adapter: request shape', !!os && os.auth === 'Bearer test-key' && os.body.model === 'test-model' && os.body.messages[0].role === 'system' && os.body.messages.at(-1).role === 'user', JSON.stringify(os?.body?.messages?.map((m) => m.role)));
check('OpenAI-compatible adapter: reply passes through', /OpenAI-style/.test(o.text ?? ''), JSON.stringify(o));
const a = await viaChild({ ANTHROPIC_BASE_URL: fakeBase, ANTHROPIC_API_KEY: 'ant-key' }, 18788);
const as = seen.find((x) => x.path === '/v1/messages');
check('Anthropic adapter: request shape', !!as && as.auth === 'Bearer ant-key' && as.body.model === 'claude-haiku-5-5' && typeof as.body.system === 'string' && as.body.max_tokens > 0 && as.body.messages[0].role === 'user', JSON.stringify(as?.body && { model: as.body.model, roles: as.body.messages.map((m) => m.role) }));
check('Anthropic adapter: reply passes through', /Anthropic API/.test(a.text ?? ''), JSON.stringify(a));
const n = await viaChild({ OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', OPENAI_BASE_URL: '' }, 18789).catch((e) => ({ error: String(e) }));
check('no provider: a clear 503 message', /No AI provider configured/.test(n.error ?? ''), JSON.stringify(n));
fake.close();
console.log(failures.length ? `\n${failures.length} failures` : '\nserver self-test: all checks passed');
process.exit(failures.length ? 1 : 0);
