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
      assert.ok(blocks.at(-1).text.includes('incident'));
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
