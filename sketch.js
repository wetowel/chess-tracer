// Chess Threads v8: a dot grid per move layer, styles in style.js.
// Every layer is an 8x8 grid of white dots, one per square.
// Layer 0 is the starting position; layer 1 is White's first move, and so on.
// Each move is a line from its start square on the layer below
// to its target square on its own layer (1. e4 = e2 on layer 0 -> e4 on layer 1).
// Scrub bar on the right (or arrow keys up/down): steps through the moves,
// layers above the scrubbed one fade out.
// Hover a dot to see its square, e.g. [ A7 ]. Hover a move or thread to highlight it.
// Drag up/down to tilt, scroll to zoom, button under the scrub bar to switch sides.

const ruyExchange = ["e2e4","e7e5","g1f3","b8c6","f1b5","a7a6","b5c6","d7c6","e1g1","f7f6"];
const italian     = ["e2e4","e7e5","g1f3","b8c6","f1c4","f8c5","c2c3","g8f6","d2d4","e5d4","c3d4"];

const SQ = 40;   // spacing of squares
const STEP = 30; // height per move
const SIDES = ["white", "black"];

let games = [];
let layers = 0;
const dots = new Map();    // target squares: "file,rank,layer" -> { side, capture, look }
const origins = new Map(); // start squares (layer below the move): "file,rank,layer" -> { side, look }

// Our own camera, so we can work out where each dot lands on screen.
let rotX, rotZ = 0, targetZ = 0, zoom = 1;
let viewSide = "white";
let focus = 0;        // the scrubbed layer; starts at the top (everything visible)
let cnv, label, hud, moveLabel;
let overUi = false;   // mouse is over the button or the scrub bar
let overScrub = false, scrubbing = false;
const scrub = {};     // the scrub bar's HTML elements

function setup() {
  cnv = createCanvas(windowWidth, windowHeight, WEBGL);
  rotX = STYLE.view.startTilt;
  games.push({ name: "Ruy Lopez", moves: ruyExchange, data: analyse(ruyExchange), look: STYLE.games.main });
  games.push({ name: "Italian",   moves: italian,     data: analyse(italian),     look: STYLE.games.overlay });
  layers = max(games.map(g => g.data.length));
  focus = layers;
  buildDots();
  makeLabel();
  makeMoveLabel();
  makeScrubber();
  makeHud(); // goes into the scrub bar's box, so after makeScrubber()
}

function draw() {
  background(STYLE.background);

  // turn smoothly towards the chosen side
  rotZ = lerp(rotZ, targetZ, STYLE.view.flipSpeed);
  if (abs(rotZ - targetZ) < 0.001) rotZ = targetZ;

  scale(zoom);
  rotateX(rotX);
  rotateZ(rotZ);
  translate(0, 0, -layers * STEP / 2); // centre the stack

  const hoverDot = findHoveredDot();
  const lit = findHoveredLines(hoverDot);
  drawGrid(hoverDot);
  drawAxisArrows();
  games.forEach((g, gi) => drawMoves(g, gi, lit));
  games.forEach((g, gi) => drawPaths(g, gi, lit));
  updateLabel(hoverDot, lit);
  updateMoveLabel();
}

// ---------- data ----------

const dotKey = (f, r, l) => f + "," + r + "," + l;
const moveKey = (gi, l) => "m" + gi + "_" + l;
const pathKey = (gi, side) => "p" + gi + side;
const state = on => (on ? "hover" : "rest");

// Opacity multiplier for a layer: full up to the scrubbed layer, faint above it.
const fade = l => (l <= focus ? 1 : STYLE.layers.aboveAlpha);

function gridPos(f, r) {
  return createVector((f - 3.5) * SQ, (3.5 - r) * SQ);
}

// "e4" -> { f: 4, r: 3 }
function parseSquare(s) {
  return { f: s.charCodeAt(0) - 97, r: int(s[1]) - 1 };
}

