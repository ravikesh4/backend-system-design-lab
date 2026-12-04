/** Content of the interview prep hub: how to answer, company notes, numbers, cheat sheets, study path. */

export interface FrameworkStep {
  id: string;
  name: string;
  minutes: number;
  goal: string;
  do: string[];
  say: string[];
  write: string[];
  avoid: string[];
}

export const FRAMEWORK: FrameworkStep[] = [
  {
    id: "requirements",
    name: "Clarify requirements",
    minutes: 5,
    goal: "Agree on what you are building, for whom, and how well it must work. Everything later is judged against this list.",
    do: [
      'Ask who the users are and what they do. Turn the answers into 3 core functional requirements ("users can …"). Put the rest "below the line" out loud.',
      "Ask for scale and quality targets and write them as numbers: users per day, read/write ratio, latency target (p99), availability, durability, consistency needs.",
      "Ask about constraints: mobile or web, global or one region, existing systems, privacy or regulatory rules.",
      "Confirm the list with the interviewer before designing.",
    ],
    say: [
      "“Before I design anything, I want to make sure I build the right thing. Who uses this, and what are the two or three things they must be able to do?”",
      "“I’ll focus on posting, following and reading the feed, and treat search and ads as out of scope. Does that match what you want to see?”",
      "“For non-functional requirements: about 100M daily users, feed loads under 200 ms at p99, availability over consistency for the feed, but no lost posts.”",
    ],
    write: [
      "Functional: 3 bullets",
      "Out of scope: 2–3 bullets",
      "Non-functional: scale, latency, availability vs consistency, durability",
    ],
    avoid: [
      "Starting to draw boxes in the first minute",
      "A list of 12 features",
      "“It should be fast and scalable” without numbers",
    ],
  },
  {
    id: "estimate",
    name: "Estimate the scale",
    minutes: 4,
    goal: "Get the few numbers that change the design: requests per second at peak, storage growth, bandwidth, and whether data fits in memory.",
    do: [
      "Daily users × actions per user ÷ 86,400 ≈ average per second; × 2–5 for peak.",
      "Bytes per item × items per day × 365 × years × replication = storage.",
      "Round hard: 86,400 ≈ 100,000. Precision does not matter; the order of magnitude does.",
      "Say what each number means for the design: “4,000 writes per second is too much for one Postgres primary, so I will partition” or “1 TB of hot data fits in a Redis cluster”.",
    ],
    say: [
      "“Quick estimate so I can size things: 100M users × 10 reads a day is 1B reads, about 12,000 per second on average, maybe 40,000 at peak.”",
      "“That read rate tells me caching is essential; writes are 100× lower, so a sharded database is fine.”",
    ],
    write: [
      "QPS avg / peak (read and write)",
      "Storage per year",
      "Bandwidth",
      "Cache size",
    ],
    avoid: [
      "Ten minutes of arithmetic",
      "Numbers that you never use afterwards",
    ],
  },
  {
    id: "api",
    name: "Entities and API",
    minutes: 5,
    goal: "Name the core data and the interface. This makes the high-level design concrete and shows product thinking.",
    do: [
      "List the core entities (User, Post, Follow, Feed) with their key fields and ids.",
      "Write one endpoint per functional requirement: method, path, request, response. Include pagination (cursors) and idempotency keys where retries happen.",
      "Say how clients authenticate (token in a header) and that the user id comes from the token, not the body.",
      "For real-time features name the channel (WebSocket, SSE) and the events.",
    ],
    say: [
      "“POST /v1/posts with the text and media ids returns the post id. GET /v1/feed?cursor=… returns 20 posts and the next cursor.”",
    ],
    write: ["Entities with primary keys", "Endpoints: METHOD /path → response"],
    avoid: ["Full JSON schemas", "Spending long on naming"],
  },
  {
    id: "design",
    name: "High-level design",
    minutes: 12,
    goal: "A working end-to-end design that satisfies every functional requirement. Simple first, then scale it.",
    do: [
      "Walk one requirement at a time: draw the path of the request from the client through the services to the data and back.",
      "Pick storage per data type with a reason, and state the partition key and main indexes.",
      "Separate the write path from the read path when their scale or latency differs.",
      "Keep boxes meaningful: each one has a clear responsibility. Add caches, queues and CDNs where the numbers say you need them.",
      "Check in: “Does this cover what you wanted before I go deeper?”",
    ],
    say: [
      "“For posting: the client uploads the photo to object storage through a presigned URL, then calls the post service, which writes the post row and publishes a PostCreated event.”",
      "“I’m choosing Cassandra for posts because writes are heavy and access is by user id and time; the partition key is user_id, clustering by created_at.”",
    ],
    write: ["The diagram", "Storage choice + partition key next to each store"],
    avoid: [
      "Naming technologies without saying why",
      "Drawing 20 boxes before anything works",
      "One database for everything with no thought about its scale",
    ],
  },
  {
    id: "deep",
    name: "Deep dives",
    minutes: 12,
    goal: "Show depth on the two or three hardest parts. Tie each one to a non-functional requirement.",
    do: [
      "Pick the parts most likely to break: the hottest path, the hardest consistency problem, the biggest fan-out, the most expensive store.",
      "For each: state the problem with numbers, give two or three options, compare their trade-offs, choose one and say what you give up.",
      "Cover failure: what happens when a node, a zone or a dependency fails; retries, idempotency, timeouts, data loss (RPO) and recovery time (RTO).",
      "Let the interviewer steer: offer a choice of deep dives if they have not picked one.",
    ],
    say: [
      "“The hardest part is fan-out for accounts with millions of followers. Option one is fan-out on write… option two is on read… I’d use a hybrid with a threshold around 100k followers, because …”",
      "“If the cache cluster loses a node, those keys miss and hit the database. To protect it I’d use request coalescing and …”",
    ],
    write: [
      "Problem → options → choice → cost",
      "Failure cases and mitigations",
    ],
    avoid: [
      "Going deep on something easy",
      "Only one option with no trade-off",
      "Ignoring failures",
    ],
  },
  {
    id: "wrap",
    name: "Wrap up",
    minutes: 4,
    goal: "Show judgment: summarize, name the remaining risks and what you would do next.",
    do: [
      "Recap how the design meets each requirement in one sentence each.",
      "Name bottlenecks and how you would find them: metrics, alerts, load tests.",
      "Mention what you left out and how you would add it (search, analytics, multi-region).",
    ],
    say: [
      "“To summarize: reads are served from precomputed timelines in Redis, writes are durable in Cassandra before we acknowledge, and the hybrid fan-out keeps celebrity posts cheap. The next risk I’d look at is …”",
    ],
    write: ["3 bullets: risks and next steps"],
    avoid: ["Ending in the middle of a deep dive with no summary"],
  },
];

