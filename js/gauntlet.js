"use strict";
// ============================================================
//  CHI BRAWLERS — GAUNTLET, front end: the clock and who's next, the
//  name entry, and the two leaderboards. The rules (30 seconds, who
//  joins, what counts as a clear) are GAUNT / gauntTick in js/sim.js.
//
//  A run ends up on one board: cleared = FASTEST CLEAR (lowest time
//  first), knocked out = LONGEST ALIVE (highest first).
//  The boards are saved in this browser only. To share one board between
//  devices, give BOARD a different `store`: load() returns
//  { clear:[...], alive:[...] }, save(boards) keeps it.
// ============================================================
let boardRun = null;   // the run just finished: { kind, t, f, o, spot }, spot = its row on the board or -1. null = just looking
let boardBack = false; // looked up by keyboard from a locked-in fighter

const BOARD = {
  rows:10, nameMax:10,
  store:{ load(){ try { return JSON.parse(localStorage.getItem('cb_gaunt_board')); } catch (e) { return null; } },
          save(b){ try { localStorage.setItem('cb_gaunt_board', JSON.stringify(b)); } catch (e) {} } },
  data:null,
  // rows: { n: name, t: ticks on the clock, f: fighter id, o: knock-outs }
  all(){ if (!this.data){ const b = this.store.load() || {}, ok = l => Array.isArray(l) ? l.filter(r => r && r.t > 0 && typeof r.n === 'string') : []; this.data = { clear:ok(b.clear), alive:ok(b.alive) }; } return this.data; },
  // the row a time would take, or -1. A tie goes below whoever set it first.
  spot(kind, t){ const l = this.all()[kind], k = l.findIndex(r => kind === 'clear' ? t < r.t : t > r.t), at = k < 0 ? l.length : k; return at < this.rows ? at : -1; },
  add(kind, row){ const at = this.spot(kind, row.t); if (at < 0) return -1; const l = this.all()[kind]; l.splice(at, 0, row); l.length = Math.min(l.length, this.rows); this.store.save(this.data); return at; },
};
// 7265 ticks -> 2:01.08
function clock(t){ const c = Math.floor(t * 100 / 60), p = n => String(n).padStart(2, '0'); return Math.floor(c / 6000) + ':' + p(Math.floor(c / 100) % 60) + '.' + p(c % 100); }

// ---------- during the run ----------
function gauntHUD(){
  const foes = fighters.filter(f => !f.isPlayer && f.hp > 0), cell = 17, wide = Math.max(3, foes.length) * cell, mid = Math.round((80 + W - wide) / 2), g = gaunt;
  text(clock(g.t).slice(0, -1), mid, 3, '#fff', 2, 'center');
  text('KO ' + g.out + '/' + GAUNT.foes, mid, 16, '#ffd447', 1, 'center');
  foes.forEach((f, k) => { const x = W - 3 - (foes.length - k) * cell; headIcon(f.def, x, 2); bar(x, 19, cell - 3, 3, f.hp / f.maxHp, f.lagHp / f.maxHp, '#ff5a5a'); });
  if (mode !== 'fight' || g.done) return;
  if (!g.queue.length) text('LAST ' + (foes.length > 1 ? foes.length : 'ONE') + '!', W - 4, 26, '#ff8a6a', 1, 'right');
  else { const s = Math.max(0, Math.ceil((g.next - g.t) / 60)), soon = s <= 5; text('NEXT: ' + g.queue[0].name + ' ' + s, W - 4, 26, soon && gt % 20 < 10 ? '#ff5a5a' : '#ffd447', 1, 'right'); }
}
function gauntOverlay(){
  if (mode === 'intro'){
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 52, W, 52);
    if (modeT < 100){ text('GAUNTLET!', W / 2, 58, STAGES[stageIdx].tint, 3, 'center'); text('BEAT ALL ' + GAUNT.foes, W / 2, 76, '#fff', 2, 'center'); text('ANOTHER FIGHTER JOINS EVERY ' + GAUNT.every / 60 + ' SECONDS', W / 2, 92, '#ffd447', 1, 'center'); }
    else text('FIGHT!', W / 2, 66, gt % 6 < 3 ? '#ffd447' : '#fff', 4, 'center');
  }
  else if (mode === 'fight' && gaunt.done) text(gaunt.done === 'ko' ? 'K.O.' : 'ALL CLEAR!', W / 2, 64, gaunt.done === 'ko' ? '#ff3b3b' : '#ffd447', 4, 'center');
  else if (mode === 'over' || mode === 'champ'){
    const won = mode === 'champ'; ctx.fillStyle = 'rgba(10,4,20,.6)'; ctx.fillRect(0, 34, W, 64);
    text(won ? 'GAUNTLET CLEARED!' : 'YOU\'RE OUT', W / 2, 40, won ? (gt % 10 < 5 ? '#ffd447' : '#fff') : '#ff3b3b', 4, 'center');
    text(clock(gaunt.t), W / 2, 66, '#fff', 3, 'center');
    text(won ? 'ALL ' + GAUNT.foes + ' KNOCKED OUT' : 'YOU KNOCKED OUT ' + gaunt.out + ' OF ' + GAUNT.foes, W / 2, 86, '#ffd447', 1, 'center');
  }
  else if (mode === 'name') renderName();
  else if (mode === 'board') renderBoard();
}
// the result has been up for a moment: a time that makes the board asks for a name first
FX.gauntDone = () => {
  const kind = gaunt.done === 'clear' ? 'clear' : 'alive'; boardRun = { kind, t:gaunt.t, f:player.def.id, o:gaunt.out, spot:BOARD.spot(kind, gaunt.t) };
  endSel = null; FX.song(MENU_SONG);
  if (boardRun.spot < 0) return setBoard();
  let last = ''; try { last = localStorage.getItem('cb_gaunt_name') || ''; } catch (e) {}
  entry.name = last.slice(0, BOARD.nameMax); entry.fresh = !!entry.name; entry.at = entry.name ? NAME_KEYS.length - 1 : 0; mode = 'name'; modeT = 0; FX.sfx('special');
};
function setBoard(){ mode = 'board'; modeT = 0; endSel = null; }
function openBoard(byKey){ boardRun = null; boardBack = !!byKey; setBoard(); }
function closeBoard(){ mode = 'select'; modeT = 0; selLocked = boardBack; }

