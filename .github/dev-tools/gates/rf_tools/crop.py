# crop.py in.png x0 y0 x1 y1 scale out.png
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); b = tuple(int(v) for v in sys.argv[2:6]); s = float(sys.argv[6])
c = im.crop(b); c = c.resize((int(c.width * s), int(c.height * s)), Image.NEAREST if s >= 3 else Image.LANCZOS); c.save(sys.argv[7])