export const LEVELS: { level: string; titles: string; bar: string[] }[] = [
  {
    level: "Mid-level",
    titles: "SDE II · L4 · E4",
    bar: [
      "Delivers a working end-to-end design for the core requirements within the time.",
      "Knows the standard building blocks (load balancer, cache, queue, SQL vs NoSQL) and when to use them.",
      "Can go deeper on one or two parts with some prompting.",
    ],
  },
  {
    level: "Senior",
    titles: "SDE III · L5 · E5",
    bar: [
      "Drives the conversation without prompting and manages time.",
      "Quantifies decisions, compares options and explains trade-offs unprompted.",
      "Goes deep on the hardest parts and covers failure modes, consistency and operations (monitoring, deploys).",
    ],
  },
  {
    level: "Staff and above",
    titles: "Principal · L6+ · E6+",
    bar: [
      "Handles ambiguity: reframes the problem, finds what really matters for the business.",
      "Several viable designs with clear criteria for choosing; simplifies rather than adds.",
      "Thinks about evolution, cost, multi-region, team ownership and migration from the current system.",
    ],
  },
];

export const MISTAKES: string[] = [
  "Designing before agreeing on requirements, then solving a different problem.",
  "Listing technologies (“Kafka, Redis, Cassandra”) without saying what problem each solves.",
  "Estimating for ten minutes and never using the numbers.",
  "No partition key, no indexes, no data model: the database is a magic box.",
  "Only the happy path. No timeouts, retries, idempotency or what happens when a node dies.",
  "Over-engineering a small problem (microservices and Kafka for 100 users).",
  "Drawing in silence. Interviewers grade what you say.",
  "Not checking in, so you go deep on something the interviewer did not care about.",
  "Defending a choice instead of discussing its trade-off when challenged.",
];

export const RUBRIC: { area: string; checks: string[] }[] = [
  {
    area: "Problem navigation",
    checks: [
      "I asked clarifying questions and wrote 3 core functional requirements",
      "I quantified the non-functional requirements",
      "I prioritized and named what was out of scope",
    ],
  },
  {
    area: "Solution design",
    checks: [
      "My design handles every core requirement end to end",
      "I chose each data store with a reason and a partition key",
      "I separated read and write paths where their scale differs",
    ],
  },
  {
    area: "Technical depth",
    checks: [
      "I went deep on the hardest 2–3 parts with options and trade-offs",
      "I covered failure handling (timeouts, retries, idempotency, redundancy)",
      "I used my estimates to justify caching, sharding or queues",
    ],
  },
  {
    area: "Communication",
    checks: [
      "I talked through my reasoning while drawing",
      "I checked in with the interviewer at each step",
      "I summarized the design and its risks at the end",
    ],
  },
];

export interface CompanyNote {
  id: string;
  name: string;
  official: string[];
  reported: string[];
  themes: string[];
  tips: string[];
  sources: [string, string][];
}

