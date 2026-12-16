// Pure game-state definition — no DOM, no browser APIs, no timers.
// Deliberately engine-agnostic: this module (plus cost/tick/actions/save) is the
// part that ports to GDScript when the production version moves to Godot.
//
// IDs and math are frozen for save compatibility; display labels are the
// "opsctl" theme (an over-eager autonomous DevOps agent). Tune numbers here only.

// ── Balance table ────────────────────────────────────────────────────────────
// revealAt = lifetime cycles earned needed to see the generator (teaser at half).
export const GENERATORS = [
  { id: 'script',  name: 'Container',     baseCost: 15,        baseRate: 0.1,   revealAt: 0 },
  { id: 'cron',    name: 'Cron Job',      baseCost: 100,       baseRate: 1,     revealAt: 60 },
  { id: 'worker',  name: 'Worker Node',   baseCost: 1100,      baseRate: 8,     revealAt: 600 },
  { id: 'cluster', name: 'Node Group',    baseCost: 12000,     baseRate: 47,    revealAt: 6000 },
  { id: 'dc',      name: 'Cluster',       baseCost: 130000,    baseRate: 260,   revealAt: 60000 },
  { id: 'fleet',   name: 'Region Fleet',  baseCost: 1400000,   baseRate: 1400,  revealAt: 600000 },
  { id: 'orbital', name: 'Orbital Fleet', baseCost: 50000000,  baseRate: 12000, revealAt: 20000000 },
  { id: 'solar',   name: 'Solar Uplink',  baseCost: 2000000000, baseRate: 90000, revealAt: 800000000 },
];

export const UPGRADES = [
  { id: 'click1',   name: 'Assertive Prompting', effect: '+1 per prompt',                    cost: 25,     kind: 'click_add',  value: 1 },
  { id: 'script1',  name: 'Layer Caching',       effect: 'Containers ×2',                   cost: 150,    kind: 'gen_mult',   target: 'script',  value: 2 },
  { id: 'click2',   name: 'Vibes',               effect: 'Prompts ×2',                       cost: 350,    kind: 'click_mult', value: 2 },
  { id: 'cron1',    name: 'GitOps Sync',         effect: 'Cron Jobs ×2',                     cost: 1400,   kind: 'gen_mult',   target: 'cron',    value: 2 },
  { id: 'click3',   name: 'Agentic Mode',        effect: 'Prompts gain +1% of income/s',     cost: 6000,   kind: 'click_pct',  value: 0.01 },
  { id: 'worker1',  name: 'Spot Instances',      effect: 'Worker Nodes ×2',                  cost: 11000,  kind: 'gen_mult',   target: 'worker',  value: 2 },
  { id: 'cluster1', name: 'Multi-AZ',            effect: 'Node Groups ×2',                   cost: 140000, kind: 'gen_mult',   target: 'cluster', value: 2 },
];

export const COST_GROWTH = 1.15; // each purchase costs COST_GROWTH× the previous

// ── Offline progress ─────────────────────────────────────────────────────────
export const OFFLINE_RATE = 0.5;               // the agent ships at half speed while away
export const OFFLINE_CAP_MS = 12 * 3600 * 1000;

// Night Shift Agent upgrade replaces both, read via these helpers:
export function offlineRateFor(state) {
  return state.upgrades['night'] ? 0.65 : OFFLINE_RATE;
}
export function offlineCapFor(state) {
  return state.upgrades['night'] ? 24 * 3600 * 1000 : OFFLINE_CAP_MS;
}

// ── Agentic automation (unlocks at 1 retrain) ───────────────────────────────
// The agent stops waiting for instructions and prompts itself. Silent income
// most of the time; the console occasionally shows an initiative arc.
export const AUTOMATION_BASE_INTERVAL_S = 30;

export const AUTOMATION_UPGRADES = [
  { id: 'auto2',  name: 'Autonomy Level 2',  effect: 'agent prompts itself 2× as often',        cost: 50000,   intervalMult: 0.5 },
  { id: 'night',  name: 'Night Shift Agent', effect: 'offline: 24 h cap · 65% speed',           cost: 400000 },
  { id: 'swarm',  name: 'Multi-Agent Swarm',  effect: 'a swarm of agents prompts every 6 s',    cost: 2000000, intervalMult: 0.4 },
];

