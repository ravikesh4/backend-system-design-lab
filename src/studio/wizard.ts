import { blockOf } from "./blocks";
import { simulate, type DNode, type Design } from "./sim";
import { TEMPLATES, templateDesign } from "./templates";

export interface Question {
  id: string;
  text: string;
  help: string;
  options: { value: string; label: string; hint?: string }[];
}

export const QUESTIONS: Question[] = [
  {
    id: "build",
    text: "What do you want to build?",
    help: "Pick the closest match. The design starts from a proven pattern for that kind of product.",
    options: [
      {
        value: "static-site",
        label: "A website or blog (mostly static pages)",
      },
      {
        value: "three-tier",
        label: "A web app or API (SaaS, admin panel, mobile backend)",
      },
      { value: "ecommerce", label: "An online store" },
      { value: "instagram", label: "A social app with a feed" },
      { value: "netflix", label: "Video streaming" },
      { value: "chat", label: "Real-time chat" },
      { value: "ride", label: "Ride-hailing or delivery tracking" },
      { value: "payments", label: "A payment gateway" },
      { value: "banking", label: "Banking / ledger" },
      { value: "irctc", label: "Ticket booking with sudden rushes" },
      { value: "url", label: "A URL shortener or simple high-read API" },
    ],
  },
  {
    id: "dau",
    text: "How many people will use it per day?",
    help: "Daily active users. Start realistic: you can test bigger numbers later.",
    options: [
      { value: "1000", label: "About 1,000 (just launched)" },
      { value: "100000", label: "About 100,000 (growing)" },
      { value: "1000000", label: "About 1 million" },
      { value: "20000000", label: "20 million or more (very large)" },
    ],
  },
  {
    id: "pattern",
    text: "What does traffic look like?",
    help: "Spikes decide how much spare capacity you need.",
    options: [
      { value: "steady", label: "Fairly steady through the day" },
      {
        value: "daily",
        label: "Busy evenings / office hours (about 3× the average)",
      },
      {
        value: "flash",
        label: "Huge rushes: sales, ticket openings, live events (10× or more)",
      },
    ],
  },
  {
    id: "priority",
    text: "What matters most?",
    help: "Every design trades cost, speed and resilience.",
    options: [
      { value: "cost", label: "Lowest cost" },
      { value: "balanced", label: "Balanced" },
      { value: "resilience", label: "Never go down, fastest responses" },
    ],
  },
  {
    id: "team",
    text: "How experienced is your team with operations?",
    help: "Less experience → more managed and serverless services.",
    options: [
      {
        value: "beginner",
        label: "Beginner: we want AWS to run as much as possible",
      },
      { value: "some", label: "Some experience with containers" },
      {
        value: "pro",
        label: "Experienced: we run Kubernetes and tune servers",
      },
    ],
  },
  {
    id: "deploy",
    text: "How do you want to run your code?",
    help: "Not sure? Let the guide choose from your answers above.",
    options: [
      { value: "auto", label: "Choose for me" },
      { value: "lambda", label: "Serverless functions (AWS Lambda)" },
      {
        value: "fargate",
        label: "Containers without servers (ECS on Fargate)",
      },
      { value: "eks", label: "Kubernetes (EKS)" },
      { value: "ec2", label: "Virtual machines (EC2)" },
    ],
  },
];

export type Answers = Record<string, string>;

export const DEFAULT_ANSWERS: Answers = {
  build: "three-tier",
  dau: "100000",
  pattern: "daily",
  priority: "balanced",
  team: "beginner",
  deploy: "auto",
};

