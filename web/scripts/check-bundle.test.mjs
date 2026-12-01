import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBudget, initialFiles } from './check-bundle.mjs';

const budget = {
  initialWarningBytes: 120,
  initialErrorBytes: 150,
  javascriptGzipErrorBytes: 100,
  assetWarningBytes: 80,
  assetErrorBytes: 100,
  growthWarningPercent: 10,
  growthErrorPercent: 20,
  baseline: { initialBytes: 100, javascriptGzipBytes: 50 },
};
const metrics = { initialBytes: 100, javascriptGzipBytes: 50, assets: [] };

test('follows static initial imports once, excluding lazy chunks', () => {
  const outputs = {
    'main.js': {
      imports: [
        { path: 'shared.js', kind: 'import-statement' },
        { path: 'lazy.js', kind: 'dynamic-import' },
      ],
    },
    'shared.js': { imports: [{ path: 'main.js', kind: 'import-statement' }] },
  };
  assert.deepEqual(initialFiles(outputs, ['main.js', 'main.js']), ['main.js', 'shared.js']);
  assert.throws(() => initialFiles(outputs, ['missing.js']), /missing missing.js/);
});

test('warns on bundle growth and fails beyond the growth boundary', () => {
  assert.deepEqual(evaluateBudget(metrics, budget), { errors: [], warnings: [] });
  assert.equal(evaluateBudget({ ...metrics, initialBytes: 110 }, budget).warnings.length, 0);
  assert.equal(evaluateBudget({ ...metrics, initialBytes: 120 }, budget).errors.length, 0);
  assert.equal(evaluateBudget({ ...metrics, initialBytes: 115 }, budget).warnings.length, 1);
  assert.equal(evaluateBudget({ ...metrics, initialBytes: 121 }, budget).errors.length, 1);
});

test('enforces compressed JavaScript and asset limits without accepting invalid metrics', () => {
  const exceeded = evaluateBudget(
    { ...metrics, javascriptGzipBytes: 101, assets: [{ path: 'large.png', bytes: 101 }] },
    budget,
  );
  assert.ok(exceeded.errors.some((error) => error.startsWith('All JavaScript')));
  assert.ok(exceeded.errors.some((error) => error.startsWith('large.png')));
  assert.throws(
    () => evaluateBudget({ ...metrics, initialBytes: NaN }, budget),
    /Invalid Initial bytes/,
  );
  assert.throws(
    () => evaluateBudget(metrics, { ...budget, baseline: null }),
    /Missing positive baseline/,
  );
  assert.throws(
    () => evaluateBudget(metrics, { ...budget, initialErrorBytes: undefined }),
    /Invalid budget limit initialErrorBytes/,
  );
  assert.throws(
    () => evaluateBudget(metrics, { ...budget, growthWarningPercent: 21 }),
    /Budget warning growthWarningPercent exceeds error limit/,
  );
});
