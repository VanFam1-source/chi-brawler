"use strict";
// ============================================================
//  CHI BRAWLERS BET NIGHT: the TV / laptop side. PLAY MONEY ONLY.
//  Three computer-only brawls. Friends join by room code (same kind
//  of room as couch mode), bet from their phones, most money wins.
//  This page owns the truth: every bankroll, bet and price lives
//  here; phones only ask. bet/ring.js runs the fight, bet/book.js
//  prices and settles, bet/oddsroom.js works out the odds.
//
//  phase: lobby -> odds -> bets -> fight -> res -> (odds ... ) -> final
// ============================================================
const $ = id => document.getElementById(id);
const ROUNDS = 3, START_BANK = 100, MIN_BET = 5, MAX_BETS = 3, LOAN = 20;
const BET_SECS = +(COUCH.params.get('secs') || 75), RES_SECS = 30, MORE_SECS = 30;
const MAX_PLAYERS = 12, COLORS = [...COUCH.SEAT_COLORS.slice(0, 6), '#7ff0e0', '#ff9ad8', '#c8e04a', '#b8b8ff', '#e0b088', '#f0f0f0'];
const SAVE = 'cb_betnight', SAVE_FOR = 30 * 60e3; // a reloaded TV page picks the game back up for half an hour
const LABEL = { ...BOOK.LABEL, tri:'1-2-3' };
const NAME = id => FIGHTERS.find(f => f.id === id).name;
const room = { code:null, peer:null, status:'connecting', tries:0 };
let players = []; // { token, name, color, conn, connected, seen, bank, bets:[], done, loans, back }
const deal = BOOK.dealer(FIGHTERS.map(f => f.id));
let phase = 'lobby', round = 0, card = null, px = null, job = null, nextJob = null, deadline = 0, result = null, fightTicks = 0, over = false, fast = false;

// ---------- the room ----------
function openRoom(){
  room.code = room.code || COUCH.params.get('room') || COUCH.makeCode();
  room.status = 'connecting'; draw();
  const peer = room.peer = new Peer(COUCH.PREFIX + room.code, COUCH.peerOptions());
  const retry = ms => { try { peer.destroy(); } catch (e) {} setTimeout(() => { if (room.peer === peer) openRoom(); }, ms); };
  peer.on('open', () => { room.status = 'open'; room.tries = 0; draw(); });
  peer.on('connection', c => { c.on('data', m => onMsg(c, m)); c.on('close', () => onClose(c)); c.on('error', () => onClose(c)); });
  peer.on('disconnected', () => { if (peer.destroyed) return; room.status = 'reconnecting'; draw(); setTimeout(() => { if (!peer.destroyed) try { peer.reconnect(); } catch (e) {} }, 2000); });
  peer.on('error', e => {
    if (e.type === 'unavailable-id'){ // after a reload the room service can hold our own code for a moment: keep asking, then roll a new one
      if (!players.length || ++room.tries > 15){ room.code = null; COUCH.params.delete('room'); room.tries = 0; }
      return retry(room.code ? 2000 : 0);
    }
    if (e.type === 'browser-incompatible'){ room.status = 'nowebrtc'; return draw(); }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !peer.open && ![...players].some(p => p.connected)){ room.status = 'down'; draw(); retry(5000); }
  });
}
addEventListener('pagehide', () => { try { room.peer.destroy(); } catch (e) {} });
const cleanName = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 8);
const send = (p, m) => { if (p.connected && p.conn) try { p.conn.send(m); } catch (e) {} };
const here = () => players.filter(p => p.connected);
const host = () => here()[0]; // the first phone still here gets the START / NEXT buttons

