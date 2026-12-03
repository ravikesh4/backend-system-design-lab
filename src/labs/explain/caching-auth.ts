import type { Explain } from '../../engine/types';

export const cachingAuthExplain: Record<string, Explain> = {
  'cache-aside': {
    what: 'A cache keeps a copy of frequently read data in memory (Redis) so the API does not query the database every time. With cache-aside (lazy loading), the application checks the cache first, falls back to the database on a miss, and stores the result with a TTL so it expires on its own.',
    how: [
      'GET /products/1 arrives. The API asks Redis for the key product:1.',
      'Miss: the key is not there (never cached, deleted, or expired). The API runs SELECT … WHERE id = 1 on the database (~40 ms).',
      'The API stores the row in Redis with SET product:1 <json> EX 30. The key now counts down from 30 s.',
      'The next GET finds the key: a hit. Redis answers in about 1 ms and the database is not touched.',
      'When the TTL reaches 0, Redis removes the key. The next GET misses and reloads fresh data.',
      'On a write (PUT/POST/DELETE) the database is updated first. Then the API either deletes the cached copies (invalidation) or writes the new value into Redis (write-through). Doing neither leaves stale data until the TTL ends.',
      'Lists are cached too (products:all), so any change to a product must also invalidate the list key.',
    ],
    real: [
      'Redis and Memcached are the usual server-side caches; Spring Cache, Django cache, NestJS CacheModule wrap the pattern.',
      'Typical uses: product pages, user profiles, feature flags, expensive aggregates, session data.',
      'Managed: AWS ElastiCache, Azure Cache for Redis, Upstash, Redis Cloud.',
    ],
    mistakes: [
      'Forgetting to invalidate after writes, or invalidating only the item and not lists that contain it.',
      'No TTL at all, so a missed invalidation means wrong data forever.',
      'Caching per-user or permission-dependent data under a shared key.',
      'Treating the cache as the source of truth. It can be flushed or evicted at any time.',
    ],
    terms: {
      'Cache hit / miss': 'The key was found / not found in the cache.',
      TTL: 'Time to live: seconds until the key expires.',
      'Cache-aside': 'The app reads the cache, falls back to the DB, and fills the cache itself.',
      'Write-through': 'Every write updates the cache at the same time as the DB.',
      Invalidation: 'Deleting cached copies that are no longer correct.',
      'Hit ratio': 'hits / (hits + misses).',
    },
    parts: {
      redis: 'Holds JSON copies of products and the product list, each with a TTL.',
      db: 'The real SQLite products table: the source of truth for all writes.',
    },
  },

  'cache-eviction': {
    what: 'Cache memory is limited. When it is full and a new key arrives, the cache must throw one out. The eviction policy decides which key, and the right choice depends on how your data is accessed.',
    how: [
      'The cache holds 4 keys. You GET keys one by one; misses are loaded from the database and added.',
      'When a 5th key arrives the cache is full and must evict one.',
      'LRU (least recently used) removes the key that was accessed longest ago.',
      'LFU (least frequently used) removes the key with the fewest hits, so a popular key survives a burst of one-off reads.',
      'FIFO removes the oldest inserted key, even if it is the most popular.',
      'The panel lists keys in eviction order, so you can predict the next victim.',
    ],
    real: [
      'Redis: maxmemory plus maxmemory-policy (allkeys-lru, allkeys-lfu, volatile-ttl, noeviction…).',
      'Memcached and most in-process caches (Caffeine, Guava, lru-cache) use LRU variants.',
      'CPU caches and browsers use eviction policies too.',
    ],
    mistakes: [
      'Running Redis with noeviction while using it as a cache, so writes fail when memory fills up.',
      'Mixing cache keys and important data (sessions, queues) in the same Redis with an allkeys policy, so important keys get evicted.',
    ],
    terms: {
      Eviction: 'Removing a key to free memory, even though it has not expired.',
      'maxmemory-policy': 'Redis setting that picks the eviction algorithm.',
      'Working set': 'The keys that are actively being used.',
    },
  },

  'cache-stampede': {
    what: 'A popular key expires and hundreds of requests miss at the same instant. Each one queries the database to rebuild the same value. This thundering herd can overload the database exactly when traffic is highest.',
    how: [
      'The hot key "trending" expires.',
      'Four requests arrive together and all get a cache miss.',
      'Without protection, all four run the same heavy query. They compete for the database, so each is slower, then all four write the same value back.',
      'With a mutex, each request first tries SET lock:trending 1 NX EX 5. Only one gets OK.',
      'The lock holder rebuilds the value and stores it; the others wait briefly, read the cache again and get a hit.',
      'The database ran the heavy query once instead of four times.',
    ],
    real: [
      'Other fixes: refresh hot keys before they expire, add random jitter to TTLs, serve stale data while one worker refreshes (stale-while-revalidate), request coalescing in proxies (Nginx proxy_cache_lock, Varnish).',
      'Libraries: singleflight (Go), dogpile.cache (Python).',
    ],
    mistakes: [
      'Giving thousands of keys the same TTL, so they all expire together.',
      'A lock without a timeout: if the holder crashes, everyone waits forever. Always use EX on the lock.',
    ],
    terms: {
      'Thundering herd': 'Many clients doing the same expensive thing at the same moment.',
      Mutex: 'A lock that only one holder can take at a time.',
      Jitter: 'Random variation added to timing to spread events out.',
    },
  },

  'http-caching': {
    what: 'Browsers and proxies keep their own cache of HTTP responses. Response headers tell them how long a copy stays fresh, when they must ask the server first, and when they must not store it at all.',
    how: [
      'The browser looks for a stored copy of the URL.',
      'Cache-Control: max-age=30: within 30 s of storing, the copy is fresh and used with no request at all.',
      'After that (or with no-cache) the copy must be revalidated. The browser sends If-None-Match with the stored ETag.',
      'If the ETag still matches, the server returns 304 Not Modified with no body, and the browser reuses its copy.',
      'If the resource changed, the server returns 200 with the new body and a new ETag.',
      'no-store means never keep the response: every view downloads it again.',
    ],
    real: [
      'DevTools Network panel shows "(disk cache)", "(memory cache)" and 304 responses.',
      'Build tools emit hashed filenames (app.3f9a.js) with Cache-Control: max-age=31536000, immutable; HTML stays no-cache.',
      'CDNs and reverse proxies read the same headers (plus s-maxage for shared caches).',
    ],
    mistakes: [
      'Long max-age on HTML or unversioned files, so users keep old code after a deploy.',
      'Thinking no-cache means "do not cache". It means "revalidate before use".',
      'Caching personal responses in shared caches; use Cache-Control: private for them.',
    ],
    terms: {
      'Cache-Control': 'The header that sets caching rules.',
      ETag: 'A version identifier for a response body.',
      '304 Not Modified': 'Revalidation succeeded; reuse your copy.',
      Revalidation: 'Asking the server whether a stored copy is still valid.',
    },
  },

  cdn: {
    what: 'A content delivery network runs cache servers (edges) in many cities. Users are routed to the nearest edge, which serves cached copies of your files, so data travels a short distance instead of crossing the world to your origin server.',
    how: [
      'A user in Mumbai requests /app.js. DNS or anycast routes them to the Mumbai edge, a few milliseconds away.',
      'Miss: the edge has no fresh copy, so it fetches the file from the origin in Virginia (a ~440 ms round trip), stores it with a TTL and returns it.',
      'The next Mumbai user gets a hit served locally in about 16 ms.',
      'Each edge has its own cache: the New York edge still misses the first time.',
      'After a deploy the edges keep serving the old version until the TTL ends or you purge them.',
    ],
    real: [
      'Cloudflare, Akamai, Fastly, Amazon CloudFront, Google Cloud CDN, Bunny.',
      'Besides speed, CDNs absorb traffic spikes and DDoS attacks, terminate TLS and can run code at the edge (Workers, Lambda@Edge).',
    ],
    mistakes: [
      'Deploying new files under the same URL and forgetting to purge; use content-hashed filenames.',
      'Caching responses that vary by cookie or user without the right Vary/Cache-Control headers.',
    ],
    terms: {
      Origin: 'Your own server that holds the real content.',
      'Edge / PoP': 'A CDN location close to users (point of presence).',
      Purge: 'Telling the CDN to drop cached copies.',
      Anycast: 'Many servers share one IP; the network routes you to the nearest.',
    },
    parts: { origin: 'The single source server in Virginia. Edges fetch from it on a miss.' },
  },

  'password-hashing': {
    what: 'A server must be able to check a password without storing it. It stores a hash: the output of a one-way function. Password hashes must also be salted and deliberately slow, so a stolen database cannot be cracked quickly.',
    how: [
      'Sign up: the server generates a random salt, hashes password + salt with a slow function (here PBKDF2 with 100,000 iterations; bcrypt, scrypt and Argon2 work the same way) and stores salt + hash.',
      'Log in: it reads the salt, hashes the attempt the same way and compares the results in constant time.',
      'Plaintext storage: a leak reveals every password instantly.',
      'Fast unsalted hash (SHA-256): the attacker hashes a dictionary once and looks up every user. Users with the same password have the same hash.',
      'Slow salted hash: every guess must be computed per user and costs real time. Weak passwords still fall, strong ones survive.',
    ],
    real: [
      'Recommended: Argon2id, then scrypt or bcrypt (cost 10-12+), or PBKDF2 with a high iteration count where required by policy.',
      'Libraries: bcrypt / argon2 (Node), passlib / argon2-cffi (Python), Spring Security’s PasswordEncoder.',
      'Add rate limiting, breached-password checks (Have I Been Pwned) and MFA.',
    ],
    mistakes: [
      'Using MD5 or SHA-1/SHA-256 alone for passwords.',
      'One global salt for all users instead of a random salt per user.',
      'Writing your own crypto, or logging passwords in request logs.',
    ],
    terms: {
      Hash: 'A fixed-size fingerprint of data; cannot be reversed.',
      Salt: 'Random data stored with each hash so identical passwords hash differently.',
      'Work factor': 'The tunable cost (iterations, memory) of a slow hash.',
      'Rainbow / lookup table': 'Precomputed hashes of common passwords.',
    },
  },

  'basic-auth': {
    what: 'HTTP Basic authentication sends "username:password", base64-encoded, in the Authorization header of every request. It is the simplest built-in scheme, and it is only safe over HTTPS.',
    how: [
      'A request without credentials gets 401 Unauthorized with WWW-Authenticate: Basic realm="admin". Browsers then show a login popup.',
      'The client joins username and password with a colon and base64-encodes the result.',
      'It sends Authorization: Basic <encoded> on every request.',
      'The server decodes it (no key needed), looks up the user and checks the password hash.',
      'There is no session, no expiry and no logout: the browser keeps sending the credentials.',
    ],
    real: [
      'Internal dashboards, staging sites, package registries, webhook endpoints, simple service-to-service calls.',
      'API keys and personal access tokens are often sent the same way (as the username or password).',
    ],
    mistakes: [
      'Using it over plain HTTP: base64 is an encoding, not encryption.',
      'Using it for public user logins, where you need logout, lockout and MFA.',
    ],
    terms: {
      Base64: 'A way to write bytes as text. Anyone can decode it.',
      Realm: 'A label for the protected area, shown in the login prompt.',
      'WWW-Authenticate': 'Response header telling the client which auth scheme to use.',
    },
  },

  'session-cookies': {
    what: 'With session authentication the server remembers who is logged in. After login it creates a session record, gives the browser a random session id in a cookie, and looks the session up on every request.',
    how: [
      'POST /login: the server checks the password against the users table.',
      'It creates a long random session id and stores the session (user id, name) in Redis with an idle TTL.',
      'The response sets the cookie: Set-Cookie: sid=…; HttpOnly; Secure; SameSite=Lax.',
      'The browser sends the cookie automatically with every request to the site. The server looks up sess:<id> in Redis.',
      'Each request refreshes the TTL (sliding expiration). An idle session expires on its own.',
      'Logout deletes the session; an admin can delete all of a user’s sessions to log them out everywhere instantly.',
    ],
    real: [
      'express-session + connect-redis, Django sessions, Rails cookie/redis stores, Spring Session.',
      'Most server-rendered web apps use cookie sessions; many SPAs on the same domain do too.',
    ],
    mistakes: [
      'Cookies without HttpOnly (readable by XSS) or Secure (sent over HTTP).',
      'Storing sessions in app-server memory, which breaks with multiple servers or restarts.',
      'Not rotating the session id after login (session fixation).',
    ],
    terms: {
      'Session id': 'A random, unguessable token that points to server-side session data.',
      HttpOnly: 'Cookie flag: JavaScript cannot read it.',
      Secure: 'Cookie flag: only sent over HTTPS.',
      SameSite: 'Cookie flag limiting cross-site sending (Lax, Strict, None).',
      'Sliding expiration': 'Each request extends the session’s lifetime.',
    },
  },

  jwt: {
    what: 'A JSON Web Token is a signed piece of JSON that says who the user is. The server that issues it signs it; any service with the key can verify it without a database lookup. That makes it stateless, and also hard to revoke early.',
    how: [
      'Login: the auth service checks the password and builds a payload {sub, name, role, iat, exp}.',
      'It base64url-encodes the header and payload and signs "header.payload" with HMAC-SHA256 (HS256) using its secret. The token is header.payload.signature.',
      'The client sends it as Authorization: Bearer <token>.',
      'The API recomputes the signature with the same secret. A match proves the token was issued by the auth service and not modified. Then it checks exp.',
      'If someone edits the payload (role: "admin"), the signature no longer matches and the API returns 401.',
      'After exp the token is rejected; the client uses a refresh token or logs in again.',
    ],
    real: [
      'Auth0, Okta, Cognito, Keycloak, Firebase and Supabase issue JWTs. OpenID Connect ID tokens are JWTs.',
      'RS256/ES256 use a private key to sign and a public key to verify, so services verify without holding the secret.',
      'Libraries: jsonwebtoken / jose (Node), PyJWT, jjwt, golang-jwt.',
    ],
    mistakes: [
      'Putting secrets or personal data in the payload; it is only encoded, not encrypted.',
      'Long-lived access tokens with no revocation plan.',
      'Accepting alg: none or not pinning the expected algorithm.',
      'Storing tokens in localStorage on a site vulnerable to XSS.',
    ],
    terms: {
      Claim: 'A field in the payload (sub = user id, exp = expiry, iat = issued at).',
      HS256: 'HMAC-SHA256 signature with a shared secret.',
      'Bearer token': 'Whoever holds it is treated as the user.',
      'Refresh token': 'Long-lived token used only to get new short-lived access tokens.',
      Stateless: 'The server keeps no session record; the token carries the data.',
    },
    parts: { auth: 'Issues and signs tokens after checking the password.', api: 'Verifies the signature and expiry on every request; no session lookup.' },
  },

  'oauth-oidc': {
    what: 'OAuth 2.0 lets a user give an app limited access to their account at another service (read your Google Photos) without telling the app their password. OpenID Connect adds a signed ID token on top, so "Log in with Google" also tells the app who the user is.',
    how: [
      'You click "Log in with Google". The app creates a random state and a PKCE code verifier, and redirects you to Google with its client id, the requested scopes and the hash of the verifier.',
      'You log in to Google (not to the app) and approve the scopes on the consent screen.',
      'Google redirects back to the app’s callback URL with a short-lived authorization code and the state.',
      'The app checks the state, then exchanges the code for tokens server-to-server, sending the code verifier and its client secret.',
      'Google checks that SHA256(verifier) equals the earlier challenge, then returns an access token, a refresh token and an ID token.',
      'The app verifies the ID token’s signature and claims to learn who you are, and uses the access token to call the Photos API.',
      'When the access token expires, the app uses the refresh token to get a new one.',
    ],
    real: [
      'Sign in with Google, GitHub, Apple, Microsoft. Identity providers: Auth0, Okta, Keycloak, Cognito, Entra ID.',
      'Libraries: Passport.js, NextAuth/Auth.js, Spring Security OAuth2, Authlib.',
      'SAML is the older XML-based enterprise single sign-on standard with the same redirect idea.',
    ],
    mistakes: [
      'Using the implicit flow or skipping PKCE in public clients (SPAs, mobile apps).',
      'Not validating state, which enables login CSRF.',
      'Accepting an access token as proof of identity instead of validating the ID token (audience, issuer, expiry).',
      'Asking for broader scopes than needed.',
    ],
    terms: {
      'Authorization server': 'The service that authenticates the user and issues tokens (Google here).',
      'Resource server': 'The API that accepts access tokens (Google Photos).',
      Scope: 'What the token allows (photos.readonly).',
      'Authorization code': 'One-time code exchanged for tokens.',
      PKCE: 'Proof Key for Code Exchange: binds the code to the app that started the flow.',
      'ID token': 'OIDC JWT describing the authenticated user.',
    },
    parts: {
      app: 'The OAuth client. Never sees your Google password; keeps tokens on its server.',
      google: 'Logs you in, shows consent, issues the code and the tokens.',
      photos: 'Accepts the access token and returns only what the scope allows.',
    },
  },

  rbac: {
    what: 'Authentication answers "who are you?"; authorization answers "may you do this?". Role-based access control gives each user roles, each role a set of permissions, and checks the required permission (and sometimes ownership) on every request.',
    how: [
      'The request arrives with a token. No or invalid token → 401 Unauthorized.',
      'The middleware identifies the user and their role (admin, editor, viewer).',
      'Each route requires a permission: posts:read, posts:create, posts:delete:own, users:read.',
      'If the role lacks it → 403 Forbidden.',
      'Some permissions depend on the data: an editor may delete only posts they own, so the handler compares the post’s owner with the user.',
      'Only then does the handler run the database query.',
    ],
    real: [
      'Libraries and services: CASL, Casbin, Oso, Spring Security, Django permissions, OPA (Open Policy Agent), AWS IAM.',
      'ABAC (attribute-based) and ReBAC (relationship-based, Google Zanzibar, OpenFGA) generalize RBAC.',
    ],
    mistakes: [
      'Checking permissions only in the UI.',
      'Forgetting the ownership check, letting any editor delete anyone’s post (broken object-level authorization, the most common API vulnerability).',
      'Checking role names in code (if role == "admin") instead of permissions.',
    ],
    terms: {
      '401 Unauthorized': 'Not authenticated: who are you?',
      '403 Forbidden': 'Authenticated but not allowed.',
      Permission: 'A specific allowed action.',
      Role: 'A named bundle of permissions.',
      'Least privilege': 'Grant only what is needed.',
    },
  },
};
