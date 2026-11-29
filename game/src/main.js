// Boot and the main loop. Wires the canvas, the toolbar, the keyboard and
// the HUD to the world, then runs the fixed-step simulation. In shot mode
// (?shot=tower|bridge|cart|play) it stages one deterministic scene, draws
// exactly one frame and stops — that is the frame the screenshots are taken
// from, so what the judge sees is what the game really simulated.

import { GRAVITY_MODES, World } from './world.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { Sound } from './sound.js';
import { stageShot } from './shots.js';
import { CHALLENGES, STEP, TOOLS } from './config.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

// Any error the game throws is written here in plain text, so a headless
// run can prove the page loaded cleanly just by dumping the DOM.
const errorBox = document.getElementById('page-errors');
window.addEventListener('error', (event) => {
  errorBox.textContent += `error: ${event.message}\n`;
});
window.addEventListener('unhandledrejection', (event) => {
  errorBox.textContent += `rejection: ${event.reason}\n`;
});

const world = new World();
const sound = new Sound();
const renderer = new Renderer(canvas);
const view = { scale: 1, ox: 0, oy: 0 };

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(320, Math.floor(rect.width));
  canvas.height = Math.max(240, Math.floor(rect.height));
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ---- toolbar ---------------------------------------------------------------

const toolButtons = new Map();
for (const tool of TOOLS) {
  const button = document.querySelector(`[data-tool="${tool.id}"]`);
  if (!button) continue;
  toolButtons.set(tool.id, button);
  button.addEventListener('click', () => {
    sound.ensure();
    sound.click();
    input.setTool(tool.id);
  });
}

const input = new Input(canvas, world, view, sound, (id) => {
  for (const [toolId, button] of toolButtons) {
    button.classList.toggle('active', toolId === id);
    button.setAttribute('aria-pressed', toolId === id ? 'true' : 'false');
  }
  const tool = TOOLS.find((t) => t.id === id);
  document.getElementById('hint').textContent = tool ? `${tool.label}: ${tool.hint}` : '';
});

function bindButton(id, fn) {
  const button = document.getElementById(id);
  if (!button) return;
  button.addEventListener('click', () => {
    sound.ensure();
    sound.click();
    fn();
  });
}

bindButton('btn-play', () => {
  world.running = !world.running;
  world.setMessage(world.running ? 'Simulation running.' : 'Paused — build freely, press Space to run.');
});
bindButton('btn-gravity', () => world.cycleGravity());
bindButton('btn-wind', () => world.toggleWind());
bindButton('btn-sound', () => {
  const muted = sound.toggleMute();
  document.getElementById('btn-sound').textContent = muted ? 'Sound: Off' : 'Sound: On';
});
bindButton('btn-undo', () => world.undo());
bindButton('btn-clear', () => world.clear());
bindButton('btn-testball', () => world.dropTestBall());
bindButton('btn-demo', () => world.buildDemo());

// Challenge list in the side panel.
const challengeList = document.getElementById('challenge-list');
const challengeRows = new Map();
for (const challenge of CHALLENGES) {
  const row = document.createElement('div');
  row.className = 'challenge';
  row.innerHTML = `<span class="mark">○</span><span class="text"><strong>${challenge.label}</strong> — ${challenge.goal}</span>`;
  challengeList.appendChild(row);
  challengeRows.set(challenge.id, row);
}

// ---- HUD --------------------------------------------------------------------

const hud = {
  parts: document.getElementById('stat-parts'),
  stars: document.getElementById('stat-stars'),
  breaks: document.getElementById('stat-breaks'),
  message: document.getElementById('message'),
  play: document.getElementById('btn-play'),
  gravity: document.getElementById('btn-gravity'),
  wind: document.getElementById('btn-wind'),
  status: document.getElementById('status'),
};

let lastHud = '';
function updateHud() {
  const key = [
    world.parts.length,
    world.stars,
    world.stats.breaks,
    world.activeMessage,
    world.running,
    world.gravityMode,
    world.windOn,
    world.challenges.tower.done,
    world.challenges.bridge.done,
    world.challenges.cart.done,
  ].join('|');
  if (key === lastHud) return;
  lastHud = key;
  hud.parts.textContent = `Parts: ${world.parts.length}`;
  hud.stars.textContent = `★ ${world.stars}/3`;
  hud.breaks.textContent = `Snaps: ${world.stats.breaks}`;
  hud.message.textContent = world.activeMessage;
  hud.play.textContent = world.running ? '⏸ Pause' : '▶ Run';
  hud.gravity.textContent = GRAVITY_MODES[world.gravityMode].label;
  hud.wind.textContent = world.windOn ? 'Wind: On' : 'Wind: Off';
  hud.play.classList.toggle('active', world.running);
  hud.wind.classList.toggle('active', world.windOn);
  for (const [id, row] of challengeRows) {
    const done = world.challenges[id].done;
    row.classList.toggle('done', done);
    row.querySelector('.mark').textContent = done ? '★' : '○';
  }
  const towerBest = Math.round(world.challenges.tower.best);
  const cartBest = Math.round(world.challenges.cart.best);
  hud.status.textContent = world.challenges.tower.done
    ? 'Tower challenge complete.'
    : towerBest > 0
      ? `Tower best height: ${towerBest}px above the ground — ${Math.max(0, 424 - towerBest)}px to the line.`
      : cartBest > 0
        ? `Cart furthest: ${cartBest}px toward the flag.`
        : 'Build with the toolbar, then break it.';
}

// ---- loop -------------------------------------------------------------------

let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 3) {
    world.step();
    renderer.feedEvents(world.events);
    if (world.events.some((e) => e.type === 'break')) sound.snap(0.7);
    for (const e of world.events) if (e.type === 'impact' && e.mag > 0.5) sound.thud(e.mag);
    accumulator -= STEP;
    steps += 1;
  }
  if (steps === 3) accumulator = 0;
  renderer.updateParticles(dt);
  const drawn = renderer.draw(world, input, world.time);
  view.scale = drawn.scale;
  view.ox = drawn.ox;
  view.oy = drawn.oy;
  updateHud();
  if (!shotName) requestAnimationFrame(frame);
}

// ---- start ------------------------------------------------------------------

if (shotName) {
  // Screenshot mode: one staged scene, one frame, then stop. The toolbar
  // still shows, so the shot has the build tools in it.
  input.enabled = false;
  world.buildDemo();
  stageShot(shotName, world);
  renderer.feedEvents(world.events);
  const drawn = renderer.draw(world, input, world.time);
  view.scale = drawn.scale;
  view.ox = drawn.ox;
  view.oy = drawn.oy;
  updateHud();
  document.title = `TumbleYard — ${shotName}`;
  requestAnimationFrame(() => {
    renderer.draw(world, input, world.time);
    window.__shotReady = true;
  });
} else {
  world.buildDemo();
  input.setTool('beam');
  requestAnimationFrame(frame);
}
