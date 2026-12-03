import type { Explain } from '../../engine/types';

export const systemsExplain: Record<string, Explain> = {
  microservices: {
    what: 'A monolith is one application with one database; parts talk through function calls. Microservices split the system into separately deployed services, each owning its data, talking over the network. You trade simplicity for independent deployment and scaling.',
    how: [
      'Monolith: the request reaches one process. Users, inventory and payments are modules; calls between them take nanoseconds.',
      'One database transaction covers the order, the stock change and the payment record. A failure simply rolls everything back.',
      'Microservices: the request reaches the API gateway, which verifies the token, applies rate limits and routes /orders to the order service.',
      'The order service calls the user, inventory and payment services over HTTP/gRPC. Each hop adds latency and can fail on its own.',
      'If payments fails after inventory reserved stock, there is no shared transaction. The order service must undo the reservation explicitly (compensation).',
    ],
    real: [
      'Gateways: Kong, AWS API Gateway, Apigee, Envoy, Traefik. Service meshes: Istio, Linkerd (mTLS, retries, metrics via sidecars).',
      'Many companies start with a well-structured "modular monolith" and split out services only where teams or scaling need it.',
      'Twelve-factor app rules (config in env vars, stateless processes, logs to stdout) make services portable.',
    ],
    mistakes: [
      'A "distributed monolith": services that must always deploy together or share one database.',
      'Long chains of synchronous calls, where one slow service slows everything.',
      'Splitting by technical layer (UI service, DB service) instead of business capability.',
    ],
    terms: {
      'API gateway': 'Single entry point that routes requests to services.',
      'Bounded context': 'A business area with its own model and data (DDD term).',
      Compensation: 'An action that undoes an earlier step.',
      'Service mesh': 'Infrastructure layer handling service-to-service traffic.',
      SOA: 'Service-oriented architecture, the older, coarser-grained predecessor.',
    },
  },

  saga: {
    what: 'When a business operation spans several services with separate databases, you cannot wrap it in one ACID transaction. A saga runs a sequence of local transactions, each triggered by an event from the previous one, and undoes completed steps with compensating actions if a later step fails.',
    how: [
      'The order service saves the order as PENDING and publishes OrderCreated.',
      'The inventory service reacts by reserving stock in its own database and publishes StockReserved.',
      'The payment service charges the card. On success it publishes PaymentCompleted; shipping schedules delivery and the order becomes CONFIRMED.',
      'If the card is declined, it publishes PaymentFailed.',
      'Inventory reacts by releasing the stock and the order service marks the order CANCELLED. These are the compensating transactions.',
      'Between steps the system is temporarily inconsistent (stock reserved, order pending). That is eventual consistency.',
    ],
    real: [
      'Choreography (services react to events) or orchestration (a coordinator tells each service what to do).',
      'Orchestrators: Temporal, AWS Step Functions, Camunda, Netflix Conductor.',
      'The outbox pattern makes "save to DB and publish event" atomic.',
    ],
    mistakes: [
      'Compensations that can fail or are not idempotent.',
      'Publishing events outside the local transaction, so a crash loses the event.',
      'Huge choreographed sagas that nobody can follow; use an orchestrator for long flows.',
    ],
    terms: {
      Saga: 'A sequence of local transactions with compensations.',
      'Compensating transaction': 'An action that semantically undoes a completed step.',
      Choreography: 'Coordination through events, no central controller.',
      Orchestration: 'A central coordinator drives the steps.',
      'Eventual consistency': 'All parts agree eventually, not instantly.',
    },
    parts: { bus: 'Carries events between services. Services do not call each other directly.' },
  },

  'event-sourcing': {
    what: 'Instead of storing only the current state (balance = 300), event sourcing stores every change as an immutable event (Deposited 500, Withdrew 200). The current state is computed by replaying events. CQRS pairs it with a separate read model built for queries.',
    how: [
      'A command (POST /withdraw 200) reaches the write side.',
      'The write side loads the account’s events and folds them into the current balance to validate the command.',
      'If valid, it appends a new event to the event store. Events are never updated or deleted. Invalid commands produce no event.',
      'A projector receives each event and updates the read model (account_summary), a table shaped for fast queries.',
      'Queries hit only the read model. Because it is updated asynchronously, it can lag slightly.',
      'You can delete and rebuild the read model by replaying all events, or compute the state at any past event (time travel).',
    ],
    real: [
      'Banking ledgers, accounting, order histories, audit-heavy domains, Git itself.',
      'Tools: EventStoreDB, Axon, Marten (PostgreSQL), Kafka as an event log.',
      'CQRS without event sourcing is also common: separate read replicas or search indexes for queries.',
    ],
    mistakes: [
      'Using event sourcing for simple CRUD where it only adds complexity.',
      'Changing event formats without versioning, which breaks replays.',
      'Showing the read model right after a command and confusing users with lag.',
    ],
    terms: {
      Event: 'An immutable fact that something happened, in the past tense.',
      'Event store': 'An append-only log of events.',
      Projection: 'A read model derived from events.',
      CQRS: 'Command Query Responsibility Segregation: separate models for writes and reads.',
      Snapshot: 'Saved state at some event, to avoid replaying everything.',
    },
    parts: { cmd: 'Validates commands and appends events.', store: 'The append-only source of truth.', proj: 'Turns events into the read model.', read: 'Query-optimized table for the app’s screens.' },
  },

  serverless: {
    what: 'With serverless functions you upload code and the platform runs it per request, starting and stopping instances automatically. You pay per invocation and duration, and nothing when idle. The cost is cold starts and statelessness.',
    how: [
      'A request arrives through the API gateway.',
      'If no instance is warm, the platform starts one: downloads the code, boots the runtime and runs your init code. This cold start adds hundreds of ms or more.',
      'A warm instance reuses all of that and only runs the handler.',
      'Each instance handles one request at a time, so 5 concurrent requests need 5 instances; the platform creates them in parallel.',
      'Instances idle longer than the timeout are removed (scale to zero). The next request is cold again.',
    ],
    real: [
      'AWS Lambda, Google Cloud Functions / Cloud Run, Azure Functions, Vercel and Netlify functions, Cloudflare Workers (V8 isolates, tiny cold starts).',
      'Reduce cold starts: small bundles, lazy imports, provisioned concurrency, keeping functions warm.',
    ],
    mistakes: [
      'Opening a new database connection per invocation and exhausting the database; use a pooler like RDS Proxy or PgBouncer.',
      'Keeping state in memory or local disk between invocations.',
      'Long-running or very high, steady workloads, where containers or VMs are cheaper.',
    ],
    terms: {
      'Cold start': 'Latency of starting a new instance.',
      'Warm instance': 'An already running instance that can take a request.',
      'Scale to zero': 'No instances (and no cost) when there is no traffic.',
      Concurrency: 'Number of requests handled at the same time.',
    },
  },

  'message-queue': {
    what: 'A message queue lets one part of the system hand work to another without waiting for it. The API puts a job on the queue and responds immediately; workers take jobs off and process them. The broker keeps each message until a worker confirms it is done.',
    how: [
      'A user signs up. The API publishes a "send welcome email" message to the emails queue. The broker stores it on disk and confirms.',
      'The API answers the user right away. The slow email work happens in the background.',
      'The broker delivers one message to each idle worker. The message stays "unacked" while it is being processed.',
      'On success the worker acks and the broker deletes the message. On failure it nacks and the message is requeued for another attempt.',
      'If a worker crashes before acking, the broker redelivers the message to another worker (at-least-once delivery).',
      'After too many failures the message moves to the dead-letter queue, where it can be inspected and replayed later.',
    ],
    real: [
      'RabbitMQ, Amazon SQS, Google Pub/Sub, Azure Service Bus; job libraries BullMQ (Redis), Sidekiq, Celery.',
      'Typical jobs: emails, image/video processing, PDF generation, webhooks, payments follow-up.',
    ],
    mistakes: [
      'Non-idempotent handlers: with at-least-once delivery the same message can arrive twice.',
      'Retrying forever with no dead-letter queue, so poison messages block the queue.',
      'Acking before the work is done, losing messages on crashes.',
    ],
    terms: {
      Ack: 'Acknowledgement that a message was processed; the broker can delete it.',
      Nack: 'Negative acknowledgement; the message is retried or dead-lettered.',
      DLQ: 'Dead-letter queue for messages that kept failing.',
      'Competing consumers': 'Several workers taking messages from the same queue.',
      Prefetch: 'How many unacked messages a worker may hold.',
    },
  },

  kafka: {
    what: 'Kafka is a distributed log. Producers append events to topics split into partitions; events stay for days instead of being deleted on read. Each consumer group tracks its own position (offset), so many independent systems can read the same events, and can rewind.',
    how: [
      'The producer sends an event with a key (the customer id). hash(key) % partitions picks the partition, so all events for one customer stay in order.',
      'The event is appended to the end of that partition and gets the next offset.',
      'Within a consumer group, each partition is assigned to exactly one consumer. billing-1 and billing-2 split the 3 partitions.',
      'Consumers read from their committed offset, process the events and commit the new offset. The events stay in the log.',
      'Another group (analytics) reads the same events independently with its own offsets.',
      'If a consumer dies, the group rebalances and another consumer continues from the last committed offset. A group can also reset its offsets to replay history.',
    ],
    real: [
      'Apache Kafka, Confluent, Amazon MSK, Redpanda; similar: Apache Pulsar, AWS Kinesis.',
      'Used for event-driven microservices, activity tracking, change data capture (Debezium), log aggregation and stream processing (Kafka Streams, Flink).',
    ],
    mistakes: [
      'Too few partitions: they cap how many consumers in a group can work in parallel.',
      'Keys that put most traffic on one partition (hot partition).',
      'Committing offsets before processing, which loses events on a crash; committing after means duplicates are possible, so make processing idempotent.',
    ],
    terms: {
      Topic: 'A named stream of events.',
      Partition: 'An ordered, append-only slice of a topic.',
      Offset: 'Position of an event in a partition.',
      'Consumer group': 'Consumers sharing the work of reading a topic.',
      'Consumer lag': 'How many events a group has not processed yet.',
      Retention: 'How long events are kept.',
    },
    parts: { p0: 'Partition 0 of the orders topic: an append-only list of events.', p1: 'Partition 1 of the orders topic.', p2: 'Partition 2 of the orders topic.', c3: 'A separate consumer group: it reads every event, independently of billing.' },
  },

  realtime: {
    what: 'HTTP is request-response: the server can only answer when asked. To push new data (chat messages, notifications, live prices) you either ask repeatedly, hold a request open until there is news, keep a one-way stream open, or upgrade to a two-way WebSocket.',
    how: [
      'Short polling: the client asks every 2 s. Most answers are empty, and a message waits until the next poll.',
      'Long polling: the server holds the request open until a message arrives (or a timeout), answers, and the client immediately asks again.',
      'Server-Sent Events: one HTTP response with Content-Type text/event-stream stays open; the server writes events into it. Browsers reconnect automatically.',
      'WebSocket: an HTTP Upgrade request turns the connection into a full-duplex channel; both sides send small frames whenever they want.',
      'The table compares requests made, wasted responses and delivery delay for one message in 10 seconds.',
    ],
    real: [
      'WebSockets: Socket.IO, ws, Phoenix Channels, Pusher, Ably. SSE: live feeds and LLM token streaming (ChatGPT-style).',
      'With many servers, a pub/sub backplane (Redis, NATS, Kafka) delivers a message to whichever server holds the user’s connection.',
    ],
    mistakes: [
      'Polling every second from thousands of clients.',
      'Forgetting heartbeats and reconnection logic, so dead connections go unnoticed.',
      'Load balancers or proxies with short idle timeouts that cut long-lived connections.',
    ],
    terms: {
      Polling: 'Asking repeatedly for changes.',
      SSE: 'Server-Sent Events: one-way server-to-client stream over HTTP.',
      WebSocket: 'A persistent, bidirectional connection started from HTTP.',
      'Full duplex': 'Both sides can send at the same time.',
    },
  },

  'full-text-search': {
    what: 'Searching text with SQL LIKE scans every row and matches only exact substrings. A search engine analyzes text into normalized terms and builds an inverted index from each term to the documents containing it, so lookups are fast and results can be ranked by relevance.',
    how: [
      'Indexing: each document passes through an analyzer: lowercase, split into words, remove stop words (the, a, is), stem (caching → cach).',
      'Each term is added to the inverted index: term → list of document ids, with how often it appears.',
      'Searching: the query goes through the same analyzer, so "cache" and "caching" become the same term.',
      'Each query term is a direct lookup in the index; no document is scanned.',
      'Documents are scored (TF × IDF here; BM25 in Elasticsearch): more matches and rarer terms score higher. Results are sorted by score.',
      'SQL LIKE \'%cache redis%\' finds nothing, because no document contains that exact text.',
    ],
    real: [
      'Elasticsearch, OpenSearch, Apache Solr, Meilisearch, Typesense, Algolia; PostgreSQL full-text search (tsvector, GIN index).',
      'The search index is usually fed from the main database via events or change data capture.',
    ],
    mistakes: [
      'Using the search engine as the primary database.',
      'Different analyzers at index time and query time, so terms never match.',
      'Forgetting to reindex after changing mappings or analyzers.',
    ],
    terms: {
      'Inverted index': 'Map from term to the documents containing it.',
      Analyzer: 'The text-processing pipeline (tokenize, lowercase, stem…).',
      Stemming: 'Reducing words to a common root.',
      'TF-IDF / BM25': 'Relevance scoring formulas.',
      CDC: 'Change data capture: streaming database changes to other systems.',
    },
  },

  'reverse-proxy': {
    what: 'A reverse proxy is a web server placed in front of your application servers. Clients only talk to it. It handles TLS, serves static files, compresses and caches responses, blocks unwanted paths and forwards the rest to app servers.',
    how: [
      'The browser connects to Nginx on port 443. Nginx holds the certificate and decrypts the request (TLS termination).',
      'It matches the path against location blocks in nginx.conf.',
      '/index.html is served straight from disk and gzip-compressed, without touching the app.',
      '/api/… is forwarded over plain HTTP to an upstream app server, round robin, with X-Forwarded-For so the app knows the real client IP.',
      '/api/products responses are stored in proxy_cache for 10 s; later requests are served from the cache.',
      'If an upstream is down, proxy_next_upstream retries the other one. /admin is denied unless the client IP is internal.',
    ],
    real: [
      'Nginx, Caddy (automatic HTTPS), HAProxy, Apache httpd, Traefik, Envoy, Microsoft IIS.',
      'In Kubernetes the same role is played by an Ingress controller.',
    ],
    mistakes: [
      'Trusting X-Forwarded-For from any client instead of only from your own proxy.',
      'Serving static files through application code.',
      'Missing timeouts and body-size limits, letting slow or huge requests tie up workers.',
    ],
    terms: {
      'Reverse proxy': 'Sits in front of servers on their behalf (a forward proxy sits in front of clients).',
      'TLS termination': 'Decrypting HTTPS at the proxy.',
      Upstream: 'The backend servers a proxy forwards to.',
      'X-Forwarded-For': 'Header carrying the original client IP.',
    },
  },

  'ci-cd': {
    what: 'Continuous integration builds and tests every push automatically. Continuous delivery/deployment then ships the tested build to production in a controlled way, with quick rollback if something goes wrong.',
    how: [
      'You push a commit. GitHub sends a webhook and a CI runner starts the pipeline.',
      'Checkout and install, then lint and type-check.',
      'Unit tests: many fast tests of single functions. A failure stops the pipeline and marks the commit red.',
      'Integration tests run against real dependencies, e.g. a throwaway PostgreSQL container.',
      'The app is built into a versioned Docker image and pushed to the registry. That exact image is what gets deployed.',
      'Blue-green: deploy to the idle environment, check health, switch all traffic. Canary: send 10% of traffic to the new version, watch error rates, then promote or roll back automatically.',
    ],
    real: [
      'CI: GitHub Actions, GitLab CI, Jenkins, CircleCI, Buildkite. CD: Argo CD, Flux, Spinnaker, AWS CodeDeploy.',
      'Canary analysis: Argo Rollouts, Flagger, feature flags (LaunchDarkly, Unleash).',
    ],
    mistakes: [
      'Building a different artifact for each environment.',
      'Slow or flaky test suites that people learn to ignore.',
      'Deploying database migrations that are not backward compatible with the old version still running.',
    ],
    terms: {
      CI: 'Continuous integration.',
      CD: 'Continuous delivery / deployment.',
      'Blue-green deploy': 'Two environments; switch traffic from one to the other.',
      'Canary release': 'Gradual rollout to a small share of traffic first.',
      'Test pyramid': 'Many unit tests, fewer integration tests, few end-to-end tests.',
    },
    parts: { blue: 'One of two identical production environments.', green: 'The other production environment; deploys alternate between them.', router: 'Decides what share of traffic goes to blue and green.' },
  },

  kubernetes: {
    what: 'A container packages an app with everything it needs and runs as an isolated process. Kubernetes runs containers across many machines. You declare the desired state ("3 copies of web:v1"), and controllers keep working until reality matches it.',
    how: [
      'kubectl apply sends the Deployment (replicas: 3, image web:v1) to the API server, which stores it.',
      'The Deployment controller sees 0 pods but 3 desired, and creates 3 pods.',
      'The scheduler places each pod on a node; the node’s kubelet pulls the image and starts the container.',
      'A readiness probe (/healthz) must pass before the pod receives traffic.',
      'If a pod crashes, the controller sees 2 instead of 3 and creates a replacement.',
      'A rolling update starts one new pod, waits until it is ready, stops one old pod, and repeats, so capacity never drops.',
    ],
    real: [
      'Managed: EKS, GKE, AKS; local: kind, minikube, k3s. Docker builds images; containerd runs them.',
      'Helm and Kustomize package manifests; Argo CD applies them from git (GitOps).',
      'Virtual machines run a full OS each; containers share the host kernel and start in seconds. LXC is an older Linux container system.',
    ],
    mistakes: [
      'No readiness probe, so traffic reaches pods before they can serve it.',
      'No resource requests/limits, so one pod starves others or is OOM-killed.',
      'Storing state on the pod’s disk; pods are disposable.',
    ],
    terms: {
      Pod: 'The smallest deployable unit: one or more containers.',
      Deployment: 'Manages replicas and rolling updates for stateless pods.',
      'Desired state': 'What you declared; controllers reconcile towards it.',
      'Readiness probe': 'Check that decides if a pod gets traffic.',
      'Rolling update': 'Replacing pods gradually with no downtime.',
    },
    parts: { cp: 'The control plane: API server, scheduler and controllers that keep the cluster in the desired state.' },
  },

  observability: {
    what: 'Observability is being able to tell what your system is doing from the data it emits. Logs record events, metrics measure things over time, and distributed traces follow one request across every service it touches.',
    how: [
      'The gateway starts a trace and creates the root span. It passes the trace id to the next service in the traceparent header.',
      'Each service creates child spans for its work (DB query, outgoing call), all sharing the trace id.',
      'Services write structured logs that include the trace id, so you can jump from a trace to its logs.',
      'Spans, logs and metrics are exported to an OpenTelemetry collector, which forwards them to a trace store, log store and metrics database.',
      'Metrics such as p50/p95 latency and error rate are computed over many requests.',
      'An alert fires when a metric breaks its objective (p95 > 500 ms). The trace waterfall then shows which span is slow.',
    ],
    real: [
      'OpenTelemetry (instrumentation standard), Jaeger/Tempo (traces), Prometheus + Grafana (metrics), Loki/ELK (logs), Datadog, New Relic, Honeycomb.',
      'SLOs (service level objectives) and error budgets decide what to alert on.',
    ],
    mistakes: [
      'Alerting on causes (CPU 80%) instead of symptoms users feel (latency, errors).',
      'Unstructured log lines without request or trace ids.',
      'Looking only at averages, which hide slow outliers.',
      'High-cardinality metric labels (user id) that explode storage.',
    ],
    terms: {
      Span: 'One timed operation inside a trace.',
      Trace: 'All spans of one request across services.',
      'p95 latency': '95% of requests are faster than this.',
      SLO: 'Service level objective, e.g. p95 < 500 ms.',
      'Context propagation': 'Passing trace ids between services.',
    },
  },

  rag: {
    what: 'A language model only knows what it was trained on. Retrieval-Augmented Generation looks up relevant pieces of your own documents at question time and puts them into the prompt, so the answer is based on your data and can cite it.',
    how: [
      'Ingest: documents are split into chunks (here one paragraph each).',
      'Each chunk is turned into an embedding vector and stored in a vector database together with its text.',
      'A question is embedded the same way.',
      'The vector database returns the chunks whose vectors are closest to the question vector (highest cosine similarity).',
      'The backend builds a prompt: instructions + the top chunks + the question, and sends it to the LLM.',
      'The LLM answers from that context and cites the chunk ids. With nothing relevant retrieved, it should say it does not know.',
    ],
    real: [
      'Vector stores: pgvector, Qdrant, Pinecone, Weaviate, Milvus, Elasticsearch kNN. Frameworks: LangChain, LlamaIndex, Haystack.',
      'Embedding models: OpenAI text-embedding-3, Cohere, Voyage, open models such as bge or e5.',
      'Improvements: hybrid search (keywords + vectors), re-ranking, metadata filters, evaluation sets.',
    ],
    mistakes: [
      'Chunks that are too large (diluted meaning) or too small (missing context).',
      'Not filtering by permissions, so users retrieve documents they should not see.',
      'No evaluation, so nobody knows whether retrieval actually finds the right chunks.',
    ],
    terms: {
      Embedding: 'A vector of numbers representing the meaning of text.',
      'Cosine similarity': 'How closely two vectors point in the same direction (1 = identical).',
      'Vector database': 'Stores vectors and finds nearest neighbours.',
      Chunk: 'A piece of a document that is embedded and retrieved.',
      Hallucination: 'A confident answer not supported by facts.',
    },
  },

  'llm-tools-streaming': {
    what: 'An LLM can ask your backend to run a function for it. You describe the available tools with JSON schemas; the model replies with a structured tool call; your code validates and executes it, sends back the result, and the model writes the final answer, often streamed token by token.',
    how: [
      'The backend sends the conversation plus the tool definitions (name, description, JSON schema of arguments).',
      'The model decides it needs live data and returns a tool call: get_weather({"city": "Delhi"}) instead of text.',
      'The backend validates the arguments against the schema and checks the user may use the tool.',
      'It runs the tool, here through an MCP server (tools/call), and gets the result.',
      'It appends the result to the conversation and calls the model again. This loop is what an "agent" is.',
      'Streamed: tokens are forwarded to the user as Server-Sent Events as soon as they are generated, so the first words appear in a few hundred ms. Not streamed: the user waits for the whole answer.',
    ],
    real: [
      'OpenAI, Anthropic, Google and Mistral APIs support tool/function calling and streaming.',
      'MCP (Model Context Protocol) servers expose tools and data to clients such as Claude Desktop, IDEs and agents.',
      'Structured outputs / JSON mode constrain the model to a schema.',
    ],
    mistakes: [
      'Executing tool calls without validating arguments or checking permissions.',
      'Giving an agent destructive tools with no confirmation step.',
      'No limit on agent loop iterations or cost.',
    ],
    terms: {
      'Tool / function calling': 'The model returns a structured request to run a function.',
      'Structured output': 'Model output constrained to a JSON schema.',
      Agent: 'A loop where the model plans, calls tools and uses the results.',
      MCP: 'Model Context Protocol: a standard for exposing tools and data to models.',
      TTFT: 'Time to first token.',
    },
  },
};
