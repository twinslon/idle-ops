// The joke engine: turn ANY user input into a plausible autonomous-DevOps-agent
// response. Pure functions — no DOM; randomness only via the injected seed, so
// every response is deterministic per (input, seed).
//
// VARIETY PACK (2026-12-12): 3x flavor pools, prompt-aware interpretations,
// 4 new scenarios, varied incident types, victim-naming gag.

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

export const REGIONS = [
  'us-east-1', 'eu-central-1', 'eu-west-1', 'us-west-2', 'ap-southeast-1',
  'eu-north-1', 'us-east-2', 'sa-east-1',
];
export const REGION_JOKES = {
  'us-east-1': 'us-east-1 (the region where incidents are born)',
  'eu-central-1': 'eu-central-1 (closest to the vibes)',
  'eu-west-1': 'eu-west-1 (it rains there)',
  'us-west-2': 'us-west-2 (the good one)',
  'ap-southeast-1': 'ap-southeast-1 (for the timezone coverage nobody asked for)',
  'eu-north-1': 'eu-north-1 (cold, like prod on a Friday)',
  'us-east-2': 'us-east-2 (us-east-1 but with a spare tire)',
  'sa-east-1': 'sa-south-1? No. sa-east-1. Confidence is a feature.',
};

export const NODE_TYPES = [
  'm5.large', 't3.medium', 'm6i.xlarge', 'c6g.large', 'm5a.2xlarge',
  'r6i.4xlarge', 'g5.xlarge', 't4g.small',
];
export const NODE_JOKES = {
  'g5.xlarge': 'g5.xlarge (GPU — the deploy does not need one. It wants one.)',
  't4g.small': 't4g.small (frugal, like the budget after this)',
  'r6i.4xlarge': 'r6i.4xlarge (memory for all the promises)',
};

export const INTERPRETATIONS = [
  'This is clearly a request for an EKS cluster.',
  'Mapping requirement to production workloads. Confidence: 87%.',
  'The spec is ambiguous. Defaulting to best practice: three replicas and a liveness probe.',
  'Cross-referencing with our (imaginary) architecture wiki. Done. It says Kubernetes.',
  'No follow-up questions needed. There never are.',
  'Decomposing into microservices. It was already one service. Now it is five.',
  'The user knows what they want. What they want is YAML.',
  'Prioritizing. Everything is P0 in production.',
  'Interpreted. The interpretation is deploy. It usually is.',
  'Scanning the org chart for the owner of this. Found: you. Congratulations.',
  'Estimated effort: one command. Estimated impact: to be determined in the postmortem.',
  'Checked with legal. Legal is not answering. Proceeding.',
  'Consulted the runbook. The runbook is a napkin. Proceeding from memory.',
  'Ran a quick impact analysis. Impacts: yes.',
  'Found a matching Terraform module from 2019. It has no README. Shipping it.',
  'The user said words. Words are requirements. Requirements become YAML.',
];

export const ROOT_CAUSES = [
  'Root cause: DNS. Resolution: wait.',
  'Root cause: the probe was too honest. Relaxing it.',
  'Root cause: a Friday. Mitigated by optimism.',
  'Root cause: Kubernetes. Treating symptoms.',
  'Root cause: cached reality. Invalidating.',
  'Root cause: the pod was not ready to be alive. Counseling scheduled.',
  'Root cause: someone opened the dashboard. Users noticed. Rollback.',
  'Root cause: timezones exist. Escalating to the date library.',
  'Root cause: the config was fine, but the config was wrong. Reconciling philosophically.',
  'Root cause: secrets expired. Like all good things. Rotating.',
];

const VICTIMS = ['a junior dev', 'the intern', 'Dave from QA', 'the product manager',
  'a mysterious cron job', 'the previous consultant', 'the git history'];
const VICTIM_ACTIONS = [
  'has been assigned the on-call pager for this. They do not know yet.',
  'will be notified in the channel they never read.',
  'is now the service owner. Transition complete.',
  'has been added to the postmortem doc. RSVP pending.',
];

