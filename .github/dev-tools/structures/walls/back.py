# stations: where the back of a side platform lies when the map has no outline of it (used by st2d.py): roofs and station buildings of the map that begin at the platform, floor and canopy in the scan
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *
from scipy.ndimage import median_filter,uniform_filter1d
B_=[]
for l in open(ME+'work/osm/station.ndjson'):
    o=json.loads(l)
    if 'p' in o and len(o['p'])>=8 and o['k'].get('building') in('roof','train_station','canopy','public','yes'):
        g=Polygon(W(o['p'])).buffer(0)
        if g.area>15: B_.append(g)
BT=shapely.STRtree(B_); MEAN=4.5      # mean width of the side platforms whose outline the map has: 4.56 m, half of them between 3.5 and 5.8
def back(t,s,lo,hi,kind): # width behind the edge at the stations lo..hi, and how it was found
    e=D0[kind]; i=np.arange(lo,hi+1); X=t['X'][i]; Z=t['Z'][i]; nx=t['uz'][i]*s; nz=-t['ux'][i]*s; n=len(i); roof=np.full(n,np.nan); sg=shapely.linestrings(np.stack([np.stack([X+nx*(e-1),Z+nz*(e-1)],1),np.stack([X+nx*(e+14),Z+nz*(e+14)],1)],1))
    for h,j in BT.query(sg,predicate='intersects').T.tolist():
        w=sg[h].intersection(B_[j])
        for q in getattr(w,'geoms',[w]):
            if q.length<1.5: continue
            c=shapely.get_coordinates(q); u=(c[:,0]-X[h])*nx[h]+(c[:,1]-Z[h])*nz[h]-e
            if u.min()<1.6 and 1.8<=u.max()<=7.0: roof[h]=np.nanmax([roof[h],u.max()])
    q=points((X.min()-12,Z.min()-12,X.max()+12,Z.max()+12)); fl=np.full(n,np.nan); can=np.full(n,np.nan)
    if len(q)>200:
        ii,sd,dd,ov=foot(t,q[:,0],q[:,1],lo,hi); k=~ov; u=sd[k]*s-e; f=ii[k]-lo; r=q[k,2]-np.interp(ii[k],np.arange(len(t['X'])),t['Y'])-H0[kind]; m=(u>-.5)&(u<10); u,f,r=u[m],f[m],r[m]; b=np.floor((u+.5)/.25).astype(int); N=42; c=np.clip(np.round(f).astype(int),0,n-1)
        def grid(w): return (np.bincount(c[w]*N+b[w],minlength=n*N)[:n*N].reshape(n,N)>0).astype(float)
        F=uniform_filter1d(grid(np.abs(r)<.22),7,axis=0,mode='nearest'); C=uniform_filter1d(grid((r>2.2)&(r<7)),7,axis=0,mode='nearest')
        def outer(A,lim): # end of the run that begins within 2 m of the edge, gaps up to 0.75 m
            v=np.full(n,np.nan)
            for h in range(n):
                on=np.nonzero(A[h]>=lim)[0]; on=on[on>=2]
                if not len(on) or on[0]>10: continue
                last=on[0]
                for a in on[1:]:
                    if a-last>3: break
                    last=a
                v[h]=(last+1)*.25-.5
            return v
        fl=outer(F,.28); can=outer(C,.55)-.6; fl[fl<1.4]=np.nan; can[can<1.4]=np.nan
    w=np.where(np.isfinite(roof),roof-.2,np.where(np.isfinite(fl)&(np.nan_to_num(fl)>=np.nan_to_num(can)-.3),fl+.1,can)); how=np.where(np.isfinite(roof),'roof',np.where(np.isfinite(w),'scan','none')); w=np.minimum(w,7.0); return w,how,roof,fl,can
def smooth(w,how):
    n=len(w); k=np.isfinite(w)
    if k.sum()<max(4,.15*n): return np.full(n,MEAN),'mean'
    md=float(np.median(w[k])); v=np.where(np.array(how)=='roof',w,MEAN+.6*(w-MEAN)); v=np.where(k,v,MEAN+.6*(md-MEAN)); v=median_filter(v,11,mode='nearest'); return np.clip(uniform_filter1d(v,9,mode='nearest'),1.8,7.0),'measured'
if __name__=='__main__':
    P,T=pickle.load(open(ME+'work/st2d.pkl','rb')); st2.TRK=Tr(T); R=[]
    for p in P:
        if 'S' not in p or len(p['S'])!=1 or p['g'].geom_type=='LineString' or p['S'][0]['kind'] in('tram','setagaya','funicular') or p['id']<0: continue
        a=p['S'][0]; t=T[a['t']]; w,how,ro,fl,can=back(t,a['s'],a['lo'],a['hi'],a['kind']); v,h=smooth(w,how); g=shapely.union_all([Polygon(s['P']).buffer(0) for s in p['shape']]); o,_=cross(t,np.arange(a['lo'],a['hi']+1),g); tr={q[0]-a['lo']:q[2]-D0[a['kind']] for q in o[a['s']]}
        for j in tr: R.append((v[j],tr[j],how[j],h,p['id']))
    r=np.array([(a,b) for a,b,*_ in R]); H=np.array([c for *_,c,_,_ in R]); d=r[:,0]-r[:,1]; print(len(r),'all: mean abs %.2f'%np.abs(d).mean(),np.percentile(d,[10,25,50,75,90]).round(2),'constant 3.5 %.2f 4.5 %.2f'%(np.abs(r[:,1]-3.5).mean(),np.abs(r[:,1]-4.5).mean()))
    for k in('roof','scan','none'): m=H==k; print(k,m.sum(),'mean abs %.2f'%np.abs(d[m]).mean(),np.percentile(d[m],[10,25,50,75,90]).round(2),'constant 4.5 %.2f'%np.abs(r[m,1]-4.5).mean())
