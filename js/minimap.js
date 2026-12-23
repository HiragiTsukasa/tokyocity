// North-up 2D minimap drawn from the active world cells (real roads, water, rails, stations).
import { CONFIG } from './config.js?v=3';
const WF = CONFIG.WIDTH_SCALE || 1;
const R_SMALL = Math.round(170 * WF), R_BIG = Math.round(430 * WF);   // in-game metres from the player to the map edge
const COL = {
  void: '#cdc8bb', land: '#ece8de', green: '#cfe4bd', wood: '#bcd8a8', water: '#a5cdea', bldg: '#d6cfc2',
  casing: '#b9b2a4', minor: '#ffffff', mid: '#fff6c9', major: '#ffd98a', motorway: '#f3a96c', path: '#f8f4ea',
  rail: '#6b7280', railDash: '#f2f2f2',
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
const GROUP_W = { motorway: 13 * WF, major: 14 * WF, mid: 9 * WF, minor: 5.5 * WF, path: 2.6 * WF, rail: 3 * WF };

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
    const e = { ox, oz, x0: cell.x0, z0: cell.z0, x1: cell.x1, z1: cell.z1, water: null, park: null, wood: null, bldg: null, roads: {}, bridges: {} };
    if (cell.water && cell.water.length) { e.water = new Path2D(); for (const r of cell.water) ringPath(e.water, r, ox, oz); }
    if (cell.green && cell.green.length) {
      for (const g of cell.green) {
        const k = g.kind === 'wood' ? 'wood' : 'park';
        if (!e[k]) e[k] = new Path2D();
        ringPath(e[k], g.ring, ox, oz);
      }
    }
    if (cell.buildings && cell.buildings.length) {
      e.bldg = new Path2D();
      for (const b of cell.buildings) { ringPath(e.bldg, b.ring, ox, oz); if (b.holes) for (const h of b.holes) ringPath(e.bldg, h, ox, oz); }
    }
    if (cell.roads) {
      for (const r of cell.roads) {
        if (r.tunnel) continue;
        const g = roadGroup(r);
        if (!g) continue;
        const p = r.pts;
        if (!p || p.length < 4) continue;
        const set = r.bridge && g !== 'rail' ? e.bridges : e.roads;
        const path = set[g] || (set[g] = new Path2D());
        path.moveTo(p[0] - ox, p[1] - oz);
        for (let i = 2; i < p.length; i += 2) path.lineTo(p[i] - ox, p[i + 1] - oz);
      }
    }
    this._cache.set(cell.key, e);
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
        cells.push(this._cache.get(c.key) || this._build(c));
      });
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

    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const minW = (cssPx) => cssPx * u / sc;         // metres that equal `cssPx` on screen
    const strokeSet = (key, casing) => {
      for (const g of ROAD_ORDER) {
        const w = Math.max(GROUP_W[g], minW(g === 'path' ? 0.9 : g === 'minor' ? 1.5 : 2.4));
        if (casing) { if (g === 'path') continue; ctx.strokeStyle = COL.casing; ctx.lineWidth = w + minW(1.4); }
        else { ctx.strokeStyle = COL[g]; ctx.lineWidth = w; }
        for (const e of cells) { const p = e[key][g]; if (p) { T(e); ctx.stroke(p); } }
      }
    };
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
    strokeSet('bridges', true); strokeSet('bridges', false);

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
