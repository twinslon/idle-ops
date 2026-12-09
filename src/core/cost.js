import { COST_GROWTH } from './state.js';

// Geometric cost curve, the idle-genre standard.
export function generatorCost(gen, ownedCount) {
  return gen.baseCost * Math.pow(COST_GROWTH, ownedCount);
}
