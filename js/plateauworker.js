// PLATEAU building tile worker (classic worker, no imports besides the Draco decoder).
// Fetches 3D Tiles content (b3dm 1.0 written by FME, or glb written by nusamai), decodes the Draco meshes, moves every
// vertex from ECEF into the game's world frame and hands back tile-local geometry, resized photo textures, a roof height
// map and the ground-level wall lines of every building. Nothing here touches the main thread.
// Heights: every building comes with y = 0 at its own lowest vertex, together with the ellipsoidal height of that
// vertex (bld[10]). The main thread turns it into the true elevation (js/terrain.js: ellipsoidalToY) and stands the
// building on the terrain (js/plateau.js: _seat); the models are flat-bottomed at the lowest ground under them.
//
// Messages in:
//   { type:'init', draco, ver, mx, mz, lon0, lat0, ws, hs, range, cacheMB, maxTex, strips (cut large photos), fac:{ S, dim, tints, roofFlat, roofTile, soffit, plain, roofFlatP, roofTileP } }
//   { type:'set',  id, url }                       tileset.json → leaf tiles
//   { type:'load', id, url, ox, oz, texBudget }     ox/oz: world origin the geometry is made local to; texBudget: texture pixels
//                                                   optional: plain (the files of this directory cannot be fetched in parts),
//                                                   shape (url is the edition without photos: this says nothing about the photos)
//                                                   (0 = none: where the host allows it only the geometry part of the file is downloaded)
//   { type:'cancel', id }                           abort a 'load' that is still running
//   { type:'near', urls }                           the tiles wanted now, nearest first (which payloads the cache keeps)
//   { type:'cache', mb }                            resize the payload cache
// Messages out:
//   { type:'set',  id, ok, rects:Float64Array [x0,z0,x1,z1]×n (world), uris:[string]×n } | { type:'set', id, ok:false, error, status }
//   { type:'tile', id, ok:true,
//       groups:[{ pos:Float32Array, nrm:Int8Array, uv:Float32Array, index, image:ImageBitmap (null: in strips), strips:[ImageBitmap] (null: whole), iw, ih, repeat, box:[x0,y0,z0,x1,y1,z1], lum,
//                 gain:Uint8Array|null (per vertex, 32 = ×1: photos taken in deep shadow are lifted), bid:Uint16Array (building per vertex),
//                 off:Uint32Array (its triangles stand building by building: those of building b are the ones numbered off[b] … off[b + 1] − 1) }],
//                                                                                   photo-textured (lum: mean linear luminance, 0 = unknown)
//       plain:{ pos, nrm, col:Uint8Array, fuv:Float32Array, box, bid, off (as above), skirt } | null,   no photo: facade-shader attributes, not indexed.
//                 The first skirt × 6 vertices are room for the foundation walls (js/plateau.js: _skirt), bid 65535, never part of box
//       bld:Float64Array [x0,z0,x1,z1,top,px,pz,area,segOffset,segCount,base,0]×buildings   (world; px,pz = a point inside the
//                 footprint; top = height above the building's own lowest vertex; base = ellipsoidal height of that vertex, m)
//       segs:Float32Array [x0,z0,x1,z1]×n    ground-level wall lines, tile-local: one a → b per straight stretch of wall, with
//                 the outside on the side (bz − az, ax − bx)
//       segb:Float32Array [y]×n              height of the foot of that stretch of wall above the building's lowest vertex
//       skc:Uint8Array [r,g,b]×buildings     colour of the foundation wall of a building (linear, as the plain mesh's col)
//       hm:{ x0, z0, res, nx, nz, data:Uint16Array }   per cell, world-anchored: bits 0-14 highest surface in 0.1 m + 1 (0 = nothing),
//                                                      bit 15 = a building stands on the ground here (its footprint, not its eaves)
//       stats }
//   { type:'tile', id, ok:false, error, status, aborted }
'use strict';
let CFG = null, dracoReady = null, rangeOK = true, rangeProven = false;
// Directories whose files the host stores compressed (新宿区 in the 2025 edition): it answers most Range requests with
// the whole file, uncompressed. Such an answer is used as it is (never thrown away), and from then on the tiles of
// that directory are fetched with plain requests, which arrive gzip-encoded (less than half the bytes).
const plainDirs = new Set();
const dirOf = (url) => url.slice(0, url.lastIndexOf('/') + 1);
const aborts = new Map();
// compressed payloads of the last tiles, so a tile can be rebuilt with other textures without a second download.
// entry: { json, bin (Uint8Array: the glb's binary chunk from byte binOff on), binOff, rtc, size, full (images included),
//          img (geometry-only entries: { at, i0, i1 } = where the images are in the file and in the binary chunk) }
// Over the limit, payloads of tiles the player has left go first (oldest first), then those of the tiles farthest
// from the player: the tiles next to the player are the ones rebuilt (sharper photos when near, photos added to a
// tile that came as a shape), and their payloads were fetched long before, when they were still far away.
const cache = new Map(); let cacheBytes = 0;
let nearRank = new Map();          // tile url -> place in the manager's list of wanted tiles, nearest first
function cacheTrim() {
  const max = (CFG.cacheMB || 0) * 1048576;
  if (cacheBytes <= max) return;
  for (const [k, v] of cache) { if (cacheBytes <= max) return; if (!nearRank.has(k)) { cache.delete(k); cacheBytes -= v.size; } }
  const rest = [...cache.keys()].sort((a, b) => nearRank.get(b) - nearRank.get(a));
  for (const k of rest) { if (cacheBytes <= max) return; cacheBytes -= cache.get(k).size; cache.delete(k); }
}
function cachePut(url, f) {
  const max = (CFG.cacheMB || 0) * 1048576; if (!max || f.size > max / 2) return;
  const old = cache.get(url); if (old) { cache.delete(url); cacheBytes -= old.size; }
  cache.set(url, f); cacheBytes += f.size; cacheTrim();
}
const D2R = Math.PI / 180;
const SOLID_MIN = 2.2;   // m: lower things (kerbs, planters, fences) are not walls
// Foundation walls (the part of a building between its floor and lower ground beside it, see js/plateau.js): room is kept
// in the plain mesh for this share of the wall lines; FOOT_RGB is bare concrete (linear bytes), FOOT_SHADE darkens the mix.
const SKIRT_SHARE = 0.6, FOOT_RGB = [96, 94, 88], FOOT_SHADE = 0.86;
// Photos of faces the survey aircraft saw badly. Mean luma (0..255) of a whole wall or roof plane:
//   below BLACK_LUMA  no usable photo: the face is drawn as a plain wall in the colour of the building's sunlit walls
//                     (or, when the building has none, with a generated facade like a model without photos)
//   below DARK_LUMA   in shadow: the photo is kept and brightened, the more the darker it is (LIFT of the way up to
//                     DARK_LUMA, at most × LIFT_MAX in linear light), so that it joins the unlifted walls without a step
const BLACK_LUMA = 12, DARK_LUMA = 84, LIFT = 0.6, LIFT_MAX = 7.9;
// GRS80 (JGD2011)
const EA = 6378137, EF = 1 / 298.257222101, EE2 = EF * (2 - EF), EB = EA * (1 - EF), EP2 = (EA * EA - EB * EB) / (EB * EB);

function draco() {
  if (!dracoReady) {
    dracoReady = fetch(CFG.draco + 'draco_decoder.wasm' + CFG.ver).then(r => { if (!r.ok) throw new Error('draco ' + r.status); return r.arrayBuffer(); })
      .then(bin => { importScripts(CFG.draco + 'draco_wasm_wrapper.js' + CFG.ver); return self.DracoDecoderModule({ wasmBinary: bin }); });
    dracoReady.catch(() => { dracoReady = null; });
  }
  return dracoReady;
}

