import type { InterviewQA } from '../engine/types';
import type { ApiReview } from '../lld/data';

const qa = (q: string, a: string, points?: string[]): InterviewQA => ({ q, a, points });

/** What changes as engineers grow from senior to staff. */
export const LEVEL_TABLE: { area: string; senior: string; staff: string }[] = [
  { area: 'Scope', senior: 'A service or a feature end to end, inside one team.', staff: 'A problem that spans several teams or systems, often one nobody owns yet.' },
  { area: 'Ambiguity', senior: 'Turns a defined problem into a good design.', staff: 'Finds which problem is worth solving, and defines it so others can execute.' },
  { area: 'Decisions', senior: 'Makes sound trade-offs and explains them.', staff: 'Makes decisions that stick across teams, writes them down, and revisits them when facts change.' },
  { area: 'Influence', senior: 'Mentors teammates, leads reviews.', staff: 'Aligns people they do not manage; changes how several teams work.' },
  { area: 'Writing', senior: 'Clear design docs for their own work.', staff: 'Strategy docs, decision records and reviews that others reuse.' },
  { area: 'Risk', senior: 'Ships safely: tests, rollouts, monitoring.', staff: 'Sees systemic risk early (a shared database, a fragile dependency) and fixes it before it becomes an incident.' },
];

export interface DocSection {
  name: string;
  write: string;
  reviewerAsks: string;
}
export const DOC_TEMPLATE: DocSection[] = [
  { name: 'Context and problem', write: 'What is happening now, who is affected and how much, with numbers. Link the incident, the metric or the customer request.', reviewerAsks: 'Is this a real problem, and how do we know?' },
  { name: 'Goals and non-goals', write: 'What success looks like (measurable), and what this project will deliberately not do.', reviewerAsks: 'How will we know it worked? What is out of scope?' },
  { name: 'Proposal', write: 'The design: components, data flow, APIs, data model. A diagram. Enough detail that another engineer could build it.', reviewerAsks: 'Could someone else implement this from the doc?' },
  { name: 'Alternatives considered', write: 'At least two real options, including "do nothing", with why each was not chosen.', reviewerAsks: 'Why this and not the simpler option?' },
  { name: 'Trade-offs and risks', write: 'What gets worse (cost, latency, complexity), what could go wrong, and how you would notice.', reviewerAsks: 'What is the worst case, and what is the blast radius?' },
  { name: 'Rollout and rollback', write: 'Phases, feature flags, migration steps, how to go back at each step.', reviewerAsks: 'Can we ship it gradually and undo it?' },
  { name: 'Operations', write: 'Metrics, alerts, SLO impact, on-call ownership, runbook, cost.', reviewerAsks: 'Who gets paged, and how do they debug it?' },
  { name: 'Open questions', write: 'What is not decided yet and who will decide it by when.', reviewerAsks: 'What do you need from us?' },
];

export const DOC_EXAMPLE: { title: string; meta: string; sections: { h: string; p: string[] }[] } = {
  title: 'Design doc: reliable order notifications',
  meta: 'Author: platform team · Reviewers: orders, notifications, SRE · Status: approved · 2 pages',
  sections: [
    { h: 'Context and problem', p: ['Checkout sends the confirmation email inside the request by calling the email provider. When the provider is slow (3 incidents last quarter), checkout p99 rises from 400 ms to 6 s, and timeouts roll back paid orders. When an order server crashes after the commit, the email is never sent: about 0.2% of orders (1,900 last month) got no confirmation, and support tickets about it are 8% of all tickets.'] },
    { h: 'Goals', p: ['Checkout latency no longer depends on email, SMS or push providers.', 'Every committed order produces exactly one confirmation, within 1 minute at p99.', 'Measurable: checkout p99 under 500 ms during a provider outage; reconciliation finds 0 missing confirmations per day.'] },
    { h: 'Non-goals', p: ['Redesigning notification templates or preferences.', 'Moving other services (refunds, shipping) in this project; the design should allow it later.'] },
    { h: 'Proposal', p: ['In the same transaction as the order, insert a row into an outbox table (event id, type, payload).', 'A relay process reads new outbox rows, publishes them to the notifications queue (SQS) and marks them sent. Delivery is at least once.', 'The notification service consumes the queue, de-duplicates by event id, renders and sends through the provider with retries and backoff, and stores the result. After 5 failed attempts the message goes to a dead-letter queue with an alert.', 'Diagram: order service → orders DB (orders + outbox) → relay → SQS → notification worker → provider.'] },
    { h: 'Alternatives considered', p: ['Keep sending inline, with a shorter timeout and retries: cheapest, but checkout still depends on the provider and crashes still lose emails.', 'Publish to the queue right after the commit: simple, but a crash between commit and publish loses the event (the dual-write problem).', 'CDC on the orders table (Debezium): no outbox table, but it exposes the orders schema as the event contract and adds Kafka Connect to operate. Kept as a future option if more teams need order events.'] },
    { h: 'Trade-offs and risks', p: ['Emails arrive seconds later instead of instantly; product agreed this is fine.', 'Duplicates are possible (at least once); handled by the event-id check.', 'The outbox table grows; a daily job deletes sent rows older than 7 days.', 'If the relay stops, notifications stop silently: alert on the age of the oldest unsent outbox row.'] },
    { h: 'Rollout and rollback', p: ['1. Write outbox rows and run the relay in shadow mode (publish, but the worker only logs).', '2. Enable sending for 5% of orders behind a flag, with the inline email turned off for those orders.', '3. 100% after one week with no missing or duplicate confirmations.', 'Rollback at any step: flip the flag back to inline sending; outbox rows are harmless.'] },
    { h: 'Operations', p: ['Metrics: outbox lag, queue age, send success rate, duplicates suppressed, DLQ size.', 'Alerts: oldest unsent outbox row over 2 minutes; DLQ not empty.', 'Owner: notifications team on-call; runbook linked.', 'Cost: about $40 per month for SQS and the relay.'] },
    { h: 'Open questions', p: ['Should SMS use the same queue or a separate one with its own rate limit? Notifications team to decide before step 2.'] },
  ],
};

