"use strict";
// ============================================================
//  CHI BRAWLERS — render: draws the fight, HUD, overlays, title and
//  fighter select from the fight state. Front end only.
// ============================================================
function poseOf(f){
  if (f.swept > 0 && (f.state === 'idle' || f.state === 'walk')) return [(ARTIMG[f.def.id] || { frames:{} }).frames.swept ? 'swept' : 'hurt', 1]; // dragged off balance by Madi's cyclone
  switch (f.state){
    case 'idle': if (f.rageT > 0 && mode !== 'champ') return ['snarl' + (Math.floor(gt / 8) % 2), 1]; if (unseen(f)) return ['sneak', 1]; return [mode === 'intro' ? 'intro' : 'idle' + (Math.floor((gt + f.x) / 22) % 2), 1];
    case 'fetch': case 'walk': if (f.rageT > 0) return ['rwalk' + (Math.floor(f.anim / 7) % 4), 1]; return ['walk' + (Math.floor(f.anim / 7) % 4), 1];
    case 'attack': { const mv = f.mv, ph = f.t <= mv.su ? 0 : f.t <= mv.su + mv.ac ? 1 : 2; if (!ph && mv.wind2 && f.t > (mv.wind2At || mv.su / 2)) return [mv.wind2, 1]; if (mv.flipBack && ph === 2 && Math.abs((f.t - mv.su - mv.ac) / 14 - 0.5) < 0.22) return ['flash2', 1]; return mv.poseFn ? mv.poseFn(f, ph) : [mv.poses[ph === 2 && mv.poses[3] && f.t > mv.su + mv.ac + mv.rc * 0.6 ? 3 : ph], 1]; } // an optional 4th pose = the last part of the follow-through; wind2 = the second half of the wind-up; flash2 = upside down in Lacey's backflip
    case 'jump': if (f.airAtk && f.airAtk.mv) return [airPose(f.airAtk), 1]; return [f.airAtk && !f.airAtk.done && f.airAtk.t < 26 ? f.airAtk.pose : 'jump', 1];
    case 'land': return [f.landPose || 'land', 1];
    case 'dash': { const b = blinkOf(f); if (b != null) return [b === 2 ? 'appear' : 'vanish', 1]; }
      if (f.def.cartDash){ const k = 1 - f.t / f.def.dash[1]; return k < 0.36 ? ['cart1', 1] : k < 0.68 ? ['cart2', 1] : ['cart1', -1]; }
      return [f.def.flipDash ? (sideDash(f) ? (Math.abs(f.t / f.def.dash[1] - 0.5) < 0.2 ? 'cart2' : 'cart1') : 'tuck') : 'dash', 1];
    case 'hurt': return [f.hurtHeavy ? 'hurt2' : 'hurt', 1];
    case 'cyclone': { const w = WIVES[f.def.id]; return [f.t <= w.wind ? 'cycw' : f.t > w.wind + w.dur ? 'curtsy' : f.kickT > 0 ? 'cyckick' : 'cyc' + (Math.floor(f.t / 3) % 4), 1]; }
    case 'ricochet': { const r = f.rico; return [!r || r.ph === 'coil' ? 'coil' : r.ph === 'fly' ? 'rocket' : r.ph === 'land' && f.z <= 0 ? 'bland' : r.pt < 3 ? 'rhit' : 'tuck', 1]; }
    case 'fall': return [f.vz > 0 || Math.abs(f.vx) > 1.5 ? 'fallup' : 'fall', 1];
    case 'down': return ['down', 1];
    case 'dead': return ['dead', 1];
    case 'getup': return ['getup', 1];
    case 'victory': return [f.def.win2 && gt % 110 > 60 ? 'win2' : 'victory', 1];
    case 'super': { const s = f.sup, T = s.t; if (s.ph === 'set') return [T < s.w.set - 14 ? 'set0' : 'set1', 1]; if (s.ph === 'run') return [T < 5 ? 'burst0' : 'sprint' + (Math.floor(T / 5) % 2), 1]; if (s.ph === 'leap') return [T < 3 ? 'leap' : 'tackle', 1]; return [s.hit ? (T < 10 ? 'tackle' : 'roar') : 'land', 1]; }
    case 'pin': return ['fallup', 1];
    case 'grab': return [f.held && f.held.kind !== 'pizza' ? 'scoop' : 'grab', 1];
    case 'call': return ['call', 1];
    case 'dazed': return ['dazed', 1];
    case 'carry': return [f.held && f.held.kind !== 'pizza' ? 'hold' : f.carryMove ? 'carrywalk' : 'carry', 1]; // the pizza is painted into its own frames; anything else is drawn in empty hands
    case 'toss': return f.suplex > 0 ? [f.suplex > 14 ? 'hug' : 'suplex', 1] : [f.tossed && f.tossed !== 'pizza' ? 'hurl' : f.t <= 6 ? 'toss' : 'tossed', 1];
    case 'splat': return [f.splat && f.splat !== 'pizza' ? f.splat + (f.splatT < 16 ? '1' : '2') : 'splat', 1];
  }
  return ['idle0', 1];
}
// a jump attack of his own: wind-up, then the hit frame (a fast one steps through several), held till he lands
function airPose(a){
  const mv = a.mv, n = a.t - mv.su - 1; if (n < 0) return mv.poses[0];
  return mv.poses[1 + (mv.multi ? Math.min(mv.poses.length - 3, Math.floor(n / mv.multi)) : 0)];
}
// Lacey's flips: how far round she is (0..1 of a turn, forwards) and how high she hops while she spins; the picture only, no rules
const sideDash = f => Math.abs(f.dashVy) > Math.abs(f.dashVx); // up or down the street: a cartwheel instead of a roll
function flipOf(f, pose){
  if (f.state === 'ricochet') return pose === 'tuck' ? { turn:(gt / 13) % 1, lift:0 } : null; // Bryn tumbling between hits
  const mv = f.mv, up = k => Math.sin(clamp(k, 0, 1) * Math.PI);
  if (!f.def.flipDash) return null;
  if (f.state === 'dash'){ const n = f.def.dash[1], k = 1 - f.t / n; if (pose === 'cart1' || pose === 'cart2') return { turn:0, lift:0 }; return { turn:k, lift:up(k) * 16 }; }
  if (f.state !== 'attack' || !mv || !mv.hop) return null;
  const hit = mv.su + mv.ac;
  if (mv.flipBack){ if (f.t <= mv.su) return null; if (f.t <= hit) return { turn:0, lift:8 }; const k = (f.t - hit) / 14; if (pose === 'flash2') return { turn:0.5 - k, lift:8 + up(k) * 10 }; return k < 1 ? { turn:-k, lift:8 + up(k) * 10 } : null; }
  if (mv.wind2 && pose === mv.wind2) return { turn:0, lift:up(f.t / (hit + 4)) * 18 };
  return f.t <= mv.su ? { turn:f.t / (mv.wind2At || mv.su), lift:up(f.t / (hit + 4)) * 18 } : f.t <= hit + 4 ? { turn:0, lift:up(f.t / (hit + 4)) * 18 } : null;
}
// frames a fighter may have in two strengths: try the richer one first
const POSE_HI2 = { hurt2:'hit2', fallup:'knock', dead:'ko', dazed:'dazed' };
function drawFighter(f, sx_, sy_, opts = {}){
  if (f.state === 'duo' && f.duo && !opts.pose && drawDuo(f, sx_, sy_)) return;
  // hit feel: the fighter who just got hit shudders while the impact freeze holds the frame
  if (!opts.pose && blinkOf(f) === 1) return; // Evan isn't there right now
  if (hitStop > 0 && f.flash > 0 && f.hp >= 0) sx_ += (gt % 2 ? 1 : -1);
  let [pose, flip] = opts.pose ? [opts.pose, 1] : poseOf(f);
  if (f.def.poseAlias && f.def.poseAlias[pose]) pose = f.def.poseAlias[pose];
  const flp = opts.pose ? null : flipOf(f, pose); if (flp) sy_ -= flp.lift;
  if (pose === 'tuck' && !flp && f.state === 'attack') pose = 'land'; // the flip is over
  const white = f.flash > 3;
  let art = ARTIMG[f.def.id], hulkArt = false;
  if (f.hulk > 0 && f.hulk <= 520 && f.hulk >= 20 && ARTIMG[f.def.id + 'hulk']){ art = ARTIMG[f.def.id + 'hulk']; hulkArt = true; }
  if (f.guitar > 0 && ARTIMG[f.def.id + 'guitar']){ art = ARTIMG[f.def.id + 'guitar']; hulkArt = true; } // Ish holding Robyn's guitar
  if (art){
    if (f.invuln > 0 && !unseen(f) && f.state !== 'attack' && f.state !== 'super' && f.state !== 'cyclone' && f.state !== 'ricochet' && Math.floor(gt / 3) % 2) return;
    if (f.state === 'dead' && (rush || gaunt) && !f.isPlayer && f.t > 60 && Math.floor(gt / 4) % 2) return; // brawl: the KO'd lie there till the round ends
    let ent = POSE_HI2[pose] && art.frames[POSE_HI2[pose]] ? [POSE_HI2[pose]] : ARTPOSE_HI[pose];
    if (!ent || !art.frames[ent[0]]) ent = ARTPOSE[pose] || ['stance'];
    if (hulkArt && !art.frames[ent[0]]){ art = ARTIMG[f.def.id]; hulkArt = false; }
    if (!art.frames[ent[0]]) ent = GOONPOSE[pose] || ['stance'];
    if (!art.frames[ent[0]]) ent = [art.frames.stance ? 'stance' : 'idle']; // summon-only sheets have no fighting stance
    if (f.guitar > 0 && hulkArt && ent[0] === 'walk4') ent = ['walk2']; // ishguitar's walk4 holds the guitar differently; skip it
    const [fname, tilt = 0, drop = 0] = ent;
    const leftArt = f.facing * flip < 0 && art.frames[fname + '_L'];
    const [sx, sy, w, h, ax, ay] = leftArt || art.frames[fname];
    const bob = (fname === 'pback' || fname === 'kland') && pose.startsWith('walk') ? 1 : 0;
    ctx.save(); ctx.translate(Math.round(sx_), Math.round(sy_) + drop + bob);
    if (f.facing * flip < 0 && !leftArt) ctx.scale(-1, 1);
    if (f.hulk > 0 && !hulkArt){ const big = f.hulk > 520 ? 1 + (HULK - 1) * (540 - f.hulk) / 20 : f.hulk < 20 ? 1 + (HULK - 1) * f.hulk / 20 : HULK; ctx.scale(big, big); }
    if (f.pin){ ctx.translate(0, -h / 2); ctx.rotate(f.pin.spin * (f.facing < 0 && !leftArt ? -1 : 1)); ctx.translate(0, h / 2); } // tumbling off the wall and the ceiling
    if (flp && flp.turn && pose === 'tuck'){ ctx.translate(0, -h / 2); ctx.rotate(flp.turn * Math.PI * 2); ctx.translate(0, h / 2); }
    const tl = leftArt ? -tilt : tilt; // unflipped left-facing frames lean the other way
    if (Math.abs(tl) > 1.5){ ctx.translate(leftArt ? -h / 2 : h / 2, -ax); ctx.rotate(tl); } // lying flat, head behind
    else if (tl) ctx.rotate(tl);                                          // lean back from the feet
    if (f.healGlow > 0 && gt % 4 < 2){ ctx.globalAlpha = f.healGlow / 50; for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(art.white, sx, sy, w, h, -ax + ox, -ay + oy, w, h); ctx.globalAlpha = 1; }
    ctx.drawImage(white ? art.white : art.img, sx, sy, w, h, -ax, -ay, w, h);
    ctx.restore();
    if (f.state === 'splat' && !fname.startsWith(f.splat)) drawWorn(f, sx_, sy_, h);
    // Ish's guitar before art/ishguitar.png exists: the code-drawn guitar at art size
    if (f.guitar > 0 && !ARTIMG[f.def.id + 'guitar']){ const g = f.def.geo || 2; ctx.save(); ctx.translate(Math.round(sx_), Math.round(sy_)); ctx.scale(f.facing * flip < 0 ? -g : g, g); drawGuitar(pose, f.def); ctx.restore(); }
    if (f.hulk > 0 && gt % 10 < 5){ ctx.fillStyle = 'rgba(140,255,90,.8)'; ctx.fillRect(Math.round(sx_) + rand(-14, 14), Math.round(sy_) - rand(10, h * HULK), 2, 2); }
    if (f.state === 'dazed' || (f.state === 'splat' && THROWABLES[f.splat].stars)) for (let k = 0; k < 3; k++){ const an = gt / 8 + k * 2.1; ctx.fillStyle = k % 2 ? '#ffd447' : '#5fd6c8'; ctx.fillRect(Math.round(sx_ + Math.cos(an) * 10), Math.round(sy_ - h - 6 + Math.sin(an) * 3), 2, 2); }
    return;
  }
  const sx = sx_, sy = sy_, spr = getSprite(f.def, pose, white);
  const dirx = f.facing * flip;
  const x = Math.round(sx), y = Math.round(sy);
  if (f.invuln > 0 && !unseen(f) && f.state !== 'attack' && f.state !== 'super' && f.state !== 'cyclone' && f.state !== 'ricochet' && Math.floor(gt / 3) % 2) return;
  if (f.state === 'dead' && (rush || gaunt) && !f.isPlayer && f.t > 60 && Math.floor(gt / 4) % 2) return; // brawl: the KO'd lie there till the round ends
  // stand-ins for fighters still waiting on art (Mike, Ish) are drawn at their fight size (geo 2)
  const g = f.def.standin ? f.def.geo || 1 : 1;
  ctx.save(); ctx.translate(x, y);
  ctx.scale(dirx < 0 ? -g : g, g);
  if (flp && flp.turn && pose === 'tuck'){ ctx.translate(0, -18); ctx.rotate(flp.turn * Math.PI * 2); ctx.translate(0, 18); }
  ctx.drawImage(spr, -OX, -OY);
  if (f.guitar > 0) drawGuitar(pose, f.def);
  ctx.restore();
}
// a couple mid-special, drawn from their own sheet (art/tifkiss.png, rachelride.png, andylift.png); Erica keeps her own
// art with rolled-up Julio (art/julioball.png) over her head. Falls back to her normal pose if the sheet is missing.
function duoFrame(f){
  const T = f.t, k = f.duo.w.kind, step4 = Math.floor(f.anim / 9) % 4;
  if (k === 'kiss') return T < 18 ? 'kissrun' : T < 40 ? 'kisshold' : T < 54 ? 'kisslean' : T < 68 ? 'kiss' : T < KISS_AT ? 'kiss2' : T < KISS_AT + 30 ? 'kissburst' : 'kisswin';
  if (k === 'ride') return T < 16 ? 'ridehop' : T > f.duo.w.dur - 18 ? 'ridewin' : f.bumpT > 0 ? 'rideram' : f.running ? 'ride' + (step4 + 1) : 'ride0';
  if (k === 'carry') return T < 12 ? 'carryscoop' : T >= f.duo.w.dur ? 'carrywin' : f.bumpT > 0 ? 'carryhit' : f.running ? 'carry' + (step4 + 1) : 'carry0';
  if (k === 'lift') return T < 12 ? 'liftscoop' : T < 24 ? 'liftup' : T >= f.duo.w.dur ? 'liftwin' : f.bumpT > 0 ? 'lifthit' : f.running ? 'lift' + (step4 % 2 + 2) : 'lift' + (Math.floor(T / 20) % 2);
  return null;
}
function drawFrame(art, name, x, y, dir, glow){
  const fr = art && art.frames[name]; if (!fr) return false; const [sx, sy, w, h, ax, ay] = fr;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (dir < 0) ctx.scale(-1, 1);
  if (glow){ ctx.globalAlpha = 0.5 + 0.3 * Math.sin(gt / 4); for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(art.white, sx, sy, w, h, -ax + ox, -ay + oy, w, h); ctx.globalAlpha = 1; }
  ctx.drawImage(art.img, sx, sy, w, h, -ax, -ay, w, h); ctx.restore(); return true;
}
function drawDuo(f, x, y){
  const w = f.duo.w, name = duoFrame(f);
  if (w.kind === 'ball'){ const art = ARTIMG[f.def.id], T = f.t, held = T < BALL_HOLD;
    if (!drawFrame(art, held ? (T < 12 ? 'grab' : 'lift') : 'throw', x, y, f.facing) && !drawFrame(art, held ? 'carry' : 'punch', x, y, f.facing)) drawFrame(art, 'stance', x, y, f.facing);
    if (held) drawFrame(ARTIMG[w.art], 'ball0', x + (T < 12 ? f.facing * 14 : 0), y - (T < 12 ? 0 : 54 + Math.round(Math.sin(T / 4))), f.facing, 1);
    return true; }
  if (w.kind === 'encore'){ // two sheets: Ish solos behind her, she plays along and slides onto her knees for the last wave
    const T = f.t, next = WAVE_AT.find(q => q >= T - 10), hit = next !== undefined && T >= next, his = next === undefined ? 'horns' : hit ? 'strum2' : next - T < 12 ? 'strum1' : 'shred', her = ARTIMG[f.def.id];
    if (!ARTIMG[w.art]) return false;
    drawWaves(f.duo, Math.round(cam)); drawFrame(ARTIMG[w.art], his, x - f.facing * 20, y - 3 - (hit ? 1 : 0), f.facing);
    return drawFrame(her, T > WAVE_AT[2] - 8 && T < WAVE_AT[2] + 26 ? 'dashatk' : next === undefined ? 'cheer' : hit ? 'act2' : 'act1', x + f.facing * 6, y + (T % 14 < 7 ? 0 : 1), f.facing); }
  if (w.kind === 'kiss' && f.t < KISS_AT + 24) drawSpotlight(x, y, Math.min(1, f.t / 14, (KISS_AT + 24 - f.t) / 20));
  return drawFrame(ARTIMG[w.art], name, x, y, f.facing, w.kind === 'ride' || (w.kind === 'lift' && f.healGlow > 0));
}
// the stage light that finds Tiffany and Brandon
function drawSpotlight(x, y, k){
  ctx.save(); x = Math.round(x); y = Math.round(y);
  ctx.globalAlpha = 0.45 * k; ctx.fillStyle = '#0a0618'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.3 * k; ctx.fillStyle = '#fff2b8'; ctx.beginPath(); ctx.moveTo(x - 10, 0); ctx.lineTo(x + 10, 0); ctx.lineTo(x + 46, y); ctx.lineTo(x - 46, y); ctx.fill();
  ctx.globalAlpha = 0.45 * k; ctx.beginPath(); ctx.ellipse(x, y, 46, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
// the big heart that knocks everybody down: grows out of the kiss and fades
function drawHeartBlast(f, x, y){
  const k = 1 - f.blast / 40, s = 6 + k * 120; ctx.save(); ctx.translate(Math.round(x), Math.round(y - 44)); ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
  for (const [m, col, fill] of [[1, '#ff5a9a', 0], [0.82, '#ff8ac8', 0], [0.6, '#ffd0e6', 1]]){ const r = s * m; ctx.beginPath(); ctx.moveTo(0, r * 0.8); ctx.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.7, -r, 0, -r * 0.35); ctx.bezierCurveTo(r * 0.7, -r, r * 1.4, -r * 0.1, 0, r * 0.8); ctx.closePath();
    if (fill){ ctx.globalAlpha *= 0.35; ctx.fillStyle = col; ctx.fill(); } else { ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, 5 * (1 - k)); ctx.stroke(); } }
  ctx.restore();
}
// Mike's dash shield: a flickering bubble while it lasts
function drawShield(f, x, y){
  const h = f.def.h, k = f.shieldT < 8 && gt % 2 ? 0.4 : 1;
  ctx.save(); ctx.globalAlpha = 0.35 * k; ctx.fillStyle = '#7ff7ff'; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y - h / 2), f.def.hw + 8, h / 2 + 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.9 * k; ctx.strokeStyle = '#e8ffff'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
}
// a code-drawn guitar in a stand-in's hands (the real art bakes it into art/ishguitar.png)
function drawGuitar(pose, d){
  const H0 = -d.legU - d.legL - d.torso + 4; // about chest height, in sprite pixels
  const body = (x, y) => { ctx.fillStyle = '#7a2a10'; ctx.fillRect(x - 1, y - 1, 8, 7); ctx.fillStyle = '#d0562a'; ctx.fillRect(x, y, 6, 5); ctx.fillStyle = '#1a1010'; ctx.fillRect(x + 2, y + 2, 2, 1); };
  const neck = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); ctx.fillStyle = '#4a2e18'; for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 2, 2); ctx.fillStyle = '#e8e0c8'; ctx.fillRect(x1 - 1, y1 - 1, 3, 2); };
  if (pose === 'gswing' || pose === 'gback'){ neck(4, H0 + 2, 14, H0 + 2); body(14, H0 - 1); }
  else if (pose === 'graise'){ neck(0, H0 - 6, 0, H0 - 22); body(-3, H0 - 30); }
  else if (pose === 'gsmash'){ neck(6, H0 + 2, 16, H0 + 12); body(15, H0 + 11); }
  else if (pose === 'gwind'){ neck(-2, H0 + 4, -14, H0 - 4); body(-20, H0 - 8); }
  else { neck(-4, H0 + 10, 8, H0 - 6); body(-8, H0 + 8); }
}
// the wives' finishers: a small effect while the hit is out (mv.fx)
// ---------- Madi's cyclone: a funnel of ribbons and stage glitter round her; back = the half behind her, drawn first ----------
function drawCyclone(f, x, y, back){
  const w = WIVES[f.def.id], T = f.t - w.wind; x = Math.round(x); y = Math.round(y);
  const k = clamp(T < 0 ? (T + w.wind) / w.wind * 0.35 : T < 10 ? 0.35 + T * 0.065 : 1, 0, 1) * clamp((w.dur + 10 - T) / 10, 0, 1); if (k <= 0) return;
  ctx.save();
  if (back && T > 0){ // how far it reaches: rings on the street closing in on her
    for (let n = 0; n < 3; n++){ const q = 1 - (gt / 40 + n / 3) % 1; ctx.globalAlpha = 0.45 * k * (1 - q * 0.7); ctx.strokeStyle = n % 2 ? '#ffffff' : w.col; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, w.radius * q, w.radius * q * 0.2, 0, 0, Math.PI * 2); ctx.stroke(); }
    for (let n = 0; n < 16; n++){ const q = 1 - (gt / 26 + n * 0.37) % 1, s = n % 2 ? 1 : -1, r = 26 + (w.radius - 26) * q; ctx.globalAlpha = 0.7 * k * (1 - q * 0.6); ctx.fillStyle = n % 3 ? '#ffffff' : w.col; ctx.fillRect(Math.round(x + s * r), Math.round(y - 6 - (n * 17) % 64), 5 + n % 3 * 3, 1); }
  }
  const h = f.def.h + 18;
  for (let n = 0; n < 7; n++){ // the funnel, wider toward the top
    const u = n / 6, r = Math.max(1, (12 + u * 24) * k + Math.sin(gt / 5 + n) * 2), cy = y - 3 - u * h, a0 = gt * 0.42 + n * 1.1;
    ctx.lineWidth = n % 2 ? 2 : 3; ctx.strokeStyle = n % 3 === 0 ? '#ffffff' : n % 3 === 1 ? w.col : '#e6c8f0'; ctx.globalAlpha = (back ? 0.5 : 0.9) * k;
    ctx.beginPath(); ctx.ellipse(x + Math.sin(gt / 9 + u * 3) * 3, cy, r, r * 0.28, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI); ctx.setLineDash([r * 1.1, r * 0.5]); ctx.lineDashOffset = -a0 * 14; ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let n = 0; n < 14; n++){ const an = gt * 0.24 + n * 0.9, u = (n * 0.137 + gt / 70) % 1, r = (14 + u * 25) * k; if ((Math.sin(an) < 0) !== back) continue; ctx.globalAlpha = k; ctx.fillStyle = n % 2 ? '#ffffff' : '#ffe9a8'; const s = (gt + n * 5) % 12 < 4 ? 2 : 1; ctx.fillRect(Math.round(x + Math.cos(an) * r), Math.round(y - 3 - u * h + Math.sin(an) * r * 0.28), s, s); }
  ctx.restore();
}
function drawSigFx(f, x, y){
  const mv = f.mv, k = (f.t - mv.su) / mv.ac; if (k <= 0 || k > 1.6) return;
  const d = f.facing, hy = y - f.def.h * 0.68; ctx.save(); ctx.globalAlpha = clamp(1.6 - k, 0, 1);
  if (mv.fx === 'glow'){ // Andy: a burst of green light off her palms
    const cx = x + d * 26, r = 5 + k * 14; ctx.fillStyle = 'rgba(154,255,106,.45)'; ctx.beginPath(); ctx.arc(cx, hy + 6, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4ffd8'; ctx.beginPath(); ctx.arc(cx, hy + 6, r * 0.45, 0, Math.PI * 2); ctx.fill();
  } else if (mv.fx === 'streak'){ // Trent: speed lines behind the fist
    for (let n = 0; n < 6; n++){ const len = 26 + (n * 7) % 18, yy = Math.round(hy - 8 + n * 7); ctx.fillStyle = n % 2 ? '#ffffff' : '#ffe08a'; ctx.fillRect(Math.round(d > 0 ? x - 14 - len - k * 10 : x + 14 + k * 10), yy, len, 1); }
  } else if (mv.fx === 'rise'){ // Andy's uppercut: the glow climbs with her fist
    const cx = x + d * 14, cy = hy + 14 - k * 34; ctx.fillStyle = 'rgba(154,255,106,.4)'; ctx.beginPath(); ctx.ellipse(cx, cy + 10, 7, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4ffd8'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  } else if (mv.fx === 'ribbon'){ // Madi: a silver ribbon follows the foot round
    const mid = y - f.def.h * 0.45; for (let n = 0; n < 9; n++){ const an = k * 5.2 - n * 0.22, c = Math.cos(an); ctx.globalAlpha = clamp(1.6 - k, 0, 1) * (1 - n / 10); ctx.fillStyle = n % 2 ? '#cfe8ff' : '#ffffff'; ctx.fillRect(Math.round(x + d * c * 33), Math.round(mid + Math.sin(an) * 7), 3, 2); }
  } else if (mv.fx === 'arc'){ // Maria: a rainbow follows her foot
    const low = mv.z0 < 4, high = mv.z0 > 10, a0 = low ? 0.5 : high ? 0.7 : 0.45, a1 = low ? -0.1 : high ? -1.1 : -0.35, ey = y - f.def.h * (low ? 0.2 : 0.42), end = a0 + (a1 - a0) * Math.min(1, 0.4 + k); // already well on its way when the hit freezes the picture
    for (let n = 0; n < 6; n++){ ctx.strokeStyle = MAGIC[n]; ctx.lineWidth = 2; ctx.beginPath(); if (d > 0) ctx.arc(x, ey, 46 - n * 2, end, a0); else ctx.arc(x, ey, 46 - n * 2, Math.PI - a0, Math.PI - end); ctx.stroke(); }
    starAt(Math.round(x + d * Math.cos(end) * 44), Math.round(ey + Math.sin(end) * 44), 4, '#ffffff');
  } else if (mv.fx === 'rainbow'){ // Maria's spins and flips: ribbons of every color wind round her
    const mid = y - f.def.h * 0.5; for (let n = 0; n < 30; n++){ const an = k * 6 - n * 0.16, r = 38 - (n % 6); ctx.globalAlpha = clamp(1.6 - k, 0, 1) * (1 - n / 34); ctx.fillStyle = MAGIC[n % 6]; ctx.fillRect(Math.round(x + d * Math.cos(an) * r), Math.round(mid + Math.sin(an) * (mv.flipBack ? 30 : 10) + (n % 6) * 2 - 5), 4, 2); }
  } else if (mv.fx === 'zap'){ // Evan's punches: a burst of color off each fist, a new color every punch
    const up = mv.z1 > 40, cx = Math.round(x + d * (up ? 16 : mv.r1 * 1.75)), cy = Math.round(y - f.def.h * (up ? 0.95 : mv.z0 < 6 ? 0.5 : 0.62)), r = 4 + k * 13, col = MAGIC[mv.hue];
    ctx.globalAlpha *= 0.4; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.globalAlpha = clamp(1.6 - k, 0, 1);
    for (let n = 0; n < 7; n++){ const an = n * 0.9 + mv.hue; starAt(Math.round(cx + Math.cos(an) * r * 1.3), Math.round(cy + Math.sin(an) * r * 1.3), n % 2 ? 1 : 2, n % 3 ? col : '#ffffff'); }
  } else if (mv.fx === 'wand'){ // the wand goes off: a cone of every color with stars flying out of it
    const cx = x + d * 40, cy = y - f.def.h * 0.64; for (let n = 5; n >= 0; n--){ ctx.globalAlpha = 0.75 * clamp(1.6 - k, 0, 1); ctx.fillStyle = MAGIC[n]; ctx.beginPath(); ctx.arc(cx + d * k * 16, cy, (5 + n * 3) * Math.min(1, 0.4 + k), 0, 7); ctx.fill(); }
    ctx.globalAlpha = clamp(1.6 - k, 0, 1); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx + d * k * 16, cy, 5, 0, 7); ctx.fill();
    for (let n = 0; n < 12; n++){ const an = (n / 11 - 0.5) * 2.2, r = 14 + k * (20 + n % 3 * 7); starAt(Math.round(cx + d * Math.cos(an) * r), Math.round(cy + Math.sin(an) * r), n % 3 ? 2 : 3, MAGIC[n % 6]); }
  } else if (mv.fx === 'fists'){ // Bryn's flurry: ghost fists all over the space in front of her
    const p = (f.t - mv.su) / 4; ctx.globalAlpha = 1; for (let n = 0; n < 5; n++){ const s = ((n * 37 + Math.floor(p) * 53) % 97) / 97, q = (p + n * 0.21) % 1, fx = Math.round(x + d * (12 + q * 24)), fy = Math.round(y - f.def.h * (0.42 + s * 0.4)); ctx.globalAlpha = 0.75 * (1 - q); ctx.fillStyle = '#ffffff'; ctx.fillRect(fx - (d > 0 ? 9 : 0), fy, 9, 1); ctx.fillStyle = f.def.glove; ctx.fillRect(fx, fy - 2, 5, 5); ctx.fillStyle = '#fff2d8'; ctx.fillRect(fx + (d > 0 ? 3 : 0), fy - 1, 2, 2); }
  } else if (mv.fx === 'splash'){ // Rachel's glass: drops of red fan out
    for (let n = 0; n < 12; n++){ const q = n / 11, r = 14 + k * (22 + n % 4 * 5); ctx.fillStyle = n % 3 ? '#b0203a' : '#e0506a'; const an = -0.7 + q * 1.1; ctx.fillRect(Math.round(x + d * (12 + Math.cos(an) * r)), Math.round(hy + Math.sin(an) * r + k * k * 10), 3, 2); }
  } else if (mv.fx === 'note'){ // Tina: rings of sound roll out in front of her
    ctx.lineWidth = 2; for (let n = 0; n < 3; n++){ const r = 10 + k * 34 - n * 9; if (r < 4) continue; ctx.strokeStyle = n % 2 ? '#ffffff' : '#ff9ad8';
      ctx.beginPath(); ctx.arc(x + d * 8, hy, r, d > 0 ? -0.8 : Math.PI - 0.8, d > 0 ? 0.8 : Math.PI + 0.8); ctx.stroke(); }
  } else if (mv.fx === 'wine'){ // Rachel: a red streak behind the bottle
    ctx.strokeStyle = '#b0203a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + d * 6, hy + 8, 26, d > 0 ? -1.3 : Math.PI + 1.3 - k * 1.5, d > 0 ? -1.3 + k * 1.5 : Math.PI + 1.3); ctx.stroke(); }
  ctx.restore();
}
// Tina's song: musical notes swirl around her; the ground ring shows the reach of the swirl
const NOTE_PX = [[0,1,1],[0,1,0],[0,1,0],[1,1,0],[1,1,0]];
// Mike's piano, in the air and then in pieces
function drawPiano(p, c){
  const art = ARTIMG.mikepiano, x = p.x - c; if (p.wreck <= 1) return;
  drawShadow(x, p.y, p.wreck ? 20 : 12);
  if (p.wreck && p.wreck < 24 && p.wreck % 4 < 2) return; // blinks away
  if (drawFrame(art, p.wreck ? 'pianowreck' : 'pianofly', x, p.y - p.z, 1)) return;
  ctx.fillStyle = '#7a4a24'; ctx.fillRect(Math.round(x - 18), Math.round(p.y - p.z - (p.wreck ? 10 : 28)), 36, p.wreck ? 10 : 28);
}
// Ish's shockwaves: rings on the ground that run out from the couple across the stage
function drawWaves(a, c){
  for (const v of a.waves || []){ const k = 1 - v.r / 420; if (k <= 0) continue;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 106, W, H); ctx.clip(); ctx.lineWidth = Math.max(1, (6 - v.n * 1.5) * k); ctx.globalAlpha = Math.min(1, k * 1.3) * (1 - v.n * 0.15);
    for (const [d, col] of [[0, '#ffffff'], [-5, a.w.col], [-11, '#ffd447']]){ const r = v.r + d; if (r < 2) continue; ctx.strokeStyle = col; ctx.beginPath(); ctx.ellipse(Math.round(v.x - c), Math.round(v.y), r, r / 3, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore(); }
}
function drawSong(a, c){
  if (a.state !== 'act' || a.t <= SONG_BREATH) return;
  const x = a.x - c, y = a.y, R = a.w.radius, art = ARTIMG.notes;
  ctx.save(); ctx.globalAlpha = 0.25 + 0.1 * Math.sin(gt / 6); ctx.strokeStyle = a.w.col; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), R, R / 2, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  for (let k = 0; k < 6; k++){
    const an = gt / 14 + k * Math.PI / 3, nx = Math.round(x + Math.cos(an) * R * 0.9), ny = Math.round(y + Math.sin(an) * R * 0.45 - 30 - 8 * Math.sin(gt / 9 + k));
    if (art){ const fr = art.frames['note' + (k % 4 + 1)] || Object.values(art.frames)[0]; if (fr){ const [sx, sy, w, h, ax, ay] = fr; ctx.drawImage(art.img, sx, sy, w, h, nx - ax, ny - ay, w, h); continue; } }
    const col = ['#ff9ad8', '#ffd447', '#9ad0ff'][k % 3];
    for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (NOTE_PX[r][q]){ ctx.fillStyle = '#16101e'; ctx.fillRect(nx + q * 2 + 1, ny + r * 2 + 1, 2, 2); }
    for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (NOTE_PX[r][q]){ ctx.fillStyle = col; ctx.fillRect(nx + q * 2, ny + r * 2, 2, 2); }
  }
}
const WIFEPOSE = { run:a => 'run' + (Math.floor(a.anim / 6) % 4 + 1), leave:a => 'run' + (Math.floor(a.anim / 6) % 4 + 1), act:a => a.t < (a.w.kind === 'cards' ? 1 : 14) ? 'act1' : 'act2', cheer:() => 'cheer', aim:a => a.t < (a.w.kind === 'cards' ? 8 : AIM_T - 14) ? 'idle' : 'act1' };
// a fighter running in as someone's assist (the husbands): use his fight frames, best one first
const FIGHTERPOSE = {
  run:a => ['walk' + (Math.floor(a.anim / 5) % 4 + 1), 'stance'], leave:a => ['walk' + (Math.floor(a.anim / 5) % 4 + 1), 'stance'],
  aim:a => a.t < AIM_T - 14 ? ['intro', 'stance'] : ['hookw', 'pwind', 'stance'],
  act:a => a.hit ? ['upper', 'haym', 'hook', 'cross', 'punch', 'stance'] : ['dash', 'walk' + (Math.floor(a.anim / 3) % 4 + 1), 'stance'],
  cheer:() => ['victory', 'stance2', 'stance'],
};
// Evan and Maria helping each other out: their own spell and dagger frames
const KIDPOSE = {
  wizard:a => a.state === 'aim' ? (a.t < AIM_T - 12 ? 'twirl' + Math.floor(a.t / 6) % 2 : 'twirl2') : a.state === 'act' ? (a.t < WIZ_WIND - 4 ? 'twirl2' : 'blast') : 'bow',
  daggers:a => a.state === 'aim' ? (a.t < AIM_T - 12 ? 'turn0' : 'fanw') : a.state === 'act' ? (a.t < DAGGER_WIND || ((a.t - DAGGER_WIND) % DAGGER_EVERY > 14 && a.shots < a.w.volleys) ? 'fanw' : 'fan') : 'curtsy',
};
const isHusband = a => a.w.kind === 'tag' || a.w.kind === 'piano' || !!DUO[a.w.kind]; // a wife's husband: uses his fight frames, and his name sits higher
function assistFrame(a, art){
  if (art.frames.hold1) return art.frames[a.state === 'run' ? ['hold1', 'hold2', 'hold3', 'hold2'][Math.floor(a.anim / 8) % 4] : a.state === 'aim' ? (a.t < AIM_T - 14 ? 'hold2' : 'pianowind') : a.state === 'act' ? 'pianothrow' : 'cheer'];
  if (KIDPOSE[a.w.kind]){ const n = a.state === 'run' || a.state === 'leave' ? 'walk' + (Math.floor(a.anim / 5) % 4 + 1) : KIDPOSE[a.w.kind](a); if (art.frames[n]) return art.frames[n]; }
  const own = WIFEPOSE[a.state](a);
  if (!isHusband(a) && art.frames[own]) return art.frames[own];
  if (a.w.kind === 'cards' && art.frames.victory && (a.state === 'aim' || (a.state === 'act' && a.t < 4))) return art.frames.victory; // arm up, the ace in her hand
  const n = (art.frames.stance ? FIGHTERPOSE[a.state](a) : []).find(k => art.frames[k]);
  return (n && art.frames[n]) || art.frames[own] || art.frames.idle || Object.values(art.frames)[0];
}
// Juniper's big orange ball: rolls as it goes, squashes when it lands; the ring on the ground is how close is too close
function drawBall(a, c){
  const x = Math.round(a.x - c), y = Math.round(a.y), art = ARTIMG.juniper, left = a.w.dur - a.t;
  if (a.t < 16){ ctx.save(); ctx.globalAlpha = 0.6 * (1 - a.t / 16); ctx.strokeStyle = a.w.col; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, a.w.radius * a.t / 16, a.w.radius * a.t / 40, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  drawShadow(x, y, 9 - Math.min(5, a.z / 10)); if (left < 40 && gt % 6 < 3) return; // blinks before it goes
  const fr = art && art.frames.ball, r = 10, sq = a.z <= 0 && a.vz > 1 ? 2 : 0;
  ctx.save(); ctx.translate(x, y - Math.round(a.z) - r); ctx.rotate(a.anim / r); if (sq) ctx.scale(1.12, 0.88);
  if (fr){ const [sx, sy, w, h] = fr; ctx.drawImage(art.img, sx, sy, w, h, -r - 1, -r - 1, r * 2 + 2, r * 2 + 2); }
  else { ctx.fillStyle = '#16101e'; ctx.beginPath(); ctx.arc(0, 0, r + 1, 0, 7); ctx.fill(); ctx.fillStyle = '#ff6a2a'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.fillStyle = '#c84416'; ctx.fillRect(-r, -1, r * 2, 1); ctx.fillRect(-1, -r, 1, r * 2); }
  ctx.restore();
}
function drawAssist(a, c){
  if (a.w.kind === 'fetch') return drawBall(a, c);
  if (a.hide) return; // he's in the couple's own drawing (drawDuo)
  if (a.fly || a.dizzy){ const art = ARTIMG[a.w.art], x = a.x - c; drawShadow(x, a.y, 9);
    const hit = a.fly && a.bounced && Math.abs(a.vx) < 4.1 && a.z < 3, n = a.fly ? (hit ? 'ballhit' : 'ball' + Math.floor(a.anim / 4) % 4) : a.state === 'cheer' ? (a.t < 8 ? 'ballopen' : a.t < 26 ? 'balldizzy' : 'ballup') : null;
    if (n && drawFrame(art, n, x, a.y - (a.z || 0), a.facing, a.fly)) return; }
  const x = Math.round(a.x - c), y = Math.round(a.y), art = ARTIMG[a.w.id] || ARTIMG[a.w.alt];
  drawShadow(a.x - c, a.y, 7);
  if (art){ const fr = assistFrame(a, art);
    const [sx, sy, w, h, ax, ay] = fr; ctx.save(); ctx.translate(x, y); if (a.facing < 0) ctx.scale(-1, 1);
    // a glowing outline in her colour so she reads clearly in a crowd
    if (art.white && a.state !== 'leave'){ ctx.globalAlpha = 0.55 + 0.25 * Math.sin(gt / 4); for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(art.white, sx, sy, w, h, -ax + ox, -ay + oy, w, h); ctx.globalAlpha = 1; }
    ctx.drawImage(art.img, sx, sy, w, h, -ax, -ay, w, h); ctx.restore();
    if (a.w.kind === 'hulk') drawGrowBeam(a, x, y, h); }
  else { // simple stand-in until her sprite sheet lands
    const bob = (a.state === 'run' || a.state === 'leave') && a.anim % 12 < 6 ? 1 : 0;
    ctx.fillStyle = '#2a3a6a'; ctx.fillRect(x - 4, y - 22 + bob, 3, 22 - bob); ctx.fillRect(x + 1, y - 22, 3, 22);
    ctx.fillStyle = a.w.col; ctx.fillRect(x - 5, y - 40, 10, 19); ctx.fillStyle = '#f0c8a0'; ctx.fillRect(x - 4, y - 50, 8, 9);
    ctx.fillStyle = '#5a3a1a'; ctx.fillRect(x - 5, y - 52, 10, 4); ctx.fillRect(x - 5 - a.facing, y - 50, 3, 10);
    if (a.state === 'act'){ ctx.fillStyle = '#f0c8a0'; ctx.fillRect(x + a.facing * (a.t < 14 ? -8 : 6), y - (a.t < 14 ? 46 : 36), 4, 3); } }
  // Robyn carries Ish's guitar in, until she hands it over
  if (a.w.kind === 'guitar' && !art && (a.state === 'run' || (a.state === 'act' && a.t < 14))){ ctx.save(); ctx.translate(x, y); if (a.facing < 0) ctx.scale(-1, 1); ctx.translate(2, 0); drawGuitar('carry', { legU:11, legL:11, torso:19 }); ctx.restore(); }
  if (a.piano) drawPiano(a.piano, c);
  if (a.w.kind === 'song') drawSong(a, c);
  if (a.w.kind === 'cards') drawAce(a, x, y, art);
  if (a.w.kind === 'blast') drawVisor(a, x, y, art);
  if (a.w.kind === 'wizard') drawTwirl(a, x, y);
  if (a.state !== 'leave') text(a.w.name + (a.state === 'run' ? '!' : a.w.kind === 'song' && a.state === 'act' ? ' ~' : ''), x, y - (a.w.kind === 'piano' && a.state !== 'cheer' && a.state !== 'act' ? 106 : isHusband(a) || a.w.kind === 'blast' ? 92 : a.w.kind === 'cards' ? 104 : 74), a.w.col, 1, 'center');
}
// ---------- Lacey's Ace of Hearts (Trent's special) ----------
const HEART = ['.1.1.', '11111', '11111', '.111.', '..1..'], ACE = ['.1.', '1.1', '111', '1.1', '1.1'];
const bits = (rows, x, y, col, k = 1) => { ctx.fillStyle = col; rows.forEach((r, j) => [...r].forEach((q, i) => { if (q === '1') ctx.fillRect(x + i * k, y + j * k, k, k); })); };
// one playing card, w x h around its middle; small ones only have room for the heart
function drawCard(x, y, w, h, ace){
  const l = Math.round(x - w / 2), t = Math.round(y - h / 2);
  ctx.fillStyle = '#16101e'; ctx.fillRect(l - 1, t, w + 2, h); ctx.fillRect(l, t - 1, w, h + 2);
  ctx.fillStyle = '#fffdf6'; ctx.fillRect(l, t, w, h);
  if (ace){ bits(HEART, l + Math.round((w - 10) / 2), t + Math.round((h - 10) / 2) + 1, '#e0202e', 2); bits(ACE, l + 1, t + 1, '#e0202e'); bits(ACE.slice().reverse(), l + w - 4, t + h - 6, '#e0202e'); }
  else if (w >= 5) bits(HEART, l + Math.round((w - 5) / 2), t + Math.round((h - 5) / 2), '#e0202e');
  else { ctx.fillStyle = '#e0202e'; ctx.fillRect(l + 1, t + 1, Math.max(1, w - 2), h - 2); }
}
// while the foes are being marked she holds a big glowing ace over her head; it bursts into the five she throws
function drawAce(a, x, y, art){
  const up = a.state === 'aim' ? clamp((a.t - 6) / 10, 0, 1) : a.state === 'act' && a.t < 6 ? 1 : 0; if (!up) return;
  // her card sheet has the raised hand at the back edge of the frame; over other art it floats above her head
  const own = art && ARTIMG[a.w.id] && art.frames.act1, cx = x + a.facing * (own ? 5 - own[4] : 5);
  const cy = (own ? y - own[3] + 6 : y - 62) - Math.round(up * 18), r = 16 + 3 * Math.sin(gt / 4);
  ctx.save(); ctx.globalAlpha = 0.35 * up; ctx.fillStyle = '#ff5a6a'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.5 * up; ctx.strokeStyle = '#ffd0d6'; for (let k = 0; k < 6; k++){ const an = gt / 20 + k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * 14, cy + Math.sin(an) * 14); ctx.lineTo(cx + Math.cos(an) * (r + 5), cy + Math.sin(an) * (r + 5)); ctx.stroke(); }
  ctx.restore(); drawCard(cx, cy, 17, 22, true);
}
// ---------- Trent's visor and optic blast (Lacey's special) ----------
const eyeOf = (a, art) => { const fr = art && assistFrame(a, art); return fr ? Math.round(fr[3] * 0.885) : 66; };
function drawVisor(a, x, y, art){
  if (a.state === 'leave') return;
  const ey = y - eyeOf(a, art), d = a.facing, hot = a.state === 'act' && a.t >= BLAST_WIND - 6 || a.state === 'aim' && a.t > AIM_T - 16;
  // his summon art wears the visor already; over his fighter art it is drawn on
  if (!art || !ARTIMG[a.w.id]){ const vx = x + d * 4; ctx.fillStyle = '#16101e'; ctx.fillRect(vx - 6, ey - 3, 13, 6); ctx.fillStyle = '#ffd83a'; ctx.fillRect(vx - 5, ey - 2, 11, 4); ctx.fillStyle = '#ff2a2a'; ctx.fillRect(vx - (d > 0 ? 3 : 5), ey - 1, 9, 2); }
  if (hot){ const r = 3 + (gt % 4); ctx.save(); ctx.globalAlpha = 0.6; ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(x + d * 9, ey, r + 3, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff0f0'; ctx.fillRect(x + d * 9 - 1, ey - 1, 3, 3); ctx.restore(); }
}
// drawn on top of everyone: from his visor, slanting down to chest height, off the far edge of the screen
function drawBlast(a, c){
  if (a.w.kind !== 'blast') return;
  const x = Math.round(a.x - c), y = Math.round(a.y), d = a.facing;
  if (a.state === 'aim'){ // the lane it will cover, so a player can step out of it
    const on = a.t > AIM_T - 12; ctx.save(); ctx.globalAlpha = on ? 0.3 : 0.14; ctx.fillStyle = '#ff3b3b'; const x0 = d > 0 ? x : -10, w = d > 0 ? W + 10 - x : x + 10; ctx.fillRect(x0, y - BLAST_LANE + 1, w, BLAST_LANE * 2 - 1); ctx.restore(); return; }
  const k = a.t - BLAST_WIND; if (a.state !== 'act' || k < 0 || k > a.w.dur + 6) return;
  const x0 = x + d * 9, y0 = y - eyeOf(a, ARTIMG[a.w.id] || ARTIMG[a.w.alt]), far = d > 0 ? W + 12 : -12, reach = Math.min(1, (k + 1) / 5), x1 = x0 + (far - x0) * reach, y1 = y0 + 26 * reach;
  const fade = k > a.w.dur ? 1 - (k - a.w.dur) / 6 : 1, wid = (11 + 3 * Math.sin(gt * 0.9)) * fade;
  ctx.save(); ctx.lineCap = 'butt';
  const beam = (w, col, al) => { if (w <= 0) return; ctx.globalAlpha = al * fade; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, y0 - 2); ctx.lineTo(x1, y1 - w); ctx.lineTo(x1, y1 + w); ctx.lineTo(x0, y0 + 2); ctx.fill(); };
  beam(wid + 7, '#ff2a2a', 0.35); beam(wid, '#ff2a2a', 0.95); beam(wid * 0.6, '#ff8a7a', 1); beam(wid * 0.28, '#fff4f0', 1);
  ctx.globalAlpha = 0.22 * fade; ctx.fillStyle = '#ff3b3b'; ctx.fillRect(Math.min(x0, x1), y - BLAST_LANE + 1, Math.abs(x1 - x0), BLAST_LANE * 2 - 1); // its glow on the ground = the lane it hits
  ctx.globalAlpha = 1; for (let n = 0; n < 7; n++){ const f = (gt * 0.09 + n / 7) % 1 * reach; ctx.fillStyle = n % 2 ? '#ffffff' : '#ffb0a0'; ctx.fillRect(Math.round(x0 + (far - x0) * f), Math.round(y0 + 26 * f + ((gt * 7 + n * 13) % 15) - 7), 3, 1); }
  ctx.restore();
}
// ---------- Evan's wand (Maria's special): a ring of colored sparks while he twirls it, then a rainbow beam as thick as his target ----------
const starAt = (x, y, r, col) => { ctx.fillStyle = col; ctx.fillRect(x - r, y, r * 2 + 1, 1); ctx.fillRect(x, y - r, 1, r * 2 + 1); if (r > 2) ctx.fillRect(x - 1, y - 1, 3, 3); };
function drawTwirl(a, x, y){
  if (a.state !== 'aim' && !(a.state === 'act' && a.t < WIZ_WIND)) return;
  const up = a.state === 'act' ? 1 : Math.min(1, a.t / 16), cy = y - 44; ctx.save();
  for (let n = 0; n < 18; n++){ const an = gt * 0.2 + n * 0.35, r = (30 - n * 0.4) * up; ctx.globalAlpha = (1 - n / 20) * up; starAt(Math.round(x + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r * 0.8), n < 4 ? 3 : 1, magicCol(n + Math.floor(gt / 5))); }
  if (a.state === 'act' || a.t > AIM_T - 12){ const r = 7 + 3 * Math.sin(gt / 2); ctx.globalAlpha = 0.5; ctx.fillStyle = magicCol(Math.floor(gt / 3)); ctx.beginPath(); ctx.arc(x, y - 72, r + 4, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y - 72, r * 0.5, 0, 7); ctx.fill(); }
  ctx.restore();
}
function drawWizard(a, c){
  if (a.w.kind !== 'wizard' || a.state !== 'act' || !a.tgt) return;
  const k = a.t - WIZ_WIND, dur = a.w.dur; if (k < 0 || k > dur + 6) return;
  const t = a.tgt, x0 = Math.round(a.x - c) + a.facing * 30, y0 = Math.round(a.y) - 42;
  if (k <= dur || !a.end) a.end = [Math.round(t.x - c), Math.round(t.y - t.z - t.def.h * 0.5)]; // it stays where it was when the last burst threw him
  const reach = Math.min(1, (k + 1) / 5), x1 = x0 + (a.end[0] - x0) * reach, y1 = y0 + (a.end[1] - y0) * reach;
  const fade = k > dur ? 1 - (k - dur) / 7 : 1, half = (15 + 3 * Math.sin(gt * 0.8)) * fade, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  // bands from -1 to 1 across the beam, thin at the wand and full size a short way out
  const band = (p, q, col, al) => { const m = Math.min(0.35, 30 / L); ctx.globalAlpha = al * fade; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0 + nx * p * 2, y0 + ny * p * 2);
    ctx.lineTo(x0 + dx * m + nx * p * half, y0 + dy * m + ny * p * half); ctx.lineTo(x1 + nx * p * half, y1 + ny * p * half); ctx.lineTo(x1 + nx * q * half, y1 + ny * q * half); ctx.lineTo(x0 + dx * m + nx * q * half, y0 + dy * m + ny * q * half); ctx.lineTo(x0 + nx * q * 2, y0 + ny * q * 2); ctx.fill(); };
  ctx.save(); band(-1.35, 1.35, '#ffffff', 0.3);
  for (let n = 0; n < 6; n++) band(-1 + n / 3, -1 + (n + 1) / 3 + 0.02, magicCol(n + Math.floor(gt / 4)), 0.95);
  band(-0.3, 0.3, '#ffffff', 0.92);
  for (let n = 0; n < 12; n++){ const f = (gt * 0.06 + n / 12) % 1, s = Math.sin(n * 5 + gt * 0.3) * half * 1.2; ctx.globalAlpha = fade; starAt(Math.round(x0 + dx * f + nx * s), Math.round(y0 + dy * f + ny * s), n % 3 ? 1 : 3, n % 2 ? '#ffffff' : magicCol(n)); }
  if (reach >= 1) for (let n = 5; n >= 0; n--){ ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = magicCol(n + Math.floor(gt / 3)); ctx.beginPath(); ctx.arc(x1, y1, (8 + n * 4 + 2 * Math.sin(gt + n)) * fade, 0, 7); ctx.fill(); }
  if (reach >= 1){ ctx.globalAlpha = 0.9 * fade; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x1, y1, 9 * fade, 0, 7); ctx.fill(); }
  ctx.globalAlpha = fade; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x0, y0, 5 + gt % 3, 0, 7); ctx.fill(); ctx.restore();
}
// Maria's dagger, point first: a pale blade with a purple edge and a gold guard
function drawDagger(p, x, y){
  const d = Math.sign(p.vx); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2((p.vy || 0) * 1.4, Math.abs(p.vx)) * d); ctx.scale(d, 1);
  ctx.fillStyle = '#2a1440'; ctx.fillRect(-9, -3, 18, 6); ctx.fillRect(9, -1, 3, 2); ctx.fillStyle = '#b07aff'; ctx.fillRect(-3, -2, 12, 4); ctx.fillStyle = '#f0e0ff'; ctx.fillRect(-2, -1, 12, 1); ctx.fillStyle = '#ffd447'; ctx.fillRect(-5, -4, 2, 8); ctx.fillStyle = '#6a3ab0'; ctx.fillRect(-9, -1, 4, 2); ctx.restore();
}
// where the fan is about to go, so a player can get ready to dash through it
function drawFanLane(a, c){
  if (a.w.kind !== 'daggers' || a.state !== 'aim') return; const x = a.x - c, d = a.facing, on = a.t > AIM_T - 12;
  ctx.save(); ctx.globalAlpha = on ? 0.32 : 0.16; ctx.fillStyle = '#b07aff'; ctx.beginPath(); ctx.moveTo(x + d * 10, a.y); ctx.lineTo(x + d * 120, YMIN - 4); ctx.lineTo(x + d * (W + 40), YMIN - 4); ctx.lineTo(x + d * (W + 40), YMAX + 5); ctx.lineTo(x + d * 120, YMAX + 5); ctx.fill(); ctx.restore();
}
// Erica / Rachel / Tiffany: a crosshair closes in on the target, then locks (blinks white) just before she acts
function drawCrosshair(a){
  const t = a.tgt, x = Math.round(t.x - cam), y = Math.round(t.y - t.z - t.def.h * 0.5), k = Math.min(1, a.t / (AIM_T - 10));
  const locked = a.t >= AIM_T - 10, r = Math.round(28 - 16 * k), col = locked ? (gt % 4 < 2 ? '#ffffff' : a.w.col) : a.w.col, L = 6;
  ctx.save(); ctx.translate(x, y); ctx.rotate(locked ? 0 : (1 - k) * 1.6);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){ ctx.fillRect(sx * r - (sx > 0 ? L : 0), sy * r - (sy > 0 ? 2 : 0) + 1, L + 1, 3); }
  ctx.fillStyle = col;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){ ctx.fillRect(sx * r - (sx > 0 ? L : 0), sy * r - (sy > 0 ? 2 : 0), L, 2); ctx.fillRect(sx * r - (sx > 0 ? 2 : 0), sy * r - (sy > 0 ? L : 0), 2, L); }
  if (a.w.kind === 'heal'){ ctx.fillRect(-1, -4, 3, 9); ctx.fillRect(-4, -1, 9, 3); } else { ctx.fillRect(-1, -1, 3, 3); }
  ctx.restore();
  if (locked) text(a.w.kind === 'heal' ? 'HEAL!' : a.w.kind === 'cards' ? 'MARKED!' : 'LOCKED!', x, y - r - 10, col, 1, 'center');
}
// Andy's growth: a green beam shoots from her hand into Brian (he grows when it lands, at act t = 14)
function drawGrowBeam(a, x, y, h){
  if (a.state !== 'act' || a.t < 4 || a.t > 34) return;
  const c = a.caller, hx = x + a.facing * 12, hy = y - Math.round(h * 0.6);
  const tx = Math.round(c.x - cam), ty = Math.round(c.y - c.z - c.def.h * 0.55);
  const reach = a.t < 14 ? (a.t - 4) / 10 : 1, ex = hx + (tx - hx) * reach, ey = hy + (ty - hy) * reach;
  const wid = a.t < 14 ? 2 : 2 + 3 * Math.sin((a.t - 14) / 20 * Math.PI) + (gt % 2);
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(106,176,74,.55)'; ctx.lineWidth = wid + 4; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = '#c8ff6a'; ctx.lineWidth = wid; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  ctx.fillStyle = '#eaffc8'; ctx.fillRect(hx - 2, hy - 2, 5, 5);
  for (let k = 0; k < 4; k++){ const f = ((gt * 0.07 + k / 4) % 1) * reach; ctx.fillStyle = k % 2 ? '#ffffff' : '#9aff6a'; ctx.fillRect(Math.round(hx + (tx - hx) * f) + ((gt + k) % 3) - 1, Math.round(hy + (ty - hy) * f) - 1, 2, 2); }
  if (a.t >= 14 && a.t < 22){ ctx.fillStyle = 'rgba(200,255,106,.7)'; const r = (a.t - 13) * 3; ctx.fillRect(tx - r, ty - 1, r * 2, 3); ctx.fillRect(tx - 1, ty - r, 3, r * 2); }
}
// goons, Hulk Brian and anyone else without frames of their own still wear the cone or the chair
function drawWorn(f, x, y, h){
  const T = THROWABLES[f.splat]; if (!T || !T.worn) return;
  drawFrame(ARTIMG.items, f.splat, x + f.facing * (f.def.low ? 14 : 0), y - h * (f.splat === 'cone' ? 0.8 : 0.5) + (f.splatT % 20 < 10 ? 0 : 1), f.facing);
}
// where empty hands hold a thing up: on top of the fighter's own hold frame (Juniper: in her mouth)
function handsOf(h, one){
  const fr = ARTIMG[h.def.id] && ARTIMG[h.def.id].frames.hold;
  if (h.def.low) return [h.facing * 22, 22];
  if (one && fr) return [h.facing * (fr[2] - fr[4] - 6), fr[3] - 6]; // small enough for the front hand alone
  return [0, (fr ? fr[3] : h.def.h) - 8];
}
function drawThrowable(it, c){
  const T = THROWABLES[it.kind], h = it.held, IA = ARTIMG.items, dir = (h ? h.facing : it.vx) < 0 ? -1 : 1; if (!IA) return;
  let x = it.x - c, y = it.y - it.z, name = T.wait;
  if (h){ const [ox, oy] = h.state === 'grab' ? [h.facing * 13, 0] : handsOf(h, T.hand); x = h.x + ox - c; y = h.y - h.z - oy; if (h.state !== 'grab') name = T.held; }
  else { drawShadow(it.x - c, it.y, it.flying ? 7 : 9); if (it.flying) name = T.fly[Math.floor(it.t / 5) % T.fly.length]; }
  drawFrame(IA, name, x, y, dir);
  if (!h && !it.flying && it.z <= 0 && gt % 40 < 14){ const top = IA.frames[name][3]; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(Math.round(x) + 6, Math.round(y) - top + 1, 3, 1); ctx.fillRect(Math.round(x) + 7, Math.round(y) - top, 1, 3); } // glint: pick me up
}
function drawPizza(it, c){
  if (it.kind !== 'pizza') return drawThrowable(it, c);
  const h = it.held;
  if (h){ const art = ARTIMG[h.def.id], fr = art && art.frames;
    if (h.state === 'grab'){ if (fr && fr.grab) return; }
    else if (fr && fr.carry && h.state !== 'toss') return; // the sprite already holds the pizza
    else if (fr && fr.throw && h.state === 'toss') return; }
  else if (!it.flying){ // a Lou's box waiting in the lot
    const x = Math.round(it.x - c), y = Math.round(it.y - it.z); drawShadow(it.x - c, it.y, 8);
    const IA = ARTIMG.items;
    if (IA){ const [sx, sy, w, hh, ax, ay] = IA.frames.box; ctx.drawImage(IA.img, sx, sy, w, hh, x - ax, y - ay + 1, w, hh);
      if (it.z <= 0 && gt % 40 < 20){ ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x - 3, y - 16 - (gt % 20 < 10 ? 1 : 0), 1, 2); ctx.fillRect(x + 2, y - 17 - (gt % 20 < 10 ? 0 : 1), 1, 2); }
      return; }
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(x - 9, y - 4, 18, 4); ctx.fillStyle = '#e8dcc0'; ctx.fillRect(x - 9, y - 6, 18, 3); ctx.fillStyle = '#c8b898'; ctx.fillRect(x - 9, y - 3, 18, 1);
    ctx.fillStyle = '#c8281e'; ctx.fillRect(x - 4, y - 6, 8, 2);
    if (it.z <= 0 && gt % 40 < 20){ ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x - 3, y - 10 - (gt % 20 < 10 ? 1 : 0), 1, 2); ctx.fillRect(x + 2, y - 11 - (gt % 20 < 10 ? 0 : 1), 1, 2); }
    return; }
  let x = Math.round(it.x - c), y = Math.round(it.y - it.z);
  if (h && h.state === 'grab'){ x = Math.round(h.x + h.facing * 8 - c); y = Math.round(h.y); }
  if (!h) drawShadow(it.x - c, it.y, 7);
  const IA = ARTIMG.items;
  if (IA){ const k = it.flying ? (Math.floor(it.t / 4) % 2 ? 'pietop' : 'pieside') : 'pieside'; const [sx, sy, w, hh, ax, ay] = IA.frames[k];
    ctx.save(); ctx.translate(x, y - 6); if (it.flying && k === 'pieside') ctx.scale(it.vx < 0 ? -1 : 1, 1); ctx.drawImage(IA.img, sx, sy, w, hh, -ax, -Math.round(hh / 2), w, hh); ctx.restore(); return; }
  const ph = it.flying ? Math.floor(it.t / 3) % 4 : 0, hw = [8, 6, 2, 6][ph], hh = [3, 5, 8, 5][ph]; // spinning pie
  ctx.fillStyle = '#9a5a24'; ctx.fillRect(x - hw, y - 6 - hh, hw * 2, hh * 2); ctx.fillRect(x - hw + 1, y - 7 - hh, hw * 2 - 2, hh * 2 + 2);
  if (hw > 2){ ctx.fillStyle = '#d8902e'; ctx.fillRect(x - hw + 1, y - 6 - hh + 1, hw * 2 - 2, hh * 2 - 2);
    ctx.fillStyle = '#c8281e'; ctx.fillRect(x - hw + 2, y - 6 - hh + 1, hw * 2 - 4, Math.max(1, hh * 2 - 3));
    ctx.fillStyle = '#ffe08a'; ctx.fillRect(x - 2, y - 6, 2, 1); ctx.fillRect(x + 2, y - 7, 1, 1); ctx.fillStyle = '#7a1410'; ctx.fillRect(x - hw + 3, y - 7, 2, 1); }
}
function drawShadow(x, y, w){ ctx.fillStyle = 'rgba(0,0,0,.35)'; const r = Math.round(w); ctx.fillRect(Math.round(x - r), Math.round(y) - 1, r * 2, 3); ctx.fillRect(Math.round(x - r + 2), Math.round(y) - 2, r * 2 - 4, 5); }

