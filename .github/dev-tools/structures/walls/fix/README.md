# Checks of the fix round for retaining walls

Start with `ROOT=<checkout>`; the Node ones load `../../levels/game/w.mjs` or `h.mjs`. Paths of the work folder in them have to be adapted.

| Script | What |
|---|---|
| `nh.mjs place …` | stairs without a height in the data, and where their upper end hangs in the air |
| `piers.mjs place …` | bridge piers and abutments that cross the middle line of a street |
| `dis.mjs place …` | points of the wall graph where the ground around a corner disagrees by 0.5 / 1.5 m |
| `past.mjs` | walks along a street at several offsets with real steps |
| `wl.mjs x,z,r` | pieces of the wall graph near a point |
| `prof.mjs place`, `cpu.mjs place [N]` | CPU profile and own CPU time of building the 9 cells of a place |
| `pen.js`, `push.js` | shut-in pockets: found, arrivals, and a real push out of them in 8 directions |
| `xp.sh tag root` | crossing test over 110 tiles with two processes |
| `seam.mjs place …` | border points of the wall ground that the neighbour cell does not have |
