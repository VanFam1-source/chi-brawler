"use strict";
// ============================================================
//  CHI BRAWLERS COUCH MODE: the TV / laptop side.
//  Loads after the normal game (js/*.js) and reuses its fight rules
//  and drawing. What it changes:
//   - opens a room (code + QR) that phones join as controllers
//   - each phone's stick and buttons drive one fighter (FX.pad / press)
//   - computer fighters fill the seats nobody took
//   - the whole 480 px arena is on screen at once (no scrolling camera)
//   - its own lobby, top bar and winner screen
//  The normal game at the site root doesn't load this file.
// ============================================================
const room = {
  code: null, peer: null, status: 'connecting',
  seats: [],            // room seats by number (P1 = 0): { token, conn, connected, k, locked, pad:{mx,my} }
  probes: [],           // press-to-move timing (see measure() below)
  log: [],
};
const $ = id => document.getElementById(id);
// how many fight: 2 to 8, picked in the lobby on the TV or on any phone, remembered on this TV. Random computer fighters
// take the spots no phone is in; more phones than that and everyone still plays.
let fightSize = 4;
try { const n = +(COUCH.params.get('fill') || localStorage.getItem('cb_couch_size')); if (n >= 2 && n <= COUCH.MAX_HUMANS) fightSize = Math.round(n); } catch (e) {}
const sizeNow = () => Math.max(fightSize, humansReady().length);
function setSize(n){ if (!Number.isInteger(n) || n < 2 || n > COUCH.MAX_HUMANS || n < humansReady().length) return;
  fightSize = n; try { localStorage.setItem('cb_couch_size', n); } catch (e) {} sfx('select'); lobbyChanged(); }
function seatName(n){ return 'P' + (n + 1); }

// ---------- the room ----------
function openRoom(){
  room.code = COUCH.params.get('room') || COUCH.makeCode();
  room.status = 'connecting'; drawLobby();
  const peer = new Peer(COUCH.PREFIX + room.code, COUCH.peerOptions());
  room.peer = peer;
  peer.on('open', () => { room.status = 'open'; drawLobby(); });
  peer.on('connection', conn => { conn.on('data', m => onMsg(conn, m)); conn.on('close', () => onClose(conn)); conn.on('error', () => onClose(conn)); });
  peer.on('disconnected', () => { room.status = 'reconnecting'; drawLobby(); setTimeout(() => { if (!peer.destroyed) try { peer.reconnect(); } catch (e) {} }, 2000); });
  peer.on('error', e => {
    room.log.push(String(e.type));
    if (e.type === 'unavailable-id'){ peer.destroy(); COUCH.params.delete('room'); return openRoom(); } // code already in use somewhere: roll a new one
    if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(e.type)){
      room.status = e.type === 'browser-incompatible' ? 'nowebrtc' : 'down'; drawLobby();
      if (e.type !== 'browser-incompatible') setTimeout(() => { if (room.status === 'down'){ try { peer.destroy(); } catch (x) {} openRoom(); } }, 5000);
    }
  });
}
function send(seat, m){ if (seat && seat.conn && seat.connected) try { seat.conn.send(m); } catch (e) {} }
function broadcast(m){ room.seats.forEach(s => send(s, m)); }