// ---------- New Year's countdown: the TV on the house stage, by this device's own clock ----------
// ?nye=15 pretends midnight is 15 seconds away, to rehearse it
const NYE_SHIFT = (() => { const m = /[?&]nye=(\d+)/.exec(location.search); if (!m) return 0; const n = new Date(); return new Date(n.getFullYear() + 1, 0, 1) - n - m[1] * 1000; })();
function nyeClock(){
  const now = new Date(Date.now() + NYE_SHIFT), y = now.getFullYear();
  if (now.getMonth() === 0 && now.getDate() === 1) return { year:y, left:0, since:Math.floor((now - new Date(y, 0, 1)) / 1000) };
  return { year:y + 1, left:Math.ceil((new Date(y + 1, 0, 1) - now) / 1000), since:-1 };
}
function drawStageTV(st, c){
  if (!st.tv) return; const [x, y, w, h] = st.tv, mx = x - c + w / 2, n = nyeClock(), two = v => String(v).padStart(2, '0');
  ctx.fillStyle = '#120a26'; ctx.fillRect(x - c, y, w, h);
  if (!n.left){ const on = gt % 40 < 20; for (let k = 0; k < 14; k++){ ctx.fillStyle = ['#ffd447','#ff5a7a','#5fd6ff'][k % 3]; ctx.fillRect(x - c + 1 + (k * 17 + (gt >> 4) * 5) % (w - 2), y + 1 + (k * 7 + (gt >> 4) * 3) % (h - 2), 1, 1); }
    text('HAPPY', mx, y + 3, on ? '#ffd447' : '#fff', 1, 'center'); text(n.year, mx, y + 10, on ? '#fff' : '#ffd447', 2, 'center'); return; }
  const d = Math.floor(n.left / 86400), hr = Math.floor(n.left / 3600) % 24, mi = Math.floor(n.left / 60) % 60, s = n.left % 60;
  if (n.left <= 10) text(n.left, mx, y + 4, gt % 30 < 15 ? '#ff5a7a' : '#fff', 3, 'center');
  else if (n.left < 3600) text(mi + ':' + two(s), mx, y + 7, '#ffd447', 2, 'center');
  else { text(d ? d + (d === 1 ? ' DAY' : ' DAYS') : 'TO ' + n.year, mx, y + 5, '#8fd8ff', 1, 'center'); text(two(hr) + ':' + two(mi) + ':' + two(s), mx, y + 13, '#ffd447', 1, 'center'); }
}
// the last ten seconds and the first half minute of the year take over the screen, whoever is mid-punch
function drawMidnight(st){
  if (!st.tv) return; const n = nyeClock();
  if (n.left && n.left <= 10) text(n.left, W / 2, 40, '#ffd447', 6, 'center');
  if (n.since < 0 || n.since > 30) return;
  for (let k = 0; k < 90; k++){ ctx.fillStyle = ['#ffd447','#ff5a7a','#5fd6ff','#7fe08a','#fff'][k % 5]; ctx.fillRect(Math.round((k * 47 + Math.sin((gt + k * 9) / 18) * 6) % W), Math.round((k * 61 + gt * (0.6 + k % 4 * 0.2)) % H), 2, 2); }
  text('HAPPY NEW YEAR!', W / 2, 38, gt % 30 < 15 ? '#ffd447' : '#fff', 3, 'center'); text(n.year, W / 2, 58, '#ff8ac8', 4, 'center');
}
// Juniper lies by the couch with her chin on her ball (unless she's in the fight). She dozes, looks up when somebody goes down, and wags for the winner and at midnight.
const juniper = new Image(); juniper.src = 'art/floordog.png'; let dogUp = 0, dogDown = 0;
function drawDog(st, c){
  if (!st.dog || !juniper.width) return; const [x, y] = st.dog, n = st.tv ? nyeClock() : { left:99, since:-1 };
  const down = mode === 'fight' ? fighters.filter(f => f.state === 'down' || f.dead || f.hp <= 0).length : 0;
  if (down > dogDown) dogUp = 100; dogDown = down; if (dogUp > 0) dogUp--;
  const wag = mode === 'champ' || (n.since >= 0 && n.since < 60) || (n.left > 0 && n.left <= 10), t = gt % 1500;
  const k = wag ? (gt % 20 < 10 ? 3 : 2) : dogUp ? 2 : t > 1000 || gt % 240 < 8 ? 1 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - c + 8, y - 2, 56, 3); ctx.drawImage(juniper, k * 68, 0, 68, 34, x - c, y - 33, 68, 34);
}
// STORY: a friend helping out wears his name in green over his head, so nobody mistakes him for a goon
function allyTag(f, c){ const x = Math.round(f.x - c), y = Math.round(f.y - f.z - f.def.h * (f.hulk > 0 ? HULK : 1) - 12 + (gt % 40 < 20 ? 0 : 1));
  text(f.def.name, x, y, '#7fe08a', 1, 'center'); ctx.fillStyle = '#7fe08a'; ctx.fillRect(x - 2, y + 7, 5, 1); ctx.fillRect(x - 1, y + 8, 3, 1); ctx.fillRect(x, y + 9, 1, 1); }
