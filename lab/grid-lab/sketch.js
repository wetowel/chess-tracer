// Grid Lab: a stripped-down test bench for the layer grid, the scrubber and rotation.
// No WEBGL: we project every point ourselves with an orthographic (parallel) camera,
// so the grid never distorts. Seen from the top (tilt 90°) all layers overlay exactly;
// seen from the front (tilt 0°) all ranks of a layer overlay into one row.
//
// Controls
//   click a layer jump the scrubber to that layer (a piece cell or any dot)
//   drag on cloud rotate OR tilt: the first move picks one axis (left/right = rotate,
//                 up/down = tilt), locked until release; snaps in 10° steps
//   wheel         over the screen: zoom (on top of the auto-fit); over the timeline: scrub
//   up / down     step through the plies (or drag on the timeline)
//   left / right  rotate in 10° steps
//   1 / 2 / 3     front 0° / angled 20° / top 90° (start view: top down, White at the bottom)
//   GAME picker   top of the left column: pick a game; G cycles, Esc closes
//   UPLOAD        right of the picker: paste PGN, SUBMIT imports it (listed above the demos);
//                 CANCEL (or Esc) returns to the timeline
//   TIMELINE      left column: vertical scrubber and moves list as one unit. Ply 00 at the
//                 bottom, time rises; each revealed ply's move sits on its tick. Click or drag,
//                 or drag the grip handle on its right edge (it rides with the current ply).
//   RESET button  top-down view with A1 bottom-left; click again (without moving) to flip to H8
//   HISTORY       slider: opacity of older layers (0-100 %, 10 % ticks), applied while the
//                 mouse is on the timeline, the slider or the cloud
//   TRAIL         slider (0-100 %, 10 % ticks, default 100 %): how much of the game stays
//                 visible behind the current ply, as a share of the whole game. Inside the trail,
//                 moves, threads and their pieces ramp from the HISTORY value (oldest) to 100 %
//                 (current). Older moves are hidden. Always on.
//   T             theme: phosphor / dark / light
//   S             scanlines on / off (screen only)

// ---------- settings to play with ----------

// Reference paths: a 30-ply Closed Ruy Lopez (long, scrolls) and the 10-ply Exchange (fits).
// Test games in SAN movetext (paste PGN moves to add more). Pick one from the selector in the
// top band, or press G to cycle.
const GAMES = [
  { name: "RUY LOPEZ · CLOSED MAIN LINE",
    pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8 14. Ng3 g6 15. a4 c5" },
  { name: "RUY LOPEZ · MARSHALL ATTACK",
    pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. c3 d5 9. exd5 Nxd5 10. Nxe5 Nxe5 11. Rxe5 c6 12. d4 Bd6 13. Re1 Qh4 14. g3 Qh3 15. Be3 Bg4" },
  { name: "RUY LOPEZ · EXCHANGE",
    pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. O-O f6" },
];
let gameIdx = 0;
let gameMenu = false;         // game selector open
let uploadMode = false;       // PGN import: the timeline turns into a text field
let pgnInput = null;         // the textarea (DOM element)
let importError = "";        // last import error, shown under SUBMIT
let importCount = 0;
let helpFade = 0;            // 0 = HELP label, 1 = guidance text (fades in on proximity)

const CFG = {
  square: 44,          // world units between squares
  layer: 34,           // world units between layers (time)
  dot: 2,              // px, screen space: never scales with zoom
  tilt: 90,            // start view: top down (0 = front, 90 = top)
  angled: 20,          // elevation of the ANGLED preset (key 2)
  fill: 0.8,           // the cloud fills this share of the screen (auto-fit, any view)
  rowMin: 30,          // px: timeline rows never get smaller; longer games scroll
  yaw: 0,              // default rotation in degrees
  ease: 0.25,          // how fast the view eases to its snapped angle (0-1)
  snap: 45,            // degrees per rotation / tilt step
  lockAfter: 6,        // px of mouse travel before the axis is picked
  dragYaw: 0.5,        // degrees per px, horizontal drag
  dragTilt: 0.35,      // degrees per px, vertical drag
  cloudMargin: 30,     // px around the cloud that still counts as on the cloud
  layerAlpha: 0.5,     // dots on layers below the scrubbed one
  focusAlpha: 0.95,    // dots on the scrubbed layer
  above: [11, 5],      // dither thresholds (of 16) for the 1st, 2nd... layer above; then hidden
  aboveAlpha: 0.35,
  history: 0.5,        // default opacity of older layers in focus mode (0-1, 10 % ticks)
  trail: 1,            // default TRAIL: share of the whole game shown behind the current ply
  boardAlpha: 0.3,     // opacity of the board on the focused / hovered layer
  hoverRadius: 10,     // px
  pieceArea: 64,       // px² every piece covers (equal visual weight, ~8 px square)
  lineGap: 9,          // px between a line end and the piece it points at
  captureGap: 13,      // px gap at captured pieces (clears the capture ring)
  cellMinPx: 8,        // px: cells flatter than this (near the front view) fall back to a radius test
  scanlines: 0.07,     // scanline strength on the screen (0 = off)
  bloom: 6,            // px glow on the focus accent, themes with bloom only
  topBand: 72,         // px, HUD band at the top
  side: { w: 360, pad: 20, ctrlH: 56 },  // left bezel column: picker, timeline, controls
  pickerH: 34,         // px: game picker row above the timeline
  uploadW: 96,         // px: UPLOAD / CANCEL button right of the picker
  helpNear: 100,       // px: proximity at which the help text fades in
  hist: { col: 20, gap: 8, unit: 5, unitGap: 2, maxH: 110, pad: 14, margin: 28, panel: "#788a8d" },  // activity HUD
};

// Each theme separates the SCREEN (where the cloud renders) from the HUD.
//   sides: "mark"  = both sides in one colour, told apart by shape (filled/hollow, solid/dashed)
//          "color" = both solid, told apart by colour (white / black)
//   bezel: HUD band colour, or null for no bands
//   focus / capt: accents on the screen; focusHud / captHud: the same accents on the HUD
//   keyline: dark outline behind accents on the screen, or null
const THEMES = {
  phosphor: {
    screen: "#7f9294", dots: "#5b696b", white: "#fbf8f2", black: "#1b1a18", sides: "color",
    bezel: "#e2e8e4", ink: "#14201f", dim: "#55635f",
    focus: "#8dff9e", focusHud: "#00733f", capt: "#ff5fd2", captHud: "#c1008a",
    keyline: "#1b1a18", bloom: true,
  },
  dark: {
    screen: "#0c0d0c", dots: "#e9e7e0", white: "#e9e7e0", black: "#e9e7e0", sides: "mark",
    bezel: null, ink: "#e9e7e0", dim: "#8f8d86",
    focus: "#5cff9d", focusHud: "#5cff9d", capt: "#ff5a1f", captHud: "#ff5a1f",
    keyline: null, bloom: false,
  },
  light: {
    screen: "#e7e2d7", dots: "#34332f", white: "#34332f", black: "#34332f", sides: "mark",
    bezel: null, ink: "#34332f", dim: "#66625a",
    focus: "#006f82", focusHud: "#006f82", capt: "#b8401a", captHud: "#b8401a",
    keyline: null, bloom: false,
  },
};
const THEME_ORDER = ["phosphor", "dark", "light"];

// Piece shapes (unit coordinates, about -1..1). "Movement" language:
// pawn ● circle, knight L bracket, bishop ◆ diamond (diagonal), rook ■ square (straight),
// queen * and king # as terminal characters. "area" is the unit area, so every piece can be
// scaled to the same CFG.pieceArea.
const SHAPES = {
  P: { area: 3.139, circle: 1 },
  N: { area: 2.288, poly: [[-1, -1], [-0.3, -1], [-0.3, 0.3], [1, 0.3], [1, 1], [-1, 1]] },
  B: { area: 2.008, poly: [[0, -1], [1, 0], [0, 1], [-1, 0]] },
  R: { area: 3.968, poly: [[-1, -1], [1, -1], [1, 1], [-1, 1]] },
  Q: { area: 2.014, w: 0.36, strokes: [[[0, -0.95], [0, 0.95]], [[-0.82, -0.47], [0.82, 0.47]], [[-0.82, 0.47], [0.82, -0.47]]] },
  K: { area: 2.201, w: 0.3, strokes: [[[-0.35, -0.95], [-0.35, 0.95]], [[0.35, -0.95], [0.35, 0.95]], [[-0.95, -0.35], [0.95, -0.35]], [[-0.95, 0.35], [0.95, 0.35]]] },
};
const PIECE_NAMES = { P: "PAWN", N: "KNIGHT", B: "BISHOP", R: "ROOK", Q: "QUEEN", K: "KING" };

// ---------- chess: a small move generator, used to read and write SAN ----------
// Position: b[file][rank] = { t: "PNBRQK", c: "w" | "b" } or null.

const FILES = "abcdefgh";
const sqName = (f, r) => FILES[f] + (r + 1);
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const STEPS = {
  N: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
  B: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  R: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};
STEPS.Q = STEPS.B.concat(STEPS.R);
STEPS.K = STEPS.Q;

function startPosition() {
  const b = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let f = 0; f < 8; f++) {
    b[f][0] = { t: "RNBQKBNR"[f], c: "w" }; b[f][1] = { t: "P", c: "w" };
    b[f][6] = { t: "P", c: "b" }; b[f][7] = { t: "RNBQKBNR"[f], c: "b" };
  }
  return { b, turn: "w", castle: { wK: true, wQ: true, bK: true, bQ: true }, ep: null };
}

// Is square (f, r) attacked by side `by`?
function attacked(pos, f, r, by) {
  const b = pos.b, dir = by === "w" ? 1 : -1;
  const is = (x, y, types) => onBoard(x, y) && b[x][y] && b[x][y].c === by && types.includes(b[x][y].t);
  if (is(f - 1, r - dir, "P") || is(f + 1, r - dir, "P")) return true;
  for (const [df, dr] of STEPS.N) if (is(f + df, r + dr, "N")) return true;
  for (const [df, dr] of STEPS.K) if (is(f + df, r + dr, "K")) return true;
  for (const [types, dirs] of [["BQ", STEPS.B], ["RQ", STEPS.R]]) {
    for (const [df, dr] of dirs) {
      let x = f + df, y = r + dr;
      while (onBoard(x, y)) {
        if (b[x][y]) { if (b[x][y].c === by && types.includes(b[x][y].t)) return true; break; }
        x += df; y += dr;
      }
    }
  }
  return false;
}

function kingSquare(pos, c) {
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
    const p = pos.b[f][r];
    if (p && p.t === "K" && p.c === c) return [f, r];
  }
  return null;
}

const other = c => (c === "w" ? "b" : "w");
function inCheck(pos, c) {
  const k = kingSquare(pos, c);
  return k ? attacked(pos, k[0], k[1], other(c)) : false;
}

// All moves ignoring checks. A move: { from: [f, r], to: [f, r], piece, captured, promo, castle, ep }
function pseudoMoves(pos) {
  const out = [], b = pos.b, c = pos.turn, dir = c === "w" ? 1 : -1;
  const add = (from, to, piece, extra = {}) => {
    const t = b[to[0]][to[1]];
    out.push(Object.assign({ from, to, piece, captured: t ? t.t : null }, extra));
  };
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
    const p = b[f][r];
    if (!p || p.c !== c) continue;
    if (p.t === "P") {
      const last = c === "w" ? 7 : 0, start = c === "w" ? 1 : 6;
      const push = (to, extra = {}) => {
        if (to[1] === last) for (const q of "QRBN") add([f, r], to, "P", Object.assign({ promo: q }, extra));
        else add([f, r], to, "P", extra);
      };
      if (onBoard(f, r + dir) && !b[f][r + dir]) {
        push([f, r + dir]);
        if (r === start && !b[f][r + 2 * dir]) add([f, r], [f, r + 2 * dir], "P");
      }
      for (const df of [-1, 1]) {
        const x = f + df, y = r + dir;
        if (!onBoard(x, y)) continue;
        if (b[x][y] && b[x][y].c !== c) push([x, y]);
        else if (pos.ep && pos.ep[0] === x && pos.ep[1] === y) out.push({ from: [f, r], to: [x, y], piece: "P", captured: "P", ep: true });
      }
      continue;
    }
    const slide = "BRQ".includes(p.t);
    for (const [df, dr] of STEPS[p.t]) {
      let x = f + df, y = r + dr;
      while (onBoard(x, y)) {
        if (b[x][y]) { if (b[x][y].c !== c) add([f, r], [x, y], p.t); break; }
        add([f, r], [x, y], p.t);
        if (!slide) break;
        x += df; y += dr;
      }
    }
    if (p.t === "K") {
      const rank = c === "w" ? 0 : 7, them = other(c);
      if (f === 4 && r === rank && !attacked(pos, 4, rank, them)) {
        if (pos.castle[c + "K"] && !b[5][rank] && !b[6][rank] && !attacked(pos, 5, rank, them) && !attacked(pos, 6, rank, them))
          out.push({ from: [4, rank], to: [6, rank], piece: "K", captured: null, castle: "K" });
        if (pos.castle[c + "Q"] && !b[3][rank] && !b[2][rank] && !b[1][rank] && !attacked(pos, 3, rank, them) && !attacked(pos, 2, rank, them))
          out.push({ from: [4, rank], to: [2, rank], piece: "K", captured: null, castle: "Q" });
      }
    }
  }
  return out;
}

