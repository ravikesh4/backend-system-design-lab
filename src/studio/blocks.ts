/**
 * Building blocks for the System Design Studio. Capacities, latencies and prices are rounded,
 * typical us-east-1 figures for teaching. They are good for spotting bottlenecks and comparing
 * options, not for budgeting.
 */

/** How a block treats the traffic that reaches it. */
export type Role =
  | 'source' // users: where traffic starts
  | 'service' // handles a request and calls what it is connected to
  | 'cache' // answers hits itself, forwards only misses
  | 'gate' // waiting room: lets a limited rate through, the rest wait
  | 'async' // queue / topic / stream: accepts instantly, consumers process later
  | 'passive'; // monitoring: no request traffic

export interface BlockOption {
  id: string;
  name: string;
  /** Cloud catalogue id, for a link to the service page. */
  svc?: string;
  /** Requests (or operations) per second one unit handles. Serverless: per unit of quota. */
  perUnit: number;
  /** Own latency in ms at low load. */
  latency: number;
  /** Price of one unit per month (instances, nodes, shards). */
  unitCost: number;
  /** Price per million requests. */
  perMillion: number;
  /** Fixed monthly fee. */
  fixed: number;
  serverless?: boolean;
  note: string;
}

export interface Block {
  type: string;
  name: string;
  /** Diagram icon kind. */
  kind: string;
  group: 'Entry' | 'Compute' | 'Data' | 'Async' | 'Other';
  role: Role;
  /** What it does, for beginners. */
  guide: string;
  /** What usually comes next. */
  next: string[];
  options: BlockOption[];
  units: number;
  autoscale?: boolean;
  /** Units label shown in the inspector. */
  unitLabel: string;
  /** Default hit rate (cache, CDN). */
  hit?: number;
  /** Supports a multi-AZ setting (doubles unit cost for databases with a standby). */
  multiAz?: 'standby' | 'spread';
  /** Consumers of this async block each get every message (topic/stream) instead of sharing them (queue). */
  fanout?: boolean;
}

const o = (id: string, name: string, svc: string | undefined, perUnit: number, latency: number, unitCost: number, perMillion: number, fixed: number, note: string, serverless = false): BlockOption => ({
  id, name, svc, perUnit, latency, unitCost, perMillion, fixed, note, serverless,
});

