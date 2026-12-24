"use strict";
// ============================================================
//  CHI BRAWLERS — game data: who fights, what moves do, where.
//  Tune numbers here. No DOM in this file.
//  NEW STAGE? add one line to STAGES below (img = painted backdrop
//  in art/, pre-cut to 480x180). Code-drawn fallbacks live in js/art.js.
// ============================================================
// ============================================================
//  FIGHTERS
// ============================================================
// Rough code-drawn stand-ins for the real friends. Hand-drawn sprites replace these later.
// moveset picks which special a fighter uses (see MOVES). shorts: lower legs show skin.
// STYLES — TRIAL (Brandon 2026-12-18): one ATTACK button runs each fighter's combo chain, a DASH button replaces KICK.
//   Brandon + Julio = kick and agility fighters: longer chains of quick hits that end in a kick, a long quick dash.
//   Drew + Brian = brawlers: big steady swings and higher damage, a slower dash. Round 2 (Brandon: 'more signature distinction'):
//   Drew = THE LONG ARM: longest reach; his haymaker finisher turns the victim into a bowling ball (bowl:1).
//   Brian = THE GRAPPLER: his finisher is a bear hug suplex that throws the victim behind him; dash attack grabs and throws.
//   chain = the moves ATTACK steps through (the chain only moves on if the last swing landed; the last move is the
//   "ender" that sends the victim flying). dashAtk = the move ATTACK does mid-dash. dash = [speed, ticks, cooldown].
//   grapple: his dash attack grabs whoever it touches and throws him (the grapple proposal, Drew and Brian only).
//   Every number here is Claude's guess, tuned with tests/fight-sim.js.
//   pow = damage, spd = walk speed, hp = health, reachBonus = extra reach (art px / 2),
//   poise = shrugs off one knockdown every few seconds, kbTaken = how far hits push him,
//   throwPow = how hard his throws land (damage and distance). stats = POW, SPD, HP, REACH bars on the select screen.
const FIGHTERS = [
  { id:'brandon', moveset:'rook', name:'BRANDON', tag:'THE ALL-ROUNDER', desc:'5-HIT COMBO: HANDS, THEN KICKS. FAST DASH.',
    special:'CALL TIFFANY: HEALS YOU', pow:1.0, spd:1.12, hp:171, hw:7, h:36, reachBonus:0, shorts:1,
    chain:['a1','a2','bLow','bMid','bKick'], dashAtk:'dKick', dash:[4.6, 11, 34],
    skin:'#e8b48c', hair:'#3a2a1e', top:'#4f6fb0', pants:'#363b45', shoes:'#e8b48c', glove:'#e8b48c', accent:'#dfe6f5', style:'short',
    headR:4, torso:11, torsoW:7, armU:6, armL:6, armW:3, legU:7, legL:7, legW:4, stats:[3,4,3,3] },
  { id:'julio', moveset:'vex', name:'JULIO', tag:'POCKET ROCKET', desc:'FASTEST FEET. 5-HIT COMBO ENDS IN A SPIN KICK.',
    special:'CALL ERICA: STUN PILL', pow:1.2, spd:1.18, hp:204, hw:7, h:30, reachBonus:-2, kbTaken:0.8, shorts:1,
    chain:['a1','a2','jKick','jKick2','jSpin'], dashAtk:'dKick', dash:[5.0, 11, 30],
    skin:'#c98b5e', hair:'#2a1e16', top:'#2f6f9a', pants:'#4a4636', shoes:'#5f6e3c', glove:'#c98b5e', accent:'#e8e8e8', style:'bald',
    headR:4, torso:9, torsoW:9, armU:5, armL:5, armW:4, legU:5, legL:5, legW:4, stats:[3,5,3,2] },
  { id:'drew', moveset:'brick', name:'DREW', tag:'THE LONG ARM', desc:'LONGEST REACH. HIS HAYMAKER BOWLS PEOPLE OVER.',
    special:'CALL RACHEL: WINE BOTTLES', pow:1.1, spd:0.92, hp:202, hw:10, h:40, reachBonus:7, throwPow:1.5, shorts:1,
    chain:['h1','h2','dElbow','dHay'], dashAtk:'dLunge', dash:[3.8, 11, 50],
    skin:'#e0a982', hair:'#2a1c14', top:'#1e1e22', pants:'#151518', shoes:'#1e1e22', glove:'#e0a982', accent:'#c8323a', style:'beard',
    headR:5, torso:13, torsoW:11, armU:7, armL:7, armW:5, legU:7, legL:7, legW:5, stats:[5,2,4,5] },
  { id:'brian', moveset:'juno', name:'BRIAN', tag:'THE GRAPPLER', desc:'HARD TO DROP. BEAR HUG SUPLEX. DASH-GRABS. BEARS FAN.',
    special:'CALL ANDY: HULK BRIAN', pow:1.0, spd:0.85, hp:208, hw:8, h:38, reachBonus:2, poise:1, stunMore:60, // his weakness (Brandon): every stun lasts a second longer
    throwPow:1.3,
    chain:['h1','h2','rHead','rHug'], dashAtk:'dGrab', grapple:1, dash:[3.8, 11, 46],
    skin:'#f0c8a8', hair:'#7a4a2a', top:'#d06a2a', pants:'#263040', shoes:'#f0f0f0', glove:'#f0c8a8', accent:'#ffd447', style:'pony',
    headR:4, torso:11, torsoW:6, armU:6, armL:6, armW:3, legU:8, legL:7, legW:3, stats:[4,1,5,3] },
];

// ---------- fighters 5 and 6 (Brandon 2026-12-18): Mike and Ish ----------
// standin:1 = drawn by code at art size until art/mike.png / art/ish.png exist.
// Every number is Claude's guess (Brandon: balance will take several playthroughs), tuned with tests/fight-sim.js.
//   MIKE = THE OLDEST, a wiry glass cannon with strong reach who hits areas: long straights, a wide sweep that
//     catches the lanes beside him, and a whirling finisher that hits both sides. His fragility is offset by a double
//     dash (dashCharges) with a shield that soaks one hit (dashShield ticks, from the start of each dash) - Brandon's idea. The least health in the game.
//   ISH = balanced, but a brawler: steady hooks into an uppercut. With Robyn's guitar (his special) every swing
//     is a guitar swing with more reach and power for about 5 s (gChain, GUITAR below).
const NEW_FIGHTERS = [
  { id:'mike', moveset:'rook', name:'MIKE', tag:'THE OLD GLASS CANNON', desc:'LONG REACH, WIDE SWEEPS. FRAGILE, BUT DOUBLE-DASHES BEHIND A SHIELD.',
    special:'CALL TINA: A SONG THAT HURTS', pow:1.2, spd:1.04, hp:172, hw:7, h:42, reachBonus:4,
    chain:['mJab','mLong','mSweep','mWhirl'], dashAtk:'mDashAtk', dash:[4.4, 11, 38], dashCharges:2, dashShield:32,
    skin:'#f0c4a4', hair:'#c8c0b4', top:'#8a2e1c', pants:'#c8b48a', shoes:'#4a3e34', glove:'#f0c4a4', accent:'#141414', style:'short',
    headR:4, torso:13, torsoW:6, armU:8, armL:8, armW:3, legU:9, legL:9, legW:3, stats:[4,4,1,5] },
  { id:'ish', moveset:'brick', name:'ISH', tag:'THE ROCKER', desc:'BALANCED BRAWLER. ROBYN BRINGS HIS GUITAR.',
    special:'CALL ROBYN: GUITAR SMASH', pow:1.12, spd:0.98, hp:205, hw:8, h:38, reachBonus:3, throwPow:1.2,
    chain:['h1','h2','iHook','iUpper'], gChain:['gSwing','gSwing2','gSmash'], dashAtk:'iCharge', dash:[4.0, 11, 44],
    skin:'#c08a64', hair:'#16110e', top:'#33407e', pants:'#2c2c3a', shoes:'#101010', glove:'#c08a64', accent:'#3a4a8a', style:'beard',
    headR:5, torso:12, torsoW:11, armU:7, armL:6, armW:5, legU:7, legL:6, legW:5, stats:[4,3,4,3] },
];
// Mike and Ish joined the main roster once their art landed (2026-12-18). CB_ROSTER4 (tests only) keeps the old four,
// so the replay check can still compare against the four-friend game.
const ROSTER6 = !(typeof CB_ROSTER4 !== 'undefined' && CB_ROSTER4);
if (ROSTER6) NEW_FIGHTERS.forEach(d => FIGHTERS.push(d));

