"use strict";
// ============================================================
//  CHI BRAWLERS — FULL SCREEN button (title, couch lobby, bet night lobby).
//  A real <button>, not canvas art, so a TV remote can land on it as
//  well as a mouse or finger. It hides itself where the browser has no
//  full screen to offer (iPhone Safari, some TV browsers).
//  Browsers drop full screen whenever the page changes, so while it's on,
//  the title opens COUCH and BETS in a frame that fills the page (FULL.open)
//  instead of leaving. Inside that frame everything works as usual.
//  data-at="bottom" on the script tag puts the button in the bottom right corner instead of the top.
// ============================================================
const FULL = (() => {
  const side = document.currentScript.dataset.at === 'bottom' ? 'bottom' : 'top';
  // the outermost page of ours: full screen belongs to it, so it survives page changes inside the frame
  let root = window; try { if (window.top.document && window.top.FULL_ROOT) root = window.top; } catch (e) {}
  if (root === window) window.FULL_ROOT = true;
  const doc = root.document, el = doc.documentElement, ask = el.requestFullscreen || el.webkitRequestFullscreen;
  const can = !!ask && (doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? true);
  const on = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  async function enter(){
    if (!can || on()) return on();
    try { await ask.call(el, { navigationUI:'hide' }); } catch (e) { return false; }
    try { await screen.orientation.lock('landscape'); } catch (e) {} // phones only; everything else refuses
    return true;
  }
  function exit(){ try { const p = (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); if (p && p.catch) p.catch(() => {}); } catch (e) {} }

  const btn = document.createElement('button');
  btn.id = 'fullBtn'; btn.type = 'button';
  btn.style.cssText = `position:fixed;${side}:1.6vh;right:1.2vw;z-index:8;display:none;padding:.5em .8em;border:3px solid #ffd447;border-radius:.5em;` +
    'background:rgba(20,12,34,.88);color:#fff;font:bold clamp(11px,1.6vw,30px) monospace;cursor:pointer;outline-offset:3px';
  let note = 0;
  const label = () => { if (!note) btn.textContent = on() ? 'EXIT FULL SCREEN' : 'FULL SCREEN'; };
  btn.addEventListener('focus', () => { btn.style.outline = '4px solid #fff'; });
  btn.addEventListener('blur', () => { btn.style.outline = ''; });
  btn.addEventListener('click', async () => {
    btn.blur(); // so the next Enter goes to the game, not back to this button
    if (on()) return exit();
    if (!await enter()){ clearTimeout(note); note = setTimeout(() => { note = 0; label(); }, 3000); btn.textContent = 'NOT ALLOWED ON THIS BROWSER'; }
  });
  // Enter while the button is highlighted presses only the button; Down, Left, Right or X steps off it
  addEventListener('keydown', e => {
    if (document.activeElement !== btn) return;
    e.stopImmediatePropagation();
    if (['ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyX', 'KeyS'].includes(e.code)){ e.preventDefault(); btn.blur(); }
  }, true);
  doc.addEventListener('fullscreenchange', label); doc.addEventListener('webkitfullscreenchange', label);
  document.body.appendChild(btn); label();
  const wanted = () => can && !api.left && typeof mode === 'string' && (mode === 'title' || mode === 'lobby' || (mode === 'bn' && typeof phase === 'string' && phase === 'lobby'));
  addEventListener('load', () => setInterval(() => { const d = wanted() ? 'block' : 'none'; if (btn.style.display !== d) btn.style.display = d; }, 150));

  // Go to another page of the game without losing full screen. False = not needed, navigate normally.
  function open(page){
    if (root !== window || !on()) return false;
    api.left = true; btn.style.display = 'none'; mode = 'away'; // main.js stops drawing; the title's keys go quiet
    const f = document.createElement('iframe');
    f.id = 'fullFrame'; f.allow = 'fullscreen; autoplay; screen-wake-lock'; f.src = page;
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:20;background:#0b0714';
    f.addEventListener('load', () => f.contentWindow.focus()); // keys and remote go to the page in the frame
    document.body.appendChild(f); return true;
  }
  const api = { can, on, enter, exit, open, left:false, focus:() => { if (btn.style.display === 'block') btn.focus(); } };
  return api;
})();
