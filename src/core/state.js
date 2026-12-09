// Pure game-state definition — no DOM, no browser APIs, no timers.
// Deliberately engine-agnostic: this module (plus cost/tick/actions/save) is the
// part that ports to GDScript when the production version moves to Godot.
//
// IDs and math are frozen for save compatibility; display labels are the
// "opsctl" theme (an over-eager autonomous DevOps agent). Tune numbers here only.

// ── Balance table ────────────────────────────────────────────────────────────
// revealAt = lifetime cycles earned needed to see the generator (teaser at half).
export const GENERATORS = [
  { id: 'script',  name: 'Container',     baseCost: 15,     baseRate: 0.1,  revealAt: 0 },
  { id: 'cron',    name: 'Cron Job',      baseCost: 100,    baseRate: 1,    revealAt: 60 },
  { id: 'worker',  name: 'Worker Node',   baseCost: 1100,   baseRate: 8,    revealAt: 600 },
  { id: 'cluster', name: 'Node Group',    baseCost: 12000,  baseRate: 47,   revealAt: 6000 },
  { id: 'dc',      name: 'Cluster',       baseCost: 130000, baseRate: 260,  revealAt: 60000 },
  { id: 'fleet',   name: 'Region Fleet',  baseCost: 1400000, baseRate: 1400, revealAt: 600000 },
];

export const UPGRADES = [
  { id: 'click1',   name: 'Assertive Prompting', effect: '+1 per prompt',                    cost: 25,     kind: 'click_add',  value: 1 },
  { id: 'script1',  name: 'Layer Caching',       effect: 'Containers ×2',                    cost: 150,    kind: 'gen_mult',   target: 'script',  value: 2 },
  { id: 'click2',   name: 'Vibes',               effect: 'Prompts ×2',                       cost: 350,    kind: 'click_mult', value: 2 },
  { id: 'cron1',    name: 'GitOps Sync',         effect: 'Cron Jobs ×2',                     cost: 1400,   kind: 'gen_mult',   target: 'cron',    value: 2 },
  { id: 'click3',   name: 'Agentic Mode',        effect: 'Prompts gain +1% of income/s',     cost: 6000,   kind: 'click_pct',  value: 0.01 },
  { id: 'worker1',  name: 'Spot Instances',      effect: 'Worker Nodes ×2',                  cost: 11000,  kind: 'gen_mult',   target: 'worker',  value: 2 },
  { id: 'cluster1', name: 'Multi-AZ',            effect: 'Node Groups ×2',                   cost: 140000, kind: 'gen_mult',   target: 'cluster', value: 2 },
];

export const COST_GROWTH = 1.15; // each purchase costs COST_GROWTH× the previous

// ── Offline progress ─────────────────────────────────────────────────────────
export const OFFLINE_RATE = 0.5;              // the agent ships at half speed while away
export const OFFLINE_CAP_MS = 12 * 3600 * 1000;

// ── Prestige ("Retrain the model") ───────────────────────────────────────────
// UI labels say "retrain" + model version; save fields keep the reboot names.
export const REBOOT_MIN_RUN_EARNED = 5000;
export function insightFromRun(runEarned) {
  return Math.floor(Math.sqrt(runEarned / 5000));
}
export function insightMultiplier(insight) {
  return 1 + 0.05 * insight; // +5% per training token
}
export function modelVersion(reboots) {
  return `ops-agent-v${(0.1 + 0.1 * reboots).toFixed(1)}`;
}

export const SAVE_VERSION = 2;

export function createInitialState() {
  return {
    version: SAVE_VERSION,
    cycles: 0,        // spendable resource
    totalEarned: 0,   // lifetime (never resets; drives reveals)
    runEarned: 0,     // this run (resets on Retrain; drives prestige gain)
    clicks: 0,        // prompts sent
    owned: {},        // generator id -> count
    upgrades: {},     // upgrade id -> true (per-run; reset on Retrain)
    insight: 0,       // training tokens (permanent)
    reboots: 0,       // retrains
    startedAt: null,  // timestamps are stamped by the UI layer, not the core
    lastSavedAt: null,
  };
}
