"""Draws Juniper, the dog on the NYE House Party stage: python3 tools/draw_juniper.py -> art/floordog.png
Four 62 x 30 cells: 0 chin on her ball, 1 asleep, 2 head up, 3 head up and panting, tail in the air."""
from PIL import Image, ImageDraw
C = {'K':'#0c0c13','B':'#23232d','L':'#3a3b49','H':'#5f6478','G':'#8f929d','W':'#cfcfd2','E':'#c98a45','P':'#f0808a','O':'#f2591f','D':'#b53a12','Y':'#ff9556'}
CW, CH = 62, 30
HEAD = ["......KKKKKKK.....",
        "....KKHHHHHBBK....",
        "..KKLBBLLLBBBBK...",
        ".KLLKBBBBBBBBBK...",
        "KLLLKBBEKBBBEKK...",
        "KBLLKBBKKBBBKKBK..",
        "KBBLKBBBBBBGGGGK..",
        "KBBBKBBBBGGKKKKGK.",
        ".KBBKLBBBGGGKKGGK.",
        "..KKKLBBGGWGKGWGK.",
        "....KBLBBGWWKWWK..",
        "....KGBLBBGGGGK...",
        ".....KGBGBKKKK...."]
SLEEP = {4:"KLLLKBBBBBBBBBK...", 5:"KBLLKBKKKBBKKKBK.."}
PANT = {10:"....KBLBBGKKKKK...", 11:"....KGBLBBGPPPK...", 12:".....KGBGBKPPK...."}
def cell(kind):
    im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im); base = CH - 2; up = 3 if kind > 1 else 0
    # tail
    pts = [(9, base-4), (4, base-2), (0, base-1)] if kind < 3 else [(9, base-6), (4, base-11), (3, base-17)]
    d.line(pts, fill=C['K'], width=4); d.line(pts, fill=C['B'], width=2)
    # body, haunch, chest
    body = [(6, base), (6, base-6), (9, base-10), (15, base-13), (24, base-13), (32, base-14), (38, base-17), (45, base-14), (47, base)]
    d.polygon(body, fill=C['B'], outline=C['K'])
    d.line([(10, base-9), (15, base-12), (24, base-12), (32, base-13)], fill=C['H'])            # light along the back
    d.line([(12, base-9), (16, base-11), (31, base-12)], fill=C['L'])
    d.arc((8, base-10, 24, base+4), 200, 350, fill=C['L']); d.arc((9, base-9, 23, base+4), 230, 330, fill=C['H'])
    d.rectangle((14, base-2, 26, base), fill=C['B']); d.line((13, base-3, 25, base-3), fill=C['L']); d.line((13, base, 27, base), fill=C['K'])
    d.point([(26, base-1), (27, base-1), (26, base-2)], fill=C['G'])                             # greying toes
    for x, y in [(40,-7),(42,-9),(41,-5),(43,-6),(39,-9),(43,-3),(41,-10)]: d.point((x, base+y), fill=C['G'])
    d.line((33, base-1, 46, base-1), fill=C['L']); d.line((32, base, 47, base), fill=C['K'])     # front leg
    # the ball
    x0, y0, x1, y1 = 45, base-13, 58, base
    d.ellipse((x0, y0, x1, y1), fill=C['O'], outline=C['D']); d.arc((x0+1, y0+1, x1-1, y1-1), 20, 130, fill=C['D'])
    d.polygon([(51, y0+5), (54, y0+6), (54, y0+9), (50, y0+9), (49, y0+7)], outline=C['D'])
    d.line((51, y0+5, 50, y0+2), fill=C['D']); d.line((54, y0+9, 56, y0+11), fill=C['D']); d.line((54, y0+6, 57, y0+5), fill=C['D'])
    d.line((48, y0+3, 47, y0+5), fill=C['Y']); d.point([(49, y0+2), (55, y0+3)], fill=C['Y'])
    # head
    if up: d.polygon([(38, base-15), (40, base-20), (49, base-18), (46, base-8)], fill=C['B'], outline=C['K']); d.point([(44, base-13), (45, base-15), (43, base-11)], fill=C['G'])
    rows = [r if i not in (SLEEP if kind == 1 else PANT if kind == 3 else {}) else (SLEEP if kind == 1 else PANT)[i] for i, r in enumerate(HEAD)]
    hx, hy = 38, base - 25 - up + (1 if kind == 1 else 0)
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch != '.' and 0 <= hy + j < CH: im.putpixel((hx + i, hy + j), tuple(int(C[ch][k:k+2], 16) for k in (1, 3, 5)) + (255,))
    return im
if __name__ == '__main__':
    s = Image.new('RGBA', (CW * 4, CH))
    for k in range(4): s.paste(cell(k), (k * CW, 0))
    s.save('art/floordog.png', optimize=True); print(s.size)
