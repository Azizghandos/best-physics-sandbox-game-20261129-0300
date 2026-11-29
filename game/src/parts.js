// Part factories: the things a player can build. Each factory adds points,
// links and circles to the physics engine and returns a part record — the
// record is what the world counts, erases, undoes and scores. A part is
// just its points: erase it and its points (and every link touching them)
// go away with it.
//
// Shapes:
// - beam: two points, one stiff link. Ends weld onto nearby joints.
// - box (crate): four corner points, four edges + two diagonals, so it
//   keeps its shape instead of folding flat.
// - ball: one point with a radius, bouncy by nature of the solver.
// - wheel: one point with a radius, drawn with spokes, rolls on the ground.
// - rope: a chain of small points with pull-only links, drapes and swings.
// - spring: two points with a soft, stretchy link that overshoots.

import { MATERIALS, MAX_PARTS } from './config.js';

let nextPartId = 1;

const BALL_COLORS = ['#e2574c', '#f2a541', '#4c9be2', '#57b26a', '#9b6dd6', '#e26a9b'];
const WHEEL_COLOR = '#2e3440';

export function makePart(kind, points, links, circles, extra = {}) {
  const part = {
    id: nextPartId,
    kind,
    points,
    links,
    circles,
    playerMade: extra.playerMade ?? true,
    label: extra.label ?? kind,
    color: extra.color ?? null,
    material: extra.material ?? 'wood',
    createdAt: extra.createdAt ?? 0,
  };
  nextPartId += 1;
  return part;
}

/** The nearest live point within `radius` of (x, y), or null. Used to weld. */
export function nearestPoint(physics, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const p of physics.points) {
    if (p.dead || p.pinned) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function linkFor(physics, a, b, kind, material) {
  const mat = MATERIALS[material] ?? MATERIALS.wood;
  return physics.addLink(a, b, {
    kind,
    material,
    stiffness: mat.stiffness,
    breakStrain: mat.breakStrain,
  });
}

export function addBeam(physics, x1, y1, x2, y2, options = {}) {
  const material = options.material ?? 'wood';
  const mat = MATERIALS[material];
  const a = options.a ?? physics.addPoint(x1, y1, { radius: 5, mass: mat.density });
  const b = options.b ?? physics.addPoint(x2, y2, { radius: 5, mass: mat.density });
  const link = linkFor(physics, a, b, 'beam', material);
  link.width = options.width ?? 10;
  return makePart('beam', [a, b], [link], [], { material, playerMade: options.playerMade });
}

export function addBox(physics, cx, cy, size, options = {}) {
  const half = size / 2;
  const material = options.material ?? 'wood';
  const mat = MATERIALS[material];
  const corners = [
    physics.addPoint(cx - half, cy - half, { radius: 5, mass: mat.density }),
    physics.addPoint(cx + half, cy - half, { radius: 5, mass: mat.density }),
    physics.addPoint(cx + half, cy + half, { radius: 5, mass: mat.density }),
    physics.addPoint(cx - half, cy + half, { radius: 5, mass: mat.density }),
  ];
  const links = [];
  const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  for (const [i, j] of pairs) {
    const link = linkFor(physics, corners[i], corners[j], 'beam', material);
    link.width = 8;
    links.push(link);
  }
  return makePart('box', corners, links, [], { material, playerMade: options.playerMade });
}

export function addBall(physics, x, y, radius, options = {}) {
  const color = options.color ?? BALL_COLORS[(nextPartId * 2 + 1) % BALL_COLORS.length];
  const point = physics.addPoint(x, y, { radius, mass: radius / 14 });
  const circle = physics.addCircle(point, radius, { kind: 'ball', color });
  return makePart('ball', [point], [], [circle], { color, playerMade: options.playerMade });
}

export function addWheel(physics, x, y, radius, options = {}) {
  const point = physics.addPoint(x, y, { radius, mass: radius / 9 });
  const circle = physics.addCircle(point, radius, { kind: 'wheel', color: WHEEL_COLOR });
  return makePart('wheel', [point], [], [circle], { playerMade: options.playerMade });
}

export function addRope(physics, x1, y1, x2, y2, options = {}) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const count = Math.max(2, Math.round(dist / 18));
  const points = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const sag = Math.sin(t * Math.PI) * 14; // a rope starts with a little drape
    points.push(physics.addPoint(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag, { radius: 3, mass: 0.4 }));
  }
  const links = [];
  for (let i = 0; i < count; i += 1) {
    links.push(linkFor(physics, points[i], points[i + 1], 'rope', 'rope'));
  }
  return makePart('rope', points, links, [], { material: 'rope', playerMade: options.playerMade });
}

