"use strict";
// ============================================================
//  CHI BRAWLERS — main loop: run the fight at a fixed 60 ticks a
//  second, then draw. Load order lives in index.html.
// ============================================================
let last = performance.now(), acc = 0;
function frame(now){
  acc += Math.min(100, now - last); last = now;
  while (acc >= 1000 / 60){ step(); acc -= 1000 / 60; }
  syncControls();
  render();
  requestAnimationFrame(frame);
}

// debug/test hook (used by automated tests; harmless for players)
window.__nk = { get mode(){ return mode; }, get player(){ return player; }, get fighters(){ return fighters; }, get stageIdx(){ return stageIdx; },
  set stageIdx(v){ stageIdx = v; }, get items(){ return items; }, spawnPizza, startRun:(k = 0) => { pick = k; startRun(); }, startFight, goSelect, startRush:(k = 0, st = null) => { pick = k; startRun(st, true); }, get wave(){ return wave; }, setMode:m => { mode = m; modeT = 0; } };

requestAnimationFrame(frame);
