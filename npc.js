/* ============================================================
   npc.js — VICE GRID
   All NPC brains:
   - Pedestrian state machine (WALK / IDLE / FLEE / PANIC / DEAD)
     with crosswalk crossing, car dodging and crime witnessing.
   - Traffic AI: lane following, red lights, car-ahead distance,
     braking for the player, honking, drivers abandoning cars.
   - Police: wanted 1-5, patrol cars, foot officers, roadblocks,
     SWAT and helicopter spotlight; LOS-based wanted decay.
   - Population manager: keeps 40-60 peds / 15-25 cars alive
     around the player, recycling despawned ones.
============================================================ */
"use strict";

/* ============================================================
   Pedestrian
============================================================ */
class Ped extends Character {
  constructor(x, y) {
    super(x, y, {
      shirt: PED_COLORS[Math.floor(Math.random() * PED_COLORS.length)],
      pants: Math.random() < 0.5 ? "#2a2a33" : "#3a3a44",
      skin: PED_SKINS[Math.floor(Math.random() * PED_SKINS.length)]
    });
    this.state = "WALK";
    this.stateT = Math.random() * 4;
    this.fleeT = 0;
    this.wp = null;            // current waypoint target {x,y}
    this.callT = 0;            // "calling police" animation timer
    this.homeCell = null;
    this.pickWanderTarget();
  }

  pickWanderTarget() {
    // choose a nearby walkable (sidewalk / grass / plaza / dirt) tile
    for (let tries = 0; tries < 20; tries++) {
      const tx = Math.floor(this.x / TILE) + rndi(-6, 6);
      const ty = Math.floor(this.y / TILE) + rndi(-6, 6);
      if (!CityMap.inMap(tx, ty)) continue;
      const t = CityMap.type(tx, ty);
      if (t === T.SIDEWALK || t === T.GRASS || t === T.PLAZA || t === T.DIRT || t === T.BRIDGE) {
        this.wp = { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
        return;
      }
    }
    this.wp = null;
  }

  hearCrime(x, y) {
    if (this.dead) return;
    const d = Math.hypot(this.x - x, this.y - y);
    if (d > 340) return;
    if (this.state !== "PANIC") {
      this.state = "FLEE";
      this.fleeT = 8 + Math.random() * 7;
      this.fleeFrom = { x, y };
      // chance to panic-scream and alert others
      if (d < 160 && Math.random() < 0.4) this.panic(x, y);
    }
  }

  panic(x, y) {
    this.state = "PANIC";
    this.stateT = 1.5;
    Game.fx.addText(this.x, this.y - 14, "HELP!");
    // alert peds in radius
    for (const p of Game.world.peds) {
      if (p !== this && !p.dead && dist2(p.x, p.y, this.x, this.y) < 150 * 150) {
        if (p.state === "WALK" || p.state === "IDLE") p.hearCrime(x, y);
      }
    }
  }

  update(dt, world) {
    if (this.dead) { this.deadT += dt; this.integrate(dt); return; }
    this.stateT -= dt;

    if (this.flying) { this.integrate(dt); return; }

    switch (this.state) {
      case "WALK": {
        this.moveToward(dt, this.wp, 55);
        if (!this.wp || dist2(this.x, this.y, this.wp.x, this.wp.y) < 12 * 12) this.pickWanderTarget();
        if (this.stateT <= 0) { this.state = Math.random() < 0.3 ? "IDLE" : "WALK"; this.stateT = 2 + Math.random() * 4; }
        break;
      }
      case "IDLE": {
        this.vx *= 0.8; this.vy *= 0.8;
        this.ang += Math.sin(Game.time * 2 + this.x) * dt * 0.8; // look around
        if (this.stateT <= 0) { this.state = "WALK"; this.stateT = 3 + Math.random() * 5; this.pickWanderTarget(); }
        break;
      }
      case "FLEE": {
        this.fleeT -= dt;
        const f = this.fleeFrom;
        const d = Math.hypot(this.x - f.x, this.y - f.y) || 1;
        const tx = this.x + (this.x - f.x) / d * 60;
        const ty = this.y + (this.y - f.y) / d * 60;
        this.moveToward(dt, { x: tx, y: ty }, 120, true);
        if (this.fleeT <= 0) { this.state = "WALK"; this.pickWanderTarget(); }
        break;
      }
      case "PANIC": {
        // random scramble
        if (Math.random() < 0.08) { this.vx = (Math.random() - 0.5) * 200; this.vy = (Math.random() - 0.5) * 200; }
        this.ang = Math.atan2(this.vy, this.vx);
        this.walkT += dt * 2;
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.vx *= 1 - dt * 2; this.vy *= 1 - dt * 2;
        if (this.stateT <= 0) { this.state = "FLEE"; this.fleeT = 6; this.fleeFrom = { x: this.x - this.vx, y: this.y - this.vy }; }
        break;
      }
    }

    // dodge nearby fast cars slightly
    for (const c of world.cars) {
      if (c.dead || c.speed < 80) continue;
      if (dist2(this.x, this.y, c.x, c.y) < 70 * 70) {
        const dx = this.x - c.x, dy = this.y - c.y;
        const d = Math.hypot(dx, dy) || 1;
        this.x += dx / d * 40 * dt * 3;
        this.y += dy / d * 40 * dt * 3;
      }
    }

    // integrate + collide with world
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vx *= 1 - dt * (this.state === "WALK" ? 8 : 3);
    this.vy *= 1 - dt * (this.state === "WALK" ? 8 : 3);
    if (Physics.circleVsTiles(this, this.radius)) this.pickWanderTarget(); // bumped a wall: re-route
  }

  moveToward(dt, target, speed, noSlow) {
    if (!target) { this.vx *= 0.9; this.vy *= 0.9; return; }
    const dx = target.x - this.x, dy = target.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) return;
    this.vx = lerp(this.vx, dx / d * speed, dt * 6);
    this.vy = lerp(this.vy, dy / d * speed, dt * 6);
    this.ang = angLerp(this.ang, Math.atan2(dy, dx), dt * 8);
    this.walkT += dt * 1.2;
  }
}

