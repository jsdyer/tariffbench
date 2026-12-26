import test from 'node:test';
import assert from 'node:assert/strict';
import { costs, matches, comparable } from '../web/model.mjs';
test('separate purchase and recurring differences', () => {
  const c = costs(500, 400, 15, 10, 75);
  assert.equal(c.cross, 5);
  assert.equal(c.series[10], -75);
  assert.equal(costs(500, 400, 0, 1, -5).cross, null);
  assert.throws(() => costs(300, 400, -1, 4, 0));
});
test('new suffixes and like-for-like comparisons', () => {
  const r = {
    id: '999',
    brand: 'New',
    model: 'TEST-400**',
    type: 'Top Freezer',
    capacityFt3: '20',
  };
  assert.ok(matches(r, 'test400XY'));
  assert.ok(comparable(r, { ...r, capacityFt3: 22 }, 0.1));
  assert.ok(!comparable(r, { ...r, type: 'Cooler' }, 0.1));
});
