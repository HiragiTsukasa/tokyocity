import fs from 'fs'; const H = await import('/home/user/tokyocity/.github/dev-tools/structures/levels/game/h.mjs');
const T = () => +fs.readFileSync(`/proc/self/task/${process.pid}/schedstat`, 'utf8').split(' ')[0] / 1e6;
performance.now = T; const tiles = [], o = H.tw.tile.bind(H.tw); H.tw.tile = async (a, b) => { const t = T(), d = await o(a, b); tiles.push(Math.round(T() - t)); return d; };
const [la, lo] = process.argv[2].split(',').map(Number), w = H.geo.lonLatToWorld(lo, la), t0 = T();
const P = await H.place(w.x + ',' + w.z, 250), all = T() - t0, tl = tiles.reduce((a, b) => a + b, 0); const ms = P.cells.map((c) => Math.round(c.ms)).sort((a, b) => b - a);
console.log(process.env.ROOT.split('/').pop(), process.argv[3], 'tiles', tiles.length, tl, 'max', Math.max(...tiles), 'cells+dem', P.cells.length, Math.round(all - tl), 'cell cpu ms sum', ms.reduce((a, b) => a + b, 0), 'top', ms.slice(0, 3).join(','));
