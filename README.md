# CHI BRAWLERS

A pixel-art brawler for landscape phones. Pick a friend, then beat the other three.

Controls: one ATTACK button runs your fighter's combo (the last hit sends them flying), DASH goes where you push
(up and down too), JUMP, SPEC calls your wife when the bar is full. Keyboard: arrows move, Z/J attack, X/K/Shift dash,
Space jump, L/V special. Difficulty (EASY/NORMAL/HARD) is on the fighter screen.
The original punch + kick version is kept at `/classic/` (its own `classic/js/`, shares `art/`).
The roster is eighteen: the six friends, their wives, Trent and Lacey, Juniper the dog, Sean the lineman (his special is his own football tackle, `superTick()` in `js/sim.js`), Madi the ballerina (her cyclone is `cycloneTick()`), and Bryn, all fists (she bounces from foe to foe, `ricochetTick()`). Fights stay four at a time: you plus three drawn at random from the rest.

Play it: https://chib.brandonvan.com on your phone, turned sideways.

The title screen shows one START button over the fighters' feet; it fans out to SOLO, COUCH and BETS. SOLO opens the solo modes: BRAWL (you against three
drawn at random), GAUNTLET, STORY (five levels of goons; used to be called Goon Rush) and CALL YOUR SHOT. COUCH reads the device: a phone shows JOIN A GAME
(become a controller), a laptop or TV shows HOST ON TV (`/couch/`). The other way is always right under it. Keyboard: arrows + Z/Enter.

## Call your shot

Pick your fighter, then the one, two or three you want to fight. After that it plays like a brawl: everyone for themselves.
Rematches keep the same rivals. The winner's crown takes three rivals. Code: `js/shot.js` (the second step of the fighter
select); the fight reads the list from `called` in `js/sim.js`. `node tests/shot-test.js` plays it and the SOLO menu in a browser.

## Story scenes

STORY opens with a scene of about 45 seconds ("It is the year 1999."), then the fighter select. Any key or a tap skips it.
Scenes are lists of shots in `SCENES` (`js/story.js`); `playScene(id, done)` plays one anywhere, so scenes between levels are
new entries, not new code. Look at one on its own with `/?scene=open`. Panel art is cut from two Gemini paintings of the same
view (dark, and lit by the fires) with `tools/process_story.py`. `node tests/story-test.js` plays the opening in a browser.

## Story levels and allies
- Five levels in `WAVES` (`js/data.js`): who comes, how many at once (`most`), how sharp and healthy they are. The next goon walks in when one goes down.
- `ALLIES`: at random moments one to three friends walk on, fight on the player's side, use their special once and leave. They can't hurt
  the player or be knocked out, and their healing specials heal the player too. Never the player's own partner, never both halves of a couple.
- Rules: `spawnWave()`, `streetTick()`, `sendAllies()`, `allyTick()` in `js/sim.js`.
- `node tests/story-sim.js 10` measures how hard it is with a scripted player; `node tests/allies-test.js` checks all friends one by one.

## Gauntlet

One on one, and every 30 seconds another fighter joins. Knock out everyone on the street and the next one comes right away.
Eight knock-outs is a full clear; each one gives back 10% health. One difficulty for everybody, so times compare.
A clear goes on the FASTEST CLEAR board, a knock-out on LONGEST ALIVE (ten rows each). A time that makes the board asks for a
name: tap the letters, type them, or steer with arrows + Enter.

- Rules and numbers: `GAUNT`, `startGauntlet()`, `gauntTick()` in `js/sim.js`. Clock, name entry and boards: `js/gauntlet.js`.
- The boards live in that browser's storage only. A shared board needs a small server; it plugs in as another `BOARD.store`.
- `node tests/gauntlet-sim.js 10` measures how hard it is with scripted players; `node tests/gauntlet-test.js` plays it in a browser.

## Betting mode (`/bet/`), play money only

Single player: start with $100 in play money, bet on five computer-only brawls, see what you end with. Bets: WINNER,
FIRST OUT, MOST DAMAGE, TRIFECTA (exact 1st-2nd-3rd). Each round deals a fight card: everyone even, or one friend HOT
and one COLD (the CPU skill level the sim already has). No real money, no payments, no accounts.

- `bet/book.js` – the bookie, no screen: deals cards from the whole roster, prices bets, settles a slip
- `bet/ring.js` – runs the fight on a card and tracks what bets settle on (order, first out, damage). No DOM.
- `bet/oddsroom.js` + `bet/odds-worker.js` – before each round a background worker plays that exact card 500 times (a few
  seconds) and the payouts are 95% of the odds it saw. New fighters and balance changes need no odds file to rebuild.
- `bet/bet.js` + `bet/index.html` – the page; runs the normal `startSim()` fight and adds its own screens and HUD
- `node tests/bet-test.js` – plays a full five-round session in a browser and checks the money adds up

## Bet night (`/betnight/`), play money only

The couch version: the TV shows three computer-only brawls, up to 12 friends join by room code or QR (the normal `/join`
works too) and bet from their phones, $100 each, most money after round 3 wins. The first phone in gets START / NEXT.
Betting closes after 75 s or when every phone is done; three bets a round; anyone broke gets $20 from the house.
TV keys: Enter next, 2 double speed, S skip the fight, T +30 s, P pause, M sound, X main menu.

