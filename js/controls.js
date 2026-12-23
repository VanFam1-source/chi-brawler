"use strict";
// ============================================================
//  CHI BRAWLERS — controls: touch stick, buttons, keyboard, menu taps.
//  Front end only. Turns fingers and keys into press(f, button) and
//  the FX.pad(f) stick that the fight logic reads. A future couch mode
//  swaps this file's job for phones sending the same two things.
// ============================================================
const input = { mx:0, my:0, stick:null };
const keys = {};
const uiEl = document.getElementById('ui'), zone = document.getElementById('stickZone'), base = document.getElementById('stickBase'), knob = document.getElementById('stickKnob'), hint = document.getElementById('stickHint');
const STICK_R = 44;
const fingerAt = e => typeof ZOOMLOCK === 'undefined' ? { x:e.clientX, y:e.clientY } : ZOOMLOCK.point(e); // pages without a stick skip zoomlock.js
zone.addEventListener('pointerdown', e => { e.preventDefault(); initAudio(); zone.setPointerCapture(e.pointerId);
  const p = fingerAt(e); input.stick = { id:e.pointerId, x:p.x, y:p.y }; base.style.display = 'block'; placeBase(); hint.style.display = 'none'; moveStick(e); });
zone.addEventListener('pointermove', e => { if (input.stick && e.pointerId === input.stick.id) moveStick(e); });
const endStick = e => { if (input.stick && e.pointerId === input.stick.id){ input.stick = null; input.mx = input.my = 0; base.style.display = 'none'; knob.style.transform = ''; } };
zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);
// the ring sits inside the stick zone, which starts partway down the screen
function placeBase(){ base.style.left = input.stick.x - zone.offsetLeft + 'px'; base.style.top = input.stick.y - zone.offsetTop + 'px'; }
function moveStick(e){
  const p = fingerAt(e); let dx = p.x - input.stick.x, dy = p.y - input.stick.y; const d = Math.hypot(dx, dy);
  if (d > STICK_R){ // the base follows your thumb so the stick never "runs out"
    const k = (d - STICK_R) / d; input.stick.x += dx * k; input.stick.y += dy * k; dx = p.x - input.stick.x; dy = p.y - input.stick.y;
    placeBase(); }
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  const nx = dx / STICK_R, ny = dy / STICK_R;
  input.mx = Math.abs(nx) > 0.28 ? clamp(nx * 1.25, -1, 1) : 0;
  input.my = Math.abs(ny) > 0.28 ? clamp(ny * 1.25, -1, 1) : 0;
}
document.querySelectorAll('.btn').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); initAudio(); b.classList.add('down'); if (player && mode === 'fight') press(player, b.dataset.b); });
  const up = () => b.classList.remove('down'); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
});
document.getElementById('bPause').addEventListener('pointerdown', e => { e.preventDefault(); togglePause(); });
addEventListener('keydown', e => {
  if (e.repeat) return; keys[e.code] = true; initAudio();
  const map = { KeyJ:'P', KeyZ:'P', KeyK:'D', KeyX:'D', ShiftLeft:'D', ShiftRight:'D', Space:'J', KeyC:'J', KeyL:'S', KeyV:'S' }; // TRIAL: Z/J attack, X/K/Shift dash
  if (map[e.code] && player && mode === 'fight' && !paused){ press(player, map[e.code]); e.preventDefault(); }
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  menuKey(e.code);
});
addEventListener('keyup', e => { keys[e.code] = false; });
function keyAxis(){ return [(keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0)]; }
document.addEventListener('touchmove', e => e.preventDefault(), { passive:false });
addEventListener('touchend', () => initAudio()); // iPhones only allow sound to start as a finger lifts
document.addEventListener('gesturestart', e => e.preventDefault());
function buzz(ms){ try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

// canvas taps for menus
let uiButtons = [];
cv.addEventListener('pointerdown', e => {
  initAudio(); const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  for (const b of uiButtons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h){ sfx('select'); b.fn(); return; }
});
function goFullscreen(){
  if (typeof FULL !== 'undefined'){ FULL.enter(); return; } // pages without the button skip fullscreen.js
  const el = document.documentElement;
  try { const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI:'hide' }); if (p && p.then) p.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch (e) {}
}

