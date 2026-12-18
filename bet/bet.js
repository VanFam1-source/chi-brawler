"use strict";
// ============================================================
//  CHI BRAWLERS BETTING — single-player page. PLAY MONEY ONLY.
//  Five rounds: read the fight card, fill a bet slip, watch four
//  computer fighters brawl, get paid, see who ends richest.
//  Loaded after the normal game; reuses its fight rules as they
//  are (startSim = the simulator's computer-only brawl) and swaps
//  in its own screens, HUD and keys, the way couch/host.js does.
// ============================================================
const $ = id => document.getElementById(id);
const ROUNDS = 5, START_BANK = 100, MIN_BET = 5, FIGHT_CAP = 60 * 180; // 3 minutes, then NO CONTEST (stakes back)
const NAME = id => FIGHTERS.find(f => f.id === id).name;
const sess = { round:1, bank:START_BANK, history:[] };
let card = null, px = null, bets = [], type = 'win', sel = null, tri = [], stake = 10, fast = false, fightTicks = 0, dealt = {}, result = undefined, shown = false;
let best = +(localStorage.getItem('cb_bet_best') || 0);

// ---------- screens ----------
function show(id){ ['betScr', 'resScr'].forEach(s => $(s).classList.toggle('on', s === id)); const w = id === null; $('watch').classList.toggle('on', w); $('watchPm').classList.toggle('on', w); }

function newRound(){
  card = BOOK.dealCard(); px = BOOK.prices(card.key); bets = []; sel = null; tri = []; type = 'win';
  stageIdx = Math.floor(Math.random() * STAGES.length);
  stake = Math.min(Math.max(MIN_BET, 10), sess.bank);
  mode = 'bet'; modeT = 0; FX.song(MENU_SONG);
  buildSlip(); show('betScr');
}

const TYPES = [['win', 'WINNER'], ['out', 'FIRST OUT'], ['dmg', 'MOST DAMAGE'], ['tri', 'TRIFECTA']];
const HINT = { win:'TAP WHO WINS IT ALL.', out:'TAP WHO GETS KNOCKED OUT FIRST.', dmg:'TAP WHO DEALS THE MOST DAMAGE.',
  tri:'TAP 1ST, 2ND AND 3RD IN ORDER. EXACT ORDER ONLY. BIG PAYOUT.' };
