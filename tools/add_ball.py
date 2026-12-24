"""Draw Wrigley's baseball and Soldier Field's football (two turns of each) into art/items.png. Usage: python3 tools/add_ball.py"""
import json
from PIL import Image

PAL = {'k': '#2a2230', 'w': '#ffffff', 'b': '#a85a2c', 'l': '#c87a44', 'd': '#6e3418', 'c': '#efe9dc', 's': '#c9c0b4', 'r': '#d8262c'}
BALLS = {
    'bball': ['...kkkkk...', '.kkwwwwwkk.', '.krwwwwwrk.', 'kwwrwwwrwwk', 'kwwwrwrwwck', 'kwwwrwrwwck',
              'kwwwrwrwcck', 'kwwrwwwrcsk', '.krwwwccrk.', '.kkccccskk.', '...kkkkk...'],
    'bballb': ['...kkkkk...', '.kkrwwwrkk.', '.kwwrrrwwk.', 'kwwwwwwwwwk', 'kwwwwwwwwck', 'kwwwwwwwwck',
               'kwwwwwwwcck', 'kwwwwwwccsk', '.kwcrrrcsk.', '.kkrcccrkk.', '...kkkkk...'],
    'fball': ['.....kkkkkkk.....', '...kkllllllbkk...', '..kwblwlwlwbbwk..', '.kbwbwwwwwwwbwbk.', 'kbbwblwlwlwbbwbbk', 'kbbwbbbbbbbbbwbdk',
              '.kbwbbbbbbbbdwdk.', '..kwbbbbbbdddwk..', '...kkdddddddkk...', '.....kkkkkkk.....'],
    'fballb': ['.....kkkkkkk.....', '...kkllllllbkk...', '..kwlllllllbbwk..', '.kbwbbbbbbbbbwbk.', 'kbbwbbbbbbbbbwbbk', 'kbbwbbbbbbbbbwbdk',
               '.kbwbwbwbwbbdwdk.', '..kwwwwwwwwddwk..', '...kkdwdwdwdkk...', '.....kkkkkkk.....'],
}

src = open('art/frames.js').read(); art = json.loads(src[src.index('{'):src.rindex('}') + 1])
old = Image.open('art/items.png').convert('RGBA'); frames = {k: v for k, v in art['items'].items() if k not in BALLS}
base = max(v[1] + v[3] for v in frames.values()) + 2  # right under the last kept frame, so a re-run replaces
sheet = Image.new('RGBA', (old.width, base + max(map(len, BALLS.values())))); sheet.paste(old.crop((0, 0, old.width, base)), (0, 0)); x = 0
for name, rows in BALLS.items():
    for j, row in enumerate(rows):
        assert len(row) == len(rows[0]), (name, j)
        for i, ch in enumerate(row):
            if ch != '.': sheet.putpixel((x + i, base + j), tuple(bytes.fromhex(PAL[ch][1:])) + (255,))
    w, h = len(rows[0]), len(rows); frames[name] = [x, base, w, h, (w + 1) // 2, h]; x += w + 2
sheet.save('art/items.png', optimize=True); art['items'] = frames
open('art/frames.js', 'w').write(src[:src.index('{')] + json.dumps(art) + src[src.rindex('}') + 1:])
