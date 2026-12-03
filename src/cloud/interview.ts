import type { InterviewQA } from "../engine/types";
import type { CloudService, Fit } from "./types";

const qa = (
  q: string,
  a: string,
  points?: string[],
  level?: "basic" | "deep",
): InterviewQA => ({ q, a, points, level });

/** Interview questions per cloud category. */
export const CATEGORY_QA: Record<string, InterviewQA[]> = {
  compute: [
    qa(
      "Lambda vs ECS on Fargate vs EC2: how do you choose?",
      "Lambda for event-driven or spiky work with short runs: no servers, pay per request, scales to zero, but 15-minute limit and cold starts. Fargate for long-running containers (web APIs, workers) without managing hosts: predictable, cheaper than Lambda at steady load. EC2 when you need control: specific instance types, GPUs, licensing, custom OS, or the lowest cost at large steady scale with Savings Plans or Spot.",
      [
        "Lambda: events, spiky, ≤15 min",
        "Fargate: containers, no hosts",
        "EC2: control, GPUs, lowest steady cost",
      ],
    ),
    qa(
      "How do you make a fleet of servers highly available on AWS?",
      "Stateless instances in an Auto Scaling group spread over at least two Availability Zones behind a load balancer with health checks. State goes to managed services (RDS Multi-AZ, DynamoDB, ElastiCache, S3). Deploy with rolling or blue/green updates, and scale on a metric such as CPU or requests per target.",
      [
        "Multi-AZ ASG + ALB",
        "Stateless servers",
        "Health checks + rolling deploys",
      ],
    ),
    qa(
      "How would you cut compute costs?",
      "Right-size instances from utilization metrics, use Graviton (ARM) instances, buy Savings Plans for the steady baseline, run fault-tolerant batch work on Spot (up to about 90% cheaper, can be interrupted with 2 minutes' notice), scale to zero what is idle, and move spiky workloads to Lambda.",
      ["Right-size, Graviton, Savings Plans, Spot"],
    ),
    qa(
      "What is a cold start and when does it matter?",
      "The delay when a new Lambda execution environment starts and loads your code (hundreds of ms to seconds). It matters on latency-sensitive user paths with spiky traffic. Mitigate with smaller packages, lighter runtimes, provisioned concurrency or SnapStart.",
      ["Provisioned concurrency / SnapStart"],
      "deep",
    ),
  ],
  containers: [
    qa(
      "ECS or EKS?",
      "ECS is AWS-native, simpler to run and integrates tightly with IAM, ALB and CloudWatch; most teams that just need to run containers should start there. EKS is standard Kubernetes: choose it for portability across clouds, the Kubernetes ecosystem (Helm, operators, service meshes) or existing Kubernetes skills, accepting more components to operate and upgrade.",
      ["ECS: simpler, AWS-native", "EKS: portable, ecosystem, more ops"],
    ),
    qa(
      "Fargate or EC2 capacity for containers?",
      "Fargate: no nodes to patch or scale, pay per task resources, good default. EC2 capacity: cheaper at high steady utilization, needed for GPUs, daemon sets, special kernel settings or very large tasks.",
      ["Fargate default; EC2 for GPUs and cost at scale"],
    ),
    qa(
      "How do containers find and call each other?",
      "Through service discovery (ECS Service Connect / Cloud Map, Kubernetes Services and DNS) and an internal load balancer or a service mesh that also adds mTLS, retries and tracing.",
      ["Service discovery + internal LB or mesh"],
    ),
  ],
  storage: [
    qa(
      "S3 vs EBS vs EFS?",
      "S3 is object storage over HTTP: unlimited, very durable, cheapest per GB, for files, media, backups and data lakes. EBS is a block disk attached to one EC2 instance in one Availability Zone, for databases and boot volumes. EFS is a shared POSIX file system mounted by many instances across AZs, for shared content and legacy apps that need a file system.",
      [
        "S3: objects, unlimited",
        "EBS: one instance's disk",
        "EFS: shared file system",
      ],
    ),
    qa(
      "How do you store user uploads at scale?",
      "Clients upload directly to S3 with presigned URLs (multipart for large files), so app servers never proxy bytes. Store metadata in a database, process files asynchronously from S3 events, and serve through CloudFront with Origin Access Control so the bucket stays private.",
      ["Presigned upload", "Metadata in DB", "CloudFront + OAC"],
    ),
    qa(
      "How do you reduce S3 costs?",
      "Choose storage classes by access pattern (Intelligent-Tiering when unknown, Infrequent Access, Glacier for archives), add lifecycle rules to move or expire objects, delete incomplete multipart uploads and old versions, and serve hot content through CloudFront.",
      ["Storage classes + lifecycle rules"],
      "deep",
    ),
  ],
  databases: [
    qa(
      "How do you pick a database on AWS?",
      "Relational data with transactions and joins: Aurora or RDS PostgreSQL/MySQL. Key-value access at any scale with predictable patterns: DynamoDB. Caching and fast data structures: ElastiCache (Valkey/Redis) or MemoryDB if it must be durable. Search: OpenSearch. Graphs: Neptune. Time series: Timestream. Analytics: Redshift or Athena. Start from access patterns and consistency needs.",
      [
        "Relational → Aurora/RDS",
        "Key-value at scale → DynamoDB",
        "Cache → ElastiCache",
      ],
    ),
    qa(
      "Aurora vs RDS?",
      "Both are managed relational databases. Aurora separates compute from a distributed storage layer replicated six ways across three AZs, giving faster failover, up to 15 low-lag replicas, storage that grows automatically, Global Database and serverless options, at a higher price. RDS is simpler and cheaper for smaller workloads and supports more engines (Oracle, SQL Server).",
      [
        "Aurora: distributed storage, fast failover, 15 replicas",
        "RDS: simpler, cheaper, more engines",
      ],
    ),
    qa(
      "How do you design a DynamoDB table?",
      "List the access patterns first, then choose a partition key that spreads traffic (high cardinality, no hot values) and a sort key for ranges within a partition. Use global secondary indexes for other patterns, and single-table design when entities are read together. On-demand capacity suits unknown or spiky traffic; provisioned with autoscaling is cheaper when steady.",
      [
        "Access patterns first",
        "Partition key spreads load",
        "GSIs for other queries",
      ],
      "deep",
    ),
    qa(
      "How do you scale reads on a relational database?",
      "Add a cache (ElastiCache) for hot reads, read replicas for read-heavy queries (watch replication lag), optimize indexes and queries, and use connection pooling (RDS Proxy). Shard only when writes or data size exceed one primary.",
      ["Cache, replicas, indexes, pooling, then shard"],
    ),
  ],
  networking: [
    qa(
      "Explain a typical VPC layout for a web application.",
      "A VPC across two or three Availability Zones with public subnets holding the load balancer and NAT gateways, and private subnets holding app servers and databases. Route tables send public subnets to the internet gateway and private ones to NAT for outbound traffic. Security groups allow only the needed ports between tiers, and VPC endpoints keep traffic to S3 and DynamoDB off the internet.",
      [
        "Public: ALB, NAT",
        "Private: app, DB",
        "Security groups per tier",
        "VPC endpoints",
      ],
    ),
    qa(
      "ALB vs NLB vs API Gateway?",
      "ALB: HTTP/HTTPS routing by path or host, for web apps and microservices. NLB: TCP/UDP at very high throughput with static IPs and preserved client IPs. API Gateway: a managed API front door with auth, throttling, API keys and usage plans, billed per request; natural with Lambda.",
      ["ALB: L7 HTTP", "NLB: L4, static IPs", "API Gateway: managed APIs"],
    ),
    qa(
      "How does CloudFront speed up a site and reduce cost?",
      "It caches content at edge locations close to users, so most requests never reach the origin; it terminates TLS near the user and reuses connections to the origin for dynamic requests; and data transfer to the internet through CloudFront is typically cheaper than directly from origins, with no charge for origin fetches from AWS origins.",
      ["Edge caching, TLS near users", "Cheaper egress"],
    ),
    qa(
      "How do you route users to the nearest healthy region?",
      "Route 53 latency-based or geolocation routing with health checks and failover records, or AWS Global Accelerator for anycast IPs and fast failover at the network layer.",
      ["Route 53 latency + health checks", "Global Accelerator"],
      "deep",
    ),
  ],
  security: [
    qa(
      "How do you give an application access to AWS resources securely?",
      "Use IAM roles, never long-lived access keys: an instance profile for EC2, a task role for ECS, an execution role for Lambda, IRSA or Pod Identity for EKS. Grant least privilege with specific actions and resources, and use conditions (source VPC, tags). Keep secrets in Secrets Manager with rotation.",
      ["Roles, not keys", "Least privilege", "Secrets Manager"],
    ),
    qa(
      "How does IAM decide whether a request is allowed?",
      "An explicit deny anywhere wins; otherwise the request needs an explicit allow from an identity or resource policy, and it must also pass any boundaries: SCPs from Organizations, permission boundaries and session policies. With no allow, the default is deny.",
      [
        "Explicit deny > allow > implicit deny",
        "SCPs and boundaries limit maximum permissions",
      ],
      "deep",
    ),
    qa(
      "How do you protect data at rest and in transit?",
      "Encrypt at rest with KMS keys (S3, EBS, RDS, DynamoDB all support it), control key use with key policies, enforce TLS in transit (bucket policies requiring aws:SecureTransport, TLS on load balancers), and log access with CloudTrail.",
      ["KMS at rest", "TLS in transit", "CloudTrail"],
    ),
    qa(
      "How do you protect a public web app from attacks?",
      "AWS WAF with managed rule groups and rate-based rules on CloudFront or the ALB, Shield Standard (automatic) or Advanced for DDoS, bot control for credential stuffing, and least-privilege networking so only the load balancer is public.",
      ["WAF + Shield", "Only the LB is public"],
    ),
  ],
  integration: [
    qa(
      "SQS vs SNS vs EventBridge vs Kinesis?",
      "SQS is a queue: each message is processed by one consumer, with retries and DLQs, for background jobs. SNS is pub/sub: one message fans out to many subscribers (often SQS queues). EventBridge is an event bus with content-based routing rules and SaaS integrations. Kinesis (or MSK) is an ordered, replayable stream for high-volume events read by several consumers.",
      [
        "SQS: work queue",
        "SNS: fan-out",
        "EventBridge: routing rules",
        "Kinesis/MSK: replayable stream",
      ],
    ),
    qa(
      "How do you build a reliable asynchronous workflow?",
      "Decouple steps with queues, make each consumer idempotent, set visibility timeouts longer than processing, send repeated failures to a DLQ with alarms, and use Step Functions when you need explicit multi-step orchestration with retries, timeouts and compensation.",
      ["Queues + idempotency + DLQ", "Step Functions for orchestration"],
    ),
    qa(
      "Standard vs FIFO SQS queues?",
      "Standard queues have nearly unlimited throughput with at-least-once delivery and best-effort ordering. FIFO queues guarantee order per message group and deduplicate within 5 minutes, with lower throughput limits. Use FIFO only for what truly needs ordering, keyed by message group.",
      ["FIFO: order per group, dedupe, lower limits"],
      "deep",
    ),
  ],
  analytics: [
    qa(
      "Data lake vs data warehouse on AWS?",
      "A data lake stores raw and processed data in S3 in open formats (Parquet, Iceberg), cataloged by Glue and queried by Athena, EMR or Redshift Spectrum: cheap and flexible. A warehouse (Redshift) loads curated data into columnar storage for fast, concurrent SQL analytics and BI. Many use both (lakehouse).",
      ["Lake: S3 + Glue + Athena", "Warehouse: Redshift"],
    ),
    qa(
      "How would you build a near-real-time analytics pipeline?",
      "Events into Kinesis Data Streams or MSK, processing with Managed Service for Apache Flink (windows, dedupe), results to a fast store for dashboards, and raw data delivered to S3 with Firehose for batch reprocessing with Athena or EMR.",
      ["Stream → Flink → store", "Firehose → S3 for batch"],
    ),
    qa(
      "How do you make Athena queries cheaper and faster?",
      "Store data as compressed columnar Parquet, partition by common filters (date), avoid tiny files by compacting, and select only needed columns, because Athena charges per data scanned.",
      ["Parquet + partitions + compaction"],
      "deep",
    ),
  ],
  ml: [
    qa(
      "When would you use Bedrock vs SageMaker?",
      "Bedrock gives API access to foundation models (and agents, knowledge bases, guardrails) without managing infrastructure: best for generative AI features. SageMaker is for building, training and hosting your own models with full control over data, algorithms and endpoints.",
      ["Bedrock: managed foundation models", "SageMaker: your own models"],
    ),
    qa(
      "How do you build RAG on AWS?",
      "Ingest documents from S3, chunk and embed them (Bedrock embedding models), store vectors in OpenSearch, Aurora pgvector or S3 Vectors, retrieve top chunks with filters at query time and send them with the question to the model; Bedrock Knowledge Bases packages these steps.",
      ["Embed → vector store → retrieve → generate"],
    ),
    qa(
      "How do you control the cost of generative AI features?",
      "Pick the smallest model that meets quality, cache responses and prompts, cap output tokens, rate limit by tokens per user, batch offline work, and track cost per feature.",
      ["Model choice, caching, token limits"],
      "deep",
    ),
  ],
  management: [
    qa(
      "How do you monitor an application on AWS?",
      "CloudWatch metrics and alarms on the golden signals, logs in CloudWatch Logs with structured JSON and metric filters, traces with X-Ray or OpenTelemetry, dashboards per service, and alarms routed to on-call through SNS or incident tools. CloudTrail records API activity for audit.",
      ["Metrics + logs + traces", "Alarms on SLOs", "CloudTrail for audit"],
    ),
    qa(
      "How do you manage many AWS accounts?",
      "AWS Organizations with Control Tower for a landing zone: separate accounts per environment and team, service control policies as guardrails, IAM Identity Center for single sign-on, centralized logging and security accounts.",
      ["Organizations + Control Tower", "SCPs, Identity Center"],
    ),
    qa(
      "Why infrastructure as code, and which tool?",
      "It makes environments reproducible, reviewable and recoverable. CloudFormation and CDK are AWS-native (CDK lets you write it in TypeScript or Python); Terraform works across clouds. The important part is that all changes go through code review and a pipeline.",
      ["CDK/CloudFormation or Terraform", "Changes through review + pipeline"],
    ),
  ],
  devtools: [
    qa(
      "Describe a CI/CD pipeline on AWS.",
      "Source in GitHub or CodeCommit, build and test in CodeBuild or GitHub Actions (with OIDC to assume an AWS role), images pushed to ECR, deployment via CodePipeline/CodeDeploy or ECS rolling/blue-green, with automatic rollback on CloudWatch alarms. Infrastructure changes run through the same pipeline.",
      [
        "Build once, promote",
        "OIDC instead of stored keys",
        "Rollback on alarms",
      ],
    ),
    qa(
      "How do you deploy safely?",
      "Small changes, canary or linear traffic shifting (CodeDeploy for Lambda and ECS), bake time with alarms, automatic rollback, and feature flags (AppConfig) to separate deploy from release.",
      ["Canary + alarms + rollback", "Feature flags"],
    ),
  ],
  frontend: [
    qa(
      "How do you host a single-page app on AWS?",
      "Build the static files, upload them to a private S3 bucket and serve them through CloudFront with Origin Access Control, HTTPS from ACM and long cache times for hashed assets. Amplify Hosting packages the same thing with CI/CD. APIs go to API Gateway or an ALB.",
      ["S3 + CloudFront + ACM", "Amplify Hosting"],
    ),
    qa(
      "How do you add sign-in to a web or mobile app?",
      "Amazon Cognito user pools (or another OIDC provider) handle sign-up, sign-in, MFA and social login, and issue JWTs that API Gateway or your backend verifies.",
      ["Cognito user pools + JWT"],
    ),
  ],
  migration: [
    qa(
      "What are the common migration strategies?",
      'The "7 Rs": retire, retain, rehost (lift and shift with Application Migration Service), relocate, replatform (move to managed services such as RDS), repurchase (SaaS) and refactor (re-architect). Most migrations start with rehost or replatform and modernize later.',
      ["Rehost, replatform, refactor…"],
    ),
    qa(
      "How do you move a database to AWS with minimal downtime?",
      "Use AWS DMS: full load plus ongoing change data capture keeps the target in sync while the source is live, then cut over during a short window. SCT converts schemas between engines.",
      ["DMS full load + CDC, then cut over"],
    ),
  ],
  iot: [
    qa(
      "How would you ingest data from millions of devices?",
      "Devices connect to AWS IoT Core over MQTT with per-device certificates; topic rules route messages to Kinesis, Lambda, DynamoDB or S3; device shadows keep desired and reported state for devices that go offline.",
      ["IoT Core + MQTT + certs", "Rules → streams/DB", "Device shadows"],
    ),
    qa(
      "Why MQTT instead of HTTP for devices?",
      "MQTT keeps one lightweight persistent connection, supports publish/subscribe and quality-of-service levels, and works well on unreliable, low-bandwidth networks with small packets.",
      ["Persistent, lightweight, pub/sub"],
    ),
  ],
  media: [
    qa(
      "How do you build video on demand on AWS?",
      "Upload originals to S3, transcode with MediaConvert into adaptive bitrate renditions (HLS/DASH), store outputs in S3 and deliver through CloudFront; MediaPackage can package and add DRM.",
      ["S3 → MediaConvert → S3 → CloudFront"],
    ),
    qa(
      "Live streaming vs video on demand?",
      "Live needs real-time encoding (MediaLive or IVS) with low-latency packaging and delivery, and capacity for the live peak; VOD is processed ahead of time and served from cache.",
      ["Live: MediaLive/IVS", "VOD: MediaConvert"],
    ),
  ],
  euc: [
    qa(
      "When would you use virtual desktops (WorkSpaces)?",
      "For contractors, regulated work or remote teams that need a managed desktop where data stays in AWS: you get central control and security, at the cost of a per-user fee and dependence on network quality.",
      ["Central control, data stays in cloud"],
    ),
    qa(
      "How is AppStream different from WorkSpaces?",
      "AppStream streams individual applications to a browser from shared fleets, often for training or software trials; WorkSpaces gives each user a full persistent desktop.",
    ),
  ],
  business: [
    qa(
      "When would you use Amazon Connect?",
      "To run a cloud contact center (calls, chat, routing, IVR) billed per use, integrated with Lambda and AI services such as Lex for bots and Contact Lens for analytics.",
      ["Pay-per-use contact center"],
    ),
    qa(
      "How do you send transactional email reliably?",
      "Amazon SES with a verified domain and DKIM/SPF/DMARC, production access, separate configuration sets for transactional and marketing mail, and bounce and complaint handling through SNS.",
      ["SES + DKIM/SPF/DMARC", "Handle bounces"],
    ),
  ],
  cost: [
    qa(
      "How do you keep a cloud bill under control?",
      "Make cost visible (Cost Explorer, cost allocation tags per team), set budgets and anomaly alerts, right-size and turn off idle resources, buy Savings Plans for steady usage, use Spot for interruptible work, and pick storage tiers and lifecycle rules. Review monthly.",
      [
        "Visibility + tags",
        "Budgets + anomaly alerts",
        "Right-size, Savings Plans, Spot",
      ],
    ),
    qa(
      "What usually surprises teams on their AWS bill?",
      "Data transfer (cross-AZ, NAT gateway processing, internet egress), idle resources (unattached volumes, old snapshots, forgotten environments), CloudWatch Logs ingestion and over-provisioned databases.",
      ["Data transfer, NAT, idle resources, logs"],
      "deep",
    ),
  ],
  specialized: [
    qa(
      "When would you choose a specialized service such as GameLift or Ground Station?",
      "When the problem is a known hard domain (session-based multiplayer servers, satellite downlinks) and the managed service removes infrastructure you would otherwise build, as long as its pricing and limits fit your scale. Otherwise general compute gives more control.",
    ),
    qa(
      "How do you evaluate a niche managed service in a design interview?",
      "State what it does for you, its limits and cost model, how locked in you become, and the fallback if it does not fit (for example, game servers on EC2 Spot with your own matchmaking).",
    ),
  ],
  other: [
    qa(
      "What does Azure or Google Cloud offer that AWS does not, and how would you decide?",
      "Each cloud has a few distinctive services (Google BigQuery's serverless analytics, Spanner's global SQL, Azure's Microsoft 365 and Entra integration). Decide by the workload's critical needs, existing skills and contracts, and data gravity, not by single features; multi-cloud adds operational cost.",
      ["Workload needs, skills, data gravity", "Multi-cloud has a cost"],
    ),
    qa(
      "How do you design for multi-cloud portability if required?",
      "Use portable layers (Kubernetes, Terraform, PostgreSQL, Kafka, OpenTelemetry), keep provider-specific code behind interfaces, and accept that you give up some managed-service benefits.",
      ["Portable building blocks", "Abstract provider specifics"],
      "deep",
    ),
  ],
};

