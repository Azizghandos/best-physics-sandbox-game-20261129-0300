// The world: physics + the parts in it + the three challenges + undo.
// The world owns the clock (paused or running), the wind, the gravity mode
// and the score. Rendering and input read from it; they never mutate the
// physics themselves.

import {
  FLAG_X,
  FLAG_Y,
  GRAVITY,
  PIT,
  STEP,
  TEST_BALL_SPAWN,
  TOWER_LINE_Y,
  TOWER_ZONE,
} from './config.js';
import { Physics } from './physics.js';
import {
  addBall,
  addBeam,
  addBox,
  addRope,
  addSpring,
  addWheel,
  Builder,
  canAddMore,
  partAt,
  rebuildPart,
  removePart,
  serializePart,
} from './parts.js';
import { makeRng, range } from './random.js';

export const GRAVITY_MODES = [
  { id: 'earth', label: 'Gravity: Earth', value: GRAVITY },
  { id: 'moon', label: 'Gravity: Moon', value: GRAVITY * 0.35 },
  { id: 'zero', label: 'Gravity: Off', value: 0 },
];

export class World {
  constructor() {
    this.physics = new Physics();
    this.parts = [];
    this.time = 0;
    this.running = true;
    this.gravityMode = 0;
    this.wind = 0; // px / s^2 sideways, 0 when off
    this.windOn = false;
    this.events = [];
    this.undoStack = [];
    this.challenges = {
      tower: { done: false, best: 0, hold: 0 },
      bridge: { done: false, testBallId: null },
      cart: { done: false, best: 0 },
    };
    this.stats = { breaks: 0, impacts: 0, placed: 0 };
    this.message = '';
    this.messageUntil = 0;
  }

  get gravity() {
    return GRAVITY_MODES[this.gravityMode].value;
  }

  // ---- building -----------------------------------------------------------