function committed(){ return bets.reduce((a, b) => a + b.stake, 0); }
function buildSlip(){
  $('roundTxt').textContent = 'ROUND ' + sess.round + ' OF ' + ROUNDS;
  $('stageTxt').textContent = 'AT ' + STAGES[stageIdx].name;
  const left = sess.bank - committed();
  $('bankTxt').textContent = '$' + left + (bets.length ? ' (+$' + committed() + ' BET)' : '');
  // fighter tiles
  const T = $('tiles'); T.innerHTML = '';
  for (const id of BOOK.IDS){
    const d = document.createElement('div'); d.className = 'tile' + (type !== 'tri' && sel === id ? ' sel' : '') + (type === 'tri' && tri.includes(id) ? ' sel' : '');
    const f = BOOK.FORM[card.level[id]];
    if (f) { const s = document.createElement('span'); s.className = 'form ' + f; s.textContent = f; d.appendChild(s); }
    if (type === 'tri' && tri.includes(id)){ const o = document.createElement('span'); o.className = 'ord'; o.textContent = tri.indexOf(id) + 1; d.appendChild(o); }
    d.appendChild(portrait(id));
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = NAME(id); d.appendChild(nm);
    const p = document.createElement('div'); p.className = 'px';
    p.textContent = type === 'tri' ? 'WIN ' + px.win[id] + 'X' : px[type][id] + 'X'; d.appendChild(p);
    d.addEventListener('click', () => { initAudio(); sfx('select');
      if (type === 'tri'){ const k = tri.indexOf(id); if (k >= 0) tri.splice(k, 1); else if (tri.length < 3) tri.push(id); }
      else sel = sel === id ? null : id;
      buildSlip(); });
    T.appendChild(d);
  }
  // bet types
  const Y = $('types'); Y.innerHTML = '';
  for (const [k, lab] of TYPES){ const b = document.createElement('button'); b.textContent = lab; b.className = type === k ? 'on' : '';
    b.addEventListener('click', () => { type = k; sel = null; tri = []; sfx('select'); buildSlip(); }); Y.appendChild(b); }
  const triX = tri.length === 3 ? px.triPrice(tri) : null;
  const ids = BOOK.IDS, hot = ids.find(i => card.level[i] === 2), cold = ids.find(i => card.level[i] === 0);
  $('stageTxt').textContent = 'AT ' + STAGES[stageIdx].name + (hot ? '.  ' + NAME(hot) + ' IS HOT, ' + NAME(cold) + ' IS COLD.' : '.  EVEN CARD: NOBODY HOT OR COLD.');
  $('pickHint').textContent = HINT[type] + (type === 'tri' && triX ? '  THIS ORDER PAYS ' + triX + 'X.' : '');
  // stake chips + add
  const C = $('chips'); C.innerHTML = '';
  stake = Math.min(stake, left);
  for (const v of [5, 10, 25, 50]){ const b = document.createElement('button'); b.textContent = '$' + v; b.className = stake === v ? 'on' : ''; b.disabled = v > left;
    b.addEventListener('click', () => { stake = v; buildSlip(); }); C.appendChild(b); }
  const all = document.createElement('button'); all.textContent = 'ALL IN $' + left; all.className = stake === left && left > 0 ? 'on' : ''; all.disabled = left < MIN_BET;
  all.addEventListener('click', () => { stake = left; buildSlip(); }); C.appendChild(all);
  const ready = (type === 'tri' ? tri.length === 3 : !!sel) && stake >= MIN_BET && stake <= left;
  const add = document.createElement('button'); add.className = 'add'; add.disabled = !ready;
  const x = type === 'tri' ? triX : sel ? px[type][sel] : null;
  add.textContent = ready ? 'BET $' + stake + ' TO WIN $' + Math.floor(stake * x) : 'ADD BET';
  add.addEventListener('click', () => { if (!ready) return;
    bets.push({ type, pick: type === 'tri' ? tri.slice() : sel, stake, x }); sfx('lock'); sel = null; tri = []; buildSlip(); });
  C.appendChild(add);
  // the slip
  const S = $('slip'); S.innerHTML = '';
  if (!bets.length){ const e = document.createElement('div'); e.className = 'hint'; e.textContent = 'NO BETS YET. YOU CAN ALSO JUST WATCH.'; S.appendChild(e); }
  bets.forEach((b, i) => { const r = document.createElement('div');
    const what = b.type === 'tri' ? b.pick.map(NAME).join(' > ') : NAME(b.pick);
    r.innerHTML = '<span></span><span></span><span class="x">X</span>';
    r.children[0].textContent = BOOK.LABEL[b.type] + ': ' + what; r.children[1].textContent = '$' + b.stake + ' @' + b.x + 'X';
    r.children[2].addEventListener('click', () => { bets.splice(i, 1); buildSlip(); }); S.appendChild(r); });
  $('slipTot').textContent = bets.length ? 'RISKING $' + committed() + '. BEST CASE PAYS $' + bets.reduce((a, b) => a + Math.floor(b.stake * b.x), 0) + '.' : '';
  $('goBtn').textContent = bets.length ? 'FIGHT!' : 'JUST WATCH';
}
// a fighter's standing frame from the sprite sheet
function portrait(id){
  const c = document.createElement('canvas'), a = ARTIMG[id];
  if (!a){ c.width = c.height = 1; return c; }
  const [sx, sy, w, h] = a.frames.stance; c.width = w; c.height = h;
  const draw = () => c.getContext('2d').drawImage(a.img, sx, sy, w, h, 0, 0, w, h);
  if (a.img.complete && a.img.naturalWidth) draw(); else a.img.addEventListener('load', draw);
  return c;
}
$('goBtn').addEventListener('click', () => { initAudio(); startBetFight(); });

// ---------- the fight ----------
function startBetFight(){
  sess.bank -= committed();
  pick = Math.floor(Math.random() * FIGHTERS.length); // same deal as tests/bet-odds.js
  const st = stageIdx;
  startSim(st); // deals everyone a random one of the four equal corners (EVEN_SPAWNS)
  fighters.forEach(f => { f.ai.level = card.level[f.def.id]; });
  dealt = {}; BOOK.IDS.forEach(i => dealt[i] = 0);
  fightTicks = 0; result = undefined; shown = false; fast = false; $('fastBtn').textContent = 'SPEED 1X';
  show(null);
}
// count damage dealt for the MOST DAMAGE bet (same count tests/bet-odds.js keeps)
const gameApplyHit = applyHit;
applyHit = function(att, t, mv, d){ const b = t.hp; gameApplyHit(att, t, mv, d); if (att && att.def && att.def.id in dealt && b - t.hp > 0) dealt[att.def.id] += b - t.hp; };
const simStep = step;
function oneTick(){
  simStep();
  if (mode === 'fight' && ++fightTicks >= FIGHT_CAP && result === undefined){ result = null; mode = 'champ'; modeT = 0; winner = null; }
}
step = function(){
  if (mode !== 'intro' && mode !== 'fight' && mode !== 'champ') return simStep();
  oneTick(); if (fast) oneTick();
  if (mode === 'champ' && !shown && modeT > 100) settle();
};
$('fastBtn').addEventListener('click', () => { fast = !fast; $('fastBtn').textContent = fast ? 'SPEED 2X' : 'SPEED 1X'; });
$('skipBtn').addEventListener('click', skipToEnd);
function skipToEnd(){
  if (mode !== 'intro' && mode !== 'fight') return;
  const s = FX.sfx, b = FX.buzz; FX.sfx = () => {}; FX.buzz = () => {};
  if (mode === 'intro'){ mode = 'fight'; modeT = 0; }
  let n = 0; while (mode === 'fight' && n++ < FIGHT_CAP) oneTick();
  FX.sfx = s; FX.buzz = b; modeT = 100;
}
function finish(){
  if (result === null || !winner) return null;
  const byPlace = fighters.filter(f => f.place).sort((a, b) => a.place - b.place).map(f => f.def.id);
  const top = Math.max(...BOOK.IDS.map(i => dealt[i]));
  return { order:[winner.def.id, ...byPlace], out:byPlace[byPlace.length - 1], dmg:BOOK.IDS.find(i => dealt[i] === top) };
}