export const COMPANIES: CompanyNote[] = [
  {
    id: "amazon",
    name: "Amazon / AWS",
    official: [
      "Amazon’s SDE III prep page says to expect at least one question on software systems design, and that you should ask questions to complete and validate your design.",
      "The objectives it lists for the design question: practicality, accuracy, efficiency, reliability, optimization and scalability.",
    ],
    reported: [
      "Candidates report Leadership Principles behavioral questions in every round, a Bar Raiser from outside the team in the loop, and design questions framed around customers and Amazon-like products.",
    ],
    themes: [
      "Shopping cart, orders and inventory",
      "Notification system",
      "Rate limiter",
      "Distributed cache or key-value store",
      "Recommendations",
      "Delivery tracking",
    ],
    tips: [
      "Start from the customer (“working backwards”): who uses it and what they need.",
      "Talk about operations: metrics, alarms, on-call, deployments with rollback. “Operational excellence” is a strong signal.",
      "Mention cost and trade-offs (frugality): why this instance type, why on-demand vs provisioned.",
      "Using AWS services is natural (DynamoDB, SQS, S3), but explain the concept behind each so it does not sound like name-dropping.",
    ],
    sources: [
      [
        "Amazon SDE III interview prep",
        "https://atoz.amazon/en-gb/jobs/hiring-process/interview-prep/software-development-engineer-iii",
      ],
      [
        "Amazon Leadership Principles",
        "https://atoz.amazon/en-us/discover/leadership-principles",
      ],
    ],
  },
  {
    id: "google",
    name: "Google",
    official: [
      "Google publishes an overview of its hiring process; the details below come from candidate reports.",
    ],
    reported: [
      "Candidates report system design rounds mainly from L5 (senior) up, with a general distributed-systems focus and sometimes an ML design variant, and a hiring committee that decides from the interviewers’ written feedback.",
      "Interviewers often expect designs from first principles rather than “use a managed cloud service”.",
    ],
    themes: [
      "Web crawler",
      "Search autocomplete",
      "YouTube or video upload",
      "Google Docs (collaborative editing)",
      "Maps or nearby search",
      "Distributed key-value store",
    ],
    tips: [
      "Be ready to explain internals: how the store replicates, how a cache shards, how consensus elects a leader.",
      "Quantify at large scale (billions of items) and reason about bottlenecks numerically.",
      "Clear written-style reasoning helps, because the committee reads the interviewer’s notes.",
    ],
    sources: [
      [
        "Google: how we hire",
        "https://www.google.com/about/careers/applications/how-we-hire/",
      ],
      [
        "IGotAnOffer: Google system design interview (candidate reports)",
        "https://igotanoffer.com/blogs/tech/google-system-design-interview",
      ],
    ],
  },
  {
    id: "meta",
    name: "Meta",
    official: [
      "Meta publishes a full-loop interview guide, written by its engineers and recruiters, describing the conversations in the loop.",
    ],
    reported: [
      "Candidates report design rounds next to coding and behavioral rounds, and are often offered either “system design” (infrastructure scale) or “product architecture” (APIs, data model, client-server flow and the user experience). The same questions can appear in both.",
      "Interviews are about 45 minutes, so time management matters.",
    ],
    themes: [
      "News feed",
      "Messenger or WhatsApp",
      "Live comments",
      "Instagram",
      "Top-K or trending",
      "Proximity (nearby friends, places)",
    ],
    tips: [
      "For product architecture spend more time on the API, data model, pagination and real-time updates; for system design, on scale, partitioning and consistency.",
      "Expect fan-out and hot-key questions for social products.",
      "Move fast: get a working design by the halfway point.",
    ],
    sources: [
      [
        "Meta full loop interview prep",
        "https://www.metacareers.com/swe-prep-onsite",
      ],
      [
        "Hello Interview: Meta system design vs product architecture",
        "https://www.hellointerview.com/blog/meta-system-vs-product-design",
      ],
    ],
  },
  {
    id: "microsoft",
    name: "Microsoft",
    official: [
      "Microsoft’s interview tips say the interview steps vary by role and the recruiter explains the format.",
    ],
    reported: [
      "Candidates report a loop of coding, design and behavioral interviews, with design weighted more at senior levels, and often a final “As Appropriate” interview with a senior leader.",
      "Teams building Azure and Microsoft 365 products often probe multi-tenant SaaS concerns.",
    ],
    themes: [
      "Chat or presence (Teams)",
      "File storage and sync (OneDrive)",
      "URL shortener",
      "Rate limiter",
      "Multi-tenant SaaS service",
      "Calendar or email",
    ],
    tips: [
      "Address multi-tenancy: data isolation per tenant, noisy neighbours, per-tenant limits.",
      "Mention regions, compliance (data residency) and identity (Entra ID / OAuth).",
      "Show collaboration: invite the interviewer’s input on trade-offs.",
    ],
    sources: [
      [
        "Microsoft careers: interview tips",
        "https://careers.microsoft.com/v2/global/en/hiring-tips/interview-tips",
      ],
      [
        "Prepfully: Microsoft software engineer guide (candidate reports)",
        "https://prepfully.com/interview-guides/microsoft-software-engineer-interview-guide",
      ],
    ],
  },
  {
    id: "netflix",
    name: "Netflix",
    official: [
      "Netflix publishes its culture memo: freedom and responsibility, “context not control”, informed captains making judgment calls, and “disagree then commit”.",
    ],
    reported: [
      "Candidates report mostly senior hiring, loops set by each team, recruiters asking them to read the culture memo, and an onsite that leans on system design and culture.",
    ],
    themes: [
      "Video streaming and CDN",
      "Recommendations and personalization",
      "Metrics and monitoring",
      "A/B testing platform",
      "Resilience under failure",
    ],
    tips: [
      "Talk about failure as normal: redundancy across regions, fallbacks, chaos testing, graceful degradation.",
      "Separate control plane and data plane for streaming.",
      "Bring real experience: what you built, what broke and what you learned.",
    ],
    sources: [
      ["Netflix culture", "https://jobs.netflix.com/culture"],
      [
        "Codemia: Netflix software engineer guide (candidate reports)",
        "https://codemia.io/guides/netflix-software-engineer",
      ],
    ],
  },
];

