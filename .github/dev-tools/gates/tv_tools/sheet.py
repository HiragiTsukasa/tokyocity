# sheet.py out.jpg cols width img…  : contact sheet with names
import sys
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fs = sys.argv[4:]
ims = []
for f in fs:
    try: im = Image.open(f).convert('RGB')
    except Exception as e: print('missing', f); continue
    ims.append((f, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)))
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
H = sum(max(i.height for _, i in r) + 16 for r in rows); S = Image.new('RGB', (cols * (w + 6), H), (20, 20, 20)); d = ImageDraw.Draw(S); y = 0
for r in rows:
    x = 0
    for f, i in r: d.text((x + 3, y + 2), f.split('/')[-1][:60], fill=(255, 255, 90)); S.paste(i, (x, y + 16)); x += w + 6
    y += max(i.height for _, i in r) + 16
S.save(out, quality=88); print(out, S.size)
