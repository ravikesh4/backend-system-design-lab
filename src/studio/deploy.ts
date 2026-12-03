import { optionOf } from './blocks';
import { peakRps, type DNode, type Design } from './sim';
import { fmtN } from './trace';

export interface DeployPhase {
  title: string;
  steps: string[];
  /** Commands to copy, shown as code. */
  code?: string;
}

const NEEDS_VPC = new Set(['sqldb', 'cache', 'search', 'geo']);

/** A step-by-step plan for putting a design on AWS, built from the blocks it contains. */
export function deployPlan(d: Design): DeployPhase[] {
  const has = (type: string) => d.nodes.some((n) => n.type === type);
  const of = (type: string) => d.nodes.filter((n) => n.type === type);
  const opt = (n: DNode) => optionOf(n.type, n.option).id;
  const servers = d.nodes.filter((n) => (n.type === 'compute' || n.type === 'worker') && !['lambda', 'lambda-w'].includes(opt(n)));
  const vpc = servers.length > 0 || d.nodes.some((n) => NEEDS_VPC.has(n.type) || (n.type === 'stream' && opt(n) === 'msk'));
  const staticOnly = has('storage') && has('cdn') && !has('compute') && !has('worker');
  const phases: DeployPhase[] = [];

  const base = ['Describe everything as code (AWS CDK, CloudFormation or Terraform), so the whole design can be reviewed, recreated and changed safely.', 'Use separate AWS accounts for development and production (AWS Organizations), and turn on CloudTrail and billing alarms in both.'];
  if (vpc) base.push('Create a VPC across 2 or 3 Availability Zones: public subnets for load balancers, private subnets for servers and databases, and VPC endpoints (or a NAT gateway) for outbound calls.');
  phases.push({ title: 'Foundation', steps: base });

  const data: string[] = [];
  for (const n of of('storage')) data.push(`${n.label ?? 'S3 bucket'}: create the bucket with Block Public Access on, versioning and default encryption.${has('cdn') ? ' Only CloudFront may read it (Origin Access Control).' : ''}`);
  for (const n of of('sqldb')) {
    const o = optionOf(n.type, n.option);
    data.push(`${n.label ?? 'SQL database'}: create ${o.name} in private subnets${n.multiAz ? ' with a Multi-AZ standby' : ''}${n.units > 1 ? ` and ${n.units - 1} read replica${n.units > 2 ? 's' : ''}` : ''}. Keep the password in Secrets Manager and run schema migrations from the pipeline.`);
  }
  for (const n of of('nosql')) data.push(`${n.label ?? 'NoSQL table'}: create the ${opt(n) === 'keyspaces' ? 'Keyspaces keyspace and tables' : 'DynamoDB table in on-demand mode'}. Choose keys from how you read the data (for example partition key = userId).`);
  for (const n of [...of('cache'), ...of('geo')]) data.push(`${n.label ?? 'Cache'}: create the ElastiCache cluster in private subnets. The app reads the cache first and falls back to the database (cache-aside), with a TTL on every key.`);
  for (const n of of('search')) data.push(`${n.label ?? 'Search'}: create the OpenSearch domain and keep it in sync from the database through change events.`);
  if (data.length) phases.push({ title: 'Data', steps: data });

  const code: string[] = [];
  for (const n of [...of('compute'), ...of('worker')]) {
    const name = n.label ?? 'Service';
    const o = opt(n);
    if (o === 'lambda') code.push(`${name}: package the code as Lambda functions (zip or container image). Set memory, timeout and reserved concurrency.`);
    else if (o === 'lambda-w') code.push(`${name}: a Lambda function with an event source mapping on the queue or stream (batch size, partial batch failures, a dead-letter queue).`);
    else if (o === 'batch-w') code.push(`${name}: an AWS Batch compute environment on Spot, a job queue and a job definition with your container image.`);
    else if (o === 'eks') code.push(`${name}: create the EKS cluster, deploy with Helm or manifests, use the AWS Load Balancer Controller for ingress and Karpenter to add nodes.`);
    else if (o === 'ec2') code.push(`${name}: bake an AMI (or use user data) and run it in an Auto Scaling group spread over the Availability Zones.`);
    else code.push(`${name}: build a Docker image, push it to Amazon ECR and run it as an ECS service on Fargate with at least ${Math.max(2, n.units)} tasks${n.autoscale ? `, scaling up to ${n.maxUnits ?? 'the max'} on CPU or requests per task` : ''}${n.type === 'worker' ? ', scaled on queue depth' : ''}.`);
  }
  for (const n of of('workflow')) code.push(`${n.label ?? 'Workflow'}: define the Step Functions state machine with retries, timeouts and a catch for every step.`);
  for (const n of of('ml')) code.push(opt(n) === 'bedrock' ? `${n.label ?? 'Model'}: enable model access in Bedrock, call it with a timeout and stream responses to the user.` : `${n.label ?? 'Model'}: deploy the model to a SageMaker endpoint with autoscaling on invocations per instance.`);
  for (const n of of('external')) code.push(`${n.label ?? 'External API'}: keep its credentials in Secrets Manager; call it with timeouts, retries with backoff, idempotency keys and a circuit breaker.`);
  if (code.length) phases.push({ title: 'Code', steps: code });

  const async: string[] = [];
  for (const n of of('queue')) async.push(`${n.label ?? 'Queue'}: create the SQS queue with a dead-letter queue (after about 5 failed receives) and a visibility timeout longer than one job takes.`);
  for (const n of of('pubsub')) async.push(opt(n) === 'eventbridge' ? `${n.label ?? 'Events'}: create an EventBridge bus with one rule per consumer.` : `${n.label ?? 'Topic'}: create the SNS topic and subscribe each consumer’s SQS queue, with filter policies where a consumer needs only some events.`);
  for (const n of of('stream')) async.push(opt(n) === 'msk' ? `${n.label ?? 'Stream'}: create the MSK cluster and its topics with replication factor 3.` : `${n.label ?? 'Stream'}: create the Kinesis stream (on-demand, or ${n.units} shards). The partition key decides ordering, for example per user or per city.`);
  for (const n of of('notify')) async.push(opt(n) === 'ses' ? `${n.label ?? 'Email'}: verify your domain in SES (DKIM) and request production access.` : `${n.label ?? 'Push'}: register APNs and FCM credentials for mobile push.`);
  if (async.length) phases.push({ title: 'Queues and events', steps: async });

  const front: string[] = [];
  for (const n of of('auth')) front.push(`${n.label ?? 'Sign-in'}: create a Cognito user pool and app client. APIs check its tokens (JWT).`);
  for (const n of of('lb')) front.push(`${n.label ?? 'Load balancer'}: create an ${opt(n) === 'nlb' ? 'NLB' : 'Application Load Balancer'} in the public subnets with an HTTPS listener (free certificate from ACM) and a health check on /health.`);
  for (const n of of('apigw')) front.push(`${n.label ?? 'API'}: create an API Gateway ${opt(n) === 'rest-api' ? 'REST' : 'HTTP'} API with routes to your code, a JWT authorizer and throttling limits.`);
  for (const n of of('ws')) front.push(opt(n) === 'iot-core' ? `${n.label ?? 'Real-time'}: set up IoT Core with one certificate or token per device and topic rules into the stream.` : `${n.label ?? 'Real-time'}: create the WebSocket API with $connect and $disconnect routes, and store connection ids.`);
  for (const n of of('waitroom')) front.push(`${n.label ?? 'Waiting room'}: deploy the Virtual Waiting Room on AWS solution in front of the busy paths. Set the admit rate from a load test, not a guess.`);
  for (const n of of('waf')) front.push(`${n.label ?? 'Firewall'}: attach AWS WAF with the managed rule groups (common attacks, known bad inputs, bot control) and a rate limit per IP.`);
  for (const n of of('cdn')) front.push(opt(n) === 'own-cdn' ? `${n.label ?? 'CDN'}: an own CDN means building appliances and placing them inside ISPs (Netflix Open Connect). Most teams use CloudFront instead.` : `${n.label ?? 'CloudFront'}: create the distribution with ${has('storage') ? 'the S3 bucket' : ''}${has('storage') && (has('lb') || has('apigw')) ? ' and ' : ''}${has('lb') ? 'the load balancer' : has('apigw') ? 'the API' : ''} as origins. Cache static files for a long time and do not cache /api/*.`);
  for (const n of of('dns')) front.push(`${n.label ?? 'DNS'}: create a Route 53 hosted zone and alias records to ${has('cdn') ? 'CloudFront' : has('lb') ? 'the load balancer' : 'your entry point'}. Certificates for CloudFront must be requested in us-east-1.`);
  if (!has('dns') && (has('cdn') || has('lb') || has('apigw'))) front.push('Point your domain at the entry point (Route 53 alias record or your DNS provider) and request a certificate in ACM.');
  if (front.length) phases.push({ title: 'Front door', steps: front });

  const rel: string[] = [];
  const ci = of('cicd')[0];
  const ciName = ci && opt(ci) === 'codepipeline' ? 'CodePipeline + CodeBuild' : 'GitHub Actions';
  rel.push(ci ? `${ci.label ?? ciName}: on every push run the tests, build, then deploy. Use OIDC federation so the pipeline gets short-lived AWS credentials instead of stored keys.` : 'Add a pipeline (GitHub Actions or CodePipeline) so every change is tested and deployed the same way. The CI/CD block shows it in the design.');
  if (has('compute')) rel.push('Roll out gradually: ECS rolling or blue/green deployments with CodeDeploy, Lambda aliases with traffic shifting. Roll back automatically when alarms fire.');
  rel.push(`Before launch, load test at the peak this studio estimates (${fmtN(peakRps(d.traffic))} requests/s) with k6 or Distributed Load Testing on AWS, then set autoscaling limits from what you measured.`);
  phases.push({
    title: 'Release',
    steps: rel,
    code: staticOnly
      ? '# build and publish a static site\nnpm run build\naws s3 sync dist/ s3://my-site-bucket --delete\naws cloudfront create-invalidation --distribution-id E123EXAMPLE --paths "/index.html"'
      : has('compute') && servers.some((n) => opt(n) === 'fargate')
        ? '# build, push and roll out a container on ECS\ndocker build -t app .\naws ecr get-login-password | docker login --username AWS --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com\ndocker tag app:latest 123456789012.dkr.ecr.us-east-1.amazonaws.com/app:v42\ndocker push 123456789012.dkr.ecr.us-east-1.amazonaws.com/app:v42\naws ecs update-service --cluster prod --service app --force-new-deployment'
        : d.nodes.some((n) => opt(n) === 'lambda')
          ? '# deploy Lambda functions with AWS SAM\nsam build\nsam deploy --stack-name app --capabilities CAPABILITY_IAM'
          : undefined,
  });

  phases.push({
    title: 'Watch it',
    steps: [
      has('monitor') ? 'CloudWatch: dashboards and alarms on error rate, p99 latency, queue age, database CPU and connections. Add tracing (X-Ray or OpenTelemetry) to follow one request across services.' : 'Add monitoring (CloudWatch): alarms on error rate, latency and queue age. Without it you learn about outages from users.',
      'Set an AWS Budget with alerts. The cost estimate here is a starting point; real bills depend on data transfer, storage and discounts.',
    ],
  });
  return phases;
}
