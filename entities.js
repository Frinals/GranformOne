/* ============================================================
   entities.js — VICE GRID
   Player, vehicles (6 classes), pedestrians (entity shell used
   by npc.js AI), bullets, weapons, interiors/shop data and the
   world container that owns every active object.
============================================================ */
"use strict";

/* ---------------- vehicle specs ---------------- */
const CAR_SPECS = {
  sports:  { name: "Sports",  len: 46, wid: 24, maxSpeed: 340, accel: 260, brakeForce: 420, drag: 0.35, grip: 150, latFriction: 420, steerRate: 2.6, mass: 1.0, hp: 90,  color: ["#c22a2a", "#e8d33c", "#3aa0d8", "#3cc25a"] },
  sedan:   { name: "Sedan",   len: 48, wid: 25, maxSpeed: 240, accel: 170, brakeForce: 360, drag: 0.5,  grip: 130, latFriction: 380, steerRate: 2.2, mass: 1.2, hp: 110, color: ["#4a6a8f", "#7a4a4a", "#4a7a4a", "#8a8a8a", "#3a3a44"] },
  taxi:    { name: "Taxi",    len: 48, wid: 25, maxSpeed: 250, accel: 175, brakeForce: 360, drag: 0.5,  grip: 130, latFriction: 380, steerRate: 2.2, mass: 1.2, hp: 110, color: ["#e8b820"] },
  truck:   { name: "Truck",   len: 66, wid: 30, maxSpeed: 170, accel: 100, brakeForce: 300, drag: 0.7,  grip: 110, latFriction: 300, steerRate: 1.5, mass: 2.4, hp: 200, color: ["#6a6a72", "#8a6a4a", "#4a5a6a"] },
  police:  { name: "Police",  len: 50, wid: 26, maxSpeed: 300, accel: 220, brakeForce: 400, drag: 0.42, grip: 145, latFriction: 400, steerRate: 2.4, mass: 1.15, hp: 130, color: ["#2e4f8f"] },
  swat:    { name: "SWAT Van",len: 58, wid: 30, maxSpeed: 260, accel: 180, brakeForce: 380, drag: 0.55, grip: 135, latFriction: 360, steerRate: 1.9, mass: 1.9, hp: 240, color: ["#26262e"] }
};

/* ---------------- weapons ---------------- */
const WEAPONS = {
  fists: { name: "Fists",    melee: true, dmg: 12, rate: 0.45, range: 26 },
  pistol:{ name: "Pistol",   dmg: 22, rate: 0.38, spread: 0.045, speed: 620, clip: 12,  auto: false, price: 350 },
  mg:    { name: "MachineGun", dmg: 14, rate: 0.085, spread: 0.11, speed: 640, clip: 40, auto: true, price: 1200 }
};

