"use strict";
// ============================================================
//  CHI BRAWLERS — fight logic ("the sim").
//  Rules, fighters, hits, pizzas, wife assists, CPU brains, waves.
//  It never touches the screen, the speakers or the touch controls:
//  it reads sticks through FX.pad(f), takes button presses through
//  press(f, 'P'|'D'|'J'|'S'), and asks for sounds via FX.sfx/FX.buzz.
//  TRIAL build: 'P' = ATTACK (each fighter's combo chain), 'D' = DASH (the old KICK button).
//  step() advances everything by one 1/60 s tick.
//  tests/ runs this file headless (no browser) to keep it that way.
// ============================================================
// ============================================================
//  GAME STATE
// ============================================================
let mode = 'title', paused = false, gt = 0, modeT = 0;
let assists = [];
// How many fighters a brawl holds. 4 = the picked friend plus three others. On the six-fighter roster the three are
// drawn at random from the other five (Claude's guess until Brandon says whether a brawl should be a six-way fight);
// set to 6 (the SIZE button on /six/) for everyone at once.
let FIGHT_N = 4;
let pick = 0, stageIdx = 0, player = null, fighters = [], projectiles = [], particles = [], floaters = [], items = [], pizzaT = 0;
let cam = 0, shake = 0, shakeDir = 0, hitStop = 0, slowmo = 0, flashT = 0, combo = 0, comboT = 0, endT = 0;

function makeFighter(def, isPlayer, x, y, team, hpScale = 1){
  return { def, isPlayer, team, x, y, z:0, vx:0, vy:0, vz:0, facing: isPlayer ? 1 : -1,
    hp: Math.round(def.hp * hpScale), maxHp: Math.round(def.hp * hpScale), lagHp: Math.round(def.hp * hpScale), meter: isPlayer ? 0 : 20,
    state:'idle', t:0, mv:null, held:null, hitSet:new Set(), buf:{ b:null, t:0 }, invuln:0, flash:0, anim:0, airAtk:null, mx:0, my:0, chainI:0, dashCd:0,
    ai: isPlayer ? null : { cool: irand(30, 60), queue:[], qt:0, retreat:0, engaged:true, slot:0, target:null, retarget:0, level:1 } };
}
function press(f, b){ f.buf.b = b; f.buf.t = 9; }
function take(f, b){ if (f.buf.t > 0 && f.buf.b === b){ f.buf.t = 0; return true; } return false; }

let runs = 0; // the first brawl of a session is always at the pizza lot
let rush = false, wave = 0; // STORY (it was called GOON RUSH until 2026-12-24): the picked friend against waves of street goons
// GAUNTLET (Brandon 2026-12-23): one on one, and every 30 seconds another fighter joins. Survive, or knock out all of them.
// null outside it; during a run { t: ticks on the clock, next: the time the next one arrives, queue: who is still to come, out: knocked out, done: null|'ko'|'clear' }.
let gaunt = null;
// CALL YOUR SHOT (Brandon 2026-12-24): the one to three FIGHTERS indexes the player asked to fight. null = a brawl draws them.
let called = null;
// Brandon's rule is `every` (30 s). The rest is Claude's guess, tuned with tests/gauntlet-sim.js:
//   foes = how many knock-outs make a full clear. Fixed, so times stay comparable when the roster grows.
//   gap = beat everyone on the street and the next one comes after this instead (that's what makes a fast clear possible).
//   hp = their health next to a normal brawl, heal = what a knock-out gives back, level = how sharp each arrival is.
//   rules = one difficulty for everyone (the EASY/NORMAL/HARD setting is ignored), so everyone's times count the same.
const GAUNT = { foes:8, every:1800, gap:60, hp:1, heal:0.1, level:[0, 0, 1, 1, 1, 2, 2, 2],
  rules:{ call:0.4, dmg:1.0, spd:1.0, focus:1, cool:[11, 28], aggro:0.1, gang:2 } };
// Computer-only fight (the balance simulator, tests/fight-sim.js): all four friends are CPUs, nobody is singled out.
let allCpu = false, winner = null;
// COUCH MODE (couch/ page): seats = [{ k: fighter index, human: true|false }, ...], one per fighter in the fight.
// null in the normal game, which then plays exactly as before. Humans read their own stick via FX.pad(f) (f.seat says whose).
let seats = null;
// the human a computer fighter goes after: the one player in the normal game, any standing human in couch mode
function humanPrey(){ if (!seats) return player && player.hp > 0 ? player : null;
  const hs = fighters.filter(f => f.isPlayer && f.hp > 0); return hs.length ? hs[Math.floor(Math.random() * hs.length)] : null; }
function startSim(k){ allCpu = true; rush = false; gaunt = null; called = null; stageIdx = k || 0; startFight(); }
function startRun(k, r = false, g = false, foes = null){ rush = r; gaunt = g ? {} : null; called = foes; stageIdx = k != null ? k : runs++ === 0 ? 0 : irand(0, STAGES.length - 1); startFight(); }
// Brawl mode: the picked friend plus the other three, everyone for themselves.
function startFight(){
  fighters = []; projectiles = []; particles = []; floaters = []; items = []; assists = []; pizzaT = 240; combo = 0; endT = 0; slowmo = 0; hitStop = 0;
  winner = null;
  if (seats) return startCouchFight();
  player = makeFighter(FIGHTERS[pick], !allCpu, SPAWNS[0][0], SPAWNS[0][1], 0); fighters.push(player);
  if (allCpu){ player.facing = 1; player.meter = 20; }
  wave = 0; street = null;
  if (gaunt) startGauntlet();
  else if (!rush) brawlFoes().forEach((d, k) => { const e = makeFighter(d, false, SPAWNS[k + 1][0], SPAWNS[k + 1][1], k + 1); e.ai.slot = k; fighters.push(e); });
  if (allCpu) dealCorners();
  cam = clamp(player.x - W / 2 + 40, 0, STAGE_W - W);
  if (rush) spawnWave();
  mode = 'intro'; modeT = 0; paused = false; FX.fightStart();
  FX.song(STAGES[stageIdx].music);
}
// computer-only fights (betting mode, the balance simulator): everyone gets a random one of the equal corners,
// the same starting meter, and nobody counts as "the player" (see EVEN_SPAWNS in data.js)
function dealCorners(){
  const sp = evenSpawns(fighters.length).slice(0, fighters.length);
  for (let i = sp.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [sp[i], sp[j]] = [sp[j], sp[i]]; }
  fighters.forEach((f, k) => { f.x = sp[k][0]; f.y = sp[k][1]; f.facing = f.x < STAGE_W / 2 ? 1 : -1; f.meter = 20; });
  cam = clamp(player.x - W / 2 + 40, 0, STAGE_W - W);
}
// couch: every seat gets a fighter; humans are flagged isPlayer but keep a CPU brain in case their phone drops
function startCouchFight(){
  rush = false; gaunt = null; wave = 0;
  const spots = evenSpawns(seats.length).slice();
  if (spots.length > 4) for (let i = spots.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; } // a crowd is dealt its spots, so nobody always starts in the thick of it
  seats.forEach((s, k) => { const sp = spots[k % spots.length], f = makeFighter(FIGHTERS[s.k], false, sp[0], sp[1], k);
    f.seat = k; f.isPlayer = !!s.human; f.facing = sp[0] < STAGE_W / 2 ? 1 : -1; if (f.isPlayer) f.meter = 0; f.ai.slot = k; fighters.push(f); });
  player = fighters.find(f => f.isPlayer) || fighters[0];
  cam = 0;
  mode = 'intro'; modeT = 0; paused = false; FX.fightStart();
  FX.song(STAGES[stageIdx].music);
}
// the opponents for a brawl: the ones called out, if any; everyone else when they fit (the four-friend roster: no dice rolled, plays as before),
// otherwise a random FIGHT_N - 1 of them
function brawlFoes(){
  if (called) return called.map(i => FIGHTERS[i]);
  const others = FIGHTERS.filter((_, i) => i !== pick), n = Math.min(FIGHT_N, SPAWNS.length) - 1;
  if (others.length <= n) return others;
  for (let i = others.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  return others.slice(0, n);
}
// ---------- STORY: five levels of goons (WAVES in data.js), and friends who drop in to help (ALLIES) ----------
// street = { queue: goons still to come this level, gapT: ticks to the next one, allyT: ticks to the next visit, bench: friends who haven't been yet }
let street = null;
const foeOf = f => !f.isPlayer && !f.ally; // everyone the player has to beat
function spawnWave(){
  const L = WAVES[wave++]; street = street || { allyT:irand(...ALLIES.first), bench:[] };
  street.queue = L.goons.map(id => ARTDATA[id] ? id : 'goonpunk'); // a goon whose art is missing is swapped for a punk
  for (let k = 0; k < L.most; k++) sendGoon(k);
  if (wave > 1){ player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * LEVEL_HEAL)); shout(player, 'LEVEL ' + wave + '!'); }
}
const shout = (f, txt, col = '#ffd447') => { floaters.push({ x:clamp(f.x, cam + txt.length * 2 + 6, cam + W - txt.length * 2 - 6), y:f.y, z:f.def.h + 10, txt, t:-50, col }); FX.sfx('ready'); };
function sendGoon(k = irand(0, 1)){
  const L = WAVES[wave - 1], id = street.queue.shift(), e = walkOn(GOONS.find(g => g.id === id), 9, k % 2 === 1, L.hp);
  e.ai.level = e.def.boss ? 2 : L.sharp; e.ai.slot = k; e.ai.target = player; e.ai.cool = irand(40, 90); street.gapT = irand(30, 70);
  if (e.def.boss){ shout(e, e.def.name + ' IS HERE!'); street.allyT = Math.min(street.allyT, ALLIES.boss); }
}
// somebody steps in from beside the screen; roam = he may be past the end of the street until he has walked on
function walkOn(def, team, left, hp){
  const e = makeFighter(def, false, left ? cam - rand(18, 40) : cam + W + rand(18, 40), rand(YMIN + 4, YMAX - 4), team, hp); e.facing = left ? 1 : -1; e.roam = 1; fighters.push(e); return e; }