/** Flawed design docs to review, in the same shape as the API reviews. */
export const DOC_REVIEWS: ApiReview[] = [
  {
    id: 'doc-rewrite',
    title: 'A plan to rewrite the search service',
    icon: '📝',
    level: 'Intermediate',
    context: 'A senior engineer shares this one-page doc and asks for approval to start next sprint. Review it as you would in a design review.',
    before: `Title: Rewrite search in Rust

Problem
Search is slow and the code is old and hard to work with.

Proposal
We will rewrite the search service in Rust using a new custom index
instead of Elasticsearch. Rust is much faster than Java.

Plan
- Build the new service in a separate repo (8 weeks).
- On launch day, switch all traffic to the new service.

The team is excited about this and it will make search great.`,
    issues: [
      { find: 'Search is slow and the code is old', title: 'No measured problem', severity: 'high', why: 'Slow for whom, how slow, and how often? Without numbers (p99, error rate, user impact, cost) nobody can judge whether the project is worth it or whether it succeeded.', fix: 'State the problem with data: "search p99 is 1.8 s at peak, 4% of searches time out, conversion drops 3% when p99 > 1 s".' },
      { find: 'We will rewrite the search service in Rust', title: 'Solution before diagnosis', severity: 'high', why: 'The doc jumps to a language and a rewrite without saying where the time goes. If the slowness is in queries, the index layout or the cluster size, a rewrite will not fix it.', fix: 'Profile first and say what causes the latency (for example deep pagination and unbounded wildcard queries), then propose the smallest change that fixes it.' },
      { find: 'instead of Elasticsearch', title: 'Replacing a mature system with a custom one', severity: 'high', why: 'A custom index means building relevance, replication, re-indexing and operations from scratch, and owning it forever.', fix: 'Justify why Elasticsearch or OpenSearch cannot be tuned (sharding, mappings, query changes), and what it would cost to build and run the replacement.' },
      { find: 'Rust is much faster than Java', title: 'Claim without evidence', severity: 'medium', why: 'Language speed rarely dominates a search service; I/O, index structure and query shape do.', fix: 'Benchmark the actual bottleneck, or drop the claim.' },
      { find: 'On launch day, switch all traffic', title: 'Big-bang rollout with no way back', severity: 'high', why: 'Switching everything at once means any bug hits every user, and there is no plan to roll back or compare results.', fix: 'Shadow traffic and compare results, then a gradual rollout behind a flag (1%, 10%, 100%) with rollback.' },
      { find: 'Build the new service in a separate repo (8 weeks)', title: 'No alternatives, scope or non-goals', severity: 'medium', why: 'Rewrites usually take far longer than planned because the old system\'s behaviour is undocumented. There is no cheaper option to compare with.', fix: 'Add alternatives (tune the queries, add caching, scale the cluster, rewrite only the slow path) and non-goals.' },
      { find: 'The team is excited about this', title: 'No operations, ownership or success metric', severity: 'medium', why: 'Who runs it, who is on call, what is the SLO, what does it cost? Excitement is not a success criterion.', fix: 'Add metrics that define done, on-call ownership, cost and a decision date to stop if results are not there.' },
    ],
    after: `Title: Cut search p99 from 1.8 s to 400 ms

Problem (with data)
p99 1.8 s at peak; 4% timeouts; profiling shows 70% of slow queries are
deep pagination (page > 50) and leading-wildcard queries.

Goals / non-goals
Goal: p99 < 400 ms, timeouts < 0.1%. Non-goal: changing ranking.

Options
A. Search-after pagination + block leading wildcards + an edge-ngram field (chosen: 3 weeks)
B. Bigger cluster (+$9k/month, fixes half of it)
C. Rewrite with a custom index (6+ months, new on-call burden)

Rollout
Shadow-compare results, then 1% → 10% → 100% behind a flag; rollback by flag.

Operations
SLO on p99; dashboards per query type; owner: search team on-call.`,
    labs: ['full-text-search', 'pagination', 'observability'],
  },
  {
    id: 'doc-cache',
    title: 'A plan to add a cache to the product API',
    icon: '🗃️',
    level: 'Advanced',
    context: 'The product team wants this approved quickly before a sale event in two weeks. The product API serves prices and stock to the web and mobile apps.',
    before: `Title: Product API caching

Problem
The product database CPU reaches 90% during sales; p99 is 900 ms.

Proposal
Put Redis in front of the database. On a read, check Redis; if it is
missing, read the database and store it in Redis forever.

Prices and stock come from the same endpoint, so both are cached.

When Redis is down the API returns errors until it is back.

Expected result: the database will be fine.`,
    issues: [
      { find: 'store it in Redis forever', title: 'No invalidation or expiry', severity: 'high', why: 'Cached products never change: price updates, new images and removed products are never seen until someone flushes Redis.', fix: 'Set a TTL suited to each field and invalidate on writes (delete the key when a product changes, or publish change events).' },
      { find: 'Prices and stock come from the same endpoint, so both are cached', title: 'Stale prices and stock are a business risk', severity: 'high', why: 'Selling at an old price or selling items that are out of stock during a sale causes refunds and legal issues. Data with different freshness needs should not share one cache entry.', fix: 'Cache the slow-changing catalog data with a TTL; read stock and price from a fast source of truth (or cache with a few seconds TTL plus a check at checkout).' },
      { find: 'if it is\nmissing, read the database', title: 'Cache stampede not considered', severity: 'high', why: 'When a hot product\'s key expires (or after a flush or Redis restart), thousands of requests miss at once and hit the database, exactly during the sale.', fix: 'Request coalescing (one loader per key), early refresh before expiry, TTL jitter, and warming the hottest keys before the sale.' },
      { find: 'When Redis is down the API returns errors', title: 'The cache becomes a single point of failure', severity: 'medium', why: 'An optimization now takes the whole product API down when it fails.', fix: 'Fall back to the database with a concurrency limit, and run Redis with replicas and automatic failover.' },
      { find: 'Expected result: the database will be fine.', title: 'No expected hit rate, sizing or success metric', severity: 'medium', why: 'Without an expected hit rate there is no way to know how much load is removed, how big the cache must be, or whether it worked.', fix: 'Estimate the hit rate from access logs (for example the top 5% of products get 80% of reads), size memory, and define success as database CPU under 50% and p99 under 200 ms at sale traffic.' },
      { find: 'The product database CPU reaches 90% during sales', title: 'No alternatives or load test', severity: 'low', why: 'Maybe a missing index, a read replica or a CDN for the catalog solves it more simply. Nothing has been tested at sale traffic.', fix: 'List the options with their cost, and load-test the chosen one at 2× the expected sale traffic before the event.' },
    ],
    after: `Title: Survive the sale: product API at 3× traffic

Problem: DB CPU 90% and p99 900 ms at sale peak; 80% of reads hit 5% of products.
Goal: DB CPU < 50%, p99 < 200 ms at 3× normal traffic. Non-goal: changing the schema.

Design
- Catalog fields (name, images, description): Redis cache-aside, TTL 10 min ± jitter,
  deleted on product update events. Request coalescing per key. Pre-warm top 10k products.
- Price and stock: not cached for checkout; product pages use a 5 s TTL and checkout re-reads.
- Redis down: fall back to the DB behind a concurrency limit; Redis has a replica with failover.

Alternatives: read replica (+$700/month, helps CPU, not latency); CDN for catalog JSON.
Validation: load test at 2× sale traffic; dashboards for hit rate, DB CPU, p99.
Rollout: flag per endpoint; rollback by flag.`,
    labs: ['cache-aside', 'cache-stampede', 'http-caching', 'cache-eviction'],
  },
];

