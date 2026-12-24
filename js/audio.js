"use strict";
// ============================================================
//  AUDIO (synthesized) — front end only; the fight logic asks via FX.sfx / FX.song
// ============================================================
let AC = null, master = null, musicGain = null, noiseBuf = null;
let muted = localStorage.getItem('cb_muted') === '1';
function initAudio(){
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(AC.destination);
    musicGain = AC.createGain(); musicGain.gain.value = 0.22; musicGain.connect(master);
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.5, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function tone(type, f0, f1, dur, vol, dest, when){
  if (!AC) return; const t = when || AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, freq, q){
  if (!AC) return; const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
}
// dmg (optional) = how hard the hit was: bigger hits sound lower, longer and louder
function sfx(n, dmg){
  if (!AC || muted) return;
  const p = dmg ? clamp(dmg / 10, 0.4, 2) : 1, v = (Math.random() - 0.5) * 0.12; // slight pitch wobble so repeats don't drone
  switch (n){
    case 'hit': noise(0.07 + 0.03 * p, 0.45 + 0.15 * p, 1900 / (0.8 + 0.2 * p) * (1 + v), 0.8); tone('square', 240 * (1 + v) / p, 90, 0.07, 0.1 + 0.03 * p); break;
    case 'heavy': noise(0.14 + 0.04 * p, 0.8, 900 * (1 + v), 0.7); tone('sine', 170 / Math.sqrt(p), 38, 0.2 + 0.05 * p, 0.55); tone('square', 110, 55, 0.06, 0.1); break;
    case 'aim': tone('square', 880, 0, 0.05, 0.06); setTimeout(() => tone('square', 880, 0, 0.05, 0.06), 160); setTimeout(() => tone('square', 880, 0, 0.05, 0.06), 320); break;
    case 'lock': tone('square', 1320, 1760, 0.12, 0.1); tone('sine', 660, 0, 0.15, 0.1); break;
    case 'kohit': noise(0.3, 1.0, 700, 0.6); tone('sine', 140, 30, 0.45, 0.7); tone('sawtooth', 320, 50, 0.35, 0.12); break;
    case 'bark': for (const at of [0, 170]) setTimeout(() => { tone('sawtooth', 420, 170, 0.11, 0.2); noise(0.09, 0.45, 1100, 1.2); }, at); break; // Juniper: woof woof
    case 'growl': tone('sawtooth', 95, 62, 0.32, 0.22); tone('square', 71, 50, 0.32, 0.08); noise(0.3, 0.2, 420, 1.5); break; // and when she turns
    case 'wind': noise(0.32, 0.28, 700, 1.6); tone('sine', 260, 520, 0.28, 0.05); break; // Madi's cyclone, once a turn
    case 'boing': tone('sine', 190, 620, 0.16, 0.45); noise(0.05, 0.4, 1400, 0.8); break; // a volleyball off somebody's face
    case 'bonk': tone('triangle', 920 * (1 + v), 420, 0.09, 0.5); tone('square', 1500, 700, 0.03, 0.1); noise(0.04, 0.6, 2400, 1.2); break; // a baseball off somebody's head
    case 'thud': tone('sine', 210 * (1 + v), 70, 0.14, 0.6); noise(0.06, 0.5, 700, 0.9); break; // a football off somebody's head
    case 'clang': tone('square', 1250 * (1 + v), 900, 0.16, 0.07); tone('triangle', 1870, 1500, 0.24, 0.16); noise(0.08, 0.35, 4200, 2); break; // aluminum lawn chair
    case 'hike': noise(0.12, 0.5, 1500, 0.9); tone('sawtooth', 180, 90, 0.14, 0.2); break; // Sean comes out of his stance
    case 'stomp': tone('sine', 95, 36, 0.12, 0.5); noise(0.05, 0.25, 300, 0.8); break;
    case 'tackle': noise(0.35, 1.0, 420, 0.5); tone('sine', 120, 24, 0.55, 0.9); tone('square', 85, 40, 0.16, 0.2); noise(0.08, 0.7, 2600, 0.8); break; // pads cracking
    case 'wall': noise(0.2, 0.9, 600, 0.6); tone('sine', 150, 32, 0.28, 0.7); break;
    case 'whiff': noise(0.06, 0.12, 3500, 2); break;
    case 'jump': tone('square', 220, 520, 0.12, 0.07); break;
    case 'blink': tone('sine', 700, 2100, 0.12, 0.16); setTimeout(() => tone('sine', 2100, 900, 0.14, 0.14), 110); noise(0.1, 0.14, 5200, 2); break; // Evan's vanishing dash
    case 'special': tone('sawtooth', 200, 900, 0.25, 0.12); noise(0.2, 0.2, 2500, 1); break;
    case 'ko': tone('sawtooth', 400, 60, 0.7, 0.2); noise(0.5, 0.5, 600, 0.5); break;
    case 'select': tone('square', 660, 990, 0.08, 0.08); break;
    case 'type': tone('square', 1240, 0, 0.025, 0.05); break; // story captions, letter by letter
    case 'crackle': noise(0.03, 0.12 + Math.random() * 0.12, 1800 + Math.random() * 2200, 2); break; // fires in a story panel
    case 'thunder': noise(0.5, 1.0, 320, 0.5); noise(0.12, 0.8, 2600, 0.6); tone('sine', 95, 22, 1.7, 0.8); for (const [at, v] of [[260, 0.6], [560, 0.4], [900, 0.22]]) setTimeout(() => noise(0.5, v, 180, 0.6), at); break;
    case 'ready': tone('square', 523, 0, 0.1, 0.08); setTimeout(() => tone('square', 784, 0, 0.18, 0.08), 110); break;
  }
}
// tiny step sequencer
let song = null, seqStep = 0, seqNext = 0;
function playSong(cfg){ song = cfg; seqStep = 0; if (AC) seqNext = AC.currentTime + 0.1; }
const BASSPAT = [0,null,12,0, null,12,0,7, 0,null,12,0, 7,12,null,12];
const ARP = [0,1,2,1,0,1,2,3];
setInterval(() => {
  if (!AC || !song || muted) return;
  const spb = 60 / song.tempo / 4;
  if (seqNext < AC.currentTime) seqNext = AC.currentTime + 0.05;
  while (seqNext < AC.currentTime + 0.25){
    const bar = (seqStep >> 4) % 4, i = seqStep & 15, root = song.base + song.prog[bar];
    const mf = m => 440 * Math.pow(2, (m - 69) / 12);
    if (BASSPAT[i] !== null) tone('triangle', mf(root + BASSPAT[i]), 0, spb * 0.9, 0.5, musicGain, seqNext);
    const tones = song.minor[bar] ? [0,3,7,12] : [0,4,7,12];
    if (!song.calm || i % 2 === 0) tone('square', mf(root + 24 + tones[ARP[i % 8]]), 0, spb * 0.6, 0.12, musicGain, seqNext);
    if (i % 4 === 0 && !song.calm){ const t = seqNext, s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = i % 8 ? 5000 : 200;
      g.gain.setValueAtTime(i % 8 ? 0.15 : 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); s.connect(f); f.connect(g); g.connect(musicGain); s.start(t); s.stop(t + 0.1); }
    seqNext += spb; seqStep++;
  }
}, 60);
function setMuted(m){ muted = m; localStorage.setItem('cb_muted', m ? '1' : '0'); if (master) master.gain.value = m ? 0 : 0.5; }
FX.sfx = sfx;
FX.song = playSong;
