// Global tuning constants and quality presets.
export const QUALITY = {
  low:  { viewRadius: 260, fogNear: 150, fogFar: 300, shadow: false, shadowSize: 1024, pixelRatioMax: 1.5, cars: 10, peds: 12, propDensity: 0.5 },
  mid:  { viewRadius: 340, fogNear: 200, fogFar: 390, shadow: true,  shadowSize: 1024, pixelRatioMax: 2.0, cars: 18, peds: 22, propDensity: 0.8 },
  high: { viewRadius: 460, fogNear: 280, fogFar: 520, shadow: true,  shadowSize: 2048, pixelRatioMax: 2.5, cars: 28, peds: 36, propDensity: 1.0 },
};
export const CONFIG = {
  CELLS: 8,                 // cells per z14 tile side (~248 m each)
  WALK: 1.4, RUN: 4.2,      // m/s
  PLAYER_RADIUS: 0.35,
  STATION_RADIUS: 90,       // m, boarding / discovery distance
  LANDMARK_RADIUS: 120,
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
