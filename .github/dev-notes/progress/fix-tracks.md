# fix-tracks — hand-over log (railways, their fences and bridges, piers)

Started 2026-12-25 04:25 UTC on c2b7037. Go-ahead: `.github/dev-notes/decisions.md`. Checkout: scratchpad `wt/fix-tracks` (branch wt-fix-tracks,
pushed only to claude/dazzling-albattani-mkq9ta). Scratch tools, logs, pictures: scratchpad `fxt/{tools,out,shots}`.
Files: js/beds.js, js/tracks.js, js/meshers.js (tracks, decks, piers, portals), fences / levels in js/world.js, collision of new solid things.

| # | Finding | State |
|---|---|---|
| 1 | critical: fences on the streets below JR bridges | FIXED (numbers below) |
| 2 | major: expressway piers are not solid, one stands on a pavement | FIXED |
| 3 | major: JR bridge at chest height over 玉川通り (minimum clearance) | FIXED: at least 3.5 m free over every street, one rule |
| 4 | minor: 上野駅公園口 sinks into the bed of a track | FIXED as far as the bed goes (with js/streets.js of fix-ground); 1 m at the edge of the embankment is left, open-issues.md 13 |
| 5 | minor: black pane on the open track under 新見附橋 | FIXED |
| 6 | minor: slit in the west pavement of 日本橋 | FIXED |
| 7 | minor: tram ballast through 明治通り at 王子 | FIXED |
| 8 | minor: abrupt steps at low decks | steps are eased (js/player.js); the slab across the footway at お台場 is left, open-issues.md 14 |

## Log
- 04:50 **Fences (1).** Cause: `fenceOn` (js/beds.js) put a fence on the terrain — the street — wherever neither a deck nor a bed gave a height;
  that is every stretch where a street passes below a track that the map knows no deck for ("air"), and `_levels` closes the gap of the fence there
  because track and street are apart. Now the fence keeps to the level of its own track (`cell.beds.level`: the nearest track 2.3 m beside it, js/beds.js):
  where the ground is lower than that it stands up there on the edge of the bridge slab, where a street covers the track it is interrupted. The slab of
  such a stretch got the 0.4 m edge that decks have (js/meshers.js: RAIL_LIP), its ballast lies flat on it ('flat' pieces in cell.tracks, js/world.js).
  `World._fencePush`: a fence 1 m or more above the feet does not stop who passes below, and a caller that gives no height counts as somebody
  who walks there (floorY) — before, a fence on a bridge 6 m up stopped such callers (かえで通り, 明治通り, 旧大山街道).
  Survey in Node over the 39 map tiles of the reviewer's 48 places (`fxt/tools/crossall.sh <root> <tag>`, real steps of the player along every way across a
  track, centre and both pavements, 2,660 walks; `sum.py`): fences across a street that passes above / below 94 → 2, across paths 60 → 5; walks stopped by a
  fence on streets 111 → 27, on paths 65 → 19. Fences drawn 8,715 → 8,714 pieces, 329.7 → 329.6 km. What is left stands at tracks 0.3–1.6 m above a street (finding 3).
- 05:34 and 06:28 **Clearance (3).** Cause: the level of a track came from the ground around it alone; what passes below was not asked, so a track on a low bank or bridge ended
  up at the height of a man's chest, or counted as a level crossing. New step 3b in js/tracks.js (`_y3`): over a street the bed lies at least 3.5 m + 0.6 m of slab above the road, over a
  path 2.2 m + slab; the track rises over up to 105 m before it and comes down behind it, and keeps its height at real level crossings and below the bridges of streets.
  The street keeps its own height (js/streets.js `levelAt`). js/water.js `slab()`, `crossing()`: does a street pass below a railway bridge or cross at grade.
- 06:52 **Streets in "tunnels".** js/world.js `_through`: a street that the map has in a tunnel of up to 100 m but whose ground goes on level from mouth to mouth (玉川通り at 渋谷, 外堀通り at
  新橋, about 25 in the 39 tiles) is a street: drawn, walked and driven.
