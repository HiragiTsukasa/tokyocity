// What does the camera make of the room it has? The room in every frame of real walks (cam.js … --lims <dir>) through the filter of js/camera.js, no browser: to try other values of its constants.
//   ROOT=<checkout> node calm.mjs <file.json> … [NAME=value …]      e.g. HOLD_ROW=2 OUT_V=4
// Per file: turn = changes of direction of the boom (steps over 5 cm), jump = steps over 0.3 m, eyes = switches to his own eyes and back, own = frames seen with them, len = mean length (room: that of what there is)
import { readFileSync, writeFileSync, mkdtempSync, cpSync } from 'fs'; import { join } from 'path'; import { tmpdir } from 'os';
const set = process.argv.slice(2).filter((a) => /^[A-Z_]+=/.test(a)), files = process.argv.slice(2).filter((a) => !/^[A-Z_]+=/.test(a));
let src = readFileSync(process.env.ROOT + '/js/camera.js', 'utf8'); for (const a of set) { const [k, v] = a.split('='), r = new RegExp('(\\b' + k + ' = )[-\\d.]+'); if (!r.test(src)) throw new Error('no ' + k); src = src.replace(r, '$1' + v); }
const f = join(mkdtempSync(join(process.env.TMP_DIR || tmpdir(), 'calm-')), 'camera.mjs'); writeFileSync(f, src); const { FollowCamera } = await import(f), sum = {};
for (const nm of files) {
  const L = JSON.parse(readFileSync(nm)), o = { turn: 0, jump: 0, eyes: 0, own: 0, len: 0, room: 0, n: 0 }; let F, dir, last, eye;
  for (const v of L) {
    if (v < 0 || !F) { F = new FollowCamera({ player: { pos: { x: 0, z: 0 }, groundY: 0, speed: 0 }, world: null, camera: null }); F._inited = true; F._near = () => {}; F._apply = () => {}; F._limit = () => F.v; F.v = v < 0 ? 6 : v; F._cur = F.v; F._first = true; dir = 0; last = null; eye = null; if (v < 0) continue; }
    if (F._first) { F._first = false; F._cur = v; if (F._forget) F._forget(); }
    F.v = v; F.update(1 / 30); const d = F._cur, e = last === null ? 0 : d - last; if (Math.abs(e) > 0.3) o.jump++; if (Math.abs(e) > 0.05) { if (dir * e < 0) o.turn++; dir = e; } if (eye !== null && eye !== d < 0.75) o.eyes++; eye = d < 0.75; if (eye) o.own++; o.len += d; o.room += v; o.n++; last = d;
  }
  for (const k in o) sum[k] = (sum[k] || 0) + o[k]; if (process.env.EACH) console.log(nm.split('/').pop(), JSON.stringify(o));
}
sum.len = +(sum.len / sum.n).toFixed(2); sum.room = +(sum.room / sum.n).toFixed(2); console.log(set.join(' ') || 'as it is', JSON.stringify(sum));
