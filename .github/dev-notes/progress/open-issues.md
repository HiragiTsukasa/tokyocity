# Open issues seen by the coordinator (roadmap items 3-4)

Every agent of this stage: fix what falls in your files, otherwise report it as still open. All of them must be gone, or
explained, before the release. Pictures in `/tmp/claude-0/s/543019230490/scratchpad/tw/shots/`.

**State after terrain-water (2026-12-24, 13:05 UTC): items 1, 2, 3 and 7 are fixed, 5 is reached with a remark, 6 is fixed or explained, 4 is open (release gate).**
Numbers and limits: `terrain-water.md` sections 6 and 7.

1. **Tracks wave up and down** (市ケ谷, 御茶ノ水): FIXED. Every track has a smooth level of its own (js/tracks.js) and the ground is opened where it does not fit
   (js/beds.js). Gradient over 10 m, 95 %: 市ケ谷 15.4 → 2.6 %, 御茶ノ水 11.8 → 2.9 %; cross tilt 44 % and 38 % → 0. Not elevated: railways without a bridge in
   the map (東京駅).
2. **Seam between road and bridge deck** (市ケ谷橋, 聖橋): FIXED (e20cf75).
3. **Mountain streams below the valley floor**: FIXED (a8d4acb). Level minus the lowest ground within 5 m: median −0.3 to −0.55 m.
4. The closing checks of the real buildings: `terrain-buildings.md` section 7. OPEN, not part of terrain-water; the release gate has to cover it.
5. **Main-thread cost of a cell**: REACHED, WITH A REMARK. The total work per cell stays higher than before this stage (average 9 → 49 ms, worst cell about 0.6 s,
   desktop), but it runs in steps of about 3 ms. Longest single step on the final code, nothing else running (`steps.js`): phone profile at 4x throttle 聖橋 50.0, 中目黒
   50.7, 市ケ谷 42.6 ms (target 50); desktop 中目黒 one step of 59.7 ms and all others below 16, 市ケ谷 17.6 ms (target 16). The one long desktop step sits at a different place of
   the code in every run, which looks like garbage collection but is not proven. The worker was not needed; js/water.js still has no three.js in it if it should move there later.
6. Known flaws: お茶の水橋 south end: closed, seen from five cameras. お台場: the green patches come from the software GPU of the test machine (4 subpixel bits; none left at
   three times the resolution); not checked on a real phone. 両国 and 中目黒 (−6000.6, 3949.1): the player was really stuck in both (0 to 0.02 m in 16 directions); there was no
   rescue. FIXED: he now frees himself after 0.8 s (js/player.js `_free`).
7. **Look of the small mountain streams**: FIXED. Sloping banks, grass above and stones at the water; walls higher than 3 m only at dams.
8. (found and fixed at the end) **Water level steps between map tiles**: wide tidal rivers read 1 to 2.7 m near their mouth where the nearest shore is a high quay, with steps up to
   1.8 m at tile borders. FIXED: 19,136 border points of 110 tiles, largest step 4 cm (a pool in 小金井).
9. (fix-models, 2026-12-25) **A few walls of real buildings are drawn but do not stop the player**: 32 of 14,500 rams from random places. Two kinds, both from the wall
   lines js/plateauworker.js makes: a) pieces shorter than 0.2 m get no line, so a round corner or column (a quarter circle of 0.6 m in 0.08 m pieces) is open:
   宮下公園 (−5986.9, 2128.9). Needed: chain the short pieces of one building into lines before the length is judged. b) only walls whose foot is within 1 m of the
   building's LOWEST floor get a line; on a slope a part of the building that stands 1.5 m higher has none: 宮下公園 (−6084.1, 2067.9), (−6060.6, 2037.1). The worker does not know the
   ground; it would have to send those walls as a second list with the height of their foot, joined per height (not with what is below, or a passage through a
   building would be closed), and js/plateau.js takes those whose foot is not higher than 1 m above the ground there.
10. (fix-loading, 2026-12-25, from review:fidelity) **Some mountain brooks lie on the hillside beside their valley** (奥多摩): the line in the map is up to about 10 m off. 80 of 260 points of
   the outlines lie more than 0.5 m above the lowest ground within 6 m, at most +11.6 m at (−61286, −15129), +9.0 m at (−60974, −14955), +8.4 m at (−61055, −14772). The median
   (item 3) is right, these are the outliers. Needed, in js/water.js before `_channel` / `_bed` cut the bed: move the middle line of a narrow stream (class LINEW) across its direction to the
   lowest elevation pixel within about 10 m, smooth the shift along the line (no jumps between neighbouring points), let it fall to 0 where the stream meets another water, a bridge deck or the
   border of the map tile (both sides must work out the same line), and use the moved line for the bed, the banks, the collision and the minimap alike.
   For roadmap item 8 at the latest.
11. (fix-loading, 2026-12-25, from review:fidelity) **Mountain forest has far too few trees**: about 14 per hectare around 奥多摩駅 (2,440 on about 178 ha), a real plantation has several hundred to more
   than a thousand. The ground of woods is now dark (no more mown hills), but the trees stand alone. For roadmap items 8 and 10: crowns as one closed instanced or impostor layer from about 40 m on,
   single trees (cedar and cypress, not only round crowns) near the player, density by land cover, and the same budget of triangles as now (js/props.js, `step` 8 m in woods).