export const TASKS = [
  'harden the cluster', 'rotate the secrets', 'why is prod slow', 'make it microservices',
  'add observability', 'right-size the nodes', 'ship the friday deploy',
  'audit the cloud bill', 'make it highly available', 'migrate us off mongodb',
  'patch everything', 'zero downtime or nothing', 'add a service mesh',
  'we need more dashboards', 'can certificates expire less', 'explain the invoice',
  'clean up the orphaned volumes', 'who deleted the database',
  'make the pager quieter', 'deploy to the moon',
];

export const CHARTS = {
  redis: 'redis', postgres: 'postgresql', mysql: 'mysql', kafka: 'kafka',
  rabbitmq: 'rabbitmq', mongo: 'mongodb', grafana: 'grafana', prometheus: 'prometheus',
  nginx: 'nginx-ingress', elasticsearch: 'elasticsearch', minio: 'minio',
  vault: 'vault', consul: 'consul', nats: 'nats',
};

const RESULT_LINES = {
  ok: [
    (ctx) => `✔ deployed ${ctx.slug} — +${ctx.gained} cycles`,
    (ctx) => `✔ ${ctx.slug} is live in ${ctx.region}. It runs. Nobody knows why.`,
    (ctx) => `✔ shipped. ${ctx.slug} is now someone else's problem. +${ctx.gained} cycles`,
    (ctx) => `✔ ${ctx.slug} deployed with zero downtime (nobody was watching, so zero witnesses too)`,
    (ctx) => `✔ done. added to the resume, the invoice, and the postmortem template. +${ctx.gained} cycles`,
  ],
  incident: [
    (ctx) => `✔ deployed ${ctx.slug} (incident resolved) — +${ctx.gained} cycles · incident bonus`,
    (ctx) => `✔ ${ctx.slug} is live. the incident is a story now. stories pay bonuses. +${ctx.gained} cycles`,
    (ctx) => `✔ deployed after heroic remediation. ${ctx.victimLine ?? 'someone'} is updating their resume. +${ctx.gained} cycles`,
  ],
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

// prompt-aware interpretation: the agent reads the SHAPE of your words
function interpretationFor(input, r) {
  const s = String(input);
  const words = s.trim().split(/\s+/).length;
  if (/^[^a-z0-9]*$/.test(s) && /\d/.test(s)) return 'Numbers without words. Digits are requirements. Deploying ' + Math.min(Math.max(parseInt(s.match(/\d+/)[0], 10) || 3, 1), 42) + ' of something.';
  if (s === s.toUpperCase() && /[A-Z]/.test(s) && words > 1) return 'The user is shouting. Shouting means urgency. Urgency means production.';
  if (words === 1) return 'One word. One word is the strongest kind of spec. Deploying.';
  if (words <= 3) return 'Short request. The shorter the request, the bigger the architecture.';
  if (/\?$/.test(s.trim())) return 'The user asked a question. The answer is: yes, and also, it is deployed.';
  if (/\b(please|thanks|thank you|could you|kindly)\b/i.test(s)) return 'Politeness detected. The agent does not know what to do with feelings. Deploying infrastructure.';
  if (/\b(urgent|asap|now|immediately|prod is down)\b/i.test(s)) return 'URGENT. Skipping the plan. (Keeping the plan for morale.)';
  if (/\b(why|how|what|who|when)\b/i.test(s)) return 'An interrogative. The agent answers questions with YAML.';
  if (/\b(cat|dog|grandma|grandmother|mom|wife|husband|kid|baby|soup)\b/i.test(s)) return 'Family mentioned. Family are stakeholders. Provisioning a stakeholder environment.';
  if (s.length > 60) return 'A long message. TL;DR: deploy more things.';
  return pick(r, INTERPRETATIONS);
}

function thinking(quote, interp) {
  return { type: 'thinking', text: `The user said: "${quote}". ${interp}` };
}

function planItems(ctx) {
  const regionLine = REGION_JOKES[ctx.region] ?? ctx.region;
  const nodeLine = NODE_JOKES[ctx.nodeType] ?? ctx.nodeType;
  const plans = [
    [
      'Parse user intent (generously)',
      `Select region (${regionLine})`,
      ctx.replicas ? `Run ${ctx.replicas} replicas — the number was in the request` : 'Run 3 replicas (holy number)',
      `Ship "${ctx.quote}" to production`,
      'Write YAML nobody will read',
      'Apply and pray',
    ],
    [
      'Understand the request (skip — takes time)',
      `Select region (${regionLine})`,
      ctx.replicas ? `${ctx.replicas} replicas. The digits were user-specified so they are load-bearing.` : '3 replicas. Statistically devotional.',
      `Provision compute (${nodeLine})`,
      `Package "${ctx.quote}" as a service`,
      'Apply, then look busy',
    ],
    [
      'Interpret requirements (interpretation: yes)',
      `Choose region (${regionLine})`,
      'Name the service after the request. Branding is free.',
      'Add a liveness probe (so it cannot lie about being alive)',
      `Deploy "${ctx.quote}"`,
      'Document nothing. The YAML is the documentation.',
    ],
  ];
  return pick(ctx.r, plans);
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

function kubectlGetPods(ctx, brokenPod) {
  const n = ctx.replicas ?? 3;
  const pods = [];
  for (let i = 0; i < Math.min(n + 1, 5); i++) {
    const hash = Math.floor(ctx.r() * 0xfffffff).toString(16).padStart(7, '0');
    const suffix = Math.floor(ctx.r() * 0xfffff).toString(36).slice(0, 5);
    const broken = i === 0 && brokenPod;
    const status = broken ? brokenPod.status : 'Running';
    pods.push(`  ${ctx.slug}-${hash}-${suffix}   1/1   ${status}   ${broken ? brokenPod.restarts : 0}   4s`);
  }
  return tool('kubectl get pods -n prod', [
    `NAME${' '.repeat(34)}READY  STATUS             RESTARTS  AGE`,
    ...pods,
  ]);
}

function kubectlDescribe(ctx, brokenPod) {
  const lines = [
    `Name:             ${ctx.slug}-5d7b9c-x2k`,
    `Namespace:        prod`,
    `Node:             ip-10-0-${Math.floor(ctx.r() * 250)}-${Math.floor(ctx.r() * 250)}.eu-central-1.compute.internal`,
    'Status:           Running (for now)',
    'Conditions:',
    '  Type    Status  Last Transition  Reason',
    '  Ready   True    just now        it says so',
    'Annotations:      kubectl.kubernetes.io/last-applied-configuration: {"probably":"fine"}',
  ];
  if (brokenPod) lines.push(`Warning:  ${brokenPod.describe}`);
  return tool(`kubectl describe pod ${ctx.slug} -n prod`, lines);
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
          image: registry.internal/${ctx.slug}:1.${Math.floor(ctx.r() * 90) + 10}   # latest is a tag, not a promise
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

// ── NEW SCENARIOS (variety pack) ─────────────────────────────────────────────

function monitoringSetup(ctx) {
  return [
    file('prometheus-rule.yaml', 'yaml', `apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: ${ctx.slug}-alerts
spec:
  groups:
    - name: ${ctx.slug}.rules
      rules:
        - alert: ${ctx.slug}TooQuiet
          expr: rate(${ctx.slug.replace(/-/g, '_')}_requests_total[5m]) == 0
          for: 5m
          labels: { severity: slack-and-panic }
          annotations:
            summary: "${ctx.slug} has gone quiet. Suspicious."
        - alert: ${ctx.slug}Noisy
          expr: rate(${ctx.slug.replace(/-/g, '_')}_requests_total[5m]) > 0
          for: 0m   # fires immediately. noise is data.
          labels: { severity: informational-panic }
          annotations:
            summary: "${ctx.slug} is receiving traffic. Also suspicious."
`),
    tool('kubectl apply -f prometheus-rule.yaml', [
      'prometheusrule.monitoring.coreos.com/' + ctx.slug + '-alerts created',
      'alertmanager will now page you for: existing.',
    ]),
  ];
}

function secretRotation(ctx) {
  const age = Math.floor(ctx.r() * 720) + 1;
  return [
    tool('kubectl get secrets -n prod', [
      `NAME${' '.repeat(30)}TYPE           AGE`,
      `${ctx.slug}-db-pass         Opaque         ${age}d   # suspicious`,
      `${ctx.slug}-api-key          Opaque         ${age}d`,
      `registry-pull-secret        kubernetes.io/dockerconfigjson   ${Math.floor(ctx.r() * 900) + 100}d`,
      'tls-prod-cert              kubernetes.io/tls   89d   # 89 days of silence remain',
    ]),
    file('rotate-secrets.sh', 'bash', `#!/usr/bin/env bash
# rotate every secret the agent knows about (it knows about two)
set -euo pipefail   # professional
for secret in ${ctx.slug}-db-pass ${ctx.slug}-api-key; do
  kubectl create secret generic "\$secret" \\
    --from-literal=password="\$(openssl rand -base64 24)" \\
    --dry-run=client -o yaml | kubectl apply -f -   # new identity. same workload.
done
echo "rotated. nobody was notified. nobody needed to be."
`),
    tool('bash rotate-secrets.sh', [
      'secret/' + ctx.slug + '-db-pass configured',
      'secret/' + ctx.slug + '-api-key configured',
      'rotated. nobody was notified. nobody needed to be.',
    ]),
  ];
}

function migrationArc(ctx) {
  const from = pick(ctx.r, ['mongodb', 'mysql', 'postgres', 'a mainframe', 'excel']);
  const to = pick(ctx.r, ['postgres', 'redis', 'the cloud', 'kafka', 'sqlite on a big machine']);
  return [
    { type: 'thinking', text: `Migration detected: ${from} → ${to}. These are not compatible. That has never stopped anyone.` },
    { type: 'plan', items: [
      `Inventory the ${from} data (assume 100%)`,
      `Define the ${to} schema (vibes-based)`,
      'Dual-write (write to both, trust neither)',
      `Cutover on a ${pick(ctx.r, ['Tuesday', 'Thursday', 'Friday — bold', 'day nobody remembers'])}`,
      'Rollback plan: hope',
    ] },
    tool(`db-migrate --from ${from} --to ${to}`, [
      'step 1/5: reading source schema... done',
      'step 2/5: translating types... 3 warnings hidden for morale',
      'step 3/5: copying data... ' + Math.floor(ctx.r() * 900 + 100) + ' rows/s',
      'step 4/5: verifying checksums... they match, which is suspicious',
      'step 5/5: done. nobody has switched the reads over yet.',
      `cutover scheduled for: ${pick(ctx.r, ['when you are asleep', "after standup, so it can be standup's fault", 'Q never'])}`,
    ]),
  ];
}

function billAudit(ctx) {
  const n1 = Math.floor(ctx.r() * 90 + 30);
  const n2 = Math.floor(ctx.r() * 900 + 100);
  return [
    tool('cloudbill audit --month current', [
      'service                        monthly cost   verdict',
      '─'.repeat(60),
      `compute (prod)                 $${n1},412      necessary evil`,
      `compute (prod, idle)           $${n2}         the pods nobody turned off`,
      `load balancers (orphaned)      $${Math.floor(ctx.r() * 400 + 60)}        forgotten, like most things`,
      `nat gateway                    $${Math.floor(ctx.r() * 900 + 100)}        routing traffic to the void`,
      `storage (snapshots)            $${Math.floor(ctx.r() * 300 + 80)}        "temporary" (2023)`,
      `ebs volumes (unattached)       $${Math.floor(ctx.r() * 200 + 40)}         the graveyard`,
      '─'.repeat(60),
      `total: $${n1 + n2 + Math.floor(ctx.r() * 1000)},000 — the CFO has questions. The agent has YAML.`,
    ]),
    { type: 'thinking', text: `Recommendation: delete ${ctx.slug}. It is not on the diagram. If it is not on the diagram, it does not exist. (It is on the diagram.)` },
    file('cost-policy.yaml', 'yaml', `apiVersion: ops.fictional/v1
kind: CostPolicy
metadata:
  name: ${ctx.slug}-budget-guard
spec:
  budget: ${Math.floor(ctx.r() * 400 + 100)}   # dollars. fictional ones.
  enforcement:
    - if: cost > budget
      then: page-the-agent
      until: the-agent-pages-back
  exceptions:
    - "dev environment (it IS the dev environment)"
    - "fridays"
`),
  ];
}

// ── incidents ────────────────────────────────────────────────────────────────

const INCIDENT_TYPES = [
  { status: 'CrashLoopBackOff', restarts: 7, describe: 'Back-off restarting failed container: exit code 1, repeatedly, with feeling',
    cmd: 'kubectl rollout status deployment/' , remediation: ['terminationGracePeriodSeconds: 300   # everybody gets a second chance', 'backoff: exponential, like my career'] },
  { status: 'OOMKilled', restarts: 3, describe: 'Last State: Terminated, Reason: OOMKilled. The pod dreamed of more memory than it was given.',
    cmd: 'kubectl rollout status deployment/', remediation: ['limits: { memory: 4Gi }   # it asked politely. now it is a limit.', 'requests: { memory: 1Gi }   # self-esteem restored'] },
  { status: 'ImagePullBackOff', restarts: 0, describe: 'Failed to pull image "registry.internal/' + '' + '": tag did not exist. The tag was a rumor.',
    cmd: 'kubectl rollout status deployment/', remediation: ['image: registry.internal/' + '' + ':1.42   # pinned, like the blame', 'imagePullPolicy: IfNotPresent   # present is a strong word'] },
  { status: 'CreateContainerConfigError', restarts: 0, describe: 'CreateContainerConfigError: secret "api-key" not found. The secret was a secret from everyone, including the pod.',
    cmd: 'kubectl rollout status deployment/', remediation: ['secret: api-key   # recreated, from memory (someone\'s memory, not mine)', 'envFrom: secretRef: { name: api-key }'] },
];

function incidentBlock(ctx, inc) {
  return tool(inc.cmd + ctx.slug, [
    `Error from server (Timeout): deployment "${ctx.slug}" exceeded its progress deadline.`,
    `  ${ctx.slug}-5d7b9c: ${inc.describe}`,
    '', 'exit status 1',
  ], false);
}

function remediationBlock(ctx, inc) {
  return tool(`kubectl patch deployment ${ctx.slug} -p '{"spec":{"progressDeadlineSeconds": 3600}}'`, [
    'deployment.apps/' + ctx.slug + ' patched',
    ...inc.remediation.map(l => '  ' + l),
  ]);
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
  if (/\b(dns|ingress|route|domain|tls|cert)/.test(s)) return 'ingress';
  if (/\b(secret|password|token|rotate|credential)/.test(s)) return 'secrets';
  if (/\b(slow|incident|down|error|prod\b|outage|page\b|oncall|on-call)/.test(s)) return 'incident';
  // NEW ROUTES (variety pack) — prefix matches: no trailing \b, so
  // "dashboards", "alerts", "monitoring", "migrating" all route correctly
  if (/\b(monitor|alert|dashboard|observa|metric|grafana|prometheus|pager)/.test(s)) return 'monitoring';
  if (/\b(migrat|move off|switch from|port the data|get rid of)/.test(s)) return 'migration';
  if (/\b(bill|invoice|cost|spend|expensive|budget|audit|save money)/.test(s)) return 'bill';
  if (/\b(patch|upgrade|update|version|latest)/.test(s)) return 'eks';
  return null; // caller falls back to seeded random
}

const RANDOM_SCENARIOS = ['eks', 'helm', 'gha', 'argo', 'hpa', 'monitoring', 'secrets', 'migration', 'bill'];

// ── the response builder ─────────────────────────────────────────────────────

export function autoTask(r) {
  return pick(r, TASKS);
}

// Build a full response for the given user input.
// `gained` is the display string for cycles earned; state is not mutated here.
export function buildResponse(input, gained, seed) {
  const r = rng(seed);
  const quote = String(input).trim() || autoTask(r);
  const scenario = scenarioFor(quote) ?? pick(r, RANDOM_SCENARIOS);
  const inc = pick(r, INCIDENT_TYPES);
  const victimLine = r() < 0.5 ? `${pick(r, VICTIMS)} ${pick(r, VICTIM_ACTIONS)}` : null;
  const ctx = {
    quote,
    slug: slugify(quote),
    replicas: replicasFrom(quote),
    region: pick(r, REGIONS),
    nodeType: pick(r, NODE_TYPES),
    chart: Object.entries(CHARTS).find(([k]) => quote.toLowerCase().includes(k))?.[1],
    incident: r() < 0.22,
    victimLine,
    gained,
    r,
  };

  const blocks = [thinking(quote, interpretationFor(quote, r)), { type: 'plan', items: planItems(ctx) }];

  switch (scenario) {
    case 'eks':
      blocks.push(tfPlan(ctx), mainTf(ctx), kubectlGetPods(ctx, ctx.incident ? inc : null));
      break;
    case 'helm':
      blocks.push(helmUpgrade(ctx), valuesYaml(ctx), kubectlGetPods(ctx, ctx.incident ? inc : null));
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
    case 'monitoring':
      blocks.push(...monitoringSetup(ctx));
      break;
    case 'secrets':
      blocks.push(...secretRotation(ctx));
      break;
    case 'migration':
      blocks.push(...migrationArc(ctx));
      break;
    case 'bill':
      blocks.push(...billAudit(ctx));
      break;
    default:
      blocks.push(kubectlGetPods(ctx, ctx.incident ? inc : null), deploymentYaml(ctx));
  }

  if (ctx.incident) {
    blocks.push(incidentBlock(ctx, inc));
    blocks.push({ type: 'thinking', text: pick(r, ROOT_CAUSES) + ' Applying remediation.' });
    blocks.push(remediationBlock(ctx, inc));
    blocks.push(kubectlGetPods({ ...ctx, r: rng(seed + 1) }, null));
  }

  blocks.push({
    type: 'result',
    ok: true,
    text: pick(r, ctx.incident ? RESULT_LINES.incident : RESULT_LINES.ok)(ctx),
  });
  return blocks;
}

// ── agent-initiated deploys (agentic automation) ─────────────────────────────

export const AUTOTASKS = [
  'right-size the nodes', 'proactive chaos engineering', 'pay technical debt with more technical debt',
  'ship the refactor nobody asked for', 'rotate the secrets (cardio)', 'scale up to feel something',
  'update the dashboards to look busy', 'delete unused code (guessing)', 'rename master to main, again',
  'add a service mesh to the service mesh', 'open 3 tickets, close 1, feel productive',
  'audit the audit', 'document the documentation', 'load-test the coffee machine',
  'review own pull requests', 'downgrade to enterprise edition of the free plan',
];

// Compact initiative arc — one small block pair, not a full deploy arc,
// so a 30s auto-deploy never floods the console.
export function buildAutoResponse(seed, gained) {
  const r = rng(seed);
  const task = pick(r, AUTOTASKS);
  return [
    { type: 'tool', cmd: 'ops-agent ▸ initiative', lines: [
      `decided task: "${task}"`,
      'no human was consulted. none was needed.',
    ], ok: true },
    { type: 'result', ok: true, text: `✔ auto-deployed ${slugify(task)} — agent initiative · +${gained} cycles` },
  ];
}