const FIT_WORD: Record<Fit, string> = {
  g: "a great fit",
  a: "workable with caveats",
  r: "a poor fit",
};
const OPS_WORD: Record<Fit, string> = {
  g: "little operational work",
  a: "some operational work",
  r: "a lot of operational work",
};

/** Interview questions built from a service's own catalogue data. */
export function serviceQA(s: CloudService): InterviewQA[] {
  const out: InterviewQA[] = [];
  out.push(
    qa(
      `What is ${s.name} and when would you use it?`,
      `${s.what}${s.use.length ? ` Use it when: ${s.use.join("; ")}.` : ""}`,
      s.use.slice(0, 4),
    ),
  );
  if (s.status !== "ga" && s.note)
    out.push(
      qa(
        `Should you pick ${s.name} for a new system today?`,
        `No, or only with care: ${s.note}`,
        undefined,
        "basic",
      ),
    );
  if (s.avoid.length)
    out.push(
      qa(
        `When should you not use ${s.name}?`,
        `Avoid it when: ${s.avoid.join("; ")}.`,
        s.avoid.slice(0, 4),
      ),
    );
  if (s.fit)
    out.push(
      qa(
        `How well does ${s.name} fit a small, medium and large system?`,
        `Small: ${FIT_WORD[s.fit[0]]}. Medium: ${FIT_WORD[s.fit[1]]}. Large: ${FIT_WORD[s.fit[2]]}.${s.ops ? ` It needs ${OPS_WORD[s.ops]}.` : ""}${s.why ? ` ${s.why}` : ""}`,
        undefined,
        "deep",
      ),
    );
  if (s.alts.length)
    out.push(
      qa(
        `What could you use instead of ${s.name}, and what changes if you do?`,
        s.alts
          .map((a) =>
            a.effect.trim()
              ? `${a.name}: ${a.effect.trim().replace(/[.]?$/, ".")}`
              : `${a.name}.`,
          )
          .join(" "),
        s.alts.slice(0, 4).map((a) => a.name),
      ),
    );
  if (s.price)
    out.push(
      qa(
        `How is ${s.name} priced?`,
        `${s.price} In a design, say which of these drives the cost at your scale and how you would reduce it.`,
      ),
    );
  if (s.az || s.gcp || s.aws) {
    const eq = [
      s.aws && `AWS: ${s.aws}`,
      s.az && `Azure: ${s.az}`,
      s.gcp && `Google Cloud: ${s.gcp}`,
    ]
      .filter(Boolean)
      .join("; ");
    out.push(
      qa(
        `What are the equivalents of ${s.name} on other clouds?`,
        `${eq}. The concepts carry over; limits, pricing and integrations differ.`,
      ),
    );
  }
  return out;
}
