// Replay check: plays two builds of the game in a phone-sized headless browser with the SAME dice rolls,
// the SAME clock and the SAME button presses, then compares them frame by frame:
//   - the fight state (every fighter's position, health, state, meter; pizzas, projectiles, wives)
//   - the pixels on the screen (a fingerprint of the canvas every 20 frames)
//   - every sound effect played (as the list of tones the synth was asked for)
// If a refactor changes how the game plays or looks, this finds the first frame where they differ.
//
//   node tests/replay-compare.js <old build dir> <new build dir>
// e.g. git worktree add /tmp/old main && node tests/replay-compare.js /tmp/old .
// (Since 2026-12-18 the select screen takes two presses: Enter locks the fighter, Enter again starts. Builds before that differ here.)
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const [OLD, NEW] = process.argv.slice(2).map(p => path.resolve(p));
if (!OLD || !NEW){ console.log('usage: node tests/replay-compare.js <old dir> <new dir>'); process.exit(2); }

function serve(dir){
  return new Promise(res => {
    const types = { '.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.json':'application/json' };
    const srv = http.createServer((req, rsp) => {
      const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
      fs.readFile(f, (e, b) => { if (e){ rsp.writeHead(404); rsp.end(); return; } rsp.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); rsp.end(b); });
    }).listen(0, () => res(srv));
  });
}

// Runs inside the page before any game code: fixed dice, fixed clock, hand-cranked frames, a fake synth that logs.
function harness(seed){
  let s = seed; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let T = 0; performance.now = () => T;
  window.requestAnimationFrame = cb => { window.__raf = cb; return 1; };
  window.setInterval = () => 0; // the music sequencer runs on wall-clock time; leave it out of the comparison
  window.__sound = []; window.__inFrame = false;
  const P = () => ({ value:0, setValueAtTime(){}, exponentialRampToValueAtTime(){} });
  const node = extra => Object.assign({ connect(){}, start(){}, stop(){} }, extra);
  window.AudioContext = function(){ return {
    state:'running', currentTime:0, sampleRate:44100, destination:{}, resume(){},
    createGain: () => node({ gain:P() }),
    createOscillator: () => { const o = node({ type:'', frequency:{ setValueAtTime(v){ if (window.__inFrame) window.__sound.push(o.type + Math.round(v)); }, exponentialRampToValueAtTime(){} } }); return o; },
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => node({}),
    createBiquadFilter: () => node({ frequency:{ value:0 }, Q:{ value:0 } }),
  }; };
  window.webkitAudioContext = window.AudioContext;
  try { navigator.vibrate = () => true; } catch (e) {}
  window.__tick = () => { T += 1000 / 60; window.__inFrame = true; try { window.__raf(T); } finally { window.__inFrame = false; } };
}

// Snapshot of everything the fight logic decides. Evaluated in page global scope (works for both builds).
const SNAP = `(() => {
  const r = v => Math.round(v * 1000) / 1000;
  const fs = (typeof fighters !== 'undefined' ? fighters : []).map(f => [f.def.id, r(f.x), r(f.y), r(f.z), f.hp, f.state, f.t, f.facing, r(f.meter), f.hulk || 0, f.invuln].join(','));
  const it = items.map(i => [r(i.x), r(i.y), r(i.z), i.held ? i.held.def.id : '', i.flying].join(','));
  const pr = projectiles.map(p => [p.kind || 'disc', r(p.x), r(p.y), r(p.z)].join(','));
  const as = assists.map(a => [a.w.id, a.state, r(a.x)].join(','));
  return [mode, paused, stageIdx, r(cam), r(shake), particles.length, floaters.map(f => f.txt).join('/'), fs.join(';'), it.join(';'), pr.join(';'), as.join(';'),
    document.getElementById('ui').className, document.getElementById('bS').className].join('|');
})()`;

