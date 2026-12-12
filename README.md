# Service usage dashboard

The page an ops lead opens first: 30 days of usage for 8 services, with what needs attention at the top.

## Run
```
npm start        # prints the URL (default port 3000; if busy it tries 3001, 3002, ...)
PORT=4000 npm start   # pick your own port (PowerShell: $env:PORT=4000; npm start)
npm test         # 9 tests: data cleaning, trend logic, API
```

## What it shows
- **Headline numbers:** error rate, p95 latency, cost, requests (filtered by service and date range).
- **Needs attention:** flags a service whose error rate over the last 7 days is ≥1.5× and ≥0.3pp above the prior 7 days. In this data that is `search` (0.84% → 2.7%).
- Service table (click a row to focus, click a header to sort, search box), a daily error-rate chart with hover details, quick ranges (7d / 14d / all), light and dark mode, and a "data quality" panel.
- On ranges under 14 days the page says trend alerts are paused instead of silently hiding them.

API: `GET /api/summary?service=&from=YYYY-MM-DD&to=YYYY-MM-DD`

## Data problems found and what I did (`lib/clean.js`)
| Problem | Handling |
|---|---|
| `Payments-API` casing variant | normalised to lowercase |
| Exact duplicate rows (payments-api on 2026-10-12, plus the casing variant) | de-duplicated by date+service |
| `p95_ms` null (2 rows) | kept; excluded from latency only (not treated as 0) |
| Negative `cost_usd` (search, 2026-10-09) | kept; excluded from cost only, so cost is understated slightly. Could be a refund or a bug; flagged, not guessed |
| web-gateway has no row for 2026-10-19 | reported, not interpolated |

Every fix is counted and shown on the page.

## Caveats
- p95 across days is a request-weighted average of daily p95s, an approximation.
- Trend needs ≥14 days in range, otherwise it shows "insufficient data".

## One thing I'd change
Alert thresholds are hard-coded; I'd make them configurable per service and compare against a same-weekday baseline rather than the previous 7 days.

## How it was built
Built with Claude Code (not Codex). I inspected the data first, listed the problems, decided how each is handled, then built the API, tests and UI around that. The cleaning and trend rules are mine to defend: see `lib/clean.js` and `lib/metrics.js`.

## Live demo (static)
`docs/index.html` is the same page with the data and the same `lib/` code bundled in, so it runs on GitHub Pages without a server (`npm run build:static` regenerates it). The Node API (`npm start`) is the real server version; the static page calls the same `cleanRows` and `summarise` functions in the browser instead of over HTTP.
