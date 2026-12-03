# Backend Lab

See backend concepts working, step by step, in your browser. Each lab is a small
live system (browser, API, Redis, database, queues, services…) drawn as a
diagram. You click an action, the lab runs real logic, and every message,
query and state change is recorded so you can replay it slowly, step through
it, or jump to any point.

64 labs: 53 cover 106 topics from the
[roadmap.sh backend roadmap](https://roadmap.sh/backend) (topic list taken from
the roadmap's source repo, `roadmaps/backend/content`), and 11 more cover the distributed
systems and data processing topics that system design interviews ask about. Every lab ends
with interview questions and model answers.

## Cloud services section

Switch the sidebar to **☁️ Cloud services** (or open `#/cloud`). It covers 294 services:
every service in the AWS overview whitepaper plus recent launches (262 from AWS), and 32
services from Azure and Google Cloud that AWS does not have in the same form.

- **Every service page** has an animated flow you can play, step and slow down, the scale
  rating (🟢 great fit, 🟠 works with caveats, 🔴 poor fit for small / medium / large scale,
  plus operations effort), when to use and avoid it, alternatives with what changes if you
  switch, the Azure and Google Cloud equivalents, the pricing model and lifecycle status.
- **Compare pages** (click a category heading) list every service in a category side by side
  with a short guide on how to choose.
- **Hands-on labs (⚙️)** run real logic: S3 versioning/lifecycle/presigned URLs, IAM policy
  evaluation, VPC packet routing, DynamoDB capacity and throttling, SQS visibility timeouts and
  DLQs, Route 53 routing policies.
- Retired services and ones closed to new customers stay in the list, marked, with what to use
  instead. Sources and the full design are in [`docs/cloud-spec.md`](docs/cloud-spec.md).

## System Design Studio

Open **🧱 System Design Studio** at the top of the cloud sidebar (or `#/cloud/studio`) to
combine services into a complete system and test it with traffic.

- **25 real-world examples**: static site on S3 + CloudFront, web app, Instagram/Facebook feed,
  Netflix streaming, IRCTC Tatkal booking, shopping flash sale, Stripe/Razorpay payment gateway,
  core banking with daily interest, Uber-style ride-hailing, WhatsApp-style chat, URL shortener,
  rate limiter, notification system, web crawler, search autocomplete, YouTube, Dropbox,
  Google Docs, Yelp-style nearby search, metrics monitoring, ad click aggregation, job scheduler,
  AI chat assistant, online code judge and gaming leaderboard.
  Each has the story of how it works, the key decisions, sources and animated request journeys.
- **Guided setup**: answer six dropdown questions (what you build, users per day, traffic pattern,
  priority, team experience, how to run the code) and get a design sized for that traffic, with
  the reason for every choice.
- **Editor**: drag blocks onto the canvas, drag the `+` on a block to another block to connect
  them, click anything to change it. Undo with ⌘Z / Ctrl+Z, save designs in the browser.
- **Traffic and results**: set users per day, requests per user, the busy hour and events such as
  a sale or the Tatkal opening. See requests per second, response time, failed requests, time in
  the waiting room, monthly cost, the load on every block, and advice with one-click fixes.
- **Watch it run**: animated traffic at peak, one request through your design, the example
  journeys, and a deployment. **How to deploy this design on AWS** lists the build steps and
  commands (for example `aws s3 sync` + CloudFront invalidation for a static site).
- **Beginner / Pro** switches between plain-language status and full numbers.

The numbers come from a capacity model with rounded us-east-1 prices: good for comparing designs
and finding bottlenecks, not for budgeting. Details and sources: [`docs/studio-spec.md`](docs/studio-spec.md).

## Interview prep

Switch the sidebar to **🎤 Interview prep** (or open `#/interview`) to prepare for system design
interviews at Amazon/AWS, Google, Meta, Microsoft, Netflix and similar companies.

- **Start here**: a 4-week study path and a map of every concept to the lab that demonstrates it.
- **How to answer**: the six steps of a 45-minute interview with timings, what to do, what to say,
  what to write on the board, what to avoid, what each level (mid, senior, staff) must show, and a
  self-review rubric.
- **Estimation**: latency numbers, conversions, availability nines, rough capacities, a calculator
  that turns users into requests per second, storage, bandwidth, cache size and servers (showing
  the arithmetic), and an availability calculator for chains of components.
- **Cheat sheets**: choosing a data store, queue vs pub/sub vs stream, consistency models, caching,
  recurring patterns, trade-offs, failure handling and security.
- **Company notes**: what each company publishes about its interviews, kept separate from what
  candidates report, with sources and links from common themes to walkthroughs.
- **Question bank**: 36 questions (URL shortener to stock exchange) with clarifying questions,
  requirements, computed estimates, entities and API, high-level design, deep dives with options
  and the choice, follow-up questions and notes, linked to labs and studio examples.
- **Practice**: a timed mock interview with a notes box per step (saved in the browser), then the
  reference answer and the rubric.
- **Flashcards**: every interview question from the labs, the question bank and the cloud
  categories, with simple spaced repetition.
- **Q&A everywhere**: every lab, every cloud service and every cloud category page ends with
  interview questions whose answers stay hidden until you reveal them.

The research, gap analysis and task list are in [`docs/interview-plan.md`](docs/interview-plan.md).

## Run it

Node 20.19+ is required.

```sh
cd backend-lab
npm install
npm run dev        # http://localhost:5180
```

Other scripts:

| Command             | What it does                                                                                                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`     | Typecheck and build a static site into `dist/`                                                                                                                                                                                                                                                                 |
| `npm run smoke`     | Runs every action of every backend lab and every cloud service scenario, under every select setting, in Node, and checks that nothing throws, every packet points at a real node, and every lab has a complete explanation. Also simulates every studio example and all 5,940 guided-setup answer combinations, and checks every interview question, link and Q&A set |
| `npm run typecheck` | TypeScript only                                                                                                                                                                                                                                                                                                |

## How to use a lab

1. Pick a lab in the sidebar (or search: "redis", "jwt", "kafka").
2. Change **Lab settings** on the right (TTL, strategy, algorithm…). Settings marked ↺ reset the lab.
3. Click an **Action**. The diagram animates each message between nodes.
4. Use the player: **Replay**, **◀ / ▶|** to step (or ← / → keys), **space** to pause,
   speed **0.25× to 8×**, or tick **pause each step** to stop after every step.
   Click any tick on the bar or any row in the **Timeline** to jump there.
5. The **State** panels (DB tables, Redis keys with live TTL countdowns, queues,
   metrics) show the state at the current step. Rows that just changed are highlighted.
   While replaying, the clock is frozen; at the end you are back to **LIVE**.
6. **⏩ +10 s / +60 s** moves the lab clock forward so you can watch keys,
   sessions and tokens expire without waiting. **Live events** shows background
   activity (expiry, replica catch-up, workers).
7. **Run history** lets you replay any earlier run of the lab.
8. **Read the explanation:** click **📖 How it works** (top right) or scroll down. Each lab
   explains the idea in plain words, how it works step by step, what to notice, common
   mistakes, key terms, the components in the diagram, and where it is used in real systems.
9. **Click any box** on the diagram to see what that component is and what it does in this lab.

The cache example from the request is lab 20, **Redis cache in front of a database**:
POST a product (written to the SQL table), GET it (MISS → database → stored in
Redis with a TTL), GET again (HIT from Redis, the database query count does not
change), wait for the TTL to run out and GET again (MISS), or switch the write
strategy to see invalidation, write-through and the stale-data bug.

## What is real and what is simulated

Everything runs in the browser; no Docker, Redis or Postgres install is needed.

- **Real:** SQL runs on real SQLite (sql.js, WebAssembly): queries, constraints,
  transactions and rollbacks, `EXPLAIN QUERY PLAN`, index timings, and SQL
  injection (including `DROP TABLE`). Hashing (SHA-256, PBKDF2), HMAC webhook
  signatures, JWT signing/verification and AES-GCM encryption use WebCrypto.
  Rate-limit counters, cache TTLs, eviction, consistent hashing, protobuf
  encoding, inverted-index search and cosine similarity are real algorithms.
- **Simulated:** the network, latencies (shown as "+ms" per step), other
  machines (replicas, shards, Kafka partitions, pods, CDN edges), and outside
  services (payment providers, Google OAuth, LLMs). Redis is an in-memory
  implementation of the commands the labs use. The RAG lab uses a toy
  word-count embedding instead of a neural model.

## Plan: roadmap coverage

The roadmap topics were grouped into the sidebar categories below, in roadmap
order. Each lab lists the roadmap topics it demonstrates.

### Internet

| #   | Lab                              | What you can do                                                             | Roadmap topics                                                                                                                       |
| --- | -------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | What happens when you open a URL | Open https://<domain>/ · Clear browser DNS cache · Close open connections   | How does the internet work?, What is HTTP?, What is Domain Name?, DNS and how it works?, HTTPS, SSL/TLS, Browsers and how they work? |
| 2   | HTTP vs HTTPS on public Wi-Fi    | Log in over HTTP · Log in over HTTPS · Attacker presents a fake certificate | HTTPS, SSL/TLS, Web Security                                                                                                         |

### APIs

| #   | Lab                                            | What you can do                                                                                                                                                 | Roadmap topics                                                       |
| --- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 3   | REST API: CRUD, status codes, validation       | POST /users · GET /users · GET /users/:id · PATCH /users/:id · DELETE /users/:id · DELETE /users (whole collection)                                             | REST, JSON APIs, What is HTTP?, Open API Specs, Relational databases |
| 4   | GraphQL vs REST: round trips and over-fetching | Load profile screen via REST · Load profile screen via GraphQL                                                                                                  | GraphQL, REST, JSON APIs                                             |
| 5   | gRPC + Protobuf vs JSON                        | Reserve via REST + JSON · Reserve via gRPC + Protobuf · Server streaming: WatchStock                                                                            | gRPC, JSON APIs, Microservices                                       |
| 6   | Pagination: OFFSET vs cursor                   | Offset: next page · Cursor: next page · A new post is published · Offset: jump to page 450 · Cursor: deep page (after id 510) · Start over at page 1            | JSON APIs, Profiling Performance, Database Indexes                   |
| 7   | Idempotency keys: safe retries for payments    | Pay ₹500, response is lost, app retries · Pay ₹500 (normal)                                                                                                     | REST, Failure modes, Redis                                           |
| 8   | Webhooks: signatures, retries, duplicates      | Payment succeeds → provider sends webhook · Provider delivers the same event again · Provider runs its scheduled retries · Attacker sends a forged "paid" event | Integration Patterns, API Security Best Practices, Failure modes     |

### Databases

| #   | Lab                                           | What you can do                                                                                                               | Roadmap topics                                                        |
| --- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 9   | Database indexes: scan vs B-tree lookup       | Find user by email · CREATE INDEX on email · DROP the email index · Count users by city and age · CREATE INDEX on (city, age) | Database Indexes, Profiling Performance, Relational databases, SQLite |
| 10  | Transactions & ACID: the bank transfer        | Transfer money                                                                                                                | Transactions, ACID, Relational databases                              |
| 11  | Race conditions: two withdrawals at once      | Withdraw ₹80 from both devices at once · Reset balance to ₹100                                                                | Transactions, Failure modes, ACID                                     |
| 12  | The N+1 query problem (ORMs)                  | GET /posts (with author names)                                                                                                | N+1 Problem, ORMs, Profiling Performance                              |
| 13  | Normalization & update anomalies              | Asha changes her email (app updates the latest order) · Update every copy (denormalized fix) · Load Asha’s orders             | Normalization, Relational databases                                   |
| 14  | Schema migrations                             | migrate up (next pending) · migrate latest (all pending) · rollback last migration · Run a broken migration                   | Migrations, Relational databases, CI / CD                             |
| 15  | Replication: primary, replicas, lag, failover | UPDATE profile name · Read profile name · Primary crashes → failover · Bring crashed node back as replica                     | Data Replication, Scaling Databases, Failure modes                    |
| 16  | Sharding: hash mod N vs consistent hashing    | Insert one user · Insert 12 users · Look up a user · Add a shard (rebalance)                                                  | Sharding Strategies, Scaling Databases                                |
| 17  | Connection pooling                            | Send 6 requests at once                                                                                                       | Profiling Performance, Scaling Databases, PostgreSQL                  |
| 18  | CAP theorem: a network partition              | Book a seat via node A · Book a seat via node B · Read seats via node B · ✂ Cut the network · Heal the network                | CAP Theorem, Data Replication, Failure modes                          |
| 19  | SQL vs document database (MongoDB)            | Load order 1001 from SQL · Load order 1001 from MongoDB · Rename product P1 in both · Units sold per product (analytics)      | NoSQL databases, MongoDB, Relational databases, PostgreSQL            |

### Caching

| #   | Lab                                    | What you can do                                                                                                                                    | Roadmap topics                                            |
| --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 20  | Redis cache in front of a database     | GET /products/:id · GET /products (list) · POST /products (create) · PUT /products/:id (change price) · DELETE /products/:id · Run a Redis command | Caching, Redis, Server side caching, Relational databases |
| 21  | Cache eviction: LRU, LFU, FIFO         | GET one key · Run an access pattern                                                                                                                | Caching, Redis, Memcached                                 |
| 22  | Cache stampede (thundering herd)       | Hot key expires + 4 users request it · Warm the cache (SET trending EX 60)                                                                         | Caching, Redis, Failure modes                             |
| 23  | HTTP caching: Cache-Control, ETag, 304 | Browser: GET resource · Server: publish new version                                                                                                | HTTP Caching, Client side caching, What is HTTP?          |
| 24  | CDN edge caching                       | Request a file · Deploy a new version to origin · Purge the CDN (all edges)                                                                        | CDN, Caching, What is hosting?                            |

### Authentication

| #   | Lab                                                | What you can do                                                                                                   | Roadmap topics                                           |
| --- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 25  | Password hashing: plaintext vs SHA vs bcrypt-style | Sign up · Log in · 💥 Database leaks: attacker cracks it                                                          | bcrypt, scrypt, SHA, MD5, Web Security                   |
| 26  | HTTP Basic authentication                          | Request without credentials · Request with Basic credentials                                                      | Basic Authentication, HTTPS, Authentication              |
| 27  | Cookie sessions with a Redis session store         | POST /login · GET /me · POST /logout · Admin: revoke all of Asha’s sessions                                       | Cookie Based Auth, Redis, Authentication                 |
| 28  | JWT: sign, verify, tamper, expire                  | POST /login → get a JWT · GET /orders with the token · GET /admin with the token · Tamper: change role to "admin" | JWT, Token Authentication, Authentication                |
| 29  | OAuth 2.0 + OpenID Connect: "Log in with Google"   | Log in with Google · App calls the Photos API · Refresh the access token                                          | OAuth, OpenID, SAML, Token Authentication                |
| 30  | Authorization: roles, permissions, 401 vs 403      | Send request                                                                                                      | Authentication, API Security Best Practices, OWASP Risks |

### Web security

| #   | Lab                                  | What you can do                                                                                   | Roadmap topics                                                  |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 31  | SQL injection (with a real database) | Log in · Payload: UNION dump all passwords · Payload: DROP TABLE users                            | OWASP Risks, Web Security, Relational databases                 |
| 32  | Stored XSS, output escaping and CSP  | Attacker posts a comment · Victim opens the post                                                  | CSP, OWASP Risks, Web Security                                  |
| 33  | CORS and preflight requests          | fetch() from the page                                                                             | CORS, Web Security, What is HTTP?                               |
| 34  | CSRF: cross-site request forgery     | Log in to bank.com · Transfer ₹500 to a friend (on bank.com) · Visit evil.example while logged in | OWASP Risks, Cookie Based Auth, Web Security                    |
| 35  | Rate limiting with Redis             | Send 1 request · Burst: 8 requests in 1 second                                                    | Throttling, Server Security, API Security Best Practices, Redis |

### Scaling & reliability

| #   | Lab                                         | What you can do                                                                                                                               | Roadmap topics                                                               |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 36  | Load balancing & horizontal scaling         | Send 1 request · Send 6 requests (different users) · Kill a server · Run active health checks · Revive all servers · Add a server (scale out) | Building for Scale, Horizontal/Vertical Scaling, Nginx, Graceful Degradation |
| 37  | Circuit breaker + graceful degradation      | Checkout request · Send 5 checkout requests · Toggle payment provider up / down                                                               | Circuit Breaker, Graceful Degradation, Failure modes                         |
| 38  | Retries, exponential backoff and jitter     | Call the shipping API · 10 clients fail at once and retry                                                                                     | Failure modes, Throttling, Building for Scale                                |
| 39  | Backpressure, load shedding & load shifting | Spike: 10 jobs arrive at once · Shift 3 report jobs to off-peak                                                                               | Backpressure, Throttling, Loadshifting, Graceful Degradation                 |

### Architecture

| #   | Lab                                               | What you can do                                                                                                       | Roadmap topics                                                        |
| --- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 40  | Monolith vs microservices (with an API gateway)   | POST /orders (place an order) · GET /users/7 (simple read)                                                            | Monolithic Apps, Microservices, SOA, Service Mesh, Twelve-Factor Apps |
| 41  | Saga: a distributed transaction with compensation | Place an order                                                                                                        | Microservices, Integration Patterns, Message Brokers                  |
| 42  | Event sourcing + CQRS                             | Deposit · Withdraw · GET /balance (query side) · Rebuild read model from events · Time travel: balance as of event #N | Architectural Patterns, Integration Patterns, Message Brokers         |
| 43  | Serverless functions: cold starts & scale to zero | Invoke once · 5 concurrent invocations                                                                                | Serverless, Building for Scale                                        |

### Messaging

| #   | Lab                                            | What you can do                                                                                                             | Roadmap topics                            |
| --- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 44  | Message queues: async jobs, acks, retries, DLQ | User signs up → enqueue welcome email · Enqueue 5 emails · Workers consume · Worker 1 crashes mid-job · Replay the DLQ      | Message Brokers, RabbitMQ, Failure modes  |
| 45  | Kafka: partitions, offsets, consumer groups    | Produce an event · Produce 6 events · Consumers poll · billing-2 crashes / rejoins · analytics: reset offsets to 0 (replay) | Kafka, Message Brokers, Scaling Databases |

### Real-time & search

| #   | Lab                                               | What you can do                                                      | Roadmap topics                                                       |
| --- | ------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 46  | Real-time: polling, long polling, SSE, WebSockets | Simulate 10 s (message at 5.5 s)                                     | Real-Time Data, Long / Short Polling, Server Sent Events, WebSockets |
| 47  | Full-text search: inverted index vs SQL LIKE      | Search the index · Search with SQL LIKE '%…%' · Index a new document | Search Engines, Elasticsearch, Solr, Database Indexes                |

### Web servers & DevOps

| #   | Lab                                                             | What you can do                                                                                                            | Roadmap topics                                                                                     |
| --- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 48  | Web server & reverse proxy (Nginx)                              | Browser requests a URL · Toggle App :3000 up / down                                                                        | Learn about Web Servers, Nginx, Caddy, Apache, HTTPS                                               |
| 49  | CI/CD: tests, build, blue-green & canary deploys                | git push a change · Roll back (switch traffic)                                                                             | CI / CD, Unit Testing, Integration Testing, Functional Testing, Containerization vs Virtualization |
| 50  | Containers & Kubernetes: self-healing, scaling, rolling updates | kubectl apply (replicas: 3, web:v1) · Kill a pod (crash) · kubectl scale --replicas=5 · Rolling update to the next version | Containerization vs Virtualization, Docker, Kubernetes, LXC                                        |

### Observability

| #   | Lab                                          | What you can do                                                                  | Roadmap topics                                                               |
| --- | -------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 51  | Observability: traces, logs, metrics, alerts | Send one traced request · Send 10 requests (update metrics) · Acknowledge alerts | Observability, Instrumentation, Monitoring, Telemetry, Profiling Performance |

### AI in the backend

| #   | Lab                                                   | What you can do                                        | Roadmap topics                                                        |
| --- | ----------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------- |
| 52  | RAG: embeddings, vector search, grounded answers      | Ingest the handbook · Ask (with RAG) · Ask without RAG | RAGs, Embeddings, Vectors, How LLMs work?                             |
| 53  | LLM tool calling (agents, MCP) and streamed responses | Ask: "Weather in Delhi? Umbrella?"                     | Function Calling, Structured Outputs, Streamed Responses, Agents, MCP |

### Distributed systems and data processing (for interviews)

| #   | Lab                                                      | What you can do                                                                  |
| --- | -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 54  | Unique IDs: Snowflake vs auto-increment vs UUID          | Generate ids · 5,000 ids in one millisecond · clock jumps back · check the order |
| 55  | Quorum replication: N, R, W, hinted handoff, read repair | Write · read · take a node down and back · two writes at once                    |
| 56  | Consensus with Raft                                      | Elect a leader · write · crash the leader · crash and restore servers            |
| 57  | Distributed locks: leases and fencing tokens             | Take and release · contend · a holder pauses past its lease                      |
| 58  | Two-phase commit                                         | Commit · a participant votes no · coordinator crashes after prepare · recover    |
| 59  | Multi-region and disaster recovery: RPO and RTO          | Normal writes · backup · region A fails · fail back                              |
| 60  | Collaborative editing: last-writer-wins vs OT            | Both edit at once (three scenarios)                                              |
| 61  | Bloom filter and Count-Min sketch                        | Add URLs · check · measure false positives · count heavy hitters                 |
| 62  | Stream processing: windows, late events, exactly-once    | Send clicks · a late click · redelivery after a crash · advance time             |
| 63  | Geospatial index (geohash)                               | Add drivers · find drivers near the rider                                        |
| 64  | Storage engines: B-tree vs LSM tree                      | Write · read · delete · compact                                                  |

### Roadmap topics not covered

These do not have a meaningful live backend flow to animate, so they are left
out: picking a language, Git / GitHub / GitLab, frontend basics (HTML, CSS,
JavaScript), individual database products beyond the concepts above (Oracle,
MariaDB, MS SQL, Cassandra, DynamoDB, Neo4j, InfluxDB, ClickHouse… are named in
the lab notes), SOAP, GoF design patterns, DDD, TDD, refactoring, code reviews,
documentation generation, and AI coding assistants (Copilot, Cursor, Claude Code).

## Project layout

```
backend-lab/
├── src/
│   ├── engine/            # framework: types, Tracer (records steps + snapshots), runtime, clock
│   │   └── sim/           # MiniRedis, SQLite wrapper (sql.js), crypto/hash helpers
│   ├── ui/                # Diagram (SVG + animation), player, panels, timeline, lab page
│   ├── cloud/             # cloud services: catalog data, flow language, hands-on labs, pages
│   ├── studio/            # System Design Studio: blocks, traffic model, examples, guide, editor
│   ├── interview/         # interview prep: framework, estimation, cheat sheets, question bank, practice
│   └── labs/              # one file per category; each lab = nodes + world + actions + view
│       └── explain/       # long-form explanations per lab + what each component kind is
└── scripts/smoke.ts       # headless test of every lab action (+ smoke-studio.ts, smoke-interview.ts)
```

## Add a lab

A lab is one `defineLab({...})` object (see `src/labs/caching.ts`):

- `nodes` / `edges`: the boxes and lines on the diagram (x/y in percent).
- `init()`: create the lab's world (a `SqlDb`, a `MiniRedis`, plain objects).
- `view(world)`: return panels (`table`, `kv`, `list`, `stats`, `code`, `bars`) and node badges.
- `explain` text for the lab goes in `src/labs/explain/*.ts` (what, how, real, mistakes,
  terms, and optional `parts` describing specific nodes). Generic descriptions for each
  node kind are in `src/labs/explain/components.ts`.
- `actions[].run(t, world, input)`: run real logic and narrate it with
  `t.send`, `t.reply`, `t.call` (round trip), `t.many` (parallel), `t.work`, `t.note`.
  Change state **before** the step that shows it; the UI reveals it when the packet arrives.
- Optional `settings` (inputs shown under Lab settings) and `tick` (runs twice a second).

Add it to the file's export array; `src/labs/index.ts` collects all files.
Run `npm run smoke` to check it.

## Add a cloud service

Add an entry to the matching file in `src/cloud/data/`. Only `id`, `name`, `cat` and `what` are
required; `fit: 'gga'` sets the small/medium/large rating, `alts: 'Name: effect | Name: effect'`
the alternatives. Write the animation as a `flow` with one line per step:

```ts
flow: {
  nodes: 'app=Your app(server), q=SQS queue(queue), w=Worker(worker)',
  scenarios: {
    'Send and process': [
      'app>q SendMessage "order 7" [+Queue: order 7] :: The message is stored durably.',
      'q>w deliver',
      '@w process ✔ [-Queue: order 7] [ms 300]',
    ],
  },
}
```

`a>b label :: caption` sends a message, `a<>b label / reply` is a round trip, `@a label` is
work, `! text` is narration, and `[+Panel: item]`, `[=Panel: key = text]`, `[-Panel: key]`
change the state panels. See `src/cloud/flow.ts`.
