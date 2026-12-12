'use strict';
// Builds docs/index.html: the same page, with the data and the same lib/ code bundled in,
// so it runs on static hosting (GitHub Pages) with no server. `fetch('/api/summary')` is
// answered in the browser by the same cleanRows/summarise functions the Node API uses.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

const wrap = (code) => `(function(){var module={exports:{}};var require=function(n){return window.__mods[n]};${code}\nreturn module.exports})()`;
const shim = `<script>
window.__mods = {};
window.__mods['./clean'] = ${wrap(read('lib', 'clean.js'))};
window.__mods['./metrics'] = ${wrap(read('lib', 'metrics.js'))};
(function () {
  var raw = ${read('data', 'service-usage.json').trim()};
  var out = window.__mods['./clean'].cleanRows(raw), rows = out.rows, issues = out.issues;
  var dates = rows.map(function (r) { return r.date; }).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
  var services = rows.map(function (r) { return r.service; }).filter(function (d, i, a) { return a.indexOf(d) === i; }).sort();
  var meta = { services: services, from: dates[0], to: dates[dates.length - 1] };
  var realFetch = window.fetch;
  window.fetch = function (url, opts) {
    if (String(url).indexOf('/api/summary') !== 0) return realFetch(url, opts);
    var q = Object.fromEntries(new URL(url, location.href).searchParams);
    var body = Object.assign({ meta: meta, quality: issues }, window.__mods['./metrics'].summarise(rows, q));
    return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }));
  };
})();
</script>`;

let html = read('public', 'index.html');
if (!html.includes('<script>')) throw new Error('no <script> found in public/index.html');
html = html.replace('<script>', () => shim + '\n<script>');
fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'index.html'), html);
console.log('wrote docs/index.html (' + html.length + ' bytes)');
