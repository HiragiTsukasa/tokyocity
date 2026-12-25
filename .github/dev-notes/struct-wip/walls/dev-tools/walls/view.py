# picture of a place: hillshade of the 0.5 m grid + map + wall lines.   view.py x z size_m scale out.png [lines.json ...]
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys, json, zlib, struct, math, os, numpy as np
from PIL import Image, ImageDraw, ImageFont
ME=WD; LON0,LAT0=139.7671,35.6812; D2R=math.pi/180; E2=0.00669438002290; _s=math.sin(LAT0*D2R); _w=math.sqrt(1-E2*_s*_s); MX=6378137/_w*math.cos(LAT0*D2R)*D2R; MZ=6378137*(1-E2)/(_w**3)*D2R
def tile_at(x,z): lon=LON0+x/MX; lat=LAT0-z/MZ; r=lat*D2R; return int((lon+180)/360*16384), int((1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*16384)
def grid(tx,ty):
    b=open(ME+'/work/grid/%d_%d.g'%(tx,ty),'rb').read(); n=struct.unpack('<I',b[4:8])[0]; hd=json.loads(b[8:8+n]); w,h=hd['w'],hd['h']; lo=np.frombuffer(zlib.decompress(b[8+n:8+n+hd['lo']]),np.uint8); hi=np.frombuffer(zlib.decompress(b[8+n+hd['lo']:]),np.uint8)
    v=lo.astype(np.int32)|(hi.astype(np.int32)<<8); d=((v>>1)^-(v&1)).astype(np.int16).reshape(h,w); a=np.cumsum(np.cumsum(d,axis=0,dtype=np.int16),axis=1,dtype=np.int16); H=a.astype(np.float32)*hd['unit']+hd['off']; H[a==-32768]=np.nan; return hd,H
def rc(hd,x,z):
    a=(np.asarray(x,float)-hd['cx'])/1000; c=(np.asarray(z,float)-hd['cz'])/1000; q=lambda p:p[0]+p[1]*a+p[2]*c+p[3]*a*a+p[4]*a*c+p[5]*c*c; return q(hd['pr']),q(hd['pc'])
def bil(H,r,c):
    r0=np.clip(np.floor(r).astype(int),0,H.shape[0]-2); c0=np.clip(np.floor(c).astype(int),0,H.shape[1]-2); t=r-r0; s=c-c0; return (H[r0,c0]*(1-s)+H[r0,c0+1]*s)*(1-t)+(H[r0+1,c0]*(1-s)+H[r0+1,c0+1]*s)*t
def tiles_of(x0,z0,size):       # map tiles a window touches, the one with its middle first
    a=tile_at(x0+size/2,z0+size/2); (ax,ay),(bx,by)=tile_at(x0,z0),tile_at(x0+size,z0+size); return [a]+[(i,j) for j in range(ay,by+1) for i in range(ax,bx+1) if (i,j)!=a]
def shade(x0,z0,size,k):
    n=int(size*k); st=1/k; X,Z=np.meshgrid(x0+(np.arange(n)+.5)*st,z0+(np.arange(n)+.5)*st); h=np.full((n,n),np.nan); hd=H=None
    for t in tiles_of(x0,z0,size):
        if not os.path.exists(ME+'/work/grid/%d_%d.g'%t): continue
        a,G=grid(*t); r,c=rc(a,X,Z); v=bil(G,r,c); v[(r<0)|(c<0)|(r>G.shape[0]-1)|(c>G.shape[1]-1)]=np.nan; h=np.where(np.isnan(h),v,h)
        if hd is None: hd,H=a,G
    gz,gx=np.gradient(h,st); s=np.clip(0.72-0.35*gx-0.35*gz,0.05,1.35)/1.35; v=np.nan_to_num(s*170+70,nan=30); return hd,H,h,np.stack([v,v,v],-1)
def mapof(x0,z0,size):          # lines of work/map of all tiles of a window, each feature once
    seen=set()
    for t in tiles_of(x0,z0,size):
        f=ME+'/work/map/%d_%d.nd'%t
        if os.path.exists(f):
            for l in open(f):
                if l not in seen: seen.add(l); yield l
def main():
    x,z,size,k=[float(v) for v in sys.argv[1:5]]; out=sys.argv[5]; x0=x-size/2; z0=z-size/2; hd,H,h,rgb=shade(x0,z0,size,k); im=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)); ov=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(ov); P=lambda p:[((p[i]-x0)*k,(p[i+1]-z0)*k) for i in range(0,len(p),2)]
    if True:
        for l in mapof(x0,z0,size):
            o=json.loads(l); g=o['g']; q=g[0]
            if max(q[0::2])<x0 or min(q[0::2])>x0+size or max(q[1::2])<z0 or min(q[1::2])>z0+size: continue
            if o['t']=='b':
                for r in g:
                    if len(r)>=6: d.polygon(P(r),fill=(80,120,200,60),outline=(80,120,220,150))
            elif o['t']=='w' and not o.get('u'): 
                for r in g: d.line(P(r),fill=(230,200,60,170) if o['h'] not in('footway','path','steps','cycleway') else (120,220,90,170) if o['h']!='steps' else (255,90,255,200),width=2)
            elif o['t']=='r': 
                for r in g: d.line(P(r),fill=(0,0,0,200),width=2)
            elif o['t']=='f' and o['h'] in('wall','retaining_wall','fence','hedge','guard_rail'):
                for r in g: d.line(P(r),fill=(0,255,255,220) if 'wall' in o['h'] else (0,180,120,200),width=2)
    im=Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB'); d=ImageDraw.Draw(im)
    try: fo=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',11)
    except Exception: fo=ImageFont.load_default()
    for a in sys.argv[6:]:
        fn,_,opt=a.partition(':')
        for l in json.load(open(fn)):
            p=l['p']; xs=p[0::2]; zs=p[1::2]
            if max(xs)<x0 or min(xs)>x0+size or max(zs)<z0 or min(zs)>z0+size: continue
            col=tuple(l.get('col') or ((255,60,40) if l.get('H',2)>=2 else (255,150,0) if l.get('H',2)>=1 else (90,150,255))); q=P(p); d.line(q,fill=col,width=2 if 'thin' not in opt else 1)
            if 'dots' in opt:
                for a_,b_ in q: d.ellipse([a_-2,b_-2,a_+2,b_+2],outline=col)
            m=len(q)//2; (ax,ay),(bx,by)=q[m-1],q[m]; L=math.hypot(bx-ax,by-ay) or 1; mx=(ax+bx)/2; my=(ay+by)/2
            if 'tick' in opt: d.line([(mx,my),(mx+(by-ay)/L*6,my-(bx-ax)/L*6)],fill=col,width=1)
            if l.get('s'): d.text((mx+3,my+2),str(l['s']),fill=(255,255,0),font=fo)
            for o in l.get('dots',[]): a_,b_=(o[0]-x0)*k,(o[1]-z0)*k; d.ellipse([a_-3,b_-3,a_+3,b_+3],fill=tuple(o[2]) if len(o)>2 else (0,255,0))
    im.save(out); print(out,im.size,'tile',hd['tile'],'h',round(float(np.nanmin(h)),1),round(float(np.nanmax(h)),1))
if __name__=='__main__': main()
