# shared helpers (import with: sys.path.insert(0, TOOLS); from lib import *)
import os, io, json, math, time, zipfile, urllib.request, urllib.error, ssl, threading
import numpy as np
from PIL import Image
import tifffile, pyproj
S='SCRATCH'; ME=S+'/st/st-levels'; UA='Mozilla/5.0 (compatible; terrain-research/1.0)'
LON0,LAT0=139.7671,35.6812; D2R=math.pi/180; E2=0.00669438002290
_s=math.sin(LAT0*D2R); _w=math.sqrt(1-E2*_s*_s); MX=6378137/_w*math.cos(LAT0*D2R)*D2R; MZ=6378137*(1-E2)/(_w**3)*D2R
def ll2w(lon,lat): return (np.asarray(lon)-LON0)*MX, -(np.asarray(lat)-LAT0)*MZ
def w2ll(x,z): return LON0+np.asarray(x)/MX, LAT0-np.asarray(z)/MZ
_fw=pyproj.Transformer.from_crs(6668,6677,always_xy=True); _bw=pyproj.Transformer.from_crs(6677,6668,always_xy=True)
def ll2p(lon,lat): return _fw.transform(lon,lat)      # -> E, N (plane IX, metres)
def p2ll(E,N): return _bw.transform(E,N)
def w2p(x,z): lon,lat=w2ll(x,z); return ll2p(lon,lat)
def p2w(E,N): lon,lat=p2ll(E,N); return ll2w(lon,lat)
_ctx=ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt') if os.path.exists('/root/.ccr/ca-bundle.crt') else ssl.create_default_context()
_sem=threading.Semaphore(4)
def http(url,tries=4,timeout=90,rng=None):
    for k in range(tries):
        try:
            with _sem:
                h={'User-Agent':UA}
                if rng: h['Range']='bytes=%d-%d'%rng
                with urllib.request.urlopen(urllib.request.Request(url,headers=h),timeout=timeout,context=_ctx) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code==404 or (e.code==403 and 's3.' in url): return None      # (S3 answers 403 for a missing object)
            if e.code in(429,503): time.sleep(20*(k+1))
            elif k==tries-1: raise
            else: time.sleep(1.5*(k+1))
        except Exception:
            if k==tries-1: raise
            time.sleep(1.5*(k+1))
    raise RuntimeError('gave up '+url)
def cached(url,f):
    if os.path.exists(f): return open(f,'rb').read()
    if os.path.exists(f+'.404'): return None
    b=http(url); os.makedirs(os.path.dirname(f),exist_ok=True)
    if b is None: open(f+'.404','w').close(); return None
    t=f+'.%d.tmp'%threading.get_ident(); open(t,'wb').write(b); os.replace(t,f); return b
