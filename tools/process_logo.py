"""Key the green out of a Gemini logo image, trim it and shrink it. Usage: python3 tools/process_logo.py IN.jpeg OUT.png WIDTH"""
import sys, numpy as np
from PIL import Image
sys.path.insert(0, 'tools'); from process_sheet import key_green
a = key_green(np.array(Image.open(sys.argv[1]).convert('RGB')))
m = a[..., 3] > 0; rows = np.where(m.sum(1) > 8)[0]; cols = np.where(m.sum(0) > 8)[0]
im = Image.fromarray(a).crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))
w = int(sys.argv[3]); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
al = np.array(im); al[..., 3] = np.where(al[..., 3] >= 128, 255, 0); Image.fromarray(al).save(sys.argv[2], optimize=True); print(im.size)
