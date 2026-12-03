# Cloud services section: spec and plan

## Request

Add a second section to Backend Lab covering cloud infrastructure, starting with
every AWS service and adding the services from Azure and Google Cloud that AWS does
not have (or that are clearly stronger there). For every service the user should be able to:

1. **See it working**: an animated flow they can run, replay and slow down, like the backend labs.
2. **Know when to use it** and when not to.
3. **See alternatives** (other AWS services and other clouds) and **what changes if they switch**.
4. **See a colour rating** (green / amber / red) of how well it fits **small, medium and large scale**,
   plus how much operational work it needs.
5. **Compare** all services of one category side by side to pick the right one.

## Research and sources

| Source | Used for |
|---|---|
| [AWS Overview whitepaper, services by category](https://docs.aws.amazon.com/whitepapers/latest/aws-overview/amazon-web-services-cloud-platform.html) (25 category pages) | The service inventory: about 230 services |
| [AWS services in full shutdown](https://docs.aws.amazon.com/general/latest/gr/full_shutdown_services.html), [sunset](https://docs.aws.amazon.com/general/latest/gr/sunset_services.html), [maintenance](https://docs.aws.amazon.com/general/latest/gr/maintenance_services.html) | Lifecycle status of each service (retired, end of support announced, closed to new customers) |
| [Top announcements of re:Invent 2025](https://aws.amazon.com/blogs/aws/top-announcements-of-aws-reinvent-2025/) | Recent services not yet in the whitepaper (S3 Vectors, Bedrock AgentCore, Nova) |
| Azure and Google Cloud product documentation | Equivalents and the services without an AWS counterpart |

Findings that shaped the design:

- Many services listed in the whitepaper are **retired or closed to new customers**
  (for example Elastic Transcoder, MediaStore, WorkDocs, OpsWorks, QLDB, IoT Analytics,
  App Mesh, Proton, Pinpoint; App Runner and CloudSearch are in maintenance). They stay in
  the catalogue, clearly marked, with what to use instead, because people still meet them in
  existing systems and interviews.
- Services overlap heavily (six ways to run a container, five queues/streams). The most
  useful view is a **per-category comparison**, so each category gets a guide and a compare table.
- Most services follow a few interaction shapes (an app calls a managed API; data flows
  through a pipeline; an agent manages servers). A small flow language describes each
  service's animation in a few lines, so all of them can have one.

## Scope

- **All AWS services** from the whitepaper, plus recent additions (Aurora DSQL, S3 Tables,
  S3 Vectors, Bedrock AgentCore, Nova, Kiro, AWS Transform, Parallel Computing Service, EVS).
- **Azure and Google Cloud services** with no direct AWS equivalent or a clearly different model
  (BigQuery, Spanner, Cloud Run, Firebase, Cosmos DB, Entra ID, Azure DevOps, Logic Apps, Arc…).
- Not in scope: prices in currency (they change often; the pricing *model* is described),
  per-region availability, and every feature of every service.

## Ratings

| Rating | Meaning |
|---|---|
| 🟢 green | Great fit at this scale |
| 🟠 amber | Works, with caveats (cost, effort, limits) |
| 🔴 red | Poor fit: overkill, too expensive, or will not scale |

Scales: **small** (a side project or startup, few users, little ops time), **medium**
(a growing product with a team), **large** (high traffic, many teams, strict requirements).
**Ops effort** uses the same colours: green means little to operate.

Ratings are guidance from typical usage, not benchmarks.

## Design

### Data per service (`src/cloud/catalog/*.ts`)

`id, name, provider, category, what, use[], avoid[], fit [small, medium, large], ops,
price, fitWhy, alts [[name, effect of switching]], azure, gcp, aws, status, replacement, flow`.

### Flow language (`src/cloud/flow.ts`)

Each flow lists nodes (`id:Label:kind`) and one or more scenarios. A step is one line:

| Step | Meaning |
|---|---|
| `a>b label :: caption` | message from a to b |
| `a>b,c label` | same message to several nodes at once |
| `a<>b label / reply :: caption` | round trip |
| `@a label :: caption` | a does work |
| `! caption` | narration |
| `[+Panel: item]` `[-Panel: item]` `[=Panel: key = value]` | change the state panels |
| `[ms 40]` `[t:err]` | simulated time, colour |

A factory turns each service into a lab, so the existing player, timeline, state panels
and history work unchanged.

### Hands-on labs with real logic (`src/cloud/deep/*.ts`)

For the services where the rules matter, the lab runs real logic you can change:

| Service | What runs for real |
|---|---|
| S3 | versioning, delete markers, lifecycle transitions and expiry, presigned URLs signed with HMAC that really expire, event notifications |
| IAM | JSON policy evaluation from editable policies: explicit deny, SCP ceiling, identity/resource allow, implicit deny, conditions (MFA, source IP CIDR, region) |
| VPC | packet walk through route tables, NACLs (stateless, ordered) and security groups (stateful), NAT gateway on/off |
| DynamoDB | partition key hashing, read/write capacity units per request, Query vs Scan, GSI, throttling on a hot key |
| SQS | visibility timeout on the real clock, redelivery after a crash, maxReceiveCount, dead-letter queue and redrive |
| Route 53 | simple, weighted, latency, failover and geolocation routing with health checks |

Lambda, EC2 Auto Scaling, CloudWatch alarms, CodePipeline and CodeDeploy are animated
flows with state panels (instances, alarm state, traffic split) rather than full simulations.

### UI

- Sidebar switch: **Backend concepts** / **Cloud services**.
- Cloud home: legend, categories, how to read ratings.
- Service page: the live flow, scale ratings, use / avoid, alternatives and switching effects,
  equivalents on other clouds, pricing model, lifecycle status.
- Compare page per category: guide plus a table of every service with ratings.
- Provider filter (AWS / Azure / GCP) and search.

## Plan

1. Engine: flow parser, auto-layout, lab factory, catalog types. ✔
2. UI: mode switch, cloud home, service info, compare pages. ✔
3. Catalogue: all AWS categories, then Azure and GCP. ✔
4. Hands-on labs for the six services in the table above. ✔
5. Checks: the smoke test runs every scenario of every service; a browser pass clicks every
   scenario; typecheck and build. ✔
