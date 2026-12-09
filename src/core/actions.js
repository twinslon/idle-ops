import { GENERATORS } from './state.js';
import { generatorCost } from './cost.js';

// Buy `count` of a generator, all-or-nothing: returns false (unchanged state)
// if any step is unaffordable.
export function buyGenerator(state, id, count = 1) {
  const gen = GENERATORS.find((g) => g.id === id);
  if (!gen) throw new Error(`unknown generator: ${id}`);
  for (let i = 0; i < count; i++) {
    const owned = state.owned[id] ?? 0;
    const price = generatorCost(gen, owned);
    if (state.cycles < price) return false;
    state.cycles -= price;
    state.owned[id] = owned + 1;
  }
  return true;
}
