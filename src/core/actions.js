import {
  GENERATORS, UPGRADES, AUTOMATION_UPGRADES,
  offlineRateFor, offlineCapFor,
  REBOOT_MIN_RUN_EARNED, insightFromRun,
} from './state.js';
import { bulkCost, maxAffordable } from './cost.js';
import { incomePerSecond } from './tick.js';

// Buy generators. `count` is a positive number or 'max'. All-or-nothing:
// returns false (state unchanged) if the full amount isn't affordable.
export function buyGenerator(state, id, count = 1) {
  const gen = GENERATORS.find((g) => g.id === id);
  if (!gen) throw new Error(`unknown generator: ${id}`);

  const owned = state.owned[id] ?? 0;
  let n = count;
  if (count === 'max') {
    n = maxAffordable(gen, owned, state.cycles);
    if (n < 1) return false;
  } else if (!Number.isInteger(n) || n < 1) {
    throw new Error(`invalid buy count: ${count}`);
  }

  const price = bulkCost(gen, owned, n);
  if (state.cycles < price) return false;
  state.cycles -= price;
  state.owned[id] = owned + n;
  return true;
}

export function buyUpgrade(state, upgradeId) {
  const u = UPGRADES.find((x) => x.id === upgradeId)
    ?? AUTOMATION_UPGRADES.find((x) => x.id === upgradeId);
  if (!u) throw new Error(`unknown upgrade: ${upgradeId}`);
  if (state.upgrades[u.id]) return false;
  if (state.cycles < u.cost) return false;
  state.cycles -= u.cost;
  state.upgrades[u.id] = true;
  return true;
}

// Offline earnings. Pure: elapsed time is passed in by the UI (Date.now is
// injected, never read here). Returns the award details for display.
export function applyOffline(state, elapsedMs) {
  const capped = Math.min(Math.max(elapsedMs, 0), offlineCapFor(state));
  const gain = incomePerSecond(state) * (capped / 1000) * offlineRateFor(state);
  if (gain > 0) {
    state.cycles += gain;
    state.totalEarned += gain;
    state.runEarned += gain;
  }
  return { gain, elapsedMs: capped };
}

// Prestige: reset the run for insight. Returns insight gained, or 0 if the run
// hasn't earned enough yet.
export function reboot(state) {
  if (state.runEarned < REBOOT_MIN_RUN_EARNED) return 0;
  const gain = insightFromRun(state.runEarned);
  state.insight += gain;
  state.reboots += 1;
  state.cycles = 0;
  state.runEarned = 0;
  state.owned = {};
  state.upgrades = {};
  return gain;
}