function onMsg(conn, m){
  if (!m || typeof m !== 'object') return;
  const p = players.find(o => o.conn === conn);
  if (p) p.seen = Date.now();
  if (m.t === 'ping'){ try { conn.send({ t:'pong', ts:m.ts }); } catch (e) {} return; }
  if (m.t === 'hello') return m.app === 'bet' ? join(conn, m) : void conn.send({ t:'goto', page:'bet' }); // a couch controller page typed our code
  if (!p) return;
  if (m.t === 'bet') placeBet(p, m);
  else if (m.t === 'unbet' && phase === 'bets' && !p.done && p.bets[m.i]){ p.bank += p.bets[m.i].stake; p.bets.splice(m.i, 1); }
  else if (m.t === 'done' && phase === 'bets'){ p.done = !!m.on; if (p.done) FX.sfx('lock'); }
  else if (m.t === 'next' && p === host() && m.phase === phase) return advance(); // phase check: a double tap can't skip two screens
  else if (m.t === 'more' && p === host()) return moreTime();
  changed();
}
function join(conn, m){
  const token = String(m.token || '').slice(0, 40), name = cleanName(m.name) || 'PLAYER';
  let p = players.find(o => o.token === token);
  if (!p){
    if (players.length >= MAX_PLAYERS){ const gone = phase === 'lobby' && !round ? players.findIndex(o => !o.connected) : -1; if (gone >= 0) players.splice(gone, 1); }
    if (players.length >= MAX_PLAYERS){ conn.send({ t:'full' }); return; }
    p = { token, color:COLORS.find(c => !players.some(o => o.color === c)), bank:START_BANK, bets:[], done:false, loans:0, back:0 };
    players.push(p); FX.sfx('ready');
  }
  let n = name, k = 2; while (players.some(o => o !== p && o.name === n)) n = name.slice(0, 7) + k++;
  p.name = n;
  const old = p.conn; p.conn = conn; p.connected = true; p.sent = ''; p.seen = Date.now();
  if (old && old !== conn) try { old.close(); } catch (e) {}
  if (card) sendPics(p);
  changed();
}
function onClose(conn){ const p = players.find(o => o.conn === conn); if (!p) return; p.connected = false; p.conn = null; changed(); }
setInterval(() => { const now = Date.now(); players.forEach(p => { if (p.connected && now - p.seen > 8000){ const c = p.conn; onClose(c); try { c.close(); } catch (e) {} } }); }, 1000);

// ---------- the game ----------
function advance(){
  if (phase === 'lobby'){ if (here().length) startNight(); }
  else if (phase === 'bets') startBout();
  else if (phase === 'fight') skipToEnd();
  else if (phase === 'res') round >= ROUNDS ? finale() : openRound(round + 1);
  else if (phase === 'final') newNight();
}
function newNight(){ // everyone still here plays again from $100
  phase = 'lobby'; round = 0; card = null; nextJob = null; players = here();
  players.forEach(p => { p.bank = START_BANK; p.bets = []; p.loans = 0; p.back = 0; p.done = false; });
  mode = 'bn'; FX.song(MENU_SONG); changed();
}
function startNight(){ if (!round) players = here(); openRound(round || 1); }
function openRound(n){
  round = n; phase = 'odds'; mode = 'bn'; result = null; px = null;
  if (n === 1 || !card) FX.song(MENU_SONG);
  const mine = job = nextJob || ODDSROOM.make(deal()); nextJob = null; card = job.card;
  stageIdx = Math.floor(Math.random() * STAGES.length);
  players.forEach(p => { p.bets = []; p.done = false; p.back = 0; if (p.bank < MIN_BET){ p.bank = LOAN; p.loans++; } }); // broke? the house spots you so nobody sits out
  tiles(); players.forEach(sendPics); changed();
  mine.ready.then(odds => { if (job !== mine || phase !== 'odds') return;
    px = BOOK.prices(odds, card.ids); phase = 'bets'; deadline = Date.now() + BET_SECS * 1000; tiles(); FX.sfx('ready'); changed(); });
}
function placeBet(p, m){
  if (phase !== 'bets' || p.done || p.bets.length >= MAX_BETS) return;
  const stake = Math.floor(+m.stake); if (!(stake >= MIN_BET && stake <= p.bank)) return;
  let pick, x;
  if (m.type === 'tri'){ if (!Array.isArray(m.pick) || m.pick.length !== 3 || new Set(m.pick).size !== 3 || !m.pick.every(i => card.ids.includes(i))) return; pick = m.pick.slice(); x = px.triPrice(pick); }
  else { if (!['win', 'out', 'dmg'].includes(m.type) || !card.ids.includes(m.pick)) return; pick = m.pick; x = px[m.type][pick]; }
  p.bank -= stake; p.bets.push({ type:m.type, pick, stake, x });
}
function moreTime(){ if (phase === 'bets') deadline += MORE_SECS * 1000; if (phase === 'res') deadline += MORE_SECS * 1000; changed(); }
function startBout(){
  phase = 'fight'; result = undefined; fightTicks = 0; over = false; fast = false;
  RING.start(card, stageIdx);
  if (round < ROUNDS) nextJob = ODDSROOM.make(deal()); // work out the next fight's odds while this one plays
  changed();
}
function settle(){
  const r = result === null ? null : RING.result(); result = r;
  players.forEach(p => { p.back = 0; p.bets.forEach(b => { b.back = BOOK.payout(b, r); p.back += b.back; }); p.bank += p.back; });
  phase = 'res'; mode = 'bn'; deadline = Date.now() + RES_SECS * 1000; changed();
}
function finale(){ phase = 'final'; FX.sfx('ready'); FX.song(MENU_SONG); changed(); }
const ranked = () => { const a = [...players].sort((x, y) => y.bank - x.bank); return a.map(p => ({ p, place:1 + a.filter(o => o.bank > p.bank).length })); };

