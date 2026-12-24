"""Cut a Gemini 4x2 green-screen (or magenta-screen) sprite sheet into game frames.

Usage: python3 tools/process_sheet.py SHEET.jpeg NAME TARGET_HEIGHT [SET] [REF_FRAME_INDEX]
SET is base|move|act; REF_FRAME_INDEX is the upright frame whose height is scaled to TARGET_HEIGHT.
Writes art/parts/NAME__SET.png/.json; tools/build_art.py merges parts into art/NAME.png + frames.js.
Writes art/NAME.png (a horizontal strip of frames) and art/NAME.json (frame boxes + foot anchors).
Grid: row 0 = stance, punch wind-up, punch, punch pull-back; row 1 = stance, knee up, kick, kick landing.
"""
import sys, json
from PIL import Image, ImageDraw
import numpy as np

SETS = {
    'base': ['stance', 'pwind', 'punch', 'pback', 'stance2', 'kwind', 'kick', 'kland'],
    'move': ['walk1', 'walk2', 'walk3', 'walk4', 'hit', 'fallb', 'lie', 'kneel'],
    'wife': ['run1', 'run2', 'run3', 'run4', 'act1', 'act2', 'cheer', 'idle'],
    'act':  ['air', 'flykick', 'victory', 'phone', 'grab', 'carry', 'throw', 'splat'],
    'item': ['box', 'boxopen', 'pieside', 'pietop', 'slice', 'splat1', 'splat2', 'crumbs'],
    'goon': ['stance', 'walk1', 'pwind', 'punch', 'hit', 'fallb', 'lie', 'kick'],
    'goon2': ['walk2', 'walk3', 'walk4', 'air', 'flykick', 'kneel', 'carry', 'throw'],
    'combo': ['jab', 'cross', 'hookw', 'hook', 'upperw', 'upper', 'spin1', 'spin2'],
    'kcombo': ['jab', 'cross', 'lowk', 'kwind2', 'round', 'dash', 'dashatk', 'upper'],
    'dcombo': ['hookw', 'hook', 'cross', 'elbow', 'haymw', 'haym', 'dash', 'dashatk'],
    'bcombo': ['hookw', 'hook', 'cross', 'headbutt', 'hug', 'suplex', 'dash', 'dashatk'],
    'dash': ['dash', 'dashatk', 'kick2', 'x4', 'dash_L', 'dashatk_L', 'kick2_L', 'x8'],
    'mcombo': ['jab', 'cross', 'longw', 'long', 'sweepw', 'sweep', 'dash', 'dashatk'],
    'icombo': ['jab', 'cross', 'hookw', 'hook', 'upperw', 'upper', 'dash', 'dashatk'],
    # the wives' signature sheet: sigw/sig = her own finisher (hair whip, wine bottle, guitar...)
    'wcombo': ['jab', 'cross', 'sigw', 'sig', 'kwind2', 'round', 'dash', 'dashatk'],
    'note': ['note1', 'note2', 'note3', 'note4', 'n5', 'n6', 'n7', 'n8'],
    'react': ['hit2', 'dazed', 'jpunch', 'land', 'idle3', 'intro', 'knock', 'ko'],
    'reactk': ['hit2', 'dazed', 'jpunch', 'lowk', 'idle3', 'intro', 'knock', 'ko'],  # Tiffany: low kick in place of the landing
    'reacte': ['hit2', 'dazed', 'jpunch', 'land', 'idle3', 'lift', 'knock', 'ko'],  # Erica: arms overhead, holding rolled-up Julio
    'ride': ['ridehop', 'ride0', 'ride1', 'ride2', 'ride3', 'ride4', 'rideram', 'ridewin'],  # Rachel on Drew's shoulders
    'kiss': ['kissrun', 'kisshold', 'kisslean', 'kiss', 'kiss2', 'kisshug', 'kissburst', 'kisswin'],  # Brandon and Tiffany
    'lift': ['liftscoop', 'liftup', 'lift0', 'lift1', 'lift2', 'lift3', 'lifthit', 'liftwin'],  # Hulk Brian with Andy overhead
    'ecarry': ['carryscoop', 'carry0', 'carry1', 'carry2', 'carry3', 'carry4', 'carryhit', 'carrywin'],  # lumberjack Julio carrying Erica
    'piano': ['hold1', 'hold2', 'hold3', 'pianowind', 'pianothrow', 'cheer', 'pianofly', 'pianowreck'],  # Mike and his piano (Tina's special)
    'solo': ['run1', 'run2', 'run3', 'run4', 'strum1', 'strum2', 'shred', 'horns'],  # Ish's encore (Robyn's special)
    'ball': ['ball0', 'ball1', 'ball2', 'ball3', 'ballhit', 'ballopen', 'balldizzy', 'ballup'],  # Julio curled up and thrown
}
# Trent (five punches) and Lacey (kicks and flips): signature sheets
SETS['tcombo'] = ['jab', 'cross', 'body', 'hook', 'upperw', 'upper', 'dash', 'dashatk']
SETS['lcombo'] = ['lowk', 'round', 'kick2', 'tuck', 'axe', 'flash', 'dash', 'dashatk']
SETS['twind'] = ['jabw', 'crossw', 'bodyw', 'hookw', 'upper2', 'dashw', 'taunt', 'victory2']  # wind-ups and extras
SETS['tburst'] = ['burstw', 'burst', 'burst2', 'burst3', 'guard', 'jabq', 'slip', 'crossq']  # Trent's combo ender and quick punches
SETS['lflip'] = ['lowkw', 'roundw', 'axew', 'flashw', 'flash2', 'cart1', 'cart2', 'sneak']
# Juniper the dog: calm sheets (dog1, dog2) and bristling ones (dog3-dog5)
SETS['dog1'] = ['stance', 'stance2', 'idle3', 'intro', 'victory', 'phone', 'kneel', 'ball']
SETS['dog2'] = ['walk1', 'walk2', 'walk3', 'walk4', 'grab', 'carry', 'dazed', 'lie']
SETS['dog3'] = ['snarl', 'snarl2', 'rwalk1', 'rwalk2', 'rwalk3', 'rwalk4', 'dash', 'air']
SETS['dog4'] = ['pwind', 'jab', 'cross', 'kwind2', 'round', 'dashatk', 'flykick', 'throw']
SETS['dog5'] = ['sigw', 'shake0', 'shake1', 'sig', 'hit', 'fallb', 'knock', 'ko']
# Sean the lineman: three hooks (hookw/hook, crossw/cross, upperw/upper) and the tackle
SETS['scombo'] = ['hookw', 'hook', 'crossw', 'cross', 'upperw', 'upper', 'dash', 'dashatk']
SETS['super'] = ['set0', 'set1', 'burst0', 'sprint0', 'sprint1', 'leap', 'tackle', 'roar']
# Madi the ballerina: her kicks, and her turns with the cyclone
SETS['mdcombo'] = ['lowkw', 'lowk', 'roundw', 'round', 'kwind2', 'kick2', 'sigw', 'sig']
SETS['mdspin'] = ['cycw', 'cyc0', 'cyc1', 'cyc2', 'cyc3', 'cyckick', 'curtsy', 'dashatk']
SETS['mdreact'] = ['hit2', 'dazed', 'x3', 'swept', 'x5', 'x6', 'knock', 'ko']  # her own idle3/intro/land come from mdturn
SETS['mdturn'] = ['turn0', 'turn1', 'turn2', 'dash', 'jpunch', 'land', 'idle3', 'intro']
# Bryn, all fists: her combo and flurry, then the ricochet and the dash
SETS['brcombo'] = ['jab', 'cross', 'body', 'hookw', 'flur0', 'flur1', 'flur2', 'flurend']
SETS['brspec'] = ['coil', 'rocket', 'tuck', 'rhit', 'bland', 'dash', 'dashatk', 'hook']
# Maria: kicks, flips and the dagger throw (fanw/fan double as her summon poses); Evan: punches, wand, spells and his vanishing dash
SETS['mrcombo'] = ['lowk', 'round', 'turn1', 'kick2', 'flash', 'tuck', 'fanw', 'fan']
SETS['mrspec'] = ['kwind2', 'cart1', 'cart2', 'dash', 'dashatk', 'turn0', 'turn2', 'curtsy']
SETS['evcombo'] = ['jab', 'cross', 'body', 'hook', 'upper', 'wandw', 'wand', 'wandr']
SETS['evspec'] = ['twirl0', 'twirl1', 'twirl2', 'blast', 'vanish', 'appear', 'dashatk', 'bow']
for _k in ['base', 'move', 'act', 'combo', 'react', 'kcombo', 'dcombo', 'bcombo', 'dash', 'scombo', 'super']:  # left-facing redraws (shirt text reads right): NAME_L frames
    SETS[_k + 'L'] = [n + '_L' for n in SETS[_k]]
