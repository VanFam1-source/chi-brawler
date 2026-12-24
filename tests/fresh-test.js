// Update check: a browser holding an old copy must show the new version by itself (js/fresh.js).
//   node tests/fresh-test.js
// Serves the game the way GitHub Pages does (keep for 10 minutes, with an ETag), changes a file behind the browser's back,
// and opens the page again.
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0, old = true, loads = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    fs.readFile(path.join(ROOT, u), (e, b) => { if (e){ r.writeHead(404); return r.end(); }
      if (old && u === '/js/data.js') b = Buffer.from(b.toString().replace('...(ROSTER14 ? WIFE_FIGHTERS : [])', '...[]'));
      const etag = '"' + crypto.createHash('md5').update(b).digest('hex') + '"', h = { etag, 'cache-control':'max-age=600', 'content-type':types[path.extname(u)] || 'application/octet-stream' };
      if (q.headers['if-none-match'] === etag){ r.writeHead(304, h); return r.end(); } r.writeHead(200, h); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const br = await chromium.launch(), pg = await (await br.newContext({ viewport:{ width:844, height:390 } })).newPage();
  pg.on('load', () => loads++); pg.on('pageerror', e => ok(false, 'page error: ' + e.message));
  const count = () => pg.evaluate(() => FIGHTERS.length), open = async () => { loads = 0; await pg.goto(base); await sleep(2500); };
  await open(); const before = await count(); ok(before > 0 && loads === 1, 'first visit: the old version, ' + before + ' fighters, one load');
  await open(); ok(loads === 1, 'nothing changed: no reload');
  old = false; await open(); const after = await count(); ok(after === before + 6, 'after an update: ' + after + ' fighters without anyone pressing anything'); ok(loads === 2, 'it reloaded exactly once (' + loads + ' loads)');
  await open(); ok(loads === 1, 'and stays put afterwards');
  await br.close(); srv.close(); console.log(fails ? fails + ' problem(s)' : 'all update checks passed'); process.exit(fails ? 1 : 0);
})();
