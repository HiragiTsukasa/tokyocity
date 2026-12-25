# contact sheets: python -I sheet.py folder out.png name name ...    one column per view, one line per place, the name on it
import sys
from PIL import Image, ImageDraw
d, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
import os
W, H = 780, 440; cols = int(os.environ.get('COLS', 2)); pics = []
for n in names:
    i = 1
    while os.path.exists(f'{d}/{n}_{i}.png'): pics.append((f'{n} {i}', f'{d}/{n}_{i}.png')); i += 1
rows = (len(pics) + cols - 1) // cols; S = Image.new('RGB', (W * cols, H * rows), 'white'); D = ImageDraw.Draw(S)
for k, (t, f) in enumerate(pics):
    x, y = k % cols * W, k // cols * H; S.paste(Image.open(f).convert('RGB').resize((W, H)), (x, y)); D.rectangle([x, y, x + 9 * len(t) + 8, y + 16], fill='white'); D.text((x + 4, y + 3), t, fill='black')
S.save(out)
