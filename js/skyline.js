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
import { CLEAR_SKY, SKYLINE } from './sky.js?v=8';

const REACH = 9000, STEP = 120;      // m (a body that rises less than config.q.skyline over the horizon, its height by its distance, is left out)
const FOLD = 1300, DEEP = 150;                     // beyond FOLD metres everything is drawn nearer and smaller, so that it stays before the far plane, and behind the bridges seen from afar (js/structures.js)
const MAX_V = 40000;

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
  float d = length(vP.xz), a = smoothstep(mix(uNear, uFar, 0.55), uFar, d);
  if (a < 0.01) discard;
  gl_FragColor = vec4(twFar(twSky(normalize(vP)), d, vH, uCity, vS), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Skyline {
  constructor(G) {
    this.G = G; this.bodies = null; this._x = NaN; this._z = NaN; this._want = 0; this._load = 0;
    this.U = { uAt: { value: new THREE.Vector2() }, uGround: { value: 0 }, uNear: { value: 200 }, uFar: { value: 400 }, uCity: { value: 0 } };
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX_V * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.shade = new THREE.BufferAttribute(new Float32Array(MAX_V), 1).setUsage(THREE.DynamicDrawUsage);
    const ix = new Uint16Array(MAX_V / 4 * 6);
    for (let i = 0, v = 0; i < ix.length; i += 6, v += 4) { ix[i] = v; ix[i + 1] = v + 1; ix[i + 2] = v + 2; ix[i + 3] = v; ix[i + 4] = v + 2; ix[i + 5] = v + 3; }
    geo.setAttribute('position', this.pos); geo.setAttribute('shade', this.shade); geo.setIndex(new THREE.BufferAttribute(ix, 1)); geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true, side: THREE.DoubleSide }));
    this.mesh.name = 'skyline'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.renderOrder = -10;
    G.scene.add(this.mesh);
  }

  /** Fetches the outlines (done once the world stands; js/trainride.js asks for them too). */
  load() { if (!this._load || (this._load < 0 && Date.now() - this._failed > 30000)) { this._load = 1; this._fetch(); } }      // (after a failure once more, 30 s later)

  async _fetch() {
    try {
      const r = await fetch('data/skyline.bin?v=8'); if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await r.arrayBuffer(), D = new DataView(b); if (D.getUint32(0) !== 0x5457534b) throw new Error('not a skyline');
      const out = []; let o = 8;
      for (let i = 0, n = D.getUint32(4, true); i < n; i++) {
        const c = D.getUint8(o + 12), two = D.getUint8(o + 13), q = new Int16Array(b.slice(o + 14, o + 14 + c * 4 * (two ? 2 : 1)));
        out.push({ x: D.getInt32(o, true) / 10, z: D.getInt32(o + 4, true) / 10, h: D.getUint16(o + 8, true), lo: D.getUint16(o + 10, true), n: c, q, t: two ? c * 2 : 0 });
        o += 14 + q.length * 2;
      }
      this.bodies = out;
    } catch (e) { this._load = -1; this._failed = Date.now(); console.warn('skyline', e.message || e); }      // (an extra: the haze ends in the sky without it)
  }

  _make(x, z) {
    const P = this.pos.array, S = this.shade.array, B = this.bodies, low = this.G.config.q.skyline || 0.011, list = []; let v = 0, near = 0;
    for (const b of B) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < 4000) near += b.lo ? 0 : 1 - d / 4000;
      if (d < REACH && (d < 700 || b.h > d * low)) list.push(b, d);
    }
    for (let i = 0; i < list.length; i += 2) {
      const b = list[i], n = b.n, q = b.q; if (v + n * 4 > MAX_V) break;
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n, ax = b.x - x + q[k * 2] / 10, az = b.z - z + q[k * 2 + 1] / 10, bx = b.x - x + q[j * 2] / 10, bz = b.z - z + q[j * 2 + 1] / 10, t = b.t;
        const tx = b.x - x + q[t + k * 2] / 10, tz = b.z - z + q[t + k * 2 + 1] / 10, ux = b.x - x + q[t + j * 2] / 10, uz = b.z - z + q[t + j * 2 + 1] / 10;
        const l = Math.hypot(bx - ax, bz - az) || 1, s = ((bz - az) * -0.68 - (bx - ax) * 0.73) / l;      // (how much its outside faces the sun)
        const o = v * 3;
        P[o] = ax; P[o + 1] = b.lo; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = b.lo; P[o + 5] = bz; P[o + 6] = ux; P[o + 7] = b.h; P[o + 8] = uz; P[o + 9] = tx; P[o + 10] = b.h; P[o + 11] = tz;
        S[v] = S[v + 1] = S[v + 2] = S[v + 3] = s; v += 4;
      }
    }
    for (const a of [this.pos, this.shade]) { a.clearUpdateRanges(); a.addUpdateRange(0, v * a.itemSize); a.needsUpdate = true; }
    this.mesh.geometry.setDrawRange(0, v / 4 * 6);
    this.U.uAt.value.set(x, z); this._x = x; this._z = z; this.count = v / 2;
    this._want = Math.min(1, near / 12);
  }

  update(dt) {
    const G = this.G, p = G.player && G.player.pos, w = G.world;
    if (!p || !w) return;
    if (!this.bodies) { if (!(w.status && w.status.loading)) this.load(); return; }
    const far = Math.hypot(p.x - this._x, p.z - this._z);
    if (!(far < STEP * 1.5) || (far >= STEP && !(performance.now() - G.workT > 5))) this._make(p.x, p.z);      // (not in a frame that is busy with the map or the models, js/main.js)
    const U = this.U, fog = G.scene.fog, y = w.terrainY(p.x, p.z), k = far < STEP * 4 ? Math.min(1, dt * 0.6) : 1;
    if (y === y) U.uGround.value += (y - U.uGround.value) * k;
    U.uCity.value += (this._want - U.uCity.value) * k;
    U.uNear.value = fog.near; U.uFar.value = fog.far;
    this.mesh.visible = U.uCity.value > 0.02;
    fog.color.setRGB(U.uCity.value, U.uGround.value, 0);      // (for the haze of all others: js/sky.js)
  }
}