- 06:52 **Survey of all crossings** (`xall.sh <root> <tag>`, `xcmp.py`), before → after: streets with less than 3.5 m between road and track 248 → 0; paths with less than
  2.6 m 120 → 22; mapped railway bridges treated as level crossings 1,232 → 6. Gradients of 725 km of track: over 5 % 2.80 → 2.81 km, over 8 % 1,415 → 1,050 m,
  over 12 % 945 → 268 m, over 20 % 445 → 27 m (over 3 %: 13.9 → 23.7 km, the price of the lift). Against the heights measured for item 5: mean error 3.97 → 2.15 m.
  The six places of the review (`clear.mjs`): 玉川通り 1.13 → 3.45 m, (719.7,−3073.7) −1.54 → 3.50, (−5765.1,2432.6) 1.03 → 5.68, (1172.5,5503.7) 1.06 → 3.53,
  明治通り (−5837.3,2466.4) 0.35 → 4.55, 中央通り 上野 (692.7,−3369.6) 0.38 → 3.60.
  Too high by the rule, because the bank below has no mapped bridge: 王子 権現坂ガード (−2790,−8122) +2.8 m, 道灌山通り +2.6 m, 新大久保 (−6255,−2078) +3.3 m. Item 5 brings the real ones.
- 07:20 **The station above 玉川通り.** With the street open the model 13113:160#0 closed it: it leaves one edge of the street free and the map has no building there, so js/plateau.js took it for
  a wall. Lines of `_ways` have a sixth field now: a street under a cover is opened along the whole covered stretch. `fxt/tools/fm/blocked.mjs`: 渋谷 2 → 0 closed
  stretches of streets, 新宿 0, 秋葉原 1 as before (742.5,−2153.6).
- 07:20 **Piers (2).** js/meshers.js `buildDeck` looks for a place for every pier: never in a carriageway or on a track (ways of the 3×3 cells: `World._waysBy`), then the one that leaves at
  least 1.5 m (else 0.9 m) of the pavement free, up to 9 m along the deck; none is drawn where none is left. Every pier is a solid thing for the player, the camera, arrivals and props
  (`cell.columns`, `World._columnPush`). 11 tiles with expressways (`piers.mjs`), before → after: piers 2,782 → 2,822; in a carriageway 151 → 0; on a track 3 → 0;
  pavement closed 23 → 0; less than 0.5 m left 62 → 3; 0.5 to 0.9 m 108 → 5. In a building 70 → 48 (buildings of the neighbouring cell). At 吾妻橋 the pier stood at (2942.8,−3158.1).
  Not done: the pedestrians of js/traffic.js do not know the piers.
- 07:20 **Black pane (5)**: the round end of a street on a bridge counted as street in js/beds.js, so half a circle of ground (radius 8 m) covered the cutting beside the bridge. Ways that go
  over into a bridge end straight now (`cap`, js/world.js `_split`). **Steps (8)**: js/player.js `_ground` eases a step of the floor over about 0.2 s, like the kerb (what is steeper than 0.1 m + 80 % of the way walked in a frame).
- 07:35 **Slit (6)**: js/meshers.js `buildBend` also joins two pieces of a bridge that meet at an angle (carriageway, pavement, edge, underside, outer face). `top.mjs 656.9,-319.2,1.2,0.05`:
  open 443 → 344 of 2,401 samples, the rest is outside the bridge. **Tram (7)**: a tram with less than 5 m between the two carriageways beside it (js/beds.js MEDIAN) lies in the paving like
  one in the street. `trams.mjs`: paved 842 → 913 m at 王子, 536 → 831 早稲田, 813 → 1,164 町屋; no bed between two carriageways is left there.
- 07:50 **上野駅公園口 (4)**: `nodes.mjs`: the step that levels the ground beside a track (`_trackBeds`) moves no node of the plaza any more. Drawn minus data: (815,−3647) −1.43 → +0.23 m,
  (831,−3676) −1.48 → −0.98, (836,−3683) −1.79 → −1.12. What is left is the edge itself: see open-issues.md 13.
