// texture sets with a canvas that draws nothing and gives back a fixed noise: same bytes? how many ms? node tex.mjs (ROOT, V)
import crypto from 'crypto';
let seed=1;const grad=new Proxy({},{get:()=>()=>{}});
globalThis.OffscreenCanvas=class{constructor(w,h){this.width=w;this.height=h;}getContext(){const w=this.width;return new Proxy({},{get:(t,k)=>k==='getImageData'?(x,y,a,b)=>{const d=new Uint8ClampedArray(a*b*4);let s=seed+=7;for(let i=0;i<d.length;i++){s=(s*1103515245+12345)&0x7fffffff;d[i]=s>>16;}return {data:d};}:typeof t[k]!=='undefined'?t[k]:()=>grad,set:(t,k,v)=>{t[k]=v;return true;}});}};
const R=process.env.ROOT,v=process.env.V||8;const {SETS}=await import(R+'/js/textures.js?v='+v);const {run}=await import(R+'/js/step.js?v='+v);
let s=0;const o=[];for(const k in SETS){const c=process.cpuUsage();const t=run(SETS[k]());const u=process.cpuUsage(c);const m=(u.user+u.system)/1000;s+=m;o.push(k+'='+m.toFixed(0)+':'+crypto.createHash('sha1').update(t.data).update(JSON.stringify({...t,data:0})).digest('hex').slice(0,8));}console.log(s.toFixed(0),o.join(' '));