const goonsLeft = () => (street ? street.queue.length : 0) + fighters.filter(f => foeOf(f) && f.hp > 0).length;
function streetTick(foes){
  if (street.queue.length && foes.length < WAVES[wave - 1].most && --street.gapT <= 0) sendGoon();
  if (foes.length && !fighters.some(f => f.ally) && --street.allyT <= 0) sendAllies();
  for (const f of fighters) if (f.ally && f.ally.done && (f.x < cam - 24 || f.x > cam + W + 24)) f.gone = 1;
  if (fighters.some(f => f.gone)){ fighters = fighters.filter(f => !f.gone); if (!fighters.some(f => f.ally)) street.allyT = irand(...ALLIES.next); }
}
// who comes: friends who haven't been yet this run, never the player's own partner (they come when the special calls them),
// and never both halves of a couple at once, or the same person would be on the street twice
const partnerOf = id => { const w = WIVES[id]; return w.alt || w.id; };
function sendAllies(){
  const sizes = ALLIES.size[wave - 1], n = sizes[irand(0, sizes.length - 1)], here = [player.def.id], left = Math.random() < 0.5;
  for (let k = 0; k < n; k++){
    const ok = d => !here.some(id => id === d.id || partnerOf(id) === d.id || partnerOf(d.id) === id);
    if (!street.bench.some(ok)) street.bench = FIGHTERS.filter(d => !here.includes(d.id));
    const pool = street.bench.filter(ok), d = pool[irand(0, pool.length - 1)]; street.bench.splice(street.bench.indexOf(d), 1); here.push(d.id);
    const f = walkOn(d, player.team, k % 2 ? !left : left); f.meter = 0; f.ai.level = 2; f.ai.cool = irand(5, 20);
    f.ally = { t:0, at:irand(...ALLIES.fight), used:0, done:0 };
  }
  const them = here.slice(1).map(id => FIGHTERS.find(d => d.id === id).name);
  shout(player, them.length > 1 ? them.slice(0, -1).join(', ') + ' AND ' + them[them.length - 1] + ' JOIN YOU!' : them[0] + ' JOINS YOU!', '#7fe08a');
}
// is his special over? (the call, whoever he called, and whatever it gave him)
const spent = f => canAct(f) && !(f.hulk > 0) && !(f.guitar > 0) && !assists.some(a => a.caller === f && a.state !== 'cheer' && a.state !== 'leave');
// a friend's own part of the brain; true = that's all he does this tick
function allyTick(f){
  const a = f.ally; a.t++;
  if (a.done){ f.mx = a.done * 1.5; f.facing = a.done; f.roam = 1; return true; }
  if (a.used){ if (!spent(f)) return false;
    a.done = f.x - cam < W / 2 ? -1 : 1; f.ai.queue = []; f.buf.t = 0; for (const o of fighters) if (o.ai && o.ai.target === f){ o.ai.target = player; o.ai.side = 0; }
    floaters.push({ x:f.x, y:f.y, z:f.def.h + 10, txt:'SEE YA!', t:-10, col:'#7fe08a' }); return true; }
  if (a.t >= a.at && canAct(f) && !f.roam && foesOf(f).some(hittable)){ f.meter = 100; f.ai.queue = []; press(f, 'S'); return true; }
  return false;
}
// a friend's healing special heals the player as well
function shareHeal(f, k){ if (f.ally && player.hp > 0) healBy(player, player.maxHp * k * ALLIES.share); }
function startGauntlet(){
  const q = FIGHTERS.filter((_, i) => i !== pick);
  for (let i = q.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
  gaunt = { t:0, next:0, queue:q.slice(0, GAUNT.foes), out:0, done:null };
  gauntJoin(SPAWNS[1][0], 150);
}
// the next fighter steps in; without a spot he walks on from the edge of the screen with more room behind the player
function gauntJoin(x, y){
  const d = gaunt.queue.shift(), n = GAUNT.foes - gaunt.queue.length - 1, left = x == null && player.x - cam > W / 2;
  const e = makeFighter(d, false, x != null ? x : clamp(left ? cam - 16 : cam + W + 16, 12, STAGE_W - 12), y != null ? y : rand(YMIN + 4, YMAX - 4), 9, GAUNT.hp); // team 9: they all want the player
  e.facing = left ? 1 : -1; e.meter = 0; e.ai.level = GAUNT.level[n] ?? 2; e.ai.slot = n; e.ai.target = player; fighters.push(e); gaunt.next = gaunt.t + GAUNT.every;
  if (n){ floaters.push({ x:clamp(e.x, cam + 40, cam + W - 40), y:e.y, z:e.def.h + 12, txt:d.name + ' JOINS IN!', t:-50, col:'#ffd447' }); FX.sfx('ready'); }
}
function gauntTick(foes){
  if (gaunt.done === 'ko' || player.hp <= 0){ gaunt.done = 'ko'; if (++endT > 110){ mode = 'over'; modeT = 0; } return; }
  for (const f of fighters) if (!f.isPlayer && f.hp <= 0 && !f.counted){ f.counted = 1; gaunt.out++;
    if (gaunt.out < GAUNT.foes) healBy(player, player.maxHp * GAUNT.heal); }
  fighters = fighters.filter(f => f.isPlayer || f.state !== 'dead' || f.t < 110);
  if (gaunt.queue.length){ if (!foes.length) gaunt.next = Math.min(gaunt.next, gaunt.t + GAUNT.gap); if (gaunt.t >= gaunt.next) gauntJoin(); }
  else if (!foes.length){ gaunt.done = 'clear'; if (player.state === 'carry'){ dropHeld(player); player.state = 'idle'; } if (++endT > 70 && canAct(player)){ player.state = 'victory'; player.vx = player.vy = 0; mode = 'champ'; modeT = 0;
    FX.champion('cb_gaunt_' + player.def.id); FX.song(MENU_SONG); } }
}
function togglePause(){
  if (mode !== 'fight' && mode !== 'intro') return;
  paused = !paused;
}

// ============================================================
//  FIGHTER LOGIC
// ============================================================
const canAct = f => f.state === 'idle' || f.state === 'walk';
// the combo ATTACK runs: Ish swings the guitar while he has it
const chainOf = f => f.guitar > 0 && f.def.gChain ? f.def.gChain : f.def.chain;
function callWife(f){ const w = WIVES[f.def.id]; if (w.kind === 'tackle') return startTackle(f, w); if (w.kind === 'fetch') FX.sfx('bark'); f.state = 'call'; f.t = 36; f.vx = f.vy = 0; f.invuln = Math.max(f.invuln, 40); FX.sfx('special'); flashT = 3;
  floaters.push({ x:f.x, y:f.y, z:f.z + f.def.h + 12, txt:w.call || 'CALLING ' + w.name + '!', t:-20, col:w.col }); }
function foesOf(f){ return fighters.filter(o => o.team !== f.team && o.hp > 0); }
function spawnAssist(f){ const w = WIVES[f.def.id]; if (w.kind === 'cyclone') return startCyclone(f); if (w.kind === 'ricochet') return startRicochet(f); if (w.self) return dropBall(f, w); const fromLeft = f.x - cam < W / 2;
  assists.push({ w, caller:f, team:f.team, x: fromLeft ? cam - 24 : cam + W + 24, y:f.y, facing: fromLeft ? 1 : -1, state:'run', t:0, anim:0, shots:0 }); FX.sfx('ready'); }
function updateAssists(){
  for (const a of assists){
    a.t++; if (a.piano && a.piano.wreck > 1) a.piano.wreck--;
    const c = a.caller, foes = foesOf(c);
    if (a.w.kind === 'fetch'){ fetchTick(a, foes); continue; }
    if (DUO[a.w.kind] && a.state !== 'cheer' && a.state !== 'leave'){ duoAssist(a, c, foes); continue; }
    if (a.state === 'run'){
      let tx;
      // stand clear of the caller and one lane in front of him, so she's never hidden behind his sprite
      if (a.w.kind === 'heal' || a.w.kind === 'hulk' || a.w.kind === 'guitar') tx = c.x - a.facing * 40;
      else if (a.w.kind === 'song') tx = c.x - a.facing * 28; // Tina comes right to Mike
      else if (a.w.kind === 'blast' || a.w.kind === 'daggers' || a.w.kind === 'wizard') tx = a.facing > 0 ? cam + 30 : cam + W - 30; // Trent plants at the edge he came in from, so the blast crosses the whole screen
      else tx = a.facing > 0 ? Math.max(cam + 40, Math.min(c.x - 34, cam + W - 60)) : Math.min(cam + W - 40, Math.max(c.x + 34, cam + 60));
      const ty = c.y + 10 <= YMAX ? c.y + 10 : c.y - 10;
      const dx = tx - a.x; a.y += clamp(ty - a.y, -1.2, 1.2);
      if (Math.abs(dx) < 4 || a.t > 150){
        // the staged beat: she plants, a crosshair finds the target and locks on, THEN she acts (Brandon's ask)
        if (a.w.kind === 'hulk' || a.w.kind === 'guitar' || a.w.kind === 'song'){ a.state = 'act'; a.t = 0; a.hitT = new Map(); }
        else { a.state = 'aim'; a.t = 0; a.tgt = a.w.kind === 'heal' ? c : a.w.kind === 'daggers' ? null : a.w.kind === 'wizard' ? tackleTarget(a) : pickAssistTarget(a, foes); FX.sfx('aim'); }
      } else { a.x += Math.sign(dx) * (a.w.kind === 'piano' ? 2 : 2.6); a.facing = Math.sign(dx); a.anim++; }
    } else if (a.state === 'aim' && a.w.kind === 'blast'){ blastAim(a, foes); }
    else if (a.state === 'aim' && a.w.kind === 'daggers'){ daggersAim(a); }
    else if (a.state === 'aim'){
      if (a.w.kind === 'cards') a.marks = cardTargets(a, foes);
      if (a.w.kind !== 'heal' && (!a.tgt || a.tgt.hp <= 0)) a.tgt = pickAssistTarget(a, foes);
      if (a.tgt) a.facing = Math.sign(a.tgt.x - a.x) || a.facing;
      if (a.t === AIM_T - 12){ FX.sfx('lock'); slowmo = Math.max(slowmo, 30); flashT = Math.max(flashT, 2); } // the whole fight slows while she locks on
      if (a.t >= AIM_T){ a.state = 'act'; a.t = 0; }
    } else if (a.state === 'act' && a.w.kind === 'song'){ songTick(a, foes); }
    else if (a.state === 'act' && a.w.kind === 'tag'){ tagTick(a, foes); }
    else if (a.state === 'act' && a.w.kind === 'piano'){ pianoTick(a, foes); }
    else if (a.state === 'act' && a.w.kind === 'cards'){ cardsTick(a, foes); }
    else if (a.state === 'act' && a.w.kind === 'blast'){ blastTick(a, foes); }
    else if (a.state === 'act' && a.w.kind === 'wizard'){ wizardTick(a, foes); }
    else if (a.state === 'act' && a.w.kind === 'daggers'){ daggersTick(a); }
    else if (a.state === 'act'){
      if (a.w.kind === 'heal' || a.w.kind === 'hulk' || a.w.kind === 'guitar') a.facing = Math.sign(c.x - a.x) || 1;
      else { if (!a.tgt || a.tgt.hp <= 0) a.tgt = pickAssistTarget(a, foes); const t = a.tgt; if (t) a.facing = Math.sign(t.x - a.x) || a.facing; }
      if (a.t === 14) assistEffect(a, foes);
      const reps = a.w.kind === 'wine' ? 3 : 1;
      if (a.t >= 30){ if (++a.shots < reps){ a.t = 0; } else { a.state = 'cheer'; a.t = 0; } }
    } else if (a.state === 'cheer'){ if (a.t > 40){ a.state = 'leave'; a.t = 0; } }
    else if (a.state === 'leave'){ a.facing = a.x - cam < W / 2 ? -1 : 1; a.x += a.facing * 3; a.anim++; if (a.x < cam - 40 || a.x > cam + W + 40) a.dead = 1; }
  }
  assists = assists.filter(a => !a.dead);
}
const AIM_T = 46; // ticks the crosshair takes to lock on
// Tina's song (Mike's special): she takes a breath, then sings for w.dur ticks while notes swirl around her; any foe
// inside the swirl takes a small hit about twice a second and is pushed outward. She drifts along with Mike.
const SONG_BREATH = 20, SONG_EVERY = 30;
function songTick(a, foes){
  const c = a.caller, w = a.w;
  if (c.hp <= 0 || c.state === 'dead'){ a.state = 'leave'; a.t = 0; return; } // the song stops if Mike is knocked out
  if (a.t === 1){ FX.sfx('special'); slowmo = Math.max(slowmo, 24); flashT = Math.max(flashT, 3);
    floaters.push({ x:a.x, y:a.y, z:62, txt:'TINA SINGS!', t:-20, col:w.col }); }
  if (a.t > SONG_BREATH){
    const side = a.x < c.x ? -1 : 1, tx = c.x + side * 26, ty = c.y + 8 <= YMAX ? c.y + 8 : c.y - 8;
    if (Math.abs(tx - a.x) > 3){ a.x += Math.sign(tx - a.x) * 0.9; a.anim++; } a.y += clamp(ty - a.y, -0.6, 0.6);
    a.facing = Math.sign(c.x - a.x) || a.facing;
    for (const t of foes){
      if (!hittable(t)) continue;
      const dx = t.x - a.x, dy = (t.y - a.y) * 2;
      if (dx * dx + dy * dy > w.radius * w.radius || (a.hitT.get(t) || 0) > a.t) continue;
      a.hitT.set(t, a.t + SONG_EVERY); applyHit(c, t, MOVES.note, Math.sign(dx) || 1);
      for (let n = 0; n < 4; n++) particles.push({ x:t.x + rand(-6, 6), y:t.y, z:t.z + rand(10, t.def.h), vx:0, vy:0, vz:rand(0.3, 0.9), life:20, col:w.col, s:2, nog:1 });
    }
  }
  if (a.t >= SONG_BREATH + w.dur){ a.state = 'cheer'; a.t = 0; }
}
// ---------- Juniper's ball: it bounces along the street and everyone near it drops the fight to chase it ----------
// The ball sits in `assists` so she can't drop a second one. A chaser is in state 'fetch' (updateFighter): no attacks, no control.
const FETCH_CATCH = 70; // ticks after the drop in which someone nearby can still fall for it (a foe who was in the air or on the floor)
function dropBall(f, w){
  assists.push({ w, caller:f, team:f.team, x:f.x + f.facing * 26, y:f.y, z:14, vx:f.facing * 1.5, vz:2.6, facing:f.facing, state:'act', t:0, anim:0, shots:0, seen:new Set() });
  shake = Math.max(shake, 3); flashT = Math.max(flashT, 2); slowmo = Math.max(slowmo, 20); }
const canChase = t => t.z <= 0 && hittable(t) && !['jump', 'call', 'duo', 'dash', 'fetch', 'dazed', 'splat'].includes(t.state);
function fetchTick(a, foes){
  const c = a.caller, w = a.w;
  if (a.t >= w.dur || c.hp <= 0 || !foes.length){ a.dead = 1; for (const t of foes) if (t.state === 'fetch' && t.ball === a){ t.state = 'idle'; t.ball = null; }
    for (let n = 0; n < 12; n++) particles.push({ x:a.x + rand(-8, 8), y:a.y, z:a.z + rand(0, 16), vx:rand(-1, 1), vy:0, vz:rand(0, 1), life:irand(12, 22), col: n % 2 ? '#ff7a3a' : '#ffffff', s:2, nog:1 });
    return; }
  if (a.t < FETCH_CATCH) for (const t of foes){
    if (a.seen.has(t) || !canChase(t) || Math.abs(t.x - a.x) > w.radius) continue;
    a.seen.add(t); if (t.held) dropHeld(t); t.stealth = 0; t.mv = null; t.airAtk = null; t.state = 'fetch'; t.ball = a; t.vx = t.vy = 0; if (t.ai) t.ai.queue = [];
    floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 10, txt:'BALL!', t:-20, col:w.col });
  }
  // it hops along by itself, and squirts away from whoever gets a hand on it
  const near = foes.find(t => t.state === 'fetch' && Math.abs(t.x - a.x) < 16 && Math.abs(t.y - a.y) < 8);
  if (near && a.z < 10 && !(a.kickT > a.t)){ a.kickT = a.t + 24; a.vx = (Math.sign(a.x - near.x) || near.facing) * rand(1.8, 2.8); a.vy = rand(-0.7, 0.7); a.vz = 2.4; FX.sfx('jump'); }
  a.x += a.vx; a.y = clamp(a.y + (a.vy || 0), YMIN + 2, YMAX - 2); a.z += a.vz; a.vz -= G * 0.8; a.anim += a.vx;
  if (a.z <= 0){ a.z = 0; a.vz = a.vz < -1 ? -a.vz * 0.62 : 0; a.vx *= 0.94; }
  const lo = Math.max(24, cam + 16), hi = Math.min(STAGE_W - 24, cam + W - 16); // it stays where people can see it
  if (a.x < lo || a.x > hi){ a.vx = Math.abs(a.vx) * (a.x < lo ? 1 : -1); a.x = clamp(a.x, lo, hi); }
}
// ---------- Madi's cyclone (Brandon's design): she spins, everyone near is sucked in, and she kicks them across the screen ----------
// Her state is 'cyclone'. Foes keep their controls while they are dragged (f.swept = ticks of the off-balance look), so a dash gets away.
function startCyclone(f){ const w = WIVES[f.def.id]; f.state = 'cyclone'; f.t = 0; f.mv = null; f.vx = f.vy = 0; f.kicked = new Set(); f.kickT = 0; f.invuln = Math.max(f.invuln, 2);
  flashT = Math.max(flashT, 3); slowmo = Math.max(slowmo, 20);
  floaters.push({ x:f.x, y:f.y, z:f.def.h + 40, txt:'CYCLONE!', t:-10, col:w.col }); }
const canSweep = t => hittable(t) && !['duo', 'call', 'cyclone', 'ricochet', 'super', 'pin'].includes(t.state);
function cycloneTick(f, mx, my){
  const w = WIVES[f.def.id], T = ++f.t, foes = foesOf(f), spin = T > w.wind && T <= w.wind + w.dur; f.vx = f.vy = 0; if (f.kickT > 0) f.kickT--;
  if (T > w.wind + w.dur){ if (T >= w.wind + w.dur + w.bow){ f.state = 'idle'; f.kicked = null; } return; } // the curtsy: she can be hit again
  f.invuln = Math.max(f.invuln, 2);
  if (!foes.length){ f.t = Math.max(T, w.wind + w.dur); return; }
  if (!spin) return;
  if (T === w.wind + 1){ FX.sfx('special'); FX.buzz(40); }
  if (T % 14 === 0) FX.sfx('wind');
  shake = Math.max(shake, 1);
  if (!f.isPlayer){ const t = foes.filter(o => canSweep(o) && !f.kicked.has(o)).sort((p, q) => Math.abs(p.x - f.x) - Math.abs(q.x - f.x))[0]; mx = my = 0;
    if (t){ if (Math.abs(t.x - f.x) > 6) mx = Math.sign(t.x - f.x); if (Math.abs(t.y - f.y) > 3) my = Math.sign(t.y - f.y); } }
  f.vx = mx * w.walk; f.vy = my * w.walk * 0.62;
  for (const t of foes){
    if (f.kicked.has(t) || !canSweep(t)) continue;
    const dx = f.x - t.x, dy = f.y - t.y, d = Math.abs(dx); if (d > w.radius) continue;
    if (d < w.near + t.def.hw * 0.5 && Math.abs(dy) < 12){ // too close: kicked toward whichever side has more screen to cross
      f.kicked.add(t); f.kickT = 12; f.facing = t.x - cam < W / 2 ? 1 : -1; t.swept = 0; applyHit(f, t, MOVES.cyclone, f.facing);
      shake = Math.max(shake, 7); floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 16, txt:'SWEPT AWAY!', t:-10, col:w.col }); continue; }
    const v = w.pull[1] + (w.pull[0] - w.pull[1]) * d / w.radius;
    t.x = clamp(t.x + Math.sign(dx) * Math.min(v, d), 12, STAGE_W - 12); t.y = clamp(t.y + clamp(dy, -0.9, 0.9), YMIN, YMAX); t.swept = 4;
    if (t.z <= 0 && T % 5 === 0) dust(t.x, t.y, 1);
  }
}
// ---------- Sean's special (Brandon's design): three-point stance, lock on, sprint, tackle. The victim flies up into the wall,
// off the ceiling, and lands back on his feet, dazed. ----------
// Sean is in state 'super' (f.sup = { ph, t, tgt }): set -> run -> leap -> after. Nothing touches him until the hit has landed.
// The victim is in state 'pin' (t.pin): wall -> ceiling -> drop. The walls are the edges of the screen, so everyone sees the bounce.
const inSuper = f => f.state === 'super' && f.sup.ph !== 'after';
// he wants room to run: the nearest foe with some distance on him, or failing that the farthest one
function tackleTarget(f){ const far = t => Math.abs(t.x - f.x), up = foesOf(f).filter(hittable).sort((p, q) => far(p) - far(q)); return up.find(t => far(t) >= 120) || up[up.length - 1] || pickAssistTarget(f, foesOf(f)); }
function startTackle(f, w){
  if (f.held) dropHeld(f);
  f.state = 'super'; f.sup = { ph:'set', t:0, w, tgt:tackleTarget(f) }; f.mv = null; f.vx = f.vy = 0; f.z = 0; f.vz = 0; f.buf.t = 0; f.invuln = 2;
  FX.sfx('special'); FX.sfx('aim'); flashT = Math.max(flashT, 3); slowmo = Math.max(slowmo, 16);
  floaters.push({ x:f.x, y:f.y, z:f.def.h + 6, txt:'DOWN... SET...', t:-24, col:w.col });
}
function endTackle(f){ f.sup.ph = 'after'; f.sup.t = 0; f.sup.tgt = null; f.invuln = 20; f.vz = 0; }
function superTick(f){
  const s = f.sup, w = s.w, T = ++s.t; f.buf.t = 0;
  if (s.ph === 'after'){ f.vx *= 0.86; f.vy = 0; if (s.hit && T < 12 && T % 2) dust(f.x + f.facing * 6, f.y, 2); if (T >= (s.hit ? 46 : 20)){ f.state = 'idle'; f.sup = null; } return; }
  f.invuln = 2;
  if (!s.tgt || s.tgt.hp <= 0){ s.tgt = tackleTarget(f); if (!s.tgt) return endTackle(f); }
  const t = s.tgt, dx = t.x - f.x, dy = t.y - f.y;
  if (s.ph === 'set'){
    f.vx = f.vy = 0; f.facing = Math.sign(dx) || f.facing;
    if (T > 20 && T % 4 === 0) dust(f.x - f.facing * 14, f.y, 1); // cleats digging in
    if (T === w.set - 14){ s.tgt = tackleTarget(f); FX.sfx('lock'); slowmo = Math.max(slowmo, 30); flashT = Math.max(flashT, 2); }
    if (T >= w.set){ s.ph = 'run'; s.t = 0; FX.sfx('hike'); FX.buzz(30); shake = Math.max(shake, 5); shakeDir = f.facing; dust(f.x - f.facing * 10, f.y, 14);
      floaters.push({ x:f.x, y:f.y, z:f.def.h + 10, txt:'HUT!', t:-6, col:'#ffffff' }); }
    return;
  }
  // running him down: straight at the locked foe, wherever he goes; the ground shakes a little more with every step
  f.dashGhost = 6;
  if (s.ph === 'run'){
    f.facing = Math.sign(dx) || f.facing; f.anim++; const sp = w.run * Math.min(1, 0.45 + T * 0.09);
    f.vx = f.facing * Math.min(sp, Math.abs(dx)); f.vy = clamp(dy, -2.6, 2.6);
    if (T % 6 === 1){ FX.sfx('stomp'); shake = Math.max(shake, 2.4); dust(f.x - f.facing * 8, f.y, 4); }
    if (Math.abs(dx) < 62 && Math.abs(dy) < 14){ s.ph = 'leap'; s.t = 0; s.dir = f.facing; FX.sfx('whiff'); dust(f.x, f.y, 8); }
    if (T > 200) endTackle(f);
    return;
  }
  // in the air: about a tenth of a second, then the hit
  f.z = Math.max(1, Math.sin(Math.min(1, T / 9) * Math.PI) * 9 + clamp(t.z, 0, 40) * 0.6); f.vz = 0;
  f.vx = s.dir * Math.min(w.run * 1.25, Math.max(0, dx * s.dir - 8)); f.vy = clamp(dy, -4, 4);
  if (dx * s.dir < 26 || T > 24) tackleHit(f, t, s);
}
function tackleHit(f, t, s){
  const dir = s.dir, before = t.hp; f.x = t.x - dir * 16; f.y = clamp(t.y, YMIN, YMAX); f.vx = dir * 2.4; f.z = 0;
  t.invuln = 0; applyHit(f, t, MOVES.tackle, dir); s.hit = 1; endTackle(f); f.sup.hit = 1;
  if (t.state === 'duo' || t.hp === before) return; // a couple mid-special shrugged it off
  hitStop = Math.max(hitStop, 17); shake = 14; shakeDir = dir; flashT = Math.max(flashT, 5); FX.buzz(90);
  for (const k of [16, 24]) particles.push({ x:t.x, y:t.y, z:t.def.h * 0.55, vx:0, vy:0, vz:0, life:k, col: k > 20 ? '#ffffff' : s.w.col, ring:1, nog:1 });
  dust(t.x, t.y, 16); floaters.push({ x:t.x, y:t.y, z:t.def.h + 22, txt:'TACKLED!', t:-16, col:s.w.col });
  t.state = 'pin'; t.dazeNext = 0; t.thrownT = 0; t.mv = null; t.vx = t.vy = t.vz = 0;
  t.pin = { ph:'wall', dir, t:0, x0:t.x, z0:t.z, wall:dir > 0 ? Math.min(STAGE_W - 14, cam + W - 14) : Math.max(14, cam + 14) };
  t.pin.n = clamp(Math.round(Math.abs(t.pin.wall - t.x) / 8.5), 6, 34);
}
// where he meets the ceiling: a tumbling body just under the top edge of the screen
const ceilZ = t => Math.max(50, t.y - 56);
function pinTick(t){
  const p = t.pin, T = ++p.t; t.vx = t.vy = 0; t.vz = 0; t.invuln = 0; t.buf.t = 0; p.spin = (p.spin || 0) + 0.34 * p.dir;
  if (p.ph === 'wall'){
    const k = T / p.n; t.x = p.x0 + (p.wall - p.x0) * k; t.z = p.z0 + (ceilZ(t) * 0.55 - p.z0) * k;
    if (T % 2) particles.push({ x:t.x - p.dir * 8, y:t.y, z:t.z + 14, vx:0, vy:0, vz:0, life:12, col:'#ffffff', s:2, nog:1 });
    if (k >= 1){ slamPin(t, p.dir * 10, 16, 9); p.ph = 'ceil'; p.t = 0; p.x0 = t.x; p.z0 = t.z; p.n = 13; p.dir *= -1; }
  } else if (p.ph === 'ceil'){
    const k = T / p.n; t.x = p.x0 + p.dir * 58 * k; t.z = p.z0 + (ceilZ(t) - p.z0) * k;
    if (k >= 1){ slamPin(t, 0, 34, 8); p.ph = 'drop'; p.t = 0; p.v = 0.6;
      for (let n = 0; n < 12; n++) particles.push({ x:t.x + rand(-26, 26), y:t.y, z:t.z + rand(26, 34), vx:rand(-0.4, 0.4), vy:0, vz:rand(-0.4, 0.2), life:irand(24, 44), col: n % 2 ? '#b8a8a0' : '#e8e0d8', s:2 }); } // plaster
  } else {
    p.v += 0.34; t.z -= p.v; t.x += p.dir * 1.3;
    if (t.z <= 0){ t.z = 0; t.pin = null; dust(t.x, t.y, 10); shake = Math.max(shake, 5); FX.sfx('stomp');
      if (t.hp <= 0){ t.state = 'dead'; t.t = 0; return; }
      t.state = 'dazed'; t.t = stunFor(t, MOVES.tackle.daze); t.facing = p.dir; floaters.push({ x:t.x, y:t.y, z:t.def.h + 12, txt:'DAZED!', t:-10, col:'#ffd447' }); }
  }
}
function slamPin(t, ox, oz, stop){ hitStop = Math.max(hitStop, stop); shake = Math.max(shake, 10); t.flash = 5; FX.sfx('wall'); FX.buzz(40); spark(t.x + ox, t.y, t.z + oz, '#ffffff', 16);
  particles.push({ x:t.x + ox, y:t.y, z:t.z + oz, vx:0, vy:0, vz:0, life:18, col:'#ffd447', ring:1, nog:1 }); }
