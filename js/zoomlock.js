"use strict";
// ============================================================
//  CHI BRAWLERS: keeps the browser from zooming or scrolling while you play.
//  Phones read fast presses with several fingers as double-tap or pinch zoom. The viewport tag and
//  touch-action should stop that, but iPhone Safari ignores user-scalable=no, so there are two more layers:
//    1. swallow the touches themselves, so the browser never sees a zoom gesture;
//    2. if the page gets zoomed anyway, shrink and shift it to fill exactly what's visible,
//       so the controls can never end up off screen.
//  Buttons and the room-code box keep working. Used by the solo game and the phone controller.
// ============================================================
const ZOOMLOCK = (() => {
  const vv = window.visualViewport, opt = { passive:false, capture:true };
  const control = t => t && t.closest ? t.closest('button,a,input') : null;
  document.addEventListener('touchstart', e => { if (e.touches.length > 1 || !control(e.target)) e.preventDefault(); }, opt);
  document.addEventListener('touchend', e => {
    const c = control(e.target); if (c && c.tagName === 'INPUT') return;
    if (e.cancelable) e.preventDefault();
    // the tap was swallowed, so press the button ourselves (if the finger is still on it)
    const t = e.changedTouches[0]; if (c && t && c.contains(document.elementFromPoint(t.clientX, t.clientY))) c.click();
  }, opt);
  for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault(), opt);

  const zoomed = () => !!vv && vv.scale > 1.01;
  function fit(){
    const s = document.body.style;
    if (zoomed()){ s.transformOrigin = '0 0'; s.transform = `translate(${vv.pageLeft}px,${vv.pageTop}px) scale(${1 / vv.scale})`; }
    else if (s.transform) s.transform = '';
    // the on-screen keyboard can leave the page scrolled after the room code is typed
    if (!zoomed() && (scrollX || scrollY) && !(document.activeElement && document.activeElement.tagName === 'INPUT')) scrollTo(0, 0);
  }
  if (vv){ vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }
  // where a finger is on the page as laid out, zoomed or not
  return { point: e => zoomed() ? { x:(e.clientX - vv.offsetLeft) * vv.scale, y:(e.clientY - vv.offsetTop) * vv.scale } : { x:e.clientX, y:e.clientY } };
})();
