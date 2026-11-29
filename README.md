# Chess Threads

A p5.js sketch that shows chess openings as 3D threads. The board lies flat and time rises upward: every layer is one move, drawn as an 8x8 grid of dots. Each move is a line from its start square on the layer below to its target square on its own layer. Two openings are overlaid: the Ruy Lopez (solid) and the Italian (faint).

## Run it

Open `index.html` in a browser, or serve the folder locally (for example `npx serve .`). p5.js 2.3.3 loads from a CDN.

## Controls

- Drag up and down to tilt the board, scroll to zoom
- Scrub bar on the right (or the up and down arrow keys) steps through the moves; layers above fade out
- Button below the scrub bar switches between White's and Black's side
- Hover a dot to see its square, e.g. `[ A7 ]`; hover a move or thread to highlight it

## Files

- `style.js`: every colour, size and opacity, with a rest and hover state per element
- `sketch.js`: data, drawing and interaction
- `index.html`: loads p5, then `style.js`, then `sketch.js`
