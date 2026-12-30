// North-up 2D minimap drawn from the active world cells (real roads, water, rails, stations).
// Buildings: where a real PLATEAU model is on screen its own footprint is drawn (from the model's ground-level
// footprint raster), everywhere else the footprint of the map data. Roads are drawn at the width they have in the
// world (carriageway + sidewalks of each block), never thinner than a legible line.
import { CONFIG } from './config.js?v=12';
const WF = CONFIG.WIDTH_SCALE || 1;
const R_SMALL = Math.round(170 * WF), R_BIG = Math.round(430 * WF);   // metres from the player to the map edge
const REAL_PX = 1.2;                                                  // metres per pixel of a real-footprint raster
const RASTER_MS = 4;                                                  // time for such rasters in one drawing
const COL = {
  void: '#cdc8bb', land: '#ece8de', green: '#cfe4bd', wood: '#bcd8a8', water: '#a5cdea', bldg: '#d6cfc2',
  casing: '#b9b2a4', minor: '#ffffff', mid: '#fff6c9', major: '#ffd98a', motorway: '#f3a96c', path: '#f8f4ea',
  rail: '#6b7280', railDash: '#f2f2f2', low: '#9aa3b5', lowIn: '#dfe3ec', deck: '#f3ecd9', steps: '#a79d8a',
};
// draw order, low → high
const ROAD_ORDER = ['path', 'minor', 'mid', 'major', 'motorway'];

function roadGroup(r) {
  switch (r.cls) {
    case 'motorway': return 'motorway';
    case 'trunk': case 'primary': return 'major';
    case 'secondary': case 'tertiary': return 'mid';
    case 'minor': case 'service': return 'minor';
    case 'path': return 'path';
    case 'rail': case 'transit': return 'rail';
    default: return r.cls && /_link$/.test(r.cls) ? 'mid' : (r.width ? 'minor' : null);
  }
}
const GROUP_W = { motorway: 13 * WF, major: 14 * WF, mid: 9 * WF, minor: 5 * WF, path: 2.6 * WF, rail: 3.8 * WF };   // where a way carries no width
// the width a way is drawn at: its carriageway plus its sidewalks, to the nearest metre
function roadWidth(r, g) {
  const w = (r.width > 0 ? r.width : GROUP_W[g]) + (r.sidewalk > 0 ? r.sidewalk * (r.swSide === 1 ? 1 : 2) : 0);
  return Math.max(1, Math.round(w));
}

function ringPath(path, ring, ox, oz) {
  if (!ring || ring.length < 6) return;
  path.moveTo(ring[0] - ox, ring[1] - oz);
  for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i] - ox, ring[i + 1] - oz);
  path.closePath();
}

export class Minimap {
  constructor(G, canvas, wrap) {
    this.G = G;
    this.canvas = canvas;
    this.wrap = wrap || canvas.parentElement;
    this.ctx = canvas.getContext('2d');
    this.big = false;
    this.bearing = 0;            // player heading as compass bearing (0 = north, clockwise)
    this._cache = new Map();     // cell.key -> prepared paths
    this._real = new Map();      // PLATEAU tile key -> { rev, cv, x0, z0, w, h }: footprint raster of the real models
    this._hooked = false;
    this._dirty = true;
    this._lastT = -1; this._lx = 1e9; this._lz = 1e9; this._lb = 0; this._lcb = 0;
    this._size = 0;
    this.wrap.addEventListener('click', (e) => { e.preventDefault(); this.toggle(); });
    // while enlarged, the next touch / click anywhere else puts the map away again
    document.addEventListener('pointerdown', (e) => { if (this.big && !this.wrap.contains(e.target)) this.toggle(false); }, true);
    if (this.wrap.addEventListener) this.wrap.addEventListener('transitionend', () => { this._dirty = true; });
  }

