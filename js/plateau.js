// Real buildings: MLIT Project PLATEAU 3D city models (CC BY 4.0, 出典: 国土交通省 PLATEAU), streamed as 3D Tiles.
// data/plateau.json lists the best building tileset of every Tokyo municipality (LOD2 with photo textures where
// published, LOD1 otherwise). Around the player the full-detail tiles are fetched and converted in js/plateauworker.js
// (geometry arrives in the game's world frame: compressed layout, every building seated on y = 0) and are dropped again
// when far away. Where a real model is on screen, the generated building of the map layer is hidden; everything else
// of the map layer (minimap, props) stays. Collision follows what is drawn: a hidden generated building no longer
// blocks, the real models block with their own ground-level wall lines and footprints. Where PLATEAU has no data, is
// still loading or fails, the generated buildings simply remain.
//
//   G.plateau = new Plateau(G); await plateau.init(); plateau.update(x, z) every frame.
//   plateau.setEnabled(bool) / setLite(bool) / setQuality(name) / applyQuality() / retry() / whenSettled(x, z, ms)
//   plateau.heightAt(x, z) / solidAt(x, z) / wallNear(…)
//   plateau.status → { loading, tiles, failed, error };  plateau.stats → counters for diagnostics.
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=3';
import { LON0, LAT0, MX, MZ, lonLatToWorld } from './geo.js?v=3';
import { initMeshers, applyHiddenBuildings, buildingMaterial, facadeSpec } from './meshers.js?v=3';

const VER = '?v=3';
// Per quality preset (distances in in-game metres):
//  radius      tiles whose box is nearer than this are loaded, nearest first
//  keep        a loaded tile is dropped once it is radius + keep away
//  photoRadius tiles farther than this come as shapes only (generated facades): their photos are not even downloaded
//  texBudget   texture pixels per tile after resizing in the worker (1024² ≈ 5.6 MB of GPU memory with mipmaps)
//  nearRadius / nearBudget / maxSharp   the few tiles right next to the player are rebuilt with a sharper texture
//              (close walls gain little beyond this: the survey photos themselves are taken from the air)
//  maxTiles / maxTexMB / maxTris        hard caps; over the texture cap the farthest tiles lose their photos
//  concurrency tiles in flight;  cacheMB  compressed payloads kept in the worker for rebuilds;  settleMs  longest
//  extra wait for the real buildings around an arrival point (fast travel, train, start)
export const PLATEAU_QUALITY = {
  low:  { radius: 150, keep: 60, photoRadius: 100, texBudget: 512 * 512,   nearRadius: 25, nearBudget: 1024 * 1024, maxSharp: 2, maxTiles: 28, maxTexMB: 60,  maxTris: 420000,  concurrency: 2, aniso: 2, cacheMB: 24, settleMs: 5000 },
  mid:  { radius: 220, keep: 70, photoRadius: 220, texBudget: 724 * 724,   nearRadius: 35, nearBudget: 1448 * 1448, maxSharp: 2, maxTiles: 46, maxTexMB: 180, maxTris: 800000,  concurrency: 3, aniso: 4, cacheMB: 48, settleMs: 6000 },
  high: { radius: 330, keep: 80, photoRadius: 330, texBudget: 1024 * 1024, nearRadius: 50, nearBudget: 2048 * 2048, maxSharp: 3, maxTiles: 84, maxTexMB: 600, maxTris: 1600000, concurrency: 4, aniso: 8, cacheMB: 96, settleMs: 7000 },
};
// 通信量節約 (data saver): a smaller area, photos only right around the player, one sharp tile
const LITE = { radius: 150, photoRadius: 55, maxSharp: 1, maxTiles: 28, concurrency: 2 };
function preset(name, lite) {
  const q = { ...(PLATEAU_QUALITY[name] || PLATEAU_QUALITY.mid) };
  if (lite) for (const k in LITE) q[k] = Math.min(q[k], LITE[k]);
  return q;
}
/** True when the browser reports a metered connection (Save-Data, or a mobile network): the data saver is then the default. */
export function meteredConnection() {
  const c = typeof navigator !== 'undefined' ? navigator.connection || navigator.mozConnection || navigator.webkitConnection : null;
  return !!(c && (c.saveData || c.type === 'cellular'));
}
const TEX_BYTES = 4 * 1.34;            // RGBA8 with mipmaps, bytes per pixel
const SETTLE_R = 80;                   // tiles this near an arrival point are waited for
const COVER = 0.35;                    // a generated building is hidden when this share of its footprint is under real roofs
const OPEN_FRAME_H = 60;               // m (in-game): models at least this tall can count as open frames (lattice towers)
const OPEN_PAD = 0.8;                  // m: reach of an opening beyond its own cells (the wall line at its mouth)
const SOLID_IN = 1.1;                  // m: a point this far inside a footprint on all sides is inside the building
const WALL_MIN_H = 2.2;                // real models lower than this (kerbs, planters) are no obstacle
// Roofs over streets and tracks. PLATEAU models shopping-street arcades, platform sheds, pedestrian decks and station
// buildings over the tracks as solid blocks from the ground up. Where such a model stands on a street or a railway
// line of the map instead of on a building footprint, it is opened below: its lower vertices are raised to a clearance
// height and nothing blocks there. A whole model is treated this way when it is a low roof over tracks or a long, low
// roof along a street; of any other model up to CANOPY_MAX_H only the part over the carriageway or the tracks.
const CANOPY_ROAD_H = 6.5, CANOPY_SHED_H = 9, CANOPY_MAX_H = 25, CANOPY_SLAB = 0.45, CANOPY_CLEAR = 4.6, CANOPY_PART_M2 = 60;
const LOADING = 1, PREPARING = 2, SHOWN = 3;
const resolveQuery = (code) => '{area(code:' + JSON.stringify(code) + '){datasets(input:{includeTypes:["bldg"]}){items{url format ... on PlateauDatasetItem{lod texture}}}}}';
const now = () => performance.now() / 1000;
function rectDist(px, pz, r) { const dx = Math.max(r.x0 - px, 0, px - r.x1), dz = Math.max(r.z0 - pz, 0, pz - r.z1); return Math.sqrt(dx * dx + dz * dz); }

// Photo textures already contain the daylight of the survey flight. They are lit like everything else (sun, sky,
// shadows, fog), but with the contrast between sunlit and shaded sides reduced so walls are not darkened twice.
const PHOTO_FLAT = 1.0, PHOTO_MIX = 0.5;
// Survey photos are exposed very differently from flight to flight (and are darker than the game's own materials):
// every tile gets one gain that brings the mean brightness of its photos to PHOTO_TARGET (linear), within limits.
const PHOTO_TARGET = 0.27, PHOTO_GAIN_MIN = 1, PHOTO_GAIN_MAX = 2.4;
const FADE_S = 0.4;   // a tile arriving during play dissolves in over this many seconds
const photoKey = () => 'tw-plateau-photo';
function photoMaterial(map) {
  const mat = new THREE.MeshLambertMaterial({ map }), fade = mat.userData.fade = { value: 1 }, lift = mat.userData.lift = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twFade = fade; sh.uniforms.twLiftOn = lift;
    // twLift: per-vertex brightening of photos taken in deep shadow (byte, 32 = ×1); only read where the geometry has it
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float twLift;\nuniform float twLiftOn;\nvarying float vTwLift;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwLift = mix(1.0, twLift * 7.96875, twLiftOn);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float twFade;\nvarying float vTwLift;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (twFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > twFade) discard;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTwLift;')
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, diffuseColor.rgb * ${PHOTO_FLAT.toFixed(3)}, ${PHOTO_MIX.toFixed(3)});
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = photoKey;
  return mat;
}

