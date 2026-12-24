"use strict";
// ============================================================
//  CHI BRAWLERS — CALL YOUR SHOT: pick your fighter, then pick the one,
//  two or three you want to fight. Same rules as a brawl after that
//  (everyone for themselves); only who shows up is different.
//
//  This is the second step of the fighter select: the same cards and
//  pages (js/select.js, renderSelect() in js/render.js), but the cursor
//  is on your rivals. The fight gets the list as `called` in js/sim.js.
// ============================================================
const SHOT_MAX = 3; // a fight holds four
let rivals = [];       // FIGHTERS indexes, in the order they were called
let shotBar = false;   // keyboard: on the FIGHT! button, below the cards
let shotNote = '', shotNoteT = 0; // why a tap did nothing

function callFoes(){
  rivals = []; shotNoteT = 0; shotBar = false;
  const col = rosterCols().find(c => c.includes(pick)), next = col.find(i => i !== pick); // start next to him, on the same page
  calling = true; foeAt = next != null ? next : (pick + 1) % FIGHTERS.length; modeT = 0; FX.sfx('lock');
}
function shotLeave(){ calling = false; selLocked = false; modeT = 0; }
const shotSay = s => { shotNote = s; shotNoteT = gt + 90; };
// call a fighter out, or let them off
function callOut(k){
  foeAt = k; shotBar = false;
  const at = rivals.indexOf(k);
  if (k === pick) return shotSay('THAT\'S YOU!');
  if (at >= 0){ rivals.splice(at, 1); return; }
  if (rivals.length >= SHOT_MAX) return shotSay(SHOT_MAX + ' IS THE MOST');
  rivals.push(k); FX.sfx('lock');
}
function shotGo(byKey){ if (rivals.length) goStage(byKey); else shotSay('PICK SOMEONE FIRST'); }

// arrows move over the cards; past the last row is the FIGHT! button, where left/right set the level.
// X takes back the last one called, then goes back to your own fighter.
function shotKey(code){
  const is = (...c) => c.includes(code), left = is('ArrowLeft', 'KeyA'), right = is('ArrowRight', 'KeyD'), up = is('ArrowUp', 'KeyW'), down = is('ArrowDown', 'KeyS');
  if (left || right){ if (shotBar){ setDiff((diff + (left ? 2 : 1)) % 3); sfx('select'); } else moveFighter(left ? -1 : 1, 0); }
  else if (up || down){
    const two = FIGHTERS.length > 7, low = two && roster().row === 1;
    if (shotBar){ shotBar = false; if (two && low === down) moveFighter(0, 1); else sfx('select'); }
    else if (two && low === up) moveFighter(0, 1);
    else { shotBar = true; sfx('select'); }
  }
  else if (is('KeyZ', 'Enter', 'Space', 'KeyJ')){ if (modeT <= 10) return;
    sfx('select'); if (shotBar) return shotGo(true);
    callOut(foeAt); if (rivals.length === SHOT_MAX && rivals.includes(foeAt)) shotBar = true; } // all three called: on to FIGHT!
  else if (is('KeyX', 'KeyK', 'Escape', 'Backspace')){ sfx('select'); if (rivals.length){ rivals.pop(); shotBar = false; } else shotLeave(); }
}

const shotTitle = () => 'WHO DO YOU FIGHT?';
// on top of a card: YOU on your own, a number and a red frame on the ones called
function shotCard(k, x, y, w, h){
  const at = rivals.indexOf(k);
  if (k === pick){ ctx.fillStyle = 'rgba(16,8,30,.6)'; ctx.fillRect(x, y, w, h); text('YOU', x + w / 2, y + h / 2 - 4, '#ffd447', 2, 'center'); }
  if (at < 0) return;
  ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y + h - 2, w, 2); ctx.fillRect(x, y, 2, h); ctx.fillRect(x + w - 2, y, 2, h);
  ctx.fillRect(x, y + h - 13, 11, 13); text(at + 1, x + 6, y + h - 11, '#fff', 2, 'center');
}
// below the cards: the line-up, the level and FIGHT!
function renderShot(x0, y, total){
  const slot = (d, x, col, n) => {
    ctx.fillStyle = col; ctx.fillRect(x - 1, y - 1, 20, 20); ctx.fillStyle = '#16101e'; ctx.fillRect(x, y, 18, 18);
    if (d) headIcon(d, x + 1, y + 1); else text('?', x + 9, y + 4, '#6a5a8a', 2, 'center');
    text(d ? d.name : 'RIVAL ' + n, x + 9, y + 22, d ? '#fff' : '#6a5a8a', 1, 'center'); };
  slot(FIGHTERS[pick], x0 + 8, '#ffd447'); text('VS', x0 + 53, y + 5, '#ff8a6a', 2, 'center');
  for (let n = 0; n < SHOT_MAX; n++) slot(FIGHTERS[rivals[n]], x0 + 72 + n * 36, rivals[n] != null ? '#ff3b3b' : '#3a2a50', n + 1);
  const bx = x0 + total - 80, by = y + 26, ready = rivals.length > 0;
  text(gt < shotNoteT ? shotNote : ready ? rivals.length + ' CALLED' : 'PICK 1 TO ' + SHOT_MAX, x0 + total, y + 14, gt < shotNoteT ? '#ff8a6a' : '#ffd447', 1, 'right');
  button(bx, by, 80, 22, 'FIGHT!', ready ? '#c8323a' : '#4a3a5a', () => shotGo());
  levelButton();
  if ('ontouchstart' in window){ text('TAP A CARD TO CALL THEM OUT, TAP AGAIN TO LET THEM OFF', W - 3, H - 7, '#8a7aa8', 1, 'right'); return; }
  if (shotBar) titleFrame(bx, by, 80, 22);
  text(shotBar ? 'Z: STAGES  L/R: LEVEL  UP: FIGHTERS  X: UNDO' : 'Z: CALL  ' + (ready ? 'DOWN: FIGHT  X: UNDO' : 'X: BACK'), W - 3, H - 7, '#8a7aa8', 1, 'right');
}
