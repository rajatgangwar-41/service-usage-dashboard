'use strict';
// Turns raw rows into trustworthy rows and reports every fix, so nothing is silently changed.

const NUM_FIELDS = ['requests', 'errors', 'p95_ms', 'cost_usd'];
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function cleanRows(raw) {
  const issues = { service_name_normalised: 0, duplicates_removed: 0, p95_missing: 0, cost_invalid: 0, rows_dropped: 0, missing_days: [] };
  const seen = new Set();
  const rows = [];

  for (const r of raw) {
    const service = String(r.service ?? '').trim().toLowerCase();
    if (!service || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))) { issues.rows_dropped++; continue; }
    if (service !== r.service) issues.service_name_normalised++;

    const row = { date: r.date, service, region: r.region ?? null };
    for (const f of NUM_FIELDS) row[f] = isNum(r[f]) && r[f] >= 0 ? r[f] : null;

    // requests/errors are the backbone of every metric: drop the row if they are unusable.
    if (row.requests === null || row.errors === null || row.errors > row.requests) { issues.rows_dropped++; continue; }
    if (row.p95_ms === null) issues.p95_missing++;      // kept: volume/error data is still valid
    if (row.cost_usd === null) issues.cost_invalid++;   // kept: a negative cost is not a real charge

    const key = row.date + '|' + service;
    if (seen.has(key)) { issues.duplicates_removed++; continue; }
    seen.add(key);
    rows.push(row);
  }

  // Report days where a service has no row inside the overall date span (gaps are not filled).
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  if (dates.length) {
    const all = [];
    for (let t = Date.parse(dates[0]); t <= Date.parse(dates[dates.length - 1]); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
    for (const s of new Set(rows.map((r) => r.service))) {
      const have = new Set(rows.filter((r) => r.service === s).map((r) => r.date));
      for (const d of all) if (!have.has(d)) issues.missing_days.push({ service: s, date: d });
    }
  }
  return { rows, issues };
}

module.exports = { cleanRows };
