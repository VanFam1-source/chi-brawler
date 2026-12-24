"use strict";
// ============================================================
//  CHI BRAWLERS — picking: how the fighter select is paged, and the
//  stage select. Front end only. renderSelect() itself is in render.js.
//
//  FIGHTERS: up to 14 fit on one screen, one couple per column. From the
//  15th on, the last column becomes a tall MORE tile that shows who is
//  waiting on the next page, and the cards slide across. Nothing to set
//  up: add fighters to js/data.js and the pages follow.
//  Try a bigger roster without adding anyone: open the game with ?crowd=20
//
//  STAGES: every solo mode opens the stage select after the fighter. RANDOM plus every
//  line in STAGES (js/data.js); it pages the same way past 16 tiles.
// ============================================================

// ---------- made-up extra fighters, only to try the pages out ----------
try { const want = Math.min(60, +new URLSearchParams(location.search).get('crowd') || 0), real = FIGHTERS.length;
  for (let k = 0; FIGHTERS.length < want; k++) FIGHTERS.push({ ...FIGHTERS[k % real], name:'NEW ' + (k + 1), tag:'COMING SOON' }); } catch (e) {}

// ---------- fighter pages ----------
const ROSTER_MAX = 7; // columns on a full screen
// each column is [top, bottom] as FIGHTERS indexes: a couple if he has one, otherwise whoever is left, two by two
function rosterCols(){
  const used = new Set(), cols = [], left = [];
  FIGHTERS.forEach((d, i) => { if (d.herOwn) return; const w = WIVES[d.id], j = w ? FIGHTERS.findIndex((q, n) => q.herOwn && q.name === w.name && !used.has(n)) : -1;
    if (j >= 0){ used.add(i); used.add(j); cols.push([i, j]); } });
  FIGHTERS.forEach((_, i) => { if (!used.has(i)) left.push(i); });
  while (left.length) cols.push(left.splice(0, 2));
  return cols;
}
// { cols: every column, per: columns on a page, pages, page: the one showing the fighter under the cursor, col, row: where he is }
// the fighter under the cursor: your own, or in CALL YOUR SHOT (js/shot.js) the rival you're looking at
let calling = false, foeAt = 0;
const cursor = () => calling ? foeAt : pick, setCursor = i => { if (calling) foeAt = i; else pick = i; };
function roster(){
  const cols = rosterCols(), per = cols.length > ROSTER_MAX ? ROSTER_MAX - 1 : ROSTER_MAX, col = Math.max(0, cols.findIndex(c => c.includes(cursor())));
  return { cols, per, pages:Math.ceil(cols.length / per), page:Math.floor(col / per), col, row:Math.max(0, cols[col].indexOf(cursor())) };
}
function moveFighter(dx, dy){
  if (FIGHTERS.length <= 7){ setCursor((cursor() + dx + FIGHTERS.length) % FIGHTERS.length); sfx('select'); return; } // one row
  const r = roster(), c = r.cols[(r.col + dx + r.cols.length) % r.cols.length], row = dy ? 1 - r.row : r.row;
  setCursor(c[Math.min(row, c.length - 1)]); sfx('select');
}
function nextFighters(){ const r = roster(); setCursor(r.cols[(r.page + 1) % r.pages * r.per][0]); }
// the slide between pages: how far (in screens) the old page still is from being gone
const slide = { page:0, from:0, t:0 };
function slideOf(s, page){ if (s.page !== page){ s.from = s.page; s.page = page; s.t = 14; } if (s.t > 0) s.t--; const k = s.t / 14; return k * k; }

// the tall tile at the end of a page: the next page's faces take turns behind it
function moreTile(x, y, w, h, count, last, dots, page, fn, ghost){
  const hot = gt % 50 < 30;
  ctx.fillStyle = hot ? '#5fd6ff' : '#2f7fb0'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#12304a'; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); if (ghost) ghost(); ctx.restore();
  const mid = Math.round(x + w / 2);
  text(last ? 'BACK TO' : 'MORE', mid, y + 4, '#fff', 1, 'center'); text(last ? 'PAGE 1' : '+' + count, mid, y + 12, '#ffd447', last || w < 40 ? 1 : 2, 'center');
  const ax = mid + (gt % 40 < 20 ? 0 : 1) * (last ? -1 : 1), ay = y + h - 17; // arrow
  for (let k = 0; k < 6; k++){ ctx.fillStyle = '#ffd447'; ctx.fillRect(last ? ax - 3 + k : ax + 3 - k, ay - k, 1, k * 2 + 1); }
  for (let k = 0; k < dots; k++){ ctx.fillStyle = k === page ? '#fff' : '#4a7a9a'; ctx.fillRect(Math.round(mid - dots * 2.5 + k * 5) + 1, y + h - 6, 3, 3); }
  uiButtons.push({ x, y, w, h, fn });
}

