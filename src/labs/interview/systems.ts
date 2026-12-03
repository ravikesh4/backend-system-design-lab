import type { InterviewQA } from '../../engine/types';
import { qa } from './internet-apis';

export const systemsQA: Record<string, InterviewQA[]> = {
  microservices: [
    qa(
      'Monolith or microservices for a new product?',
      'Usually start with a well-structured modular monolith: one deployable, simple transactions, easy debugging and fast iteration. Split into services when there is a clear reason: teams blocking each other on deploys, parts with very different scaling or reliability needs, or a domain boundary that is stable. Microservices bring network calls, partial failures, distributed transactions, versioning and much more operations work.',
      ['Modular monolith first', 'Split for team autonomy and different scaling', 'Costs: network, consistency, ops'],
    ),
    qa(
      'How do you draw service boundaries?',
      'Around business capabilities and data ownership (bounded contexts): each service owns its data and others reach it only through its API or events, never its database. A good boundary means most changes touch one service. If two services always change together or call each other constantly, merge them.',
      ['Own your data', 'Change together → same service'],
    ),
    qa(
      'What does an API gateway do?',
      'It is the single entry point for clients: routing to services, authentication, rate limiting, TLS, request/response shaping and sometimes aggregating several service calls for one screen (backend-for-frontend). It keeps cross-cutting concerns out of every service. It must be highly available and must not hold business logic.',
      ['Routing, auth, rate limits, BFF'],
    ),
    qa(
      'How do services find and talk to each other reliably?',
      'Service discovery through DNS, a registry or the platform (Kubernetes services, ECS Service Connect, Cloud Map); synchronous calls with timeouts, retries and circuit breakers, often through a service mesh that also does mTLS and tracing; and asynchronous events for anything that does not need an immediate answer, which reduces coupling.',
      ['Discovery, mesh (mTLS, retries, tracing)', 'Prefer events to reduce coupling'],
      'deep',
    ),
  ],
  saga: [
    qa(
      'What is a saga?',
      'A way to keep data consistent across services without a distributed transaction. A business process is split into local transactions in each service (reserve stock, charge card, create shipment); if a later step fails, compensating actions undo the earlier ones (release stock, refund). The system is eventually consistent, and every step and compensation must be idempotent.',
      ['Local transactions + compensations', 'Idempotent steps'],
    ),
    qa(
      'Choreography vs orchestration?',
      'Choreography: services react to each other\'s events with no central controller; loose coupling, but the flow is hard to see and change as it grows. Orchestration: a coordinator (Step Functions, Temporal, a saga service) tells each service what to do and tracks state; the flow is explicit, retries and timeouts are central, at the cost of a coordinator to run.',
      ['Choreography: events, implicit flow', 'Orchestration: explicit state machine'],
    ),
    qa(
      'What is the outbox pattern and why do sagas need it?',
      'A service must update its database and publish an event; doing both separately can leave one done and the other not. With the outbox, it writes the event into an outbox table in the same transaction as the change, and a relay (polling or CDC) publishes it to the broker. That gives at-least-once publishing with no lost events.',
      ['Same transaction: state + outbox row', 'Relay via CDC'],
      'deep',
    ),
    qa(
      'What if a compensation fails?',
      'Retry it with backoff because it must eventually succeed, alert humans after repeated failures, and design compensations that cannot fail for business reasons (a refund is always allowed). Keep the saga state so it can resume after a crash.',
      ['Retry compensations', 'Persist saga state'],
    ),
  ],
  'event-sourcing': [
    qa(
      'What is event sourcing?',
      'Instead of storing the current state, you store every change as an immutable event (AccountOpened, MoneyDeposited) in an append-only log, and compute the current state by replaying events. You get a full audit history, the ability to rebuild views and to answer "what was the state on date X". Costs: event schema evolution, replay time (use snapshots) and a more complex model.',
      ['Append-only events = source of truth', 'Snapshots for fast rebuild', 'Audit and time travel'],
    ),
    qa(
      'What is CQRS and how does it relate?',
      'Command Query Responsibility Segregation: separate the write model (commands that validate and emit events) from read models (projections optimized for queries, possibly in other stores such as search or a cache). Events from the write side update the read side asynchronously, so reads are eventually consistent.',
      ['Write model ≠ read models', 'Projections are eventually consistent'],
    ),
    qa(
      'Where is event sourcing a good fit and where not?',
      'Good: ledgers, payments, wallets, orders, anything needing an audit trail or multiple views of the same facts. Poor: simple CRUD where history is not needed, and data that must be deleted for privacy (you need crypto-shredding or other workarounds).',
      ['Ledgers and audits: yes', 'Plain CRUD: no'],
    ),
    qa(
      'How do you change the shape of events over time?',
      'Events are permanent, so version them: add fields in a backward-compatible way, write upcasters that convert old versions when reading, and never rewrite history. A schema registry helps.',
      ['Version events, upcast old ones'],
      'deep',
    ),
  ],
  serverless: [
    qa(
      'When is serverless (Lambda) a good choice?',
      'Spiky or low traffic, event-driven work (S3 uploads, queue messages, cron), and teams that want no servers to manage: you pay per request and it scales to zero. It is less good for steady high traffic (containers are cheaper), long jobs (15-minute limit), very low-latency paths sensitive to cold starts, and workloads that need many database connections.',
      ['Spiky, event-driven, scale to zero', 'Not ideal: steady heavy load, long jobs'],
    ),
    qa(
      'What is a cold start and how do you reduce it?',
      'The first request to a new execution environment waits while it starts and loads your code, from about 100 ms to over a second. Reduce it with smaller packages, lighter runtimes, initializing outside the handler, provisioned concurrency for critical paths, or SnapStart for Java.',
      ['Small package, init outside handler', 'Provisioned concurrency / SnapStart'],
    ),
    qa(
      'How do Lambda functions talk to a relational database safely?',
      'Each concurrent execution opens its own connection, so a spike can exhaust the database. Use RDS Proxy to pool connections, cap concurrency with reserved concurrency, or use a database with an HTTP API or no connection limit (DynamoDB, Aurora Data API, DSQL).',
      ['RDS Proxy', 'Reserved concurrency'],
      'deep',
    ),
    qa(
      'How do you keep serverless costs predictable?',
      'Set concurrency limits, right-size memory (which also sets CPU), batch queue messages, avoid functions that only wait on other services, and compare with containers once traffic is steady. Watch for recursive triggers that call themselves.',
    ),
  ],
  'message-queue': [
    qa(
      'Why put a queue between services?',
      'It decouples producer and consumer in time and in failure: the producer returns immediately, the consumer works at its own pace, spikes are absorbed and retried, and a consumer outage does not lose work. Typical uses: emails, image processing, order fulfilment, any slow or unreliable step.',
      ['Decouple, buffer spikes, retry', 'User does not wait'],
    ),
    qa(
      'Explain at-least-once delivery, visibility timeout and DLQ.',
      'A consumer receives a message; the message is hidden for the visibility timeout. If the consumer deletes it after processing, it is gone; if the consumer crashes, the message reappears and is delivered again. So delivery is at least once and consumers must be idempotent. After N failed attempts the message moves to a dead-letter queue for inspection.',
      ['Receive → process → delete', 'Timeout → redelivery', 'maxReceiveCount → DLQ'],
    ),
    qa(
      'How do you keep ordering with a queue?',
      'Standard queues do not guarantee order. Use FIFO queues with a message group id (order per group, such as per order id), or a log like Kafka with a partition key. Only order what needs ordering, because global ordering limits throughput to one consumer.',
      ['Order per key, not globally'],
      'deep',
    ),
    qa(
      'How do you scale consumers?',
      'Add consumers when the queue depth or the age of the oldest message grows (autoscaling on queue metrics), process in batches, and keep processing idempotent so concurrent consumers are safe.',
      ['Scale on queue depth / oldest age'],
    ),
  ],
  kafka: [
    qa(
      'How does Kafka work?',
      'Kafka is a distributed, replicated, append-only log. A topic is split into partitions; producers append records (a key picks the partition, so the same key keeps order). Records stay for a retention period whether read or not. Consumers in a group split the partitions among themselves and track their position (offset), so they can replay from any point. Each partition has a leader and replicas on other brokers.',
      ['Topic → partitions → ordered log', 'Key → partition → order per key', 'Consumer groups + offsets, replay'],
    ),
    qa(
      'Kafka vs SQS / RabbitMQ: when to use which?',
      'A queue (SQS, RabbitMQ) is for jobs: each message is processed by one consumer and removed, with per-message acks and retries. Kafka is for event streams: many independent consumers read the same data at their own pace, history is kept for replay, throughput is very high and ordering is per partition. Use Kafka for event pipelines, analytics, CDC and event sourcing; a queue for task distribution.',
      ['Queue: tasks, delete on ack', 'Log: streams, many readers, replay'],
    ),
    qa(
      'How many partitions should a topic have?',
      'Enough for the target throughput and consumer parallelism: one partition is consumed by at most one consumer in a group, so partitions cap parallelism. Too many partitions cost memory, file handles and slower failover. Estimate from throughput per partition (a few to tens of MB/s) and plan ahead, because adding partitions changes key-to-partition mapping.',
      ['Partitions = max parallelism', 'Adding partitions remaps keys'],
      'deep',
    ),
    qa(
      'What does exactly-once mean in Kafka?',
      'Idempotent producers stop duplicates from producer retries, and transactions let a consumer-process-produce loop commit its output and its input offsets atomically, so a stream job inside Kafka processes each record once. Writing to an external database still needs idempotent writes or storing offsets with the data.',
      ['Idempotent producer + transactions', 'External sinks need idempotency'],
      'deep',
    ),
  ],
  realtime: [
    qa(
      'Polling vs long polling vs SSE vs WebSockets?',
      'Short polling asks every few seconds: simple, wasteful and delayed. Long polling holds the request open until there is data, then the client asks again. Server-Sent Events keep one HTTP response open and stream server-to-client events with automatic reconnect, great for feeds and notifications. WebSockets give a full-duplex connection for chat, games and collaboration. Choose the simplest that fits the direction and frequency of messages.',
      ['Polling → long polling → SSE (server push) → WebSocket (both ways)'],
    ),
    qa(
      'How do you scale WebSockets to millions of connections?',
      'Connection servers hold sockets and little else; a registry (Redis) maps user to the server holding their connection, and a pub/sub layer (Redis pub/sub, Kafka, NATS) routes messages to the right server. Load balancers must support long-lived connections; plan for reconnect storms after deploys with jittered reconnects and gradual draining. Managed options include API Gateway WebSockets and AWS IoT Core.',
      ['Gateway servers + presence registry + pub/sub', 'Reconnect storms: jitter, drain'],
      'deep',
    ),
    qa(
      'How do you deliver messages to users who are offline?',
      'Store first, then push: write the message to the recipient\'s inbox, deliver over the socket if online, otherwise send a push notification. When the client reconnects it syncs from the last message id it has.',
      ['Durable inbox + sync from last id'],
    ),
    qa(
      'How would you build live comments for a stream with a million viewers?',
      'Writes go to a comment service and a stream partitioned by video id; fan-out servers subscribed to that video push comments to their connected viewers over SSE or WebSocket. For huge streams, sample or batch comments per second rather than sending every one to every viewer.',
      ['Partition by video, fan-out servers', 'Sample/batch for huge rooms'],
      'deep',
    ),
  ],
  'full-text-search': [
    qa(
      'Why does LIKE \'%word%\' not scale and what does a search engine do instead?',
      'A leading wildcard cannot use a B-tree index, so the database scans every row. A search engine builds an inverted index: for each term, the list of documents containing it, after tokenizing, lowercasing and stemming. A query looks up the terms, intersects the lists and ranks results (BM25), in milliseconds over millions of documents.',
      ['Inverted index: term → posting list', 'Analyzers: tokenize, lowercase, stem', 'BM25 ranking'],
    ),
    qa(
      'How do you keep the search index in sync with the database?',
      'The database stays the source of truth. Publish changes through CDC or an outbox to a queue, and an indexer updates the search engine; it is eventually consistent (seconds). Support full reindexing into a new index with an alias swap for mapping changes.',
      ['DB → CDC/outbox → indexer → search', 'Reindex + alias swap'],
    ),
    qa(
      'How does a search cluster scale?',
      'An index is split into shards spread across nodes, each with replicas. A query goes to every shard (scatter), each returns its top results and the coordinator merges them (gather). Replicas add read throughput and availability; more shards add capacity but make each query fan out wider.',
      ['Shards for size, replicas for QPS'],
      'deep',
    ),
    qa(
      'How would you add typo tolerance and autocomplete?',
      'Fuzzy matching with edit distance, n-gram or edge n-gram analyzers for prefix matching, and completion suggesters. For a global autocomplete, precompute the top suggestions per prefix (a trie or a key-value store) and cache them, because it must answer within tens of milliseconds on every keystroke.',
      ['Edge n-grams', 'Precomputed top-k per prefix'],
    ),
  ],
  'reverse-proxy': [
    qa(
      'What does a reverse proxy do?',
      'It sits in front of app servers and receives client requests: terminates TLS, load balances, serves static files, compresses, caches, buffers slow clients so app workers are freed quickly, enforces limits and hides the internal topology. Nginx, HAProxy, Envoy and managed load balancers play this role.',
      ['TLS, load balancing, caching, buffering, limits'],
    ),
    qa(
      'Forward proxy vs reverse proxy?',
      'A forward proxy acts for clients (a corporate proxy that controls outgoing traffic). A reverse proxy acts for servers, so clients do not know which server answers.',
    ),
    qa(
      'Why put Nginx in front of a Node or Python app?',
      'Slow clients and TLS are handled by an efficient event-driven server, static files never hit the app, keep-alive connections are pooled, and you get compression, caching and request limits for free. The app processes focus on application logic.',
    ),
    qa(
      'How do you get the real client IP behind proxies?',
      'Proxies add X-Forwarded-For (or the standard Forwarded header). Trust it only from your own proxies, taking the address added by the last trusted hop; otherwise clients can spoof it. NLBs can preserve the source IP or use the PROXY protocol.',
      ['Trust X-Forwarded-For only from known proxies'],
      'deep',
    ),
  ],
  'ci-cd': [
    qa(
      'Describe a good CI/CD pipeline.',
      'On every push: build, unit tests, linting and security scans; build an immutable artifact (a container image) once and promote the same artifact through environments; run integration tests in staging; deploy to production gradually (canary or blue-green) with automatic rollback on alarms. Infrastructure is code in the same flow. Small, frequent deploys reduce risk.',
      ['Build once, promote the same artifact', 'Canary / blue-green + auto rollback', 'Infrastructure as code'],
    ),
    qa(
      'Blue-green vs canary vs rolling deployments?',
      'Rolling replaces instances a few at a time: no extra capacity, but old and new versions run together. Blue-green runs a full new environment and switches traffic at once, with instant rollback by switching back, at double capacity during the switch. Canary sends a small share of traffic (1%, 5%, 25%…) to the new version and watches metrics before going wider, catching problems with little impact.',
      ['Rolling: gradual replace', 'Blue-green: switch, instant rollback', 'Canary: small % first'],
    ),
    qa(
      'How do you deploy database changes with application changes?',
      'Make schema changes backward compatible (expand and contract) and run them as their own pipeline step, so old and new versions of the code work during the rollout. Use feature flags to separate deploying code from releasing features.',
      ['Expand/contract', 'Feature flags decouple deploy from release'],
      'deep',
    ),
    qa(
      'What are DORA metrics?',
      'Four measures of delivery performance: deployment frequency, lead time for changes, change failure rate and time to restore service. Good teams deploy often with low failure rates and recover fast.',
    ),
  ],
  kubernetes: [
    qa(
      'What does Kubernetes give you?',
      'A control plane that keeps the cluster in the state you declare: it schedules containers (pods) onto nodes, restarts failed ones, replaces unhealthy ones using probes, scales them (HPA), rolls out new versions gradually, and gives stable service names and load balancing. You describe Deployments, Services and config as YAML; controllers reconcile reality to match.',
      ['Declarative desired state + reconciliation', 'Self-healing, scaling, rolling updates, services'],
    ),
    qa(
      'Liveness vs readiness probes?',
      'Readiness says whether a pod should receive traffic; failing it removes the pod from the Service without restarting it (for example while warming up). Liveness says whether the process is stuck; failing it restarts the container. Do not make liveness depend on external services, or a database blip restarts everything.',
      ['Readiness: traffic on/off', 'Liveness: restart'],
    ),
    qa(
      'Kubernetes (EKS) vs ECS vs Lambda?',
      'Lambda: least operations, per-request pricing, limits on duration and runtime. ECS on Fargate: simple containers without managing nodes, deeply integrated with AWS. EKS: most flexible and portable, a large ecosystem, but the most to operate. Pick by team skills and how much control you need.',
      ['Ops effort: Lambda < ECS < EKS'],
    ),
    qa(
      'How does autoscaling work in Kubernetes?',
      'The Horizontal Pod Autoscaler adds pods based on CPU, memory or custom metrics such as requests per second or queue depth; the cluster autoscaler or Karpenter adds nodes when pods cannot be scheduled. Set resource requests correctly, because scheduling and scaling decisions depend on them.',
      ['HPA for pods, Karpenter/CA for nodes', 'Requests drive scheduling'],
      'deep',
    ),
  ],
  observability: [
    qa(
      'Logs, metrics and traces: what is each for?',
      'Metrics are numbers over time (request rate, error rate, latency percentiles, saturation), cheap to store and good for dashboards and alerts. Logs are detailed event records for investigating a specific problem. Traces follow one request across services with timed spans, showing where time goes. Correlate them with a shared trace id.',
      ['Metrics: alert', 'Traces: where', 'Logs: why', 'Correlate by trace id'],
    ),
    qa(
      'What would you put on a service dashboard and alert on?',
      'The golden signals (latency, traffic, errors, saturation) or RED (rate, errors, duration) per endpoint, plus dependency health, queue age and resource use. Alert on symptoms users feel, such as error rate and p99 latency against the SLO, not on every cause; page only for actionable, urgent problems.',
      ['Golden signals / RED / USE', 'Alert on symptoms and SLO burn'],
    ),
    qa(
      'SLI, SLO, SLA and error budgets?',
      'An SLI is a measurement (the share of requests faster than 300 ms). An SLO is the target (99.9% over 30 days). An SLA is the contract with customers, with penalties, usually looser than the SLO. The error budget is what the SLO allows to fail (0.1%, about 43 minutes a month); when it is spent, the team slows releases and works on reliability.',
      ['99.9% ≈ 43 min/month, 99.99% ≈ 4.3 min/month', 'Error budget policy'],
      'deep',
    ),
    qa(
      'Why use percentiles instead of averages for latency?',
      'Averages hide the slow requests users notice. p50 shows typical experience; p99 shows the slowest 1%, which at scale is many users, and one page often calls many services, so tail latency compounds.',
      ['Track p50, p95, p99'],
    ),
  ],
  rag: [
    qa(
      'How does retrieval-augmented generation work?',
      'Offline, documents are split into chunks, turned into embeddings and stored in a vector index with metadata. At question time, the question is embedded, the nearest chunks are retrieved (often combined with keyword search and re-ranked), and the model answers using those chunks as context, ideally citing them. It grounds answers in your data without retraining the model.',
      ['Chunk → embed → index', 'Embed query → top-k → rerank → prompt', 'Cite sources'],
    ),
    qa(
      'How do you improve RAG answer quality?',
      'Better chunking (by structure, with overlap), hybrid search (BM25 plus vectors), a re-ranker, metadata filters (tenant, date), query rewriting, and an evaluation set to measure retrieval recall and answer faithfulness. Most quality problems are retrieval problems.',
      ['Hybrid search + reranker', 'Evaluate retrieval and faithfulness'],
    ),
    qa(
      'How would you design RAG for many customers (multi-tenant)?',
      'Filter by tenant on every query (a metadata filter or a separate index per tenant), enforce document permissions at retrieval time, keep indexes fresh through an ingestion pipeline, cache frequent queries, and track cost per tenant.',
      ['Tenant filter + per-document permissions'],
      'deep',
    ),
    qa(
      'How does approximate nearest neighbour search work?',
      'Exact search compares the query with every vector, too slow for millions. ANN indexes such as HNSW (a layered graph you walk greedily) or IVF (clusters you search a few of) find very close neighbours much faster, trading a little recall for speed and memory.',
      ['HNSW, IVF', 'Recall vs speed'],
      'deep',
    ),
  ],
  'llm-tools-streaming': [
    qa(
      'How do LLM tool calls (function calling) work?',
      'You describe tools with names and JSON schemas. The model returns a structured request to call a tool with arguments; your code validates the arguments, runs the tool with the user\'s permissions, and sends the result back; the model continues until it can answer. The model never executes anything itself, so authorization and validation stay in your code.',
      ['Model proposes, your code executes', 'Validate args, enforce permissions'],
    ),
    qa(
      'Why stream LLM responses and how?',
      'Generation can take many seconds; streaming tokens as they are produced (SSE or WebSocket) shows the first words in well under a second, which feels much faster. The backend proxies the model\'s stream to the client, handles cancellation when the user leaves, and records usage at the end.',
      ['Time to first token', 'SSE proxy, cancellation'],
    ),
    qa(
      'How do you design an LLM-backed API for scale and cost?',
      'Rate limit per user by tokens, not just requests; cache answers for repeated prompts; route easy requests to smaller models; keep prompts short; set max output tokens; queue batch jobs; and monitor latency, errors and cost per feature. GPU capacity is the bottleneck, so admission control matters.',
      ['Token-based limits', 'Model routing + caching'],
      'deep',
    ),
    qa(
      'What are the main security risks with LLM tools?',
      'Prompt injection from retrieved documents or tool output that tries to make the model call tools it should not, data leakage across users, and over-privileged tools. Treat model output as untrusted input, give tools least privilege, require confirmation for destructive actions and log every call.',
      ['Prompt injection', 'Least-privilege tools, confirm destructive actions'],
      'deep',
    ),
  ],
};
