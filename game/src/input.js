// Input: mouse + keyboard for the sandbox. Every tool is a drag gesture on
// the canvas, and the same code drives the live game and the staged shots
// (shots build with the world API directly). The grab tool works by pinning
// an invisible mouse point to the cursor and linking it to the grabbed
// joint with a stiff spring, so a player can tug, stretch and fling a
// build — and feel how heavy it is.
//
// Coordinates: the canvas shows the 1280x800 world scaled to fit, so every
// mouse position is converted through the view transform main.js owns.

import { GRID_SNAP, SNAP_RADIUS, TOOLS } from './config.js';
import { nearestPoint } from './parts.js';

const MIN_BEAM = 14;
const MIN_BOX = 22;
const MAX_BOX = 120;

export class Input {
  constructor(canvas, world, view, sound, onToolChange) {
    this.canvas = canvas;
    this.world = world;
    this.view = view; // { scale, ox, oy } — set by main.js on resize
    this.sound = sound;
    this.onToolChange = onToolChange;
    this.tool = 'beam';
    this.drag = null; // { kind, x1, y1, x2, y2 } — the live drag, drawn as a ghost
    this.grabPoint = null; // the physics point the mouse is holding
    this.grabLink = null;
    this.mouse = { x: 0, y: 0, down: false };
    this.enabled = true;
    this.attach();
  }

  setTool(id) {
    if (!TOOLS.some((t) => t.id === id)) return;
    this.cancelDrag();
    this.tool = id;
    this.onToolChange?.(id);
  }

  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return {
      x: (x - this.view.ox) / this.view.scale,
      y: (y - this.view.oy) / this.view.scale,
    };
  }

  attach() {
    this.canvas.addEventListener('pointerdown', (event) => this.onDown(event));
    window.addEventListener('pointermove', (event) => this.onMove(event));
    window.addEventListener('pointerup', (event) => this.onUp(event));
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('keydown', (event) => this.onKey(event));
  }

  onDown(event) {
    if (!this.enabled) return;
    this.sound.ensure();
    const p = this.toWorld(event.clientX, event.clientY);
    this.mouse = { x: p.x, y: p.y, down: true };
    this.canvas.setPointerCapture?.(event.pointerId);
    const tool = this.tool;
    if (tool === 'ball') {
      this.world.buildBall(p.x, p.y, 18);
      this.sound.pop();
      return;
    }
    if (tool === 'wheel') {
      this.world.buildWheel(p.x, p.y, 22);
      this.sound.pop();
      return;
    }
    if (tool === 'erase') {
      if (this.world.eraseAt(p.x, p.y)) this.sound.click();
      return;
    }
    if (tool === 'grab') {
      const point = nearestPoint(this.world.physics, p.x, p.y, 48);
      if (point) {
        this.grabPoint = point;
        const mousePoint = this.world.physics.addPoint(p.x, p.y, { pinned: true, radius: 1 });
        this.grabLink = this.world.physics.addLink(mousePoint, point, {
          kind: 'beam',
          material: 'wood',
          stiffness: 0.9,
          breakStrain: Infinity,
          rest: 0,
        });
        this.grabLink.width = 0;
      }
      return;
    }
    // Drag tools: beam, box, rope, spring.
    this.drag = { kind: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
  }

  onMove(event) {
    const p = this.toWorld(event.clientX, event.clientY);
    this.mouse = { x: p.x, y: p.y, down: this.mouse.down };
    if (this.grabPoint && this.grabLink) {
      this.grabLink.a.x = p.x;
      this.grabLink.a.y = p.y;
      this.grabLink.a.px = p.x;
      this.grabLink.a.py = p.y;
    }
    if (this.drag) {
      this.drag.x2 = p.x;
      this.drag.y2 = p.y;
    }
  }

  onUp(event) {
    const p = this.toWorld(event.clientX, event.clientY);
    this.mouse.down = false;
    if (this.grabPoint) {
      if (this.grabLink) this.grabLink.dead = true;
      this.grabPoint = null;
      this.grabLink = null;
      this.world.physics.sweep();
      return;
    }
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    const snap = (v) => (event.shiftKey ? Math.round(v / GRID_SNAP) * GRID_SNAP : v);
    const x1 = snap(drag.x1);
    const y1 = snap(drag.y1);
    const x2 = snap(drag.x2);
    const y2 = snap(drag.y2);
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (drag.kind === 'box') {
      const size = Math.max(MIN_BOX, Math.min(MAX_BOX, Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2));
      this.world.buildBox((x1 + x2) / 2, (y1 + y2) / 2, size);
      this.sound.pop();
      return;
    }
    if (length < MIN_BEAM) return;
    if (drag.kind === 'beam') {
      const a = nearestPoint(this.world.physics, x1, y1, SNAP_RADIUS);
      const b = nearestPoint(this.world.physics, x2, y2, SNAP_RADIUS);
      this.world.buildBeam(a ? a.x : x1, a ? a.y : y1, b ? b.x : x2, b ? b.y : y2, {
        a: a ?? undefined,
        b: b ?? undefined,
      });
      this.sound.pop();
    } else if (drag.kind === 'rope') {
      this.world.buildRope(x1, y1, x2, y2);
      this.sound.pop();
    } else if (drag.kind === 'spring') {
      const a = nearestPoint(this.world.physics, x1, y1, SNAP_RADIUS);
      const b = nearestPoint(this.world.physics, x2, y2, SNAP_RADIUS);
      this.world.buildSpring(a ? a.x : x1, a ? a.y : y1, b ? b.x : x2, b ? b.y : y2, {
        a: a ?? undefined,
        b: b ?? undefined,
      });
      this.sound.pop();
    }
  }

  cancelDrag() {
    this.drag = null;
    if (this.grabPoint) {
      if (this.grabLink) this.grabLink.dead = true;
      this.grabPoint = null;
      this.grabLink = null;
      this.world.physics.sweep();
    }
  }

  onKey(event) {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    const tool = TOOLS.find((t) => t.key === event.key);
    if (tool) {
      this.setTool(tool.id);
      return;
    }
    const world = this.world;
    switch (event.key) {
      case ' ':
        event.preventDefault();
        world.running = !world.running;
        world.setMessage(world.running ? 'Simulation running.' : 'Paused — build freely, press Space to run.');
        break;
      case 'g':
      case 'G':
        world.cycleGravity();
        break;
      case 'w':
      case 'W':
        world.toggleWind();
        break;
      case 'c':
      case 'C':
        world.clear();
        break;
      case 'z':
      case 'Z':
        world.undo();
        break;
      case 't':
      case 'T':
        world.dropTestBall();
        break;
      case 'm':
      case 'M':
        this.sound.toggleMute();
        break;
      case 'r':
      case 'R':
        world.buildDemo();
        break;
      case 'Escape':
        this.cancelDrag();
        break;
      default:
        break;
    }
  }
}
