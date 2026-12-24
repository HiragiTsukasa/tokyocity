# Open issues seen by the coordinator (roadmap items 3-4)

Every agent of this stage: fix what falls in your files, otherwise report it as still open. All of them must be gone, or
explained, before the release. Pictures in `/tmp/claude-0/s/543019230490/scratchpad/tw/shots/`.

1. **Tracks wave up and down.** 市ケ谷: the track nearest the moat rises and falls by about a metre every few metres, and the
   grass slope beside it is jagged (`c2_ichigaya_bridge2_hi.png`). 御茶ノ水: the 中央線 tracks in the gorge west of 聖橋 are jagged
   too (`b1_hijiri_bridge2_hi.png`, background; also in the pictures before the water work). Real tracks are smooth: at most a few
   per cent of gradient and no waves. Check the longitudinal profile of every track (gradient and change of gradient along the
   line), also where the way is flagged as bridge, tunnel mouth or siding, and beside platforms. The user was told that this is
   fixed before the release (12/24).
2. **Seam between road and bridge deck.** 市ケ谷橋: slivers of grass show through along the joint across the whole carriageway
   (`c2_ichigaya_bridge2_hi.png`, middle). 聖橋: light wedges at the joint on the west approach (`b1_hijiri_bridge2_hi.png`, left).
3. **Mountain streams** mapped as a line lay 2-5 m (at worst 25 m) below the valley floor (measured by terrain-water at 08:02 UTC,
   being corrected there).
4. The closing checks of the real buildings: `terrain-buildings.md` section 7.
5. **Main-thread cost of a cell** has grown a lot with the water, decks and tracks (terrain-water's own before / after runs, desktop,
   preset mid, 12:04 UTC; average and longest build of a cell, longest single step, ms): 東京駅 7.9 / 26 / 3.6 → 70 / 377 / 37;
   聖橋 11 / 61 / 13 → 48 / 305 / 24; 市ケ谷 7.9 / 34 / 5.5 → 40 / 203 / 63; 中目黒 13 / 62 / 8 → 88 / 757 / 132; 世田谷 8 / 30 / 4.5 →
   23 / 67 / 15. Slicing is under way there (longest step 346 → 68 ms). Target before the release: no single step over about
   16 ms in the desktop run (50 ms under 4x throttle), and the world must keep up with a running player on a phone. If slicing
   does not get there, `js/water.js` has no three.js in it: the work per map tile (levels, banks, decks, tracks) can run in a
   worker with the elevation window handed over, and the main thread only draws the result.
6. Known flaws listed by terrain-water itself (its log, "limits"): お茶の水橋 south end (−318, −2083) an open triangle in the ground
   beside the deck; お台場 green ground showing through the sand; 両国 (2343.9, −1538.4) a wedge between two buildings from which
   the player cannot get out (older than this work). Nobody may get stuck: check that the "stuck" rescue works there.
7. Look of the small mountain streams (`va_keiryu_bank0.png`, `va_okutamako_bridge0.png`): the dark rock bank reads as a black hole
   in the grass, and a brook lies in a slot with tall vertical walls. A sloped bank would look natural.
