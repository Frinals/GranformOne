/* ============================================================
   physics.js — VICE GRID
   Delta-time driven physics: vehicle model with forward/lateral
   velocity split (drift + skid marks), circle characters,
   circle-vs-rect / rect-vs-rect car collisions with impulses,
   particles (smoke, fire, sparks, blood), screen shake and the
   line-of-sight raycast helper.
============================================================ */
"use strict";

const Physics = {
  shake: 0,           // screen shake magnitude (px)
  shakeX: 0, shakeY: 0,

  /** clamp + advance screen shake; returns offsets for the camera */
  updateShake(dt) {
    if (this.shake > 0.1) {
      this.shake = Math.max(0, this.shake - dt * 14);
      this.shakeX = (Math.random() * 2 - 1) * this.shake;
      this.shakeY = (Math.random() * 2 - 1) * this.shake;
    } else { this.shakeX = this.shakeY = 0; this.shake = 0; }
  },
  addShake(v) { this.shake = Math.min(18, Math.max(this.shake, v)); },

  /* ============================================================
     VEHICLE STEP
     state fields (mutated in place):
       x,y,ang, vx,vy (world velocity), steer, spec (car spec),
       onGround info etc.
     Controls: throttle (-1..1), brake (0..1), steerInput (-1..1)
  ============================================================ */
  vehicleStep(car, dt, throttle, brake, steerInput, driftingRef) {
    const spec = car.spec;

    // -- heading vector --
    const cos = Math.cos(car.ang), sin = Math.sin(car.ang);

    // split world velocity into forward/lateral components
    let vF = car.vx * cos + car.vy * sin;
    let vL = -car.vx * sin + car.vy * cos;

    // -- engine & brakes (longitudinal) --
    vF += throttle * spec.accel * dt;
    // rolling drag + quadratic air drag
    vF -= vF * spec.drag * dt;
    vF -= Math.sign(vF) * vF * vF * 0.00022 * dt * 60;
    // hand brake / brake pedal
    if (brake > 0) {
      const decel = spec.brakeForce * brake * dt;
      if (Math.abs(vF) <= decel) vF = 0; else vF -= Math.sign(vF) * decel;
    }
    // clamp to top speed
    vF = clamp(vF, -spec.maxSpeed * 0.4, spec.maxSpeed);

    // -- lateral grip: cap lateral velocity (this creates drift) --
    const grip = brake > 0.9 ? spec.grip * 0.35 : spec.grip;   // handbrake slides
    const maxLat = grip;
    if (Math.abs(vL) > maxLat) {
      // bleeding off lateral speed gradually -> visible drift arc
      vL -= Math.sign(vL) * Math.min(Math.abs(vL) - maxLat, spec.latFriction * dt);
      car.drifting = true;
      if (driftingRef) driftingRef.skid = Math.min(1, Math.abs(vL) / 140);
    } else {
      car.drifting = false;
      if (driftingRef) driftingRef.skid = 0;
    }

    // -- steering: rotate heading, rate scales with speed & steer input --
    const speed01 = Math.min(1, Math.abs(vF) / spec.maxSpeed);
    const steerAuthority = Math.min(1, Math.abs(vF) / 60);      // no turning while parked
    const steerRate = spec.steerRate * steerAuthority * (car.drifting ? 1.35 : 1);
    // trucks turn the "wrong" feel: wide radius via lower steerRate in spec
    car.ang += steerInput * steerRate * dt * Math.sign(vF || 1);

    // -- recompose world velocity --
    const cos2 = Math.cos(car.ang), sin2 = Math.sin(car.ang);
    car.vx = vF * cos2 - vL * sin2;
    car.vy = vF * sin2 + vL * cos2;

    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed01 = speed01;

    return { vF, vL };
  },

  /* ============================================================
     TILE COLLISION for a circle (peds, player on foot)
     Push the circle out of solid tiles.
  ============================================================ */
  circleVsTiles(e, r) {
    const minTx = Math.floor((e.x - r) / TILE), maxTx = Math.floor((e.x + r) / TILE);
    const minTy = Math.floor((e.y - r) / TILE), maxTy = Math.floor((e.y + r) / TILE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!CityMap.solidTile(tx, ty)) continue;
        // closest point on tile rect
        const rx = tx * TILE, ry = ty * TILE;
        const cx = clamp(e.x, rx, rx + TILE);
        const cy = clamp(e.y, ry, ry + TILE);
        let dx = e.x - cx, dy = e.y - cy;
        let d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          if (d2 === 0) {
            // center inside tile: push toward nearest edge
            const left = e.x - rx, right = rx + TILE - e.x;
            const top = e.y - ry, bot = ry + TILE - e.y;
            const m = Math.min(left, right, top, bot);
            if (m === left) e.x = rx - r; else if (m === right) e.x = rx + TILE + r;
            else if (m === top) e.y = ry - r; else e.y = ry + TILE + r;
          } else {
            const d = Math.sqrt(d2);
            e.x += (dx / d) * (r - d);
            e.y += (dy / d) * (r - d);
          }
          return true; // touched
        }
      }
    }
    return false;
  },

  /* car body as OBB vs solid tiles: sample a few probe points */
  carVsTiles(car) {
    const halfL = car.spec.len / 2, halfW = car.spec.wid / 2;
    const cos = Math.cos(car.ang), sin = Math.sin(car.ang);
    const probes = [
      [ halfL, 0], [-halfL, 0], [0,  halfW], [0, -halfW],
      [ halfL * 0.7,  halfW * 0.7], [ halfL * 0.7, -halfW * 0.7],
      [-halfL * 0.7,  halfW * 0.7], [-halfL * 0.7, -halfW * 0.7]
    ];
    let hit = false;
    for (const [lx, ly] of probes) {
      const px = car.x + lx * cos - ly * sin;
      const py = car.y + lx * sin + ly * cos;
      if (CityMap.solidAtPx(px, py)) { hit = true; break; }
    }
    if (hit) {
      // push back opposite to velocity, dampen it (slide along walls a bit)
      const push = 2.2;
      car.x -= car.vx * push * 0.016 * 60 * 0.016; // gentle nudge
      car.x -= (car.vx / Math.max(30, Math.hypot(car.vx, car.vy))) * 2.4;
      car.y -= (car.vy / Math.max(30, Math.hypot(car.vx, car.vy))) * 2.4;
      // kill some velocity
      car.vx *= 0.86; car.vy *= 0.86;
      const impact = Math.hypot(car.vx, car.vy);
      if (impact > 120) {
        car.damageCar(impact * 0.05);
        Particles.sparks(car.x, car.y, 4);
        AudioMan.crash(impact / 500);
        Physics.addShake(impact / 70);
      }
    }
    return hit;
  },

  /* OBB car vs OBB car -> impulse resolution + damage */
  carVsCar(a, b) {
    // cheap circle pre-check
    const ddx = b.x - a.x, ddy = b.y - a.y;
    const rad = (a.spec.len + b.spec.len) / 2;
    if (ddx * ddx + ddy * ddy > rad * rad) return false;

    const sat = obbOverlap(a, b);
    if (!sat) return false;

    // separate along MTV
    a.x -= sat.nx * sat.depth / 2; a.y -= sat.ny * sat.depth / 2;
    b.x += sat.nx * sat.depth / 2; b.y += sat.ny * sat.depth / 2;

    // relative velocity along normal
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    const relN = rvx * sat.nx + rvy * sat.ny;
    if (relN < 0) {
      // impulse with mass
      const ma = a.spec.mass, mb = b.spec.mass;
      const j = (-(1 + 0.35) * relN) / (1 / ma + 1 / mb);
      a.vx -= (j * sat.nx) / ma; a.vy -= (j * sat.ny) / ma;
      b.vx += (j * sat.nx) / mb; b.vy += (j * sat.ny) / mb;

      const impact = Math.abs(relN);
      if (impact > 90) {
        a.damageCar(impact * 0.06); b.damageCar(impact * 0.06);
        Particles.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, 6);
        AudioMan.crash(impact / 400);
        Physics.addShake(impact / 55);
        return { impact };
      }
    }
    return { impact: Math.abs(relN) };
  },

  /* moving car vs circle character (ped/player) -> knockdown/ragdoll */
  carVsPed(car, ped) {
    const ddx = ped.x - car.x, ddy = ped.y - car.y;
    const rr = (car.spec.len / 2 + 8);
    if (ddx * ddx + ddy * ddy > rr * rr) return false;

    // precise: ped circle vs car OBB
    const hit = circleVsOBB(ped.x, ped.y, 8, car);
    if (!hit) return false;

    const speed = Math.hypot(car.vx, car.vy);
    // push ped out along shortest axis + fling with car velocity
    ped.x += car.vx * 0.02 + (ddx > 0 ? 6 : -6);
    ped.y += car.vy * 0.02 + (ddy > 0 ? 6 : -6);
    ped.vx = car.vx * 0.9; ped.vy = car.vy * 0.9;

    if (speed > 60) {
      const dmg = speed * 0.35;
      ped.hurt(dmg, car.vx, car.vy);
      Particles.blood(ped.x, ped.y, 6);
      if (speed > 130) AudioMan.crash(0.5);
    }
    return true;
  }
};

