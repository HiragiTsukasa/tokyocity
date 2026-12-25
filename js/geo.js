// Coordinate helpers. World: in-game meters, +x east, -z north, origin at Tokyo Station.
// One real metre on the map is CONFIG.WORLD_SCALE in-game metres; the shipped scale is 1 (true scale), so world
// distances are real distances (local equirectangular projection around Tokyo Station).
import { CONFIG } from './config.js?v=6';
export const WORLD_SCALE = CONFIG.WORLD_SCALE;
export const LON0 = 139.7671, LAT0 = 35.6812;
export const TILE_Z = 14;
const N = 2 ** TILE_Z;
const D2R = Math.PI / 180;
// metres per degree at LAT0 on the GRS80 ellipsoid (radii of curvature in the prime vertical and in the meridian):
// 90,525.2 m per degree of longitude, 110,953.1 m per degree of latitude
const E2 = 0.00669438002290, SIN0 = Math.sin(LAT0 * D2R), W0 = Math.sqrt(1 - E2 * SIN0 * SIN0);
export const MX = 6378137 / W0 * Math.cos(LAT0 * D2R) * D2R * WORLD_SCALE;      // in-game metres per degree of longitude
export const MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D2R * WORLD_SCALE;      // in-game metres per degree of latitude

export function lonLatToWorld(lon, lat) { return { x: (lon - LON0) * MX, z: -(lat - LAT0) * MZ }; }
export function worldToLonLat(x, z) { return { lon: LON0 + x / MX, lat: LAT0 - z / MZ }; }

export function lonToTileX(lon) { return (lon + 180) / 360 * N; }
export function latToTileY(lat) { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N; }
export function tileXToLon(tx) { return tx / N * 360 - 180; }
export function tileYToLat(ty) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * ty / N))) / D2R; }

export function worldToTile(x, z) { const ll = worldToLonLat(x, z); return { tx: Math.floor(lonToTileX(ll.lon)), ty: Math.floor(latToTileY(ll.lat)) }; }
// px,py in tile units 0..4096 (may be fractional / outside for buffered features)
export function tilePointToWorld(tx, ty, px, py) { return lonLatToWorld(tileXToLon(tx + px / 4096), tileYToLat(ty + py / 4096)); }
// World rect of a tile: x0<x1 (west→east), z0<z1 (north→south)
export function tileBounds(tx, ty) {
  const a = lonLatToWorld(tileXToLon(tx), tileYToLat(ty)), b = lonLatToWorld(tileXToLon(tx + 1), tileYToLat(ty + 1));
  return { x0: a.x, z0: a.z, x1: b.x, z1: b.z };
}
