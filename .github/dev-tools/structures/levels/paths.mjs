// folders for the scripts here: STRUCT_SCRATCH (st-levels, sd-levels, ...) and TW_REPO, else found by looking upwards from this file; and the helpers for map tiles of the measuring stage
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const up = f => { let d = path.dirname(fileURLToPath(import.meta.url)); while (d !== '/' && !fs.existsSync(d + '/' + f)) d = path.dirname(d); return d === '/' ? null : d; };
export const ST = process.env.STRUCT_SCRATCH || up('sd-levels'), REPO = process.env.TW_REPO || up('js/geo.js') || (() => { throw new Error('set TW_REPO (the repository)'); })(); if (!ST) throw new Error('set STRUCT_SCRATCH (folder with st-levels, sd-levels)');
export const ME = ST + '/sd-levels/', WORK = ME + 'work/', DATA = ME + 'out/data/levels/';