// ---------- the wives as fighters (Brandon 2026-12-22, for the New Year's Eve party) ----------
// They share one art file per wife with the assist sprites (art/tiffany.png holds her run-in frames AND her fight frames).
// Each fights with the thing she's known for as an assist: the last hit of her combo (sigw/sig frames) is hers alone.
//   TIFFANY = left, right, low kick, high kick (Brandon's combo); a foe sneaking up behind her gets the hair whip.
//   ERICA = fastest, axe kick into a spinning backfist.
//   RACHEL = long reach, wine in the face, then the bottle.   ANDY = the bruiser, ends in a glowing palm blast.
//   TINA = keeps people away, ends in a high note that hits a wide area.  ROBYN = heavy hitter, ends in a guitar swing that bowls people over.
// Styles, names and every number are Claude's guesses, tuned with tests/fight-sim.js. herOwn:1 marks them as the wives.
const WIFE_FIGHTERS = [
  { id:'tiffany', herOwn:1, moveset:'rook', name:'TIFFANY', tag:'THE HURRICANE', desc:'LEFT, RIGHT, LOW KICK, HIGH KICK. HAIR WHIP BEHIND HER.',
    special:'BRANDON: THE KISS', pow:1.02, spd:1.14, hp:170, hw:7, h:30, reachBonus:0,
    chain:['a1','a2','bLow','tHigh'], backAtk:'wWhip', dashAtk:'dKick', dash:[4.7, 11, 34],
    skin:'#f0c4a0', hair:'#e0b04a', top:'#b0486a', pants:'#2a3040', shoes:'#e8e8e8', glove:'#f0c4a0', accent:'#ff8ac8', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[3,4,3,3] },
  { id:'erika', herOwn:1, moveset:'vex', name:'ERICA', tag:'THE QUICK FIX', desc:'FASTEST OF ALL. 5-HIT COMBO, SPINNING BACKFIST.',
    special:'JULIO: THE LUMBERJACK', pow:1.16, spd:1.22, hp:187, hw:7, h:30, reachBonus:0,
    chain:['a1','a2','a1','eAxe','wBack'], dashAtk:'eSlide', dash:[5.0, 11, 28],
    skin:'#f0c4a0', hair:'#9a6a3a', top:'#4a4a34', pants:'#3a6a9a', shoes:'#6a3a20', glove:'#f0c4a0', accent:'#c8643a', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[3,5,2,3] },
  { id:'rachel', herOwn:1, moveset:'brick', name:'RACHEL', tag:'THE LAST CALL', desc:'KEEPS HER DISTANCE. THE WINE BOTTLE HAS REACH.',
    special:'DREW: THE SHOULDER RIDE', charge:0.8, pow:1.05, spd:1.0, hp:200, hw:7, h:30, reachBonus:3, throwPow:1.3,
    chain:['a1','h2','rSplash','wBottle'], dashAtk:'rRam', dash:[4.3, 11, 40],
    skin:'#f0c4a0', hair:'#9a6a3a', top:'#7a1c34', pants:'#5a8ac0', shoes:'#1e1e22', glove:'#f0c4a0', accent:'#b0203a', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[4,3,3,5] },
  { id:'andy', herOwn:1, moveset:'juno', name:'ANDY', tag:'THE POWER SOURCE', desc:'HARD TO DROP. GLOWING PALM BLAST SENDS THEM FLYING.',
    special:'BRIAN: THE POWER LIFT', pow:0.98, spd:0.94, hp:162, hw:7, h:30, reachBonus:1, poise:1, takes:1.04, // takes a hair more damage from every hit (Brandon asked; 4% is Claude's guess: 8% cost her 11 points of win rate)
    chain:['h1','h2','aUpper','wGlow'], dashAtk:'aPalms', dash:[4.0, 11, 44],
    skin:'#f0c4a0', hair:'#a03a1c', top:'#5f7a34', pants:'#5a8ac0', shoes:'#c89a6a', glove:'#f0c4a0', accent:'#9aff6a', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[5,2,5,3] },
  { id:'tina', herOwn:1, moveset:'rook', name:'TINA', tag:'THE HIGH NOTE', desc:'HER VOICE CLEARS THE ROOM. WIDE HITS, GENTLE HANDS.',
    // charge = how fast her special meter fills (1 = everyone else): Brandon wants a longer runway for the piano
    special:'MIKE: THE PIANO', charge:0.7, pow:1.2, spd:1.02, hp:206, hw:7, h:30, reachBonus:1,
    chain:['a1','a2','tWhip','wNote'], dashAtk:'tTwirl', dash:[4.4, 11, 38],
    skin:'#f0c4a0', hair:'#a8824a', top:'#3a5a8a', pants:'#7a2440', shoes:'#1e1e22', glove:'#f0c4a0', accent:'#ff9ad8', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[3,3,3,4] },
  { id:'robyn', herOwn:1, moveset:'brick', name:'ROBYN', tag:'THE HEADLINER', desc:'KEEPS HER OWN GUITAR. IT BOWLS PEOPLE OVER.',
    special:'ISH: THE ENCORE', pow:1.06, spd:0.98, hp:194, hw:7, h:30, reachBonus:1, throwPow:1.2,
    chain:['h1','h2','yChop','wGuitar'], dashAtk:'yKnees', dash:[4.1, 11, 42],
    skin:'#f0c4a0', hair:'#c0301c', top:'#8a2a1c', pants:'#24405e', shoes:'#101010', glove:'#f0c4a0', accent:'#ff7a3a', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[5,3,3,4] },
];
// Joined the roster 2026-12-22. CB_NOWIVES (tests only) leaves them out.
const ROSTER14 = ROSTER6 && !(typeof CB_NOWIVES !== 'undefined' && CB_NOWIVES);

// ---------- TRENT and LACEY (Brandon 2026-12-22, for the New Year's Eve party): each is the other's summon ----------
//   TRENT = Brandon's kind of all-rounder, but all hands: a five-punch combo (jab, cross, body shot, hook, uppercut).
//     His special: Lacey holds up the Ace of Hearts, then throws five cards at up to three foes (WIVES kind 'cards').
//   LACEY = stealth, kicks and flips. Her dash is a flip. Dashing (or landing her backflip finisher) makes her fade out for
//     `stealth` ticks: computer fighters lose sight of her, and her first hit out of it lands harder (AMBUSH in sim.js).
//     Her special: Trent in his visor blasts the whole lane (WIVES kind 'blast'). The stealth rules are Claude's guess.
const DUO_FIGHTERS = [
  { id:'trent', moveset:'rook', name:'TRENT', tag:'FIVE FINGERS', desc:'ALL HANDS. 5-PUNCH COMBO ENDS IN A LIGHTNING STRAIGHT RIGHT.',
    special:'CALL LACEY: ACE OF HEARTS', pow:1.0, spd:1.1, hp:208, hw:7, h:40, reachBonus:1,
    chain:['t1','t2','tBody','tHook','tBurst'], dashAtk:'tDash', win2:1, dash:[4.5, 11, 36],
    skin:'#f0c8a8', hair:'#8a5e3a', top:'#1f5a3c', pants:'#7aa6d0', shoes:'#f0f0f0', glove:'#f0c8a8', accent:'#4a6ad8', style:'short',
    headR:4, torso:12, torsoW:7, armU:7, armL:6, armW:3, legU:8, legL:8, legW:4, stats:[3,4,3,3] },
  { id:'lacey', herOwn:1, moveset:'vex', name:'LACEY', tag:'NOW YOU SEE HER', desc:'KICKS AND FLIPS. DASH TO VANISH, THEN AMBUSH.',
    special:'CALL TRENT: OPTIC BLAST', pow:1.0, spd:1.2, hp:152, hw:7, h:32, reachBonus:0,
    chain:['lSweep','lSide','lHigh','lAxe','lFlash'], dashAtk:'lDive', dash:[4.9, 14, 34], flipDash:1, stealth:100,
    skin:'#f4d0b8', hair:'#6a4028', top:'#7a1c2c', pants:'#15151c', shoes:'#101014', glove:'#15151c', accent:'#ff5a6a', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:7, legL:7, legW:3, stats:[3,5,2,3] },
];
// ---------- JUNIPER (Brandon 2026-12-23): his dog. Low and fast, a bite combo, and nobody to call: her special is her own ----------
//   She drops her big orange ball and everyone nearby has to chase it (WIVES kind 'fetch', fetchTick in sim.js).
//   Brandon: cutesy at rest, but attacking she turns into a vicious beast with her hair standing up all along her back. So she has
//   two sets of frames, and `rage` keeps her bristling for that many ticks after she attacks or gets hit (the look only, no rules).
//   low:1 = four legs: attacks thrown at head height still land on her (tallOf in sim.js), her hit box is narrower than her
//   drawing (tail and nose stick out), and she stands in the front row on the title screen. Every number is Claude's guess.
const DOG_FIGHTERS = [
  { id:'juniper', low:1, moveset:'vex', name:'JUNIPER', tag:'THE HOOCH', desc:"SWEET UNTIL SHE ISN'T. BITES, GRABS ON AND SHAKES. DASH TO POUNCE.",
    special:'DROPS HER BALL. EVERYONE CHASES IT', pow:1.1, spd:1.28, hp:190, hw:7, h:21, reachBonus:0, throwPow:0.9,
    chain:['dogSnap','dogSnap2','dogPaws','dogShake'], dashAtk:'dogPounce', dash:[5.2, 11, 28],
    rage:80, poseAlias:{ splat:'dazed', tossed:'toss' },
    skin:'#2a2a34', hair:'#16161e', top:'#b8481a', pants:'#1c1c24', shoes:'#16161e', glove:'#2a2a34', accent:'#ff6a2a', style:'short',
    headR:4, torso:5, torsoW:8, armU:4, armL:3, armW:3, legU:3, legL:3, legW:3, stats:[3,5,2,3] },
];
// ---------- SEAN (Brandon 2026-12-23): a football lineman in the same mold as Brian and Drew ----------
//   Attack = three huge hook swings. His dash is shorter and slower than everyone else's (Brandon's rule for him).
//   Nobody to call: his special is a football tackle (WIVES kind 'tackle', superTick in sim.js).
//   The moves and the special are Brandon's; the tag, the jumping attack and every number are Claude's guesses.
const LINE_FIGHTERS = [
  { id:'sean', moveset:'brick', name:'SEAN', tag:'THE LINEMAN', desc:'THREE HUGE HOOKS. SHORT, HEAVY DASH. ALL IMPACT.',
    special:'FOOTBALL TACKLE: OFF THE WALL, OFF THE CEILING', pow:1.1, spd:0.86, hp:210, hw:10, h:40, reachBonus:2, throwPow:1.3,
    chain:['sHook','sHook2','sHook3'], dashAtk:'sRam', dash:[3.2, 9, 54],
    skin:'#f0c4a0', hair:'#2e2018', top:'#5b2d86', pants:'#1e1e24', shoes:'#141418', glove:'#f0c4a0', accent:'#ffc62a', style:'short',
    headR:5, torso:13, torsoW:12, armU:7, armL:7, armW:5, legU:7, legL:7, legW:6, stats:[5,1,4,3] },
];
// ---------- MADI (Brandon 2026-12-23): a ballerina. Fluid and dance-like, all kicks; nobody to call, her special is her own ----------
//   flow:1 = the dance never stops: her combo goes on to the next kick even when the last one missed, and the stick drifts her
//   between lanes while she kicks. Her dash is a string of travelling turns, her dash attack a split leap.
//   Special (WIVES kind 'cyclone', cycloneTick in sim.js): she spins, drags everyone near her in, and kicks whoever gets too
//   close clear across the screen (Brandon's design). The flow rule, tag, jump attack and every number are Claude's guesses.
const DANCE_FIGHTERS = [
  { id:'madi', flow:1, moveset:'vex', name:'MADI', tag:'THE PRIMA', desc:'ALL KICKS, ONE LONG DANCE. HER COMBO FLOWS ON EVEN WHEN SHE MISSES.',
    special:'CYCLONE: PULLS THEM IN, KICKS THEM OUT', pow:1.0, spd:1.2, hp:166, hw:7, h:32, reachBonus:1,
    chain:['mdTendu','mdSide','mdHigh','mdTurn','mdWhip'], dashAtk:'mdLeap', dash:[4.8, 13, 32],
    skin:'#e8b890', hair:'#2a1c1c', top:'#b8bcc8', pants:'#f0e4e4', shoes:'#f0c0b8', glove:'#e8b890', accent:'#cfe8ff', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:7, legL:7, legW:3, stats:[3,5,2,4] },
];
// ---------- BRYN (Brandon 2026-12-23): 'a tankier version of Lacey', all fists, rapid fire; nobody to call, her special is her own ----------
//   Quick on her feet like Lacey but sturdy: a lot more health, and hits push her around less (kbTaken). No stealth.
//   Her combo is five fast punches that run into a flurry (brFlurry: a punch every few ticks, the last one sends them flying).
//   Special (WIVES kind 'ricochet', ricochetTick in sim.js): she launches herself fist first and bounces from foe to foe; with only
//   one foe left she hits him three times (Brandon's design). The hockey theme (from her shirt), tag, jump attack and every number
//   are Claude's guesses.
const FIST_FIGHTERS = [
  { id:'bryn', moveset:'rook', name:'BRYN', tag:'THE POWER PLAY', desc:'ALL FISTS, RAPID FIRE. QUICK FEET, HARD TO BUDGE.',
    special:'RICOCHET: BOUNCES OFF EVERYONE', pow:0.85, spd:1.12, hp:210, hw:7, h:31, reachBonus:0, kbTaken:0.75,
    chain:['brJab','brCross','brJab','brBody','brHook','brFlurry'], dashAtk:'brRocket', dash:[4.7, 11, 34],
    skin:'#d8a078', hair:'#241816', top:'#d0202c', pants:'#3f6a92', shoes:'#c8ccd4', glove:'#d8a078', accent:'#ff5a4a', style:'pony',
    headR:4, torso:9, torsoW:8, armU:5, armL:5, armW:4, legU:6, legL:6, legW:4, stats:[3,4,5,2] },
];
// ---------- EVAN and MARIA (Brandon 2026-12-24): two magical kids, each the other's summon. Everything they throw is colorful ----------
//   Both a bit on the weak side but quick on their feet (Brandon's rule for them). Evan is a little taller than Maria and Bryn.
//   MARIA = Madi and Lacey mixed: sweeps, spins, high kicks and flips; her combo flows on after a miss like Madi's, and her dash
//     is a cartwheel (cartDash). No stealth. Her special calls Evan, who twirls his wand and blasts ONE foe (WIVES kind 'wizard').
//   EVAN = punches, with a wand strike as the combo's finish. His dash (blink) makes him vanish and pop up a little further along
//     the way he was heading: out = ticks to fade, gone = ticks he isn't there at all (nothing can touch him), the rest = back.
//     His special calls Maria, who throws her purple daggers out in a fan over the whole street (WIVES kind 'daggers').
//   The tags, the jumping attacks and every number are Claude's guesses.
const MAGIC_FIGHTERS = [
  // his blink takes a second longer to come back than at first (32 then, 92 now): Brandon's price for teleporting behind people
  { id:'evan', moveset:'rook', name:'EVAN', tag:'THE WIZARD', desc:'QUICK FISTS, THEN THE WAND. HIS DASH VANISHES AND REAPPEARS.',
    special:'CALL MARIA: DAGGER FAN', pow:1.0, spd:1.16, hp:198, hw:7, h:33, reachBonus:0,
    chain:['evJab','evCross','evBody','evUpper','evWand'], dashAtk:'evLunge', dash:[4.4, 14, 92], blink:{ out:4, gone:6 }, win2:1, poseAlias:{ win2:'bow' }, magic:1,
    skin:'#f4d0b8', hair:'#a07a48', top:'#24242e', pants:'#1c1c24', shoes:'#1c1c24', glove:'#f4d0b8', accent:'#6ab0ff', style:'short',
    headR:4, torso:10, torsoW:7, armU:5, armL:5, armW:3, legU:7, legL:6, legW:4, stats:[3,5,3,3] },
  { id:'maria', herOwn:1, flow:1, moveset:'vex', name:'MARIA', tag:'THE BLADE DANCER', desc:'KICKS, SPINS AND FLIPS IN EVERY COLOR. DASHES IN CARTWHEELS.',
    special:'CALL EVAN: WIZARD BLAST', pow:1.0, spd:1.2, hp:174, hw:7, h:31, reachBonus:0,
    chain:['maSweep','maSide','maTwirl','maHigh','maFlip'], dashAtk:'maLeap', dash:[4.8, 14, 32], flipDash:1, cartDash:1, win2:1, poseAlias:{ win2:'turn2', flash2:'flash' }, magic:1,
    skin:'#e8b890', hair:'#4a2e20', top:'#1f8a88', pants:'#2f5a9a', shoes:'#d8dce4', glove:'#e8b890', accent:'#b07aff', style:'pony',
    headR:4, torso:9, torsoW:6, armU:5, armL:5, armW:3, legU:6, legL:6, legW:3, stats:[3,5,3,3] },
];
const MAGIC = ['#ff5a9a', '#ffa03a', '#ffe95a', '#6aff8a', '#5ad0ff', '#b07aff']; // the colors of everything Evan and Maria do
// select-screen order: the husbands and Trent on the top row, each wife right under hers, Lacey last
if (ROSTER6) FIGHTERS.push(DUO_FIGHTERS[0], ...(ROSTER14 ? WIFE_FIGHTERS : []), DUO_FIGHTERS[1], ...(ROSTER14 ? DOG_FIGHTERS : []), ...(ROSTER14 ? LINE_FIGHTERS : []), ...(ROSTER14 ? DANCE_FIGHTERS : []), ...(ROSTER14 ? FIST_FIGHTERS : []), ...(ROSTER14 ? MAGIC_FIGHTERS : []));