function httpError(status) { const e = new Error('HTTP ' + status); e.status = status; return e; }
function aborted(sig) { if (sig.aborted) { const e = new Error('aborted'); e.aborted = true; throw e; } }
// fetch → { status, data:Uint8Array }. A request that delivers nothing for STALL_MS is given up (error.timeout) so that
// a hung connection cannot occupy a download slot for good; a slow but moving download is left alone.
const STALL_MS = 25000;
async function fetchBytes(url, range, signal) {
  const ac = new AbortController();
  let timer = 0, stalled = false;
  const kick = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; ac.abort(); }, STALL_MS); };
  const onAbort = () => ac.abort();
  if (signal) { if (signal.aborted) ac.abort(); else signal.addEventListener('abort', onAbort); }
  kick();
  try {
    const r = await fetch(url, range ? { headers: { Range: range }, signal: ac.signal } : { signal: ac.signal });
    if (!r.ok) { ac.abort(); throw httpError(r.status); }
    // bytes that crossed the network: the Content-Length of a compressed answer, otherwise the size of the data
    const enc = r.headers.get('content-encoding'), cl = +r.headers.get('content-length');
    const wire = (n) => (enc && enc !== 'identity' && cl > 0 && cl < n ? cl : n);
    if (!r.body || !r.body.getReader) { const d = new Uint8Array(await r.arrayBuffer()); return { status: r.status, data: d, wire: wire(d.length) }; }
    const rd = r.body.getReader(), parts = [];
    let n = 0;
    for (;;) { const c = await rd.read(); if (c.done) break; parts.push(c.value); n += c.value.length; kick(); }
    if (parts.length === 1) return { status: r.status, data: parts[0], wire: wire(n) };
    const data = new Uint8Array(n);
    for (let i = 0, o = 0; i < parts.length; i++) { data.set(parts[i], o); o += parts[i].length; }
    return { status: r.status, data, wire: wire(n) };
  } catch (e) {
    if (stalled) { const er = new Error('timeout'); er.timeout = true; throw er; }
    throw e;
  } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); }
}
// → cache entry (see above) + { bytes (downloaded now), range }. With range requests the (often multi-megabyte) batch
// table of a b3dm is never downloaded, a tile that is shown without photos comes without its images, and when its
// photos are wanted later only the images are fetched (the geometry is not downloaded twice).
async function fetchTile(url, sig, needTex) {
  const hit = cache.get(url);
  if (hit && (hit.full || !needTex)) { cache.delete(url); cache.set(url, hit); return { ...hit, bytes: 0, range: false }; }
  let f = null;
  const ranged = () => CFG.range && rangeOK && !plainDirs.has(dirOf(url));
  if (hit && hit.img && ranged()) {
    try { f = await fetchImagesNet(url, sig, hit); } catch (e) { if (e.status || e.timeout || sig.aborted) throw e; f = null; }
  }
  if (!f && !needTex && ranged()) {
    try { f = await fetchGeomNet(url, sig); } catch (e) { if (e.status || e.timeout || sig.aborted) throw e; f = null; }
  }
  if (!f) { const g = await fetchTileNet(url, sig); f = wholeTile(g); }
  cachePut(url, { json: f.json, bin: f.bin, binOff: f.binOff, rtc: f.rtc, size: f.size, full: f.full, img: f.img || null });
  return f;
}
function wholeTile(g) { const pg = parseGlb(g.glb); return { json: pg.json, bin: pg.bin, binOff: 0, rtc: g.rtc, size: g.glb.length, full: true, bytes: g.bytes, range: g.range }; }
// The host answered a Range request with a complete file: remember that for the directory and use what arrived.
function unranged(url, r) {
  const u8 = r.data;
  if (u8.length < 28 || (u8[0] !== 0x62 && u8[0] !== 0x67)) return null;           // neither 'b3dm' nor 'glTF'
  plainDirs.add(dirOf(url));
  const g = u8[0] === 0x62 ? splitB3dm(u8) : { glb: u8, rtc: null };
  g.bytes = r.wire; g.range = false;
  return g;
}
// The images of a tile whose geometry is in the cache: one range request, joined with the cached geometry.
async function fetchImagesNet(url, signal, hit) {
  const im = hit.img, len = im.i1 - im.i0;
  const r = await fetchBytes(url, 'bytes=' + im.at + '-' + (im.at + len - 1), signal);
  if (r.status !== 206) { const g = unranged(url, r); return g ? wholeTile(g) : null; }
  if (r.data.length !== len) return null;
  const g0 = hit.binOff, g1 = g0 + hit.bin.length, lo = Math.min(g0, im.i0), hi = Math.max(g1, im.i1);
  const bin = new Uint8Array(hi - lo);
  bin.set(hit.bin, g0 - lo); bin.set(r.data, im.i0 - lo);
  return { json: hit.json, bin, binOff: lo, rtc: hit.rtc, size: bin.length, full: true, bytes: r.wire, range: true };
}
// Geometry only: file header, the glb's JSON, then just the byte range that holds the meshes. null = not possible for
// this file (the caller downloads it whole).
async function fetchGeomNet(url, signal) {
  const isB3dm = /\.b3dm(\?|$)/.test(url);
  let off = 0, rtc = null, bytes = 0;
  if (isB3dm) {
    const r1 = await fetchBytes(url, 'bytes=0-255', signal);
    if (r1.status !== 206) { const g = unranged(url, r1); return g ? wholeTile(g) : null; }
    if (r1.data.length < 28) return null;
    const h = r1.data, dv = new DataView(h.buffer, h.byteOffset, h.byteLength);
    const ftj = dv.getUint32(12, true), ftb = dv.getUint32(16, true), btj = dv.getUint32(20, true), btb = dv.getUint32(24, true);
    if (28 + ftj <= h.length) { try { rtc = JSON.parse(new TextDecoder().decode(h.subarray(28, 28 + ftj))).RTC_CENTER || null; } catch (e) { rtc = null; } }
    off = 28 + ftj + ftb + btj + btb; bytes += h.length;
  }
  const HEAD = isB3dm ? 8192 : 98304;
  const r2 = await fetchBytes(url, 'bytes=' + off + '-' + (off + HEAD - 1), signal);
  if (r2.status !== 206) { const g = unranged(url, r2); return g ? wholeTile(g) : null; }
  if (r2.data.length < 28) return null;
  rangeProven = true;
  let head = r2.data; bytes += head.length;
  let dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(16, true) !== 0x4e4f534a) return null;
  const jl = dv.getUint32(12, true), need = 20 + jl + 8;
  if (need > head.length) {
    if (head.length < HEAD) return null;
    const r3 = await fetchBytes(url, 'bytes=' + (off + head.length) + '-' + (off + need - 1), signal);
    if (r3.status !== 206) { const g = unranged(url, r3); return g ? wholeTile(g) : null; }
    const m = new Uint8Array(head.length + r3.data.length); m.set(head, 0); m.set(r3.data, head.length);
    head = m; bytes += r3.data.length; dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    if (head.length < need) return null;
  }
  const json = JSON.parse(new TextDecoder().decode(head.subarray(20, 20 + jl)));
  const binLen = dv.getUint32(20 + jl, true), bin0 = 20 + jl + 8;   // offset of the binary chunk's data in the glb
  const img = new Set(); for (const im of json.images || []) if (im.bufferView != null) img.add(im.bufferView);
  let g0 = Infinity, g1 = 0, i0 = Infinity, i1 = 0;
  (json.bufferViews || []).forEach((bv, i) => {
    const o = bv.byteOffset || 0, e = o + bv.byteLength;
    if (img.has(i)) { if (o < i0) i0 = o; if (e > i1) i1 = e; } else { if (o < g0) g0 = o; if (e > g1) g1 = e; }
  });
  // worth it only when the images are a separate block and a good part of the file
  if (!(g1 > g0) || !(i1 > i0) || (g0 < i1 && i0 < g1) || g1 - g0 > binLen * 0.85) return null;
  let bin;
  if (bin0 + g1 <= head.length) bin = head.subarray(bin0 + g0, bin0 + g1);
  else {
    const r4 = await fetchBytes(url, 'bytes=' + (off + bin0 + g0) + '-' + (off + bin0 + g1 - 1), signal);
    if (r4.status !== 206) { const g = unranged(url, r4); return g ? wholeTile(g) : null; }
    if (r4.data.length < g1 - g0) return null;
    bin = r4.data; bytes += bin.length;
  }
  return { json, bin, binOff: g0, rtc, size: bin.length, full: false, bytes, range: true, img: { at: off + bin0 + i0, i0, i1 } };
}
async function fetchTileNet(url, signal) {
  const isB3dm = /\.b3dm(\?|$)/.test(url);
  if (isB3dm && CFG.range && rangeOK && !plainDirs.has(dirOf(url))) {
    try {
      const r1 = await fetchBytes(url, 'bytes=0-255', signal);
      if (r1.status === 206) {
        const h = r1.data, dv = new DataView(h.buffer, h.byteOffset, h.byteLength);
        const ftj = dv.getUint32(12, true), ftb = dv.getUint32(16, true), btj = dv.getUint32(20, true), btb = dv.getUint32(24, true);
        let ft = {};
        if (28 + ftj <= h.length) { try { ft = JSON.parse(new TextDecoder().decode(h.subarray(28, 28 + ftj))); } catch (e) { ft = {}; } }
        const off = 28 + ftj + ftb + btj + btb;
        const r2 = await fetchBytes(url, 'bytes=' + off + '-', signal);
        if (r2.status === 206) { rangeProven = true; return { glb: r2.data, rtc: ft.RTC_CENTER || null, bytes: r2.data.length + h.length, range: true }; }
        return unranged(url, r2) || splitB3dm(r2.data);
      }
      const g = unranged(url, r1);   // the host ignored the range: this is the whole file
      if (g) return g;
    } catch (e) {
      if (e.status || e.timeout || signal.aborted) throw e;
      // A browser that needs a CORS preflight for Range gets no answer from the host: use plain requests from now on.
      // Once a range request has worked, a failure is an ordinary network error and only this tile falls back.
      if (!rangeProven) rangeOK = false;
    }
  }
  const r = await fetchBytes(url, null, signal), u8 = r.data;
  const g = isB3dm || (u8[0] === 0x62 && u8[1] === 0x33) ? splitB3dm(u8) : { glb: u8, rtc: null, range: false };
  g.bytes = r.wire;
  return g;
}
function splitB3dm(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x6d643362) throw new Error('not b3dm');
  const ftj = dv.getUint32(12, true), ftb = dv.getUint32(16, true), btj = dv.getUint32(20, true), btb = dv.getUint32(24, true);
  let ft = {};
  if (ftj) { try { ft = JSON.parse(new TextDecoder().decode(u8.subarray(28, 28 + ftj))); } catch (e) { ft = {}; } }
  // copy the glb out so the batch table is not kept alive by the cache
  return { glb: u8.slice(28 + ftj + ftb + btj + btb), rtc: ft.RTC_CENTER || null, bytes: u8.length, range: false };
}
function parseGlb(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not glb');
  const len = Math.min(dv.getUint32(8, true), u8.length); let p = 12, json = null, bin = null;
  while (p + 8 <= len) {
    const cl = dv.getUint32(p, true), ct = dv.getUint32(p + 4, true);
    if (ct === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(u8.subarray(p + 8, p + 8 + cl)));
    else if (ct === 0x004e4942) bin = u8.subarray(p + 8, p + 8 + cl);
    p += 8 + cl + ((4 - (cl & 3)) & 3);
  }
  if (!json) throw new Error('glb without json');
  return { json, bin };
}

