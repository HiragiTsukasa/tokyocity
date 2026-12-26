import sys,json
from PIL import Image,ImageDraw,ImageFont
import os,glob
A=os.path.dirname(os.path.abspath(__file__))+'/'; d=sys.argv[1]
T=[t for t in json.load(open(A+'targets.json')) if os.path.exists(d+'/'+t['name']+'.png')]
F=[]; ft=None
for s in range(0,len(T),12):
    S=Image.new('RGB',(1680,945))
    for i,t in enumerate(T[s:s+12]):
        im=Image.open(d+'/'+t['name']+'.png').convert('RGB').resize((420,315)); ImageDraw.Draw(im).text((4,2),t['name']+' '+(t['place'] if ft else '')+' %s h%s'%(t['size'],t['h']),fill=(255,0,0),font=ft); S.paste(im,(i%4*420,i//4*315))
    S.save(d+'/sheet_%02d.jpg'%(s//12),quality=82)