// Street goons for STORY. Art: art/goon*.png, frame set 'goon'.
const GOONS = [
  Object.assign({}, FIGHTERS[1], { id:'goonpunk', goon:1, chain:['a1','a2','gEnd'], grapple:0, dashAtk:'dKick', dash:[4.0, 10, 90], poise:0, kbTaken:1, throwPow:1, name:'PUNK', pow:0.7, spd:1.15, hp:36, hw:7, h:36, reachBonus:0, top:'#8a2a9a', accent:'#ff5ad0' }),
  Object.assign({}, FIGHTERS[0], { id:'goonparka', goon:1, chain:['a1','a2','gEnd'], dash:[3.6, 10, 120], poise:0, kbTaken:1, throwPow:1, name:'PARKA', pow:0.9, spd:0.9, hp:54, hw:8, h:37, reachBonus:1, top:'#5a6a3a', accent:'#c8c8a0' }),
  Object.assign({}, FIGHTERS[0], { id:'goonbiker', goon:1, chain:['a1','a2','gEnd'], dash:[4.4, 10, 80], poise:0, kbTaken:1, throwPow:1, name:'BIKER', pow:0.8, spd:1.3, hp:44, hw:7, h:36, reachBonus:2, top:'#2a2a2a', accent:'#ff3b3b' }),
  Object.assign({}, FIGHTERS[2], { id:'goonbruiser', goon:1, chain:['h1','hEnd'], grapple:0, dashAtk:'dKick', dash:[3.4, 10, 140], poise:0, kbTaken:1, throwPow:1, name:'BRUISER', pow:1.25, spd:0.72, hp:88, hw:10, h:39, reachBonus:3, top:'#8a8a8a', accent:'#c8323a' }),
  Object.assign({}, FIGHTERS[2], { id:'goonboss', goon:1, chain:['h1','h2','hEnd'], grapple:0, dashAtk:'dKick', dash:[3.4, 10, 120], poise:0, kbTaken:1, throwPow:1, boss:1, name:'IRON MIKE', pow:1.05, spd:0.7, hp:190, hw:12, h:42, reachBonus:5, top:'#c8a06a', accent:'#ffd447' }),
];
// STORY's five levels (Brandon 2026-12-24: each one harder, with more of them). The goons come in order: `most` are on the street
// at once, and whenever one goes down the next walks in from the side. sharp = how clever they fight (0-2), hp = their health.
// Every number is Claude's guess, tuned with tests/story-sim.js (which is also why the boss hits softer than he used to: he alone
// ended four runs in five, after four levels that hardly cost anything).
const WAVES = [
  { most:2, sharp:0, hp:1,   goons:['goonpunk','goonpunk','goonparka','goonpunk'] },
  { most:3, sharp:0, hp:1,   goons:['goonpunk','goonbiker','goonparka','goonpunk','goonbiker','goonparka'] },
  { most:4, sharp:1, hp:1,   goons:['goonbruiser','goonpunk','goonparka','goonbiker','goonpunk','goonparka','goonbiker','goonpunk'] },
  { most:4, sharp:1, hp:1.1, goons:['goonbiker','goonbruiser','goonparka','goonpunk','goonbiker','goonbruiser','goonpunk','goonparka','goonbiker','goonpunk'] },
  { most:5, sharp:1, hp:1,   goons:['goonbiker','goonpunk','goonparka','goonboss','goonpunk','goonbiker','goonparka','goonbruiser','goonpunk','goonbiker','goonparka'] },
];
const LEVEL_HEAL = 0.25; // share of the health bar given back when a level is cleared
// Friends who drop in during STORY (Brandon 2026-12-24): at random moments one to three of them walk on, fight on the player's side,
// use their special once and leave. Nothing they do hurts the player, and they can't be knocked out (down, yes), so the special
// always comes. Times in ticks (60 = 1 s):
//   first = until the first visit, next = from one visit's end to the next, both random between the two numbers
//   boss = the longest wait once the boss has walked in
//   size = how many come, drawn from this list, per level     fight = how long they brawl before the special, most
//   dmg = how hard they hit next to a player                   share = healing specials also give the player this share of it
const ALLIES = { first:[480, 1200], next:[900, 1800], boss:300, fight:[240, 540], dmg:0.8, share:1,
  size:[[1], [1, 1, 2], [1, 2, 2], [1, 2, 3], [2, 2, 3]] };

// ============================================================
//  MOVES
// ============================================================
// whose jump attack is whose (by id, so goons built from a friend's stats don't inherit it); the art is frames ja0..ja3
const AIR_MOVES = { brandon:'jTornado', drew:'jSledge', brian:'jSplash', mike:'jJavelin', ish:'jStage', trent:'jFlurry', lacey:'jButterfly',
  julio:'jButt', tiffany:'jKnee', erika:'jTwister', rachel:'jBottle', andy:'jHover', tina:'jMic', robyn:'jGuitar', juniper:'jBeast', sean:'jSpike', madi:'jSwan', bryn:'jSuper', maria:'jWhirl', evan:'jBroom' };
