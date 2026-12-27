// all footprints without mapped height in the map tiles touched by sheets of the scan
import { createRequire } from 'module'; import fs from 'fs';
const require=createRequire(import.meta.url),S='/tmp/claude-0/s/543019230490/scratchpad/',ROOT=S+'wt/struct-fix-shapes';process.env.ROOT=ROOT;
const T=require(S+'ws/tools/tw.cjs');const tw=T.load(ROOT),tiles=T.tiles;
const L=JSON.parse(fs.readFileSync(S+'fs/tiles.json')),[w,n]=process.argv.slice(2).map(Number),out=S+'fs/est_'+w+'.ndjson';
const LM=JSON.parse(fs.readFileSync(ROOT+'/data/struct/landmarks/index.json')).items,nearLm=(b)=>LM.some(l=>Math.hypot(b.x-l.x,b.z-l.z)<l.r+40);
const done=new Set(fs.existsSync(out)?fs.readFileSync(out,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l).t.join()):[]);
for(let i=w;i<L.length;i+=n){const [tx,ty]=L[i];if(done.has(tx+','+ty))continue;const B=[];
 try{if(tiles.need)await tiles.need(tx,ty);const d=await tw.tile(tx,ty),K=8,C=d.coords,all=d.idx;
  for(let c=0;c<64;c++){const ib=c*d.kinds*2,a=d.nums.subarray(d.idx[ib],d.idx[ib]+d.idx[ib+1]);let k=0;while(k<a.length){const nh=a[k+9];if(a[k+2]>=0)B.push({r:Array.from(C.subarray(a[k],a[k]+a[k+1]*2),v=>+v.toFixed(2)),h:+a[k+2].toFixed(2),m:+a[k+3].toFixed(2),x:+a[k+4].toFixed(2),z:+a[k+5].toFixed(2),a:+a[k+7].toFixed(0),e:a[k+8]&1,c});k+=10+nh*2;}}
  fs.appendFileSync(out,JSON.stringify({t:[tx,ty],k:!!d.struct,n:B.length,B:B.filter(b=>b.e||nearLm(b))})+'\n');}catch(e){fs.appendFileSync(out,JSON.stringify({t:[tx,ty],err:String(e.stack).slice(0,200),B:[]})+'\n');}}
