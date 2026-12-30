// The map cells on the main thread: the materials they share, and their meshes, made of the arrays that js/cellmesh.js has built
// (in the cell worker as a rule). Nothing is calculated here: mountCell() wraps the arrays, which have come without being copied.
//
// Materials by name (MATS; a mesh of a cell names the one it wants, see js/cellmesh.js: emit):
//   ground    the height surface with the land-use and green areas on it      flat      roads, paving, paint, tracks: what lies on it
//   cut       both of them in a cell whose ground is open somewhere (mask)    elevated  banks, bridges, viaducts, slopes: rigid things
//   water     the surface of open water                                       building  walls and roofs of the generated buildings
// The textures of the first four (js/textures.js: ground set) and of the buildings (facade set) are painted while the title is shown
// (js/helper.js). Until they are there every layer is drawn in its average colour.
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=12';
import { asked } from './helper.js?v=12';
import { GROUND, GROUND_PERIOD, BAND, TACTILE_PERIOD, STYLE, STYLE_DIM, STYLE_FX, FACADE, PLAIN_PERIOD, ROOF_FLAT_PERIOD, ROOF_TILE_PERIOD, GROUND_AVG, BAND_AVG, CUT_SIZE, CUT_RANGE,
  TEXTURED, ALIGNED, MT_BASE, C, ROOF_BOTTOM, ROOF_FLAT, ROOF_TILE, STYLE_TINTS, setupSurfaces } from './surfaces.js?v=12';

// ---------------------------------------------------------------------------------------------
// Shared materials
// ---------------------------------------------------------------------------------------------
let M = null;
const waterTime = { value: 0 };

// The ground layers lie a few millimetres apart (fills 4 / 8 / 12 mm, water 14, paved areas 16, roads 24 … 36, paint
// 40 … 62). Close by that is plenty, but on a slope that faces the camera a few hundred metres away the depth buffer
// cannot tell them apart any more (one step of a 24-bit buffer is 4 mm at about 140 m with the near plane at 0.3 m), and
// they would flicker through each other. So every vertex of a draped layer carries the rank of its layer (attribute lr,
// from its height above the surface: drape() in js/drape.js), and the vertex shader moves it towards the camera by two
// depth-buffer steps per rank — a constant amount in the depth buffer, whatever the distance; on the screen nothing moves.
// The corners of a triangle are rounded to a fraction of a pixel on the screen; under a flat angle that moves its depth by centimetres, and two
// layers whose triangles have different corners came through each other in streaks (lawn in the woods). So a layer is lifted, too, by an amount
// that grows with the distance: about 1/25 of a pixel per rank. It is linear in the position: no gaps where triangles of a layer meet.
/** Shader text that keeps a layer in front of those below it. rank: 4 mm of height each, a number or an attribute */
export const layerBias = (rank) => `#include <project_vertex>
        gl_Position += projectionMatrix * vec4(viewMatrix[1].xyz * (${rank} * 6.0e-5 * -mvPosition.z), 0.0);
        gl_Position.z -= ${rank} * 2.4e-7 * gl_Position.w;`;
const LAYER_BIAS = layerBias('lr');
function patchLayers(mat, key) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lr;').replace('#include <project_vertex>', LAYER_BIAS);
  };
  mat.customProgramCacheKey = () => key;
}

