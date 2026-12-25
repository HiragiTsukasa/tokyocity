# fix-ground — progress log (fixes of the review of items 3-4: the ground under streets and pavements)

Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground` (branch `wt-fix-ground`, never pushed under that name; pushes go to
`claude/dazzling-albattani-mkq9ta`, fast-forward only). Started from c2b7037 on 2026-12-25 04:24 UTC.
Files: js/streets.js (new), js/world.js (`_bedOf`, `_trackBeds`, `_atGrade`), js/lattice.js, js/drape.js, js/opening.js (one line).
Outside of my files, small: js/tileworker.js (corridor pass of divided roads), js/meshers.js (one line of the ground shader),
js/plateau.js (a comment), README.md (three passages of 地形).
Scratch: `/tmp/claude-0/s/543019230490/scratchpad/fg/{base,snap,tools,out,shots}` (base = frozen c2b7037 for the numbers "before").

## The rule (js/streets.js)

A street is level across up to its own edge: carriageway and pavements lie at the height of the centre line (mean of ±8 m, on wide streets
the middle one of three lines), and the ground for one smallest block beyond. Behind that the ground is the data; what differs by no more
than its noise (0.35 … 1.1 m) is evened out, all else begins at once, as a bank that rises or falls evenly over its first 3 m. Where footprints overlap (the drawn widths are estimates):
carriageway before pavement before rim, surface street before ramp / cutting / expressway, and among equals the height nearer to the data.
- Ramps to a tunnel (map layer below 0, or up to 200 m from a mouth) that leave no room for a bank (gap to the street below 2 … 6 m) and lie
  in a trench are raised to that street, evenly along their length, both carriageways of an underpass alike. Until item 5.
- Below a bridge, railway or expressway a street goes on as it comes and goes (only taken down, never up; up to 90 m); of two carriageways
  side by side the one the data shows low decides. The last 14 m before a tunnel mouth and the last 12 m before a bridge stay on the line on
  which the street comes. A street is never measured beyond the bridge it ends at, also through short pieces before it (`b0`, `b1`), and its
  approach goes before the pavement (not the carriageway) of what passes below.
- Tracks move the ground inside a street only at a crossing at grade; a railway bridge is never one (`_atGrade`).

Blocks: the small blocks at such edges are divided to 3.9 / 1.9 m (`Streets.divide` → js/lattice.js `latticeSteps(…, divide)`), every block
has the diagonal that fits (`Lattice.dg`). All of it is a pure function of the place, and no cell looks further than its eight neighbours
(that is why ramps end at 200 m): `fg/tools/border.mjs` compares the ground of neighbouring cells along every border (0 differences wanted).

## Decisions

- One street level instead of zones of 8 + 8 m: a zone wider than the street takes the neighbour's height away; a zone as wide as the street
  needs blocks smaller than 7.75 m at the edge (cost below).
- No walls (as js/beds.js has at tracks) but steep grass banks: a wall needs the real retaining walls, which come with item 5.
- The bank is spread over 3 m (SLOPE), not put between one node and the next: the step ran from node to node and stood as a row of green
  teeth beside every street that does not run along the grid (`wave_off.mjs`, 2 m beyond the edge, two tiles, bends > 0.3 / > 0.6 / > 1 m
  that the data has not: before all of this 5,670 / 2,063 / 674 m, with the step 11,247 / 4,130 / 1,436 m, spread 3,156 / 357 / 165 m).
- Filled ramps only where the drawn widths leave no room: elsewhere the data shows a cutting and the cutting stays.
- js/tileworker.js widened the halves of a divided road over ramps and frontage roads of their own direction; now up to the middle between.
- Steep ground is textured from above: the mapping for walls (normal × position) drew rings on it, because its normals turn within a face.

- A footprint ends round, with its half width as the radius, but never beyond the end of a bridge, whichever piece of the street it belongs to (`far0`, `far1` in `_trace`). Before, a wide street cut into short
  pieces reached past the abutment and filled the cutting below: 旧山手通り (−6356.7, 3375.6), seen only when ce51130 brought the street below it to the surface; that street is level at 26.6 m now, as in the 1 m
  data. `Streets.levelAt` (fix-tracks) has the same round ends and is not changed; it only matters for a railway right beside the end of a street's bridge.
- Tried and dropped: neither of two parallel one-way carriageways is drawn beyond the middle between their centre lines (a pass before the corridor pass of js/tileworker.js). `roll.mjs` > 20 %: 628 → 445 m,
  `cross.mjs` better in all five tiles, but it changes the width of 22.7 of 571 km of streets, some wrongly (山手通り beside the ramps of the 中央環状線 10.2 → 5.4 m, one lane), and 職安通り hardly gains
  (154 → 131 m), because the lines of the map lie 1 to 2 m off the real step. The real road edges are the way (open-issues.md, 10 a).

## Numbers (before = c2b7037, after = 9625713; programs of the reviewer unless said otherwise)

| | before | after |
|---|---|---|
| `cross.mjs`, 13 tiles, 400 km of main streets: cross slope > 10 / 20 / 30 % | 6,852 / 2,832 / 1,348 m | 896 / 308 / 168 m |
| … humps and dips > 0.8 m within 24 m that the data has not | 1,872 m | 56 m |
| … open ways below ground level tilted > 10 % | 836 m | 36 m |
| `wave.mjs`, 581 km of pavement: bends > 0.35 / > 0.6 m within 12 m that the data has not | 5,592 / 3,244 m | 1,104 / 438 m |
| … only where a pavement is drawn (`wave_real.mjs`, 430 km; after = efba84d) | 4,168 / 2,330 m | 628 / 216 m |
| `spikes.mjs`, 375,368 stations beside streets: false mounds > 1 m, > 2 m, false pits > 1 m | 1,479, 250, 1,933 | 630, 250, 392 |
| `sawdir.mjs`, steep ground in 4 directions: rms | 1.66 / 1.50 / 1.82 / 1.93 m | 1.01 / 0.89 / 1.40 / 1.37 m |
| `crest.mjs` 牛込濠, crest: rms, swing (data 0.33, 2.09) | 0.51, 2.75 m | 0.17, 1.65 m |
| `crest.mjs` 上野 中央通り, 3 m before the foot of the slope at UENO3153 (street 5.6 m): heights along it, rms | teeth 5.5 … 8.8 m every 11 m, 0.82 m | 5.6 … 7.5 m, one rise, 0.24 m |
| `wave_off.mjs` (mine), foot of the banks 2 m beyond streets, 6 tiles, 600 km: bends > 0.3 / 0.6 / 1 m that the data has not | 11,882 / 5,223 / 2,487 m | 7,463 / 1,461 / 782 m |
| … 6 m beyond | 27,663 / 13,718 / 6,737 m | 18,968 / 5,135 / 1,407 m |
| `ends.mjs` (mine), 234 ends of streets at bridges: road off its line by > 0.3 / 0.6 / 1.2 m | 46 / 33 / 21 | 15 / 6 / 5 |
| `kink.mjs` (mine), 278 km of lanes in 4 tiles: road below a car > 0.1 / 0.2 / 0.4 m off the line between its axles | 3,398 / 1,731 / 594 m | 717 / 224 / 59 m |
| `roll.mjs` (mine), 311 km of lanes of main streets in 5 tiles, a truck leans sideways by > 10 / 20 / 30 / 40 % | 7,674 / 3,558 / 2,343 / 1,785 m | 1,310 / 628 / 417 / 288 m |
| `below.mjs` (mine), 50 to 55 km of streets near bridges in 7 tiles, one side of the carriageway > 0.5 / 1 m above its middle | 1,816 / 1,164 m | 310 / 204 m |
| `veh.js`, wheels of cars against the drawn road at 奥多摩湖 / お台場 / 高尾山口 / 中目黒, worst (24 to 28 cars each, code of 7515936) | 0.76 / 0.87 / 0.43 / 0.21 m | 0.03 / 0.01 / 0.04 / 0.12 m |
| `fg.mjs` (mine), 188 streets at the 256 places of falseground.json: > 1 / 2 / 3 m above the true ground (40 are motorways on their own deck; after = efba84d) | 137 / 112 / 75 | 76 / 65 / 55 |
| `border.mjs` (mine), ground of neighbouring cells along their borders, 553,500 places | | 0 differ |

The mounds > 2 m that are left are not false: filled ramps (多摩センター 109, before 35), pavements that stand level above a lower street right beside them.

Cost: triangles of the ground per cell 679 → 1,137, blocks 295 → 469 (7 tiles, `cost.mjs`); main thread per cell (`stepms.mjs`, CPU time) 4.2 / 4.5 / 2.9 → 18.7 / 18.2 /
10.8 ms at 中目黒 / 多摩センター / 麹町, in steps (99 % below 11 ms, longest 16 ms as before). Whole scene (medium quality, phone screen, `tris.sh`): 東京駅 123,413 → 128,164
triangles, 渋谷 153,118 → 173,396, 多摩センター 194,446 → 216,000, 奥多摩 112,410 → 121,855; draw calls the same, JavaScript memory +1 … +8 MB.

Pictures (in `fg/shots`, before → after): 大坂橋 `osaka_base` → `osaka_v7`, 上野 `ueno_p_base` → `ueno_p_v8` (and `ueno_ob_v8`); the reviewer's in `rf/shots`, `rw/shots` → mine: `nakameguro_yamate_wave` →
`yamate_v5`, `tamacenter_wave` → `tama_v12` and `tama2_v5`, `kagurazaka_ushigome_moat` → `ushigome_v7`, `ichigaya_shinmitsuke` → `shinmitsuke_v5`, `ichi2_pave_side` → `pave_side_v5`, `ichi2_pave_walk` → `pave_walk_v4`,
`cross_shokuan_0/1` → `shokuan_v9`, `shokuan_ob_v12`; 山王 `sanno_v5`; 大久保通り `okubo_v9`; the street below 旧山手通り before and after the last fix `under_v10_v12`.

## For the others

- fix-tracks: what I had noted (the decks of the railway at 高尾山口 and over 清澄通り at street height) is gone with ce51130: 3 m and 5 m above the street now. The gap between two wall
  faces at the west abutment over 職安通り is closed as well (0d76261, picture `shokuan_ob_v12.png`). They use `Streets.levelAt` for the street below a track.
- fix-models: nothing open. fix-loading: README 地形 (three passages) is mine, the rest is theirs.

## Tools (in `fg/tools`, all Node programs take ROOT=<checkout>)

`base.sh`, `waves.sh <root> <tag>` run the reviewer's programs over all tiles; `snap.sh <tag>` freezes the checkout; `xs.mjs x,z half [step] [dir]` section with 1 m data,
`dbg.mjs x,z r` ways with their levels, `nodes.mjs` nodes, `along.mjs x,z r` ground along the ways, `off.mjs`, `ray.mjs` pixel of a picture → place, `under.mjs`, `fill.mjs`, `tilted.mjs`,
`border.mjs`, `pv.js <tag> <views>` pictures of the places of the findings, `boot3.js` boots. `roll.mjs name:lat,lon` lanes on which a car leans, `clus.py` their places, `fit.mjs` streets whose width
differs between two versions, `prof2.mjs x0,z0 x1,z1 [step]` profile along a line with the 1 m and 5 m data, `below.mjs name:lat,lon` bridge ends that stand in the streets below, `who.mjs x,z …` which ways claim a place and with what rank, `bv.py` road edges and widths in the survey's vector tile, `rv.js <area> --noshots --probe veh.js` the reviewer's car probe.