export function autoIntervalS(state) {
  let iv = AUTOMATION_BASE_INTERVAL_S;
  for (const u of AUTOMATION_UPGRADES) {
    if (u.intervalMult && state.upgrades[u.id]) iv *= u.intervalMult;
  }
  return iv;
}

// ── Certifications (permanent milestone multipliers) ─────────────────────────
// Awarded automatically when a lifetime condition is met; each grants
// CERT_BONUS income forever. Survives retrains — they are certifications.
export const CERT_BONUS = 0.02;

export const CERTS = [
  { id: 'script25',   name: 'Bash Script Whisperer',       desc: 'own 25 Containers',          kind: 'owned', target: 'script',  at: 25 },
  { id: 'script50',   name: 'Certified YAML Enjoyer',      desc: 'own 50 Containers',          kind: 'owned', target: 'script',  at: 50 },
  { id: 'script100',  name: 'CKA (agent-edited)',          desc: 'own 100 Containers',         kind: 'owned', target: 'script',  at: 100 },
  { id: 'cron25',     name: 'Cron Syntax Survivor',        desc: 'own 25 Cron Jobs',           kind: 'owned', target: 'cron',    at: 25 },
  { id: 'cron50',     name: '3AM Pager Holder',            desc: 'own 50 Cron Jobs',           kind: 'owned', target: 'cron',    at: 50 },
  { id: 'cron100',    name: 'Cron Buddha',                 desc: 'own 100 Cron Jobs',          kind: 'owned', target: 'cron',    at: 100 },
  { id: 'worker25',   name: 'Overclock Certified',         desc: 'own 25 Worker Nodes',        kind: 'owned', target: 'worker',  at: 25 },
  { id: 'worker50',   name: 'Spot Instance Gambler',       desc: 'own 50 Worker Nodes',        kind: 'owned', target: 'worker',  at: 50 },
  { id: 'worker100',  name: 'Node Whisperer',              desc: 'own 100 Worker Nodes',       kind: 'owned', target: 'worker',  at: 100 },
  { id: 'cluster25',  name: 'Multi-AZ Enjoyer',            desc: 'own 25 Node Groups',         kind: 'owned', target: 'cluster', at: 25 },
  { id: 'cluster50',  name: 'etcd Guardian',               desc: 'own 50 Node Groups',         kind: 'owned', target: 'cluster', at: 50 },
  { id: 'dc25',      name: 'Control Plane Pilot',         desc: 'own 25 Clusters',            kind: 'owned', target: 'dc',      at: 25 },
  { id: 'dc50',      name: 'Region Rambler',              desc: 'own 50 Clusters',            kind: 'owned', target: 'dc',      at: 50 },
  { id: 'fleet25',   name: 'Planetary-Scale Operator',    desc: 'own 25 Region Fleets',       kind: 'owned', target: 'fleet',   at: 25 },
  { id: 'fleet100',  name: 'Galactic Overlord',           desc: 'own 100 Region Fleets',      kind: 'owned', target: 'fleet',   at: 100 },
  { id: 'orbital25', name: 'Low Earth Orbit Technician',  desc: 'own 25 Orbital Fleets',      kind: 'owned', target: 'orbital', at: 25 },
  { id: 'solar25',   name: 'Dyson Sphere Salesperson',    desc: 'own 25 Solar Uplinks',       kind: 'owned', target: 'solar',   at: 25 },
  { id: 'life100k',  name: 'Six Figures (of YAML)',        desc: '100K lifetime cycles',       kind: 'lifetime', at: 100000 },
  { id: 'life1m',    name: 'Cycle Hoarder',               desc: '1M lifetime cycles',         kind: 'lifetime', at: 1000000 },
  { id: 'life100m',  name: 'The CFO Has Questions',       desc: '100M lifetime cycles',       kind: 'lifetime', at: 100000000 },
  { id: 'life10b',   name: 'Excel Has Left the Chat',     desc: '10B lifetime cycles',        kind: 'lifetime', at: 10000000000 },
  { id: 'life1t',    name: 'The Numbers Have No Meaning', desc: '1T lifetime cycles',         kind: 'lifetime', at: 1000000000000 },
  { id: 'prompts100', name: 'Prompt Hundredaire',          desc: '100 prompts sent',          kind: 'prompts',  at: 100 },
  { id: 'prompts1k', name: 'Talks to Machines',           desc: '1K prompts sent',            kind: 'prompts',  at: 1000 },
  { id: 'prompts5k', name: "The Agent's Manager",         desc: '5K prompts sent',            kind: 'prompts',  at: 5000 },
  { id: 'retrain1',  name: 'Fresh Weights',               desc: '1 retrain',                  kind: 'retrains', at: 1 },
  { id: 'retrain5',  name: 'Continuous Learner',          desc: '5 retrains',                 kind: 'retrains', at: 5 },
  { id: 'retrain10', name: 'Eternal Intern',              desc: '10 retrains',                kind: 'retrains', at: 10 },
  { id: 'retrain25', name: 'Literal Reincarnation',       desc: '25 retrains',                kind: 'retrains', at: 25 },
  { id: 'retrain50', name: 'Certified Infinite Loop',     desc: '50 retrains',                kind: 'retrains', at: 50 },
  { id: 'auto1k',    name: 'Hands Off the Keyboard',      desc: '1K auto-deploys by the agent', kind: 'auto',    at: 1000 },
  { id: 'auto10k',   name: 'Delegation Maximalist',       desc: '10K auto-deploys',            kind: 'auto',    at: 10000 },
  { id: 'auto50k',   name: 'VP of Not Doing Things',      desc: '50K auto-deploys',            kind: 'auto',    at: 50000 },
];

