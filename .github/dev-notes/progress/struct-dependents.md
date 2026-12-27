# struct-dependents: everything that moves or stands, fitted to the measured structures

## Log
- 2026-12-27 00:12 UTC start on 53bb0ee. All three checkouts (struct-shapes 37233a9, struct-levels 3edd551, struct-walls f0d7b2c), wt-cell-worker 74a3aff, wt-roofs 1f52d84 and
  origin/main are ancestors of it, nothing uncommitted in any of them: no merge needed. One query version, `?v=7`, 267 places.
- 00:50 TRAINS stop at platforms (cell.stops from js/platforms.js stopsOf, js/traffic.js _platform/_gapAhead); surface subway, trams, monorails and guideway lines run too (they had none: class 'transit' was skipped).
- 01:10 PROPS/WIRES: nothing in piers, walls, railings (world.barred); wires do not cross decks. PEOPLE go round piers, turn at walls and houses; CARS keep off piers (_dodge).
- 01:20 J04 skyline: js/skyline.js + data/skyline.bin (1740 real buildings >= 60 m from the map tiles, Skytree and Tokyo Tower), haze in js/sky.js measured mostly along the ground.
- Tools: /tmp/claude-0/s/543019230490/scratchpad/sd/tools (stand.js, trains.js, view.js, route.js, ask.js, snap.sh); snapshots sd/snap<n>; ride data next (sd/ride).
- RIDE: js/trainride.js draws what lies beside the real line (data/ride.bin, 1 tram hop of 74 lines without a found track); 11 pictures looked at, 0.1-3 ms per drawing. Tools and builders in .github/dev-tools/structures/dependents/. Next: signals under decks, cars at piers, arrivals, joints, maps, README, routes.
- Signals hang lower below viaducts (4.75-6.1 m); cars go round piers with the least contact (昭和通り 22 -> 0 of 11,180); hedges and vending machines keep off piers and walls; arrivals at 30 stations beside or below structures all free, dist 5-110 m. Monorail, guideway train, metro at platforms looked at: right. Next: routes (sd/shots/new), then joints, saves, maps, README.