const simStep = step;
function oneTick(){
  simStep();
  if (mode === 'fight' && !paused && ++fightTicks >= RING.CAP){ result = null; winner = null; mode = 'champ'; modeT = 0; }
}
step = function(){
  if (phase !== 'fight') return simStep();
  oneTick(); if (fast && mode === 'fight') oneTick();
  if (mode === 'champ' && !over){ over = true; changed(); }
  if (mode === 'champ' && modeT > 170) settle();
};
function skipToEnd(){
  if (phase !== 'fight' || (mode !== 'intro' && mode !== 'fight')) return;
  const s = FX.sfx, b = FX.buzz; FX.sfx = FX.buzz = () => {}; paused = false;
  if (mode === 'intro'){ mode = 'fight'; modeT = 0; }
  while (mode === 'fight') oneTick();
  FX.sfx = s; FX.buzz = b;
}
// the clock: closes betting when time's up or every phone here is done; moves on from the results by itself
let lastBeep = 0;
setInterval(() => {
  if (phase === 'bets'){
    const c = here(); if (Date.now() >= deadline || (c.length && c.every(p => p.done))) return startBout();
    const left = Math.ceil((deadline - Date.now()) / 1000); if (left <= 5 && left !== lastBeep){ lastBeep = left; FX.sfx('select'); }
  }
  if (phase === 'res' && Date.now() >= deadline) return advance();
  clock();
}, 250);

