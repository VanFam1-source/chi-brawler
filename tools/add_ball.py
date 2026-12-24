"""Draw Wrigley's baseball (two turns of the stitches) into art/items.png. Usage: python3 tools/add_ball.py"""
import json
from PIL import Image

PAL = {'k': '#2a2230', 'w': '#ffffff', 'c': '#efe9dc', 's': '#c9c0b4', 'r': '#d8262c'}
BALLS = {
    'bball': ['...kkkkk...', '.kkwwwwwkk.', '.krwwwwwrk.', 'kwwrwwwrwwk', 'kwwwrwrwwck', 'kwwwrwrwwck',
              'kwwwrwrwcck', 'kwwrwwwrcsk', '.krwwwccrk.', '.kkccccskk.', '...kkkkk...'],
    'bballb': ['...kkkkk...', '.kkrwwwrkk.', '.kwwrrrwwk.', 'kwwwwwwwwwk', 'kwwwwwwwwck', 'kwwwwwwwwck',
               'kwwwwwwwcck', 'kwwwwwwccsk', '.kwcrrrcsk.', '.kkrcccrkk.', '...kkkkk...'],
}

src = open('art/frames.js').read(); art = json.loads(src[src.index('{'):src.rindex('}') + 1])
old = Image.open('art/items.png').convert('RGBA'); frames = {k: v for k, v in art['items'].items() if k not in BALLS}
base = max(v[1] + v[3] for v in frames.values()) + 2  # right under the last kept frame, so a re-run replaces
sheet = Image.new('RGBA', (old.width, base + 11)); sheet.paste(old.crop((0, 0, old.width, base)), (0, 0)); x = 0
for name, rows in BALLS.items():
    for j, row in enumerate(rows):
        assert len(row) == 11, (name, j)
        for i, ch in enumerate(row):
            if ch != '.': sheet.putpixel((x + i, base + j), tuple(bytes.fromhex(PAL[ch][1:])) + (255,))
    frames[name] = [x, base, 11, 11, 6, 11]; x += 13
sheet.save('art/items.png', optimize=True); art['items'] = frames
open('art/frames.js', 'w').write(src[:src.index('{')] + json.dumps(art) + src[src.rindex('}') + 1:])
