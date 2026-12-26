# A contact sheet of pictures: python3 -I sheet.py out.png cols scale file…   (a file "A|B" puts B right of A: before | after)
import sys
from PIL import Image
out, cols, sc = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]); fs = sys.argv[4:]
def load(f):
    parts = [Image.open(p).convert('RGB') for p in f.split('|')]
    w = sum(p.size[0] for p in parts); h = max(p.size[1] for p in parts); im = Image.new('RGB', (w + 4 * (len(parts) - 1), h), (255, 0, 0)); x = 0
    for p in parts: im.paste(p, (x, 0)); x += p.size[0] + 4
    return im
ims = [load(f) for f in fs]; w, h = ims[0].size; tw, th = int(w * sc), int(h * sc); rows = (len(ims) + cols - 1) // cols
sh = Image.new('RGB', (tw * cols + 6 * (cols - 1), th * rows + 6 * (rows - 1)), (10, 10, 10))
for k, im in enumerate(ims): sh.paste(im.resize((tw, th)), ((k % cols) * (tw + 6), (k // cols) * (th + 6)))
sh.save(out); print(sh.size)