function onMsg(conn, m){
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ping'){ const s = room.seats.find(o => o.conn === conn); if (s) s.seen = Date.now(); try { conn.send({ t:'pong', ts:m.ts }); } catch (e) {} return; }
  if (m.t === 'hello' && m.app === 'bet'){ try { conn.send({ t:'goto', page:'couch' }); } catch (e) {} return; } // a bet night phone typed our code
  if (m.t === 'hello') return join(conn, String(m.token || ''));
  const n = room.seats.findIndex(s => s.conn === conn); const s = room.seats[n];
  if (!s) return;
  s.seen = Date.now();
  if (m.t === 'pad'){ s.pad.mx = clamp(+m.mx || 0, -1, 1); s.pad.my = clamp(+m.my || 0, -1, 1); return; }
  if (m.t === 'b'){ const f = fighterOf(n); if (f && f.isPlayer && mode === 'fight' && !paused && 'PDJS'.includes(m.b)){ press(f, m.b); room.probes.push({ f, sent:+m.ts, recv:Date.now(), st:f.state, ft:f.t, steps:0 }); } return; }
  if (m.t === 'pick' && !s.locked){ s.k = ((+m.k % FIGHTERS.length) + FIGHTERS.length) % FIGHTERS.length; sfx('select'); return lobbyChanged(); }
  if (m.t === 'lock'){
    if (m.on && s.k >= 0 && !room.seats.some(o => o !== s && o.connected && o.locked && o.k === s.k)){ s.locked = true; FX.sfx('lock'); }
    else if (!m.on) s.locked = false;
    return lobbyChanged();
  }
  if (m.t === 'stage' && mode === 'lobby') return chooseStage(+m.k);
  if (m.t === 'size' && mode === 'lobby') return setSize(+m.n);
  if (m.t === 'start' && (m.now ? someReady() : canStart())) return startCouch();
  if (m.t === 'again' && mode === 'champ' && modeT > 60) return startCouch(true);
  if (m.t === 'lobby' && (mode === 'champ' || mode === 'lobby')) return backToLobby();
}
function join(conn, token){
  // same phone coming back (screen locked, Wi-Fi blip): give it its old seat
  let n = token ? room.seats.findIndex(s => s.token === token) : -1;
  if (n < 0){
    n = room.seats.findIndex(s => !s.connected && !s.token); // a freed seat
    if (n < 0) n = room.seats.findIndex(s => !s.connected && mode === 'lobby'); // a phone that left while we're in the lobby
    if (n < 0 && room.seats.length < COUCH.MAX_HUMANS) n = room.seats.push({}) - 1;
    if (n < 0){ try { conn.send({ t:'full' }); } catch (e) {} return; }
    const free = FIGHTERS.findIndex((_, i) => !room.seats.some(o => o.connected && o.locked && o.k === i));
    room.seats[n] = { token, k:Math.max(0, free), locked:false, pad:{ mx:0, my:0 } };
  }
  const s = room.seats[n];
  if (s.conn && s.conn !== conn) try { s.conn.close(); } catch (e) {}
  s.conn = conn; s.connected = true; s.pad = { mx:0, my:0 }; s.seen = Date.now();
  const f = fighterOf(n); if (f && f.hp > 0 && mode !== 'lobby') f.isPlayer = true; // back in control of his fighter
  send(s, { t:'seat', seat:n, color:COUCH.SEAT_COLORS[n], fighters:FIGHTERS.map(d => ({ name:d.name, tag:d.tag, color:d.top, special:d.special })),
    cols:rosterCols(), stages:STAGES.map(st => ({ name:st.name, img:st.img || '', tint:st.tint })) });
  FX.sfx('ready'); lobbyChanged();
}
function onClose(conn){
  const n = room.seats.findIndex(s => s.conn === conn); if (n < 0) return;
  const s = room.seats[n]; s.connected = false; s.conn = null; s.pad = { mx:0, my:0 };
  const f = fighterOf(n); if (f) f.isPlayer = false; // the computer takes over his fighter until he's back
  if (mode === 'lobby') s.locked = false;
  lobbyChanged();
}

// phones ping every 2 s; one silent for 6 s (screen locked, walked out of Wi-Fi) is treated as gone right away
// instead of waiting for WebRTC to notice, which can take 15-30 s
setInterval(() => { const now = Date.now(); room.seats.forEach(s => { if (s.connected && now - (s.seen || now) > 6000){ const c = s.conn; onClose(c); try { c.close(); } catch (e) {} } }); }, 1000);