// ---------- telling the phones ----------
function betView(b){
  const st = phase === 'res' || phase === 'final' ? (result ? (b.back ? 'won' : 'lost') : 'refund') : phase !== 'fight' ? 'live'
    : over ? (result === null || !winner ? 'refund' : BOOK.wins(b, RING.result()) ? 'won' : 'lost') : RING.standing(b);
  return { type:b.type, label:LABEL[b.type], what:b.type === 'tri' ? b.pick.map(NAME).join(' > ') : NAME(b.pick), stake:b.stake, pays:Math.floor(b.stake * b.x), st,
    short:b.type === 'tri' ? b.pick.map(i => NAME(i).slice(0, 4)).join('>') : { win:'WIN', out:'OUT', dmg:'DMG' }[b.type] + ': ' + NAME(b.pick) }; // for the crowded strip under the arena
}
let triTable = null, triFor = null;
function cardView(){
  if (!card) return null;
  if (px && triFor !== px){ triFor = px; triTable = {}; for (const a of card.ids) for (const b of card.ids) for (const c of card.ids) if (a !== b && b !== c && a !== c) triTable[[a, b, c].join('>')] = px.triPrice([a, b, c]); }
  return { fs:card.ids.map(id => ({ id, name:NAME(id), form:BOOK.FORM[card.level[id]], px:px ? { win:px.win[id], out:px.out[id], dmg:px.dmg[id] } : null })), tri:px ? triTable : null };
}
function push(){
  const rk = ranked(), cv = cardView(), h = host();
  const board = rk.map(({ p, place }) => ({ name:p.name, color:p.color, bank:p.bank + (phase === 'fight' ? p.bets.reduce((a, b) => a + b.stake, 0) : 0), place, token:p }));
  for (const p of here()){ const m = { t:'st', phase, round, rounds:ROUNDS, left:deadline - Date.now(), host:p === h, resume:phase === 'lobby' && round > 0, minBet:MIN_BET, maxBets:MAX_BETS, card:cv, count:phase === 'lobby' ? here().length : 0,
    me:{ name:p.name, color:p.color, bank:p.bank, bets:p.bets.map(betView), done:p.done, loans:p.loans, back:p.back, staked:p.bets.reduce((a, b) => a + b.stake, 0), title:BOOK.rank(p.bank) },
    winner:result ? NAME(result.order[0]) : null, board:board.map(b => ({ name:b.name, color:b.color, bank:b.bank, place:b.place, me:b.token === p })) };
    if (phase === 'bets' || phase === 'odds') m.board = []; // hidden while betting
    // only when something on THIS phone changed: a redraw while a friend bets could swallow a tap here
    const key = JSON.stringify({ ...m, left:deadline }); if (key !== p.sent){ p.sent = key; send(p, m); } }
}
let lastStandings = '';
setInterval(() => { // during the fight, only when somebody's bet changes
  if (phase !== 'fight') return;
  const s = JSON.stringify(players.map(p => p.bets.map(b => betView(b).st))); if (s !== lastStandings){ lastStandings = s; changed(); }
}, 300);
function changed(){ save(); push(); draw(); }

// ---------- surviving a reload ----------
function save(){
  // money on the table counts as still in hand: a fight that never finished is replayed as a new one
  const open = phase === 'bets' || phase === 'fight', next = phase === 'res' ? round + 1 : round;
  if (phase === 'final' || next > ROUNDS || !players.length) return localStorage.removeItem(SAVE);
  localStorage.setItem(SAVE, JSON.stringify({ at:Date.now(), code:room.code, round:next,
    players:players.map(p => ({ token:p.token, name:p.name, color:p.color, loans:p.loans, bank:p.bank + (open ? p.bets.reduce((a, b) => a + b.stake, 0) : 0) })) }));
}
function restore(){
  let s = null; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) {}
  if (!s || Date.now() - s.at > SAVE_FOR || COUCH.params.get('room') && COUCH.params.get('room') !== s.code) return;
  room.code = s.code; round = s.round; players = s.players.map(p => ({ ...p, conn:null, connected:false, seen:0, bets:[], done:false, back:0 }));
}
function startOver(){ localStorage.removeItem(SAVE); room.code = null; COUCH.params.delete('room'); players.forEach(p => { try { p.conn.close(); } catch (e) {} }); players = []; phase = 'lobby'; round = 0; card = null; job = nextJob = null; mode = 'bn'; try { room.peer.destroy(); } catch (e) {} openRoom(); }

// ---------- portraits ----------
function portrait(id, bust){
  const a = ARTIMG[id], c = document.createElement('canvas');
  if (!a){ const s = getSprite(FIGHTERS.find(f => f.id === id), 'idle0'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); return Promise.resolve(c); }
  const [sx, sy, w, h] = a.frames.stance; c.width = w; c.height = bust && h > 55 ? Math.round(h * 0.55) : h;
  const paint = () => { c.getContext('2d').drawImage(a.img, sx, sy, w, c.height, 0, 0, w, c.height); return c; };
  return a.img.complete && a.img.naturalWidth ? Promise.resolve(paint()) : new Promise(ok => { a.img.addEventListener('load', () => ok(paint())); a.img.addEventListener('error', () => ok(c)); });
}
function sendPics(p){ for (const id of card.ids) portrait(id, true).then(c => { const src = c.toDataURL(); if (src.length < 15000) send(p, { t:'pic', id, src }); }); } // the link caps a message at 16 KB

