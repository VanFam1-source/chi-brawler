"use strict";
// ============================================================
//  CHI BRAWLERS — STORY scenes: a picture panel on a black screen with
//  one line typed under it, like the cutscenes of late 80s cartridges.
//  Front end only.
//
//  A scene is a list of shots in SCENES, played top to bottom:
//    say     the line. It types itself out.
//    art     a panel in PANELS (leave it out for words on black)
//    reveal  'flash' = the words come first, then lightning shows the panel; leave it out and the panel fades in with the words
//    clip    a moving sequence in CLIPS that plays first; the words come after it (js/nineboxes.js)
//    hold    ticks (60 = 1 s) the shot stays once it is all there
//  playScene(id, done) plays one from anywhere and calls done() at the end or when it's skipped.
//  Look at one on its own: open the game with ?scene=open
// ============================================================
const SCENES = {
  open:[
    { say:'It is the year 1999.', hold:85 },
    { say:'Chicago is a wasteland.', art:'chicago', reveal:'flash', hold:330 },
    { say:'Iron Mike runs the streets.', art:'ironmike', hold:190 },
    { say:'Three friends from birth...', art:'friends', hold:190 },
    { say:'...have gathered the greatest warriors.', art:'warriors', hold:190 },
    { say:'Time to take back Chicago.', clip:'nine', hold:130 },
  ],
};

// Panels, made by tools/process_story.py: `n` pictures stacked in one file (fires and water moving), and a second file with
// the light the fires throw on the clouds, laid over it stronger or weaker.
// big:1 = a single painting at twice the game's resolution (tools/process_story.py --still), loaded when a scene that needs it starts.
const PANELS = { chicago:{ n:6, fire:1 }, ironmike:{ big:1, embers:1 }, friends:{ big:1, embers:1 }, warriors:{ big:1 } };
const CLIPS = {}; // name -> { len: ticks, draw(t), sound(t) }
const PANEL_W = 316, PANEL_Y = 14, CAPTION_Y = 152;
for (const id in PANELS) if (!PANELS[id].big) for (const k of ['img', 'glow']){ const im = new Image(); im.src = 'art/story_' + id + (k === 'glow' ? '_glow' : '') + '.png'; PANELS[id][k] = im; }
const CALM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })(); // asked for less motion: no flashes, no shaking

// ---------- caption font: 5x7, upper and lower case, drawn bold on an 8 px grid. Each glyph = 5 columns, top row in bit 0 ----------
const CAPS = (() => {
  const set = ` 0000000000!00005F0000"0007000700'0005030000(001C224100)0041221C00,0050300000-0808080808.0060600000/2010080402:0036360000?0201510906` +
    `03E5149453E100427F40002426151494632141454B3141814127F10527454545396` + `3C4A494930701710905038364949493690649` + `49291E` +
    `A7E1111117EB7F49494936C3E41414122D7F4141221CE7F49494941F7F09090901G3E4149497AH7F0808087FI00417F4100J2040413F01K7F08142241L7F40404040` +
    `M7F020C027FN7F0408107FO3E4141413EP7F09090906Q3E4151215ER7F09192946S4649494931T01017F0101U3F4040403FV1F2040201FW3F4038403FX6314081463Y0708700807Z6151494543` +
    `a2054545478b7F48444438c3844444420d384444487Fe3854545418f087E090102g18A4A4A47Ch7F08040478i00447D4000j4080847D00k7F10284400l00417F4000m7C04180478n7C08040478` +
    `o3844444438pFC24242418q18242418FCr7C08040408s4854545420t043F444020u3C4040207Cv1C2040201Cw3C4030403Cx4428102844y1CA0A0A07Cz4464544C44`;
  const out = {}; for (let k = 0; k < set.length; k += 11) out[set[k]] = [0, 1, 2, 3, 4].map(c => parseInt(set.substr(k + 1 + c * 2, 2), 16)); return out;
})();
// a 7 wide M: the bold strokes of a 5 wide one run together into an H
const WIDE = { M:[0x7F, 0x7F, 0x06, 0x0C, 0x06, 0x7F, 0x7F] };
function caption(s, shown, y, col){ // laid out for the whole line, so it doesn't slide while it types
  let x = Math.round(W / 2 - s.length * 4); ctx.fillStyle = col;
  for (let i = 0; i < shown; i++, x += 8) (WIDE[s[i]] || CAPS[s[i]] || CAPS['?']).forEach((bits, c) => { for (let r = 0; r < 8; r++) if (bits >> r & 1) ctx.fillRect(x + c, y + r, WIDE[s[i]] ? 1 : 2, 1); });
}

