import test from 'node:test';
import assert from 'node:assert/strict';

import {
  slugify, replicasFrom, seedFrom, rng, autoTask, buildResponse,
} from '../src/content/engine.js';
import { highlight } from '../src/content/highlight.js';

// ── slugify: the XSS boundary — only [a-z0-9-] may survive ──────────────────

test('slugify: strips everything unsafe', () => {
  for (const evil of [
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert(1)>',
    'cat${jndi:ldap://x}',
    "'; DROP TABLE pods; --",
  ]) {
    assert.match(slugify(evil), /^[a-z0-9-]*$/);
  }
  assert.equal(slugify('<script>alert(1)</script>'), 'script-alert-1'); // 3-word cap drops the rest
});

test('slugify: words, caps, joins', () => {
  assert.equal(slugify('My Cat Is FAT'), 'my-cat-is');
  assert.equal(slugify('  deploy   the   thing   now   ok'), 'deploy-the-thing');
  assert.equal(slugify(''), 'workload');
  assert.equal(slugify('!!!'), 'workload');
  assert.ok(slugify('a-very-long-service-name-that-never-ends').length <= 18);
});

test('replicasFrom: extraction and clamping', () => {
  assert.equal(replicasFrom('no digits'), null);
  assert.equal(replicasFrom('scale to 7 pods'), 7);
  assert.equal(replicasFrom('give me 9999'), 42);
  assert.equal(replicasFrom('zero 0 replicas'), 1);
});

// ── seeded randomness ────────────────────────────────────────────────────────

