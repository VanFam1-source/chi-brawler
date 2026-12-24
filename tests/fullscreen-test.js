// FULL SCREEN button: click, keyboard/remote, and staying full screen from the title into couch / bets and back.
//   node tests/fullscreen-test.js
// What it can't prove: a real TV's browser. This is desktop Chromium.
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type':types[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const br = await chromium.launch(), errors = [];
  const open = async (url, o = {}) => { const pg = await (await br.newContext({ viewport:{ width:1280, height:720 }, ...o })).newPage(); pg.on('pageerror', e => errors.push(e.message)); await pg.goto(base + url); await sleep(700); return pg; };
  const full = pg => pg.evaluate(() => !!document.fullscreenElement), shot = (pg, n) => pg.screenshot({ path:'/tmp/full-' + n + '.png' });

  console.log('title'); let pg = await open('/');
  ok(await pg.isVisible('#fullBtn'), 'button shows'); await shot(pg, 'title');
  await pg.click('#fullBtn'); await sleep(300); ok(await full(pg), 'click turns full screen on');
  ok(await pg.textContent('#fullBtn') === 'EXIT FULL SCREEN', 'button now says EXIT FULL SCREEN');
  await pg.click('#fullBtn'); await sleep(300); ok(!await full(pg), 'second click turns it off');
  await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('Enter'); await sleep(300);
  ok(await full(pg) && !await pg.evaluate(() => titleOpen), 'Up then Enter works, and does not also press START');
  for (const [page, sel, keys, home] of [['couch', '#lobby', ['ArrowRight', 'ArrowRight'], ['KeyX']], ['bet', '#betScr', ['ArrowRight', 'ArrowRight', 'ArrowRight'], null]]){
    console.log('title > ' + page); if (page === 'bet'){ pg = await open('/'); await pg.click('#fullBtn'); await sleep(300); }
    await pg.keyboard.press('Enter'); await sleep(300); for (const k of keys) await pg.keyboard.press(k); await pg.keyboard.press('Enter'); await sleep(1500);
    const f = pg.frames()[1]; ok(f && f.url().includes('/' + page + '/') && await f.isVisible(sel), page + ' opened');
    ok(await full(pg), 'still full screen'); await shot(pg, page);
    if (home){ ok(await f.isVisible('#fullBtn'), 'button shows in the lobby'); await f.click('#fullBtn'); await sleep(300); ok(!await full(pg), 'its button leaves full screen'); await f.click('#fullBtn'); await sleep(300); ok(await full(pg), 'and turns it back on');
      for (const k of home) await pg.keyboard.press(k); await sleep(1500); const g = pg.frames()[1];
      ok(await g.evaluate(() => mode === 'title') && await full(pg), 'keyboard still works: X goes back to the title, still full screen');
      await pg.keyboard.press('Enter'); await sleep(500); ok(await g.evaluate(() => mode === 'select'), 'SOLO starts from there'); }
  }
  console.log('quit after a fight');
  for (const m of ['over', 'champ']) for (const how of ['keys', 'click']){
    pg = await open('/'); await pg.click('#fullBtn'); await sleep(200);
    await pg.evaluate(m => { startRun(0, false); winner = fighters[m === 'over' ? 1 : 0]; mode = m; modeT = 100; }, m); await sleep(300);
    if (how === 'keys'){ await pg.keyboard.press('ArrowDown'); await sleep(200); await shot(pg, 'quit-' + m); await pg.keyboard.press('Enter'); }
    else { const [x, y] = await pg.evaluate(() => { const b = uiButtons[3], r = cv.getBoundingClientRect(); return [r.left + (b.x + b.w / 2) / W * r.width, r.top + (b.y + b.h / 2) / H * r.height]; }); await pg.mouse.click(x, y); }
    await sleep(400); ok(!await full(pg) && await pg.evaluate(() => mode === 'title' && !titleOpen), m + ' screen, ' + how + ': out of full screen, on the START screen');
  }
  console.log('opened directly');
  for (const p of ['couch', 'betnight']){ pg = await open('/' + p + '/'); ok(await pg.isVisible('#fullBtn'), p + ' lobby shows the button'); await shot(pg, p + '-direct'); await pg.click('#fullBtn'); await sleep(300); ok(await full(pg), p + ' goes full screen'); }
  console.log('not full screen'); pg = await open('/'); await pg.keyboard.press('Enter'); await sleep(200); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Enter'); await sleep(900);
  ok(pg.url().endsWith('/couch/') && pg.frames().length === 1, 'couch opens as a normal page');
  console.log('phone'); pg = await open('/', { viewport:{ width:844, height:390 }, screen:{ width:844, height:390 }, hasTouch:true, isMobile:true }); await shot(pg, 'phone');
  await pg.tap('#fullBtn'); await sleep(400); ok(await full(pg), 'tap works');
  await pg.evaluate(() => startRun(0, false)); await sleep(400); ok(!await pg.isVisible('#fullBtn'), 'hidden during a fight');
  pg = await (await br.newContext()).newPage(); await pg.addInitScript(() => { delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; delete Element.prototype.webkitRequestFullScreen; });
  await pg.goto(base + '/'); await sleep(600); ok(!await pg.isVisible('#fullBtn'), 'hidden where the browser has no full screen');
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
  await br.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