// ---------- Bryn's ricochet (Brandon's design): she launches herself and bounces from foe to foe; one foe alone gets hit three times ----------
// f.rico: ph = 'coil' (crouch) -> 'fly' (fist first at tgt) -> 'off' (tumbling to a wall or the ceiling, wp) -> 'fly' ... -> 'land'
function startRicochet(f){ const w = WIVES[f.def.id]; f.state = 'ricochet'; f.t = 0; f.mv = null; f.vx = f.vy = 0; f.invuln = Math.max(f.invuln, 2);
  f.rico = { ph:'coil', pt:0, hits:0, total:0, quota:0, got:new Map(), last:null, tgt:null, wp:null, idle:0, up:0 }; flashT = Math.max(flashT, 3); slowmo = Math.max(slowmo, 20); FX.sfx('aim');
  floaters.push({ x:f.x, y:f.y, z:f.def.h + 30, txt:'RICOCHET!', t:-10, col:w.col }); }
const canRico = t => t.hp > 0 && !['down', 'dead', 'getup', 'victory', 'duo'].includes(t.state); // someone already popped up can be hit again in the air
// the next one: whoever she's hit least, not the same one twice running if she can help it, then the nearest
function ricoNext(f, foes){ const r = f.rico, n = t => r.got.get(t) || 0;
  return foes.filter(t => canRico(t) && n(t) < r.quota).sort((a, b) => (n(a) - n(b)) || ((a === r.last) - (b === r.last)) || Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0] || null; }
// move toward a point; true once there
function ricoGo(f, x, y, z, sp){ const dx = x - f.x, dy = y - f.y, dz = z - f.z, d = Math.hypot(dx, dy, dz); if (Math.abs(dx) > 2) f.facing = Math.sign(dx);
  if (d <= sp){ f.x = x; f.y = y; f.z = z; return true; } f.x += dx / d * sp; f.y += dy / d * sp; f.z += dz / d * sp; return false; }
function ricoOff(f, dir, wall){ const r = f.rico; r.ph = 'off'; r.pt = 0; // off somebody: up to the ceiling on the way to a new one, or on to the wall behind him
  const lo = Math.max(16, cam + 12), hi = Math.min(STAGE_W - 16, cam + W - 12);
  r.wp = !wall && r.tgt ? { x:clamp((f.x + r.tgt.x) / 2, lo, hi), z:Math.max(48, f.y - f.def.h - 16), top:1 } : { x:dir > 0 ? hi : lo, z:44 }; }
function ricochetTick(f){
  const w = WIVES[f.def.id], r = f.rico, foes = foesOf(f), T = ++f.t; f.vx = f.vy = f.vz = 0; r.pt++;
  if (r.ph === 'land'){ // she flips down off the last one and takes a breath: the moment to hit back
    if (f.z > 0 || r.up > 0){ f.z = Math.max(0, f.z + r.up); r.up -= G; f.x += r.back; if (f.z > 0) return; r.up = 0; r.pt = 0; dust(f.x, f.y, 8); shake = Math.max(shake, 3); FX.sfx('hit'); f.invuln = 0; }
    if (r.pt >= w.bow){ f.state = 'idle'; f.rico = null; } return; }
  f.invuln = Math.max(f.invuln, 2);
  const finish = dir => { r.ph = 'land'; r.pt = 0; r.up = 2.6; r.back = -dir * 1.6; };
  if (!foes.length || T > 540) return finish(f.facing);
  if (r.ph === 'coil'){
    r.tgt = foes.slice().sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
    if (r.tgt) f.facing = Math.sign(r.tgt.x - f.x) || f.facing;
    if (T % 4 === 0) dust(f.x - f.facing * 6, f.y, 1);
    if (T >= w.wind){ r.quota = foes.length === 1 ? w.alone : w.each; r.total = foes.length === 1 ? w.alone : Math.min(w.most, foes.length * w.each);
      r.tgt = ricoNext(f, foes); dust(f.x, f.y, 14); shake = Math.max(shake, 5); FX.sfx('special'); FX.buzz(40);
      if (r.tgt){ r.ph = 'fly'; r.pt = 0; } else ricoOff(f, f.facing, true); }
    return; }
  f.dashGhost = 5; if (gt % 2 === 0) particles.push({ x:f.x - f.facing * 8, y:f.y, z:f.z + f.def.h * 0.5 + rand(-6, 6), vx:0, vy:0, vz:0, life:12, col: gt % 4 ? w.col : '#ffffff', s:2, nog:1 });
  if (r.ph === 'fly'){
    if (!r.tgt || !canRico(r.tgt)) r.tgt = ricoNext(f, foes);
    const t = r.tgt; if (!t) return ricoOff(f, f.facing, true);
    if (Math.abs(t.x - f.x) > 14 || Math.abs(t.y - f.y) > 6 || Math.abs(t.z - f.z) > 24){ const s = Math.sign(t.x - f.x) || f.facing; ricoGo(f, t.x - s * 12, t.y, Math.max(0, t.z + tallOf(t) * 0.25), w.speed); f.facing = s; return; }
    const dir = Math.sign(t.x - f.x) || f.facing, n = (r.got.get(t) || 0) + 1; r.got.set(t, n); r.last = t; r.hits++;
    const end = r.hits >= r.total;
    if (t.invuln > 0) floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 8, txt:'MISS!', t:0, col:'#7ff7ff' }); // he dashed through it
    else { applyHit(f, t, end || n >= r.quota ? MOVES.ricoend : MOVES.rico, dir);
      particles.push({ x:t.x - dir * 6, y:t.y, z:t.z + t.def.h * 0.55, vx:0, vy:0, vz:0, life:16, col:w.col, ring:1, nog:1 });
      if (end) floaters.push({ x:f.x, y:f.y, z:f.z + f.def.h + 26, txt: r.quota === w.alone ? 'HAT TRICK!' : 'POWER PLAY!', t:-20, col:'#ffd447' }); }
    if (end) return finish(dir);
    r.tgt = ricoNext(f, foes); ricoOff(f, dir, !r.tgt || r.tgt === t);
  } else if (ricoGo(f, r.wp.x, f.y, r.wp.z, w.speed)){ // off the wall (or the ceiling) and back in
    FX.sfx('boing'); shake = Math.max(shake, 3); dust(f.x, f.y, 2);
    particles.push({ x:f.x, y:f.y, z:f.z + (r.wp.top ? f.def.h : f.def.h * 0.5), vx:0, vy:0, vz:0, life:14, col:'#ffffff', ring:1, nog:1 });
    r.tgt = ricoNext(f, foes); r.pt = 0;
    if (r.tgt){ r.ph = 'fly'; r.idle = 0; } else if (++r.idle > 5) finish(f.facing); else ricoOff(f, r.wp.top ? f.facing : r.wp.x > cam + W / 2 ? -1 : 1, true); // nobody up to hit yet: another lap
  }
}
// ---------- the couples' specials: the husband runs to his wife, then the two act as one (her state is 'duo') ----------
const DUO = { kiss:1, ball:1, carry:1, ride:1, lift:1, encore:1 };
const WAVE_AT = [34, 78, 122], WAVE_SPEED = 7, ENCORE_END = 176;
const KISS_AT = 84, KISS_END = 132, BALL_HOLD = 52;
function duoAssist(a, c, foes){
  if (c.hp <= 0 || c.state === 'dead'){ a.hide = 0; a.z = 0; a.state = 'leave'; a.t = 0; return; }
  if (a.state === 'run'){ // he goes straight to her, wherever she is by now, and waits if she's been knocked down
    const dx = c.x - a.x, near = Math.abs(dx) < 20 && Math.abs(c.y - a.y) < 6;
    if (!near){ a.x += clamp(dx, -4, 4); a.y += clamp(c.y - a.y, -2, 2); a.facing = Math.sign(dx) || a.facing; a.anim++; }
    else if ((canAct(c) || c.state === 'attack' || c.state === 'land') && c.z <= 0) startDuo(a, c, foes);
    return;
  }
  if (a.fly) flyBall(a, c, foes);
}
function startDuo(a, c, foes){
  if (c.held) dropHeld(c);
  a.state = 'act'; a.t = 0; a.hide = 1; a.hits = 0; a.hitT = new Map(); a.tgt = null;
  c.state = 'duo'; c.t = 0; c.mv = null; c.vx = c.vy = 0; c.duo = a; c.buf.t = 0;
  FX.sfx('special'); flashT = Math.max(flashT, 3); slowmo = Math.max(slowmo, 20);
  const say = { kiss:'SWEETHEART!', ball:'UP YOU GO!', ride:'GIDDY UP!', lift:'POWER LIFT!', carry:'GOT YOU!', encore:'ENCORE!' }[a.w.kind];
  floaters.push({ x:c.x, y:c.y, z:c.def.h * 1.6, txt:say, t:-30, col:a.w.col });
  if (a.w.kind === 'ball'){ a.tgt = pickAssistTarget(a, foes); FX.sfx('aim'); }
  // Claude's addition: both big men taunt, so the computer fighters come and hit them instead of waiting it out
  if (a.w.kind === 'lift' || a.w.kind === 'carry'){ shake = 7; FX.sfx('ko'); for (const o of foes) if (o.ai && !o.isPlayer){ o.ai.target = c; o.ai.retarget = a.w.dur; o.ai.grudgeT = gt + a.w.dur; } }
}
function endDuo(f, a){
  f.state = 'idle'; f.duo = null; f.invuln = Math.max(f.invuln, 24); f.vx = f.vy = 0;
  if (!a.fly){ a.hide = 0; a.x = clamp(f.x - f.facing * 20, 12, STAGE_W - 12); a.y = f.y; a.facing = f.facing; a.state = 'cheer'; a.t = 0; }
}
// one tick of the couple; runs as her state in updateFighter
function duoTick(f, mx, my){
  const a = f.duo, foes = foesOf(f); if (!a){ f.state = 'idle'; return; }
  const w = a.w, T = ++f.t; f.vx = f.vy = 0; if (w.kind !== 'lift' && w.kind !== 'carry') f.invuln = Math.max(f.invuln, 2);
  if (!f.isPlayer && (w.kind === 'ride' || w.kind === 'lift' || w.kind === 'carry')){ // the computer steers at the nearest foe still standing
    const t = pickAssistTarget(f, foes); mx = my = 0;
    if (t && hittable(t)){ if (Math.abs(t.x - f.x) > 6) mx = Math.sign(t.x - f.x); if (Math.abs(t.y - f.y) > 3) my = Math.sign(t.y - f.y); } }
  if (w.kind === 'kiss'){
    if (T % 7 === 0 && T < KISS_AT) particles.push({ x:f.x + rand(-26, 26), y:f.y, z:rand(20, 60), vx:0, vy:0, vz:rand(0.3, 0.8), life:30, col:'#ff8ac8', s:2, nog:1, heart:1 });
    if (T === KISS_AT){ heartBlast(f, w, foes); }
    if (T >= KISS_END) endDuo(f, a);
  } else if (w.kind === 'ball'){
    if (!a.tgt || a.tgt.hp <= 0) a.tgt = pickAssistTarget(a, foes);
    a.x = f.x; a.y = f.y; if (a.tgt && T < BALL_HOLD) f.facing = Math.sign(a.tgt.x - f.x) || f.facing;
    if (T === BALL_HOLD - 12) FX.sfx('lock');
    if (T === BALL_HOLD){ a.fly = 1; a.hide = 0; a.facing = f.facing; a.z = f.def.h; a.vz = 0.6; a.vx = f.facing * 5; a.x = f.x + f.facing * 14; a.t = 0; a.seen = new Set(); FX.sfx('whiff');
      floaters.push({ x:f.x, y:f.y, z:f.def.h + 20, txt:'CANNONBALL!', t:-20, col:w.col }); }
    if (T >= BALL_HOLD + 20) endDuo(f, a);
  } else if (w.kind === 'encore'){ // she jams, he solos behind her; every beat a ring runs out across the whole stage
    if (T === 1) a.waves = [];
    const n = WAVE_AT.indexOf(T);
    if (n >= 0){ a.waves.push({ x:f.x, y:f.y, r:8, n, seen:new Set() }); shake = Math.max(shake, 7 - n * 2); flashT = Math.max(flashT, 3); FX.sfx('special'); FX.buzz(40 - n * 10); }
    for (const v of a.waves){ v.r += WAVE_SPEED;
      for (const t of foes){
        if (v.seen.has(t) || !hittable(t) || Math.hypot(t.x - v.x, (t.y - v.y) * 1.6) > v.r) continue;
        v.seen.add(t); applyHit(f, t, Object.assign({}, MOVES.wave, { dmg:MOVES.wave.dmg * w.fade[v.n] }, v.n === WAVE_AT.length - 1 ? { down:1, launch:2.6, kb:3.4 } : null), Math.sign(t.x - v.x) || f.facing);
      } }
    if (T % 6 === 0) particles.push({ x:f.x + rand(-30, 30), y:f.y, z:rand(30, 80), vx:rand(-0.4, 0.4), vy:0, vz:rand(0.4, 1), life:28, col: T % 12 ? '#8a9aff' : '#ffd447', s:2, nog:1 });
    if (T >= ENCORE_END || (!foes.length && T > 60)) endDuo(f, a);
  } else if (w.kind === 'ride'){
    const sp = 2.7; f.vx = mx * sp; f.vy = my * sp * 0.62; if (mx) f.facing = Math.sign(mx); f.anim += Math.max(Math.abs(mx), Math.abs(my)) * sp;
    f.running = !!(mx || my); if (f.running && gt % 5 === 0) dust(f.x - f.facing * 8, f.y, 1);
    for (const t of foes){
      if (!hittable(t) || Math.abs(t.x - f.x) > t.def.hw + 18 || Math.abs(t.y - f.y) > 10 || t.z > f.def.h * 2 || (a.hitT.get(t) || 0) > T) continue;
      const k = w.taper[Math.min(a.hits++, w.taper.length - 1)]; a.hitT.set(t, T + 40); f.bumpT = 14;
      applyHit(f, t, Object.assign({}, MOVES.ride, { dmg:MOVES.ride.dmg * k, kb:MOVES.ride.kb * (0.6 + 0.4 * k) }), Math.sign(t.x - f.x) || f.facing);
    }
    if (f.bumpT > 0) f.bumpT--;
    if (T >= w.dur || !foes.length) endDuo(f, a);
  } else if (w.kind === 'lift' || w.kind === 'carry'){
    const sp = w.kind === 'carry' ? (a.bounces ? w.tired : w.walk) : 1.1; if (T > 24 && T < w.dur){ f.vx = mx * sp; f.vy = my * sp * 0.62; if (mx) f.facing = Math.sign(mx); f.anim += Math.max(Math.abs(mx), Math.abs(my)) * sp; f.running = !!(mx || my); } else f.running = false;
    if (f.bumpT > 0) f.bumpT--;
    if (w.kind === 'lift' && gt % 6 === 0) particles.push({ x:f.x + rand(-16, 16), y:f.y, z:rand(10, 90), vx:0, vy:0, vz:rand(0.4, 1), life:24, col: gt % 12 ? '#9aff6a' : '#c8ff6a', s:2, nog:1 });
    if (T >= w.dur + 26 || (!foes.length && T > 30)) endDuo(f, a);
  }
}
function healBy(f, amt, z){ if (f.hp <= 0) return; amt = Math.round(amt); f.hp = Math.min(f.maxHp, f.hp + amt); f.healGlow = 24;
  floaters.push({ x:f.x, y:f.y, z:z || f.def.h + 8, txt:'+' + amt + ' HP', t:0, col:'#9affb0' }); }