/* ============================================================
   Small geometry helpers
============================================================ */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function angLerp(a, b, t) {
  let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
}
function dist2(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; }

/** OBB (car) overlap via Separating Axis Theorem; returns MTV or null */
function obbOverlap(a, b) {
  const axes = [];
  for (const o of [a, b]) {
    axes.push([Math.cos(o.ang), Math.sin(o.ang)]);
    axes.push([-Math.sin(o.ang), Math.cos(o.ang)]);
  }
  const corners = (o) => {
    const hl = o.spec.len / 2, hw = o.spec.wid / 2;
    const c = Math.cos(o.ang), s = Math.sin(o.ang);
    return [
      [o.x + hl * c - hw * s, o.y + hl * s + hw * c],
      [o.x + hl * c + hw * s, o.y + hl * s - hw * c],
      [o.x - hl * c - hw * s, o.y - hl * s - hw * c],
      [o.x - hl * c + hw * s, o.y - hl * s + hw * c]
    ];
  };
  const ca = corners(a), cb = corners(b);
  let minDepth = Infinity, nx = 0, ny = 0;
  for (const [ax, ay] of axes) {
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
    for (const [px, py] of ca) { const p = px * ax + py * ay; aMin = Math.min(aMin, p); aMax = Math.max(aMax, p); }
    for (const [px, py] of cb) { const p = px * ax + py * ay; bMin = Math.min(bMin, p); bMax = Math.max(bMax, p); }
    const overlap = Math.min(aMax, bMax) - Math.max(aMin, bMin);
    if (overlap <= 0) return null;
    if (overlap < minDepth) {
      minDepth = overlap;
      nx = ax; ny = ay;
      // orient normal from a -> b
      const cx = (b.x - a.x), cy = (b.y - a.y);
      if (cx * nx + cy * ny < 0) { nx = -nx; ny = -ny; }
    }
  }
  return { nx, ny, depth: minDepth };
}

