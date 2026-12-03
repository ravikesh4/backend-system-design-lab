import { code, list, objTable, stats, table } from '../../engine/panels';
import { b64url, hmacSha256, num, rid } from '../../engine/sim/util';
import type { Tracer } from '../../engine/tracer';
import { defineLab, type Ctx, type Input, type ListItem } from '../../engine/types';
import { edges, n } from '../../labs/common';

/* ================================================================== */
/* S3: versioning, delete markers, lifecycle, presigned URLs, events   */
/* ================================================================== */

interface Version {
  id: string;
  body: string;
  marker: boolean;
  cls: 'STANDARD' | 'STANDARD_IA' | 'GLACIER_IR' | 'DEEP_ARCHIVE';
  age: number;
}
interface S3World {
  versioning: 'Disabled' | 'Enabled' | 'Suspended';
  objects: Map<string, Version[]>;
  log: ListItem[];
  presigned: { url: string; key: string; exp: number; sig: string } | null;
  thumbs: number;
}

const SECRET = 'aws-secret-access-key-demo';
const latest = (vs: Version[] | undefined) => vs?.[vs.length - 1];

async function sign(key: string, exp: number) {
  return b64url(await hmacSha256(SECRET, `GET\n/photos-prod/${key}\n${exp}`)).slice(0, 32);
}

