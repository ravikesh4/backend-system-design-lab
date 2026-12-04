import { blockOf } from './blocks';
import type { DEdge, DNode } from './sim';
import type { Template } from './templates';

/** Node shorthand (same as in templates.ts). */
const N = (id: string, type: string, x: number, y: number, label?: string, extra: Partial<DNode> = {}): DNode => {
  const b = blockOf(type);
  return { id, type, x, y, label, units: b.units, autoscale: b.autoscale, multiAz: b.multiAz === 'standby' ? true : undefined, hit: b.hit, ...extra };
};

/** Edges: "a>b" (sync), "a>>b" (async), "a>b*0.3" (calls per request). */
const E = (spec: string): DEdge[] =>
  spec
    .trim()
    .split(/\s+/)
    .map((tok, k) => {
      const m = /^([\w-]+)(>>|>)([\w-]+)(?:\*([\d.]+))?$/.exec(tok);
      if (!m) throw new Error(`bad edge ${tok}`);
      return { id: `e${k}`, from: m[1], to: m[3], share: m[4] ? Number(m[4]) : 1, async: m[2] === '>>' ? true : undefined };
    });

export const MORE_TEMPLATES: Template[] = [
  {
    id: 'rate-limiter', name: 'API rate limiter', icon: '🚦', sector: 'Web services', level: 'Intermediate',
    summary: 'Every API request passes a limiter in the gateway that checks a token bucket in Redis with one atomic script. Excess requests get 429 before they reach the service; if Redis fails, the limiter falls back to local buckets.',
    story: [
      'A rate limiter protects the API from abuse and noisy clients and enforces plan limits.',
      'The check runs before any real work: in the API gateway or as middleware in each service.',
      'Counters live in a shared Redis cluster so all gateway instances agree. A Lua script reads, refills and decrements the bucket atomically in one round trip.',
      'Rules (limit, burst, per key type) live in a config table and are cached in memory.',
    ],
    decisions: ['Token bucket: allows short bursts, steady refill.', 'Redis + Lua for atomicity across many gateway instances.', 'Fail open with a local in-memory limiter if Redis is unavailable.', 'Return 429 with Retry-After and limit headers.'],
    sources: [['Stripe: scaling your API with rate limiters', 'https://stripe.com/blog/rate-limiters']],
    traffic: { dau: 5000000, rpu: 300, peak: 2, spike: 1 },
    nodes: [
      N('users', 'users', 0, 50, 'API clients'), N('lb', 'lb', 22, 50, 'Load balancer'),
      N('gw', 'compute', 47, 50, 'Gateway + limiter', { option: 'ec2', units: 10, autoscale: true, maxUnits: 200 }),
      N('redis', 'cache', 72, 12, 'Counters (Redis)', { units: 3, hit: 1 }), N('rules', 'nosql', 72, 88, 'Rules table'),
      N('api', 'compute', 100, 50, 'API service', { option: 'ec2', units: 10, autoscale: true, maxUnits: 200 }), N('mon', 'monitor', 22, 96, 'CloudWatch'),
    ],
    edges: E('users>lb lb>gw gw>redis gw>api*0.95 gw>rules*0.001'),
    journeys: [
      { name: 'Request within the limit', steps: ['users>lb GET /v1/orders (key k_42)', 'lb>gw forward', 'gw<>redis EVALSHA token_bucket k_42 / allowed · 57 tokens left [t:cache] [ms 1]', 'gw>api forward', 'api>users 200 · X-RateLimit-Remaining: 57'] },
      { name: 'Over the limit', steps: ['users>lb 200 requests in one second', 'lb>gw forward', 'gw<>redis EVALSHA token_bucket k_42 / denied · 0 tokens [t:warn] [ms 1]', 'gw>users 429 Too Many Requests · Retry-After: 2 [t:err]', '! The API service never sees the excess requests.'] },
      { name: 'Redis is down: fail open', steps: ['users>lb GET /v1/orders', 'lb>gw forward', 'gw<>redis EVALSHA / timeout after 5 ms [t:err] [ms 5]', '@gw fall back to a local in-memory bucket [t:warn] :: Each gateway instance enforces its share of the limit until Redis is back. An alert fires.', 'gw>api forward'] },
    ],
  },
  {
    id: 'notifications', name: 'Notification system (push, email, SMS)', icon: '🔔', sector: 'Messaging', level: 'Intermediate',
    summary: 'Product services call one notification API. It checks preferences and duplicates, stores the notification and puts it on a queue per channel; workers send through APNs/FCM, SES and an SMS gateway with retries.',
    story: [
      'Teams should not each integrate with push, email and SMS providers. One service owns templates, preferences, rate limits and delivery tracking.',
      'Each channel has its own queue and workers, so a slow SMS provider never delays push notifications.',
      'Transactional messages (password resets) and bulk campaigns use different priorities.',
      'Every notification has an id; workers check it before sending so retries do not send twice.',
    ],
    decisions: ['Queue per channel and priority.', 'Preferences, caps and quiet hours checked before queuing.', 'Idempotency per (notification, channel).', 'Retries with backoff and a dead-letter queue; provider callbacks update status.'],
    sources: [['Amazon SNS mobile push notifications', 'https://docs.aws.amazon.com/sns/latest/dg/sns-mobile-application-as-subscriber.html']],
    traffic: { dau: 50000000, rpu: 4, peak: 5, spike: 1 },
    nodes: [
      N('svcs', 'users', 0, 50, 'Product services'), N('api', 'apigw', 20, 50, 'Notification API', { units: 2 }),
      N('svc', 'compute', 40, 50, 'Notification service', { units: 4, autoscale: true, maxUnits: 200 }),
      N('prefs', 'cache', 40, 8, 'Prefs + dedupe (Redis)', { hit: 0.95 }), N('log', 'nosql', 40, 92, 'Notification log'),
      N('qpush', 'queue', 60, 22, 'Push queue'), N('qmail', 'queue', 60, 50, 'Email queue'), N('qsms', 'queue', 60, 78, 'SMS queue'),
      N('wpush', 'worker', 80, 22, 'Push workers', { option: 'lambda-w', units: 3 }), N('wmail', 'worker', 80, 50, 'Email workers', { option: 'lambda-w' }), N('wsms', 'worker', 80, 78, 'SMS workers', { option: 'lambda-w' }),
      N('apns', 'notify', 100, 22, 'APNs / FCM', { units: 2 }), N('ses', 'notify', 100, 50, 'Amazon SES', { option: 'ses' }), N('sms', 'external', 100, 78, 'SMS gateway', { option: 'partner-api', units: 10 }),
      N('mon', 'monitor', 0, 96, 'CloudWatch'),
    ],
    edges: E('svcs>api api>svc svc>prefs svc>log svc>qpush*0.7 svc>qmail*0.25 svc>qsms*0.05 qpush>>wpush qmail>>wmail qsms>>wsms wpush>apns wmail>ses wsms>sms'),
    journeys: [
      { name: 'Password reset email', steps: ['svcs>api POST /v1/notifications {user 42, type password_reset, idempotency_key r-991}', 'api>svc validated', 'svc<>prefs prefs for user 42 + seen r-991? / email on · new [t:cache] [ms 1]', 'svc>log status = queued [t:db]', 'svc>qmail priority = transactional [t:event]', 'svc>svcs 202 Accepted :: The caller is done; sending happens in the background.', 'qmail>wmail message [t:event]', 'wmail<>ses SendEmail (template reset_password, locale hi-IN) / MessageId [ms 100]', 'wmail>log status = sent [t:db]'] },
      { name: 'Campaign to many users', steps: ['svcs>api POST campaign "Diwali sale" to segment 10M users', '@svc expand segment in batches of 1,000, apply caps and quiet hours [ms 2000]', 'svc>qpush 7M push messages (bulk priority) [t:event]', 'svc>qsms 500k SMS for users without the app [t:event]', 'qpush>wpush workers scale out on queue depth [t:event]', 'wpush<>apns send / 410 Unregistered for 3% of tokens [t:warn] :: Invalid device tokens are deleted so they are not retried.', 'qsms>wsms messages [t:event]', 'wsms<>sms send at the gateway\'s rate limit / accepted [ms 250]'] },
    ],
  },
  {
    id: 'crawler', name: 'Web crawler', icon: '🕷️', sector: 'Search', level: 'Advanced',
    summary: 'A URL frontier feeds fetchers that respect each site\'s rate limits and robots.txt. Pages go to S3; parsers extract links, skip ones already seen with a Bloom filter, and send text to the indexer.',
    story: [
      'The frontier holds URLs to fetch, ordered by priority and split into one queue per host so no site is hit too often.',
      'Fetchers download pages with timeouts and size limits, honouring robots.txt and crawl delays.',
      'Parsers extract links; a Bloom filter in front of the URL store skips the vast majority that were already seen.',
      'Raw pages are kept in object storage so the indexer can be rerun without recrawling.',
    ],
    decisions: ['Per-host queues for politeness.', 'Bloom filter + URL store for deduplication at billions of URLs.', 'Raw pages in S3, parsed text to a stream for indexing.', 'Depth limits and URL normalization against crawler traps.'],
    sources: [['Google Search Central: how crawling works', 'https://developers.google.com/search/docs/fundamentals/how-search-works']],
    traffic: { dau: 1, rpu: 34560000, peak: 1.5, spike: 1 },
    nodes: [
      N('seeds', 'users', 0, 30, 'Seeds + recrawl scheduler'), N('frontier', 'queue', 20, 30, 'URL frontier (per host)'),
      N('fetch', 'worker', 42, 30, 'Fetchers', { units: 10, autoscale: true, maxUnits: 60 }), N('sites', 'external', 66, 5, 'Websites', { option: 'partner-api', units: 100 }),
      N('raw', 'storage', 66, 55, 'Raw pages (S3)'), N('parseq', 'queue', 42, 80, 'Parse queue'),
      N('parse', 'worker', 66, 95, 'Parsers', { units: 5, autoscale: true, maxUnits: 60 }), N('seen', 'cache', 88, 75, 'Seen URLs (Bloom + Redis)', { hit: 0.9 }),
      N('urls', 'nosql', 100, 45, 'URL store'), N('docs', 'stream', 100, 100, 'Text to indexer'), N('mon', 'monitor', 0, 90, 'CloudWatch'),
    ],
    edges: E('seeds>frontier frontier>>fetch fetch>sites fetch>raw fetch>parseq parseq>>parse parse>seen*20 seen>urls parse>docs'),
    journeys: [
      { name: 'Crawl one page', steps: ['seeds>frontier https://example.com/ (priority high)', 'frontier>fetch next URL for host example.com (at most 1 request/s) [t:event]', 'fetch<>sites GET /robots.txt / Allow: / · Crawl-delay: 1 [ms 80]', 'fetch<>sites GET / / 200 · 180 KB HTML [ms 300]', 'fetch>raw store raw page [+Pages: example.com/]', 'fetch>parseq page ready [t:event]', 'parseq>parse parse [t:event]', '@parse 42 links found · normalize URLs (strip tracking params)', 'parse<>seen Bloom filter check × 42 / 38 seen · 4 new [t:cache] [ms 1]', 'parse>urls add 4 new URLs, scheduled by host [t:db]', 'parse>docs extracted text for the indexer [t:event]'] },
    ],
  },
  {
    id: 'typeahead', name: 'Search autocomplete', icon: '⌨️', sector: 'Search', level: 'Intermediate',
    summary: 'Every keystroke asks for the top 10 completions of a prefix. Popular prefixes are answered by the CDN; the rest from precomputed prefix → top-10 lists in memory. Search logs are counted by a stream job and an hourly builder refreshes the lists.',
    story: [
      'The read path must answer in tens of milliseconds, so nothing is computed per request: top-k lists per prefix are built ahead of time.',
      'Clients debounce keystrokes and cache results; the CDN caches the most common prefixes for a few minutes.',
      'Completed searches flow into a stream; a job counts queries with time decay so new trends rise.',
      'An hourly job rebuilds prefix lists and swaps them in atomically.',
    ],
    decisions: ['Precomputed top-k per prefix.', 'CDN + browser caching for hot prefixes.', 'Stream aggregation for counts, hourly rebuild.', 'Blocklist applied during the build.'],
    sources: [['Elasticsearch: completion suggester', 'https://www.elastic.co/guide/en/elasticsearch/reference/current/search-suggesters.html']],
    traffic: { dau: 50000000, rpu: 60, peak: 3, spike: 1 },
    nodes: [
      N('users', 'users', 0, 35, 'Search boxes'), N('cdn', 'cdn', 20, 35, 'CDN (hot prefixes)', { hit: 0.6 }), N('lb', 'lb', 40, 35, 'Load balancer'),
      N('svc', 'compute', 60, 35, 'Suggestion service', { option: 'ec2', units: 20, autoscale: true, maxUnits: 300 }),
      N('cache', 'cache', 82, 10, 'Prefix → top 10 (Redis)', { units: 3, hit: 0.98 }), N('db', 'nosql', 100, 35, 'Prefix table'),
      N('log', 'stream', 60, 75, 'Search log'), N('agg', 'worker', 82, 75, 'Count job (Flink)', { option: 'lambda-w' }), N('wh', 'warehouse', 100, 100, 'Query counts', { option: 'athena' }),
      N('sched', 'users', 0, 90, 'Hourly rebuild', { units: 0.0000001 }), N('build', 'worker', 30, 95, 'Prefix builder', { option: 'batch-w' }),
    ],
    edges: E('users>cdn cdn>lb lb>svc svc>cache cache>db svc>log*0.1 log>>agg agg>wh sched>build build>db*1000'),
    journeys: [
      { name: 'Type "sys"', steps: ['@users debounce 100 ms after the last keystroke', 'users>cdn GET /suggest?q=sys', '@cdn edge cache MISS (less common prefix) [t:warn]', 'cdn>lb forward', 'lb>svc route', 'svc<>cache GET prefix:sys / ["system design", "system of a down", …] [t:cache] [ms 1]', 'svc>users top 10 suggestions :: About 20 ms on the server; the CDN caches the answer for a few minutes.', 'users>svc search "system design interview" (user pressed enter)', 'svc>log query logged [t:event]', 'log>agg count with time decay [t:event]'] },
      { name: 'Hourly rebuild', steps: ['sched>build start rebuild', '@build read counts, compute top 10 for every prefix up to 20 chars, drop blocked terms [ms 600000]', 'build>db write new version v2026-12-03-10 [t:db]', '! Suggestion servers switch to the new version atomically; caches expire within minutes.'] },
    ],
  },
  {
    id: 'youtube', name: 'Video platform (YouTube)', icon: '▶️', sector: 'Streaming', level: 'Advanced',
    summary: 'Creators upload originals to S3; a workflow splits and transcodes them in parallel into HLS segments at several bitrates. Viewers stream segments from the CDN; the API serves metadata, and view events are counted from a stream.',
    story: [
      'Uploads go straight to object storage with resumable multipart uploads, never through API servers.',
      'An upload event starts a workflow that splits the video into chunks and transcodes them in parallel on Spot instances, producing segments and manifests for adaptive bitrate.',
      'Viewers fetch a manifest from the API and then segments from the CDN; almost all bytes come from the edge.',
      'View events stream into an aggregator that updates counts in batches.',
    ],
    decisions: ['Direct multipart upload to S3.', 'Chunked parallel transcoding in a workflow.', 'CDN for segments; API only for metadata.', 'Stream-aggregated view counts.'],
    sources: [['HTTP Live Streaming (RFC 8216)', 'https://datatracker.ietf.org/doc/html/rfc8216']],
    traffic: { dau: 200000000, rpu: 400, peak: 2, spike: 1 },
    nodes: [
      N('viewers', 'users', 0, 30, 'Viewers'), N('cdn', 'cdn', 22, 10, 'CDN (segments)', { hit: 0.97 }), N('seg', 'storage', 50, 10, 'Segments (S3)', { units: 4 }),
      N('api', 'apigw', 22, 50, 'Video API', { units: 3 }), N('svc', 'compute', 45, 50, 'Video service', { option: 'ec2', units: 20, autoscale: true, maxUnits: 300 }),
      N('mc', 'cache', 68, 38, 'Metadata cache', { units: 3, hit: 0.95 }), N('meta', 'nosql', 90, 38, 'Video metadata'),
      N('events', 'stream', 68, 62, 'View events', { units: 20, autoscale: true, maxUnits: 100 }), N('counts', 'worker', 90, 62, 'View counter', { option: 'lambda-w', units: 5 }),
      N('creators', 'users', 0, 85, 'Creators', { units: 0.000005 }), N('up', 'storage', 22, 90, 'Uploads (S3)'),
      N('wf', 'workflow', 45, 90, 'Transcode workflow', { option: 'sfn-standard' }), N('tx', 'worker', 70, 92, 'Transcoders (Spot)', { option: 'batch-w', units: 20, autoscale: true, maxUnits: 100 }),
    ],
    edges: E('viewers>cdn*0.99 viewers>api*0.01 cdn>seg api>svc svc>mc mc>meta svc>events events>>counts counts>meta*0.01 creators>up up>wf wf>tx*50 tx>seg*20'),
    journeys: [
      { name: 'Upload and transcode', steps: ['creators>up multipart upload, 4.2 GB in 100 MB parts [ms 120000] :: Parts upload in parallel and are retried individually, so a dropped connection loses one part, not the file.', 'up>wf upload complete → start workflow [t:event]', '@wf split into 2-minute chunks', 'wf>tx 60 chunks × 6 renditions (240p…4K) [t:event] [ms 600000]', 'tx>seg HLS segments + manifests [+Renditions: 240p · 480p · 720p · 1080p · 1440p · 4K]', 'wf>svc video status = ready'] },
      { name: 'Watch a video', steps: ['viewers>api GET /v1/videos/abc', 'api>svc forward', 'svc<>mc metadata + manifest URL / HIT [t:cache] [ms 1]', 'svc>viewers manifest URL', 'viewers>cdn GET master.m3u8, then 1080p segment 1 [t:cache]', 'cdn>viewers segments from the edge :: The player measures throughput and picks the bitrate for each next segment.', 'svc>events ViewStarted [t:event]'] },
    ],
  },
  {
    id: 'dropbox', name: 'File sync (Dropbox, Google Drive)', icon: '📁', sector: 'Productivity', level: 'Advanced',
    summary: 'Clients split files into content-hashed blocks and upload only the blocks the server does not have, straight to S3. A metadata service records file versions in a sharded database and a change journal; other devices learn about changes over long polling and download the new blocks.',
    story: [
      'Files are chunked into blocks of a few MB and hashed. Uploading a file is "here is the list of block hashes"; the server replies with the ones it is missing.',
      'Blocks go directly to object storage with presigned URLs; app servers only handle metadata.',
      'Each change is appended to a journal per namespace (user or shared folder). Devices keep a cursor into it.',
      'A notification service holds long-poll connections and simply says "something changed"; devices then pull changes since their cursor.',
    ],
    decisions: ['Content-addressed blocks: dedupe and resumable uploads.', 'Metadata in a sharded SQL database with a cache in front.', 'Change journal + cursor per device.', 'Conflicts saved as "conflicted copy".'],
    sources: [['Dropbox: streaming file synchronization', 'https://dropbox.tech/infrastructure/streaming-file-synchronization']],
    traffic: { dau: 50000000, rpu: 50, peak: 2, spike: 1 },
    nodes: [
      N('users', 'users', 0, 50, 'Desktop + mobile apps'), N('api', 'apigw', 22, 30, 'API gateway', { units: 6 }),
      N('svc', 'compute', 45, 30, 'Metadata service', { option: 'ec2', units: 20, autoscale: true, maxUnits: 300 }),
      N('cache', 'cache', 70, 8, 'Metadata cache', { units: 3, hit: 0.9 }), N('db', 'sqldb', 95, 8, 'Metadata DB (sharded)', { option: 'aurora', units: 6 }),
      N('blocks', 'nosql', 70, 52, 'Block index (hash → S3 key)'), N('journal', 'nosql', 95, 52, 'Change journal'),
      N('notify', 'ws', 22, 75, 'Notification service', { units: 3 }), N('s3', 'storage', 45, 95, 'Blocks (S3)', { units: 2 }), N('mon', 'monitor', 0, 95, 'CloudWatch'),
    ],
    edges: E('users>api*0.6 users>notify*0.35 users>s3*0.05 api>svc svc>cache*2 cache>db svc>blocks*0.5 svc>journal*0.3 notify>journal'),
    journeys: [
      { name: 'Upload a changed file', steps: ['@users file changed: 2 GB video, re-chunk and hash :: Content-defined chunking means a small edit changes only 1 or 2 blocks.', 'users>api POST /upload-session {path, 512 block hashes}', 'api>svc forward', 'svc<>blocks which of 512 hashes exist? / 510 exist · 2 missing [t:db] [ms 5]', 'svc>users presigned URLs for 2 blocks', 'users>s3 PUT 2 blocks (8 MB instead of 2 GB) [t:ok]', 'users>api POST /commit {path, base version 7, 512 hashes}', 'api>svc commit', 'svc<>db INSERT version 8 (if latest = 7) / OK [t:db]', 'svc>journal append change #9921 for namespace 42 [t:db]'] },
      { name: 'Another device syncs', steps: ['users>notify long poll: any change after cursor #9920?', 'notify<>journal newer than #9920? / yes [t:db]', 'notify>users something changed', 'users>api GET /changes?cursor=#9920', 'api>svc forward', 'svc>users file v8: 512 block hashes', '@users 2 blocks missing locally', 'users>s3 GET 2 blocks [t:cache]', '! The laptop now has version 8. If it had edited version 7 offline, the commit would fail and the client would keep a "conflicted copy".'] },
    ],
  },
  {
    id: 'gdocs', name: 'Collaborative editor (Google Docs)', icon: '📝', sector: 'Productivity', level: 'Advanced',
    summary: 'All editors of a document connect over WebSockets to the one collaboration server that owns it. The server orders operations, transforms concurrent ones, appends them to an operation log and broadcasts them; snapshots keep loading fast.',
    story: [
      'Typing is applied locally right away; the client sends small operations with the version they were based on.',
      'Consistent hashing on the document id routes every editor of a document to the same collaboration server, which keeps the session in memory.',
      'That server is the single sequencer for the document: it transforms late operations and assigns version numbers.',
      'Operations are appended to a durable log; a background job writes snapshots so opening a document does not replay years of edits.',
    ],
    decisions: ['WebSocket per editor, one owner server per document.', 'Operational transformation on the server.', 'Op log + periodic snapshots.', 'Presence (cursors) through the same session, not persisted.'],
    sources: [['Google Drive blog: conflict resolution in the new Google Docs', 'https://drive.googleblog.com/2010/09/whats-different-about-new-google-docs_22.html']],
    traffic: { dau: 10000000, rpu: 200, peak: 2, spike: 1 },
    nodes: [
      N('users', 'users', 0, 40, 'Editors'), N('ws', 'ws', 22, 25, 'WebSocket gateway', { units: 6 }),
      N('collab', 'compute', 47, 25, 'Collaboration servers', { option: 'ec2', units: 20, autoscale: true, maxUnits: 300 }),
      N('route', 'cache', 47, 0, 'Doc → server routing', { units: 2, hit: 1 }), N('oplog', 'nosql', 75, 25, 'Operation log', { units: 2 }),
      N('snapq', 'queue', 75, 60, 'Snapshot jobs'), N('snap', 'worker', 100, 60, 'Snapshotter', { option: 'lambda-w' }), N('s3', 'storage', 100, 25, 'Snapshots (S3)'),
      N('api', 'apigw', 22, 85, 'Docs API'), N('docs', 'compute', 47, 85, 'Docs service', { units: 4, autoscale: true, maxUnits: 60 }), N('db', 'sqldb', 75, 95, 'Docs + permissions', { option: 'aurora', units: 2 }),
    ],
    edges: E('users>ws*0.95 users>api*0.05 ws>collab ws>route*0.01 collab>oplog collab>snapq*0.001 snapq>>snap snap>s3 api>docs docs>db docs>s3*0.2'),
    journeys: [
      { name: 'Two people type at once', steps: ['@users Alice types "big " at position 6; Bob types "!" at position 11, both on v41', 'users>ws Alice: insert("big ", 6) base v41', 'ws>collab route to the document\'s owner server', '@collab apply → v42', 'collab>oplog append v42 [t:db]', 'users>ws Bob: insert("!", 11) base v41', 'ws>collab forward', '@collab transform against v42 → insert("!", 15) · apply → v43 [t:ok] :: Bob\'s position shifts by the 4 characters Alice inserted before it.', 'collab>oplog append v43 [t:db]', 'collab>ws broadcast v42 + v43 to both editors', 'ws>users both now see "Hello big world!" [t:ok]'] },
      { name: 'Open a document', steps: ['users>api GET /v1/docs/42', 'api>docs check permission', 'docs<>db can ana view doc 42? / editor [t:db]', 'docs<>s3 latest snapshot (v40) / 120 KB [ms 30]', 'docs>users snapshot v40 + session token', 'users>ws join doc 42 from v40', 'ws>collab forward', 'collab<>oplog ops after v40 / 3 ops [t:db]', 'collab>users v41..v43 + cursors of other editors'] },
    ],
  },
  {
    id: 'yelp', name: 'Nearby search (Yelp, Google Places)', icon: '📍', sector: 'Mobility & delivery', level: 'Intermediate',
    summary: 'Businesses live in PostgreSQL; a geo-enabled search index answers "pizza within 2 km, open now" by looking at nearby cells and filtering. Owners\' edits flow to the index through change data capture.',
    story: [
      'Search is read-heavy and changes slowly, so a dedicated index (geo + text + filters) serves queries while the database stays the source of truth.',
      'The index finds businesses in the cells around the user, checks exact distance, filters by category and hours, and ranks by distance and rating.',
      'Popular areas and queries are cached for a short time.',
      'When an owner edits a listing, the change is captured from the database log and the indexer updates the search index within seconds.',
    ],
    decisions: ['Search index (OpenSearch geo_distance or geohash cells) separate from the database.', 'CDC from the database to keep the index fresh.', 'Short-lived cache for hot areas.', 'Photos via CDN.'],
    sources: [['Redis: GEOSEARCH', 'https://redis.io/docs/latest/commands/geosearch/']],
    traffic: { dau: 20000000, rpu: 15, peak: 3, spike: 1 },
    nodes: [
      N('users', 'users', 0, 40, 'App users'), N('cdn', 'cdn', 20, 10, 'CDN (photos)', { hit: 0.95 }), N('photos', 'storage', 45, 0, 'Photos (S3)'),
      N('lb', 'lb', 20, 50, 'Load balancer'), N('svc', 'compute', 42, 50, 'Search service', { units: 4, autoscale: true, maxUnits: 100 }),
      N('cache', 'cache', 64, 30, 'Hot area cache', { hit: 0.5 }), N('geo', 'search', 88, 30, 'Geo search index', { units: 6 }),
      N('biz', 'sqldb', 88, 70, 'Businesses (PostgreSQL)', { units: 2 }), N('owners', 'users', 0, 92, 'Business owners', { units: 0.001 }),
      N('listing', 'compute', 30, 92, 'Listing service'), N('cdc', 'stream', 55, 92, 'Change stream (CDC)'), N('indexer', 'worker', 78, 92, 'Indexer', { option: 'lambda-w' }),
    ],
    edges: E('users>cdn*0.4 users>lb*0.6 cdn>photos lb>svc svc>cache cache>geo svc>biz*0.2 owners>listing listing>biz listing>cdc cdc>>indexer indexer>geo'),
    journeys: [
      { name: 'Search pizza nearby', steps: ['users>lb GET /search?lat=12.97&lng=77.59&radius=2km&q=pizza&open_now=1', 'lb>svc forward', 'svc<>cache area cell tdr1w + "pizza" / MISS [t:warn] [ms 1]', 'cache<>geo geo_distance 2 km + category pizza + open now / 37 hits [t:db] [ms 20] :: The index only looks at documents in the cells around the point, then checks exact distance.', '@svc rank by distance and rating, take top 20', 'svc>users 20 results', 'users>cdn photos [t:cache]'] },
      { name: 'Owner updates opening hours', steps: ['owners>listing PATCH /businesses/88 hours', 'listing<>biz UPDATE businesses SET hours = … / OK [t:db]', 'listing>cdc change captured from the database log [t:event]', 'cdc>indexer change [t:event]', 'indexer>geo update document 88 [t:db] :: Searches see the new hours within seconds.'] },
    ],
  },
  {
    id: 'metrics', name: 'Metrics monitoring and alerting', icon: '📈', sector: 'Observability', level: 'Advanced',
    summary: 'Agents on every host push batches of metric samples to collectors, which write to Kafka. Consumers store them in a compressed time-series database. Dashboards query through a cache; an alert evaluator checks rules every minute and pages on-call.',
    story: [
      '10,000 hosts × 100 series every 10 s is 100,000 samples per second, arriving as about 1,000 batched requests per second.',
      'Kafka decouples ingestion from storage, so a slow database does not make agents drop data.',
      'The time-series database compresses samples (a byte or two each), keeps raw data for weeks and downsampled rollups for longer.',
      'Alerting runs separately from dashboards so it keeps working when queries are heavy.',
    ],
    decisions: ['Batched push from agents.', 'Kafka buffer between collectors and storage.', 'Managed Prometheus-compatible TSDB.', 'Separate alert evaluator; alert on missing data too.'],
    sources: [['Amazon Managed Service for Prometheus pricing (per sample)', 'https://aws.amazon.com/prometheus/pricing/'], ['Facebook Gorilla: a fast in-memory TSDB (VLDB 2015)', 'https://www.vldb.org/pvldb/vol8/p1816-teller.pdf']],
    traffic: { dau: 10000, rpu: 8640, peak: 1.2, spike: 1 },
    nodes: [
      N('agents', 'users', 0, 30, 'Host agents (batches)'), N('lb', 'lb', 20, 30, 'Ingest load balancer'),
      N('coll', 'compute', 40, 30, 'Collectors', { units: 3, autoscale: true, maxUnits: 50 }), N('kafka', 'stream', 60, 30, 'Metrics stream', { option: 'msk', units: 2 }),
      N('ingest', 'worker', 80, 30, 'Ingest consumers', { option: 'lambda-w' }), N('tsdb', 'tsdb', 100, 50, 'Time-series DB', { units: 2 }),
      N('eng', 'users', 0, 75, 'Engineers (dashboards)', { units: 0.05 }), N('qapi', 'apigw', 20, 75, 'Query API'),
      N('qsvc', 'compute', 40, 75, 'Query service'), N('qcache', 'cache', 62, 75, 'Query cache', { hit: 0.7 }),
      N('alert', 'users', 0, 100, 'Rule scheduler (1/min)', { units: 0.02 }), N('eval', 'worker', 40, 100, 'Alert evaluator', { option: 'lambda-w' }), N('pager', 'notify', 80, 100, 'Pager / Slack'),
    ],
    edges: E('agents>lb lb>coll coll>kafka kafka>>ingest ingest>tsdb*100 eng>qapi qapi>qsvc qsvc>qcache qcache>tsdb*5 alert>eval eval>tsdb*10 eval>pager*0.01'),
    journeys: [
      { name: 'A host reports CPU', steps: ['agents>lb POST /v1/metrics (100 samples: cpu, mem, disk…)', 'lb>coll forward', 'coll>kafka append, partition = series hash [t:event]', 'coll>agents 202 :: The agent is done; storage happens asynchronously.', 'kafka>ingest batch of samples [t:event]', 'ingest>tsdb write (delta-of-delta timestamps, XOR values ≈ 1–2 bytes each) [t:db]'] },
      { name: 'An alert fires', steps: ['alert>eval evaluate "p99 latency > 500 ms for 5 min"', 'eval<>tsdb histogram_quantile(0.99, …) over 5 min / 742 ms [t:db] [ms 40]', '@eval condition true for 5 consecutive minutes → firing [t:err]', 'eval>pager page on-call for checkout-api (grouped, deduplicated) [t:err]'] },
    ],
  },
  {
    id: 'adclick', name: 'Ad click aggregation', icon: '🖱️', sector: 'Analytics', level: 'Advanced',
    summary: 'The click service redirects immediately and writes a click event with a unique id to a stream. A stream job dedupes and counts per ad per minute by event time for dashboards; raw clicks land in S3 and a nightly batch recount produces billing numbers.',
    story: [
      'Users must be redirected fast, so counting is never on the request path.',
      'The stream job uses event-time windows with a watermark, so late mobile clicks land in the right minute, and drops duplicates by click id.',
      'Advertisers see per-minute aggregates within about a minute.',
      'Billing uses a nightly batch recount from raw events, which also catches anything the stream got wrong.',
    ],
    decisions: ['Redirect first, count asynchronously.', 'Dedupe by click id; event-time windows.', 'Fresh numbers from the stream, billed numbers from batch.', 'Salted keys for very hot ads.'],
    sources: [['Apache Flink: timely stream processing (event time and watermarks)', 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/'], ['Hello Interview: ad click aggregator', 'https://www.hellointerview.com/learn/system-design/problem-breakdowns/ad-click-aggregator']],
    traffic: { dau: 100000000, rpu: 5, peak: 3, spike: 1 },
    nodes: [
      N('viewers', 'users', 0, 35, 'People clicking ads'), N('lb', 'lb', 20, 35, 'Load balancer'),
      N('redirect', 'compute', 40, 35, 'Click service (302)', { option: 'ec2', units: 10, autoscale: true, maxUnits: 100 }),
      N('clicks', 'stream', 60, 35, 'Click stream', { units: 8, autoscale: true, maxUnits: 60 }), N('job', 'worker', 80, 15, 'Stream job (dedupe + count)', { option: 'lambda-w', units: 5 }),
      N('agg', 'nosql', 100, 35, 'Per-minute aggregates'), N('raw', 'storage', 80, 60, 'Raw clicks (S3)'),
      N('adv', 'users', 0, 80, 'Advertiser dashboards', { units: 0.01 }), N('qapi', 'apigw', 40, 80, 'Reporting API'),
      N('nightly', 'users', 0, 100, 'Nightly batch trigger', { units: 0.0000001 }), N('recount', 'worker', 60, 100, 'Batch recount (Spark)', { option: 'batch-w' }), N('wh', 'warehouse', 100, 100, 'Billing warehouse'),
    ],
    edges: E('viewers>lb lb>redirect redirect>clicks clicks>>job clicks>>raw job>agg*0.01 adv>qapi qapi>agg nightly>recount recount>raw*1000 recount>wh'),
    journeys: [
      { name: 'Click → redirect → counted', steps: ['viewers>lb GET /c?ad=77&click_id=9f2… ', 'lb>redirect forward', 'redirect>clicks ClickEvent {click_id 9f2, ad 77, event_time 10:01:13} [t:event]', 'redirect>viewers 302 Location: advertiser.com :: The user is redirected in a few ms; counting happens later.', 'clicks>job events, partitioned by ad id [t:event]', '@job seen 9f2? no · window 10:01 for ad 77: +1 [t:ok]', 'job>agg watermark passed 10:02 → write ad 77 @ 10:01 = 4,182 [t:db]', 'clicks>raw archive raw events [t:event]'] },
      { name: 'Duplicate after a retry', steps: ['viewers>lb the same click is sent twice (app retried)', 'lb>redirect forward', 'redirect>clicks ClickEvent click_id 9f2 (again) [t:event]', '@job seen 9f2? YES → drop [t:warn] :: Without this dedupe the advertiser would be billed twice.', 'nightly>recount 02:00 recount yesterday from raw events', 'recount<>raw scan 432M clicks, dedupe by click id / done [ms 1800000]', 'recount>wh billing totals per ad and day [t:db]'] },
    ],
  },
  {
    id: 'scheduler', name: 'Distributed job scheduler', icon: '⏰', sector: 'Web services', level: 'Intermediate',
    summary: 'Teams create jobs through an API; jobs are stored with their next run time. Scheduler instances own partitions of the job table through leases, dispatch due jobs to a queue with a unique execution record, and workers run them with retries.',
    story: [
      'Jobs are indexed by next_run_at so schedulers can find due work cheaply every second.',
      'Each scheduler holds a lease on some partitions; if it dies, the lease expires and another instance takes over.',
      'Dispatching writes an execution record keyed by (job, scheduled time) with a condition, so a job is never dispatched twice for the same time.',
      'Workers pull from the queue and call the job target, retrying with backoff; long jobs send heartbeats.',
    ],
    decisions: ['Partitioned job table + leases.', 'Unique (job_id, scheduled_for) execution record.', 'Queue between scheduling and execution.', 'Idempotent job handlers; at-least-once execution.'],
    sources: [['Amazon EventBridge Scheduler', 'https://docs.aws.amazon.com/scheduler/latest/UserGuide/what-is-scheduler.html']],
    traffic: { dau: 1, rpu: 86400000, peak: 10, spike: 1 },
    nodes: [
      N('due', 'users', 0, 35, 'Due jobs (every second)'), N('sched', 'compute', 25, 35, 'Schedulers (leased partitions)', { units: 4, autoscale: true, maxUnits: 150 }),
      N('leases', 'cache', 25, 5, 'Leases', { hit: 1 }), N('jobs', 'sqldb', 50, 5, 'Jobs (next_run_at)', { option: 'aurora', units: 2 }),
      N('execs', 'nosql', 50, 65, 'Executions (unique)'), N('q', 'queue', 50, 35, 'Run queue'),
      N('w', 'worker', 75, 35, 'Workers', { option: 'lambda-w', units: 3 }), N('targets', 'external', 100, 35, 'Job targets', { option: 'partner-api', units: 150 }),
      N('teams', 'users', 0, 90, 'Teams creating jobs', { units: 0.01 }), N('api', 'apigw', 25, 90, 'Jobs API'), N('japi', 'compute', 50, 95, 'Jobs service'),
    ],
    edges: E('due>sched sched>leases*0.001 sched>jobs*0.01 sched>execs sched>q q>>w w>targets teams>api api>japi japi>jobs'),
    journeys: [
      { name: 'Run a job at 09:00', steps: ['due>sched tick 09:00:00', 'sched<>jobs SELECT due jobs in my partitions (next_run_at ≤ now) / 1,240 jobs [t:db] [ms 20]', 'sched<>execs PutItem (job 77, 09:00) if not exists / OK [t:db] :: The condition guarantees one dispatch per job and time, even if two schedulers race.', 'sched>q dispatch execution 77@09:00 [t:event]', 'sched>jobs next_run_at = tomorrow 09:00 [t:db]', 'q>w message [t:event]', 'w<>targets POST /jobs/77/run / 200 [ms 250]', 'w>execs status = succeeded [t:db]'] },
      { name: 'A scheduler instance dies', steps: ['@sched instance 3 crashes while owning partitions 8–11 [t:err]', '! Its lease is not renewed and expires after 15 s.', 'sched<>leases claim partitions 8–11 (lease version 42) / granted [t:cache]', 'sched<>jobs due jobs in partitions 8–11 / 96 jobs [t:db]', 'sched<>execs PutItem if not exists / 90 OK · 6 already exist [t:db] :: Six jobs were dispatched just before the crash; the unique record stops them running twice.'] },
    ],
  },
  {
    id: 'llm-chat', name: 'AI chat assistant (ChatGPT-style)', icon: '🤖', sector: 'AI', level: 'Advanced',
    summary: 'The API gateway enforces token-based limits; an orchestrator loads conversation history, retrieves relevant document chunks from a vector index, calls the model with streaming, runs tools when the model asks, and stores the messages. Uploads are chunked and embedded asynchronously.',
    story: [
      'Model calls are slow (seconds) and expensive, so the design is about streaming, limits and keeping prompts small.',
      'History comes from a cache of recent turns plus a running summary; retrieval adds only the most relevant chunks of the user\'s documents, filtered by user.',
      'The model may ask for a tool; the orchestrator validates the arguments, calls the tool with the user\'s permissions and continues the generation.',
      'Uploaded documents go to S3 and through a queue to workers that chunk, embed and index them.',
    ],
    decisions: ['SSE streaming for time to first token.', 'Token-based rate limits per user and plan.', 'Tenant-filtered vector search.', 'Moderation on input and output; tools with least privilege.'],
    sources: [['Amazon Bedrock user guide', 'https://docs.aws.amazon.com/bedrock/latest/userguide/what-is-bedrock.html']],
    traffic: { dau: 2000000, rpu: 20, peak: 3, spike: 1 },
    nodes: [
      N('users', 'users', 0, 35, 'Chat apps'), N('api', 'apigw', 20, 35, 'API (token limits)'),
      N('orch', 'compute', 40, 35, 'Chat orchestrator', { units: 4, autoscale: true, maxUnits: 60 }),
      N('hist', 'cache', 60, 5, 'Recent turns (Redis)', { hit: 0.8 }), N('msgs', 'nosql', 80, 5, 'Messages'),
      N('mod', 'ml', 60, 35, 'Moderation', { option: 'fraud-model', units: 4 }), N('llm', 'ml', 80, 35, 'LLM (Bedrock)', { units: 10 }),
      N('vec', 'vector', 60, 65, 'Document embeddings', { units: 3 }), N('tools', 'external', 100, 35, 'Tools (search, calendar)', { option: 'partner-api', units: 5 }),
      N('uploads', 'users', 0, 90, 'Document uploads', { units: 0.01 }), N('s3', 'storage', 20, 90, 'Files (S3)'), N('iq', 'queue', 40, 90, 'Ingest queue'),
      N('embed', 'worker', 62, 95, 'Chunk + embed workers', { option: 'lambda-w' }), N('emb', 'ml', 82, 90, 'Embedding model', { units: 2 }),
    ],
    edges: E('users>api api>orch orch>hist hist>msgs orch>mod orch>vec*0.3 orch>llm orch>tools*0.2 uploads>s3 s3>iq iq>>embed embed>emb*20 embed>vec*20'),
    journeys: [
      { name: 'Ask about my documents', steps: ['users>api POST /conversations/9/messages "What did the Q3 report say about churn?"', 'api>orch tokens left this minute: 41k of 50k', 'orch<>hist last 10 turns + summary / HIT [t:cache] [ms 1]', 'orch<>mod check input / allowed [ms 25]', 'orch<>vec top 5 chunks, filter user = 42 / q3-report.pdf p.4, p.7 [t:db] [ms 30]', 'orch>llm prompt = system + summary + recent turns + 5 chunks + question [t:req] :: Keeping the prompt small keeps cost and latency down.', 'llm>users streamed tokens (SSE): first token after 600 ms [t:res] [ms 1500]', 'orch>msgs store answer, tokens used, sources [t:db]'] },
      { name: 'Model calls a tool', steps: ['users>api "Book 30 minutes with Priya tomorrow afternoon"', 'api>orch forward', 'orch>llm prompt + tool schemas (calendar.find_slots, calendar.book)', 'llm>orch tool call: calendar.find_slots {person: Priya, day: tomorrow, after: 12:00} [t:event]', '@orch validate arguments, run with the user\'s own OAuth token :: The model never calls tools itself; your code does, with the user\'s permissions.', 'orch<>tools find_slots / 14:30, 16:00 [ms 300]', 'orch>llm tool result', 'llm>users "Priya is free at 14:30 or 16:00. Which one?" [t:res] :: Booking (a write) waits for the user\'s confirmation.'] },
    ],
  },
  {
    id: 'judge', name: 'Online code judge (LeetCode)', icon: '🧑‍💻', sector: 'Productivity', level: 'Intermediate',
    summary: 'Submissions are stored and queued; sandboxed runners in microVMs compile and run the code against test cases with strict limits, then record results. A Redis sorted set keeps the contest leaderboard.',
    story: ['User code is untrusted: it runs in an isolated microVM with no network and hard CPU, memory and time limits, destroyed after each run.', 'A queue absorbs contest spikes; runners autoscale on queue depth and keep a warm pool.', 'Clients poll (or get a push) for the result.', 'Accepted submissions update the contest leaderboard sorted set.'],
    decisions: ['Queue + autoscaled sandbox runners.', 'Firecracker microVMs / gVisor isolation.', 'Test cases in S3, cached on runners.', 'Leaderboard in a Redis sorted set.'],
    sources: [['Firecracker microVMs', 'https://firecracker-microvm.github.io/']],
    traffic: { dau: 1000000, rpu: 10, peak: 3, spike: 5 },
    nodes: [
      N('users', 'users', 0, 40, 'Coders'), N('lb', 'lb', 20, 40, 'Load balancer'), N('api', 'compute', 40, 40, 'Judge API', { units: 4, autoscale: true, maxUnits: 60 }),
      N('db', 'sqldb', 65, 10, 'Problems + submissions', { units: 2 }), N('board', 'cache', 65, 40, 'Leaderboard (sorted set)', { hit: 1 }),
      N('q', 'queue', 40, 80, 'Submission queue'), N('run', 'worker', 65, 80, 'Sandbox runners (microVMs)', { units: 10, autoscale: true, maxUnits: 60 }),
      N('tests', 'storage', 90, 80, 'Test cases (S3)'), N('mon', 'monitor', 0, 95, 'CloudWatch'),
    ],
    edges: E('users>lb lb>api api>db api>board*0.3 api>q*0.2 q>>run run>tests run>db'),
    journeys: [
      { name: 'Submit a solution', steps: ['users>lb POST /submissions {problem 1, python, code}', 'lb>api forward', 'api<>db INSERT submission 88231 status = queued / OK [t:db]', 'api>q enqueue 88231 [t:event]', 'api>users 202 {id: 88231} :: The client polls GET /submissions/88231 every second.', 'q>run submission [t:event]', '@run start microVM: no network, 2 s CPU, 256 MB [ms 120]', 'run<>tests test cases for problem 1 / 120 cases (cached) [ms 5]', '@run run 120 cases: all passed · 48 ms · 14 MB [t:ok] [ms 900]', 'run>db status = accepted [t:db]', 'api>board ZINCRBY contest:42 100 user:ana [t:cache]'] },
    ],
  },
  {
    id: 'leaderboard', name: 'Gaming leaderboard', icon: '🏆', sector: 'Games', level: 'Beginner',
    summary: 'Game servers report scores; a Redis sorted set keeps every player ordered by score so the top 10 and any player\'s rank are O(log n) lookups. DynamoDB keeps the durable copy.',
    story: ['Only game servers (never clients) report scores, so players cannot cheat by calling the API.', 'ZINCRBY updates a player\'s score; ZREVRANGE returns the top; ZREVRANK returns a player\'s rank.', 'Scores are also written to a durable table so the leaderboard can be rebuilt.', 'Each season gets a new sorted set.'],
    decisions: ['Redis sorted set for ranks.', 'Durable copy in DynamoDB.', 'Server-side score reporting.', 'Season keys and archiving.'],
    sources: [['Redis sorted sets', 'https://redis.io/docs/latest/develop/data-types/sorted-sets/']],
    traffic: { dau: 25000000, rpu: 30, peak: 3, spike: 1 },
    nodes: [
      N('players', 'users', 0, 25, 'Players (read ranks)', { units: 0.67 }), N('games', 'users', 0, 75, 'Game servers (scores)', { units: 0.33 }),
      N('api', 'apigw', 25, 50, 'Game API', { units: 4 }), N('svc', 'compute', 50, 50, 'Leaderboard service', { option: 'lambda', units: 4 }),
      N('zset', 'cache', 75, 25, 'Sorted set (Redis)', { units: 2, hit: 0.99 }), N('scores', 'nosql', 100, 50, 'Scores (DynamoDB)'), N('mon', 'monitor', 25, 96, 'CloudWatch'),
    ],
    edges: E('players>api games>api api>svc svc>zset zset>scores svc>scores*0.33'),
    journeys: [
      { name: 'Finish a game', steps: ['games>api POST /scores {player 7, +120} (signed by the game server)', 'api>svc forward', 'svc<>zset ZINCRBY season:12 120 player:7 / 3,480 [t:cache] [ms 1]', 'svc>scores UpdateItem player 7 total = 3,480 [t:db]', 'svc>games 200'] },
      { name: 'See my rank', steps: ['players>api GET /leaderboard/me', 'api>svc forward', 'svc<>zset ZREVRANK season:12 player:7 / 18,204 [t:cache] [ms 1]', 'svc<>zset ZREVRANGE season:12 18200 18208 WITHSCORES / 9 players around me [t:cache] [ms 1]', 'svc>players rank 18,205 and neighbours'] },
    ],
  },
  {
    id: 'recsys', name: 'Video recommendations (home feed)', icon: '🎬', sector: 'AI', level: 'Advanced',
    summary: 'The recommendation service gathers about 1,000 candidates (nightly lists in Redis plus an embedding search), fetches their features from the online feature store in one read, scores them with a ranking model and applies business rules. Every impression goes to a stream that keeps features fresh and becomes the next training set.',
    story: [
      'Recommendation is two stages: cheap candidate generation narrows 50 million videos to about 1,000, then a heavier ranking model orders those.',
      'Candidates come from lists precomputed each night (cached in Redis) and from a nearest-neighbour search over item embeddings, which adds personal and fresh items.',
      'Ranking runs on CPU model servers (gradient-boosted trees or a small network score hundreds of items in tens of milliseconds); GPUs pay off only for larger models. Ranking needs features for the user and every candidate. They come from the online feature store in one batched read, built from the same definitions as the training data, so there is no training-serving skew.',
      'Impressions and plays are logged with the request id and model version. A streaming job keeps fast features fresh; the event log in S3 is tomorrow\'s training data.',
      'A nightly pipeline trains a new model and rebuilds the candidate lists and the embedding index. A canary and an A/B test decide whether the new model replaces the old one.',
    ],
    decisions: ['Two stages: candidate generation, then ranking.', 'Online feature store shared with training.', 'Log impressions with request id and model version.', 'If ranking times out, serve the cached candidate list in its stored order.'],
    sources: [['Covington et al., Deep Neural Networks for YouTube Recommendations', 'https://research.google/pubs/deep-neural-networks-for-youtube-recommendations/'], ['Amazon SageMaker Feature Store', 'https://docs.aws.amazon.com/sagemaker/latest/dg/feature-store.html']],
    traffic: { dau: 100000000, rpu: 10, peak: 3, spike: 1 },
    nodes: [
      N('users', 'users', 0, 35, 'Viewers'), N('api', 'apigw', 20, 35, 'Home API', { units: 5 }),
      N('rec', 'compute', 40, 35, 'Recommendation service', { units: 40, autoscale: true, maxUnits: 600 }),
      N('cands', 'cache', 62, 5, 'Candidate lists (Redis)', { units: 4, hit: 0.9 }), N('ann', 'vector', 84, 5, 'Item embeddings (ANN)', { units: 6 }),
      N('fs', 'cache', 62, 35, 'Online feature store (Redis)', { units: 6, hit: 0.97 }), N('feat', 'nosql', 84, 35, 'Feature table (DynamoDB)'),
      N('rank', 'compute', 62, 65, 'Ranking model servers (EKS)', { option: 'eks', units: 30, autoscale: true, maxUnits: 300 }),
      N('events', 'stream', 40, 80, 'Impression + play events', { units: 20, autoscale: true, maxUnits: 100 }),
      N('fjob', 'worker', 62, 95, 'Streaming feature job', { option: 'lambda-w', units: 10 }), N('lake', 'storage', 84, 80, 'Event log (S3, batched by Firehose)'),
      N('sched', 'users', 0, 95, 'Nightly training', { units: 0.0000001 }), N('train', 'worker', 20, 95, 'Training pipeline', { option: 'batch-w', units: 20 }),
      N('mon', 'monitor', 0, 65, 'Model + data monitoring'),
    ],
    edges: E('users>api api>rec rec>cands cands>ann rec>fs*2 fs>feat rec>rank rec>>events events>>fjob fjob>fs events>>lake*0.001 sched>train train>lake*1000 train>cands*1000 train>ann*1000'),
    journeys: [
      { name: 'Open the home screen', steps: ['users>api GET /home (user 42, TV app, 21:05)', 'api>rec forward', 'rec<>cands candidate lists for user 42 / 600 ids: watch next, subscriptions, similar viewers [t:cache] [ms 2]', 'rec<>ann items nearest to the user embedding (from the last 50 watches) / 400 ids [t:db] [ms 8] :: The embedding search finds personal candidates that last night\'s lists do not have.', '@rec merge and de-duplicate: 870 candidates, drop already watched [ms 1]', 'rec<>fs features for user 42 and 870 items / one batched read: history, genre shares, item CTR in the last hour, age [t:cache] [ms 4] :: The same definitions produce the training data, so the model sees the same values online as offline.', 'rec<>rank score 870 items / p(click), p(watch > 30 s), p(like) for each [t:req] [ms 25]', '@rec score = 0.2·p(click) + 0.6·p(long watch) + 0.2·p(like); diversity by genre; 5% exploration [ms 1] :: The weights are a product decision, tuned with A/B tests.', 'rec>users 40 rows of tiles, request r-81, model v57 [t:res]', 'rec>events impressions: 40 items, their positions, r-81, v57 [t:event] :: Logging what was shown, not only what was clicked, is what makes usable training data.'] },
      { name: 'Watch a video, features update', steps: ['users>api POST /events {play item 91, watched 34 min, request r-81}', 'api>events append the play event [t:event]', 'events>fjob update time windows [t:event]', '@fjob user 42: recent items + 91, genre shares updated; item 91: plays in the last hour + 1 [ms 50]', 'fjob>fs write the new feature values [t:cache] :: The next home load, seconds later, already reflects this watch.', 'events>lake append to the event log, partitioned by hour [t:db]'] },
      { name: 'Nightly training', steps: ['sched>train start the pipeline for yesterday', 'train<>lake impressions joined with plays over 28 days / 9 billion examples with point-in-time features [t:db] [ms 1800000]', '@train train ranking model v58; offline AUC 0.781 against 0.776 for v57 [t:ok] [ms 7200000]', '! v58 serves 1% of users as a canary, then runs an A/B test on watch time. v57 stays deployed for an instant rollback.', 'train>ann rebuild the item embedding index [t:db]', 'train>cands write candidate lists for 100M users [t:cache]'] },
    ],
  },
];
