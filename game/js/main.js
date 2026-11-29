// main.js — Wreckyard game loop: input, tools, scoring, sound blips and
// the demo-scene hook (?demo=tower|wreck|cart|build) used for screenshots.

import { GROUND_Y, WORLD_W, makeBody, stepWorld, pointInBody, topmostBodyAt, bodyCorners } from './physics.js';
import { PART_DEFS, spawnPart, spawnRope, spawnWreckingBall, swingWreckingBall, clearDynamic, buildDemoTower, buildDemoVehicle, buildDemoWreck, boltWheelToChassis } from './parts.js';
import { drawScene, FLAG_X } from './renderer.js';
import { buildToolbar, setActiveTool, setWindButton, updateHud, showBanner } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const world = {
  bodies: [],
  constraints: [],
  particles: [],
  wind: 0,
  time: 0,
  drag: null,
  wreckBall: null,
  wreckAnchor: null,
  flagReached: false,
};

const stats = {
  heightM: 0, bestM: 0, standing: 0, standingBest: 0,
  parts: 0, flagReached: false, wreckSmashed: false,
};

const view = { ghost: null, ropeStart: null, mouse: { x: 0, y: 0 } };

let tool = 'block';
let placeAngle = 0;
let audioCtx = null;

function initStaticWorld() {
  // Ground, side walls and a ledge platform (fixed scenery, not pickable).
  world.bodies.push(makeBody({ type: 'box', x: WORLD_W / 2, y: GROUND_Y + 40, w: WORLD_W + 400, h: 80, isStatic: true, fixed: true, material: 'steel' }));
  world.bodies.push(makeBody({ type: 'box', x: -30, y: 360, w: 60, h: 720, isStatic: true, fixed: true, material: 'steel' }));
  world.bodies.push(makeBody({ type: 'box', x: WORLD_W + 30, y: 360, w: 60, h: 720, isStatic: true, fixed: true, material: 'steel' }));
  world.bodies.push(makeBody({ type: 'box', x: 950, y: 520, w: 230, h: 20, angle: 0, isStatic: true, fixed: true, material: 'wood' }));
}

// A wheel that lands on a block bolts itself to it with an axle, even
// when it was dropped from above and only came to rest on it later.
function boltLandedWheels() {
  for (const w of world.bodies) {
    if (w.label !== 'wheel' || w.removeMe) continue;
    const hasAxle = world.constraints.some((c) => c.kind === 'axle' && (c.a === w || c.b === w));
    if (hasAxle) continue;
    if (Math.abs(w.vx) > 60 || Math.abs(w.vy) > 60) continue;
    boltWheelToChassis(world, w);
  }
}

// ---- sound: tiny synthesized blips, no audio files ----
function blip(freq, dur, gain) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch { /* audio is a garnish; never break the game */ }
}

// ---- scoring ----
function measureTower() {
  let top = GROUND_Y;
  let moving = false;
  for (const b of world.bodies) {
    if (b.isStatic || b.removeMe || b.buoyant) continue;
    // Ropes, chains and the wrecking ball are tools, not the build.
    if (b.material === 'rope' || b.label === 'wreckball') continue;
    let topY;
    if (b.type === 'circle') topY = b.y - b.r;
    else {
      // True top edge: lowest corner y of the rotated box.
      topY = Math.min(...bodyCorners(b).map(([, cy]) => cy));
    }
    if (topY < top) top = topY;
    if (Math.abs(b.vx) > 40 || Math.abs(b.vy) > 40) moving = true;
  }
  const heightM = Math.max(0, (GROUND_Y - top) / 50);
  stats.heightM = heightM;
  if (heightM > stats.bestM) {
    stats.bestM = heightM;
    if (heightM >= 4 && !stats.towerCheered) { stats.towerCheered = true; showBanner('🏗 4 m TOWER!'); blip(660, 0.25, 0.12); }
  }
  if (heightM >= 3 && !moving) {
    stats.standing += 1 / 60;
    if (stats.standing > stats.standingBest) stats.standingBest = stats.standing;
    if (stats.standingBest >= 10 && !stats.standCheered) { stats.standCheered = true; showBanner('⏱ STOOD 10 SECONDS!'); blip(880, 0.3, 0.12); }
  } else if (heightM < 2) {
    stats.standing = 0;
  }
  // Flag: any wheel past the flag pole.
  if (!stats.flagReached) {
    for (const b of world.bodies) {
      if (b.label === 'wheel' && b.x > FLAG_X) {
        stats.flagReached = true;
        world.flagReached = true;
        showBanner('🚩 FLAG REACHED!');
        blip(990, 0.35, 0.14);
        break;
      }
    }
  }
  stats.parts = world.bodies.filter((b) => !b.isStatic).length;
}

