# MEM.md: the memory rise of the joined tree (wt-light13-mem, base 116e3dd against ref12)
- Tools (S/rally/light13/mem): snap.js = run.js + heap snapshots at the same moment (snaps.sh runs it), an.js = compares two snapshots by type and by dominator tree.
- Finding 1: almost every js file holds a few characters outside Latin-1 (… → − – ≥, Japanese); the browser then keeps the WHOLE text with 2 bytes a character for as long as the page lives.
  ref12 cell worker at tokyo mid: 2,659 kB of source text (ExternalStringData). One byte per character would halve it. V8 and WebKit both choose 8/16 bit per file.
- Snapshots tokyo mid (d_tokyo_*.txt; j13 happened to have one model tile more (pageBuf 78.1, plateau worker 17.2), a state seen before in a gate row too: about 1.0-1.5 MB of its rise is that):
  worker: nums of the 2 map tiles 2,633 -> 3,554 kB (+922); machine code/bytecode/feedback about +1,000 kB; text +200; shapes.round +61.
  page: props rec.laid (laidGround closures+grids) +885, rec.ends +180 kB, traffic _grounds +155; walker geometry kept by the material closure (pieces) +686; text +327; machine code etc. about +950; props.N.mb +137.
- props: the closure tex.onUpdate (js/props.js, sign boards) keeps the WHOLE scope of the cell generator alive for every cell with boards: 512 kB published, 1,521 kB now (laid, ends, ...). Repair: make it outside the generator.
- Plan: (1) onUpdate closure, (2) walker pieces, (3) nums of map tiles, (4) traffic _grounds, (5) text to one byte per character, LAST and by a tool, because it touches comments in many files (merging: run the tool again on the merged tree).

## Table of causes (heap snapshots ref12 / j13 at the moment of the gate's memory reading; kB; `node an.js s_ref12_… s_j13_…`)
Rise in the snapshots: 世田谷 low 5,157 (page 2,934, street worker 2,099, tile worker 124); 東京駅 mid 7,514 raw, of it about 1,400 is one model tile more that this run happened to load (seen in a gate row too) = about 6,100.
| cause | realm | 東京駅 mid | 世田谷 low | fixed / per cell | what removes it |
|---|---|---|---|---|---|
| lists of numbers of the map tiles (nums): 14 numbers per arm (mouths), 14 per corner, more per junction, waiting places | street worker | +922 | +958 | per map tile (2) | packing without loss |
| machine code, byte code, type feedback of the new functions (streetplan, crossings ...) | street worker | +1,000 | +870 | fixed | belongs to the program |
| the same | page | +950 | +1,000 | fixed | belongs to the program |
| the same | tile worker | +90 | +90 | fixed | - |
| program text | page / street / tile worker | +327 / +200 / +34 | same | fixed | one byte a character (halves ALL of it, old text too) |
| the 13 baked parts of his body, kept by a closure (onBeforeCompile inside _build, js/player.js) | page | +686 | +686 | fixed | closure outside |
| working lists of the maker of a cell (laid, ends ...) kept by a closure (tex.onUpdate, js/props.js) | page | +1,009 | +373 | per cell with sign boards | closure outside (512 / 466 kB of the published version go too) |
| writer of the small things (props.N.mb) | page | +137 | +138 | fixed | small; needed again every 7 m |
| ground round walkers (traffic._grounds), and it keeps cells that are gone | page | +155 | +50 | up to 24 cells | drop what rests on gone cells |
| street geometry not yet on the graphics card, records, bridge shapes | both | rest | about +100 to 300 | per cell | belongs to the picture |
Explained: 世田谷 low 4,700 of 5,157 = 91 %; 東京駅 5,500 of about 6,100 = 90 %.
A realm that loads what it never runs: none found (the import graph of the workers is unchanged but for streetplan.js, which the street worker runs).
Baseline of the proof (node, proof.sh on j13): p_base/.

## Correction and first readings
IMPORTANT: the gate's reading (Runtime.getHeapUsage: used heap + backing stores) does NOT contain the program text. In the snapshots the text repair takes 1,133 kB off the street worker and 788 kB off the page (measured, both places), more in the other workers, but the gate's figure stays the same. So the text was no part of the gate's +5.7 either, and its saving must be told apart from the gate's figure, never netted against it.
Readings 世田谷 low, gate's figure (start, `multi.sh`): ref12 101.8 | j13 107.2 | closure in props out 105.9 | + body parts out 105.4 | + traffic 105.7 | + text 105.9 (page heap varies by 0.7 from run to run).
東京駅 mid: ref12 162.8 | all four 166.9. Left: about +3.8 / +4.1: not enough. Next: (5) nums packed without loss (about -1.0 to -1.3), (6) writers of js/props.js given back at rest (about -1.0).