export class Plateau {
  constructor(G, opts = {}) {
    this.G = G;
    this.quality = opts.quality || CONFIG.quality; this.lite = !!opts.lite;
    this.q = preset(this.quality, this.lite);
    this.base = opts.base || new URL('../', import.meta.url).href; // site root (the directory of index.html)
    this.group = new THREE.Group(); this.group.name = 'plateau';
    this.sets = []; this.tiles = new Map(); this.jobs = new Map(); this.seq = 0;
    this.status = { loading: 0, tiles: 0, failed: false, error: null };
    this.stats = { bytes: 0, netBytes: 0, canopies: 0, tris: 0, texMB: 0, drawCalls: 0, loaded: 0, rebuilt: 0, cancelled: 0, failed: 0, disposed: 0, hidden: 0, walls: 0, rangeTiles: 0, msFetch: 0, msDraco: 0, msBuild: 0, msApplyMax: 0, msUpkeepMax: 0 };
    this.worker = null; this.enabled = opts.enabled !== false; this.ready = false;
    this.attribution = '国土交通省 PLATEAU'; this.resolver = null;
    this._lx = Infinity; this._lz = Infinity; this._lt = -1; this._want = []; this._dirty = true;
    this._px = 0; this._pz = 0;
    this._queue = [];                 // finished worker results waiting to be put on screen (one step per frame)
    this._shown = [];                 // tiles on screen
    this._cellDirty = new Set();      // map cells whose generated buildings must be re-checked against the real ones
    this._wallDirty = new Set();      // tiles whose collision walls must be re-derived
    this._setJobs = new Map(); this._restarts = 0; this._hooked = false; this._propT = 0;
    this._fading = []; this._ft = 0;   // tiles dissolving in
    this._anyOpen = false;             // some tile has had a model opened below (see openNear)
  }