// 4×4 column-major helpers (doubles) for glTF node transforms
function nodeMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
  const x = q[0], y = q[1], z = q[2], w = q[3];
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
}
function mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function imageSize(d, mime) {
  if (mime === 'image/jpeg' || (d[0] === 0xff && d[1] === 0xd8)) {
    let q = 2;
    while (q + 9 < d.length) { const mk = d[q + 1], L = (d[q + 2] << 8) | d[q + 3]; if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return [(d[q + 7] << 8) | d[q + 8], (d[q + 5] << 8) | d[q + 6]]; q += 2 + L; }
    return null;
  }
  if (d[0] === 0x89 && d[1] === 0x50) return [((d[16] << 24) | (d[17] << 16) | (d[18] << 8) | d[19]) >>> 0, ((d[20] << 24) | (d[21] << 16) | (d[22] << 8) | d[23]) >>> 0];
  if (d[8] === 0x57 && d[9] === 0x45) { // RIFF....WEBP
    const cc = String.fromCharCode(d[12], d[13], d[14], d[15]);
    if (cc === 'VP8X') return [1 + (d[24] | (d[25] << 8) | (d[26] << 16)), 1 + (d[27] | (d[28] << 8) | (d[29] << 16))];
    if (cc === 'VP8 ') return [(d[26] | (d[27] << 8)) & 0x3fff, (d[28] | (d[29] << 8)) & 0x3fff];
    if (cc === 'VP8L') { const b = (d[21] | (d[22] << 8) | (d[23] << 16) | (d[24] << 24)) >>> 0; return [1 + (b & 0x3fff), 1 + ((b >>> 14) & 0x3fff)]; }
  }
  return null;
}
// A large photo goes to the page in strips of about STRIP_PX pixels: handing a whole one
// to the graphics card holds the page up for one long moment, strips spread over several frames (js/plateau.js: _applyStep).
const STRIP_PX = 1 << 18;
const closeImages = (g) => { if (g.image) g.image.close(); if (g.strips) for (const b of g.strips) b.close(); };
async function cutStrips(img) {
  const w = img.width, h = img.height, n = Math.floor(w * h / STRIP_PX + 0.5);
  if (!CFG.strips || n < 2) return null;
  const rows = Math.ceil(h / n), out = [];
  try { for (let y = 0; y < h; y += rows) out.push(await createImageBitmap(img, 0, y, w, Math.min(rows, h - y))); }
  catch (e) { for (const b of out) b.close(); return null; }     // then in one piece
  return out;
}
async function decodeImage(bytes, mime, sz, scale) {
  const blob = new Blob([bytes], { type: mime || 'image/webp' });
  const cap = CFG.maxTex || 4096;
  if (sz && scale < 0.999) {
    const w = Math.max(16, Math.round(sz[0] * scale)), h = Math.max(16, Math.round(sz[1] * scale));
    try { return await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); } catch (e) { /* options unsupported: resize below */ }
    return shrink(await createImageBitmap(blob), w, h);
  }
  const full = await createImageBitmap(blob);
  if (full.width > cap || full.height > cap) { const k = cap / Math.max(full.width, full.height); return shrink(full, Math.round(full.width * k), Math.round(full.height * k)); }
  return full;
}
// Brightness of a texture: { w, h, data: luma bytes of a reduced copy (for sampling walls), rgba: that copy, mean: mean linear luminance of
// the used part (unused atlas space is black and is left out) }. The photos come from survey flights with very different
// exposure; the renderer evens that out with a gain, and walls whose photo is black are given a generated facade.
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function lumaMap(img) {
  try {
    if (typeof OffscreenCanvas === 'undefined') return null;
    const k = Math.min(1, 384 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
    let sum = 0, n = 0;
    for (let i = 0, q = 0; i < d.length; i += 4, q++) {
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      data[q] = (r * 54 + gg * 183 + b * 19) >> 8;
      if (r + gg + b < 12) continue;
      sum += 0.2126 * LIN[r] + 0.7152 * LIN[gg] + 0.0722 * LIN[b]; n++;
    }
    return { w, h, data, rgba: d, mean: n > 40 ? sum / n : 0 };
  } catch (e) { return null; }
}
function shrink(full, w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
    if (g) { g.drawImage(full, 0, 0, w, h); full.close(); return c.transferToImageBitmap(); }
  }
  return full;
}

function hash2(x, z) { // same hash as the cell mesher: a building keeps its look when its tile is reloaded
  const a = Math.round(x * 10) | 0, b = Math.round(z * 10) | 0;
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}
// facade type of a building without photo texture, from its real height and footprint (same rules as the map-based buildings)
function pickStyle(h, area, r, com) {
  const S = CFG.fac.S;
  if (h <= 9) {
    if (area < 320) return !com ? (r < 0.55 ? S.STUCCO : S.SIDING) : (r < 0.5 ? S.ZAKKYO : r < 0.75 ? S.BRICK : r < 0.9 ? S.RETAIL : S.CONCRETE);
    if (com) return r < 0.45 ? S.RETAIL : r < 0.7 ? S.STRIP : r < 0.85 ? S.ZAKKYO : S.CONCRETE;
    return r < 0.4 ? S.APARTMENT : r < 0.6 ? S.CONCRETE : r < 0.75 ? S.INDUSTRIAL : r < 0.9 ? S.RETAIL : S.BRICK;
  }
  if (h <= 22) {
    if (com) return area < 220 ? (r < 0.55 ? S.ZAKKYO : r < 0.75 ? S.BRICK : r < 0.9 ? S.PUNCHED : S.MANSION) : (r < 0.28 ? S.PUNCHED : r < 0.5 ? S.STRIP : r < 0.68 ? S.RETAIL : r < 0.8 ? S.BRICK : r < 0.9 ? S.ZAKKYO : S.MANSION);
    return area < 220 ? (r < 0.3 ? S.ZAKKYO : r < 0.55 ? S.BRICK : r < 0.85 ? S.MANSION : S.APARTMENT) : (r < 0.52 ? S.MANSION : r < 0.67 ? S.BRICK : r < 0.8 ? (h <= 14 ? S.APARTMENT : S.MANSION) : r < 0.9 ? S.PUNCHED : S.CONCRETE);
  }
  if (h <= 60) {
    if (com) return r < 0.28 ? S.PUNCHED : r < 0.5 ? S.STRIP : r < 0.72 ? S.GLASS : r < 0.82 ? (h < 45 ? S.RETAIL : S.GLASS) : r < 0.9 ? S.BRICK : S.MANSION;
    return r < 0.58 ? S.MANSION : r < 0.72 ? S.BRICK : r < 0.86 ? S.PUNCHED : r < 0.94 ? S.STRIP : S.GLASS;
  }
  return r < 0.55 ? S.GLASS : r < 0.78 ? S.PUNCHED : r < 0.9 ? S.STRIP : S.MANSION;
}

