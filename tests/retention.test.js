import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createInitialState, CERTS, CERT_BONUS, certMet, awardCerts, certMultiplier,
  AUTOMATION_BASE_INTERVAL_S, AUTOMATION_UPGRADES, autoIntervalS,
  offlineRateFor, offlineCapFor, OFFLINE_RATE, OFFLINE_CAP_MS,
  insightMultiplier, GENERATORS,
} from '../src/core/state.js';
import { advance, incomePerSecond, clickValue, autoPrompt, manualClick } from '../src/core/tick.js';
import { applyOffline, reboot, buyUpgrade } from '../src/core/actions.js';
import { serialize, deserialize } from '../src/core/save.js';
import { buildAutoResponse, AUTOTASKS } from '../src/content/engine.js';

const cert = (id) => CERTS.find((c) => c.id === id);

// ── certifications ────────────────────────────────────────────────────────────

test('certs: owned-threshold conditions detect correctly', () => {
  const state = createInitialState();
  state.owned.script = 25;
  assert.equal(certMet(cert('script25'), state), true);
  assert.equal(certMet(cert('script50'), state), false);
  assert.equal(certMet(cert('cron25'), state), false);
});

test('certs: lifetime/prompts/retrains/auto kinds', () => {
  const state = createInitialState();
  state.totalEarned = 1_000_000;
  assert.equal(certMet(cert('life1m'), state), true);
  state.clicks = 100;
  assert.equal(certMet(cert('prompts100'), state), true);
  state.reboots = 1;
  assert.equal(certMet(cert('retrain1'), state), true);
  state.autoPrompts = 1000;
  assert.equal(certMet(cert('auto1k'), state), true);
});

test('certs: awardCerts awards once and is idempotent', () => {
  const state = createInitialState();
  state.owned.script = 100;      // qualifies for script25, script50, script100
  state.totalEarned = 100000;    // + life100k
  const first = awardCerts(state);
  assert.equal(first.length, 4);
  const again = awardCerts(state);
  assert.equal(again.length, 0);
  assert.equal(Object.keys(state.certs).length, 4);
});

test('certs: multiplier is 2% per award and feeds income AND prompts', () => {
  const state = createInitialState();
  state.owned.cron = 10;                        // 10/s base
  const before = incomePerSecond(state);
  awardCerts(state);                             // nothing yet
  assert.equal(incomePerSecond(state), before);
  state.clicks = 100;                            // prompts100
  awardCerts(state);
  assert.ok(Math.abs(certMultiplier(state) - (1 + CERT_BONUS)) < 1e-12);
  assert.ok(Math.abs(incomePerSecond(state) - 10 * 1.02) < 1e-9);
  assert.ok(Math.abs(clickValue(state) - 1.02) < 1e-9);
});

test('certs: survive a retrain (they are certifications)', () => {
  const state = createInitialState();
  state.clicks = 100; state.reboots = 1;
  awardCerts(state);
  const held = Object.keys(state.certs);
  state.totalEarned = 50000; state.runEarned = 20000;
  reboot(state);
  assert.deepEqual(Object.keys(state.certs).sort(), held.sort());
  assert.equal(certMet(cert('retrain1'), state), true);
});

test('certs: fresh state starts uncertified', () => {
  const state = createInitialState();
  assert.equal(Object.keys(state.certs).length, 0);
  assert.ok(certMultiplier(state) - 1 < 1e-15);
});

// ── agentic automation ───────────────────────────────────────────────────────

test('automation: autoPrompt earns clickValue and counts separately from manual', () => {
  const state = createInitialState();
  const cv = clickValue(state);
  const gained = autoPrompt(state);
  assert.ok(Math.abs(gained - cv) < 1e-12);
  assert.equal(state.autoPrompts, 1);
  assert.equal(state.clicks, 0);                 // manual counter untouched
  assert.ok(Math.abs(state.cycles - cv) < 1e-12);
  manualClick(state);
  assert.equal(state.clicks, 1);
  assert.equal(state.autoPrompts, 1);
});

test('automation: interval shrinks with upgrades', () => {
  const state = createInitialState();
  assert.equal(autoIntervalS(state), AUTOMATION_BASE_INTERVAL_S);          // 30
  state.upgrades.auto2 = true;
  assert.equal(autoIntervalS(state), 15);
  state.upgrades.swarm = true;
  assert.equal(autoIntervalS(state), 6);                                   // 30×0.5×0.4
});

test('automation: night shift extends offline cap and rate', () => {
  const state = createInitialState();
  assert.equal(offlineRateFor(state), OFFLINE_RATE);              // 0.5
  assert.equal(offlineCapFor(state), OFFLINE_CAP_MS);            // 12h
  state.upgrades.night = true;
  assert.equal(offlineRateFor(state), 0.65);
  assert.equal(offlineCapFor(state), 24 * 3600 * 1000);
  // and applyOffline honors it:
  const s2 = createInitialState();
  s2.owned.cron = 10;
  s2.upgrades.night = true;
  const twoDays = 48 * 3600 * 1000;
  const { gain, elapsedMs } = applyOffline(s2, twoDays);
  assert.equal(elapsedMs, 24 * 3600 * 1000);                     // capped at 24h
  assert.ok(Math.abs(gain - 10 * 86400 * 0.65) < 1e-9);
});

