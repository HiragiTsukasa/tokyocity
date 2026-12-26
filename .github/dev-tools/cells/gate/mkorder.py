# makes <new>o (logs the order in which cells are put up) and <old>o (builds in the order given in window.__ORD)
import sys,shutil,os
new,old=sys.argv[1:3]
for r in (new,old): shutil.rmtree(r+'o',ignore_errors=True); shutil.copytree(r,r+'o')
p=new+'o/js/world.js'; s=open(p).read(); a="    mountCell(cell, this.G.renderer);\n"; assert s.count(a)==1
open(p,'w').write(s.replace(a,"    (window.__ordlog = window.__ordlog || []).push(cell.key);\n"+a))
p=old+'o/js/world.js'; s=open(p).read(); a="  _startNextBuild() {\n"; assert s.count(a)==1
s=s.replace(a,a+"""    const ORD = window.__ORD;
    if (ORD) {
      if (!ORD.length) return false;
      const key = ORD[0], gx = Math.floor(key / KEYM), gy = key % KEYM, tile = this._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
      if (!tile || tile.state !== 'ready' || this._neighbourTiles(gx, gy) === 1 || this._demState(gx, gy, key) === 1) return false;
      ORD.shift(); this._begin(tile, gx, gy, this.cells.has(key)); return true;
    }
""")
open(p,'w').write(s)
