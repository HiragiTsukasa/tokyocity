import sys
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fs = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in fs]
ims = [i.resize((w, round(i.height * w / i.width))) for i in ims]
h = max(i.height for i in ims); rows = (len(ims) + cols - 1) // cols
s = Image.new('RGB', (w * cols, h * rows))
d = ImageDraw.Draw(s)
for k, i in enumerate(ims):
    s.paste(i, ((k % cols) * w, (k // cols) * h)); d.text(((k % cols) * w + 6, (k // cols) * h + h - 14), fs[k].split('/')[-1], fill=(255, 0, 0))
s.save(out, quality=88)