  async init() {
    const G = this.G;
    if (G.scene) G.scene.add(this.group);
    const r = await fetch(this.base + 'data/plateau.json' + VER);
    if (!r.ok) throw new Error('plateau.json ' + r.status);
    const idx = await r.json();
    this.attribution = idx.attribution || this.attribution; this.resolver = idx.resolver || null;
    this.sets = idx.sets.map((s) => {
      const a = lonLatToWorld(s.b[0], s.b[3]), b = lonLatToWorld(s.b[2], s.b[1]);
      return { code: s.c, name: s.n, lod: s.lod, tex: !!s.tex, url: idx.base + s.u, x0: a.x, z0: a.z, x1: b.x, z1: b.z, state: 0, leaves: null, resolved: false, retryAt: 0, fails: 0 };
    });
    this._startWorker();
    if (G.world && !this._hooked) {
      this._hooked = true;
      G.world.onCellBuilt((cell) => { this._cellDirty.add(cell.key); for (const t of this._shown) if (overlap(t.hm, cell, 2)) this._wallDirty.add(t); });
      G.world.onCellDisposed((cell) => { this._cellDirty.delete(cell.key); for (const b of cell.buildings || []) if (b.hidden) this.stats.hidden--; });
      if (G.world.setSolid) G.world.setSolid((x, z) => this.solidAt(x, z), (x, z) => this.escape(x, z), (x, z) => this.openNear(x, z));
    }
    // back on line / back in the foreground: do not sit out a back-off that a dropped connection caused
    if (typeof window !== 'undefined' && !this._netHooked) {
      this._netHooked = true;
      window.addEventListener('online', () => this.retry());
      document.addEventListener('visibilitychange', () => { if (!document.hidden && (this.status.failed || this.stats.failed !== this._failSeen)) { this._failSeen = this.stats.failed; this.retry(); } });
    }
    this.ready = true;
  }
  _startWorker() {
    const G = this.G;
    let maxTex = 4096;
    try { maxTex = Math.min(4096, G.renderer.capabilities.maxTextureSize || 4096); } catch (e) { maxTex = 2048; }
    const w = this.worker = new Worker(this.base + 'js/plateauworker.js' + VER);
    w.onmessage = (e) => { const m = e.data; if (m.type === 'tile') this._onTile(m); else if (m.type === 'set') this._onSet(m); };
    w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this._workerDied(); };
    w.postMessage({ type: 'init', draco: this.base + 'lib/draco/', ver: VER, mx: MX, mz: MZ, lon0: LON0, lat0: LAT0,
      ws: CONFIG.WORLD_SCALE, hs: CONFIG.HEIGHT_SCALE, range: true, cacheMB: this.q.cacheMB, maxTex, fac: facadeSpec(), debug: /[?&]pldebug=1/.test(location.search) });
  }
  // the worker itself failed (script could not be loaded, out of memory): forget what was in flight and start over later
  _workerDied() {
    if (this.worker) { try { this.worker.terminate(); } catch (e) { /* already gone */ } this.worker = null; }
    for (const job of this.jobs.values()) if (job.tile.state === LOADING) this.tiles.delete(job.tile.key); else job.tile.job = 0;
    this.jobs.clear();
    for (const s of this.sets) if (s.state === 1) { s.state = 3; s.retryAt = now() + 30; }
    this._setJobs.clear();
    this.status.failed = true; this.status.error = 'worker';
    if (this._restarts++ < 3) setTimeout(() => { if (!this.worker && this.ready) { try { this._startWorker(); this._dirty = true; } catch (e) { /* stays off */ } } }, 30000 * this._restarts);
  }

  setEnabled(on) {
    on = !!on;
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this._dropAll(); else this.retry();
    this._dirty = true;
  }
  /** Data saver on / off (see LITE). */
  setLite(on) {
    on = !!on;
    if (on === this.lite) return;
    this.lite = on; this.q = preset(this.quality, on); this._dirty = true;
  }
  // Tiles on screen are brought in line with the new preset by _select/_pump: photos above the new budget are rebuilt
  // smaller from the worker's cache, tiles beyond the new radius or caps are dropped.
  setQuality(name) {
    if (!PLATEAU_QUALITY[name]) return;
    this.quality = name; this.q = preset(name, this.lite);
    if (this.worker) this.worker.postMessage({ type: 'cache', mb: this.q.cacheMB });
    this._dirty = true;
    this.applyQuality();
  }
  /** Re-read the render settings of the active quality preset (shadows, texture filtering). */
  applyQuality() {
    const shadow = !!(CONFIG.q && CONFIG.q.shadow);
    for (const t of this.tiles.values()) for (const mesh of t.meshes) { mesh.castShadow = shadow; mesh.receiveShadow = shadow; }
  }
  _aniso() { let m = 1; try { m = this.G.renderer.capabilities.getMaxAnisotropy(); } catch (e) { m = 1; } return Math.max(1, Math.min(this.q.aniso, m)); }
  /** Start over after a network problem: forget back-off times and abandon requests that are still hanging. */
  retry() {
    this.status.failed = false; this.status.error = null;
    for (const s of this.sets) { if (s.state === 3) { s.state = 0; s.retryAt = 0; } if (s.leaves) for (const lf of s.leaves) { lf.fails = 0; lf.retryAt = 0; lf.rtAt = 0; } }
    for (const t of [...this.tiles.values()]) if (t.job) this._cancel(t);
    this._dirty = true;
  }

  // ---- tileset index -------------------------------------------------------------------------------------------
  // set.state: 0 = not requested, 1 = loading, 2 = ready, 3 = failed (retried after retryAt)
  _loadSet(s) {
    if (!this.worker) return;
    s.state = 1;
    const id = ++this.seq;
    this._setJobs.set(id, s);
    this.worker.postMessage({ type: 'set', id, url: s.url });
  }
  _onSet(m) {
    const s = this._setJobs.get(m.id);
    if (!s) return;
    this._setJobs.delete(m.id);
    if (m.ok) {
      const leaves = new Array(m.uris.length), R = m.rects;
      for (let i = 0; i < leaves.length; i++) leaves[i] = { key: s.code + ':' + i, url: m.uris[i], x0: R[i * 4], z0: R[i * 4 + 1], x1: R[i * 4 + 2], z1: R[i * 4 + 3], set: s, d: 0, sharp: false, fails: 0, retryAt: 0,
        rtAt: 0, bud: 0, srcPx: -1, tris: 0 };   // rtAt: no re-texture before; bud: texture pixels granted; srcPx / tris: known once loaded
      s.leaves = leaves; s.state = 2; s.fails = 0; this._dirty = true;
      if (!this.sets.some((x) => x.state === 3)) { this.status.failed = false; this.status.error = null; }
      return;
    }
    const fail = () => { s.state = 3; s.fails++; s.retryAt = now() + Math.min(300, 20 * Math.pow(2, s.fails - 1)); this.status.failed = true; this.status.error = s.name + ': ' + m.error; };
    if (s.resolved || !this.resolver) { fail(); return; }
    // the asset moved (a newer edition was published): ask the PLATEAU catalogue for the current address
    s.resolved = true;
    this._resolve(s).then((u) => { if (u && u !== s.url) { s.url = u; this._loadSet(s); } else fail(); }, fail);
  }
  async _resolve(s) {
    try {
      const r = await fetch(this.resolver, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: resolveQuery(s.code) }) });
      if (!r.ok) return null;
      const d = await r.json(), items = [];
      for (const ds of (d.data && d.data.area && d.data.area.datasets) || []) for (const it of ds.items || []) if (it.url && /tileset\.json$/.test(it.url)) items.push(it);
      const pick = items.find((i) => i.lod === 2 && i.texture === 'TEXTURE') || items.find((i) => i.lod === 1) || items[0];
      return pick ? pick.url : null;
    } catch (e) { return null; }
  }

  // ---- per frame -----------------------------------------------------------------------------------------------
  update(px, pz) {
    if (!this.ready) return;
    this._px = px; this._pz = pz;
    if (this.enabled && this.worker) {
      const t = now(), moved = Math.abs(px - this._lx) + Math.abs(pz - this._lz);
      if (this._dirty || moved > 8 || t - this._lt > 1.5) { this._select(px, pz, t); this._lx = px; this._lz = pz; this._lt = t; this._dirty = false; }
      this._pump();
    }
    const t0 = performance.now();
    if (this._fading.length) this._fade(Math.min(0.1, (t0 - this._ft) / 1000));
    this._ft = t0;
    this._apply();
    const t1 = performance.now();
    this._housekeeping(t1);
    const t2 = performance.now(), S = this.stats;
    if (t1 - t0 > S.msApplyMax) S.msApplyMax = t1 - t0;
    if (t2 - t1 > S.msUpkeepMax) S.msUpkeepMax = t2 - t1;
  }

  // Which tiles should be on screen, and with how many texture pixels each. Everything here follows from the player's
  // position and the preset alone (not from what happens to be loaded), so it cannot oscillate: a tile is either wanted
  // with a fixed budget or not wanted.
  _select(px, pz, t) {
    const q = this.q, R = q.radius, Rk = R + q.keep, want = [];
    for (const s of this.sets) {
      if (rectDist(px, pz, s) > R) continue;
      if (s.state === 0 || (s.state === 3 && t > s.retryAt)) this._loadSet(s);
      if (s.state !== 2) continue;
      const L = s.leaves;
      for (let i = 0; i < L.length; i++) { const lf = L[i], d = rectDist(px, pz, lf); if (d <= R && t >= lf.retryAt) { lf.d = d; want.push(lf); } }
    }
    want.sort((a, b) => a.d - b.d);
    if (want.length > q.maxTiles) want.length = q.maxTiles;
    // triangle cap: cut the list where the tiles whose size is known reach it (never the few nearest)
    for (let i = 0, tris = 0; i < want.length; i++) { tris += want[i].tris; if (tris > q.maxTris && i >= 4) { want.length = i; break; } }
    // texture budgets, nearest first, within the texture cap
    let room = q.maxTexMB * 1048576 / TEX_BYTES, sharp = 0, grant = 0;
    for (const lf of want) {
      const tile = this.tiles.get(lf.key), has = !!tile && tile.textured;
      lf.sharp = lf.set.tex && lf.d <= q.nearRadius && q.nearBudget > q.texBudget && sharp++ < q.maxSharp;
      let b = 0;
      if (lf.set.tex) {
        if (lf.sharp || (has && tile.sharp && lf.d <= q.nearRadius + 20)) b = q.nearBudget;   // (a sharp tile stays sharp a little longer)
        else if (lf.d <= q.photoRadius || has) b = q.texBudget;
        if (lf.srcPx >= 0 && lf.srcPx < b) b = lf.srcPx;
        if (b > room) { b = Math.min(b, q.texBudget); if (b > room) b = 0; }
        if (b < 128 * 128) b = 0;
        room -= b; grant += b;
      }
      lf.bud = b;
    }
    this._want = want;
    const wanted = new Set(); for (const lf of want) wanted.add(lf.key);
    // requests that are no longer needed (the player walked on, fast-travelled or took a train) are aborted
    const spare = [];
    for (const tile of [...this.tiles.values()]) {
      tile.d = rectDist(px, pz, tile.leaf);
      if (wanted.has(tile.key)) continue;
      if (tile.state === LOADING) this._cancel(tile);
      else if (tile.d > Rk) this._disposeTile(tile);
      else spare.push(tile);
    }
    // tiles kept only for a quick way back go first when a cap is reached; a wanted tile is never dropped here
    spare.sort((a, b) => b.d - a.d);
    let tris = 0, texMB = grant * TEX_BYTES / 1048576;
    for (const lf of want) tris += lf.tris;
    for (const tile of spare) { tris += tile.tris; texMB += tile.texMB; }
    for (const tile of spare) {
      if (this.tiles.size <= q.maxTiles && texMB <= q.maxTexMB && tris <= q.maxTris) break;
      tris -= tile.tris; texMB -= tile.texMB;
      this._disposeTile(tile);
    }
  }
  _pump() {
    const q = this.q, W = this._want, tn = now();
    let pending = 0;
    // 1. tiles on screen whose photos are above their budget (quality lowered, texture cap, no longer near): made smaller
    //    on the GPU, one tile per frame, largest first. No download, no decoding.
    {
      let big = null, bigLf = null;
      for (const lf of W) {
        const t = this.tiles.get(lf.key);
        if (!t || t.state !== SHOWN || t.job || !(t.texPx > lf.bud * 1.15)) continue;
        if (!big || t.texPx - lf.bud > big.texPx - bigLf.bud) { big = t; bigLf = lf; }
      }
      if (big) this._shrink(big, bigLf.bud);
    }
    // 2. nearest first: load what is missing, sharpen what came near
    for (const lf of W) {
      const t = this.tiles.get(lf.key);
      if (t) {
        if (t.state !== SHOWN) { pending++; continue; }
        if (!t.job && this.jobs.size < q.concurrency && tn >= lf.rtAt && lf.bud > t.bud * 1.3 && lf.bud > t.texPx * 1.3) this._post(t, lf, lf.bud);
        continue;
      }
      pending++;
      if (this.jobs.size >= q.concurrency || this.tiles.size >= q.maxTiles + 4) continue;
      const tile = { key: lf.key, leaf: lf, state: LOADING, ox: Math.round((lf.x0 + lf.x1) / 2), oz: Math.round((lf.z0 + lf.z1) / 2), d: lf.d, group: null, meshes: [], texs: [], bids: [],
        bld: null, segs: null, hm: null, cv: null, open: null, texMB: 0, texPx: 0, bud: 0, tris: 0, sharp: false, textured: false, job: 0, walls: 0 };
      this.tiles.set(lf.key, tile);
      this._post(tile, lf, lf.bud);
    }
    this.status.loading = pending; this.status.tiles = this._shown.length;
  }
  // Reduce the photos of a tile on screen to `bud` pixels in all (0 = to almost nothing: the tile is over the texture
  // cap). Each texture is drawn into a smaller render target, which then takes its place.
  _shrink(t, bud) {
    const r = this.G.renderer, k = Math.sqrt(Math.max(bud, 64 * 64 * t.texs.length) / t.texPx);
    if (!r || !(k < 1)) { t.bud = bud; return; }
    if (!this._blit) {
      const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }' });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
      this._blit = { mat, scene: new THREE.Scene().add(quad), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    }
    const B = this._blit, prev = r.getRenderTarget(), S = this.stats;
    let texMB = 0, texPx = 0;
    for (let i = 0; i < t.meshes.length; i++) {
      const mat = t.meshes[i].material, old = mat.map;
      if (!old || !old.userData.w) continue;
      const w = Math.max(16, Math.round(old.userData.w * k)), h = Math.max(16, Math.round(old.userData.h * k));
      const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
        wrapS: old.wrapS, wrapT: old.wrapT, anisotropy: old.anisotropy, colorSpace: THREE.SRGBColorSpace });
      B.mat.uniforms.map.value = old;
      r.setRenderTarget(rt); r.render(B.scene, B.cam);
      const tex = rt.texture; tex.userData.w = w; tex.userData.h = h; tex.userData.rt = rt;
      mat.map = tex;
      const j = t.texs.indexOf(old); if (j >= 0) t.texs[j] = tex;
      disposeTex(old);
      texMB += w * h * TEX_BYTES / 1048576; texPx += w * h;
    }
    B.mat.uniforms.map.value = null;
    r.setRenderTarget(prev);
    S.texMB += texMB - t.texMB; t.texMB = texMB; t.texPx = texPx; t.bud = bud; t.sharp = false; S.shrunk = (S.shrunk || 0) + 1;
  }
  _post(tile, lf, texBudget) {
    const id = ++this.seq;
    tile.job = id;
    this.jobs.set(id, { id, tile, texBudget, sharp: texBudget > this.q.texBudget * 1.2, cancelled: false });
    this.worker.postMessage({ type: 'load', id, url: lf.url, ox: tile.ox, oz: tile.oz, texBudget });
  }
  _cancel(tile) {
    const job = this.jobs.get(tile.job);
    if (job && !job.cancelled) { job.cancelled = true; this.stats.cancelled++; if (this.worker) this.worker.postMessage({ type: 'cancel', id: job.id }); }
    tile.job = 0;
    if (tile.state === LOADING) this.tiles.delete(tile.key);
  }

  _onTile(m) {
    const job = this.jobs.get(m.id);
    this.jobs.delete(m.id);
    const drop = () => { if (m.groups) for (const g of m.groups) if (g.image && g.image.close) g.image.close(); };
    if (!job) { drop(); return; }
    const t = job.tile;
    if (job.cancelled || this.tiles.get(t.key) !== t || t.job !== job.id) { drop(); return; }
    if (!m.ok) {
      t.job = 0;
      const lf = t.leaf, first = t.state === LOADING;
      if (first) this.tiles.delete(t.key);
      if (!m.aborted) {
        // back off (12, 24, 36, then 45 s); the generated buildings, or the tile as it is, stay meanwhile
        lf.fails++;
        const wait = Math.min(45, 12 * lf.fails);
        if (first) lf.retryAt = now() + wait; else lf.rtAt = now() + wait;
        this.stats.failed++; this.status.failed = true; this.status.error = m.error;
      }
      this._dirty = true;
      return;
    }
    this.stats.netBytes += m.stats.bytes;
    if (this.status.failed && !this.sets.some((x) => x.state === 3)) { this.status.failed = false; this.status.error = null; }
    const lf = t.leaf;
    lf.fails = 0; lf.tris = m.stats.tris;
    if (!m.stats.geomOnly) lf.srcPx = m.stats.texSrcPx;
    if (t.state === LOADING) t.state = PREPARING;
    this._queue.push({ t, m, job, built: null, k: 0 });
  }

  // Put finished tiles on screen in small steps (a few milliseconds per frame): build the meshes, upload the
  // textures one at a time, then swap the tile in.
  _apply() {
    const t0 = performance.now();
    while (this._queue.length && performance.now() - t0 < 4) this._applyStep(this._queue[0]);
  }
  _applyStep(p) {
    const t = p.t;
    if (this.tiles.get(t.key) !== t || t.job !== p.job.id) { this._queue.shift(); this._discard(p); return; }
    if (!p.built) { p.built = this._build(t, p.m); return; }
    const B = p.built, r = this.G.renderer;
    if (p.k < B.texs.length) {
      const tex = B.texs[p.k++];
      try { if (r && r.initTexture) r.initTexture(tex); } catch (e) { /* uploaded at first use instead */ }
      return;
    }
    this._queue.shift();
    const first = t.state !== SHOWN, S = this.stats, m = p.m;
    if (!first || t.group) { this._clearMeshes(t); S.rebuilt++; }
    t.group = B.group; t.meshes = B.meshes; t.bids = B.bids; t.texs = B.texs; t.texMB = B.texMB; t.texPx = B.texPx; t.tris = m.stats.tris;
    t.bud = p.job.texBudget; t.sharp = p.job.sharp && B.texs.length > 0; t.textured = B.texs.length > 0; t.job = 0;
    t.bld = m.bld; t.segs = m.segs; t.hm = m.hm; t.hm.x1 = m.hm.x0 + m.hm.nx * m.hm.res; t.hm.z1 = m.hm.z0 + m.hm.nz * m.hm.res;
    // tall models whose roofs cover little of their outline (see _covers)
    t.tall = null;
    for (let o = 0, B = t.bld; o < B.length; o += 10) {
      if (B[o + 4] >= OPEN_FRAME_H && B[o + 7] < (B[o + 2] - B[o]) * (B[o + 3] - B[o + 1]) * 0.45) (t.tall || (t.tall = [])).push(o);
    }
    if (t.cv) { // roofs over streets found before the rebuild
      const d = t.hm.data, op = t.open;
      if (op) for (let q = 0; q < op.length; q++) if (op[q]) d[q] &= 32767;
      for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 2) this._raise(t, i);
      this._wallDirty.add(t);
    }
    this.group.add(B.group);
    S.tris += t.tris; S.texMB += t.texMB; S.drawCalls += t.meshes.length; S.bytes += m.stats.bytes;
    if (m.stats.wallLuma) { const H = S.wallLuma || (S.wallLuma = new Array(16).fill(0)); for (let i = 0; i < 16; i++) H[i] += m.stats.wallLuma[i]; }
    S.darkTris = (S.darkTris || 0) + m.stats.darkTris;
    S.msFetch += m.stats.msFetch; S.msDraco += m.stats.msDraco; S.msBuild += m.stats.msBuild;
    if (m.stats.range) S.rangeTiles++;
    if (!first) return;
    // During play the photo meshes dissolve in over the generated buildings, which are hidden when the fade ends
    // (see _show). Behind a loading screen, and for tiles without photos, the swap is immediate.
    const G = this.G;
    if (B.texs.length && !G.paused && !G.noRender && !this._fading.includes(t)) {
      t.fade = 0;
      for (const mesh of t.meshes) { const f = mesh.material.userData.fade; if (f) f.value = 0; else mesh.visible = false; }
      this._fading.push(t);
    } else if (!this._fading.includes(t)) this._show(t);
  }
  _fade(dt) {
    const F = this._fading;
    for (let i = F.length - 1; i >= 0; i--) {
      const t = F[i];
      if (this.tiles.get(t.key) !== t) { F.splice(i, 1); continue; }
      t.fade = this.G.paused || this.G.noRender ? 1 : Math.min(1, t.fade + dt / FADE_S);
      for (const mesh of t.meshes) { const f = mesh.material.userData.fade; if (f) f.value = t.fade; }
      if (t.fade >= 1) { F.splice(i, 1); this._show(t); }
    }
  }
  // the tile is fully on screen: from now on it replaces the generated buildings under it
  _show(t) {
    for (const mesh of t.meshes) { mesh.visible = true; const f = mesh.material.userData.fade; if (f) f.value = 1; }
    t.state = SHOWN; this._shown.push(t); this.stats.loaded++;
    this._markCells(t.hm); this._wallDirty.add(t);
  }
  _build(t, m) {
    const shadow = !!(CONFIG.q && CONFIG.q.shadow), an = this._aniso();
    const group = new THREE.Group(); group.position.set(t.ox, 0, t.oz); group.matrixAutoUpdate = false; group.updateMatrix();
    const meshes = [], texs = [], bids = [];
    let texMB = 0, texPx = 0;
    const add = (geo, mat, box, bid) => {
      bids.push(bid);
      geo.boundingBox = new THREE.Box3(new THREE.Vector3(box[0], box[1], box[2]), new THREE.Vector3(box[3], box[4], box[5]));
      geo.boundingSphere = new THREE.Sphere(); geo.boundingBox.getBoundingSphere(geo.boundingSphere);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false; mesh.castShadow = shadow; mesh.receiveShadow = shadow;
      group.add(mesh); meshes.push(mesh);
    };
    let lumSum = 0, lumW = 0;
    for (const g of m.groups) if (g.lum > 0) { const w = g.image.width * g.image.height; lumSum += g.lum * w; lumW += w; }
    const gain = lumW ? Math.max(PHOTO_GAIN_MIN, Math.min(PHOTO_GAIN_MAX, PHOTO_TARGET / (lumSum / lumW))) : 1.5;
    for (const g of m.groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true));
      geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      const img = g.image, tex = new THREE.Texture(img);
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
      tex.wrapS = tex.wrapT = g.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.anisotropy = an; tex.needsUpdate = true;
      texMB += img.width * img.height * TEX_BYTES / 1048576; texPx += img.width * img.height;
      tex.userData.w = img.width; tex.userData.h = img.height;
      tex.onUpdate = () => { tex.onUpdate = null; if (img.close) img.close(); };   // the decoded bitmap is not needed once it is on the GPU
      texs.push(tex);
      const mat = photoMaterial(tex);
      // photos taken in deep shadow carry a per-vertex lift (32 = ×1) on top of the tile's exposure gain
      if (g.gain) { geo.setAttribute('twLift', new THREE.BufferAttribute(g.gain, 1, true)); mat.userData.lift.value = 1; }
      mat.color.setScalar(gain);
      add(geo, mat, g.box, g.bid);
    }
    if (m.plain) {
      initMeshers(this.G.renderer);   // the shared facade material (normally created with the first map cell)
      const g = m.plain, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true));
      geo.setAttribute('color', new THREE.BufferAttribute(g.col, 3, true));
      geo.setAttribute('fuv', new THREE.BufferAttribute(g.fuv, 3));
      add(geo, buildingMaterial(), g.box, g.bid);
    }
    return { group, meshes, bids, texs, texMB, texPx };
  }
  _discard(p) {
    if (p.built) this._freeMeshes(p.built.meshes);
    else for (const g of p.m.groups) if (g.image && g.image.close) g.image.close();
  }
  _freeMeshes(meshes) {
    const shared = buildingMaterial();
    for (const mesh of meshes) {
      if (mesh.parent) mesh.parent.remove(mesh);
      mesh.geometry.dispose();
      if (mesh.material !== shared) {
        const tex = mesh.material.map;
        if (tex) disposeTex(tex);
        mesh.material.dispose();
      }
    }
  }
  _clearMeshes(t) {
    this._freeMeshes(t.meshes);
    if (t.group && t.group.parent) t.group.parent.remove(t.group);
    const S = this.stats; S.tris -= t.tris; S.texMB -= t.texMB; S.drawCalls -= t.meshes.length;
    t.meshes = []; t.bids = []; t.texs = []; t.group = null; t.tris = 0; t.texMB = 0; t.texPx = 0;
  }
  _disposeTile(t) {
    if (t.job) this._cancel(t);
    if (t.group) this._clearMeshes(t);
    if (t.state === SHOWN) {
      const i = this._shown.indexOf(t); if (i >= 0) this._shown.splice(i, 1);
      this._markCells(t.hm);
      this._wallDirty.delete(t);
      if (this.G.world && this.G.world.setWalls) this.G.world.setWalls('plateau:' + t.key, null);
      this.stats.walls -= t.walls || 0; this.stats.disposed++;
      if (t.cv) for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 2) this.stats.canopies--;
    }
    t.state = 0; t.hm = null; t.bld = null; t.segs = null; t.cv = null; t.open = null;
    this.tiles.delete(t.key);
  }
  _dropAll() {
    for (const t of [...this.tiles.values()]) { if (t.state === LOADING) this._cancel(t); else this._disposeTile(t); }
    for (const p of this._queue) this._discard(p);
    this._queue.length = 0; this._want = []; this._fading.length = 0;
    this.status.loading = 0; this.status.tiles = 0;
  }
  dispose() {
    this._dropAll(); this.ready = false;
    if (this.worker) { this.worker.terminate(); this.worker = null; }
    if (this.group.parent) this.group.parent.remove(this.group);
  }

  // ---- queries --------------------------------------------------------------------------------------------------
  /** Roof height (m) of the real building model on screen at (x,z); −1 where no real model covers the point. */
  heightAt(x, z) {
    let best = 0;
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const h = S[i].hm;
      if (x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      const v = h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32767;
      if (v > best) best = v;
    }
    return best ? (best - 1) / 10 : -1;
  }
  /** True when a real model on screen stands on the ground at (x,z) (its footprint; eaves and roofs over streets do not count). */
  footAt(x, z) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const h = S[i].hm;
      if (x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      if (h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32768) return true;
    }
    return false;
  }
  /** True within a step of where a real model on screen has been opened below: its wall lines do not block there. */
  openNear(x, z) {
    if (!this._anyOpen) return false;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (this.openAt(x + a * OPEN_PAD, z + b * OPEN_PAD)) return true;
    return false;
  }
  /** True where a real model on screen has been opened below (a roof over a street or over tracks: see CANOPY_*). */
  openAt(x, z) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (!t.open || x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue;
      if (t.open[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)]) return true;
    }
    return false;
  }
  /**
   * True when (x,z) is well inside a real model (a good metre from its outline). The wall lines keep walkers out; this
   * catches whoever is inside anyway: an arrival point under a roof, a tile that appeared around the player, a camera probe.
   */
  solidAt(x, z) {
    return this._shown.length > 0 && this.footAt(x, z) && this.footAt(x + SOLID_IN, z) && this.footAt(x - SOLID_IN, z) && this.footAt(x, z + SOLID_IN) && this.footAt(x, z - SOLID_IN);
  }
  /** The nearest open ground to a point inside a real model (searched in rings up to 90 m), or null. */
  escape(x, z) {
    const out = this._esc || (this._esc = { x: 0, z: 0 });
    for (let r = 0.7; r < 90; r += 0.7) {
      const n = Math.max(8, Math.ceil(r * 6.3 / 0.9));
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.2832, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r;
        if (this.footAt(qx, qz) || this.footAt(qx + 0.5, qz) || this.footAt(qx - 0.5, qz) || this.footAt(qx, qz + 0.5) || this.footAt(qx, qz - 0.5)) continue;
        out.x = x + Math.cos(a) * (r + 0.6); out.z = z + Math.sin(a) * (r + 0.6);
        return out;
      }
    }
    return null;
  }
  /**
   * The ground-level wall of a real model nearest to (x,z) that faces roughly (nx,nz), within maxD: { x, z (point on the
   * wall), nx, nz (outward), ex, ez (along the wall), t0, t1 (room to either end), top (model height just behind it) }.
   */
  wallNear(x, z, nx, nz, maxD) {
    let best = maxD * maxD, out = null;
    const S = this._shown;
    for (let i = 0; i < S.length; i++) {
      const t = S[i], h = t.hm;
      if (x < h.x0 - maxD || x > h.x1 + maxD || z < h.z0 - maxD || z > h.z1 + maxD) continue;
      const B = t.bld, sg = t.segs, cv = t.cv, lx = x - t.ox, lz = z - t.oz;
      for (let o = 0; o < B.length; o += 10) {
        if (!B[o + 9] || (cv && cv[o / 10] === 2) || x < B[o] - maxD || x > B[o + 2] + maxD || z < B[o + 1] - maxD || z > B[o + 3] + maxD) continue;
        for (let k = B[o + 8] * 4, e = k + B[o + 9] * 4; k < e; k += 4) {
          const ax = sg[k], az = sg[k + 1], dx = sg[k + 2] - ax, dz = sg[k + 3] - az, l2 = dx * dx + dz * dz;
          if (l2 < 0.04) continue;
          const l = Math.sqrt(l2), ex = dx / l, ez = dz / l;
          if (Math.abs(-ez * nx + ex * nz) < 0.8) continue;   // not parallel to the wall asked for
          let s = ((lx - ax) * dx + (lz - az) * dz) / l2; s = s < 0 ? 0 : s > 1 ? 1 : s;
          const qx = ax + dx * s, qz = az + dz * s, d = (qx - lx) * (qx - lx) + (qz - lz) * (qz - lz);
          if (d >= best) continue;
          best = d;
          out = out || {};
          out.x = qx + t.ox; out.z = qz + t.oz; out.ex = ex; out.ez = ez; out.t0 = s * l; out.t1 = (1 - s) * l; out.top = B[o + 4];
        }
      }
    }
    if (!out) return null;
    // outward = the side the caller's normal points to, unless the model says that side is under its roof
    let ox = -out.ez, oz = out.ex;
    if (ox * nx + oz * nz < 0) { ox = -ox; oz = -oz; }
    out.nx = ox; out.nz = oz;
    const hin = this.heightAt(out.x - ox * 0.7, out.z - oz * 0.7);
    if (hin >= 0) out.top = Math.min(out.top, hin);
    return out;
  }
  /** True when a real-building tile on screen spans (x,z) (whether or not a building stands exactly there). */
  hasTileAt(x, z) {
    const S = this._shown;
    for (let i = 0; i < S.length; i++) { const h = S[i].hm; if (x >= h.x0 && x < h.x1 && z >= h.z0 && z < h.z1) return true; }
    return false;
  }
  /** Resolves once the real buildings right around (x,z) are on screen, or after `ms` at the latest. Never rejects. */
  whenSettled(x, z, ms) {
    if (!this.enabled || !this.ready || !this.worker) return Promise.resolve();
    const t0 = performance.now(), limit = ms || this.q.settleMs;
    return new Promise((resolve) => {
      const iv = setInterval(() => {
        if (!this.enabled || !this.worker || performance.now() - t0 > limit || this._settledAt(x, z)) { clearInterval(iv); resolve(); }
      }, 120);
    });
  }
  _settledAt(x, z) {
    const t = now();
    for (const s of this.sets) {
      if (rectDist(x, z, s) > SETTLE_R) continue;
      if (s.state === 3) continue;
      if (s.state !== 2) return false;
      for (const lf of s.leaves) {
        if (rectDist(x, z, lf) > SETTLE_R || t < lf.retryAt) continue;
        const tile = this.tiles.get(lf.key);
        if (!tile || tile.state !== SHOWN) return false;
      }
    }
    return this._cellDirty.size === 0;
  }

  // ---- coexistence with the map layer ---------------------------------------------------------------------------
  _markCells(r) {
    const world = this.G.world;
    if (!world || !r) return;
    for (const c of world.cells.values()) if (overlap(r, c, 2)) this._cellDirty.add(c.key);
  }
  _housekeeping(t0) {
    const world = this.G.world;
    if (!world) return;
    // collision walls of the real models (first: a generated building hidden below must not leave a gap in the collision)
    for (let k = 0; k < 2 && this._wallDirty.size && performance.now() - t0 < 3; k++) {
      const t = this._wallDirty.values().next().value;
      this._wallDirty.delete(t);
      if (t.state === SHOWN) this._refreshWalls(t);
    }
    // generated buildings under a real model are hidden (and shown again when the model goes away)
    while (this._cellDirty.size && !this._wallDirty.size && performance.now() - t0 < 3) {
      const key = this._cellDirty.values().next().value;
      this._cellDirty.delete(key);
      const cell = world.cells.get(key);
      if (cell && cell.meshes) this._refreshCell(cell);
    }
    // wall-mounted props (shop signs, service wires) near the player are re-placed once the buildings they hang on have settled
    const tn = now();
    if (tn - this._propT > 0.7 && !this._cellDirty.size && !this._queue.length) {
      this._propT = tn;
      const props = this.G.props;
      if (props && props.regenerate) for (const c of world.cells.values()) {
        if ((c.plateauRev | 0) === (c._propRev | 0) || c._propRev === undefined || rectDist(this._px, this._pz, c) > 130) continue;
        let busy = false;
        for (const lf of this._want) { const tl = this.tiles.get(lf.key); if ((!tl || tl.state !== SHOWN) && overlap(lf, c, 2)) { busy = true; break; } }
        if (!busy) { c._propRev = c.plateauRev | 0; props.regenerate(c); break; }
      }
    }
  }
  _refreshCell(cell) {
    const bs = cell.buildings, on = this.enabled && this._shown.length > 0;
    let any = false;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i], c = on ? this._covers(b) : 0, hide = c > 0;
      b.pass = c >= 2;   // the real model brings its own collision here (2), or is a roof opened below with nothing drawn under it (3); under any other roof the map's footprint keeps blocking
      if (hide !== !!b.hidden) { b.hidden = hide; any = true; this.stats.hidden += hide ? 1 : -1; }
    }
    if (any || cell._bIdx) applyHiddenBuildings(cell);
    cell.plateauRev = (cell.plateauRev || 0) + (any ? 1 : 0);
  }
  // Does a real model stand where this generated building is? 0 = no, 1 = yes (COVER of the footprint lies under real
  // roofs), 2 = yes, and the model stands on the ground there (not just a roof over it), 3 = yes, under a roof that has
  // been opened below (platform shed, arcade: see CANOPY_*), where a hidden footprint must not block unseen.
  _covers(b) {
    const S = this._shown;
    let near = false;
    for (let i = 0; i < S.length && !near; i++) { const h = S[i].hm; near = b.cx + b.rad >= h.x0 && b.cx - b.rad <= h.x1 && b.cz + b.rad >= h.z0 && b.cz - b.rad <= h.z1; }
    if (!near) return 0;
    // sample a grid of points that really lie inside the outline (L- and U-shaped footprints have their centre outside)
    const r = b.ring, n = r.length >> 1, holes = b.holes;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { const x = r[i * 2], z = r[i * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const step = Math.max(0.8, Math.sqrt((x1 - x0) * (z1 - z0) / 90));
    let hit = 0, tot = 0, foot = 0, open = 0;
    for (let z = z0 + step * 0.5; z < z1; z += step) for (let x = x0 + step * 0.5; x < x1; x += step) {
      if (!inRing(r, x, z)) continue;
      let hole = false;
      if (holes) for (let k = 0; k < holes.length && !hole; k++) hole = inRing(holes[k], x, z);
      if (hole) continue;
      tot++;
      if (this.heightAt(x, z) >= 0) { hit++; if (this.footAt(x, z)) foot++; else if (this.openAt(x, z)) open++; }
    }
    if (tot < 4) { // a sliver: its edge midpoints, pulled inwards
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, mx = (r[i * 2] + r[j * 2]) / 2, mz = (r[i * 2 + 1] + r[j * 2 + 1]) / 2;
        tot++;
        const qx = mx + (b.cx - mx) * 0.3, qz = mz + (b.cz - mz) * 0.3;
        if (this.heightAt(qx, qz) >= 0) { hit++; if (this.footAt(qx, qz)) foot++; else if (this.openAt(qx, qz)) open++; }
      }
    }
    if (hit >= tot * COVER) return foot * 2 >= hit ? 2 : open * 2 >= hit ? 3 : 1;
    // an open structure (lattice tower, big frame): its model has hardly any roof, so the map's own version of it, or
    // of its parts, is found by lying within the outline of a tall real model instead
    const k = b.rad * 0.6;
    for (let i = 0; i < S.length; i++) {
      const T = S[i].tall, B = S[i].bld;
      if (T) for (let j = 0; j < T.length; j++) { const o = T[j]; if (b.cx - k >= B[o] && b.cx + k <= B[o + 2] && b.cz - k >= B[o + 1] && b.cz + k <= B[o + 3]) return 1; }
    }
    return 0;
  }

  // Collision for one tile: the ground-level wall lines of every real building in it (never a simplified stand-in).
  // Models over streets and tracks are opened below first (see CANOPY_*).
  _refreshWalls(t) {
    const world = this.G.world, B = t.bld, n = B.length / 10, items = [];
    if (!world.setWalls) return;
    // per building: 0 = not decided (the map around it is still loading), 1 = building, 2 = roof over a street or over
    // tracks (open below everywhere), 3 = open below where it crosses a carriageway or tracks
    if (!t.cv) t.cv = new Uint8Array(n);
    const cv = t.cv;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, ways = null, changed = false;
    for (let i = 0; i < n; i++) {
      const o = i * 10, cnt = B[o + 9];
      if (B[o + 4] < WALL_MIN_H) continue;
      if (cv[i] === 0 && B[o + 4] < CANOPY_MAX_H) {
        if (!ways) ways = this._ways(t);
        const was = t.open ? 1 : 0, c = this._survey(t, i, ways);
        if (c >= 2) { cv[i] = c; this._raise(t, i); this.stats.canopies++; changed = true; }
        else if (c === 1) cv[i] = 1;
        else if (!was && t.open) changed = true;
      }
      if (cv[i] === 2 || !cnt) continue;
      items.push(B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 8], cnt);
      if (B[o] < x0) x0 = B[o]; if (B[o + 1] < z0) z0 = B[o + 1]; if (B[o + 2] > x1) x1 = B[o + 2]; if (B[o + 3] > z1) z1 = B[o + 3];
    }
    if (changed) this._markCells(t.hm);
    this.stats.walls += items.length / 6 - (t.walls || 0); t.walls = items.length / 6;
    world.setWalls('plateau:' + t.key, items.length ? { x0, z0, x1, z1, ox: t.ox, oz: t.oz, items: new Float64Array(items), segs: t.segs } : null);
  }
  // streets, footways and open railway lines of the map around a tile:
  // [ax, az, bx, bz, half width incl. sidewalks, kind (0 street, 1 tracks, 2 footway), half width of the carriageway / track]×n
  _ways(t) {
    const out = [], h = t.hm, pad = 14;
    for (const c of this.G.world.cells.values()) {
      if (!overlap(h, c, pad)) continue;
      for (const rd of c.roads) {
        if (rd.tunnel || rd.cls === 'motorway') continue;
        const path = rd.cls === 'path', rail = rd.cls === 'rail' || rd.cls === 'transit' ? 1 : path ? 2 : 0, p = rd.pts;   // 2 = footway
        if (rd.sub === 'platform' || rd.sub === 'steps') continue;
        const hw = rd.width / 2 + (rail === 1 ? 1 : (rd.sidewalk || 0) + 0.3), tight = rail ? rd.width / 2 + 1 : Math.max(1.2, rd.width / 2 - 0.3);
        for (let k = 0; k + 3 < p.length; k += 2) {
          const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
          if (Math.max(ax, bx) < h.x0 - pad || Math.min(ax, bx) > h.x1 + pad || Math.max(az, bz) < h.z0 - pad || Math.min(az, bz) > h.z1 + pad) continue;
          out.push(ax, az, bx, bz, hw, rail, tight);
        }
      }
    }
    return out;
  }
  // Decide what building i of a tile is (see _refreshWalls) and mark the cells of the height map where it is open below.
  _survey(t, i, ways) {
    const world = this.G.world, B = t.bld, o = i * 10, bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3], top = B[o + 4];
    const mapped = !!(world.cellAt(bx0, bz0) && world.cellAt(bx1, bz0) && world.cellAt(bx0, bz1) && world.cellAt(bx1, bz1));
    const near = [];   // the ways that pass this model at all
    for (let k = 0; k < ways.length; k += 7) {
      const hw = ways[k + 4];
      if (Math.max(ways[k], ways[k + 2]) < bx0 - hw || Math.min(ways[k], ways[k + 2]) > bx1 + hw || Math.max(ways[k + 1], ways[k + 3]) < bz0 - hw || Math.min(ways[k + 1], ways[k + 3]) > bz1 + hw) continue;
      near.push(k);
    }
    if (!near.length) return mapped ? 1 : 0;
    // which way runs over (x,z)? bit 0: a street incl. sidewalks, bit 1: tracks, bit 2: a carriageway proper, bit 3: a footway
    const over = (x, z) => {
      let f = 0;
      for (let q = 0; q < near.length && f !== 15; q++) {
        const k = near[q], ax = ways[k], az = ways[k + 1], ex = ways[k + 2] - ax, ez = ways[k + 3] - az, l2 = ex * ex + ez * ez, hw = ways[k + 4], tg = ways[k + 6];
        let u = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - ax - ex * u, dz = z - az - ez * u, d2 = dx * dx + dz * dz;
        if (d2 >= hw * hw) continue;
        if (ways[k + 5] === 1) f |= 2; else if (ways[k + 5] === 2) f |= 8; else { f |= 1; if (d2 < tg * tg) f |= 4; }
      }
      return f;
    };
    // sample the model's own cells of the height map
    const h = t.hm, d = h.data, c0 = Math.max(0, Math.floor((bx0 - h.x0) / h.res)), c1 = Math.min(h.nx - 1, Math.floor((bx1 - h.x0) / h.res));
    const r0 = Math.max(0, Math.floor((bz0 - h.z0) / h.res)), r1 = Math.min(h.nz - 1, Math.floor((bz1 - h.z0) / h.res));
    const st = Math.max(1, Math.ceil(Math.sqrt((c1 - c0 + 1) * (r1 - r0 + 1) / 220))), lim = Math.round((top + 0.3) * 10) + 1;
    let ns = 0, nRoad = 0, nRail = 0, nMap = 0, nPart = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
    for (let r = r0; r <= r1; r += st) for (let c = c0; c <= c1; c += st) {
      const v = d[r * h.nx + c] & 32767;
      if (!v || v > lim) continue;
      const x = h.x0 + (c + 0.5) * h.res, z = h.z0 + (r + 0.5) * h.res, f = over(x, z), map = world.inFootprint(x, z, 0);
      ns++; sx += x; sz += z; sxx += x * x; szz += z * z; sxz += x * z;
      if (f & 2) nRail++; if (f & 9) nRoad++; if (map) nMap++;
      if ((f & 2) || ((f & 4) && !map)) nPart++;
    }
    if (ns < 6) return mapped ? 1 : 0;
    let whole = false;
    if (mapped) {
      if (nRail >= ns * 0.25 && (top < CANOPY_SHED_H || nMap <= ns * 0.3)) whole = true;     // platform shed, roof or deck over the tracks
      else if (top < CANOPY_ROAD_H && ns >= 10 && nRoad >= ns * 0.55 && nMap <= ns * 0.3) {     // long and narrow along a street: an arcade
        const mx = sx / ns, mz = sz / ns, a = sxx / ns - mx * mx, c = szz / ns - mz * mz, b = sxz / ns - mx * mz;   // principal axes of the samples
        const m = (a + c) / 2, e = Math.sqrt(Math.max(0, (a - c) * (a - c) / 4 + b * b)), len = Math.sqrt(12 * Math.max(0, m + e)), wid = Math.sqrt(12 * Math.max(0.01, m - e));
        whole = len >= 10 && len >= wid * 2.5;
      }
    }
    if (!whole && nPart * st * st * h.res * h.res < CANOPY_PART_M2) return mapped ? 1 : 0;
    const open = t.open || (t.open = new Uint8Array(h.nx * h.nz));
    this._anyOpen = true;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const q = r * h.nx + c, v = d[q] & 32767;
      if (!v || v > lim || open[q]) continue;
      if (!whole) {
        const x = h.x0 + (c + 0.5) * h.res, z = h.z0 + (r + 0.5) * h.res, f = over(x, z);
        if (!(f & 2) && !((f & 1) && world.cellAt(x, z) && !world.inFootprint(x, z, 0.3))) continue;   // (the street with its sidewalks)
      }
      open[q] = 1; d[q] &= 32767;
    }
    return whole ? 2 : mapped ? 3 : 0;
  }
  // open building i of a tile below: its vertices under the clearance height are lifted up to it (everywhere, or where t.open says)
  _raise(t, i) {
    const B = t.bld, o = i * 10, top = B[o + 4], whole = t.cv[i] === 2;
    const y0 = Math.max(2.4, whole && top < CANOPY_SHED_H ? top - CANOPY_SLAB : Math.min(top - CANOPY_SLAB, CANOPY_CLEAR));
    const h = t.hm, open = t.open, nx = h.nx, nz = h.nz;
    for (let k = 0; k < t.meshes.length; k++) {
      const bid = t.bids[k], pos = t.meshes[k].geometry.attributes.position, P = pos.array;
      if (!bid) continue;
      let any = false;
      for (let v = 0; v < bid.length; v++) {
        if (bid[v] !== i || P[v * 3 + 1] >= y0) continue;
        if (!whole) { // is the vertex on (or right beside) an open cell?
          const c = Math.floor((P[v * 3] + t.ox - h.x0) / h.res), r = Math.floor((P[v * 3 + 2] + t.oz - h.z0) / h.res);
          let on = false;
          for (let b = -1; b <= 1 && !on; b++) for (let a = -1; a <= 1; a++) { const cc = c + a, rr = r + b; if (cc >= 0 && rr >= 0 && cc < nx && rr < nz && open[rr * nx + cc]) { on = true; break; } }
          if (!on) continue;
        }
        P[v * 3 + 1] = y0; any = true;
      }
      if (any) pos.needsUpdate = true;
    }
  }
}
function disposeTex(tex) {
  tex.onUpdate = null;
  if (tex.userData.rt) { tex.userData.rt.dispose(); return; }
  if (tex.image && tex.image.close) tex.image.close();
  tex.dispose();
}
function inRing(r, x, z) {
  let inside = false;
  for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}
function overlap(r, c, pad) { return !!r && r.x1 + pad >= c.x0 && r.x0 - pad <= c.x1 && r.z1 + pad >= c.z0 && r.z0 - pad <= c.z1; }