  pushUndo() {
    this.undoStack.push(this.parts.map(serializePart));
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  undo() {
    const snapshot = this.undoStack.pop();
    if (!snapshot) return false;
    this.clearParts();
    for (const data of snapshot) this.parts.push(rebuildPart(this.physics, data));
    this.setMessage('Undid that change.');
    return true;
  }

  clearParts() {
    this.physics.clear();
    this.parts = [];
  }

  clear() {
    this.pushUndo();
    this.clearParts();
    this.resetChallenges();
    this.setMessage('Cleared. Build something new!');
  }

  resetChallenges() {
    this.challenges = {
      tower: { done: false, best: 0, hold: 0 },
      bridge: { done: false, testBallId: null },
      cart: { done: false, best: 0 },
    };
  }

  reset() {
    this.clearParts();
    this.resetChallenges();
    this.time = 0;
    this.undoStack = [];
    this.stats = { breaks: 0, impacts: 0, placed: 0 };
  }

  addPart(part) {
    this.parts.push(part);
    this.stats.placed += 1;
    return part;
  }

  buildBeam(x1, y1, x2, y2, options = {}) {
    if (!canAddMore(this.parts)) return null;
    this.pushUndo();
    return this.addPart(addBeam(this.physics, x1, y1, x2, y2, options));
  }

  buildBox(cx, cy, size, options = {}) {
    if (!canAddMore(this.parts)) return null;
    this.pushUndo();
    return this.addPart(addBox(this.physics, cx, cy, size, options));
  }

  buildBall(x, y, radius = 18, options = {}) {
    if (!canAddMore(this.parts)) return null;
    this.pushUndo();
    return this.addPart(addBall(this.physics, x, y, radius, options));
  }

  buildWheel(x, y, radius = 22, options = {}) {
    if (!canAddMore(this.parts)) return null;
    this.pushUndo();
    return this.addPart(addWheel(this.physics, x, y, radius, options));
  }

  buildRope(x1, y1, x2, y2, options = {}) {
    if (!canAddMore(this.parts)) return null;
    this.pushUndo();
    return this.addPart(addRope(this.physics, x1, y1, x2, y2, options));
  }

  buildSpring(x1, y1, x2, y2, options = {}) {
    if (!canAddMore(this.parts)) return null;
    this.pushUndo();
    return this.addPart(addSpring(this.physics, x1, y1, x2, y2, options));
  }

  eraseAt(x, y) {
    const part = partAt(this.physics, this.parts, x, y);
    if (!part) return false;
    this.pushUndo();
    removePart(this.physics, part);
    this.parts = this.parts.filter((p) => p !== part);
    return true;
  }

  /** Drop the test ball for the bridge challenge: it falls onto the bridge
   *  approach from above, already rolling right, so a real bridge carries
   *  it across and a missing one drops it in the pit. */
  dropTestBall() {
    const ball = this.buildBall(TEST_BALL_SPAWN.x, TEST_BALL_SPAWN.y, 16, { playerMade: false });
    if (ball) {
      const p = ball.points[0];
      p.px = p.x - 200 * STEP;
      this.challenges.bridge.testBallId = ball.id;
      this.setMessage('Test ball dropped — did your bridge hold?');
    }
    return ball;
  }

  // ---- simulation ---------------------------------------------------------

  step() {
    if (!this.running) return;
    const windValue = this.windOn ? this.wind : 0;
    this.events = this.physics.step(this.gravity, windValue);
    this.time += STEP;
    for (const event of this.events) {
      if (event.type === 'break') this.stats.breaks += 1;
      if (event.type === 'impact') this.stats.impacts += 1;
    }
    this.updateChallenges();
  }

  updateChallenges() {
    const tower = this.challenges.tower;
    if (!tower.done) {
      let top = Infinity;
      for (const part of this.parts) {
        if (!part.playerMade) continue;
        for (const p of part.points) {
          if (p.x >= TOWER_ZONE.x0 && p.x <= TOWER_ZONE.x1 && p.y < top) top = p.y;
        }
      }
      if (top !== Infinity) {
        tower.best = Math.max(tower.best, TOWER_LINE_Y - top);
        if (top < TOWER_LINE_Y) {
          tower.hold += STEP;
          if (tower.hold >= 2) {
            tower.done = true;
            this.setMessage('Tower challenge complete! Your tower held above the golden line.');
          }
        } else {
          tower.hold = 0;
        }
      }
    }
    const bridge = this.challenges.bridge;
    if (!bridge.done) {
      for (const part of this.parts) {
        if (part.kind !== 'ball') continue;
        // Only the player's own balls (or the test ball they dropped) count:
        // the demo yard's loose balls start on the far side already.
        if (!part.playerMade && part.id !== bridge.testBallId) continue;
        for (const c of part.circles) {
          const p = c.point;
          if (p.x > PIT.x1 + 24 && p.y < 740) {
            bridge.done = true;
            this.setMessage('Bridge challenge complete! A ball rolled across the pit.');
          }
        }
      }
    }
    const cart = this.challenges.cart;
    if (!cart.done) {
      let furthest = 0;
      for (const part of this.parts) {
        if (!part.playerMade) continue;
        for (const p of part.points) {
          if (p.y < FLAG_Y + 40 && p.x > furthest) furthest = p.x;
        }
      }
      cart.best = Math.max(cart.best, furthest);
      if (furthest >= FLAG_X) {
        cart.done = true;
        this.setMessage('Cart challenge complete! Your build reached the flag.');
      }
    }
  }

  get stars() {
    return (this.challenges.tower.done ? 1 : 0)
      + (this.challenges.bridge.done ? 1 : 0)
      + (this.challenges.cart.done ? 1 : 0);
  }

  setMessage(text) {
    this.message = text;
    this.messageUntil = this.time + 5;
  }

  get activeMessage() {
    return this.time < this.messageUntil ? this.message : '';
  }

  cycleGravity() {
    this.gravityMode = (this.gravityMode + 1) % GRAVITY_MODES.length;
    this.setMessage(`${GRAVITY_MODES[this.gravityMode].label}.`);
  }

  toggleWind() {
    this.windOn = !this.windOn;
    this.wind = this.windOn ? 260 : 0;
    this.setMessage(this.windOn ? 'Wind on — watch light builds drift!' : 'Wind off.');
  }

  // ---- the scene every player first sees ----------------------------------

  /** A small starter yard: a beam tower, a cart on the slope, loose balls —
   *  so the game is already moving the moment it opens. Deterministic. The
   *  tower is built through a Builder, so its beams share joints and it
   *  stands as one triangulated structure, like a player's own build. */
  buildDemo() {
    this.reset();
    const rng = makeRng(20261129);
    const builder = new Builder(this.physics);
    // A wonky little tower on the left, built from X-braced beam frames.
    // One width for the whole tower, so every level shares its joints with
    // the one below and the tower stands as a single triangulated piece.
    const x0 = 150 + range(rng, -6, 6);
    const x1 = 330 + range(rng, -6, 6);
    let y = 700;
    for (let level = 0; level < 4; level += 1) {
      const top = y - 92;
      this.addPart(builder.beam(x0, y, x1, y, { playerMade: false }));
      this.addPart(builder.beam(x0, top, x1, top, { playerMade: false }));
      this.addPart(builder.beam(x0, y, x0, top, { playerMade: false }));
      this.addPart(builder.beam(x1, y, x1, top, { playerMade: false }));
      this.addPart(builder.beam(x0, y, x1, top, { playerMade: false }));
      this.addPart(builder.beam(x1, y, x0, top, { playerMade: false }));
      y = top;
    }
    // A little cart waiting on the slope, plus a crate and balls to play with.
    this.addPart(addBox(this.physics, 1120, 640, 56, { playerMade: false }));
    this.addPart(addWheel(this.physics, 1096, 690, 20, { playerMade: false }));
    this.addPart(addWheel(this.physics, 1144, 690, 20, { playerMade: false }));
    this.addPart(addBox(this.physics, 560, 690, 52, { playerMade: false }));
    this.addPart(addBall(this.physics, 480, 660, 18, { playerMade: false }));
    this.addPart(addBall(this.physics, 640, 620, 15, { playerMade: false }));
    this.addPart(addBall(this.physics, 980, 660, 20, { playerMade: false }));
    this.addPart(addRope(this.physics, 420, 300, 520, 300, { playerMade: false }));
    this.setMessage('Welcome to TumbleYard! Build with the toolbar, then break it.');
  }
}
