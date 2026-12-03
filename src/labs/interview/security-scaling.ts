import type { InterviewQA } from '../../engine/types';
import { qa } from './internet-apis';

export const securityScalingQA: Record<string, InterviewQA[]> = {
  'sql-injection': [
    qa(
      'What is SQL injection and how do you prevent it?',
      'Building SQL by concatenating user input lets an attacker change the query, for example \' OR 1=1 -- to bypass a login or UNION SELECT to read other tables. Prevent it with parameterized queries (prepared statements) everywhere, so input is always data and never code. Add least-privilege database users, validation of input formats, and an ORM or query builder that parameterizes by default.',
      ['Parameterized queries', 'Least-privilege DB user', 'Never concatenate input'],
    ),
    qa(
      'Is escaping input enough?',
      'No. Escaping rules differ by database, encoding and context, and one missed place is enough. Parameters separate code and data at the protocol level. For parts that cannot be parameters, such as a column name in ORDER BY, use an allowlist.',
      ['Allowlist identifiers'],
    ),
    qa(
      'How do you limit the damage if an injection happens anyway?',
      'The app user should only have the permissions it needs (no DROP, no access to other schemas), sensitive columns should be encrypted, and you need logging and alerts on unusual queries. A WAF can block obvious payloads but is not a fix.',
      ['Defense in depth'],
      'deep',
    ),
    qa(
      'Can NoSQL databases have injection?',
      'Yes. For example a MongoDB query built from JSON input can receive {"$ne": null} instead of a string and match everything. Validate types and use the driver\'s safe APIs.',
    ),
  ],
  'xss-csp': [
    qa(
      'What is XSS and how do you prevent it?',
      'Cross-site scripting is when an attacker\'s script runs in another user\'s browser on your site, for example from a comment containing <script>. It can steal data or act as the user. Prevent it by escaping output for its context (HTML, attribute, URL, JS), which modern frameworks do by default, sanitizing any HTML you must allow, and adding a Content Security Policy that blocks inline and unknown scripts. HttpOnly cookies limit what a script can steal.',
      ['Context-aware output escaping', 'Sanitize allowed HTML', 'CSP', 'HttpOnly cookies'],
    ),
    qa(
      'Stored vs reflected vs DOM XSS?',
      'Stored: the payload is saved (a comment) and served to every viewer. Reflected: the payload is in the request (a search query) and echoed back in the response. DOM-based: client-side JavaScript writes untrusted data into the page (innerHTML) without the server involved.',
    ),
    qa(
      'What does a strict Content Security Policy look like?',
      'script-src with a per-response nonce or hashes and \'strict-dynamic\', no \'unsafe-inline\', object-src \'none\', base-uri \'none\', and report-uri or report-to to collect violations. Roll it out in report-only mode first.',
      ['Nonce-based script-src', 'Report-only first'],
      'deep',
    ),
    qa(
      'Why is input validation not enough against XSS?',
      'The same input can be safe in one context and dangerous in another, and valid data such as a name with an apostrophe or angle brackets must still display correctly. Encoding at output time for the exact context is the reliable defense.',
    ),
  ],
  cors: [
    qa(
      'What is CORS and what problem does it solve?',
      'Browsers block scripts on one origin from reading responses from another origin (the same-origin policy). CORS lets a server opt in with headers such as Access-Control-Allow-Origin. For non-simple requests (custom headers, JSON, PUT/DELETE) the browser first sends an OPTIONS preflight. CORS protects users in browsers; it does not protect your API from curl or servers.',
      ['Same-origin policy', 'Preflight OPTIONS', 'Not an API auth mechanism'],
    ),
    qa(
      'Why is Access-Control-Allow-Origin: * with credentials a problem?',
      'Browsers do not allow it: with cookies the server must name the exact origin. Reflecting any Origin header back with credentials allowed is a real vulnerability, because any website could then read authenticated responses. Use an explicit allowlist.',
      ['Allowlist origins with credentials'],
    ),
    qa(
      'How do you cut the cost of preflight requests?',
      'Set Access-Control-Max-Age so browsers cache the preflight, avoid unnecessary custom headers, or serve the API from the same origin through a reverse proxy or CDN path (/api) so CORS is not needed.',
      ['Max-Age', 'Same-origin via proxy'],
    ),
    qa(
      'CORS vs CSRF: how are they related?',
      'CORS controls whether a script can read a cross-origin response. CSRF is about a cross-site request being sent with the user\'s cookies and changing state, even if the attacker cannot read the response. CORS does not stop CSRF on simple form posts; SameSite cookies and CSRF tokens do.',
      ['CORS: reading', 'CSRF: sending'],
      'deep',
    ),
  ],
  csrf: [
    qa(
      'What is CSRF and how do you prevent it?',
      'Cross-site request forgery: a malicious page makes the user\'s browser send a request to your site, and the browser attaches the user\'s cookies, so the request looks legitimate (for example a hidden form that transfers money). Prevent it with SameSite=Lax or Strict cookies, CSRF tokens (a random value in the form or header that the attacker cannot read), checking Origin or Referer on state-changing requests, and never changing state on GET.',
      ['SameSite cookies', 'Synchronizer or double-submit token', 'Origin check', 'No state change on GET'],
    ),
    qa(
      'Do APIs using bearer tokens need CSRF protection?',
      'If the token is sent in an Authorization header set by JavaScript, the browser does not attach it automatically, so classic CSRF does not apply. If the token is in a cookie, it does apply.',
    ),
    qa(
      'How does the double-submit cookie pattern work?',
      'The server sets a random token in a cookie, and the client sends the same value in a header; the server checks they match. An attacker on another site cannot read the cookie, so they cannot send the matching header. Sign the token or bind it to the session to stop cookie injection from subdomains.',
      ['Cookie value = header value'],
      'deep',
    ),
    qa(
      'Why is SameSite=Lax the browser default and is it enough?',
      'Lax sends cookies on top-level GET navigations but not on cross-site POSTs or subresource requests, which blocks most CSRF. It is not enough if you change state on GET, or for older browsers, so keep tokens for sensitive actions.',
    ),
  ],
  'rate-limiting': [
    qa(
      'Design a rate limiter for an API.',
      'Decide the key (API key, user, IP) and limits (100 requests per minute, plus burst). Pick an algorithm: token bucket allows bursts up to the bucket size and refills at a steady rate; sliding window gives smoother limits than a fixed window. Store counters in Redis with atomic operations (INCR + EXPIRE, or a Lua script) so all API servers share them, and run the check in the gateway or middleware. Return 429 with Retry-After and rate-limit headers.',
      ['Key + limit + algorithm', 'Redis atomic counters / Lua', '429 + Retry-After'],
    ),
    qa(
      'Compare token bucket, leaky bucket, fixed window and sliding window.',
      'Fixed window counts per minute; simple but allows double the limit across a window boundary. Sliding window log stores timestamps and is exact but memory-heavy; sliding window counter blends the current and previous windows and is a good approximation. Token bucket allows controlled bursts. Leaky bucket processes at a constant rate, smoothing traffic into a queue.',
      ['Fixed: boundary burst', 'Sliding: smooth', 'Token bucket: bursts', 'Leaky: constant outflow'],
    ),
    qa(
      'How do you rate limit across multiple regions?',
      'A single global counter adds cross-region latency on every request. Usually limits are enforced per region with a share of the global quota, or locally with periodic sync, accepting a small overshoot. Strict global limits (billing) can use a central service with local caching of allowances.',
      ['Per-region quotas, accept small error'],
      'deep',
    ),
    qa(
      'What if Redis is down: fail open or fail closed?',
      'For abuse protection most APIs fail open (allow traffic, maybe with a local in-memory limiter) so an outage of the limiter does not take down the product. For hard quotas tied to cost or security, fail closed. Decide explicitly and alert.',
      ['Fail open + local fallback, usually'],
      'deep',
    ),
  ],
  'load-balancing': [
    qa(
      'L4 vs L7 load balancing?',
      'An L4 balancer (NLB) routes TCP or UDP connections by IP and port; it is very fast and keeps client IPs, but cannot see HTTP. An L7 balancer (ALB, Nginx, Envoy) understands HTTP: it routes by path or host, terminates TLS, adds headers, retries and does per-request balancing. Use L7 for web APIs, L4 for raw TCP, extreme throughput or static IPs.',
      ['L4: connections, fast', 'L7: HTTP-aware routing'],
    ),
    qa(
      'Which balancing algorithms exist and when do you use them?',
      'Round robin spreads evenly when requests cost the same. Least connections or least outstanding requests handles uneven request cost. Weighted versions handle different server sizes. Consistent hashing on a key sends the same user or key to the same server, useful for caches. "Power of two choices" picks the less loaded of two random servers and works well at scale.',
      ['Round robin, least connections, weighted, hash, power of two'],
    ),
    qa(
      'How do health checks work and why do they matter?',
      'The balancer probes each target (for example GET /health) and removes targets that fail several times in a row, adding them back when they pass. A shallow check (process up) avoids removing all servers when a shared dependency fails; a deep check (DB reachable) can cause cascading removal. Combine with connection draining during deploys.',
      ['Shallow vs deep checks', 'Connection draining'],
    ),
    qa(
      'Is the load balancer a single point of failure?',
      'Managed balancers run across several Availability Zones and scale automatically. Self-managed ones run in pairs with a floating IP or behind DNS with health checks. At global scale, DNS or anycast spreads users across regional balancers.',
      ['Multi-AZ, redundant pairs, DNS/anycast above'],
      'deep',
    ),
  ],
  'circuit-breaker': [
    qa(
      'What is a circuit breaker and why use one?',
      'It wraps calls to a dependency and tracks failures. When failures pass a threshold it opens: calls fail fast without waiting, giving the dependency time to recover and keeping your threads free. After a timeout it goes half-open and lets a few test calls through; if they succeed it closes again. Combine it with a fallback (cached data, a default, a degraded feature).',
      ['Closed → open → half-open', 'Fail fast + fallback'],
    ),
    qa(
      'What is a cascading failure and how do you stop it?',
      'One slow dependency makes callers wait, their threads and connections fill up, and they become slow for their callers, until the whole system stalls. Stop it with timeouts on every call, circuit breakers, bulkheads (separate pools per dependency), load shedding and graceful degradation.',
      ['Timeouts everywhere', 'Bulkheads', 'Degrade instead of fail'],
    ),
    qa(
      'What does graceful degradation look like in a real product?',
      'The product keeps its core working when a non-critical part fails: show the page without recommendations, use cached prices, queue the email for later, hide the reviews widget. Decide in advance which features are critical.',
      ['Rank features by criticality'],
    ),
    qa(
      'How do you choose timeout values?',
      'From the dependency\'s measured latency (for example a bit above its p99), and within an overall deadline for the user request that is passed down so later calls do not wait longer than the user will. Retries must fit inside the same budget.',
      ['Timeout ≈ p99 + margin', 'Deadline propagation'],
      'deep',
    ),
  ],
  'retries-backoff': [
    qa(
      'How should a client retry failed requests?',
      'Retry only transient errors (timeouts, 503, 429) and only idempotent operations or ones protected by an idempotency key. Use exponential backoff (100 ms, 200, 400…) with jitter so clients do not retry in sync, cap the number of attempts and the total time, and respect Retry-After.',
      ['Transient + idempotent only', 'Exponential backoff + jitter', 'Cap attempts'],
    ),
    qa(
      'Why add jitter?',
      'After an outage, all clients that failed at the same moment retry at the same moments (thundering herd), hitting the recovering service in waves. Random jitter spreads the retries out. "Full jitter" picks a random delay between 0 and the backoff value.',
    ),
    qa(
      'What is a retry storm and how do you prevent it?',
      'Every layer retries: if each of 3 layers retries 3 times, one user request can become 27 calls to the bottom service when it is already overloaded. Retry at one layer only, use retry budgets (retries at most 10% of traffic), and circuit breakers.',
      ['Retry at one layer', 'Retry budget'],
      'deep',
    ),
    qa(
      'What about retries for async jobs?',
      'Queues retry automatically: the message becomes visible again after the visibility timeout. Set a max receive count and move poison messages to a dead-letter queue to inspect, and make consumers idempotent.',
      ['Visibility timeout, max receives, DLQ'],
    ),
  ],
  backpressure: [
    qa(
      'What is backpressure?',
      'A way for a slow consumer to tell producers to slow down instead of being overwhelmed: bounded queues that block or reject when full, TCP flow control, reactive streams demand signals, or HTTP 429/503 to clients. Without it, queues grow without bound, memory fills and latency explodes.',
      ['Bounded queues', 'Signal upstream: block, reject, 429'],
    ),
    qa(
      'Load shedding vs load shifting?',
      'Load shedding drops some work when overloaded, preferably low-priority requests, so the rest still succeed (serve 80% well rather than 100% badly). Load shifting moves work to later through a queue, so spikes are absorbed and processed at a steady rate.',
      ['Shed low priority first', 'Queue to shift'],
    ),
    qa(
      'Why is an unbounded queue dangerous?',
      'It hides overload until memory runs out, and by the time items are processed they may be useless (the user already left). A bounded queue with a timeout per item fails fast and keeps latency predictable.',
    ),
    qa(
      'How do you decide what to shed?',
      'Classify requests by priority (checkout over recommendations, user traffic over batch jobs, retries lower than first attempts) and shed based on CPU or concurrency limits, as close to the edge as possible so rejected requests cost little.',
      ['Priority classes', 'Shed at the edge'],
      'deep',
    ),
  ],
};
