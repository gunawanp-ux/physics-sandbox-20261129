// renderer.js — draws the Wreckyard scene on canvas: sky, yard, flag,
// every part with its material texture, ropes and chains, impact sparks
// and the placement ghost. Pure canvas 2D, no images.

import { GROUND_Y, WORLD_W, bodyCorners } from './physics.js';

const FLAG_X = 1150;

export function drawScene(ctx, world, view) {
  drawSky(ctx, world.time);
  drawHills(ctx);
  drawGround(ctx);
  drawFlag(ctx, world.time, world.flagReached);
  drawCrane(ctx);
  for (const b of world.bodies) drawBody(ctx, b);
  drawConstraints(ctx, world.constraints);
  drawParticles(ctx, world.particles);
  if (view.ghost) drawGhost(ctx, view);
  if (view.ropeStart) drawRopeAim(ctx, view);
}

function drawSky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, '#6fb1e5');
  g.addColorStop(0.6, '#a5d3f0');
  g.addColorStop(1, '#d9edfa');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, GROUND_Y);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(1120, 84, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffedb0';
  ctx.beginPath(); ctx.arc(1120, 84, 34, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 12) % 1500) - 120;
    const cy = 70 + i * 46;
    cloud(ctx, cx, cy, 1 + (i % 2) * 0.3);
  }
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y + 4 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x - 24 * s, y + 6 * s, 16 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawHills(ctx) {
  ctx.fillStyle = '#8fbf7f';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, 540, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, 560, 1020, GROUND_Y);
  ctx.quadraticCurveTo(1160, 590, 1280, GROUND_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fb06f';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(320, 580, 640, GROUND_Y);
  ctx.quadraticCurveTo(960, 600, 1280, GROUND_Y);
  ctx.closePath(); ctx.fill();
}

function drawGround(ctx) {
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 80);
  ctx.fillStyle = '#7c5a35';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 10);
  ctx.fillStyle = '#69a84f';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 8);
  // Dirt speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 137) % WORLD_W;
    const y = GROUND_Y + 18 + ((i * 53) % 54);
    ctx.fillRect(x, y, 5, 3);
  }
}

function drawFlag(ctx, t, reached) {
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(FLAG_X, GROUND_Y); ctx.lineTo(FLAG_X, GROUND_Y - 150); ctx.stroke();
  const wave = Math.sin(t * 6) * 6;
  ctx.fillStyle = reached ? '#37c978' : '#e05252';
  ctx.beginPath();
  ctx.moveTo(FLAG_X, GROUND_Y - 150);
  ctx.quadraticCurveTo(FLAG_X + 34, GROUND_Y - 146 + wave, FLAG_X + 62, GROUND_Y - 138 + wave);
  ctx.lineTo(FLAG_X, GROUND_Y - 118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px Trebuchet MS, sans-serif';
  ctx.fillText('FLAG', FLAG_X - 52, GROUND_Y - 158);
}

function drawCrane(ctx) {
  // The crane arm the wrecking ball hangs from.
  ctx.fillStyle = '#4a4a52';
  ctx.fillRect(560, 0, 120, 26);
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(560, 0, 120, 8);
  ctx.fillStyle = '#33333a';
  ctx.fillRect(668, 0, 12, 26);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px Trebuchet MS, sans-serif';
  ctx.fillText('CRANE', 596, 18);
}

function drawBody(ctx, b) {
  if (b.isStatic) {
    if (b.material === 'rope') return; // anchors are invisible
    drawBoxBody(ctx, b, '#5a6773', '#39424b');
    return;
  }
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.type === 'circle') drawCircleBody(ctx, b);
  else drawBoxBody(ctx, b);
  ctx.restore();
}

