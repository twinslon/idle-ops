import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState, GENERATORS, COST_GROWTH } from '../src/core/state.js';
import { generatorCost } from '../src/core/cost.js';
import { advance, incomePerSecond, manualClick } from '../src/core/tick.js';
import { buyGenerator } from '../src/core/actions.js';
import { serialize, deserialize, save, load } from '../src/core/save.js';
import { formatNumber } from '../src/ui/format.js';

const byId = (id) => GENERATORS.find((g) => g.id === id);

test('cost curve: geometric growth per purchase', () => {
  const script = byId('script');
  assert.equal(generatorCost(script, 0), script.baseCost);
  assert.equal(generatorCost(script, 1), script.baseCost * COST_GROWTH);
  assert.equal(generatorCost(script, 5), script.baseCost * COST_GROWTH ** 5);
});

test('advance: generators produce their rate per second', () => {
  const state = createInitialState();
  state.owned.cron = 10;                 // 10 cron jobs × 1/s
  advance(state, 10);
  assert.ok(Math.abs(state.cycles - 100) < 1e-9);
  assert.equal(state.totalEarned, state.cycles);
});

test('advance: no owned generators means no income', () => {
  const state = createInitialState();
  advance(state, 60);
  assert.equal(state.cycles, 0);
});

test('advance: time-slicing is equivalent (fixed-timestep determinism)', () => {
  const a = createInitialState();
  const b = createInitialState();
  a.owned.worker = b.owned.worker = 3;   // 3 × 8/s
  advance(a, 10);
  for (let i = 0; i < 100; i++) advance(b, 0.1);
  assert.ok(Math.abs(a.cycles - b.cycles) < 1e-9);
});

test('manualClick adds exactly one cycle', () => {
  const state = createInitialState();
  manualClick(state); manualClick(state); manualClick(state);
  assert.equal(state.cycles, 3);
  assert.equal(state.clicks, 3);
});

test('incomePerSecond sums across generator types', () => {
  const state = createInitialState();
  state.owned.script = 2; state.owned.worker = 1;
  assert.ok(Math.abs(incomePerSecond(state) - (0.2 + 8)) < 1e-9);
});

test('buyGenerator: affordable buy deducts cost and increments count', () => {
  const state = createInitialState();
  state.cycles = 1000;
  assert.equal(buyGenerator(state, 'cron'), true);
  assert.equal(state.owned.cron, 1);
  assert.ok(Math.abs(state.cycles - (1000 - 100)) < 1e-9);
  // second purchase costs 100 × 1.15
  assert.ok(Math.abs(generatorCost(byId('cron'), 1) - 115) < 1e-9);
});

test('buyGenerator: unaffordable buy changes nothing and returns false', () => {
  const state = createInitialState();
  state.cycles = 50;                      // script costs 15, cron costs 100
  assert.equal(buyGenerator(state, 'cron'), false);
  assert.equal(state.owned.cron, undefined);
  assert.equal(state.cycles, 50);
});

test('buyGenerator: unknown id throws', () => {
  assert.throws(() => buyGenerator(createInitialState(), 'gpu'));
});

test('save/load round-trips through an injected storage', () => {
  const store = new Map();
  const storage = {
    setItem: (k, v) => store.set(k, v),
    getItem: (k) => store.get(k) ?? null,
  };
  const state = createInitialState();
  state.cycles = 123.456;
  state.owned.script = 7;
  save(state, storage);

  const restored = load(storage);
  assert.equal(restored.version, 1);
  assert.ok(Math.abs(restored.cycles - 123.456) < 1e-9);
  assert.equal(restored.owned.script, 7);
  assert.deepEqual(deserialize(serialize(state)), state);
});

test('load returns null on empty storage', () => {
  assert.equal(load(new Map() && {
    setItem: () => {}, getItem: () => null,
  }), null);
});

test('formatNumber: compact units', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(1000), '1.00K');
  assert.equal(formatNumber(12500), '12.5K');
  assert.equal(formatNumber(1340000), '1.34M');
});
