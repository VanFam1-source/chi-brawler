// Fight simulator: plays many computer-only four-way brawls (all four friends are CPUs at the
// same skill, nobody is singled out) with no browser, and reports how often each friend wins.
// Target from Brandon's plan: every friend wins roughly 20-30% of the time.
//   node tests/fight-sim.js [fights=1000] [stage=all|0..8] [--json]
// Rotates who spawns where so no friend gets a lucky corner. Every fight is repeatable from its seed.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
// CB_JS=trial/js runs the trial build (one-button combos + dash) instead of the main game
const JS = process.env.CB_JS || 'js';
const FILES = ['art/frames.js', JS + '/core.js', JS + '/data.js', JS + '/sim.js'];
const SRC = FILES.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
function mulberry(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const scripts = SRC.map(([f, code]) => new vm.Script(code, { filename: f }));

function oneFight(seed, rot, stage){
  const ctx = vm.createContext({ console }); ctx.window = ctx;
  ctx.Math = Object.create(Math); ctx.Math.random = mulberry(seed);
  vm.runInContext('Math = globalThis.Math;', ctx);
  for (const s of scripts) s.runInContext(ctx);
  const S = c => vm.runInContext(c, ctx);
  // rotate the roster so each friend takes each spawn point equally often
  S(`(() => { const r = ${rot}; const a = FIGHTERS.slice(); for (let i = 0; i < r; i++) a.push(a.shift()); FIGHTERS.length = 0; a.forEach(x => FIGHTERS.push(x)); pick = 0; })()`);
  const dealt = {}, taken = {};
  S('FX').sfx = () => {};
  S(`(() => { const ah = applyHit; applyHit = function(att, t, mv, d){ const before = t.hp; ah(att, t, mv, d); globalThis.__dmg(att.def.id, t.def.id, before - t.hp); }; })()`);
  ctx.__dmg = (a, t, n) => { dealt[a] = (dealt[a] || 0) + n; taken[t] = (taken[t] || 0) + n; };
  if (SET) S(SET);
  S(`startSim(${stage})`);
  let ticks = 0; const LIMIT = 60 * 180;
  while (ticks < LIMIT && S('mode') !== 'champ'){ S('step()'); ticks++; }
  const w = S('winner'), fl = S('fighters');
  return { winner: ticks >= LIMIT ? null : w ? w.def.id : null, ticks, dealt, taken,
    order: fl.filter(f => f.place).sort((a, b) => b.place - a.place).map(f => f.def.id), hpLeft: w ? w.hp / w.maxHp : 0 };
}

const args = process.argv.slice(2);
// --set "JS" runs a tuning tweak before every fight, e.g. --set "FIGHTERS.find(f => f.id === 'julio').hp = 120"
const SET = args.includes('--set') ? args[args.indexOf('--set') + 1] : '';
const N = +(args.find(a => /^\d+$/.test(a)) || 1000);
const stArg = args.find(a => a.startsWith('stage='));
const stages = stArg && stArg !== 'stage=all' ? [+stArg.split('=')[1]] : [0, 1, 2, 4];
const ids = ['brandon', 'julio', 'drew', 'brian'];
const R = { wins: {}, firstOut: {}, dealt: {}, taken: {}, hpLeft: {}, draws: 0, secs: 0 };
ids.forEach(i => { R.wins[i] = 0; R.firstOut[i] = 0; R.dealt[i] = 0; R.taken[i] = 0; R.hpLeft[i] = 0; });
const t0 = Date.now();
for (let n = 0; n < N; n++){
  const r = oneFight(1000 + n, n % 4, stages[Math.floor(n / 4) % stages.length]);
  R.secs += r.ticks / 60;
  if (r.winner){ R.wins[r.winner]++; R.hpLeft[r.winner] += r.hpLeft; } else R.draws++;
  if (r.order[0]) R.firstOut[r.order[0]]++;
  for (const i of ids){ R.dealt[i] += r.dealt[i] || 0; R.taken[i] += r.taken[i] || 0; }
}
const pct = v => (100 * v / N).toFixed(1).padStart(5) + '%';
if (args.includes('--json')){ console.log(JSON.stringify(R)); process.exit(0); }
console.log(`${N} computer-only four-way fights, stages ${stages.join(',')}, ${((Date.now() - t0) / 1000).toFixed(0)}s to run`);
console.log('friend    wins    out first  dmg dealt/fight  dmg taken/fight  hp left when winning');
for (const i of ids) console.log(`${i.padEnd(8)} ${pct(R.wins[i])}   ${pct(R.firstOut[i])}     ${(R.dealt[i] / N).toFixed(0).padStart(5)}          ${(R.taken[i] / N).toFixed(0).padStart(5)}           ${R.wins[i] ? (100 * R.hpLeft[i] / R.wins[i]).toFixed(0) + '%' : '-'}`);
console.log(`no winner (3 min limit): ${pct(R.draws)}   average fight ${(R.secs / N).toFixed(0)}s`);
const off = ids.filter(i => R.wins[i] / N < 0.2 || R.wins[i] / N > 0.3);
console.log(off.length ? `outside the 20-30% target: ${off.join(', ')}` : 'every friend inside the 20-30% target');