function heartBlast(f, w, foes){
  healBy(f, f.maxHp * w.heal, 90); shareHeal(f, w.heal); flashT = 6; shake = 8; FX.sfx('ko'); FX.buzz(60); f.blast = 40;
  for (let n = 0; n < 40; n++){ const an = n / 40 * Math.PI * 2; particles.push({ x:f.x, y:f.y, z:40, vx:Math.cos(an) * rand(2, 5), vy:0, vz:Math.sin(an) * rand(1, 3), life:irand(24, 44), col: n % 3 ? '#ff5a9a' : '#ffffff', s:2, nog:1, heart: n % 2 }); }
  for (const t of foes){
    if (t.state === 'call' || t.state === 'victory' || t.state === 'pin' || inSuper(t)) continue; // already waving for their own help
    if (t.state === 'fall' || t.state === 'down'){ t.floorT = w.floor; if (t.state === 'down') t.t = Math.max(t.t, w.floor); t.dazeNext = Math.max(t.dazeNext || 0, stunFor(t, 0)); continue; }
    t.floorT = w.floor; applyHit(f, t, MOVES.kiss, Math.sign(t.x - f.x) || 1);
    if (t.hp > 0 && t.state === 'fall') t.dazeNext = stunFor(t, 0); // Brian's extra second: he gets up seeing stars
  }
}
// Julio in the air: he bowls through everyone in his way, bounces once off the edge of the screen, then uncurls, dizzy
function flyBall(a, c, foes){
  a.x += a.vx; a.anim++; a.z += a.vz; a.vz -= 0.12; if (a.z <= 0){ a.z = 0; a.vz = Math.min(2, -a.vz * 0.6); if (a.vz > 0.5) dust(a.x, a.y, 3); }
  if (a.tgt && a.tgt.hp > 0 && a.hits === 0) a.y += clamp(a.tgt.y - a.y, -1, 1);
  for (const t of foes){
    if (!hittable(t) || a.seen.has(t) || Math.abs(t.x - a.x) > t.def.hw + 14 || Math.abs(t.y - a.y) > 11 || a.z > t.z + t.def.h) continue;
    a.seen.add(t); applyHit(c, t, Object.assign({}, MOVES.ball, { dmg:MOVES.ball.dmg * (a.hits ? 0.5 : 1) }), Math.sign(a.vx)); a.hits++;
  }
  if (!a.bounced && (a.x < cam + 10 || a.x > cam + W - 10)){ a.bounced = 1; a.vx *= -0.8; a.seen = new Set(); shake = Math.max(shake, 4); FX.sfx('hit'); }
  if (a.t > 100 || (a.t > 20 && (a.x < 12 || a.x > STAGE_W - 12))){ a.fly = 0; a.z = 0; a.x = clamp(a.x, 12, STAGE_W - 12); a.dizzy = 1; a.state = 'cheer'; a.t = 0; dust(a.x, a.y, 6); }
}
// Tina's special: Mike heaves the piano at the foe the crosshair locked onto. It follows him, so it can't be sidestepped
const PIANO_AIR = 34, PIANO_Z = 84;
function pianoTick(a, foes){
  if (a.t === 1){ FX.sfx('whiff'); a.fly0 = { x:a.x + a.facing * 10, y:a.y }; a.piano = { x:a.x, y:a.y, z:PIANO_Z, t:0 }; }
  const p = a.piano, t = a.tgt; if (!p){ a.state = 'cheer'; a.t = 0; return; }
  if (p.wreck){ if (a.t > PIANO_AIR + 24){ a.state = 'cheer'; a.t = 0; } return; }
  const k = ++p.t / PIANO_AIR; if (t){ p.tx = t.x; p.ty = t.y; }
  p.x = a.fly0.x + ((p.tx === undefined ? a.x + a.facing * 90 : p.tx) - a.fly0.x) * k; p.y = a.fly0.y + ((p.ty === undefined ? a.y : p.ty) - a.fly0.y) * k;
  p.z = PIANO_Z * (1 - k) + Math.sin(k * Math.PI) * 34;
  if (k < 1) return;
  p.wreck = 90; p.z = 0; shake = 10; flashT = Math.max(flashT, 3); FX.sfx('ko'); FX.buzz(60); dust(p.x, p.y, 10);
  for (let n = 0; n < 16; n++) particles.push({ x:p.x + rand(-14, 14), y:p.y, z:rand(6, 30), vx:rand(-3, 3), vy:0, vz:rand(1, 4), life:irand(24, 44), col:['#7a4a24', '#ffffff', '#16101e'][n % 3], s:2 });
  if (!t || t.hp <= 0 || t.state === 'dead' || !(foes.includes(t))) return;
  if (t.state === 'fall' || t.state === 'down') t.invuln = 0; // already on the floor: it lands on him anyway
  if (!hittable(t)) return;
  applyHit(a.caller, t, MOVES.piano, a.facing);
  if (t.hp > 0 && t.state === 'fall') t.dazeNext = stunFor(t, MOVES.piano.daze); else if (t.state === 'hurt'){ t.state = 'dazed'; t.t = stunFor(t, MOVES.piano.daze); }
}
// STAND-IN husband assist: he charges the foe the crosshair locked onto and lands one big punch
function tagTick(a, foes){
  if (a.hit){ if (a.t > 26){ a.state = 'cheer'; a.t = 0; } return; }
  if (!a.tgt || a.tgt.hp <= 0) a.tgt = pickAssistTarget(a, foes);
  const t = a.tgt; if (!t || a.t > 150){ a.state = 'cheer'; a.t = 0; return; }
  const dx = t.x - a.x, dy = t.y - a.y; a.facing = Math.sign(dx) || a.facing; a.anim++;
  a.x += clamp(dx, -4.2, 4.2); a.y += clamp(dy, -2.4, 2.4);
  if (Math.abs(dx) < 20 && Math.abs(dy) < 8 && hittable(t)){ a.x = t.x - a.facing * 18; a.hit = 1; a.t = 0; applyHit(a.caller, t, MOVES.tag, a.facing); shake = Math.max(shake, 7); flashT = Math.max(flashT, 3); }
}
// Lacey's cards (Trent's special, Brandon's design): she holds up the Ace of Hearts while up to three foes get marked,
// then throws five cards. Each card picks one of the marked foes at random, so the damage splits unevenly; with two foes
// or one left standing the same five cards land on fewer people.
function cardTargets(a, foes){ return foes.slice().sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x)).slice(0, a.w.most); }
const CARD_EVERY = 8;
function cardsTick(a, foes){
  if (a.t % CARD_EVERY === 1 && a.shots < a.w.cards){
    a.marks = (a.marks || []).filter(t => t.hp > 0); if (!a.marks.length) a.marks = cardTargets(a, foes);
    const t = a.marks[Math.floor(Math.random() * a.marks.length)];
    if (!t){ a.shots = a.w.cards; return; }
    const dir = Math.sign(t.x - a.x) || a.facing; a.facing = dir; a.shots++;
    projectiles.push({ owner:a.caller, kind:'card', x:a.x + dir * 20, y:a.y, z:56, vx:dir * 5, vz:0, t:0, team:a.team, aim:t, n:a.shots }); FX.sfx('whiff');
  }
  if (a.shots >= a.w.cards && a.t > a.w.cards * CARD_EVERY + 16){ a.state = 'cheer'; a.t = 0; }
}
// a card that has left her hand always finds its target (like Rachel's locked-on wine)
function cardFly(p){
  if (p.aim.hp <= 0){ const left = fighters.filter(o => o.team !== p.team && o.hp > 0); if (!left.length){ p.dead = 1; return; } p.aim = left[Math.floor(Math.random() * left.length)]; }
  const t = p.aim, dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) || 1, sp = 5.2, tz = t.z + t.def.h * 0.55;
  if (d < 8){ const low = ['fall', 'down', 'getup'].includes(t.state), inv = t.invuln; t.invuln = 0;
    applyHit(p.owner, t, low ? MOVES.cardlow : MOVES.card, Math.sign(p.vx) || 1); t.invuln = Math.max(t.invuln, inv);
    particles.push({ x:t.x, y:t.y, z:tz, vx:0, vy:0, vz:0.5, life:26, col:'#ff3b4a', nog:1, heart:1 });
    for (let k = 0; k < 5; k++) particles.push({ x:t.x + rand(-5, 5), y:t.y, z:tz + rand(-6, 6), vx:rand(-1, 1), vy:0, vz:rand(0, 1), life:irand(12, 22), col: k % 2 ? '#ffffff' : '#ff3b4a', s:2 });
    p.dead = 1; return; }
  p.vx = dx / d * sp; p.x += p.vx; p.y += dy / d * sp; p.z += clamp(tz - p.z, -1.6, 1.6);
  if (p.t % 2 === 0) particles.push({ x:p.x - Math.sign(p.vx) * 5, y:p.y, z:p.z, vx:0, vy:0, vz:0, life:9, col:'#ff9aa4', s:1, nog:1 });
  if (p.t > 240) p.dead = 1;
}
// Trent's optic blast (Lacey's special, Brandon's design): he lines up with the locked foe, a hand to his visor, then the
// beam crosses the whole screen: everyone in his lane is knocked down, and is still stunned when they get back up.
const BLAST_LANE = 15, BLAST_WIND = 12;
function blastAim(a, foes){
  if (!a.tgt || a.tgt.hp <= 0) a.tgt = pickAssistTarget(a, foes);
  a.facing = a.x - cam < W / 2 ? 1 : -1;
  if (a.tgt && a.t < AIM_T - 6) a.y += clamp(a.tgt.y - a.y, -1.8, 1.8);
  if (a.t === AIM_T - 12){ FX.sfx('lock'); slowmo = Math.max(slowmo, 30); flashT = Math.max(flashT, 2); }
  if (a.t >= AIM_T){ a.state = 'act'; a.t = 0; a.hitSet = new Set(); }
}
function blastTick(a, foes){
  if (a.t === BLAST_WIND){ FX.sfx('special'); FX.sfx('ko'); FX.buzz(60); flashT = 5; shake = Math.max(shake, 8); shakeDir = a.facing;
    floaters.push({ x:a.x + a.facing * 60, y:a.y, z:96, txt:'OPTIC BLAST!', t:-20, col:'#ff3b3b' }); }
  if (a.t >= BLAST_WIND && a.t < BLAST_WIND + a.w.dur){
    shake = Math.max(shake, 2.5);
    for (const t of foes){
      if (a.hitSet.has(t) || !hittable(t) || (t.x - a.x) * a.facing < 0 || Math.abs(t.y - a.y) > BLAST_LANE) continue;
      a.hitSet.add(t); applyHit(a.caller, t, MOVES.blast, a.facing);
      if (t.hp > 0 && t.state === 'fall') t.dazeNext = stunFor(t, MOVES.blast.daze); // still seeing stars when he gets back up
      else if (t.state === 'hurt'){ t.state = 'dazed'; t.t = stunFor(t, MOVES.blast.daze); } // too tough to fall: stunned on his feet
    }
  }
  if (a.t >= BLAST_WIND + a.w.dur + 10){ a.state = 'cheer'; a.t = 0; }
}
// ---------- Evan's wand blast (Maria's special, Brandon's design): a wizard's twirl while the crosshair locks on, then a huge blast on that one foe ----------
// The beam holds him where he stands and stings him every WIZ_EVERY ticks, then the last burst throws him across the street and leaves him dazed.
const WIZ_WIND = 14, WIZ_EVERY = 9;
const magicCol = n => MAGIC[(n % 6 + 6) % 6];
function magicBurst(x, y, z, n, sp){ for (let k = 0; k < n; k++){ const an = k / n * Math.PI * 2, s = rand(sp * 0.5, sp); particles.push({ x, y, z, vx:Math.cos(an) * s, vy:0, vz:Math.sin(an) * s, life:irand(16, 34), col:magicCol(k), s: k % 3 ? 2 : 3, nog:1 }); } }
function wizardTick(a, foes){
  const k = a.t - WIZ_WIND, dur = a.w.dur;
  if (k < 0){ if (!a.tgt || a.tgt.hp <= 0) a.tgt = pickAssistTarget(a, foes); if (a.tgt) a.facing = Math.sign(a.tgt.x - a.x) || a.facing; return; }
  const t = a.tgt; if (!t){ a.state = 'cheer'; a.t = 0; return; }
  if (k === 0){ FX.sfx('special'); FX.sfx('ko'); FX.buzz(60); flashT = Math.max(flashT, 5); floaters.push({ x:a.x + a.facing * 40, y:a.y, z:92, txt:'WIZARD BLAST!', t:-20, col:a.w.col }); }
  if (k <= dur){
    a.facing = Math.sign(t.x - a.x) || a.facing; shake = Math.max(shake, 2.5); shakeDir = a.facing;
    if (t.hp > 0 && k >= 4){ const end = k === dur;
      if (end || (k - 4) % WIZ_EVERY === 0){ const inv = t.invuln; t.invuln = 0; applyHit(a.caller, t, end ? MOVES.wizend : MOVES.wizhit, a.facing); if (!end) t.invuln = inv;
        magicBurst(t.x, t.y, t.z + t.def.h * 0.55, end ? 48 : 10, end ? 5 : 2.4);
        if (end){ shake = Math.max(shake, 10); flashT = Math.max(flashT, 5); for (const n of [0, 2, 4]) particles.push({ x:t.x, y:t.y, z:t.def.h * 0.5, vx:0, vy:0, vz:0, life:24 - n * 2, col:magicCol(n), ring:1, nog:1 });
          if (t.hp > 0 && t.state === 'fall') t.dazeNext = stunFor(t, MOVES.wizend.daze); else if (t.state === 'hurt'){ t.state = 'dazed'; t.t = stunFor(t, MOVES.wizend.daze); } } } }
  }
  if (k >= dur + 22){ a.state = 'cheer'; a.t = 0; }
}
// ---------- Maria's dagger fan (Evan's special, Brandon's design): purple daggers fan out over every lane, and burst on whoever they reach ----------
const DAGGER_WIND = 10, DAGGER_EVERY = 26;
function daggersAim(a){
  a.facing = a.x - cam < W / 2 ? 1 : -1; a.y += clamp((YMIN + YMAX) / 2 - a.y, -1.2, 1.2);
  if (a.t === AIM_T - 12){ FX.sfx('lock'); slowmo = Math.max(slowmo, 30); flashT = Math.max(flashT, 2); }
  if (a.t >= AIM_T){ a.state = 'act'; a.t = 0; }
}
function daggersTick(a){
  const T = a.t - DAGGER_WIND, n = a.w.n;
  if (T >= 0 && T % DAGGER_EVERY === 0 && a.shots < a.w.volleys){
    const seen = new Set(), last = ++a.shots === a.w.volleys; FX.sfx('whiff'); FX.sfx('special'); shake = Math.max(shake, 4); shakeDir = a.facing;
    if (a.shots === 1) floaters.push({ x:a.x + a.facing * 50, y:a.y, z:92, txt:'DAGGER FAN!', t:-20, col:a.w.col });
    // they open up to cover the street from its back edge to its front within about 120 px, then fly on side by side
    for (let k = 0; k < n; k++){ const u = k / (n - 1) * 2 - 1; projectiles.push({ owner:a.caller, kind:'dagger', x:a.x + a.facing * 16, y:a.y, z:40, y1:(YMIN + YMAX) / 2 + u * (YMAX - YMIN) / 2, z1:34 - u * 10, vx:a.facing * (6.4 - Math.abs(u) * 0.5), t:0, team:a.team, seen, last, splash:a.w.splash }); }
  }
  if (a.shots >= a.w.volleys && T > DAGGER_EVERY * a.w.volleys + 6){ a.state = 'cheer'; a.t = 0; }
}
// one dagger: it bursts on the first foe it touches and catches whoever stands right beside him; nobody is hit twice by the same throw
function daggerFly(p){
  p.x += p.vx; const k = Math.min(1, p.t / 20); p.vy = (p.y1 - p.y) * 0.12; p.y += p.vy; p.z += (p.z1 - p.z) * 0.1 * k;
  if (p.t % 2 === 0) particles.push({ x:p.x - Math.sign(p.vx) * 8, y:p.y, z:p.z, vx:0, vy:0, vz:0, life:12, col: p.t % 4 ? '#b07aff' : '#ff9aff', s:2, nog:1 });
  const dir = Math.sign(p.vx), up = fighters.filter(t => t.team !== p.team && !p.seen.has(t) && hittable(t));
  const hit = up.find(t => Math.abs(t.x - p.x) < t.def.hw + 6 && Math.abs(t.y - p.y) < 8 && p.z > t.z - 2 && p.z < t.z + tallOf(t) + 4);
  if (hit){ for (const t of up) if (t === hit || (Math.abs(t.x - hit.x) < p.splash + t.def.hw && Math.abs(t.y - hit.y) < 14)){ p.seen.add(t); applyHit(p.owner, t, p.last ? MOVES.daggerend : MOVES.dagger, dir);
      for (let n = 0; n < 14; n++){ const an = n / 14 * Math.PI * 2; particles.push({ x:t.x, y:t.y, z:t.z + t.def.h * 0.55, vx:Math.cos(an) * rand(1.4, 3), vy:0, vz:Math.sin(an) * rand(1.4, 3), life:irand(14, 26), col:['#b07aff', '#ff9aff', '#ffffff'][n % 3], s:2, nog:1 }); }
      particles.push({ x:t.x, y:t.y, z:t.z + t.def.h * 0.5, vx:0, vy:0, vz:0, life:18, col:'#b07aff', ring:1, nog:1 }); }
    p.dead = 1; return; }
  if (p.t > 130 || p.x < cam - 30 || p.x > cam + W + 30) p.dead = 1;
}
// ---------- Evan's dash (Brandon's design): he disappears and reappears a little further along the way he was heading ----------
// 0 = wrapping himself up, 1 = gone, 2 = back; null when he isn't dashing
function blinkOf(f){ const b = f.def.blink; if (!b || f.state !== 'dash') return null; const n = f.def.dash[1] - f.t; return n < b.out ? 0 : n < b.out + b.gone ? 1 : 2; }
function blinkPuff(f, n){ for (let k = 0; k < n; k++) particles.push({ x:f.x + rand(-9, 9), y:f.y, z:rand(2, f.def.h), vx:rand(-1, 1), vy:0, vz:rand(0, 1.2), life:irand(14, 30), col:magicCol(k), s: k % 3 ? 2 : 3, nog:1 });
  particles.push({ x:f.x, y:f.y, z:f.def.h * 0.5, vx:0, vy:0, vz:0, life:16, col:magicCol(gt), ring:1, nog:1 }); }
