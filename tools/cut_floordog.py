"""Cuts the dog that lies on the NYE House Party stage out of her Gemini sheet (2 x 2 on green):
python3 tools/cut_floordog.py SHEET.png -> art/floordog.png
Four 68 x 34 cells: 0 chin on her ball, 1 asleep, 2 head up, 3 head up and panting, tail in the air."""
import sys
import numpy as np
from PIL import Image
CW, CH, WIDE = 68, 34, 64   # WIDE = game pixels from tail tip to ball in cell 0

def main(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float); h, w = a.shape[:2]
    cells = []
    for k in range(4):
        x0, y0 = (k % 2) * w // 2, (k // 2) * h // 2
        c = a[y0:y0 + h // 2, x0:x0 + w // 2]; r, g, b = c[..., 0], c[..., 1], c[..., 2]
        solid = g - np.maximum(r, b) < 40
        # only the biggest shape is the dog; buttons, corners, the mouse pointer and motion lines go
        lab = np.zeros(solid.shape, int); best = (0, 0); n = 0
        for sy, sx in zip(*np.nonzero(solid)):
            if lab[sy, sx]: continue
            n += 1; stack = [(sy, sx)]; lab[sy, sx] = n; size = 0
            while stack:
                y, x = stack.pop(); size += 1
                for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= v < solid.shape[0] and 0 <= u < solid.shape[1] and solid[v, u] and not lab[v, u]: lab[v, u] = n; stack.append((v, u))
            best = max(best, (size, n))
        m = lab == best[1]; ys, xs = np.nonzero(m)
        cells.append((c, m, xs.min(), xs.max() + 1, ys.max() + 1))
    scale = (cells[0][3] - cells[0][2]) / WIDE
    out = np.zeros((CH, CW * 4, 4), np.uint8)
    for k, (c, m, _, right, bottom) in enumerate(cells):   # the ball sits at the right in every cell, so line up on it
        for y in range(CH):
            for x in range(CW):
                X1, Y1 = right - (CW - 2 - x) * scale, bottom - (CH - 1 - y) * scale
                xs, ys = slice(max(0, round(X1)), max(0, round(X1 + scale))), slice(max(0, round(Y1)), max(0, round(Y1 + scale)))
                on = m[ys, xs]
                if on.size == 0 or on.mean() < 0.5: continue
                p = np.median(c[ys, xs][on], axis=0); p[1] = min(p[1], max(p[0], p[2]) + 4)   # no green fringe
                out[y, k * CW + x] = [*np.clip(p, 0, 255).astype(int), 255]
    im = Image.fromarray(out)
    im.save('art/floordog.png'); print(im.size, 'scale', round(scale, 2))

if __name__ == '__main__': main(sys.argv[1])