/** Turns answers into a design plus the reasons for each decision. */
export function designFromAnswers(a: Answers): {
  design: Design;
  why: string[];
} {
  const t = TEMPLATES.find((x) => x.id === a.build) ?? TEMPLATES[1];
  const d = templateDesign(t);
  const why: string[] = [`Started from the "${t.name}" pattern: ${t.summary}`];
  const dau = Number(a.dau) || 100000;
  const pattern = a.pattern ?? "daily";
  const peak = pattern === "steady" ? 1.5 : 3;
  const spike = pattern === "flash" ? Math.max(10, t.traffic.spike) : 1;
  d.traffic = { dau, rpu: t.traffic.rpu, peak, spike };
  why.push(
    `Traffic: ${dau.toLocaleString()} daily users × ${t.traffic.rpu} requests each, peak ${peak}× the average${spike > 1 ? `, and ${spike}× during rushes` : ""}.`,
  );

  // compute choice
  let deploy = a.deploy;
  if (!deploy || deploy === "auto") {
    if (a.team === "beginner") deploy = dau <= 1000000 ? "lambda" : "fargate";
    else if (a.team === "pro" && dau >= 1000000) deploy = "eks";
    else deploy = "fargate";
    why.push(
      deploy === "lambda"
        ? "Code runs on Lambda: nothing to manage and you pay only per request, ideal for a beginner team at this size."
        : deploy === "eks"
          ? "Code runs on Kubernetes (EKS): your team already knows it, and at this scale its flexibility pays for the extra operations work."
          : "Code runs in containers on ECS Fargate: no servers to patch, predictable cost at steady load, and easy to scale.",
    );
  } else
    why.push(
      `Code runs on ${deploy === "lambda" ? "Lambda" : deploy === "eks" ? "EKS" : deploy === "ec2" ? "EC2" : "ECS Fargate"}, as you chose.`,
    );
  for (const n of d.nodes) {
    if (n.type === "compute") {
      n.option = deploy;
      // Keep labels such as "App (ECS Fargate)" in step with the chosen runtime.
      if (n.label && /\((ECS|EC2|EKS|Lambda|Fargate)[^)]*\)$/.test(n.label))
        n.label = n.label.replace(
          /\s*\([^)]*\)$/,
          ` (${deploy === "lambda" ? "Lambda" : deploy === "eks" ? "EKS" : deploy === "ec2" ? "EC2" : "ECS Fargate"})`,
        );
      if (deploy === "lambda") {
        n.units = 1;
        n.autoscale = false;
      }
    }
    if (n.type === "worker" && deploy === "lambda") n.option = "lambda-w";
  }
  if (deploy === "lambda") {
    for (const n of d.nodes)
      if (n.type === "lb") {
        n.type = "apigw";
        n.option = "http-api";
        n.label = "API Gateway";
        n.units = 1;
      }
    if (d.nodes.some((n) => n.type === "apigw"))
      why.push(
        "With Lambda, an API Gateway replaces the load balancer: it is billed per request and has no idle cost.",
      );
  }

  // database choice
  for (const n of d.nodes)
    if (n.type === "sqldb") {
      if (a.priority === "cost" && dau <= 100000) {
        n.option = "rds-pg";
        n.units = 1;
        why.push(
          `${n.label ?? "The SQL database"} uses RDS PostgreSQL: the cheapest managed SQL option at this size.`,
        );
      } else if (dau >= 1000000 || a.priority === "resilience") {
        n.option = "aurora";
        n.units = Math.max(n.units, 2);
        why.push(
          `${n.label ?? "The SQL database"} uses Aurora with a read replica: faster failover and more read capacity.`,
        );
      }
      n.multiAz = a.priority !== "cost" || dau >= 100000;
      if (!n.multiAz)
        why.push(
          "Multi-AZ is off to save money. Turn it on before real customers depend on it.",
        );
    }

  // resilience and size
  for (const n of d.nodes) {
    const b = blockOf(n.type);
    if (
      (n.type === "compute" || n.type === "cache" || n.type === "worker") &&
      n.option !== "lambda" &&
      n.option !== "lambda-w"
    ) {
      n.units = Math.max(
        a.priority === "resilience" ? 3 : 2,
        Math.min(n.units, Math.ceil(dau / 200000) + 1),
      );
      n.autoscale = b.autoscale ?? n.autoscale;
    }
  }
  if (a.priority === "resilience")
    why.push(
      "At least 3 units of each server type, spread over 3 Availability Zones, so losing one zone still leaves two-thirds capacity.",
    );

  // rush protection
  const hasGate = d.nodes.some((n) => n.type === "waitroom");
  if (
    pattern === "flash" &&
    !hasGate &&
    ["ecommerce", "three-tier", "irctc"].includes(t.id)
  ) {
    const entry =
      d.edges.find(
        (e) =>
          e.from === "users" &&
          ["lb", "apigw"].includes(
            d.nodes.find((n) => n.id === e.to)?.type ?? "",
          ),
      ) ??
      d.edges.find(
        (e) =>
          d.nodes.find((n) => n.id === e.from)?.type === "cdn" &&
          ["lb", "apigw"].includes(
            d.nodes.find((n) => n.id === e.to)?.type ?? "",
          ),
      );
    if (entry) {
      const gate: DNode = {
        id: "wr",
        type: "waitroom",
        label: "Waiting room",
        x: Math.max(0, (d.nodes.find((n) => n.id === entry.to)!.x ?? 50) - 12),
        y: 92,
        units: 20,
      };
      d.nodes.push(gate);
      d.edges = d.edges
        .filter((e) => e !== entry)
        .concat([
          { id: "wr-in", from: entry.from, to: "wr", share: entry.share },
          { id: "wr-out", from: "wr", to: entry.to, share: 1 },
        ]);
      why.push(
        "Added a waiting room before the load balancer: during rushes it admits users at a rate the back end can handle and queues the rest fairly.",
      );
    }
  }

  // CDN choice for streaming
  for (const n of d.nodes)
    if (n.type === "cdn" && n.option === "own-cdn" && dau < 20000000) {
      n.option = "cloudfront";
      n.label = "CloudFront";
      why.push(
        "Video is served through CloudFront. Building your own CDN appliances like Netflix only pays off at a scale of tens of millions of viewers.",
      );
    }
  if (!d.nodes.some((n) => n.type === "monitor")) {
    d.nodes.push({
      id: "mon",
      type: "monitor",
      label: "CloudWatch",
      x: 0,
      y: 4,
      units: 1,
    });
    why.push("Monitoring (CloudWatch) is included from day one.");
  }
  size(d, why);
  d.name = `My ${t.name.split(":")[0].toLowerCase()}`;
  return { design: d, why };
}

