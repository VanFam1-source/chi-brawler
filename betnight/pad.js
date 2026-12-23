"use strict";
// ============================================================
//  CHI BRAWLERS BET NIGHT: the phone. PLAY MONEY ONLY.
//  Joins the TV's room, shows the fight card and sends bets. The TV
//  keeps the money and the odds; this page draws what it's told.
//  (js/zoomlock.js isn't used: it blocks scrolling. pad.html's
//  touch-action and the gesture handlers below stop zooming instead.)
// ============================================================
const $ = id => document.getElementById(id), el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
let token = localStorage.getItem('cb_couch_token');
if (!token){ token = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('cb_couch_token', token); }
let code = (COUCH.params.get('room') || '').toUpperCase(), name = localStorage.getItem('cb_bet_name') || '', peer = null, conn = null, retry = null, joined = false;
let S = null, endAt = 0, pics = {}, type = 'win', sel = [], stake = 10, cardKey = '';

function show(id){ for (const v of ['joinv', 'waitv', 'lobv', 'betv', 'watchv']) $(v).classList.toggle('on', v === id); $('top').style.display = ['lobv', 'betv', 'watchv'].includes(id) ? 'flex' : 'none'; }
function wait(msg, sub){ $('waitMsg').textContent = msg; $('waitSub').textContent = sub || ''; show('waitv'); }
const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

// ---------- joining (same room service and reconnect rules as couch/pad.js) ----------
function ask(msg){ $('joinMsg').textContent = msg || ''; $('nameIn').value = name; $('codeIn').value = code || localStorage.getItem('cb_couch_last') || ''; show('joinv'); }
function submit(){
  name = $('nameIn').value.trim().toUpperCase(); code = $('codeIn').value.trim().toUpperCase();
  if (!name) return void ($('joinMsg').textContent = 'TYPE YOUR NAME'); if (code.length !== 4) return void ($('joinMsg').textContent = 'THE CODE IS 4 LETTERS');
  localStorage.setItem('cb_bet_name', name); document.activeElement.blur(); connect();
}
$('joinBtn').addEventListener('click', submit);
for (const i of ['nameIn', 'codeIn']) $(i).addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
function connect(){
  clearTimeout(retry); localStorage.setItem('cb_couch_last', code); if (!joined) wait('JOINING ROOM ' + code + '...');
  if (!peer || peer.destroyed){
    peer = new Peer(undefined, COUCH.peerOptions());
    peer.on('open', dial);
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') return joined ? again('LOST THE TV. RETRYING...') : ask('NO ROOM ' + code + '. CHECK THE CODE ON THE TV.');
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)){ if (conn && conn.open) return; try { peer.destroy(); } catch (x) {} return again('CAN\'T REACH THE ROOM SERVICE. RETRYING...'); }
      if (e.type === 'browser-incompatible') wait('THIS BROWSER CAN\'T CONNECT', 'TRY CHROME OR SAFARI');
    });
    peer.on('disconnected', () => { const p = peer; if (!p.destroyed) setTimeout(() => { try { if (!p.destroyed) p.reconnect(); } catch (x) {} }, 1500); });
  } else if (peer.open) dial(); else again('CONNECTING...');
}
function again(msg){ wait(msg, 'YOUR MONEY IS SAFE ON THE TV'); clearTimeout(retry); retry = setTimeout(connect, 2500); }
function dial(){
  if (conn && conn.open) return; // the room service came back but the TV link never dropped
  const c = conn = peer.connect(COUCH.PREFIX + code, { serialization:'json', reliable:true });
  c.on('open', () => { if (conn !== c) return; joined = true; c.send({ t:'hello', app:'bet', token, name }); });
  c.on('data', m => { if (conn === c) onMsg(m); });
  c.on('close', () => { if (conn === c){ conn = null; again('LOST THE TV. RECONNECTING...'); } });
  setTimeout(() => { if (conn === c && !c.open){ try { c.close(); } catch (e) {} conn = null; again('STILL TRYING TO REACH THE TV...'); } }, 12000);
}
function send(m){ if (conn && conn.open) try { conn.send(m); } catch (e) {} }
let heard = 0;
setInterval(() => { send({ t:'ping', ts:Date.now() }); if (conn && conn.open && heard && Date.now() - heard > 9000){ const c = conn; conn = null; heard = 0; try { c.close(); } catch (e) {} again('LOST THE TV. RECONNECTING...'); } }, 2000);

