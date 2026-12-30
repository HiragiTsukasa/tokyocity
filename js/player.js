// Player: procedural low-poly character, articulated idle / walk / run animation and the
// camera-relative movement controller with building collision.
// heading: compass radians, 0 = north (-z), +π/2 = east (+x). Forward = (sin h, -cos h).
import * as THREE from '../lib/three.module.min.js';

// ---- skeleton proportions (metres) — total height ≈ 1.72
const L_THIGH = 0.42, L_SHIN = 0.42, ANKLE = 0.075, LEG = L_THIGH + L_SHIN;
const HIP_Y = ANKLE + LEG;          // 0.915
const HIP_X = 0.085;
const SPINE_Y = 0.07;               // above the hip pivot
const SHOULDER_Y = 0.42, SHOULDER_X = 0.19;
const L_UPPER = 0.26, L_FORE = 0.235;
const NECK_Y = 0.485;
const TAU = Math.PI * 2;

// ---- palette
const C = {
  skin: 0xf2c7a2, hair: 0x2b1e1a, jacket: 0x2f5fa8, jacketDark: 0x244a86, shirt: 0xf4f1ea,
  pants: 0x4a4f5c, shoe: 0xf5f5f2, sole: 0xd8dade, shoeAccent: 0xe2553d,
  pack: 0xf2b233, packDark: 0xd18f1c, strap: 0x3a3f4a, eye: 0x1c1512,
};