/** circle vs OBB test */
function circleVsOBB(cx, cy, r, o) {
  const cos = Math.cos(-o.ang), sin = Math.sin(-o.ang);
  const dx = cx - o.x, dy = cy - o.y;
  const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
  const hl = o.spec.len / 2 + r, hw = o.spec.wid / 2 + r;
  return Math.abs(lx) < hl && Math.abs(ly) < hw;
}

/* ============================================================
   Particles: smoke, fire, sparks, blood, explosion, money pops
   Single pooled array; each particle: {x,y,vx,vy,life,maxLife,
   kind,size,color}
============================================================ */
const Particles = {
  list: [],
  MAX: 500,

  spawn(x, y, vx, vy, life, kind, size, color) {
    if (this.list.length >= this.MAX) this.list.shift();
    this.list.push({ x, y, vx, vy, life, maxLife: life, kind, size, color });
  },

  sparks(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 160;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + Math.random() * 0.2,
        "spark", 2, Math.random() < 0.5 ? "#ffd070" : "#ff9a3c");
    }
  },
  smoke(x, y, big) {
    this.spawn(x + (Math.random() - 0.5) * 10, y + (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 20, -30 - Math.random() * 30, big ? 1.6 : 1.0,
      "smoke", big ? 16 : 9, null);
  },
  fire(x, y) {
    this.spawn(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 30, -50 - Math.random() * 40, 0.5, "fire", 10, null);
  },
  blood(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 90;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.4, "blood", 2.5, "#a01818");
    }
  },
  explosion(x, y) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 300;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.5,
        "fire", 14 + Math.random() * 18, null);
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 120;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 1.8 + Math.random(), "smoke", 24, null);
    }
    for (let i = 0; i < 10; i++) this.sparks(x, y, 3);
  },
  cash(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 60;
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s - 60, 0.8, "cash", 4, "#7fe08a");
    }
  },

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) { this.list.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === "smoke") { p.vy -= 20 * dt; p.size += 14 * dt; }
      else if (p.kind === "fire") { p.vy -= 60 * dt; p.size *= 1 - dt * 0.8; }
      else { p.vx *= 1 - dt * 3; p.vy *= 1 - dt * 3; }
    }
  },

  draw(ctx) {
    for (const p of this.list) {
      const t = p.life / p.maxLife;
      if (p.kind === "smoke") {
        ctx.fillStyle = `rgba(70,70,75,${0.35 * t})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      } else if (p.kind === "fire") {
        ctx.fillStyle = `rgba(${255},${120 + Math.floor(100 * t)},40,${0.8 * t})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, p.size * t), 0, 7); ctx.fill();
      } else if (p.kind === "spark") {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = t;
        ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
        ctx.globalAlpha = 1;
      } else if (p.kind === "blood") {
        ctx.fillStyle = `rgba(160,24,24,${t})`;
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      } else if (p.kind === "cash") {
        ctx.fillStyle = `rgba(127,224,138,${t})`;
        ctx.fillRect(p.x - 2, p.y - 4, 4, 8);
      }
    }
  }
};

/* ============================================================
   Skid marks: short-lived dark segments on the road
============================================================ */
const Skids = {
  list: [], MAX: 300,
  add(x, y, ang) {
    if (this.list.length >= this.MAX) this.list.shift();
    this.list.push({ x, y, ang, life: 6 });
  },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      this.list[i].life -= dt;
      if (this.list[i].life <= 0) this.list.splice(i, 1);
    }
  },
  draw(ctx) {
    ctx.fillStyle = "rgba(25,25,28,0.5)";
    for (const s of this.list) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.ang);
      ctx.globalAlpha = Math.min(1, s.life / 3) * 0.6;
      ctx.fillRect(-4, -1.6, 8, 3.2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
};
