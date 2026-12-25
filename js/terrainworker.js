/* Tokyo Walk — terrain tile worker (classic Worker, no imports).
 *
 * Fetches elevation PNG tiles of the Geospatial Information Authority of Japan (地理院タイル 標高タイル), decodes them
 * bit-exactly, merges the layers a tile needs (1 m laser DEM, 5 m laser DEM, 5 m photogrammetric DEM, 10 m contour DEM),
 * fills the pixels no layer covers (water surfaces, the sea) and posts back one height raster per tile.
 * Nothing here knows about the game's world frame: tiles are plain Web-Mercator XYZ tiles, 256 × 256 pixels, and every
 * pixel holds the elevation (m above Tokyo Bay mean sea level, T.P.) at the pixel's CENTRE.
 *
 * Encoding (GSI "標高タイルの詳細仕様"): x = 2^16·R + 2^8·G + B; x < 2^23 → h = 0.01·x; x = 2^23 → no data
 * ((R,G,B) = (128,0,0)); x > 2^23 → h = 0.01·(x − 2^24).
 *
 * Decoders (all give the same bytes; the first two never touch a canvas, so colour management or the canvas read-back
 * noise some browsers add against fingerprinting cannot change an elevation):
 *   'stream'   PNG chunks parsed here, the zlib stream inflated by the browser (DecompressionStream), scanlines unfiltered here
 *   'inflate'  the same with the built-in JavaScript inflate (works everywhere)
 *   'bitmap'   createImageBitmap(premultiplyAlpha:'none', colorSpaceConversion:'none') → OffscreenCanvas → getImageData
 *   'auto'     stream when available, else inflate; bitmap only for PNG flavours the parser does not handle
 *
 * Messages in:
 *   { type:'port' } with a MessagePort: everything else comes in and goes out through it (js/celllink.js connects this worker to
 *        the cell worker, which holds the elevation data); without it: the worker itself
 *   { type:'init', url:'https://…/{layer}/{z}/{x}/{y}.png', timeout (ms without any data), retries, decoder, sea (m) }
 *   { type:'load', id, z, x, y, use:[{layer,z}], fallback:[{layer,z}] }
 *        use       layers to fetch and merge, best first (a later layer only fills pixels the earlier ones lack)
 *        fallback  layers to try, in order, when a `use` layer is missing (404) or cannot be fetched; a layer of a
 *                  coarser zoom is fetched once per parent tile and resampled bilinearly onto this tile's pixels
 *   { type:'cancel', id }
 *   { type:'decode', id, buffer:ArrayBuffer, decoder }        test hook: PNG bytes → RGB
 *   { type:'selftest', id }                                   every decoder on a built-in PNG that uses all five filters
 * Messages out:
 *   { type:'ready', decoders:{ stream, inflate, bitmap } }
 *   { type:'tile', id, z, x, y, ok:true, h:Float32Array(65536), flags:Uint8Array(65536), quality, layers:[…], missing:[…],
 *       failed:[…], bytes, requests, voids, min, max, ms:{ net, decode, total }, decoder }
 *        h        elevation per pixel, row-major from the north-west pixel; always finite (voids are filled, see fillVoids)
 *        flags    bits 0-2: 1 + index into `layers` of the layer the value comes from, 0 = filled void
 *                 bit 3 (8): the value comes from a fallback layer;  bit 7 (128): void = no layer has a value here
 *        quality  2 = every `use` layer arrived; 1 = degraded (a fallback stood in, or a `use` layer failed)
 *   { type:'tile', id, z, x, y, ok:false, error, status, aborted, missing:[…], bytes, requests }
 *   { type:'net', bytes }                                     what arrived since the last such message (at most two a second)
 *   { type:'decoded', id, ok, w, h, rgb:Uint8Array, decoder, ms }
 *   { type:'selftest', id, results:{ inflate:{ok,exact}, stream:{ok,exact}, bitmap:{ok,exact} } }
 */
'use strict';

var CFG = { url: 'https://cyberjapandata.gsi.go.jp/xyz/{layer}/{z}/{x}/{y}.png', timeout: 15000, retries: 2, decoder: 'auto', sea: 0 };
var HAS_STREAM = typeof DecompressionStream === 'function' && typeof Response === 'function' && typeof Blob === 'function';
var HAS_BITMAP = typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function';
var N = 256, NN = 65536;
var jobs = new Map();          // id → AbortController
var parents = new Map();       // 'layer/z/x/y' → Promise<{h:Float32Array|null, bytes, status}>  (coarser tiles shared by 4 children)
var PARENT_KEEP = 6;
var peer = self;               // where the answers go: the page, or the port of the cell worker