- 08:15 **Holes in the walls beside the railway bridges** (seen on the pictures of 職安通り, 大ガード and 新橋, not in the review; older than this stage, but wider since the streets lie at their own height): where the bed
  of the next track ends in the middle of a side piece of 4 m, its face was one triangle from the level of that bed down to the street, and the sky showed beside it. js/beds.js splits the side there
  (`beyond`, `alike`). `holes.mjs`, tiles 新大久保, 代々木, 有楽町, 駒込: 121 open places with 195 m² → 36 with 53 m² (before this stage 108 with 213 m²).
- **Street bot of the review at the 8 areas** (`pass_all.sh`, run on 2d891c2 and again on 2df0d40, 0 page errors): ALL PASS, both times the same. Stalled streets, review → now: 丸の内 0 → 0, 銀座 0 → 0, 西新宿 4 → 0, 歌舞伎町 7 → 0, 渋谷 9 → 2,
  世田谷 0 → 0, 八王子 2 → 0, 奥多摩 1 → 1.
- **Survey of the pushed state** (`crossall.sh`, same 39 tiles and walks, before → after): fences across a street that passes above or below 94 → 0, across a path 60 → 1 (新大久保 (−7619.9,−2766.2));
  fences on a level track closing a street 37 → 2, a path 36 → 15; walks stopped by a fence on streets 111 → 1 (王子 (−2268,−7594)), on paths 65 → 12; streets with less than 1.9 m
  below a track 56 → 0. Fences drawn 8,715 → 12,886 pieces, 329.7 → 357.6 km (they also stand on the slabs now). No fence beside an open track is gone (`fdump.mjs`, `fcmp2.py`, 8 tiles,
  a point every 2 m): of 42,649 points of the old fences all but 180 have a fence within 6 m; those 180 moved by 6 to 13 m to the top of the side of a cutting, which is wider now.

- 08:25 README.md (of fix-loading): five lines about railways, clearance and piers brought in line with the above.
- Pictures (scratchpad `fxt/shots`): `sheet_n5.png` before / after for 新見附橋, 日本橋, 吾妻橋, 王子; `sheet_n5b.png` 上野, お台場, 玉川通り; `sheet_n6.png` 大ガード, 飯田橋, 職安通り, 新橋; `zoom_n8.png` the closed walls.

- 08:30 Closed. What is left: open-issues.md 13 to 15.

## Scratch tools (scratchpad `fxt/tools`, `ROOT=<checkout>`)
`rig.mjs` builds the world of a map tile in Node with the real code. `cross.mjs` + `crossall.sh`, `sum.py`, `rest.py`: fences and walks. `xing.mjs` + `xall.sh`, `xcmp.py`: clearance, gradients.
`piers.mjs`: piers. `ports.mjs`: portal faces. `trams.mjs`: trams beside carriageways. `top.mjs`: holes in a bridge seen from above. `nodes.mjs`, `dgrid.mjs`, `what.mjs`, `along.mjs`, `clear.mjs`: ground
and tracks at a place. `pass3.js` + `pass_all.sh <tag>`: the street bot of the review; it FAILS above the allowed number (丸の内 0, 銀座 0, 西新宿 0, 歌舞伎町 0, 渋谷 3, 世田谷 0, 八王子 0, 奥多摩 1).
`br/views.js`, `br/xview.js`: pictures; `br/boot3.js`: three boots; `push.sh`: merge, check, boot, push. `snap.sh <name>`: copy of the committed state for long runs.

## For the release gate
- New modules must get the raised `?v=` like all others: js/streets.js, js/cutout.js.
- The street bot must fail above the numbers named above. Look at: 玉川通り at 渋谷 (−5873.7,2609.6), 外堀通り at 新橋 (−810,1517), 吾妻橋 (2942.8,−3158.1), 新見附橋 (−2494,−1539), 王子 (−2762,−7930.6).
- Cars and pedestrians now also use the ~25 streets that the map has in short tunnels on the surface.
