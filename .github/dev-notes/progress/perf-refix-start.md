# perf-refix-start: the start, the arrivals and the tile worker give again what 246ce21 gave

Base: 99ce5d6. Rule: the behaviour of 246ce21 wins, the speed-up stays where the two agree.

## Findings
- TILE-A1 (roof over a stair beside a lift): DONE. js/tileworker.js wayIn(): the way down to the underground wins over a lift.
  Tile 14549/6448: data 246ce21 a28eb1b36f12, 99ce5d6 168ce09362a8, now a28eb1b36f12. Added to the reference tiles (now 32).
