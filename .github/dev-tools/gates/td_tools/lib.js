// Page helpers of the step "terrain-dependents".
//  window.__surf: what is DRAWN at a place, read from the triangles of the cells' meshes (independent of the world's API)
//    __surf.at(x, z, lo, hi, names) → height of the highest upward facing triangle over (x, z) between lo and hi, or NaN
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const P = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'), {
  iidabashi: [35.70190, 139.74500], mejiro: [35.72120, 139.70660], nippori: [35.72780, 139.77060], ichigayaeki: [35.69190, 139.73560], sumida: [35.71060, 139.79740],
  dogenzaka2: [35.65760, 139.69660], kudan2: [35.69520, 139.74900], hakone: [35.66690, 139.75870], hachioji2: [35.64450, 139.32860], akasaka: [35.67480, 139.73650], ebisu: [35.64670, 139.71010], ueno: [35.71380, 139.77730],
});
const SURF = `window.__surf = window.__surf || (() => {
  const B = 2, M = 24, DEF = ['ground', 'roads', 'elevated'];
  const store = new Map();
  const index = (cell, name) => {
    let S = store.get(cell); if (!S) store.set(cell, S = {});
    if (S[name] !== undefined) return S[name];
    const mesh = (cell.meshes || []).find((m) => m.name === name);
    if (!mesh) return S[name] = null;
    const x0 = cell.x0 - M, z0 = cell.z0 - M, nx = Math.ceil((cell.x1 - cell.x0 + 2 * M) / B), nz = Math.ceil((cell.z1 - cell.z0 + 2 * M) / B), bins = new Array(nx * nz);
    const p = mesh.geometry.attributes.position.array, ix = mesh.geometry.index ? mesh.geometry.index.array : null, n = ix ? ix.length : p.length / 3, ox = cell.ox, oz = cell.oz, T = [];
    for (let i = 0; i < n; i += 3) {
      const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3;
      if (a === b && b === c) continue;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const ny = uz * vx - ux * vz, nn = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
      if (!(ny > 0.05 * nn) || nn < 1e-9) continue;
      const t = T.length; T.push(p[a] + ox, p[a + 1], p[a + 2] + oz, p[b] + ox, p[b + 1], p[b + 2] + oz, p[c] + ox, p[c + 1], p[c + 2] + oz);
      const i0 = Math.max(0, Math.floor((Math.min(T[t], T[t + 3], T[t + 6]) - x0) / B)), i1 = Math.min(nx - 1, Math.floor((Math.max(T[t], T[t + 3], T[t + 6]) - x0) / B));
      const j0 = Math.max(0, Math.floor((Math.min(T[t + 2], T[t + 5], T[t + 8]) - z0) / B)), j1 = Math.min(nz - 1, Math.floor((Math.max(T[t + 2], T[t + 5], T[t + 8]) - z0) / B));
      for (let j = j0; j <= j1; j++) for (let i2 = i0; i2 <= i1; i2++) { const k = j * nx + i2; (bins[k] || (bins[k] = [])).push(t); }
    }
    return S[name] = { x0, z0, nx, nz, bins, T };
  };
  const at = (x, z, lo, hi, names) => {
    const W = window.__tw.world; let best = -Infinity;
    for (const cell of W.cells.values()) {
      if (x < cell.x0 - M || x > cell.x1 + M || z < cell.z0 - M || z > cell.z1 + M) continue;
      const own = x >= cell.x0 && x < cell.x1 && z >= cell.z0 && z < cell.z1;
      for (const name of names || DEF) {
        if (name === 'ground' && !own) continue;
        const S = index(cell, name); if (!S) continue;
        const L = S.bins[Math.floor((z - S.z0) / B) * S.nx + Math.floor((x - S.x0) / B)]; if (!L) continue;
        const T = S.T;
        for (const t of L) {
          const ax = T[t], az = T[t + 2], bx = T[t + 3], bz = T[t + 5], cx = T[t + 6], cz = T[t + 8], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(d) < 1e-12) continue;
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
          const y = u * T[t + 1] + v * T[t + 4] + w * T[t + 7];
          if (y >= lo && y <= hi && y > best) best = y;
        }
      }
    }
    return best > -Infinity ? best : NaN;
  };
  const seed = (s) => { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const pct = (a) => { const s = a.slice().sort((p, q) => p - q), f = (p) => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(4) : null; return { n: s.length, min: f(0), p5: f(0.05), p50: f(0.5), p95: f(0.95), p99: f(0.99), max: s.length ? +s[s.length - 1].toFixed(4) : null }; };
  return { at, seed, pct, clear: () => store.clear() };
})();`;
function args(argv) {
  const a = argv.slice(2), pos = a.filter((v, i) => !v.startsWith('--') && !(i && a[i - 1].startsWith('--') && !FLAGS.has(a[i - 1].slice(2))));
  return { pos, opt: (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag: (k) => a.includes('--' + k) };
}
const FLAGS = new Set(['mobile', 'list', 'verbose', 'heads', 'old']);
const place = (n) => P[n] || n.split(/[:,]/).map(Number);
async function boot(name, o) {
  const [lat, lon] = place(name), H = await G.start({ mobile: o.flag('mobile'), viewport: o.flag('mobile') ? undefined : { width: +o.opt('w', 900), height: +o.opt('h', 560) } });
  await H.boot(`autostart=1&nosave=1&q=${o.opt('q', 'high')}&plateau=${o.opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 300000);
  H.waited = await H.settle(300000, 4);
  await H.page.evaluate(SURF);
  return H;
}
module.exports = { G, P, SURF, args, place, boot };