export interface Adr {
  id: string;
  title: string;
  status: string;
  context: string;
  decision: string;
  alternatives: string[];
  consequences: string[];
}
export const ADRS: Adr[] = [
  {
    id: 'ADR-007',
    title: 'Use PostgreSQL, not DynamoDB, for the orders service',
    status: 'Accepted · 2025-03-04',
    context: 'Orders need multi-row transactions (order, items, payment state), ad-hoc queries for support and finance, and reach about 300 writes per second at peak. The team knows PostgreSQL; nobody has run DynamoDB in production.',
    decision: 'Use Amazon Aurora PostgreSQL with one writer and two readers. Revisit if writes exceed 5,000 per second or a single table passes 2 TB.',
    alternatives: ['DynamoDB: scales further and needs no capacity planning, but transactions are limited and every new query needs a new index or a pipeline.', 'MongoDB: flexible documents, but the team has no experience operating it and joins for finance reports are harder.'],
    consequences: ['Good: transactions, SQL for support and finance, familiar tooling.', 'Bad: vertical scaling limit for writes; sharding later would be a project.', 'Follow-up: archive orders older than 2 years to S3 to keep tables small.'],
  },
  {
    id: 'ADR-012',
    title: 'Publish domain events with a transactional outbox',
    status: 'Accepted · 2025-06-18',
    context: 'Three services need order events. Publishing to Kafka after the commit lost events when pods crashed during deploys (about 40 a week).',
    decision: 'Each service writes events to an outbox table in the same transaction as its change; a shared relay publishes them to Kafka. Consumers must be idempotent (dedupe by event id).',
    alternatives: ['CDC on business tables: no code changes, but table schemas become public contracts.', 'Retry publishing in the request: still loses events on crashes.'],
    consequences: ['Good: no lost events; events have designed, versioned schemas.', 'Bad: one more table per service; the relay must be monitored.', 'Supersedes ADR-009 (publish after commit).'],
  },
  {
    id: 'ADR-015',
    title: 'Cursor pagination for all public list endpoints',
    status: 'Accepted · 2025-09-02',
    context: 'Offset pagination on the public API caused timeouts on deep pages and duplicates in live feeds. Partners asked for stable paging for exports.',
    decision: 'All new public list endpoints use opaque cursors with limit (default 20, max 100). Existing offset endpoints keep working and are deprecated with a Sunset date 12 months out.',
    alternatives: ['Keep offsets with a max page: simple, but still wrong results on changing data.', 'Keyset pagination exposed as raw fields: works, but leaks sort keys into the API contract.'],
    consequences: ['Good: constant-time pages, stable results.', 'Bad: no "jump to page 37"; clients must follow cursors.', 'Follow-up: SDKs get an iterator helper.'],
  },
];