// Tracks which squares are occupied, so we know when a move is a capture.
function analyse(moves) {
  const occ = new Set();
  for (const f of "abcdefgh") for (const r of "1278") occ.add(f + r);
  return moves.map((m, i) => {
    const from = m.slice(0, 2), to = m.slice(2, 4);
    const capture = occ.has(to);
    occ.delete(from);
    occ.add(to);
    // castling also moves the rook
    if (m === "e1g1") { occ.delete("h1"); occ.add("f1"); }
    if (m === "e1c1") { occ.delete("a1"); occ.add("d1"); }
    if (m === "e8g8") { occ.delete("h8"); occ.add("f8"); }
    if (m === "e8c8") { occ.delete("a8"); occ.add("d8"); }
    const a = parseSquare(from), b = parseSquare(to);
    return {
      layer: i + 1,
      side: SIDES[i % 2],
      capture,
      fromF: a.f, fromR: a.r, from: gridPos(a.f, a.r), fromZ: i * STEP,       // layer below
      f: b.f,     r: b.r,     to: gridPos(b.f, b.r),   z: (i + 1) * STEP,     // its own layer
    };
  });
}

// Mark which grid dots are move targets and move origins. Fainter games go first,
// so where both openings use the same dot, the stronger one wins.
function buildDots() {
  [...games].sort((a, b) => a.look.alpha - b.look.alpha).forEach(g => {
    g.data.forEach(d => {
      dots.set(dotKey(d.f, d.r, d.layer), { side: d.side, capture: d.capture, look: g.look });
      origins.set(dotKey(d.fromF, d.fromR, d.layer - 1), { side: d.side, look: g.look });
    });
  });
}

// ---------- drawing ----------

function fillC(c, a) { fill(c[0], c[1], c[2], a); }

// 8x8 dots on every layer; targets and origins are the same dots, restyled.
function drawGrid(hovered) {
  noStroke();
  for (let l = 0; l <= layers; l++) {
    const k = fade(l);
    for (let f = 0; f < 8; f++) {
      for (let r = 0; r < 8; r++) {
        const p = gridPos(f, r);
        const key = dotKey(f, r, l);
        const d = dots.get(key), o = origins.get(key);
        const on = hovered && hovered.f === f && hovered.r === r && hovered.l === l;
        push();
        translate(p.x, p.y, l * STEP);
        if (d) {
          const side = STYLE.sides[d.side][state(on)];
          if (d.capture) {
            const c = STYLE.capture[state(on)];
            fillC(c.core, c.alpha * d.look.alpha * k);
            sphere(c.coreSize, 12, 8);
            fillC(side.color, side.alpha * d.look.alpha * k);
            torus(c.ringRadius, c.ringThickness, 16, 6);
          } else {
            fillC(side.color, side.alpha * d.look.alpha * k);
            sphere(side.size, 10, 6);
          }
        } else if (o) {
          const s = STYLE.origins[state(on)];
          fillC(STYLE.sides[o.side][state(on)].color, s.alpha * o.look.alpha * k);
          sphere(s.size, 8, 6);
        } else {
          const s = on ? STYLE.grid.hover : l === focus ? STYLE.layers.focus : STYLE.grid.rest;
          fillC(s.color, s.alpha * k);
          sphere(s.size, 6, 4);
        }
        pop();
      }
    }
  }
}

// Each move: start square (layer below) -> target square (its layer).
function drawMoves(g, gi, lit) {
  g.data.forEach(d => {
    const on = lit.has(moveKey(gi, d.layer));
    const s = STYLE.moves[state(on)];
    const c = STYLE.sides[d.side][state(on)].color;
    stroke(c[0], c[1], c[2], s.alpha * g.look.alpha * fade(d.layer));
    strokeWeight(s.weight * g.look.weight);
    line(d.from.x, d.from.y, d.fromZ, d.to.x, d.to.y, d.z);
  });
}

// One thread per side per game, joining that side's target squares.
// Drawn segment by segment so the part above the scrubbed layer can fade.
function drawPaths(g, gi, lit) {
  for (const side of SIDES) {
    const on = lit.has(pathKey(gi, side));
    const p = STYLE.paths[state(on)];
    if (p.alpha <= 0) continue;
    const c = STYLE.sides[side][state(on)].color;
    const pts = g.data.filter(d => d.side === side);
    strokeWeight(p.weight * g.look.weight);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      stroke(c[0], c[1], c[2], p.alpha * g.look.alpha * fade(b.layer));
      line(a.to.x, a.to.y, a.z, b.to.x, b.to.y, b.z);
    }
  }
}

