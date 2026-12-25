import sys
from PIL import Image
out=sys.argv[1]; fs=sys.argv[2:]; w=640
ims=[Image.open(f).convert('RGB') for f in fs]; ims=[i.resize((w,int(i.height*w/i.width))) for i in ims]
c=2 if len(ims)<=4 else 3; h=max(i.height for i in ims); r=-(-len(ims)//c)
W=Image.new('RGB',(c*w,r*h))
for k,i in enumerate(ims): W.paste(i,((k%c)*w,(k//c)*h))
W.save(out,quality=88)
