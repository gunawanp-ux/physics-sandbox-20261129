// ui.js — the Wreckyard toolbar, HUD readouts, challenge checklist and
// banners. The toolbar is DOM (readable in screenshots); the game itself
// is canvas. All labels are plain text, no images.

import { PART_DEFS } from './parts.js';

const TOOL_DEFS = [
  { id: 'block', label: 'Wood Block', key: '1', swatch: ['#b07a3e', 26, 26] },
  { id: 'beam', label: 'Wood Beam', key: '2', swatch: ['#c08a45', 34, 10] },
  { id: 'steel', label: 'Steel Block', key: '3', swatch: ['#7d8b99', 26, 26] },
  { id: 'ball', label: 'Bouncy Ball', key: '4', swatch: ['#e05252', 26, 26, true] },
  { id: 'wheel', label: 'Wheel', key: '5', swatch: ['#2e2a26', 26, 26, true] },
  { id: 'balloon', label: 'Balloon', key: '6', swatch: ['#e86aa8', 26, 26, true] },
  { id: 'rope', label: 'Rope', key: '7', swatch: null },
  { id: 'pin', label: 'Pin / Unpin', key: '8', swatch: null },
  { id: 'erase', label: 'Eraser', key: '9', swatch: null },
  { id: 'grab', label: 'Grab / Drag', key: '0', swatch: null },
];

const ACTION_DEFS = [
  { id: 'wreck', label: '💥 Wrecking Ball', key: 'Space', action: true },
  { id: 'shake', label: '🌪 Shake', key: 'S', action: true },
  { id: 'wind', label: '💨 Wind: off', key: 'W', action: true, toggle: true },
  { id: 'demo-tower', label: '🏗 Demo Tower', key: 'T', action: true },
  { id: 'demo-cart', label: '🚗 Demo Cart', key: 'C', action: true },
  { id: 'clear', label: '🧹 Clear Yard', key: 'X', action: true },
];

export function buildToolbar(onTool, onAction) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  const buttons = {};
  for (const t of TOOL_DEFS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.dataset.tool = t.id;
    btn.innerHTML = swatchHtml(t) + escapeHtml(t.label) + `<span class="key">[${t.key}]</span>`;
    btn.addEventListener('click', () => onTool(t.id));
    bar.appendChild(btn);
    buttons[t.id] = btn;
  }
  for (const a of ACTION_DEFS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn action';
    btn.dataset.action = a.id;
    btn.innerHTML = escapeHtml(a.label) + `<span class="key">[${a.key}]</span>`;
    btn.addEventListener('click', () => onAction(a.id));
    bar.appendChild(btn);
    buttons[a.id] = btn;
  }
  return buttons;
}

function swatchHtml(t) {
  if (!t.swatch) return '';
  const [color, w, h, round] = t.swatch;
  const radius = round ? '50%' : '3px';
  return `<span class="swatch" style="display:block;width:${w}px;height:${h}px;background:${color};border:2px solid rgba(0,0,0,0.4);border-radius:${radius}"></span>`;
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function setActiveTool(buttons, toolId, desc) {
  for (const [id, btn] of Object.entries(buttons)) {
    if (btn.dataset.tool) btn.classList.toggle('active', id === toolId);
  }
  const label = document.getElementById('tool-label');
  if (label) label.textContent = `Tool: ${desc}`;
}

export function setWindButton(buttons, on) {
  const btn = buttons['wind'];
  if (!btn) return;
  btn.classList.toggle('on', on);
  btn.innerHTML = escapeHtml(on ? '💨 Wind: ON' : '💨 Wind: off') + '<span class="key">[W]</span>';
}

export function updateHud(stats) {
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  set('hud-height', `${stats.heightM.toFixed(1)} m`);
  set('hud-best', `${stats.bestM.toFixed(1)} m`);
  set('hud-standing', `${stats.standing.toFixed(1)} s`);
  set('hud-parts', String(stats.parts));
  setChallenge('ch-tower', stats.bestM >= 4);
  setChallenge('ch-stand', stats.standingBest >= 10);
  setChallenge('ch-flag', stats.flagReached);
  setChallenge('ch-wreck', stats.wreckSmashed);
}

function setChallenge(id, done) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('done', done);
  el.querySelector('.tick').textContent = done ? '☑' : '☐';
}

let bannerTimer = null;
export function showBanner(text, ms = 2200) {
  const el = document.getElementById('banner');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), ms);
}