function makeMove(pos, m) {
  const b = pos.b.map(col => col.slice());
  const c = pos.turn, rank = c === "w" ? 0 : 7;
  const p = b[m.from[0]][m.from[1]];
  b[m.from[0]][m.from[1]] = null;
  b[m.to[0]][m.to[1]] = m.promo ? { t: m.promo, c } : p;
  if (m.ep) b[m.to[0]][m.from[1]] = null;
  if (m.castle === "K") { b[5][rank] = b[7][rank]; b[7][rank] = null; }
  if (m.castle === "Q") { b[3][rank] = b[0][rank]; b[0][rank] = null; }
  const castle = Object.assign({}, pos.castle);
  if (p.t === "K") { castle[c + "K"] = false; castle[c + "Q"] = false; }
  const corner = (f, r) => (r === 0 ? "w" : "b") + (f === 7 ? "K" : "Q");
  for (const [f, r] of [m.from, m.to]) if ((f === 0 || f === 7) && (r === 0 || r === 7)) castle[corner(f, r)] = false;
  const ep = p.t === "P" && Math.abs(m.to[1] - m.from[1]) === 2 ? [m.from[0], (m.from[1] + m.to[1]) / 2] : null;
  return { b, turn: other(c), castle, ep };
}

function legalMoves(pos) {
  return pseudoMoves(pos).filter(m => !inCheck(makeMove(pos, m), pos.turn));
}

// SAN for a legal move: piece letter, disambiguation, x, square, =promotion, +/#.
function toSAN(pos, m, legal) {
  let s;
  if (m.castle) s = m.castle === "K" ? "O-O" : "O-O-O";
  else {
    const capture = !!m.captured;
    if (m.piece === "P") s = (capture ? FILES[m.from[0]] + "x" : "") + sqName(...m.to) + (m.promo ? "=" + m.promo : "");
    else {
      const rivals = legal.filter(o => o.piece === m.piece && !o.castle && o.to[0] === m.to[0] && o.to[1] === m.to[1] &&
        (o.from[0] !== m.from[0] || o.from[1] !== m.from[1]));
      let dis = "";
      if (rivals.length) {
        if (!rivals.some(o => o.from[0] === m.from[0])) dis = FILES[m.from[0]];
        else if (!rivals.some(o => o.from[1] === m.from[1])) dis = String(m.from[1] + 1);
        else dis = sqName(...m.from);
      }
      s = m.piece + dis + (capture ? "x" : "") + sqName(...m.to);
    }
  }
  const after = makeMove(pos, m);
  if (inCheck(after, after.turn)) s += legalMoves(after).length ? "+" : "#";
  return s;
}

// PGN / movetext ("1. e4 e5 2. Nf3 ...") -> SAN tokens. Drops header tags, numbers, comments
// (incl. Chess.com clock times), variations and the result.
function pgnTokens(text) {
  return text.replace(/^\s*\[[^\]]*\]\s*$/gm, " ").replace(/\{[^}]*\}/g, " ").replace(/;[^\n]*/g, " ").replace(/\([^)]*\)/g, " ").replace(/\$\d+/g, " ")
    .split(/\s+/).map(t => t.replace(/^\d+\.(\.\.)?/, "")).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
}

