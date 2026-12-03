import { kv, list, stats, table } from '../engine/panels';
import { fnv1a, num, rid } from '../engine/sim/util';
import type { PacketSpec, Tracer } from '../engine/tracer';
import { defineLab, type Input, type ListItem } from '../engine/types';
import { edges, n, WAN } from './common';

/* ------------------------------------------------------------------ */
/* Message queue (RabbitMQ style)                                      */
/* ------------------------------------------------------------------ */

const PROVIDER = ['healthy', 'flaky (fails 50%)', 'down'];

interface Msg {
  id: string;
  to: string;
  attempts: number;
}
interface MqWorld {
  queue: Msg[];
  dlq: Msg[];
  sent: ListItem[];
  rr: number;
}

function consume(t: Tracer, w: MqWorld, i: Input, crashW1: boolean) {
  if (!w.queue.length) {
    t.note('The queue is empty. Workers are idle, waiting for messages.', { title: 'Queue empty' });
    return;
  }
  const max = num(i.retries, 3);
  const batch = w.queue.splice(0, 2);
  const workers = ['w1', 'w2'];
  t.many(
    batch.map((m, k) => ['broker', workers[k], `deliver ${m.id} → ${m.to}`, 'event'] as PacketSpec),
    { ms: 2, caption: 'The broker pushes one message to each worker (prefetch = 1). The messages stay "unacked" until the worker confirms.' },
  );
  batch.forEach((m, k) => {
    const wk = workers[k];
    m.attempts++;
    if (crashW1 && wk === 'w1') {
      t.work('w1', '💥 crashed before ack', { tone: 'err', caption: 'Worker 1 dies mid-job. It never acked, so the broker still owns the message.' });
      m.attempts--;
      w.queue.unshift(m);
      t.send('broker', 'w2', `redeliver ${m.id}`, { tone: 'warn', ms: 2, caption: 'The broker sees the connection drop and redelivers the message to another worker. Nothing is lost (at-least-once delivery).' });
      w.sent.unshift({ key: `${m.id}-${m.attempts}`, text: `${m.id}: redelivered to worker 2`, tone: 'warn' });
      return;
    }
    const ok = i.provider === PROVIDER[0] || (i.provider === PROVIDER[1] && Math.random() < 0.5);
    t.work(wk, ok ? 'send email via SMTP ✔' : 'send email ✖ provider error', { tone: ok ? 'ok' : 'err', ms: 300 });
    if (ok) {
      t.send(wk, 'broker', `ack ${m.id}`, { tone: 'ok', ms: 2, caption: 'Ack: the broker deletes the message.' });
      w.sent.unshift({ key: `${m.id}-ok`, text: `${m.id}: welcome email sent to ${m.to}`, tone: 'ok', meta: `attempt ${m.attempts}` });
    } else if (m.attempts >= max) {
      w.dlq.push(m);
      t.send(wk, 'broker', `nack ${m.id} (no requeue)`, { tone: 'err', ms: 2 });
      t.send('broker', 'dlq', `move ${m.id} to DLQ`, { tone: 'err', ms: 2, caption: `Failed ${m.attempts} times. Instead of retrying forever, it goes to the dead-letter queue for a human or a later replay.` });
    } else {
      w.queue.push(m);
      t.send(wk, 'broker', `nack ${m.id} (requeue)`, { tone: 'warn', ms: 2, caption: `Attempt ${m.attempts}/${max} failed. The message goes back on the queue to be retried.` });
    }
  });
}