// ---------- Lacey's stealth: she fades out, computer fighters lose sight of her, her first hit back lands harder ----------
const STEALTH_CD = 270, AMBUSH = 1.5;
const unseen = f => f.stealth > 0;
function goStealth(f){
  if (!f.def.stealth || f.stealthCd > 0) return;
  f.stealth = f.def.stealth; f.stealthCd = STEALTH_CD; f.ghostX = f.x; f.ghostY = f.y;
  for (let k = 0; k < 12; k++) particles.push({ x:f.x + rand(-8, 8), y:f.y, z:rand(4, f.def.h), vx:rand(-0.8, 0.8), vy:0, vz:rand(0.1, 0.8), life:irand(14, 28), col: k % 3 ? '#4a3a5a' : '#8a7aa8', s:2, nog:1 });
}
function pickAssistTarget(a, foes){ return foes.filter(hittable).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0] || foes[0] || null; }
function assistEffect(a, foes){
  const c = a.caller, k = c.def.geo || 1;
  // too late: a knocked-out caller can't be healed or powered up (healing a KO'd fighter left him lying there
  // with health, which locked the fight forever - a real "freeze" in the story mode)
  if ((a.w.kind === 'heal' || a.w.kind === 'hulk' || a.w.kind === 'guitar') && (c.hp <= 0 || c.state === 'dead')) return;
  if (a.w.kind === 'guitar'){ c.guitar = a.w.dur; c.invuln = Math.max(c.invuln, 20); shake = 5; flashT = 5; FX.sfx('special'); FX.buzz(40);
    for (let n = 0; n < 24; n++) particles.push({ x:c.x + rand(-12, 12), y:c.y, z:rand(0, c.def.h), vx:rand(-1, 1), vy:0, vz:rand(0, 1.4), life:irand(18, 34), col: n % 2 ? '#ff7a3a' : '#ffd447', s:2, nog:1 });
    floaters.push({ x:c.x, y:c.y, z:c.z + c.def.h + 10, txt:'ROCK ON!', t:-20, col:'#ff7a3a' }); return; }
  if (a.w.kind === 'heal'){ const amt = Math.round(c.maxHp * (a.w.heal || 0.35)); c.hp = Math.min(c.maxHp, c.hp + amt); shareHeal(c, a.w.heal || 0.35); FX.sfx('special');
    for (let n = 0; n < 36; n++) particles.push({ x:c.x + rand(-14, 14), y:c.y, z:rand(0, c.def.h), vx:0, vy:0, vz:rand(0.3, 1.3), life:irand(28, 54), col: n % 3 ? '#ff8ac8' : '#9affb0', s:2, nog:1, heart: n % 4 === 0 });
    particles.push({ x:c.x, y:c.y, z:c.def.h * 0.5, vx:0, vy:0, vz:0, life:26, col:'#ff8ac8', ring:1, nog:1 }); particles.push({ x:c.x, y:c.y, z:c.def.h * 0.5, vx:0, vy:0, vz:0, life:18, col:'#ffffff', ring:1, nog:1 });
    flashT = Math.max(flashT, 3); c.flash = 0; c.healGlow = 40;
    floaters.push({ x:c.x, y:c.y, z:c.z + c.def.h + 6, txt:'+' + amt + ' HP', t:0, col:'#9affb0' }); }
  else if (a.w.kind === 'hulk'){ c.hulk = 540; c.invuln = Math.max(c.invuln, 30); shake = 8; flashT = 6; FX.sfx('ko'); FX.buzz(60);
    for (let n = 0; n < 30; n++) particles.push({ x:c.x + rand(-14, 14), y:c.y, z:rand(0, c.def.h * 1.4), vx:rand(-1, 1), vy:0, vz:rand(-0.5, 1.5), life:irand(20, 40), col: n % 2 ? '#6ab04a' : '#c8ff6a', s:2, nog:1 });
    floaters.push({ x:c.x, y:c.y, z:c.z + c.def.h * 1.5, txt:'HULK BRIAN!', t:-20, col:'#9aff6a' }); }
  else { const t = a.tgt && a.tgt.hp > 0 ? a.tgt : foes.sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0];
    const dir = t ? Math.sign(t.x - a.x) || a.facing : a.facing; a.facing = dir;
    projectiles.push({ owner:c, kind:a.w.kind, x:a.x + dir * 10, y:a.y, z:30, vx:dir * (a.w.kind === 'pill' ? 3.8 : 3.2), vz:a.w.kind === 'wine' ? 1.2 : 0, t:0, team:a.team, aim:t }); FX.sfx('whiff'); }
}
// ---------- pizzas: spawn on the pizza stage, grab with punch, throw with any attack ----------
function nearItem(f){ return items.find(it => !it.held && !it.flying && it.z <= 0 && Math.abs(it.x - (f.x + f.facing * 6)) < 16 && Math.abs(it.y - f.y) < 9); }
function spawnPizza(){ items.push({ kind:STAGES[stageIdx].item || 'pizza', x:rand(60, STAGE_W - 60), y:rand(YMIN + 4, YMAX - 4), z:90, vz:0, vx:0, held:null, flying:0, t:0 }); FX.sfx('ready'); }
function dropHeld(f){ const it = f.held; if (!it) return; f.held = null; it.held = null; it.x = f.x; it.y = f.y; it.z = f.def.h; it.vz = 1.5; it.vx = -f.facing * 0.8; }
// it leaves the hands at 58 or lower: from a tall man's 0.85 it used to sail over the wives and Juniper up close
function throwItem(f){ const it = f.held; if (!it) return; f.held = null; f.tossed = it.kind; it.held = null; const k = f.def.geo || 1;
  it.flying = 1; it.owner = f; it.team = f.team; it.x = f.x + f.facing * 12 * k; it.y = f.y; it.z = f.z + Math.min(58, f.def.h * 0.85); it.vx = f.facing * 4.2; it.vz = 0.9; it.t = 0; }
function updateItems(){
  if (STAGES[stageIdx].item && mode === 'fight' && --pizzaT <= 0){ pizzaT = irand(420, 700); if (items.filter(i => !i.held).length < 2) spawnPizza(); }
  for (const it of items){
    it.t++;
    if (it.held){ const h = it.held; it.x = h.x; it.y = h.y; it.z = h.z + h.def.h + 2; if (h.hp <= 0 || !['grab','carry','toss'].includes(h.state)) dropHeld(h); continue; }
    if (it.flying){
      it.x += it.vx; it.z += it.vz; it.vz -= 0.06;
      for (const t of fighters){
        if (t.team === it.team || !hittable(t)) continue;
        if (Math.abs(t.x - it.x) < t.def.hw + 6 && Math.abs(t.y - it.y) < 10 && it.z > t.z - 2 && it.z < t.z + tallOf(t) + 6){ pizzaHit(it.owner, t, Math.sign(it.vx), it.kind); it.dead = 1; break; }
      }
      if (it.z <= 0 && !it.dead){ it.dead = 1; if (it.kind === 'pizza'){ splatter(it.x, it.y, 0, 10); FX.sfx('hit'); } else { shed(it.kind, it.x, it.y, 2, it.vx * 0.35); dust(it.x, it.y, 4); FX.sfx(THROWABLES[it.kind].sfx || 'hit'); } }
      if (it.x < -20 || it.x > STAGE_W + 20) it.dead = 1;
      continue;
    }
    if (it.z > 0 || it.vz > 0){ it.z += it.vz; it.vz -= G; it.x += it.vx; if (it.z <= 0){ it.z = 0; it.vz = it.vz < -1.5 ? -it.vz * 0.3 : 0; it.vx *= 0.5; if (!it.vz) dust(it.x, it.y, 2); } }
    it.x = clamp(it.x, 12, STAGE_W - 12);
    if (it.t > 1500) it.dead = 1;
  }
  items = items.filter(i => !i.dead);
}
// what is left of a ball, cone or chair once it has hit: tumbles off, lies there a moment and fades (looks only)
function shed(kind, x, y, z, vx){ const T = THROWABLES[kind]; if (T.off) particles.push({ x, y, z, vx, vy:0, vz:T.spin ? 3 : 1.6, life:T.spin ? 70 : 60, col:T.bits[0], junk:T.off, spin:T.spin }); }
function splatter(x, y, z, n, bits = THROWABLES.pizza.bits){ for (let k = 0; k < n; k++){ const a = rand(0, Math.PI * 2), s = rand(0.6, 2.2); particles.push({ x, y, z, vx:Math.cos(a) * s, vy:0, vz:Math.abs(Math.sin(a)) * s + 0.5, life:irand(18, 30), col: k % 3 ? bits[0] : (k % 2 ? bits[1] : bits[2]), s:2 }); } }
function pizzaHit(att, t, dirx, kind = 'pizza'){
  const T = THROWABLES[kind];
  splatter(t.x, t.y, t.z + t.def.h * 0.8, kind === 'pizza' ? 18 : 8, T.bits); flashT = 2;
  floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 14, txt:T.txt, t:-10, col:'#ffd447' });
  if (T.sfx) FX.sfx(T.sfx);
  applyHit(att, t, MOVES.pizza, dirx);
  const stuck = t.state === 'hurt';
  if (!stuck || !T.worn) shed(kind, t.x - dirx * 8, t.y, t.z + t.def.h * 0.8, -dirx * 1.4); // the ball bounces off; a cone or chair stays on till the stun ends
  if (stuck){ t.state = 'splat'; t.splat = kind; t.splatT = 0; t.t = stunFor(t, Math.max(48, t.dazeNext || 0)); t.dazeNext = 0; } // longer if it knocked her out of Julio's arms
}
// ---------- throws: Punch next to a reeling foe hurls him; he bowls over whoever he lands on ----------
function throwable(f){
  for (const t of fighters){
    if (t.team === f.team || t.hp <= 0 || t.invuln > 0 || t.z > 0 || (t.state !== 'hurt' && t.state !== 'dazed')) continue;
    if (t.hulk > 0 || t.def.boss) continue; // too big to lift
    const dx = t.x - f.x;
    if (Math.abs(dx) < f.def.hw + t.def.hw + 6 && Math.abs(t.y - f.y) < 7) return t;
  }
  return null;
}
function throwFoe(f, t){
  f.facing = Math.sign(t.x - f.x) || f.facing; f.state = 'toss'; f.tossed = null; f.t = 0; f.vx = f.vy = 0;
  const p = f.def.throwPow || 1, mv = Object.assign({}, MOVES.throw, { dmg: MOVES.throw.dmg * p, kb: MOVES.throw.kb * p, launch: MOVES.throw.launch + (p - 1) });
  t.thrownBy = f; t.thrownT = 40; t.hitSet = new Set(); applyHit(f, t, mv, f.facing);
  floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 16, txt: p > 1.2 ? 'BIG THROW!' : 'THROW!', t:-10, col:'#ffd447' });
}
// Brian's bear hug finisher: lifts the victim and throws him over his head, behind him
function suplexFoe(f, t){
  f.facing = Math.sign(t.x - f.x) || f.facing; f.state = 'toss'; f.tossed = null; f.t = 0; f.vx = f.vy = 0; f.suplex = 22;
  const p = f.def.throwPow || 1, mv = Object.assign({}, MOVES.suplex, { dmg: MOVES.suplex.dmg * p });
  t.x = f.x; t.thrownBy = f; t.thrownT = 40; t.hitSet = new Set(); applyHit(f, t, mv, -f.facing); quakeLite(f);
  floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 16, txt:'SUPLEX!', t:-10, col:'#ffd447' });
}
function quakeLite(f){ shake = Math.max(shake, 6); FX.buzz(30); dust(f.x, f.y, 8); }
// a thrown body knocks down anyone it hits on the way
function bowl(t){
  if (!(t.thrownT > 0)) return; t.thrownT--;
  for (const o of fighters){
    if (o === t || o === t.thrownBy || o.team === t.thrownBy.team || !hittable(o) || t.hitSet.has(o)) continue;
    if (Math.abs(o.x - t.x) < o.def.hw + t.def.hw && Math.abs(o.y - t.y) < 8 && t.z < o.z + o.def.h){ t.hitSet.add(o); applyHit(t.thrownBy, o, MOVES.bowl, Math.sign(t.vx) || 1); }
  }
}
// how tall a target counts as when something is swung or thrown at it: people aim down at a dog, so head-height hits still land on her
const tallOf = t => t.def.low ? Math.max(t.def.h, 62) : t.def.h;
const hittable = f => !['fall','down','dead','getup','victory','pin'].includes(f.state) && f.invuln <= 0 && !(f.ally && f.ally.done); // a friend on his way out is left alone
// Tiffany's hair whip: ATTACK with a foe right behind her and nobody in front
function foeBehind(f){ const d = o => (o.x - f.x) * f.facing, near = foesOf(f).filter(o => hittable(o) && Math.abs(o.y - f.y) < 10);
  return near.some(o => d(o) < 0 && d(o) > -30) && !near.some(o => d(o) >= 0 && d(o) < 34); }
