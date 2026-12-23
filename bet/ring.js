"use strict";
// ============================================================
//  CHI BRAWLERS BETTING — the ring: runs the exact fight on a fight
//  card and keeps the numbers bets are settled on. No DOM. The page
//  you watch and the odds worker both load this file, so the prices
//  always come from the same fight you see.
//  Needs js/core.js, js/data.js, js/sim.js.
// ============================================================
const RING = (() => {
  const CAP = 60 * 180; // 3 minutes, then NO CONTEST (stakes back)
  let card = null, dealt = {};
  const def = id => FIGHTERS.findIndex(f => f.id === id);
  // the card decides who fights, not the normal game's draw
  const gameFoes = brawlFoes; brawlFoes = () => card ? card.ids.slice(1).map(i => FIGHTERS[def(i)]) : gameFoes();
  // damage dealt, for the MOST DAMAGE bet
  const gameApplyHit = applyHit;
  applyHit = function(att, t, mv, d){ const b = t.hp; gameApplyHit(att, t, mv, d); if (att && att.def && att.def.id in dealt && b - t.hp > 0) dealt[att.def.id] += b - t.hp; };
  function start(c, stage){
    card = c; dealt = {}; c.ids.forEach(i => dealt[i] = 0);
    pick = def(c.ids[0]); startSim(stage || 0); // computer-only brawl; everyone gets a random one of the four equal corners
    fighters.forEach(f => { f.ai.level = c.level[f.def.id]; });
  }
  const placed = () => fighters.filter(f => f.place).sort((a, b) => a.place - b.place);
  const damageLeader = () => card.ids.reduce((a, b) => dealt[b] > dealt[a] ? b : a);
  // { order:[1st..4th], out, dmg } once somebody has won, null for no contest
  function result(){
    if (mode !== 'champ' || !winner) return null;
    const rest = placed().map(f => f.def.id);
    return { order:[winner.def.id, ...rest], out:rest[rest.length - 1], dmg:damageLeader() };
  }
  // where a bet stands while the fight is still going: 'won', 'lost' or 'live'
  function standing(b){
    const place = {}; placed().forEach(f => { place[f.def.id] = f.place; });
    const first = Object.keys(place).find(i => place[i] === fighters.length);
    if (b.type === 'win') return place[b.pick] ? 'lost' : 'live';
    if (b.type === 'out') return !first ? 'live' : first === b.pick ? 'won' : 'lost';
    if (b.type === 'tri') return b.pick.some((id, k) => place[id] && place[id] !== k + 1) ? 'lost' : 'live';
    return 'live';
  }
  return { CAP, start, result, standing, damageLeader, get dealt(){ return dealt; } };
})();
