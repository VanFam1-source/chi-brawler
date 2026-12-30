"use strict";
// ============================================================
//  CHI BRAWLERS COUCH MODE: the phone controller.
//  Joins the TV's room, lets you pick a fighter, then sends your
//  stick and button presses to the TV. The fight itself runs only
//  on the TV; this page draws no game.
// ============================================================
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
let token = localStorage.getItem('cb_couch_token');
if (!token){ token = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('cb_couch_token', token); }
let code = (COUCH.params.get('room') || '').toUpperCase(), peer = null, conn = null, hostMode = null, me = null, lobby = null, pick = 0, fighters = [];
let sure = 0; // START ANYWAY was tapped once
let rtt = null, retry = null, joined = false;

function show(id){ for (const v of ['joinv', 'waitv', 'pickv', 'endv']) $(v).classList.toggle('on', v === id); $('padv').classList.toggle('on', id === 'padv'); document.body.classList.toggle('fighting', id === 'padv'); }
function wait(msg, sub){ $('waitMsg').textContent = msg; $('waitSub').textContent = sub || ''; show('waitv'); }

// ---------- joining ----------
function askCode(msg){ show('joinv'); $('joinMsg').textContent = msg || ''; $('codeIn').value = code || localStorage.getItem('cb_couch_last') || ''; }
$('joinBtn').addEventListener('click', () => { const c = $('codeIn').value.trim().toUpperCase(); if (c.length === 4){ code = c; connect(); } else $('joinMsg').textContent = 'THE CODE IS 4 LETTERS'; });
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });

function connect(){
  clearTimeout(retry); localStorage.setItem('cb_couch_last', code);
  wait('JOINING ROOM ' + code + '...');
  if (!peer || peer.destroyed){
    peer = new Peer(undefined, COUCH.peerOptions());
    peer.on('open', () => dial());
    peer.on('error', e => {
      if (e.type === 'peer-unavailable'){ if (joined) return again('LOST THE TV. RETRYING...'); return askCode('NO ROOM ' + code + '. CHECK THE CODE ON THE TV.'); }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)){ try { peer.destroy(); } catch (x) {} return again('CAN\'T REACH THE ROOM SERVICE. RETRYING...'); }
      if (e.type === 'browser-incompatible') return wait('THIS BROWSER CAN\'T CONNECT', 'TRY CHROME OR SAFARI');
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (x) {} }, 1500); });
  } else if (peer.open) dial();
}
function again(msg){ wait(msg); clearTimeout(retry); retry = setTimeout(connect, 2500); }
function dial(){
  if (conn) try { conn.close(); } catch (e) {}
  const c = peer.connect(COUCH.PREFIX + code, { serialization:'json', reliable:true });
  conn = c;
  c.on('open', () => { if (conn !== c) return; joined = true; c.send({ t:'hello', token }); });
  c.on('data', onMsg);
  c.on('close', () => { if (conn === c){ conn = null; again('LOST THE TV. RECONNECTING...'); } });
  // no answer in 12 s (phone and TV can't reach each other directly, and no relay worked)
  setTimeout(() => { if (conn === c && !c.open){ try { c.close(); } catch (e) {} conn = null; again('STILL TRYING TO REACH THE TV...'); } }, 12000);
}
function send(m){ if (conn && conn.open) try { conn.send(m); } catch (e) {} }

// ---------- messages from the TV ----------
function onMsg(m){
  if (!m || typeof m !== 'object') return;
  if (m.t === 'pong'){ rtt = Date.now() - m.ts; $('lat').textContent = rtt + ' MS'; return; }
  if (m.t === 'goto' && m.page === 'bet') return location.replace('../betnight/pad.html?room=' + code + COUCH.passThrough()); // the code belongs to a bet night (betnight/)
  if (m.t === 'full') return wait('THE ROOM IS FULL', 'WAIT FOR THE NEXT ONE');
  if (m.t === 'seat'){ me = m; fighters = m.fighters; const t = $('tag'); t.style.display = 'block'; t.style.background = m.color; t.textContent = 'P' + (m.seat + 1); return; }
  if (m.t === 'lobby'){ lobby = m; hostMode = m.mode; if (fighters[m.k]){ $('who').textContent = fighters[m.k].name; $('who').style.color = me ? me.color : '#fff'; } if (hostMode === 'lobby'){ pick = m.k; drawPick(); show('pickv'); } else if (hostMode === 'intro' || hostMode === 'fight'){ show('padv'); } return; }
  if (m.t === 'fight'){ hostMode = 'intro'; const d = fighters[pick]; $('who').textContent = d ? d.name : ''; $('who').style.color = me ? me.color : '#fff'; $('msg').textContent = ''; show('padv'); return; }
  if (m.t === 'st'){
    if (m.mode !== hostMode){ hostMode = m.mode;
      if (hostMode === 'champ'){ $('endMsg').textContent = m.win ? 'YOU WIN! YOU RULE CHICAGO' : m.winner ? m.winner + ' WINS' : 'NOBODY WINS'; show('endv'); }
      else if (hostMode === 'intro' || hostMode === 'fight') show('padv'); }
    $('hp').firstChild.style.width = Math.round(100 * m.hp / m.max) + '%';
    $('meter').firstChild.style.width = Math.min(100, m.meter) + '%';
    $('bS').classList.toggle('ready', m.meter >= 100);
    $('bD').classList.toggle('cool', !!m.dash);
    $('msg').textContent = m.out && hostMode === 'fight' ? 'YOU\'RE OUT! WATCH THE TV' : '';
  }
}
setInterval(() => send({ t:'ping', ts:Date.now() }), 2000);