// ---------- name entry: tap the letters, steer to them with the arrows (a TV remote), or just type ----------
// fresh = the last name used here is filled in; the first letter replaces it, so the next player doesn't have to rub it out
const entry = { name:'', fresh:false, at:0 };
const NAME_KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].concat('SPC', 'DEL', 'OK'); // four rows of ten; OK is two wide
const NAME_READY = 30; // half a second in which a player still mashing ATTACK can't type or save anything
function namePress(k){
  if (mode !== 'name' || modeT < NAME_READY) return;
  if (k === 'OK') return nameSave();
  if (k === 'DEL') entry.name = entry.fresh ? '' : entry.name.slice(0, -1);
  else { const base = entry.fresh ? '' : entry.name; if (base.length < BOARD.nameMax && !(k === 'SPC' && !base)) entry.name = base + (k === 'SPC' ? ' ' : k); }
  entry.fresh = false; sfx('select');
}
function nameSave(){
  const name = entry.name.trim() || player.def.name; // left empty: the fighter's name
  try { localStorage.setItem('cb_gaunt_name', name); } catch (e) {}
  boardRun.spot = BOARD.add(boardRun.kind, { n:name, t:boardRun.t, f:boardRun.f, o:boardRun.o }); FX.sfx('ready'); setBoard();
}
function nameKey(e){
  const n = NAME_KEYS.length, at = entry.at, col = at === n - 1 ? 8 : at % 10;
  if (/^[a-z0-9]$/i.test(e.key)){ namePress(e.key.toUpperCase()); entry.at = n - 1; }
  else if (e.code === 'Space'){ namePress('SPC'); entry.at = n - 1; }
  else if (e.code === 'Backspace' || e.code === 'Delete'){ namePress('DEL'); }
  else if (e.code === 'Enter' || e.code === 'NumpadEnter') namePress(NAME_KEYS[at]);
  else if (e.code === 'ArrowLeft') entry.at = at % 10 ? at - 1 : Math.min(n - 1, at + 9);
  else if (e.code === 'ArrowRight') entry.at = at === n - 1 ? 30 : at % 10 === 9 ? at - 9 : at + 1;
  else if (e.code === 'ArrowUp') entry.at = at < 10 ? Math.min(n - 1, 30 + col) : at - 10;
  else if (e.code === 'ArrowDown') entry.at = at >= 30 ? col : Math.min(n - 1, at + 10);
  else return;
  e.preventDefault();
}
function renderName(){
  ctx.fillStyle = 'rgba(10,4,20,.86)'; ctx.fillRect(0, 0, W, H);
  const won = boardRun.kind === 'clear', max = BOARD.nameMax;
  text('NUMBER ' + (boardRun.spot + 1) + (won ? ' FASTEST CLEAR!' : ' LONGEST ALIVE!'), W / 2, 6, gt % 20 < 10 ? '#ffd447' : '#fff', 2, 'center');
  text(clock(boardRun.t) + '  WRITE YOUR NAME ON THE BOARD', W / 2, 21, '#ffb0a0', 1, 'center');
  const sw = 16, x0 = Math.round(W / 2 - max * sw / 2);
  if (entry.fresh){ ctx.fillStyle = '#4a2a78'; ctx.fillRect(x0, 31, entry.name.length * sw, 19); }
  for (let k = 0; k < max; k++){ const on = k === entry.name.length && gt % 30 < 18; ctx.fillStyle = on ? '#ffd447' : '#6a5a8a'; ctx.fillRect(x0 + k * sw + 2, 50, sw - 4, 2); if (entry.name[k]) text(entry.name[k], x0 + k * sw + sw / 2, 33, '#fff', 3, 'center'); }
  const gap = 3, w = Math.min(32, Math.floor((W - 16 - gap * 9) / 10)), h = 25, gx = Math.round((W - w * 10 - gap * 9) / 2), gy = 60, steer = !('ontouchstart' in window);
  NAME_KEYS.forEach((k, i) => { const x = gx + (i % 10) * (w + gap), y = gy + Math.floor(i / 10) * (h + gap), ok = k === 'OK', kw = ok ? w * 2 + gap : w, big = k.length === 1;
    if (steer && i === entry.at){ ctx.fillStyle = gt % 16 < 10 ? '#ffffff' : '#ffd447'; ctx.fillRect(x - 2, y - 2, kw + 4, h + 4); }
    ctx.fillStyle = ok ? '#3f8f45' : big ? '#33244e' : '#5a3a2a'; ctx.fillRect(x, y, kw, h); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x, y, kw, 2);
    text(k, x + kw / 2, y + (big || ok ? 8 : 10), '#fff', big || ok ? 2 : 1, 'center');
    uiButtons.push({ x:x - 1, y:y - 1, w:kw + 2, h:h + 2, fn:() => namePress(k) }); });
  if (steer) text('TYPE IT, THEN ENTER', W - 4, 173, '#8a7aa8', 1, 'right');
}

