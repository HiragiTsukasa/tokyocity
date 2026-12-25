# contact sheet with captions: sheet.py out.jpg cols width img…
import sys, os
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
names = sys.argv[4:]; ims = [Image.open(n).convert('RGB') for n in names]
h = int(w * ims[0].height / ims[0].width); rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w, rows * h)); D = ImageDraw.Draw(S)
for i, im in enumerate(ims):
    x, y = (i % cols) * w, (i // cols) * h
    S.paste(im.resize((w, h), Image.LANCZOS), (x, y))
    t = os.path.basename(names[i])[:-4]; D.rectangle([x, y, x + 7 * len(t) + 8, y + 14], fill=(0, 0, 0)); D.text((x + 4, y + 1), t, fill=(255, 255, 0))
S.save(out, quality=90)
