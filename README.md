# Backend Lab

**Learn backend engineering, system design and algorithms by watching them run.**

**[▶ Open the live app](https://ravikesh4.github.io/backend-system-design-lab/)** · [Run it locally](#run-it) · [What is inside](#what-is-inside)

[![Deploy to GitHub Pages](https://github.com/ravikesh4/backend-system-design-lab/actions/workflows/deploy.yml/badge.svg)](https://github.com/ravikesh4/backend-system-design-lab/actions/workflows/deploy.yml)
[![GitHub stars](https://img.shields.io/github/stars/ravikesh4/backend-system-design-lab?style=social)](https://github.com/ravikesh4/backend-system-design-lab/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/ravikesh4/backend-system-design-lab?style=social)](https://github.com/ravikesh4/backend-system-design-lab/network/members)

![A Redis cache lab: the request travels from the API server to Redis, gets a HIT, and the state panels show the key and its TTL](docs/screenshots/lab.png)

See backend concepts working, step by step, in your browser. Each lab is a small
live system (browser, API, Redis, database, queues, services…) drawn as a
diagram. You click an action, the lab runs real logic, and every message,
query and state change is recorded so you can replay it slowly, step through
it, or jump to any point.

Everything runs in the browser: no install, no account, no server and no AI calls. SQL runs on
real SQLite compiled to WebAssembly; everything else is simulated in code.

## What is inside

| | |
| --- | --- |
| 🧩 **76 labs** | Caching, SQL indexes and query plans, transactions and isolation levels, replication, sharding, Kafka, Raft, distributed locks, auth (JWT, OAuth, sessions), web security, rate limiting, tail latency, GC pauses, SLOs, migrations, multi-tenancy… Each with levels, prerequisites, an explanation and interview questions. |
| ☁️ **294 cloud services** | AWS, Azure and Google Cloud, each with an animated flow, a scale rating, when to use it and the alternatives. |
| 🧱 **System Design Studio** | Combine services into a system, send traffic, inject failures (zone outage, slow database, retry storm) and watch it minute by minute. 26 worked examples from Instagram to IRCTC. |
| 🎤 **Interview prep** | 41 design questions with full walkthroughs, timed practice with a simulated interviewer, 12 build-it coding exercises checked by tests, low-level design, API and design-doc reviews, incident drills, real postmortems, flashcards and a progress dashboard. |
| 🧮 **112 algorithms and coding problems** | 39 algorithms (sorting, searching, graphs, trees, dynamic programming, strings, backtracking, and AI/ML: k-means, KNN, gradient descent, attention, BPE, PageRank, A*, minimax), 11 coding-logic questions, 27 LeetCode, 18 HackerRank and 6 HackerEarth problems, and 11 company interview problems. Each runs step by step with the highlighted line, the variables and the data structures, and measures best vs worst case or brute force vs optimal. |

| System Design Studio: traffic and failures over time | Incident drill: find the root cause |
| --- | --- |
| ![Charts of traffic, failures, latency and autoscaling while a slow database and a retry storm hit the design](docs/screenshots/over-time.png) | ![Dashboards, logs and traces of an incident](docs/screenshots/incident.png) |
| **Studio: an IRCTC Tatkal booking design** | **Build it: consistent hashing, checked by tests** |
| ![The studio canvas with blocks, connections and load](docs/screenshots/studio.png) | ![A coding exercise with all tests passing](docs/screenshots/exercise.png) |
| **Algorithms: Dijkstra with a min-heap, line by line** | **Two Sum: brute force vs hash map, measured** |
| ![Dijkstra's algorithm on a weighted graph with distances, the heap and the highlighted line of code](docs/screenshots/algorithm.png) | ![A table and chart of operation counts for growing n: quadratic for the pair loop, linear for the hash map](docs/screenshots/algorithm-compare.png) |

If this helps you learn, a ⭐ helps other people find it. Issues and pull requests are welcome:
a new lab is one file (see [Add a lab](#add-a-lab)).

Released under the [MIT License](LICENSE).

## Roadmap coverage

76 labs: 53 cover 106 topics from the
[roadmap.sh backend roadmap](https://roadmap.sh/backend) (topic list taken from
the roadmap's source repo, `roadmaps/backend/content`), and 23 more cover what senior backend
work and system design interviews ask about: distributed systems, data processing, database
internals, performance and operations. Every lab has a level (beginner, intermediate,
advanced), lists the labs worth doing first, and ends with interview questions and model
answers. **📈 My progress** (`#/interview/progress`) sorts everything into three levels and
suggests what to do next.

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

- **26 real-world examples**: static site on S3 + CloudFront, web app, Instagram/Facebook feed,
  Netflix streaming, IRCTC Tatkal booking, shopping flash sale, Stripe/Razorpay payment gateway,
  core banking with daily interest, Uber-style ride-hailing, WhatsApp-style chat, URL shortener,
  rate limiter, notification system, web crawler, search autocomplete, YouTube, Dropbox,
  Google Docs, Yelp-style nearby search, metrics monitoring, ad click aggregation, job scheduler,
  AI chat assistant, online code judge, gaming leaderboard and video recommendations
  (candidate generation, feature store, ranking, event stream, nightly training).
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
- **⏱ Over time**: run a design minute by minute with a traffic shape (steady, daily peak,
  flash sale, viral spike) and faults (zone outage, slow database, hot key, retry storm, cache
  flush, dependency outage). Charts show load, latency, errors, autoscaling delay, cold starts,
  queue backlog and cache warm-up, with an event log and a minute scrubber on the diagram.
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
  recurring patterns, trade-offs, failure handling, security and ML system design.
- **Company notes**: what each company publishes about its interviews, kept separate from what
  candidates report, with sources and links from common themes to walkthroughs.
- **Question bank**: 41 questions (URL shortener to stock exchange, plus ML system design:
  recommendations, feed ranking, feature store, training and serving, fraud detection) with clarifying questions,
  requirements, computed estimates, entities and API, high-level design, deep dives with options
  and the choice, follow-up questions and notes, linked to labs and studio examples.
- **Practice**: a timed mock interview with a notes box per step (saved in the browser), then the
  reference answer and the rubric. The **mock interviewer** is simulated by code: it asks
  follow-up questions about the parts your notes miss, compares your answers with model answers,
  and reviews your notes against the reference. No AI model is called and nothing leaves the
  browser.
- **Build it**: 12 coding exercises in JavaScript, checked by tests in a Web Worker: LRU cache,
  token bucket, backoff with jitter, sliding window, circuit breaker, consistent hashing, Bloom
  filter, Snowflake ids, geohash, vector clocks, Raft voting, count-min sketch with top-K.
- **Low-level and API design**: 6 object-oriented designs (parking lot, vending machine, rate
  limiter library, elevator, expense sharing, movie seat holds) with class diagrams, patterns and
  working TypeScript, and API and design-doc reviews where you find the problems first.
- **Senior and staff skills**: design docs with a full example, decision records, techniques for
  legacy systems and a design review checklist.
- **Incident drills and real postmortems**: 8 on-call drills with dashboards, logs and traces to
  find the root cause, and 7 public postmortems (AWS, GitHub, Cloudflare, Roblox, Meta,
  CrowdStrike) written from each company's report and linked to the labs.
- **Flashcards**: every interview question from the labs, the question bank and the cloud
  categories, with simple spaced repetition.
- **Q&A everywhere**: every lab, every cloud service and every cloud category page ends with
  interview questions whose answers stay hidden until you reveal them.

The research, gap analysis and task list are in [`docs/interview-plan.md`](docs/interview-plan.md).

## Algorithms and coding interviews

Switch the sidebar to **🧮 Algorithms** (or open `#/algo`). The sections come in this order:

1. **Algorithms (39)**: sorting (bubble, selection, insertion, merge, quick, heap, counting, radix),
   searching (linear, binary), graphs (BFS, DFS, Dijkstra, Bellman-Ford, topological sort,
   union-find, minimum spanning tree), trees (BST, traversals, trie), dynamic programming
   (Fibonacci three ways, knapsack, LCS, edit distance), strings (KMP, Rabin-Karp), backtracking
   (N-Queens, permutations, subsets), and AI/ML (k-means, k-nearest neighbours, linear regression
   with gradient descent, perceptron, cosine-similarity vector search, PageRank, minimax with
   alpha-beta, A*, transformer attention, byte pair encoding).
2. **Coding logic (11)**: FizzBuzz, palindromes, primes (sieve), GCD, anagrams, trailing zeroes,
   missing number, power of two, single number and more.
3. **LeetCode (27)**: Two Sum, 3Sum, Container With Most Water, Trapping Rain Water, Longest
   Substring Without Repeating Characters, Valid Parentheses, Daily Temperatures, Search in Rotated
   Sorted Array, linked lists, trees, Number of Islands, Course Schedule, Word Search, Coin Change,
   Kadane, LIS, Merge Intervals and more, grouped by pattern.
4. **HackerRank (18)**: the warm-up and interview-kit problems (Sales by Match, Counting Valleys,
   New Year Chaos, Minimum Swaps 2, Sherlock and Anagrams, Ransom Note…).
5. **HackerEarth (6)**: Monk problems on hashing, heaps and number theory, and basic programming.
6. **Company interview questions (11)**: the pair-sum problem from the example coding interview
   Google published, and problems that candidate reports and public lists name often for Meta,
   Amazon and Microsoft (Minimum Remove to Make Valid Parentheses, Rotting Oranges, Merge k Sorted
   Lists, LRU Cache…). A separate page says what each company publishes about its coding rounds,
   kept apart from what candidates report, with sources.

Every page has the problem in our own words with a link to the original, how to solve it, and
the approaches with their time and space. Then:

- **Step-by-step run**: press ▶ and watch the code run on the example input. The current line is
  highlighted, the variables and operation counters update, and the data structures are drawn as
  they change: arrays and bar charts, hash maps, stacks and queues, grids, graphs, trees, linked
  lists, heaps and scatter plots. Edit the input or pick a best case, worst case or random input.
- **Compare**: runs the same code (without drawing) on inputs of growing size and counts the work,
  so you can see best vs worst case for an algorithm, or brute force vs optimal for a problem,
  as a table, a chart and a "doubling n multiplies the work by…" reading.
- **Why it works**: the reasoning behind the better approach, follow-up questions, edge cases and
  where it is used in real systems.
- **Write it yourself**: your JavaScript runs against the examples in a Web Worker.

The code you see is the code that runs. Each solution is written once with recording calls on
their own lines; those lines are hidden from the displayed code, and the smoke test runs the
displayed code to check every example. Problem statements are paraphrased; this is a curated set,
not every problem on those sites. Details: [`docs/algo-plan.md`](docs/algo-plan.md).

## Run it

Node 20.19+ is required.

```sh
git clone https://github.com/ravikesh4/backend-system-design-lab.git
cd backend-system-design-lab
npm install
npm run dev        # http://localhost:5180
```

Other scripts:

| Command             | What it does                                                                                                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`     | Typecheck and build a static site into `dist/`                                                                                                                                                                                                                                                                 |
| `npm run smoke`     | Runs every action of every backend lab and every cloud service scenario, under every select setting, in Node, and checks that nothing throws, every packet points at a real node, and every lab has a complete explanation. Also simulates every studio example and all 5,940 guided-setup answer combinations, and checks every interview question, link and Q&A set, every build-it reference solution and starter, the low-level design code, incident drills, levels and prerequisites, and the simulated interviewer. For the algorithms section it runs the displayed code of every approach on every example, checks that approaches agree on random inputs, and runs every best/worst-case measurement |
| `npm run typecheck` | TypeScript only |

## Deploy as a static site

Everything is static (no server, no external API calls), so the build can be hosted on
GitHub Pages, S3, Netlify or any file server. `npm run build` writes `dist/` with relative paths,
so it works at a domain root or in a subfolder such as `https://<user>.github.io/<repo>/`.

This repository deploys itself: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
type-checks, runs the smoke test, builds and publishes to GitHub Pages on every push to `main`.
In a fork, open Settings → Pages, choose **GitHub Actions** as the source, and push.
Progress is stored in each visitor's browser. The build is one JavaScript file of about 2 MB
(about 700 KB gzipped).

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

A good first lab is 24, **Redis cache in front of a database**:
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
  Build-it exercises run your JavaScript against real tests in a Web Worker, and the
  low-level design code shown on the pages is the TypeScript that the smoke test runs.
  Every algorithm and coding solution is real JavaScript running on your input; the step
  counts in the comparisons are measured, not estimated.
- **Simulated:** the network, latencies (shown as "+ms" per step), other
  machines (replicas, shards, Kafka partitions, pods, CDN edges), and outside
  services (payment providers, Google OAuth, LLMs). Redis is an in-memory
  implementation of the commands the labs use. The RAG lab uses a toy
  word-count embedding instead of a neural model.
  Queueing, tail latency, thread pools, garbage collection, SLO burn rates and cloud costs
  come from small seeded models: the shapes (the utilization hockey stick, fan-out tails,
  full GCs before an OutOfMemoryError) are realistic, the exact numbers are illustrative.

## Plan: roadmap coverage

The roadmap topics were grouped into the sidebar categories below, in roadmap
order. Each lab lists the roadmap topics it demonstrates. These tables are generated from the
lab data with `npx tsx scripts/readme-labs.ts`.

### Internet

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 1 | What happens when you open a URL | Beginner | Open https://<domain>/ · Clear browser DNS cache · Close open connections | How does the internet work?, What is HTTP?, What is Domain Name?, DNS and how it works?, HTTPS, SSL/TLS, Browsers and how they work? |
| 2 | HTTP vs HTTPS on public Wi-Fi | Beginner | Log in over HTTP · Log in over HTTPS · Attacker presents a fake certificate | HTTPS, SSL/TLS, Web Security |

### APIs

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 3 | REST API: CRUD, status codes, validation | Beginner | POST /users · GET /users · GET /users/:id · PATCH /users/:id · DELETE /users/:id · DELETE /users (whole collection) | REST, JSON APIs, What is HTTP?, Open API Specs, Relational databases |
| 4 | GraphQL vs REST: round trips and over-fetching | Beginner | Load profile screen via REST · Load profile screen via GraphQL | GraphQL, REST, JSON APIs |
| 5 | gRPC + Protobuf vs JSON | Intermediate | Reserve via REST + JSON · Reserve via gRPC + Protobuf · Server streaming: WatchStock | gRPC, JSON APIs, Microservices |
| 6 | Pagination: OFFSET vs cursor | Beginner | Offset: next page · Cursor: next page · A new post is published · Offset: jump to page 450 · Cursor: deep page (after id 510) · Start over at page 1 | JSON APIs, Profiling Performance, Database Indexes |
| 7 | Idempotency keys: safe retries for payments | Intermediate | Pay ₹500, response is lost, app retries · Pay ₹500 (normal) | REST, Failure modes, Redis |
| 8 | Webhooks: signatures, retries, duplicates | Intermediate | Payment succeeds → provider sends webhook · Provider delivers the same event again · Provider runs its scheduled retries · Attacker sends a forged "paid" event | Integration Patterns, API Security Best Practices, Failure modes |

### Databases

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 9 | Database indexes: scan vs B-tree lookup | Beginner | Find user by email · CREATE INDEX on email · DROP the email index · Count users by city and age · CREATE INDEX on (city, age) | Database Indexes, Profiling Performance, Relational databases, SQLite |
| 10 | Transactions & ACID: the bank transfer | Beginner | Transfer money | Transactions, ACID, Relational databases |
| 11 | Race conditions: two withdrawals at once | Intermediate | Withdraw ₹80 from both devices at once · Reset balance to ₹100 | Transactions, Failure modes, ACID |
| 12 | The N+1 query problem (ORMs) | Intermediate | GET /posts (with author names) | N+1 Problem, ORMs, Profiling Performance |
| 13 | Normalization & update anomalies | Beginner | Asha changes her email (app updates the latest order) · Update every copy (denormalized fix) · Load Asha’s orders | Normalization, Relational databases |
| 14 | Schema migrations | Beginner | migrate up (next pending) · migrate latest (all pending) · rollback last migration · Run a broken migration | Migrations, Relational databases, CI / CD |
| 15 | Replication: primary, replicas, lag, failover | Intermediate | UPDATE profile name · Read profile name · Primary crashes → failover · Bring crashed node back as replica | Data Replication, Scaling Databases, Failure modes |
| 16 | Sharding: hash mod N vs consistent hashing | Intermediate | Insert one user · Insert 12 users · Look up a user · Add a shard (rebalance) | Sharding Strategies, Scaling Databases |
| 17 | Connection pooling | Intermediate | Send 6 requests at once | Profiling Performance, Scaling Databases, PostgreSQL |
| 18 | CAP theorem: a network partition | Intermediate | Book a seat via node A · Book a seat via node B · Read seats via node B · ✂ Cut the network · Heal the network | CAP Theorem, Data Replication, Failure modes |
| 19 | SQL vs document database (MongoDB) | Intermediate | Load order 1001 from SQL · Load order 1001 from MongoDB · Rename product P1 in both · Units sold per product (analytics) | NoSQL databases, MongoDB, Relational databases, PostgreSQL |
| 20 | Storage engines: B-tree vs LSM tree | Advanced | Write 8 keys · Read a key · Delete a key · Compact SSTables | — |
| 21 | Isolation levels: MVCC, snapshots and write skew | Advanced | Alice and Bob both go off call · Same, with SELECT … FOR UPDATE · Read twice during another commit · VACUUM old row versions | Transactions, ACID |
| 22 | Query plans: reading EXPLAIN | Intermediate | Run a query · Create an index · EXPLAIN your own query · Drop all secondary indexes | Profiling Performance, Database Indexes, SQLite |
| 23 | DynamoDB data modeling: design for access patterns | Intermediate | Customer page: profile + 3 newest orders · Order details: all lines of order 1003 · Operations: 5 newest SHIPPED orders · Orders of customer 42 in April · Flash sale: 2,400 likes/s on one counter | NoSQL databases, Key-Value |

### Caching

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 24 | Redis cache in front of a database | Beginner | GET /products/:id · GET /products (list) · POST /products (create) · PUT /products/:id (change price) · DELETE /products/:id · Run a Redis command | Caching, Redis, Server side caching, Relational databases |
| 25 | Cache eviction: LRU, LFU, FIFO | Intermediate | GET one key · Run an access pattern | Caching, Redis, Memcached |
| 26 | Cache stampede (thundering herd) | Intermediate | Hot key expires + 4 users request it · Warm the cache (SET trending EX 60) | Caching, Redis, Failure modes |
| 27 | HTTP caching: Cache-Control, ETag, 304 | Beginner | Browser: GET resource · Server: publish new version | HTTP Caching, Client side caching, What is HTTP? |
| 28 | CDN edge caching | Beginner | Request a file · Deploy a new version to origin · Purge the CDN (all edges) | CDN, Caching, What is hosting? |

### Authentication

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 29 | Password hashing: plaintext vs SHA vs bcrypt-style | Beginner | Sign up · Log in · 💥 Database leaks: attacker cracks it | bcrypt, scrypt, SHA, MD5, Web Security |
| 30 | HTTP Basic authentication | Beginner | Request without credentials · Request with Basic credentials | Basic Authentication, HTTPS, Authentication |
| 31 | Cookie sessions with a Redis session store | Beginner | POST /login · GET /me · POST /logout · Admin: revoke all of Asha’s sessions | Cookie Based Auth, Redis, Authentication |
| 32 | JWT: sign, verify, tamper, expire | Intermediate | POST /login → get a JWT · GET /orders with the token · GET /admin with the token · Tamper: change role to "admin" | JWT, Token Authentication, Authentication |
| 33 | OAuth 2.0 + OpenID Connect: "Log in with Google" | Intermediate | Log in with Google · App calls the Photos API · Refresh the access token | OAuth, OpenID, SAML, Token Authentication |
| 34 | Authorization: roles, permissions, 401 vs 403 | Intermediate | Send request | Authentication, API Security Best Practices, OWASP Risks |

### Web security

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 35 | SQL injection (with a real database) | Beginner | Log in · Payload: UNION dump all passwords · Payload: DROP TABLE users | OWASP Risks, Web Security, Relational databases |
| 36 | Stored XSS, output escaping and CSP | Beginner | Attacker posts a comment · Victim opens the post | CSP, OWASP Risks, Web Security |
| 37 | CORS and preflight requests | Beginner | fetch() from the page | CORS, Web Security, What is HTTP? |
| 38 | CSRF: cross-site request forgery | Intermediate | Log in to bank.com · Transfer ₹500 to a friend (on bank.com) · Visit evil.example while logged in | OWASP Risks, Cookie Based Auth, Web Security |
| 39 | Rate limiting with Redis | Intermediate | Send 1 request · Burst: 8 requests in 1 second | Throttling, Server Security, API Security Best Practices, Redis |

### Scaling & reliability

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 40 | Load balancing & horizontal scaling | Beginner | Send 1 request · Send 6 requests (different users) · Kill a server · Run active health checks · Revive all servers · Add a server (scale out) | Building for Scale, Horizontal/Vertical Scaling, Nginx, Graceful Degradation |
| 41 | Circuit breaker + graceful degradation | Intermediate | Checkout request · Send 5 checkout requests · Toggle payment provider up / down | Circuit Breaker, Graceful Degradation, Failure modes |
| 42 | Retries, exponential backoff and jitter | Intermediate | Call the shipping API · 10 clients fail at once and retry | Failure modes, Throttling, Building for Scale |
| 43 | Backpressure, load shedding & load shifting | Intermediate | Spike: 10 jobs arrive at once · Shift 3 report jobs to off-peak | Backpressure, Throttling, Loadshifting, Graceful Degradation |

### Performance

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 44 | Tail latency: p99, fan-out and hedged requests | Advanced | Send 2,000 page requests · Watch one page request · Split a 300 ms budget for checkout | — |
| 45 | Queues and Little's law: why 90% busy is slow | Intermediate | Run 60 seconds at a load · Sweep load from 50% to 99% · Traffic doubles for 10 seconds · Size workers for 400 req/s, p99 under 130 ms | — |
| 46 | Thread pools vs event loops vs virtual threads | Intermediate | Normal traffic: I/O-heavy requests · Database slows to 2 s per query · One request in 500 hogs the CPU for 300 ms | — |
| 47 | Garbage-collection pauses and memory leaks | Advanced | Run 3 minutes of traffic · Take a heap histogram | — |

### Operations

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 48 | SLOs, error budgets and burn-rate alerts | Intermediate | A normal week · Bad deploy: 5% errors for 20 minutes · Slow leak: 0.2% bad for 3 days · Latency regression: 3% slow for 2 hours · Database outage for 45 minutes · Blip: 20% errors for 2 minutes | — |
| 49 | Capacity and cost planning | Intermediate | Plan for N daily users · Add a cache (80% hit rate) · Serve photos through a CDN · Use ARM (Graviton) servers · Commit to a 1-year savings plan | — |
| 50 | Safe migrations: strangler fig, dual writes and backfill | Advanced | Send traffic (20 writes, 50 reads) · Do the next step · Mistake: switch all reads right after step 1 · Instead: big-bang cutover over a weekend | — |
| 51 | Multi-tenancy: isolation, noisy neighbours and cost | Advanced | Acme runs a huge report export · A new report query forgets the tenant filter · Onboard 1,000 new tenants · Run a schema migration (add a column) · Acme asks for its own database in the EU | — |

### Architecture

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 52 | Monolith vs microservices (with an API gateway) | Intermediate | POST /orders (place an order) · GET /users/7 (simple read) | Monolithic Apps, Microservices, SOA, Service Mesh, Twelve-Factor Apps |
| 53 | Saga: a distributed transaction with compensation | Advanced | Place an order | Microservices, Integration Patterns, Message Brokers |
| 54 | Event sourcing + CQRS | Advanced | Deposit · Withdraw · GET /balance (query side) · Rebuild read model from events · Time travel: balance as of event #N | Architectural Patterns, Integration Patterns, Message Brokers |
| 55 | Serverless functions: cold starts & scale to zero | Intermediate | Invoke once · 5 concurrent invocations | Serverless, Building for Scale |

### Messaging

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 56 | Message queues: async jobs, acks, retries, DLQ | Beginner | User signs up → enqueue welcome email · Enqueue 5 emails · Workers consume · Worker 1 crashes mid-job · Replay the DLQ | Message Brokers, RabbitMQ, Failure modes |
| 57 | Kafka: partitions, offsets, consumer groups | Intermediate | Produce an event · Produce 6 events · Consumers poll · billing-2 crashes / rejoins · analytics: reset offsets to 0 (replay) | Kafka, Message Brokers, Scaling Databases |

### Distributed systems

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 58 | Unique IDs: Snowflake vs auto-increment vs UUID | Intermediate | Generate 6 ids on random machines · Burst: 5,000 ids in the same millisecond on machine 1 · Machine 2's clock jumps back 5 ms (NTP correction) · Check the order | — |
| 59 | Quorum replication: N, R, W, hinted handoff, read repair | Advanced | Write cart:42 · Read cart:42 · Take a node down / bring it back · Two writes at once (last writer wins) | — |
| 60 | Consensus with Raft: leader election and log replication | Advanced | Start the cluster (elect a leader) · Client write · Crash the leader · Crash / restore a server | — |
| 61 | Distributed locks: leases and fencing tokens | Advanced | Worker A takes the lock, writes, releases · B tries while A holds the lock · Worker A pauses past its lease (GC pause) | — |
| 62 | Two-phase commit: atomic across databases, and why it blocks | Advanced | Run a transaction (everyone votes yes) · Stock database votes no · Coordinator crashes after prepare · Recover the coordinator | — |
| 63 | Multi-region and disaster recovery: RPO and RTO | Advanced | Normal traffic: 6 writes · Take a backup now · Region A fails · Region A recovers (fail back) | — |
| 64 | Collaborative editing: last-writer-wins vs operational transformation | Advanced | Both edit at once | — |

### Data processing

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 65 | Probabilistic data structures: Bloom filter and Count-Min sketch | Intermediate | Crawl 10 new URLs (add them) · Check a URL · Measure false positives (200 new URLs) · Count-Min sketch: count 500 clicks | — |
| 66 | Stream processing: windows, late events and exactly-once counts | Advanced | Send 5 clicks (on time) · A late click (phone was offline for 50 s) · Job crashes and the stream redelivers the last 3 events · Advance time 1 minute (emit closed windows) | — |
| 67 | Change data capture: streaming database changes | Advanced | Place an order · Update status, then the server crashes · Two servers update the same order · Indexer down while 3 orders arrive · Delete an order | — |

### Real-time & search

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 68 | Real-time: polling, long polling, SSE, WebSockets | Beginner | Simulate 10 s (message at 5.5 s) | Real-Time Data, Long / Short Polling, Server Sent Events, WebSockets |
| 69 | Full-text search: inverted index vs SQL LIKE | Intermediate | Search the index · Search with SQL LIKE '%…%' · Index a new document | Search Engines, Elasticsearch, Solr, Database Indexes |
| 70 | Geospatial index: finding nearby drivers with geohash cells | Intermediate | Add 40 drivers (busy downtown) · Find drivers near the rider | — |

### Web servers & DevOps

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 71 | Web server & reverse proxy (Nginx) | Beginner | Browser requests a URL · Toggle App :3000 up / down | Learn about Web Servers, Nginx, Caddy, Apache, HTTPS |
| 72 | CI/CD: tests, build, blue-green & canary deploys | Beginner | git push a change · Roll back (switch traffic) | CI / CD, Unit Testing, Integration Testing, Functional Testing, Containerization vs Virtualization |
| 73 | Containers & Kubernetes: self-healing, scaling, rolling updates | Intermediate | kubectl apply (replicas: 3, web:v1) · Kill a pod (crash) · kubectl scale --replicas=5 · Rolling update to the next version | Containerization vs Virtualization, Docker, Kubernetes, LXC |

### Observability

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 74 | Observability: traces, logs, metrics, alerts | Intermediate | Send one traced request · Send 10 requests (update metrics) · Acknowledge alerts | Observability, Instrumentation, Monitoring, Telemetry, Profiling Performance |

### AI in the backend

| # | Lab | Level | What you can do | Roadmap topics |
| --- | --- | --- | --- | --- |
| 75 | RAG: embeddings, vector search, grounded answers | Intermediate | Ingest the handbook · Ask (with RAG) · Ask without RAG | RAGs, Embeddings, Vectors, How LLMs work? |
| 76 | LLM tool calling (agents, MCP) and streamed responses | Intermediate | Ask: "Weather in Delhi? Umbrella?" | Function Calling, Structured Outputs, Streamed Responses, Agents, MCP |

### Roadmap topics not covered

These do not have a meaningful live backend flow to animate, so they are left
out: picking a language, Git / GitHub / GitLab, frontend basics (HTML, CSS,
JavaScript), individual database products beyond the concepts above (Oracle,
MariaDB, MS SQL, Cassandra, Neo4j, InfluxDB, ClickHouse… are named in the lab
notes), SOAP, DDD, TDD, documentation generation, and AI coding assistants
(Copilot, Cursor, Claude Code). Design patterns, refactoring legacy code and design
reviews are covered in the interview section (low-level design, senior and staff skills).

## Project layout

```
backend-lab/
├── src/
│   ├── engine/            # framework: types, Tracer (records steps + snapshots), runtime, clock
│   │   └── sim/           # MiniRedis, SQLite wrapper (sql.js), crypto/hash helpers
│   ├── ui/                # Diagram (SVG + animation), player, panels, timeline, lab page
│   ├── cloud/             # cloud services: catalog data, flow language, hands-on labs, pages
│   ├── studio/            # System Design Studio: blocks, traffic model, examples, guide, editor
│   ├── interview/         # interview prep pages: framework, questions, practice, mock interviewer, progress…
│   ├── exercises/         # build-it exercises and the test harness (Web Worker in the browser, Node in smoke)
│   ├── incidents/         # incident drills and the postmortem library
│   ├── lld/               # low-level designs, API reviews; lld/code/ is the TypeScript shown on the pages
│   ├── staff/             # design docs, doc reviews, ADRs, legacy-system techniques
│   ├── progress/          # levels, prerequisites and progress stored in the browser
│   ├── algo/              # algorithms and coding problems: step recorder, views, run/compare, pages
│   │   └── content/       # one file per group: sorting, graphs, dp, ai, logic, leetcode-a/b, hackerrank…
│   └── labs/              # one file per category; each lab = nodes + world + actions + view
│       └── explain/       # long-form explanations per lab + what each component kind is
└── scripts/smoke.ts       # headless test of everything (+ smoke-studio, smoke-interview, smoke-exercises, smoke-lld, smoke-algo)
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