function onMsg(m){
  if (!m || typeof m !== 'object') return; heard = Date.now();
  if (m.t === 'full') return wait('THE ROOM IS FULL');
  if (m.t === 'goto' && m.page === 'couch') return location.replace('../couch/pad.html?room=' + code + COUCH.passThrough());
  if (m.t === 'pic'){ pics[m.id] = m.src; if (S) draw(); return; }
  if (m.t !== 'st') return;
  const was = S && S.phase; S = m; endAt = Date.now() + m.left;
  const key = m.round + (m.card ? m.card.fs.map(f => f.id).join() : ''); if (key !== cardKey){ cardKey = key; sel = []; type = 'win'; stake = 10; }
  if (was && was !== m.phase){ scrollTo(0, 0); if (['bets', 'fight', 'res'].includes(m.phase)) buzz(40); }
  draw();
}

// ---------- screens ----------
const TYPES = [['win', 'WINNER', 'WHO WINS IT ALL?'], ['out', 'FIRST OUT', 'WHO GETS KNOCKED OUT FIRST?'], ['dmg', 'MOST DAMAGE', 'WHO DEALS THE MOST DAMAGE?'], ['tri', '1-2-3 ORDER', 'TAP 1ST, 2ND AND 3RD. EXACT ORDER, BIG PAYOUT.']];
function draw(){
  const me = S.me; $('nm').textContent = me.name; $('nm').style.background = me.color; $('bank').textContent = '$' + me.bank; clock();
  ({ lobby:lobby, odds:odds, bets:bets, fight:watch, res:watch, final:watch })[S.phase]();
}
function clock(){ if (S) $('time').textContent = S.phase === 'bets' ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) + 'S' : S.phase === 'lobby' || S.phase === 'final' ? '' : 'R' + S.round + '/' + S.rounds; }
setInterval(clock, 250);
function lobby(){ show('lobv'); $('lobMsg').textContent = S.resume ? 'WELCOME BACK' : 'YOU\'RE IN, ' + S.me.name + '!';
  $('lobSub').textContent = S.host ? 'YOU HAVE THE START BUTTON. PRESS IT WHEN EVERYONE IS IN (' + S.count + ' SO FAR).' : 'WATCH THE TV. IT STARTS SOON.'; $('startBtn').style.display = S.host ? '' : 'none'; $('startBtn').textContent = S.resume ? 'CONTINUE' : 'START'; }