function startMove(f, key){
  const mv = MOVES[key]; f.state = 'attack'; f.mv = mv; f.mvKey = key; f.t = 0; f.hitSet = new Set(); f.vx = 0; f.vy = 0;
  bristle(f);
  if (mv.onStart) mv.onStart(f);
  if (mv.armor) { f.invuln = Math.max(f.invuln, mv.su + 4); FX.sfx('special'); flashT = 4; spark(f.x, f.y, f.z + 20, f.def.accent === '#111111' ? '#ffd447' : f.def.accent, 10); }
  else FX.sfx('whiff');
}
// ---------- TRIAL: the dash ----------
// Goes the way the stick points (up and down too, to change lanes); a still stick dashes the way you face.
// The first few frames are untouchable so a dash can slip out of a crowd (Claude's guess, not yet Brandon's call).
const DASH_IFRAMES = 6;
function startDash(f, mx, my){
  const d = f.def.dash || [4, 10, 60];
  let dx = mx || 0, dy = my || 0; if (!dx && !dy) dx = f.facing;
  const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
  const sp = d[0] * Math.sqrt(f.def.geo || 1);
  f.state = 'dash'; f.t = d[1]; f.dashCd = d[2] + d[1]; f.mv = null;
  // double dash (Mike, Brandon's idea): he holds dashCharges dashes; each refills one cooldown after use,
  // and while one is still left he can dash again as soon as this dash ends
  if (f.def.dashCharges){ if (f.dashCh == null) f.dashCh = f.def.dashCharges; f.dashCh--; if (!(f.dashRe > 0)) f.dashRe = d[2] + d[1];
    f.dashCd = f.dashCh > 0 ? d[1] + 2 : f.dashRe; }
  if (f.def.dashShield){ f.shieldT = f.def.dashShield; } // and a shield that eats the next hit for a moment
  f.dashVx = dx * sp; f.dashVy = dy * sp * 0.62; f.vx = f.dashVx; f.vy = f.dashVy;
  if (dx) f.facing = Math.sign(dx);
  f.invuln = Math.max(f.invuln, f.def.blink ? f.def.blink.out + f.def.blink.gone : DASH_IFRAMES); f.dashGhost = 14;
  FX.sfx(f.def.blink ? 'blink' : 'jump'); dust(f.x, f.y, 4); goStealth(f);
}
// grapple (Drew and Brian's dash attack): the first standing foe he touches gets grabbed and thrown
function grabTarget(f){
  for (const t of fighters){
    if (t.team === f.team || t.hp <= 0 || t.invuln > 0 || t.z > 0 || !hittable(t)) continue;
    if (t.hulk > 0 || t.def.boss) continue; // too big to lift
    const dx = (t.x - f.x) * f.facing;
    if (dx > -4 && dx < f.def.hw + t.def.hw + 8 && Math.abs(t.y - f.y) < 8) return t;
  }
  return null;
}
// ---------- TRIAL round 2: difficulty (Claude's idea, not Brandon's). Only changes computer fighters that face a human. ----------
// dmg = how hard CPUs hit you, spd = CPU walk speed, focus = chance a CPU picks YOU when it picks a target,
// cool = ticks between CPU decisions, aggro = added chance to swing when in range, gang = CPUs allowed on you at once
const DIFFS = [
  // call = seconds of standing free (not swinging, reeling or down) a computer fighter waits, on average, before using a full meter
  { name:'EASY',   call:1, dmg:0.65, spd:0.95, focus:0.45, cool:[22, 44], aggro:-0.1, gang:2 },
  { name:'NORMAL', call:0.35, dmg:0.85, spd:1.02, focus:0.65, cool:[12, 28], aggro:0.1,  gang:2 },
  { name:'HARD',   call:0.15, dmg:1.0,  spd:1.1,  focus:0.8,  cool:[6, 18],  aggro:0.25, gang:3 },
];
let diff = 1;
const D = () => allCpu ? { call:0.35, dmg:0.82, spd:1.0, focus:0.55, cool:[13, 35], aggro:0, gang:2 } : gaunt ? GAUNT.rules : DIFFS[diff];
function moveSpeed(f){ return f.def.spd * Math.sqrt(f.def.geo || 1) * (f.isPlayer ? 1.25 : (0.95 + (f.ai.level || 0) * 0.08) * D().spd); }
function updateFighter(f){
  if (f.buf.t > 0) f.buf.t--;
  if (f.invuln > 0) f.invuln--; if (f.dashCd > 0) f.dashCd--; if (f.shieldT > 0) f.shieldT--;
  if (f.dashCh != null && f.dashCh < f.def.dashCharges && --f.dashRe <= 0){ f.dashCh++; if (f.dashCh < f.def.dashCharges) f.dashRe = f.def.dash[2] + f.def.dash[1]; } if (f.dashGhost > 0) f.dashGhost--; if (f.suplex > 0) f.suplex--; if (f.flash > 0) f.flash--; if (f.poiseT > 0) f.poiseT--; if (f.stealth > 0) f.stealth--; if (f.stealthCd > 0) f.stealthCd--; if (f.rageT > 0) f.rageT--; if (f.swept > 0) f.swept--;
  if (f.lagHp > f.hp) f.lagHp -= Math.max(0.4, (f.lagHp - f.hp) * 0.05); else f.lagHp = f.hp;
  let mx = f.mx, my = f.my;
  if (f.isPlayer){ const p = FX.pad(f); mx = p.mx; my = p.my; }
  const onGround = f.z <= 0 && f.vz <= 0;
  switch (f.state){
    case 'idle': case 'walk': {
      if (take(f, 'J')){ f.state = 'jump'; f.vz = 3.7 * Math.sqrt(f.def.geo || 1); f.vx = mx * moveSpeed(f) * 1.1; f.vy = my * moveSpeed(f) * 0.5; f.airAtk = null; f.landPose = null; FX.sfx('jump'); break; }
      if (f.buf.t > 0 && f.buf.b === 'S'){ if (f.meter >= 100 && !assists.some(a => a.caller === f)){ take(f, 'S'); f.meter = 0; if (f.ally) f.ally.used = 1; callWife(f); break; } else f.buf.t = 0; }
      if (f.buf.t > 0 && f.buf.b === 'P'){ const it = nearItem(f); if (it){ take(f, 'P'); it.held = f; f.held = it; f.state = 'grab'; f.t = 12; f.vx = f.vy = 0; FX.sfx('whiff'); break; } }
      if (f.buf.t > 0 && f.buf.b === 'P'){ const v = throwable(f); if (v){ take(f, 'P'); throwFoe(f, v); break; } }
      if (take(f, 'D') && f.dashCd <= 0){ startDash(f, mx, my); break; }
      if (take(f, 'P')){ if (mx) f.facing = Math.sign(mx); f.chainI = 0; startMove(f, f.def.backAtk && foeBehind(f) ? f.def.backAtk : chainOf(f)[0]); break; }
      const sp = moveSpeed(f);
      f.vx = mx * sp; f.vy = my * sp * 0.62;
      if (mx) f.facing = Math.sign(mx);
      if (mx || my){ f.state = 'walk'; f.anim += Math.max(Math.abs(mx), Math.abs(my)) * sp * 0.9; } else f.state = 'idle';
      break; }
    case 'attack': {
      const mv = f.mv; f.t++;
      const ph = f.t <= mv.su ? 0 : f.t <= mv.su + mv.ac ? 1 : 2;
      if (mv.lunge && ph < 2) f.vx = f.facing * mv.lunge; else if (f.z <= 0) f.vx *= 0.8;
      if (ph === 1){
        if (f.t === mv.su + 1 && mv.onActive) mv.onActive(f);
        if (mv.multi && (f.t - mv.su - 1) % mv.multi === 0) f.hitSet = new Set();
        if (mv.dmg) checkHits(f, mv, mv.last && f.t > mv.su + mv.ac - mv.multi ? mv.last : f.mvKey === 'vex' && f.t > mv.su + mv.ac - mv.multi ? { down:1, launch:2.6, kb:2.2 } : null);
      }
      if (mv.keepDash && ph < 2){ f.vx = f.dashVx * 0.85; f.vy = f.dashVy * 0.85; } else if (mv.keepDash) f.vy *= 0.7;
      if (mv.grab && ph === 1){ const v = grabTarget(f); if (v){ f.mv = null; if (mv.suplex) suplexFoe(f, v); else throwFoe(f, v); break; } }
      if (mv.burst && ph < 2) f.dashGhost = 5; // after-images while he shoots forward
      if (mv.recoil && ph === 2 && f.t > mv.su + mv.ac + 5) f.vx = -f.facing * mv.recoil; // and back out onto his toes
      // Lacey's backflip kick: she springs away from the victim and is gone
      if (mv.flipBack && ph === 2){ if (f.t === mv.su + mv.ac + 1 && f.hitSet.size) goStealth(f); if (f.t < mv.su + mv.ac + 13) f.vx = -f.facing * mv.flipBack; }
      if (f.def.flow && !mv.keepDash && ph < 2) f.vy = my * 0.8; // Madi drifts between lanes as she kicks
      // the combo: ATTACK in the follow-through steps to the next swing, but only if the last one landed (Madi's dance goes on either way)
      if (ph === 2 && !mv.ender && !mv.keepDash && f.def.chain && take(f, 'P')){
        const ch = chainOf(f);
        if ((f.hitSet.size || f.def.flow) && f.chainI < ch.length - 1){ f.chainI++; } else f.chainI = 0;
        if (mx) f.facing = Math.sign(mx); startMove(f, ch[f.chainI]); break; }
      // dash out of the follow-through: stay in and finish the combo, or get out
      if (ph === 2 && f.dashCd <= 0 && take(f, 'D')){ f.mv = null; startDash(f, mx, my); break; }
      if (f.t >= mv.su + mv.ac + mv.rc){ f.mv = null; f.state = f.z > 0 ? 'jump' : 'idle'; f.airAtk = f.z > 0 ? { done:1, t:99 } : null; }
      break; }
    case 'jump': {
      if (!f.airAtk && AIR_MOVES[f.def.id] && take(f, 'P')){ if (mx) f.facing = Math.sign(mx); f.airAtk = { t:0, mv:MOVES[AIR_MOVES[f.def.id]] }; f.hitSet = new Set(); FX.sfx('whiff'); bristle(f); }
      if (f.airAtk && f.airAtk.mv){ airTick(f, onGround); if (onGround) break; }
      else if (!f.airAtk && take(f, 'P')){ f.airAtk = { t:0, pose: f.def.chain && f.def.chain.length > 2 ? 'jkick' : 'jpunch', hits:new Set() }; f.hitSet = new Set(); FX.sfx('whiff'); }
      if (f.airAtk && !f.airAtk.mv && !f.airAtk.done){ f.airAtk.t++; if (f.airAtk.t > 3 && f.airAtk.t < 26) checkHits(f, MOVES.ja); }
      if (onGround){ f.state = 'land'; f.t = 6; f.vx = 0; f.vy = 0; dust(f.x, f.y, 3); }
      break; }
    case 'land': if (--f.t <= 0){ f.state = 'idle'; f.landPose = null; } break;
    case 'dash': {
      const was = blinkOf(f); f.t--; f.vx = f.dashVx; f.vy = f.dashVy;
      if (f.def.blink){ const now = blinkOf(f), go = now === 1 ? f.def.dash[1] / f.def.blink.gone : 0; f.vx *= go; f.vy *= go; if (now !== was) blinkPuff(f, 16); } // the whole way in the few ticks he's gone
      else if (f.def.magic && gt % 2 === 0) particles.push({ x:f.x, y:f.y, z:rand(6, f.def.h), vx:0, vy:0, vz:rand(0, 0.5), life:22, col:magicCol(gt / 2), s:2, nog:1 });
      if (gt % 2 === 0 && !f.def.blink) dust(f.x - Math.sign(f.dashVx || f.facing) * 4, f.y, 1);
      if (take(f, 'P')){ const k = f.def.dashAtk || 'dKick'; startMove(f, k); break; }
      if (f.t <= 0){ f.state = 'idle'; f.vx *= 0.3; f.vy *= 0.3; }
      break; }
    case 'duo': duoTick(f, mx, my); break;
    case 'cyclone': cycloneTick(f, mx, my); break;
    case 'super': superTick(f); break;
    case 'pin': pinTick(f); break;
    case 'ricochet': ricochetTick(f); break;
    case 'call': f.vx *= 0.7; if (--f.t <= 0){ f.state = 'idle'; spawnAssist(f); } break;
    case 'fetch': { // chasing Juniper's ball: the stick and the buttons do nothing until it is over or somebody hits him
      const b = f.ball; f.buf.t = 0; if (!b || b.dead){ f.state = 'idle'; f.ball = null; break; }
      const dx = b.x - f.x, dy = b.y - f.y, sp = 1.25; f.vx = Math.abs(dx) > 8 ? Math.sign(dx) * sp : 0; f.vy = Math.abs(dy) > 3 ? Math.sign(dy) * sp * 0.6 : 0;
      if (f.vx) f.facing = Math.sign(dx); f.anim += sp; break; }
    case 'dazed': f.vx *= 0.8; if (--f.t <= 0) f.state = 'idle'; break;
    case 'grab': f.vx *= 0.6; if (--f.t <= 0) f.state = 'carry'; break;
    case 'carry': {
      if (take(f, 'P') || take(f, 'S')){ if (mx) f.facing = Math.sign(mx); f.state = 'toss'; f.tossed = f.held ? f.held.kind : null; f.t = 0; f.vx = f.vy = 0; FX.sfx('whiff'); break; }
      if (take(f, 'J') || take(f, 'D')){ /* too heavy to jump or dash */ }
      const sp = moveSpeed(f) * 0.75; f.vx = mx * sp; f.vy = my * sp * 0.62; if (mx) f.facing = Math.sign(mx);
      if (mx || my) f.anim += Math.max(Math.abs(mx), Math.abs(my)) * sp * 0.9;
      f.carryMove = !!(mx || my); break; }
    case 'toss': f.t++; if (f.t === 6) throwItem(f); if (f.t >= 18) f.state = 'idle'; break;
    case 'splat': f.vx *= 0.85; f.splatT++; if (f.splat === 'pizza' && gt % 6 === 0) particles.push({ x:f.x + rand(-4, 4), y:f.y, z:f.z + f.def.h * 0.85, vx:rand(-0.3, 0.3), vy:0, vz:rand(0, 0.6), life:24, col: Math.random() < 0.6 ? '#c8281e' : '#ffe08a', s:1 }); if (--f.t <= 0){ f.state = 'idle'; if (THROWABLES[f.splat].worn) shed(f.splat, f.x, f.y, f.def.h * 0.7, -f.facing * 1.2); } break;
    case 'hurt': f.vx *= 0.85; if (Math.abs(f.vx) > 1.4 && gt % 3 === 0) dust(f.x - f.facing * 4, f.y, 1); if (f.stunLeft > 0) f.stunLeft--; if (--f.t <= 0){ if (f.stunLeft > 0){ f.state = 'dazed'; f.t = f.stunLeft; f.stunLeft = 0; } else f.state = 'idle'; } break;
    case 'fall':
      bowl(f);
      if (Math.abs(f.vx) > 1.4 && gt % 3 === 0 && f.z < 4) dust(f.x, f.y, 1);
      if (onGround){ f.thrownT = 0; dust(f.x, f.y, 6); shake = Math.max(shake, 3); f.vx *= 0.4;
        if (f.hp <= 0){ f.state = 'dead'; f.t = 0; } else { f.state = 'down'; f.t = f.floorT || 34; f.floorT = 0; } }
      break;
    case 'down': f.vx *= 0.8; if (--f.t <= 0){ f.state = 'getup'; f.t = 16; f.invuln = 16; } break;
    case 'getup': if (--f.t <= 0){ f.state = 'idle'; f.invuln = 36;
      if (f.dazeNext > 0){ f.state = 'dazed'; f.t = f.dazeNext; f.dazeNext = 0; f.invuln = 0; floaters.push({ x:f.x, y:f.y, z:f.def.h + 12, txt:'STUNNED!', t:-10, col:'#ff6a6a' }); } } break; // Trent's blast: up, but seeing stars
    case 'dead': f.vx *= 0.8; f.t++; if (f.hp > 0) f.hp = 0; break; // safety net: the dead stay out
  }
  // physics
  f.x += f.vx; f.y += f.vy;
  if (f.z > 0 || f.vz > 0){ f.z += f.vz; f.vz -= G; if (f.z <= 0){ f.z = 0; f.vz = 0; } }
  if (f.state === 'jump' || f.state === 'fall' || f.state === 'dash') { /* keep momentum */ } else if (f.state !== 'walk' && f.state !== 'attack') { f.vx *= 0.85; f.vy *= 0.7; }
  if (f.roam && !(f.ally && f.ally.done) && f.x >= 14 && f.x <= STAGE_W - 14) f.roam = 0; // he's on the street now
  f.x = onStreet(f); f.y = clamp(f.y, YMIN, YMAX);
}
const onStreet = f => f.roam ? clamp(f.x, -60, STAGE_W + 60) : clamp(f.x, 12, STAGE_W - 12);
// Juniper's hackles go up for a while whenever she attacks
function bristle(f){ if (f.def.rage){ if (!(f.rageT > 0)) FX.sfx('growl'); f.rageT = f.def.rage; } }
// one tick of a fighter's own jump attack (AIR_MOVES): wind-up, push, hits, then the landing pose
function airTick(f, onGround){
  const a = f.airAtk, mv = a.mv; a.t++;
  const n = a.t - mv.su - 1, on = n >= 0 && n < mv.ac; // n = ticks into the hit
  if (on){
    if (n === 0 && mv.dive){ f.vx = f.facing * mv.dive[0]; f.vz = mv.dive[1] < 0 ? Math.min(f.vz, 0) + mv.dive[1] : Math.max(f.vz, mv.dive[1]); }
    if (mv.float && f.vz < mv.float) f.vz = mv.float;
    if (mv.multi && n % mv.multi === 0) f.hitSet = new Set();
    if (mv.sparks && n % 3 === 0) spark(f.x + f.facing * 26, f.y, f.z + f.def.h * 0.55, mv.sparks === 'magic' ? magicCol(n / 3) : mv.sparks, 3);
    if (mv.sparks === 'magic') particles.push({ x:f.x - f.facing * 14, y:f.y, z:f.z + rand(6, 34), vx:0, vy:0, vz:0, life:20, col:magicCol(n), s:2, nog:1 });
    checkHits(f, mv, mv.last && n >= mv.ac - mv.multi ? mv.last : null);
  }
  if (!onGround || f.state !== 'jump') return; // still up, or a bounce off lumberjack Julio took the jump away
  const swung = n >= 0;
  f.state = 'land'; f.t = swung ? mv.land : 6; f.landPose = swung ? mv.poses[mv.poses.length - 1] : null; f.vx = f.vy = 0; f.airAtk = null;
  dust(f.x, f.y, mv.crash && on ? 14 : 3);
  if (mv.crash && on){ shake = Math.max(shake, 4); FX.sfx('heavy', 6); if (f.isPlayer) FX.buzz(30); }
}
function checkHits(att, mv, override){
  for (const t of fighters){
    if (t.team === att.team || !hittable(t) || att.hitSet.has(t)) continue;
    const k = (att.def.geo || 1) * (att.hulk > 0 ? HULK : 1);
    const a = att.x + att.facing * mv.r0 * k, b = att.x + att.facing * (mv.r1 + att.def.reachBonus + (att.guitar > 0 ? GUITAR.reach : 0)) * k;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (t.x + t.def.hw < lo || t.x - t.def.hw > hi) continue;
    if (Math.abs(t.y - att.y) > (mv.depth || 10)) continue;
    const z0 = att.z + mv.z0 * k, z1 = att.z + mv.z1 * k;
    if (t.z + tallOf(t) < z0 || t.z > z1) continue;
    att.hitSet.add(t); applyHit(att, t, override ? Object.assign({}, mv, override) : mv, att.facing);
  }
}
// While Tina sings or Lacey deals her cards, their husbands' own meters hold still: everyone nearby is stunned, so his free punches
// used to refill it before the special was even over
const helped = f => assists.some(a => a.caller === f && (a.w.kind === 'song' || a.w.kind === 'cards') && a.state !== 'leave' && a.state !== 'cheer');
const charge = (f, n) => { if (!helped(f)) f.meter = Math.min(100, f.meter + n * (f.def.charge || 1) * crowdCharge(f)); }; // Tina's fills slower
// five to eight at once: a special that floors the whole street is worth more the fuller the street is, so it fills slower
// (CROWD_CHARGE in data.js = the speed with eight in the fight, sliding from full speed at four)
const crowdCharge = f => { const c = CROWD_CHARGE[f.def.id]; return !c || rush || gaunt || fighters.length < 5 ? 1 : 1 - (1 - c) * Math.min(1, (fighters.length - 4) / 4); };
// Julio is stunned and Erica slips out of his arms: the hit then lands on her as usual, and she's dazed afterwards
function dropCarry(f){
  const a = f.duo, n = a.w.dropped; endDuo(f, a); f.invuln = 0; f.dazeNext = n; a.state = 'leave'; a.t = 0; shake = Math.max(shake, 6);
  floaters.push({ x:f.x, y:f.y, z:f.def.h * 1.6 + 14, txt:'DROPPED!', t:-20, col:'#ffd447' });
}
// how long a stun (stars, or a pizza in the face) lasts on this fighter; the short flinch from a punch is not a stun
const stunFor = (t, n) => n + (t.def.stunMore || 0);
function applyHit(att, t, mv, dirx){
  if (gaunt && gaunt.done && t.isPlayer) return; // the gauntlet is over: nothing still in the air changes the result
  if (inSuper(t) || t.state === 'pin') return; // Sean charging, or somebody on his way to the ceiling
  // a couple mid-special can't be hurt; Hulk Brian holding Andy up turns the whole hit into health for her
  if (t.state === 'duo'){ if (!t.duo || t.hp <= 0) return;
    if (t.duo.w.kind === 'carry' && mv.breaks) dropCarry(t);
    else if (t.duo.w.kind === 'carry'){ // lumberjack Julio: a punch or kick bounces its owner away; thrown things just plink off
      t.bumpT = 12; spark(t.x - dirx * 10, t.y, 44, '#ffd447', 10); FX.sfx('hit');
      if (att.state === 'attack' || att.state === 'jump' || att.state === 'toss'){ t.facing = -dirx; applyHit(t, att, MOVES.bounce, -dirx); t.duo.bounces = (t.duo.bounces || 0) + 1;
        floaters.push({ x:att.x, y:att.y, z:att.z + att.def.h + 16, txt:'BOUNCED!', t:-10, col:'#ff7a5a' }); }
      return; }
    else if (t.duo.w.kind !== 'lift') return;
    else { const amt = Math.max(1, Math.round(mv.dmg * att.def.pow)); healBy(t, amt, 100); if (t.ally) healBy(player, amt * ALLIES.share); t.bumpT = 12; hitStop = Math.max(hitStop, 3);
    spark(t.x - dirx * 8, t.y, 40, '#9aff6a', 10); FX.sfx(mv.sfx || 'hit', amt); return; } }
  // Mike's dash shield soaks one hit whole (Rachel's locked-on wine still lands: Brandon made it undodgeable)
  if (t.shieldT > 0 && !mv.sure && mv !== MOVES.wine && t.hp > 0){ t.shieldT = 0; hitStop = Math.max(hitStop, 3); spark(t.x - dirx * 4, t.y, t.z + t.def.h * 0.6, '#7ff7ff', 10);
    particles.push({ x:t.x, y:t.y, z:t.z + t.def.h * 0.5, vx:0, vy:0, vz:0, life:14, col:'#7ff7ff', ring:1, nog:1 });
    floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 6, txt:'BLOCKED!', t:0, col:'#7ff7ff' }); FX.sfx('lock'); charge(att, 4); return; }
  const fooled = t.state === 'fetch' && t.ball && t.ball.caller === att; // Juniper biting someone who is busy with her ball
  const ambush = unseen(att) && att.state === 'attack'; // only her own hits, not Trent's blast
  const scale = att.isPlayer ? 1 : att.ally ? ALLIES.dmg : D().dmg + ((att.ai.level || 0) - 1) * 0.12;
  let dmg = Math.max(1, Math.round(mv.dmg * att.def.pow * scale * (att.hulk > 0 ? 1.7 : 1) * (att.guitar > 0 ? GUITAR.pow : 1) * (t.hulk > 0 ? 0.6 : 1) * (ambush ? AMBUSH : 1) * (fooled ? t.ball.w.bonus : 1)));
  // takes = a share more damage from everything (Andy). The part lost to rounding waits for the next hit, or small punches would never feel it
  if (t.def.takes){ const n = dmg * t.def.takes + (t.owed || 0); dmg = Math.round(n); t.owed = n - dmg; }
  if (fooled) floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 16, txt:'GOTCHA!', t:-10, col:'#ff7a3a' });
  if (ambush){ att.stealth = 0; floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 16, txt:'AMBUSH!', t:-10, col:'#c89aff' }); }
  t.stealth = 0; if (t.def.rage) t.rageT = t.def.rage;
  t.hp = Math.max(t.ally ? 1 : 0, t.hp - dmg); t.flash = 6; t.facing = -dirx; t.hurtHeavy = !!mv.heavy || dmg >= 9;
  if (!mv.aura){ if (!mv.free) charge(att, mv.gain || 8); charge(t, 6); }
  // hit feel: the freeze and shake grow with the damage, and a knockout lands hardest
  const ko = t.hp <= 0;
  if (!mv.aura || ko){ hitStop = Math.max(hitStop, ko ? 16 : clamp(Math.round(3 + dmg * 0.4), 4, 11));
    shake = Math.max(shake, ko ? 7 : mv.heavy ? 3 + dmg * 0.15 : 1.5 + dmg * 0.1); shakeDir = dirx; }
  // Trent's burst straight: a crisp freeze, a hard shake, a ring where the fist lands and dust off the street
  if (mv.slam){ hitStop = Math.max(hitStop, 11); shake = Math.max(shake, 7); if (att.isPlayer || t.isPlayer) FX.buzz(50);
    particles.push({ x:t.x - dirx * 3, y:t.y, z:t.z + t.def.h * 0.7, vx:0, vy:0, vz:0, life:9, col:'#fff2b0', ring:1, nog:1 }); dust(t.x, t.y, 12); }
  spark(t.x - dirx * 3, t.y, t.z + t.def.h * 0.6, mv.heavy || ko ? '#ffd447' : '#ffffff', Math.min(20, (mv.heavy ? 8 : 5) + dmg));
  floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 4, txt:String(dmg), t:0, col: att.isPlayer ? '#ffd447' : t.isPlayer ? '#ff6a6a' : '#ffffff' });
  FX.sfx(ko ? 'kohit' : mv.sfx || 'hit', dmg); if (t.isPlayer || att.isPlayer) FX.buzz(mv.heavy ? 30 : 12);
  if (att.isPlayer){ combo = comboT > 0 ? combo + 1 : 1; comboT = 70; }
  // Hulk Brian and Iron Mike shrug off light hits and keep swinging, so only cancel their move when they actually flinch.
  // (Clearing it while they stayed in 'attack' used to freeze the whole game.)
  const shrug = (t.hulk > 0 || t.def.boss) && t.hp > 0 && !mv.heavy;
  if (!shrug){ t.mv = null; t.airAtk = null; }
  if (t.held) dropHeld(t);
  if (t.ai && t.ai.target !== att && !(t.ai.grudgeT > gt) && Math.random() < 0.7){ t.ai.target = att; t.ai.side = 0; t.ai.retarget = irand(120, 220); t.ai.grudgeT = gt + 90; } // turn on the hitter, but not every hit
  if (shrug) return; // hulk shrugs off light hits
  if (att.hulk > 0 && t.hp > 0){ mv = Object.assign({}, mv, { down:1, kb:(mv.kb || 1) * 1.6, launch:2.8 }); }
  // knockback grows a little with the hitter's power and shrinks for sturdy fighters (Julio)
  mv = Object.assign({}, mv, { kb: (mv.kb || 1) * (0.7 + 0.3 * att.def.pow) * (t.def.kbTaken || 1) });
  // poise (Julio): the first knockdown in a few seconds only staggers him; throws and knockouts still drop him
  if (t.def.poise && !mv.sure && t.hp > 0 && mv.down && !t.thrownT && t.z <= 0 && t.state !== 'jump' && !(t.poiseT > 0) && !t.hulk){
    t.poiseT = 200; mv = Object.assign({}, mv, { down:0, stun: 16 });
    floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 14, txt:'TOUGH!', t:-10, col:'#9ad0ff' }); }
  if (t.hp <= 0 || mv.down || t.state === 'jump' || t.z > 0){
    t.state = 'fall'; t.vz = (mv.launch || 2.2) + (t.hp <= 0 ? 1 : 0);
    if (mv.bowl){ t.thrownBy = att; t.thrownT = 36; t.hitSet = new Set(); floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 16, txt:'STRIKE!', t:-10, col:'#ffd447' }); } // Drew's haymaker: he becomes a bowling ball
    // sent flying sideways (from 12-18 to 12-22 this sat behind the comment above, so knockdowns only popped people straight up)
    t.vx = dirx * (mv.kb || 1.6) * (t.hp <= 0 ? 1.4 : 1); t.vy = 0;
    if (t.hp <= 0){ FX.sfx('ko'); const alive = fighters.filter(o => o.hp > 0).length; t.place = alive + 1;
      floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 14, txt:t.def.name + ' IS OUT!', t:-30, col:'#ff6a6a' });
      if (rush && !t.isPlayer){ if (!goonsLeft()) slowmo = 40; } else if (gaunt && !t.isPlayer && (gaunt.queue.length || alive > 1)) slowmo = 16; else if (alive <= 1 || t.isPlayer){ slowmo = 70; flashT = 6; } else slowmo = 30; }
  } else {
    // Brian: a punch doesn't snap him out of a stun the way it does everyone else, so the extra second can be used on him. A knockdown still ends it
    t.stunLeft = !t.def.stunMore ? 0 : t.state === 'dazed' || t.state === 'splat' ? t.t : t.state === 'hurt' ? t.stunLeft || 0 : 0;
    t.state = 'hurt'; t.t = mv.stun || 14; t.vx = dirx * (mv.kb || 1); t.vy = 0; }
}
function spawnDisc(f){ const k = f.def.geo || 1; projectiles.push({ owner:f, x:f.x + f.facing * 14 * k, y:f.y, z:f.z + 22 * k, vx:f.facing * 3.4, t:0, team:f.team }); }
function quake(f){ shake = 8; FX.buzz(40); for (let k = 0; k < 18; k++) particles.push({ x:f.x + rand(-40, 40), y:f.y + rand(-6, 6), z:0, vx:rand(-0.5, 0.5), vy:0, vz:rand(1, 3), life:30, col: k % 2 ? '#c8a06a' : '#ffd447', s:2 }); checkHits(f, MOVES.brick); }
function updateProjectiles(){
  for (const p of projectiles){
    p.t++;
    if (p.kind === 'card'){ cardFly(p); continue; }
    if (p.kind === 'dagger'){ daggerFly(p); continue; }
    // Rachel's wine: once her crosshair locks on, the bottle homes in on that target and can't be dodged (Brandon's ask)
    if (p.kind === 'wine' && p.aim && p.aim.hp > 0 && p.aim.state !== 'dead'){
      const t = p.aim, tz = t.z + t.def.h * 0.6, dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) || 1, sp = 3.4;
      if (d < 7){ shatter(p); const wasInv = t.invuln; t.invuln = 0; applyHit(p.owner, t, MOVES.wine, Math.sign(p.vx) || 1); if (t.state === 'fall') {} else t.invuln = Math.max(t.invuln, wasInv); p.dead = 1; continue; }
      p.vx = dx / d * sp; p.x += p.vx; p.y += dy / d * sp; p.z += clamp(tz + Math.min(30, d * 0.3) - p.z, -2, 2);
      if (p.t % 3 === 0) particles.push({ x:p.x - Math.sign(p.vx) * 4, y:p.y, z:p.z, vx:0, vy:0, vz:0, life:10, col:'#7ff7ff', s:1 });
      if (p.t > 300) p.dead = 1;
      continue;
    }
    p.x += p.vx;
    if (p.kind === 'wine'){ p.z += p.vz; p.vz -= 0.03; if (p.z < 4){ shatter(p); p.dead = 1; continue; } }
    // drifts toward the target's lane
    let tgt = p.aim && p.aim.hp > 0 ? p.aim : null; if (!tgt) for (const o of fighters) if (o.team !== p.team && o.hp > 0 && (!tgt || Math.abs(o.x - p.x) < Math.abs(tgt.x - p.x))) tgt = o;
    if (tgt) p.y += clamp(tgt.y - p.y, -0.35, 0.35) * (p.kind === 'pill' || p.kind === 'wine' ? 2 : 1); // a locked-on throw tracks its target
    if (p.t % 3 === 0) particles.push({ x:p.x - Math.sign(p.vx) * 4, y:p.y, z:p.z, vx:0, vy:0, vz:0, life:10, col: p.owner.def.id === 'brian' ? '#ffffff' : '#7ff7ff', s:1 });
    for (const t of fighters){
      if (t.team === p.team || !hittable(t)) continue;
      if (Math.abs(t.x - p.x) < t.def.hw + 4 && Math.abs(t.y - p.y) < 9 && p.z > t.z && p.z < t.z + tallOf(t) + 4){
        const dir = Math.sign(p.vx);
        if (p.kind === 'pill'){ applyHit(p.owner, t, MOVES.pill, dir); if (t.state === 'hurt'){ t.state = 'dazed'; t.t = stunFor(t, 130); t.dazeNext = 0; }
          particles.push({ x:t.x, y:t.y, z:t.z + t.def.h * 0.7, vx:0, vy:0, vz:0, life:20, col:'#5fd6c8', ring:1, nog:1 }); spark(t.x, t.y, t.z + t.def.h * 0.8, '#5fd6c8', 14); flashT = Math.max(flashT, 2); floaters.push({ x:t.x, y:t.y, z:t.z + t.def.h + 12, txt:'STUNNED!', t:-10, col:'#5fd6c8' }); }
        else if (p.kind === 'wine'){ shatter(p); applyHit(p.owner, t, MOVES.wine, dir); }
        else applyHit(p.owner, t, MOVES.disc, dir);
        p.dead = 1; break; }
    }
    if (p.t > 110 || p.x < -20 || p.x > STAGE_W + 20) p.dead = 1;
  }
  projectiles = projectiles.filter(p => !p.dead);
}
function shatter(p){ FX.sfx('hit'); for (let k = 0; k < 14; k++){ const a = rand(0, Math.PI * 2), s = rand(0.6, 2); particles.push({ x:p.x, y:p.y, z:Math.max(2, p.z), vx:Math.cos(a) * s, vy:0, vz:Math.abs(Math.sin(a)) * s + 0.4, life:irand(14, 26), col: k % 3 ? '#8a1028' : '#bfe8c8', s: k % 3 ? 2 : 1 }); } }
function spark(x, y, z, col, n){ for (let k = 0; k < n; k++){ const a = rand(0, Math.PI * 2), s = rand(1, 3); particles.push({ x, y, z, vx:Math.cos(a) * s, vy:0, vz:Math.sin(a) * s, life:irand(8, 16), col, s:1, nog:1 }); }
  particles.push({ x, y, z, vx:0, vy:0, vz:0, life:6, col, star:1 }); }
