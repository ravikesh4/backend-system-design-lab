import type { Explain } from '../../engine/types';

export const securityScalingExplain: Record<string, Explain> = {
  'sql-injection': {
    what: 'SQL injection happens when user input is pasted into the text of a SQL query. Input containing quotes or SQL keywords changes the query itself, so an attacker can skip the password check, read other tables or destroy data. Parameterized queries keep input as data, never as code.',
    how: [
      'The login handler builds: SELECT … WHERE username = \'<input>\' AND password = \'<input>\'.',
      'With username admin\' -- the quote closes the string and -- turns the password check into a comment. The query matches the admin row.',
      'With \' OR \'1\'=\'1 the WHERE clause is always true and matches every row.',
      'With x\' UNION SELECT … the attacker appends a second query and reads passwords in the "username" column.',
      'With x\'; DROP TABLE users; -- a second statement runs and deletes the table (this lab really drops it; Reset restores it).',
      'Parameterized: the SQL text is fixed (WHERE username = ? AND password = ?) and the input is sent separately as values. Quotes are just characters in a username, so every payload simply fails to match.',
    ],
    real: [
      'Still in the OWASP Top 10 under "Injection". Classic breaches (TalkTalk, Heartland) started this way.',
      'Every driver supports parameters: pg ($1), mysql2 (?), JDBC PreparedStatement, Python DB-API (%s). ORMs use them unless you build raw SQL strings.',
      'Scanners: sqlmap, OWASP ZAP, Burp Suite.',
    ],
    mistakes: [
      'Escaping input by hand instead of using parameters.',
      'Building ORDER BY or table names from input; parameters cannot replace identifiers, so use an allowlist.',
      'Showing raw database errors to users, which helps attackers map the schema.',
      'Connecting as a database user that may DROP tables.',
    ],
    terms: {
      'Parameterized query': 'SQL with placeholders whose values are sent separately.',
      'Prepared statement': 'A query compiled once and executed with different parameters.',
      Payload: 'The malicious input.',
      'Least privilege': 'The app’s DB user gets only the rights it needs.',
    },
  },

  'xss-csp': {
    what: 'Cross-site scripting (XSS) is getting the browser to run an attacker’s JavaScript as if it came from your site. Stored XSS saves the script in your database and serves it to every visitor. Escaping output prevents it; a Content-Security-Policy limits the damage if something slips through.',
    how: [
      'The attacker posts a comment containing <script>…</script>. The server stores it as-is.',
      'A victim opens the page. The server inserts the comment into the HTML without escaping.',
      'The browser cannot tell the injected script from yours. It runs it with full access to the page and sends document.cookie to the attacker.',
      'With output escaping, < becomes &lt;, so the browser shows the characters instead of running a script.',
      'With CSP script-src \'self\', the browser refuses inline scripts and scripts from other domains even if the HTML contains one.',
    ],
    real: [
      'React, Vue, Angular, Jinja, Thymeleaf and Razor escape output by default; dangerouslySetInnerHTML / v-html / |safe turn it off.',
      'DOMPurify sanitizes HTML when you must allow some markup.',
      'CSP is set with the Content-Security-Policy header; report-uri/report-to collects violations.',
    ],
    mistakes: [
      'Rendering user content with innerHTML.',
      'Escaping for HTML but inserting the value into a script, URL or attribute context, which needs different encoding.',
      'A CSP containing \'unsafe-inline\', which disables the protection.',
    ],
    terms: {
      'Stored XSS': 'The script is saved on the server and served to others.',
      'Reflected XSS': 'The script comes from the request (e.g. a URL parameter) and is echoed back.',
      'Output encoding': 'Converting special characters so they display instead of execute.',
      CSP: 'Content-Security-Policy: rules for which scripts and resources the browser may load.',
    },
  },

  cors: {
    what: 'Browsers stop JavaScript on one origin (scheme + host + port) from reading responses from another origin. CORS is how a server opts in: it sends headers saying which origins may read its responses. The browser enforces it, not the server.',
    how: [
      'JS on https://app.shop.com calls https://api.shop.com. The browser adds an Origin header.',
      'Simple requests (GET, or POST with form content types) are sent directly.',
      'The server answers. If it includes Access-Control-Allow-Origin matching the page’s origin, the browser hands the response to the script. If not, the browser hides it, but the server already processed the request.',
      'Other requests (PUT, DELETE, JSON bodies, custom headers) first send an OPTIONS preflight asking "may I send PUT with content-type?".',
      'If the preflight answer allows it, the browser sends the real request and may cache the permission for Access-Control-Max-Age seconds. If not, the real request is never sent.',
    ],
    real: [
      'Middleware: cors (Express), django-cors-headers, Spring @CrossOrigin, API gateway CORS settings.',
      'Same-origin setups (serving the SPA and API from one domain, or proxying /api) avoid CORS entirely.',
    ],
    mistakes: [
      'Reflecting any Origin back with Access-Control-Allow-Credentials: true, which lets any site read authenticated responses.',
      'Thinking CORS protects the server. curl and other servers ignore it, and simple requests still execute.',
      'Fixing CORS errors in the frontend; the fix is always server headers or a proxy.',
    ],
    terms: {
      Origin: 'scheme + host + port, e.g. https://app.shop.com:443.',
      'Same-origin policy': 'The browser rule that isolates origins from each other.',
      Preflight: 'The OPTIONS request a browser sends before a non-simple request.',
      'Access-Control-Allow-Origin': 'Response header naming the origin allowed to read it.',
    },
  },

  csrf: {
    what: 'Cross-site request forgery tricks a logged-in user’s browser into sending a request to another site. The browser attaches that site’s cookies automatically, so the request looks like the user’s own. SameSite cookies and CSRF tokens stop it.',
    how: [
      'You log in to bank.com and get a session cookie.',
      'Later you open evil.example. Its page contains a hidden form targeting bank.com/transfer and submits it with JavaScript.',
      'Without protection, the browser attaches your bank cookie, and the bank executes the transfer.',
      'With SameSite=Lax, the browser does not send the cookie on cross-site POSTs, so the bank sees an anonymous request.',
      'With a CSRF token, the bank’s own forms contain a random token tied to your session. evil.example cannot read bank pages, so its forged request has no valid token and is rejected with 403.',
    ],
    real: [
      'Modern browsers default cookies to SameSite=Lax.',
      'Framework protection: Django and Rails CSRF middleware, Spring Security CSRF, csurf-style middleware, double-submit cookies.',
      'APIs that use Authorization headers instead of cookies are not exposed the same way.',
    ],
    mistakes: [
      'Changing state with GET requests (GET /transfer?to=…), which even an <img> tag can trigger.',
      'Setting SameSite=None on session cookies without a CSRF token.',
      'Confusing CORS with CSRF protection.',
    ],
    terms: {
      CSRF: 'Cross-site request forgery.',
      'SameSite cookie': 'Cookie flag that controls sending cookies on cross-site requests.',
      'CSRF token': 'A secret value in your own forms that other sites cannot read.',
    },
    parts: { evil: 'A page the attacker controls. It cannot read bank.com, but it can make your browser send requests there.' },
  },

  'rate-limiting': {
    what: 'Rate limiting caps how many requests a client may make in a time window. It protects login endpoints from brute force, APIs from scraping and overload, and keeps usage fair. Counters live in Redis so all API servers share the same limit.',
    how: [
      'Each request is identified by a key: client IP, API key or user id.',
      'Fixed window: INCR rl:<ip>:<window>; on the first hit set EXPIRE to the window length. More than the limit → 429.',
      'Sliding window log: store request timestamps (a sorted set), drop those older than the window, count the rest. Accurate, no boundary bursts.',
      'Token bucket: a bucket holds up to N tokens and refills at a steady rate. Each request takes a token; an empty bucket means 429. Short bursts are allowed, the average rate is enforced.',
      'Blocked responses are 429 Too Many Requests with Retry-After and X-RateLimit-* headers so clients know when to try again.',
    ],
    real: [
      'Nginx limit_req, Envoy, Kong, AWS API Gateway and Cloudflare offer rate limits.',
      'Libraries: express-rate-limit with a Redis store, rate-limiter-flexible, bucket4j, redis-cell.',
      'GitHub and Stripe APIs publish their limits in X-RateLimit headers.',
    ],
    mistakes: [
      'Counting in each server’s memory, so the real limit is N × servers.',
      'Rate limiting by IP only, which punishes users behind a shared NAT and misses attackers with many IPs.',
      'Non-atomic check-then-increment, which lets bursts slip through (use INCR or a Lua script).',
    ],
    terms: {
      '429 Too Many Requests': 'Status code for rate-limited requests.',
      'Retry-After': 'Header telling the client how many seconds to wait.',
      'Token bucket': 'Algorithm that refills tokens at a fixed rate.',
      Throttling: 'Slowing down or limiting the rate of requests.',
    },
  },

  'load-balancing': {
    what: 'One server can only handle so much. Horizontal scaling runs several identical servers behind a load balancer, which spreads requests across them and stops sending traffic to servers that fail.',
    how: [
      'Every request reaches the load balancer first.',
      'Round robin sends requests to servers in turn.',
      'Least connections sends each request to the server with the fewest requests in progress, which helps when one server is slower.',
      'IP hash maps each client IP to the same server (sticky sessions).',
      'When a server dies, the first request sent to it fails; the LB retries another server and removes the dead one (passive health check). Active health checks probe /health every few seconds.',
      'Adding a server (scale out) increases capacity once it passes its health check.',
    ],
    real: [
      'Nginx, HAProxy, Envoy, Traefik; cloud: AWS ALB/NLB, Google Cloud Load Balancing; Kubernetes Services and Ingress.',
      'Autoscaling groups add and remove servers based on CPU or request count.',
      'Vertical scaling (a bigger machine) is simpler but has a ceiling and a single point of failure.',
    ],
    mistakes: [
      'Keeping sessions or uploaded files on one server, so users break when they hit another. Keep servers stateless.',
      'Health checks that only test "process is up" and not its dependencies, or ones so strict that a slow DB takes every server out.',
    ],
    terms: {
      'Horizontal scaling': 'More machines.',
      'Vertical scaling': 'A bigger machine.',
      'Health check': 'A probe that decides whether a server gets traffic.',
      'Sticky session': 'Sending one client to the same server every time.',
    },
  },

  'circuit-breaker': {
    what: 'When a dependency is down, every call to it waits for a timeout, tying up threads and connections until your own service fails too. A circuit breaker counts failures and, past a threshold, stops calling the dependency for a while and returns a fallback immediately.',
    how: [
      'CLOSED: calls go through normally. Consecutive failures are counted.',
      'The payment provider goes down. Each checkout waits 3 s for a timeout.',
      'After 3 failures the breaker trips to OPEN.',
      'OPEN: calls are skipped instantly ("fail fast"). The service uses a fallback: accept the order and queue the payment for later (graceful degradation).',
      'After the cooldown the breaker goes HALF-OPEN and lets one trial request through.',
      'If the trial succeeds, the breaker closes and traffic resumes; if it fails, it opens again.',
    ],
    real: [
      'Libraries: resilience4j (Java), Polly (.NET), opossum (Node), gobreaker (Go), pybreaker.',
      'Service meshes (Istio, Linkerd) and Envoy do outlier detection at the network level.',
      'Netflix Hystrix popularized the pattern.',
    ],
    mistakes: [
      'No timeout on calls; a breaker cannot help if calls hang forever.',
      'A fallback that calls the same failing dependency.',
      'One breaker for all endpoints of a service when only one endpoint is failing.',
    ],
    terms: {
      'Fail fast': 'Return an error immediately instead of waiting.',
      'Half-open': 'Trial state that tests whether the dependency recovered.',
      'Graceful degradation': 'Keep working with reduced functionality.',
      'Cascading failure': 'One failing service causing its callers to fail too.',
    },
  },

  'retries-backoff': {
    what: 'Many failures are temporary (a restart, a brief overload), so retrying often works. But retrying immediately hits a struggling service at the worst moment, and many clients retrying together can keep it down. Exponential backoff with jitter spaces retries out.',
    how: [
      'The client calls the API; it fails with 503.',
      'No retry: the error goes straight to the user.',
      'Immediate retries: the next attempts land within milliseconds, while the service is still overloaded.',
      'Exponential backoff: wait about 100 ms, then 200, then 400… The service gets more time to recover each time.',
      'Jitter randomizes each wait, so 10 clients that failed at the same moment do not all retry at the same moment.',
      'After the maximum attempts, give up and return an error or queue the work.',
    ],
    real: [
      'AWS SDKs, Google client libraries and gRPC have built-in retry with backoff and jitter.',
      'Libraries: p-retry / axios-retry (Node), tenacity (Python), resilience4j Retry, Polly.',
      'AWS’s "Exponential Backoff and Jitter" article is the classic reference.',
    ],
    mistakes: [
      'Retrying non-idempotent operations (payments) without an idempotency key.',
      'Retrying permanent errors (400, 401, 404).',
      'Retries at every layer (client, gateway, service) multiplying into dozens of attempts per user request.',
    ],
    terms: {
      'Exponential backoff': 'Each wait is a multiple (usually 2×) of the previous one.',
      Jitter: 'Randomness added to waits.',
      'Retry storm': 'Synchronized retries that keep a service overloaded.',
      'Transient error': 'A failure that may succeed if tried again.',
    },
  },

  backpressure: {
    what: 'If work arrives faster than it can be processed, something has to give. An unbounded queue just grows until memory runs out and every job is late. Backpressure pushes the problem back to the producer, load shedding rejects excess work early, and load shifting moves non-urgent work to quieter times.',
    how: [
      'A spike sends 10 jobs at once; the worker processes one every 2 seconds (live in the lab).',
      'Unbounded queue: everything is accepted. The last job waits about 20 s, and in a long spike memory keeps growing.',
      'Bounded queue + 503: the queue takes up to its limit and rejects the rest immediately, so accepted jobs still finish on time (load shedding).',
      'Bounded queue + 429 Retry-After: the producer is told to slow down and retry later (backpressure).',
      'Load shifting: heavy, non-urgent jobs (reports, reindexing) are scheduled for off-peak hours.',
    ],
    real: [
      'TCP flow control, reactive streams (RxJava, Project Reactor), Node.js stream highWaterMark, Kafka consumer lag.',
      'Bounded thread pools and queues in web servers; Kubernetes priority classes; cron or scheduled jobs for batch work.',
    ],
    mistakes: [
      'Unbounded in-memory queues in services.',
      'Rejecting work without telling clients when to retry.',
      'Letting background batch jobs run during peak traffic.',
    ],
    terms: {
      Backpressure: 'Signaling upstream to slow down.',
      'Load shedding': 'Dropping or rejecting excess requests on purpose.',
      'Load shifting': 'Moving work from peak to off-peak periods.',
      'Bounded queue': 'A queue with a maximum size.',
    },
  },
};