// ---- particles from hard impacts ----
const impactLog = [];
function spawnImpactParticles() {
  for (const hit of impactLog) {
    for (let i = 0; i < 6; i++) {
      world.particles.push({
        x: hit.x, y: hit.y,
        vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 200 - 40,
        size: 2 + Math.random() * 3, life: 0.5, maxLife: 0.5,
        color: hit.strength > 0.6 ? '#ffd34d' : '#d8c9a8',
      });
    }
    if (hit.strength > 0.5) blip(140 + Math.random() * 80, 0.08, 0.05 * hit.strength);
  }
  impactLog.length = 0;
  // Wrecking-ball smash detection: a wreck impact near a tall tower.
  if (world.wreckBall && !stats.wreckSmashed && stats.bestM >= 3) {
    const ball = world.wreckBall;
    if (Math.abs(ball.vx) > 300 && ball.y > GROUND_Y - 260) {
      stats.wreckSmashed = true;
      showBanner('💥 SMASHED!');
    }
  }
}

function updateParticles(dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

// ---- tools ----
const TOOL_DESC = {
  block: 'Wood Block — click the yard to place',
  beam: 'Wood Beam — click to place, R rotates',
  steel: 'Steel Block — heavy, click to place',
  ball: 'Bouncy Ball — click to drop',
  wheel: 'Wheel — drop it on a block to bolt an axle',
  balloon: 'Balloon — click to release, it floats up',
  rope: 'Rope — click an anchor point, drag to a part, release to tie',
  pin: 'Pin / Unpin — click a part to freeze or free it',
  erase: 'Eraser — click a part to remove it',
  grab: 'Grab / Drag — drag parts around, fling them',
};

function selectTool(id) {
  tool = id;
  view.ropeStart = null;
  setActiveTool(toolbarButtons, id, TOOL_DESC[id] || id);
  updateGhost();
}

function updateGhost() {
  const def = PART_DEFS[tool];
  if (!def) { view.ghost = null; return; }
  view.ghost = {
    kind: tool, x: view.mouse.x, y: view.mouse.y, angle: placeAngle,
    w: def.w || 0, h: def.h || 0, r: def.r || 0, label: def.name,
  };
}

function placeAt(x, y) {
  const def = PART_DEFS[tool];
  if (!def) return;
  const b = spawnPart(world, tool, x, y, placeAngle);
  if (b) blip(320, 0.06, 0.06);
}

function shakeYard() {
  for (const b of world.bodies) {
    if (b.isStatic || b.removeMe) continue;
    b.vx += (Math.random() - 0.5) * 700;
    b.vy -= Math.random() * 320;
    b.va += (Math.random() - 0.5) * 6;
  }
  showBanner('🌪 SHAKE!');
  blip(90, 0.3, 0.12);
}

function toggleWind() {
  world.wind = world.wind === 0 ? 260 : 0;
  setWindButton(toolbarButtons, world.wind !== 0);
}

function doAction(id) {
  if (id === 'wreck') { swingWreckingBall(world); showBanner('💥 WRECKING BALL!'); blip(120, 0.4, 0.14); }
  else if (id === 'shake') shakeYard();
  else if (id === 'wind') toggleWind();
  else if (id === 'demo-tower') { buildDemoTower(world); showBanner('🏗 DEMO TOWER'); }
  else if (id === 'demo-cart') { buildDemoVehicle(world); showBanner('🚗 DEMO CART — watch it roll!'); }
  else if (id === 'clear') { clearDynamic(world); stats.standing = 0; stats.heightM = 0; showBanner('🧹 YARD CLEARED'); }
}

// ---- input ----
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
}

let placing = false;
let lastPlace = 0;