export const s3Lab = defineLab({
  id: 's3',
  title: 'Amazon S3: buckets, versions, lifecycle, presigned URLs',
  category: 'Storage',
  topics: [],
  summary: 'A real model of an S3 bucket. Upload and overwrite objects, turn on versioning and see delete markers, age objects through lifecycle storage classes, trigger a Lambda on upload, and share a private file with a presigned URL that really expires.',
  learn: [],
  tryThis: [
    'PUT cat.jpg twice with versioning Disabled: the first copy is gone.',
    'Enable versioning, PUT twice, DELETE: the object disappears but both versions remain behind a delete marker. GET the old version id.',
    'Advance 40 days, then 100 days: watch storage classes change and old versions expire.',
    'Create a presigned URL, use it, then ⏩ +60 s and use it again.',
  ],
  nodes: [
    n('app', 'Your app', 'server', 0, 50, 'AWS SDK'),
    n('s3', 'S3 bucket', 'storage', 48, 50, 'photos-prod'),
    n('lam', 'Thumbnail Lambda', 'fn', 96, 8, 'on *.jpg upload'),
    n('browser', 'Someone’s browser', 'browser', 96, 92, 'no AWS credentials'),
  ],
  edges: edges('app-s3', 's3-lam', 'browser-s3'),
  init: (): S3World => ({ versioning: 'Disabled', objects: new Map([['index.html', [{ id: 'null', body: '<h1>v1</h1>', marker: false, cls: 'STANDARD', age: 0 }]]]), log: [], presigned: null, thumbs: 0 }),
  view: (w, ctx) => {
    const rows: (string | number)[][] = [];
    const keys: string[] = [];
    for (const [k, vs] of w.objects)
      vs.forEach((v, i) => {
        rows.push([k, v.id, i === vs.length - 1 ? 'latest' : 'noncurrent', v.marker ? 'DELETE MARKER' : v.cls, v.marker ? '—' : v.body, `${v.age} d`]);
        keys.push(`${k}:${v.id}`);
      });
    return {
      panels: [
        table('🪣 Objects and versions in photos-prod', ['key', 'version id', 'state', 'storage class', 'content', 'age'], rows, keys, 'With versioning on, overwrites and deletes add versions instead of destroying data.', true),
        stats('⚙️ Bucket settings', { versioning: w.versioning, 'block public access': 'ON', lifecycle: 'IA after 30 d · Glacier IR after 90 d · noncurrent expire after 60 d', 'thumbnails made': w.thumbs }),
        list('📜 Request log', w.log.slice(0, 12)),
        code('🔗 Presigned URL', w.presigned ? `${w.presigned.url}\n\nexpires in ${Math.max(0, Math.ceil((w.presigned.exp - ctx.now()) / 1000))} s` : '(none yet)'),
      ],
      nodes: { s3: { badge: `versioning ${w.versioning}`, tone: w.versioning === 'Enabled' ? 'ok' : 'warn' } },
    };
  },
  actions: [
    {
      id: 'put',
      label: 'PUT object',
      kind: 'primary',
      fields: [
        { name: 'key', label: 'Key', default: 'cat.jpg' },
        { name: 'body', label: 'Content', default: 'photo v1' },
      ],
      run: (t, w, i) => {
        const vs = w.objects.get(i.key) ?? [];
        const ver = w.versioning === 'Enabled';
        const v: Version = { id: ver ? rid(8) : 'null', body: i.body, marker: false, cls: 'STANDARD', age: 0 };
        t.send('app', 's3', `PUT /${i.key}`, { ms: 30, detail: `PUT /photos-prod/${i.key} HTTP/1.1\nAuthorization: AWS4-HMAC-SHA256 Credential=AKIA…/s3/aws4_request, Signature=…\nContent-Length: ${i.body.length}`, caption: 'Every request is signed with SigV4 using the caller’s credentials; IAM decides if it is allowed.' });
        const replaced = !ver && vs.length > 0;
        if (ver) vs.push(v);
        else {
          const keep = vs.filter((x) => x.id !== 'null');
          keep.push(v);
          vs.splice(0, vs.length, ...keep);
        }
        w.objects.set(i.key, vs);
        w.log.unshift({ key: rid(), text: `PUT ${i.key} → version ${v.id}`, tone: replaced ? 'warn' : 'ok' });
        t.work('s3', ver ? `new version ${v.id}` : replaced ? 'overwrite: previous data is gone' : 'store object', {
          tone: replaced ? 'warn' : 'ok',
          caption: ver ? 'Versioning is on: the old version stays as a noncurrent version.' : replaced ? 'Versioning is off: the previous content is permanently replaced. There is no undo.' : 'S3 stores the object redundantly across at least 3 AZs before answering.',
        });
        t.reply('s3', 'app', '200 OK', { ms: 30, detail: `ETag: "${rid(16)}"${ver ? `\nx-amz-version-id: ${v.id}` : ''}` });
        if (/\.(jpe?g|png)$/i.test(i.key)) {
          w.thumbs++;
          t.send('s3', 'lam', `ObjectCreated:Put ${i.key}`, { tone: 'event', ms: 200, caption: 'An event notification triggers the thumbnail function asynchronously.' });
          t.work('lam', 'GetObject → resize → PutObject thumbs/…', { ms: 300 });
        }
      },
    },
    {
      id: 'get',
      label: 'GET object',
      fields: [
        { name: 'key', label: 'Key', default: 'cat.jpg' },
        { name: 'version', label: 'versionId (optional)', default: '' },
      ],
      run: (t, w, i) => {
        const vs = w.objects.get(i.key);
        t.send('app', 's3', `GET /${i.key}${i.version ? `?versionId=${i.version}` : ''}`, { ms: 30 });
        const v = i.version ? vs?.find((x) => x.id === i.version) : latest(vs);
        if (!v || v.marker) {
          t.reply('s3', 'app', '404 NoSuchKey', { ms: 30, caption: v?.marker ? 'The latest version is a delete marker, so the object looks deleted. Older versions are still there: GET one with its versionId.' : 'There is no such key (or version).' });
          return;
        }
        if (v.cls === 'DEEP_ARCHIVE') {
          t.reply('s3', 'app', '403 InvalidObjectState', { ms: 30, caption: 'Objects in Deep Archive must be restored first (hours), which is why it is so cheap.' });
          return;
        }
        t.reply('s3', 'app', `200 OK "${v.body}"`, { ms: v.cls === 'STANDARD' ? 30 : 60, caption: `Served from ${v.cls}. ${v.cls === 'STANDARD' ? '' : 'Infrequent-access classes charge a retrieval fee per GB.'}` });
      },
    },
    {
      id: 'del',
      label: 'DELETE object',
      kind: 'danger',
      fields: [{ name: 'key', label: 'Key', default: 'cat.jpg' }],
      run: (t, w, i) => {
        const vs = w.objects.get(i.key);
        t.send('app', 's3', `DELETE /${i.key}`, { ms: 30 });
        if (!vs) {
          t.reply('s3', 'app', '204 No Content', { ms: 30 });
          return;
        }
        if (w.versioning === 'Enabled') {
          vs.push({ id: rid(8), body: '', marker: true, cls: 'STANDARD', age: 0 });
          w.log.unshift({ key: rid(), text: `DELETE ${i.key} → delete marker`, tone: 'warn' });
          t.work('s3', 'add delete marker', { tone: 'warn', caption: 'With versioning, DELETE without a versionId only adds a delete marker. Removing the marker "undeletes" the object.' });
        } else {
          w.objects.delete(i.key);
          w.log.unshift({ key: rid(), text: `DELETE ${i.key} → gone forever`, tone: 'err' });
          t.work('s3', 'permanently deleted', { tone: 'err', caption: 'Without versioning the data is gone. This is why production buckets enable versioning (and often MFA delete).' });
        }
        t.reply('s3', 'app', '204 No Content', { ms: 30 });
      },
    },
    {
      id: 'ver',
      label: 'Enable versioning',
      kind: 'ghost',
      run: (t, w) => {
        w.versioning = 'Enabled';
        t.call('app', 's3', 'PutBucketVersioning Status=Enabled', '200', { caption: 'Once enabled, versioning can be suspended but never fully turned off.' });
      },
    },
    {
      id: 'age',
      label: 'Advance time (lifecycle runs daily)',
      fields: [{ name: 'days', label: 'Days', type: 'select', options: ['40', '100', '200'] }],
      run: (t, w, i) => {
        const d = num(i.days, 40);
        t.note(`${d} days pass. Lifecycle rules are evaluated once a day.`, { title: `+${d} days`, ms: d * 86400000 });
        for (const [k, vs] of [...w.objects]) {
          vs.forEach((v) => (v.age += d));
          const kept = vs.filter((v, idx) => idx === vs.length - 1 || v.age < 60);
          const expired = vs.length - kept.length;
          w.objects.set(k, kept);
          if (expired) {
            w.log.unshift({ key: rid(), text: `${k}: ${expired} noncurrent version(s) expired`, tone: 'warn' });
            t.work('s3', `${k}: expire ${expired} noncurrent version(s)`, { tone: 'warn', caption: 'Noncurrent versions older than 60 days are deleted, so versioning does not grow cost forever.' });
          }
          for (const v of kept) {
            if (v.marker) continue;
            const target = v.age >= 180 ? 'DEEP_ARCHIVE' : v.age >= 90 ? 'GLACIER_IR' : v.age >= 30 ? 'STANDARD_IA' : 'STANDARD';
            if (target !== v.cls) {
              w.log.unshift({ key: rid(), text: `${k} (${v.id}) → ${target}`, tone: 'info' });
              v.cls = target;
              t.work('s3', `${k}: transition to ${target}`, { caption: target === 'STANDARD_IA' ? 'Standard-IA costs about half as much to store, but each read costs a retrieval fee.' : target === 'GLACIER_IR' ? 'Glacier Instant Retrieval: ~1/5 of Standard storage price, still read in milliseconds.' : 'Deep Archive: the cheapest class (~1/20), restores take hours.' });
            }
          }
        }
      },
    },
    {
      id: 'presign',
      label: 'Create a presigned URL (60 s)',
      fields: [{ name: 'key', label: 'Key', default: 'index.html' }],
      run: async (t, w, i, ctx) => {
        const exp = ctx.now() + 60000;
        const sig = await sign(i.key, exp);
        const url = `https://photos-prod.s3.amazonaws.com/${i.key}?X-Amz-Expires=60&X-Amz-Date=…&X-Amz-Signature=${sig}`;
        w.presigned = { url, key: i.key, exp, sig };
        t.work('app', 'sign URL locally with SigV4', { tone: 'secure', detail: url, caption: 'No call to S3 is needed: the SDK signs method + key + expiry with your credentials. Anyone holding the URL can use it until it expires.' });
      },
    },
    {
      id: 'usepresign',
      label: 'Browser opens the presigned URL',
      run: async (t, w, _i, ctx) => {
        if (!w.presigned) {
          t.send('browser', 's3', 'GET /index.html (no signature)', { ms: 30 });
          t.reply('s3', 'browser', '403 AccessDenied', { ms: 30, caption: 'Block Public Access is on and the request is anonymous, so S3 refuses it.' });
          return;
        }
        const p = w.presigned;
        t.send('browser', 's3', `GET /${p.key}?X-Amz-Signature=…`, { ms: 30, detail: p.url });
        const valid = (await sign(p.key, p.exp)) === p.sig;
        const expired = ctx.now() > p.exp;
        t.work('s3', expired ? 'signature ok but expired ✖' : valid ? 'signature valid, not expired ✔' : 'bad signature ✖', { tone: expired || !valid ? 'err' : 'secure' });
        const obj = latest(w.objects.get(p.key));
        if (expired || !valid) t.reply('s3', 'browser', '403 Request has expired', { ms: 30 });
        else t.reply('s3', 'browser', obj && !obj.marker ? `200 OK "${obj.body}"` : '404 NoSuchKey', { ms: 30, caption: 'The private object is shared for a limited time without making the bucket public.' });
      },
    },
  ],
});

