# perf-tiles: tile worker and what comes before the first cell

Task: less computing in the tile worker (js/tileworker.js and what runs in it), same output. Target: CPU per arrival at most +15 % over v=7.

## Tools (scratch: perffix/perf-tiles/tools; kept in .github/dev-tools/perf/tiles)
- w.cjs <root> <place> [hash|cpu]: the real worker in Node, driven by its messages, from the cached map tiles and data/struct. MOD=1: CPU per function
- cpu.sh n root…: CPU at the six places, alternating, fresh process per run; allhash.sh / chk.sh: checksums of all tile messages at 11 places (31 tiles)
- pf.py, lines.py: CPU profile by function / by line
The checksum leaves out levels.grid.now and .mark: counters of the search, without meaning for the reader.

## Findings
- A tile costs mostly COLD code: matchAll needs 140 ms the first time and 20 ms warm. So layout and deoptimisation count more than the algorithm.
- Road records had 28 different layouts per tile (7 in v=7): every loop over roads became slow. Now one constructor (Road in tileworker.js).
