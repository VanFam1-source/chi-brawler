// The STORY opening scene in a real browser: by keyboard on a PC, by touch on phones, skipped and played through.
//   node tests/story-test.js      (pictures land in /tmp/story-*.png)
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type':types[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch(), errors = [];
  const PHONE = { viewport:{ width:844, height:390 }, screen:{ width:844, height:390 }, hasTouch:true, isMobile:true };
  const S = (pg, e) => pg.evaluate(e), shot = (pg, n) => pg.screenshot({ path:'/tmp/story-' + n + '.png' });
  const open = async (o, at = '/') => { const pg = await (await br.newContext(o)).newPage(); pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (/frame error/.test(m.text())) errors.push(m.text()); }); await pg.goto(base + at); await sleep(900); return pg; };
  const at = async (pg, i, t, n) => { await S(pg, `scene.i = ${i}; scene.t = ${t}; scene.over = ${i === 0 && t < 0}; 0`); await sleep(60); await shot(pg, n); };
  const until = async (pg, e, ms) => { for (let k = 0; k < ms / 50; k++){ if (await S(pg, e)) return true; await sleep(50); } return false; };

  for (const [n, o] of [['pc', { viewport:{ width:1280, height:720 } }], ['phone', PHONE], ['small', { ...PHONE, viewport:{ width:667, height:375 } }]]){
    console.log(n); const pg = await open(o), press = () => o.hasTouch ? pg.touchscreen.tap(200, 200) : pg.keyboard.press('KeyZ');
    const story = async () => { await S(pg, 'mode = "title"; modeT = 0; titleOpen = true; openSolo(2); 0'); await sleep(300);
      if (o.hasTouch){ const p = await S(pg, '(() => { const b = uiButtons[2], r = cv.getBoundingClientRect(); return [r.left + (b.x + b.w / 2) / W * r.width, r.top + (b.y + b.h / 2) / H * r.height]; })()'); await pg.touchscreen.tap(...p); } else await pg.keyboard.press('KeyZ'); await sleep(80); };
    await story(); ok(await S(pg, 'mode === "scene" && scene.i === 0 && song === null'), 'STORY starts the opening scene, music off');
    await at(pg, 0, -18, n + '-1-dark'); await at(pg, 0, 30, n + '-2-typing'); await at(pg, 0, 120, n + '-3-year'); await at(pg, 1, 125, n + '-4-wasteland');
    const r = await S(pg, 'showAt(scene.shots[1])'); await at(pg, 1, r + 1, n + '-5-flash'); await at(pg, 1, r + 14, n + '-6-reveal'); await at(pg, 1, r + 120, n + '-7-skyline'); await at(pg, 1, r + 188, n + '-8-flare');
    for (const [i, m] of [[2, 'ironmike'], [3, 'friends'], [4, 'warriors']]){ ok(await until(pg, `PANELS.${m}.img.naturalWidth > 600`, 4000), m + ' is loaded'); await at(pg, i, 160, n + '-a' + i); }
    ok(await S(pg, `[2, 3, 4].every(i => { scene.i = i; scene.t = 3; scene.seen = modeT; renderScene(); return ctx.getImageData(2, 2, 1, 1).data[0] < 20; })`), 'the paintings fade in without the lightning');
    for (const t of [60, 128, 162, 320, 345, 420, 590]) await at(pg, 5, t, n + '-b' + t);
    ok(await S(pg, 'PANELS.chicago.img.naturalWidth > 0 && PANELS.chicago.glow.naturalWidth > 0'), 'the skyline is loaded');
    await press(); ok(await until(pg, 'mode === "select" && selKind === "story" && song === MENU_SONG', 1500), 'one press skips to the fighter select'); ok(await S(pg, 'cv.width === W && cv.height === H'), 'and the game is back at its own resolution'); await shot(pg, n + '-9-select');
    if (n !== 'pc') continue; // one full play-through is enough
    await story(); const t0 = Date.now(); ok(await until(pg, 'mode === "select"', 70000), 'left alone it plays through in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    await S(pg, 'selectLeave(); 0'); ok(await S(pg, 'mode === "title" && titleSolo && titleSel === 2'), 'BACK returns to STORY on the menu');
  }
  const pg = await open({ viewport:{ width:1280, height:720 } }, '/?scene=open'); ok(await S(pg, 'mode') === 'scene', '?scene=open plays it on its own');
  ok(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | '));
  await br.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