# frames whose anchor should be the bbox centre rather than head/torso centre
CENTER_ANCHOR = {'rocket', 'set0', 'set1', 'tackle', 'pianofly', 'pianowreck', 'ball0', 'ball1', 'ball2', 'ball3', 'ballhit', 'balldizzy', 'lie', 'fallb', 'ko', 'lie_L', 'fallb_L', 'ko_L'}
# frames where the top of the figure is arms/pizza, so anchor on the torso band instead
BAND_ANCHOR = {'hold1': (0.45, 0.65), 'hold2': (0.45, 0.65), 'hold3': (0.45, 0.65), 'pianowind': (0.5, 0.7), 'pianothrow': (0.5, 0.75), 'strum1': (0.3, 0.6), 'horns': (0.3, 0.6), 'cheer': (0.3, 0.6), 'act1': (0.3, 0.6), 'act2': (0.3, 0.6), 'carry': (0.45, 0.7), 'throw': (0.35, 0.65), 'victory': (0.3, 0.6), 'grab': (0.2, 0.5)}

# Juniper bristling: Gemini's thin hackles vanish at game size, so bigger spikes are drawn along the back before
# shrinking. The number is how far across the frame (tail to nose) the ridge runs before it meets her ears.
HACKLES = {'snarl': 0.58, 'snarl2': 0.58, 'rwalk1': 0.6, 'rwalk2': 0.6, 'rwalk3': 0.62, 'rwalk4': 0.62, 'dash': 0.62, 'air': 0.55,
           'pwind': 0.63, 'jab': 0.6, 'cross': 0.58, 'kwind2': 0.46, 'round': 0.46, 'dashatk': 0.58, 'flykick': 0.62, 'throw': 0.64,
           'sigw': 0.6, 'shake0': 0.64, 'shake1': 0.54, 'sig': 0.48, 'hit': 0.48, 'knock': 0.69}

