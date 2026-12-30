// Couch mode check: one TV page and several phone pages in separate headless browsers on this machine,
// joined through a LOCAL PeerJS broker (not the public one), talking over real WebRTC data channels.
//   npm i --no-save peer   (once, anywhere on NODE_PATH)    then:   node tests/couch-test.js [phones=4] [roster]
// What it proves: join by code, fighter picks, start, each phone drives only its own fighter, CPUs fill
// empty seats, one phone too many is turned away, a dropped phone hands its fighter to the CPU and gets it back
// on rejoin, the winner screen and rematch, and the press-to-move delay over the link.
// What it can't prove: real phones on a home Wi-Fi, iPhone Safari, or the public broker (0.peerjs.com).
'use strict';
const { chromium } = require('playwright');
const { PeerServer } = require('peer');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..'), PHONES = +(process.argv[2] || 4), CROWD = +(process.argv[3] || 0), BIG = PHONES > 4, MAX = 8, SIZE = Math.max(4, PHONES), PORT_BROKER = 9123 + CROWD * 10 + PHONES + (BIG ? 500 : 0); // a second number = pretend the roster is that big
const sleep = ms => new Promise(r => setTimeout(r, ms));
function serve(dir){ return new Promise(res => { const types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
  const srv = http.createServer((req, rsp) => { const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, b) => { if (e){ rsp.writeHead(404); rsp.end(); return; } rsp.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); rsp.end(b); }); }).listen(0, '127.0.0.1', () => res(srv)); }); }
const OUT = `/tmp/couch${BIG ? '8' : ''}-${PHONES}-`;
let fails = 0; const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
async function until(page, fn, arg, ms = 15000){ const t0 = Date.now(); while (Date.now() - t0 < ms){ if (await page.evaluate(fn, arg).catch(() => false)) return true; await sleep(100); } return false; }