// Two arrows on the bottom layer from the viewer's corner square:
// White's side: from A1 towards B1 (files) and A2 (ranks).
// Black's side: from H8 towards G8 (files) and H7 (ranks).
function drawAxisArrows() {
  const white = viewSide === "white";
  const origin = white ? gridPos(0, 0) : gridPos(7, 7);
  const s = white ? 1 : -1;
  drawArrow(origin, createVector(s, 0));  // along the files
  drawArrow(origin, createVector(0, -s)); // along the ranks
}

function drawArrow(o, dir) {
  const A = STYLE.axisArrows;
  const side = createVector(-dir.y, dir.x); // perpendicular, for the arrowhead
  const start = p5.Vector.add(o, p5.Vector.mult(dir, A.gap));
  const end = p5.Vector.add(o, p5.Vector.mult(dir, A.length));
  const tip = p5.Vector.add(end, p5.Vector.mult(dir, A.headSize));
  const l = p5.Vector.add(end, p5.Vector.mult(side, A.headSize * 0.6));
  const r = p5.Vector.sub(end, p5.Vector.mult(side, A.headSize * 0.6));

  stroke(A.color[0], A.color[1], A.color[2], A.alpha);
  strokeWeight(A.weight);
  line(start.x, start.y, 0, end.x, end.y, 0);

  noStroke();
  fillC(A.color, A.alpha);
  beginShape();
  vertex(tip.x, tip.y, 0);
  vertex(l.x, l.y, 0);
  vertex(r.x, r.y, 0);
  endShape(CLOSE);
}

// ---------- HUD: coordinate label and side button ----------

function makeLabel() {
  const L = STYLE.label;
  label = createDiv("");
  label.style("position", "absolute");
  label.style("pointer-events", "none");
  label.style("font", L.font);
  label.style("color", L.color);
  label.style("background", L.background);
  label.style("padding", L.padding);
  label.style("border-radius", L.radius);
  label.hide();
}

function makeHud() {
  const H = STYLE.hud;
  hud = createButton("");
  hud.parent(scrub.box); // sits below the scrub bar
  hud.style("margin-top", H.gap + "px");
  hud.style("font", H.font);
  hud.style("padding", H.padding);
  hud.style("border-radius", H.radius);
  hud.style("cursor", "pointer");
  hud.elt.addEventListener("pointerenter", () => { overUi = true; styleHud(true); });
  hud.elt.addEventListener("pointerleave", () => { overUi = false; styleHud(false); });
  hud.mousePressed(toggleSide);
  styleHud(false);
}

function styleHud(on) {
  const s = STYLE.hud[state(on)];
  hud.style("color", s.color);
  hud.style("background", s.background);
  hud.style("border", s.border);
  hud.html("Side: " + (viewSide === "white" ? "White" : "Black"));
}

function toggleSide() {
  viewSide = viewSide === "white" ? "black" : "white";
  targetZ = viewSide === "white" ? 0 : PI;
  styleHud(true);
}

// ---------- HUD: scrub bar ----------

function makeScrubber() {
  const S = STYLE.scrubber;
  const abs0 = el => { el.style("position", "absolute"); el.style("left", "50%"); return el; };

  scrub.box = createDiv("");
  scrub.box.style("position", "fixed");
  scrub.box.style("right", S.margin + "px");
  scrub.box.style("top", "50%");
  scrub.box.style("transform", "translateY(-50%)");
  scrub.box.style("display", "flex");
  scrub.box.style("flex-direction", "column");
  scrub.box.style("align-items", "center");
  scrub.box.style("gap", "14px");
  scrub.box.style("user-select", "none");

  scrub.track = createDiv("").parent(scrub.box);
  scrub.track.style("position", "relative");
  scrub.track.style("width", S.width + "px");
  scrub.track.style("height", S.height + "px");
  scrub.track.style("cursor", "pointer");
  scrub.track.style("touch-action", "none");

  scrub.rail = abs0(createDiv("").parent(scrub.track));
  scrub.rail.style("top", "0");
  scrub.rail.style("bottom", "0");
  scrub.rail.style("transform", "translateX(-50%)");

  scrub.fill = abs0(createDiv("").parent(scrub.track));
  scrub.fill.style("bottom", "0");
  scrub.fill.style("transform", "translateX(-50%)");

  // one tick per layer, layer 0 at the bottom
  scrub.ticks = [];
  for (let l = 0; l <= layers; l++) {
    const t = abs0(createDiv("").parent(scrub.track));
    t.style("height", "1px");
    t.style("bottom", (l / layers) * 100 + "%");
    t.style("transform", "translate(-50%, 50%)");
    scrub.ticks.push(t);
  }

  scrub.handle = abs0(createDiv("").parent(scrub.track));
  scrub.handle.style("border-radius", "50%");
  scrub.handle.style("transform", "translate(-50%, 50%)");

  // drag on the track to scrub
  const el = scrub.track.elt;
  el.addEventListener("pointerdown", e => { scrubbing = true; el.setPointerCapture(e.pointerId); scrubTo(e); });
  el.addEventListener("pointermove", e => { if (scrubbing) scrubTo(e); });
  el.addEventListener("pointerup", () => { scrubbing = false; renderScrubber(); });
  scrub.box.elt.addEventListener("pointerenter", () => { overUi = overScrub = true; renderScrubber(); });
  scrub.box.elt.addEventListener("pointerleave", () => { overUi = overScrub = false; renderScrubber(); });

  renderScrubber();
}

