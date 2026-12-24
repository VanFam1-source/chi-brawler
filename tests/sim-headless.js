// Runs the CHI BRAWLERS fight logic with no browser at all: no canvas, no page, no speakers.
// If js/sim.js ever reaches for the screen, this test crashes, which keeps the split honest.
// It also plays many full fights with a scripted "player" and checks the rules hold.
//   node tests/sim-headless.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
// CB_JS=classic/js runs the old punch + kick build instead of the main game
const JS = process.env.CB_JS || 'js';
const FILES = ['art/frames.js', JS + '/core.js', JS + '/data.js', JS + '/sim.js'];

function mulberry(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function boot(seed){
  const ctx = vm.createContext({ console });
  ctx.window = ctx; // art/frames.js writes window.ART
  vm.runInContext('Math.random = (' + mulberry.toString() + ')(' + seed + ');', ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}

// play one fight to the end; the player mashes buttons and walks at the nearest foe
function playFight(seed, pick, rush, stage){
  const g = boot(seed), bot = mulberry(seed * 7 + 1);
  const S = n => vm.runInContext(n, g);
  let stick = { mx:0, my:0 };
  const FX = S('FX'), press = S('press'), sounds = {};
  FX.pad = () => stick;
  FX.sfx = n => { sounds[n] = (sounds[n] || 0) + 1; };
  S(`pick = ${pick}; startRun(${stage}, ${rush});`);
  let ticks = 0, hash = 0;
  while (ticks < 60 * 60 * 6){
    const mode = S('mode');
    if (mode === 'over' || mode === 'champ') break;
    const p = S('player'), foes = S('fighters').filter(f => f.team !== p.team && f.hp > 0);
    if (foes.length){
      const t = foes.reduce((a, b) => Math.abs(a.x - p.x) < Math.abs(b.x - p.x) ? a : b);
      stick = { mx: Math.abs(t.x - p.x) > 18 ? Math.sign(t.x - p.x) : 0, my: Math.abs(t.y - p.y) > 3 ? Math.sign(t.y - p.y) * 0.85 : 0 };
      const r = bot();
      if (r < 0.10) press(p, 'P'); else if (r < 0.14) press(p, JS === 'classic/js' ? 'K' : 'D'); else if (r < 0.15) press(p, 'J'); else if (r < 0.16) press(p, 'S');
    }
    S('step()'); ticks++;
    for (const f of S('fighters')){
      for (const k of ['x', 'y', 'z', 'hp']) if (!Number.isFinite(f[k])) throw new Error(`${f.def.id}.${k} is ${f[k]} at tick ${ticks}`);
      if (f.hp < 0 || f.hp > f.maxHp) throw new Error(`${f.def.id} hp ${f.hp}/${f.maxHp}`);
      // separate() can nudge a fighter a few px past the edge for one tick (existing behaviour), so only flag a fighter that is actually off the map
      if (!f.roam && f.x < 0 || !f.roam && f.x > S('STAGE_W') || f.y < S('YMIN') || f.y > S('YMAX')) throw new Error(`${f.def.id} left the stage at ${f.x},${f.y}`);
      if (f.meter < 0 || f.meter > 100) throw new Error(`${f.def.id} meter ${f.meter}`);
      hash = (hash * 31 + Math.round(f.x * 100) + Math.round(f.y * 100) * 7 + f.hp * 13) >>> 0;
    }
  }
  return { mode: S('mode'), ticks, hash, sounds, place: S('player.place'), wave: S('wave'), specials: sounds.special || 0 };
}

let fails = 0;
const ok = (c, msg) => { if (!c){ fails++; console.log('  FAIL', msg); } };
const names = vm.runInContext('FIGHTERS.map(f => f.id)', boot(1)); // everyone on the select screen
for (let pick = 0; pick < names.length; pick++) for (const [rush, stage] of [[false, 0], [false, 2], [true, 5]]){
  const seed = 100 + pick * 10 + stage;
  let a, b;
  try { a = playFight(seed, pick, rush, stage); b = playFight(seed, pick, rush, stage); }
  catch (e){ fails++; console.log(`  FAIL ${names[pick]} ${rush ? 'story' : 'brawl'} stage ${stage} crashed: ${e.message}\n    ${String(e.stack).split('\n')[1].trim()}`); continue; }
  console.log(`${names[pick].padEnd(8)} ${rush ? 'story' : 'brawl'} stage ${stage}: ${a.mode.padEnd(5)} after ${(a.ticks / 60).toFixed(0)}s` +
    `${rush ? ', reached level ' + a.wave : ''}, ${a.specials} special moves/calls`);
  ok(a.mode === 'over' || a.mode === 'champ', 'fight never ended');
  ok(a.hash === b.hash && a.ticks === b.ticks, 'same seed gave a different fight (not repeatable)');
  if (stage === 0 && !rush) ok((a.sounds.ready || 0) > 1, 'no pizzas or ready sounds on the pizza stage');
}
// Erica's carry: a punch bounces its owner and slows Julio down; a pizza or a stunning special makes him drop her, dazed
for (const [what, breaks] of [['p3', false], ['pizza', true], ['pill', true], ['piano', true], ['kiss', true], ['blast', true], ['wine', false]]){
  const g = boot(7), S = n => vm.runInContext(n, g); S('FX').sfx = () => {};
  S(`FIGHTERS.sort((a, b) => (b.id === 'erika') - (a.id === 'erika')); pick = 0; startSim(0); while (mode !== 'fight') step(); fighters.forEach(f => { f.ai.cool = 9999; });
    updateAI = f => { f.mx = f.my = 0; }; player.meter = 100; press(player, 'S'); for (let i = 0; i < 400 && player.state !== 'duo'; i++) step();`);
  ok(S(`player.state === 'duo' && WIVES.erika.kind === 'carry'`), 'Julio never picked Erica up');
  const r = S(`(() => { for (let i = 0; i < 30; i++) step(); const t = fighters.find(f => !f.isPlayer && f !== player), h0 = player.hp, t0 = t.hp, a = player.duo; t.state = 'attack'; t.invuln = 0;
    if ('${what}' === 'pizza') pizzaHit(t, player, 1); else if ('${what}' === 'pill'){ t.state = 'idle'; projectiles.push({ kind:'pill', owner:t, team:t.team, x:player.x - 14, y:player.y, z:30, vx:3, vy:0, vz:0, t:0 }); for (let i = 0; i < 12; i++) step(); } else applyHit(t, player, MOVES.${what}, 1);
    if (t.state === 'attack') t.state = 'idle'; const out = { duo: player.state === 'duo', hurt: h0 - player.hp, back: t0 - t.hp, bounces: a.bounces || 0 }; let daze = 0; for (let i = 0; i < 260; i++){ step(); if (player.state === 'dazed' || player.state === 'splat') daze++; } out.daze = daze; return out; })()`);
  if (breaks) ok(!r.duo && r.hurt > 0 && r.daze >= 80, `${what} should make Julio drop Erica and daze her: ${JSON.stringify(r)}`);
  else ok(r.duo && !r.hurt && r.back > 0 && r.bounces === 1, `${what} should bounce off Julio: ${JSON.stringify(r)}`);
}
// Juniper's ball: everyone near it chases it, a bite snaps him out of it and lands harder, and nobody is left chasing when it's gone
if (names.includes('juniper')){
  const S = (g => n => vm.runInContext(n, g))(boot(11)); S('FX').sfx = () => {};
  const r = S(`(() => { pick = FIGHTERS.findIndex(f => f.id === 'juniper'); startRun(1); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; };
    fighters.forEach((f, k) => { f.x = 200 + k * 25; f.y = 150; }); player.meter = 100; press(player, 'S'); for (let i = 0; i < 300 && !assists.length; i++) step(); for (let i = 0; i < 12; i++) step();
    const chasing = fighters.filter(f => f.state === 'fetch').length, t = fighters.find(f => f.state === 'fetch'), h = t ? t.hp : 0, n = floaters.length; if (t) applyHit(player, t, MOVES.dogSnap, 1);
    const out = { chasing, bit: t && h - t.hp, plain: Math.round(MOVES.dogSnap.dmg * player.def.pow), state: t && t.state }; for (let i = 0; i < 900; i++) step();
    return Object.assign(out, { left: fighters.filter(f => f.state === 'fetch').length, balls: assists.length }); })()`);
  ok(r.chasing === 3 && r.bit > r.plain && r.state === 'hurt' && !r.left && !r.balls, `Juniper's ball: ${JSON.stringify(r)}`);
  // attacks swung at a person's head still land on a dog
  const miss = S(`Object.keys(MOVES).filter(k => MOVES[k].dmg && MOVES[k].r1 > 0 && MOVES[k].z1 > 0).filter(k => { const t = fighters.find(f => f !== player), d = player; t.hitSet = new Set(); d.hp = d.maxHp; d.state = 'idle'; d.invuln = 0; d.z = 0; t.z = 0; t.hulk = 99; d.x = t.x + t.facing * 20; d.y = t.y; checkHits(t, MOVES[k]); t.hulk = 0; return !t.hitSet.has(d); })`);
  ok(!miss.length, `these moves sail over Juniper: ${miss}`);
}
// Madi's cyclone: it drags everyone near in and kicks each of them once, far; she can't be hurt while it spins; a dash gets away; and her combo flows on after a miss
if (names.includes('madi')){
  const S = (g => n => vm.runInContext(n, g))(boot(13)); S('FX').sfx = () => {};
  const setup = `pick = FIGHTERS.findIndex(f => f.id === 'madi'); W = STAGE_W; startSim(1); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; }; fighters.forEach((f, k) => { f.invuln = 0; f.state = 'idle'; f.x = 240 + [0, -90, 70, 200][k]; f.y = 148; });`;
  const r = S(`(() => { ${setup} player.meter = 100; press(player, 'S'); const [a, b, far] = fighters.slice(1), hp = fighters.map(f => f.hp); let fly = 0, hurt = 0, kicked = 0, t = 0;
    for (; t < 40 || player.state !== 'idle'; t++){ if (t > 900) break; step(); if (player.kicked) kicked = Math.max(kicked, player.kicked.size); if (player.state === 'cyclone' && player.t === 60){ applyHit(a, player, MOVES.p1, 1); } for (const o of [a, b]) fly = Math.max(fly, Math.abs(o.x - player.x)); }
    return { t, kicked, near: [hp[1] - a.hp, hp[2] - b.hp], far: hp[3] - far.hp, fly: Math.round(fly), meter: player.meter, state: player.state }; })()`);
  ok(r.kicked >= 2 && r.near.every(n => n >= 10 && n <= 20) && r.fly > 150 && r.meter < 20 && r.state === 'idle', `Madi's cyclone: ${JSON.stringify(r)}`);
  const d = S(`(() => { ${setup} const a = fighters[1], h = a.hp; fighters[2].x = fighters[3].x = 460; player.meter = 100; press(player, 'S'); while (player.state !== 'cyclone' || player.t < 40) step(); const near = Math.abs(a.x - player.x); a.isPlayer = true; const pad = FX.pad; FX.pad = f => ({ mx: f === a ? -1 : 0, my: 0 });
    for (let i = 0; i < 100; i++){ if (i % 6 === 0) press(a, 'D'); step(); } const out = { near, now: Math.abs(a.x - player.x), hurt: h - a.hp }; FX.pad = pad; return out; })()`);
  ok(!d.hurt && d.now > d.near, `dashing away from the cyclone: ${JSON.stringify(d)}`);
  const c = S(`(() => { ${setup} fighters.slice(1).forEach((f, k) => { f.x = 20; }); player.x = 420; const seen = []; for (let i = 0; i < 140; i++){ if (i < 100) press(player, 'P'); step(); if (player.state === 'attack' && seen[seen.length - 1] !== player.mvKey) seen.push(player.mvKey); } return seen.slice(0, 5).join(); })()`);
  ok(c === 'mdTendu,mdSide,mdHigh,mdTurn,mdWhip', `her combo should flow on at thin air: ${c}`);
}
// Sean's tackle: nothing touches him from the stance to the hit, only the locked foe is hurt, he hits a side wall, then the ceiling, and lands on his feet dazed
if (names.includes('sean')) for (const ko of [false, true]) for (const side of [1, -1]){
  const S = (g => n => vm.runInContext(n, g))(boot(13)); S('FX').sfx = () => {};
  const r = S(`(() => { pick = FIGHTERS.findIndex(f => f.id === 'sean'); startRun(1); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; };
    const foes = fighters.filter(f => f !== player); player.x = 240; player.y = 150; foes.forEach((f, k) => { f.x = 240 + ${side} * (90 + k * 40); f.y = 140 + k * 10; if (${ko}) f.hp = 5; });
    const hp = player.hp, h0 = foes.map(f => f.hp), path = []; let touched = 0, highest = 0, edge = 0; player.meter = 100; press(player, 'S');
    for (let i = 0; i < 700; i++){ step(); if (player.sup && player.sup.ph !== 'after'){ applyHit(foes[2], player, MOVES.p3, 1); if (player.hp < hp || player.state !== 'super') touched++; }
      const v = foes.find(f => f.pin); if (v){ if (path[path.length - 1] !== v.pin.ph) path.push(v.pin.ph); highest = Math.max(highest, v.z); if (v.pin.ph === 'wall') edge = v.x; } else if (path.length){ path.push(foes.find((f, k) => f.hp < h0[k]).state); break; } }
    const hurt = foes.filter((f, k) => f.hp < h0[k]).length; for (let i = 0; i < 500; i++) step();
    return { path: path.join(), touched, hurt, highest: Math.round(highest), edge: Math.round(Math.abs(edge - 240)), stuck: fighters.filter(f => f.pin || f.state === 'pin' || f.state === 'super').length }; })()`);
  ok(r.path === 'wall,ceil,drop,' + (ko ? 'dead' : 'dazed') && !r.touched && r.hurt === 1 && r.highest > 70 && r.edge > 150 && !r.stuck, `Sean's tackle${ko ? ' (knockout)' : ''}: ${JSON.stringify(r)}`);
}
// Bryn's ricochet: one foe alone is hit three times, three foes twice each; nothing touches her on the way, she comes down on the stage, and her flurry lands a stream of punches
if (names.includes('bryn')){
  const S = (g => n => vm.runInContext(n, g))(boot(17)); S('FX').sfx = () => {};
  const go = (n, extra = '') => S(`(() => { pick = FIGHTERS.findIndex(f => f.id === 'bryn'); W = STAGE_W; startSim(1); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; }; fighters.length = ${n + 1}; fighters.forEach((f, k) => { f.def = Object.assign({}, f.def, { poise:0 }); f.hp = f.maxHp = 400; f.invuln = 0; f.state = 'idle'; f.x = [240, 150, 330, 400][k]; f.y = [148, 130, 165, 150][k]; });
    const hits = new Map(); const ah = applyHit; applyHit = (a, t, m, d) => { if (a === player && (m === MOVES.rico || m === MOVES.ricoend)) hits.set(t.team, (hits.get(t.team) || 0) + 1); ah(a, t, m, d); };
    player.meter = 100; press(player, 'S'); let t = 0, top = 0; for (; t < 40 || player.state !== 'idle'; t++){ if (t > 900) break; step(); top = Math.max(top, player.z); if (player.state === 'ricochet' && player.rico.ph === 'fly' && hittable(player)) throw new Error('she can be hit mid-flight'); ${extra} }
    const out = { t, hits:[...hits.values()].join(), top:Math.round(top), z:player.z, x:player.x, state:player.state, meter:player.meter }; applyHit = ah; return out; })()`);
  const one = go(1), three = go(3), dead = go(3, 'if (t === 90) for (const o of fighters.slice(2)) { o.hp = 0; o.state = "dead"; }');
  ok(one.hits === '3' && one.state === 'idle' && one.z === 0 && one.meter < 20, `one foe, three hits: ${JSON.stringify(one)}`);
  ok(three.hits === '2,2,2' && three.top > 40 && three.state === 'idle' && three.z === 0, `three foes, two hits each: ${JSON.stringify(three)}`);
  ok(dead.state === 'idle' && dead.z === 0, `foes knocked out half way: ${JSON.stringify(dead)}`);
  const fl = S(`(() => { startSim(1); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; }; fighters.length = 2; const t = fighters[1]; player.x = 200; t.x = 222; t.y = player.y = 148; t.invuln = 0; t.def = Object.assign({}, t.def, { poise:0 }); t.hp = t.maxHp = 400; let n = 0; const ah = applyHit; applyHit = (a, b, m, d) => { n++; ah(a, b, m, d); }; player.facing = 1; startMove(player, 'brFlurry'); for (let i = 0; i < 120; i++) step(); applyHit = ah; return { n, state:t.state, meter:player.meter }; })()`);
  ok(fl.n >= 6 && fl.meter < 60, `her flurry: ${JSON.stringify(fl)}`);
}
// Maria calls Evan: his wand blast hurts one locked foe and nobody else, even one who keeps dashing. Evan calls Maria: her daggers reach everybody, in every lane, and a
// dash slips through them. And his own dash: gone for a moment (nothing can touch him), then back further along the way he was heading, in any direction
if (names.includes('maria')){
  const S = (g => n => vm.runInContext(n, g))(boot(19)); S('FX').sfx = () => {};
  const setup = who => `pick = FIGHTERS.findIndex(f => f.id === '${who}'); W = STAGE_W; startSim(1); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; }; fighters.forEach((f, k) => { f.def = Object.assign({}, f.def, { poise:0 }); f.hp = f.maxHp = 400; f.invuln = 0; f.state = 'idle'; f.x = [200, 120, 300, 400][k]; f.y = [148, YMIN, 148, YMAX][k]; });`;
  const special = (who, dash) => S(`(() => { ${setup(who)} const foes = fighters.slice(1); let gone = 0, t = 0, dazed = 0; player.meter = 100; press(player, 'S');
    if (${dash}) foes.forEach(f => { f.isPlayer = true; });
    for (; t < 900 && (t < 600 || assists.length); t++){ if (${dash} && projectiles.length) foes.forEach(f => { f.invuln = Math.max(f.invuln, 2); }); else if (${dash} && t % 5 === 0) foes.forEach(f => press(f, 'D')); step(); if (foes.some(f => f.state === 'dazed')) dazed++; }
    return { lost:foes.map(f => 400 - f.hp), mine:400 - player.hp, dazed, left:assists.length + projectiles.length, meter:player.meter }; })()`);
  const blast = special('maria', false), chased = special('maria', true), fan = special('evan', false), slipped = special('evan', true);
  for (const r of [blast, chased]) ok(r.lost.filter(n => n > 0).length === 1 && Math.max(...r.lost) >= 25 && Math.max(...r.lost) <= 50 && !r.mine && r.dazed > 20 && !r.left && r.meter < 20, `Evan's wand blast: ${JSON.stringify(r)}`);
  ok(fan.lost.every(n => n >= 9 && n <= 24) && !fan.mine && !fan.left && fan.meter < 20, `Maria's dagger fan: ${JSON.stringify(fan)}`);
  ok(slipped.lost.every(n => n === 0) && !slipped.left, `slipping through the daggers: ${JSON.stringify(slipped)}`);
  for (const [mx, my] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]){
    const b = S(`(() => { ${setup('evan')} fighters.slice(1).forEach(f => { f.x = 460; }); player.x = 240; player.facing = 1; updateAI = f => { f.mx = f === player ? ${mx} : 0; f.my = f === player ? ${my} : 0; }; press(player, 'D'); let gone = 0, hit = 0, seen = []; const x0 = player.x, y0 = player.y;
      for (let i = 0; i < 40; i++){ step(); if (player.state !== 'dash') { if (i > 3) break; continue; } const k = blinkOf(player); if (seen[seen.length - 1] !== k) seen.push(k); if (k === 1){ gone++; if (hittable(player)) hit++; } }
      return { seen:seen.join(), gone, hit, dx:Math.round(player.x - x0), dy:Math.round(player.y - y0) }; })()`);
    ok(b.seen === '0,1,2' && b.gone >= 4 && !b.hit && (my ? Math.sign(b.dy) === my && Math.abs(b.dy) >= 15 && !b.dx : Math.sign(b.dx) === (mx || 1) && Math.abs(b.dx) > 60 && Math.abs(b.dx) < 130), `Evan's vanishing dash toward ${mx},${my}: ${JSON.stringify(b)}`);
  }
}
// Tina's and Rachel's meters fill slower than everyone else's (Brandon: a longer runway for the piano, a longer cycle for the ride)
{ const S = n => vm.runInContext(n, boot(3)); ok(S(`FIGHTERS.filter(f => f.charge).map(f => f.id).join()`) === 'rachel,tina', 'only Rachel and Tina should have a slower meter'); }
// Every stage's own throwable: it lands, can be picked up, thrown and hits like the pizza, and shows its own impact frames
{ const boxed = vm.runInContext(`STAGES.map((s, i) => [i, s.item]).filter(q => q[1])`, boot(5));
  ok(boxed.map(q => q[1]).join() === 'pizza,vball,fball,cone,bball,chair', `throwables per stage: ${JSON.stringify(boxed)}`);
  for (const [stage, kind] of boxed){
    const S = (g => n => vm.runInContext(n, g))(boot(21)); S('FX').sfx = () => {};
    const r = S(`(() => { pick = 0; startSim(${stage}); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; }; const t = fighters.filter(f => f !== player).sort((a, b) => tallOf(a) - tallOf(b))[0]; // the shortest one: a throw must not sail over her
      fighters.forEach((f, k) => { f.invuln = 0; f.x = 60; f.y = YMIN + k * 14; f.state = 'idle'; }); player.x = 150; player.y = t.y; player.facing = 1; t.x = 230;
      for (let i = 0; i < 300 && !items.some(q => q.z <= 0); i++) step(); const it = items[0]; if (!it) return { none: 1 }; const spawned = it.kind; it.x = 156; it.y = player.y; it.t = 0;
      const h = t.hp; press(player, 'P'); for (let i = 0; i < 20; i++) step(); const carried = player.state === 'carry' && player.held === it; press(player, 'P');
      let shown = null, ticks = 0; for (let i = 0; i < 160; i++){ step(); if (t.state === 'splat'){ shown = t.splat; ticks++; } }
      return { spawned, carried, shown, ticks, hurt: h - t.hp, after: t.state, left: items.includes(it) }; })()`);
    ok(r.spawned === kind && r.carried && r.shown === kind && r.ticks >= 40 && r.hurt > 0 && r.after === 'idle' && !r.left, `${kind} on stage ${stage}: ${JSON.stringify(r)}`);
  }
  const art = boot(1), F = vm.runInContext('window.ART', art), need = ['hold', 'hurl', 'vball1', 'vball2', 'cone1', 'cone2', 'chair1', 'chair2'];
  for (const n of names) ok(need.every(k => F[n] && F[n][k]), `${n} is missing throwable frames`); }
// Brian's weakness: every kind of stun holds him exactly a second (60 ticks) longer than it would without stunMore. Andy: every hit costs her a share more
{ const S = c => vm.runInContext(c, boot(7));
  const stunned = (what, more) => S(`(() => { FIGHTERS.find(f => f.id === 'brian').stunMore = ${more}; pick = FIGHTERS.findIndex(f => f.id === 'brian'); startSim(0); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; };
    const t = player, a = fighters.find(f => f !== t); fighters.forEach((f, k) => { f.invuln = 0; f.state = 'idle'; f.y = YMIN + k * 14; f.x = 60; }); t.x = 200; a.x = 150; a.y = t.y; a.facing = 1;
    if ('${what}' === 'pizza') pizzaHit(a, t, 1);
    else if ('${what}' === 'pill') projectiles.push({ kind:'pill', owner:a, team:a.team, x:t.x - 14, y:t.y, z:30, vx:3, vy:0, vz:0, t:0 });
    else if ('${what}' === 'tackle'){ t.state = 'pin'; t.pin = { ph:'drop', dir:1, t:0, v:0.6, x0:t.x, z0:20, wall:300, n:13 }; t.z = 20; }
    else if ('${what}' === 'blast') blastTick({ w:WIVES.lacey, t:BLAST_WIND + 1, hitSet:new Set(), x:a.x, y:t.y, facing:1, caller:a }, [t]);
    else heartBlast(a, WIVES.tiffany, [t]);
    let n = 0; for (let i = 0; i < 600; i++){ step(); if (t.state === 'dazed' || t.state === 'splat') n++; } return { n, end:t.state }; })()`);
  for (const what of ['pizza', 'pill', 'tackle', 'blast', 'kiss']){ const a = stunned(what, 0), b = stunned(what, 60);
    ok(b.n - a.n === 60 && b.end === 'idle', `Brian's stun from ${what}: ${JSON.stringify([a, b])}`); }
  const woke = who => S(`(() => { pick = FIGHTERS.findIndex(f => f.id === '${who}'); startSim(0); while (mode !== 'fight') step(); updateAI = f => { f.mx = f.my = 0; };
    const t = player, a = fighters.find(f => f !== t); fighters.forEach((f, k) => { f.invuln = 0; f.state = 'idle'; f.x = 60; f.y = YMIN + k * 14; }); t.x = 200; t.state = 'dazed'; t.t = 120; applyHit(a, t, MOVES.h1, 1);
    let n = 0; while (t.state !== 'idle' && n < 600){ if (!hitStop) n++; step(); } return n; })()`);
  { const b = woke('brian'), d = woke('drew'); ok(b >= 116 && b <= 122 && d < 40, `a punch mid-stun should wake Drew but not Brian, and never lengthen the stun: ${[b, d]}`); }
  const lost = S(`(() => { startSim(0); const t = fighters[1], a = fighters[0]; const go = k => { t.def = Object.assign({}, t.def, { takes:k }); t.owed = 0; t.maxHp = t.hp = 9999; for (let i = 0; i < 100; i++){ t.state = 'idle'; t.invuln = 0; applyHit(a, t, MOVES.h1, 1); } return 9999 - t.hp; }; return [go(0), go(FIGHTERS.find(f => f.id === 'andy').takes)]; })()`);
  ok(Math.abs(lost[1] / lost[0] - S(`FIGHTERS.find(f => f.id === 'andy').takes`)) < 0.01, `Andy's extra damage: ${lost}`); }
console.log(fails ? `\n${fails} problem(s)` : '\nall headless checks passed');
process.exit(fails ? 1 : 0);