def hackles(a, box, stop):
    """Spikes standing off the top outline from tail tip to neck, tallest over the shoulders."""
    x0, y0, x1, y1 = box; xs = np.arange(x0, x0 + int((x1 - x0) * stop))
    xs = xs[next(i for i, x in enumerate(xs) if a[y0:y0 + int((y1 - y0) * 0.57), x, 3].any()):]  # start at the tail, not a trailing back foot
    top = np.array([np.argmax(a[y0:y1, x, 3] > 0) + y0 for x in xs]).astype(float)
    pad = np.pad(top, 8, mode='edge'); sm = np.convolve(pad, np.ones(17) / 17, 'valid')
    im = Image.fromarray(a); d = ImageDraw.Draw(im)
    pts, dist, k = [], 0, 0
    for i in range(1, len(xs)):  # step along the outline, not along x, so steep backs get as many spikes as flat ones
        dist += np.hypot(1, sm[i] - sm[i - 1])
        if dist >= 17: dist = 0; pts.append(i)
    for i in pts:
        j, l = min(i + 4, len(xs) - 1), max(i - 4, 0); t = np.array([xs[j] - xs[l], sm[j] - sm[l]], float); t /= np.hypot(*t) or 1
        n = np.array([t[1], -t[0]]); n = n - t * 0.45; n /= np.hypot(*n)  # off the back, swept toward the tail
        c = np.array([xs[i], sm[i]]); h = (17 + 11 * i / len(xs)) * (1.2 if k % 2 else 0.8); k += 1
        q = [tuple(c - t * 10 - n * 6), tuple(c + n * h), tuple(c + t * 10 - n * 6)]
        d.polygon(q, fill=(52, 60, 74, 255), outline=(14, 16, 24, 255))
        d.line([tuple(c + n * h * 0.1), tuple(c + n * h * 0.7)], fill=(104, 116, 136, 255), width=5)
    return np.array(im)