- `betnight/index.html` + `host.js` – the TV. Holds all the money and odds; phones only ask. Reload it and the night resumes
  at the same round with the same code (saved in the browser for 30 minutes).
- `betnight/pad.html` + `pad.js` – the phone.
- `node tests/betnight-test.js 5` – plays a whole night with simulated phones and recomputes every bankroll.

## How the code is laid out

No build step: GitHub Pages serves these files as they are. `index.html` loads the scripts in this order.

**Fight logic** (no screen, no sound, no touch; runs headless in tests):
- `art/frames.js` – sprite frame list, generated by `tools/build_art.py` (art data, also gives fighters their size)
- `js/core.js` – shared numbers, helpers, and the `FX` hooks the logic uses to ask for sounds, buzzes and stick input
- `js/data.js` – fighters, goons, waves, moves, stages, wives. **Tune numbers and add stages here.**
- `js/sim.js` – the rules: movement, hits, pizzas, wife assists, CPU brains, the story's goon waves. `step()` = one 1/60 s tick.

**Front end** (reads the fight, never changes the rules):
- `js/audio.js` – synth sound effects and music
- `js/art.js` – canvas, pixel font, sprites and how art frames map to poses, code-drawn stage fallbacks
- `js/render.js` – draws the fight, HUD, menus, title and fighter select
- `js/story.js` – story scenes: the shots, the caption font, the picture panel
- `js/nineboxes.js` – the opening's last shot: a goon knocked through nine boxes, drawn with the fighters' own frames
- `js/controls.js` – touch stick, buttons, keyboard; feeds `press(fighter, button)` and `FX.pad`
- `js/main.js` – the loop: fixed 60 ticks a second, then draw

## Couch mode (`/couch/`)

The fight runs on a TV or laptop browser at `/couch/`, which shows a room code and a QR code. Each friend's phone
opens `/join` (or scans the QR) and becomes a controller (`couch/pad.html`). Up to 4 phones; computer fighters fill
the empty spots. The whole arena shows at once on the big screen.

- `couch/index.html` + `couch/host.js` – the TV: loads the normal game scripts, then adds the room, lobby, per-phone sticks
  (`FX.pad` per fighter) and its own HUD and winner screen. Fight rules are shared: `sim.js` reads `seats` (null in the normal game).
- `couch/pad.html` + `couch/pad.js` – the phone controller. Draws no game; sends stick and buttons, shows health and meter.
- `couch/net.js` – connection settings. Phones find the TV through PeerJS's free public broker (`0.peerjs.com`), which only passes
  connection details; presses then go phone-to-TV over WebRTC. If that broker is down, no new room can open.
- `/couch8/` – the 8-player trial: the same page opened as `couch/?max=8`. Up to eight phones in one fight, slim lobby rows,
  two rows of health bars, a ring in each player's color on the floor. Computer fighters fill up to four; the C key (or
  `&fill=8`) raises that to six or eight. Starting spots `CROWD_SPAWNS` and the slower-filling specials `CROWD_CHARGE` are in
  `js/data.js`; both apply only with five or more in a fight. `node tests/couch-test.js 8`, `node tests/crowd-perf.js`,
  `node tests/fight-sim.js 500 --size 8`.
- `couch/vendor/` – PeerJS and a QR code generator, copied in (MIT) so nothing loads from a CDN.
- Six players later: `COUCH.MAX_HUMANS` in `couch/net.js`, plus 6 fighters and 6 `SPAWNS` in `js/data.js`.
- Check: `npm i --no-save peer` then `node tests/couch-test.js 4` (one TV page + 4 phone pages on a local broker).

## Checks

- `node tests/fight-sim.js 1000` plays computer-only four-way brawls; target 20-30% wins each. Add `--nowives` to leave the wives out, `--size 6` for six at once.
- `node tests/vs-bot.js 60` pits a scripted stand-in player against the CPUs at each difficulty (how often the CPUs hit you, fight length, win rate).
- Add `CB_JS=classic/js` in front of a test to run it on the classic build.

- `node tests/sim-headless.js` plays full fights for every fighter with no browser and checks the rules hold
  (nobody leaves the stage, health and meter stay in range, the same dice give the same fight).
- `node tests/replay-compare.js <old build dir> <new build dir>` plays two builds side by side in a
  phone-sized headless browser with identical dice, clock and button presses, and reports the first frame
  where the fight, the pixels or the sounds differ. Use it to prove a cleanup didn't change the game.
  Needs Playwright (`npm i playwright`).
- `node tests/fight-sim.js [fights=1000]` plays computer-only four-way brawls (all four friends at the same
  skill, nobody singled out) and prints each friend's win rate. Target: everyone wins 20-30%.
  Fighters start on random ones of four equal corners (`EVEN_SPAWNS`), the same deal as betting mode and couch mode.
  `--set "JS"` tries a tuning tweak without editing files, e.g. `--set "WIVES.brandon.heal = 0.3"`.
- The frame rate shows bottom-left in the game (press F to hide). If a frame ever errors, the game keeps
  running and the reading shows `ERR n`.
