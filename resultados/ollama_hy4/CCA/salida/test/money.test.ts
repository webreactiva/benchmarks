import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMoney,
  applyBasisPoints,
  formatMoney,
  minMoney,
  money,
  multiplyMoney,
  subtractMoney,
  zero,
} from '../src/domain/money.js';
import { allocateProportionally } from '../src/domain/pricing.js';

test('applyBasisPoints redondea con aritmética entera (half away from zero)', () => {
  assert.equal(applyBasisPoints(1_990, 2_100), 418); // 417,9 -> 418
  assert.equal(applyBasisPoints(1, 5_000), 1);
  assert.equal(applyBasisPoints(3, 5_000), 2);
  assert.equal(applyBasisPoints(-1, 5_000), -1);
  assert.equal(applyBasisPoints(0, 2_100), 0);
  assert.equal(applyBasisPoints(10_000, 10_000), 10_000);
});

test('operaciones con dinero mantienen la divisa y cantidades enteras', () => {
  const a = money(1_990, 'EUR');
  const b = money(500, 'EUR');
  assert.deepEqual(addMoney(a, b), { amountMinor: 2_490, currency: 'EUR' });
  assert.deepEqual(subtractMoney(a, b), { amountMinor: 1_490, currency: 'EUR' });
  assert.deepEqual(multiplyMoney(a, 3), { amountMinor: 5_970, currency: 'EUR' });
  assert.deepEqual(minMoney(a, b), b);
  assert.deepEqual(zero('EUR'), { amountMinor: 0, currency: 'EUR' });
  assert.throws(() => addMoney(a, money(1, 'USD')), /No se pueden mezclar divisas/);
  assert.throws(() => money(1.5, 'EUR'), /entero seguro/);
  assert.match(formatMoney(money(1_990, 'EUR')), /19,90/);
});

test('allocateProportionally conserva exactamente el total (método del resto mayor)', () => {
  const cases: [number, number[]][] = [
    [100, [1, 1, 1]],
    [10, [1, 2, 3, 4]],
    [748, [3_980, 3_500]],
    [1, [7, 7, 7]],
    [0, [1, 2, 3]],
    [50, [0, 0]],
  ];
  for (const [total, weights] of cases) {
    const parts = allocateProportionally(total, weights);
    const expected = total > 0 && weights.some((w) => w > 0) ? total : 0;
    assert.equal(parts.length, weights.length);
    assert.equal(
      parts.reduce((a, b) => a + b, 0),
      expected,
      `total ${total} pesos ${weights.join(',')}`,
    );
    assert.ok(parts.every((p) => p >= 0));
  }
  assert.deepEqual(allocateProportionally(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocateProportionally(748, [3_980, 3_500]), [398, 350]);
});