// ---------- TV screens ----------
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
let qrFor = '';
function draw(){
  for (const [id, on] of [['lobby', phase === 'lobby'], ['bets', phase === 'odds' || phase === 'bets'], ['panel', phase === 'fight'], ['res', phase === 'res'], ['fin', phase === 'final']]) $(id).classList.toggle('on', on);
  document.body.classList.toggle('fighting', phase === 'fight');
  const root = location.pathname.replace(/betnight\/(index\.html)?$/, ''), url = location.origin + root + 'betnight/pad.html?room=' + room.code + COUCH.passThrough();
  $('code').textContent = $('code2').textContent = room.code || '....'; $('url').textContent = location.host + root + 'join';
  if (room.code && qrFor !== url){ qrFor = url; const q = qrcode(0, 'M'); q.addData(url); q.make(); $('qr').innerHTML = $('qr2').innerHTML = q.createSvgTag({ cellSize:6, margin:2, scalable:true }); }
  $('status').textContent = { connecting:'OPENING THE ROOM...', open:'', reconnecting:'RECONNECTING TO THE ROOM SERVICE...', down:'CAN\'T REACH THE ROOM SERVICE (0.PEERJS.COM). RETRYING...', nowebrtc:'THIS BROWSER CAN\'T HOST. TRY CHROME OR SAFARI.' }[room.status];
  ({ lobby:drawLobby, odds:drawBets, bets:drawBets, fight:drawPanel, res:drawResults, final:drawFinal })[phase]();
  clock();
}
function drawLobby(){
  const L = $('lobPlayers'); L.replaceChildren(...players.map(p => { const c = el('div', 'chip' + (p.connected ? '' : ' away'), p.name + (round ? ' $' + p.bank : '')); c.style.background = p.color; return c; }));
  const h = host();
  $('lobHint').textContent = round ? 'PICKING UP AT ROUND ' + round + ' OF ' + ROUNDS + '. ' + (h ? h.name + ': PRESS CONTINUE ON YOUR PHONE (OR ENTER HERE)' : 'WAITING FOR PHONES TO COME BACK')
    : h ? here().length + ' IN. ' + h.name + ' HAS THE START BUTTON (OR PRESS ENTER HERE)' : 'WAITING FOR PHONES';
  $('lobKeys').textContent = (round ? 'N: START OVER   ' : '') + 'X: MAIN MENU   M: SOUND';
}
function tiles(){
  $('tiles').replaceChildren(...card.ids.map(id => {
    const d = el('div', 'tile'), f = BOOK.FORM[card.level[id]]; if (f) d.append(el('span', 'form ' + f, f));
    const c = document.createElement('canvas'); d.append(c, el('div', 'nm', NAME(id)));
    portrait(id).then(s => { c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); });
    const t = el('table'); for (const [k, lab] of [['win', 'TO WIN'], ['out', 'FIRST OUT'], ['dmg', 'MOST DMG']]){ const r = t.insertRow(); r.insertCell().textContent = lab; r.insertCell().textContent = px ? px[k][id] + 'X' : '...'; }
    d.append(t); return d; }));
}
function drawBets(){
  const hot = card.ids.find(i => card.level[i] === 2), cold = card.ids.find(i => card.level[i] === 0);
  $('roundTxt').textContent = 'ROUND ' + round + ' OF ' + ROUNDS;
  $('stageTxt').textContent = hot ? NAME(hot) + ' IS HOT, ' + NAME(cold) + ' IS COLD' : 'EVEN FIGHT: NOBODY HOT OR COLD';
  $('who').replaceChildren(...players.map(p => { const l = el('div', 'line' + (p.connected ? '' : ' away')), dot = el('span', 'dot'); dot.style.background = p.color;
    l.append(dot, el('b', '', p.name), el('span', p.done ? 'green' : 'dim', !p.connected ? 'AWAY' : p.done ? 'READY' : p.bets.length ? p.bets.length + (p.bets.length > 1 ? ' BETS' : ' BET') : 'THINKING')); return l; }));
}
function clock(){
  if (phase === 'odds') $('clock').textContent = 'ODDS ' + Math.round(job.progress * 100) + '%';
  if (phase === 'bets'){ const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); $('clock').textContent = s; $('clock').className = s <= 10 ? 'red' : 'gold'; }
  const n = $('nextIn'); if (n && phase === 'res') n.textContent = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}
