// GAUNTLET in a real browser: the title button, the clock and arrivals, name entry by typing, by arrows and by touch,
// both boards, and that they are still there after a reload.
//   node tests/gauntlet-test.js      (pictures land in /tmp/gaunt-*.png)
// How hard it is: tests/gauntlet-sim.js.
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type':types[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch(), errors = [];
  const PC = { viewport:{ width:1280, height:720 } }, PHONE = { viewport:{ width:844, height:390 }, screen:{ width:844, height:390 }, hasTouch:true, isMobile:true };
  const open = async o => { const pg = await (await br.newContext(o)).newPage(); pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (/frame error/.test(m.text())) errors.push(m.text()); }); await pg.goto(base + '/'); await sleep(900); return pg; };
  const S = (pg, e) => pg.evaluate(e), key = async (pg, ...ks) => { for (const k of ks){ await pg.keyboard.press(k); await sleep(50); } }, shot = (pg, n) => pg.screenshot({ path:'/tmp/gaunt-' + n + '.png' });
  const tap = async (pg, e) => { const p = await S(pg, `(() => { const b = ${e}, r = cv.getBoundingClientRect(); return [r.left + (b.x + b.w / 2) / W * r.width, r.top + (b.y + b.h / 2) / H * r.height]; })()`); await pg.touchscreen.tap(...p); await sleep(120); };
  const waitMode = async (pg, m, ms = 9000) => { for (let k = 0; k < ms / 50; k++){ if (await S(pg, 'mode') === m) return true; await sleep(50); } return false; };
  const nameReady = pg => pg.waitForFunction(() => mode === 'name' && modeT > NAME_READY);
  // run the fight's own ticks without drawing them; hold the player safe and out of it
  const skip = (pg, ticks) => S(pg, `(() => { for (let k = 0; k < ${ticks}; k++){ player.hp = player.maxHp; step(); } })()`);
  const finish = (pg, secs, clear) => S(pg, `(() => { gaunt.t = ${Math.round(secs * 60) - 1}; ${clear ? 'gaunt.queue = []; gaunt.out = GAUNT.foes - fighters.filter(f => !f.isPlayer && !f.counted).length; for (const f of fighters) if (!f.isPlayer){ f.hp = 0; f.state = "dead"; f.t = 0; } player.state = "idle";' : 'player.hp = 0; player.state = "dead"; player.t = 0;'} })()`);
  const rows = (pg, k) => S(pg, `BOARD.all().${k}.map(r => r.n + ' ' + clock(r.t))`);

  console.log('PC, keyboard'); let pg = await open(PC);
  await key(pg, 'Enter'); await sleep(300); await key(pg, 'KeyZ'); await sleep(300); await key(pg, 'ArrowRight'); await shot(pg, 'title'); await key(pg, 'KeyZ'); ok(await S(pg, 'mode === "select" && selKind === "gauntlet"'), 'title: SOLO, Right, Z = the gauntlet fighter select');
  await sleep(300); await key(pg, 'KeyZ'); await sleep(100); await shot(pg, 'select'); await key(pg, 'ArrowRight', 'KeyZ'); await sleep(250); ok(await S(pg, 'mode === "board" && !boardRun'), 'TOP TIMES opens with nobody on it'); await shot(pg, 'empty');
  await key(pg, 'KeyX'); ok(await S(pg, 'mode === "select" && selLocked'), 'X goes back to the locked-in fighter');
  await sleep(250); await key(pg, 'ArrowLeft'); await S(pg, 'selMode = 0'); await key(pg, 'KeyZ'); await sleep(300); await key(pg, 'KeyZ'); ok(await S(pg, 'mode === "intro" && !!gaunt && fighters.length === 2'), 'it starts one on one'); await sleep(500); await shot(pg, 'intro');
  await waitMode(pg, 'fight'); await S(pg, 'updateAI = f => { f.mx = f.my = 0; }; 0'); await skip(pg, 1700); ok(await S(pg, 'fighters.length') === 2, 'still one on one at 28 seconds'); await sleep(200); await shot(pg, 'soon');
  await skip(pg, 130); ok(await S(pg, 'fighters.length') === 3, 'another one joins at 30 seconds'); await sleep(250); await shot(pg, 'joined');
  await skip(pg, 1800 * 6 + 60); ok(await S(pg, 'fighters.length') === 9 && await S(pg, 'gaunt.queue.length') === 0, 'all eight are in by 3:30'); await sleep(200); await shot(pg, 'all');
  await S(pg, 'gaunt.t = 60 * 100; mode'); await finish(pg, 154.32); ok(await waitMode(pg, 'over'), 'knocked out'); await sleep(400); await shot(pg, 'out'); ok(await waitMode(pg, 'name'), 'a time that makes the board asks for a name');
  await key(pg, 'KeyZ', 'Enter'); ok(await S(pg, 'mode === "name" && entry.name === ""'), 'keys still being mashed at that moment do nothing'); await nameReady(pg);
  await pg.keyboard.type('Big Fxp', { delay:40 }); await sleep(50); ok(await S(pg, 'entry.name') === 'BIG FXP', 'every letter can be typed, F, X and P too'); await key(pg, 'Backspace', 'Backspace', 'Backspace'); await pg.keyboard.type('Tony Soprano', { delay:30 }); ok(await S(pg, 'entry.name') === 'BIG TONY S', 'ten letters at most'); await shot(pg, 'name');
  await key(pg, 'Enter'); await sleep(200); ok(await S(pg, 'mode') === 'board' && (await rows(pg, 'alive')).join() === 'BIG TONY S 2:34.31', 'Enter puts it on LONGEST ALIVE: ' + await rows(pg, 'alive')); await shot(pg, 'board1');
  await sleep(600); await key(pg, 'KeyZ'); ok(await S(pg, 'mode === "intro" && !!gaunt && gaunt.t === 0'), 'Z = TRY AGAIN, a fresh gauntlet');
  await waitMode(pg, 'fight'); await finish(pg, 201.5, true); ok(await waitMode(pg, 'champ'), 'all eight knocked out = cleared'); await sleep(300); await shot(pg, 'clear'); await waitMode(pg, 'name'); await nameReady(pg);
  ok(await S(pg, 'entry.name === "BIG TONY S" && entry.fresh'), 'the last name is filled in'); await S(pg, 'entry.at = 0'); await key(pg, 'ArrowRight', 'Enter'); ok(await S(pg, 'entry.name') === 'B', 'arrows and Enter pick a letter, and it replaces the old name');
  const reach = await S(pg, `(() => { const seen = new Set([0]), q = [0]; while (q.length){ const a = q.shift(); for (const c of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']){ entry.at = a; nameKey({ key:c, code:c, preventDefault(){} }); if (!seen.has(entry.at)){ seen.add(entry.at); q.push(entry.at); } } } return [seen.size, NAME_KEYS.length, Math.max(...seen)]; })()`); ok(reach[0] === reach[1] && reach[2] === reach[1] - 1, 'arrows reach every key and nothing else');
  await S(pg, 'entry.at = NAME_KEYS.length - 1'); await key(pg, 'Enter'); await sleep(200); ok((await rows(pg, 'clear')).join() === 'B 3:21.50' && (await rows(pg, 'alive')).length === 1, 'a clear goes on FASTEST CLEAR only');
  await S(pg, `BOARD.data = null; localStorage.setItem('cb_gaunt_board', JSON.stringify({ clear:[150,162,171,180,199,205,222,240,251,266].map((s, k) => ({ n:'PLAYER ' + k, t:s * 60, f:FIGHTERS[k].id, o:8 })), alive:[260,241,222,200,180,171,160,144,120,90].map((s, k) => ({ n:'MMMMMMMMMM', t:s * 60, f:FIGHTERS[15 - k].id, o:7 })) }))`);
  await sleep(500); await key(pg, 'KeyZ'); await waitMode(pg, 'fight'); await finish(pg, 45); ok(await waitMode(pg, 'board'), 'a time that misses a full board skips the name'); await sleep(200); await shot(pg, 'missed'); ok(await S(pg, 'boardRun.spot') === -1 && (await rows(pg, 'alive')).length === 10, 'and changes nothing');
  await sleep(500); await key(pg, 'KeyZ'); await waitMode(pg, 'fight'); await finish(pg, 175, true); await waitMode(pg, 'name'); await nameReady(pg); await key(pg, 'Enter'); await sleep(200); await shot(pg, 'full'); const c = await rows(pg, 'clear'); ok(c.length === 10 && c[3] === 'B 2:55.00' && !c.some(r => r.startsWith('PLAYER 9')), '2:55 goes in fourth and the last one drops off');
  await pg.reload(); await sleep(900); ok((await rows(pg, 'clear'))[3] === 'B 2:55.00', 'still there after a reload');
  await S(pg, 'goSelect("brawl"); 0'); await sleep(200); ok(await S(pg, 'selKind') === 'brawl', 'BRAWL is still the normal brawl'); await S(pg, 'startRun(0); 0'); ok(await S(pg, 'gaunt === null && fighters.length === 4'), 'with four fighters');

  for (const [n, o] of [['phone', PHONE], ['small phone', { ...PHONE, viewport:{ width:667, height:375 } }]]){ console.log(n); const f = n.split(' ')[0]; pg = await open(o);
    await tap(pg, 'uiButtons[0]'); await sleep(300); await tap(pg, 'uiButtons[0]'); await sleep(300); await shot(pg, f + '-title'); await tap(pg, 'uiButtons[1]'); ok(await S(pg, 'mode === "select" && selKind === "gauntlet"'), 'tap START, SOLO, GAUNTLET'); await sleep(200); await shot(pg, f + '-select');
    await S(pg, 'startRun(0, false, true); 0'); await waitMode(pg, 'fight'); await S(pg, 'updateAI = f => { f.mx = f.my = 0; }; 0'); await skip(pg, 1800 * 7 + 60); await sleep(200); await shot(pg, f + '-all'); await finish(pg, 99); await waitMode(pg, 'name'); await nameReady(pg);
    const px = await S(pg, '[uiButtons[0].w * SCALE, uiButtons[0].h * SCALE].map(Math.round)'); for (const k of 'JO') await tap(pg, `uiButtons[NAME_KEYS.indexOf('${k}')]`); await tap(pg, `uiButtons[NAME_KEYS.indexOf('DEL')]`); await tap(pg, `uiButtons[NAME_KEYS.indexOf('4')]`); ok(await S(pg, 'entry.name') === 'J4', 'tap the letters (' + px.join('x') + ' px keys)'); await shot(pg, f + '-name');
    await tap(pg, 'uiButtons[NAME_KEYS.length - 1]'); await sleep(200); ok((await rows(pg, 'alive')).join() === 'J4 1:39.00', 'tap OK = on the board'); await shot(pg, f + '-board'); await tap(pg, 'uiButtons[2]'); ok(await S(pg, 'mode') === 'title', 'MENU works by touch'); }
  ok(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | '));
  await br.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
