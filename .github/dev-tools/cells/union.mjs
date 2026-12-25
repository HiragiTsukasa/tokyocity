// All files several entries need together (each counted once), gzipped. usage: node union.mjs <root> <entry>…
import fs from 'fs'; import path from 'path'; import zlib from 'zlib';
const [, , root, ...entries] = process.argv, seen = new Map();
const add = (f) => { f = path.normalize(f); if (seen.has(f)) return; const t = fs.readFileSync(path.join(root, f), 'utf8'); seen.set(f, zlib.gzipSync(t, { level: 6 }).length);
  const re = /(?:^|\n)\s*(?:import|export)\s[^'"\n]*?(?:from\s*)?['"](\.[^'"]+)['"]/g; let m; while ((m = re.exec(t))) add(path.join(path.dirname(f), m[1].replace(/\?.*/, ''))); };
for (const e of entries) add(e);
let s = 0; for (const v of seen.values()) s += v;
console.log(path.basename(root), seen.size, 'files', Math.round(s / 1024), 'KB gz');
