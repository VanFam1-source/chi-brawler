"use strict";
// ============================================================
//  CHI BRAWLERS BETTING — the bookie. PLAY MONEY ONLY.
//  No page, no screen: deals a fight card, prices bets from counts
//  of simulated fights (bet/oddsroom.js), and settles a bet slip
//  against a finished fight. Shared by the solo betting page (bet/)
//  and bet night on the TV (betnight/).
// ============================================================
const BOOK = (() => {
  const EDGE = 0.95;        // payouts are 95% of fair odds (Claude's guess: a small house edge so the bookie wins slowly)
  const MIN_X = 1.1, MAX_X = 99;
  const FORM = { 0:'COLD', 1:'', 2:'HOT' };
  function shuffle(a, rnd = Math.random){ for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // Deals fight cards from a whole roster, four at a time. Nobody comes back until everyone has had a fight.
  // card = { ids:[4 fighter ids], level:{ id: 0 cold | 1 normal | 2 hot } }: 1 card in 4 is even, the rest have one HOT and one COLD
  function dealer(roster, rnd = Math.random){
    let deck = [];
    return () => {
      const ids = deck.splice(0, 4);
      if (ids.length < 4){ deck = shuffle(roster.filter(i => !ids.includes(i)), rnd); ids.push(...deck.splice(0, 4 - ids.length)); }
      shuffle(ids, rnd);
      const level = {}; ids.forEach(i => level[i] = 1);
      if (rnd() >= 0.25){ const [h, c] = shuffle(ids.slice(), rnd); level[h] = 2; level[c] = 0; }
      return { ids, level };
    };
  }
  const emptyOdds = ids => { const o = { n:0, draws:0, win:{}, out:{}, dmg:{}, tri:{} }; ids.forEach(i => { o.win[i] = o.out[i] = o.dmg[i] = 0; }); return o; };
  // chance from counts, with a little smoothing so nothing is ever priced at 0%
  const chance = (count, n, outcomes) => (count + 0.5) / (n + 0.5 * outcomes);
  // total returned per $1 staked (stake included), rounded down to a tenth
  const price = p => Math.max(MIN_X, Math.min(MAX_X, Math.floor(EDGE / p * 10) / 10));
  function prices(odds, ids){
    const n = odds.n, out = { win:{}, out:{}, dmg:{} }, pw = {};
    for (const i of ids){ pw[i] = chance(odds.win[i], n, 4); out.win[i] = price(pw[i]); out.out[i] = price(chance(odds.out[i], n, 4)); out.dmg[i] = price(chance(odds.dmg[i], n, 4)); }
    // an exact order is rare (24 of them), so lean partly on what the win chances alone would say
    out.triPrice = t => { const [a, b, c] = t, guess = pw[a] * pw[b] / (1 - pw[a]) * pw[c] / (1 - pw[a] - pw[b]);
      return price(((odds.tri[t.join('>')] || 0) + 40 * guess) / (n + 40)); };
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
  return { FORM, EDGE, dealer, emptyOdds, prices, wins, payout, LABEL, rank };
})();
