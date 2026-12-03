/** Back-of-the-envelope estimation: the arithmetic interviewers expect, with each step shown. */

export interface EstimateInput {
  dau: number;
  /** Items each user creates per day (posts, messages, uploads). */
  writesPerUser: number;
  /** Reads each user makes per day (feed loads, redirects, views). */
  readsPerUser: number;
  /** Bytes stored per item: row + metadata. */
  bytesPerWrite: number;
  /** Blob bytes per item (photo, video), stored in object storage. 0 if none. */
  blobBytes: number;
  /** Bytes returned per read. */
  bytesPerRead: number;
  years: number;
  replication: number;
  /** Busiest hour divided by the daily average. */
  peak: number;
  /** Share of daily read volume worth caching (often 0.2). */
  hotFraction: number;
  /** Requests per second one app server handles. */
  serverRps: number;
}

export interface EstimateLine {
  label: string;
  value: string;
  formula: string;
  meaning?: string;
  tone?: 'ok' | 'warn';
}

export const DAY = 86400;

export const fmtCount = (x: number) =>
  !Number.isFinite(x) ? '∞' : x >= 1e12 ? `${(x / 1e12).toFixed(1)}T` : x >= 1e9 ? `${(x / 1e9).toFixed(1)}B` : x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}k` : x >= 10 ? `${Math.round(x)}` : `${Math.round(x * 10) / 10}`;

export function fmtBytes(b: number): string {
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
  let k = 0;
  let v = b;
  while (v >= 1000 && k < u.length - 1) {
    v /= 1000;
    k++;
  }
  return `${v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[k]}`;
}

/** Bytes per second as MB/s and Gbps. */
export const fmtRate = (bps: number) => `${fmtBytes(bps)}/s ≈ ${((bps * 8) / 1e9).toFixed(bps * 8 >= 1e10 ? 0 : 2)} Gbps`;

export function estimate(i: EstimateInput): EstimateLine[] {
  const writesDay = i.dau * i.writesPerUser;
  const readsDay = i.dau * i.readsPerUser;
  const wAvg = writesDay / DAY;
  const rAvg = readsDay / DAY;
  const wPeak = wAvg * i.peak;
  const rPeak = rAvg * i.peak;
  const rowDay = writesDay * i.bytesPerWrite;
  const blobDay = writesDay * i.blobBytes;
  const rowTotal = rowDay * 365 * i.years * i.replication;
  const blobTotal = blobDay * 365 * i.years;
  const ingress = wPeak * (i.bytesPerWrite + i.blobBytes);
  const egress = rPeak * i.bytesPerRead;
  const cache = readsDay * i.bytesPerRead * i.hotFraction;
  const servers = Math.max(2, Math.ceil((rPeak + wPeak) / (i.serverRps * 0.7)));
  const ratio = wAvg > 0 ? rAvg / wAvg : Infinity;
  const lines: EstimateLine[] = [
    {
      label: 'Writes per second',
      value: `${fmtCount(wAvg)} avg · ${fmtCount(wPeak)} peak`,
      formula: `${fmtCount(i.dau)} users × ${i.writesPerUser} per day ÷ 86,400 s = ${fmtCount(wAvg)}/s; × ${i.peak} at peak`,
      meaning: wPeak > 5000 ? 'More than one SQL primary handles comfortably: shard by key or use a store that scales writes (DynamoDB, Cassandra), and batch where possible.' : wPeak > 500 ? 'One well-sized SQL primary can take this; plan a partition key for later growth.' : 'Small: a single database primary is plenty.',
      tone: wPeak > 5000 ? 'warn' : 'ok',
    },
    {
      label: 'Reads per second',
      value: `${fmtCount(rAvg)} avg · ${fmtCount(rPeak)} peak`,
      formula: `${fmtCount(i.dau)} × ${i.readsPerUser} ÷ 86,400 = ${fmtCount(rAvg)}/s; × ${i.peak} at peak`,
      meaning: rPeak > 50000 ? 'Far beyond one database: serve reads from a cache or CDN and precompute read models; replicas behind the cache.' : rPeak > 5000 ? 'Add a cache in front of the database and read replicas.' : 'A database with an index handles this; a cache is optional.',
      tone: rPeak > 50000 ? 'warn' : 'ok',
    },
    {
      label: 'Read : write ratio',
      value: Number.isFinite(ratio) ? `${fmtCount(ratio)} : 1` : 'reads only',
      formula: `${i.readsPerUser} reads ÷ ${i.writesPerUser} writes per user`,
      meaning: ratio >= 10 ? 'Read-heavy: optimize the read path (caching, denormalization, fan-out on write).' : ratio <= 1 ? 'Write-heavy: optimize the write path (append-only stores, batching, queues).' : 'Balanced.',
    },
    {
      label: 'Database storage',
      value: `${fmtBytes(rowDay)} per day · ${fmtBytes(rowTotal)} total`,
      formula: `${fmtCount(writesDay)} items/day × ${fmtBytes(i.bytesPerWrite)} × 365 × ${i.years} years × ${i.replication} copies`,
      meaning: rowTotal > 1e15 ? 'Petabytes: shard across many nodes, move old data to cheaper tiers (object storage), and ask whether everything must be kept.' : rowTotal > 10e12 ? 'Tens of TB or more: partition the data across nodes; keep old data in cheaper storage.' : rowTotal > 1e12 ? 'Over a TB: fine for managed databases, but plan partitioning and archiving.' : 'Fits on one database node.',
      tone: rowTotal > 10e12 ? 'warn' : 'ok',
    },
  ];
  if (i.blobBytes > 0)
    lines.push({
      label: 'Object storage (media)',
      value: `${fmtBytes(blobDay)} per day · ${fmtBytes(blobTotal)} total`,
      formula: `${fmtCount(writesDay)} × ${fmtBytes(i.blobBytes)} × 365 × ${i.years} years (S3 keeps its own copies)`,
      meaning: 'Blobs go to object storage with metadata in the database; upload directly with presigned URLs and serve through a CDN.',
    });
  lines.push(
    {
      label: 'Bandwidth in (peak)',
      value: fmtRate(ingress),
      formula: `${fmtCount(wPeak)} writes/s × ${fmtBytes(i.bytesPerWrite + i.blobBytes)}`,
    },
    {
      label: 'Bandwidth out (peak)',
      value: fmtRate(egress),
      formula: `${fmtCount(rPeak)} reads/s × ${fmtBytes(i.bytesPerRead)}`,
      meaning: egress * 8 > 1e9 ? 'More than 1 Gbps out: a CDN should serve most of it.' : undefined,
      tone: egress * 8 > 1e10 ? 'warn' : 'ok',
    },
    {
      label: 'Cache memory (upper bound)',
      value: fmtBytes(cache),
      formula: `${fmtCount(readsDay)} reads/day × ${fmtBytes(i.bytesPerRead)} × ${Math.round(i.hotFraction * 100)}% hot`,
      meaning: ` Many reads repeat the same items, so the real hot set is often much smaller: size it from the unique hot items when you know them.`,
    },
    {
      label: 'App servers at peak',
      value: `${servers}`,
      formula: `(${fmtCount(rPeak)} + ${fmtCount(wPeak)}) req/s ÷ (${fmtCount(i.serverRps)} per server × 70% target)`,
      meaning: 'Keep at least 2–3 across Availability Zones and autoscale on load.',
    },
  );
  return lines;
}

export const PRESETS: { name: string; note: string; input: EstimateInput }[] = [
  {
    name: 'URL shortener',
    note: '100M new links a month, 100 redirects per link.',
    input: { dau: 10_000_000, writesPerUser: 0.33, readsPerUser: 33, bytesPerWrite: 500, blobBytes: 0, bytesPerRead: 500, years: 5, replication: 3, peak: 3, hotFraction: 0.2, serverRps: 2000 },
  },
  {
    name: 'Twitter-like feed',
    note: '200M daily users, 2 tweets and 50 timeline loads each (20 tweets per load).',
    input: { dau: 200_000_000, writesPerUser: 2, readsPerUser: 50, bytesPerWrite: 1000, blobBytes: 0, bytesPerRead: 20_000, years: 5, replication: 3, peak: 3, hotFraction: 0.2, serverRps: 1000 },
  },
  {
    name: 'Photo sharing',
    note: '500M daily users, 1 in 10 uploads a 1 MB photo, 30 photo views each.',
    input: { dau: 500_000_000, writesPerUser: 0.1, readsPerUser: 30, bytesPerWrite: 1000, blobBytes: 1_000_000, bytesPerRead: 300_000, years: 10, replication: 3, peak: 3, hotFraction: 0.1, serverRps: 1000 },
  },
  {
    name: 'Chat app',
    note: '100M daily users, 40 messages sent and received each, 100 bytes per message.',
    input: { dau: 100_000_000, writesPerUser: 40, readsPerUser: 40, bytesPerWrite: 200, blobBytes: 0, bytesPerRead: 200, years: 2, replication: 3, peak: 2, hotFraction: 0.2, serverRps: 2000 },
  },
  {
    name: 'Video platform',
    note: '1B daily users, 1 in 1,000 uploads a 500 MB video, 5 videos watched (100 MB each).',
    input: { dau: 1_000_000_000, writesPerUser: 0.001, readsPerUser: 5, bytesPerWrite: 5000, blobBytes: 500_000_000, bytesPerRead: 100_000_000, years: 5, replication: 3, peak: 2, hotFraction: 0.05, serverRps: 1000 },
  },
];