let seatRing = null; // couch mode with five or more fighters: draws each player's color on the floor under his feet
function render(){
  uiButtons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b0714'; ctx.fillRect(0, 0, W, H);
  if (mode === 'title') return renderTitle();
  if (mode === 'scene') return renderScene(); // js/story.js
  if (mode === 'select') return renderSelect();
  if (mode === 'stage') return renderStage();
  if (mode === 'board' && !boardRun) return renderBoard(); // opened from the fighter select: no fight behind it
  // shake: mostly sideways, kicked in the direction of the last hit, then jitter
  const sh = shake ? [Math.round(rand(-shake, shake) * 0.7 + shakeDir * shake * 0.5), Math.round(rand(-shake, shake) * 0.45)] : [0, 0];
  ctx.translate(sh[0], sh[1]);
  const art = stageArt[stageIdx], c = Math.round(cam);
  if (art.painted){ ctx.drawImage(art.painted, -c, 0); drawStageTV(STAGES[stageIdx], c); }
  else {
    ctx.drawImage(art.far, -Math.round(c * 0.4), 0);
    ctx.drawImage(art.near, 0, 0, STAGE_W, 112, -c, 0, STAGE_W, 112);
    ctx.drawImage(art.near, 0, 112, STAGE_W, H - 112, -c, 112, STAGE_W, H - 112);
  }
  if (stageIdx === 2 && !art.painted){ for (let k = 0; k < 14; k++){ const x = ((k * 53 + gt * (0.3 + k % 3 * 0.1)) % (STAGE_W + 40)) - 20 - c * 0.4; ctx.fillStyle = '#5fb8e0'; ctx.fillRect(Math.round(x), 88 + (k * 7) % 22, 6, 1); } }
  // world
  const list = [...fighters.map(f => ({ y:f.y, f })), ...projectiles.map(p => ({ y:p.y, p })), ...items.map(it => ({ y:it.y + (it.held ? 0.1 : 0), it })), ...assists.map(a => ({ y:a.y + 0.1, a })), ...(STAGES[stageIdx].dog && !fighters.some(f => f.def.low) ? [{ y:STAGES[stageIdx].dog[1] - 1, dog:1 }] : [])].sort((a, b) => a.y - b.y);
  if (seatRing) for (const f of fighters) seatRing(f, c);
  for (const a of assists) drawFanLane(a, c);
  for (const o of list) if (o.f && !unseen(o.f) && blinkOf(o.f) !== 1) drawShadow(o.f.x - c, o.f.y, o.f.def.hw * (1 - Math.min(o.f.z, 40) / 80));
  for (const o of list){
    if (o.dog) drawDog(STAGES[stageIdx], c);
    else if (o.a) drawAssist(o.a, c);
    else if (o.it) drawPizza(o.it, c);
    else if (o.f){
      // TRIAL: a dash leaves a fading after-image trail
      const tr = o.f.trail || (o.f.trail = []);
      if (o.f.dashGhost > 0 && gt % 2 === 0){ tr.push([o.f.x, o.f.y - o.f.z]); if (tr.length > 4) tr.shift(); } else if (!(o.f.dashGhost > 0)) tr.length = 0;
      if (!o.f.def.flipDash && !o.f.def.blink) tr.forEach(([gx, gy], i) => { ctx.globalAlpha = 0.12 + i * 0.07; drawFighter(o.f, gx - c, gy); });
      ctx.globalAlpha = 1;
      // Lacey in stealth: a faint shimmer, so whoever plays her can still follow her
      if (unseen(o.f)) ctx.globalAlpha = o.f.state === 'dash' ? 0.3 + 0.6 * o.f.t / o.f.def.dash[1] : o.f.stealth < 14 ? 0.8 - o.f.stealth * 0.04 : (o.f.isPlayer ? 0.36 : 0.2) + 0.06 * Math.sin(gt / 5); // she fades as she flips, so the flip itself can be seen
      const cyc = o.f.state === 'cyclone'; if (cyc) drawCyclone(o.f, o.f.x - c, o.f.y, true);
      drawFighter(o.f, o.f.x - c, o.f.y - o.f.z); ctx.globalAlpha = 1; if (cyc) drawCyclone(o.f, o.f.x - c, o.f.y, false);
      if (o.f.state === 'attack' && o.f.mv && o.f.mv.fx && !o.f.def.magic) drawSigFx(o.f, Math.round(o.f.x - c), Math.round(o.f.y - o.f.z));
      if (o.f.blast > 0) drawHeartBlast(o.f, o.f.x - c, o.f.y);
      if (o.f.shieldT > 0) drawShield(o.f, o.f.x - c, o.f.y - o.f.z); }
    else { const p = o.p, x = Math.round(p.x - c), y = Math.round(p.y - p.z); drawShadow(p.x - c, p.y, 4);
      if (p.kind === 'pill'){ ctx.save(); ctx.translate(x, y); ctx.scale(1.5, 1.5); ctx.translate(-x, -y); const s = p.t % 8 < 4; ctx.fillStyle = '#fff'; ctx.fillRect(x - (s ? 3 : 1), y - (s ? 1 : 3), s ? 3 : 3, s ? 3 : 3); ctx.fillStyle = '#3aa0ff'; ctx.fillRect(x + (s ? 0 : -1), y + (s ? -1 : 0), 3, 3); ctx.restore(); if (p.t % 2) { ctx.fillStyle = '#5fd6c8'; ctx.fillRect(x - Math.sign(p.vx) * 6, y, 2, 1); } }
      else if (p.kind === 'wine'){ const r = Math.floor(p.t / 3) % 4; ctx.save(); ctx.translate(x, y); ctx.scale(2, 2); ctx.translate(-x, -y); ctx.fillStyle = '#1a3a22';
        if (r % 2 === 0){ ctx.fillRect(x - 5, y - 2, 8, 4); ctx.fillRect(x + (r ? -7 : 3), y - 1, 4, 2); ctx.fillStyle = '#8a1028'; ctx.fillRect(x - 4, y - 1, 6, 2); }
        else { ctx.fillRect(x - 2, y - 5, 4, 8); ctx.fillRect(x - 1, y + (r === 1 ? -7 : 3), 2, 4); ctx.fillStyle = '#8a1028'; ctx.fillRect(x - 1, y - 4, 2, 6); } ctx.fillStyle = '#f0e0c0'; ctx.fillRect(x - 1, y - 1, 2, 1); ctx.restore(); }
      else if (p.kind === 'dagger') drawDagger(p, x, y);
      else if (p.kind === 'card'){ const q = [8, 5, 2, 5][Math.floor(p.t / 2) % 4]; drawCard(x, y, q, 10, false); } // flat, turning, edge on
      else if (p.owner.def.id === 'brian'){ // spiralling football
        ctx.fillStyle = '#2a1408'; ctx.fillRect(x - 5, y - 2, 10, 5); ctx.fillStyle = '#7a3e1c'; ctx.fillRect(x - 4, y - 2, 8, 4); ctx.fillRect(x - 5, y - 1, 10, 2);
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 2, 3, 1); if (p.t % 6 < 3) ctx.fillRect(x - 3, y, 1, 1); else ctx.fillRect(x + 3, y, 1, 1); }
      else { ctx.fillStyle = '#7ff7ff'; if (p.t % 8 < 4) ctx.fillRect(x - 4, y - 1, 8, 3); else ctx.fillRect(x - 2, y - 3, 4, 7); ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y, 2, 1); } }
  }
  for (const f of fighters) if (f.def.magic && f.state === 'attack' && f.mv && f.mv.fx) drawSigFx(f, Math.round(f.x - c), Math.round(f.y - f.z)); // Evan's and Maria's colors go over everyone
  for (const p of particles){
    const x = Math.round(p.x - c), y = Math.round(p.y - p.z);
    ctx.fillStyle = p.col;
    if (p.junk){ if (p.life < 20 && gt % 4 < 2) continue; drawFrame(ARTIMG.items, p.spin && p.z > 0 && gt % 10 < 5 ? p.junk + 'b' : p.junk, x, y, p.vx < 0 ? -1 : 1); continue; }
    if (p.ring){ const rr = Math.round((26 - p.life) * 2.2 + 4); ctx.strokeStyle = p.col; ctx.lineWidth = 2; ctx.globalAlpha = Math.min(1, p.life / 10); ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.6, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; continue; }
    if (p.heart){ ctx.fillRect(x - 2, y - 1, 2, 2); ctx.fillRect(x + 1, y - 1, 2, 2); ctx.fillRect(x - 2, y, 5, 2); ctx.fillRect(x - 1, y + 2, 3, 1); ctx.fillRect(x, y + 3, 1, 1); continue; }
    if (p.star){ const s = p.life + 2; ctx.fillRect(x - s, y, s * 2 + 1, 1); ctx.fillRect(x, y - s, 1, s * 2 + 1); ctx.fillRect(x - 1, y - 1, 3, 3); }
    else ctx.fillRect(x, y, p.s, p.s);
  }
  for (const a of assists){ drawBlast(a, c); drawWizard(a, c); }
  for (const f of fighters) if (inSuper(f) && f.sup.tgt && f.sup.ph !== 'leap') drawCrosshair({ tgt:f.sup.tgt, w:f.sup.w, t: f.sup.ph === 'set' ? Math.round(f.sup.t * (AIM_T - 10) / (f.sup.w.set - 14)) : AIM_T });
  for (const a of assists) if (a.tgt && (a.state === 'aim' || (a.w.kind === 'ball' && a.hide))) (a.w.kind === 'cards' && a.marks ? a.marks : [a.tgt]).forEach(t => drawCrosshair(Object.assign({}, a, { tgt:t }))); // on top of everyone
  for (const f of fighters) if (f.ally) allyTag(f, c);
  for (const fl of floaters) text(fl.txt, fl.x - c, fl.y - fl.z - fl.t * 0.5, fl.col, 1, 'center');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (flashT > 0){ ctx.fillStyle = 'rgba(255,255,255,' + (flashT / 8) + ')'; ctx.fillRect(0, 0, W, H); flashT--; }
  drawMidnight(STAGES[stageIdx]);
  renderHUD();
  renderOverlay();
}
function bar(x, y, w, h, frac, lag, col){
  ctx.fillStyle = '#16101e'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#3a2a40'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, Math.round(w * clamp(lag, 0, 1)), h);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), h);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), 1);
}
function headIcon(def, x, y){ const art = ARTIMG[def.id];
  if (art){ const [sx, sy, w, h, ax] = art.frames.stance || art.frames.idle, s = Math.round(h * 0.26);
    if (def.low){ const q = Math.round(h * 0.56); ctx.drawImage(art.img, sx + w - q, sy, q, q, x, y, 16, 16); return; } // on four legs the head is at the front, not in the middle
    ctx.drawImage(art.img, sx + ax - s / 2, sy, s, s, x, y, 16, 16); return; }
  const s = getSprite(def, 'idle0'), top = def.legU + def.legL + def.torso + def.headR * 2 + 2; ctx.drawImage(s, OX - 6, OY - top, 12, 12, x, y, 16, 16); }