/* ================================================================== */
/* IAM: real policy evaluation                                         */
/* ================================================================== */

interface Stmt {
  Sid?: string;
  Effect: 'Allow' | 'Deny';
  Action: string | string[];
  Resource: string | string[];
  Condition?: Record<string, Record<string, string | string[] | boolean>>;
}
interface Policy {
  Statement: Stmt[];
}
interface Req {
  action: string;
  resource: string;
  ctx: Record<string, string>;
}

const arr = <T,>(v: T | T[]) => (Array.isArray(v) ? v : [v]);
const wild = (pattern: string, value: string) => new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(value);

function inCidr(ip: string, cidr: string): boolean {
  const [base, bits] = cidr.split('/');
  const toInt = (s: string) => s.split('.').reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
  const mask = bits === undefined ? 0xffffffff : Number(bits) === 0 ? 0 : (0xffffffff << (32 - Number(bits))) >>> 0;
  return (toInt(ip) & mask) === (toInt(base) & mask);
}

function condOk(c: Stmt['Condition'], ctx: Record<string, string>): { ok: boolean; why: string } {
  if (!c) return { ok: true, why: '' };
  for (const [op, kvs] of Object.entries(c))
    for (const [k, want] of Object.entries(kvs)) {
      const have = ctx[k];
      const wants = arr(want).map(String);
      let ok: boolean;
      if (op === 'StringEquals') ok = wants.includes(have);
      else if (op === 'StringNotEquals') ok = !wants.includes(have);
      else if (op === 'StringLike') ok = wants.some((x) => wild(x, have ?? ''));
      else if (op === 'Bool') ok = wants.includes(String(have));
      else if (op === 'IpAddress') ok = wants.some((x) => inCidr(have ?? '0.0.0.0', x));
      else if (op === 'NotIpAddress') ok = !wants.some((x) => inCidr(have ?? '0.0.0.0', x));
      else ok = false;
      if (!ok) return { ok: false, why: `${op} ${k} = ${have} does not satisfy ${wants.join(', ')}` };
    }
  return { ok: true, why: 'conditions met' };
}

