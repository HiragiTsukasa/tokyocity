# Rally round 1: the camera and what stands in its way

"The camera sinks into buildings right after going back to 東京駅. Pull it in when a building comes between."

## What was wrong
The boom of the camera only knew the outlines of the houses of the map. It did not know the triangles of the real models (upper floors, canopies)
nor the beams, posts, stairs and platform roofs of raised structures. A first fix (e96e886) knew them, but gathered them on the main thread, which made
the start slower, and its boom went to and fro. This is the second fix.

## How it works now
- **Raised structures**: the cell worker writes the low faces of the mesh 'elevated' into `cell.faces` (js/cellmesh.js `lowFaces`; whole numbers of 1/64 m,
  runs of at most 256 faces with a box). Left out: faces on the ground, more than 7 m above the ground and above every raised way (also those of the
  neighbour cells: js/cellbuilder.js `cell.raised`), slivers, railings. A roof over a platform keeps its number: where a real model holds the roof
  (js/structures.js) it neither shows nor stops the camera. js/world.js `facesNear` hands the runs out.
- **Real models**: the model worker (js/plateauworker.js) sends the triangles of each mesh grouped by building, with one table of offsets. The list of
  triangles per building that the main thread used to make is gone; js/plateau.js `_tris` is instant and takes less memory.
- **The camera** (js/camera.js): `Faces.gather` keeps one list of what is within reach and renews it when he has walked 5 m or when something changed.
  Nothing is gathered while the screen is dark; the first lit frame snaps with everything there. `_short` looks 0.3 m beyond the lens, too.
- **Calm** (`_calm`): the boom goes in at once, never through anything. It comes out no longer than there has been room for in the last half second
  (1.5 s after it was pushed in twice within 2.5 s: a row of beams), at most 5 m/s. His own eyes are left after 0.9 s with 1.5 m of room.

## Left as it was, on purpose
- On a raised footway that leads through the outline of a map house (a station building), houses of the map do not count for the camera, so it can stand in one.
- Landmark models (js/landmarks.js) are not tested by triangles, only by their outline on the ground.
- Own eyes under platform roofs and between columns: more often than before, because there is really no room.

## Tools (.github/dev-tools/rally/)
cam.js (views with something in the way, in a browser), cam.mjs and boom.mjs (the same without a browser; motion), calm.mjs (other constants on
recorded walks), hitch.js (long tasks after arrivals and on walks), startprof.js (what the start spends, by function), models.mjs (are the models of two checkouts the same).
perf/cells/cells.mjs and perf/sweep.mjs: DROP=faces leaves the new field out of the comparison.

## Numbers
Three trees: published (3b1311b), first fix (e96e886), this one. 中 unless said otherwise. The machine was shared, so times are indications.

**Views with something between camera and head** (cam.js, 16 places)

| | published | first fix | this one |
|---|---|---|---|
| standing, of 6,912 | 426 | 3 | 3 (渋谷 walkway deck 2, 日本橋 landmark 1) |
| walking, of 7,680 | 456 | 4 | 2 (日本橋, a landmark) |

First 6 s after arriving at 東京駅 on a slowed line: 0 in all three. Standing round 東京駅 right after that: 17 of 96 published, 0 here.

**Motion, walking 64 s per place** (direction changes over 5 cm / steps over 0.3 m between two frames at 30 a second / switches to his own eyes and back)

| | published | first fix | this one |
|---|---|---|---|
| 東京駅 under the tracks | 19 / 33 / 8 | 20 / 36 / 14 | 16 / 23 / 9 |
| 恵比寿 | 26 / 64 / 7 | 47 / 56 / 7 | 19 / 24 / 7 |
| 有楽町 | 17 / 25 / 5 | 19 / 27 / 8 | 13 / 12 / 8 |
| 上野 | 25 / 31 / 13 | 42 / 44 / 9 | 21 / 17 / 6 |
| 渋谷 桜丘 side | 18 / 28 / 4 | 18 / 29 / 4 | 11 / 22 / 3 |
| 秋葉原 | 27 / 59 / 15 | 19 / 45 / 15 | 14 / 30 / 11 |

Price of the calm: seen with his own eyes at these six places in 692 of 2,880 walking views (published 229, first fix 424). There the published camera had 395 views through a beam.
Standing (boom.mjs, six places, 30 pictures a second), direction changes: published 888, first fix 395, this one 0. The test in the browser found one more place that trembled
(日本橋, on ground with a bank behind and a road overhead: 38; also in the published tree): the lift over the ground pushed the camera up into the faces, was cut, and grew again. What was cut
is now not tried again before he moves or looks elsewhere.

**Start, thread slowed 4 times** (three alternating pairs, medians, published → this one)

| | until he can walk | main thread until then | longest task |
|---|---|---|---|
| 新宿駅西口 | 14.98 → 15.28 s | 6.66 → 6.37 s | 274 → 233 ms |
| 東京駅 | 12.07 → 12.17 s | 5.33 → 5.04 s | 214 → 240 ms |

CPU profile of the same start (startprof.js, two rounds, slowed 4 times): js/camera.js 25-39 ms against 6-23 ms published, all of it in the first lit frame; the list of
triangles per building (16-19 ms) is gone. Of the first fix's collecting (272 ms at 10 cells, not slowed) nothing is left on the main thread.
Memory after arrival (page + workers + meshes): 新宿駅西口 210.9 → 212.2 MB, 東京駅 163.7 → 163.4 MB. Buffers alone +0.5 and +0.1 MB (the low faces); the rest is how much
garbage happened to be left: a heap snapshot at 新宿駅西口 has objects +0.1 MB, and in total less than the published tree (113.6 against 115.3 MB).
The cell worker spends about 1-3 % more per cell.

**Long tasks, slowed 4 times** (hitch.js, published → this one, one or two rounds each)
Arrival, longest: 東京駅 230/270 → 277/315 ms, 桜丘 side 259/167 → 175/217, 恵比寿 186/175 → 141/137, 有楽町 195/240 → 208/218. The one long task comes 5-6 s after the first
lit frame in both trees; the camera's own longest piece is 9-10 ms (published 8-18), collecting faces 3-8 ms.
Walk of 60 s, longest: 東京駅 93/103 → 102/112 ms. Collecting faces: at most 13-15 ms at once (about 4 ms not slowed), 0.17 s in 60 s;
camera in all 0.7 ms a frame against 0.5.

**Sameness**: cells at 11 places 189 of 189 the same but for the new field; sweep.mjs 4 tiles 256 of 256; models.mjs at 6 places (openings and rebuilt tiles too): every building has the
same triangles in the same order, linings the same, none outside its range. The tile worker is not touched.
