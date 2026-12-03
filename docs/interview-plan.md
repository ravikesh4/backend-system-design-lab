# System design interview prep: research, spec and plan

## Goal

Someone who uses only Backend Lab should be able to learn backend and cloud system design from
scratch and pass system design rounds at large tech companies (Amazon/AWS, Google, Meta,
Microsoft, Netflix and similar). Every module (backend labs, cloud services, studio examples)
should also teach what interviewers ask about it, how to answer, and what to note down.

## Research

| What | Source | Used for |
|---|---|---|
| Topic index: performance vs scalability, latency vs throughput, CAP, consistency and availability patterns, DNS, CDN, load balancers, reverse proxy, application layer, databases (RDBMS, replication, federation, sharding, denormalization, SQL tuning, NoSQL types), caching (cache-aside, write-through, write-behind, refresh-ahead), asynchronism, back pressure, TCP/UDP, RPC/REST, security, powers of two, latency numbers | [System Design Primer](https://github.com/donnemartin/system-design-primer) (CC BY 4.0) | Gap analysis, numbers to know |
| How to approach a question: use cases and constraints → high-level design → core components → scale the design | System Design Primer | Answer framework |
| Additional questions: Dropbox, Google search, web crawler, Google Docs, key-value store, Memcached, recommendations, TinyURL, WhatsApp, Instagram, news feed, Facebook chat, CDN, trending topics, ID generator, top-k requests, multi-datacenter, rate limiter, stock exchange | System Design Primer | Question bank |
| Delivery framework with timings: requirements (functional, non-functional, quantified) ~5 min, core entities, API, high-level design, deep dives; "focus on the top 3 requirements" | [Hello Interview delivery framework](https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery) | Answer framework, practice timer |
| Common breakdowns: Ticketmaster, Dropbox, FB news feed, FB live comments, ad click aggregator, and patterns such as scaling reads | [Hello Interview breakdowns](https://www.hellointerview.com/learn/system-design/problem-breakdowns/ticketmaster) | Question bank, patterns cheat sheet |
| Book chapters (vol. 1 and 2): scale from zero to millions, estimation, framework, rate limiter, consistent hashing, key-value store, unique ID generator, URL shortener, web crawler, notification system, news feed, chat, autocomplete, YouTube, Google Drive; proximity service, nearby friends, Google Maps, message queue, metrics monitoring, ad click aggregation, hotel reservation, email, S3-like storage, gaming leaderboard, payments, digital wallet, stock exchange | [ByteByteGo reference list (vol. 2)](https://github.com/alex-xu-system/bytebytego/blob/main/system_design_links_vol2.md), [book notes](https://devinz1993.medium.com/book-notes-system-design-interview-an-insiders-guide-volume-2-f5bd94be5704) | Question bank coverage |
| Amazon SDE III: expect at least one systems design question; objectives are practicality, accuracy, efficiency, reliability, optimization, scalability; you should ask questions to complete and validate the design | [Amazon SDE III interview prep](https://atoz.amazon/en-gb/jobs/hiring-process/interview-prep/software-development-engineer-iii) | Company notes |
| Meta: full loop includes design; candidates may get system design or product architecture (API and product focused) | [Meta full loop guide](https://www.metacareers.com/swe-prep-onsite), [Hello Interview: Meta system vs product design](https://www.hellointerview.com/blog/meta-system-vs-product-design) | Company notes |
| Google: system design usually from L5 up; hiring committee decides | [IGotAnOffer: Google system design](https://igotanoffer.com/blogs/tech/google-system-design-interview) | Company notes (marked as candidate reports) |
| Microsoft: loop of coding, design and behavioral rounds; design weighted more at senior levels; final "As Appropriate" interview | [Prepfully: Microsoft guide](https://prepfully.com/interview-guides/microsoft-software-engineer-interview-guide), [Codemia: Microsoft](https://codemia.io/guides/microsoft-software-engineer) | Company notes (candidate reports) |
| Netflix: mostly senior hiring, onsite leans on system design and the culture memo | [Codemia: Netflix](https://codemia.io/guides/netflix-software-engineer), [Netflix culture](https://jobs.netflix.com/culture) | Company notes (candidate reports) |

## Gap analysis

**Already covered by labs:** request lifecycle, HTTPS, REST, GraphQL, gRPC, pagination,
idempotency, webhooks, indexes, ACID, race conditions, N+1, normalization, migrations,
replication, sharding + consistent hashing, connection pools, CAP, SQL vs NoSQL, cache-aside,
eviction, stampede, HTTP caching, CDN, auth (hashing, sessions, JWT, OAuth, RBAC), web security,
rate limiting, load balancing, circuit breaker, retries, backpressure, microservices, saga,
event sourcing/CQRS, serverless, queues, Kafka, real-time transports, full-text search, reverse
proxy, CI/CD, Kubernetes, observability, RAG, LLM tools.

**Missing for interviews:**

1. **The interview itself**: a framework with timings, what to say and write at each step,
   level expectations (mid, senior, staff), common mistakes, a self-review rubric, company notes.
2. **Estimation**: latency numbers, powers of two, availability nines, typical capacities of
   common components, and a calculator (users → QPS, storage, bandwidth, servers, cache size).
3. **Question bank**: the commonly asked questions with full walkthroughs (requirements,
   estimation, API, data model, high-level design, deep dives, trade-offs, follow-ups, notes).
4. **Practice**: a timed mock interview with notes and self-review; flashcards over all Q&A.
5. **Q&A on every module**: interview questions with model answers on every backend lab,
   every cloud category and every cloud service, and an interview link on studio examples.
6. **Concepts without a lab**: unique ID generation (Snowflake), quorum replication and
   key-value store internals (N/R/W, hinted handoff, read repair, vector clocks), consensus
   (Raft leader election and log replication), distributed locks with fencing tokens,
   two-phase commit, probabilistic data structures (Bloom filter, Count-Min sketch, HyperLogLog),
   geospatial indexing (geohash, quadtree), storage engines (B-tree vs LSM tree), stream
   processing (windows, watermarks, exactly-once), multi-region and disaster recovery
   (RPO/RTO, active-active), collaborative editing (OT vs CRDT).
7. **Studio examples for classic questions**: rate limiter, notification system, web crawler,
   search autocomplete, YouTube, Dropbox/Google Drive, Google Docs, Yelp/proximity, metrics
   monitoring, ad click aggregation / top-K, distributed job scheduler, LLM chat app.
8. **Cheat sheets**: choosing a database, queue vs stream vs pub/sub, consistency models,
   caching patterns, the recurring patterns (scaling reads, scaling writes, real-time updates,
   long-running tasks, contention, large blobs, multi-step processes, proximity).

## Design

- **Q&A type** `InterviewQA { q, a, points?, level? }`. Backend labs get `explain.interview`
  (merged like the explanations, from `src/labs/interview/`). Lab pages show "🎤 Interview
  questions" with answers hidden until revealed (self-test).
- **Interview hub** `#/interview` (third sidebar mode "🎤 Interview prep"): start page with a
  study path, how to answer, company notes, estimation (numbers + calculator), cheat sheets,
  question bank, practice mode, flashcards. Code in `src/interview/`.
- **Question bank** `src/interview/questions/*.ts`: one `DesignQuestion` per question, with an
  optional `template` (opens the studio example) and related lab ids. Estimation numbers are
  computed from stated assumptions so they stay consistent.
- **Practice mode**: pick a question, a 45-minute timer split into the framework steps with
  prompts, notes per step saved in the browser, then a self-review checklist and the reference.
- **Flashcards**: every Q&A from labs, cloud and questions; "again / got it" with progress saved.
- **Cloud**: Q&A per category, plus questions generated from each service's data (when to use,
  scale fit, alternatives and what changes).
- **New labs**: two new categories, "Distributed systems" and "Data processing".
- **New studio examples**: add blocks where needed (time-series database, scheduler).

## Tasks

Status: ☐ to do · ◐ in progress · ☑ done. Commit after each group.

- ☑ T0 Commit the existing work (`1e0ae2f`).
- ☑ T1 Q&A type, lab-page section with hidden answers, smoke check.
- ☑ T2 Interview Q&A for the 53 existing labs (at least 4 each).
- ☑ T3 Interview hub route, sidebar mode, start page with study path.
- ☑ T4 How to answer: framework, timings, scripts, what to write, levels, mistakes, rubric.
- ☑ T5 Company notes (Amazon, Google, Meta, Microsoft, Netflix) with sources.
- ☑ T6 Estimation: numbers to know and the calculator.
- ☑ T7 Cheat sheets.
- ☑ T8 Question bank data: about 40 questions with full walkthroughs.
- ☑ T9 Question pages (with studio link and related labs) and the bank list with filters.
- ☑ T10 Practice mode.
- ☑ T11 Flashcards.
- ☑ T12 New labs with explanations and Q&A (11 labs, 2 categories).
- ☑ T13 New studio blocks and 12 new examples, linked to questions.
- ☑ T14 Cloud Q&A: per category and generated per service.
- ☑ T15 Studio About tab links to the interview walkthrough.
- ☑ T16 Checks: smoke (coverage, completeness, links), browser pass, build.
- ☑ T17 README and docs.

## What was built

| Area | Result |
|---|---|
| Lab Q&A | 256 interview questions with model answers and "write down" points across all 64 labs (at least 4 each), answers hidden until revealed |
| New labs | 11: unique IDs, quorum replication, Raft, distributed locks + fencing, two-phase commit, multi-region DR, collaborative editing (OT), Bloom filter + Count-Min sketch, stream processing, geohash index, B-tree vs LSM tree |
| Interview hub | `#/interview`: start page (4-week path, concept map), how to answer (6 steps with timings, scripts, levels, mistakes, rubric), estimation (numbers + calculator + availability), 8 cheat sheets, company notes (published vs reported, with sources) |
| Question bank | 36 questions with full walkthroughs; computed estimates; links to labs, cloud pages and studio examples |
| Practice | Timed mock per question, notes per step saved locally, reference answers, rubric |
| Flashcards | 390 cards (lab, question and cloud category Q&A) with spaced repetition |
| Studio | 14 new examples (25 total) for classic questions; time-series and vector blocks; About tab links to walkthroughs |
| Cloud Q&A | 49 handwritten questions across 20 categories on compare pages; about 1,380 generated from each service's data on service pages |

Commits: `1e0ae2f` (existing work), `2998aa1` (lab Q&A), `3aacc33` (hub), `52c115f` (question bank,
practice, flashcards), `95e5736` (new labs), `764b6ce` (studio examples), and a final commit for
cloud Q&A, checks and docs.

## Checks

- `npm run smoke`: every lab action under every setting; every lab has 4+ Q&A with real answers;
  every question is complete (clarify, requirements, design, deep dives with 2+ options, follow-ups,
  notes) and links only to existing labs, services and studio examples; concept map and company
  theme links resolve; cheat sheet rows match headers; every cloud category has 2+ Q&A and every
  service 2+ generated questions; every studio example handles its own traffic with no overlapping
  blocks; all 5,940 guided-setup combinations.
- Browser (puppeteer): every lab's actions (64 labs, 196 clicks), every cloud page and scenario,
  every studio example and journey, the editor interactions, every question page, practice
  (timer, notes saved across reload, reference, rubric), flashcards and cloud Q&A sections. No
  console errors.
- Every source link was opened: 48 return 200; the remaining ones block automated requests and
  were confirmed manually or replaced.

## Limits

- Company notes describe published guidance and candidate reports; formats change by team and
  level, so confirm with the recruiter.
- Model answers are strong starting points, not scripts: interviewers reward reasoning about the
  specific requirements they give you.
- Generated cloud questions reuse each service page's data; the handwritten category questions
  are the broader ones.
- The JavaScript bundle is about 1.5 MB (540 KB gzipped) because all content ships in one chunk.
