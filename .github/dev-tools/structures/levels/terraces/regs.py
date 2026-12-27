# regs.py out.json [min m2]: for the regions of terr/*.npz: outline (closed, simplified), height grid, rim points with heights
import sys,json,glob,os,numpy as np
from scipy import ndimage as nd
import matplotlib;matplotlib.use('Agg')
import contourpy
from shapely.geometry import Polygon
D='/tmp/claude-0/s/543019230490/scratchpad/sfl/'
R=[json.loads(l) for l in open(D+'out/terr.jsonl')];by={}
for r in R:by.setdefault(r['t'],[]).append(r)
GR=6.0;out=[]
for t,L in by.items():
    J=json.load(open(D+'rast/'+t+'.json'));nx,nz,st=J['nx'],J['nz'],J['st'];b=open(D+'rast/'+t+'.bin','rb').read();m=np.frombuffer(b[:nx*nz],'u1').reshape(nz,nx);Z=np.load(D+'terr/'+t+'.npz');K=Z['keep'];md=Z['md'];gd=np.frombuffer(b[nx*nz:],'f4').reshape(nz,nx)
    for r in L:
        if r['core']<24:continue
        z,x=np.nonzero(K==r['id']);z0,z1,x0,x1=max(0,z.min()-4),z.max()+5,max(0,x.min()-4),x.max()+5
        M=K[z0:z1,x0:x1]==r['id'];h=np.where(M,md[z0:z1,x0:x1],np.nan);mm=m[z0:z1,x0:x1]
        if min(M.shape)<4:continue
        # height everywhere: nearest known, smoothed
        i=nd.distance_transform_edt(~M,return_distances=False,return_indices=True);H=h[tuple(i)];H=nd.gaussian_filter(nd.median_filter(H,5),1)
        # close gaps of trees, benches, columns; reach one cell under decks and to the walls of houses
        blk=(mm&1)>0;dk=(mm&2)>0
        other=~M&np.isfinite(md[z0:z1,x0:x1])&(abs(md[z0:z1,x0:x1]-H)<.5)
        low_=np.isfinite(md[z0:z1,x0:x1])&(md[z0:z1,x0:x1]<H-1.5);yy,xx=np.ogrid[-4:5,-4:5];big=np.pad(M,5);C=(nd.binary_closing(big,structure=xx*xx+yy*yy<=16)[5:-5,5:-5]&~nd.binary_opening(low_,iterations=1)&((mm&26)==0))|nd.binary_closing(M,iterations=1)|M;C|=nd.binary_dilation(M)&(blk|dk|other)
        lab,k=nd.label(~C);
        for q in range(1,k+1):
            w=lab==q
            if w[0].any() or w[-1].any() or w[:,0].any() or w[:,-1].any():continue
            low=(md[z0:z1,x0:x1][w]<H[w]-2).mean()
            if w.sum()<110 and low<.3 or (w&~blk).sum()<8:C|=w
        lab,k=nd.label(C);
        if k>1:C=lab==1+np.argmax(nd.sum(C,lab,range(1,k+1)))
        U=nd.gaussian_filter(np.kron(C,np.ones((4,4))).astype(float),2.2);U=np.pad(U,1);cs=contourpy.contour_generator(z=U).lines(.5)
        polys=[]
        for c in cs:
            if len(c)<8:continue
            p=Polygon(np.c_[(c[:,0]-1+.5)/4,(c[:,1]-1+.5)/4]*np.array([st,st])+np.array([J['x0']+x0*st,J['z0']+z0*st]))
            if not p.is_valid:p=p.buffer(0)
            p=p.simplify(.45);
            if p.geom_type=='Polygon' and p.area>30:polys.append(p)
        if not polys:continue
        polys.sort(key=lambda p:-p.area);o=polys[0];holes=[p for p in polys[1:] if o.contains(p) and p.area>120]
        bx=o.bounds;gx,gz=np.floor(bx[0]/GR)*GR,np.floor(bx[1]/GR)*GR;nX,nZ=int(np.ceil((bx[2]-gx)/GR))+1,int(np.ceil((bx[3]-gz)/GR))+1
        X=(gx+np.arange(nX)*GR-J['x0'])/st-x0-.5;Y=(gz+np.arange(nZ)*GR-J['z0'])/st-z0-.5
        g=nd.map_coordinates(H,np.meshgrid(Y,X,indexing='ij'),order=1,mode='nearest')
        rim=[];S=np.array(o.exterior.coords);l=0
        for a in range(0,int(o.length)):
            p=o.exterior.interpolate(a+.5);q=[(p.x-J['x0'])/st-x0-.5,(p.y-J['z0'])/st-z0-.5];rim.append([round(p.x,1),round(p.y,1),round(float(nd.map_coordinates(H,[[q[1]],[q[0]]],order=1,mode='nearest')[0]),2)])
        out.append(dict(**{k:r[k] for k in('t','id','x','z','m2','up','lo','hi','path','street','rail')},area=round(o.area),ring=[round(float(v),1) for c in o.exterior.coords[:-1] for v in c],holes=[[round(float(v),1) for c in p.exterior.coords[:-1] for v in c] for p in holes],gx=float(gx),gz=float(gz),nx=nX,nz=nZ,h=[int(round(v*100)) for v in g.ravel()],rim=rim))
json.dump(out,open(sys.argv[1],'w'));print(len(R),'regions',len(out),'outlines',sum(o['area'] for o in out),'m2')
