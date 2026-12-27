import json,numpy as np,sys,base64
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import shapely
from shapely.geometry import Polygon,box
from shapely.ops import unary_union
F='/tmp/claude-0/s/543019230490/scratchpad/fs/'
def levels(v,span=2.5):
    v=np.asarray(v);left=np.ones(len(v),bool);C=[]
    while left.sum()>.05*len(v) and len(C)<8:
        h,e=np.histogram(v[left],bins=np.arange(np.floor(v.min())-1,v.max()+2,.5));s=np.convolve(h,np.ones(5),'same');i=int(s.argmax());c=np.median(v[left&(abs(v-(e[i]+.25))<1.5)]) if (left&(abs(v-(e[i]+.25))<1.5)).any() else e[i]
        m=left&(abs(v-c)<=span)
        if not m.any():break
        C.append(float(c));left&=~m
    return C
def parts(b):
    st=b['st'];P=np.array(b['P']).reshape(-1,2)/2.;T=np.array([np.nan if v is None else v for v in b['T']]);D=np.array([np.nan if v is None else v for v in b['D']])
    A=np.array(b['A']);ok=T==T;hs=ok&(D==D);over=hs&(T-D>np.where(A&2,9,7.5));dk=hs
    ix=np.round((P[:,0]-P[:,0].min())/st).astype(int)+2;iz=np.round((P[:,1]-P[:,1].min())/st).astype(int)+2;W=ix.max()+3;H=iz.max()+3
    ins=np.zeros((W,H),bool);ins[ix,iz]=1;wide=nd.binary_dilation(ins,np.ones((3,3)),iterations=2);lab=np.full((W,H),-1)
    fr=ok&~dk;labels=[]
    if fr.sum()>=5:
        C=levels(T[fr]);k=np.abs(T[fr][:,None]-np.array(C)[None]).argmin(1);lab[ix[fr],iz[fr]]=k;labels+=[('H',c) for c in C]
    if dk.sum()>=5:
        for kind,s in (('B',dk&((A&1)>0)&~over),('D',dk&((A&1)==0)&~over),('O',over)):
            if s.sum()<5:continue
            o=len(labels);C=levels(D[s],3);k=np.abs(D[s][:,None]-np.array(C)[None]).argmin(1);lab[ix[s],iz[s]]=k+o;labels+=[(kind,c) for c in C]
    if not labels:return None
    n=len(labels)
    # nearest known, majority filter, small pieces to their neighbours
    def fill(l):
        d,i=nd.distance_transform_edt(l<0,return_indices=True);return np.where(wide,l[i[0],i[1]],-1)
    l=fill(lab)
    for _ in range(3):
        S=np.stack([nd.uniform_filter((l==k).astype(float),5 if st==1 else 3) for k in range(n)]);l=np.where(wide,S.argmax(0),-1)
    small=max(40,.03*b['a'])/st/st
    for _ in range(4):
        ch=False
        for k in range(n):
            c,m=nd.label(l==k)
            if not m:continue
            sz=nd.sum(np.ones_like(c),c,range(1,m+1))
            for q in np.nonzero(sz<small)[0]:
                if (l>=0).sum()==sz[q]:continue
                l[c==q+1]=-1;ch=True
        if not ch:break
        if not (l>=0).any():return None
        l=fill(l)
    R=[];x0=P[:,0].min()-2*st;z0=P[:,1].min()-2*st;ring=Polygon(np.array(b['r']).reshape(-1,2)).buffer(0)
    regs=[];meta=[]
    for k in range(n):
        c,m=nd.label(l==k)
        for q in range(1,m+1):
            I=np.argwhere(c==q);g=unary_union([box(x0+i*st-st/2,z0+j*st-st/2,x0+i*st+st/2,z0+j*st+st/2) for i,j in I]);regs.append(g)
            sel=c[ix,iz]==q
            if labels[k][0]=='H':v=T[sel&fr];top=float(np.median(v)) if len(v) else labels[k][1]
            else:v=D[sel&dk];top=float(np.percentile(v,5)) if len(v) else labels[k][1]
            hi=float(np.median(T[sel&over])) if labels[k][0]=='O' and (sel&over).any() else None;dh=float(np.percentile(D[sel&dk],95)) if hi else None
            meta.append((labels[k][0],top,hi,dh))
    if len(regs)==1:return [(meta[0],None,[])]
    # to the edge of the outline: the outermost cells reach over it
    gs=shapely.coverage_simplify(np.array([g if g.geom_type=='Polygon' else max(g.geoms,key=lambda q:q.area) for g in regs]),3*st,simplify_boundary=True)
    out=list(zip(meta,gs))
    for m,g in out:
        g=g.intersection(ring).buffer(-.05).buffer(.05,join_style='mitre')
        for p in (g.geoms if hasattr(g,'geoms') else [g]):
            if p.geom_type!='Polygon' or p.area<12:continue
            if len(p.interiors):   # cut holes open: two halves
                a=p.representative_point();h=max(p.interiors,key=lambda r:Polygon(r).area);cx=Polygon(h).centroid.x;x00,y0,x11,y1=p.bounds
                todo=[p.intersection(box(x00-1,y0-1,cx,y1+1)),p.intersection(box(cx,y0-1,x11+1,y1+1))];ps=[]
                for t in todo:ps+=[q for q in (t.geoms if hasattr(t,'geoms') else [t]) if q.geom_type=='Polygon' and q.area>=12]
                ps=[Polygon(q.exterior) if sum(Polygon(r).area for r in q.interiors)<60 else q for q in ps]
            else:ps=[p]
            for q in ps:
                q=q.simplify(.7)
                R.append((m,[round(float(v),1) for v in np.array(q.exterior.coords)[:-1].ravel()],[ [round(float(v),1) for v in np.array(r.coords)[:-1].ravel()] for r in q.interiors if Polygon(r).area>=60]))
    return R
if __name__=='__main__':
    rec=[];n=0;st=dict(s=0,p=0,u=0)
    for l in open(F+'samp2.ndjson'):
        b=json.loads(l);T=np.array([np.nan if v is None else v for v in b['T']]);D=np.array([np.nan if v is None else v for v in b['D']]);ok=T==T;c=ok.mean()
        if c<.35 or (b['m']>0 and b['m']<2.4):continue
        dk=ok&(D==D);fr=ok&~dk;sd=dk.sum()/max(1,ok.sum());q=np.percentile(T[fr],[10,50,90]) if fr.sum()>=5 else None
        roof=b['m']>2.4
        if roof:continue
        if ((T[dk]-D[dk])>7.5).mean()>.8 and sd>.9 and b['a']<600:continue      # (a house over a tunnel or beside: nothing sure)
        if (sd>=.03 and b['a']>=600) or (b['a']>=1500 and q is not None and q[2]-q[0]>4):
            p=parts(b)
            if p is None:continue
            if len(p)>1 or p[0][0][0]!='H':rec.append(dict(x=b['x'],z=b['z'],a=b['a'],h=b['h'],p=p,c=float(c),sd=float(sd)));st['p']+=1;continue
        if b['a']<100 or q is None or fr.mean()<.3:continue
        lo=[v for v in b['L'] if v is not None];g=min(lo);t=float(q[1])
        if b['a']<150 or abs(t-g-b['h'])<max(3,.3*(t-g)):continue      # (small, or the guess is good enough)
        rec.append(dict(x=b['x'],z=b['z'],a=b['a'],h=b['h'],t=round(float(q[1]),1),c=float(c),sd=float(sd)));st['s']+=1
    json.dump(rec,open(F+'rec.json','w'));print(len(rec),st)
