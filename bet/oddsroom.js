"use strict";
// ============================================================
//  CHI BRAWLERS BETTING — the page's side of the odds worker.
//  ODDSROOM.make(card) starts the simulated fights and returns
//  { progress 0..1, ready: promise of the counts }. One card at a time.
// ============================================================
const ODDSROOM = (() => {
  const FIGHTS = 500, PATIENCE = 40000; // after 40 s on a slow machine, price from whatever has been played (at worst: everyone equal)
  const src = new URL('odds-worker.js', document.currentScript.src).href;
  let worker = null, id = 0, cur = null;
  function make(card){
    const job = { id:++id, card, odds:BOOK.emptyOdds(card.ids), progress:0 };
    job.ready = new Promise(ok => { job.finish = () => { clearTimeout(job.timer); job.progress = 1; ok(job.odds); }; });
    job.timer = setTimeout(job.finish, PATIENCE); cur = job;
    try {
      if (!worker){
        worker = new Worker(src);
        worker.onmessage = e => { if (!cur || e.data.id !== cur.id || cur.progress >= 1) return; cur.odds = e.data.odds; cur.progress = Math.min(0.99, (cur.odds.n + cur.odds.draws) / FIGHTS); if (e.data.done) cur.finish(); };
        worker.onerror = e => { console.error('odds worker:', e.message); if (cur) cur.finish(); };
      }
      worker.postMessage({ id:job.id, card, fights:FIGHTS });
    } catch (e){ console.error('odds worker:', e); job.finish(); }
    return job;
  }
  return { make };
})();
