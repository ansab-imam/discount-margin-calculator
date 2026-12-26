// Pure discount and margin maths, shared by the browser and the tests.
// Written as a plain script that attaches to globalThis (no import/export) so it
// loads via a classic <script> tag on file:// and can still be imported by Node.
(function (root) {
  'use strict';

  // Round at the edges so floating-point noise never reaches the UI.
  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

  // You can't sell part of a unit, so unit counts always round up.
  // The small tolerance stops 800.0000000000001 (float noise) becoming 801.
  const ceilUnits = (n) => Math.max(0, Math.ceil(n - 1e-9));

  // Anything this close to zero is zero: 100 * (1 - 0.4) - 60 should not count as a loss.
  const nearZero = (n, scale) => Math.abs(n) < 1e-9 * Math.max(1, Math.abs(scale));

  const TABLE_DISCOUNTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

  function isBlank(value) {
    return value === null || value === undefined || String(value).trim() === '';
  }

  function toNumber(value, label) {
    const n = Number(value);
    if (isBlank(value) || !Number.isFinite(n)) throw new RangeError(`${label} must be a number`);
    if (n < 0) throw new RangeError(`${label} cannot be negative`);
    return n;
  }

  function required(value, label) {
    if (isBlank(value)) throw new RangeError(`Enter ${label.charAt(0).toLowerCase()}${label.slice(1)}`);
    return toNumber(value, label);
  }

  function optional(value, label) {
    return isBlank(value) ? null : toNumber(value, label);
  }

  // Margin is profit as a share of the selling price; markup is profit as a share of cost.
  // Both take and return percentages (40 means 40%).
  function marginToMarkup(marginPercent) {
    const m = toNumber(marginPercent, 'Margin');
    if (m >= 100) throw new RangeError('Margin must be below 100% to convert to markup (a 100% margin means the cost is zero, so markup is infinite)');
    return round2((m / (100 - m)) * 100);
  }

  function markupToMargin(markupPercent) {
    const k = toNumber(markupPercent, 'Markup');
    return round2((k / (100 + k)) * 100);
  }

  // Sales increase needed to earn the same total profit after a discount, from percentages
  // of the list price: old margin / (old margin - discount) - 1. Null when the discount
  // wipes out the whole margin, because then no extra volume brings the profit back.
  function requiredIncreasePercent(marginPercent, discountPercent) {
    const left = marginPercent - discountPercent;
    if (left <= 0 || nearZero(left, marginPercent)) return null;
    return round2((marginPercent / left - 1) * 100);
  }

  // Margin on the discounted price: (old margin - discount) / (1 - discount).
  function marginAfterDiscount(marginPercent, discountPercent) {
    if (discountPercent >= 100) return null;
    const left = marginPercent - discountPercent;
    return round2(nearZero(left, marginPercent) ? 0 : (left / (100 - discountPercent)) * 100);
  }

  function readCost(input, listPrice) {
    if (input.costMode === 'margin') {
      const m = required(input.marginPercent, 'Current margin %');
      if (m === 0) throw new RangeError('Current margin % must be more than zero: there is no profit to discount');
      if (m > 100) throw new RangeError('Current margin % cannot be more than 100%');
      return listPrice * (1 - m / 100);
    }
    const cost = required(input.unitCost, 'Unit cost');
    if (cost >= listPrice) {
      throw new RangeError('Unit cost must be below the list price: at that cost you already make no profit before any discount');
    }
    return cost;
  }

  function readDiscount(input, listPrice) {
    if (input.discountMode === 'price') {
      const price = required(input.discountedPrice, 'Discounted price');
      if (price > listPrice) throw new RangeError('Discounted price cannot be higher than the list price');
      return { newPrice: price, discountPercent: ((listPrice - price) / listPrice) * 100 };
    }
    const d = required(input.discountPercent, 'Discount %');
    if (d > 100) throw new RangeError('Discount % cannot be more than 100%');
    return { newPrice: listPrice * (1 - d / 100), discountPercent: d };
  }

  function calculate(input) {
    const listPrice = required(input.listPrice, 'List price');
    if (listPrice === 0) throw new RangeError('List price must be more than zero');
    const cost = readCost(input, listPrice);
    const { newPrice, discountPercent } = readDiscount(input, listPrice);
    const currentUnits = optional(input.currentUnits, 'Current monthly units');
    if (currentUnits !== null && !Number.isInteger(currentUnits)) {
      throw new RangeError('Current monthly units must be a whole number');
    }

    const profitBefore = listPrice - cost;
    let profitAfter = newPrice - cost;
    if (nearZero(profitAfter, listPrice)) profitAfter = 0;
    const marginBefore = (profitBefore / listPrice) * 100;
    const discountAmount = listPrice - newPrice;

    // 'ok' while some profit is left, 'at-cost' when the discount eats the whole margin,
    // 'below-cost' when every sale loses money.
    const status = profitAfter > 0 ? 'ok' : profitAfter === 0 ? 'at-cost' : 'below-cost';
    const increase = status === 'ok' ? round2((profitBefore / profitAfter - 1) * 100) : null;

    const result = {
      status,
      listPrice: round2(listPrice),
      unitCost: round2(cost),
      newPrice: round2(newPrice),
      discountAmount: round2(discountAmount),
      discountPercent: round2(discountPercent),
      profitBefore: round2(profitBefore),
      profitAfter: round2(profitAfter),
      marginBefore: round2(marginBefore),
      marginAfter: newPrice > 0 ? round2((profitAfter / newPrice) * 100) : null,
      markupBefore: cost > 0 ? round2((profitBefore / cost) * 100) : null,
      profitGivenAwayPercent: round2((discountAmount / profitBefore) * 100),
      requiredIncreasePercent: increase,
      current: null,
    };

    if (currentUnits !== null && currentUnits > 0) {
      const currentProfit = currentUnits * profitBefore;
      const units = status === 'ok' ? ceilUnits(currentProfit / profitAfter) : null;
      result.current = {
        units: currentUnits,
        profit: round2(currentProfit),
        // Profit if you sell the same number of units at the discounted price.
        profitAtSameUnits: round2(currentUnits * profitAfter),
        requiredUnits: units,
        extraUnits: units === null ? null : units - currentUnits,
      };
    }
    return result;
  }

  // Reference table: for each discount from 5% to 50%, what it does at the user's margin.
  // Takes the same input as calculate() and uses the unrounded margin, so its rows agree
  // with the main result when the discount is one of the table's steps.
  function referenceTable(input) {
    const listPrice = required(input.listPrice, 'List price');
    if (listPrice === 0) throw new RangeError('List price must be more than zero');
    const cost = readCost(input, listPrice);
    const m = ((listPrice - cost) / listPrice) * 100;
    const units = optional(input.currentUnits, 'Current monthly units');
    return TABLE_DISCOUNTS.map((d) => {
      const increase = requiredIncreasePercent(m, d);
      const left = m - d;
      const status = increase !== null ? 'ok' : nearZero(left, m) ? 'at-cost' : 'below-cost';
      return {
        discount: d,
        status,
        marginAfter: marginAfterDiscount(m, d),
        profitGivenAwayPercent: m > 0 ? round2((d / m) * 100) : null,
        requiredIncreasePercent: increase,
        requiredUnits: increase !== null && units ? ceilUnits((units * m) / left) : null,
      };
    });
  }

  root.DiscountMargin = {
    calculate,
    referenceTable,
    marginToMarkup,
    markupToMargin,
    requiredIncreasePercent,
    marginAfterDiscount,
    TABLE_DISCOUNTS,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