// ---------------------------------------------------------------------------------------------
// network
// ---------------------------------------------------------------------------------------------
function tileUrl(layer, z, x, y) { return CFG.url.replace('{layer}', layer).replace('{z}', z).replace('{x}', x).replace('{y}', y); }
function sleep(ms, signal) {
  return new Promise(function (res, rej) {
    var t = setTimeout(function () { if (signal) signal.removeEventListener('abort', onAbort); res(); }, ms);
    function onAbort() { clearTimeout(t); var e = new Error('aborted'); e.aborted = true; rej(e); }
    if (signal) { if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true }); }
  });
}
// What arrives is counted here and reported to the page twice a second ({ type:'net', bytes }): whoever waits for it can tell a
// slow link from a dead one.
var heard = 0, told = 0, fresh = 0;
function news(n, last) { heard = Date.now(); fresh += n; if (last || heard - told > 500) { told = heard; peer.postMessage({ type: 'net', bytes: fresh }); fresh = 0; } }
// → { status: 200, data: Uint8Array } | { status: 404 }.  Throws { aborted } | { timeout } | { status } | network error.
// The body is read piece by piece. A request is given up when nothing arrives for CFG.timeout ms, neither for it nor for another
// one of this worker (they may be served in turn), or nothing for it alone for three times as long. A slow link that still
// delivers is left alone, however long it takes. (js/tileworker.js and js/plateauworker.js load by the same rule.)
async function fetchOnce(url, signal) {
  var ac = new AbortController(), timedOut = false, last = Date.now();
  var timer = setInterval(function () { var t = Date.now(); if (t - Math.max(last, heard) > CFG.timeout || t - last > 3 * CFG.timeout) { timedOut = true; ac.abort(); } }, Math.min(1000, CFG.timeout / 4));
  function onAbort() { ac.abort(); }
  if (signal) { if (signal.aborted) ac.abort(); else signal.addEventListener('abort', onAbort); }
  try {
    var r = await fetch(url, { signal: ac.signal, mode: 'cors', credentials: 'omit' });
    last = Date.now(); news(0);
    if (r.status === 404) { try { await r.arrayBuffer(); } catch (e) { /* body not needed */ } return { status: 404 }; }
    if (!r.ok) { var he = new Error('HTTP ' + r.status); he.status = r.status; throw he; }
    if (!r.body || !r.body.getReader) { var all = new Uint8Array(await r.arrayBuffer()); news(all.length, true); return { status: 200, data: all }; }
    var rd = r.body.getReader(), parts = [], n = 0;
    for (;;) { var c = await rd.read(); if (c.done) break; parts.push(c.value); n += c.value.length; last = Date.now(); news(c.value.length); }
    news(0, true);
    if (parts.length === 1) return { status: 200, data: parts[0] };
    var data = new Uint8Array(n);
    for (var i = 0, o = 0; i < parts.length; i++) { data.set(parts[i], o); o += parts[i].length; }
    return { status: 200, data: data };
  } catch (e) {
    if (signal && signal.aborted) { var ae = new Error('aborted'); ae.aborted = true; throw ae; }
    if (timedOut) { var te = new Error('timeout'); te.timeout = true; throw te; }
    throw e;
  } finally { clearInterval(timer); if (signal) signal.removeEventListener('abort', onAbort); }
}
// retries network errors, time-outs, 429 and 5xx with a growing pause; a 404 or another 4xx is final
async function fetchTileBytes(url, signal, stat) {
  var last = null;
  for (var attempt = 0; attempt <= CFG.retries; attempt++) {
    if (attempt) await sleep(500 * Math.pow(2, attempt - 1) + Math.random() * 250, signal);
    try {
      stat.requests++;
      var r = await fetchOnce(url, signal);
      if (r.status === 200) stat.bytes += r.data.length;
      return r;
    } catch (e) {
      if (e.aborted) throw e;
      last = e;
      if (e.status && e.status !== 429 && e.status < 500) throw e;
    }
  }
  throw last || new Error('network');
}

// ---------------------------------------------------------------------------------------------
// PNG: chunks, inflate, unfilter
// ---------------------------------------------------------------------------------------------
function parsePng(u8) {
  if (u8.length < 33 || u8[0] !== 0x89 || u8[1] !== 0x50 || u8[2] !== 0x4e || u8[3] !== 0x47) throw new Error('not a PNG');
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), p = 8, hd = null, parts = [], total = 0, plte = null, trns = null;
  while (p + 12 <= u8.length) {
    var len = dv.getUint32(p), type = dv.getUint32(p + 4), d0 = p + 8;
    if (d0 + len > u8.length) throw new Error('PNG truncated');
    if (type === 0x49484452) hd = { w: dv.getUint32(d0), h: dv.getUint32(d0 + 4), bd: u8[d0 + 8], ct: u8[d0 + 9], il: u8[d0 + 12] };
    else if (type === 0x504c5445) plte = u8.subarray(d0, d0 + len);
    else if (type === 0x74524e53) trns = u8.subarray(d0, d0 + len);
    else if (type === 0x49444154) { parts.push(u8.subarray(d0, d0 + len)); total += len; }
    else if (type === 0x49454e44) break;
    p = d0 + len + 4;
  }
  if (!hd || !parts.length) throw new Error('PNG without data');
  var ch = hd.ct === 2 ? 3 : hd.ct === 6 ? 4 : hd.ct === 0 ? 1 : hd.ct === 3 ? 1 : hd.ct === 4 ? 2 : 0;
  if (!ch || hd.bd !== 8 || hd.il !== 0) { var ue = new Error('PNG flavour (bit depth ' + hd.bd + ', colour type ' + hd.ct + ', interlace ' + hd.il + ')'); ue.unsupported = true; throw ue; }
  var idat = parts[0];
  if (parts.length > 1) { idat = new Uint8Array(total); for (var i = 0, o = 0; i < parts.length; i++) { idat.set(parts[i], o); o += parts[i].length; } }
  hd.ch = ch; hd.idat = idat; hd.plte = plte; hd.trns = trns;
  return hd;
}

var LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
var LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
var DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
var DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
var CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
// canonical Huffman code → direct lookup table indexed by the next `bits` input bits; entry = symbol << 4 | code length
function huffTable(lens, n) {
  var count = new Uint16Array(16), next = new Uint16Array(16), max = 0, i, k;
  for (i = 0; i < n; i++) { count[lens[i]]++; if (lens[i] > max) max = lens[i]; }
  if (!max) return { tab: new Uint16Array(2), mask: 1, bits: 1 };
  count[0] = 0;
  var code = 0;
  for (i = 1; i <= max; i++) { code = (code + count[i - 1]) << 1; next[i] = code; }
  var size = 1 << max, tab = new Uint16Array(size);
  for (i = 0; i < n; i++) {
    var l = lens[i];
    if (!l) continue;
    var c = next[l]++, r = 0;
    for (k = 0; k < l; k++) { r = (r << 1) | (c & 1); c >>= 1; }
    for (k = r; k < size; k += 1 << l) tab[k] = (i << 4) | l;
  }
  return { tab: tab, mask: size - 1, bits: max };
}
var FIXED_LIT = null, FIXED_DIST = null;
function fixedTables() {
  if (FIXED_LIT) return;
  var l = new Uint8Array(288), i;
  for (i = 0; i < 144; i++) l[i] = 8;
  for (; i < 256; i++) l[i] = 9;
  for (; i < 280; i++) l[i] = 7;
  for (; i < 288; i++) l[i] = 8;
  FIXED_LIT = huffTable(l, 288);
  var d = new Uint8Array(30); d.fill(5);
  FIXED_DIST = huffTable(d, 30);
}
// zlib stream (RFC 1950 + 1951) → Uint8Array of exactly `outLen` bytes (the caller knows the size of a PNG's scanlines)
function inflateZlib(src, outLen) {
  if (src.length < 6 || (src[0] & 15) !== 8 || ((src[0] << 8) | src[1]) % 31 !== 0 || (src[1] & 32)) throw new Error('bad zlib header');
  var out = new Uint8Array(outLen), op = 0, pos = 2, bb = 0, bc = 0, last = 0, i, sym, e;
  var lens = new Uint8Array(320);
  while (!last) {
    while (bc < 3) { bb |= src[pos++] << bc; bc += 8; }
    last = bb & 1; var type = (bb >> 1) & 3; bb >>>= 3; bc -= 3;
    if (type === 0) {
      var drop = bc & 7; bb >>>= drop; bc -= drop; pos -= bc >> 3; bb = 0; bc = 0;
      var ln = src[pos] | (src[pos + 1] << 8); pos += 4;
      if (op + ln > outLen || pos + ln > src.length) throw new Error('inflate: stored block overruns');
      out.set(src.subarray(pos, pos + ln), op); op += ln; pos += ln;
      continue;
    }
    if (type === 3) throw new Error('inflate: bad block type');
    var lit, dist;
    if (type === 1) { fixedTables(); lit = FIXED_LIT; dist = FIXED_DIST; }
    else {
      while (bc < 14) { bb |= src[pos++] << bc; bc += 8; }
      var hlit = (bb & 31) + 257, hdist = ((bb >> 5) & 31) + 1, hclen = ((bb >> 10) & 15) + 4; bb >>>= 14; bc -= 14;
      var cl = new Uint8Array(19);
      for (i = 0; i < hclen; i++) { while (bc < 3) { bb |= src[pos++] << bc; bc += 8; } cl[CL_ORDER[i]] = bb & 7; bb >>>= 3; bc -= 3; }
      var ct = huffTable(cl, 19), total = hlit + hdist, prev = 0;
      for (i = 0; i < total;) {
        while (bc < ct.bits) { bb |= src[pos++] << bc; bc += 8; }
        e = ct.tab[bb & ct.mask];
        if (!(e & 15)) throw new Error('inflate: bad code length code');
        bb >>>= e & 15; bc -= e & 15; sym = e >> 4;
        if (sym < 16) { lens[i++] = prev = sym; continue; }
        var rep, val = 0;
        if (sym === 16) { while (bc < 2) { bb |= src[pos++] << bc; bc += 8; } rep = 3 + (bb & 3); bb >>>= 2; bc -= 2; val = prev; }
        else if (sym === 17) { while (bc < 3) { bb |= src[pos++] << bc; bc += 8; } rep = 3 + (bb & 7); bb >>>= 3; bc -= 3; }
        else { while (bc < 7) { bb |= src[pos++] << bc; bc += 8; } rep = 11 + (bb & 127); bb >>>= 7; bc -= 7; }
        if (i + rep > total) throw new Error('inflate: bad repeat');
        while (rep--) lens[i++] = val;
        prev = val;
      }
      lit = huffTable(lens, hlit); dist = huffTable(lens.subarray(hlit, total), hdist);
    }
    var lt = lit.tab, lm = lit.mask, lb = lit.bits, dt = dist.tab, dm = dist.mask, db = dist.bits;
    for (;;) {
      while (bc < lb) { bb |= src[pos++] << bc; bc += 8; }
      e = lt[bb & lm];
      var el = e & 15;
      if (!el) throw new Error('inflate: bad literal code');
      bb >>>= el; bc -= el; sym = e >> 4;
      if (sym < 256) { if (op >= outLen) throw new Error('inflate: output overruns'); out[op++] = sym; continue; }
      if (sym === 256) break;
      sym -= 257;
      if (sym > 28) throw new Error('inflate: bad length');
      var eb = LEN_EXTRA[sym], length = LEN_BASE[sym];
      if (eb) { while (bc < eb) { bb |= src[pos++] << bc; bc += 8; } length += bb & ((1 << eb) - 1); bb >>>= eb; bc -= eb; }
      while (bc < db) { bb |= src[pos++] << bc; bc += 8; }
      e = dt[bb & dm];
      var dl = e & 15;
      if (!dl) throw new Error('inflate: bad distance code');
      bb >>>= dl; bc -= dl;
      var ds = e >> 4;
      if (ds > 29) throw new Error('inflate: bad distance');
      var deb = DIST_EXTRA[ds], d = DIST_BASE[ds];
      if (deb) { while (bc < deb) { bb |= src[pos++] << bc; bc += 8; } d += bb & ((1 << deb) - 1); bb >>>= deb; bc -= deb; }
      if (d > op || op + length > outLen) throw new Error('inflate: bad back reference');
      var from = op - d;
      if (d >= length) { out.set(out.subarray(from, from + length), op); op += length; }
      else { while (length--) out[op++] = out[from++]; }
    }
  }
  if (op !== outLen) throw new Error('inflate: short output (' + op + ' of ' + outLen + ')');
  // Adler-32 of the output follows the last block (big endian): a truncated or damaged download is caught here
  var drop2 = bc & 7; bc -= drop2; pos -= bc >> 3;
  if (pos + 4 <= src.length) {
    var a = 1, b = 0, q = 0;
    while (q < outLen) { var end = Math.min(outLen, q + 3800); for (; q < end; q++) { a += out[q]; b += a; } a %= 65521; b %= 65521; }
    var want = ((src[pos] << 24) | (src[pos + 1] << 16) | (src[pos + 2] << 8) | src[pos + 3]) >>> 0;
    if ((((b << 16) | a) >>> 0) !== want) throw new Error('inflate: checksum');
  }
  return out;
}
async function inflateStream(zbytes, outLen) {
  var buf = await new Response(new Blob([zbytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  if (buf.byteLength !== outLen) throw new Error('inflate: short output (' + buf.byteLength + ' of ' + outLen + ')');
  return new Uint8Array(buf);
}
// reverse the PNG scanline filters in place; returns the pixel bytes (h rows of w·ch bytes, no filter bytes)
function unfilter(raw, w, h, ch) {
  var stride = w * ch, out = new Uint8Array(h * stride), x, a, b, c, p, pa, pb, pc;
  for (var y = 0; y < h; y++) {
    var f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, o = y * stride, up = o - stride;
    if (f === 0) { out.set(raw.subarray(s, s + stride), o); }
    else if (f === 1) {
      for (x = 0; x < ch; x++) out[o + x] = raw[s + x];
      for (; x < stride; x++) out[o + x] = (raw[s + x] + out[o + x - ch]) & 255;
    } else if (f === 2) {
      if (y === 0) out.set(raw.subarray(s, s + stride), o);
      else for (x = 0; x < stride; x++) out[o + x] = (raw[s + x] + out[up + x]) & 255;
    } else if (f === 3) {
      for (x = 0; x < stride; x++) { a = x >= ch ? out[o + x - ch] : 0; b = y ? out[up + x] : 0; out[o + x] = (raw[s + x] + ((a + b) >> 1)) & 255; }
    } else if (f === 4) {
      for (x = 0; x < stride; x++) {
        a = x >= ch ? out[o + x - ch] : 0; b = y ? out[up + x] : 0; c = (x >= ch && y) ? out[up + x - ch] : 0;
        p = a + b - c; pa = p > a ? p - a : a - p; pb = p > b ? p - b : b - p; pc = p > c ? p - c : c - p;
        out[o + x] = (raw[s + x] + ((pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c))) & 255;
      }
    } else throw new Error('PNG: bad filter ' + f);
  }
  return out;
}
// → { w, h, rgb:Uint8Array(w·h·3), alpha:Uint8Array|null }
function toRgb(hd, px) {
  var n = hd.w * hd.h, rgb, alpha = null, i, k;
  if (hd.ct === 2) return { w: hd.w, h: hd.h, rgb: px, alpha: null };
  rgb = new Uint8Array(n * 3);
  if (hd.ct === 6) { alpha = new Uint8Array(n); for (i = 0; i < n; i++) { rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2]; alpha[i] = px[i * 4 + 3]; } }
  else if (hd.ct === 3) {
    if (!hd.plte) throw new Error('PNG: palette missing');
    if (hd.trns) alpha = new Uint8Array(n);
    for (i = 0; i < n; i++) { k = px[i] * 3; rgb[i * 3] = hd.plte[k]; rgb[i * 3 + 1] = hd.plte[k + 1]; rgb[i * 3 + 2] = hd.plte[k + 2]; if (alpha) alpha[i] = px[i] < hd.trns.length ? hd.trns[px[i]] : 255; }
  } else if (hd.ct === 0) { for (i = 0; i < n; i++) rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = px[i]; }
  else { alpha = new Uint8Array(n); for (i = 0; i < n; i++) { rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = px[i * 2]; alpha[i] = px[i * 2 + 1]; } }
  return { w: hd.w, h: hd.h, rgb: rgb, alpha: alpha };
}
async function decodeExact(u8, useStream) {
  var hd = parsePng(u8), outLen = hd.h * (hd.w * hd.ch + 1);
  var raw = useStream ? await inflateStream(hd.idat, outLen) : inflateZlib(hd.idat, outLen);
  return toRgb(hd, unfilter(raw, hd.w, hd.h, hd.ch));
}
async function decodeBitmap(u8) {
  var blob = new Blob([u8], { type: 'image/png' }), bmp;
  try { bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch (e) { bmp = await createImageBitmap(blob); }      // a browser that rejects the options dictionary
  var w = bmp.width, h = bmp.height, cv = new OffscreenCanvas(w, h);
  var ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d context');
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(bmp, 0, 0);
  if (bmp.close) bmp.close();
  var d = ctx.getImageData(0, 0, w, h).data, n = w * h, rgb = new Uint8Array(n * 3), alpha = null;
  for (var i = 0; i < n; i++) {
    rgb[i * 3] = d[i * 4]; rgb[i * 3 + 1] = d[i * 4 + 1]; rgb[i * 3 + 2] = d[i * 4 + 2];
    if (d[i * 4 + 3] !== 255) { if (!alpha) { alpha = new Uint8Array(n); alpha.fill(255, 0, i); } alpha[i] = d[i * 4 + 3]; } else if (alpha) alpha[i] = 255;
  }
  return { w: w, h: h, rgb: rgb, alpha: alpha };
}
// → { w, h, rgb, alpha, decoder }
async function decodePng(u8, want) {
  var mode = want || CFG.decoder || 'auto', r;
  if (mode === 'bitmap') { r = await decodeBitmap(u8); r.decoder = 'bitmap'; return r; }
  if (mode === 'stream' || (mode === 'auto' && HAS_STREAM)) {
    try { r = await decodeExact(u8, true); r.decoder = 'stream'; return r; }
    catch (e) { if (mode === 'stream' || e.unsupported) { if (!e.unsupported || !HAS_BITMAP) throw e; r = await decodeBitmap(u8); r.decoder = 'bitmap'; return r; } }
  }
  try { r = await decodeExact(u8, false); r.decoder = 'inflate'; return r; }
  catch (e2) { if (!e2.unsupported || !HAS_BITMAP) throw e2; r = await decodeBitmap(u8); r.decoder = 'bitmap'; return r; }
}

// ---------------------------------------------------------------------------------------------
// elevations
// ---------------------------------------------------------------------------------------------
function rgbToHeights(img) {
  if (img.w !== N || img.h !== N) throw new Error('tile size ' + img.w + 'x' + img.h);
  var h = new Float32Array(NN), rgb = img.rgb, al = img.alpha;
  for (var i = 0, k = 0; i < NN; i++, k += 3) {
    var x = rgb[k] * 65536 + rgb[k + 1] * 256 + rgb[k + 2];
    h[i] = (x === 8388608 || (al && al[i] === 0)) ? NaN : (x < 8388608 ? x : x - 16777216) * 0.01;
  }
  return h;
}
// A tile of a coarser zoom (dz ≥ 1 levels up) resampled onto the pixels of its child (cx, cy within the parent):
// bilinear between the parent's pixel centres, clamped at the parent's edge; NaN where no valid corner.
function upsample(src, dz, cx, cy) {
  var out = new Float32Array(NN), f = 1 / (1 << dz), ox = cx * N * f, oy = cy * N * f;
  for (var j = 0; j < N; j++) {
    var v = oy + (j + 0.5) * f - 0.5, j0 = Math.floor(v), fv = v - j0, j1 = j0 + 1;
    if (j0 < 0) j0 = 0; if (j1 > N - 1) j1 = N - 1; if (j0 > N - 1) j0 = N - 1;
    for (var i = 0; i < N; i++) {
      var u = ox + (i + 0.5) * f - 0.5, i0 = Math.floor(u), fu = u - i0, i1 = i0 + 1;
      if (i0 < 0) i0 = 0; if (i1 > N - 1) i1 = N - 1; if (i0 > N - 1) i0 = N - 1;
      var a = src[j0 * N + i0], b = src[j0 * N + i1], c = src[j1 * N + i0], d = src[j1 * N + i1];
      var wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv, s = 0, w = 0;
      if (a === a) { s += a * wa; w += wa; } if (b === b) { s += b * wb; w += wb; }
      if (c === c) { s += c * wc; w += wc; } if (d === d) { s += d * wd; w += wd; }
      out[j * N + i] = w > 0.2 ? s / w : NaN;
    }
  }
  return out;
}
// Pixels no layer covers are water surfaces (the survey laser is absorbed), the open sea, or the far side of a coverage
// edge. They get the level of the lowest ground next to them, carried inwards ring by ring from the shore and then
// smoothed among themselves, so that the raster is finite everywhere and a lake or river reads at or just below its
// water level. Flag bit 7 marks them; the exact water level comes from Terrain.waterLevel (a robust low percentile of
// the shore), not from these fill values. Returns the number of void pixels.
function fillVoids(h, flags) {
  var vm = new Uint8Array(NN), voids = 0, i, k, x, y, v, m, q;
  for (i = 0; i < NN; i++) if (h[i] !== h[i]) { vm[i] = 1; flags[i] = 128; voids++; }
  if (!voids) return 0;
  if (voids === NN) { h.fill(CFG.sea); return voids; }
  // state: 0 = has a value, 1 = void waiting, 2 = void in the ring being resolved
  var state = vm.slice(), cur = new Int32Array(voids), nxt = new Int32Array(voids), val = new Float32Array(voids), nc = 0, nn;
  for (i = 0; i < NN; i++) {
    if (!state[i]) continue;
    x = i & 255; y = i >> 8;
    if ((x > 0 && !state[i - 1]) || (x < 255 && !state[i + 1]) || (y > 0 && !state[i - 256]) || (y < 255 && !state[i + 256])) { state[i] = 2; cur[nc++] = i; }
  }
  while (nc) {
    for (k = 0; k < nc; k++) {
      i = cur[k]; x = i & 255; y = i >> 8; m = Infinity;
      for (var dy = -1; dy <= 1; dy++) {
        var yy = y + dy; if (yy < 0 || yy > 255) continue;
        for (var dx = -1; dx <= 1; dx++) {
          var xx = x + dx; if (xx < 0 || xx > 255) continue;
          q = yy * 256 + xx;
          if (!state[q]) { v = h[q]; if (v < m) m = v; }
        }
      }
      val[k] = m;
    }
    for (k = 0; k < nc; k++) h[cur[k]] = val[k];
    for (k = 0; k < nc; k++) state[cur[k]] = 0;
    nn = 0;
    for (k = 0; k < nc; k++) {
      i = cur[k]; x = i & 255; y = i >> 8;
      if (x > 0 && state[i - 1] === 1) { state[i - 1] = 2; nxt[nn++] = i - 1; }
      if (x < 255 && state[i + 1] === 1) { state[i + 1] = 2; nxt[nn++] = i + 1; }
      if (y > 0 && state[i - 256] === 1) { state[i - 256] = 2; nxt[nn++] = i - 256; }
      if (y < 255 && state[i + 256] === 1) { state[i + 256] = 2; nxt[nn++] = i + 256; }
    }
    var t = cur; cur = nxt; nxt = t; nc = nn;
  }
  // two passes of a 3 × 3 mean among the void pixels only (shore heights never leak into the water)
  var tmp = new Float32Array(NN);
  for (var pass = 0; pass < 2; pass++) {
    for (i = 0; i < NN; i++) {
      if (!vm[i]) continue;
      x = i & 255; y = i >> 8;
      var s = 0, c = 0;
      for (var ey = -1; ey <= 1; ey++) {
        var y2 = y + ey; if (y2 < 0 || y2 > 255) continue;
        for (var ex = -1; ex <= 1; ex++) {
          var x2 = x + ex; if (x2 < 0 || x2 > 255) continue;
          q = y2 * 256 + x2;
          if (vm[q]) { s += h[q]; c++; }
        }
      }
      tmp[i] = s / c;
    }
    for (i = 0; i < NN; i++) if (vm[i]) h[i] = tmp[i];
  }
  return voids;
}

// one layer of one tile → { h:Float32Array|null (null = 404), status }.  Coarser layers are fetched once per parent tile.
function layerTile(layer, lz, z, x, y, signal, stat) {
  if (lz === z) {
    return fetchTileBytes(tileUrl(layer, z, x, y), signal, stat).then(function (r) {
      if (r.status === 404) return { h: null, status: 404 };
      var t0 = performance.now();
      return decodePng(r.data).then(function (img) { var h = rgbToHeights(img); stat.decode += performance.now() - t0; stat.decoder = img.decoder; return { h: h, status: 200 }; });
    });
  }
  if (lz > z) return Promise.reject(new Error('layer zoom above tile zoom'));
  var dz = z - lz, px = x >> dz, py = y >> dz, key = layer + '/' + lz + '/' + px + '/' + py, p = parents.get(key);
  if (!p) {
    // the parent is shared: it is fetched without this job's abort signal so that a cancelled sibling cannot fail it
    var own = { requests: 0, bytes: 0, decode: 0 };
    p = fetchTileBytes(tileUrl(layer, lz, px, py), null, own).then(function (r) {
      if (r.status === 404) return { h: null, status: 404, own: own };
      var t0 = performance.now();
      return decodePng(r.data).then(function (img) { var h = rgbToHeights(img); own.decode += performance.now() - t0; own.decoder = img.decoder; return { h: h, status: 200, own: own }; });
    });
    p.catch(function () { if (parents.get(key) === p) parents.delete(key); });
    parents.set(key, p);
    if (parents.size > PARENT_KEEP) parents.delete(parents.keys().next().value);
  }
  return p.then(function (r) {
    if (r.own && !r.own.counted) { r.own.counted = true; stat.requests += r.own.requests; stat.bytes += r.own.bytes; stat.decode += r.own.decode; if (r.own.decoder) stat.decoder = r.own.decoder; }
    if (!r.h) return { h: null, status: 404 };
    return { h: upsample(r.h, dz, x - (px << dz), y - (py << dz)), status: 200 };
  });
}

async function loadTile(m) {
  var ac = new AbortController(), t0 = performance.now();
  jobs.set(m.id, ac);
  var stat = { requests: 0, bytes: 0, decode: 0, decoder: '' }, missing = [], failed = [], layers = [], aborted = false, lastErr = null;
  try {
    var use = m.use || [], fb = (m.fallback || []).slice();
    // every layer of the chain at once; a failed one is replaced from the fallback list afterwards
    var res = await Promise.all(use.map(function (u) {
      return layerTile(u.layer, u.z, m.z, m.x, m.y, ac.signal, stat).then(function (r) { return r; }, function (e) { if (e && e.aborted) throw e; return { h: null, status: e && e.status ? e.status : 0, error: e }; });
    }));
    var h = null, flags = new Uint8Array(NN), i, k, degraded = false;
    function merge(src, isFallback) {
      var id = layers.length;                                  // layers[] gets the name right after
      if (!h) { h = src; for (i = 0; i < NN; i++) if (src[i] === src[i]) flags[i] = (id + 1) | (isFallback ? 8 : 0); return; }
      for (i = 0; i < NN; i++) if (h[i] !== h[i] && src[i] === src[i]) { h[i] = src[i]; flags[i] = (id + 1) | (isFallback ? 8 : 0); }
    }
    for (k = 0; k < use.length; k++) {
      var r = res[k];
      if (r.h) { merge(r.h, false); layers.push(use[k].layer); }
      else if (r.status === 404) missing.push(use[k].layer);
      else { failed.push(use[k].layer); lastErr = r.error || lastErr; }
    }
    // No layer of the chain arrived (network trouble, or an index that is out of date): the first fallback that does
    // arrive stands in, and the tile is reported as degraded so that the caller asks again later. A fallback is never
    // merged into a tile that has laser data: the 10 m model holds bank heights where the laser models hold no data
    // (water), and would hide those voids.
    if (!h) {
      for (k = 0; k < fb.length; k++) {
        var f = fb[k], rr;
        try { rr = await layerTile(f.layer, f.z, m.z, m.x, m.y, ac.signal, stat); }
        catch (e) { if (e && e.aborted) throw e; failed.push(f.layer); lastErr = e; continue; }
        if (!rr.h) { missing.push(f.layer); continue; }
        merge(rr.h, true); layers.push(f.layer);
        if (use.length) degraded = true;
        break;
      }
    }
    if (failed.length) degraded = true;
    if (!h) {
      // nothing at all: when every layer answered 404 that is a legitimate "no data here" (open sea)
      if (!failed.length) {
        h = new Float32Array(NN); h.fill(CFG.sea); flags.fill(128);
        peer.postMessage({ type: 'tile', id: m.id, z: m.z, x: m.x, y: m.y, ok: true, h: h, flags: flags, quality: 2, layers: [], missing: missing, failed: [], bytes: stat.bytes,
          requests: stat.requests, voids: NN, min: CFG.sea, max: CFG.sea, ms: { net: 0, decode: 0, total: performance.now() - t0 }, decoder: stat.decoder }, [h.buffer, flags.buffer]);
        return;
      }
      var fe = lastErr || new Error('network');
      peer.postMessage({ type: 'tile', id: m.id, z: m.z, x: m.x, y: m.y, ok: false, error: String(fe && fe.message || fe), status: fe && fe.status || 0, timeout: !!(fe && fe.timeout),
        aborted: false, missing: missing, failed: failed, bytes: stat.bytes, requests: stat.requests });
      return;
    }
    var voids = fillVoids(h, flags), mn = Infinity, mx = -Infinity;
    for (i = 0; i < NN; i++) { var v = h[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    var total = performance.now() - t0;
    peer.postMessage({ type: 'tile', id: m.id, z: m.z, x: m.x, y: m.y, ok: true, h: h, flags: flags, quality: degraded ? 1 : 2, layers: layers, missing: missing, failed: failed,
      bytes: stat.bytes, requests: stat.requests, voids: voids, min: mn, max: mx, ms: { net: Math.max(0, total - stat.decode), decode: stat.decode, total: total }, decoder: stat.decoder }, [h.buffer, flags.buffer]);
  } catch (e) {
    aborted = !!(e && e.aborted);
    peer.postMessage({ type: 'tile', id: m.id, z: m.z, x: m.x, y: m.y, ok: false, error: String(e && e.message || e), status: e && e.status || 0, timeout: !!(e && e.timeout), aborted: aborted,
      missing: missing, failed: failed, bytes: stat.bytes, requests: stat.requests });
  } finally { jobs.delete(m.id); }
}

// ---------------------------------------------------------------------------------------------
// test hooks
// ---------------------------------------------------------------------------------------------
// 8 × 8 RGB PNG: rows use the PNG filters 0,1,2,3,4,1,3,4; the pixels hold no-data (128,0,0), 0 m, ±0.01 m, ±83886.07 m …
var TEST_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAmElEQVR42mNoYIAAxv///9f//9/AwMjAaMDwSoqRWfjdnzdCjIxGDLy7GX6KML4o+CeYznhmBtPfgHWMiXEMse8YfL4yBCz+n/qVMTCAobGKmUEijuHTSxD6mAllgNksDM8EGP7C0J9DcDYjg+gZhr+HoOgPlPH/7yHm/x/LGvmMGRz4wKiPwb6PwYGv8QAfC2NzFLIJcAMBStlPUdtYzucAAAAASUVORK5CYII=';
var TEST_FNV = 1445982950;      // FNV-1a of the 192 pixel bytes
function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function fnv(u) { var h = 0x811c9dc5; for (var i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 0x01000193) >>> 0; } return h; }
async function selfTest() {
  var out = {}, modes = ['inflate'].concat(HAS_STREAM ? ['stream'] : []).concat(HAS_BITMAP ? ['bitmap'] : []);
  for (var k = 0; k < modes.length; k++) {
    try {
      var r = await decodePng(b64(TEST_PNG), modes[k]);
      out[modes[k]] = { ok: true, exact: r.w === 8 && r.h === 8 && fnv(r.rgb) === TEST_FNV, decoder: r.decoder };
    } catch (e) { out[modes[k]] = { ok: false, exact: false, error: String(e && e.message || e) }; }
  }
  return out;
}

self.onmessage = function (ev) {
  var m = ev.data;
  if (!m) return;
  if (m.type === 'port') { peer = ev.ports[0]; peer.onmessage = self.onmessage; return; }
  if (m.type === 'init') {
    if (m.url) CFG.url = m.url;
    if (m.timeout > 0) CFG.timeout = m.timeout;
    if (m.retries >= 0) CFG.retries = m.retries | 0;
    if (m.decoder) CFG.decoder = m.decoder;
    if (typeof m.sea === 'number') CFG.sea = m.sea;
    peer.postMessage({ type: 'ready', decoders: { stream: HAS_STREAM, inflate: true, bitmap: HAS_BITMAP } });
  } else if (m.type === 'load') {
    loadTile(m);
  } else if (m.type === 'cancel') {
    var ac = jobs.get(m.id);
    if (ac) ac.abort();
  } else if (m.type === 'decode') {
    var t0 = performance.now();
    decodePng(new Uint8Array(m.buffer), m.decoder).then(function (r) {
      peer.postMessage({ type: 'decoded', id: m.id, ok: true, w: r.w, h: r.h, rgb: r.rgb, decoder: r.decoder, ms: performance.now() - t0 }, [r.rgb.buffer]);
    }, function (e) { peer.postMessage({ type: 'decoded', id: m.id, ok: false, error: String(e && e.message || e) }); });
  } else if (m.type === 'selftest') {
    selfTest().then(function (results) { peer.postMessage({ type: 'selftest', id: m.id, results: results }); });
  }
};