canvas.addEventListener('mousedown', (e) => {
  const p = canvasPos(e);
  view.mouse = p;
  if (e.button !== 0) return;
  if (tool === 'grab') {
    const b = topmostBodyAt(world.bodies, p.x, p.y);
    if (b) world.drag = { body: b, x: p.x, y: p.y };
    return;
  }
  if (tool === 'pin') {
    const b = topmostBodyAt(world.bodies, p.x, p.y);
    if (b) {
      b.pinned = !b.pinned;
      b.isStatic = b.pinned;
      b.invMass = b.pinned ? 0 : 1 / b.mass;
      b.invI = b.pinned ? 0 : (b.type === 'circle' ? 2 / (b.mass * b.r * b.r) : 12 / (b.mass * (b.w * b.w + b.h * b.h)));
      b.vx = b.vy = b.va = 0;
      blip(b.pinned ? 520 : 300, 0.08, 0.08);
    }
    return;
  }
  if (tool === 'erase') {
    const b = topmostBodyAt(world.bodies, p.x, p.y);
    if (b) { b.removeMe = true; blip(200, 0.08, 0.07); }
    return;
  }
  if (tool === 'rope') {
    view.ropeStart = p;
    return;
  }
  placing = true;
  placeAt(p.x, p.y);
  lastPlace = performance.now();
});

canvas.addEventListener('mousemove', (e) => {
  const p = canvasPos(e);
  view.mouse = p;
  if (world.drag) { world.drag.x = p.x; world.drag.y = p.y; }
  if (placing && PART_DEFS[tool]) {
    // Hold to stamp parts with spacing so you can paint a wall.
    if (performance.now() - lastPlace > 130) {
      placeAt(p.x, p.y);
      lastPlace = performance.now();
    }
  }
  updateGhost();
});

window.addEventListener('mouseup', (e) => {
  if (world.drag) { world.drag = null; return; }
  if (tool === 'rope' && view.ropeStart) {
    const p = canvasPos(e);
    const target = topmostBodyAt(world.bodies, p.x, p.y);
    spawnRope(world, view.ropeStart.x, view.ropeStart.y, target, p.x, p.y);
    blip(440, 0.07, 0.07);
    view.ropeStart = null;
  }
  placing = false;
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') { placeAngle += Math.PI / 12; updateGhost(); }
  else if (e.key === ' ') { e.preventDefault(); doAction('wreck'); }
  else if (e.key === 's' || e.key === 'S') shakeYard();
  else if (e.key === 'w' || e.key === 'W') toggleWind();
  else if (e.key === 'x' || e.key === 'X') doAction('clear');
  else if (e.key === 't' || e.key === 'T') doAction('demo-tower');
  else if (e.key === 'c' || e.key === 'C') doAction('demo-cart');
  else {
    for (const [id, def] of Object.entries(PART_DEFS)) {
      if (e.key === def.key) { selectTool(id); return; }
    }
    if (e.key === '7') selectTool('rope');
    else if (e.key === '8') selectTool('pin');
    else if (e.key === '9') selectTool('erase');
    else if (e.key === '0') selectTool('grab');
  }
});

// ---- boot ----
const toolbarButtons = buildToolbar(selectTool, doAction);
initStaticWorld();
selectTool('block');
updateHud(stats);

// Demo scenes from the URL (?demo=tower|wreck|cart|build) — used for
// screenshots and as a one-click way to see the game in motion.
const demo = new URLSearchParams(location.search).get('demo');
if (demo === 'tower') buildDemoTower(world);
else if (demo === 'wreck') buildDemoWreck(world);
else if (demo === 'cart') buildDemoVehicle(world);
else if (demo === 'build') {
  buildDemoTower(world);
  selectTool('beam');
  view.mouse = { x: 640, y: 300 };
  updateGhost();
}

// Handle for scripted play-testing / screenshots.
window.__yard = {
  world, stats, view,
  selectTool, doAction, placeAt, swing: () => swingWreckingBall(world),
  demoTower: () => buildDemoTower(world),
  demoCart: () => buildDemoVehicle(world),
  demoWreck: () => buildDemoWreck(world),
  ready: true,
};

// ---- main loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  world.time += dt;
  if (world.wind !== 0) world.wind = 260 * (0.7 + 0.3 * Math.sin(world.time * 0.7));
  stepWorld(world, dt, impactLog);
  boltLandedWheels();
  spawnImpactParticles();
  updateParticles(dt);
  measureTower();
  updateHud(stats);
  drawScene(ctx, world, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
