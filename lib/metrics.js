'use strict';

const round = (n, p = 2) => (n === null ? null : Math.round(n * 10 ** p) / 10 ** p);

function aggregate(rows) {
  const requests = rows.reduce((a, r) => a + r.requests, 0);
  const errors = rows.reduce((a, r) => a + r.errors, 0);
  const cost = rows.reduce((a, r) => a + (r.cost_usd ?? 0), 0);
  const lat = rows.filter((r) => r.p95_ms !== null);
  const latReq = lat.reduce((a, r) => a + r.requests, 0);
  // Request-weighted average of daily p95 (approximation: true p95 can't be rebuilt from daily p95s).
  const p95 = latReq ? lat.reduce((a, r) => a + r.p95_ms * r.requests, 0) / latReq : null;
  return {
    requests, errors, cost_usd: round(cost),
    error_rate_pct: requests ? round((errors / requests) * 100, 3) : null,
    p95_ms: round(p95, 0),
  };
}

// Error rate of the last 7 days in range vs the 7 before. Flags only clear, material worsening.
function trend(rows) {
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  if (dates.length < 14) return { status: 'insufficient_data' };
  const last = new Set(dates.slice(-7)), prev = new Set(dates.slice(-14, -7));
  const a = aggregate(rows.filter((r) => prev.has(r.date))).error_rate_pct;
  const b = aggregate(rows.filter((r) => last.has(r.date))).error_rate_pct;
  const worsening = b >= a * 1.5 && b - a >= 0.3;
  return { status: worsening ? 'worsening' : 'stable', prev_error_rate_pct: a, last_error_rate_pct: b };
}

function summarise(rows, { service, from, to } = {}) {
  let r = rows;
  if (from) r = r.filter((x) => x.date >= from);
  if (to) r = r.filter((x) => x.date <= to);
  const inRange = r;                       // the service table + insights ignore the service filter, so you can compare
  if (service) r = r.filter((x) => x.service === service);

  const services = [...new Set(inRange.map((x) => x.service))].sort().map((s) => {
    const sr = inRange.filter((x) => x.service === s);
    return { service: s, ...aggregate(sr), trend: trend(sr) };
  });

  const byDate = new Map();
  for (const x of r) { if (!byDate.has(x.date)) byDate.set(x.date, []); byDate.get(x.date).push(x); }
  const daily = [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, rs]) => ({ date, ...aggregate(rs) }));

  const insights = services.filter((s) => s.trend.status === 'worsening').map((s) =>
    `${s.service} error rate rose from ${s.trend.prev_error_rate_pct}% to ${s.trend.last_error_rate_pct}% over the last 7 days.`);
  const costliest = [...services].sort((a, b) => b.cost_usd - a.cost_usd)[0];
  if (costliest) insights.push(`${costliest.service} is the biggest cost: $${costliest.cost_usd} in this period.`);

  return { kpis: aggregate(r), services, daily, insights };
}

module.exports = { aggregate, trend, summarise };
