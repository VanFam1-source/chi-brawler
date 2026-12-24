// The SOLO menu and CALL YOUR SHOT in a real browser: by keyboard on a PC and by touch on phones.
//   node tests/shot-test.js      (pictures land in /tmp/shot-*.png)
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
  const S = (pg, e) => pg.evaluate(e), shot = (pg, n) => pg.screenshot({ path:'/tmp/shot-' + n + '.png' });
  const open = async o => { const pg = await (await br.newContext(o)).newPage(); pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (/frame error/.test(m.text())) errors.push(m.text()); }); await pg.goto(base + '/'); await sleep(900); return pg; };
  const key = async (pg, ...ks) => { for (const k of ks){ await pg.keyboard.press(k); await sleep(60); } };
  // tap the button carrying a label (its text isn't kept, so labels are matched by where they are) or any uiButtons expression
  const tap = async (pg, e) => { const p = await S(pg, `(() => { const b = ${e}, r = cv.getBoundingClientRect(); return [r.left + (b.x + b.w / 2) / W * r.width, r.top + (b.y + b.h / 2) / H * r.height]; })()`); await pg.touchscreen.tap(...p); await sleep(250); };
  const names = pg => S(pg, 'fighters.map(f => f.def.name).join()');
  const win = async pg => { await S(pg, 'mode = "fight"; for (const f of fighters) if (!f.isPlayer){ f.hp = 0; f.state = "dead"; f.t = 0; } 0'); for (let k = 0; k < 100 && await S(pg, 'mode') !== 'champ'; k++) await sleep(50); await sleep(1200); };

  console.log('PC, the SOLO menu'); let pg = await open({ viewport:{ width:1280, height:720 } });
  await key(pg, 'Enter'); await sleep(300); await shot(pg, 'title'); ok(await S(pg, 'titleItems().filter(i => !i.small).map(i => i.label).join()') === 'SOLO,HOST ON TV,BETS', 'START fans out to SOLO, COUCH, BETS');
  await key(pg, 'ArrowDown'); ok(await S(pg, 'titleItems()[titleSel].label') === 'OR JOIN BY PHONE', 'Down reaches the small couch link'); await key(pg, 'ArrowUp', 'ArrowLeft', 'KeyZ'); await sleep(300); await shot(pg, 'solo');
  ok(await S(pg, 'titleItems().map(i => i.label).join()') === 'BRAWL,GAUNTLET,STORY,CALL YOUR SHOT', 'SOLO opens the four solo modes');
  await key(pg, 'ArrowDown'); ok(await S(pg, 'titleSel') === 0, 'Down does nothing there'); await key(pg, 'KeyX'); ok(await S(pg, 'titleOpen && !titleSolo'), 'X folds back to SOLO / COUCH / BETS');
  for (const [k, kind] of ['brawl', 'gauntlet', 'story', 'shot'].entries()){ await S(pg, 'openSolo(); 0'); await sleep(250); for (let j = 0; j < k; j++) await key(pg, 'ArrowRight'); await key(pg, 'KeyZ'); await sleep(250); if (kind === 'story'){ await key(pg, 'KeyZ'); await sleep(450); } /* skip the opening scene */ const on = await S(pg, 'mode === "select" && selKind'); await shot(pg, 'pick-' + kind); await key(pg, 'KeyX'); ok(on === kind && await S(pg, 'mode === "title" && titleSolo && titleSel') === k, kind + ' opens, X comes back to it'); }
  await S(pg, 'goSelect("story"); 0'); await sleep(300); const lv = await S(pg, 'diff'); await key(pg, 'KeyZ', 'ArrowRight'); ok(await S(pg, 'diff') !== lv, 'locked in: arrows set the level'); await key(pg, 'KeyZ'); await sleep(300); await key(pg, 'KeyZ'); await sleep(400); ok(await S(pg, 'mode === "intro" && rush'), 'STORY starts the goon waves'); await shot(pg, 'story');

  console.log('PC, CALL YOUR SHOT'); await S(pg, 'pick = 0; goSelect("shot"); 0'); await sleep(300); await key(pg, 'KeyZ'); await sleep(250);
  ok(await S(pg, 'calling && foeAt !== pick && rivals.length === 0'), 'Z locks your fighter in, now pick rivals'); await shot(pg, 'none');
  const all = await S(pg, 'FIGHTERS.length'), seen = new Set(); for (let r = 0; r < 2; r++){ await S(pg, `foeAt = rosterCols()[0][${r}]`); for (let c = 0; c < await S(pg, 'rosterCols().length'); c++){ seen.add(await S(pg, 'foeAt')); await key(pg, 'ArrowRight'); } } ok(seen.size === all && await S(pg, 'pick') === 0, 'arrows reach all ' + all + ' and leave your own fighter alone');
  await S(pg, 'foeAt = pick; shotBar = true'); await key(pg, 'KeyZ'); ok(await S(pg, 'mode === "select" && gt < shotNoteT'), 'no fight without a rival'); await S(pg, 'shotBar = false'); await key(pg, 'KeyZ'); ok(await S(pg, 'rivals.length') === 0, 'you can\'t call yourself out');
  await S(pg, 'foeAt = 4'); await key(pg, 'KeyZ'); ok(await S(pg, 'rivals.join()') === '4', 'Z calls one out'); await key(pg, 'KeyZ'); ok(await S(pg, 'rivals.length') === 0, 'Z again lets them off');
  await key(pg, 'KeyZ'); await S(pg, 'foeAt = FIGHTERS.length - 1'); await key(pg, 'KeyZ', 'KeyX'); ok(await S(pg, 'calling && rivals.join()') === '4', 'X takes back the last one');
  for (let k = 0; k < 2 && !await S(pg, 'shotBar'); k++) await key(pg, 'ArrowDown'); ok(await S(pg, 'shotBar'), 'Down reaches FIGHT!'); await sleep(400); await shot(pg, 'one'); await key(pg, 'KeyZ'); await sleep(300); ok(await S(pg, 'mode') === 'stage', 'FIGHT! goes to the stages');
  await key(pg, 'KeyX'); ok(await S(pg, 'mode === "select" && calling && rivals.length === 1'), 'X on the stages keeps the line-up'); await sleep(250); await key(pg, 'KeyZ'); await sleep(300); await key(pg, 'KeyZ'); await sleep(500);
  const duel = await S(pg, 'FIGHTERS[0].name + "," + FIGHTERS[4].name'); ok(await names(pg) === duel, 'one on one: ' + await names(pg)); await shot(pg, 'duel'); await S(pg, 'localStorage.clear(); 0'); await win(pg); await shot(pg, 'won'); ok(await S(pg, 'mode === "champ" && !Object.keys(localStorage).some(k => /champ/.test(k))'), 'won, no crown for fewer than three');
  await key(pg, 'KeyZ'); await sleep(200); ok(await S(pg, 'mode') === 'intro' && await names(pg) === duel, 'PLAY AGAIN: same rival');
  await S(pg, 'mode = "over"; modeT = 100; 0'); await key(pg, 'KeyZ'); ok(await S(pg, 'mode') === 'intro' && await names(pg) === duel, 'REMATCH: same rival'); await S(pg, 'mode = "over"; modeT = 100; 0'); await key(pg, 'KeyX'); await sleep(250); ok(await S(pg, 'mode === "select" && selKind === "shot" && !calling'), 'FIGHTERS goes back to choosing your own');
  await key(pg, 'KeyZ'); await sleep(250); for (const k of [2, 3, 12]){ await S(pg, 'foeAt = ' + k); await key(pg, 'KeyZ'); } ok(await S(pg, 'shotBar'), 'the third one moves on to FIGHT!'); await sleep(300); await shot(pg, 'three'); await key(pg, 'KeyZ'); await sleep(300); await key(pg, 'KeyZ'); await sleep(400); await shot(pg, 'intro3');
  ok(await names(pg) === await S(pg, '[0, 2, 3, 12].map(i => FIGHTERS[i].name).join()'), 'three called: ' + await names(pg)); await win(pg); ok(await S(pg, 'localStorage.getItem("cb_champ_" + FIGHTERS[0].id)') === '1', 'beating three earns the crown');
  await S(pg, 'startRun(0); 0'); ok(await S(pg, 'called === null && fighters.length === 4'), 'BRAWL still draws three at random');

  for (const [n, o] of [['phone', PHONE], ['small', { ...PHONE, viewport:{ width:667, height:375 } }]]){ console.log(n + ', touch'); pg = await open(o);
    await tap(pg, 'uiButtons[0]'); await tap(pg, 'uiButtons[0]'); await sleep(200); await shot(pg, n + '-solo'); await tap(pg, 'uiButtons[4]'); ok(await S(pg, 'titleOpen && !titleSolo'), 'BACK folds the solo modes away');
    await sleep(200); await tap(pg, 'uiButtons[0]'); await tap(pg, 'uiButtons[3]'); ok(await S(pg, 'mode === "select" && selKind') === 'shot', 'SOLO, CALL YOUR SHOT'); await shot(pg, n + '-pick');
    await tap(pg, 'uiButtons.find(b => b.y > 120 && b.h === 22)'); ok(await S(pg, 'calling'), 'NEXT'); for (const i of [0, 2, 5, 8, 9]) await tap(pg, `uiButtons[${i}]`); ok(await S(pg, 'rivals.length === 3 && gt < shotNoteT'), 'tap three; yourself and a fourth are refused'); await shot(pg, n + '-three');
    await tap(pg, 'uiButtons[2]'); ok(await S(pg, 'rivals.length') === 2, 'tap again to let them off'); await tap(pg, 'uiButtons.find(b => b.h > 80)'); await sleep(300); await tap(pg, 'uiButtons[1]'); ok(await S(pg, 'rivals.length === 3 && rivals[2] > 11'), 'one from page 2'); await shot(pg, n + '-page2');
    const want = await S(pg, '[pick, ...rivals].map(i => FIGHTERS[i].name).join()'); await tap(pg, 'uiButtons.find(b => b.y > 120 && b.h === 22)'); await sleep(200); ok(await S(pg, 'mode') === 'stage', 'FIGHT! goes to the stages'); await tap(pg, 'uiButtons[1]'); ok(await S(pg, 'mode') === 'intro' && await names(pg) === want, 'the fight has them: ' + want); }
  ok(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | '));
  await br.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
