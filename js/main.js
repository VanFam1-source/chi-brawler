"use strict";
// ============================================================
//  CHI BRAWLERS — main loop: run the fight at a fixed 60 ticks a
//  second, then draw. Load order lives in index.html.
//  The loop asks for its next frame FIRST and catches any error, so a
//  bug in one frame can never freeze the whole game again.
// ============================================================
let last = performance.now(), acc = 0;
// frame rate reading (bottom-left): frames drawn in the last second, and the slowest frame in ms
const perf = { frames:0, t0:last, fps:60, worst:0, worstNow:0, errors:0, lastErr:'' };
let showFps = localStorage.getItem('cb_fps') !== '0';
function frame(now){
  if (typeof FULL !== 'undefined' && FULL.left) return; // another page is playing on top of this one
  requestAnimationFrame(frame);
  const dt = now - last;
  perf.frames++; perf.worstNow = Math.max(perf.worstNow, dt);
  if (now - perf.t0 >= 1000){ perf.fps = Math.round(perf.frames * 1000 / (now - perf.t0)); perf.worst = Math.round(perf.worstNow); perf.frames = 0; perf.worstNow = 0; perf.t0 = now; }
  acc += Math.min(100, dt); last = now;
  try {
    let n = 0;
    while (acc >= 1000 / 60){ step(); acc -= 1000 / 60; if (++n > 8){ acc = 0; break; } } // never spiral after a long stall
    syncControls();
    render();
  } catch (e){
    perf.errors++; perf.lastErr = String(e && e.message || e); acc = 0;
    if (perf.errors < 20) console.error('CHI BRAWLERS frame error (game keeps running):', e);
    try { if (mode === 'fight' || mode === 'intro') recoverFighters(); } catch (e2) {}
  }
  if (showFps && mode !== 'title' && mode !== 'scene'){ // the title and the story have captions down there
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const col = perf.fps >= 55 ? '#7fd06a' : perf.fps >= 40 ? '#ffd447' : '#ff6a6a';
    text(perf.fps + ' FPS ' + perf.worst + 'MS' + (perf.errors ? ' ERR ' + perf.errors : ''), 2, H - 7, col, 1, 'left');
  }
}
// last resort after an error: put anyone stuck in a broken move back on their feet
function recoverFighters(){ for (const f of fighters){ if (f.state === 'attack' && !f.mv){ f.state = 'idle'; f.t = 0; } if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.z)){ f.x = clamp(f.x || 240, 12, STAGE_W - 12); f.y = clamp(f.y || 150, YMIN, YMAX); f.z = 0; f.vx = f.vy = f.vz = 0; } } }
// F key (or __nk.toggleFps()) hides the frame rate reading; remembered on this device
function toggleFps(){ showFps = !showFps; localStorage.setItem('cb_fps', showFps ? '1' : '0'); }
window.addEventListener('keydown', e => { if (e.code === 'KeyF' && mode !== 'name') toggleFps(); });

// debug/test hook (used by automated tests; harmless for players)
window.__nk = { get mode(){ return mode; }, get player(){ return player; }, get fighters(){ return fighters; }, get stageIdx(){ return stageIdx; },
  set stageIdx(v){ stageIdx = v; }, get items(){ return items; }, spawnPizza, startRun:(k = 0) => { pick = k; startRun(); }, startFight, goSelect, startRush:(k = 0, st = null) => { pick = k; startRun(st, true); }, get wave(){ return wave; }, setMode:m => { mode = m; modeT = 0; },
  get perf(){ return perf; }, toggleFps };

requestAnimationFrame(frame);
