import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createInitialState, GENERATORS, UPGRADES, COST_GROWTH,
  OFFLINE_RATE, OFFLINE_CAP_MS, REBOOT_MIN_RUN_EARNED,
  insightFromRun, insightMultiplier,
} from '../src/core/state.js';
import { generatorCost, bulkCost, maxAffordable } from '../src/core/cost.js';
import { advance, incomePerSecond, manualClick, clickValue, genMultiplier } from '../src/core/tick.js';
import { buyGenerator, buyUpgrade, applyOffline, reboot } from '../src/core/actions.js';
import { serialize, deserialize, save, load } from '../src/core/save.js';
import { formatNumber, formatDuration } from '../src/ui/format.js';

const byId = (id) => GENERATORS.find((g) => g.id === id);
const upgrade = (id) => UPGRADES.find((u) => u.id === id);

// ── cost curve ───────────────────────────────────────────────────────────────

test('cost curve: geometric growth per purchase', () => {
  const script = byId('script');
  assert.equal(generatorCost(script, 0), script.baseCost);
  assert.equal(generatorCost(script, 1), script.baseCost * COST_GROWTH);
  assert.equal(generatorCost(script, 5), script.baseCost * COST_GROWTH ** 5);
});

test('bulkCost matches the iterative sum', () => {
  const cron = byId('cron');
  const owned = 3;
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += generatorCost(cron, owned + i);
  assert.ok(Math.abs(bulkCost(cron, owned, 7) - sum) < 1e-6);
});

test('maxAffordable matches a greedy loop', () => {
  const worker = byId('worker');
  for (const cycles of [0, 15, 1099, 1100, 5000, 123456, 1e9]) {
    let greedy = 0;
    let spent = 0;
    while (true) {
      const c = generatorCost(worker, greedy);
      if (spent + c > cycles) break;
      spent += c;
      greedy++;
    }
    assert.equal(maxAffordable(worker, 0, cycles), greedy, `cycles=${cycles}`);
  }
});

// ── income, clicks, upgrades ─────────────────────────────────────────────────

test('advance: generators produce their rate per second', () => {
  const state = createInitialState();
  state.owned.cron = 10;
  advance(state, 10);
  assert.ok(Math.abs(state.cycles - 100) < 1e-9);
  assert.ok(Math.abs(state.runEarned - 100) < 1e-9);
});

test('advance: no owned generators means no income', () => {
  const state = createInitialState();
  advance(state, 60);
  assert.equal(state.cycles, 0);
});

test('advance: time-slicing is equivalent (fixed-timestep determinism)', () => {
  const a = createInitialState();
  const b = createInitialState();
  a.owned.worker = b.owned.worker = 3;
  advance(a, 10);
  for (let i = 0; i < 100; i++) advance(b, 0.1);
  assert.ok(Math.abs(a.cycles - b.cycles) < 1e-9);
});

test('manualClick: base value is 1', () => {
  const state = createInitialState();
  manualClick(state); manualClick(state); manualClick(state);
  assert.equal(state.cycles, 3);
  assert.equal(state.clicks, 3);
});

test('click upgrades: add, then multiply', () => {
  const state = createInitialState();
  state.upgrades.click1 = true;            // +1 per compile
  assert.equal(clickValue(state), 2);
  state.upgrades.click2 = true;            // ×2 compiles
  assert.equal(clickValue(state), 4);
});

test('click_pct: compiles gain a share of income/s', () => {
  const state = createInitialState();
  state.owned.worker = 25;                 // 200/s
  state.upgrades.click3 = true;            // +1% of income/s
  assert.ok(Math.abs(clickValue(state) - (1 + 2)) < 1e-9);
});

test('gen_mult upgrades multiply only their target', () => {
  const state = createInitialState();
  state.owned.script = 10;
  state.owned.cron = 10;
  assert.ok(Math.abs(incomePerSecond(state) - (1 + 10)) < 1e-9); // 1 + 10
  state.upgrades.script1 = true;           // Scripts ×2
  assert.ok(Math.abs(incomePerSecond(state) - (2 + 10)) < 1e-9);
  assert.equal(genMultiplier(state, 'cron'), 1);
});

test('insight multiplies income and clicks', () => {
  const state = createInitialState();
  state.insight = 4;                       // ×1.20
  state.owned.cron = 10;                   // 10/s base
  assert.ok(Math.abs(incomePerSecond(state) - 12) < 1e-9);
  assert.ok(Math.abs(clickValue(state) - 1.2) < 1e-9);
});

// ── buying ───────────────────────────────────────────────────────────────────

test('buyGenerator: affordable buy deducts cost and increments count', () => {
  const state = createInitialState();
  state.cycles = 1000;
  assert.equal(buyGenerator(state, 'cron'), true);
  assert.equal(state.owned.cron, 1);
  assert.ok(Math.abs(state.cycles - 900) < 1e-9);
});

test('buyGenerator: bulk buy of 10', () => {
  const state = createInitialState();
  state.cycles = 1e6;
  assert.equal(buyGenerator(state, 'script', 10), true);
  assert.equal(state.owned.script, 10);
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += generatorCost(byId('script'), i);
  assert.ok(Math.abs(state.cycles - (1e6 - sum)) < 1e-6);
});

test("buyGenerator: 'max' buys greedily, all-or-nothing", () => {
  const state = createInitialState();
  state.cycles = 100;                      // 15+17.25+19.84+22.81 = 74.9; the 5th costs 26.24 → over budget
  assert.equal(buyGenerator(state, 'script', 'max'), true);
  assert.equal(state.owned.script, 4);
  assert.ok(state.cycles >= 0 && state.cycles < generatorCost(byId('script'), 4));
});