  toggle(force) {
    this.big = typeof force === 'boolean' ? force : !this.big;
    this.wrap.classList.toggle('big', this.big);
    const hud = this.wrap.closest ? this.wrap.closest('#hud') : null;
    if (hud) hud.classList.toggle('map-big', this.big);
    this.wrap.setAttribute('aria-label', this.big ? '地図を縮小' : '地図を拡大');
    this._dirty = true;
  }

  _hook() {
    const w = this.G.world;
    if (this._hooked || !w) return;
    this._hooked = true;
    if (typeof w.onCellBuilt === 'function') w.onCellBuilt((c) => { this._build(c); this._dirty = true; });
    if (typeof w.onCellDisposed === 'function') w.onCellDisposed((c) => { this._cache.delete(c.key); this._dirty = true; });
  }

  _build(cell) {
    const ox = cell.ox, oz = cell.oz;
    const e = { ox, oz, x0: cell.x0, z0: cell.z0, x1: cell.x1, z1: cell.z1, water: null, park: null, wood: null, bldg: null, roads: {}, bridges: {}, low: {}, plaza: null, steps: null };
    // (what lies above the ground is drawn over it, with an edge; what lies below it under it, in outline)
    if (cell.decks) for (const d of cell.decks) if (d.ring && !d.rail) { if (!e.plaza) e.plaza = new Path2D(); ringPath(e.plaza, d.ring, ox, oz); }
    if (cell.water && cell.water.length) { e.water = new Path2D(); for (const r of cell.water) ringPath(e.water, r, ox, oz); }
    if (cell.green && cell.green.length) {
      for (const g of cell.green) {
        const k = g.kind === 'wood' ? 'wood' : 'park';
        if (!e[k]) e[k] = new Path2D();
        ringPath(e[k], g.ring, ox, oz);
      }
    }
    this._buildings(e, cell);
    if (cell.roads) {
      for (const r of cell.roads) {
        const g = roadGroup(r);
        if (!g || (r.tunnel && (g === 'rail' || r.sub === 'steps'))) continue;
        const p = r.pts;
        if (!p || p.length < 4) continue;
        let path;
        if (g === 'rail') path = e.roads.rail || (e.roads.rail = new Path2D());
        else {                                         // one path per colour group and width
          const set = r.tunnel || r.low === 2 ? e.low : r.bridge ? e.bridges : e.roads, byW = set[g] || (set[g] = new Map()), w = roadWidth(r, g);
          path = byW.get(w);
          if (!path) byW.set(w, path = new Path2D());
        }
        path.moveTo(p[0] - ox, p[1] - oz);
        for (let i = 2; i < p.length; i += 2) path.lineTo(p[i] - ox, p[i + 1] - oz);
        if (g === 'path' && r.sub === 'steps') { const s = e.steps || (e.steps = new Path2D()); s.moveTo(p[0] - ox, p[1] - oz); for (let i = 2; i < p.length; i += 2) s.lineTo(p[i] - ox, p[i + 1] - oz); }
      }
    }
    this._cache.set(cell.key, e);
    return e;
  }
  // footprints of the map data, without the buildings that a real model has replaced on screen (see js/plateau.js)
  _buildings(e, cell) {
    e.rev = cell.plateauRev | 0; e.bldg = null;
    if (!cell.buildings || !cell.buildings.length) return;
    const path = new Path2D();
    let any = false;
    for (const b of cell.buildings) {
      if (b.hidden) continue;
      any = true;
      ringPath(path, b.ring, e.ox, e.oz);
      if (b.holes) for (const h of b.holes) ringPath(path, h, e.ox, e.oz);
    }
    if (any) e.bldg = path;
  }
  // The ground-level footprint of the real models of one PLATEAU tile as a small picture (REAL_PX metres per pixel,
  // partly covered pixels are translucent). Roofs that are open below (arcades, platform sheds) are not part of it.
  _realTile(t, late) {
    const h = t.hm, rev = t.mapRev | 0;
    let e = this._real.get(t.key);
    if (e && e.rev === rev && e.hm === h) return e;
    if (late) { this._dirty = true; return e || null; }           // (this picture has taken its time: the next one)
    const st = Math.max(1, Math.round(REAL_PX / h.res)), w = Math.ceil(h.nx / st), hg = Math.ceil(h.nz / st), d = h.data;
    const cv = e && e.cv.width === w && e.cv.height === hg ? e.cv : document.createElement('canvas');
    cv.width = w; cv.height = hg;
    const c2 = cv.getContext('2d'), img = c2.createImageData(w, hg), D = img.data;
    const cr = parseInt(COL.bldg.slice(1, 3), 16), cg = parseInt(COL.bldg.slice(3, 5), 16), cb = parseInt(COL.bldg.slice(5, 7), 16), k = 255 / (st * st);
    for (let r = 0; r < h.nz; r++) {
      const row = (r / st | 0) * w, o = r * h.nx;
      for (let c = 0; c < h.nx; c++) if (d[o + c] & 32768) D[(row + (c / st | 0)) * 4 + 3] += k;
    }
    for (let i = 0; i < D.length; i += 4) if (D[i + 3]) { D[i] = cr; D[i + 1] = cg; D[i + 2] = cb; }
    c2.putImageData(img, 0, 0);
    e = { rev, hm: h, cv, x0: h.x0, z0: h.z0, w: w * st * h.res, h: hg * st * h.res };
    this._real.set(t.key, e);
    return e;
  }