const PED_COLORS = ["#c25a5a", "#5a7ac2", "#5ac27a", "#c2a85a", "#8a5ac2", "#c28a5a", "#5ab8c2", "#c25a8a"];
const PED_SKINS = ["#d8a878", "#b58a5f", "#8a5f3f", "#e8c0a0"];

/* ============================================================
   Traffic AI — attached to a Vehicle as `.ai`
============================================================ */
class TrafficAI {
  constructor(car) {
    this.car = car;
    this.dir = CityMap.laneDirAt(car.x, car.y) || { x: 1, y: 0 };
    this.honked = false;
    this.stuckT = 0;
    this.goneT = 0;
  }

  update(dt, world) {
    const car = this.car;
    if (car.dead || car.burning()) return;

    // desired lane direction at current position (keep last near intersections)
    const lane = CityMap.laneDirAt(car.x, car.y);
    if (lane) this.dir = lane;

    // target angle from lane direction
    const targetAng = Math.atan2(this.dir.y, this.dir.x);
    let steer = clamp(angDiff(targetAng, car.ang) * 2.2, -1, 1);

    let throttle = 0.85;
    let brake = 0;

    // ---- red light check at intersections ----
    if (CityMap.isIntersection(car.x, car.y)) {
      // approaching intersection: check the signal for my axis
      const sig = CityMap.signalState(Game.time);
      const goingNS = Math.abs(this.dir.y) > 0;
      const light = goingNS ? sig.ns : sig.ew;
      // stop line: near intersection edge
      const tx = Math.floor(car.x / TILE), ty = Math.floor(car.y / TILE);
      const inCross = CityMap.isCrosswalk(tx, ty);
      if (light !== "green" && inCross === false && this.nearIntersectionEdge()) {
        throttle = 0; brake = 1;
      }
    }

    // ---- keep distance from car ahead ----
    const ahead = this.carAhead(world);
    if (ahead) {
      const d = Math.hypot(ahead.x - car.x, ahead.y - car.y) - (car.spec.len + ahead.spec.len) / 2;
      if (d < 46) { throttle = 0; brake = 1; }
      else if (d < 80) throttle = 0.3;
      if (d < 46 && car.speed < 15) {
        this.stuckT += dt;
        if (!this.honked && this.stuckT > 1.2) { AudioMan.tone(340, 0.25, "square", 0.12); this.honked = true; }
      } else this.stuckT = Math.max(0, this.stuckT - dt);
    } else this.honked = false;

    // ---- brake for the player's car / player on foot ----
    const pl = world.player;
    if (!pl.dead) {
      const px = pl.inCar ? pl.inCar.x : pl.x;
      const py = pl.inCar ? pl.inCar.y : pl.y;
      const dx = px - car.x, dy = py - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 90) {
        const fwdDot = (dx * Math.cos(car.ang) + dy * Math.sin(car.ang)) / (dist || 1);
        if (fwdDot > 0.55) { throttle = Math.min(throttle, 0.1); if (dist < 55) { brake = 1; throttle = 0; } }
      }
      // avoid running over peds
      for (const p of world.peds) {
        if (p.dead) continue;
        const ddx = p.x - car.x, ddy = p.y - car.y;
        if (ddx * ddx + ddy * ddy < 64 * 64) { throttle = 0; brake = 1; break; }
      }
    }

