import test from 'node:test';
import assert from 'node:assert/strict';

// discount.js is a classic script that registers itself on globalThis.
await import('../discount.js');
const {
  calculate, referenceTable, marginToMarkup, markupToMargin, requiredIncreasePercent, marginAfterDiscount, TABLE_DISCOUNTS,
} = globalThis.DiscountMargin;

// Harbor Coffee Roasters: a $40 bag of coffee, the example used in the README.
const coffee = { listPrice: 40, costMode: 'cost', unitCost: 24, discountMode: 'percent', discountPercent: 15, currentUnits: 500 };

test('new price, profit per unit and margin before and after the discount', () => {
  const r = calculate(coffee);
  assert.equal(r.status, 'ok');
  assert.equal(r.newPrice, 34);
  assert.equal(r.discountAmount, 6);
  assert.equal(r.profitBefore, 16);
  assert.equal(r.profitAfter, 10);
  assert.equal(r.marginBefore, 40);
  assert.equal(r.marginAfter, 29.41);
  assert.equal(r.markupBefore, 66.67);
});

test('share of profit given away and the sales increase needed', () => {
  const r = calculate(coffee);
  // $6 off a $16 profit is 37.5% of the profit; 16 / 10 - 1 = 60% more sales.
  assert.equal(r.profitGivenAwayPercent, 37.5);
  assert.equal(r.requiredIncreasePercent, 60);
});

test('required units are current profit divided by the new profit per unit', () => {
  const r = calculate(coffee);
  assert.deepEqual(r.current, { units: 500, profit: 8000, profitAtSameUnits: 5000, requiredUnits: 800, extraUnits: 300 });
});

test('required units round up to a whole unit', () => {
  // 30% margin, 10% off: profit 30 -> 20 per $100, 7 units * 30 / 20 = 10.5 -> 11.
  const r = calculate({ listPrice: 100, unitCost: 70, discountPercent: 10, currentUnits: 7 });
  assert.equal(r.current.requiredUnits, 11);
  assert.equal(r.current.extraUnits, 4);
});

test('floating-point noise does not add a unit', () => {
  // 0.7 - 0.4 is 0.29999999999999993 in floating point.
  const r = calculate({ listPrice: 0.7, unitCost: 0.4, discountMode: 'price', discountedPrice: 0.55, currentUnits: 1 });
  // profit 0.3 -> 0.15, so exactly 2 units.
  assert.equal(r.current.requiredUnits, 2);
});

test('the percentage formula and the price formula agree', () => {
  for (const [m, d] of [[40, 15], [30, 10], [62.5, 12.5], [55, 5]]) {
    const r = calculate({ listPrice: 80, costMode: 'margin', marginPercent: m, discountPercent: d });
    assert.equal(r.requiredIncreasePercent, requiredIncreasePercent(m, d), `margin ${m}, discount ${d}`);
    assert.equal(r.marginAfter, marginAfterDiscount(m, d));
  }
  assert.equal(requiredIncreasePercent(40, 20), 100);
  assert.equal(requiredIncreasePercent(50, 10), 25);
  assert.equal(marginAfterDiscount(40, 20), 25);
});

test('margin % input gives the same answer as the matching unit cost', () => {
  const byCost = calculate(coffee);
  const byMargin = calculate({ ...coffee, costMode: 'margin', marginPercent: 40, unitCost: 'ignored' });
  assert.deepEqual(byMargin, byCost);
});

test('the unused input of each mode is ignored', () => {
  const r = calculate({ ...coffee, marginPercent: 'abc', discountedPrice: -5 });
  assert.equal(r.newPrice, 34);
});

test('a discounted price works out the discount percentage', () => {
  const r = calculate({ ...coffee, discountMode: 'price', discountedPrice: 34, discountPercent: '' });
  assert.equal(r.discountPercent, 15);
  assert.deepEqual(r, calculate(coffee));
  const odd = calculate({ listPrice: 49.99, unitCost: 20, discountMode: 'price', discountedPrice: 39.99 });
  assert.equal(odd.discountPercent, 20);
  assert.equal(odd.discountAmount, 10);
  assert.equal(odd.profitGivenAwayPercent, 33.34);
});