test("buyGenerator: 'max' with nothing affordable changes nothing", () => {
  const state = createInitialState();
  state.cycles = 10;
  assert.equal(buyGenerator(state, 'script', 'max'), false);
  assert.equal(state.owned.script, undefined);
  assert.equal(state.cycles, 10);
});

test('buyGenerator: unknown id throws', () => {
  assert.throws(() => buyGenerator(createInitialState(), 'gpu'));
});

test('buyUpgrade: deduct, idempotence, affordability', () => {
  const state = createInitialState();
  state.cycles = upgrade('click1').cost;
  assert.equal(buyUpgrade(state, 'click1'), true);
  assert.equal(state.cycles, 0);
  state.cycles = 300;                      // click2 costs 350
  assert.equal(buyUpgrade(state, 'click1'), false);   // already owned
  assert.equal(buyUpgrade(state, 'click2'), false);   // too expensive
  assert.equal(state.cycles, 300);
});

// ── offline progress ─────────────────────────────────────────────────────────

test('applyOffline: half rate, counts toward run and lifetime', () => {
  const state = createInitialState();
  state.owned.cron = 2;                    // 2/s
  const hour = 3600 * 1000;
  const { gain, elapsedMs } = applyOffline(state, hour);
  assert.equal(elapsedMs, hour);
  assert.ok(Math.abs(gain - 2 * 3600 * OFFLINE_RATE) < 1e-9);
  assert.ok(Math.abs(state.cycles - gain) < 1e-9);
  assert.ok(Math.abs(state.runEarned - gain) < 1e-9);
});

test('applyOffline: capped at OFFLINE_CAP_MS', () => {
  const state = createInitialState();
  state.owned.worker = 1;                  // 8/s
  const { gain, elapsedMs } = applyOffline(state, OFFLINE_CAP_MS * 10);
  assert.equal(elapsedMs, OFFLINE_CAP_MS);
  assert.ok(Math.abs(gain - 8 * (OFFLINE_CAP_MS / 1000) * OFFLINE_RATE) < 1e-9);
});

test('applyOffline: zero elapsed, zero income', () => {
  const a = createInitialState();
  applyOffline(a, 0);
  assert.equal(a.cycles, 0);
  const b = createInitialState();          // no generators
  applyOffline(b, 3600 * 1000);
  assert.equal(b.cycles, 0);
});

// ── prestige ─────────────────────────────────────────────────────────────────

test('reboot: blocked below the run-earnings threshold', () => {
  const state = createInitialState();
  state.runEarned = REBOOT_MIN_RUN_EARNED - 1;
  assert.equal(reboot(state), 0);
  assert.equal(state.insight, 0);
});

test('reboot: awards insight, resets the run, keeps lifetime', () => {
  const state = createInitialState();
  state.totalEarned = 50000;
  state.runEarned = 20000;                 // → floor(sqrt(4)) = 2 insight
  state.cycles = 12345;
  state.owned.dc = 3;
  state.upgrades.click1 = true;
  assert.equal(reboot(state), 2);
  assert.equal(state.insight, 2);
  assert.equal(state.reboots, 1);
  assert.equal(state.cycles, 0);
  assert.equal(state.runEarned, 0);
  assert.deepEqual(state.owned, {});
  assert.deepEqual(state.upgrades, {});
  assert.equal(state.totalEarned, 50000);  // lifetime preserved
  assert.ok(Math.abs(insightMultiplier(state.insight) - 1.1) < 1e-9);
});

test('insightFromRun: curve sanity', () => {
  assert.equal(insightFromRun(4999), 0);
  assert.equal(insightFromRun(5000), 1);
  assert.equal(insightFromRun(20000), 2);
  assert.equal(insightFromRun(125000), 5);
});

// ── save / load / migration ──────────────────────────────────────────────────

const fakeStorage = (map = new Map()) => ({
  setItem: (k, v) => map.set(k, v),
  getItem: (k) => map.get(k) ?? null,
  _map: map,
});

test('save/load round-trips through an injected storage', () => {
  const storage = fakeStorage();
  const state = createInitialState();
  state.cycles = 123.456;
  state.owned.script = 7;
  state.insight = 3;
  save(state, storage);

  const restored = load(storage);
  assert.equal(restored.version, 2);
  assert.ok(Math.abs(restored.cycles - 123.456) < 1e-9);
  assert.equal(restored.owned.script, 7);
  assert.equal(restored.insight, 3);
  assert.deepEqual(deserialize(serialize(state)), state);
});

test('v1 skeleton saves migrate forward', () => {
  const v1 = {
    version: 1, cycles: 42, totalEarned: 500, clicks: 12,
    owned: { script: 3 }, startedAt: 123,
  };
  const state = deserialize(JSON.stringify(v1));
  assert.equal(state.version, 2);
  assert.equal(state.cycles, 42);
  assert.equal(state.runEarned, 500);      // lifetime so far counts as this run
  assert.deepEqual(state.upgrades, {});
  assert.equal(state.insight, 0);
  assert.equal(state.reboots, 0);
});

test('load returns null on empty storage', () => {
  assert.equal(load(fakeStorage()), null);
});

// ── formatting ───────────────────────────────────────────────────────────────

test('formatNumber: compact units', () => {
  assert.equal(formatNumber(0), '0');
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(1000), '1.00K');
  assert.equal(formatNumber(12500), '12.5K');
  assert.equal(formatNumber(1340000), '1.34M');
});

test('formatDuration: human elapsed time', () => {
  assert.equal(formatDuration(45 * 1000), '45s');
  assert.equal(formatDuration(90 * 1000), '1m 30s');
  assert.equal(formatDuration(((2 * 60) + 13) * 60 * 1000), '2h 13m');
  assert.equal(formatDuration((((4 * 24) + 3) * 60) * 60 * 1000), '4d 3h');
});
