# contact sheet: sheet.py out.jpg cols width img…
import sys
from PIL import Image
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); d='/tmp/claude-0/s/543019230490/scratchpad/tw/shots/'
ims=[Image.open(n if n.startswith('/') else d+n).convert('RGB') for n in sys.argv[4:]]
h=int(w*ims[0].height/ims[0].width); rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(cols*w,rows*h))
for i,im in enumerate(ims): S.paste(im.resize((w,h)),((i%cols)*w,(i//cols)*h))
S.save(d+out,quality=88)
