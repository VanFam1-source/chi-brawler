"use strict";
// ============================================================
//  CHI BRAWLERS — drawing toolkit: the canvas, pixel font,
//  sprites (Gemini art + code-drawn stand-ins) and stage backdrops.
//  Front end only. Reads fight state, never changes it.
//  NEW ART? Add frames with tools/process_sheet.py + build_art.py;
//  frames are picked up by name via ARTPOSE_HI / ARTPOSE / GOONPOSE
//  below, and a `_L` copy of a frame is used when facing left.
// ============================================================
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
let SCALE = 2;
function resize(){
  const vw = innerWidth, vh = innerHeight;
  W = Math.round(Math.min(400, Math.max(320, H * vw / vh)));
  cv.width = W; cv.height = H;
  SCALE = Math.min(vw / W, vh / H);
  cv.style.width = (W * SCALE) + 'px'; cv.style.height = (H * SCALE) + 'px';
  cv.style.left = ((vw - W * SCALE) / 2) + 'px'; cv.style.top = ((vh - H * SCALE) / 2) + 'px';
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); resize();

// ---------- 3x5 pixel font ----------
const FONT = {A:[2,5,7,5,5],B:[6,5,6,5,6],C:[3,4,4,4,3],D:[6,5,5,5,6],E:[7,4,6,4,7],F:[7,4,6,4,4],G:[3,4,5,5,3],H:[5,5,7,5,5],
I:[7,2,2,2,7],J:[1,1,1,5,2],K:[5,5,6,5,5],L:[4,4,4,4,7],M:[5,7,7,5,5],N:[6,5,5,5,5],O:[2,5,5,5,2],P:[6,5,6,4,4],Q:[2,5,5,6,3],
R:[6,5,6,5,5],S:[3,4,2,1,6],T:[7,2,2,2,2],U:[5,5,5,5,7],V:[5,5,5,5,2],W:[5,5,7,7,5],X:[5,5,2,5,5],Y:[5,5,2,2,2],Z:[7,1,2,4,7],
'0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[6,1,2,4,7],'3':[6,1,2,1,6],'4':[5,5,7,1,1],'5':[7,4,6,1,6],'6':[3,4,7,5,7],'7':[7,1,2,2,2],
'8':[7,5,7,5,7],'9':[7,5,7,1,6],'!':[2,2,2,0,2],'.':[0,0,0,0,2],':':[0,2,0,2,0],'-':[0,0,7,0,0],'?':[6,1,2,0,2],"'":[2,2,0,0,0],
'/':[1,1,2,4,4],'+':[0,2,7,2,0],',':[0,0,0,2,4],'*':[5,2,7,2,5],' ':[0,0,0,0,0]};
function textW(s, sc = 1){ return s.length * 4 * sc - sc; }
function text(s, x, y, col = '#fff', sc = 1, align = 'left', sh = '#000'){
  s = String(s).toUpperCase();
  if (align === 'center') x -= textW(s, sc) / 2; else if (align === 'right') x -= textW(s, sc);
  x = Math.round(x); y = Math.round(y);
  const pass = (ox, oy, c) => { ctx.fillStyle = c;
    for (let i = 0; i < s.length; i++){ const g = FONT[s[i]] || FONT['?'];
      for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (g[r] & (4 >> k)) ctx.fillRect(x + ox + (i * 4 + k) * sc, y + oy + r * sc, sc, sc); } };
  if (sh) pass(sc > 1 ? sc - 1 : 1, sc > 1 ? sc - 1 : 1, sh);
  pass(0, 0, col);
}

