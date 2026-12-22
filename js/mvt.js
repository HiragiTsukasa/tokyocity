// Compact Mapbox Vector Tile (protobuf) decoder — ES module flavour.
// The tile worker (js/tileworker.js) carries an identical inlined copy because a classic
// Worker cannot import modules; this module is used when the pipeline has to run on the
// main thread (Worker creation unavailable).
//
// decodeMVT(arrayBuffer, wantedLayers?) -> { [layerName]: { extent, features: [{ type, props, geom }] } }
//   type: 1 point, 2 line, 3 polygon;  geom: array of rings/lines, each a flat [x,y,x,y,...] number array
//   (polygon rings are returned without the repeated closing point).

const utf8 = new TextDecoder('utf-8');

export function decodeMVT(buffer, wanted) {
  const b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let p = 0;
  const out = {};

  function varint() {
    let v = 0, s = 0, c;
    do {
      c = b[p++];
      if (s < 28) v |= (c & 127) << s; else v += (c & 127) * Math.pow(2, s);
      s += 7;
    } while (c & 128);
    return s <= 28 ? v >>> 0 : (v < 0 ? v + 4294967296 : v);
  }
  function skip(wt) {
    if (wt === 0) { while (b[p++] & 128); }
    else if (wt === 1) p += 8;
    else if (wt === 2) { const l = varint(); p += l; }
    else if (wt === 5) p += 4;
    else throw new Error('MVT: bad wire type ' + wt);
  }
  function str(len) { const s = utf8.decode(b.subarray(p, p + len)); p += len; return s; }

  function readValue(end) {
    let val = null;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    while (p < end) {
      const tag = varint(), f = tag >> 3, wt = tag & 7;
      if (f === 1) { const l = varint(); val = str(l); }
      else if (f === 2) { val = dv.getFloat32(p, true); p += 4; }
      else if (f === 3) { val = dv.getFloat64(p, true); p += 8; }
      else if (f === 4 || f === 5) { val = varint(); if (f === 4 && val > 9223372036854775807) val -= 18446744073709551616; }
      else if (f === 6) { const u = varint(); val = (u % 2 === 1) ? -(u + 1) / 2 : u / 2; }
      else if (f === 7) { val = varint() !== 0; }
      else skip(wt);
    }
    return val;
  }

  function readGeom(end, type) {
    const rings = [];
    let cur = null, x = 0, y = 0;
    while (p < end) {
      const cmd = varint(), id = cmd & 7;
      let n = cmd >> 3;
      if (id === 1) {
        while (n-- > 0) {
          let v = varint(); x += (v >>> 1) ^ -(v & 1);
          v = varint(); y += (v >>> 1) ^ -(v & 1);
          if (type === 1) { rings.push([x, y]); }
          else { cur = [x, y]; rings.push(cur); }
        }
      } else if (id === 2) {
        while (n-- > 0) {
          let v = varint(); x += (v >>> 1) ^ -(v & 1);
          v = varint(); y += (v >>> 1) ^ -(v & 1);
          if (cur) cur.push(x, y);
        }
      } else if (id === 7) {
        cur = null;
      } else break;
    }
    p = end;
    return rings;
  }

  function readLayer(end) {
    let name = '', extent = 4096;
    const keyPos = [], valPos = [], featPos = [];
    while (p < end) {
      const tag = varint(), f = tag >> 3, wt = tag & 7;
      if (wt === 2) {
        const l = varint();
        if (f === 1) { name = str(l); continue; }
        if (f === 2) featPos.push(p, p + l);
        else if (f === 3) keyPos.push(p, p + l);
        else if (f === 4) valPos.push(p, p + l);
        p += l;
      } else if (f === 5) extent = varint();
      else skip(wt);
    }
    if (wanted && !wanted[name]) { p = end; return; }
    const keys = [], vals = [];
    for (let i = 0; i < keyPos.length; i += 2) { p = keyPos[i]; keys.push(str(keyPos[i + 1] - keyPos[i])); }
    for (let i = 0; i < valPos.length; i += 2) { p = valPos[i]; vals.push(readValue(valPos[i + 1])); }
    const feats = [];
    for (let i = 0; i < featPos.length; i += 2) {
      p = featPos[i];
      const fend = featPos[i + 1];
      let type = 0, props = {}, geom = null, gs = 0, ge = 0;
      while (p < fend) {
        const tag = varint(), f = tag >> 3, wt = tag & 7;
        if (f === 2 && wt === 2) {
          const l = varint(), lim = p + l; // packed (key index, value index) pairs
          while (p < lim) { const k = varint(), v = varint(); props[keys[k]] = vals[v]; }
        } else if (f === 3 && wt === 0) type = varint();
        else if (f === 4 && wt === 2) { const l = varint(); gs = p; ge = p + l; p = ge; }
        else skip(wt);
      }
      if (ge > gs) { p = gs; geom = readGeom(ge, type); }
      feats.push({ type, props, geom: geom || [] });
    }
    out[name] = { extent, features: feats };
    p = end;
  }

  while (p < b.length) {
    const tag = varint(), f = tag >> 3, wt = tag & 7;
    if (f === 3 && wt === 2) { const l = varint(); readLayer(p + l); }
    else skip(wt);
  }
  return out;
}
