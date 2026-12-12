'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { cleanRows } = require('./lib/clean');
const { summarise } = require('./lib/metrics');

const { rows, issues } = cleanRows(JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'service-usage.json'), 'utf8')));
const dates = [...new Set(rows.map((r) => r.date))].sort();
const meta = { services: [...new Set(rows.map((r) => r.service))].sort(), from: dates[0], to: dates[dates.length - 1] };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const json = (o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (url.pathname === '/api/summary') {
    const q = Object.fromEntries(url.searchParams);
    if (q.service && !meta.services.includes(q.service)) return json({ error: 'unknown service' }, 400);
    if ((q.from && !DATE.test(q.from)) || (q.to && !DATE.test(q.to))) return json({ error: 'dates must be YYYY-MM-DD' }, 400);
    return json({ meta, quality: issues, ...summarise(rows, q) });
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  json({ error: 'not found' }, 404);
});

// Start on PORT (default 3000); if it is taken, try the next few ports instead of crashing.
function start(port, attemptsLeft = 10) {
  server.removeAllListeners('error');
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0) return start(port + 1, attemptsLeft - 1);
    throw err;
  });
  server.listen(port);
}

if (require.main === module) {
  server.on('listening', () => console.log(`Dashboard running at http://localhost:${server.address().port}`));
  start(Number(process.env.PORT) || 3000);
}
module.exports = server;