// Poses: angles in degrees. Limbs: 0 = straight down, 90 = forward, 180 = up, negative = backward.
// lean: + tilts torso forward. air: hip held high (legs free). rot: rotate whole body (90 = lying on back).
const POSES = {
  idle0:{lean:6, fa:[40,140], ba:[25,130], fl:[18,-2], bl:[-16,-4]},
  idle1:{lean:8, fa:[36,134], ba:[22,124], fl:[24,0], bl:[-22,-6]},
  walk0:{lean:8, fa:[20,120], ba:[40,140], fl:[28,0], bl:[-24,-12]},
  walk1:{lean:8, fa:[30,130], ba:[30,130], fl:[8,-6], bl:[-4,-26]},
  walk2:{lean:8, fa:[40,140], ba:[20,120], fl:[-24,-12], bl:[28,0]},
  walk3:{lean:8, fa:[30,130], ba:[30,130], fl:[-4,-26], bl:[8,-6]},
  jab0:{lean:4, fa:[50,150], ba:[25,130], fl:[22,0], bl:[-20,-6]},
  jab1:{lean:12, fa:[88,90], ba:[30,140], fl:[26,2], bl:[-24,-6]},
  cross1:{lean:18, fa:[30,150], ba:[86,90], fl:[30,2], bl:[-30,-8]},
  hook0:{lean:-6, fa:[-20,70], ba:[30,140], fl:[20,0], bl:[-22,-8]},
  hook1:{lean:20, fa:[112,140], ba:[10,100], fl:[34,4], bl:[-34,-10]},
  kick0:{lean:-6, fa:[40,140], ba:[10,120], fl:[64,-10], bl:[-4,-2]},
  kick1:{lean:-20, fa:[20,120], ba:[-20,100], fl:[94,92], bl:[-6,0]},
  jump:{air:1, lean:4, fa:[60,150], ba:[30,140], fl:[72,-8], bl:[30,-30]},
  jkick:{air:1, lean:-14, fa:[30,130], ba:[-10,110], fl:[82,86], bl:[10,-40]},
  jpunch:{air:1, lean:12, fa:[86,86], ba:[20,120], fl:[60,-10], bl:[20,-30]},
  hurt:{lean:-20, fa:[-20,30], ba:[-30,20], fl:[16,0], bl:[-18,-4]},
  fall:{air:1, lean:-34, fa:[-130,-150], ba:[-110,-140], fl:[34,10], bl:[10,-20]},
  down:{rot:90, lean:0, fa:[14,14], ba:[-14,-14], fl:[4,0], bl:[-4,0]},
  getup:{lean:22, fa:[60,60], ba:[40,40], fl:[74,-18], bl:[-54,-14]},
  land:{lean:14, fa:[50,140], ba:[30,130], fl:[50,-20], bl:[-40,-20]},
  victory:{lean:-4, fa:[176,170], ba:[20,120], fl:[20,0], bl:[-20,0]},
  upper0:{lean:22, fa:[20,100], ba:[30,130], fl:[52,-12], bl:[-42,-20]},
  upper1:{air:1, lean:8, fa:[172,176], ba:[20,110], fl:[40,-24], bl:[-10,-14]},
  spin0:{lean:-20, fa:[90,90], ba:[-90,-90], fl:[94,92], bl:[-6,0]},
  spin1:{lean:0, fa:[-90,-90], ba:[90,90], fl:[-30,-10], bl:[10,0]},
  slam0:{air:1, lean:-4, fa:[172,176], ba:[160,170], fl:[52,-10], bl:[10,-30]},
  slam1:{lean:32, fa:[84,40], ba:[72,30], fl:[52,-30], bl:[-52,-12]},
  throw0:{lean:-10, fa:[-70,-20], ba:[30,130], fl:[20,0], bl:[-22,-6]},
  throw1:{lean:16, fa:[92,95], ba:[-20,40], fl:[30,2], bl:[-28,-6]},
  tuck:{air:1, lean:40, fa:[70,20], ba:[60,10], fl:[120,-20], bl:[110,-30]},   // Lacey, curled up mid-flip
  // Mike's long straight and wide sweep; Ish's guitar swings (code-drawn stand-ins use these until their art lands)
  longw:{lean:-4, fa:[30,120], ba:[25,130], fl:[22,0], bl:[-20,-6]},
  long:{lean:16, fa:[90,90], ba:[20,130], fl:[34,4], bl:[-34,-10]},
  sweepw:{lean:-8, fa:[-60,-20], ba:[30,140], fl:[20,0], bl:[-22,-8]},
  sweep:{lean:8, fa:[96,92], ba:[-90,-90], fl:[28,0], bl:[-26,-6]},
  gwind:{lean:-10, fa:[-50,40], ba:[-40,60], fl:[20,0], bl:[-22,-8]},
  gswing:{lean:18, fa:[92,90], ba:[80,96], fl:[34,4], bl:[-34,-10]},
  gback:{lean:10, fa:[120,140], ba:[110,130], fl:[26,2], bl:[-26,-8]},
  graise:{lean:-12, fa:[176,176], ba:[170,172], fl:[20,0], bl:[-22,-6]},
  gsmash:{lean:30, fa:[70,60], ba:[64,56], fl:[50,-26], bl:[-50,-12]},
};

// poses added after the code-drawn days, mapped onto the nearest code-drawn pose (used by stand-ins like Mike and Ish)
const POSE_STANDIN = { intro:'idle0', swept:'hurt', dash:'land', hurt2:'hurt', fallup:'fall', dead:'down', dazed:'hurt', call:'idle1', grab:'land', carry:'victory',
  carrywalk:'victory', toss:'throw1', tossed:'throw1', splat:'hurt', hug:'hook1', hugw:'hook0', suplex:'throw1', cross0:'jab0', dkick:'kick1', dgrab:'jab1',
  dlunge:'cross1', elbow:'jab1', haymw:'hook0', haym:'hook1', headbutt:'jab1', lowk:'kick1', kick2:'kick1', sigw:'hook0', sig:'hook1', body:'cross1', axe:'kick1', flash:'kick1',
  jabw:'jab0', bodyw:'jab0', upper2:'upper1', dlungew:'jab0', win2:'victory', turn0:'spin0', turn1:'spin1', turn2:'spin0', cyc0:'spin0', cyc1:'spin1', cyc2:'spin0', cyc3:'spin1', cycw:'upper0', cyckick:'kick1', curtsy:'getup', lowkw:'kick0', roundw:'kick0', axew:'kick0', flashw:'kick0', flash2:'kick1', cart1:'tuck', cart2:'tuck', sneak:'idle1', burstw:'land', burst:'cross1', burst2:'cross1', burst3:'jab0', coil:'land', rocket:'cross1', rhit:'hook1', bland:'getup', flur0:'jab0', flur1:'jab1', flur2:'cross1', flurend:'hook1', set0:'land', set1:'land', burst0:'walk0', sprint0:'walk0', sprint1:'walk2', leap:'jump', tackle:'jpunch', roar:'victory', shake0:'hook0', shake1:'hook1', vanish:'idle0', appear:'victory', wandw:'hook0', wand:'cross1', wandr:'jab0', twirl0:'victory', twirl1:'hook0', twirl2:'upper1', blast:'cross1', bow:'getup', fanw:'hook0', fan:'cross1', jabq:'jab1', crossq:'cross1', guard:'jab0' };
