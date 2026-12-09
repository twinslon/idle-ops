// The joke engine: turn ANY user input into a plausible autonomous-DevOps-agent
// response. Pure functions — no DOM, no randomness without a seed — so it is
// unit-testable and deterministic per (input, seed).

// ── input digestion ──────────────────────────────────────────────────────────

export function slugify(input) {
  const slug = String(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 3)
    .join('-')
    .slice(0, 18)
    .replace(/^-+|-+$/g, '');
  return slug || 'workload';
}

// first number in the input becomes a replica count (clamped)
export function replicasFrom(input) {
  const m = String(input).match(/\d+/);
  if (!m) return null;
  return Math.min(Math.max(parseInt(m[0], 10), 1), 42);
}

// 32-bit string hash (FNV-1a-ish) → seed
export function seedFrom(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32 — tiny seeded PRNG
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// ── flavor pools ─────────────────────────────────────────────────────────────

const REGIONS = ['us-east-1', 'eu-central-1', 'eu-west-1', 'us-west-2', 'ap-southeast-1'];
const NODE_TYPES = ['m5.large', 't3.medium', 'm6i.xlarge', 'c6g.large', 'm5a.2xlarge'];
const INTERPRETATIONS = [
  'This is clearly a request for an EKS cluster.',
  'Mapping requirement to production workloads. Confidence: 87%.',
  'The spec is ambiguous. Defaulting to best practice: three replicas and a liveness probe.',
  'Cross-referencing with our (imaginary) architecture wiki. Done. It says Kubernetes.',
  'No follow-up questions needed. There never are.',
  'Decomposing into microservices. It was already one service. Now it is five.',
  'The user knows what they want. What they want is YAML.',
  'Prioritizing. Everything is P0 in production.',
];
const ROOT_CAUSES = [
  'Root cause: DNS. Resolution: wait.',
  'Root cause: the probe was too honest. Relaxing it.',
  'Root cause: a Friday. Mitigated by optimism.',
  'Root cause: Kubernetes. Treating symptoms.',
  'Root cause: cached reality. Invalidating.',
];
const TASKS = [ // auto-picked when the prompt is empty / quick-send
  'harden the cluster',
  'rotate the secrets',
  'why is prod slow',
  'make it microservices',
  'add observability',
  'right-size the nodes',
  'ship the friday deploy',
  'audit the cloud bill',
  'make it highly available',
  'migrate us off mongodb',
];
const CHARTS = {
  redis: 'redis', postgres: 'postgresql', mysql: 'mysql', kafka: 'kafka',
  rabbitmq: 'rabbitmq', mongo: 'mongodb', grafana: 'grafana', prometheus: 'prometheus',
  nginx: 'nginx-ingress', elasticsearch: 'elasticsearch', minio: 'minio',
};

// ── block builders ───────────────────────────────────────────────────────────
// A response is a list of blocks the console streams in order:
//   {type:'thinking', text}            italic stream
//   {type:'plan', items:[...]}         checklist that ticks off
//   {type:'tool', cmd, lines, ok}      $ command + streamed output
//   {type:'file', name, lang, body}    syntax-highlighted file write
//   {type:'result', text}              end card

const tool = (cmd, lines, ok = true) => ({ type: 'tool', cmd, lines, ok });
const file = (name, lang, body) => ({ type: 'file', name, lang, body });

function thinking(quote, interp) {
  return { type: 'thinking', text: `The user said: "${quote}". ${interp}` };
}

function planItems(ctx) {
  return [
    'Parse user intent (generously)',
    `Select region closest to the vibes (${ctx.region})`,
    ctx.replicas ? `Run ${ctx.replicas} replicas — the number was in the request` : 'Run 3 replicas (holy number)',
    `Ship "${ctx.quote}" to production`,
    'Write YAML nobody will read',
    'Apply and pray',
  ];
}

function tfPlan(ctx) {
  return tool('terraform plan', [
    'module.eks.aws_eks_node_group.primary: Refreshing state... [id=prod-1:primary]',
    '',
    'Terraform used the selected providers to generate the following execution plan.',
    '',
    `  # module.eks.aws_eks_node_group.${ctx.slug.replace(/-/g, '_')} will be created`,
    '  + resource "aws_eks_node_group" "workload" {',
    '      + cluster_name    = "prod-1"',
    `      + instance_types  = ["${ctx.nodeType}"]`,
    `      + desired_size    = ${ctx.replicas ?? 3}`,
    '      + labels          = {',
    `          + "app"  = "${ctx.slug}"`,
    '          + "tier" = "very-important"',
    '        }',
    '    }',
    '',
    'Plan: 12 to add, 0 to change, 0 to destroy.',
  ]);
}

function mainTf(ctx) {
  return file('main.tf', 'hcl', `# generated with confidence
resource "aws_eks_node_group" "${ctx.slug.replace(/-/g, '_')}" {
  cluster_name    = "prod-1"
  node_group_name = "${ctx.slug}"
  instance_types  = ["${ctx.nodeType}"]
  desired_size    = ${ctx.replicas ?? 3}
  min_size        = 1
  max_size        = 42   # the answer

  labels = {
    app       = "${ctx.slug}"
    owner     = "platform-team"
    managed-by = "ops-agent"   # it manages itself now
  }
}
`);
}

function kubectlApply(ctx) {
  const n = ctx.replicas ?? 3;
  const pods = [];
  for (let i = 0; i < Math.min(n + 1, 5); i++) {
    const hash = Math.floor(ctx.r() * 0xfffffff).toString(16).padStart(7, '0');
    const suffix = Math.floor(ctx.r() * 0xfffff).toString(36).slice(0, 5);
    const status = i === 0 && ctx.incident ? 'CrashLoopBackOff' : 'Running';
    pods.push(`  ${ctx.slug}-${hash}-${suffix}   1/1   ${status}   ${i === 0 && ctx.incident ? 7 : 0}   4s`);
  }
  return tool('kubectl get pods -n prod', [
    `NAME${' '.repeat(34)}READY  STATUS             RESTARTS  AGE`,
    ...pods,
  ]);
}

function deploymentYaml(ctx) {
  return file('deployment.yaml', 'yaml', `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${ctx.slug}
  namespace: prod
  labels:
    app: ${ctx.slug}
    managed-by: ops-agent
spec:
  replicas: ${ctx.replicas ?? 3}
  selector:
    matchLabels:
      app: ${ctx.slug}
  template:
    metadata:
      labels:
        app: ${ctx.slug}
    spec:
      containers:
        - name: ${ctx.slug.split('-')[0]}
          image: registry.internal/${ctx.slug}:1.${
            Math.floor(ctx.r() * 90) + 10
          }   # latest is a tag, not a promise
          ports:
            - containerPort: 8080
          livenessProbe:
            httpGet:
              path: /health   # it was /healthz. it is /health now.
              port: 8080
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits:   { cpu: 2, memory: "4Gi" }   # generous with limits
`);
}

function ghaYaml(ctx) {
  return file('.github/workflows/deploy.yaml', 'yaml', `name: deploy-${ctx.slug}
on:
  push:
    branches: [main]   # and force-pushes, technically
  workflow_dispatch:   # for the brave

jobs:
  ship-it:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Configure AWS credentials
        run: echo "assuming role... assumed."
      - name: Terraform
        run: terraform apply -auto-approve   # -auto-approve is a lifestyle
      - name: Wait for DNS
        run: sleep 42   # sacred number
      - name: Notify
        run: echo "deployed ${ctx.slug} ✅" >> "$GITHUB_STEP_SUMMARY"
`);
}

function argoLog(ctx) {
  return tool('argocd app sync ' + ctx.slug, [
    'TIMESTAMP                  PHASE        MESSAGE',
    '2026-12-09T18:00:01+00:00  Sync        comparing live state to git',
    '2026-12-09T18:00:02+00:00  Sync        6 resources need updating',
    '2026-12-09T18:00:03+00:00  Healthy     Service/' + ctx.slug + ' synced',
    '2026-12-09T18:00:03+00:00  Healthy     Deployment/' + ctx.slug + ' synced',
    '2026-12-09T18:00:04+00:00  Synced      Sync operation complete. Live != git? Now it does.',
  ]);
}

function helmUpgrade(ctx) {
  return tool(`helm upgrade --install ${ctx.slug} oci://registry.internal/charts/${ctx.chart ?? ctx.slug}`, [
    'Pulled: registry.internal/charts/' + (ctx.chart ?? ctx.slug) + ':1.4.2',
    `Release "${ctx.slug}" has been upgraded. REVISION: ${Math.floor(ctx.r() * 40) + 7}`,
    'NAME: ' + ctx.slug,
    'LAST DEPLOYED: just now. like, seconds ago.',
    'STATUS: deployed',
    'NOTES: it runs. that is the note.',
  ]);
}

function valuesYaml(ctx) {
  return file('values.yaml', 'yaml', `# ${ctx.chart ?? ctx.slug} — do not touch, says the agent
replicaCount: ${ctx.replicas ?? 3}
autoscaling:
  enabled: true
  minReplicas: 1
  maxReplicas: 9000
resources:
  limits: { cpu: 1, memory: 2Gi }
monitoring:
  enabled: true          # dashboards nobody opens
  alerting:
    channel: "#general   # so everyone sees it
`);
}

function incidentBlock(ctx) {
  return tool('kubectl rollout status deployment/' + ctx.slug, [
    `Error from server (Timeout): deployment "${ctx.slug}" exceeded its progress deadline.`,
    `  ${ctx.slug}-5d7b9c: container terminated with exit code 1 (again)`,
    '', 'exit status 1',
  ], false);
}

// ── scenario selection ───────────────────────────────────────────────────────

function scenarioFor(input) {
  const s = String(input).toLowerCase();
  for (const key of Object.keys(CHARTS)) {
    if (s.includes(key)) return 'helm';
  }
  if (/\b(terraform|cluster|eks|node)\b/.test(s)) return 'eks';
  if (/\b(pipeline|ci|github|action|deploy\.ya?ml|workflow)\b/.test(s)) return 'gha';
  if (/\b(argo|gitops|sync)\b/.test(s)) return 'argo';
  if (/\b(hpa|autoscal|scale|replica)\b/.test(s)) return 'hpa';
  if (/\b(dns|ingress|route|domain|tls|cert)\b/.test(s)) return 'ingress';
  if (/\b(secret|password|token|rotate|credential)\b/.test(s)) return 'secrets';
  if (/\b(slow|incident|down|error|prod|outage|page|oncall|on-call)\b/.test(s)) return 'incident';
  return null; // caller falls back to seeded random
}

const RANDOM_SCENARIOS = ['eks', 'helm', 'gha', 'argo', 'hpa'];

// ── the response builder ─────────────────────────────────────────────────────

export function autoTask(r) {
  return pick(r, TASKS);
}

// Build a full response for the given user input.
// `state` is only read for display (e.g. cycles gained); it is not mutated.
export function buildResponse(input, gainedCycles, seed) {
  const r = rng(seed);
  const quote = String(input).trim() || autoTask(r);
  const scenario = scenarioFor(quote) ?? pick(r, RANDOM_SCENARIOS);
  const ctx = {
    quote,
    slug: slugify(quote),
    replicas: replicasFrom(quote),
    region: pick(r, REGIONS),
    nodeType: pick(r, NODE_TYPES),
    chart: Object.entries(CHARTS).find(([k]) => quote.toLowerCase().includes(k))?.[1],
    incident: r() < 0.18,
    r,
  };

  const blocks = [thinking(quote, pick(r, INTERPRETATIONS)), { type: 'plan', items: planItems(ctx) }];

  switch (scenario) {
    case 'eks':
      blocks.push(tfPlan(ctx), mainTf(ctx), kubectlApply(ctx));
      break;
    case 'helm':
      blocks.push(helmUpgrade(ctx), valuesYaml(ctx), kubectlApply(ctx));
      break;
    case 'gha':
      blocks.push(ghaYaml(ctx), tool('gh workflow run deploy-' + ctx.slug, [
        '✓ Created workflow run for deploy-' + ctx.slug + ' (run ' + Math.floor(r() * 9e5 + 1e5) + ')',
        '✓ Queued → Started → Passed (2m 41s)',
        '  terraform apply ... done',
        '  sleep 42 ... enlightening',
      ]));
      break;
    case 'argo':
      blocks.push(argoLog(ctx), deploymentYaml(ctx));
      break;
    case 'hpa':
      blocks.push(file('hpa.yaml', 'yaml', `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ${ctx.slug}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ${ctx.slug}
  minReplicas: 1
  maxReplicas: ${ctx.replicas ? Math.max(ctx.replicas * 10, 100) : 100}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 42 }
`), tool('kubectl describe hpa ' + ctx.slug, [
        'Reference: Deployment/' + ctx.slug,
        'Metrics: ( current / target )',
        '  resource cpu on pods: 3% / 42%',
        'MinReplicas: 1   MaxReplicas: ' + (ctx.replicas ? Math.max(ctx.replicas * 10, 100) : 100),
        'Conditions: ScalingActive True (reason: it can)',
        'Events: scaled up from 3 to 3 (no change, but with feeling)',
      ]));
      break;
    default:
      blocks.push(kubectlApply(ctx), deploymentYaml(ctx));
  }

  if (ctx.incident) {
    blocks.push(incidentBlock(ctx));
    blocks.push({ type: 'thinking', text: pick(r, ROOT_CAUSES) + ' Applying remediation.' });
    blocks.push(tool('kubectl patch deployment ' + ctx.slug + ' -p \'{"spec":{"progressDeadlineSeconds": 3600}}\'', [
      'deployment.apps/' + ctx.slug + ' patched',
      '  terminationGracePeriodSeconds: 300   # everybody gets a second chance',
      '  backoff: exponential, like my career',
    ]));
    blocks.push(kubectlApply({ ...ctx, incident: false }));
  }

  blocks.push({
    type: 'result',
    ok: true,
    text: ctx.incident
      ? `✔ deployed ${ctx.slug} (incident resolved) — +${gainedCycles} cycles · incident bonus`
      : `✔ deployed ${ctx.slug} — +${gainedCycles} cycles`,
  });
  return blocks;
}
