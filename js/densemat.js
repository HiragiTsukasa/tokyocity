// Dressed buildings (?dense=1): what they are drawn with. Three materials: the body (walls and large parts), the boards and screens, the small parts.
// Everything about the graphics card is here: which array becomes which attribute, the textures, the uniforms. js/dense.js only holds the results.
import * as THREE from '../lib/three.module.min.js';
import { SMALL_N } from './densemake.js?v=10';

/** What all these materials share, as uniforms. */
export const shared = {
  time: { value: 0 },        // s, for the screens; stands still with prefers-reduced-motion
  depthTo: { value: 60 },    // m, so far windows have depth
  roomTo: { value: 60 },     // m, so far there are rooms behind the glass
  src: { value: 0 },         // 1: tinted by where the look comes from (?densesrc=1)
};
let low = false;
const all = new Set();       // the materials that are in use

function material(kind, opts) {
  const mat = new THREE.MeshLambertMaterial(opts);
  mat.userData.fade = { value: 1 };
  mat.defines = low ? { TW_LOW: '' } : {};
  mat.customProgramCacheKey = () => 'tw-dense-' + kind;
  all.add(mat); mat.addEventListener('dispose', () => all.delete(mat));
  return mat;
}
const attr = (geo, name, array, n, norm) => geo.setAttribute(name, new THREE.BufferAttribute(array, n, !!norm));

/** The table of a tile as a texture without filtering: row = zone, js/densemake.js TEXELS wide. */
export function tableTexture(t) {
  const tex = new THREE.DataTexture(t.data, t.w, t.h, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}
/** The letters of a tile ({ w, h, data }, null: boards without any). */
export function letterTexture(L) {
  const tex = L ? new THREE.DataTexture(L.data, L.w, L.h, THREE.RedFormat) : new THREE.DataTexture(new Uint8Array(16), 4, 4, THREE.RedFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

/** The body of a tile → Mesh. dispose(mesh) gives everything back. */
export function bodyMesh(body, table) {
  const geo = new THREE.BufferGeometry();
  attr(geo, 'position', body.pos, 3); attr(geo, 'normal', body.nrm, 3, true); attr(geo, 'uv', body.uv, 2); attr(geo, 'twZone', body.zone, 1);
  const mat = material('body', { color: 0x9a9a98 });
  mat.userData.tex = tableTexture(table);
  return new THREE.Mesh(geo, mat);
}
/** Boards and screens of a tile → Mesh. */
export function boardMesh(b, letters) {
  const geo = new THREE.BufferGeometry();
  attr(geo, 'position', b.pos, 3); attr(geo, 'normal', b.nrm, 3, true); attr(geo, 'uv', b.uv, 2);
  attr(geo, 'twAt', b.at, 4); attr(geo, 'twFg', b.fg, 3); attr(geo, 'twBg', b.bg, 3); attr(geo, 'twKind', b.kind, 4);
  geo.setIndex(new THREE.BufferAttribute(b.index, 1));
  const mat = material('board', { color: 0x9a9a98, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mat.userData.tex = letterTexture(letters);
  return new THREE.Mesh(geo, mat);
}
/** One mesh with room for `cap` small parts, for all tiles together: mesh.userData.data takes SMALL_N numbers for each (at: x and z from mesh.position). */
export function smallMesh(cap) {
  const geo = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(1, 1, 1), data = new Float32Array(cap * SMALL_N);
  geo.setIndex(box.index); geo.setAttribute('position', box.attributes.position); geo.setAttribute('normal', box.attributes.normal);
  const buf = new THREE.InstancedInterleavedBuffer(data, SMALL_N); buf.setUsage(THREE.DynamicDrawUsage);
  for (const [name, n, at] of [['twAt', 3, 0], ['twTurn', 3, 3], ['twSize', 3, 6], ['twRgb', 3, 9], ['twWhat', 4, 12]]) geo.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, n, at));
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, material('small', { color: 0x9a9a98 }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.userData.data = data;
  return mesh;
}
/** The first n places of smallMesh have been written anew. */
export function smallFilled(mesh, n) {
  const buf = mesh.geometry.attributes.twAt.data;
  mesh.geometry.instanceCount = n; mesh.visible = false;      // (nothing is drawn yet: it needs the program that sets the boxes out)
  buf.clearUpdateRanges(); buf.addUpdateRange(0, n * SMALL_N); buf.needsUpdate = true;
}
export function dispose(mesh) {
  mesh.geometry.dispose();
  if (mesh.material.userData.tex) mesh.material.userData.tex.dispose();
  mesh.material.dispose();
}

/** 'low' | 'mid' | 'high', at the start and whenever it changes. */
export function setQuality(name) {
  low = name === 'low';
  shared.depthTo.value = shared.roomTo.value = low ? 0 : name === 'high' ? 100 : 60;
  for (const mat of all) if (('TW_LOW' in mat.defines) !== low) { if (low) mat.defines.TW_LOW = ''; else delete mat.defines.TW_LOW; mat.needsUpdate = true; }
}
/** One material of each kind, made once: their programs are prepared behind the title (js/programs.js). */
let made = null;
export const coming = () => made || (made = [material('body', {}), material('board', {}), material('small', {})]);