export const messageQueue = defineLab({
  id: 'message-queue',
  title: 'Message queues: async jobs, acks, retries, DLQ',
  category: 'Messaging',
  topics: ['Message Brokers', 'RabbitMQ', 'Failure modes'],
  summary: 'Signup should not wait for an email server. The API publishes a job and answers immediately; workers consume it, ack on success, retry on failure, and move poison messages to a dead-letter queue.',
  learn: [
    'Queues decouple producers from consumers: the API stays fast even if the email provider is slow or down.',
    'A message is removed only after the consumer acks it. If the consumer crashes, the broker redelivers (at-least-once). Make handlers idempotent.',
    'Failed messages are retried a limited number of times, then dead-lettered so they do not block the queue forever.',
    'Add workers to process more messages in parallel (competing consumers).',
  ],
  tryThis: ['Enqueue 5 emails and consume.', 'Set the provider to flaky, enqueue and consume repeatedly until some go to the DLQ.', 'Try "Worker 1 crashes mid-job".'],
  nodes: [
    n('client', 'User', 'user', 0, 50),
    n('api', 'Signup API', 'server', 25, 50),
    n('broker', 'RabbitMQ', 'broker', 58, 50, 'queue: emails'),
    n('w1', 'Worker 1', 'worker', 96, 10),
    n('w2', 'Worker 2', 'worker', 96, 90),
    n('dlq', 'Dead-letter queue', 'queue', 58, 98, 'emails.dlq'),
  ],
  edges: edges('client-api', 'api-broker', 'broker-w1', 'broker-w2', '~broker-dlq'),
  settings: [
    { name: 'provider', label: 'Email provider', type: 'select', options: PROVIDER },
    { name: 'retries', label: 'Max attempts', type: 'number', default: '3' },
  ],
  init: (): MqWorld => ({ queue: [], dlq: [], sent: [], rr: 0 }),
  view: (w) => ({
    panels: [
      list('📬 Queue: emails', w.queue.map((m) => ({ key: m.id, text: `${m.id} → ${m.to}`, meta: m.attempts ? `attempts ${m.attempts}` : 'new', tone: m.attempts ? ('warn' as const) : ('event' as const) }))),
      list('☠️ Dead-letter queue', w.dlq.map((m) => ({ key: m.id, text: `${m.id} → ${m.to}`, meta: `failed ${m.attempts}×`, tone: 'err' as const }))),
      list('✉️ Worker log', w.sent.slice(0, 14)),
    ],
    nodes: { broker: { badge: `${w.queue.length} ready`, tone: 'event' }, dlq: { badge: `${w.dlq.length} dead`, tone: w.dlq.length ? 'err' : 'info' } },
  }),
  actions: [
    {
      id: 'signup',
      label: 'User signs up → enqueue welcome email',
      kind: 'primary',
      fields: [{ name: 'email', label: 'Email', default: 'asha@example.com' }],
      run: (t, w, i) => {
        t.send('client', 'api', 'POST /signup', { ms: WAN });
        const m = { id: `msg-${rid(4)}`, to: i.email, attempts: 0 };
        w.queue.push(m);
        t.call('api', 'broker', `publish emails {to: ${i.email}}`, 'confirm (persisted)', { tone: 'event', ms: 3, caption: 'The API publishes a small job message. The broker writes it to disk and confirms.' });
        t.reply('api', 'client', '201 Created', { ms: WAN, caption: 'The user gets an answer right away. The email will be sent in the background.' });
      },
    },
    {
      id: 'five',
      label: 'Enqueue 5 emails',
      run: (t, w) => {
        const ms = Array.from({ length: 5 }, (_, k) => ({ id: `msg-${rid(4)}`, to: `user${k + 1}@example.com`, attempts: 0 }));
        w.queue.push(...ms);
        t.many(ms.map((m) => ['api', 'broker', `publish ${m.id}`, 'event'] as PacketSpec), { ms: 3 });
      },
    },
    { id: 'consume', label: 'Workers consume', run: (t, w, i) => consume(t, w, i, false) },
    { id: 'crash', label: 'Worker 1 crashes mid-job', kind: 'danger', run: (t, w, i) => consume(t, w, i, true) },
    {
      id: 'replay',
      label: 'Replay the DLQ',
      kind: 'ghost',
      run: (t, w) => {
        if (!w.dlq.length) {
          t.note('The DLQ is empty.');
          return;
        }
        const ms = w.dlq.splice(0);
        ms.forEach((m) => (m.attempts = 0));
        w.queue.push(...ms);
        t.many(ms.map((m) => ['dlq', 'broker', `requeue ${m.id}`, 'warn'] as PacketSpec), { ms: 3, caption: 'After fixing the cause (e.g. provider back up), dead letters are moved back to the main queue.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Kafka: partitions, offsets, consumer groups                         */
/* ------------------------------------------------------------------ */

interface KEvent {
  key: string;
  offset: number;
}
interface KafkaWorld {
  parts: KEvent[][];
  committed: Record<'billing' | 'analytics', number[]>;
  b2alive: boolean;
}

const assignment = (w: KafkaWorld): Record<string, number[]> => (w.b2alive ? { c1: [0, 1], c2: [2], c3: [0, 1, 2] } : { c1: [0, 1, 2], c2: [], c3: [0, 1, 2] });

export const kafka = defineLab({
  id: 'kafka',
  title: 'Kafka: partitions, offsets, consumer groups',
  category: 'Messaging',
  topics: ['Kafka', 'Message Brokers', 'Scaling Databases'],
  summary: 'Events are appended to a partitioned log and kept, not deleted. The key decides the partition (so per-key order is kept). Each consumer group reads at its own pace by tracking offsets; partitions are shared among the group’s consumers.',
  learn: [
    'A topic is split into partitions. hash(key) % partitions picks one, so all events for one customer stay in order.',
    'Consumers do not delete messages; they commit an offset ("I have processed up to here"). Retention keeps data for days.',
    'Within a group, each partition is read by exactly one consumer. More partitions = more parallelism. Different groups get every event independently.',
    'If a consumer dies, the group rebalances and others take over its partitions from the last committed offset.',
    'Because the log is kept, a new or broken consumer can reset its offset and replay history.',
  ],
  tryThis: ['Produce 6 events, then poll: billing-1 and billing-2 split the partitions, analytics reads everything.', 'Crash billing-2, produce and poll again: rebalance.', 'Reset analytics offsets to 0 and poll: replay.'],
  nodes: [
    n('producer', 'Order service', 'service', 0, 50, 'producer'),
    n('p0', 'orders · partition 0', 'broker', 42, 5),
    n('p1', 'orders · partition 1', 'broker', 42, 50),
    n('p2', 'orders · partition 2', 'broker', 42, 95),
    n('c1', 'billing-1', 'worker', 92, 5, 'group: billing'),
    n('c2', 'billing-2', 'worker', 92, 50, 'group: billing'),
    n('c3', 'analytics-1', 'worker', 92, 95, 'group: analytics'),
  ],
  edges: (w: KafkaWorld) => {
    const a = assignment(w);
    return [
      ...edges('producer-p0', 'producer-p1', 'producer-p2'),
      ...Object.entries(a).flatMap(([c, ps]) => ps.map((p) => ({ from: `p${p}`, to: c, dashed: c === 'c3' }))),
    ];
  },
  init: (): KafkaWorld => ({ parts: [[], [], []], committed: { billing: [0, 0, 0], analytics: [0, 0, 0] }, b2alive: true }),
  view: (w) => {
    const a = assignment(w);
    return {
      panels: [
        kv(
          '🧾 Partition logs',
          w.parts.map((p, k) => ({ key: `partition ${k}`, value: p.length ? p.map((e) => `[${e.offset}] ${e.key}`).join('  ') : '(empty)', meta: `end offset ${p.length}` })),
        ),
        table(
          '📍 Committed offsets (lag = end - committed)',
          ['group', 'p0', 'p1', 'p2', 'total lag'],
          (['billing', 'analytics'] as const).map((g) => [g, ...w.committed[g].map((o, k) => `${o} (lag ${w.parts[k].length - o})`), w.committed[g].reduce((s, o, k) => s + w.parts[k].length - o, 0)]),
          ['billing', 'analytics'],
        ),
        list('🧩 Partition assignment', [
          { key: 'c1', text: `billing-1 → ${a.c1.map((p) => `p${p}`).join(', ')}` },
          { key: 'c2', text: `billing-2 → ${w.b2alive ? a.c2.map((p) => `p${p}`).join(', ') : 'DOWN'}`, tone: w.b2alive ? undefined : 'err' },
          { key: 'c3', text: 'analytics-1 → p0, p1, p2 (separate group)' },
        ]),
      ],
      nodes: { c2: { down: !w.b2alive, badge: w.b2alive ? 'alive' : 'crashed', tone: w.b2alive ? 'ok' : 'err' } },
    };
  },
  actions: [
    {
      id: 'produce',
      label: 'Produce an event',
      kind: 'primary',
      fields: [{ name: 'key', label: 'Key (customer)', type: 'select', options: ['cust-1', 'cust-2', 'cust-3', 'cust-4', 'cust-5'] }],
      run: (t, w, i) => {
        const p = fnv1a(i.key) % 3;
        const e = { key: i.key, offset: w.parts[p].length };
        w.parts[p].push(e);
        t.work('producer', `hash("${i.key}") % 3 = ${p}`, { caption: 'The key decides the partition, so every event for this customer goes to the same partition, in order.' });
        t.call('producer', `p${p}`, `OrderPlaced key=${i.key}`, `offset ${e.offset}`, { tone: 'event', ms: 5, caption: 'Appended to the end of the log. It gets the next offset in that partition.' });
      },
    },
    {
      id: 'six',
      label: 'Produce 6 events',
      run: (t, w) => {
        const pk: PacketSpec[] = [];
        for (let k = 0; k < 6; k++) {
          const key = `cust-${1 + Math.floor(Math.random() * 5)}`;
          const p = fnv1a(key) % 3;
          w.parts[p].push({ key, offset: w.parts[p].length });
          pk.push(['producer', `p${p}`, key, 'event']);
        }
        t.many(pk, { ms: 5, caption: 'Events spread across partitions by key.' });
      },
    },
    {
      id: 'poll',
      label: 'Consumers poll',
      run: (t, w) => {
        const a = assignment(w);
        const reads: PacketSpec[] = [];
        const commits: PacketSpec[] = [];
        for (const [c, ps] of Object.entries(a)) {
          if (c === 'c2' && !w.b2alive) continue;
          const g = c === 'c3' ? 'analytics' : 'billing';
          for (const p of ps) {
            const from = w.committed[g][p];
            const to = w.parts[p].length;
            if (to > from) {
              reads.push([`p${p}`, c, `${to - from} events [${from}..${to - 1}]`, 'event']);
              commits.push([c, `p${p}`, `commit ${to}`, 'ok']);
              w.committed[g][p] = to;
            }
          }
        }
        if (!reads.length) {
          t.note('No new events since the last committed offsets.', { title: 'Nothing new' });
          return;
        }
        t.many(reads, { ms: 10, caption: 'Each consumer fetches from its partitions starting at its group’s committed offset. The events stay in the log.' });
        t.many(commits, { ms: 5, caption: 'After processing, each consumer commits the next offset to read. If it crashed before this, the events would be re-read (at-least-once).' });
      },
    },
    {
      id: 'crash',
      label: 'billing-2 crashes / rejoins',
      kind: 'danger',
      run: (t, w) => {
        w.b2alive = !w.b2alive;
        t.work(w.b2alive ? ['c1', 'c2'] : ['c1'], w.b2alive ? 'rebalance: p2 back to billing-2' : 'rebalance: billing-1 takes p0, p1, p2', {
          tone: 'warn',
          caption: w.b2alive ? 'billing-2 rejoins the group, which rebalances partitions again.' : 'billing-2 stopped sending heartbeats. The group coordinator reassigns its partition. billing-1 continues from billing-2’s last committed offset.',
        });
      },
    },
    {
      id: 'reset',
      label: 'analytics: reset offsets to 0 (replay)',
      kind: 'ghost',
      run: (t, w) => {
        w.committed.analytics = [0, 0, 0];
        t.work('c3', 'offsets → earliest', { caption: 'Because Kafka keeps the log, a consumer group can rewind and reprocess history (new report, bug fix). A traditional queue would have deleted these messages.' });
      },
    },
  ],
});

export const messagingLabs = [messageQueue, kafka];