export const LATENCY: [string, string][] = [
  ["L1 cache reference", "0.5 ns"],
  ["Branch mispredict", "5 ns"],
  ["L2 cache reference", "7 ns"],
  ["Main memory reference", "100 ns"],
  ["Compress 1 KB (fast codec)", "10 µs"],
  ["Send 1 KB over 1 Gbps", "10 µs"],
  ["Random 4 KB read from SSD", "150 µs"],
  ["Read 1 MB sequentially from memory", "250 µs"],
  ["Round trip within a data center", "500 µs"],
  ["Read 1 MB sequentially from SSD", "1 ms"],
  ["Disk (HDD) seek", "10 ms"],
  ["Read 1 MB over a 1 Gbps network", "10 ms"],
  ["Read 1 MB sequentially from HDD", "30 ms"],
  ["Round trip California ↔ Netherlands", "150 ms"],
];

export const POWERS: [string, string, string][] = [
  ["2¹⁰", "thousand", "KB"],
  ["2²⁰", "million", "MB"],
  ["2³⁰", "billion", "GB"],
  ["2⁴⁰", "trillion", "TB"],
  ["2⁵⁰", "quadrillion", "PB"],
];

export const HANDY: [string, string][] = [
  ["Seconds in a day", "86,400 ≈ 10⁵"],
  ["Seconds in a month", "≈ 2.6 million"],
  ["Seconds in a year", "≈ 31.5 million ≈ 3 × 10⁷"],
  ["1 million requests per day", "≈ 12 per second"],
  ["100 million requests per day", "≈ 1,200 per second"],
  ["1 billion requests per day", "≈ 12,000 per second"],
  ["1 Gbps", "≈ 125 MB/s"],
  ["HD video stream", "≈ 5 Mbps ≈ 2.25 GB per hour"],
  ["Text post or tweet with metadata", "≈ 1 KB"],
  ["Photo (compressed)", "≈ 200 KB – 2 MB"],
];

export const NINES: [string, string, string][] = [
  ["99%", "3.65 days", "7.2 hours"],
  ["99.9%", "8.8 hours", "43.8 minutes"],
  ["99.95%", "4.4 hours", "21.9 minutes"],
  ["99.99%", "52.6 minutes", "4.4 minutes"],
  ["99.999%", "5.3 minutes", "26 seconds"],
];

/** Order-of-magnitude capacities for sizing. Quoted limits are AWS documentation values; the rest are planning figures. */
export const CAPACITY: [string, string, string][] = [
  [
    "App server (one instance, simple JSON API)",
    "≈ 1,000 – 10,000 req/s",
    "Depends on work per request; plan conservatively and load test",
  ],
  [
    "Redis / Valkey node",
    "≈ 100,000+ simple ops/s, < 1 ms",
    "Memory-bound; shard with cluster mode",
  ],
  [
    "PostgreSQL / MySQL primary",
    "thousands to tens of thousands of simple queries/s",
    "Writes lower than reads; add replicas for reads, shard for writes",
  ],
  [
    "DynamoDB partition",
    "3,000 read units and 1,000 write units per second",
    "AWS limit per partition; a table spreads over many partitions",
  ],
  [
    "S3 prefix",
    "3,500 writes and 5,500 reads per second",
    "AWS limit per prefix; spread keys over prefixes",
  ],
  [
    "Kafka partition",
    "≈ 10+ MB/s",
    "Partitions set parallelism; a cluster does millions of messages/s",
  ],
  [
    "SQS standard queue",
    "nearly unlimited throughput",
    "FIFO queues have lower limits and order per message group",
  ],
  [
    "WebSocket server",
    "≈ 10,000s to 100,000s of idle connections",
    "Memory and file descriptors are the limit",
  ],
];

export interface Sheet {
  id: string;
  title: string;
  intro: string;
  rows: string[][];
  head: string[];
}