(async () => {
  const broker = PeerServer({ port:PORT_BROKER, host:'127.0.0.1', path:'/' });
  const srv = await serve(ROOT), base = 'http://127.0.0.1:' + srv.address().port;
  const args = ['--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'];
  const q = `broker=127.0.0.1:${PORT_BROKER}`;
  const tvB = await chromium.launch({ args }); const tv = await (await tvB.newContext({ viewport:{ width:1280, height:720 } })).newPage();
  const errors = []; tv.on('pageerror', e => errors.push('TV: ' + e.message));
  await tv.goto(`${base}/couch/?${q}&room=TEST&crowd=${CROWD}`);
  ok(await until(tv, () => window.__couch.room.status === 'open'), 'TV opened room TEST on the broker');
  await tv.screenshot({ path:OUT + 'lobby-empty.png' });

  // phones: each its own browser (own storage = own player), landscape phone size
  const phones = [], shared = BIG ? await chromium.launch({ args }) : null; // eight whole browsers would swamp one machine: separate profiles in one browser instead
  for (let i = 0; i < PHONES; i++){
    const b = shared || await chromium.launch({ args }); const ctx = await b.newContext({ viewport:{ width:844, height:390 }, hasTouch:true, isMobile:true });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push('phone ' + i + ': ' + e.message));
    await p.goto(`${base}/couch/pad.html?room=TEST&${q}`); phones.push({ b, ctx, p });
  }
  for (const [i, ph] of phones.entries()) ok(await until(ph.p, () => window.__pad.me && window.__pad.mode === 'lobby'), `phone ${i + 1} joined and got a seat`);
  // they connect in any order; from here on phones[0] is P1, phones[1] is P2...
  for (const ph of phones) ph.seat = await ph.p.evaluate(() => window.__pad.me.seat); phones.sort((a, b) => a.seat - b.seat);
  const seatsOf = await Promise.all(phones.map(ph => ph.p.evaluate(() => window.__pad.me.seat)));
  ok(new Set(seatsOf).size === PHONES, 'every phone has its own seat: ' + seatsOf.map(s => 'P' + (s + 1)).join(' '));

  // one phone too many is turned away
  if (PHONES >= MAX){
    const b = await chromium.launch({ args }); const p = await (await b.newContext({ viewport:{ width:844, height:390 } })).newPage();
    await p.goto(`${base}/couch/pad.html?room=TEST&${q}`);
    ok(await until(p, () => document.getElementById('waitMsg').textContent.includes('FULL')), `phone ${MAX + 1} is told the room is full`);
    await b.close();
  }
  // a wrong code gets a clear message
  { const b = await chromium.launch({ args }); const p = await (await b.newContext()).newPage();
    await p.goto(`${base}/couch/pad.html?room=ZZZZ&${q}`);
    ok(await until(p, () => document.getElementById('joinMsg').textContent.includes('NO ROOM')), 'wrong code: "no room" message'); await b.close(); }

  // picks: phone i wants fighter i; phone 2 first tries phone 1's pick and is refused
  for (const [i, ph] of phones.entries()){ await ph.p.evaluate(k => { window.__pad.send({ t:'pick', k }); window.__pad.send({ t:'lock', on:true }); }, i); await sleep(150); }
  if (PHONES >= 2){ await phones[1].p.evaluate(() => { window.__pad.send({ t:'lock', on:false }); window.__pad.send({ t:'pick', k:0 }); window.__pad.send({ t:'lock', on:true }); }); await sleep(300);
    ok(await tv.evaluate(() => !window.__couch.room.seats[1].locked), 'two phones can\'t lock the same fighter');
    await phones[1].p.evaluate(() => { window.__pad.send({ t:'pick', k:1 }); window.__pad.send({ t:'lock', on:true }); }); }
  // a roster too big for one page: the phone gets a MORE button that turns the page
  if (CROWD > 14){ const p = phones[0].p; await p.evaluate(() => window.__pad.send({ t:'lock', on:false })); await until(p, () => !!document.querySelector('#names .more')); await p.screenshot({ path:OUT + 'phone-more.png' });
    const names = () => p.evaluate(() => [...document.querySelectorAll('#names button')].map(b => b.textContent).join()); const before = await names(); await p.tap('#names .more'); await sleep(300);
    ok(before !== await names() && await p.evaluate(() => !!document.querySelector('#names button.on')), 'MORE on the phone shows the next fighters'); await p.screenshot({ path:OUT + 'phone-more2.png' });
    await p.evaluate(() => { window.__pad.send({ t:'pick', k:0 }); window.__pad.send({ t:'lock', on:true }); }); }
  // fight size: starts at 4 (or the number of phones), a phone or a TV key changes it, never below the number of phones
  const sizeOf = () => tv.evaluate(() => sizeNow());
  ok(await sizeOf() === SIZE, 'fight size starts at ' + SIZE);
  if (PHONES < 8){ await until(phones[0].p, () => document.getElementById('size').style.display === 'flex'); await phones[0].p.tap('#szUp'); await sleep(300); ok(await sizeOf() === SIZE + 1, '+ on a phone makes it ' + (SIZE + 1));
    await tv.keyboard.press('8'); ok(await sizeOf() === 8, '8 on the TV keyboard makes it 8'); await sleep(200); await tv.screenshot({ path:OUT + 'lobby-size8.png' }); }
  if (PHONES > 2){ await tv.keyboard.press('2'); ok(await sizeOf() >= PHONES, 'it can\'t drop below the phones that are in'); }
  await tv.click(`#size button[data-n="${SIZE}"]`); await sleep(200); ok(await sizeOf() === SIZE, 'clicking ' + SIZE + ' on the TV works');
  // the stage: starts on Lou's; a locked-in phone changes it for everyone
  await until(phones[0].p, () => document.getElementById('stage').style.display === 'flex');
  ok(await tv.evaluate(() => stagePick) === 0, 'stage starts on Lou\'s'); await phones[0].p.tap('#stNext'); await phones[0].p.tap('#stNext');
  const stage = await tv.evaluate(() => new Promise(r => setTimeout(() => r([stagePick, document.getElementById('stageName').textContent]), 300)));
  ok(stage[0] === 2, 'phone 1 changed the stage to ' + stage[1]);
  if (PHONES >= 2) ok(await until(phones[1].p, n => document.getElementById('stName').textContent === n, stage[1]), 'the other phones show it too');
  ok(await until(phones[0].p, () => !document.getElementById('startBtn').disabled), 'START lights up once everyone is locked in');
  await tv.screenshot({ path:OUT + 'lobby-full.png' });
  await phones[0].p.screenshot({ path:OUT + 'phone-pick.png' });
  await phones[0].p.click('#startBtn');
  ok(await until(tv, () => window.__couch.mode === 'fight'), 'fight starts on the TV');
  const roster = await tv.evaluate(() => window.__couch.fighters.map((f, i) => ({ name:f.def.name, human:f.isPlayer, owner:window.__couch.seats[i].owner })));
  console.log('       roster: ' + roster.map(r => r.name + (r.human ? '(P' + (r.owner + 1) + ')' : '(CPU)')).join(', '));
  ok(await tv.evaluate(() => stageIdx) === stage[0], 'the fight is on that stage');
  ok(roster.length === SIZE && roster.filter(r => r.human).length === PHONES, `${PHONES} humans + ${SIZE - PHONES} CPUs`);
  ok(await until(phones[0].p, () => document.getElementById('padv').classList.contains('on')), 'phones switch to the controller pad');

  // each phone drives only its own fighter: push phone 1's stick right/down for a second, others stay still
  const pos = () => tv.evaluate(() => window.__couch.fighters.map(f => [Math.round(f.x), Math.round(f.y)]));
  // Hold the CPU fighters still while the sticks are measured. Since couch seats start on the four close corners
  // (PR 14), a CPU can reach a human and keep them in hit-stun, so the stick check failed with nothing wrong in the
  // pad -> TV path. Their brains come back right after the stick checks.
  await tv.evaluate(() => { window.__aiReal = updateAI; updateAI = f => { f.mx = 0; f.my = 0; }; });
  // in a crowd, put the two we steer in the empty lane between the rows, or they shove whoever starts next to them
  if (SIZE > 4) await tv.evaluate(() => { const [a, b] = window.__couch.fighters; a.x = 100; b.x = 380; a.y = b.y = 148; });
  const p0 = await pos();
  await phones[0].p.evaluate(() => window.__pad.stick(1, 0)); await sleep(800); await phones[0].p.evaluate(() => window.__pad.stick(0, 0));
  const p1 = await pos();
  ok(p1[0][0] - p0[0][0] > 40, `phone 1 stick moved fighter 1 right by ${p1[0][0] - p0[0][0]} px`);
  if (PHONES >= 2) ok(p1.slice(1, PHONES).every((p, i) => Math.abs(p[0] - p0[i + 1][0]) < 3), 'the other humans did not move');
  if (PHONES >= 2){ const a = await pos(); await phones[1].p.evaluate(() => window.__pad.stick(-1, 0)); await sleep(600); await phones[1].p.evaluate(() => window.__pad.stick(0, 0)); const c = await pos();
    ok(a[1][0] - c[1][0] > 30, `phone 2 stick moved fighter 2 left by ${a[1][0] - c[1][0]} px`); }
  await tv.evaluate(() => { updateAI = window.__aiReal; });

  // press-to-move delay: ATTACK presses from each phone, ~2 per second, while the CPUs fight on
  await tv.evaluate(() => { window.__couch.room.probes.length = 0; window.__couch.fighters.forEach(f => { f.hp = f.maxHp = 9999; }); }); // nobody gets knocked out while we time it
  for (let r = 0; r < 12; r++){ for (const ph of phones) await ph.p.evaluate(() => window.__pad.press('P')); await sleep(450); }
  await sleep(300);
  const d = await tv.evaluate(() => window.__couch.delays());
  const rtts = await Promise.all(phones.map(ph => ph.p.evaluate(() => window.__pad.rtt)));
  const st = a => { const s = [...a].sort((x, y) => x - y); return { n:s.length, med:s[s.length >> 1], p90:s[Math.floor(s.length * 0.9)], max:s[s.length - 1] }; };
  const net = st(d.map(x => x.net)), tot = st(d.map(x => x.total));
  console.log(`       link only (phone send -> TV receive): median ${net.med} ms, 90% ${net.p90} ms, max ${net.max} ms (n=${net.n})`);
  console.log(`       press -> fighter starts the move on the TV: median ${tot.med} ms, 90% ${tot.p90} ms, max ${tot.max} ms (n=${tot.n})`);
  console.log(`       phone round-trip pings: ${rtts.join(', ')} ms`);
  ok(tot.n >= phones.length * 6, 'most presses started a move (some land mid-move or mid-hit and are buffered)');
  const tvPerf = await tv.evaluate(() => window.__nk.perf.fps);
  console.log(`       TV frame rate during the ${SIZE}-way: ` + tvPerf + ' FPS (headless, software drawing)');
  await tv.screenshot({ path:OUT + 'fight.png' });
  await phones[0].p.screenshot({ path:OUT + 'phone-pad.png' });

  // a phone drops mid-fight: the CPU takes his fighter; he reloads and gets it back
  if (PHONES >= 2){
    const last = phones[PHONES - 1];
    await last.p.close();
    ok(await until(tv, n => !window.__couch.fighters[n].isPlayer, PHONES - 1), 'dropped phone: the CPU takes over his fighter');
    last.p = await last.ctx.newPage(); last.p.on('pageerror', e => errors.push('rejoin: ' + e.message));
    await last.p.goto(`${base}/couch/pad.html?room=TEST&${q}`);
    ok(await until(tv, n => window.__couch.fighters[n].isPlayer, PHONES - 1), 'same phone rejoins: he has his fighter back');
    ok(await until(last.p, () => document.getElementById('padv').classList.contains('on')), 'rejoined phone goes straight to the pad');
  }

  // finish the fight: everyone but P1 is knocked out
  await tv.evaluate(() => window.__couch.fighters.forEach((f, i) => { if (i){ f.hp = 1; f.maxHp = 200; } else { f.hp = f.maxHp = 200; } }));
  await tv.evaluate(() => window.__couch.fighters.forEach((f, i) => { if (i){ f.hp = 0; f.state = 'dead'; f.t = 0; } }));
  ok(await until(tv, () => window.__couch.mode === 'champ'), 'last one standing wins (winner screen)');
  ok(await until(phones[0].p, () => document.getElementById('endMsg').textContent.includes('YOU WIN')), 'winner\'s phone says YOU WIN');
  if (PHONES >= 2) ok(await until(phones[1].p, () => /WINS/.test(document.getElementById('endMsg').textContent)), 'other phones say who won');
  await sleep(1300); await tv.screenshot({ path:OUT + 'champ.png' });
  await phones[0].p.click('#againBtn');
  ok(await until(tv, () => window.__couch.mode === 'intro' || window.__couch.mode === 'fight'), 'REMATCH from a phone starts a new fight');
  ok(await until(phones[0].p, () => document.getElementById('padv').classList.contains('on')), 'phones back on the pad for the rematch');
  await tv.evaluate(() => window.__couch.fighters.forEach((f, i) => { if (i){ f.hp = 0; f.state = 'dead'; f.t = 0; } }));
  await until(tv, () => window.__couch.mode === 'champ'); await sleep(1200);
  await phones[0].p.click('#lobbyBtn');
  ok(await until(tv, () => window.__couch.mode === 'lobby'), 'NEW PICKS goes back to the lobby');
  ok(await until(phones[0].p, () => document.getElementById('pickv').classList.contains('on')), 'phones back on the fighter picker');

  // someone never locks in: START ANYWAY needs two taps, and he fights as whoever was on his screen (a free one if it's taken)
  if (PHONES >= 2){
    await phones[0].p.evaluate(() => { window.__pad.send({ t:'pick', k:3 }); window.__pad.send({ t:'lock', on:true }); });
    await phones[1].p.evaluate(() => window.__pad.send({ t:'pick', k:3 }));
    ok(await until(phones[0].p, () => document.getElementById('startBtn').textContent === 'START ANYWAY'), 'someone still picking: the button says START ANYWAY');
    await phones[0].p.screenshot({ path:OUT + 'phone-anyway.png' });
    await phones[0].p.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await sleep(400);
    for (const h of [390, 330]){ await phones[0].p.setViewportSize({ width:h === 390 ? 844 : 740, height:h }); await sleep(150); // with and without the browser's address bar
      const box = await phones[0].p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return [r('card').top, r('pickMsg').bottom, innerHeight]; });
      ok(box[0] >= 0 && box[1] <= box[2], `the whole pick screen fits a phone ${h} px tall`); await phones[0].p.screenshot({ path:OUT + `phone-${h}.png` }); }
    await phones[0].p.setViewportSize({ width:844, height:390 });
    await phones[0].p.tap('#startBtn'); await sleep(300); ok(await tv.evaluate(() => mode) === 'lobby', 'one tap only asks');
    await phones[0].p.tap('#startBtn'); ok(await until(tv, () => window.__couch.mode !== 'lobby'), 'the second tap starts the fight');
    const r = await tv.evaluate(() => window.__couch.seats.map(s => [s.k, s.human]));
    ok(r.length === SIZE && r.filter(x => x[1]).length === PHONES && new Set(r.map(x => x[0])).size === SIZE, `everyone is in, ${SIZE} different fighters`);
    ok(await until(phones[1].p, n => document.getElementById('who').textContent === n, await tv.evaluate(() => window.__couch.fighters[1].def.name)), 'the undecided phone shows who he got');
  }

  ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  console.log(fails ? `\n${fails} check(s) FAILED` : '\nall couch checks passed');
  for (const ph of phones) await ph.b.close(); await tvB.close(); srv.close(); broker.close && broker.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
