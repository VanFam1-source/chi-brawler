"""Cut a Gemini stage painting to the game's STAGE_W x H backdrop.

Usage: python3 tools/process_stage.py IMAGE OUT.png [TOP_FRACTION]
Scales the image to 480 px wide, then keeps a 180 px tall window whose top sits at
TOP_FRACTION of the leftover height (1.0 = keep the bottom, where the ground is).
If the scaled image is shorter than 180 px it is scaled to 180 tall and centre-cropped instead.
"""
import sys
from PIL import Image
W, H = 480, 180
im = Image.open(sys.argv[1]).convert('RGB')
top = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
s = W / im.width
if im.height * s >= H:
    im = im.resize((W, round(im.height * s)), Image.LANCZOS)
    y = round((im.height - H) * top); im = im.crop((0, y, W, y + H))
else:
    s = H / im.height; im = im.resize((round(im.width * s), H), Image.LANCZOS)
    x = (im.width - W) // 2; im = im.crop((x, 0, x + W, H))
im = im.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
im.save(sys.argv[2], optimize=True); print(sys.argv[2], im.size)
