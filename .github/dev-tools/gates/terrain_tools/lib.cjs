// Shared helpers for the terrain research scripts (Node 22, CommonJS).
// Run every script with NODE_USE_ENV_PROXY=1 so the built-in fetch goes through the session proxy.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = '/tmp/claude-0/s/543019230490/scratchpad/terrain';
const CACHE = path.join(ROOT, 'cache');
const UA = 'Mozilla/5.0 (compatible; terrain-research/1.0)';
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- polite cached fetch
let active = 0; const queue = []; const MAXC = 6;
let netCount = 0, netBytes = 0;
function limit(fn) {
  return new Promise((res, rej) => {
    const run = () => { active++; fn().then(res, rej).finally(() => { active--; if (queue.length) queue.shift()(); }); };
    if (active < MAXC) run(); else queue.push(run);
  });
}
async function fetchRaw(url, tries = 4) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 30000);
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: ac.signal });
      if (r.status === 404) { clearTimeout(t); try { await r.arrayBuffer(); } catch (e) {} return { status: 404, buf: null }; }
      if (!r.ok) { clearTimeout(t); throw new Error('HTTP ' + r.status); }
      const buf = Buffer.from(await r.arrayBuffer()); clearTimeout(t);
      netCount++; netBytes += buf.length;
      return { status: 200, buf, headers: r.headers };
    } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
  throw new Error('fetch failed ' + url + ' : ' + (lastErr && lastErr.message));
}
// returns Buffer or null (404). 404s are remembered with a ".404" marker so nothing is probed twice.
const inflight = new Map();
function fetchCached(url, file) {
  if (fs.existsSync(file)) return Promise.resolve(fs.readFileSync(file));
  if (fs.existsSync(file + '.404')) return Promise.resolve(null);
  if (inflight.has(file)) return inflight.get(file);
  const pr = fetchCached1(url, file).finally(() => inflight.delete(file));
  inflight.set(file, pr);
  return pr;
}
function fetchCached1(url, file) {
  return limit(async () => {
    if (fs.existsSync(file)) return fs.readFileSync(file);
    if (fs.existsSync(file + '.404')) return null;
    const r = await fetchRaw(url);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (r.status === 404) { fs.writeFileSync(file + '.404', ''); return null; }
    fs.writeFileSync(file + '.tmp', r.buf); fs.renameSync(file + '.tmp', file);
    return r.buf;
  });
}
const gsiUrl = (layer, z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/${layer}/${z}/${x}/${y}.png`;
const gsiFile = (layer, z, x, y) => path.join(CACHE, 'gsi', layer, String(z), String(x), y + '.png');
function gsiTile(layer, z, x, y) { return fetchCached(gsiUrl(layer, z, x, y), gsiFile(layer, z, x, y)); }
function gsiCachedState(layer, z, x, y) { const f = gsiFile(layer, z, x, y); return fs.existsSync(f) ? 1 : fs.existsSync(f + '.404') ? 0 : -1; }

// ---------------------------------------------------------------- minimal PNG decoder (8-bit grey / RGB / palette / RGBA, non-interlaced)
function pngDecode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let p = 8, w = 0, h = 0, bd = 0, ct = 0, il = 0, plte = null, trns = null; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12]; }
    else if (type === 'PLTE') plte = Buffer.from(d);
    else if (type === 'tRNS') trns = Buffer.from(d);
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (bd !== 8 || il !== 0) throw new Error('unsupported PNG bd=' + bd + ' il=' + il);
  const ch = ct === 2 ? 3 : ct === 6 ? 4 : ct === 0 ? 1 : ct === 3 ? 1 : ct === 4 ? 2 : 0;
  if (!ch) throw new Error('unsupported colour type ' + ct);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch, out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = out.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0; let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  // normalise to RGB
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    if (ct === 2) { rgb[i * 3] = out[i * 3]; rgb[i * 3 + 1] = out[i * 3 + 1]; rgb[i * 3 + 2] = out[i * 3 + 2]; }
    else if (ct === 6) { rgb[i * 3] = out[i * 4]; rgb[i * 3 + 1] = out[i * 4 + 1]; rgb[i * 3 + 2] = out[i * 4 + 2]; }
    else if (ct === 3) { const k = out[i] * 3; rgb[i * 3] = plte[k]; rgb[i * 3 + 1] = plte[k + 1]; rgb[i * 3 + 2] = plte[k + 2]; }
    else if (ct === 0) { rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = out[i]; }
    else { rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = out[i * 2]; }
  }
  return { w, h, ct, bd, rgb, hasAlpha: ct === 6 || ct === 4 || !!trns };
}
// GSI elevation PNG: x = 2^16 R + 2^8 G + B; x < 2^23: h = x·u; x = 2^23: nodata; x > 2^23: h = (x − 2^24)·u; u = 0.01 m
function demFromRgb(rgb, n) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = rgb[i * 3] * 65536 + rgb[i * 3 + 1] * 256 + rgb[i * 3 + 2];
    out[i] = x === 8388608 ? NaN : (x < 8388608 ? x : x - 16777216) * 0.01;
  }
  return out;
}
const demMem = new Map();
function demTile(layer, z, x, y) { // Promise<Float32Array(65536) | null>; in-flight requests are shared
  const k = layer + '/' + z + '/' + x + '/' + y;
  let p = demMem.get(k);
  if (p) return p;
  p = gsiTile(layer, z, x, y).then(buf => {
    if (!buf) return null;
    const png = pngDecode(buf); if (png.w !== 256 || png.h !== 256) throw new Error('size ' + k);
    return demFromRgb(png.rgb, 65536);
  });
  demMem.set(k, p);
  if (demMem.size > 4000) { const first = demMem.keys().next().value; demMem.delete(first); }
  return p;
}

// ---------------------------------------------------------------- Web-Mercator
function lonToX(lon, z) { return (lon + 180) / 360 * 2 ** z; }
function latToY(lat, z) { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; }
function xToLon(x, z) { return x / 2 ** z * 360 - 180; }
function yToLat(y, z) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / D2R; }
// metres per pixel of a 256-px tile at latitude
function mpp(lat, z) { return 40075016.686 * Math.cos(lat * D2R) / 2 ** z / 256; }

// local metric frame (real metres, not the game's WORLD_SCALE): GRS80 radii of curvature at a reference latitude
function metresPerDeg(lat) {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), s = Math.sin(lat * D2R), w = Math.sqrt(1 - e2 * s * s);
  const M = a * (1 - e2) / (w * w * w), Nn = a / w;
  return { mLat: M * D2R, mLon: Nn * Math.cos(lat * D2R) * D2R };
}

// ---------------------------------------------------------------- DEM sampling
// Pixel (i, j) of a tile holds the elevation at the pixel CENTRE (GSI: "各ピクセルの中心位置における標高値").
// value at global pixel coordinate (gx, gy) [pixel units, origin at the NW corner of the world] : bilinear between centres.
const CHAINS = { best: [['dem5a_png', 15], ['dem5b_png', 15], ['dem5c_png', 15], ['dem_png', 14]] };
async function px(layer, z, ix, iy) { // elevation of integer global pixel (ix, iy) or NaN
  const tx = Math.floor(ix / 256), ty = Math.floor(iy / 256);
  const t = await demTile(layer, z, tx, ty);
  if (!t) return NaN;
  return t[(iy - ty * 256) * 256 + (ix - tx * 256)];
}
async function sampleLayer(layer, z, lon, lat, nearest) {
  const gx = lonToX(lon, z) * 256 - 0.5, gy = latToY(lat, z) * 256 - 0.5;
  if (nearest) return px(layer, z, Math.round(gx), Math.round(gy));
  const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const [a, b, c, d] = await Promise.all([px(layer, z, x0, y0), px(layer, z, x0 + 1, y0), px(layer, z, x0, y0 + 1), px(layer, z, x0 + 1, y0 + 1)]);
  // renormalised bilinear over the valid corners
  let w = 0, s = 0; const ws = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], vs = [a, b, c, d];
  for (let i = 0; i < 4; i++) if (!Number.isNaN(vs[i])) { w += ws[i]; s += ws[i] * vs[i]; }
  return w > 1e-9 ? s / w : NaN;
}
// best available: {h, src}
async function sampleBest(lon, lat, chain = CHAINS.best) {
  for (const [layer, z] of chain) { const h = await sampleLayer(layer, z, lon, lat); if (!Number.isNaN(h)) return { h, src: layer }; }
  return { h: NaN, src: null };
}

function stats(arr) {
  const a = Array.from(arr).filter(v => Number.isFinite(v)).sort((x, y) => x - y), n = a.length;
  if (!n) return { n: 0 };
  const q = p => a[Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))))];
  const mean = a.reduce((s, v) => s + v, 0) / n, sd = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
  return { n, min: a[0], p05: q(0.05), p10: q(0.1), p25: q(0.25), med: q(0.5), p75: q(0.75), p90: q(0.9), p95: q(0.95), max: a[n - 1], mean, sd };
}
const f2 = v => Number.isFinite(v) ? v.toFixed(2) : 'NA';

module.exports = { ROOT, CACHE, UA, D2R, limit, fetchRaw, fetchCached, gsiUrl, gsiFile, gsiTile, gsiCachedState, pngDecode, demFromRgb, demTile,
  lonToX, latToY, xToLon, yToLat, mpp, metresPerDeg, px, sampleLayer, sampleBest, CHAINS, stats, f2, net: () => ({ netCount, netBytes }) };
