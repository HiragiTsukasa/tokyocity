import json, sys
from PIL import Image, ImageDraw
J=json.load(open(sys.argv[1])); S=900; k=S/(2*J['R'])
P=lambda x,z:((x-J['x']+J['R'])*k,(z-J['z']+J['R'])*k)
im=Image.new('RGB',(S,S),(236,232,220)); d=ImageDraw.Draw(im,'RGBA')
pts=lambda p:[P(p[i],p[i+1]) for i in range(0,len(p),2)]
for o in J['own']: d.polygon(pts(o['p']),fill=(90,140,200,120),outline=(30,60,140,255))
for o in J['ch']: d.polygon(pts(o['p']),fill=(60,180,140,110),outline=(20,110,80,255))
for x in J['cells'][0]: a=P(x,J['z']); d.line([(a[0],0),(a[0],S)],fill=(150,150,150,255))
for z in J['cells'][1]: a=P(J['x'],z); d.line([(0,a[1]),(S,a[1])],fill=(150,150,150,255))
col={0:(90,90,90),1:(120,80,40),2:(120,100,20),3:(200,140,0),4:(220,190,60),5:(0,200,220),6:(230,0,160),7:(200,30,30)}
for s in J['sh']:
    q=pts(s['p']); d.line(q,fill=col.get(s['f'],(0,0,0))+(255,),width=5 if s['f']!=6 else 3)
    m=q[len(q)//2]; lv=s['lv'][len(s['lv'])//2]; t='b%d %.2f'%(s['b'],lv)+(' ^%.2f'%s['top'][len(s['top'])//2] if s['top'] else '')
    if 0<=m[0]<S and 0<=m[1]<S: d.text((m[0]+4,m[1]+2),t,fill=(0,0,0,255))
for o in J['ch']:
    n=len(o['y']); 
    for i in range(n):
        a=P(o['p'][i*2],o['p'][i*2+1]); 
        if 0<=a[0]<S and 0<=a[1]<S: d.text((a[0]+3,a[1]-12),'c%d %.2f'%(o['b'],o['y'][i]),fill=(0,90,60,255))
d.line([(S/2-8,S/2),(S/2+8,S/2)],fill=(255,0,255,255),width=2); d.line([(S/2,S/2-8),(S/2,S/2+8)],fill=(255,0,255,255),width=2)
im.save(sys.argv[2])
