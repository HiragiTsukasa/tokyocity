const fs=require('fs');const src=fs.readFileSync('/home/user/tokyocity/js/tileworker.js','utf8');
const self={postMessage(){}};new Function('self',src)(self);
for(const f of fs.readdirSync('../tiles').filter(f=>f.endsWith('.pbf'))){
  const [,tx,ty]=f.replace('.pbf','').split('_').map(Number);const b=fs.readFileSync('../tiles/'+f);
  const buf=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  let t=Date.now();let d=self.__processTile(buf,tx,ty);const t1=Date.now()-t;t=Date.now();d=self.__processTile(buf,tx,ty);const t2=Date.now()-t;
  const sum=k=>d.cells.reduce((a,c)=>a+c[k].length,0);
  let nb=0,maxb=0,nn=0,est=0;for(const c of d.cells){let i=0,n=0;while(i<c.b.length){n++;est+=c.b[i+8];i+=10+2*c.b[i+9];}nb+=n;maxb=Math.max(maxb,n);i=0;while(i<c.n.length){nn++;i+=4+5*c.n[i+3];}}
  console.log(f,'ms',t1,t2,'coords',d.coords.length,'bld',nb,'est',est,'maxPerCell',maxb,'roads',sum('r')/12,'walks',sum('wk')/5,'nodes',nn,'patch',sum('pt')/12,'stops',sum('st')/4,'water',sum('w')/2,'wh',sum('wh')/2,'green',sum('g')/3,'lu',sum('lu')/3,'areas',sum('ar')/3,'pois',sum('pois'),'places',d.places.length,'elevY',d.elevY.length,'strs',d.strs.length, d.strs.slice(10,30).join(','));
  console.log(' xb',d.xb[0].toFixed(2),d.xb[8].toFixed(2),'zb',d.zb[0].toFixed(2),d.zb[8].toFixed(2));
}