function drawPanel(){
  const P = $('panel'), n = players.length, cols = n <= 6 ? Math.max(3, n) : Math.ceil(n / 2);
  P.classList.toggle('few', n <= 6); P.style.gridTemplateColumns = `repeat(${cols},1fr)`;
  P.replaceChildren(...players.map(p => { const c = el('div', 'pc'); c.style.borderColor = p.color; const hd = el('div', 'hd'), nm = el('span', '', p.name); nm.style.color = p.color; hd.append(nm, el('span', 'green', '$' + p.bank)); c.append(hd);
    if (!p.bets.length) c.append(el('div', 'dim', 'NO BETS'));
    for (const b of p.bets.map(betView)) c.append(el('div', b.st, (b.st === 'won' ? 'WON $' + b.pays : '$' + b.stake) + ' ' + (n > 6 ? b.short : b.label + ': ' + b.what)));
    return c; }));
}
function boardTable(withBets){
  const t = el('table', 'board');
  for (const { p, place } of ranked()){ const r = t.insertRow(); r.insertCell().textContent = place;
    const nm = r.insertCell(); nm.textContent = p.name; nm.style.color = p.color;
    r.insertCell().textContent = '$' + p.bank;
    if (withBets){ const net = p.back - p.bets.reduce((a, b) => a + b.stake, 0), c = r.insertCell(); c.textContent = net > 0 ? '+$' + net : net < 0 ? '-$' + -net : '--'; c.className = net > 0 ? 'green' : net < 0 ? 'red' : 'dim';
      const bs = r.insertCell(); bs.className = 'bs'; bs.style.width = '55%'; bs.replaceChildren(...p.bets.map(betView).map(b => el('div', b.st, b.label + ': ' + b.what + ', $' + b.stake + (b.st === 'won' ? ' PAID $' + b.pays : b.st === 'refund' ? ' RETURNED' : '')))); if (!p.bets.length) bs.textContent = 'NO BETS'; }
    else { r.insertCell().textContent = BOOK.rank(p.bank) + (p.loans ? '  (' + p.loans + ' HOUSE LOAN' + (p.loans > 1 ? 'S' : '') + ')' : ''); r.cells[3].style.textAlign = 'left'; } }
  if (players.length > 6) t.classList.add('many'); // bets side by side so 12 people fit
  return t;
}
function drawResults(){
  const R = $('res'), h = host(), foot = el('div', 'foot');
  foot.append((round >= ROUNDS ? 'FINAL STANDINGS IN ' : 'ROUND ' + (round + 1) + ' IN '), Object.assign(el('span', 'gold'), { id:'nextIn' }), h ? '.  ' + h.name + ' CAN SKIP AHEAD.' : '');
  R.replaceChildren(el('h1', '', result ? NAME(result.order[0]) + ' WINS ROUND ' + round : 'NO CONTEST: STAKES RETURNED'),
    el('div', 'dim', result ? 'FINISH: ' + result.order.map((i, k) => (k + 1) + '. ' + NAME(i)).join('  ') + '     MOST DAMAGE: ' + NAME(result.dmg) : ''), boardTable(true), foot);
}
function drawFinal(){
  const top = ranked().filter(r => r.place === 1).map(r => r.p), w = el('div', 'crown', top.map(p => p.name).join(' + ')); w.style.color = top.length ? top[0].color : '#fff';
  $('fin').replaceChildren(el('h1', '', top.length > 1 ? 'IT\'S A TIE!' : 'TONIGHT\'S BIG WINNER'), w, boardTable(false), el('div', 'foot', (host() ? host().name + ': PLAY AGAIN ON YOUR PHONE.  ' : '') + 'ENTER: PLAY AGAIN   X: MAIN MENU'));
}