// ---------- sprite builder ----------
const SPR = 72, OX = 36, OY = 64;
const spriteCache = new Map();
const D2R = Math.PI / 180;
function dirv(a, len){ return [Math.sin(a * D2R) * len, Math.cos(a * D2R) * len]; }
function add(p, q){ return [p[0] + q[0], p[1] + q[1]]; }

function buildSprite(d, p){
  const c = document.createElement('canvas'); c.width = SPR; c.height = SPR;
  const g = c.getContext('2d');
  const rot = p.rot || 0, A = a => a + rot, lean = (p.lean || 0) - rot;
  const legLen = d.legU + d.legL;
  const legOf = l => { const k = dirv(A(l[0]), d.legU); return { k, f: add(k, dirv(A(l[1]), d.legL)) }; };
  const FL = legOf(p.fl), BL = legOf(p.bl);
  let hip;
  if (rot) hip = [Math.round((d.torso + d.headR * 2 - legLen) / 2), -Math.ceil(d.torsoW / 2) - 1];
  else if (p.air) hip = [0, -legLen - 2];
  else hip = [0, -Math.round(Math.max(FL.f[1], BL.f[1]))];
  const up = [Math.sin(lean * D2R), -Math.cos(lean * D2R)], fw = [-up[1], up[0]];
  const along = t => add(hip, [up[0] * t, up[1] * t]);
  const neck = along(d.torso), headC = along(d.torso + d.headR + 1), sh = along(d.torso - 2);
  const P = q => [OX + q[0], OY + q[1]];
  function seg(a, b, w, col){
    g.fillStyle = col; const [x0, y0] = P(a), [x1, y1] = P(b);
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++){ const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      g.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w); }
  }
  const dark = (h, f = 0.62) => shade(h, f);
  function arm(a, back){
    const s = add(sh, [fw[0] * (back ? -1 : 1), fw[1] * (back ? -1 : 1)]);
    const e = add(s, dirv(A(a[0]), d.armU)), hnd = add(e, dirv(A(a[1]), d.armL));
    const k = back ? 0.62 : 1;
    if (!back){ seg(s, e, d.armW + 2, dark(d.sleeveless ? d.skin : d.top, 0.5)); seg(e, hnd, d.armW + 2, dark(d.skin, 0.5)); }
    seg(s, e, d.armW, shade(d.sleeveless ? d.skin : d.top, k));
    seg(e, hnd, d.armW, shade(d.skin, k));
    seg(hnd, hnd, d.armW + 1, shade(back && d.id === 'drew' ? '#c8323a' : d.glove, k));
    if (back && d.id === 'drew') seg(add(hnd, [0, -2]), add(hnd, [0, -2]), 1, '#e8e8e8');
  }
  function leg(L, back){
    const k = back ? 0.62 : 1, kn = add(hip, L.k), ft = add(hip, L.f);
    seg(hip, kn, d.legW, shade(d.pants, k)); seg(kn, ft, d.legW, shade(d.shorts ? d.skin : d.pants, k));
    if (d.shorts) seg(kn, kn, d.legW, shade(d.pants, k));
    seg(ft, add(ft, [fw[0] * 2 * (rot ? 0 : 1) + (rot ? 0 : 0), rot ? -2 : 0]), d.legW, shade(d.shoes, k));
    seg(ft, add(ft, [2, 0]), d.legW, shade(d.shoes, k));
  }
  arm(p.ba, true); leg(BL, true);
  // torso
  seg(hip, neck, d.torsoW, d.top);
  if (d.sleeveless) seg(along(d.torso - 1), neck, d.torsoW - 2, d.skin);
  if (d.id === 'brandon') seg(along(5), along(7), 2, d.accent);
  if (d.id === 'julio'){ seg(along(5), along(6), 4, '#f2f2f2'); seg(along(3), along(3), 3, '#c8323a'); }
  if (d.id === 'drew') seg(along(d.torso - 4), along(d.torso - 4), 2, '#e8e8e8');
  seg(hip, along(2), d.torsoW, d.pants);
  seg(along(2), along(2), d.torsoW, dark(d.pants, 0.5));
  // head (painted in head-local coords so it rotates with the body)
  const r = d.headR, hx = OX + headC[0], hy = OY + headC[1];
  for (let py = -r - 6; py <= r + 6; py++) for (let px = -r - 6; px <= r + 6; px++){
    const wx = Math.round(hx) + px, wy = Math.round(hy) + py;
    const dx = wx + 0.5 - hx - 0.5, dy = wy + 0.5 - hy - 0.5;
    const a = dx * fw[0] + dy * fw[1], b = -(dx * up[0] + dy * up[1]);
    const col = headPixel(d, a, -b, r);
    if (col){ g.fillStyle = col; g.fillRect(wx, wy, 1, 1); }
  }
  leg(FL, false); arm(p.fa, false);
  // silhouette outline
  const img = g.getImageData(0, 0, SPR, SPR), px = img.data, out = new Uint8ClampedArray(px);
  for (let y = 0; y < SPR; y++) for (let x = 0; x < SPR; x++){
    const i = (y * SPR + x) * 4; if (px[i + 3]) continue;
    const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < SPR && yy < SPR && px[(yy * SPR + xx) * 4 + 3];
    if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)){ out[i] = 22; out[i + 1] = 14; out[i + 2] = 30; out[i + 3] = 255; }
  }
  img.data.set(out); g.putImageData(img, 0, 0);
  return c;
}
// a = forward, b = up (head-local), r = radius
function headPixel(d, a, b, r){
  const inC = a * a + b * b <= r * r + r * 0.8;
  if (inC){
    if (Math.abs(a - (r - 1.6)) < 0.7 && Math.abs(b) < 0.7){
      if (d.style === 'buzz') return '#0a0a0a';
      if (d.style === 'bob') return d.accent;
      return '#1a1020';
    }
    switch (d.style){
      case 'short': if (b >= 1.6 || (a < -1.5 && b >= -0.5)) return d.hair; if (b <= -1.6 && a > -1) return shade(d.skin, 0.78); break;
      case 'bald': if (Math.abs(b) < 0.7 && a > -0.8) return '#141018'; if (b >= 2.6 && a < 0) return shade(d.skin, 0.88); if (b <= -2 && a > 0) return d.hair; break;
      case 'beard': if (b >= 1.6 || (a < -2 && b >= -0.5)) return d.hair; if (b <= -0.6 && a > -2.5) return d.hair; break;
      case 'spiky': if (Math.abs(b - 1.2) < 0.6) return d.accent; if (b >= 1.6 || (a < -1.5 && b >= -1.5)) return d.hair; break;
      case 'pony': if (b >= 1.6 || (a < -1.2 && b > -2.5)) return d.hair; break;
      case 'buzz': if (b >= 2.6) return d.hair; if (Math.abs(b) < 0.7 && a > -0.5) return '#0a0a0a'; if (b <= -1.6 && a > -1.5) return shade(d.skin, 0.55); break;
      case 'bob': if (Math.abs(b) < 0.7 && a > 0.3) return d.accent; if (b >= 1.4 || (a < 0.4 && b > -3.2)) return d.hair; break;
    }
    return d.skin;
  }
  if (d.style === 'spiky'){
    if (b > r - 0.6 && b < r + 2.6 && a < 1.5 && a > -r - 1 && ((Math.round(a) + Math.round(b)) & 1) === 0) return d.hair;
    if (a < -r + 0.2 && a > -r - 4 && Math.abs(b - 1.2 - (a + r) * 0.35) < 0.7) return d.accent;
  }
  if (d.style === 'pony'){
    if (a < -r + 0.5 && a > -r - 3.5 && b < 2.5 && b > -3.5 + (a + r) * 0.6) return d.hair;
  }
  if (d.style === 'bob'){
    if (a < -r + 0.5 && a > -r - 1.5 && b < 2 && b > -3.5) return d.hair;
  }
  return null;
}
function getSprite(d, pose, white){
  const key = d.id + '|' + pose + (white ? '|w' : '');
  let s = spriteCache.get(key);
  if (!s){
    if (white){
      const base = getSprite(d, pose, false);
      s = document.createElement('canvas'); s.width = SPR; s.height = SPR;
      const g = s.getContext('2d'); g.drawImage(base, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, SPR, SPR);
    } else s = buildSprite(d, POSES[pose] || POSES[POSE_STANDIN[pose]] || POSES.idle0);
    spriteCache.set(key, s);
  }
  return s;
}

