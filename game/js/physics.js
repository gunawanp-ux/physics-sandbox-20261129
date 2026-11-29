// physics.js — a small original 2D rigid-body engine for Wreckyard.
// Circles and oriented boxes, gravity, SAT box collisions, circle-box
// collisions, impulses with friction and restitution, and distance
// constraints (ropes, axles, chains). No external library.

export const GRAVITY = 1400; // px / s^2
export const WORLD_W = 1280;
export const GROUND_Y = 640;

let nextBodyId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    type: opts.type || 'box', // 'box' | 'circle'
    x: opts.x || 0,
    y: opts.y || 0,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    va: 0, // angular velocity rad/s
    w: opts.w || 0,
    h: opts.h || 0,
    r: opts.r || 0,
    mass: opts.mass || 1,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.55,
    isStatic: !!opts.isStatic,
    fixed: !!opts.fixed, // world scenery (ground, walls): never pickable
    material: opts.material || 'wood',
    label: opts.label || '',
    pinned: false,
    buoyant: !!opts.buoyant,
    removeMe: false,
  };
  if (b.isStatic) {
    b.invMass = 0;
    b.invI = 0;
  } else {
    b.invMass = 1 / b.mass;
    if (b.type === 'circle') b.invI = 2 / (b.mass * b.r * b.r);
    else b.invI = 12 / (b.mass * (b.w * b.w + b.h * b.h));
  }
  return b;
}

export function makeConstraint(a, b, restLength, opts = {}) {
  return {
    a, b,
    rest: restLength,
    // local anchor offsets relative to each body centre (for axles)
    ax: opts.ax || 0, ay: opts.ay || 0,
    bx: opts.bx || 0, by: opts.by || 0,
    stiff: opts.stiff ?? 1,
    kind: opts.kind || 'distance',
  };
}

function rotatePoint(px, py, cos, sin) {
  return [px * cos - py * sin, px * sin + py * cos];
}

export function bodyCorners(b) {
  const hw = b.w / 2, hh = b.h / 2;
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => {
    const [rx, ry] = rotatePoint(px, py, c, s);
    return [b.x + rx, b.y + ry];
  });
}

function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [[c, s], [-s, c]];
}

function projectOnto(points, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const [px, py] of points) {
    const d = px * ax + py * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

// Returns null when separated, else { nx, ny, depth, points } where points
// is the contact manifold: every vertex of one box that lies inside the
// other (two points for a face-to-face stack, so the impulse has no
// tipping torque), falling back to the support midpoint for edge crossings.
function collideBoxBox(a, b) {
  const axes = [...boxAxes(a), ...boxAxes(b)];
  const ca = bodyCorners(a), cb = bodyCorners(b);
  let bestDepth = Infinity, bestAxis = null;
  for (const [ax, ay] of axes) {
    const [minA, maxA] = projectOnto(ca, ax, ay);
    const [minB, maxB] = projectOnto(cb, ax, ay);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < bestDepth) { bestDepth = overlap; bestAxis = [ax, ay]; }
  }
  let [nx, ny] = bestAxis;
  // Face the normal from A towards B.
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
  const inside = (p, box) => {
    const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
    const lx = (p[0] - box.x) * c - (p[1] - box.y) * s;
    const ly = (p[0] - box.x) * s + (p[1] - box.y) * c;
    return Math.abs(lx) <= box.w / 2 + 1 && Math.abs(ly) <= box.h / 2 + 1;
  };
  const points = [];
  for (const p of ca) if (inside(p, b)) points.push({ px: p[0], py: p[1] });
  for (const p of cb) if (inside(p, a)) points.push({ px: p[0], py: p[1] });
  if (points.length === 0) {
    // Edge-to-edge crossing: no vertex inside either box.
    const support = (pts, sx, sy) => {
      let best = pts[0], bd = -Infinity;
      for (const p of pts) {
        const d = p[0] * sx + p[1] * sy;
        if (d > bd) { bd = d; best = p; }
      }
      return best;
    };
    const pa = support(ca, nx, ny);
    const pb = support(cb, -nx, -ny);
    points.push({ px: (pa[0] + pb[0]) / 2, py: (pa[1] + pb[1]) / 2 });
  }
  return { nx, ny, depth: bestDepth, points };
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const depth = a.r + b.r - dist;
  if (depth <= 0) return null;
  let nx, ny;
  if (dist < 0.001) { nx = 0; ny = -1; } else { nx = dx / dist; ny = dy / dist; }
  return { nx, ny, depth, points: [{ px: a.x + nx * (a.r - depth / 2), py: a.y + ny * (a.r - depth / 2) }] };
}

