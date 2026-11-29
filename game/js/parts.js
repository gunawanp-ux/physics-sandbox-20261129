// parts.js — the buildable parts of Wreckyard: what the toolbar spawns,
// how a wheel bolts onto a chassis, how a rope is strung, and the demo
// scenes (a tower, a rolling cart, a wrecking-ball rig).

import { makeBody, makeConstraint, GROUND_Y } from './physics.js';

export const PART_DEFS = {
  block: {
    name: 'Wood Block', key: '1', w: 64, h: 64,
    color: '#b07a3e', dark: '#8a5c28',
    desc: 'Wood Block — click the yard to place',
  },
  beam: {
    name: 'Wood Beam', key: '2', w: 150, h: 24,
    color: '#c08a45', dark: '#96682e',
    desc: 'Wood Beam — long span, R rotates',
  },
  steel: {
    name: 'Steel Block', key: '3', w: 56, h: 56,
    color: '#7d8b99', dark: '#5a6773',
    desc: 'Steel Block — heavy, hard to topple',
  },
  ball: {
    name: 'Bouncy Ball', key: '4', r: 26,
    color: '#e05252', dark: '#a83232',
    desc: 'Bouncy Ball — it bounces, it rolls',
  },
  wheel: {
    name: 'Wheel', key: '5', r: 30,
    color: '#2e2a26', dark: '#171412',
    desc: 'Wheel — drop it on a block to bolt an axle',
  },
  balloon: {
    name: 'Balloon', key: '6', r: 28,
    color: '#e86aa8', dark: '#b83f7d',
    desc: 'Balloon — floats up, lifts light loads',
  },
};

export function spawnPart(world, kind, x, y, angle) {
  const def = PART_DEFS[kind];
  if (!def) return null;
  let body;
  if (kind === 'ball') {
    body = makeBody({
      type: 'circle', x, y, r: def.r, mass: 1.2,
      restitution: 0.62, friction: 0.4, material: 'rubber', label: 'ball',
    });
  } else if (kind === 'wheel') {
    body = makeBody({
      type: 'circle', x, y, r: def.r, mass: 1.6,
      restitution: 0.2, friction: 0.25, material: 'wheel', label: 'wheel',
    });
  } else if (kind === 'balloon') {
    body = makeBody({
      type: 'circle', x, y, r: def.r, mass: 0.5,
      restitution: 0.4, friction: 0.3, material: 'balloon',
      buoyant: true, label: 'balloon',
    });
  } else if (kind === 'steel') {
    body = makeBody({
      type: 'box', x, y, w: def.w, h: def.h, angle, mass: 4,
      restitution: 0.05, friction: 0.7, material: 'steel', label: 'steel',
    });
  } else {
    body = makeBody({
      type: 'box', x, y, w: def.w, h: def.h, angle,
      mass: kind === 'beam' ? 1.4 : 1,
      restitution: 0.1, friction: 0.6, material: 'wood', label: kind,
    });
  }
  world.bodies.push(body);
  // A wheel dropped onto a block bolts itself to it with an axle joint,
  // so a chassis + two wheels becomes a rolling cart.
  if (kind === 'wheel') boltWheelToChassis(world, body);
  return body;
}

export function boltWheelToChassis(world, wheel) {
  for (const b of world.bodies) {
    if (b === wheel || b.type !== 'box' || b.isStatic || b.removeMe) continue;
    const dx = wheel.x - b.x, dy = wheel.y - b.y;
    const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    // The wheel must be near the box; the axle then clamps to the box edge.
    if (Math.abs(lx) > b.w / 2 + 34 || Math.abs(ly) > b.h / 2 + 44) continue;
    const ax = Math.max(-(b.w / 2 - 6), Math.min(b.w / 2 - 6, lx));
    const ay = Math.max(-(b.h / 2 - 6), Math.min(b.h / 2 - 6, ly));
    // The axle is a rigid link of the as-placed distance between the two
    // anchor points, so the wheel hangs at its built ride height.
    const ca = Math.cos(b.angle), sa = Math.sin(b.angle);
    const awx = b.x + ax * ca - ay * sa, awy = b.y + ax * sa + ay * ca;
    const rest = Math.hypot(wheel.x - awx, wheel.y - awy);
    world.constraints.push(makeConstraint(b, wheel, rest, {
      ax, ay, bx: 0, by: 0, stiff: 1, kind: 'axle',
    }));
    return b;
  }
  return null;
}