async function load(m, sig) {
  const t0 = performance.now();
  const D = await draco();
  aborted(sig);
  if (m.plain) plainDirs.add(dirOf(m.url));
  const f = await fetchTile(m.url, sig, m.texBudget > 0);
  aborted(sig);
  const t1 = performance.now();
  const j = f.json, bin = f.bin, binOff = f.binOff;
  let rtc = (j.extensions && j.extensions.CESIUM_RTC && j.extensions.CESIUM_RTC.center) || f.rtc || [0, 0, 0];
  if (!Array.isArray(rtc)) rtc = [0, 0, 0];
  const view = (i) => { const bv = j.bufferViews[i], o = (bv.byteOffset || 0) - binOff; return bin.subarray(o, o + bv.byteLength); };

  // ---- decode the primitives ----
  const prims = [];
  const dec = new D.Decoder();
  const readAttr = (mesh, id, nv) => {
    const at = dec.GetAttributeByUniqueId(mesh, id), nc = at.num_components(), n = nv * nc, ptr = D._malloc(n * 4);
    dec.GetAttributeDataArrayForAllPoints(mesh, at, D.DT_FLOAT32, n * 4, ptr);
    const a = new Float32Array(D.HEAPF32.buffer, ptr, n).slice(); D._free(ptr); return a;
  };
  const visit = (ni, M) => {
    const n = j.nodes[ni], W = mul(M, nodeMatrix(n));
    if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
      const e = p.extensions && p.extensions.KHR_draco_mesh_compression;
      if (!e || (p.mode != null && p.mode !== 4)) continue;
      const data = view(e.bufferView), buf = new D.DecoderBuffer();
      buf.Init(new Int8Array(data.buffer, data.byteOffset, data.length), data.length);
      const mesh = new D.Mesh(), st = dec.DecodeBufferToMesh(buf, mesh);
      if (st.ok() && mesh.ptr) {
        const nv = mesh.num_points(), nf = mesh.num_faces(), A = e.attributes;
        const ip = D._malloc(nf * 12); dec.GetTrianglesUInt32Array(mesh, nf * 12, ip);
        const index = new Uint32Array(D.HEAPU32.buffer, ip, nf * 3).slice(); D._free(ip);
        const idAttr = A._BATCHID != null ? A._BATCHID : A._FEATURE_ID_0;
        prims.push({ nv, nf, index, W, mat: (j.materials || [])[p.material] || {},
          P: readAttr(mesh, A.POSITION, nv), N: A.NORMAL != null ? readAttr(mesh, A.NORMAL, nv) : null,
          T: A.TEXCOORD_0 != null ? readAttr(mesh, A.TEXCOORD_0, nv) : null, B: idAttr != null ? readAttr(mesh, idAttr, nv) : null });
      }
      D.destroy(mesh); D.destroy(buf);
    }
    if (n.children) for (const c of n.children) visit(c, W);
  };
  const scene = (j.scenes || [])[j.scene || 0];
  for (const ni of (scene ? scene.nodes : [0])) visit(ni, IDENT);
  D.destroy(dec);
  const t2 = performance.now();

  // ---- pass 1: ECEF → world x/z + height per vertex; ground level, top and bounding rectangle per building ----
  let nb = 0;
  for (const p of prims) if (p.B) for (let i = 0; i < p.nv; i++) if (p.B[i] + 1 > nb) nb = p.B[i] + 1;
  nb = Math.max(1, nb | 0);
  const gmin = new Float64Array(nb).fill(Infinity), top = new Float64Array(nb).fill(-Infinity);
  const ST = 12, bld = new Float64Array(nb * ST);
  for (let b = 0; b < nb; b++) { bld[b * ST] = bld[b * ST + 1] = Infinity; bld[b * ST + 2] = bld[b * ST + 3] = -Infinity; }
  let sl = 0, sp = 0, sn = 0, ax0 = Infinity, az0 = Infinity, ax1 = -Infinity, az1 = -Infinity;
  for (const p of prims) {
    const W = p.W, P = p.P, X = p.X = new Float64Array(p.nv), Z = p.Z = new Float64Array(p.nv), H = p.H = new Float32Array(p.nv);
    for (let i = 0; i < p.nv; i++) {
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
      const gx = W[0] * px + W[4] * py + W[8] * pz + W[12], gy = W[1] * px + W[5] * py + W[9] * pz + W[13], gz = W[2] * px + W[6] * py + W[10] * pz + W[14];
      // glTF is y-up, 3D Tiles is z-up: tile (x, y, z) = glTF (x, −z, y); then + RTC_CENTER → ECEF
      const ex = rtc[0] + gx, ey = rtc[1] - gz, ez = rtc[2] + gy;
      const pp = Math.hypot(ex, ey), th = Math.atan2(ez * EA, pp * EB), s3 = Math.sin(th), c3 = Math.cos(th);
      const lat = Math.atan2(ez + EP2 * EB * s3 * s3 * s3, pp - EE2 * EA * c3 * c3 * c3), sl1 = Math.sin(lat);
      const h = pp / Math.cos(lat) - EA / Math.sqrt(1 - EE2 * sl1 * sl1);
      const lon = Math.atan2(ey, ex) / D2R, la = lat / D2R;
      const x = (lon - CFG.lon0) * CFG.mx, z = -(la - CFG.lat0) * CFG.mz;
      X[i] = x; Z[i] = z; H[i] = h; sl += lon; sp += la; sn++;
      const b = p.B ? p.B[i] | 0 : 0;
      if (h < gmin[b]) gmin[b] = h;
      if (h > top[b]) top[b] = h;
      const r = b * ST;
      if (x < bld[r]) bld[r] = x; if (x > bld[r + 2]) bld[r + 2] = x;
      if (z < bld[r + 1]) bld[r + 1] = z; if (z > bld[r + 3]) bld[r + 3] = z;
      if (x < ax0) ax0 = x; if (x > ax1) ax1 = x; if (z < az0) az0 = z; if (z > az1) az1 = z;
    }
  }
  if (!sn) throw new Error('empty tile');
  const hs = CFG.hs, ox = m.ox, oz = m.oz;
  // The editions of a tile (with photos, without) hold the same buildings in another order: numbered as in the tile on screen, whose openings go by number
  if (m.like && m.like.length === nb * ST) {
    const L = m.like, to = new Int32Array(nb).fill(-1), used = new Uint8Array(nb);
    let all = true;
    for (let b = 0; b < nb && all; b++) {
      const r = b * ST, h = (top[b] - gmin[b]) * hs;
      let best = 1.5, at = -1;
      const none = !(bld[r] < Infinity);      // (a number that no triangle has)
      for (let q = 0; q < nb; q++) {
        const o = q * ST, d = none || !(L[o] < Infinity) ? none && !(L[o] < Infinity) ? 0 : Infinity : Math.abs(L[o] - bld[r]) + Math.abs(L[o + 1] - bld[r + 1]) + Math.abs(L[o + 2] - bld[r + 2]) + Math.abs(L[o + 3] - bld[r + 3]) + Math.abs(L[o + 4] - h);
        if (d < best && !used[q]) { best = d; at = q; }
      }
      if (at < 0) all = false; else { to[b] = at; used[at] = 1; }
    }
    if (all) {
      const b0 = bld.slice(), g0 = gmin.slice(), t0 = top.slice();
      for (let b = 0; b < nb; b++) { const q = to[b]; gmin[q] = g0[b]; top[q] = t0[b]; for (let k = 0; k < ST; k++) bld[q * ST + k] = b0[b * ST + k]; }
      for (const p of prims) if (p.B) for (let i = 0; i < p.nv; i++) p.B[i] = to[p.B[i] | 0];
    }
  }
  for (let b = 0; b < nb; b++) {
    const r = b * ST;
    bld[r + 4] = Number.isFinite(top[b]) ? (top[b] - gmin[b]) * hs : 0;
    bld[r + 5] = (bld[r] + bld[r + 2]) / 2; bld[r + 6] = (bld[r + 1] + bld[r + 3]) / 2;
    bld[r + 10] = Number.isFinite(gmin[b]) ? gmin[b] : 0;
  }
  // y = 0 at the building's own lowest vertex; where that is in the world (bld[10]) is the main thread's business
  for (const p of prims) { const Y = p.Y = new Float32Array(p.nv); for (let i = 0; i < p.nv; i++) Y[i] = (p.H[i] - gmin[p.B ? p.B[i] | 0 : 0]) * hs; }

  // ---- pass 2 over all triangles: roof height map, ground-level wall lines, footprint area, a point inside each footprint ----
  const res = Math.max(0.6, Math.max(ax1 - ax0, az1 - az0) / 400);
  const hx0 = Math.floor(ax0 / res) * res, hz0 = Math.floor(az0 / res) * res;
  const hnx = Math.max(1, Math.ceil((ax1 - hx0) / res) + 1), hnz = Math.max(1, Math.ceil((az1 - hz0) / res) + 1);
  const hm = new Uint16Array(hnx * hnz);
  const area = new Float64Array(nb), bigTri = new Float64Array(nb);
  // Where a building stands on the ground: its ground faces (most models have them); for models without, the outline
  // of the roofs. Kept as bit 15 of the height map and used for collision (see Plateau.solidAt).
  const upA = new Float64Array(nb), dnA = new Float64Array(nb);
  for (const p of prims) {
    const X = p.X, Z = p.Z, Y = p.Y, I = p.index, B = p.B;
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k], b2 = I[k + 1], c = I[k + 2];
      const ny = (Z[b2] - Z[a]) * (X[c] - X[a]) - (X[b2] - X[a]) * (Z[c] - Z[a]);
      if (ny > 0) upA[B ? B[a] | 0 : 0] += ny; else if (Y[a] < 1 && Y[b2] < 1 && Y[c] < 1) dnA[B ? B[a] | 0 : 0] -= ny;
    }
  }
  const byGround = new Uint8Array(nb);
  for (let b = 0; b < nb; b++) byGround[b] = dnA[b] > upA[b] * 0.5 ? 1 : 0;
  // ground-level walls: per triangle [building, wall plane, from, to (along the wall), the two end points, foot height]
  const WL = 9, wl = [];
  for (const p of prims) {
    const X = p.X, Z = p.Z, Y = p.Y, I = p.index, B = p.B;
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k], b2 = I[k + 1], c = I[k + 2], bi = B ? B[a] | 0 : 0;
      const x0 = X[a], z0 = Z[a], y0 = Y[a], x1 = X[b2], z1 = Z[b2], y1 = Y[b2], x2 = X[c], z2 = Z[c], y2 = Y[c];
      const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0, e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-9) continue;
      const uy = ny / nl;
      if (uy > 0.5) { // roof: footprint area and the largest roof triangle's centre (a point safely inside the building)
        const ar = ny * 0.5; area[bi] += ar;
        if (ar > bigTri[bi]) { bigTri[bi] = ar; bld[bi * ST + 5] = (x0 + x1 + x2) / 3; bld[bi * ST + 6] = (z0 + z1 + z2) / 3; }
      }
      if (Math.abs(uy) > 0.02) { // height map: cell centres inside the triangle take its height
        const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
        const solid = bld[bi * ST + 4] >= SOLID_MIN && (byGround[bi] ? uy < -0.5 && y0 < 1 && y1 < 1 && y2 < 1 : uy > 0.5);
        if (Math.abs(den) > 1e-9) {
          const c0 = Math.max(0, Math.ceil((Math.min(x0, x1, x2) - hx0) / res - 0.5)), c1 = Math.min(hnx - 1, Math.floor((Math.max(x0, x1, x2) - hx0) / res - 0.5));
          const r0 = Math.max(0, Math.ceil((Math.min(z0, z1, z2) - hz0) / res - 0.5)), r1 = Math.min(hnz - 1, Math.floor((Math.max(z0, z1, z2) - hz0) / res - 0.5));
          for (let r = r0; r <= r1; r++) {
            const pz = hz0 + (r + 0.5) * res;
            for (let q = c0; q <= c1; q++) {
              const px = hx0 + (q + 0.5) * res;
              const w0 = ((z1 - z2) * (px - x2) + (x2 - x1) * (pz - z2)) / den, w1 = ((z2 - z0) * (px - x2) + (x0 - x2) * (pz - z2)) / den, w2 = 1 - w0 - w1;
              if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
              const v = Math.min(32767, Math.max(1, Math.round((w0 * y0 + w1 * y1 + w2 * y2) * 10) + 1)), o = r * hnx + q, cur = hm[o];
              hm[o] = (v > (cur & 32767) ? v : cur & 32767) | (cur & 32768) | (solid ? 32768 : 0);
            }
          }
        }
      } else if (Math.min(y0, y1, y2) < 1.0 && Math.max(y0, y1, y2) > 1.6) { // wall standing on the ground: its line on the map
        // The plane of the wall on a grid of 1° × 0.1 m. Along and across are measured in the frame of the grid cell, so
        // that all triangles of a wall share them; the end points are the triangle's own corners.
        const ab = Math.round(Math.atan2(nz, nx) * 57.29578) % 360, an = ab / 57.29578, ca = Math.cos(an), sa = Math.sin(an);
        const lx0 = x0 - ox, lz0 = z0 - oz, lx1 = x1 - ox, lz1 = z1 - oz, lx2 = x2 - ox, lz2 = z2 - oz;
        const s0 = lz0 * ca - lx0 * sa, s1 = lz1 * ca - lx1 * sa, s2 = lz2 * ca - lx2 * sa;
        let lo = 0, hi = 0, sl2 = s0, sh2 = s0;
        if (s1 < sl2) { sl2 = s1; lo = 1; } if (s2 < sl2) { sl2 = s2; lo = 2; }
        if (s1 > sh2) { sh2 = s1; hi = 1; } if (s2 > sh2) { sh2 = s2; hi = 2; }
        const off = Math.round(((lx0 + lx1 + lx2) * ca + (lz0 + lz1 + lz2) * sa) / 3 * 10);
        wl.push(bi, ((ab + 360) % 360) * 131072 + off + 65536, sl2, sh2, lo === 0 ? lx0 : lo === 1 ? lx1 : lx2, lo === 0 ? lz0 : lo === 1 ? lz1 : lz2,
          hi === 0 ? lx0 : hi === 1 ? lx1 : lx2, hi === 0 ? lz0 : hi === 1 ? lz1 : lz2, Math.min(y0, y1, y2));
      }
    }
  }
  // The real wall lines of every building (never a stand-in rectangle: that would wall off open ground between wings):
  // the triangles of one wall, joined where they overlap or touch, give one line per straight stretch of wall.
  const order = new Uint32Array(wl.length / WL);
  for (let i = 0; i < order.length; i++) order[i] = i * WL;
  order.sort((a, b) => wl[a] - wl[b] || wl[a + 1] - wl[b + 1] || wl[a + 2] - wl[b + 2]);
  const segA = [], segB = [], segOf = new Int32Array(nb + 1);
  {
    let cur = -1, keys = null, n0 = 0;
    const flush = (q) => {   // q: [building, plane, from, to, ax, az, bx, bz, foot]
      if (q[3] - q[2] <= 0.2 || segA.length - n0 >= 12000) return;
      const ka = Math.round(q[4] * 4) + ':' + Math.round(q[5] * 4), kb = Math.round(q[6] * 4) + ':' + Math.round(q[7] * 4), key = ka + '|' + kb;
      if (keys.has(key)) return;
      keys.add(key); segA.push(q[4], q[5], q[6], q[7]); segB.push(q[8]);
    };
    let run = null;
    for (let i = 0; i < order.length; i++) {
      const o = order[i], b = wl[o];
      if (b !== cur) { if (run) { flush(run); run = null; } for (let q = cur + 1; q <= b; q++) segOf[q] = segA.length / 4; cur = b; keys = new Set(); n0 = segA.length; }
      if (run && run[1] === wl[o + 1] && wl[o + 2] <= run[3] + 0.05) {
        if (wl[o + 3] > run[3]) { run[3] = wl[o + 3]; run[6] = wl[o + 6]; run[7] = wl[o + 7]; }
        if (wl[o + 8] < run[8]) run[8] = wl[o + 8];
      } else { if (run) flush(run); run = wl.slice(o, o + WL); }
    }
    if (run) flush(run);
    for (let q = cur + 1; q <= nb; q++) segOf[q] = segA.length / 4;
  }
  const segs = new Float32Array(segA), segb = new Float32Array(segB);
  for (let b = 0; b < nb; b++) {
    const r = b * ST;
    bld[r + 7] = area[b]; bld[r + 8] = segOf[b];
    bld[r + 9] = segOf[b + 1] - segOf[b];   // 0: nothing stands on the ground here (canopy, roof part): nothing to walk into
  }
  const t3 = performance.now();

  // ---- photo textures: one group per image; everything else goes to the plain (facade shader) mesh ----
  const lonC = sl / sn, latC = sp / sn;
  const lam = lonC * D2R, phi = latC * D2R, sLa = Math.sin(lam), cLa = Math.cos(lam), sPh = Math.sin(phi), cPh = Math.cos(phi);
  const imgKey = new Map(), groups = new Map(), plainPrims = [];
  let totalPx = 0, maxSide = 1;
  const texOf = (mat) => {
    const bt = mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorTexture;
    if (!bt || !m.texBudget || !f.full) return null;
    const tx = (j.textures || [])[bt.index]; if (!tx) return null;
    const src = tx.extensions && tx.extensions.EXT_texture_webp ? tx.extensions.EXT_texture_webp.source : tx.source;
    const im = (j.images || [])[src]; if (!im || im.bufferView == null) return null;
    const smp = (j.samplers || [])[tx.sampler] || {};
    return { src, im, repeat: (smp.wrapS || 10497) !== 33071 || (smp.wrapT || 10497) !== 33071 };
  };
  for (const p of prims) {
    const t = p.T ? texOf(p.mat) : null;
    if (!t) { plainPrims.push(p); continue; }
    const d = view(t.im.bufferView);
    let ik = imgKey.get(t.src);
    if (!ik) { // identical images are stored several times in nusamai tiles: key by size + sampled bytes
      let hh = d.length; const step = Math.max(1, (d.length / 512) | 0);
      for (let q = 0; q < d.length; q += step) hh = (Math.imul(hh, 31) + d[q]) >>> 0;
      ik = d.length + ':' + hh; imgKey.set(t.src, ik);
    }
    const key = ik + (t.repeat ? 'r' : 'c');
    let g = groups.get(key);
    if (!g) {
      g = { prims: [], nv: 0, ni: 0, tex: t, bytes: d, size: imageSize(d, t.im.mimeType) };
      const sz = g.size || [1024, 1024]; totalPx += sz[0] * sz[1]; maxSide = Math.max(maxSide, sz[0], sz[1]);
      groups.set(key, g);
    }
    g.prims.push(p); g.nv += p.nv; g.ni += p.nf * 3;
  }
  const scale = Math.min(1, totalPx > m.texBudget ? Math.sqrt(m.texBudget / totalPx) : 1, (CFG.maxTex || 4096) / maxSide);
  const out = [], transfer = [bld.buffer, segs.buffer, segb.buffer, hm.buffer];
  let tris = 0, texPx = 0, texFail = 0, darkTris = 0;
  const darkPrims = [], STAT = CFG.debug ? new Float64Array(16) : null;
  const lit = new Float64Array(nb * 4);   // per building: colour sum (linear, exposure-corrected) and weight of its sunlit walls
  let liftTris = 0;
  const invS = 1 / CFG.ws, invH = 1 / CFG.hs;
  for (const g of groups.values()) {
    let image = null;
    try { image = await decodeImage(g.bytes, g.tex.im.mimeType, g.size, scale); } catch (e) { image = null; }
    if (sig.aborted) { if (image) image.close(); for (const o of out) closeImages(o); aborted(sig); }
    if (!image) { texFail++; for (const p of g.prims) plainPrims.push(p); continue; }
    const lm = lumaMap(image), rep = !!g.tex.repeat;
    let keep = 0, gain = null;
    { let vo = 0; for (const p of g.prims) { p.vo = vo; vo += p.nv; } }
    if (lm) {
      const lw = lm.w, lh = lm.h, ld = lm.data, lc = lm.rgba;
      const exp = lm.mean > 0 ? Math.max(1, Math.min(2.4, 0.27 / lm.mean)) : 1.5;   // as the renderer's exposure gain
      const at = (u, v) => {
        if (rep) { u -= Math.floor(u); v -= Math.floor(v); } else { u = u < 0 ? 0 : u > 1 ? 1 : u; v = v < 0 ? 0 : v > 1 ? 1 : v; }
        return Math.min(lh - 1, (v * lh) | 0) * lw + Math.min(lw - 1, (u * lw) | 0);
      };
      const faces = new Map();
      for (const p of g.prims) {
        const X = p.X, Z = p.Z, Y = p.Y, I = p.index, B = p.B, T = p.T, fw = p.face = new Array(p.nf);
        p.dark = new Uint8Array(p.nf);
        for (let k = 0, ti = 0; k < I.length; k += 3, ti++) {
          const a = I[k], b2 = I[k + 1], c = I[k + 2], bi = B ? B[a] | 0 : 0;
          const e1x = X[b2] - X[a], e1y = Y[b2] - Y[a], e1z = Z[b2] - Z[a], e2x = X[c] - X[a], e2y = Y[c] - Y[a], e2z = Z[c] - Z[a];
          const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (nl < 1e-7) continue;
          const wall = Math.abs(ny) <= 0.5 * nl;
          const key = !wall ? bi + (ny > 0 ? ':r' : ':s')
            : bi + ':' + Math.round(Math.atan2(nz, nx) * 30) + ':' + Math.round((X[a] * nx + Z[a] * nz) / Math.sqrt(nx * nx + nz * nz) * 2.5);
          let fc = faces.get(key);
          if (!fc) { fc = { sum: 0, w: 0, r: 0, g: 0, b: 0, bi, wall, cls: 0, gain: 32 }; faces.set(key, fc); }
          const u0 = T[a * 2], v0 = T[a * 2 + 1], u1 = T[b2 * 2], v1 = T[b2 * 2 + 1], u2 = T[c * 2], v2 = T[c * 2 + 1], uc = (u0 + u1 + u2) / 3, vc = (v0 + v1 + v2) / 3;
          const q0 = at(uc, vc), q1 = at((uc + u0) / 2, (vc + v0) / 2), q2 = at((uc + u1) / 2, (vc + v1) / 2), q3 = at((uc + u2) / 2, (vc + v2) / 2);
          fc.sum += (ld[q0] + ld[q1] + ld[q2] + ld[q3]) / 4 * nl; fc.w += nl; fw[ti] = fc;
          fc.r += (LIN[lc[q0 * 4]] + LIN[lc[q1 * 4]] + LIN[lc[q2 * 4]] + LIN[lc[q3 * 4]]) / 4 * nl;
          fc.g += (LIN[lc[q0 * 4 + 1]] + LIN[lc[q1 * 4 + 1]] + LIN[lc[q2 * 4 + 1]] + LIN[lc[q3 * 4 + 1]]) / 4 * nl;
          fc.b += (LIN[lc[q0 * 4 + 2]] + LIN[lc[q1 * 4 + 2]] + LIN[lc[q2 * 4 + 2]] + LIN[lc[q3 * 4 + 2]]) / 4 * nl;
        }
      }
      for (const fc of faces.values()) {
        if (!(fc.w > 0)) continue;
        const L = fc.sum / fc.w;
        if (L < BLACK_LUMA) fc.cls = 2;
        else if (L < DARK_LUMA) { fc.cls = 1; fc.gain = Math.round(Math.min(LIFT_MAX, LIN[Math.round(L + (DARK_LUMA - L) * LIFT)] / LIN[Math.round(L)]) * 32); }
        else if (fc.wall && L >= 60) { const o = fc.bi * 4; lit[o] += fc.r * exp; lit[o + 1] += fc.g * exp; lit[o + 2] += fc.b * exp; lit[o + 3] += fc.w; }
        if (STAT) STAT[Math.min(15, (L / 8) | 0)] += fc.w;
      }
      for (const p of g.prims) {
        const I = p.index;
        for (let ti = 0; ti < p.nf; ti++) {
          const fc = p.face[ti];
          if (fc && fc.cls === 2) { p.dark[ti] = 1; darkTris++; continue; }
          keep++;
          if (fc && fc.cls === 1) {
            if (!gain) gain = new Uint8Array(g.nv).fill(32);
            for (let q = 0; q < 3; q++) { const vi = p.vo + I[ti * 3 + q]; if (fc.gain > gain[vi]) gain[vi] = fc.gain; }
            liftTris++;
          }
        }
      }
      for (const p of g.prims) p.face = null;
    } else for (const p of g.prims) keep += p.nf;
    if (!keep) { image.close(); for (const p of g.prims) { p.dark = null; plainPrims.push(p); } continue; }
    const iw = image.width, ih = image.height, strips = await cutStrips(image);
    if (sig.aborted) { image.close(); if (strips) for (const b of strips) b.close(); for (const o of out) closeImages(o); aborted(sig); }
    if (strips) { image.close(); image = null; transfer.push(...strips); } else transfer.push(image);
    texPx += iw * ih;
    const pos = new Float32Array(g.nv * 3), nrm = new Int8Array(g.nv * 3), uv = new Float32Array(g.nv * 2), bid = new Uint16Array(g.nv);
    const index = g.nv > 65535 ? new Uint32Array(keep * 3) : new Uint16Array(keep * 3);
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    let vo = 0;
    for (const p of g.prims) {
      const W = p.W;
      for (let i = 0; i < p.nv; i++) {
        const o = (vo + i) * 3, x = p.X[i] - ox, y = p.Y[i], z = p.Z[i] - oz;
        pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
        if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (z < box[2]) box[2] = z; if (x > box[3]) box[3] = x; if (y > box[4]) box[4] = y; if (z > box[5]) box[5] = z;
        // normal: node rotation → ECEF → local east/north/up at the tile centre → world (x east, y up, z south), un-scaled
        let wx = 0, wy = 1, wz = 0;
        if (p.N) {
          const ax = p.N[i * 3], ay = p.N[i * 3 + 1], az = p.N[i * 3 + 2];
          const gx = W[0] * ax + W[4] * ay + W[8] * az, gy = W[1] * ax + W[5] * ay + W[9] * az, gz = W[2] * ax + W[6] * ay + W[10] * az;
          const ex = gx, ey = -gz, ez = gy;
          const e = -sLa * ex + cLa * ey, n = -sPh * cLa * ex - sPh * sLa * ey + cPh * ez, u = cPh * cLa * ex + cPh * sLa * ey + sPh * ez;
          wx = e * invS; wy = u * invH; wz = -n * invS;
          const l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;
        }
        nrm[o] = Math.round(wx * 127); nrm[o + 1] = Math.round(wy * 127); nrm[o + 2] = Math.round(wz * 127);
        uv[(vo + i) * 2] = p.T[i * 2]; uv[(vo + i) * 2 + 1] = p.T[i * 2 + 1];
        bid[vo + i] = p.B ? p.B[i] : 0;
      }
      vo += p.nv;
    }
    // building by building, the triangles of each in the order they came in
    const off = new Uint32Array(nb + 1), at = new Uint32Array(nb + 1);
    for (const p of g.prims) { const I = p.index, B = p.B, dk = p.dark; for (let k = 0, ti = 0; k < I.length; k += 3, ti++) if (!dk || !dk[ti]) at[B ? B[I[k]] | 0 : 0]++; }
    for (let b = 0, n = 0; b <= nb; b++) { off[b] = n; n += at[b]; at[b] = off[b] * 3; }
    vo = 0;
    for (const p of g.prims) {
      const I = p.index, B = p.B, dk = p.dark;
      for (let k = 0, ti = 0; k < I.length; k += 3, ti++) {
        if (dk && dk[ti]) continue;
        const b = B ? B[I[k]] | 0 : 0, io = at[b]; at[b] = io + 3;
        index[io] = I[k] + vo; index[io + 1] = I[k + 1] + vo; index[io + 2] = I[k + 2] + vo;
      }
      vo += p.nv;
    }
    tris += keep;
    if (darkTris) for (const p of g.prims) if (p.dark) darkPrims.push(p);
    out.push({ pos, nrm, uv, index, image, strips, iw, ih, repeat: rep, box, lum: lm ? lm.mean : 0, gain, bid, off });
    transfer.push(pos.buffer, nrm.buffer, uv.buffer, index.buffer, bid.buffer, off.buffer);
    if (gain) transfer.push(gain.buffer);
  }

  // ---- buildings without photo: the game's facade shader (bays × storeys from real wall lengths and heights) ----
  // (whole primitives without photo, plus the black-photo triangles taken out of the photo groups above)
  // The plain mesh begins with room for the foundation walls (see js/plateau.js: _skirt): 6 vertices for SKIRT_SHARE of
  // the wall lines (a foundation shows only where the ground falls away under a wall).
  let plain = null, ptris = 0, tintOf = null;
  const skirt = segb.length ? Math.ceil(segb.length * SKIRT_SHARE) + 16 : 0, sv = skirt * 6;
  const srcP = [], srcK = [];
  for (const p of plainPrims) for (let k = 0; k < p.index.length; k += 3) { srcP.push(p); srcK.push(k); }
  const nWhole = srcK.length;   // from here on: single faces of photo-textured buildings whose own photo is black
  for (const p of new Set(darkPrims)) for (let k = 0, ti = 0; k < p.index.length; k += 3, ti++) if (p.dark[ti]) { srcP.push(p); srcK.push(k); }
  ptris = srcK.length;
  // (building by building, too: ord[ti] = the one that comes as number ti)
  const ord = new Uint32Array(ptris), poff = new Uint32Array(nb + 1);
  {
    const at = new Uint32Array(nb + 1), of = (q) => { const p = srcP[q]; return p.B ? p.B[p.index[srcK[q]]] | 0 : 0; };
    for (let q = 0; q < ptris; q++) at[of(q)]++;
    for (let b = 0, n = 0; b <= nb; b++) { poff[b] = n + skirt * 2; const c = at[b]; at[b] = n; n += c; }
    for (let q = 0; q < ptris; q++) ord[at[of(q)]++] = q;
  }
  if (ptris || skirt) {
    const F = CFG.fac, ws2 = CFG.ws * CFG.ws;
    // built-up core (many mid/high-rise footprints): small low buildings there are shops, not detached houses
    let tot = 0, tall = 0, mid = 0;
    for (let b = 0; b < nb; b++) { const a = area[b], h = bld[b * ST + 4] / hs; tot += a; if (h > 20) tall += a; if (h > 11) mid += a; }
    const urban = tot > 0 && (tall > tot * 0.3 || mid > tot * 0.6);
    const style = new Int8Array(nb).fill(-1), tint = new Uint8Array(nb * 3), roofC = new Uint8Array(nb * 3), house = new Uint8Array(nb), fh = new Float32Array(nb);
    const styleOf = (b) => {
      const r = b * ST, hv = hash2(bld[r + 5], bld[r + 6]), h = bld[r + 4] / hs, ar = (area[b] || (bld[r + 2] - bld[r]) * (bld[r + 3] - bld[r + 1]) * 0.7) / ws2;
      const s = pickStyle(h, ar, (hv & 1023) / 1024, urban), tl = F.tints[s], tc = tl[((((hv >>> 10) & 1023) / 1024) * tl.length) | 0], sh = 0.9 + ((hv >>> 20) & 255) / 255 * 0.14;
      style[b] = s; house[b] = s === F.S.STUCCO || s === F.S.SIDING ? 1 : 0;
      tint[b * 3] = Math.min(255, tc[0] * sh); tint[b * 3 + 1] = Math.min(255, tc[1] * sh); tint[b * 3 + 2] = Math.min(255, tc[2] * sh);
      const rl = house[b] ? F.roofTile : F.roofFlat, rc = rl[(hv >>> 12) % rl.length];
      roofC[b * 3] = rc[0]; roofC[b * 3 + 1] = rc[1]; roofC[b * 3 + 2] = rc[2];
      const H = Math.max(bld[r + 4], 1), fl = F.dim[s][1];
      fh[b] = H / Math.max(1, Math.round(H / fl));
    };
    // walls: triangles of one building lying in one vertical plane form a wall; its length sets the number of bays
    const walls = new Map(), triWall = new Array(ptris), longest = new Float32Array(nb), doorWall = new Array(nb);
    const nvp = sv + ptris * 3, pos = new Float32Array(nvp * 3), nrm = new Int8Array(nvp * 3), col = new Uint8Array(nvp * 3), fuv = new Float32Array(nvp * 3), bid = new Uint16Array(nvp);
    bid.fill(65535, 0, sv);
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    let ti = 0;
    for (; ti < ptris; ti++) {
      const p = srcP[ord[ti]], k = srcK[ord[ti]];
      const X = p.X, Z = p.Z, Y = p.Y, I = p.index, B = p.B;
      {
        const a = I[k], b2 = I[k + 1], c = I[k + 2], bi = B ? B[a] | 0 : 0;
        const x0 = X[a], z0 = Z[a], y0 = Y[a], x1 = X[b2], z1 = Z[b2], y1 = Y[b2], x2 = X[c], z2 = Z[c], y2 = Y[c];
        const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0, e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (nl < 1e-9) { nx = 0; ny = 1; nz = 0; } else { nx /= nl; ny /= nl; nz /= nl; }
        const o = sv * 3 + ti * 9;
        pos[o] = x0 - ox; pos[o + 1] = y0; pos[o + 2] = z0 - oz; pos[o + 3] = x1 - ox; pos[o + 4] = y1; pos[o + 5] = z1 - oz; pos[o + 6] = x2 - ox; pos[o + 7] = y2; pos[o + 8] = z2 - oz;
        for (let q = 0; q < 9; q += 3) {
          nrm[o + q] = Math.round(nx * 127); nrm[o + q + 1] = Math.round(ny * 127); nrm[o + q + 2] = Math.round(nz * 127);
          const x = pos[o + q], y = pos[o + q + 1], z = pos[o + q + 2];
          if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (z < box[2]) box[2] = z; if (x > box[3]) box[3] = x; if (y > box[4]) box[4] = y; if (z > box[5]) box[5] = z;
        }
        bid[sv + ti * 3] = bid[sv + ti * 3 + 1] = bid[sv + ti * 3 + 2] = bi;
        if (style[bi] < 0) styleOf(bi);
        if (Math.abs(ny) < 0.5 && nl >= 1e-9) {
          const hl = Math.sqrt(nx * nx + nz * nz), ux = nx / hl, uz = nz / hl, tx = -uz, tz = ux;
          const key = bi + ':' + Math.round(Math.atan2(uz, ux) * 30) + ':' + Math.round((x0 * ux + z0 * uz) * 2.5);
          let w = walls.get(key);
          if (!w) { w = { tx, tz, lo: Infinity, hi: -Infinity, b: bi }; walls.set(key, w); }
          const s0 = x0 * w.tx + z0 * w.tz, s1 = x1 * w.tx + z1 * w.tz, s2 = x2 * w.tx + z2 * w.tz;
          w.lo = Math.min(w.lo, s0, s1, s2); w.hi = Math.max(w.hi, s0, s1, s2);
          triWall[ti] = w;
        } else triWall[ti] = ny >= 0.5 ? 1 : 2; // roof / soffit
      }
    }
    for (const w of walls.values()) { const L = w.hi - w.lo; if (L > longest[w.b]) { longest[w.b] = L; doorWall[w.b] = w; } }
    const bxr = Math.floor(ox / F.roofFlatP) * F.roofFlatP, bzr = Math.floor(oz / F.roofFlatP) * F.roofFlatP, PP = F.plain;
    for (ti = 0; ti < ptris; ti++) {
      const p = srcP[ord[ti]], k = srcK[ord[ti]];
      const X = p.X, Z = p.Z, Y = p.Y, I = p.index, B = p.B;
      {
        const bi = B ? B[I[k]] | 0 : 0, w = triWall[ti], o = sv * 3 + ti * 9, s = style[bi];
        for (let q = 0; q < 3; q++) {
          const vi = I[k + q], x = X[vi], z = Z[vi], y = Y[vi], oo = o + q * 3;
          if (w === 1) { // roof: sheet roofing, tiles on the pitched roofs of houses
            const pitched = house[bi] && nrm[o + 1] < 124;
            const per = pitched ? F.roofTileP : F.roofFlatP;
            fuv[oo] = (x - bxr) / per; fuv[oo + 1] = (z - bzr) / per; fuv[oo + 2] = pitched ? -3 : -2;
            col[oo] = roofC[bi * 3]; col[oo + 1] = roofC[bi * 3 + 1]; col[oo + 2] = roofC[bi * 3 + 2];
          } else if (w === 2) {
            fuv[oo] = (x - bxr) / PP; fuv[oo + 1] = (z - bzr) / PP; fuv[oo + 2] = -1;
            col[oo] = F.soffit[0]; col[oo + 1] = F.soffit[1]; col[oo + 2] = F.soffit[2];
          } else if (ord[ti] >= nWhole && lit[bi * 4 + 3] > 0) { // the unseen side of a photographed building: plain, in its own colour
            const lo = bi * 4, lw = lit[lo + 3] / 255;
            fuv[oo] = (x * w.tx + z * w.tz - w.lo) / PP; fuv[oo + 1] = y / PP; fuv[oo + 2] = -1;
            col[oo] = Math.min(255, lit[lo] / lw); col[oo + 1] = Math.min(255, lit[lo + 1] / lw); col[oo + 2] = Math.min(255, lit[lo + 2] / lw);
          } else {
            const L = w.hi - w.lo, sAlong = x * w.tx + z * w.tz - w.lo, bay = F.dim[s][0];
            if (L < bay * 0.55) { fuv[oo] = sAlong / PP; fuv[oo + 1] = y / PP; fuv[oo + 2] = -1; } // short return: plain wall
            else {
              fuv[oo] = sAlong / L * Math.max(1, Math.round(L / bay));
              // a detached house has one front door: only its longest wall gets the ground-floor layer
              fuv[oo + 1] = y / fh[bi] + (house[bi] && doorWall[bi] !== w ? 1 : 0);
              fuv[oo + 2] = s;
            }
            col[oo] = tint[bi * 3]; col[oo + 1] = tint[bi * 3 + 1]; col[oo + 2] = tint[bi * 3 + 2];
          }
        }
      }
    }
    tintOf = (b) => (style[b] >= 0 ? tint : null);
    plain = { pos, nrm, col, fuv, box, bid, off: poff, skirt };
    transfer.push(pos.buffer, nrm.buffer, col.buffer, fuv.buffer, bid.buffer, poff.buffer);
    tris += ptris;
  }
  // foundation walls: the colour of the building's own walls (its sunlit photographed walls, else its generated facade),
  // half way to bare concrete
  const skc = new Uint8Array(nb * 3);
  for (let b = 0; b < nb; b++) {
    let r = FOOT_RGB[0], g = FOOT_RGB[1], bl = FOOT_RGB[2];
    const lo = b * 4, tn = tintOf && tintOf(b);
    if (lit[lo + 3] > 0) { const lw = lit[lo + 3] / 255; r = Math.min(255, lit[lo] / lw); g = Math.min(255, lit[lo + 1] / lw); bl = Math.min(255, lit[lo + 2] / lw); }
    else if (tn) { r = tn[b * 3]; g = tn[b * 3 + 1]; bl = tn[b * 3 + 2]; }
    skc[b * 3] = (r + FOOT_RGB[0]) * 0.5 * FOOT_SHADE; skc[b * 3 + 1] = (g + FOOT_RGB[1]) * 0.5 * FOOT_SHADE; skc[b * 3 + 2] = (bl + FOOT_RGB[2]) * 0.5 * FOOT_SHADE;
  }
  transfer.push(skc.buffer);
  aborted(sig);
  const t4 = performance.now();
  self.postMessage({ type: 'tile', id: m.id, ok: true, groups: out, plain, bld, segs, segb, skc, hm: { x0: hx0, z0: hz0, res, nx: hnx, nz: hnz, data: hm },
    stats: { bytes: f.bytes, tris, plainTris: ptris, darkTris, liftTris, geomOnly: !f.full || !!m.shape, wallLuma: STAT, texPx, texSrcPx: totalPx, texFail, buildings: nb, lines: segb.length, groups: out.length, range: !!f.range, whole: plainDirs.has(dirOf(m.url)),
      msFetch: t1 - t0, msDraco: t2 - t1, msBuild: t4 - t2 } }, transfer);
}