function renderHUD(){
  if (mode === 'name' || mode === 'board') return;
  // one panel per fighter across the top, the player first (1P)
  const alone = rush || gaunt, n = Math.max(4, alone ? 1 : fighters.length), sw = Math.floor(W / n), tight = n > 4; // six at once: no 1P/CPU tags
  (alone ? [player] : fighters).forEach((f, k) => {
    const x = 3 + k * sw, out = f.hp <= 0;
    headIcon(f.def, x, 2);
    if (!tight) text(f.isPlayer ? '1P' : 'CPU', x + 18, 3, f.isPlayer ? '#ffd447' : '#9a8aa8');
    text(f.def.name, x + 18 + (tight ? 0 : f.isPlayer ? 10 : 14), 3, out ? '#666' : tight && f.isPlayer ? '#ffd447' : '#fff');
    const low = f.hp / f.maxHp < 0.3;
    const hc = f.isPlayer ? (low ? (gt % 16 < 8 ? '#ff3b3b' : '#ffd447') : '#4fe07a') : '#ff5a5a';
    bar(x + 18, 10, sw - 24, 4, f.hp / f.maxHp, f.lagHp / f.maxHp, hc);
    if (out) text('OUT', x + 18 + (sw - 24) / 2, 9, '#ff3b3b', 1, 'center');
    if (f.isPlayer){
      bar(x + 18, 16, sw - 24, 2, f.meter / 100, 0, f.meter >= 100 ? (gt % 10 < 5 ? '#ffd447' : '#ffb000') : '#8a6ad0');
    }
  });
  if (gaunt) gauntHUD();
  if (rush){ text('LEVEL ' + wave + '/' + WAVES.length + '  GOONS LEFT ' + goonsLeft(), W - 4, 3, '#ff8a6a', 1, 'right');
    const boss = fighters.find(f => f.def.boss && f.hp > 0); if (boss){ text(boss.def.name, W - 4, 17, '#ffd447', 1, 'right'); bar(W - 88, 24, 84, 4, boss.hp / boss.maxHp, boss.lagHp / boss.maxHp, '#ff3b3b'); }
    fighters.filter(f => foeOf(f) && !f.def.boss && f.hp > 0).slice(0, 5).forEach((f, k) => bar(W - 4 - (k + 1) * 30 + 2, 11, 26, 3, f.hp / f.maxHp, f.lagHp / f.maxHp, '#ff5a5a')); }
  if (player.meter >= 100) text(WIVES[player.def.id].ready || 'CALL ' + WIVES[player.def.id].name + '!', 21, 21, gt % 20 < 10 ? '#ffd447' : '#ffb000');
  if (combo > 1 && comboT > 0) text(combo + ' HITS!', 6, 30, gt % 6 < 3 ? '#ffd447' : '#fff', 2);
  document.getElementById('bS').classList.toggle('ready', player.meter >= 100);
  document.getElementById('bK').classList.toggle('cool', player.dashCd > 0);
}
function renderOverlay(){
  if (gaunt) gauntOverlay();
  else if (mode === 'intro'){
    const st = STAGES[stageIdx];
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 52, W, 52);
    if (modeT < 100){
      text(rush ? 'STORY' : called ? 'CALL YOUR SHOT!' : 'BRAWL!', W / 2, 58, st.tint, 3, 'center');
      text(st.name, W / 2, 76, '#fff', 2, 'center');
      text(rush ? WAVES.length + ' LEVELS, EACH ONE TOUGHER. FRIENDS MAY DROP IN' : called ? player.def.name + ' VS ' + called.map(i => FIGHTERS[i].name).join(', ') : 'LAST ONE STANDING TAKES IT ALL', W / 2, 92, '#ffd447', 1, 'center');
    } else text('FIGHT!', W / 2, 66, gt % 6 < 3 ? '#ffd447' : '#fff', 4, 'center');
  }
  if (!gaunt && mode === 'fight' && endT > 0 && player.hp <= 0) text('K.O.', W / 2, 64, '#ff3b3b', 4, 'center');
  if (!gaunt && mode === 'fight' && endT > 0 && player.hp > 0) text(rush && wave < WAVES.length ? 'LEVEL ' + wave + ' CLEAR!' : 'K.O.!', W / 2, 64, '#ffd447', 4, 'center');
  if (mode === 'over' && !gaunt){
    ctx.fillStyle = 'rgba(10,4,20,.72)'; ctx.fillRect(0, 0, W, H);
    text('YOU\'RE OUT', W / 2, 46, '#ff3b3b', 4, 'center');
    const pl = player.place || 4;
    text(rush ? 'THE GOONS GOT YOU ON LEVEL ' + wave + ' OF ' + WAVES.length : ['','1ST','2ND','3RD','4TH','5TH','6TH'][pl] + ' PLACE AT ' + STAGES[stageIdx].name, W / 2, 74, '#fff', 1, 'center');
    endButtons(100, 24, 'REMATCH', () => startFight());
  }
  if (mode === 'champ' && !gaunt){
    ctx.fillStyle = 'rgba(10,4,20,.45)'; ctx.fillRect(0, 30, W, 70);
    text(rush ? 'STREETS CLEARED!' : called ? 'YOU CALLED IT!' : 'WINNER TAKES ALL!', W / 2, 38, gt % 10 < 5 ? '#ffd447' : '#fff', 4, 'center');
    text(player.def.name + ' RULES CHICAGO', W / 2, 66, '#fff', 1, 'center');
    if (modeT > 60) endButtons(80, 22, 'PLAY AGAIN', playAgain);
  }
  if (paused){
    ctx.fillStyle = 'rgba(10,4,20,.75)'; ctx.fillRect(0, 0, W, H);
    text('PAUSED', W / 2, 40, '#fff', 4, 'center');
    button(W / 2 - 92, 80, 84, 24, 'RESUME', '#3f8f45', () => togglePause());
    button(W / 2 + 8, 80, 84, 24, 'QUIT', '#3a2a50', () => { paused = false; goSelect(); });
    button(W / 2 - 42, 112, 84, 18, muted ? 'SOUND: OFF' : 'SOUND: ON', '#2a2038', () => setMuted(!muted));
    text('TAP ATTACK FOR A COMBO. THE LAST HIT SENDS THEM FLYING.', W / 2, 132, '#bbb', 1, 'center');
    text('DASH GOES WHERE YOU PUSH, UP AND DOWN TOO. ATTACK MID-DASH.', W / 2, 140, '#bbb', 1, 'center');
    text('HIT THINGS TO FILL THE BAR, THEN PRESS SPEC.', W / 2, 148, '#bbb', 1, 'center');
  }
}
// end of a fight: AGAIN / FIGHTERS / MENU (MENU = the title hub, to switch to couch or bets; Brandon's ask 12-18).
// Keyboard (PC): a blinking frame marks the choice; arrows move it, Z/Enter picks it.
const END_BW = 72, END_GAP = 6;
function endButtons(y, h, again, fn){
  const x0 = Math.round(W / 2 - (END_BW * 3 + END_GAP * 2) / 2), xs = [0, 1, 2].map(k => x0 + k * (END_BW + END_GAP));
  button(xs[0], y, END_BW, h, again, '#c8323a', fn);
  button(xs[1], y, END_BW, h, 'FIGHTERS', '#3a2a50', () => goSelect());
  button(xs[2], y, END_BW, h, 'MENU', '#2f6fd0', () => goMenu());
  const qw = 38, qh = 13, qx = W - qw - 6, qy = H - qh - 6; // small QUIT in the bottom right corner: out of full screen, back to START
  button(qx, qy, qw, qh, 'QUIT', '#3a2a50', () => goQuit());
  if ('ontouchstart' in window && endSel == null) return;
  const [bx, by, w, bh] = endSel === 3 ? [qx, qy, qw, qh] : [xs[endSel || 0], y, END_BW, h]; ctx.fillStyle = gt % 16 < 10 ? '#ffffff' : '#ffd447';
  ctx.fillRect(bx - 3, by - 3, w + 6, 1); ctx.fillRect(bx - 3, by + bh + 2, w + 6, 1); ctx.fillRect(bx - 3, by - 3, 1, bh + 6); ctx.fillRect(bx + w + 2, by - 3, 1, bh + 6);
  text('ARROWS: CHOOSE  Z: OK', qx - 8, H - 15, '#8a7aa8', 1, 'right');
}
function button(x, y, w, h, label, col, fn){
  ctx.fillStyle = '#16101e'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = col; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x, y, w, 2);
  text(label, x + w / 2, y + h / 2 - 2, '#fff', 1, 'center');
  uiButtons.push({ x, y, w, h, fn });
}

