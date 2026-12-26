// UI wiring: reads the form, calls DiscountMargin.calculate and DiscountMargin.referenceTable,
// renders the results, the reference table and the markup/margin converter, and remembers
// inputs in localStorage.
(function () {
  'use strict';

  const STORAGE_KEY = 'discount-margin-calculator:v1';
  const DEFAULTS = {
    currency: 'USD',
    listPrice: '40',
    costMode: 'cost',
    unitCost: '24',
    marginPercent: '40',
    discountMode: 'percent',
    discountPercent: '15',
    discountedPrice: '34',
    currentUnits: '500',
    convMargin: '40',
    convMarkup: '66.67',
  };
  const INPUTS = ['currency', 'listPrice', 'unitCost', 'marginPercent', 'discountPercent', 'discountedPrice', 'currentUnits', 'convMargin', 'convMarkup'];
  const RADIOS = ['costMode', 'discountMode'];

  const $ = (id) => document.getElementById(id);
  let lastSummary = '';

  function load() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
  }

  function save(state) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  }

  function readForm() {
    const state = {};
    INPUTS.forEach((k) => { state[k] = $(k).value; });
    RADIOS.forEach((name) => {
      const checked = document.querySelector(`input[name="${name}"]:checked`);
      state[name] = checked ? checked.value : DEFAULTS[name];
    });
    return state;
  }

  function writeForm(state) {
    INPUTS.forEach((k) => { $(k).value = state[k]; });
    if (!$('currency').value) $('currency').value = DEFAULTS.currency;
    RADIOS.forEach((name) => {
      const radios = document.querySelectorAll(`input[name="${name}"]`);
      let found = false;
      radios.forEach((r) => { r.checked = r.value === state[name]; found = found || r.checked; });
      if (!found) radios[0].checked = true;
    });
  }

  // Whole amounts without decimals, anything else to the cent.
  function money(n, currency) {
    const digits = Number.isInteger(n) ? 0 : 2;
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
  }

  const count = (n) => n.toLocaleString();
  const percent = (n) => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
  const plural = (n, word) => `${count(n)} ${word}${Math.abs(n) === 1 ? '' : 's'}`;
  const signedMoney = (n, currency) => (n < 0 ? `−${money(-n, currency)}` : money(n, currency));

  function showModes(state) {
    $('unitCost-field').hidden = state.costMode !== 'cost';
    $('marginPercent-field').hidden = state.costMode !== 'margin';
    $('discountPercent-field').hidden = state.discountMode !== 'percent';
    $('discountedPrice-field').hidden = state.discountMode !== 'price';
  }

  function setText(id, text, negative) {
    $(id).textContent = text;
    $(id).classList.toggle('negative', Boolean(negative));
  }

  function render() {
    const state = readForm();
    save(state);
    showModes(state);
    const fmt = (n) => signedMoney(n, state.currency);
    try {
      const r = DiscountMargin.calculate(state);
      $('error').hidden = true;
      $('output').hidden = false;
      $('table-panel').hidden = false;

      const ok = r.status === 'ok';
      $('increase').textContent = ok ? percent(r.requiredIncreasePercent) : 'No lift';
      $('increase-unit').textContent = ok ? ' more sales' : ' can make it back';
      $('warning').hidden = ok;
      $('warning').textContent = r.status === 'at-cost'
        ? `A ${percent(r.discountPercent)} discount equals your whole ${percent(r.marginBefore)} margin, so you sell at cost and make nothing on each sale. No extra volume brings the profit back.`
        : r.status === 'below-cost'
          ? `A ${percent(r.discountPercent)} discount is bigger than your ${percent(r.marginBefore)} margin, so you lose ${money(-r.profitAfter, state.currency)} on every sale. Selling more only makes the loss bigger.`
          : '';

      setText('price-before', fmt(r.listPrice));
      setText('price-after', fmt(r.newPrice));
      setText('profit-before', fmt(r.profitBefore));
      setText('profit-after', fmt(r.profitAfter), r.profitAfter <= 0);
      setText('margin-before', percent(r.marginBefore));
      setText('margin-after', r.marginAfter === null ? '–' : percent(r.marginAfter), r.marginAfter !== null && r.marginAfter <= 0);
      setText('discount', `${percent(r.discountPercent)} (${fmt(r.discountAmount)})`);
      setText('given-away', percent(r.profitGivenAwayPercent), r.profitGivenAwayPercent >= 100);
      setText('unit-cost', fmt(r.unitCost));
      setText('markup', r.markupBefore === null ? '–' : percent(r.markupBefore));

      const lines = [
        `Discount: ${percent(r.discountPercent)} off ${fmt(r.listPrice)} = ${fmt(r.newPrice)}`,
        `Profit per unit: ${fmt(r.profitBefore)} before, ${fmt(r.profitAfter)} after`,
        `Margin: ${percent(r.marginBefore)} before, ${r.marginAfter === null ? 'n/a' : percent(r.marginAfter)} after`,
        `Profit given away: ${percent(r.profitGivenAwayPercent)}`,
        ok
          ? `Sales increase needed for the same profit: ${percent(r.requiredIncreasePercent)}`
          : `Sales increase needed for the same profit: not possible (${r.status === 'at-cost' ? 'selling at cost' : 'selling below cost'})`,
      ];

      $('current-result').hidden = !r.current;
      if (r.current) {
        const c = r.current;
        $('c-units-label').textContent = count(c.units);
        setText('c-profit', fmt(c.profit));
        setText('c-same', fmt(c.profitAtSameUnits), c.profitAtSameUnits <= 0);
        setText('c-required', c.requiredUnits === null ? 'Not possible' : count(c.requiredUnits), c.requiredUnits === null);
        setText('c-extra', c.extraUnits === null ? '–' : `+${count(c.extraUnits)}`);
        lines.push(c.requiredUnits === null
          ? `At ${plural(c.units, 'unit')} a month: profit ${fmt(c.profit)} now, ${fmt(c.profitAtSameUnits)} after the discount, and no volume makes it back`
          : `At ${plural(c.units, 'unit')} a month: profit ${fmt(c.profit)} now; you need ${plural(c.requiredUnits, 'unit')} (+${count(c.extraUnits)}) to match it`);
      }

      renderTable(state, r, lines);
      lastSummary = lines.join('\n');
    } catch (err) {
      $('error').textContent = err.message;
      $('error').hidden = false;
      $('output').hidden = true;
      $('table-panel').hidden = true;
    }
  }

  function renderTable(state, r, lines) {
    const rows = DiscountMargin.referenceTable(state);
    const showUnits = Boolean(r.current);
    $('units-col').hidden = !showUnits;
    $('table-margin').textContent = percent(r.marginBefore);
    const body = $('table-body');
    body.textContent = '';
    lines.push('', `Discounts at a ${percent(r.marginBefore)} margin:`);
    rows.forEach((row) => {
      const tr = document.createElement('tr');
      if (Math.abs(row.discount - r.discountPercent) < 1e-9) tr.className = 'current';
      const lift = row.status === 'ok'
        ? cell(`+${percent(row.requiredIncreasePercent)}`)
        : cell(row.status === 'at-cost' ? 'Never (at cost)' : 'Never (below cost)', 'never');
      tr.append(
        cell(`${row.discount}%`),
        cell(percent(row.marginAfter), row.marginAfter <= 0 ? 'negative' : ''),
        cell(percent(row.profitGivenAwayPercent), 'col-given'),
        lift,
      );
      if (showUnits) tr.append(cell(row.requiredUnits === null ? '–' : count(row.requiredUnits), 'col-units'));
      body.append(tr);
      lines.push(`${row.discount}% off: ${row.status === 'ok' ? `+${percent(row.requiredIncreasePercent)} sales needed` : `never (${row.status === 'at-cost' ? 'at cost' : 'below cost'})`}`);
    });
  }

  function cell(text, className) {
    const td = document.createElement('td');
    td.textContent = text;
    if (className) td.className = className;
    return td;
  }

  // The converter: typing in one box fills the other.
  function convert(from) {
    const state = readForm();
    const err = $('conv-error');
    try {
      if (from === 'margin') {
        if (state.convMargin.trim() === '') { $('convMarkup').value = ''; err.hidden = true; save(readForm()); return; }
        $('convMarkup').value = DiscountMargin.marginToMarkup(state.convMargin);
      } else {
        if (state.convMarkup.trim() === '') { $('convMargin').value = ''; err.hidden = true; save(readForm()); return; }
        $('convMargin').value = DiscountMargin.markupToMargin(state.convMarkup);
      }
      err.hidden = true;
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
    }
    save(readForm());
  }

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(lastSummary);
      $('copy-status').textContent = 'Copied.';
    } catch {
      $('copy-status').textContent = 'Could not copy. Select the numbers and copy them manually.';
    }
  }

  writeForm(load());
  $('calc-form').addEventListener('input', render);
  $('calc-form').addEventListener('submit', (e) => e.preventDefault());
  $('convMargin').addEventListener('input', () => convert('margin'));
  $('convMarkup').addEventListener('input', () => convert('markup'));
  $('reset').addEventListener('click', () => {
    writeForm(DEFAULTS);
    $('conv-error').hidden = true;
    render();
    $('copy-status').textContent = '';
  });
  $('copy').addEventListener('click', copySummary);
  render();
})();
