// style.js: all visual settings for Chess Threads.
// Every hoverable element has a "rest" state and a "hover" state.
// Colours are [r, g, b], alpha is 0-255, sizes are in world units (one square = 40).

const STYLE = {
  background: [10, 10, 10],

  // Empty board coordinates: one dot per square, per layer
  grid: {
    rest:  { color: [255, 255, 255], alpha: 80,  size: 1.8 },
    hover: { color: [255, 255, 255], alpha: 255, size: 3 },
  },

  // Move target dots, per player side. Moves, origins and threads take their colour from here.
  sides: {
    white: {
      rest:  { color: [255, 70, 70],   alpha: 255, size: 4 },
      hover: { color: [255, 150, 150], alpha: 255, size: 6 },
    },
    black: {
      rest:  { color: [70, 150, 255],  alpha: 255, size: 4 },
      hover: { color: [160, 205, 255], alpha: 255, size: 6 },
    },
  },

  // Where a move starts: its start square, on the layer below the move
  // (e2 on layer 0 for 1. e4). Coloured by the side that moves.
  origins: {
    rest:  { alpha: 200, size: 2.6 },
    hover: { alpha: 255, size: 4 },
  },

  // Each move: a line from its start square (layer below) up to its target square
  moves: {
    rest:  { weight: 2, alpha: 255 },
    hover: { weight: 4, alpha: 255 },
  },

  // Captures: a core dot plus a ring in the capturing side's colour
  capture: {
    rest:  { core: [255, 220, 40],  alpha: 255, coreSize: 6, ringRadius: 10, ringThickness: 2 },
    hover: { core: [255, 240, 150], alpha: 255, coreSize: 8, ringRadius: 13, ringThickness: 2.5 },
  },

  // Threads joining all of one side's target squares (set alpha to 0 to hide them)
  paths: {
    rest:  { weight: 3, alpha: 255 },
    hover: { weight: 5, alpha: 255 },
  },

  // Each opening as a layer: multipliers on alpha and line weight
  games: {
    main:    { alpha: 1.0,  weight: 1.0 },
    overlay: { alpha: 0.45, weight: 0.5 },
  },

  // Time scrubbing: the scrubbed layer is highlighted,
  // everything above it fades out.
  layers: {
    focus: { color: [255, 255, 255], alpha: 170, size: 2.2 }, // empty dots on the scrubbed layer
    aboveAlpha: 0.07, // opacity multiplier for everything above it (0.05-0.10)
  },

  // Vertical scrub bar on the right, with the side button below it
  scrubber: {
    height: 260,  // px
    width: 28,    // px, the clickable area
    margin: 24,   // px from the right edge
    rail: {
      rest:  { color: "rgba(255,255,255,0.2)",  width: 2 },
      hover: { color: "rgba(255,255,255,0.4)",  width: 3 },
    },
    fill: { color: "rgba(255,255,255,0.75)" }, // rail below the handle
    tick: {
      rest:  { color: "rgba(255,255,255,0.3)",  length: 6 },
      hover: { color: "rgba(255,255,255,0.6)",  length: 10 },
      done:  { color: "rgba(255,255,255,0.85)" }, // ticks at or below the handle
    },
    handle: {
      rest:  { color: "#fff", size: 12 },
      hover: { color: "#fff", size: 16 },
    },
  },

  // Current move, centred below the bottom layer of the grid
  moveLabel: {
    font: "12px monospace",
    color: "#fff",
    dim: "rgba(255,255,255,0.55)",
    width: 220, // px
    gap: 28,    // px below the bottom layer
  },

  // Small arrows on the bottom layer at the viewer's corner square
  // (A1 from White's side, H8 from Black's), pointing along the files and the ranks
  axisArrows: { color: [255, 255, 255], alpha: 200, length: 28, weight: 1.5, headSize: 5, gap: 6 },

  // Side-switch button, below the scrub bar
  hud: {
    rest:  { color: "#fff", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.3)" },
    hover: { color: "#000", background: "rgba(255,255,255,0.9)",  border: "1px solid #fff" },
    font: "13px monospace",
    padding: "8px 14px",
    radius: "4px",
    gap: 18, // px below the scrub bar
  },

  // Camera: tilt only (0 = straight down, PI/2 = side-on)
  view: {
    startTilt: Math.PI / 3,
    minTilt: 0,
    maxTilt: Math.PI / 2,
    flipSpeed: 0.12, // how fast the board turns when switching sides (0-1)
  },

  // Coordinate label next to the mouse pointer
  label: {
    font: "12px monospace",
    color: "#fff",
    background: "rgba(0,0,0,0.7)",
    padding: "2px 6px",
    radius: "3px",
    offsetX: 14,
    offsetY: 16,
  },

  // How close the mouse must be (in pixels) to count as hovering
  dotHoverRadius: 10,
  pathHoverRadius: 6,
};
