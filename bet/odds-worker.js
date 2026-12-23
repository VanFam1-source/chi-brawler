"use strict";
// ============================================================
//  CHI BRAWLERS BETTING — odds worker: plays a fight card over and
//  over in the background (about 20 ms a fight on a laptop) and
//  reports the counts. Every price is made fresh from today's
//  fighters, so new friends or balance changes need no odds file.
// ============================================================
self.window = self; // art/frames.js hangs its data on window
importScripts('../art/frames.js', '../js/core.js', '../js/data.js', '../js/sim.js', 'book.js', 'ring.js');
W = STAGE_W; // whole arena in view, like the betting screens

function play(card, odds){
  RING.start(card, 0); // the stage doesn't change the odds
  let n = 0; while (mode !== 'champ' && n++ < RING.CAP) step();
  const r = RING.result();
  if (!r){ odds.draws++; return; }
  odds.n++; odds.win[r.order[0]]++; odds.out[r.out]++; odds.dmg[r.dmg]++;
  const t = r.order.slice(0, 3).join('>'); odds.tri[t] = (odds.tri[t] || 0) + 1;
}
let job = 0;
onmessage = e => {
  const { id, card, fights } = e.data, odds = BOOK.emptyOdds(card.ids); job = id;
  (function batch(){
    if (job !== id) return; // a newer card replaced this one
    for (let i = 0; i < 10 && odds.n + odds.draws < fights; i++) play(card, odds);
    const done = odds.n + odds.draws >= fights;
    postMessage({ id, odds, done });
    if (!done) setTimeout(batch, 0);
  })();
};