    // ---- blocked too long: driver gives up and leaves ----
    if (car.speed < 8 && throttle > 0.2) this.goneT += dt; else this.goneT = 0;
    if (this.goneT > 9) {
      world.carjack(car);
      const d2 = CityMap.laneDirAt(car.x, car.y);
      car.vx = car.vy = 0;
      car.throttle = 0;
      return; // car becomes a parked obstacle
    }

    car.throttle = throttle;
    car.brake = brake;
    car.steer = steer;
  }

  nearIntersectionEdge() {
    const car = this.car;
    const tx = Math.floor(car.x / TILE), ty = Math.floor(car.y / TILE);
    const cx = tx % 8, cy = ty % 8;
    // close to intersection band?
    return (cx === 1 || cx === 2 || cy === 1 || cy === 2) &&
           (cx === 0 || cx === 1 || cx === 2 || cy === 0 || cy === 1 || cy === 2);
  }

  carAhead(world) {
    const car = this.car;
    let best = null, bd = 110 * 110;
    for (const c of world.cars) {
      if (c === car || c.dead) continue;
      const dx = c.x - car.x, dy = c.y - car.y;
      const d2v = dx * dx + dy * dy;
      if (d2v > bd) continue;
      // must be roughly in front
      const fwd = dx * Math.cos(car.ang) + dy * Math.sin(car.ang);
      if (fwd < 10) continue;
      const side = Math.abs(-dx * Math.sin(car.ang) + dy * Math.cos(car.ang));
      if (side > 26) continue;
      bd = d2v; best = c;
    }
    return best;
  }

  /** create a ped shell for when the driver flees */
  makeDriver() {
    const p = new Ped(this.car.x, this.car.y + 20);
    return p;
  }
}

function angDiff(a, b) {
  let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return d;
}

/* ============================================================
   Foot police officer (Character subclass)
============================================================ */
class Cop extends Character {
  constructor(x, y, swat) {
    super(x, y, swat
      ? { shirt: "#26262e", pants: "#1a1a20", skin: "#d8a878" }
      : { shirt: "#2e4f8f", pants: "#1a2030", skin: "#d8a878" });
    this.swat = swat;
    this.fireT = 1;
    this.hp = swat ? 130 : 80;
  }

  update(dt, world) {
    if (this.dead) { this.deadT += dt; this.integrate(dt); return; }
    const pl = world.player;
    const tx = pl.inCar ? pl.inCar.x : pl.x;
    const ty = pl.inCar ? pl.inCar.y : pl.y;
    const d = Math.hypot(this.x - tx, this.y - ty);

    // chase on foot; shoot when close & LOS & allowed
    const canShoot = Game.playerArmed() || Game.wanted >= 3 || Game.copResisted;
    if (CityMap.los(this.x, this.y, tx, ty)) {
      this.ang = Math.atan2(ty - this.y, tx - this.x);
      if (d > (this.swat ? 150 : 120)) {
        this.x += Math.cos(this.ang) * (this.swat ? 80 : 70) * dt;
        this.y += Math.sin(this.ang) * (this.swat ? 80 : 70) * dt;
        this.walkT += dt * 1.5;
      }
      this.fireT -= dt;
      if (d < 260 && canShoot && this.fireT <= 0) {
        this.fireT = this.swat ? 0.14 : 0.6;
        const spread = 0.12;
        const a = this.ang + (Math.random() - 0.5) * spread * 2;
        world.bullets.push(new Bullet(this.x + Math.cos(a) * 14, this.y + Math.sin(a) * 14, a, 600, this.swat ? 16 : 20, false));
        AudioMan.shoot("pistol");
      }
    } else {
      // move toward last known position (player pos approx)
      this.ang = Math.atan2(ty - this.y, tx - this.x);
      this.x += Math.cos(this.ang) * 65 * dt;
      this.y += Math.sin(this.ang) * 65 * dt;
      this.walkT += dt;
    }
    Physics.circleVsTiles(this, this.radius);
    this.integrate(dt);

    // arrest if very close and player on foot & unarmed
    if (!pl.inCar && d < 26 && !Game.playerArmed()) Game.busted();
  }
}

