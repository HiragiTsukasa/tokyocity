// sizes of the module graphs: node graph.mjs <root> <entry> …
import fs from 'fs'; import path from 'path'; import zlib from 'zlib';
const root = process.argv[2];
const walk = (f, seen) => { if (seen.has(f)) return; const s = fs.readFileSync(f, 'utf8'); seen.set(f, [Buffer.byteLength(s), zlib.gzipSync(s).length]); for (const m of s.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"?]+)(?:\?[^'"]*)?['"]/g)) { const g = path.join(path.dirname(f), m[1]); if (/import\s*\($/.test(s.slice(m.index, m.index + 8).replace(/['"].*/, ''))) continue; walk(g, seen); } };
for (const e of process.argv.slice(3)) { const seen = new Map(); walk(path.join(root, e), seen); let a = 0, b = 0; for (const [x, y] of seen.values()) { a += x; b += y; } console.log(e, seen.size, 'files', (a / 1024).toFixed(0), 'KB raw', (b / 1024).toFixed(0), 'KB gz', process.env.L ? [...seen].map(([f, v]) => path.basename(f) + ' ' + (v[1] / 1024).toFixed(0)).join(', ') : ''); }
