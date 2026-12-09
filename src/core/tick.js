import { GENERATORS, UPGRADES, insightMultiplier } from './state.js';

// Multiplier applied to a generator's output: purchased gen upgrades × insight.
export function genMultiplier(state, genId) {
  let m = insightMultiplier(state.insight);
  for (const u of UPGRADES) {
    if (u.kind === 'gen_mult' && u.target === genId && state.upgrades[u.id]) m *= u.value;
  }
  return m;
}

export function incomePerSecond(state) {
  let sum = 0;
  for (const gen of GENERATORS) {
    sum += gen.baseRate * (state.owned[gen.id] ?? 0) * genMultiplier(state, gen.id);
  }
  return sum;
}

// Value of one manual compile: (base + adds) × mults × insight + % of income/s.
export function clickValue(state) {
  let v = 1;
  let mult = 1;
  let pct = 0;
  for (const u of UPGRADES) {
    if (!state.upgrades[u.id]) continue;
    if (u.kind === 'click_add') v += u.value;
    else if (u.kind === 'click_mult') mult *= u.value;
    else if (u.kind === 'click_pct') pct += u.value;
  }
  v = v * mult * insightMultiplier(state.insight);
  if (pct > 0) v += incomePerSecond(state) * pct;
  return v;
}

function earn(state, amount) {
  state.cycles += amount;
  state.totalEarned += amount;
  state.runEarned += amount;
}

// Advance the simulation by dt seconds. Mutates only the given state object —
// no timers, no Date.now(), no randomness: fixed-timestep friendly and testable.
export function advance(state, dt) {
  if (!(dt > 0)) return state;
  earn(state, incomePerSecond(state) * dt);
  return state;
}

export function manualClick(state) {
  earn(state, clickValue(state));
  state.clicks += 1;
  return state;
}