function scrubTo(e) {
  const b = scrub.track.elt.getBoundingClientRect();
  const t = 1 - (e.clientY - b.top) / b.height;
  setFocus(round(constrain(t, 0, 1) * layers));
}

function setFocus(l) {
  focus = constrain(l, 0, layers);
  renderScrubber();
}

function renderScrubber() {
  const S = STYLE.scrubber, st = state(overScrub || scrubbing);
  const pct = (focus / layers) * 100 + "%";

  scrub.rail.style("width", S.rail[st].width + "px");
  scrub.rail.style("background", S.rail[st].color);
  scrub.fill.style("width", S.rail[st].width + "px");
  scrub.fill.style("background", S.fill.color);
  scrub.fill.style("height", pct);

  scrub.ticks.forEach((t, l) => {
    t.style("width", S.tick[st].length + "px");
    t.style("background", l <= focus ? S.tick.done.color : S.tick[st].color);
  });

  const h = S.handle[st];
  scrub.handle.style("width", h.size + "px");
  scrub.handle.style("height", h.size + "px");
  scrub.handle.style("background", h.color);
  scrub.handle.style("bottom", pct);

  moveLabel.html(moveText(focus));
}

// ---------- HUD: move label ----------

function makeMoveLabel() {
  const M = STYLE.moveLabel;
  moveLabel = createDiv("");
  moveLabel.style("position", "absolute");
  moveLabel.style("pointer-events", "none");
  moveLabel.style("font", M.font);
  moveLabel.style("color", M.color);
  moveLabel.style("width", M.width + "px");
  moveLabel.style("text-align", "center");
  moveLabel.style("line-height", "1.6");
}

// Keep the move label centred just below the bottom layer, wherever it sits on screen.
// It never drops below the bottom of the canvas.
function updateMoveLabel() {
  const M = STYLE.moveLabel;
  const centre = toScreen(0, 0, 0);
  let lowest = -Infinity;
  for (const f of [0, 7]) for (const r of [0, 7]) {
    const p = gridPos(f, r);
    lowest = max(lowest, toScreen(p.x, p.y, 0).y);
  }
  const y = min(lowest + M.gap, height - moveLabel.elt.offsetHeight - 12);
  const b = cnv.elt.getBoundingClientRect();
  moveLabel.position(b.left + window.scrollX + centre.x - M.width / 2, b.top + window.scrollY + y);
}

// "Step 5 · move 3 · White", then each opening's move on that step.
function moveText(l) {
  if (l === 0) return "Step 0 · start position";
  const dim = STYLE.moveLabel.dim;
  const who = l % 2 === 1 ? "White" : "Black";
  let html = "Step " + l + " · move " + ceil(l / 2) + " · " + who;
  games.forEach(g => {
    const m = g.moves[l - 1];
    html += "<br><span style='color:" + dim + "'>" + g.name + "</span> " + (m ? m.slice(0, 2) + "→" + m.slice(2, 4) : "–");
  });
  return html;
}

// ---------- hover ----------

