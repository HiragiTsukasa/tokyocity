// The city beyond the loaded world: the tall buildings of Tokyo (60 m and more, with their real outlines and heights) as pale shapes in
// the haze, out to REACH. One mesh, one draw call; made anew when the player has gone STEP metres on.
//
// data/skyline.bin: 'TWSK', number of bodies; each: place x, z (0.1 m), top and foot (m above the ground), number of corners, whether the
// outline of its top differs from that of its foot, the corners (0.1 m, from the place).
//
// How it goes over into the buildings near by: they end in the haze of js/sky.js. That haze has, high above the ground, the colour these
// shapes have at the same distance (HAZE below is part of both), so a tower that is let go with its piece of the map stays as a shape.
// What is low ends in the colour of the sky, here and there. Where hardly any tall building stands (the west, the hills) both fade out.
import * as THREE from '../lib/three.module.min.js';
import { CLEAR_SKY, SKYLINE } from './sky.js?v=11';

const REACH = 9000, STEP = 120;      // m (a body that rises less than config.q.skyline over the horizon, its height by its distance, is left out)
const FOLD = 1300, DEEP = 150;                     // beyond FOLD metres everything is drawn nearer and smaller, so that it stays before the far plane, and behind the bridges seen from afar (js/structures.js)
const MAX_V = 40000;
const PARTS = 36;                                  // the ring of shapes in so many parts: only those in the direction of the view are drawn
const HIDDEN = 0.55;                               // (between the near and the far end of the haze: up to here nothing of a shape is seen)

