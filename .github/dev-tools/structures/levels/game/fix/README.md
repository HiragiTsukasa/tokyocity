# Checks of the fix round (struct-fix-levels)

`env.sh` names the tree (`ROOT`), `snap.sh <name>` makes a copy of it that stays as it is while tests run. Set the paths to yours. `tw.cjs`, `h.mjs`: the harness, with the station data read the way the game reads them.

In Node, all with `<x,z> …` of a place:
- `air.mjs`: floors that carry a walker without anything drawn within 0.3 m. `void.mjs`: rays through the opened ground that meet nothing (holes with sky). `sunk.mjs`: a drawn road over the height where one walks.
- `step.mjs`, `stepall.sh`: steps of more than 0.3 m inside the surface of a road. `cols.mjs`: columns in the clear width of a way. `lifts.mjs`, `endcount.mjs`: shafts in flights; heads of stairs that meet nothing.
- `fl.mjs <x,z> <radius>`: flood of everything a walker reaches: tracks, expressways, falls, climbs, too low places; `TO=x,z` tells the way.
- `xpass.mjs`, `xpall.sh`, `xcmp.py a b`: crossings of ways, and the comparison of two runs. `dks.mjs`, `rds.mjs`, `dg.mjs`, `bl.mjs`, `ways.mjs`: what is there. `f10.mjs`: the passages that `stairUp` opens.

In the browser: `wk.js <out.jsonl> <places.json> from-to <walks> 0`: the real player walks stairs, decks and low ways both ways; `stuck.py` reads it. `pp.js cams.js <x:z> v:name:x:z:yaw:y c:name:…`: pictures.
`what.js`: the meshes over a point. `bnd.js`: what the cutting of real models does at a point. `boots.sh <snapshot> x:z …`: boots with their errors.
