"use strict";
// ============================================================
//  CHI BRAWLERS BETTING — the bookie. PLAY MONEY ONLY.
//  No page, no screen: deals a fight card, prices bets from the
//  simulator counts in bet/odds.js, and settles a bet slip against
//  a finished fight. Kept separate so couch mode can reuse it later.
// ============================================================
const BOOK = (() => {
  const IDS = BET_ODDS.ids;
  const EDGE = 0.95;        // payouts are 95% of fair odds (Claude's guess: a small house edge so the bookie wins slowly)
  const MIN_X = 1.1, MAX_X = 99;
  const FORM = { 0:'COLD', 1:'', 2:'HOT' };
  // a fight card: everyone even (1 in 4), otherwise one friend runs HOT and one runs COLD
  function dealCard(rnd = Math.random){
    if (rnd() < 0.25) return { key:'even', level:{ brandon:1, julio:1, drew:1, brian:1 } };
    const a = IDS.slice(), h = a.splice(Math.floor(rnd() * a.length), 1)[0], c = a[Math.floor(rnd() * a.length)];
    const level = {}; IDS.forEach(i => level[i] = 1); level[h] = 2; level[c] = 0;
    return { key:h + '-' + c, level };
  }
  // chance from counts, with a little smoothing so nothing is ever priced at 0%
  const chance = (count, n, outcomes) => (count + 0.5) / (n + 0.5 * outcomes);
  // total returned per $1 staked (stake included), rounded down to a tenth
  const price = p => Math.max(MIN_X, Math.min(MAX_X, Math.floor(EDGE / p * 10) / 10));
  function prices(key){
    const c = BET_ODDS.cards[key], n = c.n, out = { win:{}, out:{}, dmg:{}, tri:{} };
    for (const i of IDS){ out.win[i] = price(chance(c.win[i], n, 4)); out.out[i] = price(chance(c.out[i], n, 4)); out.dmg[i] = price(chance(c.dmg[i], n, 4)); }
    out.triPrice = t => price(chance(c.tri[t.join('>')] || 0, n, 24));
    out.chance = { win: i => chance(c.win[i], n, 4) };
    return out;
  }
  // bet = { type:'win'|'out'|'dmg'|'tri', pick:id or [1st,2nd,3rd], stake, x }
  // result = { order:[1st..4th ids], out:id, dmg:id } or null when nobody won (stakes come back)
  function wins(bet, r){
    if (bet.type === 'win') return r.order[0] === bet.pick;
    if (bet.type === 'out') return r.out === bet.pick;
    if (bet.type === 'dmg') return r.dmg === bet.pick;
    if (bet.type === 'tri') return bet.pick.every((id, k) => r.order[k] === id);
    return false;
  }
  const payout = (bet, r) => !r ? bet.stake : wins(bet, r) ? Math.floor(bet.stake * bet.x) : 0;
  const LABEL = { win:'TO WIN', out:'FIRST OUT', dmg:'MOST DAMAGE', tri:'TRIFECTA' };
  // a title for how the session went (the "level up")
  function rank(total){
    if (total <= 0) return 'BROKE ON WACKER';
    if (total < 100) return 'PARKING LOT PIGEON';
    if (total < 200) return 'CORNER BOOKIE';
    if (total < 500) return 'WEST LOOP SHARK';
    if (total < 1500) return 'LOOP HIGH ROLLER';
    return 'KING OF CHICAGO';
  }
  return { IDS, FORM, EDGE, dealCard, prices, wins, payout, LABEL, rank };
})();