// ---------- fighter picker ----------
function drawPick(){
  const d = fighters[pick] || { name:'?', tag:'', special:'', color:'#fff' }, taken = lobby && lobby.taken.includes(pick);
  $('fname').textContent = d.name; $('ftag').textContent = d.tag; $('fspec').textContent = d.special;
  $('card').style.borderColor = me ? me.color : '#fff';
  $('taken').textContent = taken && !(lobby && lobby.locked) ? 'SOMEONE ALREADY HAS THIS FIGHTER' : '';
  const locked = lobby && lobby.locked;
  $('pickv').classList.toggle('locked', !!locked);
  drawNames(locked); drawStage(locked); $('pickTop').textContent = locked ? '\u00a0' : 'PICK YOUR FIGHTER'; // the P1 tag sits up there
  $('lockBtn').textContent = locked ? 'CHANGE' : 'LOCK IN'; $('lockBtn').disabled = !locked && taken;
  $('prev').disabled = $('next').disabled = !!locked;
  $('size').style.display = locked && lobby.size ? 'flex' : 'none';
  if (lobby && lobby.size){ const cpu = lobby.size - lobby.players; $('szN').textContent = lobby.size + ' FIGHT'; $('szSub').textContent = cpu > 0 ? `(${cpu} RANDOM CPU)` : '(NO CPU)';
    $('szDown').disabled = lobby.size <= Math.max(2, lobby.players); $('szUp').disabled = lobby.size >= lobby.maxSize; }
  const early = lobby && !lobby.canStart && lobby.someReady && locked; if (!early) sure = 0; // someone is still picking: START needs two taps
  $('startBtn').disabled = !(lobby && (lobby.canStart || early)); $('startBtn').textContent = !early ? 'START' : sure ? 'SURE?' : 'START ANYWAY';
  $('pickMsg').textContent = lobby ? (lobby.canStart ? 'EVERYONE\'S READY. ANYONE CAN START.' : locked ? 'WAITING FOR THE OTHERS TO LOCK IN (' + lobby.players + ' HERE)' : '') : '';
}
// a big roster gets a tap-to-pick name grid under the card, so nobody has to arrow through a dozen fighters.
// Same places as on the TV's fighter select: a couple per column (me.cols), and past 7 columns a tall MORE button
// that turns to the next page (and moves your pick there).
function drawNames(locked){
  const box = $('names'); if (fighters.length <= 6 || locked){ box.innerHTML = ''; box.dataset.page = ''; return; }
  const cols = (me && me.cols) || fighters.map((_, i) => i).filter(i => i % 2 === 0).map(i => [i, i + 1].filter(k => k < fighters.length));
  const per = cols.length > 7 ? 6 : 7, pages = Math.ceil(cols.length / per), page = Math.floor(Math.max(0, cols.findIndex(c => c.includes(pick))) / per), key = page + '/' + fighters.length;
  if (box.dataset.page !== key){ box.dataset.page = key; box.innerHTML = '';
    const here = cols.slice(page * per, (page + 1) * per); box.style.gridTemplateColumns = `repeat(${pages > 1 ? 7 : here.length},1fr)`;
    const add = (label, col, row, fn) => { const b = document.createElement('button'); b.innerHTML = label; b.style.gridColumn = col; b.style.gridRow = row; b.addEventListener('click', fn); box.append(b); return b; };
    here.forEach((c, x) => c.forEach((k, y) => { const b = add('', x + 1, y + 1, () => step(k - pick)); b.textContent = fighters[k].name; b.dataset.k = k; }));
    if (pages > 1){ const next = (page + 1) % pages, rest = cols.slice((page + 1) * per).flat().length;
      add(next ? `MORE<b>+${rest} &gt;</b>` : 'BACK TO<b>&lt; PAGE 1</b>', 7, '1 / 3', () => step(cols[next * per][0] - pick)).className = 'more'; } }
  [...box.children].forEach(b => { if (b.dataset.k == null) return; const k = +b.dataset.k; b.classList.toggle('on', k === pick); b.classList.toggle('gone', !!(lobby && lobby.taken.includes(k))); });
}
// the stage everyone will fight on: any locked-in phone can change it, the last change wins
function drawStage(locked){
  const list = (me && me.stages) || []; $('stage').style.display = locked && list.length ? 'flex' : 'none'; if (!locked || !list.length) return;
  const st = list[lobby.stage]; $('stName').textContent = st ? st.name : 'RANDOM'; $('stCard').style.backgroundImage = st && st.img ? `url("../${st.img}")` : 'none';
}
function stageStep(d){ if (!lobby || !lobby.locked) return; const n = me.stages.length + 1; lobby.stage = (lobby.stage + 1 + d + n) % n - 1; drawStage(true); send({ t:'stage', k:lobby.stage }); buzz(8); }
$('stPrev').addEventListener('click', () => stageStep(-1));
$('stNext').addEventListener('click', () => stageStep(1));
const sizeStep = d => { if (lobby && lobby.locked) send({ t:'size', n:lobby.size + d }); buzz(8); };
$('szDown').addEventListener('click', () => sizeStep(-1));
$('szUp').addEventListener('click', () => sizeStep(1));
function step(d){ if (lobby && lobby.locked) return; pick = (pick + d + fighters.length) % fighters.length; send({ t:'pick', k:pick }); drawPick(); buzz(8); }
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('lockBtn').addEventListener('click', () => { send({ t:'lock', on:!(lobby && lobby.locked) }); buzz(15); fullscreen(); });
$('startBtn').addEventListener('click', () => { if (lobby && !lobby.canStart && !sure){ sure = setTimeout(() => { sure = 0; drawPick(); }, 3000); drawPick(); buzz(8); return; }
  clearTimeout(sure); send({ t:'start', now:!!sure }); sure = 0; buzz(15); fullscreen(); });
