// GAUNTLET by numbers: scripted stand-in players run it with no browser, so its difficulty isn't one person's read.
//   fighter  = tests/vs-bot.js' decent player: walks up, runs combos, dashes out of crowds, uses his special
//   button   = stands still and mashes ATTACK, turning to whoever is nearest (a first-timer)
//   runner   = never fights, only runs from the crowd (is hiding a good way onto the LONGEST ALIVE board?)
//   node tests/gauntlet-sim.js [runs per fighter=10] [--only NAME] [--style fighter] [--set "GAUNT.hp = 0.7"]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const scripts = ['art/frames.js', 'js/core.js', 'js/data.js', 'js/sim.js'].map(f => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename:f }));
const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const arg = n => process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null, N = +process.argv[2] || 10, SET = arg('--set') || '', ONLY = arg('--only');
function world(seed){ const c = vm.createContext({ console }); c.window = c; c.Math = Object.create(Math); c.Math.random = mulberry(seed); vm.runInContext('Math = globalThis.Math;', c); for (const s of scripts) s.runInContext(c); return c; }

function run(seed, pick, style){
  const c = world(seed), S = e => vm.runInContext(e, c), bot = mulberry(seed * 13 + 5); let stick = { mx:0, my:0 };
  S('FX').pad = () => stick; S(SET); S(`pick = ${pick}; startRun(${seed % 4}, false, true);`);
  const step = S('step'), press = S('press'), look = S('() => ({ mode, player, fighters, gaunt })'), LIMIT = 60 * 900; let g = look(), n = 0, most = 0, last = 0, joins = 1; const seen = [];
  for (; n < LIMIT && g.mode !== 'over' && g.mode !== 'champ'; n++, g = look()){
    const p = g.player, foes = g.fighters.filter(f => !f.isPlayer && f.hp > 0); most = Math.max(most, foes.length);
    // the rules themselves: arrivals never more than 30 s apart, and the count always adds up
    const here = S('GAUNT.foes') - g.gaunt.queue.length; if (here !== joins){ seen.push(g.gaunt.t - last); last = g.gaunt.t; joins = here; }
    if (g.gaunt.out + foes.length + g.gaunt.queue.length > S('GAUNT.foes')) throw Error('count is off');
    if (g.mode === 'fight' && n % 6 === 0 && foes.length){
      const by = (a, b) => Math.abs(a.x - p.x) + 2 * Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - 2 * Math.abs(b.y - p.y);
      const t = foes.filter(f => !['fall', 'down', 'dead'].includes(f.state)).sort(by)[0] || foes[0], dx = t.x - p.x, dy = t.y - p.y, reach = 18 + (p.def.reachBonus || 0);
      if (style === 'button'){ stick = { mx:Math.sign(dx) !== p.facing ? Math.sign(dx) * 0.3 : 0, my:0 }; if (bot() < 0.6) press(p, 'P'); }
      else if (style === 'runner'){ // round and round the edge of the street, dashing whenever he can
        if (p.x < 50) stick.mx = 1; else if (p.x > 430) stick.mx = -1; else if (!stick.mx) stick.mx = dx > 0 ? -1 : 1;
        const ahead = foes.some(f => (f.x - p.x) * stick.mx > 0 && Math.abs(f.x - p.x) < 60 && Math.abs(f.y - p.y) < 14); stick.my = ahead ? (p.y > 148 ? -1 : 1) : 0; if (ahead) press(p, 'D'); }
      else {
        const near = foes.filter(f => Math.abs(f.x - p.x) < 34 && Math.abs(f.y - p.y) < 12 && !['fall', 'down', 'getup'].includes(f.state));
        if (near.length >= 2 && (p.dashCd || 0) <= 0 && bot() < 0.6){ const cx = near.reduce((a, o) => a + o.x, 0) / near.length; stick = { mx:p.x < 40 ? 1 : p.x > 440 ? -1 : p.x >= cx ? 1 : -1, my:p.y > 150 ? -1 : 1 }; press(p, 'D'); }
        else { stick = { mx:Math.abs(dx) > reach ? Math.sign(dx) : 0, my:Math.abs(dy) > 3 ? Math.sign(dy) * 0.85 : 0 }; if (!stick.mx && Math.sign(dx) !== p.facing) stick.mx = Math.sign(dx) * 0.3;
          if (p.meter >= 100 && bot() < 0.5) press(p, 'S'); else if (Math.abs(dx) < reach + 8 && Math.abs(dy) < 7 && bot() < 0.85) press(p, 'P'); }
      }
    } else if (!foes.length) stick = { mx:0, my:0 };
    step();
  }
  if (seen.some(q => q > S('GAUNT.every') + 60)) throw Error('an arrival took too long: ' + seen);
  return { clear:g.mode === 'champ', secs:g.gaunt.t / 60, out:g.gaunt.out, most };
}
const GOAL = (() => { const c = world(1); vm.runInContext(SET, c); return vm.runInContext('GAUNT.foes', c); })();
const names = vm.runInContext('FIGHTERS.map(f => f.id)', world(1)), med = a => a.sort((x, y) => x - y)[a.length >> 1];
for (const style of arg('--style') ? [arg('--style')] : ['button', 'runner', 'fighter']){
  const all = [], row = [];
  names.forEach((id, k) => { if (ONLY && id !== ONLY) return; const rs = Array.from({ length:N }, (_, n) => run(9000 + n * 7 + k, k, style)); all.push(...rs); row.push(id + ' ' + Math.round(100 * rs.filter(r => r.clear).length / N) + '%'); });
  const lost = all.filter(r => !r.clear), won = all.filter(r => r.clear), t = a => a.length ? `${med(a.map(r => r.secs)).toFixed(0)} s (best ${(a === won ? Math.min : Math.max)(...a.map(r => r.secs)).toFixed(0)} s)` : '-';
  console.log(`${style.padEnd(8)} clears ${(100 * won.length / all.length).toFixed(0).padStart(3)}%  typical clear ${t(won)}  knocked out after ${t(lost)}  beat ${(all.reduce((a, r) => a + r.out, 0) / all.length).toFixed(1)} of ${GOAL}  most at once ${Math.max(...all.map(r => r.most))}`);
  if (style === 'fighter') console.log('  ' + row.join(', '));
}
