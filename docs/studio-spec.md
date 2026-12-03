# System Design Studio: spec and plan

## Request

In the cloud section, let the user combine several services into one system:

1. **Drag and drop** components onto a canvas and **connect** them.
2. **Examples of real systems**: social media (Instagram/Facebook feed), streaming (Netflix),
   banking (ledger and interest), high-traffic booking (IRCTC Tatkal), a shopping site flash sale,
   payment gateways (Stripe, Razorpay), and other sectors.
3. **Beginner guidance**: a guided setup with dropdown questions (what you are building, how many
   users, the traffic pattern, priorities, team experience, how to run the code) that builds a
   design and explains every choice. While editing, suggest what usually comes next and warn about
   mistakes. **Pro mode** shows the numbers.
4. **Test it**: set the number of users and traffic spikes, see load, latency, errors and monthly
   cost for every component, find bottlenecks, and **watch requests flow** step by step.
5. **Deployment**: how the design is put on AWS, including an easy S3 static-site deployment.

## Research used

| Fact                                                                                                                                      | Source                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IRCTC booked 30,155 tickets in one minute on 12 March 2025 at 10:01 (Tatkal opening)                                                      | [IRCTC](https://irctc.com/internet-ticketing.php)                                                                                                                                                                                                 |
| The upgraded Passenger Reservation System targets about 1.5 lakh bookings and 40 lakh enquiries per minute, up from ~32,000 bookings      | [ET Infra](https://infra.economictimes.indiatimes.com/news/railways/indian-railways-to-boost-ticket-booking-capacity-nearly-5-fold-with-new-prs-upgrade/131718366), [The420](https://the420.in/irctc-new-website-launch-tatkal-booking-capacity/) |
| Netflix runs its control plane on AWS and streams video from its own Open Connect appliances placed inside ISPs and at exchange points    | [Netflix Open Connect](https://openconnect.netflix.com/), [Böttger et al., SIGCOMM CCR](https://arxiv.org/abs/1606.05519)                                                                                                                         |
| Instagram stores photos in object storage behind a CDN; feeds face the fan-out-on-write "celebrity" problem, usually solved with a hybrid | [Instagram engineering summary](https://github.com/alwintwk/big-tech-system-design/blob/main/companies/instagram.md), [fan-out discussion](https://techoral.com/systemdesign/twitter-feed-design.html)                                            |
| Payment APIs make retries safe with idempotency keys and keep money in a double-entry ledger                                              | [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests), [payment system design](https://singhajit.com/payment-system-design/)                                                                                              |
| UPI technical decline rate ~0.8% (Nov 2024); smart routing across gateways raises success rates                                           | [Razorpay blog](https://razorpay.com/blog/payment-success-rate-optimization-india/), [Razorpay routing](https://razorpay.com/blog/multi-gateway-routing-payment-orchestration-in-india-how-smart-routing-improves-success-rates/)                 |
| Uber indexes drivers in H3 hexagonal cells, so "nearby drivers" is a cell lookup                                                          | [Uber H3](https://www.uber.com/blog/h3/)                                                                                                                                                                                                          |
| Indian savings accounts earn interest on the daily closing balance (daily product basis) since 1 April 2010                               | [RBI circular, 2009](https://www.rbi.org.in/commonman/Upload/English/Notification/PDFs/BC128SBD24409.pdf)                                                                                                                                         |
| Admission control for sale spikes: a virtual waiting room in front of the site                                                            | [Virtual Waiting Room on AWS](https://aws.amazon.com/solutions/implementations/virtual-waiting-room-on-aws/)                                                                                                                                      |

## What was built

### Files (`src/studio/`)

| File           | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blocks.ts`    | 31 building blocks (time-series DB and vector index added later; users, DNS, CDN, WAF, waiting room, load balancer, API gateway, real-time gateway, app servers, workers, sign-in, cache, geo index, SQL, NoSQL, object storage, search, queue, pub/sub, stream, workflow, analytics, AI/ML, notifications, external API, CI/CD, monitoring). Each has AWS service options with capacity per unit, latency, unit and per-request prices, a plain-language guide and the blocks that usually come next. |
| `sim.ts`       | The traffic model and the advice rules.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `trace.ts`     | Turns a design into animations for the player: all traffic at peak, follow one request, deploy a new version.                                                                                                                                                                                                                                                                                                                                             |
| `templates.ts`, `templates2.ts` | 25 examples with story, key decisions, sources, traffic and request journeys.                                                                                                                                                                                                                                                                                                                                                                             |
| `wizard.ts`    | Guided setup: 6 dropdown questions → a sized design plus the reason for every choice.                                                                                                                                                                                                                                                                                                                                                                     |
| `deploy.ts`    | A deployment plan generated from the blocks in the design, with commands for S3 sites, ECS containers and Lambda.                                                                                                                                                                                                                                                                                                                                         |
| `Studio.tsx`   | The page: examples gallery, guided setup, editor, results, traffic, deployment plan, watch mode.                                                                                                                                                                                                                                                                                                                                                          |

### Examples

Static website on S3 + CloudFront (with CI deploy), web app (LB, containers, cache, Multi-AZ
database), Instagram/Facebook feed (hybrid fan-out), Netflix (control plane + Open Connect),
IRCTC Tatkal (waiting room, availability cache, seat holds), shopping flash sale, Stripe/Razorpay
payment gateway (idempotency, risk, smart routing, ledger, webhooks), core banking (ACID ledger,
fraud stream, end-of-day interest with worked numbers), ride-hailing (H3 geo index), WhatsApp-style
chat, URL shortener, and for classic interview questions: rate limiter, notification system, web
crawler, search autocomplete, YouTube, Dropbox, Google Docs, Yelp, metrics monitoring, ad click
aggregation, job scheduler, AI chat assistant, online judge, gaming leaderboard. Every example
handles its own traffic without failures and without overlapping blocks; raise the traffic to
find its limits. Examples with a question-bank entry link to the interview walkthrough.

### Traffic model (`sim.ts`)

An analytical capacity model, good for finding bottlenecks and comparing designs, not a benchmark:

1. Peak requests/s = daily users × requests per user ÷ 86,400 × busiest-hour factor × event factor.
2. Requests are pushed from Users along connections in topological order. Each connection has
   "calls per request". Caches and CDNs forward only misses. A waiting room forwards at most its
   admit rate; the rest wait in line. Queues accept everything and share messages between
   consumers; topics and streams give every consumer a copy.
3. Capacity = units × capacity per unit. Autoscaling picks units to stay near 70% busy, up to the
   max. Above capacity the excess fails, except behind a queue, where it becomes a backlog.
4. Latency per block grows once it is more than 60% busy. User latency is the traffic-weighted
   sum over calls the user waits for (asynchronous connections do not count; more than two calls
   per request are treated as parallel). Waiting-room time assumes a 10-minute rush.
5. Monthly cost uses the average load: fixed fees + units × unit price (× 2 with a Multi-AZ
   standby) + requests × per-million price.
6. Advice rules: overloaded blocks (with one-click fixes), queues falling behind, single points of
   failure, no Multi-AZ, users reaching servers or databases directly, missing CDN or cache, slow
   external or AI calls on the user path, per-request pricing that gets expensive at volume,
   loops, unconnected blocks, no monitoring.

### UI (`#/cloud/studio`)

- **Real-world examples**: cards with sector, level, users, peak requests/s and estimated cost.
  `#/cloud/studio/<example-id>` opens one directly.
- **Guided setup**: the questions as dropdowns with a live preview diagram, results and "why
  this design". The generated design is sized so it handles the traffic you described.
- **Editor**: drag blocks from the palette (or click), move blocks, drag a block's `+` handle to
  another block to connect, click a block or connection to edit it in the inspector (service,
  units, autoscaling, Multi-AZ, hit rate, calls per request, asynchronous), "usually comes next"
  buttons, Delete, undo (⌘Z / Ctrl+Z), save named designs in the browser.
- **Results** at the busiest moment: a verdict, requests/s, response time, failed requests, wait
  in line, monthly cost, the advice list with fixes, and (Pro) a table of every block.
- **Traffic**: daily users with presets from 1k to 100M, requests per user, busiest-hour factor,
  event presets (sale, Tatkal opening, viral).
- **Watch it run**: the labs' animated player (replay, step, 0.25×–8×) for all traffic at peak,
  one request through your design, the example's journeys, and deploying a new version.
- **How to deploy this design on AWS**: phases (foundation, data, code, queues, front door,
  release, monitoring) generated from your blocks.
- **Beginner / Pro**: Beginner explains blocks in plain words and shows status words; Pro shows
  load and utilization on every block and connection, unit counts and the per-block table.

## Checks

- `npm run smoke` simulates every example (also at 10× and 100× its traffic), applies every
  advice fix, plays every journey and generated animation, and builds the design for all 5,940
  combinations of guided-setup answers. It fails on non-finite numbers, steps that point at missing
  blocks, "undefined" in any text, an example that fails at its own traffic, or a guided design that
  fails at the traffic it was built for.
- Browser pass (puppeteer): opens every example and plays every journey, tries every guided-setup
  answer, drags a block from the palette, clicks to add, connects by dragging the handle, moves a
  block, edits a connection, applies fixes, deletes, undoes, saves and reloads. No console errors.

## Limits

- Capacities and prices are rounded, typical us-east-1 figures. Real throughput depends on
  payload size, query shapes and tuning; real bills on data transfer, storage and discounts.
- The model looks at one peak moment. It does not model warm-up, cold starts, retries storms,
  cache stampedes or regional failover over time.
- Only AWS services are modelled in the studio; the service pages cover Azure and Google Cloud.