$('againBtn').addEventListener('click', () => send({ t:'again' }));
$('lobbyBtn').addEventListener('click', () => send({ t:'lobby' }));

// ---------- the pad ----------
const STICK_R = 46; let stick = null, sent = { mx:0, my:0 };
const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
zone.addEventListener('pointerdown', e => { e.preventDefault(); zone.setPointerCapture(e.pointerId); const p = ZOOMLOCK.point(e); stick = { id:e.pointerId, x:p.x, y:p.y };
  base.style.display = 'block'; placeBase(); $('stickHint').style.display = 'none'; moveStick(e); });
zone.addEventListener('pointermove', e => { if (stick && e.pointerId === stick.id) moveStick(e); });
const endStick = e => { if (stick && e.pointerId === stick.id){ stick = null; base.style.display = 'none'; knob.style.transform = ''; sendPad(0, 0); } };
zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);
// the ring sits inside the stick zone, which starts partway down the screen
function placeBase(){ base.style.left = stick.x - zone.offsetLeft + 'px'; base.style.top = stick.y - zone.offsetTop + 'px'; }
function moveStick(e){
  const p = ZOOMLOCK.point(e); let dx = p.x - stick.x, dy = p.y - stick.y; const d = Math.hypot(dx, dy);
  if (d > STICK_R){ const k = (d - STICK_R) / d; stick.x += dx * k; stick.y += dy * k; dx = p.x - stick.x; dy = p.y - stick.y; placeBase(); }
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  const nx = dx / STICK_R, ny = dy / STICK_R;
  sendPad(Math.abs(nx) > 0.28 ? clamp(nx * 1.25, -1, 1) : 0, Math.abs(ny) > 0.28 ? clamp(ny * 1.25, -1, 1) : 0);
}
// only send when the stick really changed (rounded to 0.1), so the link stays quiet
function sendPad(mx, my){ mx = Math.round(mx * 10) / 10; my = Math.round(my * 10) / 10; if (mx === sent.mx && my === sent.my) return; sent = { mx, my }; send({ t:'pad', mx, my }); }
document.querySelectorAll('.btn').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); send({ t:'b', b:b.dataset.b, ts:Date.now() }); buzz(10); });
  const up = () => b.classList.remove('down'); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
});
document.addEventListener('touchmove', e => { if (!$('joinv').classList.contains('on')) e.preventDefault(); }, { passive:false });
function buzz(ms){ try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
function fullscreen(){ const el = document.documentElement;
  try { const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI:'hide' }); if (p && p.then) p.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch (e) {} }
// keep the phone's screen awake while you play (where the browser allows it)
let wake = null;
async function keepAwake(){ try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} }
addEventListener('pointerdown', keepAwake);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible'){ keepAwake(); if (code && !conn) connect(); } });

addEventListener('pagehide', () => { if (conn) try { conn.close(); } catch (e) {} });

window.__pad = { press:b => send({ t:'b', b, ts:Date.now() }), stick:(mx, my) => sendPad(mx, my), send, get rtt(){ return rtt; }, get mode(){ return hostMode; }, get me(){ return me; } };
if (code) connect(); else askCode();