// ---------- lobby ----------
// the stage for the next fight, shared by everyone: any phone (or Left / Right here) changes it, the last change wins.
// -1 = RANDOM. Nobody touched it yet: the first fight is at Lou's and random after that, as before.
let stageTouched = false; stagePick = 0;
function chooseStage(k){ if (!Number.isInteger(k)) return; const n = STAGES.length + 1; stagePick = ((k + 1) % n + n) % n - 1; stageTouched = true; sfx('select'); lobbyChanged(); }
function drawStage(){
  const st = STAGES[stagePick], c = $('stagePic'), g = c.getContext('2d');
  $('stageName').textContent = st ? st.name : 'RANDOM';
  g.imageSmoothingEnabled = false; g.fillStyle = '#4a2a78'; g.fillRect(0, 0, c.width, c.height);
  if (st){ const a = stageArt[stagePick]; g.drawImage(a.painted || a.near, 90, 0, 300, 112, 0, 0, c.width, c.height);
    if (st.img && !a.painted) setTimeout(() => { if (mode === 'lobby') drawStage(); }, 400); } // its picture is still loading
  else drawText(g, '?', c.width / 2 - 9, 13, '#ffd447', 6);
}
let startAsk = false; // Enter was pressed once while somebody is still picking
function humansReady(){ return room.seats.filter(s => s.connected); }
function canStart(){ const c = humansReady(); return mode === 'lobby' && c.length > 0 && c.every(s => s.locked); }
// somebody is still picking (or put the phone down): the rest can start anyway, and he fights as whoever is on his screen
function someReady(){ return mode === 'lobby' && humansReady().some(s => s.locked); }
function lobbyChanged(){
  const used = room.seats.map((s, n) => s.connected && s.locked ? s.k : -1);
  room.seats.forEach((s, n) => send(s, { t:'lobby', mode, k:s.k, locked:!!s.locked, taken:used.filter((k, i) => k >= 0 && i !== n), canStart:canStart(), someReady:someReady(), size:sizeNow(), maxSize:COUCH.MAX_HUMANS, stage:stagePick, players:humansReady().length }));
  drawLobby();
}
function drawLobby(){
  const box = $('lobby'); box.style.display = mode === 'lobby' ? 'flex' : 'none';
  if (mode !== 'lobby') return;
  const url = location.origin + location.pathname.replace(/couch\/(index\.html)?$/, '') + 'couch/pad.html?room=' + room.code + COUCH.passThrough();
  $('code').textContent = room.code || '....';
  $('url').textContent = location.host + location.pathname.replace(/couch\/(index\.html)?$/, '') + 'join';
  const st = { connecting:'OPENING THE ROOM...', open:'', reconnecting:'RECONNECTING TO THE ROOM SERVICE...', down:'CAN\'T REACH THE ROOM SERVICE (0.PEERJS.COM). RETRYING...', nowebrtc:'THIS BROWSER CAN\'T HOST. TRY CHROME OR SAFARI.' }[room.status];
  $('status').textContent = st; $('status').style.display = st ? 'block' : 'none';
  if (room.code && $('qr').dataset.url !== url){ $('qr').dataset.url = url;
    const q = qrcode(0, 'M'); q.addData(url); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize:6, margin:2, scalable:true }); }
  const cards = [], size = sizeNow(); let cpus = size - humansReady().length;
  for (let n = 0; n < COUCH.MAX_HUMANS; n++){
    const s = room.seats[n], col = COUCH.SEAT_COLORS[n];
    let body;
    if (!s || (!s.connected && !s.token)) body = cpus-- > 0 ? `<div class="nm dim">CPU</div><div class="sub dim">RANDOM FIGHTER<br>OR SCAN TO JOIN</div>` : `<div class="nm dim">OPEN</div><div class="sub dim">SCAN TO JOIN</div>`;
    else if (!s.connected) body = `<div class="nm dim">${FIGHTERS[s.k] ? FIGHTERS[s.k].name : '?'}</div><div class="sub dim">PHONE AWAY...</div>`;
    else body = `<div class="nm">${FIGHTERS[s.k].name}</div><div class="sub ${s.locked ? 'rdy' : ''}">${s.locked ? 'READY!' : 'PICKING...'}</div>`;
    cards.push(`<div class="seat" style="border-color:${col}"><div class="pn" style="background:${col}">${seatName(n)}</div>${body}</div>`);
  }
  $('seats').innerHTML = cards.join('');
  const c = humansReady();
  $('hint').textContent = !c.length ? 'WAITING FOR PHONES' : canStart() ? 'EVERYONE\'S READY: PRESS START ON ANY PHONE (OR ENTER HERE)' : someReady() ? 'WAITING FOR ' + room.seats.map((s, n) => s.connected && !s.locked ? seatName(n) : '').filter(Boolean).join(' ') + (startAsk ? ': ENTER AGAIN TO START ANYWAY' : '') : 'LOCK IN YOUR FIGHTER ON YOUR PHONE';
  drawStage();
  const btns = []; for (let n = 2; n <= COUCH.MAX_HUMANS; n++) btns.push(`<button data-n="${n}" class="${n === size ? 'on' : ''}"${n < c.length ? ' disabled' : ''}>${n}</button>`);
  $('size').innerHTML = '<span class="lbl">HOW MANY FIGHT</span>' + btns.join('');
  const cpu = size - c.length; $('sizeSub').textContent = c.length ? `${c.length} ON PHONES${cpu > 0 ? ` + ${cpu} RANDOM CPU` : ', NO CPU'}. CHANGE IT ON ANY PHONE, OR KEYS 2-8 HERE` : 'RANDOM CPU FIGHTERS FILL THE EMPTY SPOTS. KEYS 2-8';
  $('diff').textContent = 'CPU FIGHTERS: ' + ['EASY', 'NORMAL', 'HARD'][diff] + '  (UP / DOWN KEYS)';
}

