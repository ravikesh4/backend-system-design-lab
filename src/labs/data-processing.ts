import { code, kv, list, stats, table } from '../engine/panels';
import { fnv1a, num, pick } from '../engine/sim/util';
import type { PacketSpec } from '../engine/tracer';
import { defineLab, type NodeState } from '../engine/types';
import { edges, n } from './common';

/* ------------------------------------------------------------------ */
/* Bloom filter and Count-Min sketch                                   */
/* ------------------------------------------------------------------ */

interface BloomWorld {
  bits: boolean[];
  k: number;
  added: string[];
  checks: { url: string; verdict: string }[];
  dbLookups: number;
  saved: number;
  cms: number[][] | null;
  cmsTrue: Record<string, number>;
}

const hashes = (s: string, k: number, m: number) => Array.from({ length: k }, (_, j) => fnv1a(`${j}:${s}`) % m);
const randUrl = () => `site${Math.floor(Math.random() * 90000) + 10000}.com/p/${Math.floor(Math.random() * 999)}`;

export const bloomFilter = defineLab({
  id: 'bloom-filter',
  title: 'Probabilistic data structures: Bloom filter and Count-Min sketch',
  category: 'Data processing',
  topics: [],
  summary: 'A web crawler must skip URLs it has seen, out of billions, without a database lookup for each. A Bloom filter answers "definitely new" or "probably seen" from a few bits. A Count-Min sketch counts heavy hitters in fixed memory.',
  learn: [
    'A Bloom filter is an array of m bits and k hash functions. Adding an item sets k bits.',
    'Checking an item: if any of its k bits is 0, it was definitely never added. If all are 1, it was probably added.',
    'False positives happen (bits set by other items); false negatives never do. Bigger m means fewer false positives.',
    'Expected false-positive rate ≈ (1 − e^(−kn/m))^k for n items.',
    'A Count-Min sketch is a small grid of counters: each event increments one counter per row; the estimate is the minimum across rows. It can overcount, never undercount.',
  ],
  tryThis: ['Add 20 URLs, then measure false positives.', 'Switch to 1,024 bits (resets), add the same number and measure again.', 'Run the Count-Min sketch and compare estimates with the true counts.'],
  nodes: [
    n('crawler', 'Crawler', 'worker', 0, 50, 'found a link'),
    n('bloom', 'Bloom filter', 'cache', 45, 50, 'bits in memory'),
    n('db', 'Seen-URL store', 'db', 95, 15, 'exact, slow'),
    n('frontier', 'URL frontier', 'queue', 95, 85, 'to crawl'),
  ],
  edges: edges('crawler-bloom', 'bloom-db', 'bloom-frontier'),
  settings: [
    { name: 'm', label: 'Bits (m)', type: 'select', options: ['64', '256', '1024'], default: '256', reset: true },
    { name: 'k', label: 'Hash functions (k)', type: 'select', options: ['1', '3', '5'], default: '3', reset: true },
  ],
  init: (ctx): BloomWorld => ({ bits: Array(num(ctx.settings.m, 256)).fill(false), k: num(ctx.settings.k, 3), added: [], checks: [], dbLookups: 0, saved: 0, cms: null, cmsTrue: {} }),
  view: (w) => {
    const m = w.bits.length;
    const set = w.bits.filter(Boolean).length;
    const expected = (1 - Math.exp((-w.k * w.added.length) / m)) ** w.k;
    const rows: string[] = [];
    for (let k = 0; k < m; k += 64) rows.push(w.bits.slice(k, k + 64).map((b) => (b ? '█' : '·')).join(''));
    const panels = [
      code(`🧮 ${m} bits (█ = 1)`, rows.join('\n')),
      stats('📊 Filter', { 'items added': w.added.length, 'bits set': `${set} / ${m} (${Math.round((set / m) * 100)}%)`, 'expected false positives': `${(expected * 100).toFixed(1)}%`, 'DB lookups skipped': w.saved, 'DB lookups made': w.dbLookups }),
      list('🔎 Last checks', w.checks.slice(-6).reverse().map((c) => ({ text: `${c.url}: ${c.verdict}`, tone: c.verdict.startsWith('false') ? 'err' : c.verdict.startsWith('definitely') ? 'ok' : 'warn' }))),
    ];
    if (w.cms) {
      const top = Object.entries(w.cmsTrue).sort((a, b) => b[1] - a[1]).slice(0, 6);
      panels.push(table('🔥 Count-Min sketch (4 rows × 32 counters)', ['item', 'true count', 'estimate', 'error'], top.map(([key, c]) => {
        const est = Math.min(...w.cms!.map((row, r) => row[fnv1a(`cms${r}:${key}`) % 32]));
        return [key, c, est, est - c];
      })));
    }
    return { panels, nodes: { bloom: { badge: `${set}/${m} bits set`, tone: set / m > 0.5 ? 'warn' : 'ok' } } as Record<string, NodeState> };
  },
  actions: [
    {
      id: 'add',
      label: 'Crawl 10 new URLs (add them)',
      kind: 'primary',
      run: (t, w) => {
        const pk: PacketSpec[] = [];
        for (let k = 0; k < 10; k++) {
          const u = randUrl();
          const hs = hashes(u, w.k, w.bits.length);
          for (const h of hs) w.bits[h] = true;
          w.added.push(u);
          if (k < 4) pk.push(['crawler', 'bloom', `add ${u} → bits ${hs.join(',')}`, 'cache']);
        }
        t.many(pk, { caption: `Each URL is hashed ${w.k} times; those bit positions are set to 1. The URLs themselves are not stored: ${w.added.length} URLs fit in ${w.bits.length} bits.` });
        t.send('bloom', 'frontier', '10 URLs to crawl', { tone: 'event' });
      },
    },
    {
      id: 'check',
      label: 'Check a URL',
      fields: [{ name: 'url', label: 'URL (blank = one already added)', default: '' }],
      run: (t, w, i) => {
        const url = i.url || (w.added.length ? pick(w.added) : randUrl());
        const hs = hashes(url, w.k, w.bits.length);
        const allSet = hs.every((h) => w.bits[h]);
        t.call('crawler', 'bloom', `seen ${url}?`, allSet ? 'all bits 1: maybe' : 'a bit is 0: NO', { tone: 'cache', caption: `Bits ${hs.map((h) => `${h}=${w.bits[h] ? 1 : 0}`).join(', ')}.` });
        if (!allSet) {
          w.saved++;
          w.checks.push({ url, verdict: 'definitely new' });
          t.send('bloom', 'frontier', 'new URL → crawl it', { tone: 'ok', caption: 'A 0 bit proves the URL was never added. No database lookup needed.' });
          return;
        }
        w.dbLookups++;
        const real = w.added.includes(url);
        w.checks.push({ url, verdict: real ? 'seen (confirmed)' : 'false positive' });
        t.call('bloom', 'db', 'exact check', real ? 'seen' : 'not seen!', { tone: real ? 'db' : 'err', caption: real ? 'All bits set and the store confirms it: skip the URL.' : 'All bits were set by other URLs: a false positive. Many crawlers simply accept skipping it; here the exact store catches it.' });
      },
    },
    {
      id: 'measure',
      label: 'Measure false positives (200 new URLs)',
      run: (t, w) => {
        let fp = 0;
        for (let k = 0; k < 200; k++) if (hashes(randUrl(), w.k, w.bits.length).every((h) => w.bits[h])) fp++;
        const expected = (1 - Math.exp((-w.k * w.added.length) / w.bits.length)) ** w.k;
        t.work('bloom', `${fp}/200 false positives (${((fp / 200) * 100).toFixed(1)}%)`, { tone: fp > 20 ? 'err' : 'ok', caption: `With m = ${w.bits.length} bits, k = ${w.k} and n = ${w.added.length} items the formula predicts about ${(expected * 100).toFixed(1)}%. Real crawlers size m for billions of URLs: about 10 bits per item with k = 7 gives roughly 1%.` });
      },
    },
    {
      id: 'cms',
      label: 'Count-Min sketch: count 500 clicks',
      run: (t, w) => {
        w.cms = Array.from({ length: 4 }, () => Array(32).fill(0));
        w.cmsTrue = {};
        const items = ['video:cats', 'video:goal', 'video:news', 'video:song', ...Array.from({ length: 60 }, (_, k) => `video:${k}`)];
        for (let k = 0; k < 500; k++) {
          const key = Math.random() < 0.55 ? items[Math.floor(Math.random() * 4)] : pick(items);
          w.cmsTrue[key] = (w.cmsTrue[key] ?? 0) + 1;
          for (let r = 0; r < 4; r++) w.cms[r][fnv1a(`cms${r}:${key}`) % 32]++;
        }
        t.work('bloom', '500 events → 4 × 32 counters', { tone: 'ok', caption: 'Each click increments one counter in each of the 4 rows. 64 distinct items share 32 counters per row, so counts collide; taking the minimum across rows keeps the error small for popular items. Memory stays fixed no matter how many items exist: ideal for top-K and trending.' });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Stream processing: windows, watermarks, exactly-once                */
/* ------------------------------------------------------------------ */

const TIME = ['Event time + watermark', 'Processing time'];
const DEDUPE = ['Dedupe by event id', 'No dedupe'];
interface Ev {
  id: string;
  t: number;
  arrive: number;
}
interface StreamWorld {
  now: number;
  events: Ev[];
  counts: Record<number, number>;
  truth: Record<number, number>;
  closed: number[];
  seen: string[];
  dupDropped: number;
  lateDropped: number;
  seq: number;
}
const LATENESS = 30;
const win = (t: number) => Math.floor(t / 60) * 60;
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export const streamProcessing = defineLab({
  id: 'stream-processing',
  title: 'Stream processing: windows, late events and exactly-once counts',
  category: 'Data processing',
  topics: [],
  summary: 'Count ad clicks per minute from a stream. Events arrive late and are sometimes delivered twice after a crash. See how event-time windows with a watermark and deduplication by event id give correct counts, and what goes wrong without them.',
  learn: [
    'A tumbling window groups events into fixed, non-overlapping intervals (here 1 minute).',
    'Event time is when the click happened; processing time is when the job saw it. Late events land in the wrong window if you use processing time.',
    'A watermark says "events older than this are probably all here" (here: latest event time − 30 s). When it passes a window\'s end, the window closes and its count is emitted.',
    'Events later than the allowed lateness are dropped or sent to a side output for correction.',
    'After a crash, the stream redelivers events since the last checkpoint. Deduplicating by event id (or transactional sinks) makes counts exactly-once.',
  ],
  tryThis: ['Send clicks, send a late click, advance time and compare "counted" with "true".', 'Switch to processing time and repeat.', 'Redeliver after a crash with and without dedupe.'],
  nodes: [
    n('phones', 'Phones', 'mobile', 0, 50, 'ad clicks'),
    n('topic', 'Click stream', 'stream', 30, 50, 'Kafka / Kinesis'),
    n('job', 'Stream job', 'worker', 62, 50, '1-min windows'),
    n('store', 'Counts table', 'db', 100, 20, 'per minute'),
    n('side', 'Late events', 'log', 100, 85, 'side output'),
  ],
  edges: edges('phones-topic', 'topic-job', 'job-store', '~job-side'),
  settings: [
    { name: 'time', label: 'Time used for windows', type: 'select', options: TIME, reset: true },
    { name: 'dedupe', label: 'Duplicates', type: 'select', options: DEDUPE, reset: true },
  ],
  init: (): StreamWorld => ({ now: 0, events: [], counts: {}, truth: {}, closed: [], seen: [], dupDropped: 0, lateDropped: 0, seq: 0 }),
  view: (w) => {
    const maxT = Math.max(0, ...w.events.map((e) => e.t));
    const wm = Math.max(0, maxT - LATENESS);
    const starts = [...new Set([...Object.keys(w.counts), ...Object.keys(w.truth)].map(Number))].sort((a, b) => a - b);
    return {
      nodes: { job: { badge: `watermark ${mmss(wm)}`, tone: 'info' } },
      panels: [
        table('🪟 Windows', ['window', 'counted', 'true clicks', 'status'], starts.map((s) => [`${mmss(s)}–${mmss(s + 60)}`, w.counts[s] ?? 0, w.truth[s] ?? 0, w.closed.includes(s) ? (w.counts[s] ?? 0) === (w.truth[s] ?? 0) ? 'emitted ✔' : 'emitted ✖ wrong' : 'open'])),
        stats('📊 Job', { 'clock (processing time)': mmss(w.now), watermark: mmss(wm), 'duplicates dropped': w.dupDropped, 'late events dropped': w.lateDropped }),
      ],
    };
  },
  actions: [
    {
      id: 'send',
      label: 'Send 5 clicks (on time)',
      kind: 'primary',
      run: (t, w, i) => {
        const pk: PacketSpec[] = [];
        for (let k = 0; k < 5; k++) {
          w.now += 4;
          const ev = { id: `c${++w.seq}`, t: w.now, arrive: w.now };
          w.events.push(ev);
          w.truth[win(ev.t)] = (w.truth[win(ev.t)] ?? 0) + 1;
          const key = i.time === TIME[0] ? win(ev.t) : win(ev.arrive);
          w.counts[key] = (w.counts[key] ?? 0) + 1;
          w.seen.push(ev.id);
          pk.push(['phones', 'topic', `${ev.id} @${mmss(ev.t)}`, 'event']);
        }
        t.many(pk, { caption: 'Each click carries a unique id and the time it happened (event time).' });
        t.send('topic', 'job', '5 events', { tone: 'event', caption: 'The job adds each event to the window it belongs to.' });
      },
    },
    {
      id: 'late',
      label: 'A late click (phone was offline for 50 s)',
      run: (t, w, i) => {
        w.now += 2;
        const ev = { id: `c${++w.seq}`, t: Math.max(0, w.now - 50), arrive: w.now };
        w.events.push(ev);
        w.truth[win(ev.t)] = (w.truth[win(ev.t)] ?? 0) + 1;
        t.send('phones', 'topic', `${ev.id} happened ${mmss(ev.t)}, arrives ${mmss(ev.arrive)}`, { tone: 'warn' });
        if (i.time === TIME[1]) {
          w.counts[win(ev.arrive)] = (w.counts[win(ev.arrive)] ?? 0) + 1;
          t.work('job', `counted in ${mmss(win(ev.arrive))} (arrival)`, { tone: win(ev.arrive) !== win(ev.t) ? 'err' : 'ok', caption: win(ev.arrive) !== win(ev.t) ? 'Processing time puts the click in the minute it arrived, not the minute it happened: both windows are now wrong.' : 'It happened to fall in the same minute, but in general processing time gives wrong windows for late data.' });
          return;
        }
        const wmBefore = Math.max(0, Math.max(...w.events.map((e) => e.t)) - LATENESS);
        if (w.closed.includes(win(ev.t)) || win(ev.t) + 60 <= wmBefore) {
          w.lateDropped++;
          t.send('job', 'side', `${ev.id}: window already closed`, { tone: 'warn', caption: 'Later than the allowed lateness: the window was emitted already. The event goes to a side output so a batch job can correct the count.' });
          return;
        }
        w.counts[win(ev.t)] = (w.counts[win(ev.t)] ?? 0) + 1;
        t.work('job', `counted in ${mmss(win(ev.t))} (event time)`, { tone: 'ok', caption: 'The watermark has not passed that window yet, so the late click still lands in the minute it happened.' });
      },
    },
    {
      id: 'dup',
      label: 'Job crashes and the stream redelivers the last 3 events',
      kind: 'danger',
      run: (t, w, i) => {
        const redo = w.events.slice(-3);
        if (!redo.length) {
          t.note('Send some clicks first.');
          return;
        }
        t.work('job', 'crash → restart from last checkpoint', { tone: 'err', caption: 'The job crashed after counting these events but before checkpointing its position, so the stream delivers them again.' });
        for (const ev of redo) {
          if (i.dedupe === DEDUPE[0] && w.seen.includes(ev.id)) {
            w.dupDropped++;
            continue;
          }
          const key = i.time === TIME[0] ? win(ev.t) : win(ev.arrive);
          if (!w.closed.includes(key)) w.counts[key] = (w.counts[key] ?? 0) + 1;
        }
        t.many(redo.map((e) => ['topic', 'job', `${e.id} (again)`, 'warn'] as PacketSpec), { caption: i.dedupe === DEDUPE[0] ? 'The job keeps the ids it has seen (for the window\'s lifetime) and drops repeats: counts stay exact (exactly-once effect on top of at-least-once delivery).' : 'Without dedupe, the redelivered events are counted twice: advertisers would be overbilled.' });
      },
    },
    {
      id: 'advance',
      label: 'Advance time 1 minute (emit closed windows)',
      run: (t, w) => {
        w.now += 60;
        const ev = { id: `c${++w.seq}`, t: w.now, arrive: w.now };
        w.events.push(ev);
        w.truth[win(ev.t)] = (w.truth[win(ev.t)] ?? 0) + 1;
        w.counts[win(ev.t)] = (w.counts[win(ev.t)] ?? 0) + 1;
        w.seen.push(ev.id);
        const wm = Math.max(...w.events.map((e) => e.t)) - LATENESS;
        const closing = Object.keys(w.counts).map(Number).filter((s) => s + 60 <= wm && !w.closed.includes(s));
        w.closed.push(...closing);
        t.send('phones', 'topic', `${ev.id} @${mmss(ev.t)}`, { tone: 'event', caption: 'A newer click moves the watermark forward.' });
        if (closing.length) t.many(closing.map((s) => ['job', 'store', `window ${mmss(s)}: ${w.counts[s]} clicks`, 'db'] as PacketSpec), { caption: `The watermark (${mmss(wm)}) passed the end of these windows, so they are final and written to the counts table.` });
        else t.note('No window is complete yet.');
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Geospatial index                                                    */
/* ------------------------------------------------------------------ */

const PREC = ['8 × 8 cells (3 bits)', '16 × 16 cells (4 bits)', '32 × 32 cells (5 bits)'];
interface GeoWorld {
  drivers: { id: string; x: number; y: number }[];
  last: { cx: number; cy: number; cells: string[]; checked: number; found: number; rider: { x: number; y: number } } | null;
}
const bitsOf = (p: string) => (p === PREC[1] ? 4 : p === PREC[2] ? 5 : 3);
/** Interleave x and y bits like a geohash (as a bit string). */
const cellId = (cx: number, cy: number, b: number) => {
  let s = '';
  for (let k = b - 1; k >= 0; k--) s += `${(cx >> k) & 1}${(cy >> k) & 1}`;
  return s;
};

export const geoIndex = defineLab({
  id: 'geo-index',
  title: 'Geospatial index: finding nearby drivers with geohash cells',
  category: 'Real-time & search',
  topics: [],
  summary: 'Drivers are spread over a city. Find the ones near a rider without measuring the distance to every driver: put drivers in grid cells (geohash), look up the rider\'s cell and its neighbours, then check only those candidates.',
  learn: [
    'Geohash splits the map into cells by interleaving the bits of longitude and latitude; nearby points usually share a prefix.',
    'Each cell has an id; the index maps cell id → drivers in it (Redis GEO uses this idea).',
    'A point near a cell edge has neighbours in the next cell, so search the rider\'s cell plus its 8 neighbours.',
    'Cell size is a trade-off: small cells mean more cells to read; large cells mean more candidates to filter.',
    'Quadtrees split only dense areas; Uber\'s H3 uses hexagons so all neighbours are the same distance.',
  ],
  tryThis: ['Add drivers, search with "own cell only" near a cell edge, then with neighbours.', 'Change the cell size and compare candidates checked.'],
  nodes: [
    n('rider', 'Rider app', 'mobile', 0, 50, 'drivers near me?'),
    n('svc', 'Matching service', 'server', 40, 50),
    n('geo', 'Geo index', 'map', 85, 20, 'cell → drivers'),
    n('drv', 'Driver apps', 'mobile', 85, 85, 'send location'),
  ],
  edges: edges('rider-svc', 'svc-geo', 'drv-geo'),
  settings: [{ name: 'prec', label: 'Cell size', type: 'select', options: PREC, reset: true }],
  init: (): GeoWorld => ({ drivers: [], last: null }),
  view: (w, ctx) => {
    const b = bitsOf(ctx.settings.prec ?? PREC[0]);
    const g = 2 ** b;
    // ASCII map at 16 × 16 characters
    const R = 16;
    const grid = Array.from({ length: R }, () => Array(R).fill('·'));
    const searched = new Set(w.last?.cells ?? []);
    if (w.last) for (let yy = 0; yy < R; yy++) for (let xx = 0; xx < R; xx++) if (searched.has(cellId(Math.floor(((xx + 0.5) / R) * g), Math.floor(((yy + 0.5) / R) * g), b))) grid[yy][xx] = '░';
    for (const d of w.drivers) grid[Math.min(R - 1, Math.floor(d.y * R))][Math.min(R - 1, Math.floor(d.x * R))] = '●';
    if (w.last) grid[Math.min(R - 1, Math.floor(w.last.rider.y * R))][Math.min(R - 1, Math.floor(w.last.rider.x * R))] = '★';
    const counts = new Map<string, number>();
    for (const d of w.drivers) {
      const id = cellId(Math.floor(d.x * g), Math.floor(d.y * g), b);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return {
      panels: [
        code('🗺️ City (● driver · ★ rider · ░ cells searched)', grid.map((r) => r.join(' ')).join('\n')),
        stats('📊 Last search', { drivers: w.drivers.length, 'cells read': w.last?.cells.length ?? '—', 'candidates checked': w.last?.checked ?? '—', 'within 1 km': w.last?.found ?? '—', 'brute force would check': w.drivers.length }),
        kv('🧱 Busiest cells (cell id = interleaved bits)', [...counts.entries()].sort((a, c) => c[1] - a[1]).slice(0, 6).map(([k, c]) => ({ key: k, value: `${c} drivers` }))),
      ],
    };
  },
  actions: [
    {
      id: 'add',
      label: 'Add 40 drivers (busy downtown)',
      kind: 'primary',
      run: (t, w, i) => {
        const b = bitsOf(i.prec);
        for (let k = 0; k < 40; k++) {
          const near = Math.random() < 0.6;
          const x = near ? 0.35 + Math.random() * 0.3 : Math.random();
          const y = near ? 0.35 + Math.random() * 0.3 : Math.random();
          w.drivers.push({ id: `d${w.drivers.length + 1}`, x, y });
        }
        t.send('drv', 'geo', `40 × GEOADD cell ${cellId(Math.floor(w.drivers[w.drivers.length - 1].x * 2 ** b), Math.floor(w.drivers[w.drivers.length - 1].y * 2 ** b), b)} …`, { tone: 'cache', caption: 'Each driver\'s position is turned into a cell id and the driver is added to that cell\'s set. In production positions expire after a few seconds unless refreshed.' });
      },
    },
    {
      id: 'search',
      label: 'Find drivers near the rider',
      fields: [
        { name: 'x', label: 'rider x (0–1)', default: '0.5' },
        { name: 'y', label: 'rider y (0–1)', default: '0.5' },
        { name: 'mode', label: 'search', type: 'select', options: ['Own cell + 8 neighbours', 'Own cell only'], default: 'Own cell + 8 neighbours' },
      ],
      run: (t, w, i) => {
        const b = bitsOf(i.prec);
        const g = 2 ** b;
        const rider = { x: Math.min(0.999, Math.max(0, num(i.x, 0.5))), y: Math.min(0.999, Math.max(0, num(i.y, 0.5))) };
        const cx = Math.floor(rider.x * g);
        const cy = Math.floor(rider.y * g);
        const cells: string[] = [];
        const own = i.mode === 'Own cell only';
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((!own || (dx === 0 && dy === 0)) && cx + dx >= 0 && cy + dy >= 0 && cx + dx < g && cy + dy < g) cells.push(cellId(cx + dx, cy + dy, b));
        const set = new Set(cells);
        const cand = w.drivers.filter((d) => set.has(cellId(Math.floor(d.x * g), Math.floor(d.y * g), b)));
        const radius = 1 / 16; // "1 km" on this map
        const found = cand.filter((d) => Math.hypot(d.x - rider.x, d.y - rider.y) <= radius);
        const missed = w.drivers.filter((d) => Math.hypot(d.x - rider.x, d.y - rider.y) <= radius && !set.has(cellId(Math.floor(d.x * g), Math.floor(d.y * g), b))).length;
        w.last = { cx, cy, cells, checked: cand.length, found: found.length, rider };
        t.send('rider', 'svc', `nearby drivers at (${rider.x.toFixed(2)}, ${rider.y.toFixed(2)})`);
        t.call('svc', 'geo', `read ${cells.length} cell${cells.length > 1 ? 's' : ''}`, `${cand.length} candidates`, { tone: 'cache', caption: `The rider is in cell ${cellId(cx, cy, b)}. The service reads ${own ? 'only that cell' : 'that cell and its neighbours'}: ${cand.length} candidates instead of all ${w.drivers.length} drivers.` });
        t.work('svc', `exact distance check → ${found.length} within 1 km`, {
          tone: missed ? 'err' : 'ok',
          caption: missed ? `${missed} driver(s) within 1 km were missed because they are just across a cell edge. That is why you also search the 8 neighbouring cells.` : 'Only the candidates get an exact distance check, then results are ranked by ETA.',
        });
      },
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Storage engines: B-tree vs LSM tree                                 */
/* ------------------------------------------------------------------ */

const ENGINES = ['LSM tree (Cassandra, RocksDB, ScyllaDB)', 'B-tree (PostgreSQL, MySQL)'];
interface LsmWorld {
  mem: Record<string, string>;
  wal: number;
  ssts: Record<string, string>[];
  pages: Record<string, string>;
  seqWrites: number;
  randWrites: number;
  lastRead: string;
  n: number;
}
const MEM_LIMIT = 4;
const TOMB = '⟂ deleted';

export const lsmTree = defineLab({
  id: 'lsm-tree',
  title: 'Storage engines: B-tree vs LSM tree',
  category: 'Databases',
  topics: [],
  summary: 'Why can Cassandra absorb huge write rates while Postgres is great for reads? Write keys into an LSM tree (memtable, commit log, SSTables, compaction) and into a B-tree (update pages in place), then read them back and count the disk work.',
  learn: [
    'A B-tree keeps keys sorted in pages and updates a page in place: reads take a few page reads, but each write is a random disk write.',
    'An LSM tree appends every write to a commit log and an in-memory memtable; when full, the memtable is written out as an immutable sorted file (SSTable). All disk writes are sequential.',
    'A read checks the memtable, then SSTables from newest to oldest. Bloom filters let it skip SSTables that cannot contain the key.',
    'Deletes are tombstones; compaction merges SSTables, keeps the newest value per key and drops deleted ones.',
    'LSM trees favour writes (and pay with compaction and read amplification); B-trees favour reads and in-place updates.',
  ],
  tryThis: ['Write 8 keys and read one with each engine.', 'Write more, delete a key, then compact and read again.'],
  nodes: [
    n('app', 'App', 'client', 0, 50, 'PUT / GET'),
    n('mem', 'Memtable', 'cache', 40, 15, 'sorted, in RAM'),
    n('wal', 'Commit log', 'log', 40, 85, 'append-only'),
    n('sst', 'SSTables / pages', 'disk', 90, 50, 'on disk'),
  ],
  edges: edges('app-mem', 'app-wal', 'mem-sst'),
  settings: [{ name: 'engine', label: 'Engine', type: 'select', options: ENGINES, reset: true }],
  init: (): LsmWorld => ({ mem: {}, wal: 0, ssts: [], pages: {}, seqWrites: 0, randWrites: 0, lastRead: '—', n: 0 }),
  view: (w, ctx) => {
    const lsm = (ctx.settings.engine ?? ENGINES[0]) === ENGINES[0];
    const nodes: Record<string, NodeState> = lsm ? { mem: { badge: `${Object.keys(w.mem).length}/${MEM_LIMIT} keys`, tone: 'cache' }, sst: { badge: `${w.ssts.length} SSTables`, tone: 'db' } } : { mem: { badge: 'buffer pool', tone: 'info' }, sst: { badge: `${Object.keys(w.pages).length} keys in pages`, tone: 'db' } };
    return {
      nodes,
      panels: lsm
        ? [
            kv('🧠 Memtable (RAM)', Object.entries(w.mem).sort().map(([k, v]) => ({ key: k, value: v }))),
            list('💾 SSTables on disk (newest first)', [...w.ssts].reverse().map((s, k) => ({ text: Object.entries(s).sort().map(([a, b]) => `${a}=${b}`).join('  '), meta: `SST ${w.ssts.length - k}` }))),
            stats('📊 Disk work', { 'sequential writes': w.seqWrites, 'random writes': w.randWrites, 'commit log entries': w.wal, 'last read': w.lastRead }),
          ]
        : [kv('📄 B-tree leaf pages (sorted)', Object.entries(w.pages).sort().map(([k, v]) => ({ key: k, value: v }))), stats('📊 Disk work', { 'sequential writes': w.seqWrites, 'random writes': w.randWrites, 'last read': w.lastRead })],
    };
  },
  actions: [
    {
      id: 'write',
      label: 'Write 8 keys',
      kind: 'primary',
      run: (t, w, i) => {
        const lsm = i.engine === ENGINES[0];
        const keys = Array.from({ length: 8 }, () => `user:${Math.floor(Math.random() * 20) + 1}`);
        for (const k of keys) {
          const v = `v${++w.n}`;
          w.wal++;
          w.seqWrites++;
          if (lsm) {
            w.mem[k] = v;
            if (Object.keys(w.mem).length >= MEM_LIMIT) {
              w.ssts.push({ ...w.mem });
              w.mem = {};
              w.seqWrites++;
            }
          } else {
            w.pages[k] = v;
            w.randWrites++;
          }
        }
        if (lsm) {
          t.many([['app', 'wal', '8 × append', 'event'], ['app', 'mem', '8 × put', 'cache']], { caption: 'Each write is appended to the commit log (sequential, for crash recovery) and put in the memtable. Nothing on disk is modified in place.' });
          t.send('mem', 'sst', `memtable full (${MEM_LIMIT} keys) → flush SSTable`, { tone: 'db', caption: 'When the memtable is full it is written out as a new sorted, immutable file in one sequential write. Very fast, even on spinning disks.' });
        } else {
          t.many([['app', 'wal', '8 × WAL append', 'event'], ['app', 'sst', '8 × update page in place', 'warn']], { caption: 'Each write goes to the WAL and then updates the leaf page that holds the key, wherever it is on disk: random writes (and page splits when full).' });
        }
      },
    },
    {
      id: 'read',
      label: 'Read a key',
      fields: [{ name: 'key', label: 'key (blank = a written one)', default: '' }],
      run: (t, w, i) => {
        const lsm = i.engine === ENGINES[0];
        const all = lsm ? [...Object.keys(w.mem), ...w.ssts.flatMap((s) => Object.keys(s))] : Object.keys(w.pages);
        const key = i.key || (all.length ? pick(all) : 'user:1');
        if (!lsm) {
          w.lastRead = `${key} = ${w.pages[key] ?? 'not found'} (3 page reads)`;
          t.call('app', 'sst', `root → branch → leaf for ${key}`, w.pages[key] ?? 'not found', { tone: 'db', ms: 0.3, caption: 'A B-tree read walks root → branch → leaf: about 3 page reads, usually from cache. Predictable and fast.' });
          return;
        }
        if (key in w.mem) {
          w.lastRead = `${key} = ${w.mem[key]} (memtable)`;
          t.call('app', 'mem', `get ${key}`, w.mem[key], { tone: 'cache', caption: 'Found in the memtable: the newest value, no disk read.' });
          return;
        }
        let checked = 0;
        for (let k = w.ssts.length - 1; k >= 0; k--) {
          checked++;
          if (key in w.ssts[k]) {
            w.lastRead = `${key} = ${w.ssts[k][key]} (checked ${checked} SSTable${checked > 1 ? 's' : ''})`;
            t.call('app', 'sst', `get ${key}: newest → oldest`, `${w.ssts[k][key]} in SST ${k + 1}`, { tone: 'db', caption: `Not in the memtable, so SSTables are searched newest first; it was found in the ${checked}${checked === 1 ? 'st' : checked === 2 ? 'nd' : checked === 3 ? 'rd' : 'th'} one. Bloom filters let real engines skip SSTables without the key. More SSTables means more read work until compaction merges them.` });
            return;
          }
        }
        w.lastRead = `${key} not found (checked ${checked})`;
        t.call('app', 'sst', `get ${key}`, 'not found', { tone: 'warn' });
      },
    },
    {
      id: 'delete',
      label: 'Delete a key',
      run: (t, w, i) => {
        const lsm = i.engine === ENGINES[0];
        const keys = lsm ? [...new Set([...Object.keys(w.mem), ...w.ssts.flatMap((s) => Object.keys(s))])] : Object.keys(w.pages);
        if (!keys.length) {
          t.note('Write some keys first.');
          return;
        }
        const key = pick(keys);
        w.wal++;
        w.seqWrites++;
        if (lsm) {
          w.mem[key] = TOMB;
          t.send('app', 'mem', `tombstone for ${key}`, { tone: 'warn', caption: 'An LSM tree cannot erase the key from immutable SSTables, so it writes a tombstone that hides older values until compaction removes them.' });
        } else {
          delete w.pages[key];
          w.randWrites++;
          t.send('app', 'sst', `remove ${key} from its page`, { tone: 'warn', caption: 'A B-tree deletes the entry from its page in place.' });
        }
      },
    },
    {
      id: 'compact',
      label: 'Compact SSTables',
      run: (t, w, i) => {
        if (i.engine !== ENGINES[0] || w.ssts.length < 2) {
          t.note(i.engine !== ENGINES[0] ? 'B-trees do not compact (they vacuum and split pages instead).' : 'Need at least 2 SSTables.');
          return;
        }
        const merged: Record<string, string> = {};
        for (const s of w.ssts) Object.assign(merged, s);
        const before = w.ssts.reduce((a, s) => a + Object.keys(s).length, 0);
        for (const [k, v] of Object.entries(merged)) if (v === TOMB) delete merged[k];
        const removed = before - Object.keys(merged).length;
        w.ssts = [merged];
        w.seqWrites++;
        t.work('sst', `merge ${before} entries → ${Object.keys(merged).length}`, { tone: 'ok', caption: `Compaction merge-sorts the SSTables, keeps only the newest value per key and drops tombstones: ${removed} old or deleted entries gone. Reads get faster; the cost is extra background disk work (write amplification).` });
      },
    },
  ],
});
