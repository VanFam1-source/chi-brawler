// Stand-in for a human: a scripted "decent player" fights the three computer friends (1 vs 3 brawl),
// so we can measure what the CPU-only simulator can't: how often the CPUs actually come at YOU,
// how long fights last, and how often a competent player wins at each difficulty.
// The bot walks to the nearest foe, lines up in his lane, runs full combos, dashes out when two
// or more foes crowd him, and calls his wife when the meter is full. It reacts every 6 ticks (0.1 s).
// It is a stand-in, not a real person: treat its win rate as a relative gauge between difficulties.
//   node tests/vs-bot.js [fights per fighter per difficulty=60]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const JS = process.env.CB_JS || 'js';
const FILES = ['art/frames.js', JS + '/core.js', JS + '/data.js', JS + '/sim.js'];
const scripts = FILES.map(f => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }));
function mulberry(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function fight(seed, pick, diff, stage){
  const ctx = vm.createContext({ console, CB_ROSTER4: !SIX, CB_WIVES: WIVES_ON }); ctx.window = ctx;
  ctx.Math = Object.create(Math); ctx.Math.random = mulberry(seed); vm.runInContext('Math = globalThis.Math;', ctx);
  for (const s of scripts) s.runInContext(ctx);
  const S = c => vm.runInContext(c, ctx);
  const bot = mulberry(seed * 13 + 5);
  let stick = { mx:0, my:0 }; S('FX').pad = () => stick; S('FX').sfx = () => {};
  const m = { cpuHits:0, dmgTaken:0, dmgDealt:0 };
  ctx.__hit = (attP, tP, n) => { if (tP){ m.cpuHits++; m.dmgTaken += n; } if (attP) m.dmgDealt += n; };
  S(`(() => { const ah = applyHit; applyHit = function(att, t, mv, d){ const b = t.hp; ah(att, t, mv, d); globalThis.__hit(att.isPlayer, t.isPlayer, b - t.hp); }; })()`);
  if (S('typeof diff') !== 'undefined') S(`diff = ${diff}`);
  S(`pick = ${pick}; startRun(${stage}, false);`);
  const press = S('press');
  let ticks = 0;
  while (ticks < 60 * 300){
    const mode = S('mode'); if (mode === 'over' || mode === 'champ') break;
    const p = S('player');
    if (mode === 'fight' && ticks % 6 === 0){
      const foes = S('fighters').filter(f => !f.isPlayer && f.hp > 0);
      const near = foes.filter(f => Math.abs(f.x - p.x) < 34 && Math.abs(f.y - p.y) < 12 && !['fall','down','getup'].includes(f.state));
      const t = foes.filter(f => !['fall','down','dead'].includes(f.state)).sort((a, b) => Math.abs(a.x - p.x) + 2 * Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - 2 * Math.abs(b.y - p.y))[0] || foes[0];
      if (t){
        const dx = t.x - p.x, dy = t.y - p.y, reach = 18 + (p.def.reachBonus || 0);
        if (near.length >= 2 && (p.dashCd || 0) <= 0 && bot() < 0.6){
          const cx = near.reduce((a, o) => a + o.x, 0) / near.length;
          stick = { mx: p.x >= cx ? 1 : -1, my: p.y > 150 ? -1 : 1 }; if (p.x < 40) stick.mx = 1; if (p.x > 440) stick.mx = -1;
          press(p, S('MOVES.dKick') ? 'D' : 'K');
        } else {
          stick = { mx: Math.abs(dx) > reach ? Math.sign(dx) : 0, my: Math.abs(dy) > 3 ? Math.sign(dy) * 0.85 : 0 };
          if (!stick.mx && Math.sign(dx) !== p.facing) stick.mx = Math.sign(dx) * 0.3;
          if (p.meter >= 100 && bot() < 0.5) press(p, 'S');
          else if (Math.abs(dx) < reach + 8 && Math.abs(dy) < 7 && bot() < 0.85) press(p, 'P');
        }
      }
    }
    S('step()'); ticks++;
  }
  return { win: S('mode') === 'champ', secs: ticks / 60, ...m };
}

const N = +(process.argv[2] || 60);
// --four: the old four-friend roster; --only NAME: just that fighter
const SIX = !process.argv.includes('--four'), WIVES_ON = process.argv.includes('--wives'), ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const names = [...(() => { const ctx = vm.createContext({ console, CB_ROSTER4: !SIX, CB_WIVES: WIVES_ON }); ctx.window = ctx; for (const s of scripts) s.runInContext(ctx); return vm.runInContext('FIGHTERS.map(f => f.id)', ctx).slice(); })()];
const hasDiff = (() => { try { const ctx = vm.createContext({ console }); ctx.window = ctx; for (const s of scripts) s.runInContext(ctx); return vm.runInContext('typeof DIFFS', ctx) !== 'undefined'; } catch (e){ return false; } })();
for (const diff of hasDiff ? [0, 1, 2] : [-1]){
  const row = []; let all = { w:0, s:0, h:0, dt:0, n:0 };
  for (let pick = 0; pick < names.length; pick++){
    if (ONLY && names[pick] !== ONLY) continue;
    let w = 0, s = 0, h = 0, dt = 0;
    for (let n = 0; n < N; n++){ const r = fight(5000 + n * 7 + pick, pick, diff, [0, 1, 2, 4][n % 4]); w += r.win; s += r.secs; h += r.cpuHits / r.secs * 60; dt += r.dmgTaken / r.secs * 60; }
    row.push(`${names[pick]} ${(100 * w / N).toFixed(0)}%`); all.w += w; all.s += s; all.h += h; all.dt += dt; all.n += N;
  }
  console.log(`${hasDiff ? ['EASY  ', 'NORMAL', 'HARD  '][diff] : 'CURRENT'}  bot wins ${(100 * all.w / all.n).toFixed(0).padStart(3)}%  (${row.join(', ')})  fight ${(all.s / all.n).toFixed(0)}s  CPU hits on you ${(all.h / all.n).toFixed(1)}/min  damage taken ${(all.dt / all.n).toFixed(0)}/min`);
}