// ---------- title & select ----------
const TITLE_TURN = 480; // ticks each group stays on the title (8 s)
function titleCasts(){ // three columns of the fighter select at a time; a short last group is topped up from the front
  const cols = rosterCols(), out = []; if (cols.length <= 3) return [cols.flat().map(i => FIGHTERS[i])];
  for (let a = 0; a < cols.length; a += 3) out.push([0, 1, 2].flatMap(b => cols[(a + b) % cols.length]).map(i => FIGHTERS[i]));
  return out;
}
function renderTitle(){
  if (titleOpen) titleOpenT++;
  const art = stageArt[0]; const c = Math.round((Math.sin(gt / 300) * 0.5 + 0.5) * (STAGE_W - W));
  if (titleReady) ctx.drawImage(titleArt, -c, 0); else if (art.painted) ctx.drawImage(art.painted, -c, 0); else { ctx.drawImage(art.far, -Math.round(c * 0.4), 0); ctx.drawImage(art.near, -c, 0); }
  ctx.fillStyle = titleReady ? 'rgba(11,7,20,.38)' : 'rgba(11,7,20,.62)'; ctx.fillRect(0, 0, W, H);
  // six at a time, however big the roster gets (Brandon 12-23: the title was getting crowded). Couples stay together;
  // every few seconds this group walks off and the next one walks in.
  const casts = titleCasts(), T = gt % TITLE_TURN, turn = Math.floor(gt / TITLE_TURN), cast = casts[turn % casts.length], n = cast.length;
  const out = casts.length < 2 ? 0 : T > TITLE_TURN - 60 ? (T - TITLE_TURN + 60) / 60 : turn && T < 60 ? 1 - T / 60 : 0, leaving = T > 60;
  cast.forEach((d, k) => { const side = k < n / 2 ? -1 : 1, x = W / 2 + (k - (n - 1) / 2) * 48 + side * out * (W / 2 + 40);
    drawShadow(x, 170, d.hw); drawFighter({ def:d, facing:out && leaving ? side : -side, state:out ? 'walk' : 'idle', anim:gt, x:k * 9, invuln:0, flash:0 }, x, 170); });
  if (logoReady) ctx.drawImage(logoArt, Math.round(W / 2 - logoArt.width / 2), 2 + (gt % 120 < 60 ? 0 : 1)); else {
  text('CHI', W / 2, 18, '#ff3b3b', 5, 'center', '#3a0a0a');
  text('BRAWLERS', W / 2, 46, '#7fd0ff', 5, 'center', '#0a2a3a');
  for (let k = 0; k < 4; k++){ const sx = W / 2 - 17 + k * 10; ctx.fillStyle = '#ff3b3b'; ctx.fillRect(sx, 74, 2, 2); ctx.fillRect(sx - 1, 75, 4, 1); ctx.fillRect(sx + 1, 73, 1, 4); } }
  // the hub (Brandon's picks, 12-18): one START button at the fighters' feet; tapping it fans out to
  // SOLO / COUCH / BETS on the same strip, and SOLO to the solo modes, so nothing covers the fighters. The couch one fits the device:
  // a phone gets JOIN A GAME (be a controller), a laptop or TV gets HOST ON TV; the other way sits in small text below it.
  const by = 158, bh = 13;
  if (!titleOpen){
    const sw = 96, sx = Math.round(W / 2 - sw / 2);
    button(sx, by, sw, bh, 'START', gt % 60 < 40 ? '#c8323a' : '#e0464e', openTitle);
    if (!IS_PHONE) titleFrame(sx, by, sw, bh);
  } else {
    const all = titleItems(), items = all.filter(i => !i.small), alt = all.find(i => i.small), n = items.length, bw = 72, gap = 6, at = k => W / 2 - bw / 2 + (k - (n - 1) / 2) * (bw + gap), e = Math.min(1, titleOpenT / 10), ease = 1 - (1 - e) * (1 - e);
    items.forEach((it, k) => {
      const x = Math.round(W / 2 - bw / 2 + (at(k) - W / 2 + bw / 2) * ease); button(x, by, bw, bh, it.label, it.col, it.go);
      if (titleSel === k && !IS_PHONE && e >= 1) titleFrame(x, by, bw, bh);
    });
    if (e >= 1){
      items.forEach((it, k) => { if (it.sub) text(it.sub, at(k) + bw / 2, by + bh + 4, titleSel === k && !IS_PHONE ? '#ffd447' : '#bfe0ff', 1, 'center'); });
      if (alt){ const ax = Math.round(at(COUCH_AT));
        text(alt.label, ax + bw / 2, by + bh + 4, '#bfe0ff', 1, 'center'); uiButtons.push({ x:ax, y:by + bh + 2, w:bw, h:10, fn:alt.go });
        if (titleSel === n && !IS_PHONE) titleFrame(ax, by + bh + 3, bw, 7);
        if (!IS_PHONE) text('X: BACK', W - 3, 173, '#8a7aa8', 1, 'right'); }
      if (titleSolo) button(4, 4, 44, 12, IS_PHONE ? 'BACK' : 'X: BACK', '#3a2a50', closeSolo);
    }
  }
}
function titleFrame(x, y, w, h){ ctx.fillStyle = gt % 16 < 10 ? '#ffffff' : '#ffd447';
  ctx.fillRect(x - 2, y - 2, w + 4, 1); ctx.fillRect(x - 2, y + h + 1, w + 4, 1); ctx.fillRect(x - 2, y - 2, 1, h + 4); ctx.fillRect(x + w + 1, y - 2, 1, h + 4); }
