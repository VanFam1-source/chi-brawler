"""Cut a fighter's stage-throwables sheet and ADD it to the art already in the game (nothing else is redrawn).

Usage: python3 tools/add_throw.py SHEET NAME SCALE [left]     fighter: hold, hurl, then two frames each for ball, cone, chair
       python3 tools/add_throw.py SHEET items                 the items themselves
SHEET is 4x2 on green, or magenta for anyone who wears green. SCALE = game pixels per sheet pixel once the sheet is
1376 wide; match the head to his stance. `left` writes the _L frames for shirts with words on them.
"""
import json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from add_jump import cells

FIGHTER = ['hold', 'hurl', 'vball1', 'vball2', 'cone1', 'cone2', 'chair1', 'chair2']
# item frame -> its height in the game
ITEMS = {'vball': 15, 'vballb': 15, 'vballsq': 17, 'cone': 26, 'conelie': 17, 'chair': 33, 'chairfold': 25, 'chairup': 31}

def main(path, name, scale=0.2, left=False):
    src = open('art/frames.js').read(); art = json.loads(src[src.index('{'):src.rindex('}') + 1])
    small = []; names = list(ITEMS) if name == 'items' else FIGHTER
    for nm, c in zip(names, cells(path, 0) + cells(path, 1)):
        y, x = np.nonzero(c[..., 3]); y0, y1, x0, x1 = y.min(), y.max() + 1, x.min(), x.max() + 1
        if name == 'items': scale = ITEMS[nm] / (y1 - y0); ax = (x0 + x1) / 2
        else:  # the hips: arms, cones and chairs all stick out higher up, a kicking foot lower down
            band = x[(y > y0 + (y1 - y0) * 0.58) & (y < y0 + (y1 - y0) * 0.72)]; ax = np.median(band)
        if name == 'juniper': ax = x.mean()  # four legs: the middle of her weight, as in process_sheet.py
        im = Image.fromarray(c[y0:y1, x0:x1]).resize((max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))), Image.LANCZOS)
        p = np.array(im); p[..., 3] = np.where(p[..., 3] >= 128, 255, 0)
        small.append((nm + ('_L' if left else ''), Image.fromarray(p), round((ax - x0) * scale)))
    old = Image.open(f'art/{name}.png').convert('RGBA'); frames = {k: v for k, v in art[name].items() if k not in [s[0] for s in small]}
    base = max(v[1] + v[3] for v in frames.values()) + 2  # right under the last kept frame, so a re-run replaces
    sheet = Image.new('RGBA', (max(old.width, sum(s[1].width + 2 for s in small)), base + max(s[1].height for s in small)))
    sheet.paste(old.crop((0, 0, old.width, base)), (0, 0)); x = 0
    for nm, im, ax in small:
        sheet.paste(im, (x, base)); frames[nm] = [x, base, im.width, im.height, ax, im.height]; x += im.width + 2
    sheet.save(f'art/{name}.png', optimize=True); art[name] = frames
    open('art/frames.js', 'w').write(src[:src.index('{')] + json.dumps(art) + src[src.rindex('}') + 1:])
    print(name, sheet.size, {s[0]: frames[s[0]][2:] for s in small})

if __name__ == '__main__':
    a = sys.argv; main(a[1], a[2], float(a[3]) if len(a) > 3 else 0.2, len(a) > 4 and a[4] == 'left')
