// How big couch fights look and run: the real TV page with computer brains in every seat, no phones needed.
//   node tests/crowd-perf.js        prints the time to compute + draw one frame with 4, 6 and 8 fighters (16.7 ms = 60 FPS),
//                                   on this machine and slowed 6x to stand in for a weak TV browser; screenshots in /tmp/crowd-*.png
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png' };
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type':types[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(b); })).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  const b = await chromium.launch();
  for (const n of [4, 6, 8]) for (const slow of [1, 6]){
    const p = await (await b.newContext({ viewport:{ width:1280, height:720 } })).newPage(); let errs = 0; p.on('pageerror', () => errs++);
    await p.goto(`http://127.0.0.1:${srv.address().port}/couch/?max=8&broker=127.0.0.1:1`); await p.waitForTimeout(1500);
    if (slow > 1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate:slow });
    const r = await p.evaluate(async n => {
      const ids = FIGHTERS.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, n); window.requestAnimationFrame = () => 0; // the loop is driven from here
      seats = ids.map((k, i) => ({ k, human:false, owner:i })); startRun(2, false); ownerOf = f => f.seat; $('lobby').style.display = 'none'; mode = 'fight';
      const step1 = () => { step(); }, draw = () => { fighters.forEach(f => { f.isPlayer = true; }); render(); fighters.forEach(f => { f.isPlayer = false; }); };
      const ms = []; for (let i = 0; i < 1200 && mode === 'fight'; i++){ const t = performance.now(); step1(); draw(); ctx.getImageData(0, 0, 1, 1); ms.push(performance.now() - t); if (i % 60 === 0) await new Promise(r => setTimeout(r, 0)); }
      ms.sort((a, b) => a - b); return { med:ms[ms.length >> 1], p99:ms[Math.floor(ms.length * 0.99)] }; }, n);
    console.log(`${n} fighters${slow > 1 ? `, ${slow}x slower machine` : ''}: ${r.med.toFixed(1)} ms a frame, slowest 1% ${r.p99.toFixed(1)} ms${errs ? ', PAGE ERRORS ' + errs : ''}`);
    if (slow === 1) for (const k of [1, 2]){ await p.evaluate(() => { for (let i = 0; i < 200; i++) step(); fighters.forEach(f => { f.isPlayer = true; }); render(); fighters.forEach(f => { f.isPlayer = false; }); }); await p.screenshot({ path:`/tmp/crowd-${n}-${k}.png` }); }
    await p.close();
  }
  await b.close(); srv.close();
})();
