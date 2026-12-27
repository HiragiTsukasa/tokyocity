import { world, walk } from '../../levels/game/w.mjs';
const T=[['停車場前線',[[-5934,-1200],[-5934,-1181],[-5935,-1171],[-5930,-1130]]],['minor9m',[[-5845,-942],[-5837,-944],[-5816,-948]]],['角筈線',[[-6200,-996],[-6203,-998],[-6206,-1001],[-6219,-1006]]]];
for(const [n,p] of T){const {W}=await world(p[1].join(),120);for(const o of [-3,-1.5,0,1.5,3]){const q=p.map((a,i)=>{const b=p[Math.min(i+1,p.length-1)],c=p[Math.max(0,i-1)],dx=b[0]-c[0],dz=b[1]-c[1],l=Math.hypot(dx,dz);return[a[0]-dz/l*o,a[1]+dx/l*o];});const r=walk(W,q,W.terrainY(...q[0])),r2=walk(W,[...q].reverse(),W.terrainY(...q[q.length-1]));console.log(n,o,[r,r2].map(v=>(v.ok?'ok':'stop '+v.x.toFixed(1)+','+v.z.toFixed(1)+' y'+v.y.toFixed(1))+' jump '+v.jump.toFixed(2)).join(' | '));}}
process.exit(0);
