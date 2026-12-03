import type { InterviewQA } from '../../engine/types';

export const qa = (q: string, a: string, points?: string[], level?: 'basic' | 'deep'): InterviewQA => ({ q, a, points, level });

export const internetApiQA: Record<string, InterviewQA[]> = {
  'request-lifecycle': [
    qa(
      'What happens when you type a URL into the browser and press Enter?',
      'The browser checks its caches, then resolves the name through DNS: browser cache, OS cache, the recursive resolver, and if needed the root, TLD and authoritative servers. With the IP it opens a TCP connection (three-way handshake), then a TLS handshake to agree keys and verify the certificate. It sends the HTTP request; on the way it may pass a CDN, a load balancer and a reverse proxy before an app server builds the response, often reading a cache or database. The browser parses the HTML, fetches CSS, JS and images (often from the CDN), and renders.',
      ['DNS → TCP → TLS → HTTP → LB → app → cache/DB → response → render', 'Each hop adds latency; caching at each layer removes hops'],
    ),
    qa(
      'Why is the first request to a site slower than the next ones?',
      'The first request pays for DNS lookup, the TCP handshake and the TLS handshake, which can be several round trips before any data flows. Later requests reuse the cached DNS answer and a kept-alive connection, and TLS session resumption shortens the handshake. HTTP/2 and HTTP/3 multiplex many requests over one connection, and HTTP/3 (QUIC) combines the transport and TLS handshakes.',
      ['Connection reuse (keep-alive)', 'TLS resumption', 'HTTP/2 multiplexing, HTTP/3 over QUIC'],
    ),
    qa(
      'How does DNS help with scaling and failover?',
      'DNS can return different addresses per client: round robin across several IPs, geolocation or latency-based routing to the nearest region, and health-checked failover that stops returning an unhealthy endpoint. The limit is caching: clients and resolvers keep answers for the TTL, so changes are not instant. Use short TTLs for records you may need to move, and keep load balancing inside a region behind a stable DNS name.',
      ['Latency / geo / weighted / failover routing', 'TTL trades caching against change speed'],
    ),
    qa(
      'TCP vs UDP: when would you use UDP?',
      'TCP gives an ordered, reliable byte stream with congestion control, which is what HTTP, databases and most APIs want. UDP sends independent datagrams with no retransmission or ordering, so it has less overhead and no head-of-line blocking. Use it when late data is useless and the app can handle loss: live voice and video, games, DNS queries, and QUIC, which builds its own reliability on top of UDP.',
      ['TCP: reliable, ordered, handshake', 'UDP: low latency, app handles loss'],
      'deep',
    ),
  ],
  'https-mitm': [
    qa(
      'How does HTTPS protect a request on public Wi-Fi?',
      'TLS encrypts the traffic so anyone on the network sees only ciphertext, and it authenticates the server: the server proves it owns the private key for a certificate signed by a certificate authority the browser trusts, for that exact hostname. A man in the middle cannot present a valid certificate, so the browser warns or blocks. TLS also protects integrity, so the content cannot be changed in transit.',
      ['Confidentiality, integrity, server authentication', 'Certificate chain → trusted root CA'],
    ),
    qa(
      'Explain the TLS handshake briefly.',
      'The client says hello with supported versions and ciphers; the server answers with its choice and its certificate. In TLS 1.3 both sides send key shares in the first round trip and derive the same session keys with Diffie-Hellman, so the handshake takes one round trip (zero with resumption). The certificate signature proves the server identity. After that, all data uses fast symmetric encryption.',
      ['Asymmetric crypto to agree keys, symmetric for data', 'TLS 1.3: 1-RTT, forward secrecy'],
      'deep',
    ),
    qa(
      'Where do you terminate TLS in a large system?',
      'Usually at the edge: the CDN and the load balancer terminate TLS so they can route on HTTP and cache, and certificates are managed in one place (for example ACM). Traffic inside the network is then re-encrypted to the back ends, or protected with mutual TLS through a service mesh when you need zero trust between services. Compliance rules often require encryption in transit everywhere, not only at the edge.',
      ['Terminate at CDN/LB, re-encrypt or mTLS inside', 'Central certificate management and rotation'],
    ),
    qa(
      'What is HSTS and why does it matter?',
      'HTTP Strict Transport Security is a response header telling the browser to use only HTTPS for the domain for a period of time. It stops downgrade attacks where an attacker keeps the user on plain HTTP after the first request. Preload lists build it into browsers so even the first visit is protected.',
      ['Strict-Transport-Security: max-age=…; includeSubDomains'],
    ),
  ],
  'rest-crud': [
    qa(
      'How do you design a REST API for a resource such as orders?',
      'Model nouns as resources and use HTTP methods for actions: POST /orders creates, GET /orders/{id} reads, GET /orders lists with filters and pagination, PATCH or PUT updates, DELETE removes. Return the right status codes (201 with a Location header on create, 400 for validation, 404 missing, 409 conflict, 429 throttled). Version the API (/v1 or a header), validate input at the boundary, and make writes idempotent where clients retry.',
      ['Nouns + HTTP verbs', 'Status codes: 200/201/204, 400/401/403/404/409/429, 5xx', 'Pagination, filtering, versioning'],
    ),
    qa(
      'PUT vs PATCH vs POST: which ones are idempotent?',
      'GET, PUT and DELETE are idempotent: repeating them leaves the same state. PUT replaces the whole resource with the body you send, so sending it twice is harmless. PATCH applies a partial change and is idempotent only if the change is (set a field yes, increment a counter no). POST creates or triggers actions and is not idempotent, which is why payment-style POSTs use idempotency keys.',
      ['Idempotent: GET, PUT, DELETE', 'POST needs an idempotency key for safe retries'],
    ),
    qa(
      'How do you version and evolve an API without breaking clients?',
      'Prefer additive changes: new optional fields and new endpoints do not break old clients, and clients should ignore unknown fields. For breaking changes, publish a new version (/v2 or a version header) and run both for a deprecation period, measuring who still calls the old one. Contract tests and an OpenAPI schema catch accidental breaks.',
      ['Additive changes are safe', 'Deprecate with telemetry and a timeline'],
      'deep',
    ),
    qa(
      'What goes into a good API error response?',
      'A correct status code plus a stable machine-readable body: an error code, a human message, details such as which field failed, and a request id for support. Do not leak stack traces or internal details. Be consistent across all endpoints, for example with the Problem Details format (RFC 9457).',
      ['status + code + message + field details + request id'],
    ),
  ],
  'graphql-vs-rest': [
    qa(
      'When would you choose GraphQL over REST?',
      'GraphQL fits when many clients (web, iOS, Android) need different shapes of related data from one backend: the client asks for exactly the fields it needs in one round trip, avoiding over-fetching and many sequential calls. REST is simpler to cache (HTTP caching per URL), easier to rate limit and observe per endpoint, and a better fit for public APIs and simple CRUD. Many companies use GraphQL as a backend-for-frontend layer over REST or gRPC services.',
      ['GraphQL: flexible shape, one round trip, schema', 'REST: HTTP caching, simple, per-endpoint limits'],
    ),
    qa(
      'What is the N+1 problem in GraphQL and how do you fix it?',
      'A query for 50 posts with their authors can make one query for the posts and then one author query per post. The fix is batching: a DataLoader collects all author ids requested in the same tick and loads them with one query, plus a per-request cache so the same author is fetched once.',
      ['DataLoader: batch + per-request cache'],
    ),
    qa(
      'How do you protect a GraphQL API from expensive queries?',
      'Limit query depth and complexity (cost analysis per field), set timeouts, paginate lists, and rate limit by computed cost rather than by request count. For first-party apps, persisted queries let the server accept only known queries by hash, which also helps caching.',
      ['Depth/complexity limits', 'Persisted queries', 'Cost-based rate limiting'],
      'deep',
    ),
    qa(
      'How do you cache GraphQL responses?',
      'Since everything is POST to one URL, plain HTTP caching does not work well. Options: persisted queries sent as GET so CDNs can cache them, normalized client caches (Apollo, Relay) keyed by type and id, and server-side caching of resolvers or of the underlying service calls.',
      ['Persisted queries over GET for CDN caching', 'Normalized client cache by id'],
      'deep',
    ),
  ],
  grpc: [
    qa(
      'Why use gRPC between internal services?',
      'gRPC uses Protobuf, a compact binary format with a schema, over HTTP/2. Messages are smaller and faster to parse than JSON, the schema generates typed clients in many languages, and HTTP/2 gives multiplexing and streaming in both directions. It also has deadlines and cancellation built in. That makes it a good fit for high-volume service-to-service calls; JSON over REST stays better for browsers and public APIs.',
      ['Protobuf: binary, schema, codegen', 'HTTP/2: multiplexing, streaming', 'Deadlines propagate'],
    ),
    qa(
      'How do you evolve a Protobuf schema safely?',
      'Never reuse or renumber field tags, because the tag number is what is on the wire. Add new fields with new numbers; old readers ignore them. Do not change a field type incompatibly; mark removed fields as reserved so nobody reuses the number.',
      ['Field numbers are the contract', 'reserved for removed fields'],
      'deep',
    ),
    qa(
      'How do you load balance gRPC traffic?',
      'gRPC keeps long-lived HTTP/2 connections, so a connection-level (L4) load balancer sends all requests on one connection to one server and load becomes uneven. Use L7 load balancing that understands HTTP/2 (Envoy, a service mesh, ALB with gRPC) or client-side load balancing that spreads requests over several connections.',
      ['L4 pins long connections; use L7 or client-side LB'],
      'deep',
    ),
    qa(
      'What are the four gRPC call types?',
      'Unary (one request, one response), server streaming (one request, a stream of responses, like a live feed), client streaming (a stream of requests, one response, like uploading chunks), and bidirectional streaming (both sides stream, like chat).',
      ['unary, server stream, client stream, bidi'],
    ),
  ],
  pagination: [
    qa(
      'Offset vs cursor pagination: which would you use for a feed?',
      'Cursor (keyset) pagination. OFFSET 100000 makes the database read and throw away 100,000 rows, so deep pages get slower, and inserts during scrolling cause duplicates or skipped items. A cursor encodes the last item seen (for example created_at plus id), and the next query asks WHERE (created_at, id) < cursor ORDER BY created_at DESC LIMIT 20, which uses the index and stays fast at any depth. Offset is fine for small admin tables where users jump to page 7.',
      ['Keyset: WHERE (ts,id) < (:ts,:id) ORDER BY ts DESC LIMIT n', 'Index on (ts, id)', 'Opaque, encoded cursor'],
    ),
    qa(
      'Why include a tie-breaker column in the cursor?',
      'Timestamps are not unique, so two rows with the same created_at could be skipped or repeated at a page boundary. Adding a unique column such as the id makes the ordering total and the cursor exact.',
      ['Sort key must be unique: (created_at, id)'],
    ),
    qa(
      'How would you paginate results in a sharded system?',
      'Each shard returns its next page ordered by the same key; a coordinator merges them (a k-way merge) and returns the top N, and the cursor stores the position per shard or the last global sort key. For feeds this is often avoided by precomputing the timeline per user so one shard or cache holds it.',
      ['Scatter-gather + merge by sort key', 'Or precompute per-user lists'],
      'deep',
    ),
    qa(
      'How do you return a total count cheaply?',
      'Exact COUNT(*) on a big filtered table is expensive. Options: show "more results" instead of a total, return an estimate (planner statistics or a cached count), or maintain a counter updated on writes. Search engines return approximate totals for the same reason.',
      ['Avoid exact counts on large sets'],
    ),
  ],
  idempotency: [
    qa(
      'How do you make a payment API safe to retry?',
      'The client sends an Idempotency-Key header (a UUID per logical operation). The server stores the key with the request fingerprint and the result in the same transaction as the side effect, or atomically claims the key first (SET NX) before doing work. A retry with the same key returns the stored result instead of charging again; the same key with a different body is rejected. Keys expire after some time, for example 24 hours.',
      ['Client generates key per operation', 'Atomic claim (unique constraint / SET NX)', 'Store result, replay on retry', 'Mismatched body → 422'],
    ),
    qa(
      'Why is "check if processed, then process" not enough?',
      'Two retries can arrive at the same time; both check, both see nothing, both process. The claim must be atomic: a unique constraint on the key, a conditional write, or SET NX in Redis, so only one request wins and the other waits or gets the stored result.',
      ['Check-then-act is a race', 'Use an atomic claim'],
    ),
    qa(
      'Exactly-once delivery: is it possible?',
      'Across a network you cannot guarantee a message is delivered exactly once, because a lost acknowledgement forces a retry. What you build is at-least-once delivery plus idempotent processing, which gives exactly-once effects. Kafka transactions give exactly-once within Kafka, but side effects outside it still need idempotency.',
      ['At-least-once + idempotent consumer = effectively once'],
      'deep',
    ),
    qa(
      'Which operations are naturally idempotent?',
      'Setting a value (status = shipped), upserting by a natural key, and deleting by id are idempotent. Incrementing a counter, appending to a list and sending an email are not, so they need a dedupe key or a conditional write such as "update only if version = 7".',
      ['set/upsert/delete: idempotent', 'increment/append/send: need dedupe'],
    ),
  ],
  webhooks: [
    qa(
      'How do you design a reliable webhook system?',
      'When an event happens, write it to an outbox or queue in the same transaction as the state change, then a dispatcher sends HTTP POSTs to each subscriber. Sign every payload (HMAC with a per-merchant secret and a timestamp), retry with exponential backoff for hours or days, and move permanently failing deliveries to a dead-letter store with a way to replay. Include an event id so receivers can drop duplicates, and let receivers fetch the current state, since events can arrive out of order.',
      ['Outbox → queue → dispatcher', 'HMAC signature + timestamp', 'Backoff, DLQ, replay', 'Event id for dedupe'],
    ),
    qa(
      'How should a webhook receiver behave?',
      'Verify the signature and the timestamp (reject old ones to stop replays), store the event id to ignore duplicates, return 2xx quickly and do the real work asynchronously from a queue. Do not trust ordering; fetch the latest object state if order matters.',
      ['Verify, dedupe, ack fast, process async'],
    ),
    qa(
      'Webhooks vs polling vs streaming: trade-offs?',
      'Polling is simple but wasteful and delayed. Webhooks push events with low delay but need the receiver to be reachable, and delivery needs retries and signatures. Streaming (WebSocket, SSE, or an event bus like EventBridge) suits high-volume or internal consumers. Many APIs offer webhooks plus a list endpoint for reconciliation.',
      ['Webhooks + reconciliation endpoint'],
      'deep',
    ),
    qa(
      'How do you stop one slow subscriber from delaying everyone?',
      'Give each subscriber its own queue or partition and concurrency limit, use short timeouts, and back off failing endpoints (a circuit breaker per subscriber). That way a merchant whose server is down only delays their own events.',
      ['Per-subscriber queues and limits'],
      'deep',
    ),
  ],
};
