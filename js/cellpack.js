// The way of a finished map cell from its builder (js/cellbuilder.js) to the main thread (js/world.js). A cell is sent as plain objects:
// - the arrays of its meshes, its mask and its elevation data change hands (their buffers are transferred, nothing is copied)
// - all other typed arrays, many of them small and most of them parts of a map tile that stays with the builder, are copied into one
//   buffer that changes hands as well. What the main thread has to do for a cell is to read some hundred small objects
// - an object that is referred to from two places is one object on the other side, too (a deck and its area, a track and its way)
// - functions do not travel, nor do classes, but for the height surfaces (js/lattice.js)
// Where the builder runs on the main thread a cell goes the same way without the last step: it gets the same record either way.
import { Lattice } from './lattice.js?v=11';

// What the main thread gets of a cell (its fields: CellBuilder._makeCell). All else stays with the builder and is gone when the cell is.
const KEEP = ['key', 'id', 'tx', 'ty', 'cx', 'cy', 'gx', 'gy', 'x0', 'z0', 'x1', 'z1', 'ox', 'oz', 'tileRect', 'buildMs',
  'buildings', 'laned', 'roads', 'nodes', 'pois', 'places', 'green', 'landuse', 'areas', 'walks', 'junctionBoxes',
  'patches', 'patchesUp', 'stopLines', 'stopLinesUp', 'railCrossings', 'railCrossingsUp', 'fences', 'barriers', 'columns', 'plates',
  'water', 'waterBody', 'levels', 'covered', 'shores', 'decks', 'halls', 'stops', 'tracks', 'beds',
  'lat', 'dem', 'terrainQuality', 'demScore', 'settled', 'overMissing', '_col', '_fbb', '_cbb', 'meshes', 'mask', 'faces'];
// What stays there of the records in them: only the builder reads it (ways cut into parts, whole shore lines, drawing data of the surface).
const LOCAL = new Set(['parts', 'pr', 'carried', 'P', 'room', 'nrm', 'eb', 'ebn', 'free']);

/** The record of a cell for the main thread. Its mesh arrays are the builder's own: it is done with them. */
export function packCell(cell) {
  const o = {}, own = new Set();
  for (const k of KEEP) if (cell[k] !== undefined) o[k] = cell[k];
  // (of the opened ground: whether there is any, and what is walked on in it; of a deck: how wide its way is)
  if (o.beds) o.beds = { cut: !!cell.beds.cut, at: cell.beds.at || null };
  o.decks = cell.decks.map((d) => (d.rd ? Object.assign({}, d, { rd: { width: d.rd.width, di: d.rd.di, low: d.rd.lowPart } }) : d));
  for (const m of cell.meshes || []) for (const k in m.a) if (ArrayBuffer.isView(m.a[k])) own.add(m.a[k]);
  if (cell.mask) own.add(cell.mask.data);
  if (cell.faces) own.add(cell.faces.Q);
  if (cell.dem) own.add(cell.dem);
  return pack(o, own);
}
/**
 * Copies a graph of plain objects: { data, lats, transfer }. data is ready for postMessage(…, transfer), lats lists the height
 * surfaces in it (unpack turns them into such again). own: typed arrays that need not be copied.
 */
export function pack(root, own) {
  const seen = new Map(), fix = [], at = new Map(), lats = [], transfer = [];
  let bytes = 0;
  const value = (o, k, v) => {
    if (typeof v !== 'object' || v === null) { if (typeof v !== 'function') o[k] = v; return; }
    if (!ArrayBuffer.isView(v)) { o[k] = walk(v); return; }
    if (own && own.has(v)) { if (v.byteLength !== v.buffer.byteLength) v = v.slice(); o[k] = v; transfer.push(v.buffer); return; }
    if (!at.has(v)) { at.set(v, bytes); bytes += (v.byteLength + 7) & ~7; }
    o[k] = null; fix.push(o, k, v);
  };
  const walk = (v) => {
    let o = seen.get(v);
    if (o) return o;
    if (Array.isArray(v)) { seen.set(v, o = new Array(v.length)); for (let i = 0; i < v.length; i++) value(o, i, v[i]); return o; }
    if (v instanceof Map || v instanceof Set) throw new Error('a cell record holds a ' + v.constructor.name);
    seen.set(v, o = {});
    if (v instanceof Lattice) lats.push(o);
    for (const k in v) if (!LOCAL.has(k)) value(o, k, v[k]);
    return o;
  };
  const data = walk(root), pool = new ArrayBuffer(bytes);
  transfer.push(pool);
  const views = new Map();
  for (const [v, o] of at) { const c = new v.constructor(pool, o, v.length); c.set(v); views.set(v, c); }
  for (let i = 0; i < fix.length; i += 3) fix[i][fix[i + 1]] = views.get(fix[i + 2]);
  return { data, lats, transfer };
}
/** What pack() made, on the other side. */
export function unpack(m) {
  for (const l of m.lats) Object.setPrototypeOf(l, Lattice.prototype);
  return m.data;
}