// Replay a game from SAN. Returns one record per ply, or throws on an illegal / unknown move.
function replay(text) {
  let pos = startPosition();
  return pgnTokens(text).map((tok, i) => {
    const want = tok.replace(/[+#!?]+$/g, "").replace(/0/g, "O").replace(/=?([QRBN])$/, "=$1");
    const legal = legalMoves(pos);
    const m = legal.find(o => toSAN(pos, o, legal).replace(/[+#]$/, "") === want);
    if (!m) throw new Error("ply " + (i + 1) + ": cannot play '" + tok + "'");
    const san = toSAN(pos, m, legal);
    pos = makeMove(pos, m);
    return { m, san, check: /[+#]$/.test(san) };
  });
}


// ---------- state ----------

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
let LAYERS = 0;               // plies in the loaded game (set by loadGame)
let themeName = "phosphor", T;
let scan = true;             // scanlines on the screen
let yaw, tilt, targetYaw, targetTilt;
let zoomUser = 1;            // wheel zoom on top of the auto-fit
let VIEW = { z: 1, ox: 0, oy: 0 };  // auto-fit for the current frame
let scrollCur = 0;           // timeline: eased first visible ply (window mode)
let dragStart = null;        // timeline: { y, ply } at press, for relative drags
let focus = LAYERS;          // scrubbed layer
let moves;
let drag = null;             // "scrub" | "view" | "hist"
let axis = null;             // while dragging the view: "yaw" | "tilt"
let dragFrom = null;         // { x, y, yaw, tilt } at mouse press
let resetSide = null;        // "white" (A1 bottom-left) | "black" (H8) while the reset view is untouched
let hover = null;            // { f, r, l, x, y }
let onPane = false;          // focus mode: on the scrub pane, scrubbing, or rotating
let histValue;               // history slider value (0-1)
let trailValue;              // TRAIL slider value (0-1)
let histMode = false;        // history opacity applies: mouse on scrubber, slider or cloud

function setup() {
  createCanvas(windowWidth, windowHeight);
  T = THEMES[themeName];
  yaw = targetYaw = radians(CFG.yaw);
  tilt = targetTilt = CFG.tilt;
  GAMES.forEach(g => (g.data = analyse(g.pgn)));
  loadGame(0);
  makePgnInput();
  histValue = CFG.history;
  trailValue = CFG.trail;
}

function draw() {
  yaw = lerp(yaw, targetYaw, CFG.ease);
  tilt = lerp(tilt, targetTilt, CFG.ease);
  background(T.screen);
  VIEW = fitView();
  autoScroll();
  onPane = drag === "scrub" || drag === "view" || (!drag && (overTimeline() || overGrip()));
  histMode = onPane || drag === "hist" || (!drag && (overCloud() || overHist()));
  hover = findHover();

  // screen
  drawLayers();
  if (onPane) drawLayerGrid(focus);      // on the scrubber: highlight the scrubbed layer
  else if (hover) drawLayerGrid(hover.l);
  drawThreads();
  drawMoves();
  drawTargets();
  drawHover();
  if (overReset()) highlightCorner(resetSide === "white" ? 7 : 0);
  drawScanlines();

  // HUD
  drawBands();
  drawTooltip();
  drawHud();
  if (uploadMode) drawUpload();
  else { drawTimeline(); drawGrip(); }
  drawPickerRow();
  drawResetButton();
  drawHistory();
  drawTrail();
  drawActivity();
  drawCaptures();
  drawShapeLegend();
  drawGameMenu();
  updateCursor();
}

// ---------- data ----------

function parseSquare(s) {
  return { f: s.charCodeAt(0) - 97, r: Number(s[1]) - 1 };
}

// Replay a game from its SAN movetext into one record per ply.
function analyse(pgn) {
  return replay(pgn).map(({ m, san, check }, i) => ({
    layer: i + 1, side: i % 2 ? "black" : "white", piece: m.piece,
    capture: !!m.captured, captured: m.captured, castle: m.castle || null, check,
    from: { f: m.from[0], r: m.from[1] }, to: { f: m.to[0], r: m.to[1] },
    san, name: san,
  }));
}

// ---------- layout ----------

// Screen = everything right of the left column and below the top band.
// The cloud is centred in it.
const cloudCX = () => (CFG.side.w + width) / 2;
const cloudCY = () => (CFG.topBand + height) / 2;

// ---------- projection (orthographic, rigid) ----------

// World: x along files, y along ranks (rank 1 towards the viewer), z = time.
// Rotate around the vertical (time) axis by yaw, then tilt by the elevation.
function project(f, r, l) {
  const p = rawProject(f, r, l), z = VIEW.z * zoomUser;
  return { x: cloudCX() + (p.x + VIEW.ox) * z, y: cloudCY() + (p.y + VIEW.oy) * z, depth: p.depth };
}

// Orthographic projection at zoom 1, around the volume's centre.
function rawProject(f, r, l) {
  const x = (f - 3.5) * CFG.square;
  const y = (3.5 - r) * CFG.square;
  const z = (l - LAYERS / 2) * CFG.layer;
  const xr = x * cos(yaw) - y * sin(yaw);
  const yr = x * sin(yaw) + y * cos(yaw);
  const e = radians(tilt);
  return { x: xr, y: yr * sin(e) - z * cos(e), depth: yr * cos(e) + z * sin(e) };
}

// Auto-fit: frame the whole volume (board edges, all layers) so it fills CFG.fill of the
// screen in any view. Top down that is the 8x8 board itself; tilting or rotating grows the
// projected volume, so the camera scales out smoothly instead of cropping it.
function fitView() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of [-0.5, 7.5]) for (const r of [-0.5, 7.5]) for (const l of [0, LAYERS]) {
    const p = rawProject(f, r, l);
    x0 = min(x0, p.x); x1 = max(x1, p.x); y0 = min(y0, p.y); y1 = max(y1, p.y);
  }
  const sw = width - CFG.side.w, sh = height - CFG.topBand;
  return { z: CFG.fill * min(sw / max(1, x1 - x0), sh / max(1, y1 - y0)), ox: -(x0 + x1) / 2, oy: -(y0 + y1) / 2 };
}

// Is this dot drawn, and how strongly? Layers above the scrubbed one dither out,
// or are hidden completely while the mouse is on the scrubber.
function visibility(f, r, l) {
  if (l === focus) return CFG.focusAlpha;
  if (l < focus) return CFG.layerAlpha * hist();
  if (onPane) return 0;
  const thr = CFG.above[l - focus - 1] ?? 0;
  return BAYER[f % 4][r % 4] < thr ? CFG.aboveAlpha : 0;
}

// Older layers follow the history slider (only in focus mode), the scrubbed layer is full.
const hist = () => (histMode ? histValue : 1);
const fade = l => (l < focus ? hist() : l === focus ? 1 : onPane ? 0 : 0.25);
const hudBg = () => T.bezel || T.screen;

function col(hex, a) {
  const c = color(hex);
  c.setAlpha(a * 255);
  return c;
}

function glow(on) {
  drawingContext.shadowBlur = on && T.bloom ? CFG.bloom : 0;
  drawingContext.shadowColor = T.focus;
}

// ---------- screen ----------

function drawLayers() {
  noStroke();
  for (let l = 0; l <= LAYERS; l++) {
    for (let f = 0; f < 8; f++) {
      for (let r = 0; r < 8; r++) {
        const a = visibility(f, r, l);
        if (!a) continue;
        const p = project(f, r, l);
        fill(col(T.dots, a));
        rect(round(p.x) - CFG.dot / 2, round(p.y) - CFG.dot / 2, CFG.dot, CFG.dot);
      }
    }
  }
}

// Chess board on a layer: 9 lines per axis on the square borders, so every dot (a piece)
// sits in the middle of its square.
function drawLayerGrid(l) {
  glow(true);
  stroke(col(T.focus, CFG.boardAlpha));
  strokeWeight(1);
  for (let k = -0.5; k <= 7.5; k++) {
    seg(project(k, -0.5, l), project(k, 7.5, l));
    seg(project(-0.5, k, l), project(7.5, k, l));
  }
  glow(false);
}

// TRAIL: the last N plies up to the current one stay visible, N = share of the whole game
// (at least the current ply). Everything older is hidden.
function trailLen() {
  return max(1, round(trailValue * LAYERS));
}

const inTrail = l => l <= focus && l > focus - trailLen();

// One rule for a move, the thread that leads into it and its piece:
// inside the trail, opacity ramps from the HISTORY value (oldest) to 100 % (current ply);
// outside it, hidden. Above the scrub: the usual dither fade (or hidden in focus mode).
function pathAlpha(l) {
  if (l > focus) return fade(l);
  if (!inTrail(l)) return 0;
  const n = trailLen(), t = n > 1 ? (l - (focus - n + 1)) / (n - 1) : 1;
  return lerp(histValue, 1, t);
}

function pathWeight(l) {
  return T.sides === "color" ? 1.2 : 1;
}


function seg(a, b) {
  line(a.x, a.y, b.x, b.y);
}

function drawThreads() {
  strokeWeight(T.sides === "color" ? 1.2 : 1);
  drawingContext.setLineDash([1, 3]);
  for (const side of ["white", "black"]) {
    const hex = T[side];
    const pts = moves.filter(m => m.side === side);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      // from the side's last target to where its next move starts (one layer below that move),
      // so thread -> move -> thread reads as one continuous path
      const [p1, p2] = trimSeg(project(a.to.f, a.to.r, a.layer), project(b.from.f, b.from.r, b.layer - 1), gapAt(a), 0);
      // the thread belongs to move b: same opacity and weight as b's line
      stroke(col(hex, 0.95 * pathAlpha(b.layer)));
      strokeWeight(pathWeight(b.layer));
      seg(p1, p2);
    }
  }
  drawingContext.setLineDash([]);
}

// Moves: solid for both sides in "color" themes; Black dashed in "mark" themes.
// Captures keep their side's line; only the target gets the capture outline.
function drawMoves() {
  strokeWeight(T.sides === "color" ? 1.2 : 1);
  for (const m of moves) {
    drawingContext.setLineDash(T.sides === "mark" && m.side === "black" ? [4, 2] : []);
    stroke(col(T[m.side], 0.95 * pathAlpha(m.layer)));
    strokeWeight(pathWeight(m.layer));
    const [p1, p2] = trimSeg(project(m.from.f, m.from.r, m.layer - 1), project(m.to.f, m.to.r, m.layer), 0, gapAt(m));
    seg(p1, p2);
  }
  drawingContext.setLineDash([]);
}

// Gap a line keeps from the piece at a move's target (larger for captures, to clear the ring).
const gapAt = m => (m.capture ? CFG.captureGap : CFG.lineGap);

// Shorten a screen segment by ga px at its start and gb px at its end, so lines point at a
// piece without touching it. Very short segments (e.g. seen end-on) are dropped.
function trimSeg(a, b, ga, gb) {
  const d = dist(a.x, a.y, b.x, b.y);
  if (d <= ga + gb + 1) return [a, a];
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
  return [{ x: a.x + ux * ga, y: a.y + uy * ga }, { x: b.x - ux * gb, y: b.y - uy * gb }];
}

function drawTargets() {
  rectMode(CENTER);
  for (const m of moves) {
    const p = project(m.to.f, m.to.r, m.layer);
    const a = pathAlpha(m.layer);
    if (!a) continue;
    const x = round(p.x), y = round(p.y);
    // the piece: shape = piece type, colour = side
    if (T.sides === "color") {
      // white: ivory with a thin black edge; black: solid black
      drawPiece(m.piece, x, y, CFG.pieceArea, col(T[m.side], a), m.side === "white" ? col(T.black, a) : null, false);
    } else {
      // one colour: White filled, Black hollow
      drawPiece(m.piece, x, y, CFG.pieceArea, col(T.white, a), null, m.side === "black");
    }
    // a capture adds an outline around the piece (with a keyline where the theme has one)
    if (m.capture) {
      noFill();
      if (T.keyline) {
        stroke(col(T.keyline, a)); strokeWeight(1); rect(x, y, 19, 19);
        stroke(col(T.capt, a)); strokeWeight(2); rect(x, y, 16, 16);
      } else {
        stroke(col(T.capt, a)); strokeWeight(1); rect(x, y, 15, 15);
      }
    }
  }
  rectMode(CORNER);
}

// Draw a piece shape centred on x, y, scaled to cover "area" px².
// fillC: piece colour; edge: thin outline colour or null; hollow: outline only (one-colour themes).
function drawPiece(type, x, y, areaPx, fillC, edge, hollow) {
  const S = SHAPES[type];
  const k = sqrt(areaPx / S.area);
  if (S.strokes) {
    strokeCap(SQUARE); strokeJoin(MITER); noFill();
    const lines = () => S.strokes.forEach(([a, b]) => line(x + a[0] * k, y + a[1] * k, x + b[0] * k, y + b[1] * k));
    if (edge) { stroke(edge); strokeWeight(S.w * k + 1.2); lines(); }
    stroke(fillC); strokeWeight(hollow ? max(1, S.w * k * 0.5) : S.w * k); lines();
    strokeCap(ROUND);
    return;
  }
  if (hollow) { noFill(); stroke(fillC); strokeWeight(1); }
  else {
    fill(fillC);
    if (edge) { stroke(edge); strokeWeight(0.6); } else noStroke();
  }
  if (S.circle) circle(x, y, 2 * S.circle * k);
  else {
    beginShape();
    S.poly.forEach(([px, py]) => vertex(x + px * k, y + py * k));
    endShape(CLOSE);
  }
}

function crosshair(x, y) {
  const arms = () => {
    line(x - 26, y, x - 12, y); line(x + 12, y, x + 26, y);
    line(x, y - 26, x, y - 12); line(x, y + 12, x, y + 26);
  };
  if (T.keyline) { stroke(T.keyline); strokeWeight(3.2); arms(); }
  glow(true);
  stroke(T.focus); strokeWeight(T.keyline ? 1.4 : 1); arms();
  glow(false);
}

function drawHover() {
  if (!hover) return;
  if (hover.quad) {
    // the hovered piece's cell, outlined
    noFill();
    if (T.keyline) { stroke(T.keyline); strokeWeight(3); quadPath(hover.quad); }
    glow(true); stroke(T.focus); strokeWeight(1.4); quadPath(hover.quad); glow(false);
  } else ring(hover.x, hover.y);
}

// Hover mark for an empty coordinate: a circle around the dot (keyline + glow where the theme has them).
function ring(x, y, d = 20) {
  noFill();
  if (T.keyline) { stroke(T.keyline); strokeWeight(3.2); circle(x, y, d); }
  glow(true); stroke(T.focus); strokeWeight(T.keyline ? 1.4 : 1); circle(x, y, d); glow(false);
}

function quadPath(q) {
  beginShape();
  q.forEach(p => vertex(p.x, p.y));
  endShape(CLOSE);
}

// Circle on the corner the next RESET click puts bottom-left (A1 or H8), on the scrubbed layer.
function highlightCorner(k) {
  const p = project(k, k, focus);
  const x = round(p.x), y = round(p.y);
  noFill();
  if (T.keyline) { stroke(T.keyline); strokeWeight(3.5); circle(x, y, 24); }
  glow(true);
  stroke(T.focus); strokeWeight(1.5); circle(x, y, 24);
  glow(false);
  chip(k ? "H8" : "A1", x + 16, y - 26);
}

function drawScanlines() {
  if (!scan || !CFG.scanlines) return;
  stroke(col("#000000", CFG.scanlines));
  strokeWeight(1);
  for (let y = 0.5; y < height; y += 3) line(0, y, width, y);
}

// ---------- HUD ----------

// Small label box: on the bezel colour where the theme has one, so no text sits on the screen.
function chip(label, x, y) {
  textFont("VT323"); textSize(18); textAlign(LEFT, BASELINE);
  const w = textWidth(label) + 16;
  stroke(T.keyline || T.focusHud); strokeWeight(1);
  fill(hudBg());
  rect(x, y, w, 22);
  noStroke(); fill(T.bezel ? T.ink : T.focusHud);
  text(label, x + 8, y + 16);
}

function drawTooltip() {
  if (!hover) return;
  const what = hover.move ? " · " + (hover.l % 2 ? ceil(hover.l / 2) + ". " : ceil(hover.l / 2) + "... ") + hover.move.san : "";
  chip("[ " + FILES[hover.f] + (hover.r + 1) + " · Z" + nf(hover.l, 2) + what + " ]", hover.x + 18, hover.y - 40);
}

// Top band and the left column form the bezel; the rest is the screen.
function drawBands() {
  if (T.bezel) {
    noStroke(); fill(T.bezel);
    rect(0, 0, width, CFG.topBand);
    rect(0, CFG.topBand, CFG.side.w, height - CFG.topBand);
  }
  stroke(T.bezel ? T.ink : T.dim); strokeWeight(1);
  line(0, CFG.topBand + 0.5, width, CFG.topBand + 0.5);
  line(CFG.side.w + 0.5, CFG.topBand, CFG.side.w + 0.5, height);
}

function drawHud() {
  noStroke();
  textAlign(LEFT, BASELINE);
  textFont("VT323");
  fill(T.ink); textSize(22);
  text("GRID_LAB", 24, 36);
  fill(T.dim); textSize(17);
  const deg = ((degrees(yaw) % 360) + 360) % 360;
  text("ORTHO · YAW " + nf(round(deg), 3) + "° · TILT " + nf(round(tilt), 2) + "° · FIT " + nf(VIEW.z * zoomUser, 1, 2) + " · " + themeName.toUpperCase() + (scan ? " · SCAN" : ""), 24, 58);

  drawHelp();
  if (drag === "view") {
    noStroke(); fill(T.focusHud); textSize(17); textAlign(RIGHT, BASELINE);
    text(axis ? "AXIS LOCK: " + (axis === "yaw" ? "ROTATE" : "TILT") : "AXIS: …", width - 24, 58);
  }
}

// Help: only a "HELP (?)" label shows. Within CFG.helpNear px of it, the label fades out and
// the guidance text fades in (two lines, right-aligned).
function helpRect() {
  textFont("VT323"); textSize(19);
  const w = textWidth("HELP") + 34;
  return { x: width - 24 - w, y: 18, w, h: 26 };
}

function drawHelp() {
  const B = helpRect();
  const dx = max(B.x - mouseX, 0, mouseX - (B.x + B.w)), dy = max(B.y - mouseY, 0, mouseY - (B.y + B.h));
  const near = !drag && mouseY < CFG.topBand + CFG.helpNear && dist(0, 0, dx, dy) < CFG.helpNear;
  helpFade = lerp(helpFade, near ? 1 : 0, 0.18);
  textFont("VT323"); noStroke();
  // label
  const a = 1 - helpFade;
  if (a > 0.01) {
    fill(col(T.ink, a)); textSize(19); textAlign(LEFT, CENTER);
    text("HELP", B.x, B.y + B.h / 2 - 2);
    noFill(); stroke(col(T.ink, a)); strokeWeight(1);
    circle(B.x + B.w - 11, B.y + B.h / 2, 20);
    noStroke(); fill(col(T.ink, a)); textAlign(CENTER, CENTER);
    text("?", B.x + B.w - 11, B.y + B.h / 2 - 2);
  }
  // guidance
  if (helpFade > 0.01) {
    fill(col(T.dim, helpFade)); textSize(17); textAlign(RIGHT, BASELINE);
    text("DRAG CLOUD: ROTATE OR TILT (ONE AXIS, 10°) · CLICK A LAYER: JUMP THERE · WHEEL: ZOOM / SCRUB", width - 24, 36);
    text("↑↓ PLY · ←→ 10° · 1 FRONT 2 ANGLED 3 TOP · G GAME · T THEME · S SCAN", width - 24, 58);
  }
}

// ---------- activity HUD: moves into each file (up) and rank (down), right side ----------
// One square-cornered unit per move into a file / rank, up to the current ply. Stacked from the axis outward:
// White, Black, then captures. The current move's file and rank light up in the focus colour.

function activity() {
  const files = Array.from({ length: 8 }, () => ({ w: 0, b: 0, x: 0 }));
  const ranks = Array.from({ length: 8 }, () => ({ w: 0, b: 0, x: 0 }));
  for (let i = 0; i < focus; i++) {
    const m = moves[i], k = m.capture ? "x" : m.side === "white" ? "w" : "b";
    files[m.to.f][k]++;
    ranks[m.to.r][k]++;
  }
  return { files, ranks };
}

function activityRect() {
  const H = CFG.hist, w = 8 * H.col + 7 * H.gap + 2 * H.pad, h = 2 * H.maxH + 2 * H.pad + 32;
  return { x: width - H.margin - w, y: cloudCY() - h / 2, w, h };
}

// Mouse over any of the right-hand HUD panels (legend, activity, captures).
function overActivity() {
  return [legendRect(), activityRect(), capturesRect()].some(A =>
    mouseX > A.x && mouseX < A.x + A.w && mouseY > A.y && mouseY < A.y + A.h);
}

// Shape legend: top of the screen, aligned with the activity panel. Its right margin
// equals its distance from the top band.
function legendRect() {
  const A = activityRect();
  return { x: A.x, y: CFG.topBand + CFG.hist.margin, w: A.w, h: 34 };
}

function drawShapeLegend() {
  const L = legendRect(), H = CFG.hist;
  noStroke(); fill(T.bezel ? H.panel : hudBg()); rect(L.x, L.y, L.w, L.h);
  const items = ["P", "N", "B", "R", "Q", "K"], step = (L.w - 2 * H.pad) / items.length;
  textFont("VT323"); textSize(17); textAlign(LEFT, CENTER);
  items.forEach((t, i) => {
    const x = L.x + H.pad + i * step + 6, y = L.y + L.h / 2;
    drawPiece(t, x, y, 64, color(T.ink), null, false);
    noStroke(); fill(T.ink); text(t, x + 10, y - 2);
  });
}

// Captured pieces, below the activity panel: one row per side, in order of capture.
// Each taken piece is drawn as its own shape and colour; a small side marker starts the row.
function capturesRect() {
  const A = activityRect();
  return { x: A.x, y: A.y + A.h + 12, w: A.w, h: 2 * 24 + 2 * 10 };
}

function drawCaptures() {
  const C = capturesRect(), H = CFG.hist;
  noStroke(); fill(T.bezel ? H.panel : hudBg()); rect(C.x, C.y, C.w, C.h);
  const rows = { white: [], black: [] };
  for (let i = 0; i < focus; i++) if (moves[i].capture) rows[moves[i].side].push(moves[i]);
  ["white", "black"].forEach((side, r) => {
    const y = C.y + 10 + r * 24 + 12;
    // side marker: the capturing side
    fill(T[side]); stroke(T.black); strokeWeight(side === "white" ? 0.6 : 0);
    rect(C.x + H.pad, y - 4, 4, 8);
    // taken pieces, in the colour of the side that lost them
    const lost = side === "white" ? "black" : "white";
    rows[side].forEach((m, i) => {
      const x = C.x + H.pad + 20 + i * 18;
      if (x > C.x + C.w - H.pad) return;
      const fillC = T.sides === "color" ? color(T[lost]) : color(T.ink);
      const edge = T.sides === "color" && lost === "white" ? color(T.black) : null;
      drawPiece(m.captured || "P", x, y, 56, fillC, edge, T.sides === "mark" && lost === "black");
      if (focus === m.layer) { noFill(); stroke(T.focus); strokeWeight(1.2); rect(x - 8, y - 8, 16, 16); }
    });
  });
}

function drawActivity() {
  const H = CFG.hist, A = activityRect(), { files, ranks } = activity();
  const axis = A.y + A.h / 2, cur = focus ? moves[focus - 1] : null;
  const total = c => c.w + c.b + c.x;
  const maxN = max(1, ...files.map(total), ...ranks.map(total));
  const u = min(H.unit, (H.maxH - 10) / maxN - H.unitGap);   // pills shrink for busy games
  const colX = i => A.x + H.pad + i * (H.col + H.gap);

  noStroke(); fill(T.bezel ? H.panel : hudBg()); rect(A.x, A.y, A.w, A.h);
  // axis
  stroke(T.ink); strokeWeight(1); line(A.x + H.pad - 4, axis + 0.5, A.x + A.w - H.pad + 4, axis + 0.5);
  textFont("VT323"); textSize(16); noStroke();
  const stack = (c, x, dir, hot) => {
    let y = axis + dir * 16;                                   // start beyond the label row
    const order = [["w", T.white], ["b", T.black], ["x", T.capt]];
    for (const [k, hex] of order) for (let j = 0; j < c[k]; j++) {
      fill(hex); noStroke();
      rect(x, dir < 0 ? y - u : y, H.col, u);
      y += dir * (u + H.unitGap);
    }
    if (hot) { // outline the column's latest unit area: the current move lands here
      noFill(); stroke(T.focus); strokeWeight(1.2);
      rect(x - 2, dir < 0 ? y + H.unitGap - 2 : axis + dir * 16 - 2, H.col + 4, abs(y - (axis + dir * 16)) - H.unitGap + 4);
    }
  };
  for (let i = 0; i < 8; i++) {
    const hotF = cur && cur.to.f === i, hotR = cur && cur.to.r === i;
    stack(files[i], colX(i), -1, hotF && total(files[i]) > 0);
    stack(ranks[i], colX(i), 1, hotR && total(ranks[i]) > 0);
    noStroke(); textAlign(CENTER, CENTER); textSize(16);
    fill(hotF ? T.focus : T.ink); text("ABCDEFGH"[i], colX(i) + H.col / 2, axis - 8);
    fill(hotR ? T.focus : T.ink); text(i + 1, colX(i) + H.col / 2, axis + 8);
  }
}

// ---------- game picker + upload: row at the top of the left column ----------
// Imported games are listed above the demos, separated by a divider.

function loadGame(i) {
  gameIdx = i;
  moves = GAMES[i].data;
  LAYERS = moves.length;
  focus = LAYERS;
  scrollCur = 0;
  gameMenu = false;
}

const gameLabel = i => GAMES[i].name + " · " + GAMES[i].data.length + " PLY";
const pickerRowY = () => CFG.topBand + CFG.side.pad;

function gameChipRect() {
  const S = CFG.side;
  return { x: S.pad, y: pickerRowY(), w: S.w - 2 * S.pad - CFG.uploadW - 10, h: CFG.pickerH };
}

function uploadRect() {
  const B = gameChipRect();
  return { x: B.x + B.w + 10, y: B.y, w: CFG.uploadW, h: B.h };
}

const inRect = B => mouseX > B.x && mouseX < B.x + B.w && mouseY > B.y && mouseY < B.y + B.h;
const overGameChip = () => inRect(gameChipRect());
const overUpload = () => inRect(uploadRect());

// Menu rows: imported games first, then a divider, then the demos.
function menuRows() {
  const rows = [];
  GAMES.forEach((g, i) => { if (g.user) rows.push(i); });
  if (rows.length) rows.push("divider");
  GAMES.forEach((g, i) => { if (!g.user) rows.push(i); });
  return rows;
}

function gameMenuRect() {
  const B = gameChipRect(), rows = menuRows();
  const h = rows.reduce((t, r) => t + (r === "divider" ? 9 : 34), 8);
  return { x: B.x, y: B.y + B.h + 4, w: CFG.side.w - 2 * CFG.side.pad, row: 34, h };
}

// Game index of the menu row under the mouse, or -1.
function gameMenuRow() {
  if (!gameMenu) return -1;
  const M = gameMenuRect();
  if (mouseX < M.x || mouseX > M.x + M.w) return -1;
  let y = M.y + 4;
  for (const r of menuRows()) {
    const h = r === "divider" ? 9 : M.row;
    if (r !== "divider" && mouseY >= y && mouseY < y + h) return r;
    y += h;
  }
  return -1;
}

// Fit a label into a width, cutting it with "…".
function fitText(t, w) {
  if (textWidth(t) <= w) return t;
  while (t.length > 1 && textWidth(t + "…") > w) t = t.slice(0, -1);
  return t + "…";
}

function drawPickerRow() {
  const B = gameChipRect(), on = (overGameChip() || gameMenu) && !uploadMode;
  textFont("VT323");
  // picker (inactive while importing)
  stroke(uploadMode ? T.dim : T.ink); strokeWeight(1); fill(on ? T.ink : hudBg());
  rect(B.x, B.y, B.w, B.h);
  noStroke(); fill(on ? hudBg() : uploadMode ? T.dim : T.ink); textSize(19); textAlign(LEFT, CENTER);
  text(fitText(gameLabel(gameIdx), B.w - 40), B.x + 10, B.y + B.h / 2 - 2);
  textAlign(RIGHT, CENTER); text(gameMenu ? "▴" : "▾", B.x + B.w - 10, B.y + B.h / 2 - 2);
  // UPLOAD / CANCEL
  const U = uploadRect(), uo = overUpload();
  stroke(uploadMode ? T.focusHud : T.ink); fill(uo ? T.ink : hudBg());
  rect(U.x, U.y, U.w, U.h);
  noStroke(); fill(uo ? hudBg() : uploadMode ? T.focusHud : T.ink); textAlign(CENTER, CENTER);
  text(uploadMode ? "CANCEL" : "UPLOAD", U.x + U.w / 2, U.y + U.h / 2 - 2);
}

function drawGameMenu() {
  if (!gameMenu) return;
  const M = gameMenuRect(), hov = gameMenuRow();
  stroke(T.ink); strokeWeight(1); fill(hudBg());
  rect(M.x, M.y, M.w, M.h);
  textFont("VT323");
  let y = M.y + 4;
  for (const r of menuRows()) {
    if (r === "divider") {
      stroke(T.dim); strokeWeight(1); line(M.x + 10, y + 4.5, M.x + M.w - 10, y + 4.5);
      y += 9;
      continue;
    }
    const g = GAMES[r], cur = r === gameIdx;
    noStroke();
    if (cur) { fill(T.ink); rect(M.x + 1, y, M.w - 2, M.row - 2); fill(T.focus); rect(M.x + 1, y, 5, M.row - 2); }
    else if (r === hov) { fill(col(T.ink, 0.1)); rect(M.x + 1, y, M.w - 2, M.row - 2); }
    const caps = g.data.filter(m => m.capture).length;
    const meta = nf(g.data.length, 2) + " · " + caps + "×";
    textSize(17); const mw = textWidth(meta);
    fill(cur ? hudBg() : T.dim); textAlign(RIGHT, CENTER);
    text(meta, M.x + M.w - 10, y + M.row / 2 - 2);
    fill(cur ? hudBg() : T.ink); textSize(18); textAlign(LEFT, CENTER);
    text(fitText(g.name, M.w - 34 - mw), M.x + 14, y + M.row / 2 - 2);
    y += M.row;
  }
}

// ---------- PGN import: the timeline area becomes a text field + SUBMIT ----------

function uploadRects() {
  const R = timelineRect(), th = round(height * 0.3);
  return { field: { x: R.x, y: R.y, w: R.w, h: th }, submit: { x: R.x, y: R.y + th + 12, w: R.w, h: 44 } };
}

function makePgnInput() {
  pgnInput = createElement("textarea");
  pgnInput.attribute("placeholder", "Paste PGN here: headers, comments and clock times are fine.\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 …");
  pgnInput.attribute("spellcheck", "false");
  pgnInput.style("position", "absolute");
  pgnInput.style("box-sizing", "border-box");
  pgnInput.style("padding", "10px 12px");
  pgnInput.style("font-family", "VT323, monospace");
  pgnInput.style("font-size", "18px");
  pgnInput.style("line-height", "1.25");
  pgnInput.style("resize", "none");
  pgnInput.style("outline", "none");
  pgnInput.style("border-radius", "0");
  pgnInput.hide();
}

function setUploadMode(on) {
  uploadMode = on;
  gameMenu = false;
  importError = "";
  if (on) {
    const F = uploadRects().field;
    pgnInput.position(F.x, F.y);
    pgnInput.size(F.w, F.h);
    pgnInput.style("background", hudBg());
    pgnInput.style("color", T.ink);
    pgnInput.style("border", "1px solid " + T.ink);
    pgnInput.value("");
    pgnInput.show();
    pgnInput.elt.focus();
  } else pgnInput.hide();
}

// Name from the PGN headers ("White – Black"), else "IMPORTED GAME n".
function pgnName(text) {
  const tag = k => (text.match(new RegExp("\\[" + k + "\\s+\"([^\"]*)\"\\]")) || [])[1];
  const w = tag("White"), b = tag("Black");
  importCount++;
  return (w && b ? w + " – " + b : "IMPORTED GAME " + importCount).toUpperCase();
}

function submitPgn() {
  const text = pgnInput.value();
  let data;
  try {
    data = analyse(text);
    if (!data.length) throw new Error("no moves found");
  } catch (e) {
    importError = String(e.message || e).toUpperCase();
    return;
  }
  GAMES.unshift({ name: pgnName(text), pgn: text, data, user: true });
  setUploadMode(false);
  loadGame(0);
}

function drawUpload() {
  const { field, submit } = uploadRects(), on = inRect(submit);
  // keep the field glued to its place (window resizes, theme changes)
  pgnInput.position(field.x, field.y);
  pgnInput.size(field.w, field.h);
  stroke(T.focusHud); strokeWeight(1); fill(on ? T.focusHud : hudBg());
  rect(submit.x, submit.y, submit.w, submit.h);
  noStroke(); fill(on ? hudBg() : T.focusHud); textFont("VT323"); textSize(20); textAlign(CENTER, CENTER);
  text("SUBMIT · IMPORT GAME", submit.x + submit.w / 2, submit.y + submit.h / 2 - 2);
  if (importError) {
    fill(T.captHud); textSize(17); textAlign(LEFT, TOP);
    text(importError, submit.x, submit.y + submit.h + 10, submit.w, 80);
  }
}

// ---------- timeline: scrubber + moves list as one unit (left column) ----------
// One tick per ply, ply 00 at the bottom, time rising upward like the layers. Revealed plies
// (1..focus) carry their move on their tick: move number, piece shape, move, capture mark.
// The current ply is the handle: an inverted row with a phosphor bar. Future plies show only
// a dim tick. The tick spacing scales with the available height.

function timelineRect() {
  const S = CFG.side, top = pickerRowY() + CFG.pickerH + 12;
  return { x: S.pad, y: top, w: S.w - 2 * S.pad, h: ctrlY() - 36 - top };
}

// Track = the part of the timeline that holds the ticks.
function track(R) {
  return { top: R.y + 48, bottom: R.y + R.h - 16 };
}

// Fit mode: all plies spread over the track. Window mode (long games): fixed row height,
// the list scrolls under a handle that stays in the middle until an end is reached.
function stepPx(R) {
  const t = track(R);
  return max(CFG.rowMin, (t.bottom - t.top) / LAYERS);
}

function visibleSteps(R) {
  const t = track(R);
  return min(LAYERS, floor((t.bottom - t.top) / stepPx(R)));
}

const windowed = R => visibleSteps(R) < LAYERS;

// First visible ply: keeps the current ply in the middle, clamped at both ends.
function scrollTarget(R) {
  if (!windowed(R)) return 0;
  const V = visibleSteps(R);
  return constrain(focus - floor(V / 2), 0, LAYERS - V);
}

function tickY(R, i) {
  return track(R).bottom - (i - scrollCur) * stepPx(R);
}

function overTimeline() {
  if (uploadMode) return false;
  const R = timelineRect();
  return mouseX > R.x && mouseX < R.x + R.w && mouseY > R.y && mouseY < R.y + R.h;
}

function plyAtY(y) {
  const R = timelineRect();
  return constrain(round(scrollCur + (track(R).bottom - y) / stepPx(R)), 0, LAYERS);
}

// Overview rail (window mode): the whole game on the timeline's left edge.
function overRail() {
  const R = timelineRect(), t = track(R);
  return windowed(R) && mouseX > R.x && mouseX < R.x + 14 && mouseY > t.top - 4 && mouseY < t.bottom + 4;
}

function railToMouse() {
  const t = track(timelineRect());
  focus = constrain(round(((t.bottom - mouseY) / (t.bottom - t.top)) * LAYERS), 0, LAYERS);
}

// Press on the timeline: jump to the ply under the mouse, then drag relative to it.
// Dragging moves one ply per row of mouse travel; the window follows the handle.
function startScrub(jump) {
  if (jump) focus = plyAtY(mouseY);
  dragStart = { y: mouseY, ply: focus };
}

function scrubToMouse() {
  if (!dragStart) return;
  focus = constrain(dragStart.ply + round((dragStart.y - mouseY) / stepPx(timelineRect())), 0, LAYERS);
}

// While scrubbing past the track's top or bottom edge, keep scrolling; faster the further out.
function autoScroll() {
  if (drag !== "scrub" || !dragStart) return;
  const R = timelineRect(), t = track(R);
  let v = 0;
  if (mouseY < t.top) v = 0.04 + (t.top - mouseY) * 0.004;
  if (mouseY > t.bottom) v = -(0.04 + (mouseY - t.bottom) * 0.004);
  if (!v) return;
  dragStart.acc = (dragStart.acc || 0) + v;
  while (abs(dragStart.acc) >= 1) {
    const d = Math.sign(dragStart.acc);
    dragStart.ply += d;
    dragStart.acc -= d;
  }
  scrubToMouse();
}

function drawTimeline() {
  const R = timelineRect(), t = track(R), step = stepPx(R);
  scrollCur = lerp(scrollCur, scrollTarget(R), 0.3);
  if (abs(scrollCur - scrollTarget(R)) < 0.01) scrollCur = scrollTarget(R);
  const rowH = min(26, step - 2), win = windowed(R), V = visibleSteps(R);

  fill(hudBg()); stroke(T.ink); strokeWeight(1);
  rect(R.x, R.y, R.w, R.h);
  textFont("VT323"); textSize(18); noStroke(); fill(T.ink);
  textAlign(LEFT, BASELINE); text("T/Z SCRUB", R.x + 12, R.y + 26);
  fill(T.focusHud); textAlign(RIGHT, BASELINE); text("MOVE " + nf(ceil(focus / 2), 2) + " · PLY " + nf(focus, 2) + "/" + nf(LAYERS, 2), R.x + R.w - 12, R.y + 26);
  stroke(T.ink); line(R.x + 10, R.y + 36.5, R.x + R.w - 10, R.y + 36.5);

  // rows live in a clipped window, so they scroll cleanly under the header
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.rect(R.x + 1, R.y + 38, R.w - 2, R.h - 39);
  drawingContext.clip();

  // progress: a thin bar from ply 00 up to the current ply
  noStroke(); fill(T.ink);
  rect(R.x + 76, tickY(R, focus), 2, tickY(R, 0) - tickY(R, focus));

  const hoverPly = overTimeline() && !overRail() && drag !== "scrub" ? plyAtY(mouseY) : null;
  const i0 = max(0, floor(scrollCur) - 1), i1 = min(LAYERS, ceil(scrollCur + V) + 1);
  for (let i = i0; i <= i1; i++) {
    const y = round(tickY(R, i)) + 0.5, cur = i === focus, past = i < focus;
    if (cur) {
      noStroke(); fill(T.ink); rect(R.x + 1, y - rowH / 2, R.w - 2, rowH);
      fill(T.focus); rect(R.x + 1, y - rowH / 2, 5, rowH);
    } else if (i === hoverPly) {
      noStroke(); fill(col(T.ink, 0.1)); rect(R.x + 1, y - rowH / 2, R.w - 2, rowH);
    }
    const ink = cur ? hudBg() : T.ink;
    // tick + label
    // full moves (after Black, even plies) get a long tick and their move number;
    // White's half-move is a short dash without a label
    const full = i % 2 === 0;
    stroke(cur ? T.focus : past ? T.ink : T.dim); strokeWeight(cur ? 2 : 1);
    line(R.x + (full ? 44 : 58), y, R.x + 70, y);
    noStroke(); textSize(17); textAlign(RIGHT, CENTER);
    fill(cur ? T.focus : past ? T.ink : T.dim);
    if (full) text(nf(i / 2, 2), R.x + 36, y - 2);
    if (i > focus) continue;           // future plies: tick only
    textAlign(LEFT, CENTER); textSize(18);
    if (i === 0) { fill(cur ? ink : T.dim); text("START", R.x + 90, y - 2); continue; }
    const m = moves[i - 1];
    // piece shape in its side colour (ivory pieces keep their dark edge)
    const fillC = T.sides === "color" ? color(T[m.side]) : color(ink);
    const edge = T.sides === "color" ? (m.side === "white" ? color(T.black) : cur ? color(hudBg()) : null) : null;
    drawPiece(m.piece, R.x + 98, y, 70, fillC, edge, T.sides === "mark" && m.side === "black");
    sanText(m.san, R.x + 114, y - 2, ink, cur ? T.capt : T.captHud);
  }

  if (win) {
    // dithered fades at the edges where the list continues, with counters
    const above = LAYERS - ceil(scrollCur + V - 0.01), below = floor(scrollCur + 0.01);
    if (above > 0) ditherFade(R.x + 1, R.y + 38, R.w - 2, 30, true);
    if (below > 0) ditherFade(R.x + 1, R.y + R.h - 31, R.w - 2, 30, false);
    noStroke(); fill(T.dim); textSize(16); textAlign(RIGHT, CENTER);
    if (above > 0) text("▲ " + nf(above, 2) + " MORE", R.x + R.w - 12, R.y + 50);
    if (below > 0) text("▼ " + nf(below, 2) + " EARLIER", R.x + R.w - 12, R.y + R.h - 12);
  }
  drawingContext.restore();

  if (win) {
    // overview rail: whole game, visible window as a thumb, current ply as a mark
    const rx = R.x + 6, toY = i => t.bottom - (i / LAYERS) * (t.bottom - t.top);
    noStroke(); fill(col(T.ink, 0.25)); rect(rx, t.top, 2, t.bottom - t.top);
    fill(T.ink); rect(rx - 1, toY(scrollCur + V), 4, toY(scrollCur) - toY(scrollCur + V));
    fill(T.focusHud); rect(rx - 3, toY(focus) - 1.5, 8, 3);
  }
}

// Ordered-dither fade into the panel colour (Bayer 4x4, 3 px cells): our "more content" edge.
function ditherFade(x, y, w, h, fromTop) {
  noStroke(); fill(hudBg());
  const c = 3;
  for (let j = 0; j < h / c; j++) {
    const k = fromTop ? 1 - j / (h / c) : j / (h / c);   // 1 = solid at the outer edge
    for (let i = 0; i < w / c; i++) if (BAYER[i % 4][j % 4] < k * 16) rect(x + i * c, y + j * c, c, c);
  }
}

// SAN in its own case; the capture "x" in the capture colour.
function sanText(san, x, y, ink, xCol) {
  noStroke(); textAlign(LEFT, CENTER);
  for (const ch of san) {
    fill(ch === "x" ? xCol : ink);
    text(ch, x, y);
    x += textWidth(ch);
  }
}

// ---------- grip handle: on the timeline's right edge, riding with the current ply ----------
// A second way to scrub: grab it and drag up or down.

function gripRect() {
  const R = timelineRect();
  return { x: R.x + R.w - 8, y: tickY(R, focus) - 18, w: 24, h: 36 };
}

function overGrip() {
  if (uploadMode) return false;
  const G = gripRect();
  return mouseX > G.x - 4 && mouseX < G.x + G.w + 4 && mouseY > G.y - 4 && mouseY < G.y + G.h + 4;
}

function drawGrip() {
  const G = gripRect(), on = overGrip() || drag === "scrub";
  noStroke(); fill(T.ink);
  rect(G.x, G.y, G.w, G.h, 6);
  fill(on ? T.focus : T.dim);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) circle(G.x + 8 + c * 8, G.y + 10 + r * 8, 5);
}

// ---------- controls: three buttons under the timeline ----------

function ctrlY() {
  return height - CFG.side.pad - 24 - CFG.side.ctrlH;
}

function ctrlRect(i) {
  const S = CFG.side, gap = 10, w = (S.w - 2 * S.pad - 2 * gap) / 3;
  return { x: S.pad + i * (w + gap), y: ctrlY(), w, h: S.ctrlH };
}

// ---------- reset button: left of the scrub pane ----------

function resetRect() {
  return ctrlRect(0);
}

function overReset() {
  const B = resetRect();
  return mouseX > B.x && mouseX < B.x + B.w && mouseY > B.y && mouseY < B.y + B.h;
}

function drawResetButton() {
  const B = resetRect(), on = overReset();
  const next = resetSide === "white" ? "H8" : "A1";
  const label = "⟲ " + next;
  stroke(resetSide ? T.focusHud : T.ink); strokeWeight(1);
  fill(on ? T.ink : hudBg());
  rect(B.x, B.y, B.w, B.h);
  noStroke(); fill(on ? hudBg() : T.ink);
  textFont("VT323"); textSize(19); textAlign(CENTER, CENTER);
  text("[ " + label + " ]", B.x + B.w / 2, B.y + B.h / 2 - 2);
  fill(resetSide ? T.focusHud : T.dim); textSize(16); textAlign(CENTER, TOP);
  text(resetSide ? "FLIP · " + (resetSide === "white" ? "A1" : "H8") + " LOW" : "RESET VIEW", B.x + B.w / 2, B.y + B.h + 6);
}

// First click (or after any move): top-down, A1 bottom-left. Next clicks flip A1 <-> H8.
function pressReset() {
  resetSide = resetSide === "white" ? "black" : "white";
  targetTilt = 90;
  zoomUser = 1;
  turnTo(resetSide === "white" ? 0 : 180);
}

// Turn the shortest way to an absolute yaw angle (degrees).
function turnTo(deg) {
  const cur = degrees(targetYaw);
  const delta = ((((deg - cur) % 360) + 540) % 360) - 180;
  targetYaw = radians(cur + delta);
}

// ---------- history slider: right of the scrub pane ----------

function histRect() {
  return ctrlRect(1);
}

function overHist() {
  const B = histRect();
  return mouseX > B.x - 6 && mouseX < B.x + B.w + 6 && mouseY > B.y - 6 && mouseY < B.y + B.h + 6;
}

function histX(B, v) {
  return B.x + 10 + v * (B.w - 20);
}

function setHistory() {
  const B = histRect();
  histValue = constrain(round(((mouseX - B.x - 10) / (B.w - 20)) * 10) / 10, 0, 1);
}

function drawHistory() {
  const B = histRect();
  fill(hudBg()); stroke(T.ink); strokeWeight(1);
  rect(B.x, B.y, B.w, B.h);
  for (let i = 0; i <= 10; i++) {
    const x = round(histX(B, i / 10)) + 0.5, big = i % 5 === 0;
    stroke(i / 10 <= histValue ? T.ink : T.dim);
    line(x, B.y + B.h / 2 - (big ? 10 : 5), x, B.y + B.h / 2 + (big ? 10 : 5));
  }
  const hx = round(histX(B, histValue));
  noStroke(); fill(histMode ? T.focusHud : T.ink);
  rect(hx - 4, B.y + 8, 8, B.h - 16);
  textFont("VT323"); textSize(16);
  fill(histMode ? T.focusHud : T.dim); textAlign(CENTER, TOP);
  text("HISTORY " + round(histValue * 100) + "%", B.x + B.w / 2, B.y + B.h + 6);
}

// ---------- trail slider: right of the history slider ----------

function trailRect() {
  return ctrlRect(2);
}

function overTrail() {
  const B = trailRect();
  return mouseX > B.x - 6 && mouseX < B.x + B.w + 6 && mouseY > B.y - 6 && mouseY < B.y + B.h + 6;
}

function setTrail() {
  const B = trailRect();
  trailValue = constrain(round(((mouseX - B.x - 10) / (B.w - 20)) * 10) / 10, 0, 1);
}

function drawTrail() {
  const B = trailRect(), active = drag === "trail" || overTrail();
  fill(hudBg()); stroke(T.ink); strokeWeight(1);
  rect(B.x, B.y, B.w, B.h);
  for (let i = 0; i <= 10; i++) {
    const x = round(histX(B, i / 10)) + 0.5, big = i % 5 === 0;
    stroke(i / 10 <= trailValue ? T.ink : T.dim);
    line(x, B.y + B.h / 2 - (big ? 10 : 5), x, B.y + B.h / 2 + (big ? 10 : 5));
  }
  const hx = round(histX(B, trailValue));
  noStroke(); fill(active ? T.focusHud : T.ink);
  rect(hx - 4, B.y + 8, 8, B.h - 16);
  textFont("VT323"); textSize(16);
  fill(active ? T.focusHud : T.dim); textAlign(CENTER, TOP);
  text("TRAIL " + round(trailValue * 100) + "% · " + trailLen(), B.x + B.w / 2, B.y + B.h + 6);
}

// ---------- hover ----------

// Hover, two passes:
// 1) cells that hold a piece: the whole chess cell is the target. In an orthographic view a
//    cell is always a parallelogram on screen, so this works at any rotation or tilt. Near the
//    front view cells get very flat; then a radius around the piece is used instead.
// 2) otherwise the nearest empty dot, as before.
// The cell closest to the camera wins.
// maxL: highest layer that can be picked; force: also pick while a drag is active (clicks).
function findHover(maxL = focus, force = false) {
  if ((drag && !force) || gameMenu || overActivity() || mouseX < CFG.side.w || mouseY < CFG.topBand) return null;
  let cell = null;
  for (const m of moves) {
    if (m.layer > maxL || (m.layer <= focus && !inTrail(m.layer))) continue;
    const { f, r } = m.to, l = m.layer;
    const q = [project(f - 0.5, r - 0.5, l), project(f + 0.5, r - 0.5, l), project(f + 0.5, r + 0.5, l), project(f - 0.5, r + 0.5, l)];
    const c = project(f, r, l);
    const flat = quadHeight(q) < CFG.cellMinPx;
    const hit = flat ? dist(mouseX, mouseY, c.x, c.y) < CFG.lineGap + 4 : inQuad(mouseX, mouseY, q);
    if (hit && (!cell || c.depth > cell.depth)) cell = { f, r, l, x: round(c.x), y: round(c.y), depth: c.depth, quad: q, move: m };
  }
  if (cell) return cell;
  let best = null;
  for (let l = 0; l <= maxL; l++) {
    for (let f = 0; f < 8; f++) {
      for (let r = 0; r < 8; r++) {
        const p = project(f, r, l);
        if (dist(mouseX, mouseY, p.x, p.y) < CFG.hoverRadius && (!best || p.depth > best.depth)) {
          best = { f, r, l, x: round(p.x), y: round(p.y), depth: p.depth };
        }
      }
    }
  }
  return best;
}

// Point in convex quad (screen space): same side of all four edges.
function inQuad(px, py, q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    const c = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (c !== 0) {
      if (sign && Math.sign(c) !== sign) return false;
      sign = Math.sign(c);
    }
  }
  return true;
}

// Smallest height of the parallelogram: area / longest side.
function quadHeight(q) {
  const ax = q[1].x - q[0].x, ay = q[1].y - q[0].y, bx = q[3].x - q[0].x, by = q[3].y - q[0].y;
  const area = abs(ax * by - ay * bx);
  return area / max(1, dist(0, 0, ax, ay), dist(0, 0, bx, by));
}

function updateCursor() {
  if (gameMenu || overGameChip() || overUpload()) { cursor(gameMenu && gameMenuRow() < 0 ? ARROW : HAND); return; }
  if (uploadMode) { cursor(inRect(uploadRects().submit) ? HAND : ARROW); return; }
  if (drag === "view") cursor("grabbing");
  else if (drag === "scrub" || drag === "rail" || overGrip() || overRail()) cursor("ns-resize");
  else if (overTimeline() || overReset() || overHist() || overTrail() || drag === "hist" || drag === "trail" || hover) cursor(HAND);
  else if (overCloud()) cursor("grab");
  else cursor(ARROW);
}

// ---------- input ----------

function mousePressed() {
  if (gameMenu) {
    const r = gameMenuRow();
    if (r >= 0) loadGame(r);
    gameMenu = false;
    return;
  }
  if (overUpload()) { setUploadMode(!uploadMode); return; }
  if (uploadMode) {
    if (inRect(uploadRects().submit)) submitPgn();
    return;                                  // the text field handles its own clicks
  }
  if (overGameChip()) { gameMenu = true; return; }
  if (overReset()) { pressReset(); return; }
  if (overTrail()) { drag = "trail"; setTrail(); return; }
  if (overHist()) { drag = "hist"; setHistory(); return; }
  if (overGrip()) { drag = "scrub"; startScrub(false); return; }
  if (overRail()) { drag = "rail"; railToMouse(); return; }
  if (overTimeline()) { drag = "scrub"; startScrub(true); }
  else if (overCloud()) {
    drag = "view";
    axis = null;
    // remember what is under the mouse: a click (press + release without dragging) on a
    // layer jumps the scrubber there. The faint layers just above the scrub count too.
    const pick = findHover(min(LAYERS, focus + CFG.above.length), true);
    dragFrom = { x: mouseX, y: mouseY, yaw: degrees(targetYaw), tilt: targetTilt, pick };
  }
}

function mouseDragged() {
  if (drag === "scrub") scrubToMouse();
  if (drag === "rail") railToMouse();
  if (drag === "hist") setHistory();
  if (drag === "trail") setTrail();
  if (drag === "view") {
    const dx = mouseX - dragFrom.x, dy = mouseY - dragFrom.y;
    // the first real movement decides the axis; it stays locked until release
    if (!axis && dist(0, 0, dx, dy) > CFG.lockAfter) {
      axis = abs(dx) >= abs(dy) ? "yaw" : "tilt";
      resetSide = null; // the grid moved: next reset goes back to A1
    }
    if (axis === "yaw") targetYaw = radians(snap(dragFrom.yaw + dx * CFG.dragYaw));
    if (axis === "tilt") targetTilt = constrain(snap(dragFrom.tilt + dy * CFG.dragTilt), 0, 90);
  }
}

function snap(deg) {
  return round(deg / CFG.snap) * CFG.snap;
}

// Is the mouse on (or near) the cloud? Uses the screen bounds of the whole volume.
function overCloud() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of [0, 7]) for (const r of [0, 7]) for (const l of [0, LAYERS]) {
    const p = project(f, r, l);
    x0 = min(x0, p.x); x1 = max(x1, p.x); y0 = min(y0, p.y); y1 = max(y1, p.y);
  }
  const m = CFG.cloudMargin;
  return mouseX > x0 - m && mouseX < x1 + m && mouseY > y0 - m && mouseY < y1 + m && mouseX > CFG.side.w && mouseY > CFG.topBand;
}

