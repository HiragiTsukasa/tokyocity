// Global tuning constants and quality presets.
// Distances are in-game metres. With the layout compressed (WORLD_SCALE below) the same radius shows ≈ 1.7 × more of
// the real city than at true scale, so the radii are a little shorter than the old 1:1 ones and the load stays the same.
export const QUALITY = {
  low:  { viewRadius: 220, fogNear: 125, fogFar: 255, shadow: false, shadowSize: 1024, pixelRatioMax: 1.5, cars: 10, peds: 12, propDensity: 0.5 },
  mid:  { viewRadius: 290, fogNear: 170, fogFar: 335, shadow: true,  shadowSize: 1024, pixelRatioMax: 2.0, cars: 18, peds: 22, propDensity: 0.8 },
  high: { viewRadius: 400, fogNear: 240, fogFar: 455, shadow: true,  shadowSize: 2048, pixelRatioMax: 2.5, cars: 28, peds: 36, propDensity: 1.0 },
};
// WORLD_SCALE compresses the horizontal layout of the whole map (distances between places); people, cars and props keep
// their size. Road widths and building heights shrink by only √WORLD_SCALE so streets stay usable and the skyline keeps
// its proportions. 1 = true scale. js/geo.js and the tile worker (init message) both read it from here.
const WORLD_SCALE = 0.6;
export const CONFIG = {
  WORLD_SCALE,
  WIDTH_SCALE: Math.sqrt(WORLD_SCALE),   // road / sidewalk / track widths
  HEIGHT_SCALE: Math.sqrt(WORLD_SCALE),  // building heights
  CELLS: 6,                 // cells per z14 tile side (a tile is ≈ 1990 m × WORLD_SCALE wide → ≈ 200 m cells)
  WALK: 1.4, RUN: 4.2,      // m/s
  PLAYER_RADIUS: 0.35,
  STATION_RADIUS: 60,       // in-game m, boarding / discovery distance (≈ 100 m in reality)
  STATION_LINE_EXTRA: 9,    // … plus this much per additional line (hub stations are large)
  LANDMARK_RADIUS: 80,
  START: { lon: 139.76555, lat: 35.68140, stationId: 'tokyo' }, // Marunouchi side of Tokyo Station
  TILEJSON: 'https://tiles.openfreemap.org/planet',
  SAVE_KEY: 'tokyo-walk-v1',
  quality: 'mid',
  q: QUALITY.mid,
};
export function setQuality(name) { if (QUALITY[name]) { CONFIG.quality = name; CONFIG.q = QUALITY[name]; } }
export function defaultQuality() {
  const ua = navigator.userAgent;
  // iOS / iPadOS never report deviceMemory; every device that can run this handles 'mid' (sun shadows) easily
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua))) return 'mid';
  if (/Android/i.test(ua)) return (navigator.deviceMemory || 4) >= 4 ? 'mid' : 'low';
  return 'high';
}
