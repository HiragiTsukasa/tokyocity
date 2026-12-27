import { world } from '/home/user/tokyocity/.github/dev-tools/structures/levels/game/w.mjs'; import fs from 'fs';
const nm=process.argv[2],q=fs.readFileSync('tiles.txt','utf8').split('\n').map(l=>l.split(' ')).find(l=>l[0]===nm)[1]; const {P}=await world(q,1000); const f=(v)=>+(+v).toFixed(1);
let n=0,m=0;const out=[];for(const c of P.cells){for(const l of c.lifts||[]){n++;const d=l.x0===undefined?0:Math.hypot(l.x0-l.x,l.z0-l.z);if(d>0.05){m++;out.push(['lift',f(l.x),f(l.z),f(l.y0),f(l.y1),'by',f(d)].join(' '));}}}
console.log(nm,'lifts',n,'moved',m,'\n  '+out.join('\n  '));process.exit(0);
