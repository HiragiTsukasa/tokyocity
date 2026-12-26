// walls of the game (red: high side line, yellow: abutments, violet: tracks/rivers) and edges of streets (white) over the orthophoto of the survey office (z18). ortho.mjs out name:x,z:R …
import { place, geo } from './h.mjs';import fs from 'fs';import {execFileSync} from 'child_process';
const OUT=process.argv[2],C='/tmp/claude-0/s/543019230490/scratchpad/ws/ortho/',Z=18,n=2**Z;
const px=(x,z)=>{const g=geo.worldToLonLat(x,z),lon=g.lon??g[0],lat=g.lat??g[1],s=Math.sin(lat*Math.PI/180);return [(lon+180)/360*n*256,(0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n*256];};
for(const a of process.argv.slice(3)){const [nm,p,Rs]=a.split(':'),[x,z]=p.split(',').map(Number),R=+Rs,[u0,v0]=px(x-R,z-R),[u1,v1]=px(x+R,z+R),T=[];
 for(let tx=Math.floor(u0/256);tx<=Math.floor(u1/256);tx++)for(let ty=Math.floor(v0/256);ty<=Math.floor(v1/256);ty++){const f=`${C}${Z}_${tx}_${ty}.jpg`;if(!fs.existsSync(f)){const r=await fetch(`https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${Z}/${tx}/${ty}.jpg`,{headers:{'User-Agent':'static-site-test/1.0'}});if(!r.ok){console.log('tile',r.status);continue;}fs.writeFileSync(f,Buffer.from(await r.arrayBuffer()));await new Promise(r=>setTimeout(r,300));}T.push([f,tx*256-u0,ty*256-v0]);}
 const r=await place(x+','+z,R+5),L=[],q=(X,Y)=>{const [u,v]=px(X,Y);return [u-u0,v-v0];};
 for(const W of new Set([...r.B._tiles.values()].map(t=>t.walls).filter(Boolean)))for(let p=0;p<W.parts;p++){const l=[];for(let k=W.first[p];k<W.first[p]+W.count[p];k++)if(Math.abs(W.P[k*2]-x)<R+20&&Math.abs(W.P[k*2+1]-z)<R+20)l.push(q(W.P[k*2],W.P[k*2+1]));if(l.length>1)L.push([W.mark[p]===4?'yellow':W.mark[p]===1||W.mark[p]===2?'violet':'red',l]);}
 fs.writeFileSync(C+nm+'.json',JSON.stringify({w:u1-u0,h:v1-v0,T,L,out:`${OUT}/${nm}.png`}));
 execFileSync('python3',['-I','-c',`
import json,sys
from PIL import Image,ImageDraw
d=json.load(open(sys.argv[1]));S=3;w,h=int(d['w']),int(d['h']);i=Image.new('RGB',(w,h))
for f,x,y in d['T']: i.paste(Image.open(f).convert('RGB'),(round(x),round(y)))
i=i.resize((w*S,h*S),Image.LANCZOS);o=i.copy();g=ImageDraw.Draw(o)
for c,l in d['L']: g.line([(a*S,b*S) for a,b in l],fill=c,width=2)
s=Image.new('RGB',(w*S*2+6,h*S));s.paste(i,(0,0));s.paste(o,(w*S+6,0));s.save(d['out'])`,C+nm+'.json']);console.log(nm);}
