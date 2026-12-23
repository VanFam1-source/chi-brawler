"""Cut a Gemini stage painting to the game's STAGE_W x H backdrop.

Usage: python3 tools/process_stage.py IMAGE OUT.png [TOP_FRACTION]
       python3 tools/process_stage.py IMAGE OUT.png --floor FLOOR_Y CUT [DEST_Y] [DIM]
Scales the image to 480 px wide, then keeps a 180 px tall window whose top sits at
TOP_FRACTION of the leftover height (1.0 = keep the bottom, where the ground is).
If the scaled image is shorter than 180 px it is scaled to 180 tall and centre-cropped instead.

--floor is for paintings whose ground starts too low (fighters walk from y = 124 down).
FLOOR_Y = where the ground starts in the 480-wide image, CUT = rows dropped off the top.
What is left above the ground is fitted to end at DEST_Y (default 118) and the ground is
stretched to fill the rest. DIM < 1 darkens a busy ground so fighters stand out.
"""
import sys
from PIL import Image, ImageEnhance
W, H = 480, 180
COLORS = 200  # 96 lost small bright accents (street lights, the orange cone)
im = Image.open(sys.argv[1]).convert('RGB')
if len(sys.argv) > 3 and sys.argv[3] == '--floor':
    a = [float(v) for v in sys.argv[4:]]
    k = im.width / W; floor, cut = a[0] * k, a[1] * k
    dest = int(a[2]) if len(a) > 2 else 118
    top = im.resize((W, dest), Image.LANCZOS, box=(0, cut, im.width, floor))
    low = im.resize((W, H - dest), Image.LANCZOS, box=(0, floor, im.width, im.height))
    if len(a) > 3: low = ImageEnhance.Brightness(low).enhance(a[3])
    im = Image.new('RGB', (W, H)); im.paste(top, (0, 0)); im.paste(low, (0, dest))
else:
    top = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
    s = W / im.width
    if im.height * s >= H:
        im = im.resize((W, round(im.height * s)), Image.LANCZOS)
        y = round((im.height - H) * top); im = im.crop((0, y, W, y + H))
    else:
        s = H / im.height; im = im.resize((round(im.width * s), H), Image.LANCZOS)
        x = (im.width - W) // 2; im = im.crop((x, 0, x + W, H))
im = im.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
im.save(sys.argv[2], optimize=True); print(sys.argv[2], im.size)