// ---------- after the fight ----------
function settle(){
  shown = true; const r = finish();
  let back = 0; const lines = bets.map(b => { const p = BOOK.payout(b, r); back += p; return { b, p }; });
  sess.bank += back;
  sess.history.push({ round:sess.round, stake:committed(), back });
  const R = $('resBody'); R.innerHTML = '';
  const h = document.createElement('h1'); h.textContent = r ? NAME(r.order[0]) + ' WINS!' : 'NO CONTEST: STAKES RETURNED'; R.appendChild(h);
  if (r){
    const p = document.createElement('div'); p.textContent = 'FINISH: ' + r.order.map((id, k) => (k + 1) + '. ' + NAME(id)).join('   ') + '     MOST DAMAGE: ' + NAME(r.dmg) + ' (' + Math.round(dealt[r.dmg]) + ')'; R.appendChild(p);
  }
  const t = document.createElement('table');
  if (!lines.length){ const tr = t.insertRow(); tr.insertCell().textContent = 'NO BETS THIS ROUND.'; }
  for (const { b, p } of lines){ const tr = t.insertRow();
    tr.insertCell().textContent = BOOK.LABEL[b.type] + ': ' + (b.type === 'tri' ? b.pick.map(NAME).join(' > ') : NAME(b.pick));
    tr.insertCell().textContent = '$' + b.stake + ' @' + b.x + 'X';
    const c = tr.insertCell(); c.className = !r ? '' : p ? 'w' : 'l'; c.textContent = !r ? 'REFUND $' + p : p ? 'WON $' + p : 'LOST $' + b.stake; }
  R.appendChild(t);
  const bk = document.createElement('div'); bk.style.cssText = 'font-size:1.4em;margin:6px 0;color:#7fd06a'; bk.textContent = 'BANKROLL: $' + sess.bank + ' (PLAY MONEY)'; R.appendChild(bk);
  const last = sess.round >= ROUNDS || sess.bank < MIN_BET;
  const nx = document.createElement('button'); nx.className = 'go'; nx.textContent = last ? 'FINAL RESULTS' : 'NEXT ROUND (' + (sess.round + 1) + ' OF ' + ROUNDS + ')';
  nx.addEventListener('click', () => { sfx('select'); if (last) finalScreen(); else { sess.round++; newRound(); } });
  const mm = document.createElement('button'); mm.textContent = 'MAIN MENU'; mm.addEventListener('click', toMenu);
  const row = document.createElement('div'); row.className = 'row'; row.append(nx, mm); R.appendChild(row);
  show('resScr');
}
// back to the game's title hub with SOLO / COUCH / BETS open (Brandon's ask 12-18); X on a results screen does it too
function toMenu(){ location.href = './?menu'; }
function finalScreen(){
  mode = 'final'; FX.song(MENU_SONG);
  const isBest = sess.bank > best; if (isBest){ best = sess.bank; localStorage.setItem('cb_bet_best', String(best)); }
  const R = $('resBody'); R.innerHTML = '';
  const h = document.createElement('h1'); h.textContent = sess.bank < MIN_BET && sess.round < ROUNDS ? 'BUSTED IN ROUND ' + sess.round : 'SESSION OVER'; R.appendChild(h);
  const add = (txt, css) => { const d = document.createElement('div'); d.textContent = txt; if (css) d.style.cssText = css; R.appendChild(d); };
  add('YOU STARTED WITH $' + START_BANK + ' AND ENDED WITH $' + sess.bank + ' IN PLAY MONEY.', 'font-size:1.3em;color:#7fd06a');
  add('YOUR TITLE: ' + BOOK.rank(sess.bank), 'font-size:1.6em;color:#ffd447;margin:6px 0');
  add(isBest ? 'NEW BEST ON THIS DEVICE!' : 'BEST ON THIS DEVICE: $' + best);
  add(sess.history.map(x => 'R' + x.round + ': BET $' + x.stake + ', BACK $' + x.back).join('   '), 'color:#9a8aa8;margin:6px 0');
  const row = document.createElement('div'); row.className = 'row';
  const again = document.createElement('button'); again.className = 'go'; again.textContent = 'NEW SESSION ($' + START_BANK + ')';
  again.addEventListener('click', () => { sess.round = 1; sess.bank = START_BANK; sess.history = []; newRound(); });
  const main = document.createElement('button'); main.textContent = 'MAIN MENU'; main.addEventListener('click', toMenu);
  row.append(again, main); R.appendChild(row);
  show('resScr');
}