// ---------- playing one ----------
const DARK = 36, TYPE = 4, BEAT = 48, FADE = 40; // ticks: screen goes dark, per letter, words alone before a flash, fade to black
let scene = null; // { shots, i, t: ticks into this shot, seen: modeT already played, over: the title going dark, out: ticks since a skip, done }
function playScene(id, done){
  for (const s of SCENES[id]){ const p = PANELS[s.art]; if (p && p.big && !p.img){ p.img = new Image(); p.img.src = 'art/story_' + s.art + '.png'; } }
  scene = { shots:SCENES[id], i:0, t:-DARK, seen:0, over:mode === 'title', out:0, done }; mode = 'scene'; modeT = 0; FX.song(null); }
function sceneSkip(){ if (scene && !scene.out && modeT > 10) scene.out = 1; }
function sceneKey(){ sceneSkip(); }
function sceneEnd(){ const done = scene.done; scene = null; resize(); done(); } // resize: back to the game's own resolution
const wordsAt = s => s.clip ? CLIPS[s.clip].len : 0, typed = s => wordsAt(s) + s.say.length * TYPE, showAt = s => !s.art ? Infinity : s.reveal === 'flash' ? typed(s) + BEAT : 0; // when the panel is there
const fadeAt = s => Math.max(typed(s), s.art ? showAt(s) : 0) + s.hold;
function sceneTick(){
  if (scene.out) return ++scene.out > 16;
  const s = scene.shots[scene.i], t = ++scene.t;
  const c = t - wordsAt(s); if (c >= 0 && t < typed(s) && c % TYPE === 0 && s.say[c / TYPE] !== ' ') sfx('type');
  if (s.clip && t >= 0 && c < 0) CLIPS[s.clip].sound(t);
  if (t === showAt(s) && s.reveal === 'flash'){ sfx('thunder'); buzz(120); }
  if (t > showAt(s) && t < fadeAt(s) && (PANELS[s.art].fire || PANELS[s.art].embers) && Math.random() < 0.16) sfx('crackle');
  if (t < fadeAt(s) + FADE + 14) return false;
  if (++scene.i >= scene.shots.length) return true;
  scene.t = -8; scene.over = false; return false;
}
// lightning: how white the screen is, r ticks after it strikes. Two strikes, well under the three a second that can trigger seizures.
const strike = r => r < 0 || CALM ? 0 : r < 5 ? 1 : r < 26 ? 1 - Math.ceil((r - 4) / 5) / 5 : r < 40 ? 0.55 - Math.floor((r - 26) / 4) * 0.17 : 0;
// how much the fires light the clouds: blazing at the reveal, then a slow uneven pulse with one flare-up; in steps, like a small palette
function blaze(r){ const k = Math.max(0.95 * Math.exp(-r / 48), 0.2 + 0.1 * Math.sin(r / 19) + 0.08 * Math.sin(r / 7.3), 0.7 * Math.exp(-(((r - 190) / 26) ** 2))); return clamp(Math.round(k * 12) / 12, 0, 1); }
function panel(s, r){
  const p = PANELS[s.art]; if (!p.img.naturalWidth) return; // still loading: the words carry it
  if (p.big){ // drawn half size on the doubled canvas = one picture pixel per screen pixel
    const w = 632, h = p.img.naturalHeight, sx = Math.round((p.img.naturalWidth - w) * clamp(r / (typed(s) + s.hold + FADE), 0, 1)), x = W / 2 - w / 4;
    ctx.drawImage(p.img, sx, 0, w, h, x, 5, w / 2, h / 2);
    if (p.embers) for (let k = 0; k < 16; k++){ const q = (r * (0.35 + k % 5 * 0.12) + k * 37) % (h / 2), ex = x + (k * 83 + Math.sin(r / 23 + k) * 7 + r * 0.12) % (w / 2); if ((r + k * 9) % 40 < 31){ ctx.fillStyle = q > h / 4 ? '#ffb040' : '#e0501c'; ctx.fillRect(Math.round(ex * 2) / 2, 5 + Math.round((h / 2 - 1 - q) * 2) / 2, k % 3 ? 0.5 : 1, k % 3 ? 0.5 : 1); } }
    return;
  }
  const h = p.img.naturalHeight / p.n, w = Math.min(W - 16, PANEL_W, p.img.naturalWidth), slow = Math.floor(r / 6) * 6;
  const sx = Math.round((p.img.naturalWidth - w) * clamp(r / (s.hold + FADE), 0, 1)); // drifts along the picture
  const x = Math.round((W - w) / 2), y = PANEL_Y + (r < 34 && s.reveal === 'flash' && !CALM ? [0, -1, 1, 0, 1, -1][Math.floor(r / 2) % 6] : 0);
  ctx.drawImage(p.img, sx, Math.floor(r / 7) % p.n * h, w, h, x, y, w, h);
  if (p.fire && p.glow.naturalWidth){ ctx.globalAlpha = blaze(slow); ctx.drawImage(p.glow, sx, 0, w, h, x, y, w, h); ctx.globalAlpha = 1; }
}
function renderScene(){
  while (scene.seen < modeT){ scene.seen++; if (sceneTick()) return sceneEnd(); }
  // scenes run at twice the game's resolution; everything below still counts in game pixels
  if (cv.width !== W * 2 || cv.height !== H * 2){ cv.width = W * 2; cv.height = H * 2; }
  ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false;
  const s = scene.shots[scene.i], t = scene.t, black = a => { if (a > 0){ ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, Math.ceil(a * 8) / 8) + ')'; ctx.fillRect(0, 0, W, H); } };
  if (t < 0 && scene.over){ renderTitle(); black((t + DARK) / (DARK - 10)); }
  else {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const r = t - showAt(s); if (r >= 0) panel(s, r);
    if (r >= 0 && s.reveal !== 'flash') black(1 - r / 30);
    if (s.clip && t >= 0 && t < wordsAt(s)) CLIPS[s.clip].draw(t);
    caption(s.say, clamp(Math.floor((t - wordsAt(s)) / TYPE) + 1, 0, s.say.length), s.art ? CAPTION_Y : 86, '#fcfcfc');
    const f = s.reveal === 'flash' ? strike(r) : 0; if (f > 0){ ctx.fillStyle = 'rgba(255,255,255,' + f + ')'; ctx.fillRect(0, 0, W, H); }
    black((t - fadeAt(s)) / FADE);
    if (!scene.out && !(s.clip && t < wordsAt(s))) text('ontouchstart' in window ? 'TAP: SKIP' : 'ANY KEY: SKIP', W - 5, H - 9, '#5a5468', 1, 'right', null);
  }
  black(scene.out / 14);
  uiButtons = [{ x:0, y:0, w:W, h:H, fn:sceneSkip }];
}
addEventListener('load', () => { try { const id = new URLSearchParams(location.search).get('scene'); if (SCENES[id]) playScene(id, () => goSelect('story')); } catch (e) {} });