// Ground family (ground, roads, elevated decks): surface layer picked per vertex, uv in metres anchored to the world
// (cell origin folded to 64 m so neighbouring cells line up) or laid along the way; vertical faces are mapped along
// their own direction; a low-frequency map breaks up the repetition.
function patchGround(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twGround = { value: tex };
    sh.uniforms.twScale = { value: GROUND_PERIOD.map((p) => 1 / p) };
    // (steep ground: the grass layer in its own colour instead of the tinted concrete)
    sh.uniforms.twSteep = { value: new THREE.Vector3(...[0, 1, 2].map((i) => C.lawn[i] / Math.max(1, C.base[i]))) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float mt;
        attribute vec2 tuv;
        attribute float lr;
        uniform float twScale[${GROUND.COUNT}];
        varying vec2 vTuv;
        varying vec2 vTwp;
        varying float vMt;
        varying float vNy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNy = normal.y;
        vec2 twp = position.xz + mod(vec2(modelMatrix[3].x, modelMatrix[3].z), 64.0);
        vMt = mt;
        vTwp = twp * 0.015625;
        if (mt > 31.5 && abs(mt - ${MT_BASE}.0) > 0.5) vTuv = tuv * 0.00390625;
        // (the ground itself and what lies on it have normals that turn from corner to corner: no wall, however steep)
        else vTuv = (abs(normal.y) < (abs(mt - ${MT_BASE}.0) < 0.5 || lr > 0.5 ? 0.05 : 0.5) ? vec2(dot(twp, vec2(-normal.z, normal.x)), position.y) : twp) * twScale[mt > 31.5 ? ${GROUND.CONCRETE} : int(mt + 0.5)];`)
      .replace('#include <project_vertex>', LAYER_BIAS);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray twGround;
        varying vec2 vTuv;
        varying vec2 vTwp;
        varying float vMt;
        varying float vNy;
        uniform vec3 twSteep;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float tm = floor(vMt + 0.5);
          bool tb = abs(tm - ${MT_BASE}.0) < 0.5;
          float tl = tm < 31.5 ? tm : (tb ? ${GROUND.CONCRETE}.0 : (tm < 63.5 ? ${GROUND.PAVER}.0 : tm - ${ALIGNED}.0));
          vec2 tdx = dFdx(vTuv), tdy = dFdy(vTuv);
          // the strip layer holds four bands: keep its mip level low enough that they do not bleed into each other
          float tlim = abs(tl - ${GROUND.STRIP}.0) < 0.5 ? 0.012 : 1000.0;
          vec4 tx = textureGrad(twGround, vec3(vTuv, tl), clamp(tdx, -tlim, tlim), clamp(tdy, -tlim, tlim));
          if (tb) {                                 // (21° … 27°)
            float ts = (1.0 - smoothstep(0.891, 0.934, vNy)) * smoothstep(0.64, 0.76, vNy);      // (no lawn is steeper than 45°: there it is faced with concrete)
            if (ts > 0.0) tx.rgb = mix(tx.rgb, textureGrad(twGround, vec3(vTuv, ${GROUND.GRASS}.0), tdx, tdy).rgb * twSteep, ts);
          }
          if (tm > 39.5 && tm < 40.5) {
            // tactile paving strip (30 cm) along the pavement; vTuv.y = distance from the strip centre in paver repeats
            float td = vTuv.y * ${GROUND_PERIOD[GROUND.PAVER].toFixed(2)};
            float ta = max(fwidth(td), 0.0005);
            float tk = clamp((0.15 - abs(td)) / ta + 0.5, 0.0, 1.0) * min(1.0, 0.3 / ta);
            float tf = ${(GROUND_PERIOD[GROUND.PAVER] / TACTILE_PERIOD).toFixed(5)};
            vec2 tu = vec2(vTuv.x * tf, ${(BAND.TACTILE * 0.25 + 0.125).toFixed(3)} + clamp(td, -0.15, 0.15) * 0.78);
            vec4 tt = textureGrad(twGround, vec3(tu, ${GROUND.STRIP}.0), clamp(tdx * tf, -0.012, 0.012), clamp(tdy * tf, -0.012, 0.012));
            tx.rgb = mix(tx.rgb, tt.rgb, tk);
          }
          #ifndef TW_LOW
            tx.rgb *= 0.83 + 0.34 * texture(twGround, vec3(vTwp, 0.0)).a;
          #endif
          diffuseColor.rgb *= tx.rgb;
        }`);
  };
  mat.customProgramCacheKey = () => 'tw-ground';
}

