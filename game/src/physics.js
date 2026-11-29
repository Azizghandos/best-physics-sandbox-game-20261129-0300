// The physics core: a small verlet point-mass engine written for this game.
// Every solid thing is a set of points joined by distance links (a beam is
// two points and one link, a crate is four points and six links, a rope is a
// chain of points). Balls and wheels are single points with a radius. Each
// step integrates the points, relaxes the links a few times, then pushes
// everything out of the static ground segments and out of each other.
// Links snap when they are stretched past their material's limit, which is
// what makes towers collapse instead of just wobbling forever.

import { AIR_DRAG, GROUND_SEGMENTS, STEP, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';

let nextPointId = 1;
let nextLinkId = 1;
let nextCircleId = 1;

/** One simulated mass: current position, previous position, radius for collision. */
export class Point {
  constructor(x, y, options = {}) {
    this.id = nextPointId;
    nextPointId += 1;
    this.x = x;
    this.y = y;
    this.px = x - (options.vx ?? 0) * STEP;
    this.py = y - (options.vy ?? 0) * STEP;
    this.radius = options.radius ?? 4;
    this.invMass = options.pinned ? 0 : 1 / (options.mass ?? 1);
    this.pinned = Boolean(options.pinned);
    this.dead = false;
  }
}

/** A distance link between two points. `kind` decides how it is drawn and
 *  whether it can push (beam/spring) or only pull (rope). */
export class Link {
  constructor(a, b, options = {}) {
    this.id = nextLinkId;
    nextLinkId += 1;
    this.a = a;
    this.b = b;
    this.rest = options.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    this.kind = options.kind ?? 'beam';
    this.material = options.material ?? 'wood';
    this.stiffness = options.stiffness ?? 1;
    this.breakStrain = options.breakStrain ?? Infinity;
    this.width = options.width ?? 10;
    this.dead = false;
    this.strain = 0; // updated every step: 0 is slack, 1 is at breaking point
  }
}

/** A rolling body: a point with a visible radius and a spin angle that
 *  follows how far it has rolled. */
export class Circle {
  constructor(point, radius, options = {}) {
    this.id = nextCircleId;
    nextCircleId += 1;
    this.point = point;
    this.radius = radius;
    this.kind = options.kind ?? 'ball'; // 'ball' | 'wheel'
    this.color = options.color ?? '#e2574c';
    this.spin = 0;
    this.dead = false;
  }
}

export class Physics {
  constructor() {
    this.points = [];
    this.links = [];
    this.circles = [];
    this.events = []; // { type: 'break' | 'impact', x, y, mag } for sound + particles
  }

  addPoint(x, y, options) {
    const point = new Point(x, y, options);
    this.points.push(point);
    return point;
  }

  addLink(a, b, options) {
    const link = new Link(a, b, options);
    this.links.push(link);
    return link;
  }

  addCircle(point, radius, options) {
    const circle = new Circle(point, radius, options);
    this.circles.push(circle);
    return circle;
  }

  /** Drop every point, link and circle flagged dead (an erased part, a snapped link). */
  sweep() {
    this.points = this.points.filter((p) => !p.dead);
    this.links = this.links.filter((l) => !l.dead && !l.a.dead && !l.b.dead);
    this.circles = this.circles.filter((c) => !c.dead && !c.point.dead);
  }

  clear() {
    this.points = [];
    this.links = [];
    this.circles = [];
    this.events = [];
  }

  /** One fixed step: gravity + wind, verlet integrate, relax links, collide. */
  step(gravity, wind) {
    this.events.length = 0;
    const dt2 = STEP * STEP;
    for (const p of this.points) {
      if (p.pinned || p.invMass === 0) continue;
      const vx = (p.x - p.px) * AIR_DRAG;
      const vy = (p.y - p.py) * AIR_DRAG;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + wind * dt2;
      p.y += vy + gravity * dt2;
    }
    // Relax the links many times so stiff structures hold their shape: a
    // long chain of triangles only stays rigid when the solver has enough
    // passes to spread each correction along the whole chain.
    for (let round = 0; round < 20; round += 1) {
      for (const link of this.links) this.solveLink(link, round === 19);
    }
    for (const p of this.points) this.collidePoint(p);
    this.collideCircles();
    this.collideBeams();
    for (const c of this.circles) this.spinCircle(c);
    this.sweep();
    return this.events;
  }

  solveLink(link, checkBreak) {
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;
    const strain = (dist - link.rest) / link.rest;
    link.strain = Math.abs(strain);
    // A rope goes slack instead of pushing its ends apart.
    if (link.kind === 'rope' && strain <= 0) return;
    // A link snaps only when it is really stretched: past its material's
    // strain limit AND by more than a few pixels, so a short joint (a wheel
    // mount, a crate corner) does not snap from a 2px jolt.
    if (checkBreak && link.breakStrain !== Infinity && link.strain > link.breakStrain && Math.abs(dist - link.rest) > 4) {
      link.dead = true;
      this.events.push({
        type: 'break',
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        mag: Math.min(1, link.strain * 2),
      });
      return;
    }
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) return;
    const diff = ((dist - link.rest) / dist) * link.stiffness;
    const aShare = (a.invMass / totalInv) * diff;
    const bShare = (b.invMass / totalInv) * diff;
    a.x += dx * aShare;
    a.y += dy * aShare;
    b.x -= dx * bShare;
    b.y -= dy * bShare;
  }

  /** Push a point out of the ground segments and the world walls. Small
   *  points (beam ends, crate corners) also grip the ground: a fifth of
   *  their sideways slide is scrubbed off on every contact step, so a
   *  bridge's feet stay planted instead of skating into the pit. Rolling
   *  bodies (balls, wheels) are wider than this and keep their roll. */
  collidePoint(p) {
    if (p.invMass === 0) return;
    for (const seg of GROUND_SEGMENTS) {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const len2 = dx * dx + dy * dy;
      let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = seg.x1 + dx * t;
      const cy = seg.y1 + dy * t;
      const ox = p.x - cx;
      const oy = p.y - cy;
      const d = Math.hypot(ox, oy);
      const min = p.radius;
      if (d < min) {
        // Push the point out along the segment's normal, on the side it
        // came from (its previous position). The ground is one-sided —
        // the solid is below it — so a point that entered from above goes
        // back up, never further down through the ground. The normal is
        // used, not the raw offset: a ball rolling along the ground has a
        // previous position behind it, and pushing it back along its path
        // would rewind its roll to a standstill.
        const segLen = Math.hypot(dx, dy) || 1;
        const tx = dx / segLen;
        const ty = dy / segLen;
        // Signed distance of the previous position from the segment's line.
        const sPrev = (p.px - seg.x1) * ty - (p.py - seg.y1) * tx;
        let nx;
        let ny;
        if (sPrev > 0.001) {
          nx = ty;
          ny = -tx;
        } else if (sPrev < -0.001) {
          nx = -ty;
          ny = tx;
        } else if (d > 0.001) {
          nx = ox / d;
          ny = oy / d;
        } else {
          nx = 0;
          ny = -1;
        }
        p.x = cx + nx * min;
        p.y = cy + ny * min;
        this.applyGroundFriction(p, dx, dy);
        this.noteImpact(p, min - d);
      }
    }
    if (p.x < p.radius) p.x = p.radius;
    if (p.x > WORLD_WIDTH - p.radius) p.x = WORLD_WIDTH - p.radius;
    if (p.y > WORLD_HEIGHT - p.radius) {
      p.y = WORLD_HEIGHT - p.radius;
      this.applyGroundFriction(p, 1, 0);
      this.noteImpact(p, 2);
    }
    if (p.y < p.radius) p.y = p.radius;
  }

  /** Scrub a fifth of a small point's slide along the ground each step it
   *  touches it, so built things grip instead of skating. */
  applyGroundFriction(p, segDx, segDy) {
    if (p.radius > 6) return;
    const len = Math.hypot(segDx, segDy) || 1;
    const tx = segDx / len;
    const ty = segDy / len;
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vt = vx * tx + vy * ty;
    p.px += tx * vt * 0.2;
    p.py += ty * vt * 0.2;
  }

  /** Circle-to-circle and circle-to-point shoves, plus the ground (handled by collidePoint on the circle's point). */
  collideCircles() {
    const all = this.circles;
    for (let i = 0; i < all.length; i += 1) {
      const a = all[i];
      const pa = a.point;
      for (let j = i + 1; j < all.length; j += 1) {
        const b = all[j];
        const pb = b.point;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const totalInv = pa.invMass + pb.invMass;
        if (totalInv === 0) continue;
        const aShare = (pa.invMass / totalInv) * push;
        const bShare = (pb.invMass / totalInv) * push;
        pa.x -= dx * aShare;
        pa.y -= dy * aShare;
        pb.x += dx * bShare;
        pb.y += dy * bShare;
        this.noteImpact(pa, min - d);
      }
      // A circle also shoves plain points (beam ends, crate corners) aside.
      for (const p of this.points) {
        if (p === pa || p.invMass === 0) continue;
        const dx = p.x - pa.x;
        const dy = p.y - pa.y;
        const min = a.radius + p.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        p.x += dx * push;
        p.y += dy * push;
      }
    }
  }

  /** Beams are solid: balls, wheels and loose points rest on a beam's whole
   *  length, not just on its joints — that is what lets a ball roll across
   *  a bridge, a wheel roll down a ramp, and a crate sit on a plank. The
   *  resting body takes most of the push; the beam's ends take the rest, so
   *  a loaded bridge still feels its load. A coarse grid keeps the
   *  point-times-beam search cheap. */
  collideBeams() {
    const cell = 64;
    const grid = new Map();
    for (const link of this.links) {
      if (link.kind !== 'beam' || link.dead) continue;
      const x0 = Math.floor((Math.min(link.a.x, link.b.x) - 30) / cell);
      const x1 = Math.floor((Math.max(link.a.x, link.b.x) + 30) / cell);
      const y0 = Math.floor((Math.min(link.a.y, link.b.y) - 30) / cell);
      const y1 = Math.floor((Math.max(link.a.y, link.b.y) + 30) / cell);
      for (let cx = x0; cx <= x1; cx += 1) {
        for (let cy = y0; cy <= y1; cy += 1) {
          const key = `${cx},${cy}`;
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(link);
        }
      }
    }
    if (grid.size === 0) return;
    // A fresh stamp for every lookup: links a previous lookup already
    // returned must still be visible to the next one.
    const near = (x, y, r, out) => {
      const stamp = (this.collideStamp = (this.collideStamp ?? 0) + 1);
      out.length = 0;
      const x0 = Math.floor((x - r) / cell);
      const x1 = Math.floor((x + r) / cell);
      const y0 = Math.floor((y - r) / cell);
      const y1 = Math.floor((y + r) / cell);
      for (let cx = x0; cx <= x1; cx += 1) {
        for (let cy = y0; cy <= y1; cy += 1) {
          const bucket = grid.get(`${cx},${cy}`);
          if (!bucket) continue;
          for (const link of bucket) {
            if (link.seen === stamp) continue;
            link.seen = stamp;
            out.push(link);
          }
        }
      }
      return out;
    };
    const candidates = [];
    for (const circle of this.circles) {
      const p = circle.point;
      if (p.invMass === 0) continue;
      for (const link of near(p.x, p.y, circle.radius + 20, candidates)) {
        if (link.a === p || link.b === p) continue;
        this.pushOutOfBeam(p, link, circle.radius + link.width / 2, 0.7);
      }
    }
    const circlePoints = new Set(this.circles.map((c) => c.point));
    for (const p of this.points) {
      if (p.invMass === 0 || circlePoints.has(p)) continue;
      for (const link of near(p.x, p.y, p.radius + 20, candidates)) {
        if (link.a === p || link.b === p) continue;
        this.pushOutOfBeam(p, link, p.radius + link.width / 2, 0.85);
      }
    }
  }

  /** Push point `p` out of beam `link`'s thick segment; the beam's ends
   *  take the rest of the shove, weighted by how heavy each end is. */
  pushOutOfBeam(p, link, minDist, pShare) {
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return;
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = a.x + dx * t;
    const cy = a.y + dy * t;
    let ox = p.x - cx;
    let oy = p.y - cy;
    const d = Math.hypot(ox, oy);
    if (d >= minDist) return;
    if (d < 0.0001) {
      // Dead on the beam: push straight up out of it.
      ox = 0;
      oy = -1;
    } else {
      ox /= d;
      oy /= d;
    }
    const overlap = minDist - d;
    const totalInv = a.invMass + b.invMass;
    const beamShare = totalInv === 0 ? 0 : 1 - pShare;
    p.x += ox * overlap * pShare;
    p.y += oy * overlap * pShare;
    if (beamShare > 0) {
      const aShare = (a.invMass / totalInv) * beamShare * overlap;
      const bShare = (b.invMass / totalInv) * beamShare * overlap;
      a.x -= ox * aShare;
      a.y -= oy * aShare;
      b.x -= ox * bShare;
      b.y -= oy * bShare;
    }
    this.noteImpact(p, overlap);
  }

  spinCircle(circle) {
    const p = circle.point;
    const vx = p.x - p.px;
    circle.spin += vx / circle.radius;
    // Rolling friction: a wheel on the ground slowly loses speed.
    if (this.onGround(p, circle.radius)) {
      p.px += vx * 0.004;
    }
  }

  onGround(p, radius) {
    for (const seg of GROUND_SEGMENTS) {
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const len2 = dx * dx + dy * dy;
      let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = seg.x1 + dx * t;
      const cy = seg.y1 + dy * t;
      if (Math.hypot(p.x - cx, p.y - cy) <= radius + 1.5) return true;
    }
    return false;
  }

  noteImpact(p, depth) {
    if (depth < 1.2) return;
    const speed = Math.hypot(p.x - p.px, p.y - p.py);
    if (speed < 2.5) return;
    // One impact event per point per step at most, and only the hard ones.
    if (this.events.some((e) => e.type === 'impact' && Math.hypot(e.x - p.x, e.y - p.y) < 24)) return;
    this.events.push({ type: 'impact', x: p.x, y: p.y, mag: Math.min(1, speed / 14) });
  }
}