/* ---------------- interiors (shop / service menus) ---------------- */
const INTERIORS = {
  gun: {
    title: "AMMUNATION",
    items: [
      { label: "Pistol + 24 ammo — $350",  can: w => w.money >= 350,  act: w => { w.giveWeapon("pistol"); w.spend(350); } },
      { label: "Machine Gun + 40 — $1200", can: w => w.money >= 1200, act: w => { w.giveWeapon("mg"); w.spend(1200); } },
      { label: "Pistol ammo x24 — $100",   can: w => w.money >= 100 && w.hasWeapon("pistol"), act: w => { w.ammo.pistol += 24; w.spend(100); } },
      { label: "MG ammo x40 — $250",       can: w => w.money >= 250 && w.hasWeapon("mg"), act: w => { w.ammo.mg += 40; w.spend(250); } },
      { label: "Body Armor — $300",        can: w => w.money >= 300,  act: w => { w.armor = Math.min(100, w.armor + 60); w.spend(300); } }
    ]
  },
  clothes: {
    title: "THREADS — DISGUISE",
    items: [
      { label: "Full Disguise — $400 (cops ignore you 45s)", can: w => w.money >= 400 && !w.disguised, act: w => { w.disguise(); w.spend(400); } },
      { label: "New Outfit (cosmetic) — $150", can: w => w.money >= 150, act: w => { w.outfit = (w.outfit + 1) % 4; w.spend(150); AudioMan.pickup(); } }
    ]
  },
  store: {
    title: "24/7 CORNER STORE",
    items: [
      { label: "Medkit — $200",     can: w => w.money >= 200 && w.health < 100, act: w => { w.health = Math.min(100, w.health + 50); w.spend(200); AudioMan.heal(); } },
      { label: "Snack — $50",       can: w => w.money >= 50 && w.health < 100, act: w => { w.health = Math.min(100, w.health + 20); w.spend(50); AudioMan.heal(); } },
      { label: "Sell Collectible — $120", can: w => w.collectibles > 0, act: w => { w.collectibles--; w.earn(120); } }
    ]
  },
  hospital: {
    title: "HOSPITAL",
    items: [
      { label: "Full Heal — $300", can: w => w.money >= 300 && w.health < 100, act: w => { w.health = 100; w.spend(300); AudioMan.heal(); } },
      { label: "Medkit to go — $200", can: w => w.money >= 200, act: w => { w.medkits++; w.spend(200); } }
    ]
  },
  garage: {
    title: "GARAGE",
    items: [
      { label: "Repair Vehicle — $250", can: w => w.money >= 250 && w.inCar, act: w => { w.inCar.repair(); w.spend(250); } },
      { label: "Respray (reset wanted) — $400", can: w => w.money >= 400 && w.inCar, act: w => { w.spend(400); w.inCar.respray(); w.clearWanted(); } }
    ]
  },
  police: {
    title: "POLICE STATION",
    items: [
      { label: "Pay fine — $300 (clear wanted)", can: w => w.money >= 300 && w.wanted > 0, act: w => { w.spend(300); w.clearWanted(); } }
    ]
  },
  gas: {
    title: "GAS STATION",
    items: [
      { label: "Refuel & quick fix — $100", can: w => w.money >= 100 && w.inCar, act: w => { w.inCar.health = Math.min(w.inCar.spec.hp, w.inCar.health + 25); w.spend(100); } }
    ]
  }
};