def key_bg(a, magenta):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    if magenta:  # sheets drawn on #FF00FF, for anyone who wears green (Trent's jacket)
        lo = np.minimum(r, b)
        bg = (lo > 110) & (lo > g * 1.6)
        over = np.where(~bg & (lo > g), lo - g, 0)  # despill: take the pink out of the edge pixels that remain
        return np.dstack([(r - over).astype(np.uint8), a[..., 1], (b - over).astype(np.uint8), np.where(bg, 0, 255).astype(np.uint8)])
    bg = (g > 120) & (g > r * 1.35) & (g > b * 1.35)
    out = np.dstack([a[..., :3], np.where(bg, 0, 255).astype(np.uint8)])
    # despill: pull green down on the edge pixels that remain
    spill = (~bg) & (g > np.maximum(r, b))
    out[..., 1] = np.where(spill, np.maximum(r, b), g).astype(np.uint8)
    return out

def main(path, name, target_h, set_name='base', ref=0):
    NAMES = SETS[set_name]
    im = Image.open(path).convert('RGB')
    W, H = im.size; cw, ch = W // 4, H // 2
    c0 = np.array(im.crop((0, 0, 12, 12))).reshape(-1, 3).mean(0); magenta = c0[1] < c0[0] * 0.5 and c0[1] < c0[2] * 0.5
    cells = []
    for i in range(8):
        r, c = divmod(i, 4)
        a = key_bg(np.array(im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))), magenta)
        mask = a[..., 3] > 0
        # drop small blobs that touch the cell's side edges (a neighbour's pizza poking in)
        try:
            from scipy import ndimage
            lab, n = ndimage.label(mask)
            if n > 1:
                sizes = ndimage.sum(mask, lab, range(1, n + 1)); big = sizes.max()
                edge = set(np.unique(lab[:, :3])) | set(np.unique(lab[:, -3:]))
                for k in range(1, n + 1):
                    if k in edge and sizes[k - 1] < big * 0.25: a[lab == k] = 0
                mask = a[..., 3] > 0
        except ImportError: pass
        # drop near-empty rows/cols so stray specks don't inflate the box
        rows = np.where(mask.sum(1) > 3)[0]; cols = np.where(mask.sum(0) > 3)[0]
        y0, y1, x0, x1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
        b0, b1 = BAND_ANCHOR.get(NAMES[i].replace('_L', ''), (0, 0.4))
        top = mask[y0 + int((y1 - y0) * b0):y0 + int((y1 - y0) * b1), x0:x1]
        ax = x0 + np.where(top.any(0))[0].mean()  # head/torso centre = stable anchor
        if NAMES[i].replace('_L', '') in CENTER_ANCHOR: ax = (x0 + x1) / 2
        if set_name.startswith('dog'): ax = np.where(mask)[1].mean()  # four legs: the middle of her weight, so tail and nose don't shift her
        if set_name in ('dog3', 'dog4', 'dog5') and NAMES[i] in HACKLES:
            a = hackles(a, (x0, y0, x1, y1), HACKLES[NAMES[i]]); m = a[..., 3] > 0
            y0, x0 = min(y0, np.where(m.any(1))[0][0]), min(x0, np.where(m.any(0))[0][0])
        cells.append((Image.fromarray(a), (x0, y0, x1, y1), ax))
    scale = target_h / (cells[ref][1][3] - cells[ref][1][1])
    frames, strip_w, strip_h, outs = {}, 0, 0, []
    for nm, (img, (x0, y0, x1, y1), ax) in zip(NAMES, cells):
        crop = img.crop((x0, y0, x1, y1))
        w, h = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
        small = crop.resize((w, h), Image.LANCZOS)
        al = np.array(small); al[..., 3] = np.where(al[..., 3] >= 128, 255, 0); small = Image.fromarray(al)
        outs.append((nm, small, round((ax - x0) * scale)))
        strip_h = max(strip_h, h)
    x = 0
    sheet = Image.new('RGBA', (sum(o[1].width + 2 for o in outs), strip_h), (0, 0, 0, 0))
    for nm, small, axs in outs:
        sheet.paste(small, (x, 0))
        frames[nm] = [x, 0, small.width, small.height, axs, small.height]
        x += small.width + 2
    out = f'art/parts/{name}__{set_name}'
    sheet.save(out + '.png', optimize=True)
    json.dump(frames, open(out + '.json', 'w'))
    print(name, sheet.size, 'scale', round(scale, 4))

if __name__ == '__main__':
    a = sys.argv
    main(a[1], a[2], int(a[3]), a[4] if len(a) > 4 else 'base', int(a[5]) if len(a) > 5 else 0)