// String a rope from a fixed anchor point to a target body (or a free
// weight when the player releases on empty air).
export function spawnRope(world, ax, ay, targetBody, tx, ty) {
  const segments = 9;
  const dx = tx - ax, dy = ty - ay;
  const len = Math.hypot(dx, dy);
  const segLen = Math.max(14, len / segments);
  const anchor = makeBody({ type: 'circle', x: ax, y: ay, r: 3, isStatic: true, fixed: true, material: 'rope' });
  world.bodies.push(anchor);
  let prev = anchor;
  const points = [];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const link = makeBody({
      type: 'circle', x: ax + dx * t, y: ay + dy * t, r: 4, mass: 0.25,
      restitution: 0, friction: 0.4, material: 'rope', label: 'rope',
    });
    world.bodies.push(link);
    points.push(link);
    world.constraints.push(makeConstraint(prev, link, segLen, { stiff: 1, kind: 'rope' }));
    prev = link;
  }
  const end = points[points.length - 1];
  if (targetBody) {
    const c = Math.cos(-targetBody.angle), s = Math.sin(-targetBody.angle);
    const lx = (tx - targetBody.x) * c - (ty - targetBody.y) * s;
    const ly = (tx - targetBody.x) * s + (ty - targetBody.y) * c;
    world.constraints.push(makeConstraint(end, targetBody, 0, {
      ax: 0, ay: 0, bx: lx, by: ly, stiff: 1, kind: 'rope-end',
    }));
  } else {
    const weight = makeBody({
      type: 'circle', x: tx, y: ty, r: 14, mass: 1.5,
      restitution: 0.3, friction: 0.5, material: 'steel', label: 'weight',
    });
    world.bodies.push(weight);
    world.constraints.push(makeConstraint(end, weight, 0, { stiff: 1, kind: 'rope-end' }));
  }
  return points;
}

// The wrecking ball: a heavy steel ball on a chain from the crane arm.
export function spawnWreckingBall(world) {
  if (world.wreckBall && !world.wreckBall.removeMe) return world.wreckBall;
  const anchorX = 620, anchorY = 26;
  const anchor = makeBody({ type: 'circle', x: anchorX, y: anchorY, r: 4, isStatic: true, fixed: true, material: 'rope' });
  world.bodies.push(anchor);
  const ball = makeBody({
    type: 'circle', x: anchorX - 260, y: 300, r: 36, mass: 9,
    restitution: 0.25, friction: 0.5, material: 'wreck', label: 'wreckball',
  });
  world.bodies.push(ball);
  let prev = anchor;
  const segments = 7;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const link = makeBody({
      type: 'circle',
      x: anchorX + (ball.x - anchorX) * t,
      y: anchorY + (ball.y - anchorY) * t,
      r: 4, mass: 0.3, restitution: 0, friction: 0.4, material: 'rope', label: 'chain',
    });
    world.bodies.push(link);
    const segLen = Math.hypot(ball.x - anchorX, ball.y - anchorY) / segments;
    world.constraints.push(makeConstraint(prev, link, segLen, { stiff: 1, kind: 'chain' }));
    prev = link;
  }
  world.constraints.push(makeConstraint(prev, ball, 0, { stiff: 1, kind: 'chain' }));
  world.wreckBall = ball;
  world.wreckAnchor = anchor;
  return ball;
}

export function swingWreckingBall(world) {
  const ball = spawnWreckingBall(world);
  ball.vx = 620;
  ball.vy = -140;
  return ball;
}

export function clearDynamic(world) {
  for (const b of world.bodies) {
    if (!b.isStatic) b.removeMe = true;
  }
  world.wreckBall = null;
  world.wreckAnchor = null;
}

// ---- demo scenes (also the starting point for screenshots) ----

export function buildDemoTower(world) {
  clearDynamic(world);
  const gy = GROUND_Y;
  // A proper pyramid: every block rests on the row below it (each upper
  // block straddles two lower ones), a flat beam roof and a ball on top.
  const rows = [5, 4, 3, 2, 1];
  for (let row = 0; row < rows.length; row++) {
    const count = rows[row];
    const y = gy - 32 - row * 64;
    for (let i = 0; i < count; i++) {
      spawnPart(world, 'block', 412 + (i - (count - 1) / 2) * 66, y, 0);
    }
  }
  spawnPart(world, 'beam', 412, gy - 332, 0);
  spawnPart(world, 'ball', 412, gy - 370, 0);
  // Steel anchors flanking the base, a ball and a balloon for motion.
  spawnPart(world, 'steel', 208, gy - 28, 0);
  spawnPart(world, 'steel', 616, gy - 28, 0);
  spawnPart(world, 'ball', 140, gy - 26, 0);
  spawnPart(world, 'balloon', 660, gy - 300, 0);
}

export function buildDemoVehicle(world) {
  clearDynamic(world);
  const gy = GROUND_Y;
  // Chassis riding on two bolted wheels, cargo block on top, rolling right.
  const chassis = makeBody({
    type: 'box', x: 300, y: gy - 55, w: 170, h: 34, angle: 0, mass: 2.2,
    restitution: 0.1, friction: 0.5, material: 'wood', label: 'chassis',
  });
  world.bodies.push(chassis);
  spawnPart(world, 'wheel', 240, gy - 30, 0);
  spawnPart(world, 'wheel', 360, gy - 30, 0);
  chassis.vx = 460;
  return chassis;
}

export function buildDemoWreck(world) {
  buildDemoTower(world);
  const ball = spawnWreckingBall(world);
  ball.vx = 560;
  ball.vy = -120;
}