/* ============================================================
   Vehicle
============================================================ */
class Vehicle {
  constructor(x, y, ang, kindName, ai) {
    this.spec = CAR_SPECS[kindName];
    this.kind = kindName;
    this.x = x; this.y = y; this.ang = ang;
    this.vx = 0; this.vy = 0;
    this.health = this.spec.hp;
    this.dead = false;          // exploded
    this.burnTimer = 0;
    this.smokeT = 0;
    this.drifting = false;
    this.skidLevel = 0;
    this.color = this.spec.color[Math.floor(Math.random() * this.spec.color.length)];
    this.ai = ai || null;       // traffic driver state (npc.js)
    this.isPlayerCar = false;
    this.honkT = 0;
    this.wasBlockedT = 0;
    this.blinkT = 0;
    this.skidT = 0;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  damageCar(d) {
    if (this.dead) return;
    this.health -= d;
    if (this.health <= 0 && !this.burning()) this.burnTimer = 2.2;   // fuse before boom
  }
  burning() { return this.burnTimer > 0; }
  repair() { this.health = this.spec.hp; this.burnTimer = 0; if (this.dead) this.dead = false; if (this.health > 0 && this.dead === false) {} }
  respray() { this.health = this.spec.hp; this.burnTimer = 0; this.color = this.spec.color[Math.floor(Math.random() * this.spec.color.length)]; }

  explode(world) {
    if (this.dead) return;
    this.dead = true;
    Particles.explosion(this.x, this.y);
    AudioMan.explosion();
    Physics.addShake(14);
    // area damage
    for (const p of world.peds) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < 90) p.hurt(140 - d, (p.x - this.x) * 4, (p.y - this.y) * 4);
    }
    if (!world.player.dead) {
      const dp = Math.hypot(world.player.x - this.x, world.player.y - this.y);
      if (dp < 90) world.player.hurt(150 - dp, 0, 0);
    }
    world.crime(this.x, this.y, 2);
  }

  update(dt, world) {
    if (this.dead) return;
    // burning fuse -> explosion
    if (this.burning()) {
      this.burnTimer -= dt;
      Particles.fire(this.x, this.y);
      if (this.burnTimer <= 0) this.explode(world);
      return;
    }
    // smoke when damaged
    const hp01 = this.health / this.spec.hp;
    this.smokeT -= dt;
    if (hp01 < 0.5 && this.smokeT <= 0) {
      Particles.smoke(this.x + Math.cos(this.ang) * this.spec.len * 0.3, this.y + Math.sin(this.ang) * this.spec.len * 0.3, hp01 < 0.25);
      this.smokeT = hp01 < 0.25 ? 0.06 : 0.16;
    }
    if (hp01 < 0.25) Particles.fire(this.x, this.y);

    // skid marks while drifting
    if (this.drifting && this.speed > 80) {
      this.skidT -= dt;
      if (this.skidT <= 0) {
        this.skidT = 0.02;
        const c = Math.cos(this.ang), s = Math.sin(this.ang);
        Skids.add(this.x - c * this.spec.len * 0.3 - s * this.spec.wid * 0.4, this.y - s * this.spec.len * 0.3 + c * this.spec.wid * 0.4, this.ang);
        Skids.add(this.x - c * this.spec.len * 0.3 + s * this.spec.wid * 0.4, this.y - s * this.spec.len * 0.3 - c * this.spec.wid * 0.4, this.ang);
        if (Math.random() < 0.3) AudioMan.skid();
      }
    }

    // integrate physics (control inputs set by player or AI before this)
    Physics.vehicleStep(this, dt, this.throttle || 0, this.brake || 0, this.steer || 0, this);
    Physics.carVsTiles(this);
    this.throttle = this.brake = this.steer = 0;
  }

  /** stylized top-down car sprite */
  draw(ctx) {
    if (this.dead) {
      // burnt husk
      ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.ang);
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(-this.spec.len/2+4, -this.spec.wid/2+5, this.spec.len, this.spec.wid);
      ctx.fillStyle = "#2a2624"; this.roundRect(ctx, -this.spec.len/2, -this.spec.wid/2, this.spec.len, this.spec.wid, 6);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.ang);
    const L = this.spec.len, W = this.spec.wid;

    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    this.roundRect(ctx, -L/2 + 4, -W/2 + 5, L, W, 7); ctx.fill();

    // body
    ctx.fillStyle = this.color;
    this.roundRect(ctx, -L/2, -W/2, L, W, 7); ctx.fill();

    // darker cabin
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    this.roundRect(ctx, -L*0.18, -W/2 + 4, L*0.42, W - 8, 4); ctx.fill();
    // windshield glint
    ctx.fillStyle = "rgba(200,230,255,0.5)";
    ctx.fillRect(L*0.16, -W/2 + 5, 4, W - 10);

    // type details
    if (this.kind === "taxi") {
      ctx.fillStyle = "#1a1a1a"; ctx.fillRect(-4, -W/2 - 2, 10, 5);
      ctx.fillStyle = "#f5d442"; ctx.fillRect(-3, -W/2 - 1.5, 8, 4);
    }
    if (this.kind === "police" || this.kind === "swat") {
      this.blinkT += 0.016;
      const on = Math.sin(this.blinkT * 12) > 0;
      ctx.fillStyle = on ? "#ff3a3a" : "#3a6aff";
      ctx.fillRect(-6, -W/2 - 2, 5, 4);
      ctx.fillStyle = on ? "#3a6aff" : "#ff3a3a";
      ctx.fillRect(1, -W/2 - 2, 5, 4);
      if (this.kind === "police") {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillRect(-L/2 + 6, -2, 14, 4);
      }
    }
    if (this.kind === "truck") {
      ctx.fillStyle = "rgba(255,255,255,0.2)";
      ctx.fillRect(-L/2 + 4, -W/2 + 3, L*0.5, W - 6);
    }
    // headlights glow (night handled by lighting pass, but draw lamps)
    ctx.fillStyle = "rgba(255,240,180,0.9)";
    ctx.fillRect(L/2 - 3, -W/2 + 3, 3, 5);
    ctx.fillRect(L/2 - 3, W/2 - 8, 3, 5);
    ctx.fillStyle = "rgba(255,60,60,0.8)";
    ctx.fillRect(-L/2, -W/2 + 3, 2, 5);
    ctx.fillRect(-L/2, W/2 - 8, 2, 5);

    ctx.restore();
  }
  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

