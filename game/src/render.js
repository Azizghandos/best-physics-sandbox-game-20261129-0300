// Rendering: everything the player sees, drawn on one canvas. The scene is
// a bright yard — sky, drifting clouds, hills, grassy ground with the pit
// in the middle and the slope up to the flag — and the parts on top of it,
// each material drawn so its weight reads: wood grain on beams, planks on
// crates, spokes on wheels. Links under strain flush from their material
// colour toward red, so a build about to snap warns you before it does.
// Particles (sawdust, dust puffs) are cosmetic and live here, not in the
// physics, so they can never change a simulation.

import {
  FLAG_X,
  FLAG_Y,
  GROUND_SEGMENTS,
  MATERIALS,
  PIT,
  TOWER_LINE_Y,
  TOWER_ZONE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { makeRng, range } from './random.js';

const CLOUDS = (() => {
  const rng = makeRng(777);
  return Array.from({ length: 7 }, (_, i) => ({
    x: range(rng, 0, WORLD_WIDTH),
    y: range(rng, 40, 190),
    scale: range(rng, 0.7, 1.5),
    speed: range(rng, 4, 10),
    seed: i,
  }));
})();

const HILLS = [
  { x: 120, y: 720, rx: 320, ry: 130, color: '#a8d08a' },
  { x: 700, y: 720, rx: 420, ry: 170, color: '#93c47d' },
  { x: 1180, y: 720, rx: 340, ry: 120, color: '#a8d08a' },
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
  }

  /** Turn physics events into visible feedback: sawdust on a snap, a dust puff on a hard landing. */
  feedEvents(events) {
    for (const event of events) {
      if (event.type === 'break') {
        this.burst(event.x, event.y, '#c98f4a', Math.round(6 + event.mag * 14), 150);
        this.burst(event.x, event.y, '#7d5424', Math.round(4 + event.mag * 8), 90);
      } else if (event.type === 'impact' && event.mag > 0.45) {
        this.burst(event.x, event.y + 4, '#d8cbb2', Math.round(3 + event.mag * 6), 60);
      }
    }
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 40,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.5,
        size: 1.5 + Math.random() * 2.5,
        color,
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life += dt;
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
  }

  draw(world, input, time) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    const ox = (width - WORLD_WIDTH * scale) / 2;
    const oy = (height - WORLD_HEIGHT * scale) / 2;
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    this.drawSky(ctx, time);
    this.drawGoals(ctx, world);
    this.drawGround(ctx);
    this.drawParts(ctx, world);
    this.drawParticles(ctx);
    if (input?.drag) this.drawGhost(ctx, input.drag);
    if (input?.grabPoint) this.drawGrab(ctx, input);
    ctx.restore();
    return { scale, ox, oy };
  }

  drawSky(ctx, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    sky.addColorStop(0, '#7ec3ee');
    sky.addColorStop(0.55, '#a8d8f5');
    sky.addColorStop(1, '#e8f4d8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    // Sun.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(1120, 84, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
    ctx.beginPath();
    ctx.arc(1120, 84, 62, 0, Math.PI * 2);
    ctx.fill();
    // Clouds drift slowly.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (const cloud of CLOUDS) {
      const x = ((cloud.x + time * cloud.speed) % (WORLD_WIDTH + 240)) - 120;
      this.cloud(ctx, x, cloud.y, cloud.scale);
    }
    // Hills behind the ground.
    for (const hill of HILLS) {
      ctx.fillStyle = hill.color;
      ctx.beginPath();
      ctx.ellipse(hill.x, hill.y, hill.rx, hill.ry, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
  }

  cloud(ctx, x, y, s) {
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, Math.PI * 2);
    ctx.arc(x + 48 * s, y, 20 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y + 8 * s, 18 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGoals(ctx, world) {
    // The golden tower line, left side.
    const tower = world.challenges.tower;
    ctx.save();
    ctx.strokeStyle = tower.done ? '#3f9e4d' : '#f2b705';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(TOWER_ZONE.x0, TOWER_LINE_Y);
    ctx.lineTo(TOWER_ZONE.x1, TOWER_LINE_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = tower.done ? '#3f9e4d' : '#8a6d00';
    ctx.font = 'bold 17px Rubik, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tower.done ? '★ TOWER DONE' : 'TOWER LINE — build above this', TOWER_ZONE.x0 + 6, TOWER_LINE_Y - 10);
    ctx.restore();
    // The chequered flag on the plateau.
    ctx.save();
    ctx.strokeStyle = '#5b4636';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(FLAG_X, FLAG_Y);
    ctx.lineTo(FLAG_X, FLAG_Y - 64);
    ctx.stroke();
    const wave = Math.sin(world.time * 6) * 3;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#222' : '#fff';
        ctx.fillRect(FLAG_X + col * 11, FLAG_Y - 64 + row * 11 + (col === 3 ? wave : 0), 11, 11);
      }
    }
    ctx.fillStyle = '#5b4636';
    ctx.font = 'bold 15px Rubik, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', FLAG_X + 22, FLAG_Y + 22);
    ctx.restore();
    // A sign over the pit.
    ctx.save();
    ctx.fillStyle = '#5b4636';
    ctx.font = 'bold 16px Rubik, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRIDGE THE PIT', (PIT.x0 + PIT.x1) / 2, 676);
    ctx.restore();
  }

  drawGround(ctx) {
    // Dirt body.
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath();
    ctx.moveTo(0, 720);
    ctx.lineTo(760, 720);
    ctx.lineTo(760, 800);
    ctx.lineTo(920, 800);
    ctx.lineTo(920, 720);
    ctx.lineTo(1060, 720);
    ctx.lineTo(1230, 612);
    ctx.lineTo(1280, 612);
    ctx.lineTo(1280, 800);
    ctx.lineTo(0, 800);
    ctx.closePath();
    ctx.fill();
    // Dirt speckles.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 137.5) % WORLD_WIDTH;
      const y = 728 + ((i * 89) % 66);
      ctx.fillRect(x, y, 4, 3);
    }
    // The pit: a dark dug hole, so it reads as a hole and not a pale gap.
    ctx.fillStyle = '#6b4f30';
    ctx.fillRect(PIT.x0, 720, PIT.x1 - PIT.x0, 80);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(PIT.x0, 720, 7, 80);
    ctx.fillRect(PIT.x1 - 7, 720, 7, 80);
    ctx.fillRect(PIT.x0, 793, PIT.x1 - PIT.x0, 7);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
    for (let i = 0; i < 12; i += 1) {
      ctx.fillRect(PIT.x0 + 12 + ((i * 53) % 130), 732 + ((i * 37) % 52), 4, 3);
    }
    // Grass tops, following the same segments.
    ctx.fillStyle = '#58a34a';
    for (const seg of GROUND_SEGMENTS) {
      if (seg.y1 !== seg.y2) continue; // only the flat tops get grass
      if (seg.y1 >= 800) continue; // not the pit floor
      ctx.fillRect(Math.min(seg.x1, seg.x2), seg.y1 - 8, Math.abs(seg.x2 - seg.x1), 10);
    }
    // Grass on the slope.
    ctx.strokeStyle = '#58a34a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(1060, 716);
    ctx.lineTo(1230, 608);
    ctx.stroke();
  }

  /** A material colour flushed toward red as its link strains. */
  stressColor(material, strain) {
    const base = MATERIALS[material]?.fill ?? '#b07a3e';
    if (strain < 0.25) return base;
    const t = Math.min(1, (strain - 0.25) / 0.75);
    const r = parseInt(base.slice(1, 3), 16);
    const g = parseInt(base.slice(3, 5), 16);
    const b = parseInt(base.slice(5, 7), 16);
    const mix = (c, target) => Math.round(c + (target - c) * t);
    return `rgb(${mix(r, 226)}, ${mix(g, 60)}, ${mix(b, 48)})`;
  }

  drawParts(ctx, world) {
    for (const part of world.parts) {
      if (part.kind === 'box') this.drawBox(ctx, part);
    }
    for (const part of world.parts) {
      if (part.kind === 'beam' || part.kind === 'rope' || part.kind === 'spring') this.drawLinkPart(ctx, part);
    }
    for (const part of world.parts) {
      for (const circle of part.circles) {
        if (circle.kind === 'ball') this.drawBall(ctx, circle);
        else this.drawWheel(ctx, circle);
      }
    }
  }

  drawBox(ctx, part) {
    const [a, b, c, d] = part.points;
    if (!a || !b || !c || !d) return;
    const mat = MATERIALS[part.material] ?? MATERIALS.wood;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fillStyle = mat.fill;
    ctx.fill();
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Cross planks.
    ctx.strokeStyle = mat.grain;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(c.x, c.y);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    ctx.restore();
  }

  drawLinkPart(ctx, part) {
    for (const link of part.links) {
      if (link.dead) continue;
      const { a, b } = link;
      if (link.kind === 'rope') {
        ctx.save();
        ctx.strokeStyle = MATERIALS.rope.fill;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      } else if (link.kind === 'spring') {
        this.drawSpring(ctx, a, b, link);
      } else {
        this.drawBeam(ctx, a, b, link);
      }
    }
    // Joint rivets.
    ctx.fillStyle = '#5b4636';
    for (const p of part.points) {
      if (part.kind === 'rope') continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBeam(ctx, a, b, link) {
    const color = this.stressColor(link.material, link.strain);
    const mat = MATERIALS[link.material] ?? MATERIALS.wood;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    const w = link.width;
    ctx.beginPath();
    ctx.roundRect(-2, -w / 2, len + 4, w, w / 2);
    ctx.fill();
    ctx.stroke();
    // Grain line down the middle.
    ctx.strokeStyle = mat.grain;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len - 4, 0);
    ctx.stroke();
    ctx.restore();
  }

  drawSpring(ctx, a, b, link) {
    const coils = 7;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.save();
    ctx.strokeStyle = this.stressColor('spring', link.strain);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i += 1) {
      const t = i / coils;
      const side = i % 2 === 0 ? 1 : -1;
      ctx.lineTo(a.x + dx * t + nx * side * 8, a.y + dy * t + ny * side * 8);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  drawBall(ctx, circle) {
    const p = circle.point;
    ctx.save();
    ctx.fillStyle = circle.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, circle.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(p.x - circle.radius * 0.35, p.y - circle.radius * 0.35, circle.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawWheel(ctx, circle) {
    const p = circle.point;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = '#2e3440';
    ctx.beginPath();
    ctx.arc(0, 0, circle.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#171b22';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes turn with the roll.
    ctx.rotate(circle.spin);
    ctx.strokeStyle = '#c8ccd4';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const angle = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * 5, Math.sin(angle) * 5);
      ctx.lineTo(Math.cos(angle) * (circle.radius - 4), Math.sin(angle) * (circle.radius - 4));
      ctx.stroke();
    }
    ctx.fillStyle = '#e8b23a';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  drawGhost(ctx, drag) {
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    if (drag.kind === 'box') {
      const size = Math.max(22, Math.min(120, Math.max(Math.abs(drag.x2 - drag.x1), Math.abs(drag.y2 - drag.y1)) * 2));
      ctx.strokeStyle = '#fff';
      ctx.strokeRect((drag.x1 + drag.x2) / 2 - size / 2, (drag.y1 + drag.y2) / 2 - size / 2, size, size);
    } else {
      ctx.strokeStyle = drag.kind === 'rope' ? '#d8c08a' : drag.kind === 'spring' ? '#e2574c' : '#fff';
      ctx.beginPath();
      ctx.moveTo(drag.x1, drag.y1);
      ctx.lineTo(drag.x2, drag.y2);
      ctx.stroke();
      const len = Math.round(Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1));
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px Rubik, system-ui, sans-serif';
      ctx.fillText(`${len}px`, (drag.x1 + drag.x2) / 2 + 10, (drag.y1 + drag.y2) / 2 - 8);
    }
    ctx.restore();
  }

  drawGrab(ctx, input) {
    const p = input.grabPoint;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(input.mouse.x, input.mouse.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
  }
}
