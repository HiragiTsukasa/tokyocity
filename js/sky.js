// Daytime sky: gradient dome with sun disc and drifting clouds, hemisphere + sun light,
// player-following shadow map and horizon-matched fog.
import * as THREE from '../lib/three.module.min.js';

const SHADOW_HALF = 70;     // m, half size of the shadow frustum
const SUN_DIST = 260;       // m, light distance from the shadow centre

const COL_ZENITH = 0x2a76d2;
const COL_MID = 0x6fb0ea;
const COL_HORIZON = 0xcfe1ee;
const COL_SUN = 0xfff0d8;

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;   // always on the far plane, centred on the camera
}`;

const FRAG = /* glsl */`
precision highp float;
uniform vec3 uZenith; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform sampler2D uCloud; uniform float uTime;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
  col = mix(col, uZenith, smoothstep(0.16, 0.9, h));
  if (d.y > 0.0) {
    float up = smoothstep(0.0, 0.14, d.y);
    float sd = max(dot(d, uSunDir), 0.0);
    // clouds: one tileable noise texture projected on a plane, two drifting octaves
    vec2 uv = d.xz / (d.y + 0.14) * 0.085 + uTime * vec2(0.0042, 0.0016);
    float n1 = texture2D(uCloud, uv).r;
    float n = n1 * 0.64 + texture2D(uCloud, uv * 2.83 + vec2(0.37, 0.11) + uTime * vec2(0.003, -0.0012)).r * 0.36;
    float cov = smoothstep(0.5, 0.73, n);
    float n2 = texture2D(uCloud, uv + uSunDir.xz * 0.03).r;
    float lit = clamp(0.62 + (n1 - n2) * 2.6 + (1.0 - cov) * 0.35, 0.0, 1.0);
    vec3 cc = mix(vec3(0.66, 0.73, 0.84), vec3(1.0, 0.985, 0.955), lit);
    cc += uSunCol * pow(sd, 10.0) * 0.18;
    float ca = cov * smoothstep(0.015, 0.2, d.y) * 0.94;
    // sun
    float disc = smoothstep(0.99935, 0.99975, sd);
    vec3 sun = uSunCol * (disc * 14.0 + pow(sd, 180.0) * 0.9 + pow(sd, 24.0) * 0.22 + pow(sd, 5.0) * 0.07) * up;
    col += sun * (1.0 - ca * 0.85);
    col = mix(col, cc, ca);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Tileable fBm value noise, baked once into a small single-channel texture.
function makeCloudTexture(size) {
  const data = new Uint8Array(size * size);
  const acc = new Float32Array(size * size);
  let seed = 20261222;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let amp = 1, total = 0;
  for (let period = 4; period <= 64; period *= 2) {
    const lat = new Float32Array(period * period);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const cell = size / period;
    for (let y = 0; y < size; y++) {
      const fy = y / cell, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const ya = (y0 % period) * period, yb = ((y0 + 1) % period) * period;
      for (let x = 0; x < size; x++) {
        const fx = x / cell, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const xa = x0 % period, xb = (x0 + 1) % period;
        const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx;
        const b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
        acc[y * size + x] += (a + (b - a) * sy) * amp;
      }
    }
    total += amp; amp *= 0.52;
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < acc.length; i++) { const v = acc[i] / total; if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < acc.length; i++) data[i] = Math.round((acc[i] / total - lo) / (hi - lo) * 255);
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export class Sky {
  constructor(G) {
    this.G = G;
    const scene = G.scene;
    // early-afternoon sun from the south-west (+z = south, -x = west), ~50° high
    this.sunDir = new THREE.Vector3(-0.46, 0.8, 0.5).normalize();
    this.horizonColor = new THREE.Color(COL_HORIZON);

    // --- dome
    this._uniforms = {
      uZenith: { value: new THREE.Color(COL_ZENITH) },
      uMid: { value: new THREE.Color(COL_MID) },
      uHorizon: { value: this.horizonColor },
      uSunDir: { value: this.sunDir },
      uSunCol: { value: new THREE.Color(COL_SUN) },
      uCloud: { value: makeCloudTexture(256) },
      uTime: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this._uniforms, vertexShader: VERT, fragmentShader: FRAG,
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1000;          // drawn after opaque geometry: only uncovered pixels are shaded
    this.dome.matrixAutoUpdate = false;
    this.dome.name = 'sky-dome';
    scene.add(this.dome);

    // --- lights
    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x8f8676, 1.55);
    this.hemi.name = 'sky-hemi';
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(COL_SUN, 3.1);
    this.sun.name = 'sun';
    const sh = this.sun.shadow, sc = sh.camera;
    sc.left = -SHADOW_HALF; sc.right = SHADOW_HALF; sc.top = SHADOW_HALF; sc.bottom = -SHADOW_HALF;
    sc.near = 1; sc.far = SUN_DIST + 240;
    sc.updateProjectionMatrix();
    scene.add(this.sun); scene.add(this.sun.target);

    // light-space basis for texel snapping
    this._right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.sunDir).normalize();
    this._up = new THREE.Vector3().crossVectors(this.sunDir, this._right).normalize();
    this._c = new THREE.Vector3();
    this._shadowSize = 0;

    // --- fog + clear colour
    scene.fog = new THREE.Fog(this.horizonColor.getHex(), 200, 400);
    scene.background = this.horizonColor.clone();

    this.applyQuality();
    this._place(0, 0, 0);
  }

  /** Re-read G.config.q (shadow on/off + resolution, fog range). */
  applyQuality() {
    const G = this.G;
    const q = (G.config && G.config.q) || { shadow: true, shadowSize: 1024, fogNear: 200, fogFar: 390 };
    const r = G.renderer;
    if (r) {
      if (!r.shadowMap.enabled) { r.shadowMap.enabled = true; r.shadowMap.needsUpdate = true; }
      r.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    const sh = this.sun.shadow;
    const size = Math.max(256, q.shadowSize | 0 || 1024);
    if (size !== this._shadowSize) {
      this._shadowSize = size;
      sh.mapSize.set(size, size);
      if (sh.map) { sh.map.dispose(); sh.map = null; }
    }
    const texel = SHADOW_HALF * 2 / size;
    sh.bias = -0.00035;
    sh.normalBias = Math.min(0.3, texel * 1.6);
    sh.radius = size >= 2048 ? 2.2 : 1.6;
    this.sun.castShadow = !!q.shadow;
    const fog = G.scene.fog;
    if (fog && fog.isFog) {
      fog.near = q.fogNear; fog.far = q.fogFar;
      fog.color.copy(this.horizonColor);
    }
  }

  _place(x, y, z) {
    // snap the shadow centre to whole shadow texels in light space so shadow edges do not shimmer
    const texel = SHADOW_HALF * 2 / this._shadowSize;
    const c = this._c.set(x, y, z);
    const r = Math.round(c.dot(this._right) / texel) * texel;
    const u = Math.round(c.dot(this._up) / texel) * texel;
    const d = c.dot(this.sunDir);
    const R = this._right, U = this._up, S = this.sunDir;
    const cx = R.x * r + U.x * u + S.x * d, cy = R.y * r + U.y * u + S.y * d, cz = R.z * r + U.z * u + S.z * d;
    this.sun.target.position.set(cx, cy, cz);
    this.sun.position.set(cx + S.x * SUN_DIST, cy + S.y * SUN_DIST, cz + S.z * SUN_DIST);
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();
  }

  update(dt) {
    const G = this.G;
    this._uniforms.uTime.value += Math.min(dt || 0, 0.1);
    const p = G.player;
    if (p && p.pos) this._place(p.pos.x, p.groundY || 0, p.pos.z);   // the shadow box sits on the ground the player stands on
    else if (G.camera) this._place(G.camera.position.x, 0, G.camera.position.z);
  }
}
