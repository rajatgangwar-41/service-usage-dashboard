const test = require('node:test');
const assert = require('node:assert');
const { cleanRows } = require('../lib/clean');
const { trend, aggregate } = require('../lib/metrics');

const base = { date: '2026-10-01', service: 'a', region: 'r', requests: 100, errors: 1, p95_ms: 50, cost_usd: 1 };

test('normalises service casing and removes exact duplicates', () => {
  const { rows, issues } = cleanRows([base, { ...base, service: 'A' }]);
  assert.equal(rows.length, 1);
  assert.equal(issues.duplicates_removed, 1);
  assert.equal(issues.service_name_normalised, 1);
});

test('null p95 and negative cost are nulled, not zeroed, and the row is kept', () => {
  const { rows, issues } = cleanRows([{ ...base, p95_ms: null, cost_usd: -5 }]);
  assert.equal(rows[0].p95_ms, null);
  assert.equal(rows[0].cost_usd, null);
  assert.equal(issues.p95_missing, 1);
  assert.equal(issues.cost_invalid, 1);
});

test('missing day is reported, not invented', () => {
  const { rows, issues } = cleanRows([base, { ...base, date: '2026-10-03' }]);
  assert.equal(rows.length, 2);
  assert.deepEqual(issues.missing_days, [{ service: 'a', date: '2026-10-02' }]);
});

test('null p95 is ignored in the latency average', () => {
  assert.equal(aggregate([{ ...base, p95_ms: null }, { ...base, p95_ms: 100 }]).p95_ms, 100);
});

test('trend flags a service whose error rate jumps', () => {
  const mk = (i, e) => ({ ...base, date: `2026-10-${String(i).padStart(2, '0')}`, errors: e });
  const rows = Array.from({ length: 14 }, (_, i) => mk(i + 1, i < 7 ? 1 : 5));
  assert.equal(trend(rows).status, 'worsening');
  assert.equal(trend(rows.slice(0, 7)).status, 'insufficient_data');
});
