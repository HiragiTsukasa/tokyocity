# struct-heights: every way off the ground at its real height

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (23 Dec 07:18, 26 Dec 01:16).

## Design
- The structure data (`js/structdata.js`, `js/structlevels.js`) is matched against the ways of a map tile in the tile worker, before anything else is
  worked out from them (`js/waysplit.js`: `TWWays.byData`). A way is cut where the data says that its kind changes: raised / ground / tunnel. Where the data
  knows nothing the map counts, as before.
- ONE deck system: `cell.decks`. An expressway is a deck like every other; the fixed height above the ground is only used where a file is missing.
- Measured heights are not supports among others, they ARE the profile. The taut string of `js/water.js` only fills the pieces between.
- Real models: `js/deckcut.js` takes the room of the trains and cars out of a model that a raised way passes (js/plateau.js `_bands`, `_cut`, `_line`).

## State
- 19:33 UTC first milestone 231abcc; 19:59 second a72da29 (stairs begin at the edge of their footbridge, streets under decks, 千歳烏山 on the ground).
- 20:27–20:45 work on models and decks (js/deckcut.js, js/openings.js `ways.up`): written, not yet committed. The machine restarted at 20:46.
- 20:50 taken up again by a second run.

## Scratch tools (`/tmp/claude-0/s/543019230490/scratchpad/sh/tools`)
`acc.mjs` drawn height against the data · `at.mjs` everything at a place · `slope.mjs` steepest places · `isect.js` models against decks (browser) · `pics.js` + `views.js`
pictures · `xpall.sh` crossings over 110 map tiles · `h.mjs` cells in Node. Checkouts to compare: `sh/base` (before this step), `sh/prev` (a72da29).
