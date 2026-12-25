import sys
from PIL import Image
out=sys.argv[1]; fs=sys.argv[2:]
ims=[Image.open(f) for f in fs]
w=sum(i.width for i in ims)+8*(len(ims)-1); h=max(i.height for i in ims)
s=Image.new('RGB',(w,h),'#ff00ff'); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+8
s.save(out)
