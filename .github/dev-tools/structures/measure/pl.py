# python port of the plane-IX projection (vectorised) and game frame
import numpy as np
A=6378137.0; F=1/298.257222101; K0=0.9999; D=np.pi/180; PHI0=36*D; LAM0=(139+50/60)*D; n=F/(2-F)
al=[0,n/2-2/3*n**2+5/16*n**3+41/180*n**4-127/288*n**5,13/48*n**2-3/5*n**3+557/1440*n**4+281/630*n**5,61/240*n**3-103/140*n**4+15061/26880*n**5,49561/161280*n**4-179/168*n**5,34729/80640*n**5]
be=[0,n/2-2/3*n**2+37/96*n**3-1/360*n**4-81/512*n**5,1/48*n**2+1/15*n**3-437/1440*n**4+46/105*n**5,17/480*n**3-37/840*n**4-209/4480*n**5,4397/161280*n**4-11/504*n**5,4583/161280*n**5]
de=[0,2*n-2/3*n**2-2*n**3+116/45*n**4+26/45*n**5,7/3*n**2-8/5*n**3-227/45*n**4+2704/315*n**5,56/15*n**3-136/35*n**4-1262/105*n**5,4279/630*n**4-332/35*n**5,4174/315*n**5]
Ah=A/(1+n)*(1+n**2/4+n**4/64)*K0
c=[1+n**2/4+n**4/64,-3/2*(n-n**3/8-n**5/64),15/16*(n**2-n**4/4),-35/48*(n**3-5/16*n**5),315/512*n**4,-693/1280*n**5]
S0=K0*A/(1+n)*(c[0]*PHI0+sum(c[j]*np.sin(2*j*PHI0) for j in range(1,6))); E2S=2*np.sqrt(n)/(1+n)
def to_plane(lon,lat):  # -> E (y axis east), N (x axis north) = LAS x, LAS y
    phi=np.asarray(lat)*D; lam=np.asarray(lon)*D; s=np.sin(phi); t=np.sinh(np.arctanh(s)-E2S*np.arctanh(E2S*s)); tb=np.sqrt(1+t*t)
    xi=np.arctan2(t,np.cos(lam-LAM0)); eta=np.arctanh(np.sin(lam-LAM0)/tb); X=xi.copy(); Y=eta.copy()
    for j in range(1,6): X=X+al[j]*np.sin(2*j*xi)*np.cosh(2*j*eta); Y=Y+al[j]*np.cos(2*j*xi)*np.sinh(2*j*eta)
    return Ah*Y, Ah*X-S0
def to_lonlat(E,N):
    xi=(np.asarray(N)+S0)/Ah; eta=np.asarray(E)/Ah; x=xi.copy(); y=eta.copy()
    for j in range(1,6): x=x-be[j]*np.sin(2*j*xi)*np.cosh(2*j*eta); y=y-be[j]*np.cos(2*j*xi)*np.sinh(2*j*eta)
    chi=np.arcsin(np.sin(x)/np.cosh(y)); phi=chi.copy()
    for j in range(1,6): phi=phi+de[j]*np.sin(2*j*chi)
    return (LAM0+np.arctan2(np.sinh(y),np.cos(x)))/D, phi/D
LON0,LAT0=139.7671,35.6812; E2=0.00669438002290; _s=np.sin(LAT0*D); _w=np.sqrt(1-E2*_s*_s); MX=6378137/_w*np.cos(LAT0*D)*D; MZ=6378137*(1-E2)/_w**3*D
def to_world(lon,lat): return (np.asarray(lon)-LON0)*MX, -(np.asarray(lat)-LAT0)*MZ
if __name__=='__main__':
    e,m=to_plane(139.7671,35.6812); print(e,m,to_lonlat(e,m)); print(to_plane(140.08785504166664,36.103774791666666))
