// Fighter pages and stage select: keyboard on a PC, taps on a phone, and a roster too big for one page (?crowd=20).
//   node tests/select-test.js      (pictures land in /tmp/sel-*.png)
// The couch phones' stage and fighter pickers are checked in couch-test.js.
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
  const PC = { viewport:{ width:1280, height:720 } }, PHONE = { viewport:{ width:844, height:390 }, screen:{ width:844, height:390 }, hasTouch:true, isMobile:true };
  const open = async (url, o) => { const pg = await (await br.newContext(o)).newPage(); pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && /frame error/.test(m.text())) errors.push(m.text()); });
    await pg.goto(base + url); await sleep(900); await pg.evaluate(() => goSelect()); await sleep(400); return pg; };
  const key = async (pg, ...ks) => { for (const k of ks){ await pg.keyboard.press(k); await sleep(60); } }, shot = (pg, n) => pg.screenshot({ path:'/tmp/sel-' + n + '.png' });
  const S = (pg, e) => pg.evaluate(e);
  // tap whatever on-screen button covers a point in game pixels, or button number i
  const tapAt = async (pg, x, y) => { const p = await pg.evaluate(([x, y]) => { const r = cv.getBoundingClientRect(); return [r.left + x / W * r.width, r.top + y / H * r.height]; }, [x, y]); await (pg.touch ? pg.touchscreen.tap(...p) : pg.mouse.click(...p)); await sleep(120); };
  const mid = (pg, e) => pg.evaluate(`(() => { const b = ${e}; return [b.x + b.w / 2, b.y + b.h / 2]; })()`);

  console.log('title'); { const t = await open('/?crowd=30', PC); const c = await S(t, 'titleCasts().map(c => c.map(d => d.name))');
    ok(c.every(g => g.length <= 6) && new Set(c.flat()).size === 30, 'never more than 6 on the title, and all 30 get a turn (' + c.length + ' groups)'); }
  console.log('PC, today\'s roster'); let pg = await open('/', PC);
  const n = await S(pg, 'FIGHTERS.length'); await shot(pg, 'pc-today');
  ok(await S(pg, 'roster().pages') === (n > 14 ? 2 : 1), n + ' fighters, pages: ' + await S(pg, 'roster().pages'));
  const seen = new Set(); for (let row = 0; row < 2; row++){ for (let c = 0; c < await S(pg, 'roster().cols.length'); c++){ seen.add(await S(pg, 'pick')); await key(pg, 'ArrowRight'); } await key(pg, 'ArrowDown'); }
  ok(seen.size === n, 'arrows reach every fighter (' + seen.size + ')');
  await key(pg, 'KeyZ', 'KeyZ'); await sleep(300); ok(await S(pg, 'mode') === 'stage', 'Z locks him in, Z again opens the stage select'); await shot(pg, 'pc-stage');
  ok(await S(pg, 'stageSel') === 1, 'it starts on Lou\'s, so Z straight through plays there');
  const all = await S(pg, 'STAGES.length + 1'), st = new Set(); for (let k = 0; k < all; k++){ st.add(await S(pg, 'stageSel')); await key(pg, 'ArrowRight'); } ok(st.size === all && await S(pg, 'stageSel') === 1, 'Right visits all ' + all + ' tiles and comes round');
  await key(pg, 'KeyX'); ok(await S(pg, 'mode === "select" && selLocked'), 'X goes back to the locked-in fighter');
  await sleep(250); await key(pg, 'KeyZ'); await sleep(250); await key(pg, 'ArrowRight', 'ArrowDown'); const want = await S(pg, 'stageSel - 1'); await key(pg, 'Enter');
  ok(await S(pg, 'mode') === 'intro' && await S(pg, 'stageIdx') === want, 'the fight is on the stage picked: ' + await S(pg, 'STAGES[stageIdx].name')); await shot(pg, 'pc-fight');
  await S(pg, 'mode = "champ"; modeT = 100; 0'); await key(pg, 'KeyZ'); ok(await S(pg, 'mode') === 'intro' && await S(pg, 'stageIdx') === want, 'PLAY AGAIN stays on that stage');
  await S(pg, 'goSelect(); modeT = 50; 0'); await key(pg, 'KeyZ', 'ArrowLeft', 'KeyZ'); await sleep(250); ok(await S(pg, 'stageRush && stageSel - 1') === want, 'GOON RUSH goes through it too and remembers the last stage');
  await S(pg, 'stageSel = 0'); await sleep(100); await shot(pg, 'pc-random'); await key(pg, 'KeyZ'); ok(await S(pg, 'rush && mode === "intro"') && await S(pg, 'stageIdx') !== want, 'RANDOM picks a different stage: ' + await S(pg, 'STAGES[stageIdx].name'));

  console.log('PC, 20 fighters'); pg = await open('/?crowd=20', PC); await shot(pg, 'pc-20-page1');
  ok(await S(pg, 'roster().pages') === 2, 'two pages'); for (let k = 0; k < 6; k++) await key(pg, 'ArrowRight');
  await shot(pg, 'pc-20-slide'); await sleep(400); ok(await S(pg, 'roster().page') === 1, 'Right off the end slides to page 2'); await shot(pg, 'pc-20-page2');
  const s20 = new Set(); for (let row = 0; row < 2; row++){ for (let c = 0; c < 10; c++){ s20.add(await S(pg, 'pick')); await key(pg, 'ArrowRight'); } await key(pg, 'ArrowDown'); } ok(s20.size === 20, 'arrows reach all 20 (' + s20.size + ')');

  console.log('phone, 20 fighters'); pg = await open('/?crowd=20', PHONE); pg.touch = true; await shot(pg, 'phone-20');
  const more = 'uiButtons.find(b => b.h > 80)'; const size = await S(pg, `(() => { const b = ${more}; return [b.w * SCALE, b.h * SCALE]; })()`);
  await tapAt(pg, ...await mid(pg, more)); await sleep(400); ok(await S(pg, 'roster().page') === 1, `tap MORE (${size.map(Math.round).join('x')} px) = page 2`); await shot(pg, 'phone-20-page2');
  await tapAt(pg, ...await mid(pg, 'uiButtons[2]')); const p2 = await S(pg, 'pick'); ok(p2 >= 12, 'tap a fighter on page 2'); await sleep(300);
  await tapAt(pg, ...await mid(pg, 'uiButtons[2]')); await sleep(400); ok(await S(pg, 'mode') === 'stage' && await S(pg, 'pick') === p2, 'tap again = stage select'); await shot(pg, 'phone-stage');
  await tapAt(pg, ...await mid(pg, 'uiButtons[6]')); const ph = await S(pg, 'stageSel - 1'); await tapAt(pg, ...await mid(pg, 'uiButtons[1]')); ok(await S(pg, 'mode') === 'intro' && await S(pg, 'stageIdx') === ph, 'tap a stage, tap FIGHT! = that stage');
  await S(pg, 'goSelect(); goStage(false); 0'); await sleep(400); await tapAt(pg, ...await mid(pg, 'uiButtons[0]')); ok(await S(pg, 'mode === "select" && !selLocked'), 'BACK works by touch');

  console.log('more stages than fit'); await S(pg, 'for (let k = 0; STAGES.length < 22; k++){ STAGES.push({ ...STAGES[k], name:"EXTRA " + k }); stageArt.push(stageArt[k]); } goStage(false); 0'); await sleep(300); await shot(pg, 'phone-22-stages');
  await tapAt(pg, ...await mid(pg, 'uiButtons.find(b => b.h > 40)')); await sleep(200); ok(await S(pg, 'stagePages().page') === 1, 'MORE turns the stage page'); await shot(pg, 'phone-22-stages2');
  console.log('narrow phone'); pg = await open('/', { ...PHONE, viewport:{ width:667, height:375 } }); await shot(pg, 'narrow'); await S(pg, 'goStage(true)'); await sleep(200); await shot(pg, 'narrow-stage');
  ok(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | '));
  await br.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