/**
 * Sizes the design for the traffic: raises autoscaling limits, quotas, replicas and
 * partner limits until nothing on the request path is overloaded. A guided design
 * should handle the traffic the user described; testing beyond it is up to them.
 */
function size(d: Design, why: string[]) {
  const changed = new Set<string>();
  for (let round = 0; round < 6; round++) {
    const r = simulate(d);
    const over = d.nodes.filter((n) => r.nodes[n.id]?.status === 'over' || (r.nodes[n.id]?.backlog ?? 0) > 0);
    if (!over.length) break;
    for (const n of over) {
      const res = r.nodes[n.id];
      const b = blockOf(n.type);
      const opt = b.options.find((o) => o.id === n.option) ?? b.options[0];
      const need = Math.ceil(res.load / (opt.perUnit * 0.7));
      if (b.role === 'gate') continue;
      if (n.autoscale && !opt.serverless) n.maxUnits = Math.max(n.maxUnits ?? 0, need);
      else n.units = Math.max(n.units, opt.serverless ? Math.ceil(res.load / opt.perUnit / 0.8) : need);
      changed.add(n.label ?? b.name);
    }
  }
  if (changed.size) why.push(`Sized for your traffic: raised capacity, quotas or autoscaling limits for ${[...changed].join(', ')}. Raise the traffic in the editor to see where it breaks next.`);
}
