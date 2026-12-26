import sys
from PIL import Image
o,c,*f=sys.argv[1:]; c=int(c); ims=[Image.open(x).convert('RGB') for x in f]; w=1600//c; ims=[i.resize((w,int(i.height*w/i.width))) for i in ims]; h=max(i.height for i in ims)
W=Image.new('RGB',(c*(w+4),((len(ims)+c-1)//c)*(h+4)))
for k,i in enumerate(ims): W.paste(i,((k%c)*(w+4),(k//c)*(h+4)))
W.save(o)
