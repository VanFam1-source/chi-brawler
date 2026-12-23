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
  const ctx = vm.createContext({ console, CB_WIVES: 1 }); // the wives fight here too, so their specials get checked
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
    const p = S('player'), foes = S('fighters').filter(f => !f.isPlayer && f.hp > 0);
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
      if (f.x < 0 || f.x > S('STAGE_W') || f.y < S('YMIN') || f.y > S('YMAX')) throw new Error(`${f.def.id} left the stage at ${f.x},${f.y}`);
      if (f.meter < 0 || f.meter > 100) throw new Error(`${f.def.id} meter ${f.meter}`);
      hash = (hash * 31 + Math.round(f.x * 100) + Math.round(f.y * 100) * 7 + f.hp * 13) >>> 0;
    }
  }
  return { mode: S('mode'), ticks, hash, sounds, place: S('player.place'), wave: S('wave'), specials: sounds.special || 0 };
}

let fails = 0;
const ok = (c, msg) => { if (!c){ fails++; console.log('  FAIL', msg); } };
const names = [...vm.runInContext('FIGHTERS.map(f => f.id)', boot(1))];
for (let pick = 0; pick < names.length; pick++) for (const [rush, stage] of [[false, 0], [false, 2], [true, 5]]){
  const seed = 100 + pick * 10 + stage;
  let a, b;
  try { a = playFight(seed, pick, rush, stage); b = playFight(seed, pick, rush, stage); }
  catch (e){ fails++; console.log(`  FAIL ${names[pick]} ${rush ? 'goon rush' : 'brawl'} stage ${stage} crashed: ${e.message}\n    ${String(e.stack).split('\n')[1].trim()}`); continue; }
  console.log(`${names[pick].padEnd(8)} ${rush ? 'goon rush' : 'brawl    '} stage ${stage}: ${a.mode.padEnd(5)} after ${(a.ticks / 60).toFixed(0)}s` +
    `${rush ? ', reached wave ' + a.wave : ''}, ${a.specials} special moves/calls`);
  ok(a.mode === 'over' || a.mode === 'champ', 'fight never ended');
  ok(a.hash === b.hash && a.ticks === b.ticks, 'same seed gave a different fight (not repeatable)');
  if (stage === 0 && !rush) ok((a.sounds.ready || 0) > 1, 'no pizzas or ready sounds on the pizza stage');
}
console.log(fails ? `\n${fails} problem(s)` : '\nall headless checks passed');
process.exit(fails ? 1 : 0);