/* ============================================================
   Police system: wanted level, spawns, roadblocks, heli
============================================================ */
const Police = {
  losTimer: 0,       // time since police last saw the player
  spawnT: 0,
  rbT: 0,            // roadblock timer
  heliT: 0,

  reset() { this.losTimer = 0; this.spawnT = 0; this.rbT = 0; this.heliT = 0; },

  update(dt, world) {
    const wanted = Game.wanted;
    if (wanted <= 0) { AudioMan.updateSiren(false, dt); return; }

    const pl = world.player;
    const px = pl.inCar ? pl.inCar.x : pl.x;
    const py = pl.inCar ? pl.inCar.y : pl.y;

    // ---- line of sight: does any cop see the player? ----
    let seen = false;
    for (const c of world.cars) {
      if (c.kind === "police" && !c.dead && dist2(c.x, c.y, px, py) < 300 * 300 &&
          CityMap.los(c.x, c.y, px, py)) { seen = true; break; }
    }
    if (!seen) for (const c of world.cops) {
      if (!c.dead && dist2(c.x, c.y, px, py) < 260 * 260 && CityMap.los(c.x, c.y, px, py)) { seen = true; break; }
    }
    if (pl.inCar && pl.inCar.speed > 200) seen = seen; // speed doesn't hide you
    this.losTimer = seen ? 0 : this.losTimer + dt;

    // ---- decay: 20-40 s out of sight ----
    const decay = 22 + Game.wanted * 4;
    if (this.losTimer > decay) {
      Game.setWanted(Game.wanted - 1);
      this.losTimer = 0;
      if (Game.wanted === 0) Game.flash("You lost the cops");
    }

    // ---- spawn police units to match the wanted level ----
    this.spawnT -= dt;
    const desiredCars = [0, 1, 2, 3, 4, 6][wanted];
    const desiredFoot = [0, 0, 2, 3, 4, 5][wanted];
    const carCount = world.cars.filter(c => c.kind === "police" && !c.dead).length;
    const copCount = world.cops.filter(c => !c.dead).length;

    if (this.spawnT <= 0 && (carCount < desiredCars || copCount < desiredFoot)) {
      this.spawnT = 2.5;
      if (carCount < desiredCars) this.spawnPoliceCar(world, px, py);
      else if (copCount < desiredFoot) this.spawnFootCop(world, px, py);
    }

    // ---- roadblocks at wanted 3+ ----
    if (wanted >= 3) {
      this.rbT -= dt;
      if (this.rbT <= 0 && world.roadblocks.length < 2) {
        this.rbT = 14;
        this.spawnRoadblock(world, px, py);
      }
    }

    // ---- helicopter at wanted 5 ----
    if (wanted >= 5) {
      this.heliT += dt;
      if (!world.heli) world.heli = { x: px, y: py - 200 };
      // spotlight drifts toward the player with noise
      const h = world.heli;
      h.x = lerp(h.x, px + Math.sin(this.heliT * 0.7) * 90, dt * 0.8);
      h.y = lerp(h.y, py + Math.cos(this.heliT * 0.55) * 90, dt * 0.8);
    } else world.heli = null;

    // ---- police car chase behaviour ----
    for (const c of world.cars) {
      if (c.kind !== "police" && c.kind !== "swat") continue;
      if (c.dead) continue;
      this.chaseUpdate(c, dt, world);
    }

    AudioMan.updateSiren(true, dt);
  },

  spawnPoliceCar(world, px, py) {
    // spawn off-screen on a road
    const p = this.offscreenRoadPoint(px, py);
    if (!p) return;
    const kind = Game.wanted >= 4 ? "swat" : "police";
    const car = new Vehicle(p.x, p.y, p.ang, kind, null);
    car.ai = { isPolice: true };
    world.cars.push(car);
  },

  spawnFootCop(world, px, py) {
    const p = this.offscreenRoadPoint(px, py);
    if (!p) return;
    world.cops.push(new Cop(p.x, p.y, Game.wanted >= 4));
  },

  offscreenRoadPoint(px, py) {
    for (let tries = 0; tries < 24; tries++) {
      const p = CityMap.randomRoadSpawn();
      const d = Math.hypot(p.x - px, p.y - py);
      if (d > 500 && d < 1000) return p;
    }
    return null;
  },

  chaseUpdate(car, dt, world) {
    const pl = world.player;
    const tx = pl.inCar ? pl.inCar.x : pl.x;
    const ty = pl.inCar ? pl.inCar.y : pl.y;
    const dx = tx - car.x, dy = ty - car.y;
    const d = Math.hypot(dx, dy);

    const targetAng = Math.atan2(dy, dx);
    car.steer = clamp(angDiff(targetAng, car.ang) * 2.5, -1, 1);
    if (d > 130) { car.throttle = 1; car.brake = 0; }
    else if (d > 60) { car.throttle = 0.5; car.brake = 0; }
    else { car.throttle = 0; car.brake = 1; }   // pull up alongside

    // ram the player's car slightly at high wanted
    if (Game.wanted >= 3 && d < 120) car.throttle = 1;

    // officers lean out and shoot at wanted 3+
    if (Game.wanted >= 3 && d < 240 && CityMap.los(car.x, car.y, tx, ty)) {
      car.fireT = (car.fireT || 0) - dt;
      if (car.fireT <= 0) {
        car.fireT = 0.7;
        const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.2;
        world.bullets.push(new Bullet(car.x + Math.cos(a) * 30, car.y + Math.sin(a) * 30, a, 600, 14, false));
        AudioMan.shoot("pistol");
      }
    }
  },

  spawnRoadblock(world, px, py) {
    // find a road point ahead-ish of the player
    const p = CityMap.randomRoadSpawn();
    if (!p || Math.hypot(p.x - px, p.y - py) > 900) return;
    const carA = new Vehicle(p.x, p.y, p.ang + Math.PI / 2, "police", null);
    const carB = new Vehicle(p.x + Math.cos(p.ang) * 60, p.y + Math.sin(p.ang) * 60, p.ang + Math.PI / 2, "police", null);
    world.cars.push(carA, carB);
    world.roadblocks.push({ x: p.x, y: p.y, t: 30 });
    Game.fx.addText(px, py - 30, "ROADBLOCK AHEAD!");
  }
};

