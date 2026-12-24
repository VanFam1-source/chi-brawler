"""Cut a story panel (js/story.js) from two Gemini paintings of the same view: one dark, one lit by the fires.

Usage: python3 tools/process_story.py DARK.png LIT.png art/story_NAME.png
Writes  art/story_NAME.png       FRAMES pictures stacked top to bottom: the dark view with its fires and water moving
        art/story_NAME_glow.png  what the lit view adds, see-through; js/story.js fades it in and out over the first one
       python3 tools/process_story.py --still PAINTING.png art/story_NAME.png
Writes  one picture for a `big` panel: 648 wide, drawn at twice the game's resolution so painted faces hold up.
The fires to animate are listed in FIRES, measured on a 1568 px wide painting. Needs: pip install pillow numpy scipy
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter1d
if sys.argv[1] == '--still':
    im = Image.open(sys.argv[2]).convert('RGB'); im = im.crop((5, 5, im.width - 5, im.height - 5))  # the viewer's edge
    im = im.resize((648, round(im.height * 648 / im.width)), Image.LANCZOS).quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    im.save(sys.argv[3], optimize=True); print(sys.argv[3], im.size); sys.exit()
W, H, FRAMES, COLORS = 340, 122, 6, 40
TOP = 15                     # rows of plain black sky dropped off the top
WATER = 551                  # where the lake starts
# left, top (with room for the flames to grow), right, foot of the fire
FIRES = [(66, 320, 136, 436), (200, 495, 272, 542), (338, 508, 374, 542), (518, 495, 640, 545), (612, 360, 642, 412), (686, 272, 752, 362),
         (798, 270, 840, 322), (880, 240, 984, 392), (826, 470, 1054, 546), (1112, 495, 1264, 546), (1282, 455, 1362, 520), (1418, 395, 1530, 526)]

def load(p):
    im = Image.open(p).convert('RGB'); im = im.crop((4, 4, im.width - 4, im.height - 4))  # the viewer's edge
    k = W / im.width; im = im.resize((W, round(im.height * k)), Image.LANCZOS)
    return np.asarray(im).astype(int)[TOP:TOP + H], k

dark, k = load(sys.argv[1]); lit, _ = load(sys.argv[2])
px = lambda x: round((x - 4) * k); py = lambda y: round((y - 4) * k) - TOP
hot = (dark[..., 0] > 150) & (dark[..., 0] - dark[..., 2] > 90)  # flame colors
rng = np.random.default_rng(1999); frames = []
for f in range(FRAMES):
    im = dark.copy()
    for x0, y0, x1, y1 in FIRES:
        x0, x1, y0, y1 = max(0, px(x0)), min(W, px(x1)), max(0, py(y0)), py(y1); w = x1 - x0
        # every column of the fire stretches or shrinks from its foot, neighbours together, and the tips lean
        s = gaussian_filter1d(rng.normal(0, 1, w + 8), 1.6)[4:4 + w]; s = 1.12 + s / (np.abs(s).max() + 1e-6) * 0.3
        lean = rng.uniform(-0.14, 0.14)
        for x in range(w):
            for y in range(y0, y1):
                up = y1 - 1 - y; sy = round(y1 - 1 - up / s[x]); sx = x0 + x - round(up * lean)
                old = hot[y, x0 + x]; new = 0 <= sx < W and y0 <= sy < H and hot[sy, sx]
                if new: im[y, x0 + x] = dark[sy, sx]
                elif old: im[y, x0 + x] = dark[y, x0 + x] * [0.62, 0.38, 0.5]   # just burned off: embers
    wy = py(WATER)                                                       # the lake: rows slide a pixel or two
    for y in range(wy, H): im[y] = np.roll(dark[y], round(1.6 * np.sin(y * 1.9 + f * 2 * np.pi / FRAMES)), axis=0)
    frames.append(im)
sheet = np.clip(np.concatenate(frames), 0, 255).astype('uint8')
# one small palette, a third of it kept for the fires (they're few pixels and would come out dull brown)
shades = lambda px, n: Image.fromarray(px.reshape(-1, 1, 3)).quantize(colors=n, method=Image.Quantize.MAXCOVERAGE if n < 20 else Image.Quantize.MEDIANCUT).getpalette()[:n * 3]
bright = (sheet[..., 0] > 150) & (sheet[..., 0].astype(int) - sheet[..., 2] > 90); n = COLORS // 3
pal = Image.new('P', (1, 1)); pal.putpalette(shades(sheet[~bright], COLORS - n) + shades(sheet[bright], n))
sheet = Image.fromarray(sheet).quantize(palette=pal, dither=Image.Dither.NONE)
sheet.save(sys.argv[3], optimize=True)
# the glow: only where the lit view is brighter, and never over a fire or a building that burns in the dark view
gain = np.clip(lit - dark, 0, None).max(axis=2); a = np.clip(gain * 3, 0, 255); a[binary_dilation(hot, iterations=1) & (dark.max(axis=2) > lit.max(axis=2) - 40)] = 0
q = np.asarray(Image.fromarray(lit.astype('uint8')).quantize(colors=COLORS, dither=Image.Dither.NONE).convert('RGB'))
glow = Image.fromarray(np.dstack([q, a // 51 * 51]).astype('uint8'), 'RGBA'); out = sys.argv[3].replace('.png', '_glow.png'); glow.save(out, optimize=True)
print(sys.argv[3], sheet.size, out, glow.size)
