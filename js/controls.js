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
  if (mode === 'name') return nameKey(e);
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
  if (mode === 'scene') return sceneKey(code);
  if (mode === 'title'){
    // UP from the top row highlights the FULL SCREEN button (fullscreen.js takes it from there)
    if ((code === 'ArrowUp' || code === 'KeyW') && !(titleOpen && titleSel === titleMain()) && typeof FULL !== 'undefined') return FULL.focus();
    // hub: LEFT/RIGHT across the buttons, DOWN to the small "other couch way" under COUCH, UP back; X folds back one step
    if (!titleOpen){ if (code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyJ'){ sfx('select'); openTitle(); } return; }
    if (code === 'KeyX' || code === 'Escape' || code === 'Backspace'){ if (titleSolo) closeSolo(); else titleOpen = false; sfx('select'); return; }
    const n = titleMain(), alt = titleItems().length > n;
    if (code === 'ArrowLeft' || code === 'KeyA'){ titleSel = titleSel === n ? COUCH_AT - 1 : (titleSel + n - 1) % n; sfx('select'); }
    else if (code === 'ArrowRight' || code === 'KeyD'){ titleSel = titleSel === n ? COUCH_AT + 1 : (titleSel + 1) % n; sfx('select'); }
    else if (code === 'ArrowDown' || code === 'KeyS'){ if (alt){ titleSel = n; sfx('select'); } }
    else if (code === 'ArrowUp' || code === 'KeyW'){ if (titleSel === n){ titleSel = COUCH_AT; sfx('select'); } }
    else if (code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyJ'){ sfx('select'); titleItems()[titleSel].go(); }
    return;
  }
  if (mode === 'stage') return stageKey(code);
  if (mode === 'board' && !boardRun){ if (modeT > 10 && ['KeyZ', 'KeyJ', 'KeyX', 'KeyK', 'Enter', 'Space', 'Escape', 'Backspace'].includes(code)){ sfx('select'); closeBoard(); } return; }
  if (mode === 'select' && calling) return shotKey(code);
  if (mode === 'select'){
    // keyboard (PC): pick a friend, Z locks him in, then set the level (gauntlet: START or TOP TIMES); X steps back (Brandon's ask)
    const left = code === 'ArrowLeft' || code === 'KeyA', right = code === 'ArrowRight' || code === 'KeyD';
    const ok = code === 'KeyZ' || code === 'Enter' || code === 'Space' || code === 'KeyJ', back = code === 'KeyX' || code === 'KeyK' || code === 'Escape' || code === 'Backspace';
    if (!selLocked){
      if (left) moveFighter(-1, 0);
      if (right) moveFighter(1, 0);
      if (ok && modeT > 10 && selKind === 'shot') callFoes();
      else if (ok && modeT > 10) { selLocked = true; selMode = 0; FX.sfx('lock'); }
      if (back) { selectLeave(); sfx('select'); }
    } else {
      if (left || right) { if (selKind === 'gauntlet') selMode = 1 - selMode; else setDiff((diff + (left ? 2 : 1)) % 3); sfx('select'); }
      if (ok) { if (selKind === 'gauntlet' && selMode) openBoard(true); else goStage(true); sfx('select'); return; }
      if (back) { selLocked = false; sfx('select'); }
    }
    // up/down: with two rows of fighters it changes row while picking; otherwise (or once locked in) it sets the difficulty
    const up = code === 'ArrowUp' || code === 'KeyW', down = code === 'ArrowDown' || code === 'KeyS';
    if ((up || down) && !selLocked && FIGHTERS.length > 7) moveFighter(0, 1);
    else if (selKind === 'gauntlet') {} // one difficulty, so times compare
    else if (up) { setDiff((diff + 2) % 3); sfx('select'); }
    else if (down) { setDiff((diff + 1) % 3); sfx('select'); }
  } else if ((mode === 'board' || ((mode === 'over' || mode === 'champ') && !gaunt)) && !paused){
    // end of fight (Brandon's ask): arrows pick PLAY AGAIN / FIGHTERS like the select screen, Z or Enter confirms, X goes to fighters
    const ready = mode === 'champ' ? modeT > 60 : modeT > 30;
    if (code === 'ArrowLeft' || code === 'KeyA'){ endSel = endSel == null ? 0 : (endSel + 3) % 4; sfx('select'); }
    else if (code === 'ArrowRight' || code === 'KeyD'){ endSel = endSel == null ? 1 : (endSel + 1) % 4; sfx('select'); }
    else if (code === 'ArrowDown' || code === 'KeyS'){ endSel = 3; sfx('select'); }
    else if ((code === 'ArrowUp' || code === 'KeyW') && endSel === 3){ endSel = 2; sfx('select'); }
    else if ((code === 'Enter' || code === 'KeyZ' || code === 'Space' || code === 'KeyJ') && ready){ const go = endSel || 0; endSel = null;
      if (go === 3) goQuit(); else if (go === 2) goMenu(); else if (go === 1) goSelect(); else if (mode === 'over') startFight(); else playAgain(); }
    else if (code === 'KeyX' && modeT > 30){ endSel = null; goSelect(); }
  }
}

// ---------- title hub ----------
// Phone or big screen? A touch-first device with a small short side is a phone (tablets count as big screens).
// It's a guess, so the other couch choice always sits right under the main one.
const IS_PHONE = (() => { try { return matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 520; } catch (e) { return false; } })();
// START fans out to SOLO / COUCH / BETS; SOLO opens a second row with the solo modes (Brandon's menu, 12-24).
let titleSel = 0; // keyboard: which button, counting from the left; one past the last = the other couch way
let titleSolo = false; // the solo modes are showing
const COUCH_AT = 1; // where COUCH sits on the first row
const SOLO_KINDS = ['brawl', 'gauntlet', 'story', 'shot'];
const titleMain = () => titleItems().filter(i => !i.small).length;
function openSolo(at = 0){ titleSolo = true; titleOpenT = 0; titleSel = at; }
function closeSolo(){ titleSolo = false; titleOpenT = 0; titleSel = 0; }
// out of the fighter select: back to the solo modes, on the one he came from
function selectLeave(){ calling = false; selLocked = false; mode = 'title'; modeT = 0; titleOpen = true; openSolo(SOLO_KINDS.indexOf(selKind)); }
let titleOpen = false, titleOpenT = 0; // START pressed: the choices fan out
function openTitle(){ titleOpen = true; titleSolo = false; titleOpenT = 0; titleSel = 0; }
function goPage(p){ try { FX.song(null); } catch (e) {}
  if (typeof FULL !== 'undefined' && !IS_PHONE && p !== 'join/' && FULL.open(p)) return; // stay in full screen
  location.href = p; }
function titleItems(){
  if (titleSolo) return [
    { label:'BRAWL', sub:'3 RANDOM RIVALS', col:'#c8323a', go:() => goSelect('brawl') },
    { label:'GAUNTLET', sub:'1 MORE EVERY 30 S', col:'#7a3ab0', go:() => goSelect('gauntlet') },
    { label:'STORY', sub:'BEAT THE GOONS', col:'#b07a1a', go:() => { goFullscreen(); playScene('open', () => goSelect('story')); } },
    { label:'CALL YOUR SHOT', sub:'PICK YOUR RIVALS', col:'#2f6fd0', go:() => goSelect('shot') }];
  const host = { label:'HOST ON TV', col:'#2f6fd0', go:() => goPage('couch/') }, join = { label:'JOIN A GAME', col:'#2f6fd0', go:() => goPage('join/') };
  const solo = { label:'SOLO', col:'#c8323a', go:() => openSolo() }, bets = { label:'BETS', col:'#3f8f45', go:() => goPage('bet/') };
  return IS_PHONE ? [solo, join, bets, { small:1, label:'OR HOST HERE', go:host.go }] : [solo, host, bets, { small:1, label:'OR JOIN BY PHONE', go:join.go }];
}
let endSel = null; // end-of-fight keyboard choice: 0 = play again, 1 = fighters, 2 = menu, 3 = quit
// back to the title hub with SOLO / COUCH / BETS already fanned out
function goMenu(){ endSel = null; paused = false; mode = 'title'; modeT = 0; titleOpen = true; titleSolo = false; titleOpenT = 10; titleSel = 0; FX.song(MENU_SONG); }
// QUIT: leave full screen and rest on the START screen (a web page can't close its own tab)
function goQuit(){ goMenu(); titleOpen = false; if (typeof FULL !== 'undefined' && FULL.on()) FULL.exit(); }
// couch and betting send people back here with ?menu: open on the fanned-out choices
try { if (/[?&]menu\b/.test(location.search) && mode === 'title'){ titleOpen = true; titleOpenT = 10; } } catch (e) {}
function setDiff(d){ diff = d; try { localStorage.setItem('cb_diff', String(d)); } catch (e) {} }
try { const sd = +localStorage.getItem('cb_diff'); if (sd >= 0 && sd <= 2 && localStorage.getItem('cb_diff') !== null) diff = sd; } catch (e) {}
let selLocked = false, selMode = 0; // keyboard select flow: friend locked in? selMode, gauntlet only: 0 = START, 1 = TOP TIMES
function goSelect(kind = selKind){ selKind = kind; calling = false; goFullscreen(); mode = 'select'; modeT = 0; selLocked = false; FX.song(MENU_SONG); }

// ---------- hooks the fight logic calls ----------
FX.buzz = buzz;
FX.pad = f => { const k = keyAxis(); return input.stick ? { mx:input.mx, my:input.my } : { mx:k[0], my:k[1] * 0.85 }; };
FX.fightStart = () => { hint.style.display = ''; };
FX.champion = key => { input.stick = null; input.mx = input.my = 0; base.style.display = 'none'; if (key) localStorage.setItem(key, '1'); };
// on-screen buttons show only while fighting and not paused
function syncControls(){ uiEl.classList.toggle('on', (mode === 'fight' || mode === 'intro') && !paused); }
