// Betting page smoke test (Playwright, phone-sized landscape): plays a full five-round session with real taps on the
// bet slip, skips each fight to the end, and checks money adds up, nothing errors, and "PLAY MONEY" is on screen.
//   node tests/bet-test.js [shots dir]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2];
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e){ r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const port = srv.address().port;
  const b = await chromium.launch(), pg = await b.newPage({ viewport:{ width:844, height:390 }, hasTouch:true });
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/bet/`); await pg.waitForTimeout(800);
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  if (!(await pg.textContent('body')).includes('PLAY MONEY')) fail('no PLAY MONEY label');
  for (let r = 1; r <= 5; r++){
    await pg.waitForFunction(() => __bet.px, null, { timeout: 45000 }); // the odds are simulated on the spot
    const bank0 = await pg.evaluate(() => __bet.sess.bank);
    // WINNER bet on the first tile, $10
    await pg.click('#types button:nth-child(1)'); await pg.click('#tiles .tile:nth-child(1)'); await pg.click('#chips button:has-text("$10")');
    if (bank0 >= 10) await pg.click('#chips .add');
    // a trifecta on tiles 2 > 3 > 4 for $5
    if (bank0 >= 15){ await pg.click('#types button:nth-child(4)'); for (const k of [2, 3, 4]) await pg.click(`#tiles .tile:nth-child(${k})`); await pg.click('#chips button:has-text("$5")'); await pg.click('#chips .add'); }
    if (r === 1 && SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'bet-slip.png') });
    const risk = await pg.evaluate(() => __bet.bets.reduce((a, b) => a + b.stake, 0));
    await pg.click('#goBtn'); await pg.waitForTimeout(r === 1 ? 4000 : 300);
    if (r === 1 && SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'bet-fight.png') });
    const ring = await pg.evaluate(() => [__nk.fighters.map(f => f.def.id).sort().join(), __bet.card.ids.slice().sort().join()]);
    if (ring[0] !== ring[1]) fail(`round ${r}: in the ring ${ring[0]}, on the slip ${ring[1]}`);
    await pg.click('#skipBtn'); await pg.waitForSelector('#resScr.on', { timeout: 10000 });
    if (r === 1 && SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'bet-result.png') });
    const s = await pg.evaluate(() => ({ bank: __bet.sess.bank, h: __bet.sess.history[__bet.sess.history.length - 1] }));
    if (s.bank !== bank0 - risk + s.h.back) fail(`round ${r}: money does not add up ${JSON.stringify({ bank0, risk, s })}`);
    console.log(`round ${r}: had $${bank0}, bet $${risk}, got back $${s.h.back}, now $${s.bank}   ` + (await pg.textContent('#resBody h1')));
    await pg.click('#resBody button.go'); await pg.waitForTimeout(200);
    if (await pg.evaluate(() => __bet.mode === 'final')) break;
  }
  if (!(await pg.evaluate(() => __bet.mode === 'final'))) fail('never reached the final screen');
  console.log('final: ' + (await pg.textContent('#resBody')).slice(0, 160));
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'bet-final.png') });
  if (errs.length) fail('page errors: ' + errs.join(' | '));
  await b.close(); srv.close();
  console.log(process.exitCode ? 'BET TEST FAILED' : 'BET TEST PASSED');
})();
