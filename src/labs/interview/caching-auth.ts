import type { InterviewQA } from '../../engine/types';
import { qa } from './internet-apis';

export const cachingAuthQA: Record<string, InterviewQA[]> = {
  'cache-aside': [
    qa(
      'Explain cache-aside and the alternatives.',
      'Cache-aside (lazy loading): the app reads the cache; on a miss it reads the database and stores the result with a TTL. Writes go to the database and then delete the cache key. Write-through writes to the cache and the database together, so reads are always warm but every write pays twice. Write-behind writes to the cache and flushes to the database later: fast, but data can be lost. Refresh-ahead reloads hot keys before they expire.',
      ['Cache-aside: read miss → DB → set with TTL; write → DB → delete key', 'Write-through, write-behind, refresh-ahead'],
    ),
    qa(
      'Why delete the cache key on update instead of updating it?',
      'Two concurrent writers can update the database in one order and the cache in the other, leaving the cache stale forever. Deleting is safer: the next read loads the current value. A small race remains (a reader loads an old value just before the delete lands), so keep TTLs as a safety net, or use versioned values.',
      ['Invalidate, do not update', 'TTL as a safety net'],
    ),
    qa(
      'How do you keep the cache consistent with the database?',
      'Accept bounded staleness with TTLs for most data. For data that must be fresh, invalidate on write, or drive invalidation from the database change stream (CDC with Debezium or DynamoDB Streams) so no code path forgets. Do not cache data that must be strongly consistent, such as balances used for decisions.',
      ['TTL + invalidate on write', 'CDC-driven invalidation'],
      'deep',
    ),
    qa(
      'How big should the cache be, and how do you measure it?',
      'Size it for the working set, the data that is read often, not the whole database; with a long-tail access pattern 10–20% of the data can serve most reads. Watch hit rate, evictions, memory and latency. A falling hit rate with rising evictions means the cache is too small or keys are too varied.',
      ['Working set, not whole DB', 'Hit rate and evictions'],
    ),
  ],
  'cache-eviction': [
    qa(
      'Compare LRU, LFU and FIFO eviction.',
      'LRU evicts the least recently used key, which works well when recent items are likely to be used again; a scan of many one-time keys can flush it. LFU evicts the least frequently used, which protects long-term popular items but adapts slowly when popularity changes. FIFO evicts the oldest inserted, simple but ignores usage. Redis offers approximate LRU and LFU (allkeys-lru, allkeys-lfu, volatile-ttl).',
      ['LRU: recency', 'LFU: frequency', 'Redis maxmemory-policy'],
    ),
    qa(
      'How would you implement an LRU cache?',
      'A hash map from key to node plus a doubly linked list ordered by use. A get moves the node to the head; a put adds at the head and, when full, removes the tail. Both are O(1).',
      ['HashMap + doubly linked list, O(1)'],
    ),
    qa(
      'What happens when Redis runs out of memory?',
      'It depends on maxmemory-policy: with noeviction, writes fail with an error; with an LRU or LFU policy, keys are evicted, which raises database load. Set a policy deliberately, alert on memory and evictions, and keep TTLs on cache keys.',
      ['Set maxmemory + policy explicitly'],
    ),
    qa(
      'How do you design a distributed cache like Memcached at scale?',
      'Spread keys across many nodes with consistent hashing done by the client or a proxy, so adding a node moves few keys. Replicate or accept loss (a cache can be rebuilt), protect the database from mass misses when a node dies (request coalescing, gradual warm-up), and handle hot keys with local in-process caches or key replicas.',
      ['Consistent hashing across nodes', 'Hot keys: local cache or replicas'],
      'deep',
    ),
  ],
  'cache-stampede': [
    qa(
      'What is a cache stampede and how do you prevent it?',
      'When a hot key expires, thousands of requests miss at once and all hit the database to rebuild the same value, which can take it down. Fixes: request coalescing or a lock so only one request rebuilds while others wait or get the stale value, early refresh before expiry (probabilistic early expiration), and jitter on TTLs so many keys do not expire together.',
      ['Single flight / lock on rebuild', 'Serve stale while revalidating', 'TTL jitter'],
    ),
    qa(
      'What happens after a full cache restart, and how do you handle it?',
      'Every request misses, so the database sees the full read load (a cold start). Warm the cache before taking traffic, bring nodes back gradually, rate limit rebuilds, and shed non-critical traffic until the hit rate recovers.',
      ['Warm-up, gradual traffic, load shedding'],
      'deep',
    ),
    qa(
      'What is cache penetration and how do you stop it?',
      'Requests for keys that do not exist always miss and hit the database (often from bots or bugs). Cache the "not found" result for a short time, or check a Bloom filter of existing keys before querying.',
      ['Negative caching', 'Bloom filter'],
    ),
    qa(
      'How do you handle one extremely hot key?',
      'Cache it in each app server\'s memory for a few seconds, replicate it under several keys (key#1..key#N) and read a random one, or put it behind the CDN. That spreads load away from the single cache node that owns the key.',
      ['Local cache, key replicas, CDN'],
      'deep',
    ),
  ],
  'http-caching': [
    qa(
      'Explain Cache-Control, ETag and 304 Not Modified.',
      'Cache-Control tells browsers and CDNs whether and how long they may cache a response (max-age, s-maxage for shared caches, no-store, private). When it expires, the client revalidates with If-None-Match (the ETag) or If-Modified-Since; if unchanged, the server returns 304 with no body, saving bandwidth. stale-while-revalidate lets caches serve a stale copy while they fetch a fresh one.',
      ['max-age / s-maxage / private / no-store', 'ETag + If-None-Match → 304', 'stale-while-revalidate'],
    ),
    qa(
      'How do you cache static assets for a year and still deploy updates?',
      'Put a content hash in the filename (app.3f9a.js) and serve it with Cache-Control: max-age=31536000, immutable. index.html has a short cache or no-cache, and references the new hashed names after each deploy, so old and new files never conflict.',
      ['Hashed filenames + immutable', 'Short cache for HTML'],
    ),
    qa(
      'Which responses must never be cached by a shared cache?',
      'Personalized or sensitive responses (account pages, tokens) should be private or no-store; otherwise a CDN may serve one user\'s data to another. Responses that vary by a header must declare Vary (for example Vary: Accept-Encoding), and cookies usually mean do not cache at the edge.',
      ['Cache-Control: private / no-store', 'Vary header'],
    ),
    qa(
      'What is the difference between no-cache and no-store?',
      'no-cache means you may store it but must revalidate with the server before each use. no-store means do not store it at all. no-cache with an ETag is good for HTML; no-store is for sensitive data.',
    ),
  ],
  cdn: [
    qa(
      'How does a CDN work and what does it improve?',
      'A CDN has edge servers in many cities. DNS or anycast sends users to a nearby edge; on a hit the edge answers directly, on a miss it fetches from the origin (often through a regional tier) and caches it. It lowers latency (fewer, shorter round trips), offloads the origin, absorbs traffic spikes and DDoS, and terminates TLS near users.',
      ['Edge hit vs miss → origin', 'Latency, offload, DDoS protection'],
    ),
    qa(
      'Push vs pull CDN?',
      'Pull: the edge fetches from the origin on the first request and caches it, which is simple and the common choice. Push: you upload content to the CDN ahead of time, which suits large files that you know will be popular, such as video releases (Netflix fills its appliances overnight).',
      ['Pull: lazy, simple', 'Push: pre-positioned, big predictable content'],
    ),
    qa(
      'How do you invalidate content on a CDN?',
      'Prefer versioned URLs so you never need to invalidate. When you must, send an invalidation for specific paths (CloudFront CreateInvalidation), which takes seconds to minutes to propagate, or use short TTLs with revalidation for content that changes often.',
      ['Versioned URLs > invalidation'],
    ),
    qa(
      'Can a CDN help with dynamic or API traffic?',
      'Yes: it terminates TLS close to the user and keeps warm connections to the origin, which cuts handshake time even without caching. It can cache public API responses for a few seconds (micro-caching), run code at the edge (auth checks, redirects, A/B routing) and block bad traffic with a WAF.',
      ['Connection reuse to origin', 'Micro-caching', 'Edge functions + WAF'],
      'deep',
    ),
  ],
  'password-hashing': [
    qa(
      'How should you store user passwords?',
      'Never in plaintext and never with a fast hash like SHA-256. Use a slow, salted password hash: Argon2id, bcrypt or scrypt, with a unique random salt per user (bcrypt includes it) and a cost factor tuned so one hash takes tens of milliseconds. The salt stops rainbow tables and identical passwords from looking the same; the cost makes brute force expensive.',
      ['Argon2id / bcrypt / scrypt', 'Per-user salt', 'Tunable work factor'],
    ),
    qa(
      'Why is SHA-256 a bad password hash?',
      'It is designed to be fast: GPUs compute billions per second, so a leaked database of SHA-256 hashes can be brute forced quickly. Password hashes are deliberately slow and memory-hard.',
    ),
    qa(
      'How do you upgrade old hashes to a stronger algorithm?',
      'Store the algorithm and parameters with each hash. On the next successful login, verify with the old algorithm and rehash with the new one. For accounts that never log in, wrap the old hash inside the new one (bcrypt(sha1(password))) and migrate.',
      ['Rehash on login', 'Store algorithm + params'],
      'deep',
    ),
    qa(
      'What else protects accounts besides hashing?',
      'Rate limiting and lockouts on login, checking passwords against breached-password lists, multi-factor authentication or passkeys, and alerts on unusual logins.',
      ['MFA / passkeys', 'Login rate limiting', 'Breached-password checks'],
    ),
  ],
  'basic-auth': [
    qa(
      'What is HTTP Basic auth and when is it acceptable?',
      'The client sends Authorization: Basic base64(user:password) on every request. Base64 is not encryption, so it must only be used over HTTPS. It is acceptable for simple internal tools or machine-to-machine calls with rotated credentials, but not for user logins in apps: no logout, the password travels on every request, and no MFA.',
      ['base64 ≠ encryption', 'HTTPS only', 'Prefer tokens for users'],
    ),
    qa(
      'API keys vs Basic auth vs OAuth for machine clients?',
      'API keys identify a client and are easy, but are long-lived bearer secrets. OAuth client credentials issue short-lived tokens with scopes, which is better for third parties. Mutual TLS or signed requests (AWS SigV4) prove possession of a key and avoid sending the secret at all.',
      ['Short-lived scoped tokens > long-lived keys', 'Request signing (SigV4)'],
      'deep',
    ),
    qa(
      'How do you store API keys on the server?',
      'Like passwords: store only a hash of the key (a fast hash is fine because keys are long and random), show the full key once at creation, keep a prefix for identification, and support rotation with two active keys.',
      ['Hash keys, show once, rotate'],
    ),
    qa(
      'Why must credentials never be put in URLs?',
      'URLs end up in server logs, proxy logs, browser history and Referer headers, so a secret in a query string leaks. Use headers.',
    ),
  ],
  'session-cookies': [
    qa(
      'Session cookies vs JWT: which would you choose?',
      'Server sessions store state server-side (often Redis) and give the browser an opaque id in an HttpOnly cookie. They are easy to revoke and keep tokens small, at the cost of a store lookup per request. JWTs are self-contained and verified without a lookup, which helps across services, but revocation is hard before expiry. For a web app, sessions are usually the safer default; for service-to-service or mobile APIs, short-lived JWTs with refresh tokens are common.',
      ['Sessions: revocable, need a store', 'JWT: stateless, hard to revoke → short expiry'],
    ),
    qa(
      'Which cookie flags matter for sessions?',
      'HttpOnly stops JavaScript from reading the cookie (limits XSS theft), Secure sends it only over HTTPS, SameSite=Lax or Strict blocks most cross-site sending (CSRF), and a sensible expiry plus rotation of the session id after login prevents session fixation.',
      ['HttpOnly, Secure, SameSite', 'Rotate id after login'],
    ),
    qa(
      'How do sessions work with many app servers?',
      'Keep app servers stateless and put sessions in a shared store such as Redis or DynamoDB with a TTL, so any server can handle any request. Sticky sessions on the load balancer are a weaker alternative because a server failure logs users out and load spreads unevenly.',
      ['Shared session store, not sticky sessions'],
    ),
    qa(
      'How do you log a user out of all devices?',
      'Delete all their sessions from the store (index session ids by user id). With JWTs you need a token version or revocation list checked on each request, or short access tokens and revoking the refresh tokens.',
      ['Index sessions by user', 'Token version for JWT'],
      'deep',
    ),
  ],
  jwt: [
    qa(
      'How does a JWT work and what does the signature guarantee?',
      'A JWT is header.payload.signature, base64url-encoded. The payload holds claims (sub, exp, scopes). The server signs it with a secret (HS256) or a private key (RS256/ES256); anyone with the key can verify it was issued by the server and not changed. It is not encrypted: anyone can read the payload, so never put secrets in it.',
      ['Signed, not encrypted', 'Verify signature, exp, iss, aud'],
    ),
    qa(
      'How do you revoke a JWT?',
      'You cannot change a token already issued. Keep access tokens short-lived (5–15 minutes) with refresh tokens stored server-side that you can revoke; for urgent cases keep a deny list of token ids until they expire, or a per-user token version checked on each request.',
      ['Short access token + revocable refresh token', 'Deny list by jti'],
    ),
    qa(
      'HS256 vs RS256?',
      'HS256 uses one shared secret for signing and verifying, so every verifier could also mint tokens. RS256 or ES256 sign with a private key and verify with a public key published at a JWKS endpoint, so many services can verify without being able to issue. Use asymmetric keys across services and rotate them with key ids (kid).',
      ['Asymmetric for many verifiers', 'JWKS + kid rotation'],
      'deep',
    ),
    qa(
      'Common JWT mistakes?',
      'Accepting alg: none or letting the token choose the algorithm, not checking exp, iss and aud, storing tokens in localStorage where XSS can read them, putting personal data in the payload, and very long expiry.',
      ['Pin the algorithm', 'Check exp/iss/aud'],
    ),
  ],
  'oauth-oidc': [
    qa(
      'Explain the OAuth 2.0 authorization code flow with PKCE.',
      'The app redirects the user to the authorization server with its client id, scopes, a state value and a PKCE code challenge. The user signs in and consents; the server redirects back with a short-lived code. The app exchanges the code plus the PKCE verifier for tokens on a back channel. PKCE proves the app that started the flow is the one finishing it, so a stolen code is useless. State protects against CSRF.',
      ['Redirect → login → code → exchange (with PKCE verifier) → tokens', 'state for CSRF'],
    ),
    qa(
      'OAuth vs OpenID Connect?',
      'OAuth 2.0 is about authorization: it gives an app an access token to call an API on the user\'s behalf. OpenID Connect adds authentication on top: an ID token (a JWT) that says who the user is, plus a userinfo endpoint. "Log in with Google" is OIDC.',
      ['OAuth: access to APIs', 'OIDC: identity (ID token)'],
    ),
    qa(
      'Access token vs refresh token vs ID token?',
      'The access token is sent to APIs and is short-lived. The refresh token gets new access tokens without asking the user again and must be stored securely and revocable. The ID token is for the client to learn who logged in and should not be sent to APIs as an access credential.',
    ),
    qa(
      'How would you design single sign-on for many internal apps?',
      'A central identity provider (Okta, Entra ID, Cognito, Keycloak) speaks OIDC or SAML to every app; apps trust its signed tokens and never see passwords. Centralize MFA, session policy and offboarding there.',
      ['Central IdP, apps trust tokens'],
      'deep',
    ),
  ],
  rbac: [
    qa(
      '401 vs 403?',
      '401 Unauthorized means the request is not authenticated: no or invalid credentials, so log in. 403 Forbidden means the server knows who you are, but you are not allowed to do this. Some APIs return 404 instead of 403 to avoid revealing that a resource exists.',
      ['401: who are you?', '403: you may not'],
    ),
    qa(
      'RBAC vs ABAC: when do you need more than roles?',
      'RBAC grants permissions to roles (admin, editor) and roles to users; simple and auditable. ABAC decides from attributes of the user, the resource and the context (department, owner, time, region), which is needed for rules like "managers can approve expenses of their own team under $5,000". Many systems use roles plus ownership checks, or a policy engine (OPA, Cedar).',
      ['RBAC: roles → permissions', 'ABAC / ReBAC: attributes, relationships'],
    ),
    qa(
      'Where should authorization be enforced?',
      'On the server, for every request, close to the data: at the API and in queries (WHERE tenant_id = :tenant). Hiding buttons in the UI is not security. In microservices, pass the verified identity and check permissions in each service or a shared policy service.',
      ['Server side, every request', 'Tenant filters in queries'],
    ),
    qa(
      'How did Google design authorization for Drive-scale sharing?',
      'Zanzibar stores relationships as tuples (doc:42#viewer@user:ana) and answers "can this user do this" by walking the relationship graph, with caching and consistency tokens so a removed permission is respected. Open-source versions include SpiceDB and OpenFGA.',
      ['Relationship-based access (ReBAC)', 'Zanzibar, SpiceDB, OpenFGA'],
      'deep',
    ),
  ],
};
