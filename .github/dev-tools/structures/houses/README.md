# Heights of houses beside structures (js/housedata.js)

The map gives a height for few of its outlines; the game guesses the others. Beside raised railways, roads and bridges the laser scan of Tokyo shows how high they are.
Order (paths at the head of each script; the scan sheets are those of the measuring stage `st-viaducts`):
1. `survey.mjs`: every outline without a height in the map tiles the scan touches; `lm.mjs`: outlines on the towers, piers and anchorages of landmark bridges.
2. `tops1.py`: a 1 m grid of the tops (92nd percentile) of each sheet; `g.py` reads it.
3. `samp.py`, `decky.mjs`: the tops inside each outline and the slab of the measured deck above each of these points.
4. `mk.py`: one height for an outline, or parts: H a roof of its own, D under a deck, B the body of a brick viaduct, O above a deck.
   Left out: outlines below 150 m² and those whose guess is within 3 m or 30 % of the measured height.
5. `pack.py`: writes `js/housedata.js` (2,162 outlines, 41 KB on the wire). The roof line of Ohashi junction is in there with its sources.

`overlap.mjs` checks the result: no expressway, railway or street on a structure may run through a house made from the map (exit code 1 for an expressway).
