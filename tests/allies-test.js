// STORY's drop-in friends, one by one: each of the 18 walks on, uses their special once and leaves, and nothing they do costs the
// player health. The player stands still and can't be hit by the goons, so any health lost would be a friend's doing.
//   node tests/allies-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), scripts = ['art/frames.js', 'js/core.js', 'js/data.js', 'js/sim.js'].map(f => new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename:f }));
const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const world = seed => { const c = vm.createContext({ console }); c.window = c; c.Math = Object.create(Math); c.Math.random = mulberry(seed); vm.runInContext('Math = globalThis.Math;', c); for (const s of scripts) s.runInContext(c); return c; };
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const ids = vm.runInContext('FIGHTERS.map(f => f.id)', world(1));
for (const id of ids){
  const c = world(77), S = e => vm.runInContext(e, c);
  const r = S(`(() => {
    pick = FIGHTERS.findIndex(f => f.id !== '${id}' && partnerOf(f.id) !== '${id}' && partnerOf('${id}') !== f.id);
    let bad = [], specials = 0; const ah = applyHit, cw = callWife; globalThis.applyHit = null;
    applyHit = (att, t, mv, d) => { if (t.isPlayer){ if (att.team === t.team) bad.push(att.def.id); return; } ah(att, t, mv, d); };
    callWife = f => { if (f.ally) specials++; cw(f); };
    ALLIES.first = [60, 60]; ALLIES.next = [1e9, 1e9]; ALLIES.size = [[1], [1], [1], [1], [1]]; ALLIES.boss = 1e9;
    WAVES[0] = { most:4, sharp:0, hp:20, goons:Array(4).fill('goonpunk') }; startRun(1, true); street.bench = [FIGHTERS.find(f => f.id === '${id}')];
    player.hp = Math.round(player.maxHp / 2); const h0 = player.hp; let came = 0, left = 0, n = 0, who = '';
    for (; n < 60 * 60 && !left; n++){ step(); const a = fighters.find(f => f.ally); if (a){ came = came || n; who = a.def.id; if (a.hp <= 0) bad.push('out'); } else if (came) left = n; }
    for (let k = 0; k < 300; k++) step();
    return { bad, specials, secs:(left - came) / 60, left, who, healed:player.hp - h0, state:player.state, assists:assists.length, foes:fighters.length };
  })()`);
  ok(r.who === id && r.left && r.specials === 1 && !r.bad.length && r.healed >= 0 && !r.assists, `${id.padEnd(8)} stayed ${r.secs.toFixed(0).padStart(2)} s, ${r.specials} special${r.healed ? ', healed the player ' + r.healed : ''}${r.bad.length ? ' BAD ' + r.bad.slice(0, 3) : ''}`);
}
// who comes: 400 visits per level for every player; never himself, never his partner, never two halves of a couple, one to three of them
const c = world(5), v = vm.runInContext(`(() => { const sizes = [{}, {}, {}, {}, {}]; let wrong = 0;
  for (pick = 0; pick < FIGHTERS.length; pick++){ startRun(1, true); for (wave = 1; wave <= 5; wave++) for (let k = 0; k < 400; k++){ fighters = [player]; floaters = []; sendAllies();
    const g = fighters.map(f => f.def.id), n = g.length - 1; sizes[wave - 1][n] = (sizes[wave - 1][n] || 0) + 1; if (n < 1 || n > 3 || new Set(g).size !== g.length || g.some(a => g.some(b => partnerOf(a) === b && a !== b))) wrong++; } }
  return { sizes, wrong }; })()`, c);
ok(v.wrong === 0, 'groups: no doubles and no couples; sizes per level ' + JSON.stringify(v.sizes));
console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