function collideCircleBox(circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  let nxL, nyL, depth;
  if (cx === lx && cy === ly) {
    // Circle centre inside the box: push out along the smallest penetration axis.
    const px = hw - Math.abs(lx), py = hh - Math.abs(ly);
    if (px < py) { nxL = lx >= 0 ? 1 : -1; nyL = 0; depth = px + circle.r; }
    else { nxL = 0; nyL = ly >= 0 ? 1 : -1; depth = py + circle.r; }
  } else {
    const ddx = lx - cx, ddy = ly - cy;
    const dist = Math.hypot(ddx, ddy);
    if (dist >= circle.r) return null;
    nxL = ddx / dist; nyL = ddy / dist;
    depth = circle.r - dist;
  }
  // Rotate normal and contact point back to world space.
  const cw = Math.cos(box.angle), sw = Math.sin(box.angle);
  const nx = nxL * cw - nyL * sw, ny = nxL * sw + nyL * cw;
  const wx = box.x + (cx * cw - cy * sw), wy = box.y + (cx * sw + cy * cw);
  // Normal must point from the box towards the circle.
  const toCircleX = circle.x - box.x, toCircleY = circle.y - box.y;
  const flip = (toCircleX * nx + toCircleY * ny) < 0 ? -1 : 1;
  return { nx: nx * flip, ny: ny * flip, depth, points: [{ px: wx, py: wy }] };
}

function collide(a, b) {
  if (a.type === 'circle' && b.type === 'circle') return collideCircleCircle(a, b);
  if (a.type === 'box' && b.type === 'box') return collideBoxBox(a, b);
  if (a.type === 'circle') {
    const hit = collideCircleBox(a, b);
    if (hit) { hit.nx = -hit.nx; hit.ny = -hit.ny; } // normal must point A -> B
    return hit;
  }
  return collideCircleBox(b, a);
}

function cross2(rx, ry, nx, ny) { return rx * ny - ry * nx; }

function resolveImpulse(a, b, hit, impactLog) {
  const { nx, ny } = hit;
  let worstVn = 0, worstPoint = null;
  for (const { px, py } of hit.points) {
    const r1x = px - a.x, r1y = py - a.y;
    const r2x = px - b.x, r2y = py - b.y;
    // Relative velocity at the contact point.
    const v1x = a.vx - a.va * r1y, v1y = a.vy + a.va * r1x;
    const v2x = b.vx - b.va * r2y, v2y = b.vy + b.va * r2x;
    const rvx = v2x - v1x, rvy = v2y - v1y;
    const vn = rvx * nx + rvy * ny;
    const invMassSum = a.invMass + b.invMass
      + a.invI * cross2(r1x, r1y, nx, ny) ** 2
      + b.invI * cross2(r2x, r2y, nx, ny) ** 2;
    if (invMassSum === 0) continue;
    if (vn < 0) {
      const e = Math.min(a.restitution, b.restitution);
      const j = -(1 + e) * vn / invMassSum;
      const jx = j * nx, jy = j * ny;
      a.vx -= jx * a.invMass; a.vy -= jy * a.invMass;
      a.va -= a.invI * cross2(r1x, r1y, jx, jy);
      b.vx += jx * b.invMass; b.vy += jy * b.invMass;
      b.va += b.invI * cross2(r2x, r2y, jx, jy);
      // Friction (Coulomb, tangent impulse).
      const tx = -ny, ty = nx;
      const vt = rvx * tx + rvy * ty;
      const mu = Math.sqrt(a.friction * b.friction);
      let jt = -vt / invMassSum;
      jt = Math.max(-mu * j, Math.min(mu * j, jt));
      const jtx = jt * tx, jty = jt * ty;
      a.vx -= jtx * a.invMass; a.vy -= jty * a.invMass;
      a.va -= a.invI * cross2(r1x, r1y, jtx, jty);
      b.vx += jtx * b.invMass; b.vy += jty * b.invMass;
      b.va += b.invI * cross2(r2x, r2y, jtx, jty);
      if (-vn > -worstVn) { worstVn = vn; worstPoint = { px, py }; }
    }
  }
  if (impactLog && worstPoint && -worstVn > 260) {
    impactLog.push({ x: worstPoint.px, y: worstPoint.py, strength: Math.min(1, -worstVn / 900) });
  }
}

