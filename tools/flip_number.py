"""Make the left-facing copy of a 4x2 sheet for a jersey with a number on it, without redrawing it.

Usage: python3 tools/flip_number.py SHEET.png OUT.png
Every cell is mirrored, then the gold number is turned back round so 19 still reads 19. Cut OUT with the `L` sets
(baseL, moveL...). Made for Sean: gold digits with a purple outline on a white jersey, green background.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

def number_mask(a):
    r, g, b = [a[..., k].astype(int) for k in range(3)]
    gold = (r > 190) & (g > 120) & (g < 215) & (b < 110) & (r > g + 25)
    edge = (b > g - 12) & (r < 215) & ((abs(r - g) > 14) | (r < 110))  # the dull purple round the digits, not jersey gray or skin
    white = (r > 185) & (g > 185) & (b > 185)
    H, W = gold.shape; s = H / 264  # sizes below were measured on cells 264 px high
    near = ndimage.uniform_filter(white.astype(float), int(15 * s) | 1)
    lab, n = ndimage.label(ndimage.binary_dilation(gold, iterations=max(1, round(s))) ); keep = np.zeros_like(gold); boxes = []
    for k, sl in enumerate(ndimage.find_objects(lab), 1):
        m = (lab[sl] == k) & gold[sl]
        h, w = m.shape
        if m.sum() < 10 * s * s or h > 52 * s or w > 62 * s: continue
        if near[sl][m].mean() < 0.21: continue  # sleeve stripes and socks have hardly any white round them
        boxes.append((k, sl, m.sum(), near[sl][m].mean()))
    if not boxes: return keep
    # the digits break up into pieces: keep every piece close to the biggest two
    big = sorted(boxes, key=lambda q: -q[2] * q[3])[:2]
    for k, sl, *_ in boxes:
        y, x = [(z.start + z.stop) / 2 for z in sl]
        if any(abs(y - (q[1][0].start + q[1][0].stop) / 2) < 24 * s and abs(x - (q[1][1].start + q[1][1].stop) / 2) < 30 * s for q in big): keep |= (lab == k) & gold
    grown = ndimage.binary_dilation(keep, iterations=max(2, round(3 * s)))
    return ndimage.binary_fill_holes(keep | (grown & (edge | gold)))

def main(src, out):
    a = np.array(Image.open(src).convert('RGB')); H, W = a.shape[:2]; res = a.copy(); found = []
    for i in range(8):
        r, c = divmod(i, 4); sl = (slice(r * H // 2, (r + 1) * H // 2), slice(c * W // 4, (c + 1) * W // 4))
        cell = a[sl]; m = number_mask(cell); f = cell[:, ::-1].copy(); found.append(int(m.sum()))
        if m.any():
            y, x = np.nonzero(m); x0, x1, y0, y1 = x.min(), x.max() + 1, y.min(), y.max() + 1; w = cell.shape[1]
            hole = ndimage.binary_dilation(m, iterations=2)[:, ::-1]
            idx = ndimage.distance_transform_edt(hole, return_distances=False, return_indices=True); f = f[idx[0], idx[1]]  # jersey over the old number
            fx = w - x1; patch, pm = cell[y0:y1, x0:x1], m[y0:y1, x0:x1]; f[y0:y1, fx:fx + x1 - x0][pm] = patch[pm]
        res[sl] = f
    Image.fromarray(res).save(out); print(out, 'number pixels per cell', found)

if __name__ == '__main__': main(*sys.argv[1:3])
