// Local raster frame around a point: real metres (GRS80 local scale), x east, y south, cell size `res`.
'use strict';
const L = require('./lib.cjs');
class Frame {
  constructor(lon, lat, half, res) {
    this.lon = lon; this.lat = lat; this.half = half; this.res = res; this.n = Math.round(2 * half / res) + 1;
    const m = L.metresPerDeg(lat); this.mLon = m.mLon; this.mLat = m.mLat;
  }
  toXY(lon, lat) { return [(lon - this.lon) * this.mLon, -(lat - this.lat) * this.mLat]; }           // metres, y south
  toLL(x, y) { return [this.lon + x / this.mLon, this.lat - y / this.mLat]; }
  cx(i) { return -this.half + i * this.res; }                                                          // cell centre coordinate
  idx(x) { return Math.round((x + this.half) / this.res); }
  // rasterise polygons (list of rings in metres, even-odd) into a Uint8Array mask (OR with `bit`)
  fill(mask, rings, bit) {
    const n = this.n, E = [];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) E.push(r[j][0], r[j][1], r[i][0], r[i][1]);
    for (let row = 0; row < n; row++) {
      const yc = this.cx(row), xs = [];
      for (let e = 0; e < E.length; e += 4) { const y0 = E[e + 1], y1 = E[e + 3]; if ((y0 > yc) !== (y1 > yc)) xs.push(E[e] + (yc - y0) / (y1 - y0) * (E[e + 2] - E[e])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] + this.half) / this.res)), i1 = Math.min(n - 1, Math.floor((xs[k + 1] + this.half) / this.res)); for (let i = i0; i <= i1; i++) mask[row * n + i] |= bit; }
    }
  }
}
// exact Euclidean distance transform (Felzenszwalb) of a boolean mask; returns distances (cells) to the nearest `true` cell
function edt(mask, n, test) {
  const INF = 1e12, f = new Float64Array(n), d = new Float64Array(n * n), v = new Int32Array(n), z = new Float64Array(n + 1);
  function pass(get, set) {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s; for (;;) { const p = v[k]; s = ((get(q) + q * q) - (get(p) + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
      if (s <= z[k]) { v[k] = q; z[k] = -INF; z[k + 1] = INF; } else { k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; set(q, (q - p) * (q - p) + get(p)); }
  }
  for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = test(mask[y * n + x]) ? 0 : INF; const o = new Float64Array(n); pass(q => f[q], (q, val) => { o[q] = val; }); for (let y = 0; y < n; y++) d[y * n + x] = o[y]; }
  for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = d[y * n + x]; const o = new Float64Array(n); pass(q => f[q], (q, val) => { o[q] = val; }); for (let x = 0; x < n; x++) d[y * n + x] = Math.sqrt(o[x]); }
  return d;
}
// signed distance (metres): negative inside the mask, positive outside
function signedDist(mask, n, res, bit) {
  const dIn = edt(mask, n, v => !(v & bit)), dOut = edt(mask, n, v => !!(v & bit)), s = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) s[i] = (mask[i] & bit) ? -(dIn[i] - 0.5) * res : (dOut[i] - 0.5) * res;
  return s;
}
module.exports = { Frame, edt, signedDist };