// Positional correction (split by inverse mass, with a small slop),
// applied once per pair, not once per contact point.
function correctPosition(a, b, hit) {
  const { nx, ny, depth } = hit;
  const percent = 0.8, slop = 0.5;
  const corr = Math.max(depth - slop, 0) * percent / (a.invMass + b.invMass || 1);
  a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass;
  b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass;
}

function solveConstraint(c) {
  const { a, b } = c;
  if (a.invMass === 0 && b.invMass === 0) return;
  // World anchor points (local offsets rotate with the body).
  const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
  const ax = a.x + c.ax * ca - c.ay * sa, ay = a.y + c.ax * sa + c.ay * ca;
  const bx = b.x + c.bx * cb - c.by * sb, by = b.y + c.bx * sb + c.by * cb;
  let dx = bx - ax, dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) return;
  const diff = (dist - c.rest) / dist;
  const wSum = a.invMass + b.invMass;
  if (wSum === 0) return;
  const k = c.stiff;
  const ox = dx * diff * k, oy = dy * diff * k;
  a.x += ox * (a.invMass / wSum);
  a.y += oy * (a.invMass / wSum);
  b.x -= ox * (b.invMass / wSum);
  b.y -= oy * (b.invMass / wSum);
}

export function stepWorld(world, dt, impactLog) {
  const { bodies, constraints } = world;
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const b of bodies) {
      if (b.invMass === 0) continue;
      b.vy += GRAVITY * h;
      if (b.buoyant) b.vy -= (GRAVITY + 500) * h; // balloons rise
      if (world.wind !== 0) b.vx += world.wind * h * (b.buoyant ? 2.2 : 0.35);
      b.vx *= (1 - 0.06 * h);
      b.vy *= (1 - 0.01 * h);
      b.va *= (1 - 0.25 * h);
      // Safety clamps: a sandbox must never blow up numerically.
      b.vx = Math.max(-4000, Math.min(4000, b.vx));
      b.vy = Math.max(-4000, Math.min(4000, b.vy));
      b.va = Math.max(-40, Math.min(40, b.va));
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.va * h;
    }
    // Mouse drag spring: steer the body toward the cursor with a capped
    // target velocity, so dragging can never inject runaway energy.
    if (world.drag) {
      const d = world.drag;
      const b = d.body;
      if (b && !b.removeMe && b.invMass > 0) {
        const tx = Math.max(-700, Math.min(700, (d.x - b.x) * 10));
        const ty = Math.max(-700, Math.min(700, (d.y - b.y) * 10));
        const s = Math.min(1, h * 12);
        b.vx += (tx - b.vx) * s;
        b.vy += (ty - b.vy) * s;
      }
    }
    // Collisions: gather the contacts, then iterate the impulses so a
    // two-point stack converges inside one substep, and correct the
    // positions once at the end.
    const contacts = [];
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.removeMe) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.removeMe) continue;
        if (a.invMass === 0 && b.invMass === 0) continue;
        // Cheap broad-phase: bounding circles.
        const ra = a.type === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
        const rb = b.type === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        const hit = collide(a, b);
        if (hit) contacts.push({ a, b, hit });
      }
    }
    for (let it = 0; it < 4; it++) {
      for (const c of contacts) resolveImpulse(c.a, c.b, c.hit, it === 0 ? impactLog : null);
    }
    for (const c of contacts) correctPosition(c.a, c.b, c.hit);
    // Constraints, several relaxation passes.
    for (let it = 0; it < 6; it++) {
      for (const c of constraints) solveConstraint(c);
    }
    // Settle tiny motion so towers stop jittering.
    for (const b of bodies) {
      if (b.invMass === 0) continue;
      if (Math.abs(b.vx) < 1.5) b.vx = 0;
      if (Math.abs(b.vy) < 1.5) b.vy = 0;
      if (Math.abs(b.va) < 0.02) b.va = 0;
    }
  }
  // Remove flagged bodies and their constraints.
  if (bodies.some((b) => b.removeMe)) {
    world.bodies = bodies.filter((b) => !b.removeMe);
    world.constraints = constraints.filter((c) => !c.a.removeMe && !c.b.removeMe);
  }
}

export function pointInBody(b, x, y) {
  if (b.type === 'circle') {
    const dx = x - b.x, dy = y - b.y;
    return dx * dx + dy * dy <= b.r * b.r;
  }
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = x - b.x, dy = y - b.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

export function topmostBodyAt(bodies, x, y) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    // Pinned parts are pickable (so Pin can unpin them); fixed scenery is not.
    if (!b.fixed && !b.removeMe && pointInBody(b, x, y)) return b;
  }
  return null;
}