const VS = /* glsl */`
uniform vec2 uAt; uniform float uGround;
attribute float shade;
varying vec3 vP; varying float vS, vH;
void main() {
  vec3 p = vec3(position.x + uAt.x, position.y + uGround, position.z + uAt.y) - cameraPosition;
  vP = p; vS = shade; vH = position.y;
  float d = length(p.xz), k = d > ${FOLD.toFixed(1)} ? (${FOLD.toFixed(1)} + ${DEEP.toFixed(1)} * (1.0 - exp((${FOLD.toFixed(1)} - d) / 4000.0))) / d : 1.0;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (p * k * 1.02), 1.0);      // (a little behind the building it stands for)
}`;
const FS = /* glsl */`
uniform float uNear, uFar, uCity;
varying vec3 vP; varying float vS, vH;
${CLEAR_SKY}
${SKYLINE}
void main() {
  float d = length(vP.xz), a = smoothstep(mix(uNear, uFar, ${HIDDEN}), uFar, d);
  if (a < 0.01) discard;
  gl_FragColor = vec4(twFar(twSky(normalize(vP)), d, vH, uCity, vS), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));      // an angle between −π and π

export class Skyline {
  constructor(G) {
    this.G = G; this.bodies = null; this._x = NaN; this._z = NaN; this._want = 0; this._load = 0;
    this.U = { uAt: { value: new THREE.Vector2() }, uGround: { value: 0 }, uNear: { value: 200 }, uFar: { value: 400 }, uCity: { value: 0 } };
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX_V * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.shade = new THREE.BufferAttribute(new Int16Array(MAX_V), 1, true).setUsage(THREE.DynamicDrawUsage);
    this.index = new THREE.BufferAttribute(new Uint16Array(MAX_V / 4 * 12), 1).setUsage(THREE.DynamicDrawUsage);      // (all shapes round the ring, and all once more: whatever part of the ring is drawn is one piece)
    const Q = this.quads = new Uint16Array(MAX_V / 4 * 6);
    for (let i = 0, v = 0; i < Q.length; i += 6, v += 4) { Q[i] = v; Q[i + 1] = v + 1; Q[i + 2] = v + 2; Q[i + 3] = v; Q[i + 4] = v + 2; Q[i + 5] = v + 3; }
    geo.setAttribute('position', this.pos); geo.setAttribute('shade', this.shade); geo.setIndex(this.index); geo.setDrawRange(0, 0);
    this.ring = { from: new Uint32Array(PARTS + 1), wide: new Float32Array(PARTS), least: new Float32Array(PARTS) }; this._c = new THREE.Vector3();
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    this.mesh.name = 'skyline'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.renderOrder = -10;
    this.mesh.onBeforeRender = (r, scene, camera) => this._aim(camera);
    G.scene.add(this.mesh);
  }
  // Draws the part of the ring that the camera looks at. A shape is seen from up to 1.5 STEP metres beside the place the ring was made for: the nearer
  // it is, the further round it may stand
  _aim(cam) {
    const R = this.ring, all = R.from[PARTS], g = this.mesh.geometry, c = this._c, E = cam.matrixWorld.elements, eye = Math.hypot(E[12] - this._x, E[14] - this._z);
    // (the direction of its middle and of its corners, as angles round the vertical; looking steeply up or down it sees all round)
    const mid = Math.atan2(-E[10], -E[8]); let lo = 0, hi = 0, round = false;
    for (let k = 0; k < 4; k++) {
      c.set(k & 1 ? 1 : -1, k & 2 ? 1 : -1, 0.5).applyMatrix4(cam.projectionMatrixInverse).transformDirection(cam.matrixWorld);
      const l = Math.hypot(c.x, c.z), a = wrap(Math.atan2(c.z, c.x) - mid);
      if (l < 0.2 || Math.abs(a) > 1.4) round = true;
      if (a < lo) lo = a; if (a > hi) hi = a;
    }
    let from = 0, n = all;
    if (!round) {
      const W = Math.PI * 2 / PARTS, m = Math.floor((mid + Math.PI) / W); let a = 1e9, b = -1e9;
      for (let k = -PARTS / 2; k < PARTS / 2; k++) {
        const p = ((m + k) % PARTS + PARTS) % PARTS; if (R.from[p] === R.from[p + 1]) continue;
        const off = wrap((p + 0.5) * W - Math.PI - mid), more = R.wide[p] + (eye < R.least[p] ? Math.asin(eye / R.least[p]) : 7);
        if (off + more < lo || off - more > hi) continue;
        if (k < a) a = k; if (k > b) b = k;
      }
      if (b < a) n = 0;
      else { const p = ((m + a) % PARTS + PARTS) % PARTS, q = p + (b - a); from = R.from[p]; n = (q < PARTS ? R.from[q + 1] : all + R.from[q - PARTS + 1]) - from; }
    }
    if (g.drawRange.start !== from || g.drawRange.count !== n) g.setDrawRange(from, n);
  }

  /** Fetches the outlines (done once the world stands; js/trainride.js asks for them too). */
  load() { if (!this._load || (this._load < 0 && Date.now() - this._failed > 30000)) { this._load = 1; this._fetch(); } }      // (after a failure once more, 30 s later)

  async _fetch() {
    try {
      const r = await fetch('data/skyline.bin?v=11'); if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await r.arrayBuffer(), D = new DataView(b); if (D.getUint32(0) !== 0x5457534b) throw new Error('not a skyline');
      const out = []; let o = 8;
      for (let i = 0, n = D.getUint32(4, true); i < n; i++) {
        const c = D.getUint8(o + 12), two = D.getUint8(o + 13), q = new Int16Array(b.slice(o + 14, o + 14 + c * 4 * (two ? 2 : 1)));
        let r = 0; for (let k = 0; k < q.length; k += 2) r = Math.max(r, Math.hypot(q[k], q[k + 1]) / 10);      // (m: how far it reaches from its middle)
        out.push({ x: D.getInt32(o, true) / 10, z: D.getInt32(o + 4, true) / 10, h: D.getUint16(o + 8, true), lo: D.getUint16(o + 10, true), n: c, q, t: two ? c * 2 : 0, r });
        o += 14 + q.length * 2;
      }
      this.bodies = out;
    } catch (e) { this._load = -1; this._failed = Date.now(); console.warn('skyline', e.message || e); }      // (an extra: the haze ends in the sky without it)
  }

  _make(x, z) {
    const P = this.pos.array, S = this.shade.array, I = this.index.array, B = this.bodies, q0 = this.G.config.q, low = q0.skyline || 0.011, list = []; let v = 0, near = 0, room = 0;
    // (what cannot come out of the haze before the ring is made anew is left out)
    const F = this.G.scene.fog; this._haze = F.near + F.far;
    const seen = F.near + (F.far - F.near) * HIDDEN - STEP * 1.5 - 15;
    for (const b of B) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < 4000) near += b.lo ? 0 : 1 - d / 4000;
      if (!(d < REACH && (d < 700 || b.h > d * low)) || room < 0) continue;
      if (room + b.n * 4 > MAX_V) { room = -1; continue; }
      room += b.n * 4;
      // its part of the ring, how far it reaches to the sides of that, and its nearest corner
      if (d + b.r <= seen) continue;
      const a = Math.atan2(b.z - z, b.x - x), part = Math.min(PARTS - 1, Math.floor((a + Math.PI) / (Math.PI * 2) * PARTS)), off = Math.abs(a - (part + 0.5) / PARTS * Math.PI * 2 + Math.PI);
      list.push({ b, part, wide: off + (d > b.r ? Math.asin(b.r / d) : 7), r0: Math.max(1, d - b.r) });
    }
    const R = this.ring, at = new Uint32Array(PARTS + 1); R.wide.fill(0); R.least.fill(1e9);
    for (const e of list) { at[e.part + 1] += e.b.n; R.wide[e.part] = Math.max(R.wide[e.part], e.wide); R.least[e.part] = Math.min(R.least[e.part], e.r0); }
    for (let k = 0; k < PARTS; k++) at[k + 1] += at[k];
    for (let k = 0; k <= PARTS; k++) R.from[k] = at[k] * 6;
    for (const { b, part } of list) {
      const n = b.n, q = b.q; v = at[part] * 4; at[part] += n;
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n, ax = b.x - x + q[k * 2] / 10, az = b.z - z + q[k * 2 + 1] / 10, bx = b.x - x + q[j * 2] / 10, bz = b.z - z + q[j * 2 + 1] / 10, t = b.t;
        const tx = b.x - x + q[t + k * 2] / 10, tz = b.z - z + q[t + k * 2 + 1] / 10, ux = b.x - x + q[t + j * 2] / 10, uz = b.z - z + q[t + j * 2 + 1] / 10;
        const l = Math.hypot(bx - ax, bz - az) || 1, s = ((bz - az) * -0.68 - (bx - ax) * 0.73) / l;      // (how much its outside faces the sun)
        const o = v * 3;
        P[o] = ax; P[o + 1] = b.lo; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = b.lo; P[o + 5] = bz; P[o + 6] = ux; P[o + 7] = b.h; P[o + 8] = uz; P[o + 9] = tx; P[o + 10] = b.h; P[o + 11] = tz;
        S[v] = S[v + 1] = S[v + 2] = S[v + 3] = Math.round(s * 32767); v += 4;
      }
    }
    v = R.from[PARTS] / 6 * 4;
    const m = v / 4 * 6;
    const Q = this.quads.subarray(0, m); I.set(Q); I.set(Q, m);
    for (const a of [this.pos, this.shade, this.index]) { a.clearUpdateRanges(); a.addUpdateRange(0, a === this.index ? m * 2 : v * a.itemSize); a.needsUpdate = true; }
    this.U.uAt.value.set(x, z); this._x = x; this._z = z; this.count = v / 2;
    this._want = Math.min(1, near / 12);
  }

  update(dt) {
    const G = this.G, p = G.player && G.player.pos, w = G.world;
    if (!p || !w) return;
    if (!this.bodies) { if (!(w.status && w.status.loading)) this.load(); return; }
    const far = Math.hypot(p.x - this._x, p.z - this._z);
    const U = this.U, fog = G.scene.fog;
    if (!(far < STEP * 1.5) || (far >= STEP && !(performance.now() - G.workT > 5)) || this._haze !== fog.near + fog.far) this._make(p.x, p.z);      // (not in a frame that is busy with the map or the models, js/main.js)
    const y = w.terrainY(p.x, p.z), k = far < STEP * 4 ? Math.min(1, dt * 0.6) : 1;
    if (y === y) U.uGround.value += (y - U.uGround.value) * k;
    U.uCity.value += (this._want - U.uCity.value) * k;
    U.uNear.value = fog.near; U.uFar.value = fog.far;
    this.mesh.visible = U.uCity.value > 0.02;
    fog.color.setRGB(U.uCity.value, U.uGround.value, 0);      // (for the haze of all others: js/sky.js)
  }
}