  /** Call every frame; redraws at most ~5×/s and only when something changed. */
  update(camBearing) {
    const G = this.G, p = G.player;
    if (!p || !G.world) return;
    this._hook();
    const now = G.time || performance.now() / 1000;
    if (now - this._lastT < 0.2) return;
    const dx = p.pos.x - this._lx, dz = p.pos.z - this._lz;
    const moved = dx * dx + dz * dz > 9;
    const turned = Math.abs(this.bearing - this._lb) > 0.06 || Math.abs((camBearing || 0) - this._lcb) > 0.06;
    if (!moved && !turned && !this._dirty && now - this._lastT < 1.5) return;
    this._lastT = now; this._lx = p.pos.x; this._lz = p.pos.z; this._lb = this.bearing; this._lcb = camBearing || 0;
    this._dirty = false;
    this.draw(camBearing || 0);
  }

  draw(camBearing) {
    const G = this.G, cv = this.canvas, ctx = this.ctx;
    const css = this.wrap.clientWidth || 120;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.max(64, Math.round(css * dpr));
    if (size !== this._size) { this._size = size; cv.width = size; cv.height = size; }
    const R = this.big ? R_BIG : R_SMALL;
    const sc = size / (2 * R);
    const px = G.player.pos.x, pz = G.player.pos.z;
    const u = size / (css || 1);                    // device px per css px

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COL.void;
    ctx.fillRect(0, 0, size, size);

    // visible cells
    const cells = [];
    const world = G.world;
    if (world.cells && world.cells.forEach) {
      world.cells.forEach((c) => {
        if (c.x1 < px - R || c.x0 > px + R || c.z1 < pz - R || c.z0 > pz + R) return;
        let e = this._cache.get(c.key);
        if (!e) e = this._build(c); else if (e.rev !== (c.plateauRev | 0)) this._buildings(e, c);
        cells.push(e);
      });
    }
    // real models on screen
    const t0 = performance.now(), real = [], shown = G.plateau && G.plateau.mapTiles ? G.plateau.mapTiles() : null;
    if (shown && shown.length) {
      for (const t of shown) {
        const h = t.hm;
        if (!h || h.x0 > px + R || h.x0 + h.nx * h.res < px - R || h.z0 > pz + R || h.z0 + h.nz * h.res < pz - R) continue;
        const e = this._realTile(t, performance.now() - t0 > RASTER_MS); if (e) real.push(e);
      }
    }
    if (this._real.size > (shown ? shown.length : 0)) {          // rasters of tiles that have left the screen
      const keep = new Set(); if (shown) for (const t of shown) keep.add(t.key);
      for (const key of this._real.keys()) if (!keep.has(key)) this._real.delete(key);
    }
    const T = (e) => ctx.setTransform(sc, 0, 0, sc, size / 2 + (e.ox - px) * sc, size / 2 + (e.oz - pz) * sc);

    ctx.fillStyle = COL.land;
    for (const e of cells) { ctx.setTransform(sc, 0, 0, sc, size / 2 - px * sc, size / 2 - pz * sc); ctx.fillRect(e.x0 - 0.5, e.z0 - 0.5, e.x1 - e.x0 + 1, e.z1 - e.z0 + 1); }
    for (const [k, col] of [['park', COL.green], ['wood', COL.wood], ['water', COL.water]]) {
      ctx.fillStyle = col;
      for (const e of cells) if (e[k]) { T(e); ctx.fill(e[k], 'evenodd'); }
    }
    ctx.fillStyle = COL.bldg;
    for (const e of cells) if (e.bldg) { T(e); ctx.fill(e.bldg, 'evenodd'); }
    if (real.length) {
      ctx.setTransform(sc, 0, 0, sc, size / 2 - px * sc, size / 2 - pz * sc);
      ctx.imageSmoothingEnabled = true;
      for (const e of real) ctx.drawImage(e.cv, e.x0, e.z0, e.w, e.h);
    }

    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const minW = (cssPx) => cssPx * u / sc;         // metres that equal `cssPx` on screen
    const strokeSet = (key, casing) => {
      for (const g of ROAD_ORDER) {
        if (casing && g === 'path' && key === 'roads') continue;
        const floor = minW(g === 'path' ? 0.9 : g === 'minor' ? 1.5 : 2.4), edge = casing ? minW(1.4) : 0;
        ctx.strokeStyle = casing ? COL.casing : COL[g];
        for (const e of cells) {
          const byW = e[key][g];
          if (!byW) continue;
          T(e);
          for (const [w, p] of byW) { ctx.lineWidth = Math.max(w, floor) + edge; ctx.stroke(p); }
        }
      }
    };
    // below the ground: two broken lines, or, for somebody who is down there himself, over all the rest
    const lowSet = (near) => {
      ctx.lineCap = 'butt';
      for (const g of ROAD_ORDER) for (const e of cells) {
        const byW = e.low[g]; if (!byW) continue;
        T(e);
        for (const [w, p] of byW) {
          const l = Math.max(w, minW(g === 'path' ? 1.6 : 2.4));
          ctx.setLineDash(near ? [] : [minW(3), minW(2)]); ctx.strokeStyle = COL.low; ctx.lineWidth = l + minW(1.4); ctx.stroke(p);
          ctx.setLineDash([]); ctx.strokeStyle = near ? COL[g] : COL.lowIn; ctx.lineWidth = l; ctx.stroke(p);
        }
      }
      ctx.lineCap = 'round';
    };
    const below = !!world.isBelow && world.isBelow(px, pz, G.player.terrainY);
    lowSet(false);
    strokeSet('roads', true); strokeSet('roads', false);
    // rails: dark line with light dashes
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? COL.railDash : COL.rail;
      ctx.lineWidth = pass ? minW(0.9) : Math.max(GROUP_W.rail, minW(2.2));
      ctx.lineCap = 'butt';
      ctx.setLineDash(pass ? [minW(4), minW(4)] : []);
      for (const e of cells) { const p = e.roads.rail; if (p) { T(e); ctx.stroke(p); } }
    }
    ctx.setLineDash([]); ctx.lineCap = 'round';
    for (const e of cells) if (e.plaza) { T(e); ctx.fillStyle = COL.deck; ctx.fill(e.plaza, 'evenodd'); ctx.strokeStyle = COL.casing; ctx.lineWidth = minW(0.8); ctx.stroke(e.plaza); }
    strokeSet('bridges', true); strokeSet('bridges', false);
    ctx.lineCap = 'butt'; ctx.setLineDash([minW(0.8), minW(1)]); ctx.strokeStyle = COL.steps;
    for (const e of cells) if (e.steps) { T(e); ctx.lineWidth = Math.max(2, minW(1.8)); ctx.stroke(e.steps); }
    ctx.setLineDash([]); ctx.lineCap = 'round';
    if (below) lowSet(true);

