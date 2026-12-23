"""Cut a fighter's jumping attack out of a two-option sheet and ADD it to the art already in the game.

Usage: python3 tools/add_jump.py SHEET.jpeg NAME A|B SCALE [left]
SHEET is 4x2: top row = option A, bottom row = option B, each take-off, wind-up, hit, landing.
Writes frames ja0..ja3 (ja0_L.. with `left`) below what art/NAME.png already holds, so nothing else
is redrawn (unlike build_art.py / merge_art.py, which rebuild from art/parts and drop frames that have no part).
SCALE = game pixels per sheet pixel once the sheet is 1376 wide; match the fighter's head to his stance.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from process_sheet import key_bg, hackles

RIDGE = [0.6, 0.55, 0.62, 0.6]  # Juniper: how much of her outline, from the tail, gets raised hackles in each frame
FLAT = 1.25  # wider than this times its height = lying or flying flat: anchor on the middle, not the head

def cells(path, row):
    im = Image.open(path).convert('RGB'); im = im.resize((1376, round(1376 * im.height / im.width)), Image.LANCZOS)
    c0 = np.array(im.crop((0, 0, 8, 8))).reshape(-1, 3).mean(0); magenta = c0[1] < c0[0] * 0.5
    a = key_bg(np.array(im), magenta); mask = a[..., 3] > 0
    H, W = mask.shape; out = [np.zeros_like(a) for _ in range(4)]
    # a pose may poke into the next cell, so hand out whole blobs by where their middle is
    lab, _ = ndimage.label(ndimage.binary_dilation(mask, iterations=3))
    for k, s in enumerate(ndimage.find_objects(lab), 1):
        m = (lab[s] == k) & mask[s]
        if m.sum() < 60: continue
        y, x = np.nonzero(m)
        if int((y.mean() + s[0].start) // (H / 2)) != row: continue
        out[min(3, int((x.mean() + s[1].start) // (W / 4)))][s][m] = a[s][m]
    return out

def main(path, name, option, scale, left=False):
    src = open('art/frames.js').read(); art = json.loads(src[src.index('{'):src.rindex('}') + 1])
    small = []
    for i, c in enumerate(cells(path, 'AB'.index(option))):
        y, x = np.nonzero(c[..., 3])
        if name == 'juniper':
            weight = x.mean(); c = hackles(c, (x.min(), y.min(), x.max() + 1, y.max() + 1), RIDGE[i]); y, x = np.nonzero(c[..., 3])
        y0, y1, x0, x1 = y.min(), y.max() + 1, x.min(), x.max() + 1
        top = x[y < y0 + (y1 - y0) * 0.4]
        ax = (x0 + x1) / 2 if x1 - x0 > (y1 - y0) * FLAT else (top.min() + top.max()) / 2
        if name == 'juniper': ax = weight  # four legs: the middle of her weight, as in process_sheet.py
        im = Image.fromarray(c[y0:y1, x0:x1]).resize((max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))), Image.LANCZOS)
        p = np.array(im); p[..., 3] = np.where(p[..., 3] >= 128, 255, 0)
        small.append((f'ja{i}' + ('_L' if left else ''), Image.fromarray(p), round((ax - x0) * scale)))
    old = Image.open(f'art/{name}.png').convert('RGBA'); frames = {k: v for k, v in art[name].items() if k not in [s[0] for s in small]}
    base = max(v[1] + v[3] for v in frames.values()) + 2  # start right under the last kept frame, so a re-run replaces
    sheet = Image.new('RGBA', (max(old.width, sum(s[1].width + 2 for s in small)), base + max(s[1].height for s in small)))
    sheet.paste(old.crop((0, 0, old.width, base)), (0, 0)); x = 0
    for nm, im, ax in small:
        sheet.paste(im, (x, base)); frames[nm] = [x, base, im.width, im.height, ax, im.height]; x += im.width + 2
    sheet.save(f'art/{name}.png', optimize=True); art[name] = frames
    open('art/frames.js', 'w').write(src[:src.index('{')] + json.dumps(art) + src[src.rindex('}') + 1:])
    print(name, sheet.size, {k: v[2:] for k, v in frames.items() if k.startswith('ja') and k[2].isdigit()})

if __name__ == '__main__':
    a = sys.argv; main(a[1], a[2], a[3], float(a[4]), len(a) > 5 and a[5] == 'left')