test('seedFrom is deterministic; rng sequences reproducible', () => {
  assert.equal(seedFrom('terraform'), seedFrom('terraform'));
  assert.notEqual(seedFrom('terraform'), seedFrom('helm'));
  const a = rng(42), b = rng(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('autoTask returns a non-empty task', () => {
  const r = rng(7);
  const t = autoTask(r);
  assert.equal(typeof t, 'string');
  assert.ok(t.length > 3);
});

// ── responses ────────────────────────────────────────────────────────────────

test('buildResponse: structure and safety', () => {
  const blocks = buildResponse('my cat is fat', '12', seedFrom('x1'));
  assert.equal(blocks[0].type, 'thinking');
  assert.equal(blocks[1].type, 'plan');
  assert.equal(blocks.at(-1).type, 'result');
  // no block may carry raw unsafe chars into a slug position
  const json = JSON.stringify(blocks);
  assert.ok(!json.includes('<script'));
});

test('buildResponse: the nonsense survives into the plan', () => {
  const blocks = buildResponse('my cat is fat', '5', seedFrom('x2'));
  const plan = blocks.find((b) => b.type === 'plan');
  assert.ok(plan.items.some((i) => i.includes('my cat is fat')));
  assert.ok(blocks.some((b) => b.type === 'result' && b.text.includes('my-cat-is')));
});

test('buildResponse: digits become replica/size counts', () => {
  const blocks = buildResponse('deploy 7 of these cats', '5', seedFrom('x3'));
  const files = blocks.filter((b) => b.type === 'file').map((b) => b.body).join('');
  assert.ok(/(replicas: 7|desired_size\s+= 7)/.test(files));
});

test('buildResponse: keyword routing — redis goes to helm', () => {
  const blocks = buildResponse('can we get redis for caching', '5', seedFrom('x4'));
  const tool = blocks.find((b) => b.type === 'tool' && b.cmd.startsWith('helm'));
  assert.ok(tool, 'helm tool call expected');
  assert.ok(tool.cmd.includes('redis'));
});

test('buildResponse: deterministic per (input, seed)', () => {
  assert.deepEqual(
    buildResponse('why is prod slow', '9', 1234),
    buildResponse('why is prod slow', '9', 1234),
  );
});

test('buildResponse: incidents add a failing tool then recovery', () => {
  // find a seed where incident fires
  for (let seed = 0; seed < 500; seed++) {
    const blocks = buildResponse('deploy the thing', '5', seed);
    const hasFail = blocks.some((b) => b.type === 'tool' && b.ok === false);
    if (hasFail) {
      assert.ok(/incident|remediation/.test(blocks.at(-1).text), `result line lacks incident marker: ${blocks.at(-1).text}`);
      return;
    }
  }
  assert.fail('no incident produced in 500 seeds (p≈0.18 each — impossible)');
});

// ── highlighter ──────────────────────────────────────────────────────────────

test('highlight: escapes HTML, never emits raw tags', () => {
  const out = highlight('key: "<script>alert(1)</script>"', 'yaml');
  assert.ok(!out.includes('<script'));
  assert.ok(out.includes('&lt;script&gt;'));
  assert.ok(out.includes('tok-'));
});

test('highlight: yaml keys and comments get classes', () => {
  const out = highlight('# a comment\nreplicas: 3', 'yaml');
  assert.ok(out.includes('tok-comment'));
  assert.ok(out.includes('tok-key'));
});

// ── variety pack (2026-12-12) ────────────────────────────────────────────────

test('variety: interpretations differ across seeds (pool actually varies)', () => {
  const seen = new Set();
  // a longer, shape-neutral phrase so we fall through to the generic pool
  for (let seed = 0; seed < 300; seed++) {
    const b = buildResponse('we should probably ship the thing with more yaml', '5', seed);
    seen.add(b[0].text);
  }
  assert.ok(seen.size >= 8, `expected ≥8 distinct first-lines, got ${seen.size}`);
});

test('variety: prompt-aware interpretation — SHOUTING reads as urgency', () => {
  const b = buildResponse('WHY IS PROD DOWN', '5', 42);
  assert.ok(b[0].text.includes('shouting') || b[0].text.includes('urgent') || b[0].text.includes('Urgency'));
});

test('variety: prompt-aware interpretation — politeness confuses the agent', () => {
  const b = buildResponse('could you please deploy redis', '5', 42);
  assert.ok(b[0].text.includes('feelings') || b[0].text.includes('Politeness'));
});

test('variety: prompt-aware interpretation — one word is the strongest spec', () => {
  const b = buildResponse('potato', '5', 42);
  assert.ok(b[0].text.includes('One word'));
});

test('variety: new scenario routing — monitoring', () => {
  const b = buildResponse('we need more dashboards and alerts', '5', 7);
  const json = JSON.stringify(b);
  assert.ok(json.includes('PrometheusRule') || json.includes('prometheus'));
});

test('variety: new scenario routing — secrets', () => {
  const b = buildResponse('rotate the credentials please', '5', 7);
  assert.ok(JSON.stringify(b).includes('rotate-secrets') || JSON.stringify(b).includes('secret'));
});

test('variety: new scenario routing — migration', () => {
  // "off X" phrasing avoids the chart keyword that routes to helm first
  const b = buildResponse('we are migrating away from the legacy database tonight', '5', 7);
  assert.ok(JSON.stringify(b).includes('db-migrate'));
});

test('variety: new scenario routing — cloud bill', () => {
  const b = buildResponse('audit the cloud bill, it is expensive', '5', 7);
  assert.ok(JSON.stringify(b).includes('cloudbill') || JSON.stringify(b).includes('CostPolicy'));
});

test('variety: incident types are varied, not always CrashLoopBackOff', () => {
  const seen = new Set();
  const TYPES = /CrashLoopBackOff|OOMKilled|ImagePullBackOff|CreateContainerConfigError/;
  for (let seed = 0; seed < 500; seed++) {
    const b = buildResponse('we should probably ship the thing with more yaml', '5', seed);
    // incidents surface as the broken row in `kubectl get pods` OR the rollout failure
    const json = JSON.stringify(b);
    const m = json.match(TYPES);
    if (m) seen.add(m[0]);
    const fail = b.find((x) => x.type === 'tool' && x.ok === false);
    if (fail) {
      const fm = fail.lines.join(' ').match(TYPES);
      if (fm) seen.add(fm[0]);
    }
  }
  assert.ok(seen.size >= 4, `expected ≥4 distinct incident types, saw ${[...seen].join(', ')}`);
});

test('variety: region jokes appear sometimes', () => {
  let found = 0;
  for (let seed = 0; seed < 100; seed++) {
    const b = buildResponse('terraform it', '5', seed);
    if (JSON.stringify(b).includes('(the region where incidents are born)')) found++;
  }
  assert.ok(found > 0);
});

test('variety: plan styles rotate', () => {
  const seen = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const b = buildResponse('deploy stuff', '5', seed);
    const plan = b.find((x) => x.type === 'plan');
    seen.add(plan.items[plan.items.length - 1]); // closing lines differ per plan template
  }
  assert.ok(seen.size >= 3, `expected ≥3 distinct plan closers, got ${seen.size}`);
});