// ---------- hand-made art (Gemini sprite sheets cut by tools/process_sheet.py) ----------
// ART[id].frames[name] = [sx, sy, w, h, anchorX, anchorY]; anchor = feet centre.
const ARTIMG = {};
for (const id of Object.keys(window.ART || {})){
  const img = new Image();
  img.onload = () => {
    const wc = mk(img.width, img.height), g = wc.getContext('2d');
    g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, img.width, img.height);
    ARTIMG[id] = { img, white: wc, frames: window.ART[id] };
  };
  img.src = 'art/' + id + '.png';
}
// game pose -> [art frame, tilt in radians, y drop]
const ARTPOSE = {
  idle0:['stance'], idle1:['stance2'], walk0:['stance'], walk1:['pback'], walk2:['stance2'], walk3:['kland'],
  jab0:['pwind'], jab1:['punch'], cross1:['punch'], hook0:['pwind'], hook1:['punch'],
  kick0:['kwind'], kick1:['kick'], jump:['kwind'], jkick:['kick'], jpunch:['punch'],
  hurt:['stance', -0.22], swept:['stance', -0.22], hurt2:['stance', -0.3], fall:['stance', -0.7], fallup:['stance', -0.7], down:['stance', -Math.PI / 2], dead:['stance', -Math.PI / 2], intro:['stance'], getup:['kland', -0.25, 2], land:['kland'],
  victory:['pback'], upper0:['pwind'], upper1:['punch', -0.9], spin0:['kick'], spin1:['kick'],
  dash:['kland', 0.22], dkick:['flykick'], dgrab:['punch'], cross0:['pwind'],
  lowk:['kick', 0.2, 2], kick2:['kick', -0.25], elbow:['punch'], haymw:['pwind', -0.2], haym:['punch', 0.12], headbutt:['punch', 0.3], hugw:['pwind'], hug:['carry'], suplex:['throw', -0.5], dlunge:['punch', 0.2],
  slam0:['kwind'], slam1:['punch', 0.3], throw0:['pwind'], throw1:['punch'],
  longw:['pwind'], long:['punch'], sweepw:['pwind', -0.1], sweep:['punch', 0.1],
  // wind-ups and extra frames only Trent and Lacey have (sets twind and lflip in tools/process_sheet.py)
  burstw:['kland'], burst:['punch', 0.2], burst2:['punch', 0.2], burst3:['stance2'], jabq:['punch'], crossq:['punch'], guard:['stance2'],
  jabw:['pwind'], bodyw:['pwind', 0.15, 3], upper2:['punch', -0.9], dlungew:['pwind'], win2:['pback'],
  lowkw:['kwind'], roundw:['kwind'], axew:['kwind'], flashw:['kwind', -0.3], flash2:['kick', -1.2], cart1:['kneel'], cart2:['kneel'], sneak:['stance2'],
  body:['punch', 0.22, 3], tuck:['kneel'], axe:['kick', 0.25], flash:['kick', -0.7], // Trent's body shot, Lacey's flips, until their signature sheets are in
  shake0:['shake0'], shake1:['shake1'], snarl0:['snarl'], snarl1:['snarl2'], rwalk0:['rwalk1'], rwalk1:['rwalk2'], rwalk2:['rwalk3'], rwalk3:['rwalk4'], // Juniper, bristling
  turn0:['kwind'], turn1:['kick'], turn2:['kland'], cycw:['kwind'], cyc0:['kick'], cyc1:['stance2'], cyc2:['kwind'], cyc3:['kland'], cyckick:['kick'], curtsy:['kland', 0, 2], // Madi, until her dance sheets are in
  set0:['kneel'], set1:['kneel'], burst0:['dash'], sprint0:['walk1', 0.25], sprint1:['walk3', 0.25], leap:['flykick'], tackle:['flykick'], roar:['victory'], // Sean's tackle
  flur0:['pwind'], flur1:['punch'], flur2:['pback'], flurend:['punch', 0.1], coil:['kland', 0.1, 2], rocket:['flykick'], rhit:['punch', 0.2], bland:['kland', 0, 2], // Bryn, until her punch sheets are in
  vanish:['stance'], appear:['stance2'], wandw:['pwind'], wand:['punch', 0.1], wandr:['pback'], twirl0:['victory'], twirl1:['pback'], twirl2:['victory'], blast:['punch'], bow:['kland', 0, 2], fanw:['pwind'], fan:['punch'], // Evan and Maria (sets evcombo, evspec, mrcombo)
  ja1:['kwind'], ja2:['flykick'], ja3:['kneel'], // jump attacks: only where the ja frames are missing (Hulk Brian, Ish with the guitar)
  sigw:['pwind', -0.1], sig:['punch', 0.12], // the wives' own finishers, until a wife's signature sheet is in
  // Ish with the guitar: art/ishguitar.png uses its base frames this way (agreed with the art thread)
  gwind:['pwind'], gswing:['punch'], gback:['pback'], graise:['kwind'], gsmash:['kick'],
  // a stage's own throwable (tools/add_throw.py), until a fighter's sheet is in
  scoop:['kland', 0, 3], hold:['stance2'], hurl:['punch'], vball1:['stance', -0.3], vball2:['stance', -0.15], cone1:['stance', -0.2], cone2:['stance', -0.1], chair1:['stance', -0.3], chair2:['stance', -0.15], bball1:['stance', -0.3], bball2:['stance', -0.15], fball1:['stance', -0.3], fball2:['stance', -0.15],
  dazed:['stance', -0.15], grab:['kland', 0, 3], carry:['stance2'], carrywalk:['stance2'], toss:['punch'], tossed:['punch'], splat:['stance', -0.3], call:['stance2'],
};
// richer frames from the move/act sheets; used when a fighter's art has them
const ARTPOSE_HI = {
  walk0:['walk1'], walk1:['walk2'], walk2:['walk3'], walk3:['walk4'],
  swept:['swept'], hurt:['hit'], dazed:['hit'], fall:['fallb'], down:['lie'], getup:['kneel'], hurt2:['hit'], fallup:['fallb'], dead:['lie'],
  // final-quality frames (Julio first, 2026-12-18); a fighter without them falls back to the line above or ARTPOSE
  jab1:['jab'], cross1:['cross'], hook0:['hookw'], hook1:['hook'], upper0:['upperw'], upper1:['upper'], spin0:['spin1'], spin1:['spin2'],
  // TRIAL combo + dash frames (asked of the art thread 2026-12-18; until they exist the lines above are used)
  kick0:['kwind2'], lowk:['lowk'], kick2:['kick2'], elbow:['elbow'], haymw:['haymw'], haym:['haym'], headbutt:['headbutt'], hugw:['hookw'], hug:['hug'], suplex:['suplex'], dlunge:['dashatk'],
  dash:['dash'], dkick:['dashatk'], dgrab:['dashatk'], cross0:['crossw'], kick1:['round'],
  jpunch:['jpunch'], land:['land'], idle1:['idle3'], intro:['intro'],
  sigw:['sigw'], sig:['sig'], body:['body'], tuck:['tuck'], axe:['axe'], flash:['flash'],
  burstw:['burstw'], burst:['burst'], burst2:['burst2'], burst3:['burst3'], jabq:['jabq'], crossq:['crossq'], guard:['guard'],
  jabw:['jabw'], bodyw:['bodyw'], upper2:['upper2'], dlungew:['dashw'], win2:['victory2'],
  lowkw:['lowkw'], roundw:['roundw'], axew:['axew'], flashw:['flashw'], flash2:['flash2'], cart1:['cart1'], cart2:['cart2'], sneak:['sneak'],
  turn0:['turn0'], turn1:['turn1'], turn2:['turn2'], cycw:['cycw'], cyc0:['cyc0'], cyc1:['cyc1'], cyc2:['cyc2'], cyc3:['cyc3'], cyckick:['cyckick'], curtsy:['curtsy'],
  flur0:['flur0'], flur1:['flur1'], flur2:['flur2'], flurend:['flurend'], coil:['coil'], rocket:['rocket'], rhit:['rhit'], bland:['bland'],
  vanish:['vanish'], appear:['appear'], wandw:['wandw'], wand:['wand'], wandr:['wandr'], twirl0:['twirl0'], twirl1:['twirl1'], twirl2:['twirl2'], blast:['blast'], bow:['bow'], fanw:['fanw'], fan:['fan'],
  longw:['longw'], long:['long'], sweepw:['sweepw'], sweep:['sweep'],
  jump:['air'], jkick:['flykick'], victory:['victory'], call:['phone'],
  set0:['set0'], set1:['set1'], burst0:['burst0'], sprint0:['sprint0'], sprint1:['sprint1'], leap:['leap'], tackle:['tackle'], roar:['roar'],
  ja1:['ja1'], ja2:['ja2'], ja3:['ja3'], // tools/add_jump.py
  scoop:['kneel'], hold:['hold'], hurl:['hurl'], vball1:['vball1'], vball2:['vball2'], cone1:['cone1'], cone2:['cone2'], chair1:['chair1'], chair2:['chair2'], bball1:['hit'], bball2:['vball2'], fball1:['hit'], fball2:['vball2'],
  grab:['grab'], carry:['carry'], carrywalk:['carry'], toss:['throw'], splat:['splat'],
};

