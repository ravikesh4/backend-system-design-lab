import type { InterviewQA } from '../../engine/types';
import { qa } from './internet-apis';

export const databaseQA: Record<string, InterviewQA[]> = {
  'sql-indexes': [
    qa(
      'How does a database index speed up a query, and what does it cost?',
      'A B-tree index keeps the indexed values sorted with pointers to rows, so a lookup walks a few levels (log n) instead of scanning every row. Range queries and ORDER BY on the indexed columns are also fast. The cost: every insert, update and delete must update each index, indexes take storage and memory, and too many indexes slow writes. Index the columns you filter, join and sort on, and check with EXPLAIN.',
      ['B-tree: O(log n) lookup, sorted ranges', 'Writes pay for every index', 'Verify with EXPLAIN'],
    ),
    qa(
      'How do you order the columns in a composite index?',
      'The index is sorted by the first column, then the second, so it helps queries that filter on a left prefix. Put equality filters first and the range or sort column last: for WHERE user_id = ? AND created_at > ? ORDER BY created_at, use (user_id, created_at). An index on (created_at, user_id) would not help the per-user query much.',
      ['Leftmost prefix rule', 'Equality columns first, range/sort last'],
    ),
    qa(
      'What is a covering index?',
      'An index that contains every column the query needs, so the database answers from the index without reading the table rows (an index-only scan). In Postgres you add extra columns with INCLUDE. It saves random reads on hot queries.',
      ['INCLUDE extra columns → index-only scan'],
      'deep',
    ),
    qa(
      'When will the database ignore your index?',
      'When the filter matches a large share of rows (a full scan is cheaper), when a function wraps the column (WHERE lower(email) = …) unless you index the expression, when types do not match, with leading wildcards (LIKE \'%abc\'), or when statistics are stale. EXPLAIN ANALYZE shows what the planner chose.',
      ['Low selectivity, functions on columns, leading wildcard'],
      'deep',
    ),
  ],
  transactions: [
    qa(
      'What does ACID mean?',
      'Atomicity: all changes in a transaction happen or none do. Consistency: constraints hold before and after. Isolation: concurrent transactions do not see each other\'s partial work (to the degree of the isolation level). Durability: once committed, the change survives a crash, because it was written to the write-ahead log first.',
      ['A: all or nothing (rollback)', 'I: isolation levels', 'D: WAL fsync before commit'],
    ),
    qa(
      'Explain isolation levels and the anomalies they prevent.',
      'Read committed (Postgres default) prevents dirty reads, but the same query can return different results within a transaction. Repeatable read / snapshot isolation gives a stable snapshot, preventing non-repeatable reads, but allows write skew (two transactions read the same data and write different rows, breaking a rule together). Serializable prevents all of these, at the cost of more aborts that the app must retry.',
      ['Dirty read, non-repeatable read, phantom, lost update, write skew', 'Higher isolation = more retries'],
      'deep',
    ),
    qa(
      'How would you transfer money between two accounts safely?',
      'In one transaction: lock both rows in a fixed order (by account id, to avoid deadlocks) with SELECT … FOR UPDATE, check the balance, debit one, credit the other, write a ledger entry for each side, commit. Or use a conditional update: UPDATE accounts SET balance = balance - 100 WHERE id = A AND balance >= 100, and check that one row changed. Wrap it with an idempotency key so a retry does not transfer twice.',
      ['Single transaction, consistent lock order', 'Conditional update for the balance check', 'Double-entry ledger + idempotency'],
    ),
    qa(
      'How do you do a transaction across two services or databases?',
      'Avoid it if you can by keeping the data in one database. Otherwise use a saga: a sequence of local transactions with compensating actions, coordinated by events or an orchestrator, plus the outbox pattern so the state change and the event are saved atomically. Two-phase commit gives atomicity but blocks if the coordinator fails, so it is rare in microservices.',
      ['Saga + outbox', '2PC blocks on coordinator failure'],
      'deep',
    ),
  ],
  'race-conditions': [
    qa(
      'Two requests withdraw from the same account at the same time. How do you prevent overdraft?',
      'The bug is read-then-write: both read balance 100, both subtract, both write. Fixes: an atomic conditional update (UPDATE … SET balance = balance - 80 WHERE id = ? AND balance >= 80), a row lock with SELECT … FOR UPDATE inside a transaction, or optimistic locking with a version column (UPDATE … WHERE version = 7, retry on 0 rows). Pick atomic updates or optimistic locking for low contention, row locks for high contention.',
      ['Check-then-act race', 'Atomic conditional update', 'FOR UPDATE (pessimistic)', 'version column (optimistic)'],
    ),
    qa(
      'Optimistic vs pessimistic locking: when to use each?',
      'Optimistic locking does not block; it detects a conflict at write time with a version check and retries. It is best when conflicts are rare, such as editing a profile. Pessimistic locking blocks others until commit, which is better under heavy contention (a hot seat or inventory row) where retries would keep failing, but it risks deadlocks and long waits.',
      ['Rare conflicts → optimistic', 'Hot rows → pessimistic or a queue'],
    ),
    qa(
      'How do you sell the last 10 concert seats to thousands of users at once?',
      'Do not let thousands of requests fight over one row. Hold individual seats with a conditional update (claim seat where holder is null) and an expiry, or keep an atomic counter in Redis (DECR, reject below zero) and confirm in the database. Put a waiting room or queue in front so only as many users enter as the system can serve.',
      ['Per-seat conditional holds with expiry', 'Atomic counter + reconcile', 'Waiting room'],
      'deep',
    ),
    qa(
      'What is a deadlock and how do you avoid it?',
      'Two transactions each hold a lock the other needs. The database detects it and aborts one. Avoid it by taking locks in a consistent order, keeping transactions short, and retrying the aborted transaction.',
      ['Consistent lock order', 'Short transactions + retry'],
    ),
  ],
  'n-plus-one': [
    qa(
      'What is the N+1 query problem?',
      'Loading a list with one query and then running one more query per item to load a relation, for example 1 query for 50 orders and 50 queries for their customers. Each query costs a round trip, so the page gets slow as the list grows. ORMs cause it through lazy loading.',
      ['1 + N round trips', 'Lazy loading in ORMs'],
    ),
    qa(
      'How do you fix N+1?',
      'Load the relation in one extra query (WHERE customer_id IN (…)) or a join, using the ORM\'s eager loading (include, select_related, preload, JOIN FETCH). In GraphQL use a DataLoader to batch. Watch query counts per request in tests or APM to catch regressions.',
      ['Eager load / IN query / JOIN', 'Count queries per request'],
    ),
    qa(
      'Join vs two queries: which is better?',
      'A join is one round trip but can duplicate parent columns for each child row; two queries (parents, then children with IN) avoid duplication and work across services or shards. For one-to-many with large parents, two queries are often faster; for small lookups a join is simpler.',
      ['Join: one trip, duplicated data', 'IN query: works across shards'],
      'deep',
    ),
    qa(
      'How do you detect N+1 in production?',
      'Tracing shows many identical fast queries under one request span. APM tools and ORM plugins (Bullet for Rails, nplusone for Django) flag it, and you can alert on queries per request.',
      ['Traces with repeated spans'],
    ),
  ],
  normalization: [
    qa(
      'What is normalization and why denormalize?',
      'Normalization stores each fact once (customers in one table, orders referencing them), which prevents update anomalies where one copy changes and another does not. Denormalization copies data on purpose (the customer name on the order, a precomputed counter) to avoid joins on hot read paths. The cost is keeping copies in sync, usually with events or triggers. Normalize by default, denormalize for measured read needs.',
      ['Normalize: one fact, one place', 'Denormalize for reads, sync with events'],
    ),
    qa(
      'How do you model data in a NoSQL store like DynamoDB?',
      'Start from access patterns, not entities. Choose a partition key that spreads load and groups items you read together, and a sort key for ranges (PK = USER#42, SK = ORDER#2025-06-01). Duplicate data into secondary indexes or items to serve each query with one key lookup, because there are no joins.',
      ['Access patterns first', 'PK spreads load, SK for ranges', 'Duplicate to avoid joins'],
      'deep',
    ),
    qa(
      'What is an update anomaly?',
      'When the same fact is stored in several rows and an update changes only some of them, the data contradicts itself, for example a customer\'s email changed on one order but not on others. Normalization prevents it.',
    ),
    qa(
      'How would you store a counter like "likes" on a very popular post?',
      'Do not update one row for every like at a million likes per minute, because that row becomes a hot spot. Store likes as rows or events, keep an approximate count in a cache, and aggregate in batches, or shard the counter into N sub-counters summed on read.',
      ['Sharded counters', 'Batch aggregation'],
      'deep',
    ),
  ],
  migrations: [
    qa(
      'How do you change a database schema with zero downtime?',
      'Use expand and contract. Expand: add the new column or table in a backward-compatible way (nullable, no long locks), deploy code that writes both old and new, backfill old rows in batches, switch reads to the new column, then contract: stop writing the old one and drop it in a later release. Every step must work with both the old and the new app version, because deploys roll gradually.',
      ['Expand → dual write → backfill → switch reads → contract', 'Old and new code must both work'],
    ),
    qa(
      'Why can adding a column or index lock a table?',
      'Some DDL rewrites the table or takes an exclusive lock, blocking writes on a big table for minutes. Use online operations: CREATE INDEX CONCURRENTLY in Postgres, adding nullable columns without defaults on old versions, or tools like gh-ost and pt-online-schema-change for MySQL. Set a lock timeout so a migration fails instead of blocking traffic.',
      ['CREATE INDEX CONCURRENTLY', 'lock_timeout', 'Online schema change tools'],
      'deep',
    ),
    qa(
      'How do you backfill millions of rows safely?',
      'In small batches by primary key range, with a pause between batches, throttled on replication lag and database load, resumable from the last id. Never one giant UPDATE that holds locks and floods the replicas.',
      ['Batched, throttled, resumable'],
    ),
    qa(
      'Where should migrations run in CI/CD?',
      'As a separate, versioned step before or alongside the deploy (Flyway, Liquibase, Alembic, Prisma Migrate), reviewed like code and tested against a copy of production data size. Rollback plans should be forward fixes, because dropping data is not reversible.',
      ['Versioned migrations in the pipeline'],
    ),
  ],
  replication: [
    qa(
      'How does leader-follower replication work, and what is replication lag?',
      'All writes go to the primary, which records them in its log (WAL or binlog) and streams it to replicas that apply the same changes. Reads can go to replicas to scale read traffic. With asynchronous replication a replica can be behind by milliseconds to seconds, so a user who just wrote may read old data from a replica.',
      ['Writes → primary, reads → replicas', 'Async replication → lag'],
    ),
    qa(
      'How do you give read-your-writes consistency with replicas?',
      'After a user writes, route that user\'s reads to the primary for a short time, or track the log position of their last write and read from a replica only once it has caught up to it. Simpler option: read from the primary for data the user just changed (their profile) and from replicas for everything else.',
      ['Sticky to primary after write', 'Read when replica LSN ≥ write LSN'],
    ),
    qa(
      'Synchronous vs asynchronous replication: trade-offs?',
      'Synchronous waits for at least one replica to confirm before commit, so no committed data is lost on failover, but every write is slower and a slow replica slows writes. Asynchronous is fast but can lose the last seconds of writes if the primary dies. A common middle ground is semi-synchronous: one replica synchronous, the rest asynchronous, or quorum commit as in Aurora.',
      ['Sync: RPO 0, higher latency', 'Async: fast, can lose recent writes'],
      'deep',
    ),
    qa(
      'What can go wrong during failover?',
      'Lost writes if the new primary was behind, split brain if the old primary comes back and still accepts writes, and clients holding connections to the old primary. Use a consensus-based manager to elect one primary, fence the old one (STONITH or revoked credentials), and connect through DNS or a proxy that switches.',
      ['Split brain → fencing', 'Consensus-based election'],
      'deep',
    ),
  ],
  sharding: [
    qa(
      'How do you choose a shard key?',
      'Pick a key that spreads reads and writes evenly, is present in most queries, and keeps data that is used together on one shard: tenant_id for SaaS, user_id for user data. Avoid keys with hot values (a celebrity, a popular product) or monotonically increasing values with range sharding (all new writes hit the last shard).',
      ['Even spread, in most queries, keeps related data together', 'Watch for hot keys'],
    ),
    qa(
      'Why consistent hashing instead of hash mod N?',
      'With hash mod N, changing N remaps almost every key, so adding a node means moving most of the data. Consistent hashing puts nodes and keys on a ring; a key belongs to the next node clockwise, so adding a node moves only about 1/N of the keys. Virtual nodes (many points per server) even out the load and let bigger machines take more.',
      ['mod N: ~all keys move', 'Ring: ~1/N keys move', 'Virtual nodes for balance'],
    ),
    qa(
      'How do you handle a hot shard?',
      'Find the hot key first. Then split the shard (range sharding), add a random suffix to a hot key to spread its writes across several partitions and merge on read, cache hot reads in front, or move a huge tenant to its own shard.',
      ['Key salting', 'Cache hot reads', 'Dedicated shard for whales'],
      'deep',
    ),
    qa(
      'What gets harder after sharding?',
      'Cross-shard queries need scatter-gather, cross-shard transactions need sagas or 2PC, global unique ids need a generator such as Snowflake, joins move to the application, and rebalancing data needs careful online migration. That is why you shard as late as possible, after caching, replicas and vertical scaling.',
      ['Scatter-gather, cross-shard transactions, global ids, rebalancing'],
    ),
  ],
  'connection-pool': [
    qa(
      'Why use a connection pool?',
      'Opening a database connection costs a TCP and TLS handshake, authentication and a server process (in Postgres), often several milliseconds and megabytes of memory. A pool keeps a set of open connections and lends them to requests, so requests skip that cost, and it caps how many connections hit the database.',
      ['Reuse connections, cap concurrency'],
    ),
    qa(
      'How do you size a pool when you run 200 app instances?',
      'The database has a connection limit, and 200 instances × 20 connections = 4,000, far too many for Postgres. Keep each app pool small (often a few per CPU core of the database is the useful concurrency), and put a pooler such as PgBouncer or RDS Proxy in front so thousands of client connections share a few hundred real ones. Lambda especially needs RDS Proxy.',
      ['instances × pool size ≤ DB limit', 'PgBouncer / RDS Proxy'],
      'deep',
    ),
    qa(
      'What happens when the pool is exhausted?',
      'Requests wait for a free connection; if the wait exceeds the timeout they fail. Usually the root cause is slow queries or long transactions holding connections, so fix those, set statement timeouts, and alert on pool wait time.',
      ['Pool wait time is a key metric'],
    ),
    qa(
      'Transaction vs session pooling in PgBouncer?',
      'Session pooling gives a client one server connection for its whole session. Transaction pooling returns the connection after each transaction, which serves many more clients but breaks session features such as session-level prepared statements, advisory locks held across transactions and SET.',
      ['Transaction pooling: more clients, fewer session features'],
      'deep',
    ),
  ],
  'cap-theorem': [
    qa(
      'Explain the CAP theorem.',
      'In a distributed data store, when a network partition separates nodes, you must choose between consistency (every read sees the latest write, so some requests are refused) and availability (every node answers, possibly with stale data). Partitions happen, so P is not optional; the real choice is CP or AP during a partition. When there is no partition, you can have both.',
      ['During a partition: C or A', 'CP: refuse requests; AP: serve stale'],
    ),
    qa(
      'Give examples of CP and AP choices.',
      'CP: a bank balance, inventory for the last seat, leader election (etcd, ZooKeeper, Spanner): better to reject than to be wrong. AP: a social feed, likes counts, shopping cart (Dynamo-style stores like Cassandra): better to answer with slightly old data and reconcile later. Many systems mix both per feature.',
      ['Money, seats, locks → CP', 'Feeds, carts, counters → AP'],
    ),
    qa(
      'What is PACELC?',
      'It extends CAP: if there is a Partition, choose Availability or Consistency; Else, in normal operation, choose Latency or Consistency. Even without failures, strong consistency costs latency because replicas must coordinate. DynamoDB and Cassandra lean to low latency (with tunable consistency), Spanner to consistency.',
      ['PA/EL vs PC/EC'],
      'deep',
    ),
    qa(
      'What does eventual consistency mean in practice?',
      'If writes stop, all replicas converge to the same value after some time. Meanwhile a read may return old data. Systems add guarantees on top: read-your-writes, monotonic reads, and conflict resolution (last writer wins, version vectors, CRDTs) for concurrent writes.',
      ['Converges if writes stop', 'Session guarantees + conflict resolution'],
      'deep',
    ),
  ],
  'sql-vs-nosql': [
    qa(
      'How do you choose between SQL and NoSQL?',
      'Choose SQL (PostgreSQL, MySQL) when you need transactions across rows, joins, flexible queries and strong constraints: orders, payments, inventory, most business data. Choose NoSQL when access is by key at very high scale with predictable patterns (DynamoDB, Cassandra), the schema varies per item (document stores), or you need special models (graph, time series, search). Many systems use both. Start with Postgres unless you have a clear reason.',
      ['SQL: ACID, joins, ad-hoc queries', 'NoSQL: key access at huge scale, flexible schema', 'Polyglot persistence'],
    ),
    qa(
      'Name the main NoSQL types and a use for each.',
      'Key-value (Redis, DynamoDB): sessions, carts, caches. Document (MongoDB): objects with nested, varying fields such as product catalogs. Wide-column (Cassandra, Bigtable): huge write-heavy data by key and time, such as messages and events. Graph (Neptune, Neo4j): relationships such as social graphs and fraud rings. Plus time-series (Timestream, InfluxDB) and search engines (OpenSearch).',
      ['KV, document, wide-column, graph, time-series, search'],
    ),
    qa(
      'Can a SQL database scale to very large traffic?',
      'Yes, further than people expect: vertical scaling, read replicas, caching, partitioning and finally sharding (Vitess, Citus) handle very large loads; Instagram and Shopify ran huge MySQL/Postgres fleets. Distributed SQL (Spanner, CockroachDB, Aurora DSQL) gives SQL with horizontal scale at some latency cost.',
      ['Replicas → cache → partition → shard', 'Distributed SQL'],
      'deep',
    ),
    qa(
      'What do you give up with a document database?',
      'Joins and multi-document transactions are limited or slower, so you embed related data and accept duplication. Schema flexibility moves validation into the application, and analytics queries across documents are harder.',
      ['Embed vs reference', 'Validation in the app'],
    ),
  ],
};