# ---------------- laser scan ground grid 0.5 m
_idx=json.load(open(ME+'/data/sheets_grd50.json')) if os.path.exists(ME+'/data/sheets_grd50.json') else {'23ku':[],'tama':[]}
K23=set(_idx['23ku']); KT=set(_idx['tama'])
def sheet_of(E,N):
    r=int(math.floor((300000-N)/30000)); c=int(math.floor((E+160000)/40000)); nt=300000-r*30000; w=-160000+c*40000
    a=int((nt-N)//3000); b=int((E-w)//4000); n2=nt-a*3000; w2=w+b*4000; d=int((n2-N)//300); e=int((E-w2)//400)
    return '09%s%s%d%d%d%d'%(chr(65+r),chr(65+c),a,b,d,e)
def sheet_nw(name):
    r=ord(name[2])-65; c=ord(name[3])-65; a,b,d,e=[int(ch) for ch in name[4:8]]
    return -160000+c*40000+b*4000+e*400, 300000-r*30000-a*3000-d*300
def sheet_url(name,kind='grd50'):
    if name in K23: return 'https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/2024/dig/%s/%s.zip'%(kind,name)
    if name in KT: return 'https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/2023/dig/%s/%s.zip'%(kind,name)
    return None
def grid_from_zip(b):
    z=zipfile.ZipFile(io.BytesIO(b)); n=[i for i in z.namelist() if i.lower().endswith('.tif')][0]
    t=tifffile.TiffFile(io.BytesIO(z.read(n))); a=t.pages[0].asarray().astype(np.float32); tp=t.pages[0].tags[33922].value
    a[(a<-500)|(a>5000)]=np.nan; return a,(tp[3],tp[4])
def sheet(name):
    u=sheet_url(name)
    if not u: return None
    b=cached(u,ME+'/cache/grd50/'+name+'.zip')
    if b is None: return None
    a,tp=grid_from_zip(b); return a
def mosaic(E0,N0,E1,N1):
    """0.5 m ground grid of the box (plane IX). returns array [row from north, col], Ecentre of col 0, Ncentre of row 0"""
    E0=math.floor(E0*2)/2; N1=math.ceil(N1*2)/2; w=int(round((E1-E0)*2)); h=int(round((N1-N0)*2)); out=np.full((h,w),np.nan,np.float32)
    names=set()
    e=E0+0.01
    while True:
        n=N1-0.01
        while True:
            names.add(sheet_of(e,n))
            if n<=N0: break
            n=max(N0,n-300)
        if e>=E1: break
        e=min(E1,e+400)
    for nm in names:
        a=sheet(nm)
        if a is None: continue
        W,N=sheet_nw(nm); c0=int(round((W-E0)*2)); r0=int(round((N1-N)*2)); h2,w2=a.shape
        rr0=max(0,r0); rr1=min(h,r0+h2); cc0=max(0,c0); cc1=min(w,c0+w2)
        if rr1>rr0 and cc1>cc0: out[rr0:rr1,cc0:cc1]=a[rr0-r0:rr1-r0,cc0-c0:cc1-c0]
    return out,E0+0.25,N1-0.25
def bil(a,fr,fc):
    """bilinear sample of a at fractional row / col; NaN corners drop out"""
    fr=np.asarray(fr,float); fc=np.asarray(fc,float); r0=np.floor(fr).astype(int); c0=np.floor(fc).astype(int); tr=fr-r0; tc=fc-c0; H,W=a.shape
    s=np.zeros(fr.shape); w=np.zeros(fr.shape)
    for dr,dc,ww in((0,0,(1-tr)*(1-tc)),(0,1,(1-tr)*tc),(1,0,tr*(1-tc)),(1,1,tr*tc)):
        r=r0+dr; c=c0+dc; ok=(r>=0)&(r<H)&(c>=0)&(c<W); v=np.where(ok,a[np.clip(r,0,H-1),np.clip(c,0,W-1)],np.nan); g=np.isfinite(v); s+=np.where(g,v,0)*ww; w+=np.where(g,ww,0)
    return np.where(w>1e-6,s/np.maximum(w,1e-9),np.nan)
# ---------------- GSI elevation tiles
def gsi_file(layer,z,x,y):
    f='%s/terrain/cache/gsi/%s/%d/%d/%d.png'%(S,layer,z,x,y)
    if os.path.exists(f) or os.path.exists(f+'.404'): return f
    return '%s/cache/gsi/%s/%d/%d/%d.png'%(ME,layer,z,x,y)
gsi_n=[0]
def gsi(layer,z,x,y):
    f=gsi_file(layer,z,x,y); new=not(os.path.exists(f) or os.path.exists(f+'.404'))
    b=cached('https://cyberjapandata.gsi.go.jp/xyz/%s/%d/%d/%d.png'%(layer,z,x,y),f)
    if new: gsi_n[0]+=1
    if b is None: return None
    im=np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.int64); v=im[...,0]*65536+im[...,1]*256+im[...,2]
    return np.where(v==8388608,np.nan,np.where(v<8388608,v,v-16777216)*0.01).astype(np.float32)