// goon sheets only have: stance, walk1, pwind, punch, hit, fallb, lie, kick
const GOONPOSE = {
  idle0:['stance'], idle1:['stance'], walk0:['walk1'], walk1:['stance'], walk2:['walk1'], walk3:['stance'],
  jab0:['pwind'], jab1:['punch'], cross1:['punch'], hook0:['pwind'], hook1:['punch'], kick0:['pwind'], kick1:['kick'],
  dash:['walk1', 0.22], dkick:['kick'], dgrab:['punch'], cross0:['pwind'], lowk:['kick'], kick2:['kick'], elbow:['punch'], haymw:['pwind'], haym:['punch'], headbutt:['punch'], hugw:['pwind'], hug:['stance'], suplex:['punch'], dlunge:['punch'],
  jump:['walk1'], jkick:['kick'], jpunch:['punch'], hurt:['hit'], dazed:['hit'], fall:['fallb'], down:['lie'], getup:['hit', 0, 3], land:['stance'],
  scoop:['pwind', 0, 3], hold:['stance'], hurl:['punch'], vball1:['hit'], vball2:['hit'], cone1:['hit'], cone2:['hit'], chair1:['hit'], chair2:['hit'], bball1:['hit'], bball2:['hit'], fball1:['hit'], fball2:['hit'],
  victory:['stance'], grab:['pwind', 0, 3], carry:['stance'], carrywalk:['walk1'], toss:['punch'], tossed:['punch'], splat:['hit'], call:['stance'],
};

