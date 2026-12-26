# Tools for the retaining walls of the game

Paths in them point to the scratch folder they were written in. `ROOT=<checkout>` chooses the tree. **`tv/tools/env.sh` sets ROOT to the untouched baseline if it is not set**: give ROOT for every run after it.

- `cnt.js`: walls that stop the player, counted in the browser. Run it before any other browser test: a tree that has lost its walls boots with 0 errors.
- `acc.mjs`: ground of the game against the 0.5 m grid, before / after, at ten places. `prof.mjs`: ground around one place. `open.mjs`: the open points.
- `view.mjs`: triangles in view at the worst place. `parts.py` + `parts.mjs`: by part of the wall. `gt.mjs`, `bytes.mjs`: triangles, time, bytes. `NOWALLS=1` leaves the walls out (Node only).
- `cross.js`: walks against walls from both sides, barriers on and off. `ways.mjs`: mapped ways that cross walls. `camw.js`: camera with a wall behind the player.
- `base.mjs`, `seat.js`: floors of generated buildings, seats of real models.
- `area.mjs`, `crack4.mjs`, `wood20.js`: woods (drawn completely, slots between layers, streaks with only the ground drawn).
- `air_*.js`: the detector of the shape audit, adapted to the cell worker; faces in the mesh `roads` count as drawn.
- `snap.sh`: fresh copy of the worktree for browser runs. `pics.js` + `views.json`: pictures. `paint.js`, `setavg.py`: textures and their averages.