// su = startup frames, ac = active, rc = recovery, r0..r1 = reach in front, z0..z1 = hit height
const MOVES = {
  p1:{su:4, ac:3, rc:9, dmg:4, r0:4, r1:20, z0:16, z1:32, kb:0.9, stun:15, poses:['jab0','jab1','jab0'], next:'p2', sfx:'hit'},
  p2:{su:4, ac:3, rc:10, dmg:5, r0:4, r1:20, z0:16, z1:32, kb:1.1, stun:16, poses:['jab0','cross1','jab0'], next:'p3', sfx:'hit'},
  p3:{su:7, ac:4, rc:18, dmg:9, r0:4, r1:22, z0:12, z1:36, kb:2.4, launch:2.6, down:1, poses:['hook0','hook1','hook1'], heavy:1, sfx:'heavy', lunge:0.8},
  k1:{su:8, ac:4, rc:14, dmg:8, r0:6, r1:27, z0:6, z1:26, kb:2.0, stun:20, poses:['kick0','kick1','kick0'], sfx:'heavy', lunge:0.4},
  // ---- TRIAL combo chains (ATTACK button). ender:1 = the last hit, it sends the victim flying ----
  // agile (Brandon, Julio): quick jabs that end in a kick
  a1:{su:3, ac:3, rc:9, dmg:4, r0:4, r1:20, z0:16, z1:32, kb:0.6, stun:18, poses:['jab0','jab1','jab0'], sfx:'hit'},
  a2:{su:3, ac:3, rc:10, dmg:4, r0:4, r1:21, z0:16, z1:32, kb:0.6, stun:18, poses:['jab0','cross1','jab0'], sfx:'hit'},
  jKick:{su:4, ac:3, rc:11, dmg:5, r0:6, r1:25, z0:6, z1:28, kb:0.7, stun:20, poses:['kick0','kick1','kick0'], sfx:'hit', lunge:0.4},
  bKick:{su:6, ac:4, rc:17, dmg:10, r0:6, r1:28, z0:6, z1:30, kb:3.4, launch:2.8, down:1, heavy:1, ender:1, poses:['kick0','kick1','kick1'], sfx:'heavy', lunge:0.9},
  jSpin:{su:5, ac:5, rc:18, dmg:9, r0:-6, r1:27, z0:6, z1:30, kb:3.6, launch:3.0, down:1, heavy:1, ender:1, poses:['spin0','spin1','kick0'], sfx:'heavy', lunge:1.0},
  // brawlers (Drew, Brian): fewer, bigger, slower swings
  h1:{su:6, ac:4, rc:12, dmg:8, r0:4, r1:22, z0:14, z1:34, kb:0.8, stun:24, poses:['hook0','hook1','hook0'], sfx:'hit'},
  h2:{su:6, ac:4, rc:13, dmg:8, r0:4, r1:22, z0:14, z1:34, kb:0.8, stun:24, poses:['cross0','cross1','jab0'], sfx:'hit'},
  hEnd:{su:10, ac:5, rc:20, dmg:14, r0:4, r1:25, z0:10, z1:38, kb:3.8, launch:3.2, down:1, heavy:1, ender:1, poses:['upper0','upper1','upper1'], sfx:'heavy', lunge:0.7},
  gEnd:{su:6, ac:4, rc:16, dmg:7, r0:4, r1:22, z0:12, z1:34, kb:2.8, launch:2.6, down:1, heavy:1, ender:1, poses:['hook0','hook1','hook1'], sfx:'heavy', lunge:0.6},
  // round 2: longer chains and signature finishers
  bLow:{su:4, ac:3, rc:10, dmg:4, r0:6, r1:24, z0:0, z1:14, kb:0.6, stun:20, poses:['kick0','lowk','kick0'], sfx:'hit'},
  bMid:{su:4, ac:3, rc:11, dmg:5, r0:6, r1:26, z0:6, z1:28, kb:0.7, stun:20, poses:['kick0','kick1','kick0'], sfx:'hit', lunge:0.4},
  jKick2:{su:4, ac:3, rc:11, dmg:5, r0:6, r1:25, z0:14, z1:34, kb:0.7, stun:20, poses:['kick0','kick2','kick0'], sfx:'hit', lunge:0.4},
  dElbow:{su:5, ac:3, rc:12, dmg:7, r0:2, r1:18, z0:16, z1:34, kb:0.8, stun:24, poses:['jab0','elbow','jab0'], sfx:'hit'},
  dHay:{su:9, ac:5, rc:22, dmg:14, r0:4, r1:34, z0:10, z1:38, kb:4.6, launch:2.4, down:1, heavy:1, ender:1, bowl:1, poses:['haymw','haym','haym'], sfx:'heavy', lunge:0.8},
  rHead:{su:6, ac:3, rc:12, dmg:8, r0:2, r1:18, z0:20, z1:38, kb:0.6, stun:26, poses:['hook0','headbutt','jab0'], sfx:'heavy'},
  rHug:{su:7, ac:6, rc:16, dmg:0, r0:0, r1:20, z0:4, z1:34, ender:1, grab:1, suplex:1, poses:['hugw','hug','hug'], sfx:'hit'},
  dLunge:{su:2, ac:7, rc:16, dmg:8, r0:2, r1:34, z0:12, z1:34, kb:2.8, launch:2.2, down:1, heavy:1, poses:['dlunge','dlunge','jab0'], sfx:'heavy', keepDash:1},
  // Mike: long straights, a wide sweep that also catches the lanes beside him (depth), a whirl that hits both sides
  mJab:{su:4, ac:3, rc:10, dmg:4, r0:4, r1:27, z0:16, z1:34, kb:0.6, stun:18, poses:['jab0','jab1','jab0'], sfx:'hit'},
  mLong:{su:5, ac:3, rc:12, dmg:6, r0:4, r1:37, z0:16, z1:34, kb:0.8, stun:22, poses:['longw','long','jab0'], sfx:'hit', lunge:0.3},
  mSweep:{su:6, ac:5, rc:14, dmg:6, r0:-8, r1:31, z0:6, z1:32, depth:17, kb:1.0, stun:22, poses:['sweepw','sweep','sweep'], sfx:'hit'},
  mWhirl:{su:8, ac:6, rc:20, dmg:12, r0:-24, r1:33, z0:6, z1:34, depth:19, kb:3.2, launch:2.8, down:1, heavy:1, ender:1, poses:['sweepw','sweep','sweep'], sfx:'heavy'},
  mDashAtk:{su:2, ac:7, rc:16, dmg:7, r0:-6, r1:30, z0:4, z1:30, depth:15, kb:2.6, launch:2.2, down:1, heavy:1, poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  // Ish: steady hook into an uppercut; dash = shoulder charge
  iHook:{su:6, ac:4, rc:12, dmg:8, r0:4, r1:23, z0:14, z1:36, kb:0.8, stun:24, poses:['hook0','hook1','jab0'], sfx:'hit'},
  iUpper:{su:9, ac:5, rc:20, dmg:13, r0:4, r1:25, z0:10, z1:40, kb:3.0, launch:3.8, down:1, heavy:1, ender:1, poses:['upper0','upper1','upper1'], sfx:'heavy', lunge:0.6},
  iCharge:{su:2, ac:7, rc:16, dmg:8, r0:2, r1:24, z0:10, z1:36, kb:3.0, launch:2.0, down:1, heavy:1, poses:['dlunge','dlunge','jab0'], sfx:'heavy', keepDash:1},
  // Ish with the guitar: side swings into an overhead smash (reach and damage get GUITAR's bonus on top)
  gSwing:{su:6, ac:4, rc:12, dmg:8, r0:2, r1:30, z0:10, z1:40, kb:1.0, stun:26, poses:['gwind','gswing','gback'], sfx:'heavy'},
  gSwing2:{su:6, ac:4, rc:12, dmg:8, r0:2, r1:30, z0:10, z1:40, kb:1.0, stun:26, poses:['gwind','gswing','gback'], sfx:'heavy'},
  gSmash:{su:10, ac:5, rc:20, dmg:14, r0:2, r1:34, z0:-2, z1:44, depth:14, kb:3.6, launch:3.2, down:1, heavy:1, ender:1, poses:['graise','gsmash','gsmash'], sfx:'heavy', lunge:0.5},
  // the wives' finishers (sigw = wind-up, sig = the hit). fx = a small effect drawn by render.js while it lands.
  wWhip:{su:6, ac:6, rc:18, dmg:10, r0:-24, r1:27, z0:10, z1:40, depth:15, kb:3.2, launch:2.8, down:1, heavy:1, ender:1, poses:['sigw','sig','sig'], sfx:'heavy', lunge:0.4},
  wBack:{su:5, ac:4, rc:16, dmg:9, r0:2, r1:26, z0:12, z1:38, kb:3.4, launch:2.8, down:1, heavy:1, ender:1, poses:['sigw','sig','sig'], sfx:'heavy', lunge:1.0},
  wBottle:{su:8, ac:5, rc:20, dmg:13, r0:4, r1:33, z0:8, z1:42, kb:3.6, launch:2.8, down:1, heavy:1, ender:1, fx:'wine', poses:['sigw','sig','sig'], sfx:'heavy', lunge:0.5},
  wGlow:{su:10, ac:5, rc:20, dmg:15, r0:4, r1:30, z0:8, z1:40, kb:5.0, launch:3.0, down:1, heavy:1, ender:1, fx:'glow', poses:['sigw','sig','sig'], sfx:'heavy', lunge:0.6},
  wNote:{su:10, ac:8, rc:20, dmg:10, r0:-6, r1:46, z0:0, z1:46, depth:22, kb:3.4, launch:2.4, down:1, heavy:1, ender:1, fx:'note', poses:['sigw','sig','sig'], sfx:'heavy'},
  wGuitar:{su:9, ac:5, rc:22, dmg:14, r0:2, r1:32, z0:6, z1:42, kb:4.4, launch:2.4, down:1, heavy:1, ender:1, bowl:1, poses:['sigw','sig','sig'], sfx:'heavy', lunge:0.6},
  // their other signature hits: the one before the finisher (kwind2/round frames) and the dash attack (dashatk)
  tHigh:{su:6, ac:4, rc:17, dmg:11, r0:4, r1:28, z0:10, z1:44, kb:3.4, launch:3.2, down:1, heavy:1, ender:1, poses:['kick0','kick1','kick1'], sfx:'heavy', lunge:0.8},
  eAxe:{su:5, ac:3, rc:11, dmg:5, r0:4, r1:25, z0:0, z1:38, kb:0.6, stun:21, poses:['kick0','kick1','kick0'], sfx:'hit', lunge:0.5},
  eSlide:{su:2, ac:9, rc:14, dmg:7, r0:2, r1:29, z0:0, z1:16, kb:2.0, launch:2.8, down:1, heavy:1, poses:['dkick','dkick','kick0'], sfx:'heavy', keepDash:1},
  rSplash:{su:6, ac:4, rc:12, dmg:5, r0:4, r1:33, z0:8, z1:40, depth:14, kb:0.6, stun:26, fx:'splash', poses:['kick0','kick1','kick0'], sfx:'hit'},
  rRam:{su:2, ac:7, rc:16, dmg:8, r0:2, r1:31, z0:10, z1:34, kb:2.8, launch:2.2, down:1, heavy:1, poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  aUpper:{su:7, ac:4, rc:13, dmg:8, r0:2, r1:22, z0:10, z1:46, kb:0.6, stun:26, fx:'rise', poses:['kick0','kick1','kick0'], sfx:'heavy'},
  aPalms:{su:2, ac:7, rc:16, dmg:8, r0:2, r1:26, z0:10, z1:36, kb:3.4, launch:2.0, down:1, heavy:1, fx:'glow', poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  tWhip:{su:6, ac:4, rc:12, dmg:5, r0:4, r1:33, z0:8, z1:38, kb:0.6, stun:24, poses:['kick0','kick1','kick0'], sfx:'hit'},
  tTwirl:{su:2, ac:8, rc:15, dmg:7, r0:-22, r1:24, z0:8, z1:38, depth:14, kb:2.6, launch:2.2, down:1, heavy:1, poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  yChop:{su:8, ac:4, rc:13, dmg:8, r0:2, r1:28, z0:0, z1:46, kb:0.6, stun:26, poses:['kick0','kick1','kick0'], sfx:'heavy'},
  yKnees:{su:2, ac:9, rc:16, dmg:7, r0:0, r1:25, z0:0, z1:22, depth:13, kb:2.2, launch:2.6, down:1, heavy:1, poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  // the couples' specials (sim.js duoTick). sure:1 = gets past dash shields and Julio's poise
  kiss:{breaks:1, dmg:7, kb:2.6, launch:3.0, down:1, heavy:1, sfx:'heavy', sure:1},
  ride:{free:1, dmg:16, kb:4.4, launch:3.0, down:1, heavy:1, sfx:'heavy', sure:1},
  bounce:{dmg:12, kb:4.6, launch:3.0, down:1, heavy:1, sfx:'heavy', sure:1}, // what you get for punching lumberjack Julio
  ball:{dmg:18, kb:3.6, launch:3.4, down:1, heavy:1, sfx:'heavy', sure:1},
  piano:{breaks:1, dmg:24, kb:2.4, launch:3.6, down:1, heavy:1, sfx:'ko', sure:1, daze:170}, // one target; daze = ticks he stays stunned once he's back up
  wave:{free:1, dmg:7, kb:2.2, stun:26, heavy:1, sfx:'heavy', sure:1}, // Ish's shockwaves (free = no meter back, or nine hits would nearly refill it); the last one also knocks down
  // Trent: a spurt fighter (Brandon's word). Four quick punches with almost no recovery, then he shoots forward behind a straight
  // right (burst = the after-images) and hops back out onto his toes (recoil). slam = the extra weight in applyHit.
  // Tried and dropped after Brandon played them: a jumping uppercut (goofy), a wound-up overhand right (lumbering).
  t1:{su:2, ac:3, rc:7, dmg:4, r0:4, r1:21, z0:16, z1:34, kb:0.6, stun:18, poses:['guard','jabq','guard'], sfx:'hit', lunge:0.4},
  t2:{su:2, ac:3, rc:7, dmg:4, r0:4, r1:22, z0:16, z1:34, kb:0.6, stun:18, poses:['guard','crossq','guard'], sfx:'hit', lunge:0.5},
  tBody:{su:3, ac:3, rc:8, dmg:4, r0:4, r1:20, z0:6, z1:26, kb:0.4, stun:20, poses:['bodyw','body','bodyw'], sfx:'hit', lunge:0.6},
  tHook:{su:3, ac:3, rc:8, dmg:5, r0:4, r1:22, z0:14, z1:36, kb:0.6, stun:22, poses:['hook0','hook1','guard'], sfx:'hit', lunge:0.5},
  tBurst:{su:3, ac:5, rc:13, dmg:11, r0:0, r1:27, z0:6, z1:42, kb:6, launch:2, down:1, heavy:1, ender:1, slam:1, burst:1, recoil:1.6, fx:'streak', poses:['burstw','burst','burst2','burst3'], sfx:'heavy', lunge:4.4},
  tDash:{su:2, ac:7, rc:14, dmg:7, r0:2, r1:28, z0:10, z1:34, kb:2.6, launch:2.4, down:1, heavy:1, poses:['dlungew','dlunge','dlunge','jabw'], sfx:'heavy', keepDash:1},
  // Lacey: sweep, side kick, high kick, front-flip heel drop, then a backflip kick that carries her away (flipBack) and hides her
  lSweep:{su:3, ac:3, rc:9, dmg:4, r0:2, r1:25, z0:0, z1:14, kb:0.4, stun:20, poses:['lowkw','lowk','lowkw'], sfx:'hit'},
  lSide:{su:3, ac:3, rc:10, dmg:4, r0:4, r1:26, z0:6, z1:28, kb:0.5, stun:20, poses:['roundw','kick1','kick0'], sfx:'hit', lunge:0.4},
  lHigh:{su:4, ac:3, rc:10, dmg:4, r0:4, r1:25, z0:14, z1:38, kb:0.5, stun:22, poses:['kick0','kick2','kick0'], sfx:'hit', lunge:0.4},
  lAxe:{su:7, ac:4, rc:11, dmg:6, r0:2, r1:26, z0:4, z1:40, kb:0.5, stun:26, poses:['tuck','axe','axe'], wind2:'axew', wind2At:5, sfx:'heavy', lunge:1.2, hop:1},
  lFlash:{su:4, ac:5, rc:18, dmg:9, r0:0, r1:25, z0:6, z1:46, kb:3.0, launch:3.4, down:1, heavy:1, ender:1, poses:['flashw','flash','tuck','land'], sfx:'heavy', lunge:0.4, flipBack:2.4, hop:1},
  lDive:{su:2, ac:8, rc:14, dmg:7, r0:2, r1:27, z0:4, z1:32, kb:2.6, launch:2.2, down:1, heavy:1, poses:['dkick','dkick','land'], sfx:'heavy', keepDash:1},
  // Juniper: two snaps, up on her hind legs with both paws, then she latches on and shakes (multi = one tick of damage every
  // so many frames; last = what the final one does instead)
  dogSnap:{su:3, ac:3, rc:8, dmg:4, r0:2, r1:22, z0:0, z1:22, kb:0.5, stun:18, poses:['jab0','jab1','jab0'], sfx:'hit', lunge:0.6},
  dogSnap2:{su:3, ac:3, rc:8, dmg:4, r0:2, r1:23, z0:0, z1:26, kb:0.5, stun:18, poses:['jab0','cross1','jab0'], sfx:'hit', lunge:0.6},
  dogPaws:{su:5, ac:4, rc:10, dmg:6, r0:2, r1:23, z0:0, z1:34, kb:0.5, stun:24, poses:['kick0','kick1','kick0'], sfx:'heavy', lunge:0.8},
  dogShake:{su:4, ac:21, rc:16, dmg:3, r0:0, r1:25, z0:0, z1:28, kb:0.1, stun:16, multi:7, last:{ dmg:7, down:1, launch:2.8, kb:3.6, heavy:1 }, ender:1, sfx:'hit', lunge:0.3,
    poseFn:(f, ph) => [ph === 0 ? 'sigw' : ph === 1 ? 'shake' + Math.floor(f.t / 4) % 2 : 'sig', 1]},
  dogPounce:{su:2, ac:9, rc:13, dmg:8, r0:0, r1:25, z0:0, z1:30, kb:2.6, launch:2.4, down:1, heavy:1, poses:['dkick','dkick','land'], sfx:'heavy', keepDash:1},
  // Madi: a low pointed sweep, a side extension, a high battement, a pirouette that catches both sides, then the whipping turn
  // that sends them off. Short follow-throughs, so each kick runs into the next.
  mdTendu:{su:3, ac:3, rc:8, dmg:4, r0:2, r1:25, z0:0, z1:16, kb:0.4, stun:20, poses:['lowkw','lowk','roundw'], sfx:'hit', lunge:0.5},
  mdSide:{su:3, ac:3, rc:9, dmg:4, r0:4, r1:28, z0:6, z1:30, kb:0.5, stun:20, poses:['roundw','kick1','kick0'], sfx:'hit', lunge:0.7},
  mdHigh:{su:4, ac:3, rc:9, dmg:5, r0:2, r1:25, z0:12, z1:46, kb:0.5, stun:22, poses:['kick0','kick2','turn0'], sfx:'hit', lunge:0.6},
  mdTurn:{su:4, ac:10, rc:9, dmg:3, r0:-24, r1:27, z0:6, z1:34, depth:14, kb:0.4, stun:22, multi:5, fx:'ribbon', sfx:'hit', lunge:0.9,
    poseFn:(f, ph) => ['turn' + (ph ? Math.floor(f.t / 3) % 3 : 0), 1]},
  mdWhip:{su:5, ac:5, rc:17, dmg:9, r0:-10, r1:29, z0:6, z1:40, depth:13, kb:3.6, launch:3.0, down:1, heavy:1, ender:1, fx:'ribbon', poses:['sigw','sig','sig','curtsy'], sfx:'heavy', lunge:0.9},
  mdLeap:{su:2, ac:9, rc:13, dmg:7, r0:-4, r1:29, z0:4, z1:36, kb:2.6, launch:2.4, down:1, heavy:1, poses:['dkick','dkick','land'], sfx:'heavy', keepDash:1},
  // the kick out of her cyclone: they fly right across the screen (free = no meter back)
  cyclone:{free:1, dmg:14, kb:7, launch:3.4, down:1, heavy:1, sfx:'heavy', sure:1},
  // Sean: three huge hooks, each from the other side, the last one off his heels. Slow to start, wide, and they shove
  sHook:{su:8, ac:5, rc:13, dmg:10, r0:0, r1:27, z0:10, z1:40, depth:12, kb:1.2, stun:28, heavy:1, poses:['hook0','hook1','hook1'], sfx:'heavy', lunge:0.7},
  sHook2:{su:8, ac:5, rc:14, dmg:11, r0:0, r1:27, z0:10, z1:40, depth:12, kb:1.2, stun:30, heavy:1, poses:['cross0','cross1','cross1'], sfx:'heavy', lunge:0.8},
  sHook3:{su:11, ac:6, rc:22, dmg:16, r0:0, r1:31, z0:6, z1:46, depth:13, kb:5.2, launch:3.2, down:1, heavy:1, ender:1, slam:1, poses:['upper0','upper1','upper1'], sfx:'heavy', lunge:1.1},
  sRam:{su:2, ac:8, rc:17, dmg:9, r0:0, r1:25, z0:6, z1:38, kb:3.4, launch:2.0, down:1, heavy:1, poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  // his special: the hit itself (pinTick in sim.js then sends the victim off the wall and the ceiling; daze = ticks he stays stunned on his feet)
  tackle:{breaks:1, free:1, dmg:30, kb:4, launch:3, down:1, heavy:1, sfx:'tackle', sure:1, slam:1, daze:110},
  // Bryn: jab, cross, jab, a dig to the ribs, a short hook, then both fists going like a drumroll (multi) into a two-fisted shove
  // (gain = meter per hit landed, 8 for everyone else: so many small hits would refill her special in one combo)
  brJab:{su:2, ac:2, rc:6, dmg:3, r0:4, r1:21, z0:14, z1:34, kb:0.3, gain:5, stun:17, poses:['jab0','jab1','jab0'], sfx:'hit', lunge:0.5},
  brCross:{su:2, ac:2, rc:6, dmg:3, r0:4, r1:21, z0:14, z1:34, kb:0.3, gain:5, stun:17, poses:['jab1','cross1','jab0'], sfx:'hit', lunge:0.5},
  brBody:{su:2, ac:3, rc:7, dmg:3, r0:2, r1:20, z0:4, z1:26, kb:0.3, gain:5, stun:18, poses:['jab0','body','body'], sfx:'hit', lunge:0.6},
  brHook:{su:3, ac:3, rc:7, dmg:4, r0:2, r1:21, z0:12, z1:36, kb:0.4, gain:6, stun:20, poses:['jab0','hook1','jab0'], sfx:'hit', lunge:0.6},
  brFlurry:{su:3, ac:28, rc:16, dmg:2, r0:0, r1:24, z0:4, z1:38, kb:0.35, gain:3, stun:14, multi:4, last:{ dmg:7, down:1, launch:2.8, kb:3.8, heavy:1 }, ender:1, fx:'fists', sfx:'hit', lunge:0.45,
    poseFn:(f, ph) => [ph === 0 ? 'flur0' : ph === 2 || f.t > f.mv.su + f.mv.ac - f.mv.multi ? 'flurend' : 'flur' + Math.floor(f.t / 2) % 3, 1]},
  brRocket:{su:2, ac:8, rc:14, dmg:8, r0:0, r1:27, z0:6, z1:34, kb:2.8, launch:2.2, down:1, heavy:1, poses:['dkick','dkick','land'], sfx:'heavy', keepDash:1},
  // Maria: low sweep, side kick, a twirl that catches both sides, a high crescent kick, then a backflip kick that carries her clear (flipBack)
  maSweep:{su:3, ac:3, rc:8, dmg:4, r0:2, r1:25, z0:0, z1:16, kb:0.4, stun:20, fx:'arc', poses:['kick0','lowk','kick0'], sfx:'hit', lunge:0.4},
  maSide:{su:3, ac:3, rc:9, dmg:4, r0:4, r1:26, z0:6, z1:30, kb:0.5, stun:20, fx:'arc', poses:['kick0','kick1','kick0'], sfx:'hit', lunge:0.5},
  maTwirl:{su:4, ac:10, rc:9, dmg:3, r0:-22, r1:25, z0:6, z1:34, depth:13, kb:0.4, stun:22, multi:5, fx:'rainbow', sfx:'hit', lunge:0.8,
    poseFn:(f, ph) => [ph ? 'turn' + Math.floor(f.t / 4) % 3 : 'turn0', Math.floor(f.t / 8) % 2 ? -1 : 1]},
  maHigh:{su:4, ac:3, rc:10, dmg:5, r0:2, r1:25, z0:12, z1:44, kb:0.5, stun:24, fx:'arc', poses:['kick0','kick2','turn0'], sfx:'hit', lunge:0.5},
  maFlip:{su:4, ac:5, rc:18, dmg:9, r0:0, r1:26, z0:4, z1:46, kb:3.0, launch:3.4, down:1, heavy:1, ender:1, fx:'rainbow', poses:['kick0','flash','tuck','land'], sfx:'heavy', lunge:0.5, flipBack:2.0, hop:1},
  maLeap:{su:2, ac:9, rc:13, dmg:7, r0:-4, r1:28, z0:4, z1:34, kb:2.6, launch:2.4, down:1, heavy:1, fx:'rainbow', poses:['dkick','dkick','land'], sfx:'heavy', keepDash:1},
  // Evan: jab, cross, a dig to the ribs, an uppercut, each with its own color, then the wand goes off in their face
  evJab:{su:3, ac:3, rc:7, dmg:4, r0:4, r1:22, z0:14, z1:34, kb:0.4, stun:18, fx:'zap', hue:4, poses:['jab0','jab1','jab0'], sfx:'hit', lunge:0.4},
  evCross:{su:3, ac:3, rc:8, dmg:4, r0:4, r1:22, z0:14, z1:34, kb:0.4, stun:19, fx:'zap', hue:0, poses:['jab0','cross1','jab0'], sfx:'hit', lunge:0.5},
  evBody:{su:3, ac:3, rc:8, dmg:4, r0:2, r1:22, z0:4, z1:26, kb:0.4, stun:20, fx:'zap', hue:3, poses:['jab0','body','body'], sfx:'hit', lunge:0.6},
  evUpper:{su:4, ac:4, rc:9, dmg:4, r0:0, r1:21, z0:8, z1:44, kb:0.5, stun:26, fx:'zap', hue:1, poses:['jab0','upper1','upper1'], sfx:'hit', lunge:0.6},
  evWand:{su:7, ac:6, rc:18, dmg:9, r0:2, r1:30, z0:4, z1:42, kb:3.6, launch:2.8, down:1, heavy:1, ender:1, fx:'wand', poses:['wandw','wand','wand','wandr'], sfx:'heavy', lunge:0.5},
  evLunge:{su:2, ac:8, rc:15, dmg:7, r0:2, r1:25, z0:6, z1:32, kb:2.6, launch:2.2, down:1, heavy:1, fx:'zap', hue:5, poses:['dkick','dkick','jab0'], sfx:'heavy', keepDash:1},
  // Evan's wand blast (Maria's special): the beam holds one foe and stings him (wizhit, aura = no freeze), then blows him away (wizend)
  wizhit:{breaks:1, free:1, aura:1, dmg:3, kb:0.2, stun:30, sfx:'hit', sure:1},
  wizend:{breaks:1, free:1, dmg:20, kb:4.8, launch:3.6, down:1, heavy:1, sfx:'ko', sure:1, slam:1, daze:80},
  // Maria's dagger fan (Evan's special): two throws, the second one knocks down. It covers every lane, so each hit is on the light
  // side (9 and 11 until Brandon asked for less, 2026-12-24)
  dagger:{free:1, dmg:7, kb:1.0, stun:44, heavy:1, sfx:'hit'},
  daggerend:{free:1, dmg:9, kb:3.2, launch:2.6, down:1, heavy:1, sfx:'heavy'},
  // her ricochet: every hit but the last one on somebody keeps him standing for the next (free = no meter back)
  rico:{free:1, dmg:8, kb:0.6, stun:56, heavy:1, sfx:'heavy', sure:1},
  ricoend:{free:1, dmg:10, kb:4.2, launch:3.2, down:1, heavy:1, sfx:'heavy', sure:1, slam:1},
  // Lacey's cards (five of them) and Trent's optic blast (stun = how long they stay dazed once they get back up)
  card:{free:1, dmg:7, kb:0.8, stun:22, sfx:'hit'},
  cardlow:{free:1, dmg:7, kb:0.8, launch:1.6, down:1, sfx:'hit'},
  blast:{breaks:1, dmg:11, kb:4.2, launch:2.8, down:1, heavy:1, sfx:'heavy', daze:110},
  // the husband's stand-in assist: one big punch (see WIVES, kind 'tag')
  tag:{dmg:18, kb:4.0, launch:3.2, down:1, heavy:1, sfx:'heavy'},
  // Tina's song: each swirling note that touches a foe (aura:1 = no hit freeze, no meter, so 5 s of it doesn't stutter the fight)
  note:{dmg:4, kb:1.5, stun:14, sfx:'hit', aura:1},
  // throws from a bear hug go over his head, behind him
  suplex:{dmg:15, kb:2.6, launch:3.8, down:1, heavy:1, sfx:'heavy'},
  // dash attacks: ATTACK during a dash
  dKick:{su:2, ac:7, rc:14, dmg:7, r0:2, r1:26, z0:6, z1:30, kb:2.6, launch:2.4, down:1, heavy:1, poses:['dkick','dkick','kick0'], sfx:'heavy', keepDash:1},
  dGrab:{su:2, ac:7, rc:16, dmg:0, r0:0, r1:22, z0:4, z1:34, poses:['dgrab','dgrab','jab0'], sfx:'hit', keepDash:1, grab:1},
  ja:{dmg:7, r0:2, r1:20, z0:-4, z1:22, kb:1.5, stun:18, sfx:'hit'}, // jump attack for anyone without his own below
  // ---- jumping attacks (Brandon picked each from two drawn options, 2026-12-22). ATTACK in the air. ----
  // su/ac count from the button press; the hit stays out until ac runs out or he lands. poses = wind-up, hit(s), landing.
  // dive:[forward, up] = the push he gets as the hit starts. float = slowest he falls while hitting. multi = ticks between hits,
  // last = what the final hit adds. land = ticks he needs to recover on the ground. crash = shakes the street if he lands mid-hit. sparks = colour flying off the hands.
  jTornado:{su:4, ac:12, dmg:8, r0:-14, r1:25, z0:-4, z1:32, depth:13, kb:2.4, launch:2.2, down:1, heavy:1, land:9, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jSledge:{su:8, ac:22, dmg:12, r0:0, r1:22, z0:-10, z1:32, kb:2.2, launch:2.6, down:1, heavy:1, land:17, dive:[1.0, -1.6], crash:1, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jSplash:{su:7, ac:46, dmg:13, r0:-12, r1:17, z0:-8, z1:18, depth:15, kb:1.6, launch:2.0, down:1, heavy:1, land:26, dive:[1.7, 0.4], crash:1, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jJavelin:{su:5, ac:30, dmg:8, r0:0, r1:27, z0:-4, z1:20, kb:2.8, launch:2.2, down:1, heavy:1, land:13, dive:[4.4, -2.2], poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jStage:{su:6, ac:40, dmg:9, r0:-10, r1:22, z0:0, z1:26, kb:3.0, launch:2.4, down:1, heavy:1, land:15, dive:[3.6, 1.0], poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jFlurry:{su:2, ac:15, dmg:3, r0:2, r1:23, z0:-10, z1:30, kb:0.5, stun:20, multi:5, last:{ dmg:4, kb:2.4, launch:2.0, down:1, heavy:1 }, float:-0.5, land:4, poses:['ja1','ja1','ja2','ja3','land'], sfx:'hit'},
  jButterfly:{su:4, ac:14, dmg:4, r0:-12, r1:26, z0:-6, z1:26, depth:13, kb:0.5, stun:20, multi:7, last:{ kb:2.6, launch:2.2, down:1, heavy:1 }, float:-0.8, land:7, poses:['ja1','ja2','ja2','ja3'], sfx:'hit'},
  jButt:{su:9, ac:40, dmg:11, r0:-13, r1:17, z0:-10, z1:16, depth:14, kb:1.8, launch:2.6, down:1, heavy:1, land:20, dive:[0.6, -3.0], crash:1, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jKnee:{su:4, ac:14, dmg:9, r0:-2, r1:21, z0:-6, z1:28, kb:2.4, launch:2.8, down:1, heavy:1, land:8, dive:[3.0, 0.9], poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jTwister:{su:5, ac:12, dmg:8, r0:-14, r1:25, z0:-6, z1:28, depth:13, kb:3.0, launch:1.8, down:1, heavy:1, land:7, float:-0.7, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jBottle:{su:7, ac:14, dmg:10, r0:0, r1:25, z0:-12, z1:28, kb:3.0, launch:2.0, down:1, heavy:1, land:11, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jHover:{su:7, ac:24, dmg:2.5, r0:6, r1:34, z0:-24, z1:16, kb:0.4, stun:20, multi:6, last:{ dmg:3.5, kb:2.8, launch:1.8, down:1, heavy:1 }, float:-0.25, sparks:'#9aff6a', land:8, poses:['ja1','ja2','ja3'], sfx:'hit'},
  jMic:{su:7, ac:14, dmg:9, r0:0, r1:23, z0:-14, z1:28, kb:2.2, launch:2.2, down:1, heavy:1, land:14, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jGuitar:{su:9, ac:22, dmg:12, r0:0, r1:27, z0:-12, z1:32, kb:2.4, launch:2.4, down:1, heavy:1, land:18, dive:[1.0, -1.4], crash:1, poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jBeast:{su:8, ac:30, dmg:9, r0:0, r1:24, z0:-8, z1:20, kb:2.2, launch:2.0, down:1, heavy:1, land:13, dive:[3.6, -2.2], poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jSwan:{su:4, ac:15, dmg:4, r0:-16, r1:26, z0:-6, z1:28, depth:13, kb:0.5, stun:20, multi:7, last:{ kb:2.8, launch:2.2, down:1, heavy:1 }, float:-0.6, land:6, poses:['ja1','ja2','ja2','ja3'], sfx:'hit'},
  jSpike:{su:8, ac:18, dmg:11, r0:0, r1:25, z0:-14, z1:30, kb:2.0, launch:3.0, down:1, heavy:1, land:16, dive:[1.0, -1.4], crash:1, poses:['ja1','ja2','ja3'], sfx:'heavy'}, // Sean spikes a football down on them
  jSuper:{su:5, ac:26, dmg:9, r0:0, r1:27, z0:-6, z1:28, kb:2.6, launch:2.2, down:1, heavy:1, land:12, dive:[3.8, -0.9], poses:['ja1','ja2','ja3'], sfx:'heavy'},
  jWhirl:{su:4, ac:26, dmg:8, r0:-6, r1:25, z0:-8, z1:26, kb:2.4, launch:2.2, down:1, heavy:1, land:11, dive:[3.0, -1.2], sparks:'magic', poses:['ja1','ja2','ja3'], sfx:'heavy'}, // Maria's whirling dive kick
  jBroom:{su:6, ac:32, dmg:8, r0:-4, r1:27, z0:-6, z1:24, kb:2.8, launch:2.2, down:1, heavy:1, land:15, dive:[4.2, -1.0], sparks:'magic', poses:['ja1','ja2','ja3'], sfx:'heavy'}, // Evan swoops in on a broomstick
  // breaks:1 = stuns lumberjack Julio into dropping Erica (Brandon: a pizza, or a special that stuns)
  pizza:{breaks:1, dmg:12, kb:1.6, stun:48, heavy:1, sfx:'heavy'}, // every stage's throwable hits like this (THROWABLES below)
  // throw: Punch next to a foe who is reeling (hurt or dazed) picks him up and hurls him; he bowls over anyone he lands on
  throw:{dmg:9, kb:2.4, launch:3.4, down:1, heavy:1, sfx:'heavy'},
  bowl:{dmg:5, kb:1.8, launch:2.4, down:1, heavy:1, sfx:'heavy'},
  // specials
  rook:{su:6, ac:16, rc:16, dmg:16, r0:0, r1:20, z0:8, z1:48, kb:1.6, launch:3.6, down:1, heavy:1, sfx:'heavy',
    poses:['upper0','upper1','upper1'], onActive:f => { f.vz = 3.3; f.vx = f.facing * 1.4; }, armor:1},
  vex:{su:5, ac:40, rc:12, dmg:5, r0:-14, r1:20, z0:4, z1:30, kb:0.8, stun:14, multi:10, lunge:2.3, finalDown:1, sfx:'hit', armor:1,
    poseFn:(f, ph) => ph === 1 ? ['spin' + (Math.floor(f.t / 5) % 2), (Math.floor(f.t / 10) % 2) ? -1 : 1] : ['kick0', 1]},
  brick:{su:24, ac:6, rc:22, dmg:15, r0:-44, r1:44, z0:-2, z1:22, kb:2.6, launch:3.0, down:1, heavy:1, depth:24, sfx:'heavy', armor:1,
    poses:['slam0','slam1','slam1'], onStart:f => { f.vz = 2.6; }, onActive:f => { f.z = 0; f.vz = 0; quake(f); }},
  juno:{su:10, ac:2, rc:16, dmg:0, r0:0, r1:0, z0:0, z1:0, poses:['throw0','throw1','throw1'], onActive:f => spawnDisc(f), armor:1},
  pill:{breaks:1, dmg:4, kb:0.4, stun:20, sfx:'hit'},
  wine:{dmg:11, kb:1.8, launch:2.2, down:1, heavy:1, sfx:'heavy'},
  disc:{dmg:12, kb:2.0, launch:2.4, down:1, sfx:'heavy', heavy:1},
};

// ============================================================
//  STAGES
// ============================================================
// What lands on a stage to be thrown (item: in STAGES). They all play like the pizza; the looks differ:
// txt = the shout on a hit, wait = its frame on the ground, fly = frames in the air, held = over the head, off = how it
// comes off the victim afterwards. Fighters show <kind>1 on impact and <kind>2 after (tools/add_throw.py; the
// baseball and the football borrow the red nose the volleyball leaves). stars = they circle the head till the stun ends. hand = held in one hand.
const THROWABLES = {
  pizza:{ txt:'DEEP DISH!', bits:['#c8281e', '#ffe08a', '#d89a4a'] },
  vball:{ txt:'SPIKED!',    bits:['#ffffff', '#ffd447', '#4a8aff'], wait:'vball',   held:'vball', fly:['vball', 'vballb'], spin:1, sfx:'boing', off:'vball' },
  cone: { txt:'CONED!',     bits:['#ff7a2a', '#ffffff', '#ff9a4a'], wait:'cone',    held:'cone',  fly:['conelie'], off:'conelie', worn:1 },
  chair:{ txt:'DIBS!',      bits:['#d8dce4', '#ff5a5a', '#ffffff'], wait:'chair',   held:'chairfold', fly:['chairfold', 'chairup'], sfx:'clang', off:'chairfold', worn:1 },
  bball:{ txt:'BEANED!',    bits:['#ffffff', '#d8262c', '#efe9dc'], wait:'bball',   held:'bball', fly:['bball', 'bballb'], spin:1, sfx:'bonk', off:'bball', stars:1, hand:1 },
  fball:{ txt:'FUMBLE!',    bits:['#a85a2c', '#ffffff', '#6e3418'], wait:'fball',   held:'fball', fly:['fball', 'fballb'], spin:1, sfx:'thud', off:'fball', stars:1, hand:1 },
};
const STAGES = [
  { name:"LOU MALNATI'S LOT", tint:'#ff4f4f', item:'pizza', img:'art/stage_lous.png', music:{base:45, tempo:128, prog:[0,-4,-2,-5], minor:[1,0,0,1]} },
  { name:'ROOFTOP', tint:'#ff9a3c', img:'art/stage_rooftop.png', music:{base:48, tempo:136, prog:[0,-2,-4,-5], minor:[1,0,0,1]} },
  { name:'LAKEFRONT DOCKS', tint:'#4fd6ff', item:'vball', img:'art/stage_lakefront.png', snow:1, music:{base:43, tempo:122, prog:[0,3,-2,-4], minor:[1,0,0,0]} },
  { name:'SOLDIER FIELD', tint:'#ff7a2a', item:'fball', img:'art/stage_soldier.png', music:{base:40, tempo:150, prog:[0,1,0,-2], minor:[1,0,1,0]} },
  { name:'THE L - LOOP STATION', tint:'#7fd06a', img:'art/stage_lplatform.png', music:{base:47, tempo:140, prog:[0,-5,-3,-2], minor:[1,1,0,0]} },
  { name:'LOWER WACKER', tint:'#9ae06a', item:'cone', img:'art/stage_wacker.png', music:{base:41, tempo:132, prog:[0,-1,-5,-3], minor:[1,1,0,1]} },
  { name:'RIVERWALK', tint:'#ffb04f', img:'art/stage_riverwalk.png', music:{base:46, tempo:126, prog:[0,-3,-5,-2], minor:[1,0,1,0]} },
  { name:'BALLPARK STREET', tint:'#ff6a4f', img:'art/stage_ballpark.png', music:{base:50, tempo:138, prog:[0,-2,-5,-7], minor:[0,0,1,0]} },
  { name:'CHINATOWN', tint:'#ff3b5a', img:'art/stage_chinatown.png', music:{base:44, tempo:134, prog:[0,2,-3,-1], minor:[1,0,1,1]} },
  { name:'THE BEAN', tint:'#6ab8ff', img:'art/stage_bean.png', music:{base:49, tempo:130, prog:[0,-5,-3,-7], minor:[0,0,1,0]} },
  { name:'WRIGLEY FIELD', tint:'#5fbf4f', item:'bball', img:'art/stage_wrigley.png', music:{base:48, tempo:134, prog:[0,5,-2,-5], minor:[0,0,0,0]} },
  { name:'NAVY PIER', tint:'#6a8aff', img:'art/stage_navypier.png', music:{base:45, tempo:138, prog:[0,-4,3,-2], minor:[1,0,0,0]} },
  { name:'WILLIS TOWER SKYDECK', tint:'#d07aff', img:'art/stage_skydeck.png', music:{base:42, tempo:128, prog:[0,3,-4,-2], minor:[1,0,0,1]} },
  { name:'DIBS STREET', tint:'#ff9a4a', item:'chair', snow:1, img:'art/stage_dibs.png', music:{base:43, tempo:136, prog:[0,-2,-4,-7], minor:[1,0,0,1]} },
  { name:'NYE HOUSE PARTY', tint:'#ffd447', confetti:1, tv:[334,26,44,23], dog:[196,132], img:'art/stage_house.png', music:{base:47, tempo:142, prog:[0,5,-3,-5], minor:[0,0,1,0]} }, // tv = the screen over the fireplace, which counts down to midnight
];

// ---------- wife assists: a full meter + SPECIAL makes the call ----------
const WIVES = {
  brandon:{ id:'tiffany', name:'TIFFANY', kind:'heal', heal:0.12, col:'#ff8ac8' },
  julio:  { id:'erika',   name:'ERICA',   kind:'pill', col:'#5fd6c8' },
  drew:   { id:'rachel',  name:'RACHEL',  kind:'wine', col:'#b0203a' },
  brian:  { id:'andy',    name:'ANDY',    kind:'hulk', col:'#6ab04a' },
  // dur = ticks (60 = 1 s). Brandon said "5 seconds or something in that ballpark"; 300 is that, untuned.
  mike:   { id:'tina',    name:'TINA',    kind:'song', col:'#ff9ad8', dur:300, radius:46 },
  ish:    { id:'robyn',   name:'ROBYN',   kind:'guitar', col:'#ff7a3a', dur:300 },
  // Trent and Lacey call each other. id = the summon art (visor on / card in hand); alt = their fighter art until it's in.
  trent:  { id:'laceyace',   alt:'lacey', name:'LACEY', kind:'cards', col:'#ff5a6a', cards:5, most:3 },
  lacey:  { id:'trentvisor', alt:'trent', name:'TRENT', kind:'blast', col:'#ffd83a', dur:44 },
  // Juniper has nobody to call (self:1): she drops her ball. Every foe within `radius` of it forgets the fight and chases it for
  // up to `dur` ticks; a hit snaps him out of it, and hers lands `bonus` times as hard. (Seconds, reach and bonus: Claude's guesses.)
  juniper:{ id:'juniper', name:'JUNIPER', kind:'fetch', self:1, call:'GO FETCH!', ready:'DROP THE BALL!', col:'#ff7a3a', dur:200, radius:130, bonus:1.6 },
  // Madi has nobody to call either. She spins for `dur` ticks after a `wind` tick wind-up: every foe within `radius` is dragged
  // toward her (pull = speed at the rim, then next to her), and whoever comes within `near` is kicked across the screen, once each.
  // They keep control, so dashing away gets them out. She glides at `walk` and can't be hurt until the curtsy at the end.
  madi:   { id:'madi', name:'MADI', kind:'cyclone', self:1, call:'EN POINTE!', ready:'CYCLONE!', col:'#cfe8ff', wind:20, dur:150, radius:150, pull:[0.9, 2.6], near:26, walk:0.9, bow:26 },
  // Sean has nobody to call either: a three-point stance (set = ticks, untouchable), he locks onto one foe, runs him down (run = px a tick) and tackles him
  sean:   { id:'sean', name:'SEAN', kind:'tackle', self:1, ready:'TACKLE READY!', col:'#ffc62a', set:52, run:6.2 },
  // Bryn has nobody to call. After a `wind` tick crouch she flies (`speed` px a tick) from foe to foe, off the walls and the top of
  // the screen in between. each = hits per foe when there are several (most = the cap), alone = hits when only one is left.
  // Untouchable till she lands; a dash (untouchable for a moment itself) makes her miss that pass. bow = ticks she's open afterwards.
  bryn:   { id:'bryn', name:'BRYN', kind:'ricochet', self:1, call:'FACE-OFF!', ready:'RICOCHET!', col:'#ff5a4a', wind:20, speed:8, each:2, most:6, alone:3, bow:22 },
  // Evan and Maria call each other (Brandon's design). wizard = a twirl of the wand, then a huge blast on the one foe the crosshair
  // locked onto; it can't be dodged once locked. daggers = Maria plants at the edge she came in from and throws `n` purple daggers
  // out in a fan across every lane, `volleys` times; each throw hits everyone it reaches once, and a dash slips through it.
  maria:  { id:'evan',  name:'EVAN',  kind:'wizard',  col:'#7ac0ff', dur:44 },
  evan:   { id:'maria', name:'MARIA', kind:'daggers', col:'#b88aff', n:9, volleys:2, splash:24 },
  // The couples' specials, as Brandon described them on 2026-12-22 (seconds are his where he gave them; 60 ticks = 1 s):
  //   kiss = spotlight, they lock hands and kiss, a big heart blasts out: she heals a little, everyone else is floored for 1.5 s.
  //   carry = lumberjack Julio picks Erica up: safe for 4 s, and whoever punches him bounces off and gets hurt.
  //     Kept beatable one on one: a pizza or a stunning special (breaks:1 in MOVES) makes him drop her and leaves her seeing stars
  //     (dropped = ticks), and after the first bounce he walks slower (walk -> tired).
  //     (It replaced 'ball', where she threw Julio curled up: nobody uses that kind now, its rules and art/julioball.png stay.)
  //   ride = she hops on Drew's shoulders: untouchable for 5 s, whoever they bump flies; the first bump hurts most.
  //   lift = Hulk Brian holds Andy over his head for 3 s: every hit he takes heals her instead.
  //   piano = Mike walks in with a piano over his head and throws it at one target: moderate damage, a long stun.
  //     Her meter fills slower to pay for it (charge in her fighter line).
  //   encore = Ish plays a solo behind Robyn: three shockwaves cross the stage, each a little weaker (fade).
  // 'tag' was the stand-in before those two: he runs in and lands one big punch. Nobody uses it now.
  tiffany:{ id:'brandon', name:'BRANDON', kind:'kiss', art:'tifkiss', heal:0.1, floor:90, col:'#7fb0ff' },
  erika:  { id:'juliojack', alt:'julio', name:'JULIO',   kind:'carry', art:'ericarry', dur:240, walk:1.7, tired:0.9, dropped:90, col:'#e0503a' },
  rachel: { id:'drew',    name:'DREW',    kind:'ride', art:'rachelride', dur:300, taper:[1, 0.6, 0.42, 0.3, 0.25], col:'#ff6a6a' },
  andy:   { id:'brian',   name:'BRIAN',   kind:'lift', art:'andylift', dur:180, col:'#ff9a4a' },
  tina:   { id:'mikepiano', alt:'mike', name:'MIKE',    kind:'piano', col:'#ff8a6a' },
  robyn:  { id:'ishsolo', alt:'ish', name:'ISH',     kind:'encore', art:'ishsolo', fade:[1, 0.8, 0.6], col:'#8a9aff' },
};

// Brawl mode spawn points: [player, cpu1, cpu2, cpu3, ...] (past the fourth: only in bigger fights, which the one-player game doesn't have)
const SPAWNS = [[100, 150], [380, 132], [380, 168], [250, 126], [250, 170], [40, 128], [440, 168], [440, 130]];
// Fights where nobody is singled out (computer-only fights: betting mode and the balance simulator; couch mode):
// four equal corners instead. With SPAWNS the friend starting alone on the left was left alone while the other
// three, starting close together, fought each other (CPUs go after the nearest foe), and won 35-38% of fights.
// Each corner here has one near neighbour and two far ones, so no spot is better than another (24-25% each).
const EVEN_SPAWNS = [[180, 130], [300, 166], [300, 130], [180, 166]];
// Five to eight at once (couch mode's 8-player trial).
const CROWD_SPAWNS = {
  5: [[120, 130], [120, 166], [240, 148], [360, 130], [360, 166]],
  6: [[130, 130], [130, 166], [240, 130], [240, 166], [350, 130], [350, 166]],
  7: [[90, 130], [90, 166], [190, 130], [190, 166], [290, 130], [290, 166], [390, 148]],
  8: [[90, 130], [90, 166], [190, 130], [190, 166], [290, 130], [290, 166], [390, 130], [390, 166]],
};
// How fast these specials fill with eight in the fight (1 = as usual). From tests/fight-sim.js --size 8: Tiffany's heart
// floors all seven others, and won her 29% of eight-way fights where a fair share is 12.5%. With these nobody passes about 20%.
const CROWD_CHARGE = { tiffany:0.7, andy:0.82, robyn:0.75, bryn:0.65, brandon:0.7, erika:0.85 };
const evenSpawns = n => CROWD_SPAWNS[n] || EVEN_SPAWNS;
// Ish's guitar: extra reach (in the same units as reachBonus) and damage while he holds it
const GUITAR = { reach:6, pow:1.3 };
const HULK = 1.4; // Hulk Brian size multiplier
const MENU_SONG = { base:45, tempo:100, prog:[0,-4,3,-2], minor:[1,0,0,0], calm:1 };
