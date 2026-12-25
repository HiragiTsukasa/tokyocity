import { readFileSync, writeFileSync } from 'fs';
const src = readFileSync('/home/user/tokyocity/js/textures.js', 'utf8'), a = src.indexOf('export function buildRipples'), b = src.indexOf('\n}\n', a) + 3;
const f = new Function(src.slice(a, b).replace('export ', '') + '; return buildRipples;')();
const t0 = performance.now(); const R = f(); console.log('ms', (performance.now() - t0).toFixed(1));
let lo = 255, hi = 0, clip = 0; for (let i = 0; i < R.data.length; i += 4) for (let k = 0; k < 2; k++) { const v = R.data[i + k]; lo = Math.min(lo, v); hi = Math.max(hi, v); if (v === 0 || v === 255) clip++; }
console.log('range', lo, hi, 'clipped', clip, 'of', R.size * R.size * 2);
