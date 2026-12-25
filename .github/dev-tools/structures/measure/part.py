# sampled reading of LAS sheets. fetch(sheet, pieces, size) -> structured points, stats
import ctypes as C, numpy as np, json, struct, threading, time, os, sys
R='SCRATCH/st/st-viaducts/'
lib=C.CDLL(R+'data/liblaspart.so'); PT=np.dtype([('x','<i4'),('y','<i4'),('z','<i4'),('i','<u2'),('f','u1'),('c','u1'),('r','u1'),('g','u1'),('b','u1'),('k','u1')])
lib.mid.restype=C.c_long; lib.first.restype=C.c_long; lib.assign.restype=C.c_long
SH=json.load(open(R+'data/sheets.json')); LK=threading.Lock()
def corner(s): # west E, south N of a sheet (m)
    a=ord(s[2])-65; b=ord(s[3])-65; r5,c5,r,c=[int(k) for k in s[4:8]]; N1=300000-a*30000-r5*3000-r*300; E0=-160000+b*40000+c5*4000+c*400; return E0,N1-300
def p(a): return a.ctypes.data_as(C.c_void_p)
def decode_first(buf,sheet,unit=None,zlo=-10,zhi=700,mask=None):
    b=np.frombuffer(buf,'u1'); hdr=np.zeros(400,'u1'); st=np.zeros(8,'i8')
    if unit is None:
        q=lib.first(p(b),C.c_size_t(len(b)),p(hdr),None,None,None,C.c_size_t(0),p(st),None)
        if q<0: raise RuntimeError(f'first {q}')
        unit=struct.unpack('<d',hdr[131:139].tobytes())[0]
    E,N=corner(sheet); bb=np.array([round((E-1)/unit),round((E+401)/unit),round((N-1)/unit),round((N+301)/unit),round(zlo/unit),round(zhi/unit)],'i8'); out=np.zeros(len(b)//8+1000,PT); st[:]=0
    m=None if mask is None else p(mask)
    q=lib.first(p(b),C.c_size_t(len(b)),p(hdr),p(bb),m,p(out),C.c_size_t(len(out)),p(st),None)
    if q<0: raise RuntimeError(f'first {q}')
    h=hdr.tobytes(); info=dict(unit=unit,off=struct.unpack('<I',h[96:100])[0],n=struct.unpack('<I',h[107:111])[0],mm=struct.unpack('<6d',h[179:227]),offs=struct.unpack('<3d',h[155:179]))
    return out[:q].copy(),info,st
def decode_mid(buf,sheet,unit,zlo,zhi,mask=None):
    b=np.frombuffer(buf,'u1'); st=np.zeros(8,'i8'); E,N=corner(sheet)
    bb=np.array([round((E-1)/unit),round((E+401)/unit),round((N-1)/unit),round((N+301)/unit),round(zlo/unit),round(zhi/unit)],'i8'); out=np.zeros(len(b)//8+1000,PT)
    q=lib.mid(p(b),C.c_size_t(len(b)),p(bb),C.c_double(unit),None if mask is None else p(mask),p(out),C.c_size_t(len(out)),p(st))
    return (out[:q].copy() if q>0 else out[:0]),q,st
