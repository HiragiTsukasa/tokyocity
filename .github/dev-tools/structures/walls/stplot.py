# picture of the platforms of a station: top view and cross sections with the points of the scan.   node stexport.mjs NAME | stplot.py out.png
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *; from PIL import Image, ImageDraw, ImageFont
P=json.load(sys.stdin); F_='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'; import glob
fo=[f for f in glob.glob('/usr/share/fonts/**/*',recursive=True) if any(k in f.lower() for k in('ipag','notosanscjk','gothic','wqy')) and f.endswith(('ttf','ttc','otf'))]; font=ImageFont.truetype(fo[0],13) if fo else ImageFont.load_default()
if not P: print('no platform'); sys.exit()
b=[min(min(r['x']) for p in P for r in p['rings']),min(min(r['z']) for p in P for r in p['rings']),max(max(r['x']) for p in P for r in p['rings']),max(max(r['z']) for p in P for r in p['rings'])]; b=[b[0]-14,b[1]-14,b[2]+14,b[3]+14]; w,h=b[2]-b[0],b[3]-b[1]; k=min(1400/w,900/h,5); W_=int(w*k); H_=int(h*k)
q=points(b); im=Image.new('RGB',(max(W_,1000),H_+40+190*((len(P)+0))),(255,255,255)); d=ImageDraw.Draw(im); T=lambda x,z:((x-b[0])*k,(z-b[1])*k)
if len(q):
    # height of points relative to the mean platform level
    y0=np.median([v for p in P for v in p['base']['y']]); r=q[:,2]-y0; o=np.argsort(r); lo,hi=np.percentile(r,[2,98])
    for x,z,v in zip(q[o,0],q[o,1],r[o]):
        c=(205,205,205) if abs(v)<0.4 else (150,170,215) if v<-0.4 else (240,190,120) if v<7.5 else (190,150,200); X,Y=T(x,z); d.point((X,Y),fill=c); d.point((X+1,Y),fill=c)
for p in P:
    for r in p['roofs']:
        s=np.array(r['s']).reshape(len(r['s']),-1,3)
        for j in range(s.shape[1]): d.line([T(a[0],a[2]) for a in s[:,j]],fill=(230,120,0) if j in(0,s.shape[1]-1) else (250,200,120))
        for a in (s[0],s[-1]): d.line([T(c[0],c[2]) for c in a],fill=(230,120,0))
    for r in p['rings']: L=[T(x,z) for x,z in zip(r['x'],r['z'])]; d.line(L+[L[0]],fill=(0,0,0),width=1)
    for e in p['edges']: d.line([T(x,z) for x,z in zip(e['x'],e['z'])],fill=(210,0,0),width=3)
    for e in p['tact']: d.line([T(x,z) for x,z in zip(e['x'],e['z'])],fill=(200,180,0),width=1)
    m=len(p['base']['x'])//2; X,Y=T(p['base']['x'][m],p['base']['z'][m]); d.text((X+4,Y),(p['ref'] or '?')+('*' if p['made'] else ''),fill=(0,0,160),font=font)
y=H_+20
for p in P:
    st=''.join('?Rrmsbo'[c] for c in p['states']); d.text((4,y-4),f"{p['name']} {p['ref']} {p['kind']} id {p['id']} L {p['length']:.0f} y {p['base']['y'][0]:.1f}..{p['base']['y'][-1]:.1f} made {p['made']} seen {p['measured']} tracks "+' | '.join(f"{t['line'][:14]} {t['side']} door{t['door']}" for t in p['tracks'])+'  '+st,fill=(0,0,0),font=font)
    for j,a in enumerate(p['at']):
        ox=10+j*245; oy=y+130; s=8
        if len(q):
            dx=q[:,0]-a['x']; dz=q[:,1]-a['z']; u=dx*a['nx']+dz*a['nz']; v=dx*(-a['nz'])+dz*a['nx']; m=(np.abs(v)<4)&(u>-6)&(u<a['b']+8); 
            for uu,hh in zip(u[m],q[m,2]-a['y']):
                if -4<hh<13: X=ox+(uu+6)*s; Y=oy-hh*s; d.point((X,Y),fill=(60,60,200)); d.point((X+1,Y),fill=(60,60,200))
        d.line([(ox+(a['a']+6)*s,oy+9),(ox+(a['a']+6)*s,oy),(ox+(a['b']+6)*s,oy),(ox+(a['b']+6)*s,oy+9)],fill=(200,0,0))
        for r in p['roofs']:
            if r['v0']<=a['v']<=r['v1']:
                L=[]
                for uu,hh in zip(r['u'],r['h']): U=a['a']+uu if uu<=r['w']/2 else a['b']+uu-r['w']; L.append((ox+(U+6)*s,oy-hh*s))
                d.line(L,fill=(230,120,0),width=2)
    y+=190
im.save(sys.argv[1]); print(im.size,len(P),'platforms')
