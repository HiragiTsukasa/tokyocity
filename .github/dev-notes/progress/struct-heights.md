# struct-heights: every way off the ground at its real height

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (23 Dec 07:18, 26 Dec 01:16).

## Design
- The structure data (`js/structdata.js`, `js/structlevels.js`) is matched against the ways of a map tile in the tile worker, before anything else is
  worked out from them. A way is cut where the data says that its kind changes: raised / ground / tunnel. Where the data knows nothing the map counts, as before.
- ONE deck system: `cell.decks`. An expressway is a deck like every other; the fixed height above the ground is only used where a file is missing.
- Measured heights are not supports among others, they ARE the profile. The taut string of `js/water.js` only fills the pieces between.
