// 8x8 RGB PNG for the worker's self test: rows use PNG filters 0,1,2,3,4,1,3,4; pixels cover the special values.
const zlib = require('zlib'), L = require('./lib.cjs');
const W = 8, H = 8, px = new Uint8Array(W * H * 3);
const enc = (m) => { let x = Math.round(m * 100); if (x < 0) x += 16777216; return [(x >> 16) & 255, (x >> 8) & 255, x & 255]; };
const vals = [null, 0, 0.01, -0.01, 83886.07, -83886.07, 3.04, 599.3, 2017.1, -2.56, 0.5, 35.65, 15.37, 1265.77, -0.4, 520.8];
for (let i = 0; i < W * H; i++) { const v = i < vals.length ? vals[i] : (i * 7919 % 4001) / 10 - 12.3; const c = v === null ? [128, 0, 0] : enc(v); px.set(c, i * 3); }
const stride = W * 3, raw = Buffer.alloc(H * (stride + 1)), F = [0, 1, 2, 3, 4, 1, 3, 4];
const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
for (let y = 0; y < H; y++) {
  const f = F[y]; raw[y * (stride + 1)] = f;
  for (let x = 0; x < stride; x++) {
    const cur = px[y * stride + x], a = x >= 3 ? px[y * stride + x - 3] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = (x >= 3 && y) ? px[(y - 1) * stride + x - 3] : 0;
    const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? ((a + b) >> 1) : paeth(a, b, c);
    raw[y * (stride + 1) + 1 + x] = (cur - pred) & 255;
  }
}
const crcT = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c; }
const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
const d = L.pngDecode(png); let same = d.w === W && d.h === H; for (let i = 0; i < px.length; i++) if (d.rgb[i] !== px[i]) same = false;
console.log('roundtrip', same, 'bytes', png.length);
console.log('B64=' + png.toString('base64'));
// FNV-1a of the pixel bytes (the worker checks its decoders against this)
let hsh = 0x811c9dc5; for (let i = 0; i < px.length; i++) { hsh ^= px[i]; hsh = Math.imul(hsh, 0x01000193) >>> 0; } console.log('FNV=' + hsh);