/* ============================================================
   Character shell — used by player AND pedestrians
============================================================ */
class Character {
  constructor(x, y, palette) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.ang = 0;              // facing
    this.walkT = 0;            // walk cycle phase
    this.health = 100;
    this.dead = false;
    this.deadT = 0;
    this.flying = false;       // ragdoll-lite
    this.spin = 0;
    this.palette = palette || { shirt: "#3a6a8f", pants: "#2a2a33", skin: "#d8a878" };
    this.radius = 8;
  }

  hurt(dmg, kbx, kby) {
    if (this.dead) return;
    this.health -= dmg;
    this.vx += kbx; this.vy += kby;
    if (Math.hypot(kbx, kby) > 120) { this.flying = true; this.spin = (Math.random() - 0.5) * 12; }
    if (this.health <= 0) {
      this.dead = true;
      this.deadT = 0;
    }
  }

  /** common integrate for knocked-back characters */
  integrate(dt) {
    if (this.flying || this.dead) {
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.vx *= 1 - dt * 3.5; this.vy *= 1 - dt * 3.5;
      this.ang += this.spin * dt;
      if (Math.hypot(this.vx, this.vy) < 20) { this.flying = false; this.spin = 0; }
      Physics.circleVsTiles(this, this.radius);
    }
  }

  draw(ctx, isPlayer) {
    ctx.save();
    ctx.translate(this.x, this.y);
    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath(); ctx.ellipse(3, 4, 8, 6, 0, 0, 7); ctx.fill();

    ctx.rotate(this.ang + Math.PI / 2);
    if (this.dead) {
      // lying down: draw spread
      ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = 1;
    }
    const bob = this.flying ? 0 : Math.sin(this.walkT * 10) * 2;

    // legs
    ctx.fillStyle = this.palette.pants;
    ctx.fillRect(-5, -2 + bob * 0.3, 4, 9);
    ctx.fillRect(1, -2 - bob * 0.3, 4, 9);
    // body
    ctx.fillStyle = this.palette.shirt;
    this.roundRectC(ctx, -6, -7, 12, 11, 3); ctx.fill();
    // arms (swing while walking)
    ctx.fillStyle = this.palette.shirt;
    ctx.fillRect(-8, -5 - bob * 0.5, 3, 8);
    ctx.fillRect(5, -5 + bob * 0.5, 3, 8);
    // head
    ctx.fillStyle = this.palette.skin;
    ctx.beginPath(); ctx.arc(0, -9, 4.5, 0, 7); ctx.fill();
    // hair
    ctx.fillStyle = "rgba(40,25,15,0.85)";
    ctx.beginPath(); ctx.arc(0, -10, 4.2, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  roundRectC(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

/* ============================================================
   Player
============================================================ */
class Player extends Character {
  constructor(x, y) {
    super(x, y, { shirt: "#2f5a8f", pants: "#26262e", skin: "#d8a878" });
    this.money = 500;
    this.armor = 0;
    this.stamina = 100;
    this.weapon = "fists";
    this.ammo = { pistol: 0, mg: 0 };
    this.clip = { pistol: 0, mg: 0 };
    this.fireT = 0;
    this.inCar = null;
    this.medkits = 0;
    this.collectibles = 0;
    this.outfit = 0;
    this.disguiseT = 0;
    this.enterCarT = 0;
  }

  hasWeapon(k) { return k === "fists" || this.ammo[k] > 0 || this.clip[k] > 0; }
  giveWeapon(k) {
    if (this.ammo[k] === 0 && this.clip[k] === 0) this.clip[k] = WEAPONS[k].clip;
    else this.ammo[k] += WEAPONS[k].clip;
    this.weapon = k;
  }
  earn(n) { this.money += n; AudioMan.cash(); Particles.cash(this.x, this.y); }
  spend(n) { if (this.money >= n) { this.money -= n; return true; } AudioMan.deny(); return false; }
  disguise() { this.disguiseT = 45; }

  clearWanted() { Game.setWanted(0); }

  hurt(dmg, kbx, kby) {
    if (this.dead || this.disguiseT > 0 && Game.wanted === 0) {}
    if (this.dead) return;
    // armor soaks first
    if (this.armor > 0) {
      const soak = Math.min(this.armor, dmg * 0.7);
      this.armor -= soak; dmg -= soak;
    }
    this.health -= dmg;
    AudioMan.hurt();
    if (kbx || kby) { this.vx += kbx; this.vy += kby; if (Math.hypot(kbx, kby) > 100) this.flying = true; }
    if (this.health <= 0) { this.health = 0; this.dead = true; Game.onPlayerDeath(); }
  }

  /** enter nearest car (must be slow) */
  tryEnterCar(world) {
    if (this.inCar) {
      // exit: only below speed threshold
      const car = this.inCar;
      if (car.speed > 90) { Game.flash("Too fast to exit!"); return; }
      this.inCar = null;
      car.isPlayerCar = false;
      this.x = car.x + Math.cos(car.ang + Math.PI / 2) * (car.spec.wid / 2 + 12);
      this.y = car.y + Math.sin(car.ang + Math.PI / 2) * (car.spec.wid / 2 + 12);
      Physics.circleVsTiles(this, this.radius);
      return;
    }
    // find nearest non-dead car within reach
    let best = null, bd = 60 * 60;
    for (const c of world.cars) {
      if (c.dead) continue;
      const d = dist2(this.x, this.y, c.x, c.y);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) { Game.flash("No car nearby"); return; }
    // carjack: if it had an AI driver, throw him out (crime!)
    if (best.ai) {
      world.carjack(best);
      world.crime(this.x, this.y, 1);
    }
    this.inCar = best;
    best.isPlayerCar = true;
    best.ai = null;
    AudioMan.click();
  }

  update(dt, world, input) {
    if (this.dead) return;
    this.disguiseT = Math.max(0, this.disguiseT - dt);
    this.fireT -= dt;

    if (this.inCar) {
      // ---- driving ----
      const car = this.inCar;
      car.throttle = input.up ? 1 : (input.down ? -0.6 : 0);
      car.brake = input.brake ? 1 : 0;
      car.steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.x = car.x; this.y = car.y;
      AudioMan.engine(car.speed01, true);
      // fall damage: crashing hard hurts the driver
      return;
    }

    // ---- on foot ----
    AudioMan.engine(0, false);
    const sp = (input.sprint && this.stamina > 1 ? 165 : 95);
    if (input.sprint && (input.up || input.down || input.left || input.right)) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 14);
    }
    let ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const mag = Math.hypot(ax, ay);
    if (mag > 0) {
      ax /= mag; ay /= mag;
      this.vx += ax * sp * 8 * dt;
      this.vy += ay * sp * 8 * dt;
      // cap speed
      const v = Math.hypot(this.vx, this.vy);
      if (v > sp) { this.vx = this.vx / v * sp; this.vy = this.vy / v * sp; }
      this.ang = Math.atan2(this.vy, this.vx);
      this.walkT += dt * (sp > 100 ? 1.4 : 1);
    } else {
      this.vx *= 1 - dt * 10; this.vy *= 1 - dt * 10;
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vx *= 1 - dt * 2; this.vy *= 1 - dt * 2;

    Physics.circleVsTiles(this, this.radius);
    this.integrate(dt);

    // shooting (melee or gun)
    if (input.fire) this.tryFire(world, input.aimAng);
  }

  tryFire(world, aimAng) {
    const w = WEAPONS[this.weapon];
    if (this.fireT > 0) return;
    if (w.melee) {
      this.fireT = w.rate;
      // punch: hit ped/cars in front
      const px = this.x + Math.cos(this.ang) * 20, py = this.y + Math.sin(this.ang) * 20;
      for (const p of world.peds) {
        if (!p.dead && dist2(px, py, p.x, p.y) < 20 * 20) {
          p.hurt(w.dmg, Math.cos(this.ang) * 120, Math.sin(this.ang) * 120);
          world.crime(this.x, this.y, 1);
          break;
        }
      }
      return;
    }
    // gun: needs clip ammo
    if (this.clip[this.weapon] <= 0) {
      if (this.ammo[this.weapon] > 0) this.reload();
      else { AudioMan.deny(); this.fireT = 0.4; }
      return;
    }
    this.fireT = w.rate;
    this.clip[this.weapon]--;
    // spread grows while moving
    const move = Math.min(1, Math.hypot(this.vx, this.vy) / 100);
    const spread = w.spread * (1 + move * 1.5);
    const a = (aimAng !== undefined ? aimAng : this.ang) + (Math.random() - 0.5) * spread * 2;
    world.bullets.push(new Bullet(this.x + Math.cos(a) * 14, this.y + Math.sin(a) * 14, a, w.speed, w.dmg, true));
    AudioMan.shoot(this.weapon === "mg" ? "mg" : "pistol");
    if (this.clip[this.weapon] === 0 && this.ammo[this.weapon] > 0) this.reload();
  }

  reload() {
    const w = WEAPONS[this.weapon];
    if (!w || w.melee) return;
    const need = w.clip - this.clip[this.weapon];
    const take = Math.min(need, this.ammo[this.weapon]);
    this.clip[this.weapon] += take;
    this.ammo[this.weapon] -= take;
    AudioMan.click();
  }

  /** player sprite with weapon in hand */
  draw(ctx) {
    super.draw(ctx, true);
    if (this.dead || this.inCar) return;
    // weapon
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.ang + Math.PI / 2);
    if (this.weapon === "pistol") { ctx.fillStyle = "#1a1a1e"; ctx.fillRect(3, -12, 3, 6); }
    else if (this.weapon === "mg") { ctx.fillStyle = "#1a1a1e"; ctx.fillRect(2, -16, 4, 10); }
    ctx.restore();
  }
}

/* ============================================================
   Bullet — fast projectile with travel time
============================================================ */
class Bullet {
  constructor(x, y, ang, speed, dmg, fromPlayer) {
    this.x = x; this.y = y;
    this.vx = Math.cos(ang) * speed;
    this.vy = Math.sin(ang) * speed;
    this.dmg = dmg;
    this.fromPlayer = fromPlayer;
    this.life = 1.1;
    this.dead = false;
  }
  update(dt, world) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    // wall hit
    if (CityMap.solidAtPx(nx, ny)) {
      this.dead = true;
      Particles.sparks(this.x, this.y, 3);
      return;
    }
    this.x = nx; this.y = ny;
    // vs characters
    if (this.fromPlayer) {
      for (const p of world.peds) {
        if (p.dead) continue;
        if (dist2(this.x, this.y, p.x, p.y) < 10 * 10) {
          p.hurt(this.dmg, this.vx * 0.3, this.vy * 0.3);
          Particles.blood(p.x, p.y, 4);
          world.crime(p.x, p.y, 1);
          this.dead = true; return;
        }
      }
      for (const c of world.cars) {
        if (c.dead || c.isPlayerCar) continue;
        if (circleVsOBB(this.x, this.y, 2, c)) {
          c.damageCar(this.dmg * 0.6);
          Particles.sparks(this.x, this.y, 3);
          world.crime(this.x, this.y, 1);
          this.dead = true; return;
        }
      }
      for (const o of world.cops) {
        if (o.dead) continue;
        if (dist2(this.x, this.y, o.x, o.y) < 10 * 10) {
          o.hurt(this.dmg, this.vx * 0.3, this.vy * 0.3);
          Particles.blood(o.x, o.y, 4);
          this.dead = true; return;
        }
      }
    } else {
      const pl = world.player;
      if (!pl.dead && !pl.inCar && dist2(this.x, this.y, pl.x, pl.y) < 10 * 10) {
        pl.hurt(this.dmg, this.vx * 0.15, this.vy * 0.15);
        Particles.blood(pl.x, pl.y, 4);
        this.dead = true; return;
      }
      if (pl.inCar && circleVsOBB(this.x, this.y, 3, pl.inCar)) {
        pl.inCar.damageCar(this.dmg * 0.5);
        this.dead = true; return;
      }
    }
  }
  draw(ctx) {
    ctx.strokeStyle = "#ffe8a0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - this.vx * 0.015, this.y - this.vy * 0.015);
    ctx.stroke();
  }
}

/* ============================================================
   World — owns all active entities
============================================================ */
class World {
  constructor() {
    this.player = null;
    this.peds = [];      // npc.js fills these
    this.cars = [];
    this.cops = [];      // foot officers
    this.bullets = [];
    this.pickups = [];   // collectibles {x,y,taken}
    this.roadblocks = [];
    this.heli = null;    // {x,y} spotlight at wanted 5
  }
  crime(x, y, stars) {
    // witnesses nearby may react (npc.js), wanted level up
    Game.onCrime(x, y, stars);
  }
  carjack(car) {
    if (car.ai) {
      // driver flees on foot
      const driver = car.ai.makeDriver();
      driver.fleeFrom = { x: car.x, y: car.y };
      driver.state = "FLEE";
      driver.fleeT = 10;
      this.peds.push(driver);
      car.ai = null;
    }
  }
}