/* ============================================================
   Population manager: peds + traffic around the player
============================================================ */
const Population = {
  pedTarget: 50,
  carTarget: 20,

  update(dt, world) {
    const pl = world.player;
    const px = pl.inCar ? pl.inCar.x : pl.x;
    const py = pl.inCar ? pl.inCar.y : pl.y;
    const VIEW = 620;    // spawn ring (outside screen, inside despawn ring)

    // ---- despawn far entities ----
    for (let i = world.peds.length - 1; i >= 0; i--) {
      const p = world.peds[i];
      if (dist2(p.x, p.y, px, py) > 1100 * 1100) world.peds.splice(i, 1);
    }
    for (let i = world.cars.length - 1; i >= 0; i--) {
      const c = world.cars[i];
      if (c.isPlayerCar) continue;
      if (dist2(c.x, c.y, px, py) > 1200 * 1200) world.cars.splice(i, 1);
    }
    for (let i = world.cops.length - 1; i >= 0; i--) {
      if (world.cops[i].dead && world.cops[i].deadT > 12) world.cops.splice(i, 1);
    }

    // ---- spawn peds ----
    const livePeds = world.peds.filter(p => !p.dead).length;
    if (livePeds < this.pedTarget) {
      for (let n = 0; n < 3; n++) {
        const p = this.ringPoint(px, py, VIEW, 1000);
        if (!p) break;
        const tile = CityMap.type(Math.floor(p.x / TILE), Math.floor(p.y / TILE));
        if (tile === T.SIDEWALK || tile === T.GRASS || tile === T.PLAZA || tile === T.DIRT) {
          world.peds.push(new Ped(p.x, p.y));
        }
      }
    }

    // ---- spawn traffic ----
    const liveCars = world.cars.filter(c => !c.dead && c.kind !== "police" && c.kind !== "swat").length;
    if (liveCars < this.carTarget) {
      for (let n = 0; n < 2; n++) {
        const p = CityMap.randomRoadSpawn();
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < VIEW || d > 1100) continue;
        const kinds = ["sedan", "sedan", "taxi", "truck", "sports"];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        const car = new Vehicle(p.x, p.y, p.ang, kind, null);
        car.ai = new TrafficAI(car);
        world.cars.push(car);
      }
    }
  },

  /** random point in a ring around (px,py) */
  ringPoint(px, py, rMin, rMax) {
    const a = Math.random() * Math.PI * 2;
    const r = rMin + Math.random() * (rMax - rMin);
    const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
    if (x < TILE * 2 || y < TILE * 2 || x > WORLD_W - TILE * 2 || y > WORLD_H - TILE * 2) return null;
    return { x, y };
  }
};