function matching(p: Policy, r: Req, effect: 'Allow' | 'Deny') {
  const out: { sid: string; why: string }[] = [];
  const misses: string[] = [];
  p.Statement.forEach((s, k) => {
    if (s.Effect !== effect) return;
    const sid = s.Sid ?? `#${k + 1}`;
    if (!arr(s.Action).some((a) => wild(a, r.action)) || !arr(s.Resource).some((x) => wild(x, r.resource))) return;
    const c = condOk(s.Condition, r.ctx);
    if (c.ok) out.push({ sid, why: c.why });
    else misses.push(`${sid}: ${c.why}`);
  });
  return { out, misses };
}

const DEFAULT_IDENTITY = `{
  "Statement": [
    { "Sid": "ReadPhotos", "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:ListBucket"],
      "Resource": ["arn:aws:s3:::photos-prod", "arn:aws:s3:::photos-prod/*"] },
    { "Sid": "WriteUploadsWithMfa", "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::photos-prod/uploads/*",
      "Condition": { "Bool": { "aws:MultiFactorAuthPresent": "true" } } },
    { "Sid": "NeverDelete", "Effect": "Deny",
      "Action": "s3:DeleteObject", "Resource": "*" }
  ]
}`;
const DEFAULT_BUCKET = `{
  "Statement": [
    { "Sid": "OnlyFromOffice", "Effect": "Deny",
      "Action": "s3:*", "Resource": "arn:aws:s3:::photos-prod/*",
      "Condition": { "NotIpAddress": { "aws:SourceIp": "203.0.113.0/24" } } }
  ]
}`;
const SCPS: Record<string, string> = {
  'FullAWSAccess (allow all)': '{ "Statement": [ { "Effect": "Allow", "Action": "*", "Resource": "*" } ] }',
  'Deny outside eu-west-1': '{ "Statement": [ { "Effect": "Allow", "Action": "*", "Resource": "*" }, { "Sid": "RegionLock", "Effect": "Deny", "Action": "*", "Resource": "*", "Condition": { "StringNotEquals": { "aws:RequestedRegion": "eu-west-1" } } } ] }',
};

