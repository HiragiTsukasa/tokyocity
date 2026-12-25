// frame helpers (same numbers as js/geo.js of the game), z14 tiles
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
export const LON0 = 139.7671, LAT0 = 35.6812, D2R = Math.PI / 180, N14 = 16384;
const E2 = 0.00669438002290, S0 = Math.sin(LAT0 * D2R), W0 = Math.sqrt(1 - E2 * S0 * S0);
export const MX = 6378137 / W0 * Math.cos(LAT0 * D2R) * D2R, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D2R;
export const ll2w = (lon, lat) => [(lon - LON0) * MX, -(lat - LAT0) * MZ];
export const w2ll = (x, z) => [LON0 + x / MX, LAT0 - z / MZ];
export const tileOf = (x, z) => { const [lon, lat] = w2ll(x, z), r = lat * D2R; return [Math.floor((lon + 180) / 360 * N14), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N14)]; };
export const tileLon = tx => tx / N14 * 360 - 180;
export const tileLat = ty => Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / N14))) / D2R;
export const tileBox = (tx, ty) => { const a = ll2w(tileLon(tx), tileLat(ty)), b = ll2w(tileLon(tx + 1), tileLat(ty + 1)); return [a[0], a[1], b[0], b[1]]; };
// folders: STRUCT_SCRATCH = folder of the preparation (st-bridges, st-viaducts, st-levels, sd-levels, sd-walls), else the first folder above this file that holds st-levels, SHAPES_DIR = own folder with work/ and out/
const slash = p => p.replace(/\/*$/, '/');
function up() { let d = path.dirname(fileURLToPath(import.meta.url)); while (d !== '/' && !fs.existsSync(d + '/st-levels')) d = path.dirname(d); if (d === '/') throw new Error('set STRUCT_SCRATCH (folder with st-bridges, st-viaducts, st-levels, sd-levels, sd-walls)'); return d; }
export const ROOT = slash(process.env.STRUCT_SCRATCH || up()), ME = slash(process.env.SHAPES_DIR || ROOT + 'sd-shapes/');
