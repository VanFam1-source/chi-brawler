// Bet night check: one TV page and several phone pages, joined through a LOCAL PeerJS broker over real WebRTC.
//   node tests/betnight-test.js [phones=5] [shots dir]
// Plays a full three-round night: joins (name + code), bets, rule-breaking bets, a late joiner, a dropped phone, a TV
// reload mid-round, a broke player's house loan, final standings. After every fight it recomputes each bankroll itself.
// What it can't prove: real phones, iPhone Safari, the public broker (0.peerjs.com).
'use strict';
const { chromium } = require('playwright'), { PeerServer } = require('peer');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PHONES = +(process.argv[2] || 5), SHOTS = process.argv[3], PORT = 9124;
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png' };
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const until = (pg, fn, arg, ms = 20000) => pg.waitForFunction(fn, arg, { timeout:ms, polling:50 }).then(() => true, () => false);
(async () => {
  const broker = PeerServer({ port:PORT, host:'127.0.0.1', path:'/' });
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e){ r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type':TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise(k => srv.listen(0, '127.0.0.1', k));
  const base = 'http://127.0.0.1:' + srv.address().port, q = `broker=127.0.0.1:${PORT}`, errors = [];
  const b = await chromium.launch({ args:['--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'] });
  const watchErr = (pg, who) => { pg.on('pageerror', e => errors.push(who + ': ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(who + ': ' + m.text()); }); return pg; };
  const tv = watchErr(await (await b.newContext({ viewport:{ width:1280, height:720 } })).newPage(), 'TV');
  const shot = async (pg, n) => { if (SHOTS) await pg.screenshot({ path:path.join(SHOTS, 'bn-' + n + '.png') }); };
  await tv.goto(`${base}/betnight/?${q}&secs=300`);
  ok(await until(tv, () => __bn.room.status === 'open'), 'TV opened a room');
  const code = await tv.evaluate(() => __bn.room.code);
  async function phone(nm, url){ const ctx = await b.newContext({ viewport:{ width:390, height:664 }, hasTouch:true, isMobile:true }), p = watchErr(await ctx.newPage(), nm);
    await p.goto(url || `${base}/betnight/pad.html?room=${code}&${q}`); await p.waitForSelector('#joinv.on'); await p.fill('#nameIn', nm); await p.fill('#codeIn', code); await p.tap('#joinBtn'); return p; }
  const names = ['DREW', 'TIFFANY', 'MIKE', 'ISH', 'ROBYN', 'TINA', 'JULIO', 'ERIKA', 'BRIAN', 'ANDY', 'RACHEL', 'BRANDON'];
  // the first phone types the code on the couch controller page and gets sent over
  { const ctx = await b.newContext({ viewport:{ width:390, height:664 }, hasTouch:true, isMobile:true }), p = watchErr(await ctx.newPage(), 'DREW');
    await p.goto(`${base}/join/?room=${code}&${q}`); ok(await p.waitForURL(/betnight\/pad/, { timeout:15000 }).then(() => true, () => false), '/join with a bet night code lands on the betting page'); await p.close(); }
  const ph = []; ph.push(await phone(names[0])); await until(ph[0], () => __pad.S);
  ph.push(...await Promise.all(names.slice(1, PHONES).map(n => phone(n))));
  for (const [i, p] of ph.entries()) ok(await until(p, () => __pad.S && __pad.S.phase === 'lobby'), names[i] + ' joined');
  { const p = await phone(names[0]); await until(p, () => __pad.S); ok(await p.evaluate(() => __pad.S.me.name) === 'DREW2', 'a second DREW becomes DREW2'); await p.context().close(); await until(tv, n => __bn.players.filter(o => o.connected).length === n, PHONES); }
  ok(await ph[0].isVisible('#startBtn') && !(await ph[1].isVisible('#startBtn')), 'only the first phone has START');
  await shot(tv, 'lobby'); await shot(ph[0], 'phone-lobby');

  const T = (p, sel) => p.tap(sel), act = (p, m) => p.evaluate(m => __pad.send(m), m);
  const bank = p => p.evaluate(() => __pad.S.me.bank), betting = p => until(p, () => __pad.S && __pad.S.phase === 'bets' && document.getElementById('betv').classList.contains('on'), null, 60000);
  async function finish(){ // everyone done -> fight -> skip -> check the money by hand
    const before = await tv.evaluate(() => __bn.players.map(p => ({ n:p.name, bank:p.bank, bets:p.bets.map(b => ({ ...b })) })));
    for (const p of ph) await act(p, { t:'done', on:true });
    ok(await until(tv, () => __bn.phase === 'fight'), 'everyone done: the fight starts early'); await tv.waitForTimeout(3500);
    const same = await tv.evaluate(() => __nk.fighters.map(f => f.def.id).sort().join() === __bn.card.ids.slice().sort().join()); ok(same, 'the four on the card are the four in the ring');
    await shot(tv, 'fight' + before.length); await shot(ph[0], 'phone-fight');
    await tv.evaluate(() => __bn.skipToEnd()); ok(await until(tv, () => __bn.phase === 'res'), 'results screen');
    const r = await tv.evaluate(() => ({ res:__bn.result, banks:__bn.players.map(p => p.bank) }));
    const won = x => x.type === 'tri' ? x.pick.every((id, k) => r.res.order[k] === id) : x.pick === { win:r.res.order[0], out:r.res.order[3], dmg:r.res.dmg }[x.type];
    ok(before.every((p, i) => r.banks[i] === p.bank + p.bets.reduce((a, x) => a + (r.res ? won(x) ? Math.floor(x.stake * x.x) : 0 : x.stake), 0)), 'every bankroll is right: ' + before.map((p, i) => p.n + ' $' + r.banks[i]).join(' '));
    await tv.waitForTimeout(150); await shot(tv, 'res' + before.length); await shot(ph[0], 'phone-res');
  }
  await T(ph[0], '#startBtn'); await shot(tv, 'odds');
  const t0 = Date.now(); for (const p of ph) ok(await betting(p), 'phone sees the betting screen'); console.log(`       round 1 odds took ${((Date.now() - t0) / 1000).toFixed(1)} s with everything on one machine`);
  // real taps: a $25 winner bet and an exact order
  await T(ph[0], '#fs button:nth-child(2)'); await T(ph[0], '#chips button:nth-child(3)'); await T(ph[0], '#addBtn'); await until(ph[0], () => __pad.S.me.bets.length === 1);
  await T(ph[0], '#types button:nth-child(4)'); for (const k of [1, 3, 4]) await T(ph[0], `#fs button:nth-child(${k})`); await T(ph[0], '#chips button:nth-child(1)'); await shot(ph[0], 'phone-bet'); await T(ph[0], '#addBtn');
  ok(await until(ph[0], () => __pad.S.me.bets.length === 2 && __pad.S.me.bank === 70), 'two tapped bets: $25 winner + $5 exact order, $70 left');
  await T(ph[0], '#slip .bet:nth-child(2) button'); ok(await until(ph[0], () => __pad.S.me.bets.length === 1 && __pad.S.me.bank === 75), 'taking a bet back returns the stake');
  // bets the TV must refuse
  const ids = await tv.evaluate(() => __bn.card.ids);
  for (const bad of [{ type:'win', pick:ids[0], stake:500 }, { type:'win', pick:ids[0], stake:-20 }, { type:'win', pick:'nobody', stake:10 }, { type:'tri', pick:[ids[0], ids[0], ids[1]], stake:10 }, { type:'zzz', pick:ids[0], stake:10 }, { type:'win', pick:ids[0], stake:'x' }]) await act(ph[1], { t:'bet', ...bad });
  await tv.waitForTimeout(300); ok(await bank(ph[1]) === 100, 'bad bets are refused (too much, negative, unknown fighter, repeats)');
  await act(ph[1], { t:'next', phase:'bets' }); await tv.waitForTimeout(200); ok(await tv.evaluate(() => __bn.phase) === 'bets', 'a phone without the host button can\'t skip ahead');
  // somebody goes all in on every way to lose: guaranteed broke unless a pick lands, so use the exact order that pays most
  await act(ph[1], { t:'bet', type:'tri', pick:await tv.evaluate(() => { const c = __bn.card.ids; let best = null, x = 0; for (const a of c) for (const b of c) for (const d of c) if (a !== b && b !== d && a !== d && __bn.px.triPrice([a, b, d]) > x){ x = __bn.px.triPrice([a, b, d]); best = [a, b, d]; } return best; }), stake:100 });
  for (let i = 2; i < ph.length; i++) for (const [type, stake] of [['win', 10], ['out', 15], ['dmg', 20], ['win', 5]]) await act(ph[i], { t:'bet', type, pick:ids[i % 4], stake });
  await tv.waitForTimeout(300); ok(await ph[2].evaluate(() => __pad.S.me.bets.length) === 3, 'three bets a round at most');
  await shot(tv, 'bets'); await finish();
  const broke = await bank(ph[1]) < 5;

  // round 2: TV reloads mid-betting; money and players come back, stakes returned
  await T(ph[0], '#nextBtn'); ok(await betting(ph[0]), 'round 2 opens');
  if (broke) ok(await bank(ph[1]) === 20, 'broke player gets the $20 house loan'); else console.log('       (the all-in long shot landed, no loan to check)');
  await act(ph[2], { t:'bet', type:'win', pick:await tv.evaluate(() => __bn.card.ids[0]), stake:5 }); await tv.waitForTimeout(300);
  const total = await tv.evaluate(() => __bn.players.map(p => p.bank + p.bets.reduce((a, b) => a + b.stake, 0)).join());
  await tv.reload(); ok(await until(tv, n => __bn.players.filter(p => p.connected).length === n, PHONES, 60000), 'TV reloaded: every phone finds it again by itself');
  ok(await tv.evaluate(() => __bn.room.code) === code && await tv.evaluate(() => __bn.round) === 2 && await tv.evaluate(() => __bn.players.map(p => p.bank).join()) === total, 'same code, still round 2, everyone\'s money intact');
  await shot(tv, 'resume'); await until(ph[0], () => __pad.S.phase === 'lobby'); await T(ph[0], '#startBtn'); ok(await betting(ph[0]), 'round 2 continues');
  // a late friend, and a phone that dies and comes back
  if (PHONES < 12){ const late = await phone('LATE'); ph.push(late); ok(await betting(late) && await bank(late) === 100, 'late joiner gets $100 and can bet'); }
  await act(ph[3], { t:'bet', type:'win', pick:await tv.evaluate(() => __bn.card.ids[0]), stake:5 }); await tv.waitForTimeout(200);
  await ph[3].reload(); ok(await until(ph[3], () => __pad.S && __pad.S.me.bets.length === 1), 'a phone that reloads gets its bets back');
  await finish();
  await T(ph[0], '#nextBtn'); for (const p of ph) await betting(p);
  await act(ph[0], { t:'bet', type:'win', pick:await tv.evaluate(() => __bn.card.ids[0]), stake:10 }); await tv.waitForTimeout(200); await finish();
  await T(ph[0], '#nextBtn'); ok(await until(tv, () => __bn.phase === 'final'), 'final standings after round 3'); await tv.waitForTimeout(300);
  const top = await tv.evaluate(() => Math.max(...__bn.players.map(p => p.bank)));
  ok((await Promise.all(ph.map(p => p.evaluate(() => [__pad.S.me.bank, document.getElementById('wMsg').textContent])))).every(([m, t]) => (m === top) === /YOU WIN|TIED/.test(t)), 'only the richest phone says it won');
  await shot(tv, 'final'); await shot(ph[0], 'phone-final');
  await T(ph[0], '#nextBtn'); ok(await until(tv, () => __bn.phase === 'lobby' && __bn.players.every(p => p.bank === 100)), 'PLAY AGAIN: back to the lobby, everyone on $100');
  // a bet night phone that types a couch mode code gets sent to the controller
  { const c = watchErr(await (await b.newContext()).newPage(), 'couch'); await c.goto(`${base}/couch/?${q}&room=CCCC`); await until(c, () => __couch.room.status === 'open');
    const p = watchErr(await (await b.newContext()).newPage(), 'x'); await p.goto(`${base}/betnight/pad.html?${q}`); await p.fill('#nameIn', 'X'); await p.fill('#codeIn', 'CCCC'); await p.click('#joinBtn');
    ok(await p.waitForURL(/couch\/pad/, { timeout:15000 }).then(() => true, () => false), 'a couch code typed on the betting page opens the controller'); }
  ok(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
  console.log(fails ? `\n${fails} check(s) FAILED` : '\nall bet night checks passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