export function addSpring(physics, x1, y1, x2, y2, options = {}) {
  const a = options.a ?? physics.addPoint(x1, y1, { radius: 5, mass: 0.7 });
  const b = options.b ?? physics.addPoint(x2, y2, { radius: 5, mass: 0.7 });
  const link = linkFor(physics, a, b, 'spring', 'spring');
  link.width = 6;
  return makePart('spring', [a, b], [link], [], { material: 'spring', playerMade: options.playerMade });
}

/** Remove a part from the engine: flag its points dead and let the sweep clear them. */
export function removePart(physics, part) {
  for (const p of part.points) p.dead = true;
  for (const l of part.links) l.dead = true;
  for (const c of part.circles) c.dead = true;
  physics.sweep();
}

/** Distance from (x, y) to the segment a-b. */
function distToSegment(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((x - a.x) * dx + (y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}

/** The part (if any) whose shape is nearest to (x, y) within `radius`:
 *  a joint, a beam's length, a crate's edge or a ball/wheel's rim. */
export function partAt(physics, parts, x, y, radius = 26) {
  let best = null;
  let bestD = radius;
  for (const part of parts) {
    for (const p of part.points) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = part;
      }
    }
    for (const l of part.links) {
      if (l.dead) continue;
      const d = distToSegment(x, y, l.a, l.b) - l.width / 2;
      if (d < bestD) {
        bestD = d;
        best = part;
      }
    }
    for (const c of part.circles) {
      if (c.dead) continue;
      const d = Math.hypot(c.point.x - x, c.point.y - y) - c.radius;
      if (d < bestD) {
        bestD = d;
        best = part;
      }
    }
  }
  return best;
}

/** Plain data for one part, enough to rebuild it exactly (undo / snapshots). */export function serializePart(part) {
  return {
    kind: part.kind,
    material: part.material,
    color: part.color,
    playerMade: part.playerMade,
    points: part.points.map((p) => ({ x: p.x, y: p.y, radius: p.radius })),
    circles: part.circles.map((c) => ({ radius: c.radius, kind: c.kind, color: c.color })),
    links: part.links.map((l) => ({
      a: part.points.indexOf(l.a),
      b: part.points.indexOf(l.b),
      kind: l.kind,
      rest: l.rest,
      width: l.width,
    })),
  };
}

export function rebuildPart(physics, data) {
  const points = data.points.map((p) => physics.addPoint(p.x, p.y, { radius: p.radius, mass: 1 }));
  const links = data.links.map((l) => {
    const link = physics.addLink(points[l.a], points[l.b], {
      kind: l.kind,
      material: data.material,
      stiffness: (MATERIALS[data.material] ?? MATERIALS.wood).stiffness,
      breakStrain: (MATERIALS[data.material] ?? MATERIALS.wood).breakStrain,
      rest: l.rest,
    });
    link.width = l.width;
    return link;
  });
  const circles = data.circles.map((c, i) => physics.addCircle(points[i] ?? points[0], c.radius, { kind: c.kind, color: c.color }));
  return makePart(data.kind, points, links, circles, {
    material: data.material,
    color: data.color,
    playerMade: data.playerMade,
  });
}

export function countParts(parts) {
  return parts.length;
}

export function canAddMore(parts) {
  return parts.length < MAX_PARTS;
}

/**
 * A builder for scenes the game stages itself (the demo yard, the
 * screenshot scenes): it remembers every joint by its coordinates, so two
 * beams that meet at the same spot share one point and become one connected
 * structure instead of loose beams that merely overlap. The live game does
 * the same job through the input layer's weld (nearestPoint); scenes build
 * through this class so they obey the same physics as a player's build.
 */
export class Builder {
  constructor(physics) {
    this.physics = physics;
    this.joints = new Map(); // "x,y" -> Point
  }

  /** The one shared point at (x, y); created once, reused ever after. */
  joint(x, y, radius = 5, mass = 1) {
    const key = `${Math.round(x)},${Math.round(y)}`;
    let point = this.joints.get(key);
    if (!point) {
      point = this.physics.addPoint(x, y, { radius, mass });
      this.joints.set(key, point);
    }
    return point;
  }

  /** A beam between two shared joints. */
  beam(x1, y1, x2, y2, options = {}) {
    return addBeam(this.physics, x1, y1, x2, y2, {
      ...options,
      a: this.joint(x1, y1),
      b: this.joint(x2, y2),
    });
  }
}
