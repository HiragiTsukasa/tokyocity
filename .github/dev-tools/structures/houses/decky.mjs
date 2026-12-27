// samp.ndjson + the height of the slab of the measured decks above each point -> samp2.ndjson (D: null none)
import fs from 'fs';import readline from 'readline';
const S='/tmp/claude-0/s/543019230490/scratchpad/',ROOT=S+'wt/struct-fix-shapes';
for(const f of ['structdata','structlevels','structshapes'])(0,eval)(fs.readFileSync(ROOT+'/js/'+f+'.js','utf8'));
const P=TWStruct.page({base:ROOT+'/data/struct/',keep:500,fetch:u=>{u=u.replace(/\?.*/,'');return Promise.resolve(fs.existsSync(u)?new Uint8Array(fs.readFileSync(u)):null)}});
const out=fs.createWriteStream('samp2.ndjson');let n=0,k=0;
for await(const l of readline.createInterface({input:fs.createReadStream('samp.ndjson')})){const b=JSON.parse(l);for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)await P.load(b.t[0]+x,b.t[1]+y);
 b.A=[];b.D=b.T.map((t,i)=>{b.A.push(0);if(t===null)return null;const x=b.P[i*2]/2,z=b.P[i*2+1]/2;let best=null,k=0;
  for(const d of [t,t-5,t-11,t-17]){const q=P.deckAt(x,z,d,d===t?2.5:3.2);if(!q||q.beside>0.6||q.y>t+1.5)continue;if(best!==null&&q.y<=best)continue;best=q.y;const B=q.tile.shapes.bent(q.bent);k=(B.kind==='arch'?1:0)+(q.rail?2:0);}
  if(best===null)return null;b.A[i]=k;return +best.toFixed(1);});
 if(b.D.some(v=>v!==null))k++;out.write(JSON.stringify(b)+'\n');n++;}
out.end();console.log(n,'with decks',k);