_gm={}
def gsic(layer,z,x,y):
    k=(layer,z,x,y)
    if k not in _gm:
        if len(_gm)>400: _gm.clear()
        _gm[k]=gsi(layer,z,x,y)
    return _gm[k]
def lonX(lon,n): return (np.asarray(lon)+180)/360*n
def latY(lat,n): r=np.asarray(lat)*D2R; return (1-np.log(np.tan(r)+1/np.cos(r))/math.pi)/2*n
def gsi_win(layer,z,lon0,lat0,lon1,lat1,pad=2):
    """raster of a lon/lat box: array, global pixel col of [0,0], row of [0,0]"""
    n=2**z*256; i0=int(math.floor(lonX(lon0,n)))-pad; i1=int(math.ceil(lonX(lon1,n)))+pad; j0=int(math.floor(latY(lat1,n)))-pad; j1=int(math.ceil(latY(lat0,n)))+pad
    a=np.full((j1-j0,i1-i0),np.nan,np.float32)
    for tx in range(i0//256,(i1-1)//256+1):
        for ty in range(j0//256,(j1-1)//256+1):
            t=gsic(layer,z,tx,ty)
            if t is None: continue
            x0=max(i0,tx*256); x1=min(i1,tx*256+256); y0=max(j0,ty*256); y1=min(j1,ty*256+256)
            a[y0-j0:y1-j0,x0-i0:x1-i0]=t[y0-ty*256:y1-ty*256,x0-tx*256:x1-tx*256]
    return a,i0,j0
def gsi_sample(layer,z,lon,lat):
    lon=np.atleast_1d(np.asarray(lon,float)); lat=np.atleast_1d(np.asarray(lat,float)); n=2**z*256
    a,i0,j0=gsi_win(layer,z,lon.min(),lat.min(),lon.max(),lat.max()); return bil(a,latY(lat,n)-0.5-j0,lonX(lon,n)-0.5-i0)
def grd_sample(lon,lat,pad=3):
    lon=np.atleast_1d(np.asarray(lon,float)); lat=np.atleast_1d(np.asarray(lat,float)); E,N=ll2p(lon,lat); E=np.asarray(E); N=np.asarray(N)
    a,e0,n0=mosaic(E.min()-pad,N.min()-pad,E.max()+pad,N.max()+pad); return bil(a,(n0-N)*2,(E-e0)*2)
def log(s):
    open(ME+'/LOG.md','a').write('- '+time.strftime('%H:%M')+' '+s+'\n')
def gsi_pts(layer,z,lon,lat):
    """bilinear samples of scattered points, tile by tile (no big window); points at a tile border use the neighbours"""
    lon=np.asarray(lon,float).ravel(); lat=np.asarray(lat,float).ravel(); n=2**z*256; fx=lonX(lon,n)-0.5; fy=latY(lat,n)-0.5; x0=np.floor(fx).astype(int); y0=np.floor(fy).astype(int); tx=fx-x0; ty=fy-y0
    s=np.zeros(len(lon)); w=np.zeros(len(lon))
    for dy,dx,ww in((0,0,(1-ty)*(1-tx)),(0,1,(1-ty)*tx),(1,0,ty*(1-tx)),(1,1,ty*tx)):
        X=x0+dx; Y=y0+dy; key=(X//256)*1000000+(Y//256); o=np.argsort(key,kind='stable'); ks=key[o]; b=np.nonzero(np.r_[True,ks[1:]!=ks[:-1]])[0]; b=np.r_[b,len(ks)]
        for i in range(len(b)-1):
            j=o[b[i]:b[i+1]]; t=gsic(layer,z,int(X[j[0]]//256),int(Y[j[0]]//256))
            if t is None: continue
            v=t[Y[j]%256,X[j]%256]; g=np.isfinite(v); s[j]+=np.where(g,v,0)*ww[j]; w[j]+=np.where(g,ww[j],0)
    return np.where(w>1e-6,s/np.maximum(w,1e-9),np.nan)
