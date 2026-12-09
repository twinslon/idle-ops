import { GENERATORS } from './state.js';

// Advance the simulation by dt seconds. Mutates only the given state object —
// no timers, no Date.now(), no randomness: fixed-timestep friendly and testable.
export function advance(state, dt) {
  if (!(dt > 0)) return state;
  const gained = incomePerSecond(state) * dt;
  state.cycles += gained;
  state.totalEarned += gained;
  return state;
}

export function incomePerSecond(state) {
  let sum = 0;
  for (const gen of GENERATORS) sum += gen.baseRate * (state.owned[gen.id] ?? 0);
  return sum;
}

export function manualClick(state) {
  state.cycles += 1;
  state.totalEarned += 1;
  state.clicks += 1;
  return state;
}
