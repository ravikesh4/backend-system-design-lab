# From beginner to senior: plan for the next additions

## Goal

Close the gaps between "understands the concepts" and "thinks like a senior engineer": how systems
behave over time and under failure, how to debug real incidents, being able to build the core
algorithms, low-level and API design, ML system design, the deeper topics seniors are expected to
know, a learning path with levels and progress, and an interviewer that asks follow-ups.

## Decisions

- **Stays a static site.** Everything new runs in the browser except the AI interviewer.
- **AI interviewer:** a small optional Node server in `server/` that calls a model provider using
  a key from environment variables (never in the browser bundle). Supported: any
  OpenAI-compatible API (OpenAI, a local Ollama) and Anthropic. Without a server the practice page
  uses an offline reviewer that checks your notes against the reference answer.
- **Coding exercises** run in a Web Worker with a time limit, so user code cannot freeze the page.
- **Time simulation** is a minute-by-minute model built on the existing capacity model.

## Research used

| Incident | Source | What happened |
|---|---|---|
| AWS S3, us-east-1, 28 Feb 2017 | [AWS summary](https://aws.amazon.com/message/41926/) | A playbook command to remove a few billing servers had a wrong input and removed far more, including index and placement subsystems; both needed full restarts that had not been done in years; about 4 hours until fully recovered. Fixes: tool removes capacity slowly with minimum-capacity safeguards; more cells. |
| GitHub, 21 Oct 2018 | [GitHub post-incident analysis](https://github.blog/news-insights/company-news/oct21-post-incident-analysis/) | 43 seconds of lost connectivity let Orchestrator (Raft) fail MySQL primaries over to the West Coast; both sides had unreplicated writes; 24 h 11 min of degraded service while restoring from backups; data integrity chosen over availability. |
| Cloudflare, 2 Jul 2019 | [Cloudflare blog](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/) | A WAF rule with a regular expression that backtracked enormously was pushed globally at once and exhausted HTTP-serving CPU; 27 minutes of outage. |
| Roblox, 28–31 Oct 2021 | [Roblox return to service](https://corp.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021) | A new Consul streaming feature under heavy load caused contention, plus a pathological BoltDB performance issue; 73 hours down. |
| Facebook, 4 Oct 2021 | [Meta engineering](https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/) | A maintenance command took down the whole backbone; a bug in the audit tool failed to stop it; DNS servers withdrew their BGP routes because they could not reach data centers; internal tools also failed; engineers had to go onsite. |
| CrowdStrike, 19 Jul 2024 | [CrowdStrike preliminary PIR](https://www.crowdstrike.com/en-us/blog/falcon-content-update-preliminary-post-incident-report/) | A content update (Channel File 291) passed a buggy validator and caused an out-of-bounds read in the Windows sensor, crashing Windows hosts; reverted after 78 minutes; fix: staged (canary) rollout for content updates. |
| AWS us-east-1, 19–20 Oct 2025 | [AWS summary](https://aws.amazon.com/message/101925/) | A latent race condition between two DNS Enactors left DynamoDB's regional endpoint with an empty DNS record; EC2's lease manager then entered congestive collapse; NLB health checks flapped; about 14.5 hours end to end. |

## Tasks

Status: ☐ to do · ☑ done. Commit after each group.

- ☑ S1 Studio over time: traffic shapes, faults (zone outage, slow database, hot key, retry storm, cache flush, dependency outage), minute-by-minute model (autoscaling delay, backlog, cold starts, cache warm-up), charts, event log, minute scrubber on the diagram; smoke checks.
- ☑ S2 Incidents: 8 drills (dashboards, logs, traces, root-cause question in a stable shuffled order, hints, mitigation and prevention) and 7 postmortems from the companies' own reports, linked to labs, with interview questions that also appear as a flashcard deck. When S6 and S7 add the `cdc` and `gc-pauses` labs, link them from the poison-message and gc-pauses drills.
- ☑ S3 Build-it exercises: 12 exercises (LRU cache, token bucket, backoff with jitter, sliding window, circuit breaker, consistent hashing, Bloom filter, Snowflake ids, geohash, vector clocks, Raft voting, count-min sketch with top-K), 94 tests. Code runs in a Web Worker stopped after 6 s; results stream in per test so a slow test is named. Smoke runs the shared harness in Node: every reference solution passes and every starter fails all tests. Speed tests catch O(n) answers (an array-based LRU fails at about 4 s).
- ☑ S4 Low-level design: 6 designs (parking lot, vending machine, rate limiter library, elevator, expense sharing, movie seat holds) with clarifying questions, a plan for the round, class diagrams, patterns and why, concurrency notes, mistakes and follow-ups. The code shown is the real TypeScript in `src/lld/code/`, which the smoke test runs through scenarios. 4 API reviews (orders, feed, upload, payments) with 25 marked problems, self-scoring and a fixed version, plus an API review checklist.
- ☑ S5 ML system design: 5 questions in a new "ML systems" category (video recommendations, feed ranking, feature store, training and serving platform, real-time fraud detection) with 16 deep dives, sources checked (YouTube paper, Meta feed ranking, Feast, Uber Michelangelo, Google MLOps, Sculley et al., Stripe Radar, SageMaker Feature Store). ML cheat sheet (12 steps). Studio example `recsys` with candidate generation, feature store, ranking, event stream and nightly training; 3 journeys. Company themes "Recommendations" now link to the question.
- ☑ S6 Database labs: `isolation-levels` (MVCC row versions, read committed vs snapshot vs SSI on the on-call doctors write skew, FOR UPDATE fix, non-repeatable read, VACUUM), `query-plans` (real SQLite EXPLAIN on 65k rows: scans, composite index order, ORDER BY LIMIT, joins, expression and covering indexes, your own query), `cdc` (dual write vs Debezium-style log reading vs outbox: crash, race, consumer lag, tombstones; the poison-message drill links to it), `dynamodb-modeling` (single-table vs per-entity tables: Query vs Scan cost, GSI, sort-key ranges, hot partition and write sharding). Each has an explanation and 5 interview questions; behaviour checked per setting.
- ☑ S7 Performance labs in a new Performance category: `tail-latency` (fan-out turns a 2% slow call into the common case; hedging and deadlines; a 300 ms checkout budget), `littles-law` (seeded queue simulation, L = λW measured, the utilization hockey stick, spike recovery, sizing workers for a p99 target), `threads-vs-event-loop` (200-thread pool vs Node.js event loop vs virtual threads under I/O traffic, a slow database and a CPU hog), `gc-pauses` (G1, Parallel and ZGC with a bounded or unbounded cache and 8 or 16 GB heap: full GCs, allocation stalls, OutOfMemoryError, GC log and heap histogram). The GC incident drill links to it.
- ☑ S8 Operations labs in a new Operations category: `slo-error-budget` (99.9% over 30 days, multi-window burn-rate rules from the SRE workbook, pages vs tickets, release policy), `capacity-cost` (users to peak req/s, N+1 per zone, replicas, storage, tiered egress and CDN pricing, cost levers), `strangler-migration` (facade, dual write vs CDC, backfill, shadow reads, gradual switch, retire; the skipped-step and big-bang mistakes), `multi-tenancy` (pool, bridge, silo with noisy neighbours, row-level security, onboarding, migrations and cost per tenant).
- ☑ S9 Senior and staff skills page (`#/interview/staff`): senior vs staff expectations, a design doc template with reviewer questions and a full 2-page example (reliable order notifications with an outbox), 2 flawed docs to review with 13 marked problems (reuses the API review page), 3 ADRs, 8 legacy-system techniques with a first-year plan, a design review checklist and 5 interview questions (also a flashcard deck).
- ☑ S10 Levels: every backend lab has Beginner, Intermediate or Advanced (`src/progress/levels.ts`) with direct prerequisites shown in the lab header and level letters in the nav; questions, exercises, designs, drills and reviews keep their own levels. Dashboard `#/interview/progress`: 149 items in three levels, done counts per kind, next steps (lowest unfinished level, ready items first), export, import and reset. Smoke checks: every lab has a level, prerequisites exist, no cycles, no prerequisite harder than its lab, a new learner gets 6 ready beginner steps.
- ☑ S11 Mock interviewer on the practice page. Offline reviewer (no AI, nothing leaves the browser): per-step concept coverage against the reference, tips, a rubric estimate, follow-up questions about the gaps, and answer comparison with model answers. Optional AI mode through `server/interviewer.mjs` (no dependencies; Anthropic Messages API, any OpenAI-compatible API including local Ollama, or a mock): one follow-up at a time per step, replies to answers, rubric grading as validated JSON. The key stays in the server; it binds to 127.0.0.1, checks origins, limits body size, field lengths and request rate, and never logs notes. `npm run interviewer:test` checks endpoints, limits and both adapters against a fake provider.
- ☑ S12 Checks, browser pass, build, docs.

## Results

| Area | Before | After |
| --- | --- | --- |
| Backend labs | 64 | 76 (Databases +3, new Performance and Operations categories with 4 each, CDC in Data processing) |
| Design questions | 36 | 41 (new ML systems category) |
| Studio examples | 25 | 26 (video recommendations), plus the minute-by-minute mode with faults |
| Lab interview Q&A | 256 | 309 |
| New practice formats | | 12 build-it exercises (94 tests), 6 low-level designs, 4 API reviews, 2 design-doc reviews, 8 incident drills, 7 postmortems, staff page, progress dashboard, mock interviewer |

Checks at the end:

- `npm run smoke`: 76 labs and 294 cloud services, 1,804 action runs, 0 failures; 6,165 studio designs simulated; 41 questions, 309 lab Q&A, 1,429 cloud Q&A, 8 drills, 7 postmortems; 12 exercises whose reference solutions pass and starters fail all 94 tests; 6 LLD code scenarios and 6 reviews; levels, prerequisites and the offline reviewer.
- `npm run interviewer:test`: endpoints, CORS, limits, rate limit, and the Anthropic and OpenAI-compatible adapters against a fake provider.
- Browser suites (headless Chrome): all 76 labs, all cloud pages, all 26 studio examples, question bank and practice, hub pages, drills, exercises (including an infinite loop and a slow solution), LLD and reviews, the new labs, staff page, progress (export, reset, import), mock interviewer (offline and through the mock server), and a build served from a subfolder as GitHub Pages would. No page errors.
- Build: one JavaScript file of 2.02 MB (704 KB gzipped), up from 1.53 MB. Splitting the interview, cloud and studio sections into lazy-loaded chunks would cut the first load; not done yet.
