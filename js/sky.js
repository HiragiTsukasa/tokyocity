// Daytime sky: gradient dome with sun disc and drifting clouds, hemisphere + sun light,
// player-following shadow map and a haze that ends in the colour of the sky behind it.
import * as THREE from '../lib/three.module.min.js';

const SHADOW_HALF = 70;     // m, half size of the shadow frustum
const SUN_DIST = 260;       // m, light distance from the shadow centre

const COL_ZENITH = 0x2a76d2;
const COL_MID = 0x6fb0ea;
const COL_HORIZON = 0xcfe1ee;
const COL_SUN = 0xfff0d8;
const SUN_DIR = new THREE.Vector3(-0.46, 0.8, 0.5).normalize();     // early-afternoon sun from the south-west (+z = south, -x = west), ~50° high

const v3 = (v) => `vec3(${v.map((q) => q.toFixed(5)).join(', ')})`, col3 = (hex) => v3(new THREE.Color(hex).toArray());
// the clear sky in direction d (a unit vector, y up), with the wide glow round the sun
export const CLEAR_SKY = /* glsl */`
vec3 twSky(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, ${v3(SUN_DIR.toArray())}), 0.0);
  vec3 c = mix(${col3(COL_HORIZON)}, ${col3(COL_MID)}, smoothstep(0.0, 0.24, h));
  return mix(c, ${col3(COL_ZENITH)}, smoothstep(0.16, 0.9, h)) + ${col3(COL_SUN)} * (s * s * s * s * s * 0.07 * smoothstep(0.0, 0.14, h));
}`;

// What stands far away and high above the ground (h metres) is a pale shape against the sky, paler the further it is; what is low is lost in
// the haze. city: 0 … 1, how much of a skyline there is around here; lit: how much its side faces the sun (−1 … 1). See js/skyline.js.
export const SKYLINE = /* glsl */`
vec3 twFar(vec3 sky, float d, float h, float city, float lit) {
  float k = city * smoothstep(28.0, 90.0, h) * (0.10 + 0.50 * exp(-d / 2600.0));
  return mix(sky, vec3(0.25, 0.36, 0.52) * (1.0 + 0.28 * lit), k);
}`;

// The haze of all materials. What gets out of sight must end in exactly the colour of the sky behind it. three.js mixes in one
// fixed colour, by the depth of the picture: a mountain or a tower that rises above the horizon then stands as a pale shape
// against the blue even at the end of the haze, and comes and goes at once with its piece of the map; and on a wide screen the
// edge of the loaded world shows at the left and right, where the depth is much smaller than the distance.
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogP;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogP = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;      // from the camera to the point, in the axes of the world
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform float fogNear;
  uniform float fogFar;
  uniform vec3 fogColor;      // (not a colour here: how much of a skyline there is, the height of the ground around the player)
  varying vec3 vFogP;
  ${CLEAR_SKY}
  ${SKYLINE}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  {
    float fh = length(vFogP.xz), ff = smoothstep(fogNear, fogFar, length(vec2(fh, vFogP.y * 0.25)));      // (a tower is not lost in the haze above its own foot)
    if (ff > 0.0) {
      vec3 fc = twFar(twSky(normalize(vFogP)), fh, cameraPosition.y + vFogP.y - fogColor.y, fogColor.x, 0.0);
      #ifdef TONE_MAPPING
        fc = toneMapping(fc);
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fc, 1.0)).rgb, ff);
    }
  }
#endif`;

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;   // always on the far plane, centred on the camera
}`;

const FRAG = /* glsl */`
precision highp float;
uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform sampler2D uCloud; uniform float uTime;
varying vec3 vDir;
${CLEAR_SKY}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = twSky(d);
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
    vec3 sun = uSunCol * (disc * 14.0 + pow(sd, 180.0) * 0.9 + pow(sd, 24.0) * 0.22) * up;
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
    this.sunDir = SUN_DIR.clone();
    this.horizonColor = new THREE.Color(COL_HORIZON);

    // --- dome
    this._uniforms = {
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

    // --- haze (its colour: see above) + clear colour
    scene.fog = new THREE.Fog(0x000000, 200, 400);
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