// ---------- the arena ----------
// arena on top, everyone's bets in the strip underneath
function nightResize(){
  const vw = innerWidth, vh = innerHeight; W = STAGE_W; SCALE = Math.min(vw / W, vh * 0.72 / H);
  cv.width = W; cv.height = H; cv.style.width = W * SCALE + 'px'; cv.style.height = H * SCALE + 'px'; cv.style.left = (vw - W * SCALE) / 2 + 'px'; cv.style.top = 0;
  $('panel').style.top = H * SCALE + 'px'; document.body.style.setProperty('--arena', H * SCALE + 'px'); ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', nightResize);
syncControls = () => {};
const gameRender = render;
render = function(){
  if (phase === 'fight'){ cam = 0; return gameRender(); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0714'; ctx.fillRect(0, 0, W, H);
};
renderHUD = function(){
  const sw = Math.floor(W / fighters.length);
  fighters.forEach((f, k) => {
    const x = 3 + k * sw, out = f.hp <= 0, id = f.def.id, form = BOOK.FORM[card.level[id]];
    headIcon(f.def, x, 2); text(f.def.name, x + 18, 3, out ? '#666' : '#fff');
    if (form) text(form, x + 18 + textW(f.def.name) + 4, 3, form === 'HOT' ? '#ff7a3a' : '#6ab0ff');
    bar(x + 18, 10, sw - 24, 4, f.hp / f.maxHp, f.lagHp / f.maxHp, '#ff5a5a');
    if (out) text('OUT', x + 18 + (sw - 24) / 2, 9, '#ff3b3b', 1, 'center');
    text('DMG ' + Math.round(RING.dealt[id] || 0), x + 18, 17, RING.damageLeader() === id && RING.dealt[id] ? '#ffd447' : '#c8b8d8');
  });
};
const gameOverlay = renderOverlay;
renderOverlay = function(){
  if (mode === 'intro') return gameOverlay();
  if (mode === 'fight' && endT > 0) text('K.O.!', W / 2, 64, '#ffd447', 4, 'center');
  if (mode === 'champ'){ ctx.fillStyle = 'rgba(10,4,20,.5)'; ctx.fillRect(0, 40, W, 50); text(winner ? winner.def.name + ' WINS!' : 'NO CONTEST!', W / 2, 50, gt % 10 < 5 ? '#ffd447' : '#fff', 4, 'center'); }
  if (paused){ ctx.fillStyle = 'rgba(10,4,20,.75)'; ctx.fillRect(0, 0, W, H); text('PAUSED', W / 2, 60, '#fff', 4, 'center'); text('P TO RESUME', W / 2, 96, '#bbb', 1, 'center'); }
};

// TV keyboard: Enter = START / close betting / next, S skip the fight, 2 double speed, T more time, P pause, M sound, F frame rate, X main menu
function toMenu(){ location.href = './?menu'; }
addEventListener('keydown', e => {
  e.stopImmediatePropagation(); initAudio(); if (e.repeat) return;
  if (e.code === 'Enter' && phase !== 'fight') advance();
  if (e.code === 'KeyX' && ['lobby', 'final'].includes(phase)) return toMenu();
  if (e.code === 'KeyN' && phase === 'lobby' && round) startOver();
  if (e.code === 'KeyS') skipToEnd();
  if (e.code === 'Digit2') fast = !fast;
  if (e.code === 'KeyT') moreTime();
  if (e.code === 'KeyP' && phase === 'fight') togglePause();
  if (e.code === 'KeyM') setMuted(!muted);
  if (e.code === 'KeyF') toggleFps();
}, true);
// keep the TV awake through a long betting round (where the browser allows it)
let wake = null;
async function keepAwake(){ try { if ('wakeLock' in navigator && !wake){ wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} }
addEventListener('pointerdown', () => { initAudio(); keepAwake(); }, true); addEventListener('keydown', keepAwake, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

// test hook (tests/betnight-test.js)
window.__bn = { room, get phase(){ return phase; }, get round(){ return round; }, get players(){ return players; }, get card(){ return card; }, get px(){ return px; }, get result(){ return result; }, skipToEnd, get job(){ return job; } };

mode = 'bn'; nightResize(); restore(); openRoom(); FX.song(MENU_SONG);
