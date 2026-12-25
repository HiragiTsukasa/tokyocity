// defines globalThis.VQ ('v=5' …): the version query of the checkout under test, read from its index.html
const fs = require('fs'); const R = process.env.ROOT || process.env.WT || '/home/user/tokyocity';
try { globalThis.VQ = (/js\/main\.js\?(v=\d+)/.exec(fs.readFileSync(R + '/index.html', 'utf8')) || [])[1] || 'v=4'; } catch (e) { globalThis.VQ = 'v=4'; }
