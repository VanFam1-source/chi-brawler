// Zoom check: the phone controller and the solo game must stay playable whatever the fingers do.
//   node tests/zoom-test.js [other checkout to test instead]
// It plays the part of a browser that ignores the page's zoom rules (iPhone Safari ignores user-scalable=no):
// the viewport limits and touch-action are stripped, then real pinches and double taps are sent.
// What it can't prove: Safari itself. This is Chromium pretending.
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { if (e){ r.writeHead(404); return r.end(); }
      if (f.endsWith('.html')) b = b.toString().replace(/,maximum-scale=1,user-scalable=no/, ',maximum-scale=5').replace(/touch-action:[^;}]+/g, 'touch-action:auto');
      r.writeHead(200, { 'content-type':types[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const br = await chromium.launch(), errors = [];
  for (const [name, url, start, dash] of [
    ['phone controller', '/couch/pad.html', () => show('padv'), '#bD'],
    ['solo game', '/', () => { startRun(0, false); }, '#bK']]){
    console.log(name);
    const ctx = await br.newContext({ viewport:{ width:844, height:390 }, hasTouch:true, isMobile:true }), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg);
    pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(base + url); await sleep(400); await pg.evaluate(start); await sleep(300);
    const scale = () => pg.evaluate(() => visualViewport.scale), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints:pts.map(([x, y], id) => ({ x, y, id })) });
    const at = async s => { const b = await pg.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const A = await at('#bP'), D = await at(dash);
    // two thumbs landing on ATTACK and DASH and spreading apart
    await touch('touchStart', [A, D]); for (let i = 1; i <= 12; i++){ await touch('touchMove', [[A[0] - i * 14, A[1]], [D[0] + i * 3, D[1]]]); await sleep(16); } await touch('touchEnd', []); await sleep(300);
    ok(Math.abs(await scale() - 1) < .01, 'two fingers spreading on the buttons does not zoom (scale ' + (await scale()).toFixed(2) + ')');
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor:1 });
    for (let i = 0; i < 6; i++){ await touch('touchStart', [A]); await sleep(25); await touch('touchEnd', []); await sleep(45); } await sleep(500);
    ok(Math.abs(await scale() - 1) < .01, 'hammering ATTACK does not zoom (scale ' + (await scale()).toFixed(2) + ')');
    // forced zoom: everything must still be on screen, and the stick must appear under the thumb  (3 px of slack: the ring's own border)
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor:2 }); await sleep(300);
    const r = await pg.evaluate(ids => { const v = visualViewport; return { s:v.scale, out:ids.filter(q => { const b = document.querySelector(q).getBoundingClientRect();
      return b.left < v.offsetLeft - 1 || b.top < v.offsetTop - 1 || b.right > v.offsetLeft + v.width + 1 || b.bottom > v.offsetTop + v.height + 3; }) }; }, ['#bP', '#bJ', '#bS', dash, '#stickZone']);
    ok(r.s > 1.9 && !r.out.length, `forced to ${r.s}x: every control still on screen` + (r.out.length ? ', but not ' + r.out : ''));
    const st = await pg.evaluate(() => { const v = visualViewport, x = v.offsetLeft + v.width * .2, y = v.offsetTop + v.height * .6, z = document.getElementById('stickZone'); z.setPointerCapture = () => {};
      z.dispatchEvent(new PointerEvent('pointerdown', { pointerId:9, clientX:x, clientY:y, bubbles:true })); const b = document.getElementById('stickBase').getBoundingClientRect();
      z.dispatchEvent(new PointerEvent('pointerup', { pointerId:9, bubbles:true })); return Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y); });
    ok(st < 3, 'stick appears under the thumb while zoomed (off by ' + st.toFixed(1) + ' px)');
    await pg.screenshot({ path:'/tmp/zoom-' + name.split(' ')[0] + '.png' });
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor:1 }); await sleep(200);
    ok(await pg.evaluate(() => !document.body.style.transform), 'back to normal when the zoom ends');
    if (url !== '/'){ // buttons and the code box still work by touch
      await pg.evaluate(() => { show('pickv'); window.__n = 0; document.getElementById('next').disabled = false; document.getElementById('next').addEventListener('click', () => window.__n++); });
      for (let i = 0; i < 4; i++) await pg.tap('#next');
      ok(await pg.evaluate(() => window.__n) === 4, '4 quick taps on a picker arrow = 4 presses');
      await pg.evaluate(() => show('joinv')); await pg.tap('#codeIn'); ok(await pg.evaluate(() => document.activeElement.id === 'codeIn'), 'the room code box still takes focus');
    }
    await ctx.close();
  }
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await br.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