function dust(x, y, n){ for (let k = 0; k < n; k++) particles.push({ x:x + rand(-6, 6), y, z:1, vx:rand(-0.8, 0.8), vy:0, vz:rand(0.2, 0.8), life:irand(12, 20), col:'#b8a8a0', s:2 }); }

// ---------- CPU brain ----------
// not worth a call: a heal with nothing to heal, or nobody he can reach right now
const callWorth = f => !assists.some(a => a.caller === f) && (WIVES[f.def.id].kind !== 'heal' || f.hp < f.maxHp * 0.85) && foesOf(f).some(hittable);
function updateAI(f){
  const ai = f.ai; f.mx = 0; f.my = 0;
  if (f.ally && allyTick(f)) return;
  if (ai.queue.length && --ai.qt <= 0){ press(f, ai.queue.shift()); ai.qt = 7; }
  if (--ai.retarget <= 0 || !ai.target || ai.target.hp <= 0 || unseen(ai.target)){
    ai.retarget = irand(90, 200);
    const others = fighters.filter(o => o !== f && o.team !== f.team && o.hp > 0 && !unseen(o) && !(o.ally && o.ally.done));
    const prev = ai.target && ai.target.hp > 0 && !unseen(ai.target) ? ai.target : null;
    let prey = allCpu || f.ally ? null : humanPrey(); if (prey && unseen(prey)) prey = null;
    if (prey && Math.random() < D().focus) ai.target = prey;
    else { const near = others.sort((a, b) => Math.abs(a.x - f.x) + Math.abs(a.y - f.y) - Math.abs(b.x - f.x) - Math.abs(b.y - f.y))[0] || null;
      // keep the current target unless the new one is clearly closer
      const d = o => Math.abs(o.x - f.x) + Math.abs(o.y - f.y);
      ai.target = prev && near && near !== prev && d(near) > d(prev) - 30 ? prev : near; }
    if (ai.target !== prev) ai.side = 0;
  }
  if (f.roam){ f.mx = f.x < STAGE_W / 2 ? 1 : -1; f.facing = f.mx; return; } // still walking on
  const t = ai.target;
  if (!t){ // the only foe left has vanished: go and look where she was last seen
    const g = canAct(f) && fighters.find(o => o.team !== f.team && o.hp > 0 && unseen(o));
    if (g){ const gx = g.ghostX - f.x, gy = g.ghostY - f.y; f.mx = Math.abs(gx) > 10 ? Math.sign(gx) * 0.7 : 0; f.my = Math.abs(gy) > 5 ? Math.sign(gy) * 0.6 : 0; if (f.mx) f.facing = Math.sign(f.mx); }
    return;
  }
  if (t.hp <= 0) return;
  if (f.state === 'carry'){ // line up in the target's lane, then let it fly
    const ddx = t.x - f.x; f.facing = Math.sign(ddx) || 1;
    f.my = Math.abs(t.y - f.y) > 3 ? Math.sign(t.y - f.y) * 0.9 : 0;
    f.mx = Math.abs(ddx) < 40 ? -Math.sign(ddx) : Math.abs(ddx) > 150 ? Math.sign(ddx) : 0;
    if (Math.abs(t.y - f.y) < 6 && Math.abs(ddx) >= 30 && Math.abs(ddx) < 170 && hittable(t) && Math.random() < 0.08) press(f, 'P');
    return;
  }
  // TRIAL: dash out of a crowd. Two or more foes close by and the dash is ready -> slip out toward open space.
  if (f.dashCd <= 0 && (canAct(f) || (f.state === 'attack' && f.mv && f.t > f.mv.su + f.mv.ac)) && Math.random() < (0.05 + (ai.level || 0) * 0.02) * (f.def.dashShield ? 3 : 1)){
    const near = fighters.filter(o => o !== f && o.team !== f.team && o.hp > 0 && hittable(o) && Math.abs(o.x - f.x) < 34 && Math.abs(o.y - f.y) < 12);
    // a shielded dasher (Mike) slips out whenever someone swings at him
    if (near.length >= 2 || (near.length === 1 && (f.hp < f.maxHp * 0.3 || f.def.dashShield) && near[0].state === 'attack')){
      const cx = near.reduce((a, o) => a + o.x, 0) / near.length, cy = near.reduce((a, o) => a + o.y, 0) / near.length;
      let mx = f.x >= cx ? 1 : -1; if (f.x < 40) mx = 1; if (f.x > STAGE_W - 40) mx = -1;
      let my = f.y >= cy ? 1 : -1; if (f.y > YMAX - 8) my = -1; if (f.y < YMIN + 8) my = 1;
      f.mx = mx; f.my = my * 0.9; press(f, 'D'); ai.queue = []; ai.retreat = 20; return;
    }
  }
  if (!canAct(f)) return;
  // A full meter gets used from wherever he stands. (Until 12-22 he only called while toe to toe with his target and
  // then only one time in three, so on Normal he sat on it for 10 s on average and never used a third of them.)
  if (f.meter >= 100 && !f.ally && WIVES[f.def.id] && callWorth(f) && Math.random() < 1 / (D().call * 60 * (assists.some(a => a.caller !== f && !a.caller.isPlayer) ? 2 : 1))){ ai.queue = []; press(f, 'S'); return; }
  if (!ai.goItem && items.length && Math.random() < 0.01){ const it = items.find(i => !i.held && !i.flying && i.z <= 0 && Math.abs(i.x - f.x) < 90); if (it) ai.goItem = it; }
  if (ai.goItem){ const it = ai.goItem;
    if (it.held || it.dead || it.flying){ ai.goItem = null; }
    else { const ex = it.x - f.facing * 6 - f.x, ey = it.y - f.y; f.mx = Math.abs(ex) > 4 ? Math.sign(ex) : 0; f.my = Math.abs(ey) > 3 ? Math.sign(ey) * 0.9 : 0; if (f.mx) f.facing = f.mx;
      if (nearItem(f) === it){ press(f, 'P'); ai.goItem = null; } return; } }
  const dx = t.x - f.x, dy = t.y - f.y, adx = Math.abs(dx);
  // which side of the target to stand on: only switch once clearly past him, so a CPU standing on top of
  // its target doesn't flip back and forth every frame (Brandon saw them "shake" deciding)
  if (!ai.side || adx > 14) ai.side = Math.sign(dx) || ai.side || 1;
  const sx = ai.side;
  f.facing = sx;
  const range = (18 + Math.min(f.def.reachBonus, 2)) * (f.def.geo || 1); // long-reach fighters still step in close enough that their reach is a margin, not a standoff
  let wx, wy = t.y;
  if (ai.engaged) wx = t.x - sx * range;
  else { wx = t.x - sx * (62 + ai.slot * 10); wy = clamp(t.y + (ai.slot % 2 ? -16 : 16), YMIN, YMAX); }
  if (ai.retreat > 0){ ai.retreat--; if (!ai.backX) ai.backX = f.x - sx * 30; wx = ai.backX; } else ai.backX = 0;
  const tDown = !hittable(t);
  if (tDown){ wx = t.x - sx * 40; }
  const ex = wx - f.x, ey = wy - f.y;
  // walk with a little slack: start when >4 px off, stop within 2 px (no stutter-stepping around the spot)
  ai.walkX = Math.abs(ex) > (ai.walkX ? 2 : 4) ? Math.sign(ex) : 0; ai.walkY = Math.abs(ey) > (ai.walkY ? 1.5 : 4) ? Math.sign(ey) : 0;
  f.mx = ai.walkX; f.my = ai.walkY * 0.9;
  if (f.mx && Math.sign(f.mx) !== sx){ /* walking backward still faces player */ }
  if (--ai.cool > 0) return;
  const lvl = ai.level || 0, aggro = 0.5 + lvl * 0.15 + D().aggro;
  ai.cool = Math.max(4, irand(D().cool[0], D().cool[1]) - lvl * 5);
  if (tDown) return;
  if (ai.engaged && Math.abs(dy) < 7 && adx < range + 10){
    if (Math.random() > aggro){ if (Math.random() < 0.4) ai.retreat = 16; return; }
    press(f, 'P'); const cl = chainOf(f).length, n = Math.random() < 0.4 + lvl * 0.2 ? cl - 1 : irand(0, cl - 2); for (let k = 0; k < n; k++) ai.queue.push('P'); ai.qt = 9;
  } else if (ai.engaged && Math.abs(dy) < 8 && adx > 56 && adx < 120 && f.dashCd <= 0 && Math.random() < 0.12 + lvl * 0.04){ f.mx = sx; f.my = 0; press(f, 'D'); ai.queue.push('P'); ai.qt = 6; } // dash in with a dash attack
  else if (ai.engaged && Math.abs(dy) < 8 && adx > 36 && adx < 64 && Math.random() < 0.12 + lvl * 0.05){ press(f, 'J'); f.mx = sx; ai.queue.push('P'); ai.qt = 12; }
}
// keep CPUs from walking through each other / the player
function separate(){
  for (let i = 0; i < fighters.length; i++) for (let j = i + 1; j < fighters.length; j++){
    const a = fighters[i], b = fighters[j];
    if (a.hp <= 0 || b.hp <= 0 || a.z > 0 || b.z > 0 || inSuper(a) || inSuper(b) || blinkOf(a) === 1 || blinkOf(b) === 1 || a.roam || b.roam) continue; // roam: walking on or off, passing through
    const dx = b.x - a.x, dy = b.y - a.y, min = (a.def.hw + b.def.hw) * 0.8;
    if (Math.abs(dx) < min && Math.abs(dy) < 6){ const push = (min - Math.abs(dx)) / 2 * 0.5 * (Math.sign(dx) || 1); a.x -= push; b.x += push; }
  }
}
function assignEngagement(){
  // at most two computer fighters press the player at once; the rest circle or fight each other
  // (couch mode: the same rule for each human)
  const hs = seats ? fighters.filter(f => f.isPlayer) : allCpu ? [] : [player]; // computer-only: nobody gets the player's protection
  for (const h of hs){
    const onPlayer = fighters.filter(f => !f.isPlayer && f.hp > 0 && f.ai.target === h).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
    onPlayer.forEach((f, k) => { f.ai.engaged = k < D().gang; f.ai.slot = k; });
  }
  fighters.forEach(f => { if (!f.isPlayer && (f.ally || !hs.includes(f.ai.target))) f.ai.engaged = true; });
}