// ---------- fights ----------
function startCouch(rematch){
  const humans = room.seats.map((s, n) => ({ s, n })).filter(o => o.s.connected);
  if (!humans.length) return backToLobby();
  // somebody who joined mid-fight never locked in: if his fighter is taken, he gets one nobody has
  const used = new Set();
  for (const o of [...humans].sort((a, b) => !!b.s.locked - !!a.s.locked)){
    if (used.has(o.s.k)) o.s.k = FIGHTERS.findIndex((_, i) => !used.has(i) && !humans.some(h => h.s.k === i));
    used.add(o.s.k); }
  // fight seats: humans first, then computer fighters with the friends nobody picked
  seats = humans.map(o => ({ k:o.s.k, human:true, owner:o.n }));
  // with six in the roster, the computer fighters are drawn at random from the friends nobody picked
  const free = FIGHTERS.map((_, i) => i).filter(i => !used.has(i));
  for (let i = free.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
  for (const i of free) if (seats.length < Math.min(sizeNow(), FIGHTERS.length)) seats.push({ k:i, human:false, owner:-1 });
  room.probes = [];
  startRun(stageFor(), false);
  if (!stageTouched) stagePick = -1; // first fight of the night is at Lou's, then random until somebody picks a stage
  broadcast({ t:'fight' }); lobbyChanged(); // the second message tells each phone who he ended up as
}
function backToLobby(){ mode = 'lobby'; modeT = 0; seats = null; fighters = []; room.seats.forEach(s => { s.locked = false; }); FX.song(MENU_SONG); lobbyChanged(); }
function fighterOf(n){ if (!seats) return null; const i = seats.findIndex(x => x.owner === n); return i >= 0 ? fighters[i] : null; }

// sticks: each human fighter reads his own phone's stick
FX.pad = f => { const o = seats && seats[f.seat]; const s = o && room.seats[o.owner]; return s && s.connected ? s.pad : { mx:0, my:0 }; };

// tell each phone how his fighter is doing (health, meter, dash ready), 10 times a second
setInterval(() => {
  if (!seats) return;
  seats.forEach((o, i) => { if (o.owner < 0) return; const f = fighters[i]; if (!f) return;
    send(room.seats[o.owner], { t:'st', mode, hp:f.hp, max:f.maxHp, meter:Math.round(f.meter), dash:f.dashCd > 0, out:f.hp <= 0,
      win: mode === 'champ' ? (winner === f ? 1 : 0) : null, winner: mode === 'champ' && winner ? winner.def.name : null }); });
}, 100);

// ---------- press-to-move timing ----------
// For each button press from a phone: when the phone sent it, when the TV got it, and the first
// game tick where the fighter visibly started the move. Read with __couch.delays().
function measure(){
  for (const p of room.probes){ if (p.done) continue; p.steps++;
    if (p.f.state !== p.st || p.f.t < p.ft){ p.applied = Date.now(); p.done = true; }
    else if (p.steps > 30) p.done = true; }
  if (room.probes.length > 400) room.probes.splice(0, 200);
}
const simStep = step;
step = function(){ simStep(); if (mode === 'fight') measure(); };

// ---------- screen ----------
// the whole arena (480 px) on the big screen, no scrolling camera
function couchResize(){
  const vw = innerWidth, vh = innerHeight; W = STAGE_W;
  cv.width = W; cv.height = H; SCALE = Math.min(vw / W, vh / H);
  cv.style.width = (W * SCALE) + 'px'; cv.style.height = (H * SCALE) + 'px';
  cv.style.left = ((vw - W * SCALE) / 2) + 'px'; cv.style.top = ((vh - H * SCALE) / 2) + 'px';
  ctx.imageSmoothingEnabled = false;
}
$('size').addEventListener('click', e => { const n = e.target.dataset && +e.target.dataset.n; if (n) setSize(n); });
addEventListener('resize', couchResize); couchResize();
syncControls = () => {}; // no on-screen buttons on the TV
const gameRender = render;
render = function(){
  if (mode === 'lobby'){ ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0714'; ctx.fillRect(0, 0, W, H);
    if (titleReady) ctx.drawImage(titleArt, 0, 0); ctx.fillStyle = 'rgba(11,7,20,.7)'; ctx.fillRect(0, 0, W, H); return; }
  gameRender();
};
function ownerOf(f){ const o = seats && seats[f.seat]; return o ? o.owner : -1; }
// five or more: a ring in the seat's color under every human, drawn on the floor so it shows in a pile-up
seatRing = (f, c) => {
  if (fighters.length < 5 || f.hp <= 0) return; const n = ownerOf(f); if (n < 0) return;
  const rx = f.def.hw + 6; ctx.strokeStyle = COUCH.SEAT_COLORS[n]; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(Math.round(f.x - c), Math.round(f.y), rx, 5, 0, 0, Math.PI * 2); ctx.stroke();
};
renderHUD = function(){
  // up to four: one row of panels. Five to eight: two rows, so names and bars stay as big as they are with four
  const many = fighters.length, cols = many > 4 ? Math.ceil(many / 2) : many, sw = Math.floor(W / cols);
  fighters.forEach((f, k) => {
    const x = 3 + (k % cols) * sw, top = Math.floor(k / cols) * 20, out = f.hp <= 0, n = ownerOf(f), col = n >= 0 ? COUCH.SEAT_COLORS[n] : '#9a8aa8';
    headIcon(f.def, x, top + 2);
    const tag = n >= 0 ? (f.isPlayer ? seatName(n) : seatName(n) + '?') : 'CPU';
    text(tag, x + 18, top + 3, col); text(f.def.name, x + 18 + textW(tag) + 4, top + 3, out ? '#666' : '#fff');
    bar(x + 18, top + 10, sw - 24, 4, f.hp / f.maxHp, f.lagHp / f.maxHp, n >= 0 ? col : '#ff5a5a');
    if (out) text('OUT', x + 18 + (sw - 24) / 2, top + 9, '#ff3b3b', 1, 'center');
    bar(x + 18, top + 16, sw - 24, 2, f.meter / 100, 0, f.meter >= 100 ? (gt % 10 < 5 ? '#ffd447' : '#ffb000') : '#8a6ad0');
    // a colored tag over each human's head so everyone can find himself
    if (n >= 0 && !out){ const hx = Math.round(f.x - cam), hy = Math.max(many > 4 ? 48 : -99, Math.round(f.y - f.z - f.def.h * (f.hulk > 0 ? 1.35 : 1) - 12));
      ctx.fillStyle = col; ctx.fillRect(hx - 2, hy + 7, 5, 2); ctx.fillRect(hx - 1, hy + 9, 3, 1); ctx.fillRect(hx, hy + 10, 1, 1);
      text(seatName(n), hx, hy - 6, col, 2, 'center'); }
  });
};
const gameOverlay = renderOverlay;
renderOverlay = function(){
  if (mode === 'intro') return gameOverlay();
  if (mode === 'fight' && endT > 0) text('K.O.!', W / 2, 64, '#ffd447', 4, 'center');
  if (mode === 'champ'){
    ctx.fillStyle = 'rgba(10,4,20,.5)'; ctx.fillRect(0, 30, W, 80);
    const n = winner ? ownerOf(winner) : -1;
    text(winner ? winner.def.name + ' WINS!' : 'NOBODY LEFT STANDING!', W / 2, 40, gt % 10 < 5 ? '#ffd447' : '#fff', 4, 'center');
    text(winner ? (n >= 0 ? seatName(n) + ' RULES CHICAGO' : 'THE COMPUTER RULES CHICAGO') : 'DRAW', W / 2, 68, n >= 0 ? COUCH.SEAT_COLORS[n] : '#fff', 1, 'center');
    if (modeT > 60){ text('PHONES: REMATCH OR NEW PICKS', W / 2, 86, '#fff', 1, 'center'); text('X ON THIS KEYBOARD: MAIN MENU', W / 2, 96, '#bfe0ff', 1, 'center'); }
  }
  if (paused){ ctx.fillStyle = 'rgba(10,4,20,.75)'; ctx.fillRect(0, 0, W, H); text('PAUSED', W / 2, 60, '#fff', 4, 'center'); text('P TO RESUME', W / 2, 96, '#bbb', 1, 'center'); }
};

// back to the game's title hub (Brandon's ask 12-18): X, or Esc in the lobby, or the MAIN MENU link
function toMenu(){ location.href = './?menu'; }
document.getElementById('menuLink')?.addEventListener('click', toMenu);
// TV keyboard: Enter starts / rematches, Esc back to the lobby, X main menu, P pause, M sound, F frame rate.
// Caught before the normal game's keys so a key press never moves a fighter.
addEventListener('keydown', e => {
  e.stopImmediatePropagation(); initAudio(); if (e.repeat) return;
  if ((e.code === 'Escape' && mode === 'lobby') || (e.code === 'KeyX' && (mode === 'lobby' || mode === 'champ'))) return toMenu();
  if (mode === 'lobby'){
    if (e.code === 'Enter'){ if (canStart() || (startAsk && someReady())) startCouch(); else if (someReady()){ startAsk = true; drawLobby(); setTimeout(() => { startAsk = false; drawLobby(); }, 3000); } }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown'){ setDiff((diff + (e.code === 'ArrowUp' ? 2 : 1)) % 3); sfx('select'); drawLobby(); }
    if (/^(Digit|Numpad)[2-8]$/.test(e.code)) setSize(+e.code.slice(-1));
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') chooseStage(stagePick + (e.code === 'ArrowLeft' ? -1 : 1));
  } else if (mode === 'champ'){
    if (e.code === 'Enter' && modeT > 60) startCouch(true);
    if (e.code === 'Escape') backToLobby();
  } else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyM') setMuted(!muted);
  if (e.code === 'KeyF') toggleFps();
  $('sound').style.display = 'none';
}, true);
addEventListener('pointerdown', () => { initAudio(); $('sound').style.display = 'none'; }, true);

// test hook (tests/couch-test.js)
window.__couch = { room, get mode(){ return mode; }, get fighters(){ return fighters; }, get seats(){ return seats; },
  delays: () => room.probes.filter(p => p.applied).map(p => ({ net:p.recv - p.sent, total:p.applied - p.sent })) };

mode = 'lobby'; modeT = 0;
openRoom();
