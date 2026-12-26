# Tools of the release gate of the cell worker (2026-12)

Paths of the scratch folder are in them; ROOT = the checkout under test (absolute, without `..`).

- `dumps.sh <root> <tag>`, `cmp.py <a> <b> places…`, `elev.py`: meshes, heights and collision of the map around 12 places as numbers, two versions compared. The result depends on the order in which cells are
  built: `mkorder.py <new> <old>` makes copies of two versions, the first of which writes that order down and the second builds in it (`ORDER=<dir>`).
- `cutsall.sh <root> <tag>`, `cutcmp.py <a> <b>`: every opening of the real models at 10 places: kind, cells, heights, wall lines, posts, beams, frames. `RE=1`: decided anew once all of the map is there (without it a few
  posts differ by centimetres from run to run); `NOHELP=1`: without the helper worker.
- `late.js`, `jobs.js`: what the posts and the questions to the helper worker cost the page.
- `stress.js <seed> [query]` (`ROUNDS=n`): thrown from place to place faster than cells can be built, then everything that belongs there has to stand, and nothing else.
- `mdiff.py`: methods that were moved to another file, beside their old form. `mergeq.sh <branch> <N>`: merge with one query number on all sides.
- `signs.js <lat> <lon>`: when the name signs of stations stand. `scenecmp.js <out.json>`, `scdiff.py <a> <b>`: what the scene holds and one picture draws, two versions compared. `t_dtap.js` (belongs beside `g.js`): double taps on the map, many times.
