// Paints the generated textures (js/textures.js) away from the main thread. It gets { names } and answers { name, set } for each, the
// pixels handed over without a copy, or { error } as soon as something cannot be done here (js/meshers.js: paint then does it itself).
import { SETS } from './textures.js?v=5';
import { run } from './step.js?v=5';

self.onmessage = (e) => {
  try {
    for (const name of e.data.names) { const set = run(SETS[name]()); self.postMessage({ name, set }, [set.data.buffer]); }
  } catch (err) { self.postMessage({ error: String(err && err.message || err) }); }
};
