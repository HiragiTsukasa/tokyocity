# 0.5 m ground grid (Tokyo laser scan, grd50 sheets) of whole z14 map tiles -> work/grid/<x>_<y>.g   (input of every later step)
#   nice -n 15 $PY -I -B tools/grids.py            the 393 tiles that have wall lines (st-levels/walls_all)
#   nice -n 15 $PY -I -B tools/grids.py 14550_6450 only this one
# file: 'TWG2', uint32 header length, JSON header, two zlib streams (low bytes, high bytes; lengths lo, hi) of the uint16 array: zigzag of the
# second difference (modulo 65536) of int16 values = (height - off) / unit (0.02 m), -32768 = no data. Header: E0,N1 plane IX of the outer corner, w,h, off, px/pz = polynomials (x,z) -> column / row (pixel centres are whole numbers)
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys, os, json, math, zlib, struct, time, io, zipfile, threading
sys.path.insert(0,(ST+'/st-levels/tools'))
from lib import *
from concurrent.futures import ThreadPoolExecutor
ME2=WD; OUT=os.environ.get('GRID',ME2+'/work/grid/'); SH=ME2+'/work/sheets/'; PAD=22; dl=[0,0]; os.makedirs(SH,exist_ok=True); os.makedirs(OUT,exist_ok=True)
def corner(x,y): n=2**14; lon=x/n*360-180; lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n)))); a,b=ll2w(lon,lat); return float(a),float(b)
TWO=K23&KT    # 85 sheets on the border between the wards and Tama are in both surveys, each cut at the border: both parts are needed (lib.py sheet_url knows only the one of the wards)
def get(n):
    g=one(n,n,sheet_url(n))
    if n not in TWO: return g
    t=one(n,n+'_T',sheet_url(n).replace('/2024/','/2023/')); a=np.full((600,800),np.nan,np.float32)
    for s in (t,g): # the part of the wards last: it is a year newer
        if s is None: continue
        b,ca,ra=s; o=a[ra:ra+b.shape[0],ca:ca+b.shape[1]]; b=b[:o.shape[0],:o.shape[1]]; m=np.isfinite(b); o[m]=b[m]
    return a,0,0
def one(n,file,u): # a sheet: heights in cm, column and row of its first cell in the full 800 x 600 sheet. Sheets at the edge of the survey are cut to the part with data; the tie point says where that part lies (middle of the first cell in some files, its corner in others: floor() is right for both)
    b=None
    for f in (ME+'/cache/grd50/'+file+'.zip',ME+'/cache/bake/'+file+'.zip',SH+file+'.zip'):
        if os.path.exists(f): b=open(f,'rb').read(); break
    if b is None:
        if not u or os.path.exists(SH+file+'.404'): return None
        b=http(u)
        if b is None: open(SH+file+'.404','w').close(); return None
        dl[0]+=1; dl[1]+=len(b); t=SH+file+'.tmp%d'%threading.get_ident(); open(t,'wb').write(b); os.replace(t,SH+file+'.zip')
    try: a,(e,m)=grid_from_zip(b); w0,n1=sheet_nw(n); return np.round(a*100),math.floor((e-w0)*2+0.01),math.floor((n1-m)*2+0.01)
    except Exception as e: print('bad sheet',n,repr(e)[:80],flush=True); return None
def read(f): # a finished grid: header, int16 array (height = value * unit + off, -32768 = no data)
    b=open(f,'rb').read(); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); lo=np.frombuffer(zlib.decompress(b[8+n:8+n+h['lo']]),np.uint8).astype(np.uint16); hi=np.frombuffer(zlib.decompress(b[8+n+h['lo']:8+n+h['lo']+h['hi']]),np.uint8).astype(np.uint16)
    v=(lo|(hi<<8)).reshape(h['h'],h['w']); d=((v>>1)^(np.uint16(0)-(v&1))).astype(np.uint16); return h,np.cumsum(np.cumsum(d,0,dtype=np.uint16),1,dtype=np.uint16).astype(np.int16)
used={}; CUT=set()      # CUT: tiles with a sheet that does not begin at its north-west corner: the wall lines of st-levels are wrong there (rebake.py)
def poly(ox,oz,ex,ez,E0,N1):
    X,Z=np.meshgrid(np.linspace(ox-30,ex+30,9),np.linspace(oz-30,ez+30,9)); X=X.ravel(); Z=Z.ravel(); E,N=w2p(X,Z); cx=(ox+ex)/2; cz=(oz+ez)/2; u=(X-cx)/1000; v=(Z-cz)/1000
    A=np.column_stack([np.ones_like(u),u,v,u*u,u*v,v*v]); c=(np.asarray(E)-E0-0.25)*2; r=(N1-0.25-np.asarray(N))*2; pc=np.linalg.lstsq(A,c,rcond=None)[0]; pr=np.linalg.lstsq(A,r,rcond=None)[0]
    return cx,cz,pc,pr,max(np.abs(A@pc-c).max(),np.abs(A@pr-r).max())
