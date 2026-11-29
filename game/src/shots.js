// Staged screenshot scenes. Each scene builds a real construction with the
// same world API the player uses — beams welded through a Builder, so joints
// are shared and the structure is one connected build, exactly as a player's
// own tower or bridge behaves — then plays the real physics forward a fixed
// number of steps from a fixed seed. Every screenshot is an honest frame of
// the game itself, and the same seed always gives the same frame. The four
// scenes cover what the bounty asks to see: built parts in motion, a
// structure mid-collapse, a vehicle mid-flight, and the build toolbar with
// a player's construction in it.
//
// ?shot=tower  — a tall beam tower, overbuilt and under-braced, coming down
// ?shot=bridge — a beam bridge over the pit, sagging under rolling balls
// ?shot=cart   — a wheeled cart launched off a beam ramp, mid-flight
// ?shot=play   — free play: crates, balls and beams tumbling in the wind

import { STEP } from './config.js';
import { addBall, addBeam, addBox, addRope, addWheel, Builder } from './parts.js';
import { makeRng, range } from './random.js';

// A straight Pratt truss between two points: a top chord the player (or a
// wheel, or a ball) travels on, a bottom chord offset below it, and a
// vertical plus a diagonal in every panel. Every joint is shared through the
// Builder, and the member count meets Maxwell's rule for a rigid frame, so
// the truss holds its shape under load instead of folding at its hinges —
// which is exactly what a player must learn to build, too.
function buildTruss(world, builder, x1, y1, x2, y2, panels, depth, options = {}) {
  const dx = (x2 - x1) / panels;
  const dy = (y2 - y1) / panels;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * depth;
  const ny = ((x2 - x1) / len) * depth;
  const top = [];
  const bot = [];
  for (let i = 0; i <= panels; i += 1) {
    top.push([x1 + dx * i, y1 + dy * i]);
    bot.push([x1 + dx * i + nx, y1 + dy * i + ny]);
  }
  for (let i = 0; i < panels; i += 1) {
    world.addPart(builder.beam(top[i][0], top[i][1], top[i + 1][0], top[i + 1][1], options));
    world.addPart(builder.beam(bot[i][0], bot[i][1], bot[i + 1][0], bot[i + 1][1], options));
    world.addPart(builder.beam(top[i][0], top[i][1], bot[i][0], bot[i][1], options));
    world.addPart(builder.beam(top[i][0], top[i][1], bot[i + 1][0], bot[i + 1][1], options));
  }
  world.addPart(builder.beam(top[panels][0], top[panels][1], bot[panels][0], bot[panels][1], options));
  return { top, bot };
}

function frameTower(world) {
  const rng = makeRng(41);
  const builder = new Builder(world.physics);
  // One width for the whole tower, so every level shares its joints with
  // the one below and the tower stands as a single triangulated piece.
  const x0 = 170 + range(rng, -8, 8);
  const x1 = 350 + range(rng, -8, 8);
  let y = 712;
  for (let level = 0; level < 6; level += 1) {
    const top = y - 88;
    world.addPart(builder.beam(x0, y, x1, y));
    world.addPart(builder.beam(x0, top, x1, top));
    world.addPart(builder.beam(x0, y, x0, top));
    world.addPart(builder.beam(x1, y, x1, top));
    world.addPart(builder.beam(x0, y, x1, top));
    if (level % 2 === 0) world.addPart(builder.beam(x1, y, x0, top));
    y = top;
  }
  // A crate and a ball perched on top for good measure.
  world.addPart(addBox(world.physics, 260, y - 34, 52));
  world.addPart(addBall(world.physics, 260, y - 90, 16));
  // Let it stand, then kick the base out from under it and blow. A welded,
  // triangulated tower topples as one piece instead of folding, so the frame
  // is taken while it is leaning hard and coming over — that takes about
  // 110 steps, not 78.
  for (let step = 0; step < 112; step += 1) {
    if (step === 30) {
      const base = world.parts.find((p) => p.kind === 'beam' && p.points[0].y > 700 && p.points[1].y > 700);
      if (base) base.links[0].dead = true;
      world.windOn = true;
      world.wind = 420;
    }
    world.step();
  }
  world.windOn = false;
}

function frameBridge(world) {
  const builder = new Builder(world.physics);
  // A proper truss bridge across the pit: a 6-panel Pratt truss whose deck
  // sits at ground level, its ends resting on the banks, the truss hanging
  // down into the pit below it. Short approach ramps at both ends let balls
  // roll up onto the deck instead of bouncing off its end face.
  buildTruss(world, builder, 736, 712, 946, 712, 6, 48);
  world.addPart(builder.beam(690, 718, 736, 712));
  world.addPart(builder.beam(946, 712, 992, 718));
  // Loose balls waiting on the left bank, dropped from above already
  // rolling right: they arc onto the deck past its first truss upright and
  // roll across it.
  const balls = [];
  for (let i = 0; i < 3; i += 1) {
    const ball = addBall(world.physics, 630 + i * 36, 560 - i * 10, 16);
    const p = ball.points[0];
    p.px = p.x - 280 * STEP;
    world.addPart(ball);
    balls.push(ball);
  }
  // The frame is taken mid-crossing, while all three balls are still on
  // the deck (around step 45); later they fly off the far end.
  for (let step = 0; step < 46; step += 1) world.step();
}

