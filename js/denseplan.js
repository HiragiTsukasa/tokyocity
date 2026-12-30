// The rooms on the ground floor of the dressed buildings (?dense=1): floor, walls, ceiling, furniture, panes and door leaves, and where one can stand.
// Pure calculation, the same in the worker (js/denseworker.js) and in node. Contract: .github/dev-notes/dense/INTERIORS.md
// A room is given in metres from `at` of its building (x east, z south) and above the lowest point of its model (y).
export const VERSION = 1;

/** What a corner is painted with (first number of `pat`). */
export const PAT = { plain: 0, shelves: 1, books: 2, bottles: 3, pictures: 4, tiles: 5, boards: 6, lamp: 7, lattice: 8, cloth: 9, cakes: 10, steps: 11 };
/** Where something is known from. */
export const FROM = { s: 0, p: 1, l: 2, m: 3, r: 4 };      // sign, photograph, photograph with low confidence, map, rule
/** Numbers of one door: x z (middle, on the front) · nx nz (outwards) · width height (clear) · ground (y of the pavement there) · run (length of the slope) · thick (front to polygon) · leaf (0 none, 1 slides, 2 drawn open) · from · 0 */
export const DOOR_N = 12;
/** Numbers of one solid thing: x z (middle) · ux uz (direction of its length) · half length, half width · top (y) · 0 */
export const SOLID_N = 8;
/** Numbers of one leaf: door · x z (direction it slides to) · way (m) */
export const LEAF_N = 4;

/** The rooms of these records (js/densemake.js: open) → [room, …], see the contract; a room that cannot be made is left out and named in `out.errors`. */
export function rooms(recs, low = false) { const out = []; out.errors = []; return out; }
/** One room: the unit number i of the record number k. */
export function room(rec, k, i, low = false) { return null; }
/** Height of the floor at x, z, slopes at the doors included; NaN outside the polygon and the openings of the doors. */
export function floorAt(R, x, z) { return NaN; }
/** Can somebody of radius r stand at x, z? (`way` metres in front of each door belong to it) */
export function free(R, x, z, r = 0.35, way = 0.9) { return false; }
/** Is x, z inside the polygon, at least `by` metres from its edges? */
export function inside(R, x, z, by = 0) { return false; }
