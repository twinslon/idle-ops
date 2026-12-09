import { COST_GROWTH } from './state.js';

// Geometric cost curve, the idle-genre standard.
export function generatorCost(gen, ownedCount) {
  return gen.baseCost * Math.pow(COST_GROWTH, ownedCount);
}

// Total price of buying `count` more (closed form of the geometric sum).
export function bulkCost(gen, ownedCount, count) {
  const first = generatorCost(gen, ownedCount);
  return (first * (Math.pow(COST_GROWTH, count) - 1)) / (COST_GROWTH - 1);
}

// How many the player could buy right now with `cycles` (closed form; verified
// against a greedy loop in tests).
export function maxAffordable(gen, ownedCount, cycles) {
  const first = generatorCost(gen, ownedCount);
  if (cycles < first) return 0;
  const n = Math.floor(
    Math.log((cycles * (COST_GROWTH - 1)) / first + 1) / Math.log(COST_GROWTH)
  );
  return Math.max(0, n);
}