function odds(){ wait('ROUND ' + S.round + ' OF ' + S.rounds, 'THE BOOKIE IS WORKING OUT THE ODDS...'); }
const price = () => type === 'tri' ? (sel.length === 3 ? S.card.tri[sel.join('>')] : null) : sel.length ? S.card.fs.find(f => f.id === sel[0]).px[type] : null;
function bets(){
  show('betv'); const me = S.me, off = me.done || me.bets.length >= S.maxBets;
  if (stake > me.bank) stake = Math.min(10, me.bank);
  $('types').replaceChildren(...TYPES.map(([k, lab]) => { const b = el('button', type === k ? 'on' : '', lab); b.disabled = off; b.onclick = () => { type = k; sel = []; bets(); }; return b; }));
  $('hint').textContent = TYPES.find(t => t[0] === type)[2];
  $('fs').replaceChildren(...S.card.fs.map(f => {
    const k = sel.indexOf(f.id), b = el('button', 'f' + (k >= 0 ? ' on' : '')), i = new Image(); if (pics[f.id]) i.src = pics[f.id]; i.alt = '';
    const d = el('div', '', f.name); d.append(el('small', '', type === 'tri' ? 'WINS ' + f.px.win + 'X' : '$' + Math.max(stake, S.minBet) + ' PAYS $' + Math.floor(Math.max(stake, S.minBet) * f.px[type]))); b.append(i, d);
    if (f.form) b.append(el('span', 'form ' + f.form, f.form)); if (type === 'tri' && k >= 0) b.append(el('span', 'ord', k + 1));
    b.disabled = off; b.onclick = () => { if (type !== 'tri') sel = k >= 0 ? [] : [f.id]; else if (k >= 0) sel.splice(k, 1); else if (sel.length < 3) sel.push(f.id); buzz(8); bets(); };
    return b; }));
  $('chips').replaceChildren(...[5, 10, 25, 50, 'ALL'].map(v => { const amt = v === 'ALL' ? me.bank : v, b = el('button', stake === amt ? 'on' : '', v === 'ALL' ? 'ALL IN' : '$' + v); b.disabled = off || amt > me.bank || amt < S.minBet; b.onclick = () => { stake = amt; bets(); }; return b; }));
  const x = price(), A = $('addBtn'); A.disabled = off || !x || stake < S.minBet;
  A.textContent = me.bets.length >= S.maxBets ? 'THAT\'S ' + S.maxBets + ' BETS, THE MOST PER ROUND' : me.bank < S.minBet ? 'ALL YOUR MONEY IS IN' : x ? 'BET $' + stake + ' TO GET $' + Math.floor(stake * x) : type === 'tri' ? 'PICK 3 IN ORDER' : 'PICK A FIGHTER';
  $('slip').replaceChildren(...me.bets.map((b, i) => { const r = el('div', 'bet'); r.append(el('span', '', b.label + ': ' + b.what + '. $' + b.stake + ' PAYS $' + b.pays)); if (!me.done){ const q = el('button', '', 'X'); q.onclick = () => send({ t:'unbet', i }); r.append(q); } return r; }));
  $('doneBtn').textContent = me.done ? 'WAITING FOR THE OTHERS. TAP TO CHANGE' : me.bets.length ? 'DONE BETTING' : 'SKIP THIS ROUND';
  $('moreBtn').style.display = S.host ? '' : 'none';
}
$('addBtn').onclick = () => { if ($('addBtn').disabled) return; send({ t:'bet', type, pick:type === 'tri' ? sel : sel[0], stake }); sel = []; $('addBtn').disabled = true; buzz(20); };
$('doneBtn').onclick = () => send({ t:'done', on:!S.me.done });
$('moreBtn').onclick = () => send({ t:'more' });
$('startBtn').onclick = $('nextBtn').onclick = () => { send({ t:'next', phase:S.phase }); buzz(15); };
function watch(){
  show('watchv'); const me = S.me, net = me.back - me.staked, first = S.board.find(b => b.me) || { place:0 }, tie = S.board.filter(b => b.place === 1).length > 1;
  $('wMsg').textContent = S.phase === 'fight' ? 'WATCH THE TV!' : S.phase === 'res' ? (S.winner ? S.winner + ' WINS. ' : 'NO CONTEST. ') + (net > 0 ? 'YOU\'RE UP $' + net + '!' : net < 0 ? 'YOU LOST $' + -net + '.' : 'YOU BROKE EVEN.') : first.place === 1 ? (tie ? 'YOU TIED FOR 1ST!' : 'YOU WIN BET NIGHT!') : 'YOU FINISHED #' + first.place;
  $('wSub').textContent = S.phase === 'final' ? 'YOUR TITLE: ' + me.title : S.phase === 'fight' ? (me.bets.length ? 'YOUR BETS:' : 'YOU SAT THIS ONE OUT.') : me.bank < S.minBet && S.round < S.rounds ? 'BROKE! THE HOUSE WILL SPOT YOU $20.' : '';
  $('wBets').replaceChildren(...(S.phase === 'final' ? [] : me.bets).map(b => { const r = el('div', 'bet ' + b.st); r.append(el('span', '', b.label + ': ' + b.what), el('b', '', { won:'WON $' + b.pays, lost:'LOST $' + b.stake, refund:'BACK $' + b.stake, live:'$' + b.stake + ' > $' + b.pays }[b.st])); return r; }));
  $('wBoard').replaceChildren(...S.board.map(b => { const r = el('div', 'row' + (b.me ? ' me' : '')), n = el('span', '', b.place + '. ' + b.name); n.style.color = b.color; r.append(n, el('span', '', '$' + b.bank)); return r; }));
  $('nextBtn').style.display = S.host && S.phase !== 'fight' ? '' : 'none'; $('nextBtn').textContent = S.phase === 'final' ? 'PLAY AGAIN' : S.round >= S.rounds ? 'FINAL STANDINGS' : 'NEXT ROUND';
}

for (const n of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault(), { passive:false });
let wake = null;
async function keepAwake(){ try { if ('wakeLock' in navigator && !wake){ wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} }
addEventListener('pointerdown', keepAwake);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && joined){ keepAwake(); heard = heard && Date.now() - 5000; if (!conn) connect(); } });
addEventListener('pagehide', () => { if (conn) try { conn.close(); } catch (e) {} });
window.__pad = { send, get S(){ return S; } };
if (code && name && COUCH.params.has('room')) connect(); else ask();
