import type { Explain } from '../../engine/types';

export const databaseExplain: Record<string, Explain> = {
  'sql-indexes': {
    what: 'An index is a separate, sorted data structure (a B-tree) that maps column values to rows, like the index at the back of a book. With it the database jumps to matching rows; without it the database must read the whole table.',
    how: [
      'You run SELECT * FROM users WHERE email = ?. The query planner looks for an index on email.',
      'No index: the plan says SCAN users. SQLite reads all 40,000 rows and compares each email. Time grows with the table size.',
      'CREATE INDEX reads every row once and builds a B-tree sorted by email. That takes measurable time and disk space.',
      'With the index the plan says SEARCH users USING INDEX. The database walks the tree from the root: about log₂(40,000) ≈ 16 comparisons, then reads only the matching row.',
      'A composite index on (city, age) helps queries that filter on city, or on city and age. If the index holds every column the query needs, it is a covering index and the table is not read at all.',
    ],
    real: [
      'PostgreSQL: EXPLAIN ANALYZE shows plans and real timings; CREATE INDEX CONCURRENTLY builds without blocking writes.',
      'MySQL: EXPLAIN; the primary key is the clustered index that stores the rows.',
      'Other index types: hash, GIN (full-text, JSON), GiST (geo), BRIN (huge append-only tables).',
    ],
    mistakes: [
      'Indexing every column. Each index slows INSERT/UPDATE/DELETE and uses disk.',
      'Composite index in the wrong order: an index on (age, city) does not help WHERE city = ?.',
      'Wrapping the column in a function (WHERE lower(email) = ?), which prevents the normal index from being used.',
      'Not checking the plan. Always EXPLAIN slow queries.',
    ],
    terms: {
      'Full table scan': 'Reading every row to find matches.',
      'B-tree': 'A balanced, sorted tree; lookups take O(log n) steps.',
      'Query plan': 'The steps the database chose to run a query.',
      'Covering index': 'An index that contains every column a query needs.',
      Selectivity: 'How few rows a condition matches; very selective columns benefit most from indexes.',
    },
  },

  transactions: {
    what: 'A transaction groups several statements so they act as one: either all of them are applied or none are. That is what keeps a bank transfer from removing money from one account without adding it to the other.',
    how: [
      'BEGIN starts a transaction. Changes after it are private to this connection.',
      'UPDATE accounts SET balance = balance - 200 WHERE owner = Alice (the debit).',
      'If the server crashes here, the connection drops with the transaction still open. The database rolls it back automatically, so Alice keeps her money.',
      'If the debit would make the balance negative, the CHECK constraint fails, and the application issues ROLLBACK.',
      'Otherwise the credit runs and COMMIT makes both updates visible and durable at the same moment.',
      'Without BEGIN each statement commits on its own (autocommit). A crash between them leaves the debit applied and the credit missing.',
    ],
    real: [
      'Every relational database (PostgreSQL, MySQL/InnoDB, SQL Server, Oracle, SQLite) supports transactions.',
      'ORMs expose them as db.transaction(async tx => …) or @Transactional.',
      'Durability comes from a write-ahead log (WAL): changes are written to the log before COMMIT returns.',
    ],
    mistakes: [
      'Calling external APIs (payments, email) inside a long transaction, which holds locks while waiting on the network.',
      'Catching an error and continuing without rolling back.',
      'Assuming a sequence of separate HTTP calls to different services can be one transaction (see the Saga lab).',
    ],
    terms: {
      Atomicity: 'All or nothing.',
      Consistency: 'Constraints and rules hold before and after every transaction.',
      Isolation: 'Concurrent transactions do not see each other’s unfinished work.',
      Durability: 'Committed data survives crashes.',
      Rollback: 'Undoing every change made in the current transaction.',
    },
  },

  'race-conditions': {
    what: 'When two requests change the same data at the same time, the result can depend on timing. The classic case: both read the balance, both decide there is enough money, both write. One update overwrites the other and money is paid out twice.',
    how: [
      'Two devices send "withdraw ₹80" at the same instant to two servers. The balance is ₹100.',
      'Naive code: each server SELECTs the balance (both see ₹100), checks it in application code, computes 20 and UPDATEs balance = 20. ₹160 leaves the bank, the balance shows ₹20.',
      'Atomic update: UPDATE … SET balance = balance - 80 WHERE id = 1 AND balance >= 80. The database runs the check and the change together, one statement after another, so the second one matches 0 rows and is refused.',
      'Row lock: SELECT … FOR UPDATE locks the row. The second server blocks until the first commits, then reads the new balance (₹20) and refuses.',
      'Optimistic locking (not animated): add a version column and update only WHERE version = the version you read; retry if 0 rows changed.',
    ],
    real: [
      'Stock counts, seat booking, coupon redemption, likes counters and wallet balances all need this.',
      'PostgreSQL/MySQL support SELECT … FOR UPDATE; isolation levels such as SERIALIZABLE detect conflicts for you.',
      'Redis INCR/DECR and Lua scripts are atomic, which is why they are used for counters and rate limits.',
    ],
    mistakes: [
      'Read-modify-write in application code without a lock or a condition.',
      'Testing only one request at a time, so the bug never shows up until production traffic.',
      'Locking rows in different orders in different code paths, which causes deadlocks.',
    ],
    terms: {
      'Lost update': 'One write silently overwrites another made at the same time.',
      'Row lock': 'A lock that makes other transactions wait before changing the same row.',
      'Optimistic locking': 'No lock; detect conflicts with a version check and retry.',
      'Pessimistic locking': 'Lock first, then read and write.',
    },
  },

  'n-plus-one': {
    what: 'The N+1 problem is running one query to load a list, then one more query for every item in it. ORMs make it easy to write by accident because touching post.author quietly runs a query.',
    how: [
      'Query 1 loads 10 posts: SELECT id, title, author_id FROM posts LIMIT 10.',
      'The template prints post.author.name. With lazy loading, the ORM runs SELECT name FROM authors WHERE id = ? for each post: 10 more queries.',
      'Each query is a network round trip plus parsing and planning, so 11 small queries take far longer than 1 bigger one. With 50 posts it is 51 queries.',
      'Eager loading (JOIN): one query returns posts with author names.',
      'Batching (WHERE id IN (…)): two queries in total, matched up in memory. This is what GraphQL DataLoader does.',
    ],
    real: [
      'Rails includes/preload, Django select_related/prefetch_related, Laravel with(), Prisma include, Sequelize include, Hibernate fetch joins.',
      'Detection: Bullet (Rails), django-debug-toolbar, query logs, APM traces with many identical spans.',
    ],
    mistakes: [
      'Only testing with 2 or 3 rows, where the problem is invisible.',
      'Fixing it with a JOIN that multiplies rows (one post × many comments × many tags) and returns huge results; batching is often better.',
    ],
    terms: {
      ORM: 'Object-relational mapper: maps tables to classes and rows to objects.',
      'Lazy loading': 'Loading related data only when it is first accessed.',
      'Eager loading': 'Loading related data up front, in the same or one extra query.',
      DataLoader: 'A pattern that collects ids during one tick and loads them in a single batch.',
    },
  },

  normalization: {
    what: 'Normalization means storing each fact once and pointing to it with keys. If a customer’s email is copied into every order row, changing it means changing many rows, and missing one leaves the database contradicting itself.',
    how: [
      'Denormalized schema: every order row carries customer_name, customer_email and customer_city.',
      'Asha changes her email. The app updates only the latest order row (a very common bug).',
      'Now the database holds two different emails for Asha: an update anomaly. Fixing it means updating every copy.',
      'Normalized schema: a customers table holds the email once; orders hold customer_id.',
      'Changing the email is a single-row UPDATE. Reads JOIN orders to customers, so every order shows the current email.',
    ],
    real: [
      'OLTP databases (the ones apps write to) are usually normalized to third normal form (3NF).',
      'Analytics warehouses and NoSQL stores often denormalize on purpose for fast reads, and rebuild copies from a source of truth.',
      'Some data should be copied on purpose: an invoice keeps the price and address at the time of purchase.',
    ],
    mistakes: [
      'Denormalizing early "for performance" before measuring.',
      'Normalizing data that is really a historical snapshot (order shipping address), so old orders change when the customer moves.',
    ],
    terms: {
      '1NF': 'Each cell holds one value; no repeating groups.',
      '2NF / 3NF': 'Non-key columns depend on the whole key and only on the key.',
      'Update anomaly': 'Inconsistency caused by updating only some copies of duplicated data.',
      'Foreign key': 'A column that references a row in another table.',
    },
  },

  migrations: {
    what: 'Migrations are versioned, ordered scripts that change the database schema. They live in git next to the code, so every environment (laptop, CI, staging, production) reaches the same schema the same way.',
    how: [
      'Each change is a numbered file, e.g. 002_add_email_column, with an "up" script and usually a "down" script.',
      'The migration tool reads schema_migrations to see which versions already ran.',
      'It runs the pending files in order. Each runs inside a transaction together with the INSERT into schema_migrations.',
      'If a migration fails, its transaction rolls back: no half-applied schema, and the deploy stops.',
      'Rollback runs the "down" script of the last migration and removes its version row.',
    ],
    real: [
      'Tools: Flyway, Liquibase (Java), Alembic (Python), Django and Rails migrations, Knex, Prisma Migrate, golang-migrate.',
      'For zero-downtime changes teams use expand → migrate → contract: add the new column, backfill, switch the code, drop the old column later.',
      'Large tables need online tools (gh-ost, pt-online-schema-change) or CREATE INDEX CONCURRENTLY.',
    ],
    mistakes: [
      'Editing a migration that already ran in production instead of adding a new one.',
      'Renaming or dropping a column in the same deploy that changes the code using it.',
      'Long-running migrations that lock a big table during peak traffic.',
    ],
    terms: {
      'Schema version': 'The number of the last migration applied to a database.',
      'Transactional DDL': 'Schema changes that can be rolled back (PostgreSQL, SQLite; MySQL mostly not).',
      Backfill: 'Filling a new column for existing rows.',
    },
    parts: { tool: 'Reads the migrations folder, compares it with schema_migrations and applies what is missing.' },
  },

  replication: {
    what: 'Replication keeps copies of the database on several machines. Writes go to the primary; it streams every change to replicas, which serve reads and can take over if the primary fails. The key question is whether the primary waits for replicas before confirming a write.',
    how: [
      'A write arrives at the primary. It appends a log entry (WAL / binlog) with a sequence number, the LSN.',
      'Async replication: the primary confirms immediately and ships the entry to replicas afterwards. Replicas lag by milliseconds to seconds.',
      'A read sent to a lagging replica returns the old value (stale read). Read-your-writes routing sends a user’s reads to the primary right after they write.',
      'Sync replication: the primary waits until replicas confirm. No lag, but every write is slower and stalls if a replica is down.',
      'Failover: when the primary dies, the replica with the highest LSN is promoted. With async replication, writes it had not received are lost.',
      'The old primary rejoins as a replica after discarding its unreplicated entries.',
    ],
    real: [
      'PostgreSQL streaming replication with Patroni; MySQL replication with Orchestrator; managed: AWS RDS/Aurora, Cloud SQL.',
      'Read replicas scale read-heavy apps; multi-AZ standbys give high availability.',
      'Semi-synchronous replication waits for at least one replica, a common middle ground.',
    ],
    mistakes: [
      'Reading from a replica right after writing and showing users their old data.',
      'Treating a replica as a backup. A bad DELETE replicates too; you still need backups.',
      'Not monitoring replication lag.',
    ],
    terms: {
      Primary: 'The node that accepts writes (also called leader or master).',
      Replica: 'A node that copies the primary (follower, standby, slave).',
      'WAL / LSN': 'Write-ahead log, and the log sequence number of each entry.',
      'Replication lag': 'How far behind the primary a replica is.',
      Failover: 'Promoting a replica when the primary fails.',
    },
  },

  sharding: {
    what: 'When one database is too big or too busy, sharding splits the data across several databases. A shard key (for example the user id) decides which shard holds each row, so every request goes to exactly one shard.',
    how: [
      'The router hashes the key, e.g. hash("user:42").',
      'Hash mod N: shard = hash % N. Simple and even, but when N changes almost every key maps to a different shard.',
      'Adding a 4th shard with mod N moves about 75% of the keys, which means copying most of your data.',
      'Consistent hashing places shards at many points (virtual nodes) on a ring of hash values. A key belongs to the next shard point clockwise.',
      'A new shard only takes over the ranges just before its own points, so only about 1/N of the keys move (≈25% here).',
      'Lookups compute the same hash, so the router knows exactly which shard to ask.',
    ],
    real: [
      'Consistent hashing: DynamoDB, Cassandra, Riak, memcached clients, CDNs.',
      'Range sharding: MongoDB (optionally), HBase, Spanner, CockroachDB split key ranges.',
      'Vitess (MySQL) and Citus (PostgreSQL) add sharding to relational databases.',
    ],
    mistakes: [
      'Picking a shard key that creates hot spots (all writes for today on one shard, or one celebrity account).',
      'Needing frequent cross-shard JOINs or transactions; pick a key that keeps related data together (tenant_id).',
      'Sharding before you need to. Indexes, caching and read replicas usually come first.',
    ],
    terms: {
      'Shard key': 'The value used to decide where a row lives.',
      'Consistent hashing': 'Hashing onto a ring so adding/removing nodes moves few keys.',
      'Virtual nodes': 'Many ring positions per shard, for a more even spread.',
      Rebalancing: 'Moving data when shards are added or removed.',
    },
  },

  'connection-pool': {
    what: 'Opening a database connection is expensive (TCP, TLS, authentication, a server process) and the database allows only a limited number. A connection pool keeps a few connections open and lends them out, so requests reuse them instead of connecting each time.',
    how: [
      'Six requests arrive at the same moment, each needing a 50 ms query.',
      'Without a pool, each request opens its own connection, paying ~30 ms of setup. The database allows 4 connections, so requests 5 and 6 are refused with "too many clients".',
      'With a pool of size P, the pool opened P connections at startup. Each request asks the pool for one.',
      'The first P requests get a connection immediately. The rest wait in the pool’s queue.',
      'When a query finishes, its connection goes back to the pool and the next waiting request takes it. Everyone succeeds; some wait a little.',
    ],
    real: [
      'In-app pools: HikariCP (Java), pg-pool / Knex / Prisma (Node), SQLAlchemy (Python), database/sql (Go).',
      'External poolers: PgBouncer, RDS Proxy, ProxySQL, used when many app instances or serverless functions share one database.',
    ],
    mistakes: [
      'A huge pool per app instance × many instances, which exceeds max_connections.',
      'Leaking connections (not releasing them after errors), which slowly exhausts the pool.',
      'Opening a new client per request in serverless functions without an external pooler.',
    ],
    terms: {
      max_connections: 'The database’s limit on simultaneous connections.',
      'Pool size': 'How many connections the pool keeps open.',
      'Acquire timeout': 'How long a request waits for a free connection before failing.',
    },
  },

  'cap-theorem': {
    what: 'A distributed database runs on several machines connected by a network. If the network between them breaks (a partition), each side can either refuse requests to stay consistent, or keep serving and risk disagreeing. CAP says you cannot have both during a partition.',
    how: [
      'Two nodes in Mumbai and Virginia hold seats_left for the same flight and replicate every booking to each other.',
      'Healthy network: a booking is replicated before it is confirmed. Both nodes agree.',
      'The link breaks. Each node is still up and reachable by its local users.',
      'CP choice: the node cannot confirm with its peer, so it rejects the booking with 503. Consistent, not available.',
      'AP choice: the node accepts the booking locally. Available, but now the two nodes report different seat counts.',
      'When the network heals, AP nodes reconcile. Last-write-wins keeps one value and silently drops the other booking; a CRDT counter would merge both.',
    ],
    real: [
      'CP-leaning: etcd, ZooKeeper, Consul, a single-primary PostgreSQL cluster, Spanner.',
      'AP-leaning: Cassandra, DynamoDB (by default), Riak, DNS.',
      'Many systems let you choose per request with quorums (read/write consistency levels).',
    ],
    mistakes: [
      'Reading CAP as "pick any two" at all times. The trade-off only applies during a partition; otherwise the trade-off is latency vs consistency (PACELC).',
      'Using last-write-wins for counters or money, where it loses updates.',
    ],
    terms: {
      Partition: 'A network failure that splits nodes into groups that cannot talk to each other.',
      Consistency: 'Every read sees the latest write (linearizability).',
      Availability: 'Every request to a working node gets a non-error response.',
      'Last-write-wins': 'Conflict resolution that keeps the value with the newest timestamp.',
      CRDT: 'A data type whose concurrent updates can always be merged without conflicts.',
    },
  },

  'sql-vs-nosql': {
    what: 'Relational databases split data into tables and combine them with JOINs at read time. Document databases store data that is read together as one nested document. Neither is better in general; they make different operations cheap.',
    how: [
      'SQL: loading order 1001 joins orders, customers, order_items and products. The result is flat rows that repeat the order data on each item.',
      'The application (or ORM) reshapes those rows into one nested JSON object.',
      'MongoDB: findOne({_id: 1001}) returns the whole order, customer and items included, in one lookup.',
      'Renaming a product in SQL changes one row in products. In MongoDB the name was copied into every order document, so many documents must be updated (or old orders keep the old name).',
      'Analytics across entities (units sold per product) is a natural GROUP BY in SQL and an aggregation pipeline in MongoDB.',
    ],
    real: [
      'Relational: PostgreSQL, MySQL, SQL Server, Oracle, SQLite.',
      'Document: MongoDB, Couchbase, Firestore. Key-value: Redis, DynamoDB. Wide-column: Cassandra, ScyllaDB. Graph: Neo4j. Time-series: InfluxDB, TimescaleDB.',
      'PostgreSQL’s JSONB columns give document-style storage inside a relational database.',
    ],
    mistakes: [
      'Choosing NoSQL "because it scales" when the data is highly relational and needs transactions.',
      'Embedding data that grows without limit (all comments inside a post document).',
      'Modeling a document database like SQL tables, then doing many lookups per request.',
    ],
    terms: {
      Document: 'A JSON-like record that can contain nested objects and arrays.',
      Embedding: 'Storing related data inside the parent document.',
      Referencing: 'Storing an id that points to another document or row.',
      'Aggregation pipeline': 'MongoDB’s stage-by-stage way to group and transform data.',
    },
  },
};