interface IamWorld {
  decisions: ListItem[];
  last: string;
}

function parse(json: string, name: string): Policy {
  try {
    const p = JSON.parse(json) as Policy;
    if (!Array.isArray(p.Statement)) throw new Error('Statement must be an array');
    return p;
  } catch (e) {
    throw new Error(`${name} is not valid policy JSON: ${e instanceof Error ? e.message : e}`);
  }
}

function evaluate(t: Tracer, w: IamWorld, i: Input) {
  const scp = parse(SCPS[i.scp] ?? SCPS['FullAWSAccess (allow all)'], 'SCP');
  const idp = parse(i.identity, 'Identity policy');
  const bucket = parse(i.bucket, 'Bucket policy');
  if (!/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(i.ip.trim()) || i.ip.split('.').some((o) => Number(o) > 255)) {
    t.note(`"${i.ip}" is not a valid IPv4 address. Use something like 203.0.113.25 (office) or 198.51.100.7 (elsewhere).`, { tone: 'warn', title: 'Invalid source IP' });
    return;
  }
  const r: Req = {
    action: i.action,
    resource: i.resource,
    ctx: { 'aws:MultiFactorAuthPresent': i.mfa === 'yes' ? 'true' : 'false', 'aws:SourceIp': i.ip.trim(), 'aws:RequestedRegion': i.region },
  };
  const lines: string[] = [`Request: ${r.action} on ${r.resource}`, `Context: MFA=${r.ctx['aws:MultiFactorAuthPresent']} · SourceIp=${r.ctx['aws:SourceIp']} · Region=${r.ctx['aws:RequestedRegion']}`, ''];
  t.send('user', 'iam', `${r.action}`, { ms: 2, detail: lines.slice(0, 2).join('\n'), caption: 'Every AWS API call is authenticated (SigV4) and then authorized by evaluating all applicable policies.' });
  const finish = (allowed: boolean, why: string) => {
    lines.push(`DECISION: ${allowed ? 'ALLOW' : 'DENY'} (${why})`);
    w.last = lines.join('\n');
    w.decisions.unshift({ key: rid(), text: `${r.action} ${r.resource.replace('arn:aws:s3:::', '')} → ${allowed ? 'ALLOW' : 'DENY'}`, meta: why, tone: allowed ? 'ok' : 'err' });
    if (allowed) t.call('iam', 's3', r.action, '200 OK', { ms: 20, caption: 'Authorized: the request reaches the service.' });
    else t.reply('iam', 'user', '403 AccessDenied', { ms: 2, caption: `Denied: ${why}.` });
  };
  // 1. explicit deny anywhere
  const denies = [
    ...matching(scp, r, 'Deny').out.map((m) => `SCP ${m.sid}`),
    ...matching(idp, r, 'Deny').out.map((m) => `identity policy ${m.sid}`),
    ...matching(bucket, r, 'Deny').out.map((m) => `bucket policy ${m.sid}`),
  ];
  lines.push(`1. Explicit Deny in any policy? ${denies.length ? 'YES → ' + denies.join(', ') : 'no'}`);
  t.work('iam', denies.length ? `explicit Deny: ${denies[0]}` : 'step 1: no explicit Deny', { tone: denies.length ? 'err' : 'info', detail: lines.join('\n'), caption: 'Step 1: an explicit Deny in any policy (SCP, identity, resource) always wins. Nothing can override it.' });
  if (denies.length) return finish(false, `explicit deny in ${denies[0]}`);
  // 2. SCP must allow
  const scpAllow = matching(scp, r, 'Allow').out.length > 0;
  lines.push(`2. Organization SCP allows it? ${scpAllow ? 'yes' : 'NO'}`);
  t.work('iam', scpAllow ? 'step 2: SCP allows' : 'step 2: SCP does not allow', { tone: scpAllow ? 'info' : 'err', detail: lines.join('\n'), caption: 'Step 2: service control policies set the maximum permissions for the whole account. They never grant anything by themselves.' });
  if (!scpAllow) return finish(false, 'not allowed by the SCP');
  // 3. identity or resource policy allows
  const ida = matching(idp, r, 'Allow');
  const rba = matching(bucket, r, 'Allow');
  const allows = [...ida.out.map((m) => `identity policy ${m.sid}`), ...rba.out.map((m) => `bucket policy ${m.sid}`)];
  lines.push(`3. Allow in identity or resource policy? ${allows.length ? 'yes → ' + allows.join(', ') : 'NO'}`);
  if (ida.misses.length || rba.misses.length) lines.push(`   statements that matched but failed conditions: ${[...ida.misses, ...rba.misses].join('; ')}`);
  t.work('iam', allows.length ? `step 3: allowed by ${allows[0]}` : 'step 3: no Allow → implicit deny', { tone: allows.length ? 'ok' : 'err', detail: lines.join('\n'), caption: 'Step 3: something must explicitly allow the action (same account: identity OR resource policy). With no Allow, the default is deny.' });
  if (!allows.length) return finish(false, ida.misses.length ? `implicit deny (condition failed: ${ida.misses[0]})` : 'implicit deny: no statement allows it');
  return finish(true, allows[0]);
}