    // ---- overlays in device pixels
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const X = (x) => size / 2 + (x - px) * sc, Z = (z) => size / 2 + (z - pz) * sc;
    const fs = Math.round((this.big ? 12 : 10.5) * u);
    ctx.font = `700 ${fs}px 'Hiragino Sans','Noto Sans JP','Yu Gothic UI',sans-serif`;
    ctx.textBaseline = 'middle';

    // landmarks
    const places = G.places;
    if (places && places.landmarks) {
      for (const l of places.landmarks) {
        if (Math.abs(l.x - px) > R || Math.abs(l.z - pz) > R) continue;
        const x = X(l.x), y = Z(l.z), s = 4.2 * u;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ff6a4a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * u;
        ctx.fillRect(-s, -s, s * 2, s * 2); ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.restore();
        if (this.big) this._label(l.name, x, y, 9 * u, '#8a2b12', size, u);
      }
    }
    // stations
    const rail = G.rail;
    if (rail && rail.stationsNear) {
      const near = rail.stationsNear(px, pz, R * 1.42);
      for (let i = near.length - 1; i >= 0; i--) {
        const s = near[i].station;
        if (Math.abs(s.x - px) > R || Math.abs(s.z - pz) > R) continue;
        const x = X(s.x), y = Z(s.z), r = (this.big ? 5 : 5.5) * u;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.lineWidth = 2.6 * u; ctx.strokeStyle = '#1e68c8'; ctx.stroke();
        if (this.big || near[i].dist < R * 0.95) this._label(s.name, x, y, r + 4 * u, '#123a73', size, u);
      }
    }