// ============================================================
//  ONE TICK (1/60 s) OF THE WHOLE FIGHT
// ============================================================
function step(){
  gt++; modeT++;
  if (paused) return;
  if (mode === 'intro'){ fighters.forEach(f => { f.mx = f.my = 0; }); if (modeT === 100) FX.sfx('ready'); if (modeT >= 130){ mode = 'fight'; modeT = 0; } updateParticles(); return; }
  if (mode !== 'fight' && mode !== 'over' && mode !== 'champ') { return; }
  if (gaunt && (mode === 'over' || mode === 'champ') && modeT > 130) return FX.gauntDone();
  if (gaunt && mode === 'fight' && !gaunt.done) gaunt.t++; // the clock is real time: impact freezes and slow motion count too
  // more than four at once (couch mode): the impact freezes and special slow motion of one pair stop everyone, so with
  // eight standing they pass twice as fast; back to normal as the crowd thins to four
  const crowd = fighters.length > 4 && !gaunt ? Math.max(1, fighters.filter(f => f.hp > 0).length / 4) : 1;
  if (hitStop > 0){ hitStop = Math.max(0, hitStop - crowd); return; }
  if (slowmo > 0){ slowmo = Math.max(0, slowmo - Math.round(crowd)); if (slowmo % 3) { updateParticles(); return; } }
  if (comboT > 0) comboT--;
  if (mode === 'fight') assignEngagement();
  for (const f of fighters){ if (!f.isPlayer && mode === 'fight') updateAI(f); else if (!f.isPlayer) { f.mx = f.my = 0; } updateFighter(f); }
  separate(); for (const f of fighters) f.x = onStreet(f); // TRIAL: dashes made separate() able to shove someone off the map
  updateProjectiles(); updateItems(); updateAssists(); updateParticles();
  for (const f of fighters) if (f.guitar > 0 && (--f.guitar === 0 || f.hp <= 0)){ f.guitar = 0; if (f.hp > 0) floaters.push({ x:f.x, y:f.y, z:f.z + f.def.h + 8, txt:'GUITAR BROKE', t:0, col:'#c8c8c8' }); }
  for (const f of fighters) if (f.hulk > 0 && --f.hulk === 0){ floaters.push({ x:f.x, y:f.y, z:f.z + f.def.h + 8, txt:'BACK TO NORMAL', t:0, col:'#c8c8c8' }); }
  if (shake > 0) shake *= 0.85; if (shake < 0.3) shake = 0;
  // camera
  const foes = fighters.filter(f => foeOf(f) && f.hp > 0);
  let focus = player.x;
  if (foes.length){ const n = foes.reduce((a, b) => Math.abs(a.x - player.x) < Math.abs(b.x - player.x) ? a : b); focus = (player.x * 2 + n.x) / 3; }
  cam += (clamp(focus - W / 2, 0, STAGE_W - W) - cam) * 0.08;
  // win / lose: last one standing takes it all
  if (mode === 'fight' && (allCpu || seats)){
    const alive = fighters.filter(f => f.hp > 0);
    if (alive.length <= 1 && ++endT > 70){ winner = alive[0] || null; mode = 'champ'; modeT = 0; }
  } else if (mode === 'fight' && gaunt) gauntTick(foes);
  else if (mode === 'fight'){
    if (player.hp <= 0){ if (++endT > 110){ mode = 'over'; modeT = 0; } }
    else if (rush && street.queue.length){} // more of them are on the way
    else if (!foes.length && rush && wave < WAVES.length){ if (++endT > 60){ endT = 0; spawnWave(); } }
    else if (!foes.length){ if (player.state === 'carry'){ dropHeld(player); player.state = 'idle'; } if (++endT > 70 && canAct(player)){ player.state = 'victory'; player.vx = player.vy = 0; mode = 'champ'; modeT = 0; for (const f of fighters) if (f.ally && canAct(f)) f.state = 'victory'; // they cheer along
      FX.champion(called && called.length < 3 ? null : (rush ? 'cb_rush_' : 'cb_champ_') + FIGHTERS[pick].id); // a crown takes three, called or drawn
      FX.song(MENU_SONG); } }
    if (rush && mode === 'fight' && player.hp > 0) streetTick(foes);
    if (rush) fighters = fighters.filter(f => f.isPlayer || f.state !== 'dead' || f.t < 110);
  }
}
function updateParticles(){
  for (const p of particles){ p.x += p.vx; p.y += p.vy; p.z += p.vz; if (p.snow){ p.x += Math.sin((gt + p.life) / 20) * 0.2; if (p.z <= 0){ p.z = 0; p.vz = 0; p.vx = 0; p.life = Math.min(p.life, 40); } } else if (!p.nog) p.vz -= 0.12; else { p.vx *= 0.85; p.vz *= 0.85; } if (p.z < 0){ p.z = 0; p.vz = 0; } p.life--; }
  particles = particles.filter(p => p.life > 0);
  for (const fl of floaters) fl.t++;
  for (const f of fighters){ if (f.healGlow > 0) f.healGlow--; if (f.blast > 0) f.blast--; } floaters = floaters.filter(f => f.t < 40);
  // falling snow on the lakefront
  if (STAGES[stageIdx].snow && mode !== 'title' && mode !== 'select' && Math.random() < 0.5) particles.push({ x:cam + rand(-20, W + 20), y:rand(YMIN, YMAX), z:rand(120, 190), vx:rand(-0.3, 0.1), vy:0, vz:-rand(0.25, 0.5), life:400, col: Math.random() < 0.7 ? '#ffffff' : '#cfe6ff', s:1, nog:1, snow:1 });
  // party confetti
  if (STAGES[stageIdx].confetti && mode !== 'title' && mode !== 'select' && Math.random() < 0.3) particles.push({ x:cam + rand(-20, W + 20), y:rand(YMIN, YMAX), z:rand(120, 190), vx:rand(-0.2, 0.2), vy:0, vz:-rand(0.3, 0.6), life:400, col:['#ffd447','#ff5a7a','#5fd6ff','#7fe08a','#e8e8f4'][Math.floor(Math.random() * 5)], s:1, nog:1, snow:1 });
}

// Fighter size comes from the art's standing frame (art/frames.js), so hit boxes match the sprites.
function applyArtGeometry(){
  for (const id of Object.keys(ARTDATA)){
    const d = FIGHTERS.concat(GOONS).find(f => f.id === id), st = ARTDATA[id].stance;
    if (d && st){ d.geo = st[3] / d.h; d.h = st[3]; d.hw = Math.round(st[2] * (d.low ? 0.22 : 0.3)); }
  }
}
// fighters still waiting for their art (Mike, Ish) are drawn by code at twice size, so they stand as tall as the friends
for (const d of FIGHTERS) if (d.standin && !ARTDATA[d.id] && !d.geo){ d.geo = 2; d.h *= 2; d.hw *= 2; }
applyArtGeometry();