function frameCart(world) {
  const builder = new Builder(world.physics);
  // A beam ramp on the left: a 7-panel steel truss, jointed every ~40px so
  // the wheels roll on an almost continuous deck, with legs holding it up.
  // The shot is taken just as the cart leaves the end of the ramp: mid-flight.
  const truss = buildTruss(world, builder, 430, 500, 700, 630, 7, 40, { material: 'metal' });
  for (const i of [2, 4]) {
    const b = truss.bot[i];
    world.addPart(builder.beam(b[0], b[1], b[0], 712, { material: 'metal' }));
  }
  world.addPart(builder.beam(truss.bot[2][0], 712, truss.bot[4][0], 712, { material: 'metal' }));
  // The cart: a crate body on two wheels. Each wheel is bolted to the
  // crate's nearest bottom corner with a short metal beam, an axle joins the
  // wheels, and cross-braces stop the crate swinging like a pendulum.
  const rampYAt = (x) => 500 + ((x - 430) / (700 - 430)) * (630 - 500);
  const wheelL = addWheel(world.physics, 446, rampYAt(446) - 22, 20);
  const wheelR = addWheel(world.physics, 520, rampYAt(520) - 22, 20);
  const body = addBox(world.physics, 483, rampYAt(483) - 64, 58);
  world.addPart(body);
  world.addPart(wheelL);
  world.addPart(wheelR);
  const cornerL = body.points[3]; // bottom-left corner of the crate
  const cornerR = body.points[2]; // bottom-right corner of the crate
  world.addPart(addBeam(world.physics, wheelL.points[0].x, wheelL.points[0].y, cornerL.x, cornerL.y, {
    a: wheelL.points[0],
    b: cornerL,
    material: 'metal',
  }));
  world.addPart(addBeam(world.physics, wheelR.points[0].x, wheelR.points[0].y, cornerR.x, cornerR.y, {
    a: wheelR.points[0],
    b: cornerR,
    material: 'metal',
  }));
  world.addPart(addBeam(world.physics, wheelL.points[0].x, wheelL.points[0].y, wheelR.points[0].x, wheelR.points[0].y, {
    a: wheelL.points[0],
    b: wheelR.points[0],
    material: 'metal',
  }));
  world.addPart(addBeam(world.physics, wheelL.points[0].x, wheelL.points[0].y, cornerR.x, cornerR.y, {
    a: wheelL.points[0],
    b: cornerR,
    material: 'metal',
  }));
  world.addPart(addBeam(world.physics, wheelR.points[0].x, wheelR.points[0].y, cornerL.x, cornerL.y, {
    a: wheelR.points[0],
    b: cornerL,
    material: 'metal',
  }));
  // A push to get it rolling.
  for (const p of [...body.points, wheelL.points[0], wheelR.points[0]]) {
    p.px = p.x - 80 * STEP;
  }
  for (let step = 0; step < 20; step += 1) world.step();
}

function framePlay(world) {
  const rng = makeRng(1234);
  const builder = new Builder(world.physics);
  world.windOn = true;
  world.wind = 200;
  // Crates stacked, balls and wheels loose, beams leaning — a yard mid-tumble.
  world.addPart(addBox(world.physics, 300, 690, 56));
  world.addPart(addBox(world.physics, 300, 624, 56));
  world.addPart(addBox(world.physics, 356, 690, 52));
  world.addPart(addBox(world.physics, 980, 690, 56));
  world.addPart(addBox(world.physics, 1036, 690, 52));
  for (let i = 0; i < 5; i += 1) {
    world.addPart(addBall(world.physics, range(rng, 120, 1160), range(rng, 420, 600), range(rng, 14, 22)));
  }
  for (let i = 0; i < 3; i += 1) {
    world.addPart(addWheel(world.physics, range(rng, 200, 1100), range(rng, 480, 620), 20));
  }
  // A leaning A-frame, welded at its joints so it holds its shape.
  world.addPart(builder.beam(180, 700, 260, 560));
  world.addPart(builder.beam(260, 560, 340, 700));
  world.addPart(builder.beam(180, 700, 340, 700));
  world.addPart(addRope(world.physics, 620, 320, 760, 320));
  world.addPart(addBall(world.physics, 690, 380, 16));
  for (let step = 0; step < 190; step += 1) world.step();
  world.windOn = false;
}

const SCENES = { tower: frameTower, bridge: frameBridge, cart: frameCart, play: framePlay };

/** Build the named scene into a fresh world and play it forward. */
export function stageShot(name, world) {
  world.reset();
  world.running = true;
  const scene = SCENES[name] ?? SCENES.play;
  scene(world);
  return name;
}

/** The ?shot= names the screenshots use, in the order shots.json lists them. */
export function shotNames() {
  return Object.keys(SCENES);
}
