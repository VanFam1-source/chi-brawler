"use strict";
// ============================================================
//  CHI BRAWLERS COUCH MODE: the connection layer shared by the TV
//  page (couch/index.html) and the phone pad (couch/pad.html).
//
//  How phones find the TV: GitHub Pages only serves files, so the
//  phones and the TV meet through PeerJS's free public broker
//  (0.peerjs.com). The broker only passes connection details (room
//  id and the network addresses WebRTC needs). Once connected, button
//  presses go straight from phone to TV over WebRTC, usually inside
//  the home Wi-Fi, and never touch the broker again.
//  If the broker is down, the TV can't open a room (it says so and
//  keeps retrying); fights already running keep going.
//
//  Testing: ?broker=localhost:9000 points both pages at a local
//  PeerJS server instead (tests/couch-test.js does this).
// ============================================================
const COUCH = {
  PREFIX: 'chibrawlers-room-',
  CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ', // no I or O: they read like 1 and 0
  // seat colors, P1..P6. Fights are 4 fighters today; the room and pad already handle 6 seats
  SEAT_COLORS: ['#ff4a4a', '#3aa0ff', '#4fe07a', '#ffd447', '#d070ff', '#ff9a3a'],
  MAX_HUMANS: 4,   // raise to 6 once there are 6 fighters (and 6 spawn points in js/data.js)
};
COUCH.params = new URLSearchParams(location.search);
COUCH.makeCode = () => Array.from({ length:4 }, () => COUCH.CODE_CHARS[Math.floor(Math.random() * COUCH.CODE_CHARS.length)]).join('');
COUCH.peerOptions = () => {
  const b = COUCH.params.get('broker');
  if (!b) return { debug:0 }; // PeerJS cloud broker, Google STUN and PeerJS's own TURN relays (its defaults)
  const [host, port] = b.split(':');
  return { host, port:+port || 9000, path:'/', secure:false, debug:0, config:{ iceServers:[] } }; // local test broker, same machine
};
// the extra query bits a test passes along so phones joined from the TV's QR use the same broker
COUCH.passThrough = () => { const b = COUCH.params.get('broker'); return b ? '&broker=' + encodeURIComponent(b) : ''; };