export const iamLab = defineLab({
  id: 'iam',
  title: 'IAM: how AWS decides allow or deny',
  category: 'Security',
  topics: [],
  summary: 'Edit real JSON policies and send requests. The engine evaluates them like AWS does: explicit Deny wins, the organization SCP sets the ceiling, then an identity or resource policy must Allow, otherwise the default is deny. Conditions (MFA, source IP, region) are checked for real.',
  learn: [],
  tryThis: [
    'GetObject from the office IP: allowed by ReadPhotos.',
    'Change the source IP to 198.51.100.7: the bucket policy’s explicit Deny wins.',
    'PutObject to uploads/ without MFA (implicit deny), then with MFA.',
    'DeleteObject: denied by NeverDelete even though nothing else forbids it.',
    'Switch the SCP to "Deny outside eu-west-1" and set region us-east-1.',
  ],
  nodes: [n('user', 'role/photo-app', 'user', 0, 50, 'principal'), n('iam', 'IAM policy engine', 'policy', 48, 50, 'evaluates every call'), n('s3', 'S3: photos-prod', 'storage', 96, 50)],
  edges: edges('user-iam', 'iam-s3'),
  settings: [
    { name: 'scp', label: 'Organization SCP', type: 'select', options: Object.keys(SCPS) },
    { name: 'identity', label: 'Identity policy (attached to the role)', type: 'textarea', default: DEFAULT_IDENTITY },
    { name: 'bucket', label: 'Bucket (resource) policy', type: 'textarea', default: DEFAULT_BUCKET },
  ],
  init: (): IamWorld => ({ decisions: [], last: '(send a request)' }),
  view: (w, ctx) => ({
    panels: [code('🧮 Evaluation trace', w.last, undefined, true), list('📜 Decisions', w.decisions.slice(0, 12)), code('📄 Identity policy in effect', ctx.settings.identity), code('📄 Bucket policy in effect', ctx.settings.bucket)],
  }),
  actions: [
    {
      id: 'req',
      label: 'Send request',
      kind: 'primary',
      fields: [
        { name: 'action', label: 'Action', type: 'select', options: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject', 's3:ListBucket', 'ec2:TerminateInstances'] },
        { name: 'resource', label: 'Resource ARN', default: 'arn:aws:s3:::photos-prod/uploads/cat.jpg' },
        { name: 'mfa', label: 'Signed in with MFA', type: 'select', options: ['no', 'yes'] },
        { name: 'ip', label: 'Source IP', default: '203.0.113.25' },
        { name: 'region', label: 'Region', type: 'select', options: ['eu-west-1', 'us-east-1'] },
      ],
      run: (t, w, i) => evaluate(t, w, i),
    },
  ],
});

/* ================================================================== */
/* VPC: packet walk through route tables, NACLs, security groups      */
/* ================================================================== */

interface VpcWorld {
  results: ListItem[];
}

const FLOWS = ['Internet → web server :443', 'Internet → web server :22 (SSH)', 'Web server → database :5432', 'Internet → database :5432', 'Database → internet (OS updates)'];

function vpcWalk(t: Tracer, w: VpcWorld, flow: string, s: Input) {
  const nat = s.nat === 'yes';
  const naclBlock = s.nacl.startsWith('deny');
  const sshOpen = s.ssh.startsWith('open');
  const res = (ok: boolean, why: string) => {
    w.results.unshift({ key: rid(), text: `${flow}: ${ok ? 'DELIVERED' : 'DROPPED'}`, meta: why, tone: ok ? 'ok' : 'err' });
    t.note(`${ok ? '✔ Delivered' : '✖ Dropped'}: ${why}`, { tone: ok ? 'ok' : 'err', title: ok ? 'Delivered' : 'Dropped' });
  };
  if (flow === FLOWS[0] || flow === FLOWS[1]) {
    const port = flow === FLOWS[0] ? 443 : 22;
    t.send('inet', 'igw', `TCP SYN → 3.120.5.10:${port}`, { ms: 20, caption: 'A client on the internet connects to the web server’s public IP.' });
    t.work('igw', 'NAT public IP 3.120.5.10 → private 10.0.1.10', { caption: 'The internet gateway maps the public IPv4 address to the instance’s private address.' });
    t.send('igw', 'rt', 'to 10.0.1.10', { ms: 1 });
    t.work('rt', 'route: 10.0.0.0/16 → local', { caption: 'Every VPC route table has a "local" route, so traffic can reach any subnet in the VPC.' });
    if (naclBlock && port === 443) {
      t.work('rt', 'public NACL inbound rule 90: DENY 0.0.0.0/0 :443', { tone: 'err', caption: 'Network ACLs are stateless rules on the subnet boundary, evaluated in number order. Rule 90 denies before rule 100 allows.' });
      return res(false, 'blocked by the public subnet NACL (rule 90)');
    }
    t.work('rt', 'public NACL inbound rule 100: ALLOW all ✔', { caption: 'NACLs check every packet in both directions (stateless).' });
    t.send('rt', 'web', `SYN :${port}`, { ms: 1 });
    const sgOk = port === 443 || sshOpen;
    t.work('web', sgOk ? `sg-web inbound: ${port} from 0.0.0.0/0 ✔` : 'sg-web: no rule for port 22 ✖', { tone: sgOk ? 'ok' : 'err', caption: sgOk ? (port === 22 ? 'SSH open to the whole internet works, but it is a big risk. Prefer Session Manager.' : 'Security groups are stateful allow-lists on the instance. Return traffic is allowed automatically.') : 'Security groups only allow what is listed. Port 22 is not, so the packet is silently dropped.' });
    if (!sgOk) return res(false, 'no security group rule allows port 22');
    t.reply('web', 'inet', 'SYN-ACK (reply allowed: SG is stateful)', { ms: 21 });
    return res(true, `port ${port} allowed by sg-web`);
  }
  if (flow === FLOWS[2]) {
    t.send('web', 'rt', 'TCP SYN → 10.0.2.20:5432', { ms: 1, caption: 'The app connects to the database in the private subnet.' });
    t.work('rt', 'route 10.0.0.0/16 → local', {});
    t.send('rt', 'db', 'SYN :5432', { ms: 1 });
    t.work('db', 'sg-db inbound: 5432 from sg-web ✔', { tone: 'ok', caption: 'The database security group references the web security group instead of IPs, so any instance in sg-web may connect, and nothing else.' });
    t.reply('db', 'web', 'SYN-ACK', { ms: 1 });
    return res(true, 'sg-db allows 5432 from sg-web');
  }
  if (flow === FLOWS[3]) {
    t.send('inet', 'igw', 'TCP SYN → 10.0.2.20:5432 ?', { ms: 20, caption: 'An attacker tries to reach the database directly.' });
    t.work('igw', 'no public IP maps to 10.0.2.20 ✖', { tone: 'err', caption: 'The database has no public IP and its subnet has no route to the internet gateway. It is unreachable from the internet by design.' });
    return res(false, 'private subnet: no public IP, no route from the internet');
  }
  t.send('db', 'rt', 'HTTPS → 151.101.1.1 (packages)', { ms: 1, caption: 'The database server wants to download OS updates.' });
  if (!nat) {
    t.work('rt', 'private route table: no 0.0.0.0/0 route ✖', { tone: 'err', caption: 'Private subnets have no default route, so outbound internet traffic has nowhere to go.' });
    return res(false, 'no NAT gateway: private subnet has no route to the internet');
  }
  t.work('rt', 'private route 0.0.0.0/0 → nat-gw', { caption: 'With a NAT gateway, the private route table sends internet-bound traffic to it.' });
  t.send('rt', 'nat', 'to NAT gateway (public subnet)', { ms: 1 });
  t.work('nat', 'source NAT 10.0.2.20 → 3.120.9.9', { caption: 'The NAT gateway replaces the private source address with its own public IP. Replies come back to it; new inbound connections are impossible.' });
  t.send('nat', 'igw', 'out via internet gateway', { ms: 1 });
  t.send('igw', 'inet', 'HTTPS request', { ms: 20 });
  t.reply('inet', 'nat', 'response → back to 10.0.2.20', { ms: 21 });
  return res(true, 'outbound only, through the NAT gateway (charged per GB)');
}

export const vpcLab = defineLab({
  id: 'vpc',
  title: 'Amazon VPC: follow a packet through routes, NACLs and security groups',
  category: 'Networking & content delivery',
  topics: [],
  summary: 'A VPC with a public subnet (web server, NAT gateway) and a private subnet (database). Send different packets and watch each hop check route tables, network ACLs (stateless, per subnet) and security groups (stateful, per instance). Change the rules and see what breaks.',
  learn: [],
  tryThis: ['Internet → web :443 delivers; :22 is dropped by the security group.', 'Turn on the NACL deny rule and retry :443.', 'Database → internet fails until you add a NAT gateway.', 'Internet → database never works: that is the point of a private subnet.'],
  nodes: [
    n('inet', 'Internet', 'cloud', 0, 50),
    n('igw', 'Internet gateway', 'net', 24, 50),
    n('rt', 'VPC router', 'router', 48, 50, 'route tables + NACLs'),
    n('web', 'Web server', 'vm', 80, 6, 'public subnet 10.0.1.0/24'),
    n('nat', 'NAT gateway', 'net', 80, 50, 'public subnet'),
    n('db', 'Database', 'db', 80, 94, 'private subnet 10.0.2.0/24'),
  ],
  edges: (w: VpcWorld, s: Input) => [
    ...edges('inet-igw', 'igw-rt', 'rt-web', 'rt-db'),
    { from: 'rt', to: 'nat', dashed: s.nat !== 'yes', label: s.nat === 'yes' ? undefined : 'no NAT' },
    { from: 'nat', to: 'igw', dashed: s.nat !== 'yes' },
  ],
  settings: [
    { name: 'ssh', label: 'sg-web port 22', type: 'select', options: ['closed (recommended)', 'open to 0.0.0.0/0'] },
    { name: 'nacl', label: 'Public subnet NACL', type: 'select', options: ['allow all (default)', 'deny :443 (rule 90)'] },
    { name: 'nat', label: 'NAT gateway', type: 'select', options: ['no', 'yes'] },
  ],
  init: (): VpcWorld => ({ results: [] }),
  view: (w, ctx: Ctx) => ({
    panels: [
      objTable(
        '🧭 Route tables',
        [
          { table: 'public-rt', destination: '10.0.0.0/16', target: 'local' },
          { table: 'public-rt', destination: '0.0.0.0/0', target: 'igw' },
          { table: 'private-rt', destination: '10.0.0.0/16', target: 'local' },
          ...(ctx.settings.nat === 'yes' ? [{ table: 'private-rt', destination: '0.0.0.0/0', target: 'nat-gw' }] : []),
        ],
        'destination',
      ),
      objTable(
        '🛡️ Security groups (stateful)',
        [
          { group: 'sg-web', inbound: ctx.settings.ssh.startsWith('open') ? '443, 22 from 0.0.0.0/0' : '443 from 0.0.0.0/0', outbound: 'all' },
          { group: 'sg-db', inbound: '5432 from sg-web', outbound: 'all' },
        ],
        'group',
      ),
      objTable('🚧 Network ACLs (stateless, ordered)', [{ subnet: 'public', rules: ctx.settings.nacl.startsWith('deny') ? '90 DENY :443 · 100 ALLOW all · * DENY' : '100 ALLOW all · * DENY' }, { subnet: 'private', rules: '100 ALLOW all · * DENY' }], 'subnet'),
      list('📦 Packet results', w.results.slice(0, 10)),
    ],
    nodes: { nat: { down: ctx.settings.nat !== 'yes', badge: ctx.settings.nat === 'yes' ? 'active' : 'not created', tone: ctx.settings.nat === 'yes' ? 'ok' : 'info' } },
  }),
  actions: FLOWS.map((f, k) => ({ id: `f${k}`, label: f, kind: k === 0 ? ('primary' as const) : undefined, run: (t: Tracer, w: VpcWorld, i: Input) => vpcWalk(t, w, f, i) })),
});
