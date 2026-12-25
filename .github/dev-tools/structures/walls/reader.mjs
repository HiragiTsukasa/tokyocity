// loads the readers of the game (js/walldata.js, wallground.js, stationdata.js), wherever these scripts lie: beside out/js of the work folder or in .github/dev-tools of the repository
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), dir = [process.env.WALLS_JS, '../js', '../../js', '../../../../js', '../out/js'].filter(Boolean).map((d) => path.resolve(here, d)).find((d) => fs.existsSync(d + '/walldata.js'));
if (!dir) throw new Error('js/walldata.js not found; set WALLS_JS'); for (const f of ['walldata.js', 'wallground.js', 'stationdata.js']) if (fs.existsSync(`${dir}/${f}`)) await import(pathToFileURL(`${dir}/${f}`));
