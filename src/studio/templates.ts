import { blockOf } from './blocks';
import type { DEdge, DNode, Design, Traffic } from './sim';
import { MORE_TEMPLATES } from "./templates2";

export interface Journey {
  name: string;
  steps: string[];
}

export interface Template {
  id: string;
  name: string;
  icon: string;
  sector: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  story: string[];
  decisions: string[];
  sources: [string, string][];
  traffic: Traffic;
  nodes: DNode[];
  edges: DEdge[];
  journeys: Journey[];
}

/** Node shorthand. */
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

/* ---------- banking interest, computed for the journey ---------- */
const rupee = (x: number) => '₹' + x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tiered = (bal: number) => (Math.min(bal, 100000) * 0.03 + Math.max(0, bal - 100000) * 0.035) / 365;
const accA = tiered(50000);
const accB = tiered(250000);
const fdDaily = (500000 * 0.07) / 365;
const fdYear = 500000 * (1 + 0.07 / 4) ** 4 - 500000;

export const TEMPLATES: Template[] = [
  {
    id: 'static-site', name: 'Static website on S3 + CloudFront', icon: '🪣', sector: 'Websites', level: 'Beginner',
    summary: 'The simplest production setup: files in S3, served worldwide by CloudFront, with a CI job that uploads new versions. No servers at all.',
    story: [
      'Portfolios, documentation, marketing sites and single-page apps (React, Vue) are just files. They do not need a server.',
      'S3 stores the files privately; CloudFront serves them from edge locations near users and is the only thing allowed to read the bucket (Origin Access Control).',
      'A CI pipeline (GitHub Actions or CodePipeline) builds the site, syncs it to S3 and invalidates the changed paths in CloudFront.',
    ],
    decisions: ['No servers: nothing to patch or scale.', 'CloudFront in front of S3: faster, cheaper transfer, HTTPS with a free ACM certificate.', 'Hashed filenames for JS/CSS so they can be cached for a year; short cache for index.html.'],
    sources: [['Hosting a static website on S3 (AWS docs)', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/WebsiteHosting.html']],
    traffic: { dau: 5000, rpu: 20, peak: 3, spike: 1 },
    nodes: [N('users', 'users', 0, 50, 'Visitors'), N('dns', 'dns', 30, 50, 'Route 53'), N('cdn', 'cdn', 62, 50, 'CloudFront', { hit: 0.95 }), N('s3', 'storage', 100, 50, 'S3 bucket'), N('ci', 'cicd', 62, 95, 'CI pipeline')],
    edges: E('users>dns dns>cdn cdn>s3'),
    journeys: [
      { name: 'First visitor (edge miss)', steps: ['users>dns A? www.example.com', 'dns>users CloudFront edge IP', 'users>cdn GET /index.html', '@cdn edge cache MISS [t:warn]', 'cdn<>s3 fetch via Origin Access Control / index.html [ms 40]', 'cdn>users 200 · cached at the edge [+Edge cache: /index.html]'] },
      { name: 'Next visitor (edge hit)', steps: ['users>cdn GET /index.html', '@cdn edge cache HIT [t:ok]', 'cdn>users 200 in ~10 ms :: S3 is not touched at all.'] },
      { name: 'Deploy a new version', steps: ['@ci npm run build → dist/', 'ci>s3 aws s3 sync dist/ s3://site [+Bucket: app.3f9a.js]', 'ci>cdn CreateInvalidation /index.html :: Only index.html changes name-less; hashed assets never need invalidating.'] },
    ],
  },
  {
    id: 'three-tier', name: 'Web app: load balancer, containers, cache, database', icon: '🏗️', sector: 'Web apps', level: 'Beginner',
    summary: 'The classic shape of most web apps and APIs: CDN for static files, a load balancer, stateless containers that scale, a cache for hot reads and a Multi-AZ SQL database.',
    story: [
      'Almost every SaaS product, admin system and mobile backend starts here.',
      'Static files go through the CDN; API calls go to a load balancer that spreads them over containers on ECS Fargate.',
      'The app reads hot data from Redis (ElastiCache) and falls back to PostgreSQL (RDS) on a miss. Writes always go to the database.',
      'Everything runs in at least two Availability Zones, so one data-centre failure does not take the app down.',
    ],
    decisions: ['Stateless containers behind a load balancer, autoscaled on CPU/requests.', 'Cache-aside in front of the database: most reads never reach it.', 'RDS Multi-AZ: automatic failover in about a minute.', 'Monitoring from day one.'],
    sources: [['AWS Well-Architected: reliability pillar', 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html']],
    traffic: { dau: 200000, rpu: 30, peak: 3, spike: 1 },
    nodes: [
      N('users', 'users', 0, 50, 'Users'), N('cdn', 'cdn', 25, 50, 'CloudFront', { hit: 0.6 }), N('s3', 'storage', 50, 8, 'Static assets'),
      N('lb', 'lb', 50, 50, 'Load balancer'), N('app', 'compute', 75, 50, 'App (ECS Fargate)', { units: 2, autoscale: true, maxUnits: 40 }),
      N('cache', 'cache', 100, 18, 'Redis cache'), N('db', 'sqldb', 100, 82, 'PostgreSQL (RDS)'), N('mon', 'monitor', 25, 96, 'CloudWatch'),
    ],
    edges: E('users>cdn cdn>s3*0.3 cdn>lb*0.7 lb>app app>cache*2 cache>db app>db*0.2'),
    journeys: [
      { name: 'Open a product page (cache hit)', steps: ['users>cdn GET /api/products/7', '@cdn API path: not cached, forward', 'cdn>lb forward', 'lb>app route to a healthy task', 'app<>cache GET product:7 / HIT [t:cache] [ms 1]', 'app>users 200 JSON :: The database was not touched.'] },
      { name: 'Place an order (write)', steps: ['users>lb POST /api/orders', 'lb>app forward', 'app<>db BEGIN; INSERT order; UPDATE stock; COMMIT / OK [t:db] [ms 8]', 'app>cache DEL product:7 [t:cache] :: Invalidate the cached product so the next read sees the new stock.', 'app>users 201 Created'] },
    ],
  },
  {
    id: 'instagram', name: 'Social feed like Instagram / Facebook', icon: '📸', sector: 'Social media', level: 'Advanced',
    summary: 'Photos go to object storage behind a CDN; a post fans out to followers’ precomputed timelines in Redis; celebrity posts are merged in at read time (hybrid fan-out).',
    story: [
      'Media is the bulk of traffic. Instagram stores photos and videos in object storage and serves them from a CDN, never from application servers.',
      'Fan-out on write: when you post, workers append the post id to each follower’s timeline cache, so opening the feed is a single fast read.',
      'The celebrity problem: an account with 100M followers would create 100M writes per post. So posts from very large accounts are not fanned out; they are pulled and merged when a follower opens the feed (fan-out on read). Real systems use this hybrid.',
      'Write-heavy social data (feeds, activity) lives in a wide-column store such as Cassandra; Instagram rebuilt Cassandra’s storage engine on RocksDB ("Rocksandra") to cut tail latency.',
      'Ranking models then order candidates by predicted interest instead of time.',
    ],
    decisions: ['CDN for 95%+ of bytes.', 'Precomputed timelines in Redis for fast reads.', 'Hybrid fan-out: write for normal accounts, read for celebrities.', 'Async workers for fan-out and image processing; the user only waits for the upload.', 'Wide-column store for posts and edges, sharded by user id.'],
    sources: [['Instagram architecture summary (big-tech-system-design)', 'https://github.com/alwintwk/big-tech-system-design/blob/main/companies/instagram.md'], ['Fan-out on write vs read', 'https://techoral.com/systemdesign/twitter-feed-design.html']],
    traffic: { dau: 20000000, rpu: 100, peak: 2, spike: 1 },
    nodes: [
      N('users', 'users', 0, 50, 'App users'), N('cdn', 'cdn', 25, 8, 'Media CDN', { hit: 0.97 }), N('lb', 'lb', 25, 70, 'Load balancer'),
      N('s3', 'storage', 50, 8, 'Photos & videos (S3)', { units: 4 }), N('post', 'compute', 50, 45, 'Post service', { units: 4, autoscale: true, maxUnits: 300 }),
      N('feed', 'compute', 50, 90, 'Feed service', { units: 10, autoscale: true, maxUnits: 1000 }), N('topic', 'pubsub', 75, 45, 'post-created events'),
      N('tl', 'cache', 75, 90, 'Timeline cache (Redis)', { units: 20, hit: 0.95 }), N('fan', 'worker', 100, 30, 'Fan-out workers', { option: 'lambda-w', units: 20 }),
      N('img', 'worker', 100, 0, 'Image resize workers', { units: 10, autoscale: true, maxUnits: 200 }), N('db', 'nosql', 100, 70, 'Posts + graph (Cassandra)', { option: 'keyspaces', units: 4 }),
    ],
    edges: E('users>cdn*0.85 users>lb*0.15 cdn>s3 lb>post*0.02 lb>feed*0.98 post>s3 post>db post>topic topic>>fan topic>>img fan>tl*200 img>s3*3 feed>tl tl>db feed>db*0.1'),
    journeys: [
      { name: 'Post a photo (fan-out on write)', steps: ['users>lb POST /posts (photo upload)', 'lb>post forward', 'post>s3 PutObject original.jpg [+Media: original.jpg]', 'post<>db INSERT post 9001 by asha / OK [t:db]', 'post>topic PostCreated 9001 [t:event]', 'post>users 201 · posted :: The user is done. Everything else happens in the background.', 'topic>fan,img deliver event [t:event]', 'img>s3 thumbnails 150/640/1080 px [+Media: 3 sizes]', '@fan asha has 350 followers → 350 timeline writes [ms 50]', 'fan>tl LPUSH timeline:{follower} 9001 × 350 [+Timelines: 350 updated] [t:cache]'] },
      { name: 'Open the feed (hybrid read)', steps: ['users>lb GET /feed', 'lb>feed forward', 'feed<>tl LRANGE timeline:ben 0 50 / 50 post ids [t:cache] [ms 2]', 'feed<>db recent posts from 3 celebrities ben follows / 6 posts [t:db] :: Celebrity posts were not fanned out; merge them now.', '@feed merge + rank by predicted interest [ms 20]', 'feed>users 50 posts (ids + media URLs)', 'users>cdn GET images [t:cache]', 'cdn>users from edge cache'] },
      { name: 'A celebrity posts', steps: ['users>lb POST /posts by @celebrity (80M followers)', 'lb>post forward', 'post<>db INSERT post / OK', '@post 80M followers > threshold → skip fan-out [t:warn] :: Fanning out would mean 80M writes in minutes for one post.', 'post>users 201 · posted', '! Followers pick it up at read time from the celebrity’s own post list, merged into their feed.'] },
    ],
  },
  {
    id: 'netflix', name: 'Video streaming like Netflix', icon: '🎬', sector: 'Streaming', level: 'Advanced',
    summary: 'A control plane in AWS (sign-in, browse, recommendations, playback decisions) and a separate data plane: Netflix’s own Open Connect CDN appliances inside ISPs that stream the video bytes.',
    story: [
      'Netflix splits the system in two. The control plane runs on AWS: APIs, profiles, recommendations, licensing and the decision of where each device should stream from.',
      'The data plane is Open Connect: Netflix-built cache appliances placed inside ISP networks and at internet exchange points, filled overnight with the titles each region is likely to watch.',
      'Pressing play asks the playback service for a manifest and a ranked list of nearby appliances. The player then fetches video chunks (a few seconds each) directly from the closest appliance, switching bitrate as bandwidth changes (adaptive bitrate).',
      'New titles are encoded into many resolutions and codecs per title (per-title and per-shot encoding) and stored in S3 before being pushed to appliances.',
      'Every play, pause and error event flows into a Kafka-based pipeline for analytics and recommendations.',
    ],
    decisions: ['Separate control plane (AWS) and data plane (own CDN).', 'Push popular content to ISPs ahead of demand (proactive caching).', 'EVCache (memcached) in front of Cassandra for profile and viewing data.', 'Event streaming for analytics, not in the playback path.'],
    sources: [['Netflix Open Connect', 'https://openconnect.netflix.com/'], ['Böttger et al., Open Connect Everywhere (SIGCOMM CCR)', 'https://arxiv.org/abs/1606.05519']],
    traffic: { dau: 100000000, rpu: 1800, peak: 2, spike: 1 },
    nodes: [
      N('users', 'users', 0, 45, 'Viewers (TV, phone)'), N('gw', 'apigw', 25, 15, 'API gateway (Zuul)', { units: 20 }),
      N('svc', 'compute', 50, 15, 'Microservices (playback, profiles)', { option: 'ec2', units: 50, autoscale: true, maxUnits: 1000 }),
      N('evc', 'cache', 75, 0, 'EVCache', { units: 30, hit: 0.95 }), N('cas', 'nosql', 100, 0, 'Cassandra', { option: 'keyspaces', units: 4 }),
      N('kafka', 'stream', 75, 40, 'Kafka events (Keystone)', { option: 'msk', units: 10, autoscale: true, maxUnits: 100 }), N('ana', 'warehouse', 100, 40, 'Analytics & recommendations'),
      N('oca', 'cdn', 25, 75, 'Open Connect (inside ISPs)', { option: 'own-cdn', hit: 0.98 }), N('s3', 'storage', 50, 75, 'Encoded titles (S3)', { units: 4 }),
      N('studio', 'users', 0, 100, 'Studio uploads', { units: 0.000001 }), N('enc', 'worker', 75, 100, 'Encoding pipeline', { option: 'batch-w', units: 50 }),
    ],
    edges: E('users>gw*0.02 users>oca*0.98 gw>svc svc>evc*3 evc>cas svc>kafka kafka>>ana oca>s3 studio>enc enc>s3*200'),
    journeys: [
      { name: 'Press play', steps: ['users>gw POST /playback/start title 81234 (device: TV 4K)', 'gw>svc route to playback service', 'svc<>evc entitlement + viewing position / resume at 41:12 [t:cache] [ms 1]', '@svc pick DRM licence, build manifest, rank 3 nearest Open Connect appliances', 'svc>kafka PlaybackStarted [t:event]', 'svc>users manifest + appliance list', 'users>oca GET chunk 1 (4 s, 1080p) [t:cache]', 'oca>users chunk from the ISP’s own building [ms 8]', '@users bandwidth dropped → switch to 720p chunks [t:warn] :: Adaptive bitrate keeps playback smooth instead of buffering.'] },
      { name: 'Ingest a new title', steps: ['studio>enc master file (4K HDR, 400 GB)', '@enc split into shots · encode ~1,000 versions (resolutions × codecs) [ms 6000]', 'enc>s3 store encoded files [+Encodes: AV1 · H.264 · HEVC · 10 bitrates]', '! Overnight, appliances in each ISP are filled with titles predicted to be popular there.', 'oca<>s3 proactive fill during off-peak hours / files'] },
    ],
  },
  {
    id: 'irctc', name: 'Ticket booking at Tatkal opening (IRCTC)', icon: '🚆', sector: 'High-traffic booking', level: 'Advanced',
    summary: 'At 10:00 a huge crowd hits the same few trains. A waiting room admits users at a safe rate, availability comes from a cache, seats are locked in the database so none is sold twice, and confirmation work is queued.',
    story: [
      'Tatkal booking opens at fixed times, so demand arrives in a single minute. IRCTC reports booking 30,155 tickets in one minute at 10:01 on 12 March 2025.',
      'The upgraded Passenger Reservation System is designed for about 1.5 lakh bookings and 40 lakh enquiries per minute, around five times the earlier ~32,000 bookings per minute.',
      'Most requests are enquiries (availability, fares). Serving them from a cache protects the seat inventory database, which must handle the real bookings with strict consistency.',
      'Booking a seat is a short transaction that locks the seat row, so two people can never get the same seat. Payment happens with a hold on the seat and a timeout; if payment fails, the seat is released.',
      'A virtual waiting room turns an overload into a fair queue: users wait on a holding page instead of everyone getting errors.',
    ],
    decisions: ['Admission control (waiting room) in front of the booking path.', 'Cache for availability enquiries; database only for bookings.', 'Row-level locks / conditional updates for seats.', 'Seat hold with expiry during payment.', 'Queue for tickets, SMS and email after payment.', 'Bot protection (CAPTCHA/WAF) because Tatkal attracts automated booking.'],
    sources: [['IRCTC internet ticketing (record: 30,155 tickets in a minute)', 'https://irctc.com/internet-ticketing.php'], ['ET Infra: PRS upgrade to 1.5 lakh tickets/minute', 'https://infra.economictimes.indiatimes.com/news/railways/indian-railways-to-boost-ticket-booking-capacity-nearly-5-fold-with-new-prs-upgrade/131718366'], ['The420: 40 lakh enquiries per minute', 'https://the420.in/irctc-new-website-launch-tatkal-booking-capacity/']],
    traffic: { dau: 3000000, rpu: 40, peak: 3, spike: 15 },
    nodes: [
      N('users', 'users', 0, 50, 'Passengers'), N('cdn', 'cdn', 25, 12, 'CDN (static pages)', { hit: 0.95 }), N('wr', 'waitroom', 25, 62, 'Waiting room', { units: 50 }),
      N('lb', 'lb', 50, 62, 'Load balancer'), N('book', 'compute', 75, 62, 'Booking service', { units: 20, autoscale: true, maxUnits: 300 }),
      N('avail', 'cache', 75, 15, 'Availability cache', { units: 6, hit: 0.92 }), N('inv', 'sqldb', 100, 40, 'Seat inventory (PRS)', { option: 'aurora', units: 3 }),
      N('pay', 'external', 100, 82, 'Payment gateway / UPI', { units: 40 }), N('q', 'queue', 50, 100, 'Ticket confirmation queue'), N('w', 'worker', 75, 100, 'Ticket + SMS workers', { units: 10, autoscale: true, maxUnits: 100 }),
    ],
    edges: E('users>cdn*0.3 users>wr*0.7 wr>lb lb>book book>avail*3 avail>inv book>inv*0.2 book>pay*0.1 book>q*0.1 q>>w'),
    journeys: [
      { name: '10:00 Tatkal opens', steps: ['! 09:59:59: hundreds of thousands of users are on the login page.', 'users>wr 60,000+ requests/s at 10:00:00 [t:warn]', '@wr admit 25,000 req/s · queue the rest with a position number [+Waiting room: 35,000 req/s waiting]', 'wr>lb admitted users', 'lb>book spread over 100+ booking servers', 'book<>avail availability for train 12951 / 42 seats left [t:cache] [ms 1]', '! Enquiries are served from memory. Only real bookings reach the inventory database.'] },
      { name: 'Book a seat', steps: ['users>wr your turn · admitted', 'wr>lb POST /book train 12951 · 2 passengers', 'lb>book forward', "book<>inv UPDATE seats SET held_by = :pnr, hold_until = now() + 10 min WHERE train = 12951 AND seat = 'B2-41' AND held_by IS NULL / 1 row [t:db]", '! The condition held_by IS NULL means two users can never hold the same seat.', 'book<>pay UPI collect ₹1,255 / success [ms 3000]', 'book<>inv CONFIRM seat B2-41 for PNR 2840017 / OK [t:db] [+Seats: B2-41 confirmed]', 'book>q TicketBooked PNR 2840017 [t:event]', 'book>users PNR 2840017 · confirmed', 'q>w ticket PDF + SMS [t:event]'] },
      { name: 'Payment fails → seat released', steps: ['book<>pay UPI collect / ✖ timeout [t:err] [ms 10000]', '@inv hold_until passed → seat B2-41 back in the pool [t:warn] :: Expiring holds stop seats being locked forever by failed payments.'] },
    ],
  },
  {
    id: 'ecommerce', name: 'Shopping website flash sale', icon: '🛒', sector: 'E-commerce', level: 'Intermediate',
    summary: 'A big sale multiplies traffic for a few hours. Catalog pages come from cache and CDN, carts from DynamoDB, search from OpenSearch, orders in Aurora, and order processing happens asynchronously.',
    story: [
      'During events like Prime Day or Big Billion Days, traffic can be several times a normal peak, mostly people browsing and searching.',
      'Product pages are read-heavy and change rarely: CDN and cache absorb almost all of it.',
      'Carts are per-user key-value data with huge write volume: a NoSQL table fits.',
      'Orders and inventory need transactions: a relational database.',
      'After payment, everything else (invoice, warehouse, email, loyalty points) is queued so checkout stays fast even if a downstream system is slow.',
    ],
    decisions: ['Pre-scale before the event (raise minimum units) instead of relying only on autoscaling.', 'Cache catalog and prices; DynamoDB for carts.', 'Inventory reserved with conditional writes.', 'Queue after checkout.', 'Search in OpenSearch, fed from the catalog.'],
    sources: [['AWS Solutions: Virtual Waiting Room on AWS (admission control for sale spikes)', 'https://aws.amazon.com/solutions/implementations/virtual-waiting-room-on-aws/']],
    traffic: { dau: 5000000, rpu: 50, peak: 3, spike: 8 },
    nodes: [
      N('users', 'users', 0, 50, 'Shoppers'), N('cdn', 'cdn', 25, 50, 'CloudFront', { hit: 0.7 }), N('lb', 'lb', 50, 50, 'Load balancer'),
      N('app', 'compute', 75, 50, 'Store services', { units: 20, autoscale: true, maxUnits: 400 }), N('cache', 'cache', 75, 10, 'Catalog cache', { units: 6, hit: 0.95 }),
      N('search', 'search', 100, 10, 'Product search', { units: 10 }), N('cart', 'nosql', 100, 40, 'Carts (DynamoDB)'), N('orders', 'sqldb', 100, 70, 'Catalog + orders (Aurora)', { option: 'aurora', units: 3 }),
      N('pay', 'external', 100, 100, 'Payment gateway', { units: 40 }), N('q', 'queue', 75, 92, 'Order events'), N('w', 'worker', 50, 92, 'Fulfilment workers', { units: 5, autoscale: true, maxUnits: 80 }),
    ],
    edges: E('users>cdn cdn>lb lb>app app>cache*2 cache>orders app>search*0.3 app>cart*0.5 app>orders*0.05 app>pay*0.02 app>q*0.02 q>>w'),
    journeys: [
      { name: 'Search and add to cart', steps: ['users>cdn GET /search?q=headphones', 'cdn>lb forward (search is not cached)', 'lb>app forward', 'app<>search query "headphones" + filters / 48 products [ms 20]', 'app<>cache product cards / HIT [t:cache]', 'app>users results', 'users>lb POST /cart items +1', 'lb>app forward', 'app<>cart UpdateItem cart#asha / OK [t:db] [+Cart: headphones ×1]'] },
      { name: 'Checkout during the sale', steps: ['users>lb POST /checkout', 'lb>app forward', 'app<>orders BEGIN; UPDATE stock SET qty = qty - 1 WHERE sku = 77 AND qty > 0; INSERT order; COMMIT / OK [t:db]', 'app<>pay charge ₹2,499 (idempotency key) / succeeded [ms 600]', 'app>q OrderPlaced 55012 [t:event]', 'app>users 201 order 55012 :: The user is done in under a second.', 'q>w invoice · warehouse · email [t:event]'] },
    ],
  },
  {
    id: 'payments', name: 'Payment gateway like Stripe / Razorpay', icon: '💳', sector: 'Payments', level: 'Advanced',
    summary: 'Merchants call an API with idempotency keys; the payment service scores risk, routes to the best acquirer or UPI, records a double-entry ledger, and notifies merchants with signed, retried webhooks.',
    story: [
      'The first rule of payments: never move money twice. Every create-payment request carries an idempotency key; a retry with the same key returns the stored result instead of charging again.',
      'A risk model scores each payment in milliseconds (device, velocity, history) before it is sent anywhere.',
      'Smart routing picks the acquirer, card network or UPI path most likely to succeed right now. Razorpay describes routing across gateways as a way to raise success rates; UPI itself had a technical decline rate of about 0.8% in late 2024.',
      'Money movements are recorded in an append-only double-entry ledger: every payment creates balanced debit and credit entries, so the books always add up and history is never edited.',
      'Merchants learn the outcome through webhooks: signed HTTP callbacks, retried with backoff until the merchant returns 2xx.',
      'Settlement runs in batches: funds collected from networks are paid out to merchants, minus fees, and reconciled against bank files.',
    ],
    decisions: ['Idempotency keys at the API.', 'Risk scoring before authorization.', 'Multi-acquirer smart routing with timeouts and failover.', 'Double-entry, append-only ledger in a strongly consistent database.', 'Signed webhooks from a retrying queue.', 'Strict separation of card data (PCI DSS scope) and tokenization.'],
    sources: [['Stripe: idempotent requests', 'https://docs.stripe.com/api/idempotent_requests'], ['Razorpay: payment success rates in India', 'https://razorpay.com/blog/payment-success-rate-optimization-india/'], ['Razorpay: multi-gateway routing', 'https://razorpay.com/blog/multi-gateway-routing-payment-orchestration-in-india-how-smart-routing-improves-success-rates/'], ['Payment system design: ledger, idempotency, settlement', 'https://singhajit.com/payment-system-design/']],
    traffic: { dau: 2000000, rpu: 5, peak: 3, spike: 3 },
    nodes: [
      N('merchant', 'users', 0, 40, 'Merchant servers'), N('api', 'apigw', 25, 40, 'Payments API'), N('idem', 'cache', 50, 5, 'Idempotency keys (Redis)', { hit: 0.02 }),
      N('pay', 'compute', 50, 40, 'Payment service', { units: 6, autoscale: true, maxUnits: 60 }), N('risk', 'ml', 75, 5, 'Risk scoring', { option: 'fraud-model', units: 3 }),
      N('router', 'compute', 75, 40, 'Smart router', { units: 4, autoscale: true, maxUnits: 40 }), N('card', 'external', 100, 22, 'Card networks', { units: 10 }),
      N('upi', 'external', 100, 60, 'UPI (NPCI) / banks', { units: 15 }), N('ledger', 'sqldb', 75, 80, 'Ledger (double-entry)', { option: 'aurora', units: 2 }),
      N('q', 'queue', 50, 100, 'Webhook queue'), N('hooks', 'worker', 25, 100, 'Webhook sender', { units: 3, autoscale: true, maxUnits: 30 }), N('mhook', 'external', 0, 100, 'Merchant webhook URL', { option: 'partner-api', units: 50 }),
    ],
    edges: E('merchant>api api>pay pay>idem pay>risk pay>router router>card*0.4 router>upi*0.6 pay>ledger*2 pay>q q>>hooks hooks>mhook'),
    journeys: [
      { name: 'Charge a card (idempotent)', steps: ['merchant>api POST /payments · Idempotency-Key: ord_881 · ₹4,999', 'api>pay authenticated merchant', 'pay<>idem SET idem:ord_881 NX / OK (new) [t:cache]', 'pay<>risk score(device, amount, velocity) / 0.03 low risk [ms 25]', 'pay>router route: card BIN 4111 · issuer HDFC', 'router<>card authorize ₹4,999 / approved [ms 900]', 'pay<>ledger INSERT 2 entries: debit customer_funds ₹4,999 · credit merchant_pending ₹4,999 / OK [t:db] [+Ledger: +₹4,999 / −₹4,999 balanced]', 'pay>q payment.captured [t:event]', 'pay>merchant 200 {status: captured} [+Idempotency: ord_881 → captured]'] },
      { name: 'Retry after a timeout (same key)', steps: ['merchant>api POST /payments · Idempotency-Key: ord_881 (retry)', 'api>pay forward', 'pay<>idem GET idem:ord_881 / stored response [t:cache] :: Same key: return the first result, do not charge again.', 'pay>merchant 200 {status: captured} (replayed)'] },
      { name: 'UPI with smart routing', steps: ['merchant>api POST /payments · method UPI', 'api>pay forward', 'pay>router route', '@router PSP A success rate dropped to 71% in the last 5 min → choose PSP B [t:warn]', 'router<>upi UPI collect via PSP B / success [ms 2500]', 'pay<>ledger balanced entries / OK [t:db]'] },
      { name: 'Webhook with retries', steps: ['q>hooks payment.captured', 'hooks<>mhook POST /webhooks (HMAC signature) / ✖ 503 [t:err]', '@hooks retry in 1 min, 5 min, 30 min… [ms 60000]', 'hooks<>mhook POST /webhooks / 200 [t:ok] :: The merchant must verify the signature and ignore duplicates.'] },
    ],
  },
  {
    id: 'banking', name: 'Core banking: ledger, fraud and daily interest', icon: '🏦', sector: 'Banking', level: 'Advanced',
    summary: 'Every channel (app, ATM, UPI) calls a core banking service that posts balanced entries to a strongly consistent ledger. Transactions stream to a fraud model, and a nightly batch accrues interest on every account.',
    story: [
      'Accounts and balances live in a ledger with ACID transactions: a transfer debits one account and credits another in the same transaction, or neither happens.',
      'Every transaction is also published to a stream. A fraud model scores it in near real time and can block the card or flag the account.',
      `Interest on Indian savings accounts is calculated on the daily closing balance and credited periodically (often quarterly). Daily interest = balance × annual rate ÷ 365. Example with a tiered rate (3% up to ₹1 lakh, 3.5% above): ₹50,000 earns ${rupee(accA)} per day; ₹2,50,000 earns ${rupee(accB)} per day.`,
      `Fixed deposits compound, typically quarterly: ₹5,00,000 at 7% earns ${rupee(fdYear)} in the first year (A = P × (1 + r/4)⁴), slightly more than simple interest of ₹35,000.`,
      'The end-of-day (EOD) batch runs these calculations for millions of accounts, posts accruals to the ledger, produces statements and regulatory reports, then opens the next business day.',
    ],
    decisions: ['Strongly consistent SQL ledger, Multi-AZ, with append-only entries.', 'Streaming fraud detection off the transaction path.', 'Batch workflow (Step Functions + Batch) for end-of-day interest, parallel by account range.', 'Immutable audit logs and statements in S3.'],
    sources: [['RBI circular (2009): savings interest on a daily product basis from 1 April 2010', 'https://www.rbi.org.in/commonman/Upload/English/Notification/PDFs/BC128SBD24409.pdf']],
    traffic: { dau: 5000000, rpu: 8, peak: 3, spike: 2 },
    nodes: [
      N('cust', 'users', 0, 35, 'Customers (app, ATM, UPI)'), N('api', 'apigw', 25, 35, 'API gateway + auth'), N('core', 'compute', 50, 35, 'Core banking service', { units: 6, autoscale: true, maxUnits: 80 }),
      N('ledger', 'sqldb', 75, 35, 'Accounts + ledger', { option: 'aurora', units: 3 }), N('stream', 'stream', 75, 0, 'Transaction stream'), N('fraud', 'ml', 100, 0, 'Fraud scoring', { option: 'fraud-model', units: 8 }),
      N('notify', 'notify', 100, 35, 'SMS / push alerts'), N('sched', 'users', 0, 90, 'Scheduler 23:30', { units: 0.000002 }), N('eod', 'workflow', 25, 90, 'End-of-day batch', { option: 'sfn-standard' }),
      N('batch', 'worker', 50, 90, 'Interest accrual jobs', { option: 'batch-w', units: 20 }), N('s3', 'storage', 75, 90, 'Statements + audit (S3)'),
    ],
    edges: E('cust>api api>core core>ledger*2 core>stream core>notify*0.5 stream>>fraud sched>eod eod>batch batch>ledger*10000 batch>s3'),
    journeys: [
      { name: 'Transfer money (ACID)', steps: ['cust>api POST /transfers ₹10,000 from A to B (MFA verified)', 'api>core forward', 'core<>ledger BEGIN; debit A ₹10,000 (balance ≥ 10,000 ✔); credit B ₹10,000; COMMIT / OK [t:db] [+Ledger: A −10,000 · B +10,000]', 'core>stream TransferPosted [t:event]', 'core>notify SMS to A and B', 'core>cust 200 · reference TRF-77120'] },
      { name: 'Card swipe scored for fraud', steps: ['cust>api card payment ₹82,000 abroad at 03:12', 'api>core authorize', 'core<>ledger hold ₹82,000 / OK [t:db]', 'core>stream CardAuth [t:event]', 'stream>fraud score [t:event]', '@fraud unusual country + time + amount → 0.94 [t:err]', '! The bank blocks the card and calls the customer to confirm.'] },
      {
        name: 'End-of-day interest accrual',
        steps: [
          'sched>eod 23:30 start EOD for 2026-12-03',
          'eod>batch split 50M accounts into 500 ranges, run in parallel',
          `@batch A: ₹50,000 × 3% ÷ 365 = ${rupee(accA)} [+Accruals today: A ${rupee(accA)}]`,
          `@batch B: ₹1,00,000 × 3% ÷ 365 + ₹1,50,000 × 3.5% ÷ 365 = ${rupee(accB)} [+Accruals today: B ${rupee(accB)}]`,
          `@batch FD: ₹5,00,000 × 7% ÷ 365 = ${rupee(fdDaily)} accrued (compounded quarterly) [+Accruals today: FD ${rupee(fdDaily)}]`,
          'batch>ledger post accrual entries (interest expense ↔ accrued interest payable) [t:db]',
          `! On the last day of the quarter the accrued sum is credited to each account, e.g. A gets about ${rupee(accA * 91)} for 91 days.`,
          'batch>s3 statements + regulatory reports [+Reports: EOD 2026-12-03]',
          'eod>sched EOD complete → open next business day',
        ],
      },
    ],
  },
  {
    id: 'ride', name: 'Ride-hailing like Uber / Ola', icon: '🚕', sector: 'Mobility & delivery', level: 'Advanced',
    summary: 'Drivers stream their location every few seconds into a geo index of hexagonal cells; a rider request looks up nearby cells, the matching service offers the trip to the best driver over a live connection.',
    story: [
      'Location updates are the biggest load: every active driver sends one every few seconds. They go through long-lived connections into a stream, and only the latest position is kept in memory.',
      'Uber indexes positions with H3, a grid of hexagonal cells. "Drivers near me" becomes a lookup of the rider’s cell and its neighbours instead of a distance calculation against every driver.',
      'Matching ranks nearby drivers by estimated time of arrival, then sends an offer to one driver at a time with a short timeout.',
      'Prices can surge per cell when demand exceeds supply. Trips, payments and receipts are ordinary durable records.',
    ],
    decisions: ['Keep the location firehose in memory (geo index), not in the main database.', 'Hexagonal cells for nearby search.', 'Push offers over WebSocket/MQTT.', 'Trips in a NoSQL table keyed by trip id; payments through an external provider.'],
    sources: [['Uber: H3 hexagonal hierarchical spatial index', 'https://www.uber.com/blog/h3/']],
    traffic: { dau: 1000000, rpu: 3000, peak: 2, spike: 1 },
    nodes: [
      N('drivers', 'users', 0, 15, 'Driver apps', { units: 0.95 }), N('riders', 'users', 0, 80, 'Rider apps', { units: 0.05 }), N('ws', 'ws', 25, 15, 'Real-time gateway', { option: 'iot-core', units: 5 }),
      N('stream', 'stream', 50, 15, 'Location stream', { units: 80 }), N('loc', 'worker', 75, 15, 'Location service', { option: 'lambda-w', units: 20 }), N('geo', 'geo', 100, 15, 'Geo index (H3 cells)', { units: 4 }),
      N('api', 'apigw', 25, 80, 'Rider API'), N('match', 'compute', 50, 80, 'Matching service', { units: 10, autoscale: true, maxUnits: 100 }),
      N('trips', 'nosql', 75, 80, 'Trips (DynamoDB)'), N('pay', 'external', 100, 80, 'Payments', { units: 20 }),
    ],
    edges: E('drivers>ws ws>stream stream>>loc loc>geo riders>api api>match match>geo*2 match>trips*2 match>ws*0.3 match>pay*0.1'),
    journeys: [
      { name: 'Driver location update', steps: ['drivers>ws MQTT publish {lat, lng, heading} every 4 s', 'ws>stream put record (partition = city) [t:event]', 'stream>loc batch of updates [t:event]', 'loc>geo GEOADD cell 8a2a1072b59ffff driver 77 (expires in 30 s) [+Cell 8a2a…: driver 77]'] },
      { name: 'Request a ride', steps: ['riders>api POST /rides pickup MG Road', 'api>match forward', 'match<>geo drivers in my cell + 6 neighbours / 9 drivers [ms 2]', '@match rank by ETA: driver 77 (3 min) [ms 10]', 'match<>trips create trip T-551 (status OFFERED) / OK [t:db]', 'match>ws offer to driver 77 (15 s timeout) [t:event]', 'ws>drivers offer T-551', '! Driver accepts → status ACCEPTED, rider sees the car moving in real time.'] },
    ],
  },
  {
    id: 'chat', name: 'Real-time chat like WhatsApp', icon: '💬', sector: 'Messaging', level: 'Advanced',
    summary: 'Phones keep a persistent connection to gateway servers; the chat service stores each message in the recipient’s inbox, delivers it instantly if they are online or wakes them with a push notification.',
    story: [
      'Each phone holds one long-lived connection. Gateway servers are optimized for huge numbers of mostly idle connections.',
      'A presence store (in memory) knows which gateway each user is connected to.',
      'Messages are written to the recipient’s inbox first (durable), then pushed. Delivery and read receipts flow back the same way.',
      'If the recipient is offline, a push notification through APNs/FCM wakes the app, which then syncs its inbox.',
      'With end-to-end encryption, servers only see ciphertext; media is uploaded encrypted to object storage and fetched through a CDN.',
    ],
    decisions: ['Persistent connections (WebSocket/MQTT) for instant delivery.', 'Store-and-forward inbox per user.', 'Presence in memory with TTL.', 'Push notifications for offline users.', 'Encrypted media in object storage behind a CDN.'],
    sources: [['WhatsApp encryption overview (technical whitepaper)', 'https://www.whatsapp.com/security/WhatsApp-Security-Whitepaper.pdf']],
    traffic: { dau: 50000000, rpu: 100, peak: 2, spike: 1 },
    nodes: [
      N('users', 'users', 0, 45, 'Phones'), N('ws', 'ws', 25, 45, 'Connection gateways', { units: 16 }), N('chat', 'compute', 50, 45, 'Chat service', { units: 50, autoscale: true, maxUnits: 1000 }),
      N('presence', 'cache', 50, 5, 'Presence (Redis)', { units: 6, hit: 0.99 }), N('msgs', 'nosql', 75, 45, 'Inboxes (per user)', { units: 8 }), N('push', 'notify', 100, 45, 'Push (APNs / FCM)', { units: 4 }),
      N('cdn', 'cdn', 25, 92, 'Media CDN', { hit: 0.8 }), N('s3', 'storage', 50, 92, 'Encrypted media (S3)'),
    ],
    edges: E('users>ws*0.9 users>cdn*0.1 ws>chat chat>presence*2 chat>msgs*2 chat>push*0.2 cdn>s3'),
    journeys: [
      { name: 'Message to an online friend', steps: ['users>ws send frame {to: ben, ciphertext} [t:secure]', 'ws>chat forward', 'chat<>msgs append to ben’s inbox / stored [t:db]', 'chat<>presence where is ben? / gateway 17 [t:cache] [ms 1]', 'chat>ws deliver to ben via gateway 17', 'ws>users ✓✓ delivered :: Typically well under a second end to end.'] },
      { name: 'Friend is offline', steps: ['users>ws send frame {to: dara}', 'ws>chat forward', 'chat<>msgs append to dara’s inbox / stored [t:db] [+Inbox dara: 1 unread]', 'chat<>presence dara online? / no', 'chat>push push notification (no message content) [t:event]', '! Dara’s phone wakes, connects and syncs the inbox.'] },
    ],
  },
  {
    id: 'url', name: 'URL shortener (classic interview)', icon: '🔗', sector: 'Web services', level: 'Intermediate',
    summary: 'Write once, read millions of times: short codes in DynamoDB, hot links in a cache and at the CDN, click analytics through a stream.',
    story: [
      'The read-to-write ratio is extreme (often 100:1 or more), so the design is all about fast, cheap reads.',
      'A short code is a base62 encoding of a unique id (from a counter or random with collision check).',
      'Redirects can be cached at the CDN (301 for permanent, 302 if you want every click counted at the origin).',
      'Click events go to a stream and on to analytics, never slowing the redirect.',
    ],
    decisions: ['Key-value storage by short code.', 'Cache + CDN for hot links.', 'Async click analytics.', 'Serverless compute: traffic is spiky.'],
    sources: [['System design primer', 'https://github.com/donnemartin/system-design-primer']],
    traffic: { dau: 10000000, rpu: 5, peak: 3, spike: 2 },
    nodes: [
      N('users', 'users', 0, 50, 'Clicks'), N('cdn', 'cdn', 25, 50, 'CloudFront', { hit: 0.6 }), N('api', 'apigw', 50, 50, 'API Gateway'), N('fn', 'compute', 75, 50, 'Redirect function', { option: 'lambda' }),
      N('cache', 'cache', 75, 8, 'Hot links cache', { hit: 0.95 }), N('db', 'nosql', 100, 8, 'Links (DynamoDB)'), N('clicks', 'stream', 75, 92, 'Click events', { units: 4 }), N('ana', 'warehouse', 100, 92, 'Click analytics', { option: 'athena' }),
    ],
    edges: E('users>cdn cdn>api api>fn fn>cache cache>db fn>clicks clicks>>ana'),
    journeys: [
      { name: 'Create a short link', steps: ['users>api POST /links {url: https://example.com/very/long}', 'api>fn invoke', '@fn id 1,000,000,007 → base62 "15FTGh"', 'fn<>db PutItem 15FTGh (condition: not exists) / OK [t:db] [+Links: 15FTGh → example.com/very/long]', 'fn>users 201 https://sho.rt/15FTGh'] },
      { name: 'Open a short link', steps: ['users>cdn GET /15FTGh', '@cdn MISS [t:warn]', 'cdn>api forward', 'api>fn invoke', 'fn<>cache GET 15FTGh / HIT [t:cache] [ms 1]', 'fn>clicks click event [t:event]', 'fn>users 302 Location: example.com/very/long'] },
    ],
  },
];

TEMPLATES.push(...MORE_TEMPLATES);

export function templateDesign(t: Template): Design {
  return { name: t.name, nodes: structuredClone(t.nodes), edges: structuredClone(t.edges), traffic: { ...t.traffic } };
}
