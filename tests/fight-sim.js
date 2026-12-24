// Fight simulator: plays many computer-only four-way brawls (all four friends are CPUs at the
// same skill, nobody is singled out) with no browser, and reports how often each friend wins.
// Target from Brandon's plan: every friend wins roughly 20-30% of the time.
//   node tests/fight-sim.js [fights=1000] [stage=all|0..8] [--json] [--four] [--nowives] [--size 2..8] [--seed 1000]
// The whole roster is the default; --four runs the old four friends only. --size sets how many fight at once.
// With more on the roster than fit in a fight, everyone sits some out, so the table also shows
// wins per fight ENTERED; fair share there is 1 / size (25% in a four-way fight, 16.7% in a six-way fight).
// Places fighters the way the real computer-only fights do (betting mode; couch mode uses the same corners):
// startSim deals each friend a random one of four equal corners (EVEN_SPAWNS) with the whole arena on screen.
// (Before 2026-12-18 this rotated the old spawn spots in a fixed order, which hid how much the lone left
// spot helped: 35-38% wins for whoever started there.) Every fight is repeatable from its seed.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
// CB_JS=classic/js runs the old punch + kick build instead of the main game
const JS = process.env.CB_JS || 'js';
const FILES = ['art/frames.js', JS + '/core.js', JS + '/data.js', JS + '/sim.js'];
const SRC = FILES.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
function mulberry(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const scripts = SRC.map(([f, code]) => new vm.Script(code, { filename: f }));

function oneFight(seed, rot, stage){
  const ctx = vm.createContext({ console, CB_ROSTER4: !SIX, CB_NOWIVES: !WIVES_IN }); ctx.window = ctx;
  ctx.Math = Object.create(Math); ctx.Math.random = mulberry(seed);
  vm.runInContext('Math = globalThis.Math;', ctx);
  for (const s of scripts) s.runInContext(ctx);
  const S = c => vm.runInContext(c, ctx);
  // rotate the roster so each friend is the 'pick' equally often (corners are dealt at random in startSim)
  S(`FIGHT_N = ${SIZE}; W = STAGE_W;`);
  S(`(() => { const r = ${rot}; const a = FIGHTERS.slice(); for (let i = 0; i < r; i++) a.push(a.shift()); FIGHTERS.length = 0; a.forEach(x => FIGHTERS.push(x)); pick = 0; })()`);
  const dealt = {}, taken = {};
  S('FX').sfx = () => {};
  S(`(() => { const ah = applyHit; applyHit = function(att, t, mv, d){ const before = t.hp; ah(att, t, mv, d); globalThis.__dmg(att.def.id, t.def.id, before - t.hp); }; })()`);
  ctx.__dmg = (a, t, n) => { dealt[a] = (dealt[a] || 0) + n; taken[t] = (taken[t] || 0) + n; };
  if (SET) S(SET);
  S(`startSim(${stage})`);
  const spot = {}; S('fighters').forEach(f => { spot[f.def.id] = S(`evenSpawns(${SIZE})`).findIndex(p => p[0] === f.x && p[1] === f.y); });
  let still = 0, slow = 0; const outs = []; // ticks the whole fight stood frozen on a hit or ran in special slow motion; when each fighter went out
  let ticks = 0; const LIMIT = 60 * 180;
  while (ticks < LIMIT && S('mode') !== 'champ'){ if (S('hitStop') > 0) still++; else if (S('slowmo') > 0) slow++; S('step()'); ticks++;
    const n = S('fighters.filter(f => f.hp <= 0).length'); while (outs.length < n) outs.push(ticks); }
  const w = S('winner'), fl = S('fighters');
  const entered = fl.map(f => f.def.id);
  return { spot, still, slow, outs, entered, winner: ticks >= LIMIT ? null : w ? w.def.id : null, ticks, dealt, taken,
    order: fl.filter(f => f.place).sort((a, b) => b.place - a.place).map(f => f.def.id), hpLeft: w ? w.hp / w.maxHp : 0 };
}

const args = process.argv.slice(2);
const SIX = !args.includes('--four');
const WIVES_IN = !args.includes('--nowives'); // --nowives leaves the six wives out
const SIZE = args.includes('--size') ? +args[args.indexOf('--size') + 1] : 4;
// --set "JS" runs a tuning tweak before every fight, e.g. --set "FIGHTERS.find(f => f.id === 'julio').hp = 120"
const SET = args.includes('--set') ? args[args.indexOf('--set') + 1] : '';
const SEED = args.includes('--seed') ? +args[args.indexOf('--seed') + 1] : 1000; // another seed = another batch of fights, so several can run side by side
const N = +(args.find(a => /^\d+$/.test(a)) || 1000);
const stArg = args.find(a => a.startsWith('stage='));
const stages = stArg && stArg !== 'stage=all' ? [+stArg.split('=')[1]] : [0, 1, 2, 4];
const ids = vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'art/frames.js'), 'utf8') + SRC[1][1] + SRC[2][1] + ';FIGHTERS.map(f => f.id)', { window:{}, CB_ROSTER4:!SIX, CB_NOWIVES:!WIVES_IN });
const R = { entered: {}, wins: {}, firstOut: {}, dealt: {}, taken: {}, hpLeft: {}, draws: 0, secs: 0, spots: Array(SIZE).fill(0), still: 0, slow: 0, ticks: 0, firstOutAt: 0, halfOutAt: 0, longest: 0 };
ids.forEach(i => { R.entered[i] = 0; R.wins[i] = 0; R.firstOut[i] = 0; R.dealt[i] = 0; R.taken[i] = 0; R.hpLeft[i] = 0; });
const t0 = Date.now();
for (let n = 0; n < N; n++){
  const r = oneFight(SEED + n, n % ids.length, stages[Math.floor(n / ids.length) % stages.length]);
  R.secs += r.ticks / 60; R.ticks += r.ticks; R.still += r.still; R.slow += r.slow; R.longest = Math.max(R.longest, r.ticks / 60);
  R.firstOutAt += (r.outs[0] || r.ticks) / 60; R.halfOutAt += (r.outs[Math.floor(SIZE / 2) - 1] || r.ticks) / 60;
  if (r.winner && r.spot[r.winner] >= 0) R.spots[r.spot[r.winner]]++;
  for (const i of r.entered) R.entered[i]++;
  if (r.winner){ R.wins[r.winner]++; R.hpLeft[r.winner] += r.hpLeft; } else R.draws++;
  if (r.order[0]) R.firstOut[r.order[0]]++;
  for (const i of ids){ R.dealt[i] += r.dealt[i] || 0; R.taken[i] += r.taken[i] || 0; }
}
const pct = v => (100 * v / N).toFixed(1).padStart(5) + '%';
const per = (v, i) => (R.entered[i] ? (100 * v / R.entered[i]).toFixed(1) : '-').padStart(5) + '%';
if (args.includes('--json')){ console.log(JSON.stringify(R)); process.exit(0); }
const fair = 1 / SIZE, lo = fair * 0.8, hi = fair * 1.2;
console.log(`${N} computer-only ${SIZE}-way fights from a roster of ${ids.length}, stages ${stages.join(',')}, ${((Date.now() - t0) / 1000).toFixed(0)}s to run`);
console.log('friend    fights  wins/fight-in  wins/all  out first  dmg dealt  dmg taken (per fight in)  hp left when winning');
for (const i of ids) console.log(`${i.padEnd(8)} ${String(R.entered[i]).padStart(6)}  ${per(R.wins[i], i)}         ${pct(R.wins[i])}   ${per(R.firstOut[i], i)}    ${(R.dealt[i] / (R.entered[i] || 1)).toFixed(0).padStart(5)}      ${(R.taken[i] / (R.entered[i] || 1)).toFixed(0).padStart(5)}               ${R.wins[i] ? (100 * R.hpLeft[i] / R.wins[i]).toFixed(0) + '%' : '-'}`);
console.log(`no winner (3 min limit): ${pct(R.draws)}   average fight ${(R.secs / N).toFixed(0)}s`);
console.log(`first one out at ${(R.firstOutAt / N).toFixed(0)}s, half out at ${(R.halfOutAt / N).toFixed(0)}s, longest fight ${R.longest.toFixed(0)}s; frozen on hits ${(100 * R.still / R.ticks).toFixed(0)}% of the time, special slow motion ${(100 * R.slow / R.ticks).toFixed(0)}%`);
console.log('wins by starting spot: ' + R.spots.map(v => (100 * v / N).toFixed(1) + '%').join(' '));
const off = ids.filter(i => R.wins[i] / R.entered[i] < lo || R.wins[i] / R.entered[i] > hi);
const band = `${(100 * lo).toFixed(1)}-${(100 * hi).toFixed(1)}% target (fair share ${(100 * fair).toFixed(1)}% +/- a fifth)`;
console.log(off.length ? `outside the ${band}: ${off.join(', ')}` : `every friend inside the ${band}`);
