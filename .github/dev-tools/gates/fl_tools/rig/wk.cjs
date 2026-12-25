// Load the pure functions of js/terrainworker.js into Node (the worker file itself, unmodified).
const fs = require('fs');
const src = fs.readFileSync((process.env.ROOT || '/home/user/tokyocity') + '/js/terrainworker.js', 'utf8');
const self = { postMessage() {} };
module.exports = new Function('self', 'performance', 'atob', src + '\n;return { parsePng, inflateZlib, unfilter, decodeExact, decodePng, rgbToHeights, upsample, fillVoids, CFG, selfTest, toRgb };')(self, performance, (s) => Buffer.from(s, 'base64').toString('latin1'));
