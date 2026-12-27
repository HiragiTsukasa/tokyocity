// Global tuning constants and quality presets.
// The world is at true scale: one in-game metre is one real metre, so every distance below is a real distance.
// detail: how near (m) railings, steps and fittings are drawn. skyline: how high over the horizon a far tower must rise to be drawn (its height by its distance).
// Cells (≈ 248 m, see CELLS) are meshed up to viewRadius + 48 m, so fogFar stays inside that ring and nothing pops in.
export const QUALITY = {
  low:  { viewRadius: 280, fogNear: 165, fogFar: 325, shadow: false, shadowSize: 1024, pixelRatioMax: 1.5, cars: 10, peds: 12, propDensity: 0.5, detail: 40, skyline: 0.02 },
  mid:  { viewRadius: 380, fogNear: 225, fogFar: 425, shadow: true,  shadowSize: 1024, pixelRatioMax: 2.0, cars: 18, peds: 22, propDensity: 0.8, detail: 55, skyline: 0.013 },
  high: { viewRadius: 520, fogNear: 310, fogFar: 565, shadow: true,  shadowSize: 2048, pixelRatioMax: 2.5, cars: 28, peds: 36, propDensity: 1.0, detail: 70, skyline: 0.011 },
};
// WORLD_SCALE is the horizontal scale of the whole map (in-game metres per real metre). The shipped value is 1: real
// distances, real road widths, real building heights. The single-constant mechanism is kept for experiments: a value
// below 1 compresses the layout while people, cars and props keep their size, and road widths and building heights
// then shrink by only √WORLD_SCALE. js/geo.js and the tile worker (init message) both read it from here.
const WORLD_SCALE = 1;
export const CONFIG = {
  WORLD_SCALE,
  WIDTH_SCALE: Math.sqrt(WORLD_SCALE),   // road / sidewalk / track widths (1 at true scale)
  HEIGHT_SCALE: Math.sqrt(WORLD_SCALE),  // building heights (1 at true scale)
  CELLS: 8,                 // cells per z14 tile side (a tile is ≈ 1987 m wide at Tokyo → ≈ 248 m cells)
  WALK: 1.4, RUN: 4.2,      // m/s
  PLAYER_RADIUS: 0.35,
  STATION_RADIUS: 100,      // m, boarding / discovery distance around a station's map point
  STATION_LINE_EXTRA: 15,   // … plus this much per additional line (hub stations are large)
  LANDMARK_RADIUS: 130,     // m, a landmark counts as visited within this distance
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