export function certMet(cert, state) {
  switch (cert.kind) {
    case 'owned':   return (state.owned[cert.target] ?? 0) >= cert.at;
    case 'lifetime': return state.totalEarned >= cert.at;
    case 'prompts': return state.clicks >= cert.at;
    case 'retrains': return state.reboots >= cert.at;
    case 'auto':    return state.autoPrompts >= cert.at;
    default: return false;
  }
}

// Award every newly-satisfied cert (mutates state); returns the newly awarded.
export function awardCerts(state) {
  const out = [];
  for (const c of CERTS) {
    if (!state.certs[c.id] && certMet(c, state)) {
      state.certs[c.id] = true;
      out.push(c);
    }
  }
  return out;
}

export function certMultiplier(state) {
  let n = 0;
  for (const c of CERTS) if (state.certs[c.id]) n++;
  return 1 + CERT_BONUS * n;
}

// ── Prestige ("Retrain the model") ───────────────────────────────────────────
// UI labels say "retrain" + model version; save fields keep the reboot names.
export const REBOOT_MIN_RUN_EARNED = 5000;
export function insightFromRun(runEarned) {
  return Math.floor(Math.sqrt(runEarned / 5000));
}
export function insightMultiplier(insight) {
  // Tiered yield (pacing patch, 2026-12-16): flat +5%/token let income and
  // multiplier feed back into each other until retrain was the only button
  // left. Early tokens are unchanged; the curve flattens at the top.
  const t = Math.max(0, Math.floor(insight));
  if (t <= 100) return 1 + 0.05 * t;         // ×2 at 20 tokens, ×6 at 100
  if (t <= 1000) return 6 + 0.02 * (t - 100); // ×24 at 1,000
  return 24 + 0.005 * (t - 1000);             // ×507 at 97,624 (the old ×4,882)
}
export function modelVersion(reboots) {
  return `ops-agent-v${(0.1 + 0.1 * reboots).toFixed(1)}`;
}

export const SAVE_VERSION = 2;
// v2 stays: certs/autoPrompts are optional fields default-filled on load —
// old saves load unchanged (see save.js).

export function createInitialState() {
  return {
    version: SAVE_VERSION,
    cycles: 0,        // spendable resource
    totalEarned: 0,   // lifetime (never resets; drives reveals)
    runEarned: 0,     // this run (resets on Retrain; drives prestige gain)
    clicks: 0,        // manual prompts
    autoPrompts: 0,   // agent-initiated prompts (lifetime)
    owned: {},        // generator id -> count
    upgrades: {},     // upgrade id -> true (per-run; reset on Retrain)
    certs: {},        // certification id -> true (permanent across retrains)
    insight: 0,       // training tokens (permanent)
    reboots: 0,       // retrains
    startedAt: null,  // timestamps are stamped by the UI layer, not the core
    lastSavedAt: null,
  };
}