function xf(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

// Merge [geometry, colourHex, matrix] parts into one vertex-coloured geometry.
function bake(parts) {
  let n = 0;
  const list = [];
  for (const [geo, color, m] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    if (m) g.applyMatrix4(m);
    list.push([g, new THREE.Color(color)]);
    n += g.attributes.position.count;
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [g, c] of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    const cnt = g.attributes.position.count;
    for (let i = 0; i < cnt; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
    o += cnt;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const cap = (r, len, rs = 10) => new THREE.CapsuleGeometry(r, len, 4, rs);
const cyl = (rt, rb, h, rs = 10) => new THREE.CylinderGeometry(rt, rb, h, rs);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function wrapPi(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }

const PEN = 50;       // m²: less ground than this to walk on is no place to be, he is shut in there
const STEPS = 6;

export class Player {
  constructor(G) {
    this.G = G;
    this.pos = { x: 0, z: 0 };
    this.heading = Math.PI;       // facing south by default
    this.speed = 0;               // actual ground speed, m/s
    this.groundY = 0;
    this.running = false;
    this.radius = (G.config && G.config.PLAYER_RADIUS) || 0.35;

    this._vx = 0; this._vz = 0;
    this._animSpeed = 0;
    this._phase = 0;
    this._t = Math.random() * 10;
    this._turnRate = 0; this._roll = 0;
    this._lookYaw = 0; this._lookTarget = 0; this._lookTimer = 3 + Math.random() * 3; this._lookHold = 0;
    this._headPitch = 0;

    this.object3D = new THREE.Group();
    this.object3D.name = 'player';
    this._build();
    if (G.scene) G.scene.add(this.object3D);
    this._sync();
    this._animate(0);
  }

  // ------------------------------------------------------------------ model
  // One skinned mesh (a single draw call, plus one in the shadow pass): every body part is bound
  // rigidly to its joint bone, so the articulated animation below simply rotates the bones.
  _build() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this._mat = mat;
    this._opacity = 1;
    const bones = [], pieces = [];
    const mk = (parts, parent, x = 0, y = 0, z = 0) => {
      const g = new THREE.Bone();
      g.position.set(x, y, z);
      if (parts) pieces.push([bones.length, bake(parts)]);
      bones.push(g);
      parent.add(g);
      return g;
    };
    const body = this._body = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat);
    body.castShadow = true; body.receiveShadow = false;
    body.frustumCulled = false;       // always in front of the camera; skips per-frame skinned bounds
    this.object3D.add(body);

    const rig = this._rig = mk(null, body);
    const pelvis = this._pelvis = mk([
      [sph(1, 14, 10), C.pants, xf(0, -0.005, 0, 0, 0, 0, 0.168, 0.115, 0.118)],
    ], rig, 0, HIP_Y, 0);

    // legs
    const leg = (side) => {
      const thigh = mk([
        [cyl(0.08, 0.06, L_THIGH), C.pants, xf(0, -L_THIGH / 2, 0)],
        [sph(0.08), C.pants, xf(0, 0, 0)],
        [sph(0.061), C.pants, xf(0, -L_THIGH, 0.004)],
      ], pelvis, side * HIP_X, 0, 0);
      const shin = mk([
        [cyl(0.06, 0.047, L_SHIN - 0.03), C.pants, xf(0, -(L_SHIN - 0.03) / 2, 0)],
        [cyl(0.05, 0.052, 0.03, 10), C.pants, xf(0, -L_SHIN + 0.025, 0)],
      ], thigh, 0, -L_THIGH, 0);
      const foot = mk([
        [cap(0.052, 0.135, 10), C.shoe, xf(0, -0.022, 0.05, Math.PI / 2, 0, 0, 0.92, 1, 0.8)],
        [box(0.094, 0.024, 0.262), C.sole, xf(0, -0.062, 0.05)],
        [box(0.098, 0.022, 0.07), C.shoeAccent, xf(0, -0.03, -0.045)],
        [cyl(0.043, 0.046, 0.05, 10), C.shirt, xf(0, 0.018, 0)],
      ], shin, 0, -L_SHIN, 0);
      return { thigh, shin, foot };
    };
    this._legL = leg(1); this._legR = leg(-1);

    // torso (jacket, collar, backpack with straps)
    const spine = this._spine = mk([
      [cap(0.115, 0.25, 12), C.jacket, xf(0, 0.215, 0, 0, 0, 0, 1.42, 1, 0.93)],
      [cyl(0.118, 0.129, 0.17, 12), C.jacket, xf(0, -0.005, 0, 0, 0, 0, 1.36, 1, 0.95)],
      [cyl(0.13, 0.13, 0.022, 12), C.jacketDark, xf(0, -0.085, 0, 0, 0, 0, 1.36, 1, 0.95)],
      [box(0.016, 0.36, 0.012), C.jacketDark, xf(0, 0.2, 0.103)],
      [sph(0.058), C.jacket, xf(SHOULDER_X - 0.02, SHOULDER_Y + 0.002, 0)],
      [sph(0.058), C.jacket, xf(-SHOULDER_X + 0.02, SHOULDER_Y + 0.002, 0)],
      [new THREE.TorusGeometry(0.066, 0.024, 6, 14), C.jacketDark, xf(0, 0.452, 0.004, Math.PI / 2, 0, 0, 1, 1.05, 1)],
      [cyl(0.05, 0.058, 0.05, 10), C.shirt, xf(0, 0.455, 0.004)],
      // backpack
      [cap(0.086, 0.15, 10), C.pack, xf(0, 0.25, -0.158, 0, 0, 0, 1.42, 1, 0.8)],
      [cap(0.06, 0.05, 8), C.packDark, xf(0, 0.185, -0.218, 0, 0, 0, 1.4, 1, 0.55)],
      [box(0.2, 0.014, 0.02), C.packDark, xf(0, 0.33, -0.222)],
      [box(0.036, 0.3, 0.02), C.strap, xf(0.098, 0.29, 0.088, -0.05, 0, 0)],
      [box(0.036, 0.3, 0.02), C.strap, xf(-0.098, 0.29, 0.088, -0.05, 0, 0)],
      [box(0.036, 0.02, 0.2), C.strap, xf(0.098, 0.447, -0.01)],
      [box(0.036, 0.02, 0.2), C.strap, xf(-0.098, 0.447, -0.01)],
    ], pelvis, 0, SPINE_Y, 0);

    // arms
    const arm = (side) => {
      const upper = mk([
        [cap(0.049, L_UPPER - 0.07, 8), C.jacket, xf(0, -L_UPPER / 2 + 0.005, 0)],
      ], spine, side * SHOULDER_X, SHOULDER_Y, 0);
      const fore = mk([
        [cap(0.043, L_FORE - 0.085, 8), C.jacket, xf(0, -L_FORE / 2 + 0.02, 0)],
        [cyl(0.045, 0.045, 0.028, 8), C.jacketDark, xf(0, -L_FORE + 0.045, 0)],
        [sph(0.044, 10, 8), C.skin, xf(0, -L_FORE - 0.012, 0.004, 0, 0, 0, 0.78, 1.12, 1)],
      ], upper, 0, -L_UPPER, 0);
      return { upper, fore };
    };
    this._armL = arm(1); this._armR = arm(-1);

    // head
    const HY = 0.128, HR = 0.108;
    this._head = mk([
      [cyl(0.04, 0.045, 0.09, 10), C.skin, xf(0, 0.02, 0)],
      [sph(HR, 16, 12), C.skin, xf(0, HY, 0, 0, 0, 0, 0.94, 1.1, 1)],
      [new THREE.SphereGeometry(HR + 0.011, 16, 10, 0, TAU, 0, Math.PI * 0.56), C.hair, xf(0, HY + 0.004, -0.006, -0.42, 0, 0, 0.97, 1.1, 1.04)],
      [new THREE.SphereGeometry(HR + 0.008, 14, 6, 0, TAU, 0, Math.PI * 0.3), C.hair, xf(0, HY + 0.012, 0.008, 0.28, 0, 0, 0.96, 1.08, 1)],
      [sph(0.021, 8, 6), C.skin, xf(0.1, HY - 0.008, -0.004, 0, 0, 0, 0.6, 1.2, 1)],
      [sph(0.021, 8, 6), C.skin, xf(-0.1, HY - 0.008, -0.004, 0, 0, 0, 0.6, 1.2, 1)],
      [sph(0.0125, 8, 6), C.eye, xf(0.039, HY + 0.004, 0.097, 0, 0, 0, 1, 1.25, 0.6)],
      [sph(0.0125, 8, 6), C.eye, xf(-0.039, HY + 0.004, 0.097, 0, 0, 0, 1, 1.25, 0.6)],
      [sph(0.012, 8, 6), C.skin, xf(0, HY - 0.024, 0.107, 0, 0, 0, 0.9, 1, 0.8)],
    ], spine, 0, NECK_Y, 0);

    // bind: move every piece from its joint's local space into the rest pose and tag it with its bone
    this.object3D.updateMatrixWorld(true);
    let n = 0;
    for (const [, g] of pieces) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    let o = 0;
    for (const [bi, g] of pieces) {
      g.applyMatrix4(bones[bi].matrixWorld);
      const cnt = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      col.set(g.attributes.color.array, o * 3);
      for (let i = 0; i < cnt; i++) { si[(o + i) * 4] = bi; sw[(o + i) * 4] = 1; }
      o += cnt;
      g.dispose();
    }
    const geo = body.geometry;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.computeBoundingSphere();
    body.bind(new THREE.Skeleton(bones));

    // soft contact shadow, used when the shadow map is disabled
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.26)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.075; blob.renderOrder = 2;
    this._blob = blob;
    this.object3D.add(blob);
  }

  /** 0..1 — used by the follow camera to fade the avatar out when it closes in (0 hides it). */
  setOpacity(v) {
    v = v >= 0.995 ? 1 : v <= 0.005 ? 0 : v;
    if (v === this._opacity) return;
    this._opacity = v;
    const m = this._mat, fading = v < 1;
    if (m.transparent !== fading) { m.transparent = fading; m.needsUpdate = true; }
    m.opacity = v;
    this._blob.material.opacity = v;
    this._body.castShadow = v > 0.5;
    this.object3D.visible = v > 0;
  }

  // ------------------------------------------------------------------ control
  /**
   * Instantly move the player. If heading is given the camera is placed behind the new facing. y: height of the feet, which
   * decides between a bridge and the way below it; without it he stands on the bridge.
   */
  teleport(x, z, heading, y) {
    this.pos.x = x; this.pos.z = z; this._on = this._look = this._open = null;
    this._vx = this._vz = 0; this.speed = 0; this._animSpeed = 0; this._turnRate = 0; this._roll = 0;
    const cam = this.G.followCam;
    if (typeof heading === 'number' && isFinite(heading)) {
      this.heading = wrapPi(heading);
      if (cam) cam.yaw = this.heading;
    }
    this._ground(true, 0, y);
    this._sync();
    this._animate(0);
    if (cam && cam.snap) cam.snap();
  }

  _worldReady(x, z) {
    const w = this.G.world;
    if (!w || typeof w.collide !== 'function') return false;
    if (typeof w.isReadyAt === 'function') { try { if (!w.isReadyAt(x, z)) return false; } catch (e) { return false; } }
    return true;
  }

  // The walking surface under the feet: the floor itself — the ground, or the deck of a bridge — is followed exactly (a slope
  // is climbed without lag or steps); what stands on it — a kerb, a platform edge — and a step in it, as at the end of a low
  // deck, is taken smoothly. The height one comes from decides between a bridge and the way below it; after a jump it is the
  // bridge.
  _ground(snap, dt, y) {
    const w = this.G.world, from = snap ? y : this.terrainY;
    let ty = 0, kerb = 0;
    if (w && typeof w.floorY === 'function') {
      try { ty = +w.floorY(this.pos.x, this.pos.z, from) || 0; kerb = +w.kerbAt(this.pos.x, this.pos.z, ty) || 0; } catch (e) { ty = 0; kerb = 0; }
      // (?dense=1: the floor of a shop he has walked into, js/denseroom.js)
      const f = this.G.dense && this.G.dense.rooms ? this.G.dense.rooms.floor(this.pos.x, this.pos.z, from) : undefined; if (f !== undefined) { ty = f; kerb = 0; }
    } else if (w && typeof w.groundY === 'function') { try { kerb = +w.groundY(this.pos.x, this.pos.z) || 0; } catch (e) { kerb = 0; } }
    const p = this.pos, e = Math.exp(-14 * (dt || 0));
    if (snap || this._kerb === undefined) { this._kerb = kerb; this._step = 0; }
    else {
      const d = ty - from;
      if (dt > 0 && Math.abs(d) > 0.1 + 0.8 * Math.hypot(p.x - this._gx, p.z - this._gz)) this._step -= d;   // (steeper than any way)
      this._kerb += (kerb - this._kerb) * (1 - e); this._step *= e;
    }
    this._gx = p.x; this._gz = p.z;
    this.terrainY = ty;
    this.groundY = ty + this._kerb + this._step;
  }

  /**
   * The ground changes under the feet without a step: a cell is rebuilt on better elevation data. hold() before that notes what
   * carries him, the ground or a bridge; reseat() after it puts him on the same again, whatever height it has now.
   */
  hold() { const w = this.G.world; if (!this._on && w && w.standing) this._on = w.standing(this.pos.x, this.pos.z, this.terrainY); }
  reseat() {
    const w = this.G.world, on = this._on;
    this._on = null;
    if (on) this.terrainY = +w.floorOf(this.pos.x, this.pos.z, on) || 0;
    this._ground(false, 0); this._sync();
  }

  _sync() {
    const o = this.object3D;
    o.position.set(this.pos.x, this.groundY, this.pos.z);
    o.rotation.y = Math.PI - this.heading;
  }

  // One short step of the walk from (x, z), feet at height y: where it ends, null when it leads nowhere.
  _hop(x, z, sx, sz, y) {
    const w = this.G.world, r = this.radius, nx = x + sx, nz = z + sz;
    if (!this._worldReady(nx, nz)) return null;
    if (this.G.dense && this.G.dense.rooms) { const q = this.G.dense.rooms.hop(x, z, sx, sz, r, y); if (q !== undefined) return q; }      // (?dense=1: in a shop)
    let res = null;
    try {
      res = w.collide(nx, nz, r, y);
      // no room that way (under a bridge that comes too low): slide along it
      if (res && res.stop) {
        const q = res;
        res = w.collide(nx, z, r, y); if (res && res.stop) res = w.collide(x, nz, r, y);
        if (res && res.stop) res = w.isAstray && w.isAstray(x, z, y) ? q : null;       // (where he should not be he can always leave)
      }
      // a high face in the ground without a railing: along it, not over it
      if (res && w.sheer && w.sheer(x, z, sx, sz, y)) {
        res = !w.sheer(x, z, sx, 0, y) ? w.collide(nx, z, r, y) : null;
        if ((!res || res.stop || !sx) && sz && !w.sheer(x, z, 0, sz, y)) res = w.collide(x, nz, r, y);
        if (res && (res.stop || (res.x === x && res.z === z))) res = null;
      }
    } catch (e) { res = null; }
    if (!res || !isFinite(res.x) || !isFinite(res.z)) return null;
    // never let a push-out throw the player further than the step itself plus a small margin
    const jx = res.x - x, jz = res.z - z, jl = Math.hypot(jx, jz), lim = Math.hypot(sx, sz) * 1.5 + 0.02;
    if (jl > lim && jl < 3) {
      const to = res; res = { x: x + jx / jl * lim, z: z + jz / jl * lim };
      // (pushed over a gap on to the deck beside, the shorter step would end in the gap)
      if (w.floorY && Math.abs(w.floorY(res.x, res.z, y) - y) > 0.8 && Math.abs(w.floorY(to.x, to.z, y) - y) < 0.7) return null;
    }
    // between walls that push him to and fro (a gap that gets narrower) he would get a little deeper with every step, until he
    // is through one of them: where he touches the wall of a real building no step brings him closer to one than he was
    if (w.wallDist && (res.x !== nx || res.z !== nz) && !(w._aloft && w._aloft(res.x, res.z, y))) {
      const d = w.wallDist(res.x, res.z, r);
      if (d < r && d < w.wallDist(x, z, r) - 1e-4) return null;
    }
    if (w.leaps && w.leaps(x, z, res.x, res.z, y)) return null;
    return res;
  }
  // Does any walk from (x, z), feet at height y, get `far` metres away? (tried in 16 directions, the one of angle a first; the
  // steps are as short as those of a real walk, or they would leap over the edge that holds him)
  _canLeave(x, z, y, far, a) {
    const w = this.G.world;
    for (let d = 0; d < 16; d++) {
      const t = a + (d & 1 ? -(d + 1) : d) * Math.PI / 16, sx = Math.sin(t) * 0.03, sz = -Math.cos(t) * 0.03;
      let px = x, pz = z, fy = y;
      for (let i = Math.ceil(far / 0.03) + 9; i > 0; i--) {
        const q = this._hop(px, pz, sx, sz, fy);
        if (!q) break;
        px = q.x; pz = q.z; fy = +w.floorY(px, pz, fy) || 0;
        if ((px - x) * (px - x) + (pz - z) * (pz - z) > far * far) return true;
      }
    }
    return false;
  }
  // Shut in: is less than `area` m² all the ground that can be reached on foot from (x, z), feet at height y? Then the places
  // reached, [x, z, …], else null. (steps to the points of a grid, in short pieces as in a real walk)
  _penned(x, z, y, area) { const g = this._pennedSteps(x, z, y, area); let r; while (!(r = g.next()).done); return r.value; }
  // (the same bit by bit: on open ground it takes as long as several frames)
  * _pennedSteps(x, z, y, area = PEN) {
    const w = this.G.world, S = 0.4, N = STEPS, at = [x, z, y, 0, 0], seen = new Set(), key = (i, j, h) => i + ',' + j + ',' + Math.round(h / 1.5);
    if (!w || typeof w.floorY !== 'function' || !this._worldReady(x, z)) return null;
    // (looked at a moment ago: the search for a place to arrive at and the arrival itself ask the same)
    const L = this._openAt, now = performance.now();
    if (L && L.x === x && L.z === z && L.y === y && L.area === area && now - L.t < 1000 && L.rev === w._rev && L.wrev === w._wrev) return null;      // (no cell and no wall has come or gone since)
    seen.add(key(0, 0, y));
    for (let k = 0; k < at.length; k += 5) for (let d = 0; d < 4; d++) {
      if (d === 0) yield;
      const i = at[k + 3] + (d === 0) - (d === 1), j = at[k + 4] + (d === 2) - (d === 3), tx = x + i * S, tz = z + j * S;
      if (seen.has(key(i, j, at[k + 2]))) continue;
      if (!this._worldReady(tx, tz)) return null;                                    // (nobody knows what is there)
      let px = at[k], pz = at[k + 1], fy = at[k + 2];
      for (let n = 0; n < N + 2; n++) {
        const dx = tx - px, dz = tz - pz, l = Math.hypot(dx, dz);
        if (l < 0.01) break;
        const q = this._hop(px, pz, dx * Math.min(1, S / N / l), dz * Math.min(1, S / N / l), fy);
        if (!q) break;
        px = q.x; pz = q.z; fy = +w.floorY(px, pz, fy) || 0;
      }
      if (Math.hypot(px - tx, pz - tz) > S * 0.6 || seen.has(key(i, j, fy))) continue;
      seen.add(key(i, j, fy)); at.push(px, pz, fy, i, j);
      if (at.length / 5 * S * S > area) { this._openAt = { x, z, y, area, t: performance.now(), rev: w._rev, wrev: w._wrev }; return null; }
    }
    const out = [];
    for (let k = 0; k < at.length; k += 5) out.push(at[k], at[k + 1]);
    return out;
  }
  // Wedged in, between two buildings or under a bridge that comes too low, with no way out in any direction, or shut in on a few
  // square metres: on to the
  // nearest open place. (a: the direction he pushes in; the way he came from is tried first)
  _free(a = this.heading) { const g = this._freeSteps(a); while (!g.next().done); }
  // (the same bit by bit; the open place that is nearest to where he pushes comes first)
  * _freeSteps(a) {
    const w = this.G.world, p = this.pos, x0 = p.x, z0 = p.z, y = this.terrainY;
    if (!w || typeof w.floorY !== 'function') return;
    if (this.G.dense && this.G.dense.rooms && this.G.dense.rooms.loose(p, this.radius, y)) { this._open = { x: p.x, z: p.z, y, t: this._t }; return; }      // (?dense=1: in a shop)
    const shut = [], isShut = (x, z) => { for (let k = 0; k < shut.length; k += 2) if (Math.abs(shut[k] - x) < 0.3 && Math.abs(shut[k + 1] - z) < 0.3) return true; return false; };
    if (this._canLeave(x0, z0, y, 0.8, a + Math.PI)) {
      const pen = yield* this._pennedSteps(x0, z0, y);
      if (!pen) { this._open = { x: x0, z: z0, y, t: this._t }; return; }
      shut.push(...pen);
    }
    // (back in the same pocket: a little further away this time)
    const was = this._freed, again = was && Math.hypot(was.x - x0, was.z - z0) < 4 ? was.n + 1 : 0;
    for (let r = 0.6 + again * 2; r < 40; r += r < 4 ? 0.6 : 2) for (let d = 0; d < 24; d++) {
      const t = a + (d & 1 ? -(d + 1) : d) * Math.PI / 24, x = x0 + Math.sin(t) * r, z = z0 - Math.cos(t) * r;
      yield;
      if (!this._worldReady(x, z)) continue;
      const fy = +w.floorY(x, z, y) || 0;
      if (Math.abs(fy - y) > 3 || isShut(x, z)) continue;
      if (w._inShut && w._inShut(x, z, fy)) continue;      // (a closed room under a viaduct is no open place: js/spans.js)
      const c = w.collide(x, z, this.radius, fy);
      if (c.stop || Math.hypot(c.x - x, c.z - z) > 0.01 || !this._canLeave(x, z, fy, 3, t)) continue;
      const pen = yield* this._pennedSteps(x, z, fy);
      if (pen) { shut.push(...pen); continue; }
      // (he has walked on in the meantime, out of the pocket perhaps)
      if (Math.hypot(p.x - x0, p.z - z0) > 1) return;
      p.x = x; p.z = z; this._vx = this._vz = 0; this.terrainY = fy; this._freed = { x: x0, z: z0, n: again };
      return;
    }
  }

  update(dt) {
    const G = this.G;
    dt = Math.min(dt || 0, 0.1);
    if (dt <= 0) return;
    const cfg = G.config || {};
    const WALK = cfg.WALK || 1.4, RUN = cfg.RUN || 4.2;
    const inp = G.input;

    // desired velocity, relative to the camera yaw
    let mx = 0, my = 0, run = false;
    if (inp && inp.enabled !== false && !G.paused) { const m = inp.move; mx = m.x; my = m.y; run = !!inp.run; }
    let mag = Math.hypot(mx, my);
    let dvx = 0, dvz = 0, want = 0, hasDir = false, dirX = 0, dirZ = 0;
    if (mag > 0.06) {
      if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
      const yaw = G.followCam ? G.followCam.yaw : this.heading;
      const s = Math.sin(yaw), c = Math.cos(yaw);
      dirX = (c * mx + s * my) / mag; dirZ = (s * mx - c * my) / mag;
      want = run ? RUN : WALK * Math.min(1, Math.max(0.35, mag / 0.7));
      dvx = dirX * want; dvz = dirZ * want; hasDir = true;
    }
    this.running = run && hasDir;

    // accelerate / decelerate
    const cur = Math.hypot(this._vx, this._vz);
    const rate = want > cur ? (run ? 5.5 : 9) : (hasDir ? 7 : 11);
    const k = 1 - Math.exp(-rate * dt);
    this._vx += (dvx - this._vx) * k; this._vz += (dvz - this._vz) * k;
    if (!hasDir && cur < 0.02) { this._vx = 0; this._vz = 0; }

    // integrate with collision (sub-stepped so thin walls cannot be skipped)
    const ox = this.pos.x, oz = this.pos.z;
    const stepLen = Math.hypot(this._vx, this._vz) * dt;
    if (stepLen > 1e-6 && this._worldReady(ox, oz)) {
      const n = Math.min(8, Math.max(1, Math.ceil(stepLen / 0.22)));
      const sx = this._vx * dt / n, sz = this._vz * dt / n;
      let x = ox, z = oz;
      for (let i = 0; i < n; i++) {
        const q = this._hop(x, z, sx, sz, this.terrainY);
        if (!q) break;
        x = q.x; z = q.z;
      }
      this.pos.x = x; this.pos.z = z;
    }
    const ax = (this.pos.x - ox) / dt, az = (this.pos.z - oz) / dt;
    let actual = Math.hypot(ax, az);
    const vmag = Math.hypot(this._vx, this._vz);
    if (actual > vmag && actual > 0) actual = vmag;
    // when a wall eats part of the motion keep only the sliding component of the velocity
    if (actual < vmag * 0.97) {
      const f = vmag > 1e-6 ? Math.min(1, actual / Math.max(1e-6, Math.hypot(ax, az))) : 0;
      const b = 1 - Math.exp(-18 * dt);
      this._vx += (ax * f - this._vx) * b; this._vz += (az * f - this._vz) * b;
    }
    this.speed = actual;
    // he pushes on and gets nowhere: a wall in front of him, or is he wedged in?
    // (measured from where he was a moment ago: between two walls he trembles without moving on)
    if (!hasDir || !this._jam || Math.hypot(this.pos.x - this._jam.x, this.pos.z - this._jam.z) > 0.15) this._jam = { x: this.pos.x, z: this.pos.z, t: 0 };
    else if (this._worldReady(ox, oz) && (this._jam.t += dt) > 0.8) {
      const p = this.pos, o = this._open;
      this._jam = null;
      if (!this._look && !(o && this._t - o.t < 20 && Math.hypot(p.x - o.x, p.z - o.z) < 2 && Math.abs(this.terrainY - o.y) < 1)) this._look = this._freeSteps(Math.atan2(dirX, -dirZ));
    }
    // is he shut in, and where to? (looked at a little in every frame)
    if (this._look) {
      const t0 = performance.now();
      let r = null;
      do r = this._look && this._look.next(); while (r && !r.done && performance.now() - t0 < 2);
      if (!r || r.done) this._look = null;
    }
    this._animSpeed += (actual - this._animSpeed) * (1 - Math.exp(-(actual > this._animSpeed ? 9 : 12) * dt));
    if (this._animSpeed < 0.004) this._animSpeed = 0;

    // turn smoothly toward the travel direction
    let turn = 0;
    if (hasDir) {
      const target = Math.atan2(dirX, -dirZ);
      const diff = wrapPi(target - this.heading);
      const step = diff * (1 - Math.exp(-(run ? 9 : 11) * dt));
      this.heading = wrapPi(this.heading + step);
      turn = step / dt;
    }
    this._turnRate += (turn - this._turnRate) * (1 - Math.exp(-8 * dt));

    this._ground(false, dt);
    this._sync();
    this._animate(dt);
  }

  // ------------------------------------------------------------------ animation
  _animate(dt) {
    const sp = this._animSpeed;
    this._t += dt;
    const t = this._t;
    const moveW = smooth(0.04, 0.75, sp);
    const runW = smooth(1.9, 3.7, sp);
    const idleW = 1 - moveW;

    // stride: hip amplitude grows with speed; cycle length follows from leg geometry so feet do not slide
    const walkF = Math.min(1, sp / 1.4);
    const Aw = 0.47 * Math.pow(walkF, 0.6);
    const A = Aw + (0.68 - Aw) * runW;
    const Lw = Math.max(0.5, 4 * LEG * Math.sin(Aw));
    const L = Lw + (2.9 - Lw) * runW;
    if (sp > 0.02) this._phase = (this._phase + sp / L * TAU * dt) % TAU;
    const ph = this._phase;
    const sn = Math.sin(ph), cs = Math.cos(ph);

    // idle drivers
    const breath = Math.sin(t * 1.75);
    const shift = Math.sin(t * 0.41 + 0.8 * Math.sin(t * 0.17)) * idleW;      // weight shift, -1..1
    this._lookTimer -= dt;
    if (idleW > 0.9) {
      if (this._lookTimer <= 0) {
        if (this._lookHold > 0) { this._lookTarget = 0; this._headPitchT = 0; this._lookHold = 0; this._lookTimer = 3.5 + Math.random() * 5; }
        else { this._lookTarget = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.4); this._headPitchT = (Math.random() - 0.6) * 0.22; this._lookHold = 1; this._lookTimer = 1.4 + Math.random() * 1.6; }
      }
    } else { this._lookTarget = 0; this._headPitchT = 0; this._lookHold = 0; if (this._lookTimer < 2.5) this._lookTimer = 2.5; }
    const lk = 1 - Math.exp(-3.2 * dt);
    this._lookYaw += (this._lookTarget - this._lookYaw) * lk;
    this._headPitch += ((this._headPitchT || 0) - this._headPitch) * lk;

    // body sway / lean
    const lateral = -0.016 * cs * moveW * (1 - 0.5 * runW) + 0.02 * shift;
    const lean = 0.035 * moveW + 0.2 * runW;
    const twist = (0.11 + 0.05 * runW) * (A / 0.47) * sn * moveW;
    const hipRoll = 0.045 * sn * moveW * (1 - 0.4 * runW) + 0.03 * shift;
    const rollT = Math.max(-0.16, Math.min(0.16, this._turnRate * 0.012 * sp));
    this._roll += (rollT - this._roll) * (1 - Math.exp(-6 * dt));

    // legs
    const legSplay = lateral / LEG + hipRoll;
    let ext = 0;
    const pose = (leg, p, side) => {
      const s = Math.sin(p);
      const hip = (A * s + 0.14 * runW) * (moveW > 0 ? 1 : 0);
      const bw = Math.max(0, Math.cos(p + 0.55));
      const kneeW = 0.05 + 0.95 * bw * bw * walkF;
      const br = Math.max(0, Math.cos(p + 0.75));
      const kneeR = 0.42 + 1.5 * br * Math.sqrt(br);
      let knee = (kneeW + (kneeR - kneeW) * runW) * moveW;
      knee += idleW * (0.035 + 0.1 * Math.max(0, -side * shift));
      leg.thigh.rotation.set(-hip, 0, side * 0.028 - legSplay);
      leg.shin.rotation.x = knee;
      // heel strike toe-up, push-off toe-down
      leg.foot.rotation.x = hip * 0.72 - knee * 0.3;
      const e = L_THIGH * Math.cos(hip) + L_SHIN * Math.cos(hip - knee);
      if (e > ext) ext = e;
    };
    pose(this._legL, ph, 1);
    pose(this._legR, ph + Math.PI, -1);

    // pelvis height keeps the supporting foot on the ground; running adds a flight phase
    let py = ANKLE + ext;
    if (runW > 0) {
      const flight = 0.84 + 0.085 * sn * sn;
      if (flight > py) py += (flight - py) * runW;
    }
    py -= 0.004 * idleW * (1 - breath) * 0.5;

    const rig = this._rig, pelvis = this._pelvis, spine = this._spine, head = this._head;
    rig.position.x = lateral;
    rig.rotation.z = this._roll;
    pelvis.position.y = py;
    pelvis.rotation.set(lean * 0.3, -twist * 0.55, hipRoll);
    spine.rotation.set(lean * 0.7 + 0.012 * breath * idleW, twist * 1.25 + this._lookYaw * 0.18 * idleW, -hipRoll * 1.25);
    const bs = 1 + 0.018 * breath * (0.5 + 0.5 * idleW) + 0.012 * runW * Math.sin(t * 6);
    spine.scale.set(1 + 0.006 * breath, 1, bs);
    head.rotation.set(-lean * 0.75 + this._headPitch * idleW - 0.01 * breath * idleW, -twist * 0.7 + this._lookYaw * 0.82 * idleW, hipRoll * 0.25);
    head.scale.set(1 / (1 + 0.006 * breath), 1, 1 / bs);

    // arms swing opposite to the same-side leg
    const S = (0.5 * (A / 0.47) * (1 - runW) + 0.95 * runW) * moveW;
    const arm = (a, s, side) => {
      const fwd = -S * s;                              // + = hand forward
      const elbowW = 0.2 + 0.28 * Math.max(0, fwd) / 0.5;
      const elbowR = 1.5 + 0.3 * fwd;
      const elbow = (elbowW + (elbowR - elbowW) * runW) * moveW + idleW * (0.16 + 0.03 * Math.sin(t * 0.7 + side));
      a.upper.rotation.set(-fwd + 0.22 * runW * moveW + idleW * 0.02 * Math.sin(t * 0.9 + side * 1.3), 0, side * (0.085 + 0.07 * runW + 0.012 * breath * idleW));
      a.upper.position.y = SHOULDER_Y + 0.004 * breath * idleW;
      a.fore.rotation.x = -elbow;
    };
    arm(this._armL, sn, 1);
    arm(this._armR, -sn, -1);

    // contact blob only when the real shadow map is off
    const q = this.G.config && this.G.config.q;
    this._blob.visible = !(q && q.shadow);
  }
}