    // camera view cone + player arrow
    const c = size / 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.save();
    ctx.rotate(camBearing);
    const cone = 34 * u;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, cone);
    g.addColorStop(0, 'rgba(30,104,200,.38)'); g.addColorStop(1, 'rgba(30,104,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, cone, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.rotate(this.bearing);
    const a = 8.5 * u;
    ctx.beginPath(); ctx.moveTo(0, -a * 1.15); ctx.lineTo(a * 0.8, a * 0.85); ctx.lineTo(0, a * 0.42); ctx.lineTo(-a * 0.8, a * 0.85); ctx.closePath();
    ctx.fillStyle = '#ff4b33'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 4 * u;
    ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
    ctx.restore();

    if (this.big) {
      // scale bar (100 m)
      const len = 100 * sc, bx = 12 * u, by = size - 14 * u;
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 5 * u; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + len, by); ctx.stroke();
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + len, by); ctx.stroke();
      ctx.font = `700 ${Math.round(10 * u)}px sans-serif`; ctx.textAlign = 'left';
      ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText('100 m', bx + len + 6 * u, by);
      ctx.fillStyle = '#333'; ctx.fillText('100 m', bx + len + 6 * u, by);
    }
  }

  _label(text, x, y, off, color, size, u) {
    const ctx = this.ctx;
    const w = ctx.measureText(text).width;
    let tx = x + off, align = 'left';
    if (tx + w > size - 3 * u) { tx = x - off; align = 'right'; }
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.2 * u; ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.strokeText(text, tx, y);
    ctx.fillStyle = color;
    ctx.fillText(text, tx, y);
  }
}