// ---------- the boards ----------
function renderBoard(){
  if (boardRun){ ctx.fillStyle = 'rgba(10,4,20,.86)'; ctx.fillRect(0, 0, W, H); } else band(ctx, 0, H, ['#120a22','#160c2a','#1a0e32','#1e1038'], W);
  text('GAUNTLET TOP TIMES', W / 2, 5, '#fff', 2, 'center');
  const cw = Math.min(170, Math.floor((W - 18) / 2)), run = boardRun;
  [['clear', 'FASTEST CLEAR', '#ffd447'], ['alive', 'LONGEST ALIVE', '#ff8a6a']].forEach(([kind, title, col], c) => {
    const x = Math.round(W / 2) + (c ? 4 : -4 - cw), l = BOARD.all()[kind];
    ctx.fillStyle = '#1c1230'; ctx.fillRect(x, 20, cw, 114); ctx.fillStyle = col; ctx.fillRect(x, 20, cw, 1); text(title, x + cw / 2, 24, col, 1, 'center');
    for (let k = 0; k < BOARD.rows; k++){ const r = l[k], y = 34 + k * 10, mine = run && run.kind === kind && run.spot === k, tone = mine ? (gt % 20 < 12 ? '#ffffff' : '#ffd447') : r ? '#d8d0e8' : '#4a3a68';
      if (mine){ ctx.fillStyle = '#5a2a78'; ctx.fillRect(x + 1, y - 2, cw - 2, 9); }
      text(k + 1, x + 11, y, r ? col : '#4a3a68', 1, 'right'); if (!r){ text('-', x + 15, y, '#4a3a68'); continue; }
      const who = FIGHTERS.find(f => f.id === r.f); text(r.n, x + 15, y, tone); if (who) text(who.name, x + 59, y, mine ? tone : '#8a7aa8');
      if (kind === 'alive') text('KO ' + r.o, x + cw - 34, y, mine ? tone : '#8a7aa8', 1, 'right'); text(clock(r.t), x + cw - 3, y, tone, 1, 'right'); }
  });
  if (!run){ button(W / 2 - 36, 144, 72, 20, 'BACK', '#3a2a50', closeBoard); return; }
  if (run.spot < 0) text('YOUR TIME ' + clock(run.t) + '. NOT ENOUGH FOR THE BOARD THIS TIME.', W / 2, 135, '#ffb0a0', 1, 'center');
  endButtons(145, 17, 'TRY AGAIN', playAgain);
}
