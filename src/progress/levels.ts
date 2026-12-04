/**
 * Levels and prerequisites for the backend labs. Questions, exercises, designs, drills and reviews
 * carry their own level; this file adds it for labs and builds the beginner-to-pro path.
 */
export type Level = 'Beginner' | 'Intermediate' | 'Advanced';
export const LEVELS: Level[] = ['Beginner', 'Intermediate', 'Advanced'];
export const LEVEL_INFO: Record<Level, { name: string; goal: string }> = {
  Beginner: { name: 'Level 1 · Foundations', goal: 'How a request travels, how APIs, databases and caches work, and the basics of security. Enough to build and explain a simple web service.' },
  Intermediate: { name: 'Level 2 · Building at scale', goal: 'Making services fast and reliable under load: replication and sharding, queues, rate limits, retries, auth flows, performance and the first system design interviews.' },
  Advanced: { name: 'Level 3 · Distributed systems and operations', goal: 'Consensus, transactions across services, isolation anomalies, tail latency, migrations, multi-region and multi-tenancy, plus the hard interview questions and staff-level skills.' },
};

const B = 'Beginner';
const I = 'Intermediate';
const A = 'Advanced';
export const LAB_LEVEL: Record<string, Level> = {
  'request-lifecycle': B, 'https-mitm': B,
  'rest-crud': B, 'graphql-vs-rest': B, grpc: I, pagination: B, idempotency: I, webhooks: I,
  'sql-indexes': B, transactions: B, 'race-conditions': I, 'n-plus-one': I, normalization: B, migrations: B, replication: I, sharding: I, 'connection-pool': I, 'cap-theorem': I, 'sql-vs-nosql': I, 'lsm-tree': A, 'isolation-levels': A, 'query-plans': I, 'dynamodb-modeling': I,
  'cache-aside': B, 'cache-eviction': I, 'cache-stampede': I, 'http-caching': B, cdn: B,
  'password-hashing': B, 'basic-auth': B, 'session-cookies': B, jwt: I, 'oauth-oidc': I, rbac: I,
  'sql-injection': B, 'xss-csp': B, cors: B, csrf: I, 'rate-limiting': I,
  'load-balancing': B, 'circuit-breaker': I, 'retries-backoff': I, backpressure: I,
  'tail-latency': A, 'littles-law': I, 'threads-vs-event-loop': I, 'gc-pauses': A,
  'slo-error-budget': I, 'capacity-cost': I, 'strangler-migration': A, 'multi-tenancy': A,
  microservices: I, saga: A, 'event-sourcing': A, serverless: I,
  'message-queue': B, kafka: I,
  'unique-ids': I, 'quorum-kv': A, raft: A, 'distributed-lock': A, 'two-phase-commit': A, 'multi-region': A, 'collab-editing': A,
  'bloom-filter': I, 'stream-processing': A, cdc: A,
  realtime: B, 'full-text-search': I, 'geo-index': I,
  'reverse-proxy': B, 'ci-cd': B, kubernetes: I,
  observability: I,
  rag: I, 'llm-tools-streaming': I,
};

/** Labs worth doing first. Only direct prerequisites are listed. */
export const LAB_PREREQS: Record<string, string[]> = {
  'https-mitm': ['request-lifecycle'],
  'rest-crud': ['request-lifecycle'],
  'graphql-vs-rest': ['rest-crud'], grpc: ['rest-crud'], pagination: ['rest-crud'], idempotency: ['rest-crud'], webhooks: ['idempotency'],
  'race-conditions': ['transactions'], 'isolation-levels': ['race-conditions'], 'query-plans': ['sql-indexes'], 'n-plus-one': ['sql-indexes'],
  replication: ['transactions'], sharding: ['replication'], 'cap-theorem': ['replication'], 'connection-pool': ['transactions'], 'sql-vs-nosql': ['normalization'], 'dynamodb-modeling': ['sql-vs-nosql'], 'lsm-tree': ['sql-indexes'],
  'cache-eviction': ['cache-aside'], 'cache-stampede': ['cache-aside'], 'http-caching': ['request-lifecycle'], cdn: ['http-caching'],
  'session-cookies': ['password-hashing'], jwt: ['session-cookies'], 'oauth-oidc': ['jwt'], rbac: ['jwt'],
  csrf: ['session-cookies'], cors: ['rest-crud'], 'xss-csp': ['rest-crud'], 'rate-limiting': ['cache-aside'],
  'circuit-breaker': ['retries-backoff'], backpressure: ['load-balancing'],
  'tail-latency': ['load-balancing'], 'littles-law': ['load-balancing'], 'threads-vs-event-loop': ['littles-law'], 'gc-pauses': ['tail-latency'],
  'slo-error-budget': ['observability'], 'capacity-cost': ['littles-law'], 'strangler-migration': ['migrations', 'cdc'], 'multi-tenancy': ['rate-limiting', 'rbac'],
  microservices: ['rest-crud'], saga: ['microservices', 'message-queue'], 'event-sourcing': ['message-queue'], serverless: ['load-balancing'],
  kafka: ['message-queue'],
  'unique-ids': ['sharding'], 'quorum-kv': ['replication', 'cap-theorem'], raft: ['replication'], 'distributed-lock': ['raft'], 'two-phase-commit': ['transactions'], 'multi-region': ['replication'], 'collab-editing': ['realtime'],
  'stream-processing': ['kafka'], cdc: ['kafka', 'replication'],
  'full-text-search': ['sql-indexes'], 'geo-index': ['sql-indexes'],
  kubernetes: ['ci-cd'],
  rag: ['full-text-search'], 'llm-tools-streaming': ['realtime'],
};

export const questionLevel = (l: 'Easy' | 'Medium' | 'Hard'): Level => (l === 'Easy' ? 'Beginner' : l === 'Medium' ? 'Intermediate' : 'Advanced');
export const levelClass = (l: Level) => `lvl-${l.toLowerCase()}`;