function drawBoxBody(ctx, b, base, dark) {
  const palette = {
    wood: ['#b07a3e', '#8a5c28'],
    steel: ['#8b98a5', '#5f6b78'],
    chassis: ['#b07a3e', '#8a5c28'],
  }[b.material] || [base || '#b07a3e', dark || '#8a5c28'];
  ctx.fillStyle = palette[0];
  ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.strokeStyle = palette[1];
  ctx.lineWidth = 3;
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  if (b.material === 'wood' || b.material === 'chassis') {
    // Wood grain lines.
    ctx.strokeStyle = 'rgba(90,55,15,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-b.w / 2 + 6, -b.h / 6); ctx.lineTo(b.w / 2 - 6, -b.h / 6);
    ctx.moveTo(-b.w / 2 + 6, b.h / 6); ctx.lineTo(b.w / 2 - 6, b.h / 6);
    ctx.stroke();
    // Nails.
    ctx.fillStyle = '#5a3a12';
    for (const [nx, ny] of [[-b.w / 2 + 7, -b.h / 2 + 7], [b.w / 2 - 7, -b.h / 2 + 7], [-b.w / 2 + 7, b.h / 2 - 7], [b.w / 2 - 7, b.h / 2 - 7]]) {
      ctx.beginPath(); ctx.arc(nx, ny, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (b.material === 'steel') {
    // Rivets + hatch.
    ctx.fillStyle = '#c7d2db';
    for (const [nx, ny] of [[-b.w / 2 + 8, -b.h / 2 + 8], [b.w / 2 - 8, -b.h / 2 + 8], [-b.w / 2 + 8, b.h / 2 - 8], [b.w / 2 - 8, b.h / 2 - 8]]) {
      ctx.beginPath(); ctx.arc(nx, ny, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-b.w / 2 + 4, -b.h / 2 + 4); ctx.lineTo(b.w / 2 - 4, -b.h / 2 + 4); ctx.stroke();
  }
  if (b.pinned) {
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 18px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('📌', 0, 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
}

function drawCircleBody(ctx, b) {
  if (b.material === 'rope') {
    ctx.fillStyle = '#8a6a3b';
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (b.material === 'balloon') {
    ctx.fillStyle = '#e86aa8';
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a3b';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, b.r); ctx.quadraticCurveTo(6, b.r + 14, 0, b.r + 24); ctx.stroke();
    return;
  }
  if (b.material === 'wheel') {
    ctx.fillStyle = '#2e2a26';
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#57504a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, b.r - 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#c8c2ba';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (b.r - 7), Math.sin(a) * (b.r - 7)); ctx.stroke();
    }
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (b.material === 'wreck') {
    ctx.fillStyle = '#3c3f45';
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(0, 0, b.r - 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3c3f45';
    ctx.font = `bold ${Math.round(b.r * 0.7)}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    return;
  }
  // Bouncy ball / weight: striped.
  ctx.fillStyle = b.material === 'steel' ? '#8b98a5' : '#e05252';
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, b.r - 6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
}

function drawConstraints(ctx, constraints) {
  for (const c of constraints) {
    const { a, b } = c;
    if (a.removeMe || b.removeMe) continue;
    const ca = Math.cos(a.angle), sa = Math.sin(a.angle);
    const cb = Math.cos(b.angle), sb = Math.sin(b.angle);
    const ax = a.x + c.ax * ca - c.ay * sa, ay = a.y + c.ax * sa + c.ay * ca;
    const bx = b.x + c.bx * cb - c.by * sb, by = b.y + c.bx * sb + c.by * cb;
    if (c.kind === 'axle') {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = c.kind === 'chain' ? '#3c3f45' : '#8a6a3b';
      ctx.lineWidth = c.kind === 'chain' ? 4 : 3;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, view) {
  const g = view.ghost;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle);
  ctx.fillStyle = '#ffd34d';
  ctx.strokeStyle = '#7a4d00';
  ctx.lineWidth = 2;
  if (g.kind === 'ball' || g.kind === 'wheel' || g.kind === 'balloon') {
    ctx.beginPath(); ctx.arc(0, 0, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
    ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
  }
  ctx.restore();
  ctx.fillStyle = '#231a00';
  ctx.font = 'bold 13px Trebuchet MS, sans-serif';
  ctx.fillText(g.label, g.x + 14, g.y - 14);
}

function drawRopeAim(ctx, view) {
  const s = view.ropeStart;
  ctx.strokeStyle = '#ffd34d';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(view.mouse.x, view.mouse.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 13px Trebuchet MS, sans-serif';
  ctx.fillText('drag to the thing to tie it to, release to tie the rope', s.x + 10, s.y - 10);
}

export { bodyCorners, FLAG_X };