test('automation: upgrades are per-run (wiped by retrain)', () => {
  const state = createInitialState();
  state.upgrades.auto2 = true;
  state.totalEarned = 20000; state.runEarned = 20000;
  reboot(state);
  assert.equal(state.upgrades.auto2, undefined);
  assert.equal(autoIntervalS(state), AUTOMATION_BASE_INTERVAL_S);
});

test('automation: buyUpgrade resolves automation ids too', () => {
  const state = createInitialState();
  state.cycles = AUTOMATION_UPGRADES[0].cost;
  assert.equal(buyUpgrade(state, 'auto2'), true);
  assert.equal(state.cycles, 0);
  assert.equal(state.upgrades.auto2, true);
  assert.throws(() => buyUpgrade(state, 'not-a-thing'));
});

// ── migration / save compatibility ───────────────────────────────────────────

test('migration: v2 save without retention fields loads with defaults', () => {
  const old = JSON.stringify({
    version: 2, cycles: 5000, totalEarned: 12000, runEarned: 9000, clicks: 44,
    owned: { script: 30, cron: 5 }, upgrades: { click1: true },
    insight: 4, reboots: 4, startedAt: 123, lastSavedAt: 456,
  });
  const state = deserialize(old);
  assert.deepEqual(state.certs, {});
  assert.equal(state.autoPrompts, 0);
  // and the pre-existing progress is intact:
  assert.equal(state.insight, 4);
  assert.equal(state.reboots, 4);
  assert.equal(state.owned.script, 30);
  // the user's actual milestone conditions award immediately on load:
  const awarded = awardCerts(state);
  assert.ok(awarded.some((c) => c.id === 'script25'));
  assert.ok(awarded.some((c) => c.id === 'retrain1'));
});

test('migration: round-trip preserves certs and autoPrompts', () => {
  const state = createInitialState();
  state.autoPrompts = 31337;
  state.clicks = 100;
  awardCerts(state);
  const restored = deserialize(serialize(state));
  assert.equal(restored.autoPrompts, 31337);
  assert.equal(restored.certs['prompts100'], true);
  assert.equal(restored.certs['nope'], undefined);
});

// ── auto-deploy console arcs ────────────────────────────────────────────────

test('auto arcs: compact, seeded, safe', () => {
  const blocks = buildAutoResponse(42, '12');
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, 'tool');
  assert.ok(blocks[0].cmd.includes('initiative'));
  assert.equal(blocks[1].type, 'result');
  assert.ok(blocks[1].text.includes('+12 cycles'));
  // deterministic per seed
  assert.deepEqual(buildAutoResponse(7, '1'), buildAutoResponse(7, '1'));
  // slugs stay sanitized
  const json = JSON.stringify(blocks);
  assert.ok(!json.includes('<script'));
  // task pool has variety
  assert.ok(AUTOTASKS.length >= 12);
});

// ── pacing patch (2026-12-16) ───────────────────────────────────────────────

test('pacing: tiered insight multiplier — flat early, flattened late', () => {
  assert.ok(Math.abs(insightMultiplier(0) - 1) < 1e-12);
  assert.ok(Math.abs(insightMultiplier(4) - 1.2) < 1e-12);        // early unchanged
  assert.ok(Math.abs(insightMultiplier(100) - 6) < 1e-12);        // tier boundary 1
  assert.ok(Math.abs(insightMultiplier(101) - 6.02) < 1e-12);
  assert.ok(Math.abs(insightMultiplier(1000) - 24) < 1e-12);      // tier boundary 2
  assert.ok(Math.abs(insightMultiplier(1001) - 24.005) < 1e-12);
  // the playtest save: 97,624 tokens → ≈ ×507 (was ×4,882 under flat 5%)
  assert.ok(Math.abs(insightMultiplier(97624) - (24 + 0.005 * 96624)) < 1e-9);
  assert.ok(insightMultiplier(97624) < 600);
  // monotonic across the piecewise seams
  for (let t = 98; t <= 103; t++) assert.ok(insightMultiplier(t + 1) > insightMultiplier(t));
  for (let t = 998; t <= 1003; t++) assert.ok(insightMultiplier(t + 1) > insightMultiplier(t));
});

test('pacing: late generator tiers exist with improving economy', () => {
  const orbital = GENERATORS.find((g) => g.id === 'orbital');
  const solar = GENERATORS.find((g) => g.id === 'solar');
  const fleet = GENERATORS.find((g) => g.id === 'fleet');
  assert.ok(orbital && solar);
  assert.equal(orbital.baseCost, 50_000_000);
  assert.equal(solar.baseCost, 2_000_000_000);
  // cost-per-rate keeps improving per tier (the series' upgrade feel)
  assert.ok(fleet.baseCost / fleet.baseRate < orbital.baseCost / orbital.baseRate);
  assert.ok(orbital.baseCost / orbital.baseRate < solar.baseCost / solar.baseRate);
  // reveals are strictly increasing down the list
  const reveals = GENERATORS.map((g) => g.revealAt);
  assert.deepEqual(reveals, [...reveals].sort((a, b) => a - b));
});

test('pacing: late certification tiers present', () => {
  const ids = CERTS.map((c) => c.id);
  for (const id of ['life10b', 'life1t', 'retrain25', 'retrain50', 'orbital25', 'solar25', 'fleet100']) {
    assert.ok(ids.includes(id), `missing cert ${id}`);
  }
  assert.equal(CERTS.length, 33);
});