// Buildings: fuv = (u, v, code). code ≥ 0: facade style, u in bays, v in storeys (storey 0 = ground-floor layer);
// code −1 / −2 / −3: plain wall / flat roof / tiled roof with uv in repeats. Texture alpha: 0 wall (tinted), 0.5 fixed
// detail, 1 glass. Glass gets per-pane variation, blinds / curtains and a cheap sky reflection (not on low quality).
function patchBuilding(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twFacade = { value: tex };
    sh.uniforms.twFx = { value: STYLE_FX.map((f) => new THREE.Vector4(f[0], f[1], f[2], f[3])) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fuv;\nvarying vec3 vFuv;\nvarying float vTwy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuv = fuv;\nvTwy = fuv.z > -0.5 ? fuv.y * 3.2 : 0.0;\nif (normal.y < -0.9) vColor *= 2.6;');   // height above the building's own floor (m); undersides get the light that the sunlit ground throws up, or a roof one walks under is a black plate
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray twFacade;
        uniform vec4 twFx[${STYLE.COUNT}];
        varying vec3 vFuv;
        varying float vTwy;
        float twGlass = 0.0;
        float twPane = 0.5;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float code = floor(vFuv.z + 0.5);
          vec2 uv = vFuv.xy;
          float isSt = step(-0.5, code);
          float st = max(code, 0.0);
          float layer = mix(${FACADE.PLAIN - 1}.0 - code, st * 2.0 + step(uv.y, 0.9999), isSt);
          vec2 guv = vec2(uv.x, -uv.y);
          uv.y = mix(uv.y, max(uv.y, 0.02), isSt);      // (below the ground floor the wall goes on as its foot does, or the sign over the shop windows would come again there)
          vec4 ft = textureGrad(twFacade, vec3(uv.x, 1.0 - fract(uv.y), layer), dFdx(guv), dFdy(guv));
          vec4 fx = twFx[int(st)];
          float gk = clamp(ft.a * 2.0 - 1.0, 0.0, 1.0) * isSt;
          vec3 tint = diffuseColor.rgb;
          vec3 wall = ft.rgb * mix(vec3(1.0), tint, clamp(1.0 - ft.a * 2.0, 0.0, 1.0));
          vec3 gl = ft.rgb * mix(vec3(1.0), tint, fx.w);
          #ifndef TW_LOW
            vec2 cell = floor(vec2(uv.x * fx.x, uv.y));
            float fh = fract(sin(dot(cell + st * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
            float fh2 = fract(fh * 91.37);
            gl *= 0.88 + 0.24 * fh;
            float lvl = fx.z > 0.5 ? 0.0 : 0.3 + 0.55 * fract(fh2 * 13.7);
            float bl = step(fh2, fx.y) * step(lvl, fract(uv.y)) * step(1.0, uv.y);
            gl = mix(gl, vec3(0.62, 0.60, 0.54) * (0.8 + 0.35 * fh), bl * 0.85);
            twGlass = gk * (1.0 - 0.6 * bl);
            twPane = fh;
          #else
            gl = mix(gl, vec3(0.34, 0.5, 0.68), 0.38);
          #endif
          diffuseColor.rgb = mix(wall, gl, gk);
        }`)
      .replace('#include <opaque_fragment>', `
        #ifndef TW_LOW
        {
          vec3 twV = normalize(vViewPosition);
          vec3 twR = inverseTransformDirection(reflect(-twV, normal), viewMatrix);
          float twF = pow(1.0 - clamp(dot(twV, normal), 0.0, 1.0), 4.0);
          float twUp = twR.y + (twPane - 0.5) * 0.10;
          vec3 twSky = mix(vec3(0.60, 0.74, 0.86), vec3(0.17, 0.42, 0.80), clamp(twUp * 1.3, 0.0, 1.0));
          vec3 twEnv = mix(vec3(0.17, 0.18, 0.20), twSky, smoothstep(-0.03, 0.3, twUp + vTwy * 0.006));
          outgoingLight = mix(outgoingLight, twEnv * (0.93 + 0.14 * twPane), twGlass * (0.26 + 0.56 * twF));
        }
        #endif
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'tw-building';
}
// WebGL1 (no array textures): flat tinted walls with a simple window grid
function patchBuildingBasic(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fuv;\nvarying vec3 vFuv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuv = fuv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFuv;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vFuv.z > -0.5) {
          vec2 ff = fract(vFuv.xy);
          float w = step(0.18, ff.x) * step(ff.x, 0.82) * step(0.3, ff.y) * step(ff.y, 0.76);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.15, 0.20), w);
        }`);
  };
  mat.customProgramCacheKey = () => 'tw-building-basic';
}

// Water: murky green to blue by kind (vertex colours), a sky reflection that grows towards the horizon and, below the angle
// at which the opposite bank stands (attribute lr: 50 × its tangent), the dark image of that bank instead of the sky.
function patchWater(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterTime; sh.uniforms.uRip = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lr;\nvarying vec2 vWp;\nvarying float vHz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position.xz + mod(vec2(modelMatrix[3].x, modelMatrix[3].z), 64.0);\nvHz = lr * 0.02;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform sampler2D uRip;\nvarying vec2 vWp;\nvarying float vHz;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 rp = vWp * 0.015625;
        vec2 rip = texture2D(uRip, rp * 9.0 + uTime * vec2(0.019, 0.012)).xy + texture2D(uRip, vec2(rp.x * 7.0 + rp.y * 16.0, rp.y * 7.0 - rp.x * 16.0) - uTime * vec2(0.031, -0.017)).xy - 1.0039;
        normal = normalize(normal + (viewMatrix * vec4(rip.x, 0.0, rip.y, 0.0)).xyz * 0.11);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.93 + 0.28 * (texture2D(uRip, vWp * 0.03125 + uTime * 0.002).x - 0.5);`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 wv = normalize(vViewPosition);
          vec3 wr = inverseTransformDirection(reflect(-wv, normal), viewMatrix);
          float wf = 0.03 + 0.9 * pow(1.0 - clamp(dot(wv, normal), 0.0, 1.0), 4.0);
          float wu = max(wr.y, 0.0), wt = wu / max(length(wr.xz), 0.001);
          vec3 ws = mix(mix(vec3(0.60, 0.73, 0.83), vec3(0.16, 0.43, 0.82), smoothstep(0.0, 0.4, wu)), vec3(0.03, 0.19, 0.62), smoothstep(0.4, 1.0, wu));
          vec3 wb = vec3(0.085, 0.095, 0.075);
          outgoingLight = mix(outgoingLight, mix(wb, ws, smoothstep(vHz * 0.75, vHz * 1.25 + 0.015, wt)), wf);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'tw-water';
}
// The ground of a cell that is open somewhere: the same material with the cell's mask (js/opening.js). What lies inside an
// opening is left out; on an antialiased screen its edge is as smooth as any other (the share of the pixel that belongs to
// the ground decides how many of its samples are drawn).
function patchCut(mat, soft) {
  const cut = mat.cut = { tex: { value: null }, map: { value: new THREE.Vector4() } }, base = mat.onBeforeCompile, key = mat.customProgramCacheKey() + '-cut';
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.uniforms.twCut = cut.tex; sh.uniforms.twCutMap = cut.map;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 twCutMap;\nvarying vec2 vCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = position.xz * twCutMap.xy + twCutMap.zw;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D twCut;\nvarying vec2 vCut;')
      .replace('#include <color_fragment>', `{                                       // (2 cm over the edge)
          float cd = (texture2D(twCut, vCut).r * 255.0 - 128.0) * ${(CUT_RANGE / 127).toFixed(7)} + 0.02;
          ${soft ? 'diffuseColor.a = clamp(cd / max(fwidth(cd), 0.0005) + 0.5, 0.0, 1.0);\n          if (diffuseColor.a < 0.02) discard;' : 'if (cd < 0.0) discard;'}
        }
        #include <color_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  mat.alphaToCoverage = soft;
}
// ---------------------------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------------------------
const srgb = (v) => Math.round(255 * (v < 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
/** A stack of tiles that repeat. `px`: the one pixel (RGBA) of every layer it consists of until it is painted. */
function stack(px, renderer) {
  const t = new THREE.DataArrayTexture(Uint8Array.from(px), 1, 1, px.length / 4);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  let aniso = 1;
  try { aniso = renderer.capabilities.getMaxAnisotropy(); } catch (e) { /* keep 1 */ }
  t.anisotropy = Math.max(1, Math.min(4, aniso));
  t.needsUpdate = true;
  return t;
}
// a painted set takes the place of what stood in for it; it goes to the graphics card at once, not with the first picture
function hang(t, set, renderer) {
  t.dispose();
  t.image = t.isDataArrayTexture ? { data: set.data, width: set.size, height: set.size, depth: set.layers } : { data: set.data, width: set.size, height: set.size };
  t.needsUpdate = true;
  t.onUpdate = () => { t.onUpdate = null; t.image.data = null; };      // (29 MB that nobody reads once they are on the graphics card; when its context is lost the page is loaded anew: js/main.js)
  try { renderer.initTexture(t); } catch (e) { /* (then with the first picture) */ }
}
// Paints the sets and hands them over one by one: on('ground' | 'ripples' | 'facade', set); in the worker of js/helper.js where there
// is one, else in small steps on this thread. Resolves when all are there.
async function paint(names, on) {
  const rest = () => new Promise((r) => setTimeout(r, 0)), left = [];
  const there = names.map((name) => asked({ set: name }).then((set) => { if (set) on(name, set); else left.push(name); }));
  await Promise.all(there);
  if (!left.length) return;
  const T = await import('./textures.js?v=12');
  for (const name of left) {
    const g = T.SETS[name]();
    let r, t0 = performance.now();
    while (!(r = g.next()).done) if (performance.now() - t0 > 6) { await rest(); t0 = performance.now(); }
    on(name, r.value);
    await rest();
  }
}
let painted = null;
/** Resolves when the textures are on the graphics card. It never rejects: without them everything keeps its average colour. */
export const texturesReady = () => painted || Promise.resolve();

/** Create the shared textures and materials once. `renderer` is used to detect WebGL2 support. */
export function initMeshers(renderer) {
  if (M) return M;
  let webgl2 = true;
  try { webgl2 = !!renderer.capabilities.isWebGL2; } catch (e) { /* keep */ }
  setupSurfaces(webgl2);
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const elevated = new THREE.MeshLambertMaterial({ vertexColors: true });
  const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  const building = new THREE.MeshLambertMaterial({ vertexColors: true });
  let groundTex = null, facadeTex = null;
  if (TEXTURED) {
    groundTex = stack([].concat(...GROUND_AVG.map((c, i) => [srgb(c[0]), srgb(c[1]), srgb(c[2]), i === GROUND.ASPHALT ? 128 : 255])), renderer);
    facadeTex = stack([].concat(...Array.from({ length: FACADE.COUNT }, () => [238, 236, 231, 0])), renderer);
    facadeTex.wrapT = THREE.ClampToEdgeWrapping; // storeys are stacked in the shader: no bleeding between a tile's top and bottom
    patchGround(flat, groundTex); patchGround(elevated, groundTex); patchGround(ground, groundTex);
    patchBuilding(building, facadeTex);
  } else { patchBuildingBasic(building); patchLayers(flat, 'tw-layers'); patchLayers(ground, 'tw-layers'); patchLayers(elevated, 'tw-layers'); }
  const water = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x30363c, shininess: 120 }), rip = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  rip.wrapS = rip.wrapT = THREE.RepeatWrapping; rip.magFilter = THREE.LinearFilter; rip.minFilter = THREE.LinearMipmapLinearFilter; rip.generateMipmaps = true; rip.needsUpdate = true;
  patchWater(water, rip);
  let soft = false;
  try { soft = TEXTURED && !!renderer.getContext().getContextAttributes().antialias; } catch (e) { /* hard edges */ }

  // (cuts: the materials of cells with an opening, spare: those of them that no cell uses at the moment)
  M = { flat, elevated, ground, water, building, groundTex, facadeTex, low: null, textured: TEXTURED, soft, cuts: [], spare: [] };
  applyQuality();
  painted = paint(TEXTURED ? ['ground', 'facade', 'ripples'] : ['ripples'], (name, set) => {
    hang(name === 'ground' ? groundTex : name === 'facade' ? facadeTex : rip, set, renderer);
    if (name === 'ground') {
      const off = (a, b) => a.some((c, i) => c.some((v, k) => Math.abs(v - b[i][k]) > 0.02 * b[i][k]));
      if (off(set.avg, GROUND_AVG) || off(set.bandAvg, BAND_AVG)) console.warn('[meshers] the ground textures are not of the colour the cells were made for (js/surfaces.js: GROUND_AVG)');
    }
  }).catch((e) => { console.warn('[meshers] no textures', e); });
  return M;
}
// low quality drops the per-pane glass work, the sky reflection and the large-scale ground variation
function applyQuality() {
  const low = CONFIG.quality === 'low';
  if (!M || M.low === low) return;
  M.low = low;
  for (const mat of [M.flat, M.elevated, M.ground, M.building, ...M.cuts]) {
    mat.defines = mat.defines || {};
    if (low) mat.defines.TW_LOW = ''; else delete mat.defines.TW_LOW;
    mat.needsUpdate = true;
  }
}
/** Per-frame material upkeep (water ripples, quality switch). */
export function updateMaterials(timeSec) { waterTime.value = timeSec % 3600; applyQuality(); }

// ---------------------------------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------------------------------
// The material for the ground and the roads of a cell that is open somewhere. Materials of cells that are gone are used again, so
// the shader is compiled once.
function newCut() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (TEXTURED) patchGround(mat, M.groundTex); else patchLayers(mat, 'tw-layers');
  patchCut(mat, M.soft);
  if (M.low) mat.defines = { TW_LOW: '' };
  M.cuts.push(mat);
  return mat;
}
/** Everything a cell may be drawn with (for js/programs.js). */
export function cellMaterials() {
  if (!M.cuts.length) M.spare.push(newCut());
  return [M.ground, M.flat, M.elevated, M.building, M.cuts[0], M.water];
}
function cutMaterial(mask) {
  const mat = M.spare.pop() || newCut();
  const tex = new THREE.DataTexture(mask.data, CUT_SIZE, CUT_SIZE, TEXTURED ? THREE.RedFormat : THREE.LuminanceFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = TEXTURED ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; tex.generateMipmaps = TEXTURED;
  tex.anisotropy = M.groundTex ? M.groundTex.anisotropy : 1; tex.needsUpdate = true;
  tex.onUpdate = () => { tex.onUpdate = null; tex.image.data = null; };      // (as with the painted sets: nobody reads it here)
  mat.cut.tex.value = tex;
  mat.cut.map.value.set(mask.map[0], mask.map[1], mask.map[2], mask.map[3]);
  return mat;
}
// the attributes a mesh may have: [numbers per vertex, are they fractions of the type's largest value]
const ATTRS = { position: [3, false], normal: [3, true], color: [3, true], fuv: [3, false], mt: [1, false], tuv: [2, false], lr: [1, false] };
// The arrays of a cell are let go as soon as the graphics card has them: nothing on this side reads them again (a cell is never changed but in
// the order of its triangles, and never drawn after its geometry was disposed of; a lost context loads the page anew). Until a mesh is in view
// for the first time its arrays are here, afterwards they are there: once in memory, not twice.
const NOTHING = new Map();
function letGo() { const T = this.array.constructor; if (!NOTHING.has(T)) NOTHING.set(T, new T(0)); this.array = NOTHING.get(T); }
// A large mesh (js/cellmesh.js: byQuarters) is several to the renderer, one for each quarter of the cell and one for the roofs at its head, and so
// is what is for near by only, square by square (js/wallfaces.js: byQuads): what is not in view is left out. They share all arrays.
// → a mesh that draws n indices of m from `from` on, B[o…]: the sphere around them
export function piece(m, from, n, B, o, what = '') {
  const G = m.geometry, g = new THREE.BufferGeometry();
  for (const k in G.attributes) g.setAttribute(k, G.attributes[k]);
  g.setIndex(G.index); g.setDrawRange(from, n); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(B[o], B[o + 1], B[o + 2]), B[o + 3]);
  const p = new THREE.Mesh(g, m.material), u = m.userData;
  p.matrixAutoUpdate = false; p.receiveShadow = m.receiveShadow; p.castShadow = m.castShadow; p.renderOrder = m.renderOrder; p.name = m.name + what;
  p.matrixWorld.copy(m.matrixWorld); m.parent.add(p); (u.pieces || (u.pieces = [])).push(p);
  return p;
}
/** Makes the meshes of a finished cell of cell.meshes = [{ name, mat, receive, cast, order, a: arrays }] and cell.mask, in cell.group. */
export function mountCell(cell, renderer) {
  initMeshers(renderer);
  const group = cell.group = new THREE.Group();
  group.position.set((cell.x0 + cell.x1) / 2, 0, (cell.z0 + cell.z1) / 2);
  group.matrixAutoUpdate = false; group.updateMatrix();
  group.name = 'cell ' + cell.gx + ',' + cell.gy;
  cell.cutMat = cell.mask ? cutMaterial(cell.mask) : null;
  const MATS = { ground: M.ground, flat: M.flat, cut: cell.cutMat, elevated: M.elevated, water: M.water, building: M.building };
  cell.meshes = cell.meshes.map((o) => {
    const g = new THREE.BufferGeometry(), a = o.a;
    for (const k in ATTRS) if (a[k]) g.setAttribute(k, new THREE.BufferAttribute(a[k], ATTRS[k][0], ATTRS[k][1]).onUpload(letGo));
    g.setIndex(new THREE.BufferAttribute(a.index, 1));
    if (!o.roofEnd && o.name !== 'buildings') g.index.onUpload(letGo);      // (the order of the others changes: js/structures.js, applyHiddenBuildings)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(a.sphere[0], a.sphere[1], a.sphere[2]), a.sphere[3]);
    const m = new THREE.Mesh(g, MATS[o.mat]);
    m.matrixAutoUpdate = false;
    m.receiveShadow = o.receive; m.castShadow = o.cast; m.renderOrder = o.order; m.name = o.name;
    if (o.near) m.userData.near = o.near;          // (from there on: what is drawn from near by only, js/structures.js)
    if (o.quads) { m.userData.quads = o.quads; m.userData.quadB = o.quadB; }       // (its last part square by square: js/wallfaces.js)
    if (o.roofEnd) { m.userData.roofs = o.roofs; m.userData.roofEnd = o.roofEnd; }      // (at its head: roofs over platforms, left out where a real model holds one)
    group.add(m);
    if (o.split) {
      const P = o.split; m.visible = false;       // (nothing is left for the mesh itself to draw)
      // (what is in view is drawn also beyond the end of the haze: it covers clouds, pale towers and far bridges, and with smoothed edges a deck seen edge-on is not quite lost in it)
      for (let q = 0; q < P.length; q += 11) piece(m, P[q], P[q + 1], P, q + 2);
      if (o.roofEnd) m.userData.roofMesh = piece(m, 0, o.roofEnd, o.roofB, 0, ' roofs');
    } else if (o.near) g.setDrawRange(0, o.near);
    return m;
  });
  cell.bldMesh = cell.meshes.find((m) => m.name === 'buildings') || null;
  cell.mask = null;
}

/**
 * Show / hide individual buildings of a built cell according to their `hidden` flag (set where a real PLATEAU model
 * stands in for the generated one). A hidden building's triangles are collapsed in the index buffer; the footprint
 * data of the cell (collision, minimap, props) is untouched.
 */
export function applyHiddenBuildings(cell) {
  const mesh = cell.bldMesh;
  if (!mesh) return 0;
  const idx = mesh.geometry.index, arr = idx.array, bs = cell.buildings;
  let changed = 0;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i], hide = !!b.hidden;
    if (hide === !!b._hid || b._i1 === b._i0) { b._hid = hide; continue; }
    if (!cell._bIdx) cell._bIdx = arr.slice();
    if (hide) arr.fill(0, b._i0, b._i1); else arr.set(cell._bIdx.subarray(b._i0, b._i1), b._i0);
    b._hid = hide; changed++;
  }
  if (changed) idx.needsUpdate = true;
  return changed;
}
/** The shared facade material of generated buildings (attributes: position, normal, color, fuv). */
export function buildingMaterial() { return M ? M.building : null; }
/** Facade tables for js/plateauworker.js, which lays the same facades over real models that carry no photo texture. */
export function facadeSpec() {
  return { S: STYLE, dim: STYLE_DIM, tints: STYLE_TINTS, roofFlat: ROOF_FLAT, roofTile: ROOF_TILE, soffit: ROOF_BOTTOM,
    plain: PLAIN_PERIOD, roofFlatP: ROOF_FLAT_PERIOD, roofTileP: ROOF_TILE_PERIOD };
}

/** Dispose the meshes of a cell (materials and textures are shared). */
export function disposeCellMeshes(cell) {
  const meshes = cell.meshes;
  if (!meshes) return;
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    if (m.parent) m.parent.remove(m);
    for (const p of m.userData.pieces || []) { if (p.parent) p.parent.remove(p); p.geometry.dispose(); }
    m.geometry.dispose();
  }
  cell.meshes = null; cell.bldMesh = null; cell._bIdx = null;
  if (cell.cutMat) { const t = cell.cutMat.cut.tex; if (t.value) t.value.dispose(); t.value = null; M.spare.push(cell.cutMat); cell.cutMat = null; }
}
