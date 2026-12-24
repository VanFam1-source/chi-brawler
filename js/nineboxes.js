"use strict";
// ============================================================
//  CHI BRAWLERS — the nine boxes: the last shot of the story opening.
//  One goon is knocked from box to box in a snake (left to right, back,
//  left to right) by eight fighters on eight stages, and lands at Iron
//  Mike's feet. Everybody strikes a pose, the boxes go dark one by one.
//  Drawn with the fighters' own frames; js/story.js plays it as CLIPS.nine.
// ============================================================
(() => {
const BW = 204, BH = 110, GX = 7, GY = 7, X0 = 7, Y0 = 8;
const BOX = [[0,0],[1,0],[2,0],[2,1],[1,1],[0,1],[0,2],[1,2],[2,2]].map(([c, r]) => [X0 + c * (BW + GX), Y0 + r * (BH + GY)]);
// who, wind-up frame, hit frame, after frame, stage, crop x, fighter x in the box, facing, goon x/height at the hit
const CAST = [
  ['brandon','kwind2','round','stance',0,130,62,1,118,46], ['julio','upperw','upper','victory',4,60,70,1,112,58], ['drew','haymw','haym','stance',5,150,72,1,124,56],
  ['sean','set0','tackle','roar',3,140,138,-1,84,40], ['lacey','kwind','kick2','stance',9,140,132,-1,86,48], ['brian','hug','suplex','victory',10,120,124,-1,76,44],
  ['juniper','pwind','throw','snarl',14,170,66,1,118,34], ['madi','turn0','round','curtsy',8,150,76,1,124,48], ['goonboss','stance','stance','pwind',12,150,140,-1,62,8]];
const T = [54, 92, 126, 158, 188, 215, 240, 264, 292], END = 392, FEET = 98;
const hitAt = i => [BOX[i][0] + CAST[i][8], BOX[i][1] + FEET - CAST[i][9]];
const fr = (id, n, x, y, dir, rot, white) => { const a = ARTIMG[id]; if (!a) return; if (dir < 0 && !rot && a.frames[n + '_L']){ n += '_L'; dir = 1; } const q = a.frames[n] || a.frames.stance; ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (rot){ ctx.rotate(rot); ctx.scale(dir, 1); ctx.drawImage(white ? a.white : a.img, q[0], q[1], q[2], q[3], -q[2] / 2, -q[3] / 2, q[2], q[3]); } else { ctx.scale(dir, 1); ctx.drawImage(white ? a.white : a.img, q[0], q[1], q[2], q[3], -q[4], -q[5], q[2], q[3]); } ctx.restore(); };
function goon(t){ // where he is: screen spot, spin
  if (t < T[0]) return null;
  let i = 0; while (i < 8 && t >= T[i + 1]) i++;
  if (i === 8) return { x:hitAt(8)[0], y:BOX[8][1] + FEET, down:1 };
  const a = hitAt(i), b = hitAt(i + 1), k = Math.max(0, t - T[i] - 5) / (T[i + 1] - T[i] - 5), flat = BOX[i][1] === BOX[i + 1][1];
  return { x:a[0] + (b[0] - a[0]) * k, y:a[1] + (b[1] - a[1]) * k - (flat ? Math.sin(k * Math.PI) * 16 : 0), rot:(BOX[i + 1][0] >= BOX[i][0] ? 1 : -1) * k * 6.28, hit:t - T[i] < 6 };
}
function draw(t){ // on the doubled canvas, 640 wide in the middle of it
  ctx.save(); ctx.setTransform(1, 0, 0, 1, W - 320, 0);
  const g = goon(t), fin = t - 330; // 330: everybody strikes a pose at once
  CAST.forEach((c, i) => {
    const on = i === 0 ? 8 : T[i] - 26, d = t - T[i], [bx, by] = BOX[i]; if (t < on) return;
    const gone = t - END - [4,1,7,3,0,5,8,2,6][i] * 5; if (gone > 24) return; // boxes go dark one by one
    const open = Math.min(1, (t - on) / 7), sh = d >= 0 && d < 9 ? [(d % 4 < 2 ? 3 : -3), (d % 3) - 1] : fin >= 0 && fin < 8 ? [0, fin % 4 < 2 ? 2 : -2] : [0, 0];
    const w = BW, h = Math.max(2, Math.round(BH * open)), y = by + Math.round((BH - h) / 2);
    ctx.fillStyle = d >= 0 && d < 6 ? '#fff' : '#b8b4c8'; ctx.fillRect(bx - 2, y - 2, w + 4, h + 4);
    ctx.save(); ctx.beginPath(); ctx.rect(bx, y, w, h); ctx.clip();
    const st = stageArt[c[4]], pic = st.painted || st.near, sx = c[5] + (d > 0 ? Math.min(14, d * 0.25) * c[7] : 0);
    ctx.drawImage(pic, sx, 60, BW / 1.15, BH / 1.15, bx + sh[0], by + sh[1], BW, BH);
    ctx.fillStyle = 'rgba(14,8,44,.5)'; ctx.fillRect(bx, by, w, BH); const gr = ctx.createLinearGradient(0, by, 0, by + BH); gr.addColorStop(0, 'rgba(255,90,20,0)'); gr.addColorStop(1, 'rgba(255,90,20,.3)'); ctx.fillStyle = gr; ctx.fillRect(bx, by, w, BH);
    if (d > -8 && d < 14 && i < 8){ ctx.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 14; k++){ const yy = by + (k * 37 + t * 3) % BH, ww = 30 + k * 17 % 60; ctx.fillRect(bx + ((k * 61 + t * 14 * c[7]) % (BW + 90) + BW + 90) % (BW + 90) - 60, yy, ww, 1); } }
    const fx = bx + c[6] + sh[0] + (d >= 0 && i < 8 ? Math.min(8, d) * c[7] : 0) + (i === 3 && d < 0 ? 34 - Math.max(0, d + 10) * 3.4 : 0), fy = by + FEET + sh[1];
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(Math.round(fx - 20), fy - 1, 40, 3);
    const n = i === 8 ? (fin >= 0 ? c[3] : 'stance') : fin >= 0 && i !== 6 && i !== 3 && i !== 7 ? 'intro' : d < -1 ? c[1] : d < 24 ? c[2] : c[3];
    if (i === 0 && !g) fr('goonpunk', 'stance', bx + c[8] + 12, fy, -1);
    fr(c[0], n, fx, fy, c[7]);
    if (g){ if (g.down){ if (i === 8) fr('goonpunk', 'lie', g.x, g.y + 4, 1); } else fr('goonpunk', g.hit ? 'hit' : 'fallb', g.x, g.y, 1, g.rot || 0.01, g.hit && t % 2 === 0); }
    if (d >= 0 && d < 12){ const [hx, hy] = i < 8 ? hitAt(i) : [bx + c[8], fy]; ctx.fillStyle = d < 6 ? '#fff' : '#ffd447'; for (let k = 0; k < 10; k++){ const an = k * 0.63 + i, r0 = 6 + d * 3, r1 = 16 + d * 5; for (let r = r0; r < r1; r += 2) ctx.fillRect(Math.round(hx + Math.cos(an) * r), Math.round(hy + Math.sin(an) * r * 0.8), 2, 2); } }
    if (!CALM && d >= 0 && d < 3){ ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(bx, by, w, BH); }
    if (!CALM && fin >= 0 && fin < 12){ ctx.fillStyle = 'rgba(255,255,255,' + (1 - fin / 12) + ')'; ctx.fillRect(bx, by, w, BH); }
    if (d > 26 && fin < 0){ ctx.fillStyle = 'rgba(0,0,10,.35)'; ctx.fillRect(bx, by, w, BH); } // the box he left dims, so the eye follows him
    ctx.restore();
    if (gone > 0){ ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, Math.ceil(gone / 6) / 4) + ')'; ctx.fillRect(bx - 3, by - 3, BW + 6, BH + 6); }
  });
  ctx.restore();
}
const HIT = ['heavy', 'heavy', 'kohit', 'tackle', 'hit', 'stomp', 'growl', 'heavy', 'wall'];
function sound(t){
  const i = T.indexOf(t); if (i >= 0){ sfx(HIT[i], 14); if (i === 3 || i === 8) buzz(60); }
  if (T.some((q, k) => k > 0 && t === q - 14)) sfx('whiff');
  if (t === 330) sfx('special');
}
CLIPS.nine = { len:END + 84, draw, sound };
})();
