// STORY by numbers: a scripted stand-in player runs all five levels with no browser, so its difficulty isn't one person's read.
// The player is the "fighter" of tests/gauntlet-sim.js: walks up, runs combos, dashes out of crowds, uses his special.
//   node tests/story-sim.js [runs per fighter=10] [--only NAME] [--diff 0|1|2] [--seed 0] [--set "ALLIES.most = [0,0,0,0,0]"]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.env.CB_ROOT || path.join(__dirname, '..');
const scripts = ['art/frames.js', 'js/core.js', 'js/data.js', 'js/sim.js'].map(f => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename:f }));
const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const arg = n => process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null, N = +process.argv[2] || 10, SET = arg('--set') || '', ONLY = arg('--only'), DIFF = arg('--diff'), SEED = +arg('--seed') || 0;
function world(seed){ const c = vm.createContext({ console }); c.window = c; c.Math = Object.create(Math); c.Math.random = mulberry(seed); vm.runInContext('Math = globalThis.Math;', c); for (const s of scripts) s.runInContext(c); return c; }

function run(seed, pick, diff){
  const c = world(seed), S = e => vm.runInContext(e, c), bot = mulberry(seed * 13 + 5); let stick = { mx:0, my:0 };
  S('FX').pad = () => stick; S(SET); S(`pick = ${pick}; diff = ${diff}; startRun(${seed % 4}, true);`);
  const step = S('step'), press = S('press'), look = S('() => ({ mode, player, fighters, wave })'), LIMIT = 60 * 900; let g = look(), n = 0, most = 0, fight = 0;
  const at = [], lost = [], allies = new Map(); let hp = 0; // per level: ticks spent, share of the health bar lost
  for (; n < LIMIT && g.mode !== 'over' && g.mode !== 'champ'; n++, g = look()){
    const p = g.player, foes = g.fighters.filter(f => f.team !== p.team && f.hp > 0); most = Math.max(most, foes.length);
    if (g.mode === 'fight'){ fight++; at[g.wave - 1] = (at[g.wave - 1] || 0) + 1; if (p.hp < hp) lost[g.wave - 1] = (lost[g.wave - 1] || 0) + (hp - p.hp) / p.maxHp; } hp = p.hp;
    for (const f of g.fighters) if (f.ally){ if (!allies.has(f)) allies.set(f, { id:f.def.id, from:n }); const a = allies.get(f); a.to = n; a.used = !!f.ally.used; if (f.hp <= 0) throw Error('an ally was knocked out'); if (n - a.from > 60 * 60) throw Error('an ally never left: ' + a.id + ' ' + f.state); }
    if (g.mode === 'fight' && n % 6 === 0 && foes.length){
      const by = (a, b) => Math.abs(a.x - p.x) + 2 * Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - 2 * Math.abs(b.y - p.y);
      const t = foes.filter(f => !['fall', 'down', 'dead'].includes(f.state)).sort(by)[0] || foes[0], dx = t.x - p.x, dy = t.y - p.y, reach = 18 + (p.def.reachBonus || 0);
      const near = foes.filter(f => Math.abs(f.x - p.x) < 34 && Math.abs(f.y - p.y) < 12 && !['fall', 'down', 'getup'].includes(f.state));
      if (near.length >= 2 && (p.dashCd || 0) <= 0 && bot() < 0.6){ const cx = near.reduce((a, o) => a + o.x, 0) / near.length; stick = { mx:p.x < 40 ? 1 : p.x > 440 ? -1 : p.x >= cx ? 1 : -1, my:p.y > 150 ? -1 : 1 }; press(p, 'D'); }
      else { stick = { mx:Math.abs(dx) > reach ? Math.sign(dx) : 0, my:Math.abs(dy) > 3 ? Math.sign(dy) * 0.85 : 0 }; if (!stick.mx && Math.sign(dx) !== p.facing) stick.mx = Math.sign(dx) * 0.3;
        if (p.meter >= 100 && bot() < 0.5) press(p, 'S'); else if (Math.abs(dx) < reach + 8 && Math.abs(dy) < 7 && bot() < 0.85) press(p, 'P'); }
    } else if (!foes.length) stick = { mx:0, my:0 };
    step();
  }
  if (n >= LIMIT) throw Error('never ended: ' + S('JSON.stringify(fighters.map(f => [f.def.id, f.state, f.hp, f.x]))'));
  return { clear:g.mode === 'champ', wave:g.wave, secs:fight / 60, most, at, lost, allies:[...allies.values()], cut:g.mode === 'over' };
}
const names = vm.runInContext('FIGHTERS.map(f => f.id)', world(1)), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
for (const diff of DIFF != null ? [+DIFF] : [0, 1, 2]){
  const all = [], row = [];
  names.forEach((id, k) => { if (ONLY && id !== ONLY) return; const rs = Array.from({ length:N }, (_, n) => run(9000 + SEED + n * 7 + k, k, diff)); all.push(...rs); row.push(id + ' ' + Math.round(100 * rs.filter(r => r.clear).length / N) + '%'); });
  const L = [0, 1, 2, 3, 4], got = l => all.filter(r => r.wave > l || r.clear), al = all.flatMap(r => r.allies), whole = all.filter(r => r.clear).flatMap(r => r.allies);
  console.log(`${['EASY', 'NORMAL', 'HARD'][diff].padEnd(6)} clears ${(100 * avg(all.map(r => +r.clear))).toFixed(0).padStart(3)}%  a clear takes ${avg(all.filter(r => r.clear).map(r => r.secs)).toFixed(0)} s  most goons at once ${Math.max(...all.map(r => r.most))}`);
  console.log('  still in after level 1-5: ' + L.map(l => (100 * got(l + (l < 4 ? 1 : 0)).filter(r => l < 4 || r.clear).length / all.length).toFixed(0) + '%').join(' ') + '   health lost per level: ' + L.map(l => (100 * avg(all.filter(r => r.at[l]).map(r => r.lost[l] || 0))).toFixed(0) + '%').join(' ') + '   seconds: ' + L.map(l => avg(all.filter(r => r.at[l]).map(r => r.at[l] / 60)).toFixed(0)).join(' '));
  if (al.length) console.log(`  allies ${(whole.length / Math.max(1, all.filter(r => r.clear).length)).toFixed(1)} per cleared run, each stays ${avg(whole.map(a => (a.to - a.from) / 60)).toFixed(0)} s, special used by ${(100 * avg(whole.map(a => +a.used))).toFixed(0)}% of them`);
  console.log('  ' + row.join(', '));
}