// tileset.json → the leaf tiles (full-detail content). Inner tiles of the FME tilesets only repeat a few prominent
// buildings in simplified form, so they are not used.
async function loadSet(m) {
  const ts = JSON.parse(new TextDecoder().decode((await fetchBytes(m.url, null, null)).data)), dir = m.url.replace(/[^/?#]*(\?.*)?$/, ''), rects = [], uris = [];
  const stack = [ts.root];
  while (stack.length) {
    const n = stack.pop(); if (!n) continue;
    const ch = n.children;
    if (ch && ch.length) { for (let i = 0; i < ch.length; i++) stack.push(ch[i]); continue; }
    const uri = n.content && (n.content.uri || n.content.url);
    if (!uri) continue;
    const g = (n.content.boundingVolume && n.content.boundingVolume.region) || (n.boundingVolume && n.boundingVolume.region);
    if (!g) continue;
    const x0 = (g[0] / D2R - CFG.lon0) * CFG.mx, x1 = (g[2] / D2R - CFG.lon0) * CFG.mx, z0 = -(g[3] / D2R - CFG.lat0) * CFG.mz, z1 = -(g[1] / D2R - CFG.lat0) * CFG.mz;
    rects.push(x0, z0, x1, z1); uris.push(/^https?:/.test(uri) ? uri : dir + uri);
  }
  const ra = new Float64Array(rects);
  self.postMessage({ type: 'set', id: m.id, ok: true, rects: ra, uris }, [ra.buffer]);
}

self.onmessage = (ev) => {
  const m = ev.data;
  if (m.type === 'init') { CFG = m; return; }
  if (m.type === 'cache') { CFG.cacheMB = m.mb; cacheTrim(); return; }
  if (m.type === 'near') { nearRank = new Map(); for (let i = 0; i < m.urls.length; i++) nearRank.set(m.urls[i], i); return; }
  if (m.type === 'cancel') { const ac = aborts.get(m.id); if (ac) ac.abort(); return; }
  if (m.type === 'set') { loadSet(m).catch(e => self.postMessage({ type: 'set', id: m.id, ok: false, error: String(e && e.message || e), status: (e && e.status) || 0 })); return; }
  if (m.type === 'load') {
    const ac = new AbortController(); aborts.set(m.id, ac);
    load(m, ac.signal).catch(e => self.postMessage({ type: 'tile', id: m.id, ok: false, aborted: ac.signal.aborted, error: String(e && e.message || e), status: (e && e.status) || 0 }))
      .then(() => aborts.delete(m.id));
  }
};