def tile(x,y,no):
    f=OUT+'%d_%d.g'%(x,y); t0=time.time(); ox,oz=corner(x,y); ex,ez=corner(x+1,y+1); E,N=w2p(np.array([ox,ex,ox,ex]),np.array([oz,oz,ez,ez])); E0=math.floor(E.min()-PAD); E1=math.ceil(E.max()+PAD); N0=math.floor(N.min()-PAD); N1=math.ceil(N.max()+PAD)
    names=sorted({sheet_of(e,n) for e in list(np.arange(E0+.01,E1,200))+[E1-.01] for n in list(np.arange(N0+.01,N1,150))+[N1-.01]}); names=[n for n in names if sheet_url(n)]
    with ThreadPoolExecutor(4) as ex_: G=dict(zip(names,ex_.map(get,names)))
    for n in names: used[n]=no
    t1=time.time(); h=np.full(((N1-N0)*2,(E1-E0)*2),np.nan,np.float32)
    for n,g in G.items():
        if g is None: continue
        a,ca,ra=g; w0,n1=sheet_nw(n); c0=int(round((w0-E0)*2))+ca; r0=int(round((N1-n1)*2))+ra; r1=max(0,r0); c1=max(0,c0); r2=min(h.shape[0],r0+a.shape[0]); c2=min(h.shape[1],c0+a.shape[1])
        if r2>r1 and c2>c1: b=a[r1-r0:r2-r0,c1-c0:c2-c0]; q=h[r1:r2,c1:c2]; m=np.isfinite(b); q[m]=b[m]
        if ca or ra or n in TWO: CUT.add('%d_%d'%(x,y))
    G=None; ok=np.isfinite(h); off=int(math.floor(np.nanmin(h)/100)) if ok.any() else 0; top=float(np.nanmax(h))/100 if ok.any() else 0
    q=np.where(ok,np.round((h-off*100)/2),-32768); q=np.clip(q,-32768,32767).astype(np.int16); a=q.astype(np.uint16); d=a.copy(); d[:,1:]-=a[:,:-1]; d[1:,:]=d[1:,:]-np.concatenate([a[:-1,:1],a[:-1,1:]-a[:-1,:-1]],1)
    s=d.astype(np.int16).astype(np.int32); s=((s<<1)^(s>>31)).astype(np.uint16); lo=zlib.compress((s&255).astype(np.uint8).tobytes(),5); hi=zlib.compress((s>>8).astype(np.uint8).tobytes(),5)
    cx,cz,pc,pr,err=poly(ox,oz,ex,ez,E0,N1); hd=json.dumps(dict(tile=[x,y],x0=ox,z0=oz,x1=ex,z1=ez,E0=E0,N1=N1,w=h.shape[1],h=h.shape[0],off=off,unit=0.02,lo=len(lo),hi=len(hi),cx=cx,cz=cz,pc=list(map(float,pc)),pr=list(map(float,pr)),miss=round(float(1-ok.mean()),4),crop=2,whole=1)).encode()
    b=lo+hi; t=f+'.tmp'; o=open(t,'wb'); o.write(b'TWG2'+struct.pack('<I',len(hd))+hd+b); o.close(); os.replace(t,f)
    print(json.dumps(dict(tile='%d_%d'%(x,y),sheets=len(names),miss=round(float(1-ok.mean()),3),mb=round(len(b)/1e6,2),off=off,top=round(top,1),err=round(float(err),4),load=round(t1-t0,1),work=round(time.time()-t1,1),dl=dl[0],dlmb=round(dl[1]/1e6))),flush=True)
if __name__=='__main__':
    T=[tuple(int(v) for v in a.split('_')) for a in sys.argv[1:]] or [tuple(int(v) for v in f[:-4].split('_')) for f in os.listdir(ME+'/walls_all') if f.endswith('.bin')]
    for no,(x,y) in enumerate(sorted(T,key=lambda t:(t[1],t[0]))):
        if os.path.exists(OUT+'%d_%d.g'%(x,y)): continue
        try: tile(x,y,no)
        except Exception as e: print('failed',x,y,repr(e)[:300],flush=True)
        for n,k in list(used.items()):
            if no-k>45:
                for q in (n+'.zip',n+'_T.zip'):
                    if os.path.exists(SH+q): os.remove(SH+q)
                del used[n]
    if not sys.argv[1:]: f=ME2+'/work/crop_tiles.json'; old=set(json.load(open(f))) if os.path.exists(f) else set(); json.dump(sorted(old|CUT),open(f,'w'))
    print('done',flush=True)