// A scripted player: deterministic from its own seed (never touches the game's dice).
function script(seed, frames, plan){
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ev = Array.from({ length: frames }, () => []);
  const tap = (f, code) => { if (f < frames - 2){ ev[f].push(['keydown', code]); ev[f + 1].push(['keyup', code]); } };
  plan(tap, ev);
  let held = null;
  for (let f = 200; f < frames; f++){
    if (f % 25 === 0){ if (held) ev[f].push(['keyup', held]); held = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyD', 'KeyA', null][Math.floor(R() * 7)]; if (held) ev[f].push(['keydown', held]); }
    const r = R();
    if (r < 0.06) tap(f, 'KeyJ'); else if (r < 0.085) tap(f, 'KeyK'); else if (r < 0.092) tap(f, 'Space'); else if (r < 0.1) tap(f, 'KeyL');
    else if (r < 0.1015) tap(f, 'KeyP');                 // pause...
    if (f % 90 === 0) tap(f, 'Enter');                   // ...rematch / play again when a fight ends
    if (f % 333 === 0) tap(f, 'Escape');                 // unpause
  }
  return ev;
}

const SCENARIOS = [
  { name:'Brandon brawl (pizza lot, then random stages)', seed:11, frames:5400, plan:(tap) => { tap(10, 'Enter'); tap(40, 'Enter'); tap(50, 'Enter'); } },
  { name:'Julio brawl',  seed:22, frames:5400, plan:(tap) => { tap(10, 'Enter'); tap(30, 'ArrowRight'); tap(60, 'Enter'); tap(70, 'Enter'); } },
  { name:'Drew brawl',   seed:33, frames:5400, plan:(tap) => { tap(10, 'Enter'); tap(30, 'ArrowRight'); tap(40, 'ArrowRight'); tap(60, 'Enter'); tap(70, 'Enter'); } },
  { name:'Brian brawl',  seed:44, frames:5400, plan:(tap) => { tap(10, 'Enter'); tap(30, 'ArrowLeft'); tap(60, 'Enter'); tap(70, 'Enter'); } },
  { name:'Brandon goon rush', seed:55, frames:7200, plan:(tap) => { tap(10, 'Enter'); tap(40, 'Enter'); tap(50, 'ArrowRight'); tap(60, 'Enter'); } },
  { name:'Brian goon rush',   seed:66, frames:7200, plan:(tap) => { tap(10, 'Enter'); tap(30, 'ArrowLeft'); tap(60, 'Enter'); tap(70, 'ArrowRight'); tap(80, 'Enter'); } },
];

async function play(browser, url, sc){
  const ctx = await browser.newContext({ viewport:{ width:844, height:390 }, deviceScaleFactor:1, hasTouch:true, isMobile:true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(harness, sc.seed);
  await page.goto(url);
  // wait until every picture has loaded, so both builds start from the same place
  await page.waitForFunction(() => typeof ARTIMG !== 'undefined' && Object.keys(ARTIMG).length === Object.keys(window.ART).length
    && titleReady && logoReady && stageArt.every((a, i) => !STAGES[i].img || a.painted), null, { timeout:20000 });
  const ev = script(sc.seed * 3 + 7, sc.frames, sc.plan);
  const states = [], shots = [];
  let crash = null, sounds = [];
  for (let start = 0; start < sc.frames && !crash; start += 300){
    const out = await page.evaluate(({ ev, start, SNAP }) => {
      const st = [], sh = [];
      for (let i = 0; i < ev.length; i++){
        for (const [type, code] of ev[i]) dispatchEvent(new KeyboardEvent(type, { code, bubbles:true }));
        try { window.__tick(); } catch (e){ return { st, sh, crash:`frame ${start + i}: ${e.message}` }; }
        st.push((0, eval)(SNAP));
        if ((start + i) % 20 === 0) sh.push(document.getElementById('c').toDataURL());
      }
      return { st, sh };
    }, { ev: ev.slice(start, start + 300), start, SNAP });
    states.push(...out.st); shots.push(...out.sh.map(d => crypto.createHash('sha1').update(d).digest('hex')));
    if (out.crash) crash = out.crash;
  }
  sounds = await page.evaluate(() => window.__sound);
  const modes = await page.evaluate(() => mode);
  await ctx.close();
  return { states, shots, sounds, crash, errors, modes };
}

(async () => {
  const [a, b] = await Promise.all([serve(OLD), serve(NEW)]);
  const browser = await chromium.launch();
  let bad = 0;
  for (const sc of SCENARIOS){
    const o = await play(browser, `http://127.0.0.1:${a.address().port}/`, sc);
    const n = await play(browser, `http://127.0.0.1:${b.address().port}/`, sc);
    const firstState = o.states.findIndex((s, i) => s !== n.states[i]);
    const firstShot = o.shots.findIndex((s, i) => s !== n.shots[i]);
    const soundSame = o.sounds.join() === n.sounds.join();
    const same = firstState < 0 && o.states.length === n.states.length && firstShot < 0 && soundSame && o.crash === n.crash;
    if (!same) bad++;
    console.log(`${same ? 'SAME' : 'DIFF'}  ${sc.name}: ${o.states.length} frames, ${o.shots.length} screenshots, ${o.sounds.length} sounds` +
      `${o.crash ? `, both builds crash at ${o.crash}` : ''}`);
    if (!same){
      if (firstState >= 0) console.log(`   state differs at frame ${firstState}:\n   old ${o.states[firstState]}\n   new ${n.states[firstState]}`);
      if (firstShot >= 0) console.log(`   screen differs at screenshot ${firstShot} (frame ${firstShot * 20})`);
      if (!soundSame) console.log(`   sounds differ (old ${o.sounds.length}, new ${n.sounds.length})`);
      if (o.crash !== n.crash) console.log(`   crash: old ${o.crash} / new ${n.crash}`);
    }
    if (o.errors.length || n.errors.length) console.log(`   page errors old: ${o.errors.slice(0, 2)} new: ${n.errors.slice(0, 2)}`);
  }
  await browser.close(); a.close(); b.close();
  console.log(bad ? `\n${bad} scenario(s) differ` : '\nold and new builds match in every scenario');
  process.exit(bad ? 1 : 0);
})();