// ---------- drawing ----------
// the whole arena on screen (no camera to follow, since nobody is "you")
function betResize(){
  const vw = innerWidth, vh = innerHeight; W = STAGE_W;
  cv.width = W; cv.height = H; SCALE = Math.min(vw / W, vh / H);
  cv.style.width = (W * SCALE) + 'px'; cv.style.height = (H * SCALE) + 'px';
  cv.style.left = ((vw - W * SCALE) / 2) + 'px'; cv.style.top = ((vh - H * SCALE) / 2) + 'px';
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', betResize); betResize();
syncControls = () => {};
const gameRender = render;
render = function(){
  if (mode === 'intro' || mode === 'fight' || mode === 'champ'){ cam = 0; return gameRender(); }
  // menus: tonight's stage behind the slip
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0714'; ctx.fillRect(0, 0, W, H);
  const art = stageArt[stageIdx]; if (art && art.painted) ctx.drawImage(art.painted, 0, 0); else if (art) ctx.drawImage(art.near, 0, 0);
};
const betOn = id => bets.some(b => b.type === 'tri' ? b.pick.includes(id) : b.pick === id);
renderHUD = function(){
  const sw = Math.floor(W / fighters.length);
  fighters.forEach((f, k) => {
    const x = 3 + k * sw, out = f.hp <= 0, id = f.def.id, form = BOOK.FORM[card.level[id]];
    headIcon(f.def, x, 2);
    text(f.def.name, x + 18, 3, out ? '#666' : '#fff');
    if (form) text(form, x + 18 + textW(f.def.name) + 4, 3, form === 'HOT' ? '#ff7a3a' : '#6ab0ff');
    if (betOn(id)) text('BET', x + sw - 20, 3, '#ffd447', 1);
    bar(x + 18, 10, sw - 24, 4, f.hp / f.maxHp, f.lagHp / f.maxHp, betOn(id) ? '#ffd447' : '#ff5a5a');
    if (out) text('OUT', x + 18 + (sw - 24) / 2, 9, '#ff3b3b', 1, 'center');
    text('DMG ' + Math.round(dealt[id] || 0), x + 18, 17, '#c8b8d8');
  });
};
const gameOverlay = renderOverlay;
renderOverlay = function(){
  if (mode === 'intro') return gameOverlay();
  if (mode === 'fight' && endT > 0) text('K.O.!', W / 2, 64, '#ffd447', 4, 'center');
  if (mode === 'champ'){
    ctx.fillStyle = 'rgba(10,4,20,.5)'; ctx.fillRect(0, 40, W, 50);
    text(winner ? winner.def.name + ' WINS!' : 'NO CONTEST!', W / 2, 50, gt % 10 < 5 ? '#ffd447' : '#fff', 4, 'center');
  }
  if (paused){ ctx.fillStyle = 'rgba(10,4,20,.75)'; ctx.fillRect(0, 0, W, H); text('PAUSED', W / 2, 60, '#fff', 4, 'center'); text('P TO RESUME', W / 2, 96, '#bbb', 1, 'center'); }
};

// keys (PC): Enter = FIGHT / next, S = skip, 2 = speed, P pause, M sound, F frame rate. The normal game's keys never fire here.
addEventListener('keydown', e => {
  e.stopImmediatePropagation(); initAudio(); if (e.repeat) return;
  if (e.code === 'Enter'){ if (mode === 'bet') startBetFight(); else if ($('resScr').classList.contains('on')) { const b = $('resBody').querySelector('button.go'); if (b) b.click(); } }
  if (e.code === 'KeyX' && $('resScr').classList.contains('on')) return toMenu();
  if (e.code === 'KeyS') skipToEnd();
  if (e.code === 'Digit2') $('fastBtn').click();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyM') setMuted(!muted);
  if (e.code === 'KeyF') toggleFps();
}, true);

// test hook
window.__bet = { sess, get bets(){ return bets; }, get card(){ return card; }, get px(){ return px; }, get mode(){ return mode; }, get dealt(){ return dealt; },
  skipToEnd, startBetFight, addBet: b => { bets.push(b); buildSlip(); } };

newRound();
