"""Cut a Gemini 4x2 green-screen (or magenta-screen) sprite sheet into game frames.

Usage: python3 tools/process_sheet.py SHEET.jpeg NAME TARGET_HEIGHT [SET] [REF_FRAME_INDEX]
SET is base|move|act; REF_FRAME_INDEX is the upright frame whose height is scaled to TARGET_HEIGHT.
Writes art/parts/NAME__SET.png/.json; tools/build_art.py merges parts into art/NAME.png + frames.js.
Writes art/NAME.png (a horizontal strip of frames) and art/NAME.json (frame boxes + foot anchors).
Grid: row 0 = stance, punch wind-up, punch, punch pull-back; row 1 = stance, knee up, kick, kick landing.
"""
import sys, json
from PIL import Image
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
    'reacte': ['hit2', 'dazed', 'jpunch', 'land', 'idle3', 'lift', 'knock', 'ko'],  # Erika: arms overhead, holding rolled-up Julio
    'ride': ['ridehop', 'ride0', 'ride1', 'ride2', 'ride3', 'ride4', 'rideram', 'ridewin'],  # Rachel on Drew's shoulders
    'kiss': ['kissrun', 'kisshold', 'kisslean', 'kiss', 'kiss2', 'kisshug', 'kissburst', 'kisswin'],  # Brandon and Tiffany
    'lift': ['liftscoop', 'liftup', 'lift0', 'lift1', 'lift2', 'lift3', 'lifthit', 'liftwin'],  # Hulk Brian with Andy overhead
    'ecarry': ['carryscoop', 'carry0', 'carry1', 'carry2', 'carry3', 'carry4', 'carryhit', 'carrywin'],  # lumberjack Julio carrying Erika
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
for _k in ['base', 'move', 'act', 'combo', 'react', 'kcombo', 'dcombo', 'bcombo', 'dash']:  # left-facing redraws (shirt text reads right): NAME_L frames
    SETS[_k + 'L'] = [n + '_L' for n in SETS[_k]]
# frames whose anchor should be the bbox centre rather than head/torso centre
CENTER_ANCHOR = {'pianofly', 'pianowreck', 'ball0', 'ball1', 'ball2', 'ball3', 'ballhit', 'balldizzy', 'lie', 'fallb', 'ko', 'lie_L', 'fallb_L', 'ko_L'}
# frames where the top of the figure is arms/pizza, so anchor on the torso band instead
BAND_ANCHOR = {'hold1': (0.45, 0.65), 'hold2': (0.45, 0.65), 'hold3': (0.45, 0.65), 'pianowind': (0.5, 0.7), 'pianothrow': (0.5, 0.75), 'strum1': (0.3, 0.6), 'horns': (0.3, 0.6), 'cheer': (0.3, 0.6), 'act1': (0.3, 0.6), 'act2': (0.3, 0.6), 'carry': (0.45, 0.7), 'throw': (0.35, 0.65), 'victory': (0.3, 0.6), 'grab': (0.2, 0.5)}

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