export const BLOCKS: Block[] = [
  {
    type: 'users', name: 'Users', kind: 'user', group: 'Entry', role: 'source', unitLabel: 'share of traffic', units: 1,
    guide: 'Where traffic starts: browsers, phones or other servers. The traffic settings decide how many requests per second they send.',
    next: ['dns', 'cdn', 'lb', 'apigw'],
    options: [o('users', 'Users', undefined, Infinity, 0, 0, 0, 0, 'Your customers.')],
  },
  {
    type: 'dns', name: 'DNS', kind: 'dns', group: 'Entry', role: 'service', unitLabel: 'hosted zones', units: 1,
    guide: 'Turns your domain name into IP addresses. Answers are cached by clients, so it adds almost no latency. Route 53 can also fail over between regions.',
    next: ['cdn', 'lb', 'apigw'],
    options: [o('route53', 'Amazon Route 53', 'route53', 1e9, 1, 0.5, 0.4, 0, 'Pay per hosted zone and per million queries.', true)],
  },
  {
    type: 'cdn', name: 'CDN', kind: 'cdn', group: 'Entry', role: 'cache', unitLabel: 'distributions', units: 1, hit: 0.85,
    guide: 'Caches content in edge locations near users. Hits are answered at the edge; only misses reach your servers. The biggest single win for images, video and static files.',
    next: ['storage', 'lb', 'waf'],
    options: [
      o('cloudfront', 'Amazon CloudFront', 'cloudfront', 1e9, 15, 0, 1.0, 0, 'Pay per request and GB delivered; origin fetches from AWS are free.', true),
      o('own-cdn', 'Own CDN appliances (Netflix Open Connect style)', undefined, 1e9, 8, 0, 0.05, 40000, 'Only worth it at enormous scale: you build and place hardware inside ISPs.', true),
    ],
  },
  {
    type: 'waf', name: 'Web firewall', kind: 'shield', group: 'Entry', role: 'service', unitLabel: 'web ACLs', units: 1,
    guide: 'Blocks attacks (SQL injection, bots, floods) before they reach your app. Attach it to the CDN, load balancer or API gateway.',
    next: ['lb', 'apigw'],
    options: [o('waf', 'AWS WAF', 'waf', 1e9, 1, 0, 0.6, 10, 'Per web ACL and rule, plus per million requests.', true)],
  },
  {
    type: 'waitroom', name: 'Waiting room', kind: 'queue', group: 'Entry', role: 'gate', unitLabel: 'admit rate (× 500 req/s)', units: 10,
    guide: 'During a flash sale or Tatkal opening, lets only as many users into the site as the back end can handle; the rest wait their turn on a holding page instead of crashing everything.',
    next: ['lb', 'apigw'],
    options: [o('waitroom', 'Virtual waiting room (CloudFront + Lambda@Edge + DynamoDB)', 'cloudfront', 500, 5, 0, 0.6, 20, 'Admission control at the edge. Users keep their place in line.', true)],
  },
  {
    type: 'lb', name: 'Load balancer', kind: 'lb', group: 'Entry', role: 'service', unitLabel: 'load balancers', units: 1, multiAz: 'spread',
    guide: 'Spreads requests over several copies of your app and skips unhealthy ones. Needed as soon as you run more than one server.',
    next: ['compute'],
    options: [
      o('alb', 'Application Load Balancer', 'elb', 1e6, 2, 18, 0.25, 0, 'HTTP routing by path/host, TLS. Scales automatically.', true),
      o('nlb', 'Network Load Balancer', 'elb', 1e7, 1, 18, 0.15, 0, 'TCP/UDP, static IPs, extreme throughput.', true),
    ],
  },
  {
    type: 'apigw', name: 'API gateway', kind: 'gateway', group: 'Entry', role: 'service', unitLabel: '× 10,000 req/s quota', units: 1,
    guide: 'A managed front door for APIs: authentication, throttling, API keys and routing, billed per request. Pairs naturally with Lambda.',
    next: ['compute', 'auth'],
    options: [
      o('http-api', 'API Gateway HTTP API', 'apigw', 10000, 8, 0, 1.0, 0, 'Cheapest API Gateway type; default 10,000 req/s per account (can be raised).', true),
      o('rest-api', 'API Gateway REST API', 'apigw', 10000, 15, 0, 3.5, 0, 'More features (usage plans, caching, request validation).', true),
    ],
  },
  {
    type: 'ws', name: 'Real-time gateway', kind: 'gateway', group: 'Entry', role: 'service', unitLabel: '× 10,000 msg/s', units: 1,
    guide: 'Keeps long-lived connections (WebSocket or MQTT) open so the server can push messages instantly: chat, live location, notifications.',
    next: ['compute', 'stream'],
    options: [
      o('apigw-ws', 'API Gateway WebSocket API', 'apigw', 10000, 10, 0, 1.25, 0, 'Per message plus per connection-minute.', true),
      o('iot-core', 'AWS IoT Core (MQTT)', 'iot-core', 20000, 15, 0, 1.0, 0, 'Built for millions of devices.', true),
    ],
  },
  {
    type: 'compute', name: 'App servers', kind: 'server', group: 'Compute', role: 'service', unitLabel: 'instances / tasks', units: 2, autoscale: true, multiAz: 'spread',
    guide: 'Runs your code: business logic that reads and writes data. Keep it stateless so you can run many copies behind a load balancer.',
    next: ['cache', 'sqldb', 'nosql', 'queue', 'storage'],
    options: [
      o('fargate', 'ECS on Fargate (0.5 vCPU, 1 GB task)', 'fargate', 150, 25, 18, 0, 0, 'Containers without servers. Good default.'),
      o('lambda', 'AWS Lambda (512 MB)', 'lambda', 10000, 40, 0, 1.0, 0, 'Units = thousands of concurrent executions (default quota 1,000). Pay per request; cold starts on bursts.', true),
      o('ec2', 'EC2 m7g.large', 'ec2', 400, 20, 60, 0, 0, 'Cheapest per request at steady load; you patch and scale it.'),
      o('eks', 'EKS (pods on m7g.large nodes)', 'eks', 400, 22, 60, 0, 73, 'Kubernetes: $73/month per cluster plus nodes.'),
    ],
  },
  {
    type: 'worker', name: 'Background workers', kind: 'worker', group: 'Compute', role: 'service', unitLabel: 'workers', units: 2, autoscale: true,
    guide: 'Processes jobs from a queue or stream outside the user’s request: image resizing, emails, fan-out, reports.',
    next: ['nosql', 'sqldb', 'storage', 'notify'],
    options: [
      o('fargate-w', 'ECS Fargate workers', 'fargate', 50, 200, 18, 0, 0, 'Long jobs, steady throughput.'),
      o('lambda-w', 'Lambda consumers', 'lambda', 5000, 200, 0, 0.1, 0, 'Units = thousands of concurrency. Reads messages in batches, so the price per message is low. Scales with the backlog.', true),
      o('batch-w', 'AWS Batch on Spot', 'batch', 20, 2000, 10, 0, 0, 'Cheapest for big offline jobs.'),
    ],
  },
  {
    type: 'auth', name: 'Sign-in', kind: 'auth', group: 'Other', role: 'service', unitLabel: '× 5,000 req/s', units: 1,
    guide: 'Signs users up and in and issues tokens (JWT) that your API checks. Do not build this yourself.',
    next: [],
    options: [o('cognito', 'Amazon Cognito', 'cognito', 5000, 30, 0, 5, 0, 'Priced per monthly active user; shown here roughly per request.', true)],
  },
  {
    type: 'cache', name: 'Cache', kind: 'cache', group: 'Data', role: 'cache', unitLabel: 'nodes', units: 2, hit: 0.9, multiAz: 'spread',
    guide: 'Keeps hot data in memory. Reads that hit the cache take ~1 ms and never touch the database; only misses go through. Usually the cheapest way to scale reads.',
    next: ['sqldb', 'nosql'],
    options: [
      o('valkey', 'ElastiCache for Valkey (r7g.large)', 'elasticache', 100000, 1, 150, 0, 0, 'Node-based, cluster mode for sharding.'),
      o('cache-sl', 'ElastiCache Serverless', 'elasticache', 1e6, 1, 0, 0.1, 90, 'No nodes to size; pay per GB and ECPU.', true),
    ],
  },
  {
    type: 'geo', name: 'Geo index', kind: 'map', group: 'Data', role: 'service', unitLabel: 'nodes', units: 2,
    guide: 'Finds things near a location fast (drivers near a rider) by bucketing positions into cells (Redis GEO, H3 hexagons).',
    next: [],
    options: [o('geo-redis', 'ElastiCache (Redis GEO / H3 cells)', 'elasticache', 80000, 2, 150, 0, 0, 'In-memory; positions expire after a few seconds.')],
  },
  {
    type: 'sqldb', name: 'SQL database', kind: 'db', group: 'Data', role: 'service', unitLabel: 'instances (primary + read replicas)', units: 1, multiAz: 'standby',
    guide: 'Relational data with joins and transactions: orders, accounts, ledgers. One primary takes writes; read replicas add read capacity. Multi-AZ adds a standby for failover.',
    next: [],
    options: [
      o('rds-pg', 'RDS for PostgreSQL (r7g.large)', 'rds', 3000, 5, 175, 0, 0, 'Simplest managed SQL.'),
      o('aurora', 'Aurora PostgreSQL (r7g.large)', 'aurora', 5000, 4, 210, 0.2, 0, 'Faster failover, up to 15 low-lag replicas, storage grows automatically.'),
      o('aurora-sl', 'Aurora Serverless v2 (per 4 ACU)', 'aurora', 2000, 5, 350, 0.2, 0, 'Scales capacity with load; units here = 4-ACU steps.'),
      o('dsql', 'Aurora DSQL', 'aurora-dsql', 20000, 8, 0, 8, 0, 'Serverless, multi-region active-active.', true),
    ],
  },
  {
    type: 'nosql', name: 'NoSQL database', kind: 'db', group: 'Data', role: 'service', unitLabel: '× 40,000 req/s table quota', units: 1,
    guide: 'Key-value / wide-column storage that scales almost without limit when you read and write by key: feeds, carts, sessions, messages, trips.',
    next: [],
    options: [
      o('dynamodb', 'DynamoDB on-demand', 'dynamodb', 40000, 5, 0, 0.4, 0, 'Pay per request; default 40,000 read/write units per second per table.', true),
      o('keyspaces', 'Amazon Keyspaces (Cassandra)', 'keyspaces', 40000, 8, 0, 1.0, 0, 'Cassandra API, serverless.', true),
    ],
  },
  {
    type: 'storage', name: 'Object storage', kind: 'storage', group: 'Data', role: 'service', unitLabel: '× 50,000 req/s', units: 1,
    guide: 'Stores files: photos, videos, backups, static sites. Practically unlimited and very durable. Put a CDN in front when users download from it.',
    next: ['queue'],
    options: [o('s3', 'Amazon S3 Standard', 's3', 50000, 30, 0, 0.5, 23, 'Fixed fee here assumes ~1 TB stored ($23); plus per request.', true)],
  },
  {
    type: 'search', name: 'Search', kind: 'search', group: 'Data', role: 'service', unitLabel: 'data nodes', units: 2,
    guide: 'Full-text and filtered search with ranking (products, posts, logs). Fed from the main database.',
    next: [],
    options: [o('opensearch', 'OpenSearch (r7g.large data nodes)', 'opensearch', 800, 20, 130, 0, 0, 'Add nodes for more queries per second.')],
  },
  {
    type: 'queue', name: 'Queue', kind: 'queue', group: 'Async', role: 'async', unitLabel: 'queues', units: 1,
    guide: 'Holds jobs so the user does not wait for slow work. The app adds a message and answers immediately; workers process it later. Absorbs spikes.',
    next: ['worker'],
    options: [o('sqs', 'Amazon SQS', 'sqs', 1e7, 8, 0, 0.4, 0, 'Practically unlimited throughput.', true)],
  },
  {
    type: 'pubsub', name: 'Pub/sub topic', kind: 'broker', group: 'Async', role: 'async', unitLabel: 'topics', units: 1, fanout: true,
    guide: 'Publishes one event to several independent consumers at once (each gets a copy): billing, email, analytics.',
    next: ['queue', 'worker'],
    options: [
      o('sns', 'Amazon SNS', 'sns', 1e7, 10, 0, 0.5, 0, 'Fan-out to SQS, Lambda, HTTP, mobile push.', true),
      o('eventbridge', 'Amazon EventBridge', 'eventbridge', 1e5, 20, 0, 1.0, 0, 'Content-based routing rules, SaaS sources.', true),
    ],
  },
  {
    type: 'stream', name: 'Event stream', kind: 'stream', group: 'Async', role: 'async', unitLabel: 'shards / partitions', units: 4, autoscale: true, fanout: true,
    guide: 'An ordered, replayable log of events (clicks, locations, transactions). Several consumers read it at their own pace.',
    next: ['worker', 'warehouse'],
    options: [
      o('kinesis', 'Kinesis Data Streams (per shard)', 'kinesis-streams', 1000, 10, 11, 0.1, 0, '1,000 records/s per shard.'),
      o('msk', 'Amazon MSK (per broker)', 'msk', 20000, 8, 160, 0, 0, 'Kafka API.'),
    ],
  },
  {
    type: 'workflow', name: 'Workflow', kind: 'service', group: 'Async', role: 'service', unitLabel: '× 10,000 starts/s', units: 1,
    guide: 'Runs multi-step processes with retries, waits and compensation (orders, payments, batch jobs).',
    next: ['worker', 'sqldb'],
    options: [
      o('sfn-express', 'Step Functions Express', 'step-functions', 10000, 30, 0, 1.0, 0, 'High-volume, short workflows.', true),
      o('sfn-standard', 'Step Functions Standard', 'step-functions', 2000, 50, 0, 125, 0, 'Long-running, exactly-once steps; priced per state transition.', true),
    ],
  },
  {
    type: 'warehouse', name: 'Analytics', kind: 'warehouse', group: 'Data', role: 'service', unitLabel: 'warehouses', units: 1,
    guide: 'Stores events and history for reports and dashboards. Not on the user’s request path.',
    next: [],
    options: [
      o('redshift-sl', 'Redshift Serverless', 'redshift-serverless', 1e7, 0, 0, 0, 400, 'Baseline estimate for daily reporting workloads.', true),
      o('athena', 'S3 + Athena', 'athena', 1e7, 0, 0, 0, 60, 'Pay per TB scanned.', true),
    ],
  },
  {
    type: 'ml', name: 'AI / ML model', kind: 'ai', group: 'Other', role: 'service', unitLabel: 'endpoints / quota units', units: 1,
    guide: 'Scores or generates: fraud risk, recommendations, ranking, chat answers. Slow compared with a database, so keep it off hot paths or cache results.',
    next: [],
    options: [
      o('bedrock', 'Bedrock model (LLM)', 'bedrock', 200, 1500, 0, 2000, 0, 'Roughly $2 per 1,000 requests of ~1k tokens.', true),
      o('sagemaker', 'SageMaker endpoint (ml.g5.xlarge)', 'sagemaker', 50, 60, 1000, 0, 0, 'Your own model on a GPU instance.'),
      o('fraud-model', 'Fraud model on SageMaker (CPU)', 'sagemaker', 500, 25, 250, 0, 0, 'Small tabular model: fast scoring.'),
    ],
  },
  {
    type: 'notify', name: 'Notifications', kind: 'mail', group: 'Other', role: 'service', unitLabel: '× 10,000/s', units: 1,
    guide: 'Push notifications, email and SMS to users.',
    next: [],
    options: [
      o('push', 'SNS mobile push / End User Messaging', 'end-user-messaging', 10000, 50, 0, 0.5, 0, 'Push is cheap; SMS is priced per message by country.', true),
      o('ses', 'Amazon SES (email)', 'ses', 10000, 100, 0, 100, 0, '$0.10 per 1,000 emails.', true),
    ],
  },
  {
    type: 'external', name: 'External API', kind: 'external', group: 'Other', role: 'service', unitLabel: '× 100 req/s rate limit', units: 10,
    guide: 'Something you do not control: a card network, UPI switch, bank, SMS provider or partner API. Slow, rate-limited and sometimes down, so call it with timeouts, retries and idempotency keys.',
    next: [],
    options: [
      o('card-network', 'Card network / UPI switch', undefined, 100, 400, 0, 0, 0, 'Fees are per transaction (MDR), not shown here.'),
      o('partner-api', 'Partner API', undefined, 100, 250, 0, 0, 0, 'Rate limit = units × 100 req/s.'),
    ],
  },
  {
    type: 'cicd', name: 'CI/CD pipeline', kind: 'ci', group: 'Other', role: 'passive', unitLabel: 'pipelines', units: 1,
    guide: 'Builds, tests and deploys every change automatically. Not on the request path, but it is how new versions reach production safely.',
    next: [],
    options: [
      o('gha', 'GitHub Actions', undefined, 1e9, 0, 0, 0, 10, 'Per build minute; free tier for public repos.', true),
      o('codepipeline', 'AWS CodePipeline + CodeBuild', 'codepipeline', 1e9, 0, 0, 0, 15, 'Per pipeline and build minute.', true),
    ],
  },
  {
    type: 'monitor', name: 'Monitoring', kind: 'monitor', group: 'Other', role: 'passive', unitLabel: 'accounts', units: 1,
    guide: 'Metrics, logs, traces and alarms for everything. It does not sit on the request path, but without it you are blind when something breaks.',
    next: [],
    options: [o('cloudwatch', 'Amazon CloudWatch', 'cloudwatch', 1e9, 0, 0, 0, 80, 'Rough baseline for metrics, logs and alarms.', true)],
  },
];

export const BLOCK = new Map(BLOCKS.map((b) => [b.type, b]));

export function blockOf(type: string): Block {
  const b = BLOCK.get(type);
  if (!b) throw new Error(`unknown block type ${type}`);
  return b;
}

export function optionOf(type: string, option?: string): BlockOption {
  const b = blockOf(type);
  return b.options.find((x) => x.id === option) ?? b.options[0];
}
