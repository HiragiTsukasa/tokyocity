// Ward / city lookup (point-in-polygon on data/wards.json) and landmark list.
import { lonLatToWorld } from './geo.js?v=11';

async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' (HTTP ' + r.status + ')');
  return r.json();
}

function inRing(r, lon, lat) {
  let inside = false;
  const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const yi = r[i + 1], yj = r[j + 1];
    if ((yi > lat) !== (yj > lat) && lon < (r[j] - r[i]) * (lat - yi) / (yj - yi) + r[i]) inside = !inside;
  }
  return inside;
}

export class Places {
  constructor(G) {
    this.G = G;
    this.wards = [];       // [{name, en, bbox:[minLon,minLat,maxLon,maxLat], polys:[{bbox, rings:[Float64Array]}]}]
    this.landmarks = [];   // [{id,name,en,lon,lat,kind,x,z}]
    this._last = null;
    this._ready = false;
  }

  async init() {
    if (this._ready) return;
    const [wards, landmarks] = await Promise.all([
      fetchJSON('data/wards.json'),
      fetchJSON('data/landmarks.json').catch(() => []),   // landmarks are an extra; the game works without them
    ]);
    if (!Array.isArray(wards) || !wards.length) throw new Error('data/wards.json');
    this.wards = wards.map((w) => {
      const wb = [Infinity, Infinity, -Infinity, -Infinity];
      const polys = (w.polys || []).map((poly) => {
        const pb = [Infinity, Infinity, -Infinity, -Infinity];
        const rings = poly.map((ring, ri) => {
          const a = new Float64Array(ring.length * 2);
          for (let i = 0; i < ring.length; i++) {
            const lon = ring[i][0], lat = ring[i][1];
            a[i * 2] = lon; a[i * 2 + 1] = lat;
            if (ri === 0) {
              if (lon < pb[0]) pb[0] = lon; if (lat < pb[1]) pb[1] = lat;
              if (lon > pb[2]) pb[2] = lon; if (lat > pb[3]) pb[3] = lat;
            }
          }
          return a;
        });
        if (pb[0] < wb[0]) wb[0] = pb[0]; if (pb[1] < wb[1]) wb[1] = pb[1];
        if (pb[2] > wb[2]) wb[2] = pb[2]; if (pb[3] > wb[3]) wb[3] = pb[3];
        return { bbox: pb, rings };
      });
      return { name: w.name, en: w.en || '', bbox: wb, polys };
    });
    this.landmarks = (Array.isArray(landmarks) ? landmarks : []).filter((l) => l && l.id && isFinite(l.lon) && isFinite(l.lat)).map((l) => {
      const p = lonLatToWorld(l.lon, l.lat);
      return { id: String(l.id), name: l.name, en: l.en || '', lon: l.lon, lat: l.lat, kind: l.kind || '', x: p.x, z: p.z };
    });
    this._ready = true;
  }

  _in(w, lon, lat) {
    const b = w.bbox;
    if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) return false;
    for (const p of w.polys) {
      const pb = p.bbox;
      if (lon < pb[0] || lon > pb[2] || lat < pb[1] || lat > pb[3]) continue;
      if (!inRing(p.rings[0], lon, lat)) continue;
      let hole = false;
      for (let i = 1; i < p.rings.length; i++) if (inRing(p.rings[i], lon, lat)) { hole = true; break; }
      if (!hole) return true;
    }
    return false;
  }

  /**
   * Ward / city / town of Tokyo containing the point, or null outside Tokyo.
   * The boundary polygons are simplified one by one, which leaves hairline gaps between neighbours; a point in
   * such a gap belongs to the nearest municipality, provided Tokyo continues on the far side of the gap.
   */
  wardAt(lon, lat) {
    const last = this._last;
    if (last && this._in(last, lon, lat)) return last;
    for (const w of this.wards) {
      if (w !== last && this._in(w, lon, lat)) { this._last = w; return w; }
    }
    return this._gapWard(lon, lat);
  }

  _gapWard(lon, lat) {
    const GAP = 160;                                  // m, widest sliver bridged
    const kx = 111319.49 * Math.cos(lat * Math.PI / 180), ky = 110946, ex = GAP / kx, ey = GAP / ky;
    let best = null, bd = GAP, bx = 0, by = 0;
    for (const w of this.wards) {
      const b = w.bbox;
      if (lon < b[0] - ex || lon > b[2] + ex || lat < b[1] - ey || lat > b[3] + ey) continue;
      for (const p of w.polys) {
        const pb = p.bbox;
        if (lon < pb[0] - ex || lon > pb[2] + ex || lat < pb[1] - ey || lat > pb[3] + ey) continue;
        const r = p.rings[0], n = r.length;
        for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
          const ax = (r[j] - lon) * kx, ay = (r[j + 1] - lat) * ky, sx = (r[i] - lon) * kx - ax, sy = (r[i + 1] - lat) * ky - ay;
          const l2 = sx * sx + sy * sy;
          let t = l2 > 1e-9 ? -(ax * sx + ay * sy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = ax + sx * t, qy = ay + sy * t, d = Math.hypot(qx, qy);
          if (d < bd) { bd = d; best = w; bx = qx; by = qy; }
        }
      }
    }
    if (!best) return null;
    // a real gap has Tokyo on both sides: looking the opposite way from the nearest boundary must hit a ward too.
    // (At the prefecture border and on the bay shore there is nothing behind, so those stay 「東京都外」.)
    const d = bd > 1e-6 ? bd : 1;
    for (const m of [GAP, GAP / 2]) {
      if (this._inAny(lon - bx / d * m / kx, lat - by / d * m / ky)) return best;
    }
    return null;
  }

  _inAny(lon, lat) { for (const w of this.wards) if (this._in(w, lon, lat)) return true; return false; }

  landmarkById(id) { for (const l of this.landmarks) if (l.id === id) return l; return null; }

  /** Landmarks within r metres of world point (x,z). */
  landmarksNear(x, z, r, out = []) {
    out.length = 0;
    const r2 = r * r;
    for (const l of this.landmarks) { const dx = l.x - x, dz = l.z - z; if (dx * dx + dz * dz <= r2) out.push(l); }
    return out;
  }
}
