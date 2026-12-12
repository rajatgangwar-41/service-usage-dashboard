const test = require('node:test');
const assert = require('node:assert');
const server = require('../server');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); })));
test.after(() => server.close());

const get = async (p) => { const r = await fetch(base + p); return { status: r.status, body: await r.json() }; };

test('summary returns 8 services, cleaned data and a quality report', async () => {
  const { status, body } = await get('/api/summary');
  assert.equal(status, 200);
  assert.equal(body.services.length, 8);
  assert.equal(body.quality.duplicates_removed, 2);
  assert.equal(body.daily.length, 30);
});

test('search is flagged as worsening', async () => {
  const { body } = await get('/api/summary');
  assert.equal(body.services.find((s) => s.service === 'search').trend.status, 'worsening');
});

test('service and date filters narrow the KPIs', async () => {
  const all = (await get('/api/summary')).body.kpis.requests;
  const one = (await get('/api/summary?service=search&from=2026-10-20')).body;
  assert.ok(one.kpis.requests < all);
  assert.equal(one.daily[0].date, '2026-10-20');
});

test('bad input gets a 400, not a crash', async () => {
  assert.equal((await get('/api/summary?service=nope')).status, 400);
  assert.equal((await get('/api/summary?from=yesterday')).status, 400);
});
