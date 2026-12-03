import { flowLab } from './flow';
import type { CloudService, Fit, ServiceDef } from './types';

export interface CloudCategory {
  id: string;
  name: string;
  icon: string;
  /** How to choose between the services in this category. */
  guide: string;
}

export const CLOUD_CATEGORIES: CloudCategory[] = [
  { id: 'compute', name: 'Compute', icon: '🖥️', guide: 'Start with the least you have to manage. Short event-driven code → Lambda. A web app or API in a container → ECS on Fargate (or App Runner while it lasts). You need Kubernetes or its ecosystem → EKS. Full control of the OS, GPUs, licensing or long-running stateful software → EC2. A tiny site with a fixed monthly price → Lightsail. Big batch or HPC jobs → Batch or Parallel Computing Service.' },
  { id: 'containers', name: 'Containers', icon: '🐳', guide: 'ECR stores images for everything. ECS is the simplest AWS-native orchestrator; run it on Fargate to avoid servers. EKS gives standard Kubernetes when you need portability, Helm charts or operators, at the cost of more moving parts. ROSA is for teams already standardized on OpenShift.' },
  { id: 'storage', name: 'Storage', icon: '🪣', guide: 'Files, media, backups, data lakes → S3 (pick the storage class by access frequency). A disk for one EC2 instance or database → EBS. A shared POSIX file system for many servers → EFS. Windows shares, NetApp features, HPC scratch → the matching FSx. On-premises apps that need cloud storage → Storage Gateway. Protect it all with AWS Backup.' },
  { id: 'databases', name: 'Databases', icon: '🗄️', guide: 'Relational data with joins and transactions → RDS (simplest) or Aurora (faster failover, more scale). Key-value at any scale with predictable latency → DynamoDB. Caching → ElastiCache; a durable Redis-compatible primary store → MemoryDB. Graphs → Neptune, documents with MongoDB APIs → DocumentDB, time series → Timestream, Cassandra → Keyspaces. Multi-region active-active SQL → Aurora DSQL.' },
  { id: 'networking', name: 'Networking & content delivery', icon: '🌐', guide: 'Everything lives in a VPC. Put ALB in front of web servers, NLB for TCP/UDP or extreme throughput, CloudFront in front of anything users download. Route 53 for DNS and failover. API Gateway for managed REST/WebSocket APIs. Connect VPCs with Transit Gateway (many) or peering (few), services privately with PrivateLink or VPC Lattice, and data centres with VPN (quick) or Direct Connect (dedicated).' },
  { id: 'security', name: 'Security, identity & compliance', icon: '🔐', guide: 'IAM controls who can call which AWS API; IAM Identity Center gives your workforce single sign-on. Cognito signs in your app’s customers. KMS manages encryption keys, Secrets Manager stores passwords and API keys, ACM issues TLS certificates. WAF and Shield protect public endpoints. Turn on GuardDuty, Security Hub and Inspector in every account; Macie for sensitive data in S3.' },
  { id: 'integration', name: 'Application integration', icon: '🔗', guide: 'One consumer working through jobs → SQS. Fan out one event to many subscribers → SNS. Route events by content between services and SaaS → EventBridge. Multi-step workflows with retries and waits → Step Functions. Existing apps speaking JMS/AMQP/MQTT → Amazon MQ. Ordered, replayable high-volume streams → Kinesis or MSK (see Analytics).' },
  { id: 'analytics', name: 'Analytics', icon: '📊', guide: 'Ad-hoc SQL on files in S3 → Athena. A data warehouse for BI at scale → Redshift (Serverless for spiky use). ETL and the data catalog → Glue; permissions on the lake → Lake Formation. Real-time streams → Kinesis Data Streams or MSK, delivery to S3/warehouses → Firehose, stream processing → Managed Flink. Search and log analytics → OpenSearch. Dashboards → Quick (QuickSight). Big Spark/Hadoop clusters → EMR.' },
  { id: 'ml', name: 'AI & machine learning', icon: '🧠', guide: 'Generative AI with ready models → Bedrock (agents in production → Bedrock AgentCore). Train or host your own models → SageMaker AI. Common tasks without ML expertise use the purpose-built APIs: Rekognition (images/video), Textract (documents), Transcribe (speech → text), Polly (text → speech), Translate, Comprehend (text analysis), Lex (chatbots), Personalize (recommendations). Assistants: Amazon Q, Kiro.' },
  { id: 'management', name: 'Management & governance', icon: '🧭', guide: 'Multiple accounts → Organizations with Control Tower guardrails. Infrastructure as code → CloudFormation or CDK. Monitoring → CloudWatch (plus Managed Prometheus/Grafana for open-source stacks). Audit → CloudTrail; resource compliance → Config. Patch and run commands on fleets → Systems Manager. Cost and best-practice checks → Trusted Advisor, Compute Optimizer, Well-Architected Tool.' },
  { id: 'devtools', name: 'Developer tools', icon: '🔧', guide: 'Build and test → CodeBuild; release pipeline → CodePipeline; deployments with rollback → CodeDeploy; private package registry → CodeArtifact. Many teams use GitHub/GitLab for source and CI and only CodeDeploy or nothing from this list. Tracing → X-Ray (or CloudWatch Application Signals). Chaos experiments → Fault Injection Service. AI help → Q Developer, Kiro.' },
  { id: 'frontend', name: 'Front-end web & mobile', icon: '📱', guide: 'Host a web/mobile front end with auth, data and CI built in → Amplify. A managed GraphQL API with real-time subscriptions → AppSync. Test on real phones → Device Farm. Maps, places and geofences → Location Service.' },
  { id: 'migration', name: 'Migration & transfer', icon: '🚚', guide: 'Find what you run → Application Discovery Service. Move servers as they are (rehost) → Application Migration Service (MGN). Move databases with minimal downtime → DMS. Copy files continuously → DataSync; offer SFTP/FTPS to partners → Transfer Family; ship petabytes offline → Snow Family. Modernize code with AI → AWS Transform.' },
  { id: 'iot', name: 'Internet of Things', icon: '📟', guide: 'Connect devices and route their messages → IoT Core (MQTT). Manage fleets and updates → Device Management; audit security → Device Defender. Run code on the device or gateway → Greengrass (firmware on microcontrollers → FreeRTOS). Industrial equipment data → SiteWise; digital twins → TwinMaker; vehicle data → FleetWise.' },
  { id: 'media', name: 'Media services', icon: '🎬', guide: 'File-based transcoding → MediaConvert. Live channels → MediaLive, packaged for players by MediaPackage, delivered by CloudFront. Reliable live video transport between sites → MediaConnect. Server-side ad insertion → MediaTailor. Interactive low-latency streams (live shopping, gaming) → IVS.' },
  { id: 'euc', name: 'End-user computing', icon: '💼', guide: 'Full cloud desktops → WorkSpaces Personal; stream single applications → WorkSpaces Applications (AppStream 2.0); secure browser access to internal web apps → WorkSpaces Secure Browser.' },
  { id: 'business', name: 'Business applications', icon: '📞', guide: 'Contact centre → Amazon Connect. Transactional and marketing email → SES. SMS/voice/push → AWS End User Messaging (replacing Pinpoint). Add audio/video calls to your app → Chime SDK. Connect SaaS apps for security and productivity → AppFabric.' },
  { id: 'cost', name: 'Cloud financial management', icon: '💵', guide: 'See and forecast spend → Cost Explorer; alert before overspending → Budgets; detailed line items → Cost and Usage Report / Data Exports. Commit to save → Savings Plans (flexible) or Reserved Instances. Resell or show back costs → Billing Conductor.' },
  { id: 'specialized', name: 'Games, quantum, satellite & more', icon: '🛰️', guide: 'Dedicated game servers with matchmaking → GameLift. Quantum computing experiments → Braket. Satellite data downlink → Ground Station. Blockchain networks → Managed Blockchain. Outsourced operations → AWS Managed Services.' },
  { id: 'other', name: 'Azure & Google Cloud only', icon: '☁️', guide: 'Services from Microsoft Azure and Google Cloud with no direct AWS twin, or with a different model worth knowing. Each entry lists the closest AWS option and what you gain or lose by choosing one over the other.' },
];