test('no discount needs no extra sales', () => {
  const r = calculate({ ...coffee, discountPercent: 0 });
  assert.equal(r.requiredIncreasePercent, 0);
  assert.equal(r.profitGivenAwayPercent, 0);
  assert.equal(r.current.requiredUnits, 500);
  assert.equal(r.current.extraUnits, 0);
});

test('a zero unit cost (100% margin) still works', () => {
  const r = calculate({ listPrice: 20, unitCost: 0, discountPercent: 25 });
  assert.equal(r.marginBefore, 100);
  assert.equal(r.marginAfter, 100);
  assert.equal(r.markupBefore, null);
  assert.equal(r.requiredIncreasePercent, 33.33);
  const byMargin = calculate({ listPrice: 20, costMode: 'margin', marginPercent: 100, discountPercent: 25 });
  assert.equal(byMargin.requiredIncreasePercent, 33.33);
});

test('a discount equal to the margin means selling at cost', () => {
  const r = calculate({ ...coffee, discountPercent: 40 });
  assert.equal(r.status, 'at-cost');
  assert.equal(r.newPrice, 24);
  assert.equal(r.profitAfter, 0);
  assert.equal(r.marginAfter, 0);
  assert.equal(r.profitGivenAwayPercent, 100);
  assert.equal(r.requiredIncreasePercent, null);
  assert.equal(r.current.requiredUnits, null);
  assert.equal(r.current.extraUnits, null);
  assert.equal(r.current.profitAtSameUnits, 0);
});

test('at cost is detected through floating-point noise', () => {
  // 100 * (1 - 0.3) is 70.00000000000001 in floating point.
  const r = calculate({ listPrice: 100, costMode: 'margin', marginPercent: 30, discountPercent: 30 });
  assert.equal(r.status, 'at-cost');
  assert.equal(r.profitAfter, 0);
});

test('a discount bigger than the margin means selling below cost', () => {
  const r = calculate({ ...coffee, discountPercent: 50 });
  assert.equal(r.status, 'below-cost');
  assert.equal(r.newPrice, 20);
  assert.equal(r.profitAfter, -4);
  assert.equal(r.marginAfter, -20);
  assert.equal(r.profitGivenAwayPercent, 125);
  assert.equal(r.requiredIncreasePercent, null);
  assert.equal(r.current.profitAtSameUnits, -2000);
});

test('a 100% discount gives the product away', () => {
  const r = calculate({ ...coffee, discountPercent: 100 });
  assert.equal(r.status, 'below-cost');
  assert.equal(r.newPrice, 0);
  assert.equal(r.marginAfter, null);
});

test('current units of zero or blank leave out the units section', () => {
  assert.equal(calculate({ ...coffee, currentUnits: '' }).current, null);
  assert.equal(calculate({ ...coffee, currentUnits: 0 }).current, null);
  assert.equal(calculate({ ...coffee, currentUnits: undefined }).current, null);
});

test('numbers given as strings, as a form sends them, are accepted', () => {
  const r = calculate({ listPrice: '40', unitCost: '24', discountPercent: '15', currentUnits: '500' });
  assert.equal(r.current.requiredUnits, 800);
});

test('reference table covers 5% to 50% in steps of 5', () => {
  assert.deepEqual(TABLE_DISCOUNTS, [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  const rows = referenceTable(coffee);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.map((r) => r.requiredIncreasePercent), [14.29, 33.33, 60, 100, 166.67, 300, 700, null, null, null]);
  assert.deepEqual(rows.map((r) => r.marginAfter), [36.84, 33.33, 29.41, 25, 20, 14.29, 7.69, 0, -9.09, -20]);
  assert.deepEqual(rows.map((r) => r.status), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'at-cost', 'below-cost', 'below-cost']);
  assert.deepEqual(rows.map((r) => r.requiredUnits), [572, 667, 800, 1000, 1334, 2000, 4000, null, null, null]);
  assert.equal(rows[2].profitGivenAwayPercent, 37.5);
});

test('the reference table row matches the main result for the same discount', () => {
  const input = { listPrice: 49.99, unitCost: 23.17, discountPercent: 20, currentUnits: 340 };
  const r = calculate(input);
  const row = referenceTable(input).find((x) => x.discount === 20);
  assert.equal(row.requiredIncreasePercent, r.requiredIncreasePercent);
  assert.equal(row.marginAfter, r.marginAfter);
  assert.equal(row.requiredUnits, r.current.requiredUnits);
});

