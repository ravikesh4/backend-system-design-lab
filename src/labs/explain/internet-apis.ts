import type { Explain } from '../../engine/types';

export const internetApiExplain: Record<string, Explain> = {
  'request-lifecycle': {
    what: 'Opening a URL is a chain of small protocols. DNS finds the server’s IP address, TCP opens a reliable connection to it, TLS encrypts that connection and proves the server’s identity, and only then does HTTP carry the actual request and response. Caching and connection reuse skip most of that work on later visits.',
    how: [
      'The browser checks its own DNS cache (and the operating system’s). A fresh entry means no DNS traffic at all.',
      'Otherwise it asks a recursive resolver (your ISP, 1.1.1.1 or 8.8.8.8). If the resolver has the answer cached, it replies immediately.',
      'If not, the resolver walks the hierarchy: a root server says which servers handle .com, the .com TLD server says which name servers the domain uses, and the authoritative server returns the IP address with a TTL.',
      'The browser opens a TCP connection with a three-way handshake (SYN, SYN-ACK, ACK). That costs one round trip.',
      'For HTTPS, the TLS 1.3 handshake adds one more round trip: both sides agree on keys (ECDHE) and the browser checks the server’s certificate.',
      'The browser sends the HTTP request. The server routes it, runs code, maybe queries a database, and returns a response with status, headers and body.',
      'The browser parses the HTML, requests CSS, JS and images over the same connection, lays out the page and paints it. The connection stays open (keep-alive) for later requests.',
    ],
    real: [
      'Chrome shows these phases per request in DevTools → Network → Timing (DNS lookup, initial connection, SSL, waiting for server response).',
      'Command line: dig example.com +trace shows the DNS walk; curl -v shows the TLS handshake and headers.',
      'HTTP/2 multiplexes many requests on one connection; HTTP/3 (QUIC over UDP) merges the transport and TLS handshakes.',
    ],
    mistakes: [
      'Setting very long DNS TTLs, then being unable to move traffic quickly during an incident. Lower the TTL before planned migrations.',
      'Forgetting that every new domain on a page (fonts, analytics, APIs) costs its own DNS + TCP + TLS setup.',
      'Disabling keep-alive between services, which makes every call pay the handshakes again.',
    ],
    terms: {
      'DNS resolver': 'The server that does the lookup work for clients and caches answers.',
      'Authoritative server': 'The server that holds the real DNS records for a domain.',
      TTL: 'Time to live: how many seconds an answer may be cached.',
      RTT: 'Round-trip time: how long a message takes to go to the other side and back.',
      'Keep-alive': 'Reusing an open TCP/TLS connection for several HTTP requests.',
    },
    parts: {
      resolver: 'Recursive resolver: asks the other DNS servers on your behalf and caches what it learns.',
      root: 'Root server: knows only which servers handle each top-level domain (.com, .dev, .io).',
      tld: 'TLD server: knows which name servers each domain under it uses.',
      auth: 'Authoritative server: holds the actual A record (the IP address) for the domain.',
      server: 'The website’s server at the IP address DNS returned.',
    },
  },

  'https-mitm': {
    what: 'Everything you send crosses networks you do not control. Plain HTTP can be read and changed by anyone on the path. HTTPS wraps HTTP in TLS, which encrypts the traffic and uses certificates so the browser can tell the real server from an impostor.',
    how: [
      'On shared Wi-Fi, every packet passes through the router, and anyone on the network can capture copies.',
      'Over HTTP, the login form body (username and password) and the session cookie travel as readable text.',
      'Over HTTPS, the browser and server first run a TLS handshake. They exchange public key shares; each side combines its private value with the other’s public share to compute the same session key. An observer sees the public parts only.',
      'The server sends a certificate signed by a trusted certificate authority. The browser checks the name, the signature chain and the expiry date.',
      'From then on the HTTP request and response are encrypted (AES-GCM here) with the session key. The attacker captures only ciphertext.',
      'If an attacker intercepts the connection and presents their own certificate, the browser cannot verify it and stops before sending anything.',
    ],
    real: [
      'Let’s Encrypt issues free certificates; Caddy, Certbot and cloud load balancers renew them automatically.',
      'HSTS (Strict-Transport-Security header) makes browsers refuse plain HTTP for a domain.',
      'Inside companies, mTLS (mutual TLS) makes services prove their identity to each other too.',
    ],
    mistakes: [
      'Serving the login page over HTTPS but some API calls or assets over HTTP (mixed content).',
      'Turning off certificate verification in HTTP clients (verify=False, rejectUnauthorized: false) to "fix" errors.',
      'Assuming HTTPS hides everything: the domain name (SNI), IPs and traffic sizes are still visible.',
    ],
    terms: {
      TLS: 'Transport Layer Security, the protocol inside HTTPS. SSL is its obsolete predecessor.',
      Certificate: 'A signed document binding a domain name to a public key.',
      CA: 'Certificate authority: an organisation browsers trust to sign certificates.',
      ECDHE: 'The key-exchange method that lets both sides agree on a secret without sending it.',
      'Man-in-the-middle': 'An attacker who sits between client and server, reading or changing traffic.',
    },
    parts: {
      wifi: 'The café router. Every packet passes through it, so whoever controls or sniffs it sees all traffic.',
      attacker: 'Captures packets on the same network and tries to impersonate the server.',
    },
  },

  'rest-crud': {
    what: 'REST is a style for HTTP APIs. Every thing the API manages is a resource with a URL (/users, /users/2). HTTP methods say what to do with it, status codes say how it went, and JSON carries the data. Most backend work starts here: receive a request, validate it, run SQL, return a response.',
    how: [
      'The client sends a method + URL, headers and optionally a JSON body, for example POST /users with {name, email}.',
      'The router matches the method and path to a handler. Unknown paths return 404; a known path with the wrong method returns 405.',
      'The handler validates the body against the schema (here the OpenAPI spec). Invalid input returns 400 with error details and never reaches the database.',
      'Valid input is written with a parameterized SQL statement. The database enforces rules too: the UNIQUE email constraint rejects duplicates, which the API turns into 409 Conflict.',
      'The handler returns a status code and body: 200 with data, 201 Created with the new resource and its Location, 204 No Content after a delete.',
    ],
    real: [
      'Frameworks: Express/Fastify/NestJS (Node), Django REST/FastAPI (Python), Spring Boot (Java), Gin/Echo (Go), Rails.',
      'OpenAPI (Swagger) files generate docs, client SDKs and request validation.',
      'Tools: Postman, Insomnia, curl, HTTPie.',
    ],
    mistakes: [
      'Returning 200 with {"error": …} in the body: clients and monitoring can no longer trust the status code.',
      'Validating only in the frontend. The API must validate every request; anyone can call it directly.',
      'Using verbs in URLs (/getUser, /deleteUser) instead of methods on resources.',
      'Leaking internal errors and stack traces in 500 responses.',
    ],
    terms: {
      Resource: 'A thing the API exposes, identified by a URL.',
      Idempotent: 'Repeating the request has the same effect as doing it once (GET, PUT, DELETE).',
      '201 Created': 'Success that created a resource; often includes a Location header.',
      '409 Conflict': 'The request conflicts with the current state (duplicate email).',
      OpenAPI: 'A machine-readable description of an HTTP API.',
    },
  },

  'graphql-vs-rest': {
    what: 'With REST the server decides the shape of each response, so a screen often needs several requests and receives fields it never uses. With GraphQL the client sends one query describing exactly the fields it needs, and the server assembles them.',
    how: [
      'REST: the app calls /users/1, then /users/1/posts, then /users/1/followers, one after another. Each call is a full round trip on a slow mobile network.',
      'Each REST response returns everything the endpoint knows: the user’s email and settings, full post bodies, 40 follower objects, even though the screen shows only a name, an avatar, 3 titles and a count.',
      'GraphQL: the app sends one POST /graphql with a query listing the fields it wants.',
      'The server parses and validates the query against its schema (types, fields, arguments).',
      'Each field has a resolver function. Independent resolvers run in parallel and fetch only what is needed.',
      'The response has exactly the shape of the query, in one round trip.',
    ],
    real: [
      'GitHub, Shopify and Netflix expose GraphQL APIs. Servers: Apollo Server, GraphQL Yoga, Hasura, Hot Chocolate. Clients: Apollo Client, Relay, urql.',
      'REST remains the default for public, cache-friendly APIs. "Backend for frontend" (BFF) endpoints are another way to tailor responses per screen.',
    ],
    mistakes: [
      'Resolvers that query the database once per item, recreating the N+1 problem. Use DataLoader-style batching.',
      'Allowing unlimited query depth or size, which lets one client run very expensive queries. Add depth/complexity limits.',
      'Expecting HTTP caching to work as with REST: GraphQL usually uses POST to one URL, so caching moves to the client or to persisted queries.',
    ],
    terms: {
      'Over-fetching': 'Downloading fields you do not use.',
      'Under-fetching': 'Needing extra requests because one response is not enough.',
      Schema: 'The typed description of everything a GraphQL API can return.',
      Resolver: 'The function that produces the value of one field.',
    },
  },

  grpc: {
    what: 'gRPC is a way for services to call each other’s functions over the network. You define the functions and messages in a .proto file, generate client and server code from it, and messages travel as compact binary Protocol Buffers over HTTP/2.',
    how: [
      'Both teams share the .proto contract: service Inventory with rpc Reserve(ReserveRequest) returns (ReserveReply).',
      'The client calls a generated method like a local function. The stub serializes the request with Protobuf.',
      'Protobuf writes each field as a small tag (field number and type) followed by the value. Field names never travel, so the message is several times smaller than JSON.',
      'The bytes go over an HTTP/2 stream. Many calls share one connection at the same time.',
      'The server decodes the bytes straight into a typed object, runs the handler and replies the same way, with a grpc-status code.',
      'Streaming RPCs keep the stream open so the server (or both sides) can send many messages over time.',
    ],
    real: [
      'Common between microservices at Google, Netflix, Uber; Kubernetes and etcd use it internally.',
      'gRPC-Web or a gateway (Envoy, grpc-gateway) is needed to call gRPC from browsers.',
      'Alternatives with similar goals: Thrift, Cap’n Proto, Connect.',
    ],
    mistakes: [
      'Changing or reusing field numbers in the .proto. That breaks old clients; add new fields with new numbers instead.',
      'Choosing gRPC for a public browser API, where plain JSON over HTTP is simpler for consumers.',
      'Forgetting deadlines (timeouts) on calls, so one slow service blocks its callers.',
    ],
    terms: {
      Protobuf: 'Protocol Buffers, Google’s binary serialization format.',
      Stub: 'Generated client code that turns a method call into a network request.',
      'HTTP/2 stream': 'One request/response exchange inside a shared HTTP/2 connection.',
      Varint: 'A variable-length integer encoding: small numbers use fewer bytes.',
    },
    parts: { orders: 'The gRPC client: calls Inventory through generated stub code.', inv: 'The gRPC server: implements the Inventory service from the .proto.' },
  },

  pagination: {
    what: 'APIs return large lists one page at a time. Offset pagination asks for "rows 4,491 to 4,500"; cursor (keyset) pagination asks for "the 10 rows after id 510". They behave very differently on deep pages and when data changes between requests.',
    how: [
      'Offset: SELECT … ORDER BY id DESC LIMIT 10 OFFSET 20. The database reads the first 30 rows in order and throws away 20.',
      'On page 450 it must walk past 4,490 rows. Real SQLite timings in the lab show the deep page getting slower.',
      'If a new post is inserted at the top while you are reading, every row shifts down by one, so the next offset page repeats an item you already saw.',
      'Cursor: the response includes next_cursor = the last id on the page. The next request asks WHERE id < :cursor ORDER BY id DESC LIMIT 10.',
      'The primary key index jumps straight to that id, so every page costs the same, and inserts at the top do not shift anything.',
    ],
    real: [
      'Cursor style: Stripe (starting_after), Slack and GitHub GraphQL (after/endCursor), Twitter/X timelines.',
      'Offset style: admin tables and search results where users jump to "page 7".',
      'Use an opaque, base64-encoded cursor so clients do not depend on its contents.',
    ],
    mistakes: [
      'Ordering by a non-unique column (created_at) without a tiebreaker, so rows with equal values are skipped or repeated. Order by (created_at, id).',
      'Allowing unlimited page sizes (limit=100000).',
      'Running COUNT(*) on every page request to show a total; it scans the table.',
    ],
    terms: {
      OFFSET: 'Number of rows to skip before returning results.',
      'Keyset / cursor pagination': 'Continuing after the last seen key instead of counting rows.',
      Cursor: 'A token that marks where the next page starts.',
    },
  },

  idempotency: {
    what: 'Networks fail in the middle: a request can succeed on the server while the response is lost. The client cannot tell, so it retries. For a payment that would charge twice. An idempotency key lets the server recognise a retry and return the original result instead of doing the work again.',
    how: [
      'The client generates a unique key (a UUID) for this one payment attempt and sends it in the Idempotency-Key header.',
      'The server atomically claims the key in Redis with SET … NX. If two retries arrive together, only one wins.',
      'It performs the charge, saves the payment row, and stores the response under the key (here for 24 hours).',
      'The response is lost on the way back. The client times out and sends the exact same request with the same key.',
      'The server finds the key, skips the charge, and replays the stored response. The customer is charged once.',
      'Without a key the server has no way to tell a retry from a new payment, so it charges again.',
    ],
    real: [
      'Stripe, Adyen, PayPal and Square APIs all accept idempotency keys.',
      'Message consumers use the same idea with message ids to make at-least-once delivery safe.',
      'Databases can enforce it with a UNIQUE constraint on (client_id, idempotency_key).',
    ],
    mistakes: [
      'Generating a new key on each retry. The key must identify the operation, not the HTTP attempt.',
      'Storing the key only after the work is done, which leaves a window where two concurrent retries both run.',
      'Retrying non-idempotent requests automatically in client libraries or proxies without a key.',
    ],
    terms: {
      'Idempotent operation': 'Doing it twice has the same effect as doing it once.',
      'SET NX': 'Redis: set the key only if it does not exist yet. Atomic.',
      'At-least-once': 'A delivery guarantee where duplicates are possible but loss is not.',
    },
  },

  webhooks: {
    what: 'A webhook is the reverse of an API call: when something happens in another system (a payment succeeds), that system sends an HTTP POST to a URL you registered. Your server must check that the request is genuine, handle duplicates, and stay reachable or let the sender retry.',
    how: [
      'The provider builds an event (id, type, data) and signs timestamp + body with HMAC-SHA256 using a secret only you and it know.',
      'It POSTs the event to your endpoint with the signature in a header.',
      'Your endpoint recomputes the HMAC with its copy of the secret. If it does not match, the request was forged or altered: reject it.',
      'Delivery is at-least-once, so you check whether this event id was already processed. If yes, answer 200 and do nothing.',
      'Otherwise record the event id and apply the change (mark the order paid), then answer 2xx quickly.',
      'If your endpoint is down or returns an error, the provider retries later with exponential backoff, for hours or days.',
    ],
    real: [
      'Stripe, Razorpay, GitHub, Shopify, Twilio and Slack all send signed webhooks.',
      'Tools: ngrok or the provider’s CLI forward webhooks to localhost during development.',
      'Many teams put incoming webhooks on a queue first and process them asynchronously.',
    ],
    mistakes: [
      'Skipping signature verification, so anyone who finds the URL can mark orders as paid.',
      'Doing slow work before responding, which causes timeouts and duplicate deliveries.',
      'Assuming events arrive in order or exactly once.',
      'Comparing signatures with a normal string compare instead of a constant-time compare.',
    ],
    terms: {
      HMAC: 'A hash of a message combined with a secret key; proves the sender knew the secret.',
      'Signing secret': 'The shared secret used to compute and check webhook signatures.',
      'Exponential backoff': 'Waiting longer after each failed attempt (1 min, 5 min, 30 min…).',
    },
    parts: { hook: 'Your server’s public endpoint that receives events from the provider.' },
  },
};