const CAT_NAME = new Map(CLOUD_CATEGORIES.map((c) => [c.id, c.name]));

const toList = (s?: string) =>
  (s ?? '')
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean);

export function buildService(def: ServiceDef): CloudService {
  const fit = def.fit && /^[gar]{3}$/.test(def.fit) ? (def.fit.split('') as [Fit, Fit, Fit]) : null;
  const alts = toList(def.alts).map((a) => {
    const i = a.indexOf(':');
    return i > 0 ? { name: a.slice(0, i).trim(), effect: a.slice(i + 1).trim() } : { name: a, effect: '' };
  });
  const cat = CAT_NAME.get(def.cat);
  if (!cat) throw new Error(`${def.id}: unknown category ${def.cat}`);
  const short = def.name
    .replace(/^(Amazon|AWS|Azure|Google Cloud|Google)\s+/, '')
    .replace(/\s*\(.*?\)/g, '')
    .replace(/[,@[\]/]/g, ' ')
    .trim();
  const flow = def.flow ?? {
    nodes: `app=Your app(server), svc=${short}(service)`,
    scenarios: { [`Use ${short}`]: [`app<>svc API request / result :: ${def.what}`] },
  };
  const lab = def.deep ? { ...def.deep, id: `cloud-${def.id}`, category: cat } : flowLab(`cloud-${def.id}`, def.name, cat, def.what, flow);
  return {
    id: def.id,
    name: def.name,
    provider: def.provider ?? 'aws',
    cat: def.cat,
    what: def.what,
    use: toList(def.use),
    avoid: toList(def.avoid),
    fit,
    ops: def.ops ?? null,
    why: def.why ?? '',
    price: def.price ?? '',
    alts,
    az: def.az,
    gcp: def.gcp,
    aws: def.aws,
    status: def.status ?? 'ga',
    note: def.note,
    lab,
    deep: !!def.deep,
  };
}
