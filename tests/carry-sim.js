// Is lumberjack Julio (Erica's special) too much one on one? Three questions, each over every opponent on the roster:
//   cpu    = computer Erica against the computer
//   facing = the scripted stand-in player against computer Erica, playing the carry three ways:
//            masher keeps punching him, patient walks away until it ends, smart also grabs a pizza and throws it
//   as     = the stand-in player playing Erica against the computer
//   bots   = two stand-in players, one on Erica: the nearest thing here to two friends on the couch
// each with the carry five ways: none (she never gets it), plain (no counters), slow (tired after the first bounce),
// breaks (a pizza or stunning special stuns them), both (what the game does).
//   node tests/carry-sim.js [fights per opponent=40] [cpu|facing|as|bots] [--only plain,both] [--diff 0|1|2 = Hard] [--who erika] [--json]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2);
const scripts = ['art/frames.js', 'js/core.js', 'js/data.js', 'js/sim.js'].map(f => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }));
function mulberry(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const opt = (k, d) => args.includes(k) ? args[args.indexOf(k) + 1] : d;
const WHO = opt('--who', 'erika'), DIFF = +opt('--diff', 2);
const NOBREAK = 'for (const k in MOVES) delete MOVES[k].breaks;', NOSLOW = 'WIVES.erika.tired = WIVES.erika.walk;';
const VARIANTS = { none:`FIGHTERS.find(f => f.id === '${WHO}').charge = 1e-9;`, plain:NOBREAK + NOSLOW, slow:NOBREAK, breaks:NOSLOW, both:'' };

function duel(seed, foe, how, style, stage, set){
  const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.Math = Object.create(Math); ctx.Math.random = mulberry(seed);
  vm.runInContext('Math = globalThis.Math;', ctx); for (const s of scripts) s.runInContext(ctx);
  const S = c => vm.runInContext(c, ctx), bot = mulberry(seed * 13 + 5), press = S('press'), human = how !== 'cpu';
  const sticks = new Map(); S('FX').pad = f => sticks.get(f) || { mx:0, my:0 }; S('FX').sfx = () => {};
  const m = { carries:0, bounces:0, bounceDmg:0, pizza:0, special:0 };
  ctx.__hit = (kind, n) => { if (kind === 'b'){ m.bounces++; m.bounceDmg += n; } else m[kind]++; };
  S(`FIGHT_N = 2; W = STAGE_W; diff = ${DIFF}; ${set}
    { const e = FIGHTERS.find(f => f.id === '${WHO}'), o = FIGHTERS.find(f => f.id === '${foe}'); FIGHTERS.length = 0; FIGHTERS.push(...(${how === 'facing' || (how !== 'as' && seed % 2)} ? [o, e] : [e, o])); pick = 0; }
    { const ah = applyHit; applyHit = function(att, t, mv, d){ const b = t.hp, was = t.state === 'duo' && t.duo && t.duo.w.kind === 'carry'; ah(att, t, mv, d);
        if (mv === MOVES.bounce) __hit('b', b - t.hp); if (was && t.state !== 'duo') __hit(mv === MOVES.pizza ? 'pizza' : 'special', 0); }; }
    ${how === 'bots' ? `seats = [{ k:0, human:1 }, { k:1, human:1 }]; stageIdx = ${stage}; startCouchFight(); fighters.forEach(f => { f.meter = 20; });` : human ? `startRun(${stage}, false); dealCorners(); player.meter = 20;` : `startSim(${stage});`}`);
  let ticks = 0, was = false; const LIMIT = 60 * 180;
  while (ticks < LIMIT){
    const mode = S('mode'); if (mode === 'over' || mode === 'champ') break;
    const fs_ = S('fighters'), her = fs_.find(f => f.def.id === WHO), carried = her.state === 'duo';
    if (carried && !was) m.carries++; was = carried;
    if (human && mode === 'fight' && ticks % 6 === 0) for (const p of how === 'bots' ? fs_ : [S('player')]){
      let stick = { mx:0, my:0 };
      const t = fs_.find(f => f !== p), dx = t.x - p.x, dy = t.y - p.y, reach = 18 + (p.def.reachBonus || 0), run = p !== her && carried && style !== 'masher';
      const pie = style === 'smart' && !p.held && S('items').filter(i => !i.held && !i.dead && !i.thrown).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (run && p.held){ stick = { mx: Math.sign(dx) * 0.3, my: Math.abs(dy) > 3 ? Math.sign(dy) * 0.85 : 0 }; if (Math.abs(dy) < 8 && Math.abs(dx) < 170 && Math.abs(dx) > 30) press(p, 'P'); }
      else if (run && pie && Math.abs(pie.x - p.x) < 220){ const ix = pie.x - p.x, iy = pie.y - p.y; stick = { mx: Math.abs(ix) > 5 ? Math.sign(ix) : 0, my: Math.abs(iy) > 3 ? Math.sign(iy) * 0.85 : 0 }; if (Math.abs(ix) < 12 && Math.abs(iy) < 7) press(p, 'P'); }
      else if (run){ stick = { mx: Math.abs(dx) < 120 ? (Math.sign(-dx) || 1) : 0, my: Math.abs(dx) < 60 ? (p.y > 150 ? -1 : 1) : 0 };
        if ((p.x < 30 && stick.mx < 0) || (p.x > S('STAGE_W') - 30 && stick.mx > 0)) stick.mx *= -1; // cornered: slip past
        if (Math.abs(dx) < 40 && (p.dashCd || 0) <= 0) press(p, 'D');
        if (p.meter >= 100) press(p, 'S'); }
      else { stick = { mx: Math.abs(dx) > reach ? Math.sign(dx) : 0, my: Math.abs(dy) > 3 ? Math.sign(dy) * 0.85 : 0 };
        if (!stick.mx && Math.sign(dx) !== p.facing) stick.mx = Math.sign(dx) * 0.3;
        if (p.meter >= 100 && bot() < 0.5) press(p, 'S'); else if (Math.abs(dx) < reach + 8 && Math.abs(dy) < 7 && bot() < 0.85) press(p, 'P'); }
      sticks.set(p, stick);
    }
    S('step()'); ticks++;
  }
  const e = S('fighters').find(f => f.def.id === WHO), o = S('fighters').find(f => f.def.id !== WHO);
  return Object.assign(m, { win: ticks < LIMIT && e.hp > 0 && o.hp <= 0 ? 1 : 0, foeHp: Math.max(0, o.hp) / o.maxHp, herHp: Math.max(0, e.hp) / e.maxHp, secs: ticks / 60 });
}
module.exports = { duel, VARIANTS };
if (require.main === module){
  const N = +(args.find(a => /^\d+$/.test(a)) || 40), which = args.find(a => ['cpu', 'facing', 'as', 'bots'].includes(a)), only = opt('--only', Object.keys(VARIANTS).join()).split(',');
  const c0 = vm.createContext({ console }); c0.window = c0; for (const s of scripts) s.runInContext(c0); const foes = vm.runInContext('FIGHTERS.map(f => f.id)', c0).filter(i => i !== WHO);
  const out = [];
  for (const [how, style] of [['cpu', ''], ['facing', 'masher'], ['facing', 'patient'], ['facing', 'smart'], ['as', ''], ['bots', 'masher'], ['bots', 'patient'], ['bots', 'smart']]){
    if (which && which !== how) continue;
    for (const v of only){
      const r = { how, style, v, n:0, win:0, carries:0, bounces:0, bounceDmg:0, pizza:0, special:0, secs:0, foeHp:0, herHp:0, by:{} };
      foes.forEach((foe, i) => { let w = 0; for (let n = 0; n < N; n++){ const q = duel(9000 + n * 31 + i, foe, how, style, [0, 1, 2, 4][n % 4], VARIANTS[v]); w += q.win; r.n++; for (const k of ['win', 'carries', 'bounces', 'bounceDmg', 'pizza', 'special', 'secs', 'foeHp', 'herHp']) r[k] += q[k]; } r.by[foe] = 100 * w / N; });
      out.push(r);
      if (!args.includes('--json')) console.log(`${(how + ' ' + style).padEnd(15)} ${v.padEnd(6)} ${WHO} wins ${(100 * r.win / r.n).toFixed(1)}%  health left her ${(100 * r.herHp / r.n).toFixed(0)}% them ${(100 * r.foeHp / r.n).toFixed(0)}%  carries ${(r.carries / r.n).toFixed(2)}/fight  bounces ${(r.bounces / (r.carries || 1)).toFixed(2)}/carry (${(r.bounceDmg / (r.carries || 1)).toFixed(0)} dmg)  broken by pizza ${r.pizza}, special ${r.special} of ${r.carries}  ${(r.secs / r.n).toFixed(0)}s | ${foes.map(f => f + ' ' + r.by[f].toFixed(0)).join(' ')}`);
    }
  }
  if (args.includes('--json')) console.log(JSON.stringify(out));
}
