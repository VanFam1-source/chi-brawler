// How often do specials come out? Two measurements in the normal one-player brawl (a scripted stand-in player against
// three computer fighters, see vs-bot.js for what the stand-in does):
//   cpu    = for the computer fighters: calls per fight, how long they sit on a full meter before calling,
//            and how many full meters are never used (knocked out, or the fight ended, still holding one)
//   player = for the player's own fighter: seconds from the end of one special to a full meter again, how many
//            attack buttons-that-landed it took, and how much of the meter the special itself gave back
//   node tests/special-sim.js [fights per fighter=12] [cpu|player] [--diff 0|1|2, default all for cpu, Normal for player] [--only rachel,erika] [--set "JS"]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), opt = (k, d) => args.includes(k) ? args[args.indexOf(k) + 1] : d;
const scripts = ['art/frames.js', 'js/core.js', 'js/data.js', 'js/sim.js'].map(f => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }));
function mulberry(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const SET = opt('--set', '');

function fight(seed, who, diff, stage){
  const ctx = vm.createContext({ console }); ctx.window = ctx; ctx.Math = Object.create(Math); ctx.Math.random = mulberry(seed);
  vm.runInContext('Math = globalThis.Math;', ctx); for (const s of scripts) s.runInContext(ctx);
  const S = c => vm.runInContext(c, ctx), bot = mulberry(seed * 13 + 5), press = S('press');
  let stick = { mx:0, my:0 }; S('FX').pad = () => stick; S('FX').sfx = () => {};
  const track = new Map(), t_ = f => { if (!track.has(f)) track.set(f, { id:f.def.id, calls:0, fullAt:-1, waits:[], unused:0, alive:0, cycles:[], back:[], freeAt:-1, hits:0, busy:false, m0:0 }); return track.get(f); };
  let ticks = 0;
  ctx.__call = f => { const q = t_(f); q.calls++; if (q.fullAt >= 0) q.waits.push((ticks - q.fullAt) / 60); q.fullAt = -1; q.busy = true; q.freeAt = -1; };
  ctx.__hit = (f, own) => { const q = t_(f); if (own && !q.busy) q.hits++; };
  S(`${SET}; diff = ${diff}; pick = FIGHTERS.findIndex(f => f.id === '${who}'); startRun(${stage}, false);
    { const cw = callWife; callWife = function(f){ __call(f); cw(f); }; const ah = applyHit; applyHit = function(att, t, mv, d){ __hit(att, att.state === 'attack' || att.state === 'jump'); ah(att, t, mv, d); }; }`);
  while (ticks < 60 * 300){
    const mode = S('mode'); if (mode === 'over' || mode === 'champ') break;
    const p = S('player'), all = S('fighters'), helpers = S('assists');
    if (mode === 'fight') for (const f of all){ const q = t_(f);
      if (f.hp > 0) q.alive++; else { if (q.fullAt >= 0){ q.unused++; q.fullAt = -1; } continue; }
      if (q.busy && f.state !== 'call' && f.state !== 'duo' && !helpers.some(a => a.caller === f && a.state !== 'cheer' && a.state !== 'leave')){ q.busy = false; q.freeAt = ticks; q.hits = 0; q.back.push(f.meter); }
      if (f.meter >= 100 && q.fullAt < 0 && !q.busy){ q.fullAt = ticks; if (q.freeAt >= 0){ q.cycles.push([(ticks - q.freeAt) / 60, q.hits]); q.freeAt = -1; } } }
    if (mode === 'fight' && ticks % 6 === 0){
      const foes = all.filter(f => !f.isPlayer && f.hp > 0), up = f => !['fall', 'down', 'getup', 'dead'].includes(f.state);
      const near = foes.filter(f => Math.abs(f.x - p.x) < 34 && Math.abs(f.y - p.y) < 12 && up(f));
      const t = foes.filter(up).sort((a, b) => Math.abs(a.x - p.x) + 2 * Math.abs(a.y - p.y) - Math.abs(b.x - p.x) - 2 * Math.abs(b.y - p.y))[0] || foes[0];
      if (t){ const dx = t.x - p.x, dy = t.y - p.y, reach = 18 + (p.def.reachBonus || 0);
        if (p.state !== 'duo' && near.length >= 2 && (p.dashCd || 0) <= 0 && bot() < 0.6){ const cx = near.reduce((a, o) => a + o.x, 0) / near.length;
          stick = { mx: p.x >= cx ? 1 : -1, my: p.y > 150 ? -1 : 1 }; if (p.x < 40) stick.mx = 1; if (p.x > 440) stick.mx = -1; press(p, 'D'); }
        else { stick = { mx: Math.abs(dx) > reach ? Math.sign(dx) : 0, my: Math.abs(dy) > 3 ? Math.sign(dy) * 0.85 : 0 };
          if (!stick.mx && Math.sign(dx) !== p.facing) stick.mx = Math.sign(dx) * 0.3;
          if (p.meter >= 100 && bot() < 0.5) press(p, 'S'); else if (Math.abs(dx) < reach + 8 && Math.abs(dy) < 7 && bot() < 0.85) press(p, 'P'); } } }
    S('step()'); ticks++;
  }
  const me = S('player'); for (const q of track.values()) if (q.fullAt >= 0) q.unused++;
  return { win: S('mode') === 'champ', secs: ticks / 60, me: track.get(me), cpus: [...track.entries()].filter(([f]) => f !== me).map(([, q]) => q) };
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN, f1 = v => Number.isNaN(v) ? '  - ' : v.toFixed(1).padStart(4);
const N = +(args.find(a => /^\d+$/.test(a)) || 12), mode = args.find(a => a === 'cpu' || a === 'player'), c0 = vm.createContext({ console }); c0.window = c0; for (const s of scripts) s.runInContext(c0);
const ids = opt('--only', vm.runInContext('FIGHTERS.map(f => f.id).join()', c0)).split(',');
if (mode !== 'player') for (const diff of (opt('--diff', '0,1,2') + '').split(',').map(Number)){
  const r = { calls:0, n:0, waits:[], unused:0, alive:0, secs:0, wins:0, fights:0, none:0 };
  for (const [i, who] of ids.entries()) for (let n = 0; n < N; n++){ const q = fight(5000 + n * 7 + i * 101, who, diff, [0, 1, 2, 4][n % 4]); r.fights++; r.secs += q.secs; r.wins += q.win; let c = 0;
    for (const k of q.cpus){ r.n++; r.calls += k.calls; c += k.calls; r.waits.push(...k.waits); r.unused += k.unused; r.alive += k.alive / 60; } if (!c) r.none++; }
  console.log(`${['EASY  ', 'NORMAL', 'HARD  '][diff]} ${r.fights} fights, ${(r.secs / r.fights).toFixed(0)}s, player wins ${(100 * r.wins / r.fights).toFixed(0)}%: computer specials ${(r.calls / r.fights).toFixed(2)}/fight (all three together), one per ${(r.alive / r.calls).toFixed(0)}s alive; ` +
    `full meters used ${(100 * r.calls / (r.calls + r.unused)).toFixed(0)}%, wait on a full meter ${f1(avg(r.waits))}s average, ${f1(med(r.waits))}s median, over 5s ${(100 * r.waits.filter(w => w > 5).length / r.waits.length).toFixed(0)}%; fights with none ${(100 * r.none / r.fights).toFixed(0)}%`);
}
if (mode !== 'cpu') for (const who of ids){
  const diff = +(opt('--diff', '1') + '').split(',')[0], cyc = [], back = []; let calls = 0, secs = 0, w = 0;
  for (let n = 0; n < N; n++){ const q = fight(5000 + n * 7, who, diff, [0, 1, 2, 4][n % 4]); calls += q.me.calls; secs += q.secs; w += q.win; cyc.push(...q.me.cycles); back.push(...q.me.back); }
  console.log(`${who.padEnd(8)} specials/fight ${(calls / N).toFixed(2)}  back to full after ${f1(med(cyc.map(c => c[0])))}s median (fastest tenth ${f1([...cyc.map(c => c[0])].sort((a, b) => a - b)[Math.floor(cyc.length / 10)] ?? NaN)}s), ${f1(med(cyc.map(c => c[1])))} hits landed  meter when the special ends ${avg(back).toFixed(0).padStart(3)}  wins ${(100 * w / N).toFixed(0)}%  ${(secs / N).toFixed(0)}s`);
}
