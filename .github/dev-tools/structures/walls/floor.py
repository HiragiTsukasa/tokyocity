# level of a platform from the scan points on its floor and the beds of its tracks: a smooth curve for the near and for the far edge
from st3 import *
def curve(v,y,w,deg): # weighted least squares of a polynomial, robust
    x=(v-v.mean())/max(20,np.ptp(v)/2); A=np.stack([x**k for k in range(deg+1)],1); W_=w.copy(); c=None
    for _ in range(6):
        s=np.sqrt(W_)[:,None]; c=np.linalg.lstsq(np.concatenate([A*s,np.diag([0]+[0.05]*deg)*math.sqrt(w.sum())*0.3]),np.concatenate([y*s[:,0],np.zeros(deg+1)]),rcond=None)[0]; e=np.abs(A@c-y); W_=w/(1+(e/0.08)**2)
    m=v.mean(); k=max(20,np.ptp(v)/2); return lambda q:np.stack([((q-m)/k)**i for i in range(deg+1)],1)@c
def level(p,F,vq): # -> level at the near and the far edge at the places vq along the main track, facts
    a=p['S'][p['main']]; t=F['t']; lo,hi=vq[0],vq[-1]; st=np.arange(math.ceil(lo/2),math.floor(hi/2)+1)
    if len(st)<3: st=np.linspace(lo/2,hi/2,3)
    I=F['I']*2.0; e1=np.interp(st*2.0,I,F['e1']) if len(I) else np.full(len(st),5.0); e0=np.interp(st*2.0,I,F['e0']) if len(I) else np.full(len(st),1.6)
    bn=at(t,'Y',st)+H0[a['kind']]; far=[b for b in p['S'] if b['s']!=a['s']] ; same=[b for b in p['S'] if b['s']==a['s'] and b is not a]; bf=np.full(len(st),np.nan)
    # the other side: the bed of the track nearest to the far edge at each place
    X=at(t,'X',st)+at(t,'uz',st)*a['s']*e1; Z=at(t,'Z',st)-at(t,'ux',st)*a['s']*e1; bd=np.full(len(st),1e9)
    for b in p['S']:
        if b is a: continue
        o=st2.TRK.T[b['t']]; f,sd,d,ov=foot(o,X,Z,b['lo']-6,b['hi']+6); m=~ov&(d<5)&(d<bd); bf[m]=(at(o,'Y',f)+H0[b['kind']])[m]; bd[m]=d[m]
    res=dict(n=0,f=0,two=False,gap=float(np.nanmedian(bf-bn)) if np.isfinite(bf).any() else None); FL={}
    v=F['v']
    if len(v):
        mid=np.interp(v,st*2.0,(e0+e1)/2); u=F['u']; z=F['r']+np.interp(v/2,np.arange(len(F['y'])),F['y']); E0_=np.interp(v,st*2.0,e0); E1_=np.interp(v,st*2.0,e1)
        for k,m,ref in (('n',(u>E0_+0.5)&(u<=mid),bn),('f',(u>mid)&(u<E1_-0.5),np.where(np.isfinite(bf),bf,bn))):
            m=m&(v>=lo-2)&(v<=hi+2); r=z[m]-np.interp(v[m],st*2.0,ref); q=np.abs(r)<0.6; vv=v[m][q]; zz=z[m][q]; rr=r[q]
            if len(vv)<25: continue
            # rough straight fit by bins, then the points within 0.12 m of it
            nb=max(1,int((hi-lo)/16)); ib=np.clip(((vv-lo)/(hi-lo+1e-6)*nb).astype(int),0,nb-1); C=[];
            for j in range(nb):
                s=rr[ib==j]
                if len(s)>=6:
                    s=np.sort(s); w=np.searchsorted(s,s+0.12,side='right')-np.arange(len(s)); i=int(w.argmax())
                    if w[i]>=max(5,0.45*len(s)) and not (a['kind'] in('tram','setagaya') and abs(np.median(s[i:i+w[i]]))>0.2): C.append((lo+(j+.5)*(hi-lo)/nb,float(np.median(s[i:i+w[i]])),int(w[i])))
            if C: FL[k]=C; res[k]=sum(c[2] for c in C)
    # near edge
    def fit(bed,C,L):
        ok=np.isfinite(bed); v_=[st[ok]*2.0]; y_=[bed[ok]]; w_=[np.full(ok.sum(),1.0/max(1,ok.sum()))]
        if C: c=np.array(C); yb=np.interp(c[:,0],st[ok]*2.0,bed[ok]); v_.append(c[:,0]); y_.append(yb+c[:,1]); w_.append(np.minimum(c[:,2],40)/40*6.0/len(c)*min(1.0,len(c)*16/max(30,0.4*L)))
        deg=1 if L<45 else 2 if L<260 else 3; return curve(np.concatenate(v_),np.concatenate(y_),np.concatenate(w_),deg)
    L=hi-lo; near=fit(bn,FL.get('n'),L); yn=near(vq); hasf=np.isfinite(bf).sum()>=0.5*len(st)
    if hasf:
        fr=fit(np.where(np.isfinite(bf),bf,np.nan),FL.get('f'),L); yf=fr(vq)
        # flat across unless the scan shows two levels on both halves
        if 'n' in FL and 'f' in FL: 
            res['two']=bool(np.median(np.abs(yf-yn))>0.22)
            if not res['two']: wn,wf=res['n'],res['f']; m=(yn*wn+yf*wf)/(wn+wf); yn=yf=m
        elif 'n' in FL or 'f' in FL: m=yn if 'n' in FL else yf; yn=yf=m
        else: res['guess']=float(np.median(np.abs(yf-yn))); m=(yn+yf)/2; yn=yf=m
    else:
        if 'f' in FL and 'n' not in FL: near=fit(bn,[c for c in FL['f']],L); yn=near(vq)
        yf=yn
    res['bed']=float(np.median(np.abs(np.interp(st*2.0,vq,yn)-bn))); res['bedm']=float(np.median(np.interp(st*2.0,vq,yn)-bn)); res['bedp90']=float(np.percentile(np.abs(np.interp(st*2.0,vq,yn)-bn),90)); return yn,yf,res
