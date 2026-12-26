import sys
from PIL import Image,ImageDraw
o=sys.argv[1];n=int(sys.argv[2]);F=sys.argv[3:];I=[Image.open(f).convert('RGB') for f in F];w=760;T=[i.resize((w,int(i.height*w/i.width))) for i in I];h=max(t.height for t in T);R=(len(T)+n-1)//n;S=Image.new('RGB',(w*n,h*R))
for k,t in enumerate(T):S.paste(t,(k%n*w,k//n*h));ImageDraw.Draw(S).text((k%n*w+5,k//n*h+5),F[k].split('/')[-1],fill=(255,0,0))
S.save(o)