function band(g, y0, y1, cols, w){ const n = cols.length; for (let i = 0; i < n; i++){ g.fillStyle = cols[i]; const a = y0 + Math.floor((y1 - y0) * i / n), b = y0 + Math.floor((y1 - y0) * (i + 1) / n); g.fillRect(0, a, w, b - a); } }
function mk(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function buildStage(i){
  const far = mk(STAGE_W, H), near = mk(STAGE_W, H), F = far.getContext('2d'), N = near.getContext('2d'), R = seeded(1000 + i * 77);
  const FLOOR = 112;
  if (i === 0){ // LOU'S LOT: pizzeria parking lot at dusk (code-drawn fallback; painted art replaces it when loaded)
    band(F, 0, 100, ['#0d0820','#140b2e','#1c1040','#251552','#2e1a5e'], STAGE_W);
    F.fillStyle = '#e9e3c9'; F.fillRect(60, 14, 8, 8); F.fillRect(59, 15, 10, 6); F.fillStyle = '#c9c3a9'; F.fillRect(63, 16, 2, 2);
    for (let x = 0; x < STAGE_W; ){ const w = irandR(R, 24, 44), h = irandR(R, 30, 70); F.fillStyle = '#1a1033'; F.fillRect(x, 100 - h, w, h + 20);
      for (let wy = 100 - h + 4; wy < 96; wy += 6) for (let wx = x + 3; wx < x + w - 3; wx += 5) if (R() < 0.3){ F.fillStyle = R() < 0.5 ? '#ffd86b' : '#5ff0ff'; F.fillRect(wx, wy, 2, 2); }
      x += w + irandR(R, 0, 6); }
    N.fillStyle = '#3a2440'; N.fillRect(0, 34, STAGE_W, FLOOR - 34);
    for (let y = 36; y < FLOOR; y += 5) for (let x = (y / 5 % 2) * 6; x < STAGE_W; x += 12){ N.fillStyle = R() < 0.5 ? '#45293f' : '#4c2c46'; N.fillRect(x, y, 11, 4); }
    N.fillStyle = '#2a1830'; N.fillRect(0, 34, STAGE_W, 3);
    [[40,'#ff4fa0','PIZZA'],[250,'#5ff0ff','ARCADE'],[400,'#ffd447','24H']].forEach(([x, c, t]) => {
      N.fillStyle = '#120a18'; N.fillRect(x - 3, 44, textW(t, 2) + 6, 16); const old = ctx; drawText(N, t, x, 47, c, 2); N.fillStyle = c; N.fillRect(x - 3, 44, textW(t, 2) + 6, 1); N.fillRect(x - 3, 59, textW(t, 2) + 6, 1); });
    for (const x of [140, 330]){ N.fillStyle = '#1b0f22'; N.fillRect(x, 70, 26, 42); N.fillStyle = '#2a1830'; N.fillRect(x + 2, 72, 22, 40); N.fillStyle = '#ffd86b'; N.fillRect(x + 20, 90, 2, 2); N.fillStyle = '#ff4fa0'; N.fillRect(x - 2, 66, 30, 3); }
    for (const x of [100, 210, 380]){ N.fillStyle = '#556070'; N.fillRect(x, 96, 12, 16); N.fillStyle = '#6a7686'; N.fillRect(x - 1, 94, 14, 3); N.fillStyle = '#3e4652'; N.fillRect(x + 3, 98, 2, 12); N.fillRect(x + 7, 98, 2, 12); }
    band(N, FLOOR, H, ['#241a30','#21182c','#1e1628','#1b1424'], STAGE_W);
    N.fillStyle = '#5a4a66'; N.fillRect(0, FLOOR, STAGE_W, 2);
    for (let k = 0; k < 40; k++){ const x = irandR(R, 0, STAGE_W), y = irandR(R, FLOOR + 6, H - 4), w = irandR(R, 6, 20); N.fillStyle = R() < 0.5 ? 'rgba(255,79,160,.25)' : 'rgba(95,240,255,.2)'; N.fillRect(x, y, w, 1); }
  } else if (i === 1){ // SUNSET ROOFTOP
    band(F, 0, 104, ['#2b1748','#4a1f5c','#7a2a63','#b23a5e','#e0584f','#f2804a','#f8a84a','#fbd06a'], STAGE_W);
    F.fillStyle = '#ffe9a0'; for (let y = -14; y <= 0; y++){ const w = Math.round(Math.sqrt(196 - y * y)); F.fillRect(240 - w, 88 + y, w * 2, 1); }
    for (let x = 0; x < STAGE_W; ){ const w = irandR(R, 16, 36), h = irandR(R, 14, 50); F.fillStyle = '#3b1c4a'; F.fillRect(x, 104 - h, w, h);
      if (R() < 0.3){ F.fillRect(x + w / 2 - 1, 104 - h - 8, 2, 8); } x += w + irandR(R, 0, 4); }
    N.fillStyle = '#2a1636'; N.fillRect(0, 96, STAGE_W, 16);
    for (let x = 0; x < STAGE_W; x += 10){ N.fillStyle = '#4a3050'; N.fillRect(x, 92, 2, 18); } N.fillStyle = '#5c3c62'; N.fillRect(0, 91, STAGE_W, 2);
    N.fillStyle = '#4a2e3a'; N.fillRect(330, 40, 40, 34); N.fillStyle = '#5e3a46'; N.fillRect(326, 36, 48, 6); for (let x = 334; x < 370; x += 8){ N.fillStyle = '#3a2430'; N.fillRect(x, 42, 2, 30); }
    N.fillStyle = '#2f1d2a'; N.fillRect(336, 74, 3, 22); N.fillRect(360, 74, 3, 22);
    N.fillStyle = '#7a6a78'; N.fillRect(70, 78, 30, 18); N.fillStyle = '#5e5060'; for (let y = 81; y < 94; y += 3) N.fillRect(72, y, 26, 1);
    N.fillStyle = '#3a2a3a'; N.fillRect(170, 30, 2, 66); N.fillStyle = '#ff3b3b'; N.fillRect(169, 28, 4, 3);
    band(N, FLOOR, H, ['#6b5a66','#65545f','#5e4e59','#584853'], STAGE_W);
    for (let y = FLOOR + 6; y < H; y += 10){ N.fillStyle = '#4e404a'; N.fillRect(0, y, STAGE_W, 1); }
    for (let x = 0; x < STAGE_W; x += 22){ N.fillStyle = '#4e404a'; N.fillRect(x, FLOOR, 1, H - FLOOR); }
    N.fillStyle = '#8a7884'; N.fillRect(0, FLOOR, STAGE_W, 2);
  } else if (i === 2){ // DOCK NINE
    band(F, 0, 86, ['#04101c','#071826','#0a2030','#0e2a3c','#12344a'], STAGE_W);
    for (let k = 0; k < 60; k++){ F.fillStyle = R() < 0.3 ? '#fff' : '#8fb8d0'; F.fillRect(irandR(R, 0, STAGE_W), irandR(R, 0, 60), 1, 1); }
    F.fillStyle = '#d8f0ff'; F.fillRect(380, 12, 10, 10); F.fillRect(379, 13, 12, 8); F.fillStyle = '#04101c'; F.fillRect(384, 12, 7, 8);
    for (const x of [60, 200, 330]){ F.fillStyle = '#0a1a26'; F.fillRect(x, 20, 3, 66); F.fillRect(x - 20, 20, 60, 3); F.fillRect(x + 36, 22, 2, 24); F.fillStyle = '#ff5a2a'; F.fillRect(x + 1, 18, 2, 2);
      for (let y = 26; y < 86; y += 6){ F.fillStyle = '#0a1a26'; F.fillRect(x - 3, y, 9, 1); } }
    band(F, 86, 112, ['#0d3048','#0f3852','#11405c','#134866'], STAGE_W);
    N.fillStyle = '#5a3d26'; N.fillRect(0, 100, STAGE_W, 12);
    const crate = (x, y, s) => { N.fillStyle = '#8a5a2e'; N.fillRect(x, y, s, s); N.fillStyle = '#6a4222'; N.fillRect(x, y, s, 2); N.fillRect(x, y + s - 2, s, 2); N.fillRect(x, y, 2, s); N.fillRect(x + s - 2, y, 2, s);
      for (let k = 0; k < s; k++){ N.fillRect(x + k, y + k, 1, 1); } };
    crate(30, 82, 20); crate(50, 82, 20); crate(40, 62, 20); crate(280, 86, 16); crate(420, 76, 26);
    N.fillStyle = '#c8a040'; N.fillRect(160, 70, 46, 30); N.fillStyle = '#a07a2a'; for (let x = 162; x < 206; x += 4) N.fillRect(x, 72, 2, 26);
    N.fillStyle = '#2a2a2a'; N.fillRect(230, 104, 8, 8); N.fillRect(370, 104, 8, 8); N.fillStyle = '#444'; N.fillRect(229, 102, 10, 3); N.fillRect(369, 102, 10, 3);
    band(N, FLOOR, H, ['#7a5434','#74502f','#6e4b2c','#684628'], STAGE_W);
    for (let y = FLOOR + 5; y < H; y += 6){ N.fillStyle = '#4e3220'; N.fillRect(0, y, STAGE_W, 1); for (let x = irandR(R, 0, 30); x < STAGE_W; x += irandR(R, 30, 60)) N.fillRect(x, y - 5, 1, 5); }
    N.fillStyle = '#9a7046'; N.fillRect(0, FLOOR, STAGE_W, 2);
  } else { // EMBER TEMPLE
    band(F, 0, 104, ['#1a0606','#2a0a08','#3e100a','#56160c','#701e0e','#8c2a10'], STAGE_W);
    F.fillStyle = '#2a0c0a'; for (let x = 120; x < 360; x++){ const h = 70 - Math.abs(x - 240) * 0.45; if (h > 0) F.fillRect(x, 104 - h, 1, h); }
    F.fillStyle = '#ff7a1a'; F.fillRect(232, 34, 16, 3); F.fillStyle = '#ffb02a'; F.fillRect(236, 33, 8, 2);
    for (let k = 0; k < 6; k++){ F.fillStyle = '#ff5a1a'; let x = 236 + irandR(R, 0, 8); for (let y = 37; y < 80; y++){ x += irandR(R, -1, 1); F.fillRect(x, y, 1, 1); } }
    N.fillStyle = '#3a1a16'; N.fillRect(0, 60, STAGE_W, 52);
    for (let y = 62; y < 112; y += 8) for (let x = (y / 8 % 2) * 10; x < STAGE_W; x += 20){ N.fillStyle = '#46201a'; N.fillRect(x, y, 19, 7); }
    for (const x of [30, 150, 290, 420]){ N.fillStyle = '#5a2c22'; N.fillRect(x, 24, 18, 88); N.fillStyle = '#6e382a'; N.fillRect(x - 3, 22, 24, 5); N.fillRect(x - 3, 106, 24, 6);
      N.fillStyle = '#4a221a'; N.fillRect(x + 4, 28, 2, 76); N.fillRect(x + 12, 28, 2, 76); N.fillStyle = '#2a120e'; N.fillRect(x + 6, 50, 6, 6); }
    for (const x of [90, 220, 355]){ N.fillStyle = '#a0201a'; N.fillRect(x, 30, 22, 38); N.fillStyle = '#ffb02a'; N.fillRect(x + 8, 40, 6, 6); N.fillRect(x + 10, 38, 2, 12); N.fillStyle = '#701410'; N.fillRect(x, 66, 22, 2); }
    band(N, FLOOR, H, ['#5a3a30','#54362c','#4e3228','#482e24'], STAGE_W);
    for (let y = FLOOR + 8; y < H; y += 12){ N.fillStyle = '#3a221c'; N.fillRect(0, y, STAGE_W, 1); for (let x = (y % 24 ? 0 : 16); x < STAGE_W; x += 32) N.fillRect(x, y - 12, 1, 12); }
    N.fillStyle = '#7a4a3a'; N.fillRect(0, FLOOR, STAGE_W, 2);
  }
  return { far, near };
}
function irandR(R, a, b){ return Math.floor(a + R() * (b - a + 1)); }
function drawText(g, s, x, y, col, sc){ s = s.toUpperCase(); g.fillStyle = col;
  for (let i = 0; i < s.length; i++){ const gl = FONT[s[i]] || FONT['?']; for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (gl[r] & (4 >> k)) g.fillRect(x + (i * 4 + k) * sc, y + r * sc, sc, sc); } }
const stageArt = STAGES.map((_, i) => buildStage(i));
// painted stage backdrops (Gemini art, pre-cut to STAGE_W x H); the code-drawn stage shows until it loads
STAGES.forEach((st, i) => { if (!st.img) return; const im = new Image(); im.onload = () => { stageArt[i].painted = im; }; im.src = st.img; });
const titleArt = new Image(); let titleReady = false; titleArt.onload = () => { titleReady = true; }; titleArt.src = 'art/title_bg.png';
const logoArt = new Image(); let logoReady = false; logoArt.onload = () => { logoReady = true; }; logoArt.src = 'art/logo.png';
