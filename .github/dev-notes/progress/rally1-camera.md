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
