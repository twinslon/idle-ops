// Pure game-state definition — no DOM, no browser APIs.
// Deliberately engine-agnostic: this module (plus tick/cost/actions) is the part
// that ports to GDScript when the production version moves to Godot (Phase 2).

// All balance values live here and only here. Tune the game by editing this table.
export const GENERATORS = [
  { id: 'script', name: 'Script',      baseCost: 15,   baseRate: 0.1 },  // clicks/sec each
  { id: 'cron',   name: 'Cron Job',    baseCost: 100,  baseRate: 1 },
  { id: 'worker', name: 'Worker Node', baseCost: 1100, baseRate: 8 },
];

export const COST_GROWTH = 1.15; // each purchase costs COST_GROWTH× the previous

export const SAVE_VERSION = 1;

export function createInitialState() {
  return {
    version: SAVE_VERSION,
    cycles: 0,        // the resource
    totalEarned: 0,
    clicks: 0,
    owned: {},        // generator id -> count
    startedAt: Date.now(),
  };
}
