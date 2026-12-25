import sys, glob
from PIL import Image
import numpy as np
for f in sorted(sys.argv[1:]):
    a = np.asarray(Image.open(f).convert('RGB')).astype(int)
    b = (a.max(axis=2) <= 2)
    print(f"{100*b.mean():6.2f} % black  {f.split('/')[-1]}")