test('reference table without current units has no unit counts', () => {
  const rows = referenceTable({ ...coffee, currentUnits: '' });
  assert.ok(rows.every((r) => r.requiredUnits === null));
});

test('reference table at a 100% margin never hits cost', () => {
  const rows = referenceTable({ listPrice: 10, unitCost: 0 });
  assert.ok(rows.every((r) => r.status === 'ok'));
  assert.equal(rows[9].requiredIncreasePercent, 100);
});

test('margin to markup', () => {
  assert.equal(marginToMarkup(40), 66.67);
  assert.equal(marginToMarkup(50), 100);
  assert.equal(marginToMarkup(20), 25);
  assert.equal(marginToMarkup(0), 0);
  assert.equal(marginToMarkup('75'), 300);
});

test('markup to margin', () => {
  assert.equal(markupToMargin(100), 50);
  assert.equal(markupToMargin(25), 20);
  assert.equal(markupToMargin(300), 75);
  assert.equal(markupToMargin(0), 0);
  assert.equal(markupToMargin(66.67), 40);
});

test('markup and margin convert back and forth', () => {
  for (const m of [10, 25, 33.33, 60, 90]) {
    assert.ok(Math.abs(markupToMargin(marginToMarkup(m)) - m) < 0.01, `margin ${m}`);
  }
});

test('converter rejects invalid input', () => {
  assert.throws(() => marginToMarkup(100), /below 100%/);
  assert.throws(() => marginToMarkup(120), /below 100%/);
  assert.throws(() => marginToMarkup(-5), /cannot be negative/);
  assert.throws(() => marginToMarkup('abc'), /must be a number/);
  assert.throws(() => marginToMarkup(''), /must be a number/);
  assert.throws(() => markupToMargin(-1), /cannot be negative/);
  assert.throws(() => markupToMargin('x'), /must be a number/);
});

test('missing required inputs are rejected with a clear message', () => {
  assert.throws(() => calculate({ ...coffee, listPrice: '' }), /Enter list price/);
  assert.throws(() => calculate({ ...coffee, unitCost: ' ' }), /Enter unit cost/);
  assert.throws(() => calculate({ ...coffee, costMode: 'margin', marginPercent: '' }), /Enter current margin %/);
  assert.throws(() => calculate({ ...coffee, discountPercent: '' }), /Enter discount %/);
  assert.throws(() => calculate({ ...coffee, discountMode: 'price', discountedPrice: null }), /Enter discounted price/);
});

test('invalid numbers are rejected', () => {
  assert.throws(() => calculate({ ...coffee, listPrice: 'forty' }), /List price must be a number/);
  assert.throws(() => calculate({ ...coffee, listPrice: Infinity }), /must be a number/);
  assert.throws(() => calculate({ ...coffee, listPrice: 0 }), /more than zero/);
  assert.throws(() => calculate({ ...coffee, listPrice: -40 }), /cannot be negative/);
  assert.throws(() => calculate({ ...coffee, unitCost: -1 }), /cannot be negative/);
  assert.throws(() => calculate({ ...coffee, discountPercent: -10 }), /cannot be negative/);
  assert.throws(() => calculate({ ...coffee, discountPercent: 101 }), /more than 100%/);
  assert.throws(() => calculate({ ...coffee, currentUnits: 2.5 }), /whole number/);
  assert.throws(() => calculate({ ...coffee, currentUnits: -3 }), /cannot be negative/);
});

test('a cost at or above the list price is rejected', () => {
  assert.throws(() => calculate({ ...coffee, unitCost: 40 }), /below the list price/);
  assert.throws(() => calculate({ ...coffee, unitCost: 45 }), /below the list price/);
  assert.throws(() => calculate({ ...coffee, costMode: 'margin', marginPercent: 0 }), /more than zero/);
  assert.throws(() => calculate({ ...coffee, costMode: 'margin', marginPercent: 120 }), /more than 100%/);
});

test('a discounted price above the list price is rejected', () => {
  assert.throws(() => calculate({ ...coffee, discountMode: 'price', discountedPrice: 45 }), /higher than the list price/);
});

test('reference table rejects the same invalid input', () => {
  assert.throws(() => referenceTable({ ...coffee, listPrice: '' }), /Enter list price/);
  assert.throws(() => referenceTable({ ...coffee, unitCost: 50 }), /below the list price/);
});
