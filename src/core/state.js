// Pure game-state definition — no DOM, no browser APIs, no timers.
// Deliberately engine-agnostic: this module (plus cost/tick/actions/save) is the
// part that ports to GDScript when the production version moves to Godot.

// ── Balance table ────────────────────────────────────────────────────────────
// All tuning lives here and only here. revealAt = lifetime cycles earned needed
// to see the generator (teaser at half that).
export const GENERATORS = [
  { id: 'script',  name: 'Script',      baseCost: 15,     baseRate: 0.1, revealAt: 0 },
  { id: 'cron',    name: 'Cron Job',    baseCost: 100,    baseRate: 1,   revealAt: 60 },
  { id: 'worker',  name: 'Worker Node', baseCost: 1100,   baseRate: 8,   revealAt: 600 },
  { id: 'cluster', name: 'Cluster',     baseCost: 12000,  baseRate: 47,  revealAt: 6000 },
  { id: 'dc',      name: 'Datacenter',  baseCost: 130000, baseRate: 260, revealAt: 60000 },
];

export const UPGRADES = [
  { id: 'click1',  name: 'Compile Harder',     effect: '+1 per compile',                  cost: 25,     kind: 'click_add',  value: 1 },
  { id: 'script1', name: 'Minifier',           effect: 'Scripts ×2',                      cost: 150,    kind: 'gen_mult',   target: 'script',  value: 2 },
  { id: 'click2',  name: 'Hot Reload',         effect: 'Compiles ×2',                     cost: 350,    kind: 'click_mult', value: 2 },
  { id: 'cron1',   name: 'Parallel Cron',      effect: 'Cron Jobs ×2',                    cost: 1400,   kind: 'gen_mult',   target: 'cron',    value: 2 },
  { id: 'click3',  name: 'AI Pair Programmer', effect: 'Compiles gain +1% of income/s',   cost: 6000,   kind: 'click_pct',  value: 0.01 },
  { id: 'worker1', name: 'Overclock',          effect: 'Worker Nodes ×2',                 cost: 11000,  kind: 'gen_mult',   target: 'worker',  value: 2 },
  { id: 'cluster1', name: 'Load Balancer',     effect: 'Clusters ×2',                     cost: 140000, kind: 'gen_mult',   target: 'cluster', value: 2 },
];

export const COST_GROWTH = 1.15; // each purchase costs COST_GROWTH× the previous

// ── Offline progress ─────────────────────────────────────────────────────────
export const OFFLINE_RATE = 0.5;              // production runs at half speed while away
export const OFFLINE_CAP_MS = 12 * 3600 * 1000;

// ── Prestige ("Reboot") ──────────────────────────────────────────────────────
export const REBOOT_MIN_RUN_EARNED = 5000;
export function insightFromRun(runEarned) {
  return Math.floor(Math.sqrt(runEarned / 5000));
}
export function insightMultiplier(insight) {
  return 1 + 0.05 * insight; // +5% to everything per insight point
}

export const SAVE_VERSION = 2;

export function createInitialState() {
  return {
    version: SAVE_VERSION,
    cycles: 0,        // spendable resource
    totalEarned: 0,   // lifetime (never resets; drives reveals)
    runEarned: 0,     // this run (resets on Reboot; drives prestige gain)
    clicks: 0,
    owned: {},        // generator id -> count
    upgrades: {},     // upgrade id -> true (per-run; reset on Reboot)
    insight: 0,       // prestige currency (permanent)
    reboots: 0,
    startedAt: null,  // timestamps are stamped by the UI layer, not the core
    lastSavedAt: null,
  };
}