// Same transforms as draw(), done by hand, then the default p5 perspective.
function toScreen(x, y, z) {
  z -= layers * STEP / 2;
  const x1 = x * cos(rotZ) - y * sin(rotZ);
  const y1 = x * sin(rotZ) + y * cos(rotZ);
  const y2 = y1 * cos(rotX) - z * sin(rotX);
  const z2 = y1 * sin(rotX) + z * cos(rotX);
  const d = (height / 2) / tan(PI / 6); // default camera distance
  const k = d / (d - z2 * zoom);
  return { x: width / 2 + x1 * zoom * k, y: height / 2 + y2 * zoom * k, depth: z2 };
}

// The dot under the mouse, closest to the camera.
// Faded layers above the scrubbed one can't be hovered.
function findHoveredDot() {
  if (overUi || scrubbing) return null;
  let best = null;
  for (let l = 0; l <= focus; l++) {
    for (let f = 0; f < 8; f++) {
      for (let r = 0; r < 8; r++) {
        const p = gridPos(f, r);
        const s = toScreen(p.x, p.y, l * STEP);
        if (dist(mouseX, mouseY, s.x, s.y) < STYLE.dotHoverRadius && (!best || s.depth > best.depth)) {
          best = { f, r, l, depth: s.depth };
        }
      }
    }
  }
  return best;
}

// Which moves and threads light up.
// Hovering a dot lights the moves that start or end there, and the threads through it.
// With no dot hovered, a visible move or thread lights up when the mouse is near it.
function findHoveredLines(hoverDot) {
  const lit = new Set();
  if (overUi || scrubbing) return lit;
  const near = (ax, ay, az, bx, by, bz) =>
    distToSegment(mouseX, mouseY, toScreen(ax, ay, az), toScreen(bx, by, bz)) < STYLE.pathHoverRadius;

  games.forEach((g, gi) => {
    g.data.forEach(d => {
      if (hoverDot) {
        const atTarget = d.f === hoverDot.f && d.r === hoverDot.r && d.layer === hoverDot.l;
        const atStart = d.fromF === hoverDot.f && d.fromR === hoverDot.r && d.layer - 1 === hoverDot.l;
        if (atTarget || atStart) lit.add(moveKey(gi, d.layer));
        if (atTarget) lit.add(pathKey(gi, d.side));
      } else if (fade(d.layer) === 1 && near(d.from.x, d.from.y, d.fromZ, d.to.x, d.to.y, d.z)) {
        lit.add(moveKey(gi, d.layer));
      }
    });

    if (hoverDot || STYLE.paths.rest.alpha <= 0) return;
    for (const side of SIDES) {
      const pts = g.data.filter(d => d.side === side);
      for (let i = 1; i < pts.length; i++) {
        if (fade(pts[i].layer) < 1) break; // faded part can't be hovered
        const a = pts[i - 1], b = pts[i];
        if (near(a.to.x, a.to.y, a.z, b.to.x, b.to.y, b.z)) { lit.add(pathKey(gi, side)); break; }
      }
    }
  });
  return lit;
}

function distToSegment(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? constrain(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1) : 0;
  return dist(px, py, a.x + t * dx, a.y + t * dy);
}

function updateLabel(hoverDot, lit) {
  if (!overUi) cursor(hoverDot || lit.size ? HAND : ARROW);
  if (!hoverDot) { label.hide(); return; }
  const bounds = cnv.elt.getBoundingClientRect();
  label.html("[ " + "ABCDEFGH"[hoverDot.f] + (hoverDot.r + 1) + " ]");
  label.position(
    bounds.left + window.scrollX + mouseX + STYLE.label.offsetX,
    bounds.top + window.scrollY + mouseY + STYLE.label.offsetY
  );
  label.show();
}

// ---------- input ----------

// Vertical drag only: tilts the board, never spins it.
function mouseDragged() {
  if (overUi || scrubbing) return;
  rotX = constrain(rotX - movedY * 0.01, STYLE.view.minTilt, STYLE.view.maxTilt);
}

// Scroll over the scrub bar steps through the moves; anywhere else it zooms.
function mouseWheel(e) {
  if (overScrub) setFocus(focus + (e.delta > 0 ? -1 : 1));
  else zoom = constrain(zoom * (e.delta > 0 ? 0.92 : 1.08), 0.2, 5);
  return false;
}

// Arrow keys step through the moves too.
function keyPressed() {
  if (keyCode === UP_ARROW) setFocus(focus + 1);
  if (keyCode === DOWN_ARROW) setFocus(focus - 1);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
