# Terraces: decks on buildings and over tracks that the map does not know as bridges

Makes `js/terracedata.js` (read by `js/terraces.js`): plazas whose surface in the laser survey lies metres over the ground of the game although one can walk there (新宿サザンテラス).
The paths inside point to the scratch folder they were written in: set them to yours. Python with numpy, scipy, shapely; one process at a time.

1. `tiles.py`: the map tiles with raised surfaces. `terr_run.sh` (`terr.py`, uses the output of `rast.mjs`, the ground of the game as a grid): surfaces over the ground of the game, 711 in 338 tiles.
2. `regs.py`: one file of all of them.
3. `touch2.mjs`: which of them meet a deck or a stair that one can walk on (kept: at least 4 places of the outline at a deck, or 2 at a stair). What nobody can reach is no terrace of the game but a roof
   (サンシャインシティ, 新宿 (-6116,-978), 汐留 (-717,2082): no contact at all).
4. `mkterr2.py regs.json touch2.jsonl out.js`: the file for the game. `ter2.py`: a picture of one of them.
