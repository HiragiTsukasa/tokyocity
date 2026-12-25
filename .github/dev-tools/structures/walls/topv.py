# topv.py out.png ids [margin in stations] [pkl]: top view in the frame of the main track of platforms: along the track (3 px per m) and across (-14 .. 16 m, 6 px per m); green floor at platform height, red lower, orange 0.3 to 2.2 m, blue canopy; outlines of roofs and buildings of the map (violet), box = platform
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *
from PIL import Image,ImageDraw,ImageFont
out=sys.argv[1]; ids=sys.argv[2].split(','); B=int(sys.argv[3]) if len(sys.argv)>3 else 60; pk=sys.argv[4] if len(sys.argv)>4 else 'st2d'
P,T=pickle.load(open(ME+'work/%s.pkl'%pk,'rb')); by={p['id']:p for p in P}; O={o['id']:o for o in json.load(open(ME+'work/st6.json'))}; SX=3; SY=6; U0,U1=-14,16; st2.TRK=Tr(T)
R=[]
for l in open(ME+'work/osm/station.ndjson'):
    o=json.loads(l)
    if 'p' in o and len(o['p'])>=8 and 'building' in o['k']: q=W(o['p']); R.append((o['k']['building'],q,q.min(0),q.max(0)))
try: font=ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf',13)
except OSError: font=ImageFont.load_default()
ims=[]
for i in ids:
    if i.startswith('t'): # t<index of the track or c+chain>:<lo>:<hi>:<+ or ->
        w=i[1:].split(':'); lo,hi=int(w[1]),int(w[2]); k=int(w[0]) if w[0][0]!='c' else next(k for k,t in enumerate(T) if t['id']==int(w[0][1:]) and len(t['X'])>hi); p=dict(id=0,how='track %d'%k,S=[dict(t=k,s=1 if w[3]=='+' else -1,lo=lo,hi=hi,n=hi-lo+1,kind=kindof(T[k]))],main=0,shape=[]); by[0]=p; i=0
    else: i=int(i)
    p=by[i]
    if 'S' not in p: print('no S',i); continue
    a=p['S'][p['main']]; t=T[a['t']]; n=len(t['X']); i0,i1=max(0,a['lo']-B),min(n-1,a['hi']+B); X=t['X'][i0:i1+1]; Z=t['Z'][i0:i1+1]; W_=(i1-i0+1)*2*SX; H=(U1-U0)*SY+18; im=Image.new('RGB',(W_,H),'white'); D=ImageDraw.Draw(im); py=lambda u:18+(u-U0)*SY; px=lambda f:(f-i0)*2*SX
    bx=(X.min()-20,Z.min()-20,X.max()+20,Z.max()+20); q=points(bx); y=t['Y']+H0[a['kind']]
    if len(q):
        ii,sd,dd,ov=foot(t,q[:,0],q[:,1],i0,i1); k=~ov; u=sd[k]*a['s']; f=ii[k]; r=q[k,2]-np.interp(f,np.arange(n),y); m=(u>U0)&(u<U1); u,f,r=u[m],f[m],r[m]
        for w,c in (((r>7),(215,215,215)),((r<-3),(230,230,230)),((r>2.2)&(r<=7),(120,150,255)),((r<-.45)&(r>=-3),(240,120,100)),((r>.3)&(r<=2.2),(250,180,60)),((np.abs(r)<=.25),(0,150,60))):
            xx=px(f[w]).astype(int); yy=py(u[w]).astype(int); D.point(list(zip(xx.tolist(),yy.tolist())),fill=c)
    def poly(g,c,w=1):
        ii,sd,dd,ov=foot(t,g[:,0],g[:,1],i0,i1); v=[(float(px(a_)),float(py(b_*a['s']))) for a_,b_ in zip(ii,sd)]
        if all(ov): return
        D.line(v+v[:1],fill=c,width=w)
    for kd,g,mn,mx_ in R:
        if mn[0]>bx[2] or mx_[0]<bx[0] or mn[1]>bx[3] or mx_[1]<bx[1]: continue
        # densify
        s=[]; g2=np.concatenate([g,g[:1]])
        for a_,b_ in zip(g2[:-1],g2[1:]): m=max(1,int(np.hypot(*(b_-a_))/4)); s+= [a_+(b_-a_)*h/m for h in range(m)]
        poly(np.array(s),(170,60,200) if kd=='roof' else (120,90,60))
    for j,o in enumerate(T):
        m=(o['X']>bx[0])&(o['X']<bx[2])&(o['Z']>bx[1])&(o['Z']<bx[3])
        if m.sum()<2: continue
        ii,sd,dd,ov=foot(t,o['X'][m],o['Z'][m],i0,i1); yy=o['Y'][m]; v=[(float(px(a_)),float(py(b_*a['s']))) for a_,b_,c_,d_ in zip(ii,sd,ov,yy) if not c_ and abs(d_-float(np.interp(a_,np.arange(n),t['Y'])))<3]
        for a_,b_ in zip(v[:-1],v[1:]):
            if abs(a_[0]-b_[0])<40: D.line([a_,b_],fill=(200,0,0) if j==a['t'] else (120,0,0),width=2 if j==a['t'] else 1)
    for s in p['shape']:
        g=np.asarray(s['P']); poly(g,(0,0,0),1)
    for f in range((i0//25+1)*25,i1,25): D.line((px(f),18,px(f),23),fill=(0,0,0)); D.text((px(f)+2,16),str(f),fill=(90,90,90),font=font)
    D.text((4,1),'%s %d %s track %s %s  lo %d hi %d = %d m, width %.1f'%(O[i]['name'] if i in O else '?',i,p.get('how',''),t['id'],'+' if a['s']>0 else '-',a['lo'],a['hi'],a['n']*2,sum(Polygon(s['P']).area for s in p['shape'])/max(1,a['n']*2)),fill=(0,0,0),font=font); ims.append(im)
W_=max(i.width for i in ims); I=Image.new('RGB',(W_,sum(i.height+6 for i in ims)),(120,120,120)); y=0
for i in ims: I.paste(i,(0,y)); y+=i.height+6
I.save(out); print(I.size)