const CARD_W = 66, CARD_H = 92;
// champion crown (won a brawl / cleared the story with this fighter on this device); Brandon picked a crown over the old '*'
const CROWN = ['1.1.1', '11111', '11111', '22222'];
function drawCrown(x, y){
  ctx.fillStyle = '#16101e'; CROWN.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') ctx.fillRect(x + i + 1, y + j + 1, 1, 1); }));
  CROWN.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.'){ ctx.fillStyle = c === '2' ? '#c88a10' : '#ffd447'; ctx.fillRect(x + i, y + j, 1, 1); } }));
  ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x + 2, y + 2, 1, 1);
}
const levelButton = () => button(W - 84, 4, 80, 12, 'LEVEL: ' + DIFFS[diff].name, ['#3f8f45', '#b07a1a', '#c8323a'][diff], () => setDiff((diff + 1) % 3));
function renderSelect(){
  band(ctx, 0, H, ['#120a22','#160c2a','#1a0e32','#1e1038'], W);
  const gauntlet = selKind === 'gauntlet', shot = selKind === 'shot';
  text(calling ? shotTitle() : gauntlet ? 'GAUNTLET: PICK A FIGHTER' : 'CHOOSE YOUR FIGHTER', W / 2, 6, '#fff', 2, 'center');
  // up to seven fighters: one row of tall cards. More: two rows of head-and-shoulders cards, a couple per column,
  // and past 14 a second page (js/select.js decides who stands where).
  const n = FIGHTERS.length, grid = n > 7, r = grid ? roster() : { cols:FIGHTERS.map((_, k) => [k]), per:n, pages:1, page:0 }, cols = grid ? ROSTER_MAX : n, gap = grid ? 4 : n > 4 ? 5 : 8;
  const CW = Math.min(CARD_W, Math.floor((W - 10 - gap * (cols - 1)) / cols)), CH = grid ? Math.floor((CARD_H + 4 - gap) / 2) : CARD_H;
  const total = CW * cols + gap * (cols - 1), x0 = Math.round((W - total) / 2), y0 = grid ? 20 : 22, step_ = CW + gap;
  const card = (k, x, y) => {
    const d = FIGHTERS[k], sel = k === cursor() && !(calling && shotBar);
    ctx.fillStyle = sel ? (grid ? '#ffd447' : d.top) : '#241838'; ctx.fillRect(x - 2, y - 2, CW + 4, CH + 4);
    ctx.fillStyle = sel ? shade(d.top, 0.35) : '#2c2040'; ctx.fillRect(x, y, CW, CH);
    for (let yy = y + 4; yy < y + CH; yy += 6){ ctx.fillStyle = 'rgba(255,255,255,.03)'; ctx.fillRect(x, yy, CW, 2); }
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, CW, CH); ctx.clip();
    const pose = sel ? (Math.floor(gt / 20) % 2 ? 'idle1' : 'idle0') : 'idle0';
    const art = ARTIMG[d.id], fr = art && (art.frames[sel && Math.floor(gt / 20) % 2 ? 'stance2' : 'stance'] || art.frames.stance || art.frames.idle);
    if (fr){ const [sx, sy, w, h, ax] = fr; ctx.drawImage(art.img, sx, sy, w, h, d.low ? Math.round(x + Math.min((CW - w) / 2, CW - 2 - w)) : Math.round(x + CW / 2 - ax), grid ? y + 11 : y + CH - 2 - h, w, h); }
    else { const spr = getSprite(d, pose); ctx.drawImage(spr, 0, 0, SPR, SPR, x + CW / 2 - OX * 2, y + (grid ? 80 : CH - 4) - OY * 2, SPR * 2, SPR * 2); }
    if (!sel){ ctx.fillStyle = 'rgba(16,8,30,.25)'; ctx.fillRect(x, y, CW, CH); }
    ctx.restore();
    text(d.name, x + CW / 2, y + 4, sel ? '#ffd447' : '#ccc', 1, 'center');
    if (localStorage.getItem('cb_champ_' + d.id)) drawCrown(x + CW - (grid ? 6 : 10), y + (grid ? CH - 6 : 3));
    if (calling) shotCard(k, x, y, CW, CH);
    uiButtons.push({ x, y, w:CW, h:CH, fn:() => { if (calling) callOut(k); else if (pick === k && modeT > 20){ if (shot) callFoes(); else goStage(); } else { pick = k; } } });
  };
  const drawPage = (pg, off) => r.cols.slice(pg * r.per, (pg + 1) * r.per).forEach((c, q) => c.forEach((k, row) => card(k, x0 + q * step_ + off, y0 + row * (CH + gap))));
  if (r.pages === 1) drawPage(0, 0);
  else {
    const k = slideOf(slide, r.page), span = r.per * step_, dir = slide.page > slide.from ? 1 : -1, next = (r.page + 1) % r.pages;
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 2, y0 - 2, span, CARD_H + 8); ctx.clip();
    if (k > 0) { drawPage(slide.from, Math.round((k - 1) * span) * dir); uiButtons = []; } // cards sliding away can't be tapped
    drawPage(r.page, Math.round(k * span) * dir); ctx.restore();
    const more = r.cols.slice(next * r.per, (next + 1) * r.per).flat(), w = FIGHTERS[more[Math.floor(gt / 50) % more.length]], art = ARTIMG[w.id];
    moreTile(x0 + span, y0, CW, CH * 2 + gap, r.cols.slice((r.page + 1) * r.per).flat().length, next === 0, r.pages, r.page, nextFighters, () => {
      const fr = art && (art.frames.stance || art.frames.idle); if (!fr) return; const [sx, sy, fw, fh, ax] = fr;
      ctx.globalAlpha = 0.75; ctx.drawImage(art.img, sx, sy, fw, fh, Math.round(x0 + span + CW / 2 - ax), y0 + 25, fw, fh); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(18,48,74,.35)'; ctx.fillRect(x0 + span, y0, CW, CH * 2 + gap); ctx.fillStyle = 'rgba(18,48,74,.9)'; ctx.fillRect(x0 + span, y0 + CH * 2 + gap - 25, CW, 25); });
  }
  button(4, 4, 44, 12, 'BACK', '#3a2a50', calling ? shotLeave : selectLeave);
  const iy = y0 + CARD_H + 8;
  if (calling) return renderShot(x0, iy, total);
  const d = FIGHTERS[pick];
  text(d.name + ' - ' + d.tag, x0, iy, d.top === '#1c1c2a' ? '#fff' : shade(d.top, 1.5), 1);
  text(d.desc, x0, iy + 8, '#ccc', 1);
  text('SPECIAL: ' + d.special, x0, iy + 16, '#ffd447', 1);
  // difficulty (top right): tap to change, or UP/DOWN on a keyboard
  if (ROSTER6 && FIGHTERS.some(q => q.standin && !ARTDATA[q.id])) text('MIKE + ISH: STAND-IN ART', x0, iy + 44, '#ff9ad8', 1);
  if (!gauntlet) levelButton();
  if (!('ontouchstart' in window) && n <= 4) text('UP/DOWN', W - 44, 19, '#8a7aa8', 1, 'center');
  ['POW','SPD','HP','REACH'].forEach((s, k) => { const bx = x0 + (k > 1 ? 50 : 0), by = iy + 26 + (k % 2) * 8, lw = k > 1 ? 22 : 15; text(s, bx, by, '#aaa'); for (let j = 0; j < 5; j++){ ctx.fillStyle = j < (d.stats[k] || 0) ? '#ffd447' : '#3a2a50'; ctx.fillRect(bx + lw + j * 6, by, 5, 5); } });
  button(x0 + total - 80, iy + 26, 80, 22, gauntlet ? 'START' : shot ? 'NEXT' : selKind === 'story' ? 'STORY' : 'BRAWL!', '#c8323a', () => { if (shot) callFoes(); else goStage(); });
  if (gauntlet) button(x0 + total - 166, iy + 26, 80, 22, 'TOP TIMES', '#7a3ab0', () => openBoard());
  const won = { gauntlet:'cb_gaunt_', story:'cb_rush_' }[selKind];
  if (won && localStorage.getItem(won + d.id)) drawCrown(x0 + total - 10, iy + 27);
  // keyboard flow (PC): after Z locks the friend in, a blinking frame marks the button Z presses
  if (selLocked){ const bx = selMode ? x0 + total - 166 : x0 + total - 80; ctx.fillStyle = gt % 16 < 10 ? '#ffffff' : '#ffd447';
    ctx.fillRect(bx - 2, iy + 24, 84, 1); ctx.fillRect(bx - 2, iy + 48, 84, 1); ctx.fillRect(bx - 2, iy + 24, 1, 25); ctx.fillRect(bx + 81, iy + 24, 1, 25);
    text(d.name + ' LOCKED IN', x0 + total, iy, '#ffd447', 1, 'right'); }
  if (!('ontouchstart' in window)) text(selLocked ? (gauntlet ? 'ARROWS: CHOOSE  Z: OK  X: BACK' : 'ARROWS: LEVEL  Z: STAGES  X: BACK') : 'ARROWS: PICK  Z: OK  X: BACK', W - 3, H - 7, '#8a7aa8', 1, 'right');
}