export interface LegacyMove {
  name: string;
  when: string;
  how: string;
  labs: string[];
}
export const LEGACY_MOVES: LegacyMove[] = [
  { name: 'Characterization tests first', when: 'Before changing code nobody fully understands.', how: 'Write tests that record what the system does today (inputs and outputs, including odd cases), so changes that alter behaviour are caught.', labs: [] },
  { name: 'Find seams', when: 'Code with hard-wired dependencies (database calls everywhere, global state).', how: 'Introduce an interface at a boundary (a repository, a client wrapper) so the code can be tested and later re-pointed. Michael Feathers calls these seams.', labs: [] },
  { name: 'Strangler fig', when: 'Replacing a large system or moving a capability out of a monolith.', how: 'Put a facade in front, move one route or capability at a time to the new system, and retire the old path when nothing uses it.', labs: ['strangler-migration'] },
  { name: 'Branch by abstraction', when: 'Replacing a component used in many places inside one code base (a library, a data access layer).', how: 'Add an abstraction over the old component, move callers to it, build the new implementation behind it, switch with a flag, then delete the old one. Everything stays on the main branch.', labs: [] },
  { name: 'Expand and contract', when: 'Changing a schema or an API that live clients use.', how: 'Add the new shape next to the old, write both, migrate data and readers, then remove the old shape in a later release.', labs: ['migrations'] },
  { name: 'Parallel run and shadow traffic', when: 'The new path must give the same answers as the old one.', how: 'Run both, serve the old result, compare and log differences (GitHub\'s Scientist library does this), and switch when differences are understood.', labs: ['strangler-migration'] },
  { name: 'Feature flags and dark launches', when: 'Any risky change.', how: 'Ship code turned off, enable it for internal users, then a percentage, with an instant off switch. Remove the flag when done.', labs: ['ci-cd'] },
  { name: 'Modular monolith before microservices', when: 'A tangled monolith where teams step on each other.', how: 'Draw module boundaries with owned data and enforced interfaces inside the monolith first. Extract a service only when a module needs independent scaling or deploys.', labs: ['microservices'] },
];