export const SHEETS: Sheet[] = [
  {
    id: "datastore",
    title: "Choosing a data store",
    intro:
      "Start from the access pattern and the consistency you need, then pick the simplest store that fits.",
    head: ["You need", "Choose", "On AWS", "Why"],
    rows: [
      [
        "Transactions, joins, constraints (orders, payments, users)",
        "Relational DB",
        "RDS / Aurora PostgreSQL",
        "ACID, flexible queries; scale reads with replicas, writes with sharding",
      ],
      [
        "Key lookups at huge scale, predictable access",
        "Key-value / wide-column",
        "DynamoDB, Keyspaces",
        "Scales horizontally by partition key, single-digit ms",
      ],
      [
        "Write-heavy time-ordered data (messages, events)",
        "Wide-column",
        "Keyspaces (Cassandra), DynamoDB",
        "Partitioned writes scale out; range by partition + time. Cassandra's LSM engine makes writes sequential",
      ],
      [
        "Flexible nested objects (catalog)",
        "Document DB",
        "DocumentDB, DynamoDB",
        "Schema per item",
      ],
      [
        "Hot reads, sessions, counters, leaderboards",
        "In-memory store",
        "ElastiCache (Valkey/Redis), MemoryDB",
        "Sub-ms; sorted sets, TTLs, atomic ops",
      ],
      [
        "Full-text search, filters, ranking",
        "Search engine",
        "OpenSearch",
        "Inverted index",
      ],
      [
        "Files, images, video, backups",
        "Object storage",
        "S3",
        "Cheap, durable, unlimited; serve via CDN",
      ],
      [
        "Metrics and sensor data by time",
        "Time-series DB",
        "Timestream, Managed Prometheus",
        "Compression, downsampling, time windows",
      ],
      [
        "Relationships (social graph, fraud rings)",
        "Graph DB",
        "Neptune",
        "Multi-hop traversals",
      ],
      [
        "Analytics over large history",
        "Warehouse / lake",
        "Redshift, S3 + Athena",
        "Columnar scans, aggregates",
      ],
      [
        "Similarity search over embeddings",
        "Vector index",
        "OpenSearch, Aurora pgvector, S3 Vectors",
        "Approximate nearest neighbours",
      ],
    ],
  },
  {
    id: "messaging",
    title: "Queue vs pub/sub vs stream",
    intro:
      "All three decouple producers from consumers. They differ in who gets each message and how long it is kept.",
    head: ["", "Queue", "Pub/sub topic", "Log / stream"],
    rows: [
      [
        "Who gets a message",
        "One consumer",
        "Every subscriber gets a copy",
        "Every consumer group reads all of it",
      ],
      [
        "After processing",
        "Deleted",
        "Gone after delivery",
        "Kept for the retention period; replayable",
      ],
      [
        "Ordering",
        "None (standard) or per group (FIFO)",
        "None",
        "Per partition (by key)",
      ],
      [
        "Typical use",
        "Background jobs, work distribution",
        "Fan-out of an event to many services",
        "Event pipelines, analytics, CDC, event sourcing",
      ],
      ["AWS", "SQS", "SNS, EventBridge", "Kinesis, MSK (Kafka)"],
    ],
  },
  {
    id: "consistency",
    title: "Consistency models",
    intro:
      "Say which guarantee each piece of data needs. Strong everywhere is slow; eventual everywhere is buggy.",
    head: ["Model", "Guarantee", "Example where it fits"],
    rows: [
      [
        "Strong (linearizable)",
        "Every read sees the latest committed write",
        "Balances, inventory, seat holds, locks",
      ],
      [
        "Read-your-writes",
        "You always see your own changes",
        "Profile edits, posting a comment",
      ],
      [
        "Monotonic reads",
        "You never see time go backwards",
        "Scrolling a feed across replicas",
      ],
      [
        "Causal",
        "Effects are seen after their causes",
        "A reply appears after the message it answers",
      ],
      [
        "Eventual",
        "Replicas converge if writes stop",
        "Like counts, follower counts, view counts",
      ],
    ],
  },
  {
    id: "caching",
    title: "Caching",
    intro: "Where to cache, how to keep it fresh, and what goes wrong.",
    head: ["Topic", "Options", "Notes"],
    rows: [
      [
        "Where",
        "Browser, CDN, API gateway, app memory, distributed cache, database buffer",
        "Closer to the user saves more but is harder to invalidate",
      ],
      [
        "Read patterns",
        "Cache-aside, read-through, refresh-ahead",
        "Cache-aside is the default",
      ],
      [
        "Write patterns",
        "Write-through, write-behind (write-back), write-around",
        "Write-behind is fast but can lose data",
      ],
      [
        "Freshness",
        "TTL, delete on write, CDC-driven invalidation, versioned keys",
        "Always keep a TTL as a safety net",
      ],
      ["Eviction", "LRU, LFU, TTL-based", "Size for the working set"],
      [
        "Problems",
        "Stampede, penetration, hot key, avalanche (mass expiry)",
        "Coalescing, negative caching, local caches, TTL jitter",
      ],
    ],
  },
  {
    id: "patterns",
    title: "Recurring patterns",
    intro:
      "Most questions are combinations of a few patterns. Recognize them and you know which tools to reach for.",
    head: ["Pattern", "Shows up in", "Techniques"],
    rows: [
      [
        "Scaling reads",
        "Feeds, product pages, URL redirects",
        "Cache, CDN, read replicas, denormalized read models, precomputation",
      ],
      [
        "Scaling writes",
        "Likes, clicks, metrics, chat",
        "Sharding by key, LSM stores, batching, write-behind, queues",
      ],
      [
        "Real-time updates",
        "Chat, live comments, ride tracking, docs",
        "WebSocket/SSE, pub/sub between servers, presence registry",
      ],
      [
        "Long-running tasks",
        "Video transcoding, reports, crawling",
        "Queue + workers, status polling or callbacks, retries, DLQ",
      ],
      [
        "Contention",
        "Tickets, flash sales, last item in stock",
        "Conditional writes, row locks, holds with expiry, waiting room",
      ],
      [
        "Large blobs",
        "Photos, videos, files",
        "Presigned upload to object storage, chunking, multipart, CDN",
      ],
      [
        "Multi-step processes",
        "Checkout, payments, onboarding",
        "Sagas, workflow engines, outbox, idempotency",
      ],
      [
        "Proximity",
        "Nearby drivers, restaurants, friends",
        "Geohash, quadtree, H3 cells, Redis GEO",
      ],
      [
        "Counting and top-K at scale",
        "Trending, ad clicks, leaderboards",
        "Stream aggregation with windows, Count-Min sketch, sorted sets",
      ],
      [
        "Unique IDs",
        "Every write-heavy system",
        "Snowflake-style ids, UUIDv7, ranges from a ticket server",
      ],
    ],
  },
  {
    id: "tradeoffs",
    title: "Trade-offs to name out loud",
    intro:
      "Interviewers listen for these. State the choice, the reason and the cost.",
    head: ["Trade-off", "Choose the first when", "Choose the second when"],
    rows: [
      [
        "Consistency vs availability",
        "Wrong data costs money or safety",
        "Stale data is acceptable and uptime matters more",
      ],
      [
        "Latency vs throughput",
        "Users wait on it",
        "Batch work where total volume matters",
      ],
      [
        "Push (fan-out on write) vs pull (on read)",
        "Reads dominate and fan-out is bounded",
        "Fan-out is huge (celebrities) or rarely read",
      ],
      [
        "Sync vs async",
        "The user needs the result now",
        "Work can finish later; you want resilience to spikes",
      ],
      [
        "Normalize vs denormalize",
        "Writes and correctness dominate",
        "Hot reads need one lookup",
      ],
      [
        "SQL vs NoSQL",
        "Relations, transactions, ad-hoc queries",
        "Known key-based access at very large scale",
      ],
      [
        "Monolith vs microservices",
        "Small team, early product",
        "Many teams, different scaling needs",
      ],
      [
        "Batch vs stream",
        "Daily reports, cheap and simple",
        "Results needed within seconds",
      ],
      [
        "Managed vs self-hosted",
        "Small team, faster delivery",
        "Special needs, very large scale cost",
      ],
    ],
  },
  {
    id: "reliability",
    title: "Failure handling checklist",
    intro: "Run through this in every deep dive about reliability.",
    head: ["Concern", "What to say"],
    rows: [
      [
        "A server dies",
        "Stateless servers behind a load balancer with health checks, in 2–3 Availability Zones",
      ],
      [
        "A database node dies",
        "Replicas with automatic failover; know your RPO (data loss) and RTO (downtime)",
      ],
      [
        "A dependency is slow",
        "Timeouts, circuit breaker, fallback, bulkheads",
      ],
      [
        "A request is retried",
        "Idempotency keys, conditional writes, dedupe on event id",
      ],
      [
        "A traffic spike",
        "Autoscaling, queues to absorb, rate limits, load shedding, waiting room",
      ],
      [
        "A region fails",
        "Backups in another region; warm standby or active-active with DNS failover",
      ],
      [
        "Bad deploy",
        "Canary or blue-green with automatic rollback on alarms; feature flags",
      ],
      [
        "Data corruption or deletion",
        "Point-in-time recovery, versioning, immutable backups",
      ],
      [
        "Knowing it happened",
        "Metrics, logs, traces, SLO-based alerts, dashboards",
      ],
    ],
  },
  {
    id: "security",
    title: "Security checklist",
    intro: "A minute on security in the wrap-up shows maturity.",
    head: ["Area", "What to cover"],
    rows: [
      ["Authentication", "OIDC/OAuth, short-lived tokens, MFA"],
      [
        "Authorization",
        "Check on every request on the server; tenant filters in queries",
      ],
      [
        "Data",
        "TLS in transit, encryption at rest (KMS), minimal personal data, retention rules",
      ],
      ["Secrets", "In a secrets manager, rotated, never in code or logs"],
      ["Abuse", "Rate limits, WAF, bot protection, input validation"],
      ["Audit", "Immutable audit logs for sensitive actions"],
    ],
  },
  {
    id: "ml-design",
    title: "ML system design",
    intro:
      "An ML round follows the same order every time: frame, measure, get labels and features, model, serve, evaluate, monitor. Say the trade-off at each step.",
    head: ["Step", "Decide", "Typical choices", "Common mistake"],
    rows: [
      ["Frame the problem", "What is predicted, for whom, and what action uses it", "Ranking (score items), classification (fraud yes/no), regression (delivery time)", "Optimizing a proxy (clicks) that does not match the goal (satisfaction)"],
      ["Metrics", "Offline metric for model quality, online metric for the business, guardrails", "AUC, log loss, PR-AUC, recall@k, NDCG offline; watch time, conversion, retention online", "Accuracy on imbalanced data; no guardrails (dislikes, latency, revenue)"],
      ["Labels", "Where labels come from and how late they arrive", "Implicit (clicks, watches), explicit (ratings, surveys), human review, chargebacks", "Label leakage; ignoring delays (fraud labels take weeks)"],
      ["Features", "User, item, context and cross features; batch vs real-time", "Counts with time windows, embeddings, recency; online feature store", "Training-serving skew; using future data in training"],
      ["Candidate generation", "How to narrow millions of items to hundreds", "Two-tower embeddings + ANN index, co-visitation, popular and fresh lists", "Single source: no diversity or cold-start coverage"],
      ["Ranking model", "Start simple, then justify complexity", "Logistic regression → gradient-boosted trees → deep multi-task networks", "Jumping to deep learning without a baseline"],
      ["Re-ranking", "Rules after the model", "Remove seen or blocked, diversity, freshness, exploration slots", "Hiding business rules inside the model"],
      ["Training", "Data window, frequency, reproducibility", "Daily or hourly retraining, point-in-time joins, versioned data and code", "Training on all history equally when behaviour drifts"],
      ["Serving", "Online vs batch, latency budget", "Batch precompute, online model server with batching, hybrid", "Calling a heavy model for every one of 50M items"],
      ["Evaluation", "How a new model gets to production", "Offline replay → shadow → canary → A/B test", "Trusting offline gains without an A/B test"],
      ["Monitoring", "What tells you the model is failing", "Feature drift, prediction distribution, delayed accuracy, business metrics", "Only monitoring latency and errors"],
      ["Cold start", "New users and new items", "Popular by segment, onboarding questions, content embeddings, exploration", "Never showing new items, so they never get data"],
    ],
  },
];