// ---------- stage select ----------
let selKind = 'brawl';            // the solo mode being set up: 'brawl', 'gauntlet' (js/gauntlet.js), 'story' or 'shot' (js/shot.js)
let stagePick = null;             // null = never asked (first fight at Lou's, then random), -1 = RANDOM, else the STAGES index
let stageSel = 0; // on the screen: tile 0 = RANDOM, tile n = STAGES[n - 1]
let stageBack = false;            // came here by keyboard: X goes back to the locked-in fighter
// which stage the next fight is on; RANDOM never repeats the one just played
function stageFor(){
  if (stagePick == null || stagePick >= STAGES.length) return null;
  if (stagePick >= 0) return stagePick;
  let k; do k = irand(0, STAGES.length - 1); while (k === stageIdx && STAGES.length > 1); return k;
}
function goStage(byKey){ stageBack = !!byKey; selLocked = false; stageSel = stagePick == null ? 1 : stagePick + 1; mode = 'stage'; modeT = 0; }
function stageGo(){ stagePick = stageSel - 1; startRun(stageFor(), selKind === 'story', selKind === 'gauntlet', selKind === 'shot' ? rivals.slice() : null); }
function stageLeave(){ mode = 'select'; modeT = 0; selLocked = stageBack; selMode = 0; }
const playAgain = () => startRun(stageFor(), rush, !!gaunt, called);
const STAGE_COLS = 8;
function stagePages(){ const n = STAGES.length + 1, cols = n > STAGE_COLS * 2 ? STAGE_COLS - 1 : STAGE_COLS, per = cols * 2; return { n, cols, per, pages:Math.ceil(n / per), page:Math.floor(stageSel / per) }; }
function stageKey(code){
  const p = stagePages(), go = d => { stageSel = (stageSel + d + p.n) % p.n; sfx('select'); };
  if (code === 'ArrowLeft' || code === 'KeyA') go(-1);
  else if (code === 'ArrowRight' || code === 'KeyD') go(1);
  else if (['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(code)){ const at = stageSel % p.per; stageSel = Math.min(p.n - 1, stageSel + (at < p.cols ? p.cols : -p.cols)); sfx('select'); }
  else if (['KeyZ', 'Enter', 'Space', 'KeyJ'].includes(code)){ if (modeT > 10) stageGo(); }
  else if (['KeyX', 'KeyK', 'Escape', 'Backspace'].includes(code)){ stageLeave(); sfx('select'); }
}
// small pictures of the stages, shrunk once and kept (again when the painted one finishes loading)
const thumbs = [];
function stageThumb(i, w, h){
  const a = stageArt[i], key = w + 'x' + h + !!a.painted; let t = thumbs[i];
  if (!t || t.key !== key){ t = thumbs[i] = mk(w, h); t.key = key; const g = t.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const sh = 132, sw = sh * w / h, sx = (STAGE_W - sw) / 2; for (const im of a.painted ? [a.painted] : [a.far, a.near]) g.drawImage(im, sx, 6, sw, sh, 0, 0, w, h); }
  return t;
}
function renderStage(){
  const p = stagePages(), rnd = stageSel === 0, show = rnd ? Math.floor(gt / 40) % STAGES.length : stageSel - 1, st = STAGES[show];
  const art = stageArt[show], c = Math.round((Math.sin(gt / 200) * 0.5 + 0.5) * (STAGE_W - W));
  if (art.painted){ ctx.drawImage(art.painted, -c, 0); drawStageTV(st, c); } else { ctx.drawImage(art.far, -Math.round(c * 0.4), 0); ctx.drawImage(art.near, -c, 0); }
  ctx.fillStyle = 'rgba(11,7,20,.72)'; ctx.fillRect(0, 0, W, 20); ctx.fillStyle = 'rgba(11,7,20,.82)'; ctx.fillRect(0, 92, W, H - 92);
  text('CHOOSE THE STAGE', W / 2, 6, '#fff', 2, 'center');
  button(4, 4, 44, 12, 'BACK', '#3a2a50', stageLeave);
  const name = rnd ? 'RANDOM STAGE' : st.name, big = textW(name, 2) < W - 110 ? 2 : 1;
  text(name, 6, big > 1 ? 98 : 101, rnd ? '#ffd447' : st.tint, big);
  button(W - 90, 95, 84, 16, 'FIGHT!', '#c8323a', stageGo);
  // tiles: two rows; past 16 the last column turns into MORE
  const gap = 4, w = Math.floor((W - 12 - gap * (STAGE_COLS - 1)) / STAGE_COLS), h = 24, x0 = Math.round((W - w * STAGE_COLS - gap * (STAGE_COLS - 1)) / 2), y0 = 117;
  for (let k = 0; k < p.per; k++){
    const i = p.page * p.per + k; if (i >= p.n) break;
    const x = x0 + (k % p.cols) * (w + gap), y = y0 + Math.floor(k / p.cols) * (h + gap), sel = i === stageSel;
    ctx.fillStyle = sel ? (gt % 16 < 10 ? '#ffffff' : '#ffd447') : '#16101e'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    if (i) ctx.drawImage(stageThumb(i - 1, w, h), x, y); else { ctx.fillStyle = '#4a2a78'; ctx.fillRect(x, y, w, h); text('?', x + w / 2, y + 5, '#ffd447', 3, 'center'); }
    if (!sel){ ctx.fillStyle = 'rgba(16,8,30,.3)'; ctx.fillRect(x, y, w, h); }
    uiButtons.push({ x, y, w, h, fn:() => { if (stageSel === i && modeT > 20) stageGo(); else stageSel = i; } });
  }
  if (p.pages > 1){ const next = (p.page + 1) % p.pages, last = next === 0; moreTile(x0 + 7 * (w + gap), y0, w, h * 2 + gap, p.n - (p.page + 1) * p.per, last, p.pages, p.page, () => { stageSel = next * p.per; }); }
  text('ontouchstart' in window ? 'TAP A STAGE, THEN FIGHT!' : 'ARROWS: PICK  Z: FIGHT  X: BACK', W - 3, H - 7, '#8a7aa8', 1, 'right');
}