function mouseReleased() {
  if (drag === "view" && !axis && dragFrom && dragFrom.pick) focus = dragFrom.pick.l;
  drag = null;
  dragStart = null;
  axis = null;
}

function mouseWheel(e) {
  if (uploadMode && inRect(uploadRects().field)) return true;   // let the PGN field scroll
  // over the timeline the wheel scrubs; over the screen it zooms on top of the auto-fit
  if (overTimeline()) focus = constrain(focus + (e.deltaY > 0 ? -1 : 1), 0, LAYERS);
  else zoomUser = constrain(zoomUser * (e.deltaY > 0 ? 0.92 : 1.08), 0.4, 3);
  return false;
}

function keyPressed() {
  if (uploadMode) {                          // typing goes to the PGN field
    if (key === "Escape") setUploadMode(false);
    return true;
  }
  if (key === "ArrowUp") focus = min(focus + 1, LAYERS);
  if (key === "ArrowDown") focus = max(focus - 1, 0);
  if (["ArrowLeft", "ArrowRight", "1", "2", "3"].includes(key)) resetSide = null;
  if (key === "ArrowLeft") targetYaw = radians(snap(degrees(targetYaw) - CFG.snap));
  if (key === "ArrowRight") targetYaw = radians(snap(degrees(targetYaw) + CFG.snap));
  if (key === "1") { targetTilt = 0; turnTo(0); zoomUser = 1; }
  if (key === "2") { targetTilt = CFG.angled; turnTo(CFG.yaw); zoomUser = 1; }
  if (key === "3") { targetTilt = 90; turnTo(0); zoomUser = 1; }
  if (key === "g" || key === "G") loadGame((gameIdx + 1) % GAMES.length);
  if (key === "Escape") gameMenu = false;
  if (key === "t" || key === "T") {
    themeName = THEME_ORDER[(THEME_ORDER.indexOf(themeName) + 1) % THEME_ORDER.length];
    T = THEMES[themeName];
  }
  if (key === "s" || key === "S") scan = !scan;
  return false;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