/** Core concepts and the labs that demonstrate them. Lab ids are checked by the smoke test. */
export const CONCEPTS: {
  group: string;
  items: { name: string; labs: string[]; why: string }[];
}[] = [
  {
    group: "Fundamentals",
    items: [
      {
        name: "What happens on a request (DNS, TCP, TLS, HTTP)",
        labs: ["request-lifecycle", "https-mitm"],
        why: "Asked as a warm-up; shows where latency comes from.",
      },
      {
        name: "API design: REST, GraphQL, gRPC, pagination",
        labs: ["rest-crud", "graphql-vs-rest", "grpc", "pagination"],
        why: "Every design has an API step.",
      },
      {
        name: "Idempotency and webhooks",
        labs: ["idempotency", "webhooks"],
        why: "Retries happen everywhere; payments depend on this.",
      },
      {
        name: "Load balancing and reverse proxies",
        labs: ["load-balancing", "reverse-proxy"],
        why: "The first box after DNS in most designs.",
      },
    ],
  },
  {
    group: "Data",
    items: [
      {
        name: "Indexes, transactions, isolation, locking",
        labs: ["sql-indexes", "transactions", "race-conditions"],
        why: "Correctness and speed of the main database.",
      },
      {
        name: "Replication, failover and read-your-writes",
        labs: ["replication"],
        why: "How reads scale and what lag breaks.",
      },
      {
        name: "Sharding and consistent hashing",
        labs: ["sharding"],
        why: "How writes and storage scale.",
      },
      {
        name: "CAP, PACELC and consistency choices",
        labs: ["cap-theorem"],
        why: "Asked in almost every distributed design.",
      },
      {
        name: "SQL vs NoSQL and data modeling",
        labs: ["sql-vs-nosql", "normalization", "n-plus-one"],
        why: "Picking and modeling the store.",
      },
      {
        name: "Schema changes without downtime",
        labs: ["migrations"],
        why: "Senior follow-up on evolving systems.",
      },
    ],
  },
  {
    group: "Caching and delivery",
    items: [
      {
        name: "Cache-aside, eviction, stampede",
        labs: ["cache-aside", "cache-eviction", "cache-stampede"],
        why: "The main tool for scaling reads.",
      },
      {
        name: "HTTP caching and CDNs",
        labs: ["http-caching", "cdn"],
        why: "Static and media delivery at scale.",
      },
    ],
  },
  {
    group: "Asynchronous processing",
    items: [
      {
        name: "Queues, retries, DLQ",
        labs: ["message-queue"],
        why: "Long-running work and spike absorption.",
      },
      {
        name: "Kafka and event streams",
        labs: ["kafka"],
        why: "Pipelines, fan-out, analytics.",
      },
      {
        name: "Sagas, outbox, event sourcing, CQRS",
        labs: ["saga", "event-sourcing"],
        why: "Consistency across services.",
      },
    ],
  },
  {
    group: "Reliability",
    items: [
      {
        name: "Rate limiting",
        labs: ["rate-limiting"],
        why: "A classic question on its own.",
      },
      {
        name: "Timeouts, retries, circuit breakers, backpressure",
        labs: ["retries-backoff", "circuit-breaker", "backpressure"],
        why: "Failure handling in every deep dive.",
      },
      {
        name: "Observability and SLOs",
        labs: ["observability"],
        why: "How you know the system works.",
      },
      {
        name: "Deployments and containers",
        labs: ["ci-cd", "kubernetes", "serverless"],
        why: "Operations questions, especially at Amazon.",
      },
    ],
  },
  {
    group: "Distributed systems internals",
    items: [
      {
        name: "Unique ID generation (Snowflake, UUIDv7)",
        labs: ["unique-ids"],
        why: "A classic question and a building block of every write path.",
      },
      {
        name: "Quorums, hinted handoff, read repair, conflicts",
        labs: ["quorum-kv"],
        why: "How Dynamo-style key-value stores stay available.",
      },
      {
        name: "Consensus and leader election (Raft)",
        labs: ["raft"],
        why: "Behind etcd, ZooKeeper, Kafka KRaft and distributed SQL.",
      },
      {
        name: "Distributed locks and fencing tokens",
        labs: ["distributed-lock"],
        why: "Schedulers, singleton jobs, contention.",
      },
      {
        name: "Two-phase commit vs sagas",
        labs: ["two-phase-commit", "saga"],
        why: "Transactions across services or shards.",
      },
      {
        name: "Multi-region, RPO and RTO",
        labs: ["multi-region"],
        why: "Senior follow-up on availability.",
      },
      {
        name: "Collaborative editing (OT, CRDT)",
        labs: ["collab-editing"],
        why: "Google Docs-style questions.",
      },
    ],
  },
  {
    group: "Data processing and storage engines",
    items: [
      {
        name: "Bloom filters, Count-Min sketch",
        labs: ["bloom-filter"],
        why: "Dedupe at scale, top-K, cache penetration.",
      },
      {
        name: "Stream processing: windows, watermarks, exactly-once",
        labs: ["stream-processing"],
        why: "Ad clicks, metrics, trending.",
      },
      {
        name: "Geospatial indexing (geohash, quadtree, H3)",
        labs: ["geo-index"],
        why: "Uber, Yelp, nearby friends.",
      },
      {
        name: "B-tree vs LSM tree",
        labs: ["lsm-tree"],
        why: "Why some stores are write-optimized.",
      },
    ],
  },
  {
    group: "Product features",
    items: [
      {
        name: "Real-time: polling, SSE, WebSockets",
        labs: ["realtime"],
        why: "Chat, live updates, tracking.",
      },
      {
        name: "Search and inverted indexes",
        labs: ["full-text-search"],
        why: "Search boxes, autocomplete.",
      },
      {
        name: "Auth: sessions, JWT, OAuth, RBAC",
        labs: ["session-cookies", "jwt", "oauth-oidc", "rbac"],
        why: "Every product has users.",
      },
      {
        name: "Web security basics",
        labs: ["sql-injection", "xss-csp", "cors", "csrf"],
        why: "Wrap-up and follow-up questions.",
      },
      {
        name: "AI features: RAG, tool calling, streaming",
        labs: ["rag", "llm-tools-streaming"],
        why: "Increasingly common in new questions.",
      },
    ],
  },
];