export const LEGACY_PLAN: { phase: string; items: string[] }[] = [
  { phase: 'Month 1–2: understand and stabilize', items: ['Map the system: modules, data ownership, who calls what (traces help).', 'Add monitoring and SLOs for the top user journeys; fix the top incident causes.', 'Characterization tests around the parts you will change first.'] },
  { phase: 'Month 3–6: create boundaries', items: ['Pick the first capability with the most pain and clearest boundary (for example notifications).', 'Introduce a facade and module interfaces; stop new code from reaching into shared tables (lint rules, database permissions).', 'Write the decision down as an ADR and share the roadmap.'] },
  { phase: 'Month 6–12: move capabilities', items: ['Strangle the first capability out: CDC or outbox for its data, backfill, shadow, switch, retire.', 'Measure: deploy frequency, incident count, lead time. Show progress in numbers.', 'Repeat with the next capability; stop when the remaining monolith is healthy enough, not when it is gone.'] },
];

export const DESIGN_REVIEW_CHECKLIST: { area: string; items: string[] }[] = [
  { area: 'Problem', items: ['Is the problem stated with data, and is it the most important one to solve now?', 'Are goals measurable and non-goals explicit?'] },
  { area: 'Design', items: ['Are the simplest alternatives (including doing nothing) compared honestly?', 'Is data ownership clear: who writes which data, and who reads it?', 'What happens when each dependency is slow or down?'] },
  { area: 'Scale and cost', items: ['Are there rough numbers for traffic, data size and growth?', 'What does it cost to run, and how does cost grow?'] },
  { area: 'Delivery', items: ['Can it ship in small, reversible steps behind flags?', 'Is there a data migration, and is it backfilled and verified?', 'What is the rollback at each step?'] },
  { area: 'Operations', items: ['Which metrics and alerts show it works, and who is on call?', 'Does it change any SLO, and is the error budget enough for the rollout?', 'Security and privacy: new data, new access, new attack surface?'] },
];

export const STAFF_QA: InterviewQA[] = [
  qa('How do you decide between rewriting a system and improving it in place?', 'I start from the problem and its cost, not from the code\'s age. Rewrites lose years of undocumented behaviour and usually take far longer than planned, so I prefer incremental change: tests around current behaviour, seams, and strangling one capability at a time. A rewrite makes sense only when the platform itself blocks the goal (an unsupported runtime, a data model that cannot represent the business), and even then I ship it in slices behind a facade with shadow comparisons.', ['Problem and cost first', 'Incremental by default', 'Rewrite only when the platform blocks the goal, in slices']),
  qa('What makes a design doc get approved quickly?', 'A clear problem with data, goals and non-goals, a proposal another engineer could build, honest alternatives including the simple one, the risks and how we would notice them, and a reversible rollout. I share an early draft with the people most affected, so the review is about details, not surprises, and I list open questions with owners.', ['Data, goals, non-goals', 'Alternatives, risks, rollout', 'Pre-review with stakeholders']),
  qa('What is an architecture decision record and why keep them?', 'A short document for one significant decision: context, the decision, alternatives considered and consequences, with a status and date. Kept next to the code, they explain why things are the way they are, so new engineers do not re-argue old decisions blindly, and when facts change a new ADR supersedes the old one instead of the history being lost.', ['Context, decision, alternatives, consequences', 'Kept with the code', 'Superseded, not edited']),
  qa('Tell me about a time you drove a technical change across several teams. What would a strong answer include?', 'The situation and why it mattered in numbers; how you built agreement (a written proposal, talking to each team about their constraints, a pilot with one team); how you made adoption easy (tooling, migration guides, doing the first migrations yourself); how you tracked progress; what went wrong and what you changed; and the measured result. Interviewers listen for influence without authority and for owning the outcome, not only the design.', ['Problem in numbers', 'Alignment and pilot', 'Made it easy, measured the result']),
  qa('A decision you made a year ago turns out to be wrong. What do you do?', 'Say so early and plainly, with the evidence. Estimate the cost of keeping it versus changing it, propose a path (often incremental), and record the new decision in an ADR that supersedes the old one, including what we learned. Blaming the old context is not useful; the decision was made with the information available then.', ['Raise it with evidence', 'Cost of change vs keeping', 'New ADR supersedes']),
];