function menuKey(code){
  if (mode === 'title'){
    // UP from the top row highlights the FULL SCREEN button (fullscreen.js takes it from there)
    if ((code === 'ArrowUp' || code === 'KeyW') && !(titleOpen && titleSel === 3) && typeof FULL !== 'undefined') return FULL.focus();
    // hub: LEFT/RIGHT across SOLO / COUCH / BETS, DOWN to the small "other couch way" under COUCH, UP back
    if (!titleOpen){ if (code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyJ'){ sfx('select'); openTitle(); } return; }
    if (code === 'KeyX' || code === 'Escape' || code === 'Backspace'){ titleOpen = false; sfx('select'); return; }
    if (code === 'ArrowLeft' || code === 'KeyA'){ titleSel = titleSel === 3 ? 0 : (titleSel + 2) % 3; sfx('select'); }
    else if (code === 'ArrowRight' || code === 'KeyD'){ titleSel = titleSel === 3 ? 2 : (titleSel + 1) % 3; sfx('select'); }
    else if (code === 'ArrowDown' || code === 'KeyS'){ titleSel = 3; sfx('select'); }
    else if (code === 'ArrowUp' || code === 'KeyW'){ if (titleSel === 3){ titleSel = 1; sfx('select'); } }
    else if (code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyJ'){ sfx('select'); titleItems()[titleSel].go(); }
    return;
  }
  if (mode === 'select'){
    // keyboard (PC): pick a friend, Z locks him in, then pick the mode; X steps back (Brandon's ask)
    const left = code === 'ArrowLeft' || code === 'KeyA', right = code === 'ArrowRight' || code === 'KeyD';
    const ok = code === 'KeyZ' || code === 'Enter' || code === 'Space' || code === 'KeyJ', back = code === 'KeyX' || code === 'KeyK' || code === 'Escape' || code === 'Backspace';
    if (!selLocked){
      if (left) { pick = (pick + FIGHTERS.length - 1) % FIGHTERS.length; sfx('select'); }
      if (right) { pick = (pick + 1) % FIGHTERS.length; sfx('select'); }
      if (ok && modeT > 10) { selLocked = true; selMode = 0; FX.sfx('lock'); }
      if (back) { mode = 'title'; modeT = 0; titleOpen = false; }
    } else {
      if (left || right) { selMode = 1 - selMode; sfx('select'); }
      if (ok) { selLocked = false; startRun(null, selMode === 1); }
      if (back) { selLocked = false; sfx('select'); }
    }
    // up/down: with two rows of fighters it changes row while picking; otherwise (or once locked in) it sets the difficulty
    const up = code === 'ArrowUp' || code === 'KeyW', down = code === 'ArrowDown' || code === 'KeyS', cols = selectCols();
    if ((up || down) && !selLocked && FIGHTERS.length > cols) { const q = pick + (pick < cols ? cols : -cols); pick = Math.min(q, FIGHTERS.length - 1); sfx('select'); }
    else if (up) { setDiff((diff + 2) % 3); sfx('select'); }
    else if (down) { setDiff((diff + 1) % 3); sfx('select'); }
  } else if ((mode === 'over' || mode === 'champ') && !paused){
    // end of fight (Brandon's ask): arrows pick PLAY AGAIN / FIGHTERS like the select screen, Z or Enter confirms, X goes to fighters
    const ready = mode === 'over' ? modeT > 30 : modeT > 60;
    if (code === 'ArrowLeft' || code === 'KeyA'){ endSel = endSel == null ? 0 : (endSel + 3) % 4; sfx('select'); }
    else if (code === 'ArrowRight' || code === 'KeyD'){ endSel = endSel == null ? 1 : (endSel + 1) % 4; sfx('select'); }
    else if (code === 'ArrowDown' || code === 'KeyS'){ endSel = 3; sfx('select'); }
    else if ((code === 'ArrowUp' || code === 'KeyW') && endSel === 3){ endSel = 2; sfx('select'); }
    else if ((code === 'Enter' || code === 'KeyZ' || code === 'Space' || code === 'KeyJ') && ready){ const go = endSel || 0; endSel = null;
      if (go === 3) goQuit(); else if (go === 2) goMenu(); else if (go === 1) goSelect(); else if (mode === 'over') startFight(); else startRun(null, rush); }
    else if (code === 'KeyX' && modeT > 30){ endSel = null; goSelect(); }
  }
}

// ---------- title hub ----------
// Phone or big screen? A touch-first device with a small short side is a phone (tablets count as big screens).
// It's a guess, so the other couch choice always sits right under the main one.
const IS_PHONE = (() => { try { return matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 520; } catch (e) { return false; } })();
let titleSel = 0; // keyboard: 0 SOLO, 1 COUCH, 2 BETS, 3 the other couch way
let titleOpen = false, titleOpenT = 0; // START pressed: the three choices fan out
function openTitle(){ titleOpen = true; titleOpenT = 0; titleSel = 0; }
function goPage(p){ try { FX.song(null); } catch (e) {}
  if (typeof FULL !== 'undefined' && !IS_PHONE && p !== 'join/' && FULL.open(p)) return; // stay in full screen
  location.href = p; }
function titleItems(){
  const host = { label:'HOST ON TV', col:'#2f6fd0', go:() => goPage('couch/') }, join = { label:'JOIN A GAME', col:'#2f6fd0', go:() => goPage('join/') };
  const solo = { label:'SOLO', col:'#c8323a', go:() => goSelect() }, bets = { label:'BETS', col:'#3f8f45', go:() => goPage('bet/') };
  return IS_PHONE ? [solo, join, bets, { label:'OR HOST HERE', go:host.go }] : [solo, host, bets, { label:'OR JOIN BY PHONE', go:join.go }];
}
let endSel = null; // end-of-fight keyboard choice: 0 = play again, 1 = fighters, 2 = menu, 3 = quit
// back to the title hub with the three choices already fanned out
function goMenu(){ endSel = null; paused = false; mode = 'title'; modeT = 0; titleOpen = true; titleOpenT = 10; titleSel = 0; FX.song(MENU_SONG); }
// QUIT: leave full screen and rest on the START screen (a web page can't close its own tab)
function goQuit(){ goMenu(); titleOpen = false; if (typeof FULL !== 'undefined' && FULL.on()) FULL.exit(); }
// couch and betting send people back here with ?menu: open on the fanned-out choices
try { if (/[?&]menu\b/.test(location.search) && mode === 'title'){ titleOpen = true; titleOpenT = 10; } } catch (e) {}
function setDiff(d){ diff = d; try { localStorage.setItem('cb_diff', String(d)); } catch (e) {} }
try { const sd = +localStorage.getItem('cb_diff'); if (sd >= 0 && sd <= 2 && localStorage.getItem('cb_diff') !== null) diff = sd; } catch (e) {}
let selLocked = false, selMode = 0; // keyboard select flow: friend locked in? 0 = BRAWL, 1 = GOON RUSH
function goSelect(){ goFullscreen(); mode = 'select'; modeT = 0; selLocked = false; FX.song(MENU_SONG); }

// ---------- hooks the fight logic calls ----------
FX.buzz = buzz;
FX.pad = f => { const k = keyAxis(); return input.stick ? { mx:input.mx, my:input.my } : { mx:k[0], my:k[1] * 0.85 }; };
FX.fightStart = () => { hint.style.display = ''; };
FX.champion = key => { input.stick = null; input.mx = input.my = 0; base.style.display = 'none'; localStorage.setItem(key, '1'); };
// on-screen buttons show only while fighting and not paused
function syncControls(){ uiEl.classList.toggle('on', (mode === 'fight' || mode === 'intro') && !paused); }