export const STUDY_PLAN: { week: string; focus: string; tasks: string[] }[] = [
  {
    week: "Week 1",
    focus: "Foundations and the framework",
    tasks: [
      "Read “How to answer” and the estimation page; do three estimates with the calculator.",
      "Run the Fundamentals, Data and Caching labs; answer their interview questions out loud.",
      "Open the web app and URL shortener examples in the studio and raise traffic until they break.",
    ],
  },
  {
    week: "Week 2",
    focus: "Distributed systems and async processing",
    tasks: [
      "Run the Asynchronous processing and Reliability labs, plus the Distributed systems labs.",
      "Study the cheat sheets: data stores, messaging, consistency, patterns.",
      "Do flashcards daily until most are “got it”.",
    ],
  },
  {
    week: "Week 3",
    focus: "Classic questions",
    tasks: [
      "Work through the Easy and Medium questions in the question bank; write your own answer before reading the reference.",
      "Do two timed practice sessions per day; review with the rubric.",
    ],
  },
  {
    week: "Week 4",
    focus: "Hard questions and your target companies",
    tasks: [
      "Work through the Hard questions; focus on deep dives and failure handling.",
      "Read the company notes for your targets and practice their common themes.",
      "Do full 45-minute mocks with a friend; ask them to interrupt with follow-up questions.",
    ],
  },
];
