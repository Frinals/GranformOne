/* ============================================================
   game.js — VICE GRID
   Main loop, input (keyboard/mouse/touch), camera with
   look-ahead + speed zoom, day/night lighting, HUD & minimap,
   interiors/garage menus, wanted logic, death/respawn and the
   one-tap start with fullscreen + landscape lock.
============================================================ */
"use strict";

const Game = {
  canvas: null, ctx: null,
  dpr: 1, viewW: 0, viewH: 0,
  world: null,
  cam: { x: 0, y: 0, zoom: 1 },
  time: 0,            // game clock seconds (starts 9:00)
  dayT: 0.35,         // day phase 0..1 (cycle = 4 min)
  dt: 0,
  wanted: 0,
  wantedT: 0,
  copResisted: false,
  running: false,
  dialogueOpen: false,
  fx: null,
  keys: {},
  mouse: { x: 0, y: 0, down: false, worldX: 0, worldY: 0 },
  touch: { active: false, dx: 0, dy: 0, fire: false },
  msgT: 0,
  autosaveT: 30,
  deathT: 0,
  lastFrame: 0,

  /* ---------------- boot ---------------- */
  init() {
    this.canvas = document.getElementById("game");
    this.ctx = this.canvas.getContext("2d");
    this.fx = { texts: [], addText(x, y, s, c) { this.texts.push({ x, y, s, c: c || "#fff", t: 1.2 }); } };

    CityMap.generate();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("orientationchange", () => setTimeout(() => this.resize(), 250));

    this.bindInput();
    this.bindUI();

    // start screen tap -> boot world
    const start = () => { this.startGame(); };
    document.getElementById("startOverlay").addEventListener("click", (e) => {
      if (e.target.id === "newGameBtn") return;
      start();
    });
    // new game hold button
    const ng = document.getElementById("newGameBtn");
    ng.classList.remove("hidden");
    ng.addEventListener("click", (e) => { e.stopPropagation(); Save.clear(); start(); });

    requestAnimationFrame((t) => this.loop(t));
  },

  startGame() {
    AudioMan.init(); AudioMan.resume();
    this.tryFullscreenAndLandscape();

    const saved = Save.load();
    this.world = new World();
    const start = CityMap.landmarks.hospital;
    this.world.player = new Player(start.x, start.y + 40);
    this.time = 9 * 3600;      // 09:00 clock
    this.dayT = 0.35;
    Missions.currentIndex = 0;
    this.setWanted(0);

    if (saved) {
      const pl = this.world.player;
      pl.money = saved.money ?? 500;
      pl.health = saved.health ?? 100;
      pl.armor = saved.armor ?? 0;
      pl.x = saved.x; pl.y = saved.y;
      pl.weapon = saved.weapon || "fists";
      pl.ammo = saved.ammo || { pistol: 0, mg: 0 };
      pl.clip = saved.clip || { pistol: 0, mg: 0 };
      pl.medkits = saved.medkits ?? 0;
      pl.collectibles = saved.collectibles ?? 0;
      pl.outfit = saved.outfit ?? 0;
      this.time = saved.time ?? this.time;
      this.dayT = saved.dayT ?? this.dayT;
      Missions.currentIndex = saved.missionIndex ?? 0;
      document.getElementById("newGameBtn").classList.add("hidden");
    }

    spawnCollectibles(this.world);
    Population.update(1, this.world); // pre-populate

    this.cam.x = this.world.player.x;
    this.cam.y = this.world.player.y;

    document.getElementById("startOverlay").classList.add("hidden");
    document.getElementById("hud").classList.remove("hidden");
    if (this.isTouch()) document.getElementById("touchUI").classList.remove("hidden");
    AudioMan.startEngine();
    this.running = true;
    this.flash(saved ? "Welcome back" : "Find Big Tony near the GARAGE (yellow marker)");
  },

  isTouch() { return "ontouchstart" in window || navigator.maxTouchPoints > 0; },

  tryFullscreenAndLandscape() {
    const el = document.documentElement;
    const go = () => {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock("landscape").catch(() => {});
      }
    };
    go();
  },

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
  },

  /* ---------------- input ---------------- */
  bindInput() {
    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
      if (e.code === "Space") e.preventDefault();
      if (e.code === "KeyE") this.world && this.world.player.tryEnterCar(this.world);
      if (e.code === "KeyF") this.tryInteract();
      if (e.code === "KeyR") { const pl = this.world && this.world.player; if (pl && !pl.inCar) pl.reload(); }
      if (e.code === "Digit1") { const pl = this.world.player; pl.weapon = "fists"; }
      if (e.code === "Digit2") { const pl = this.world.player; if (pl.hasWeapon("pistol")) pl.weapon = "pistol"; }
      if (e.code === "Digit3") { const pl = this.world.player; if (pl.hasWeapon("mg")) pl.weapon = "mg"; }
      if (e.code === "Escape") this.closeInterior();
      if (this.dialogueOpen && e.code === "Space") this.advanceDialogue();
    });
    window.addEventListener("keyup", (e) => { this.keys[e.code] = false; });

    this.canvas.addEventListener("mousemove", (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    });
    this.canvas.addEventListener("mousedown", (e) => { this.mouse.down = true; });
    window.addEventListener("mouseup", () => { this.mouse.down = false; });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    // touch: joystick + buttons
    const base = document.getElementById("joyBase");
    const stick = document.getElementById("joyStick");
    const joyId = { id: null };
    const setStick = (cx, cy) => {
      const r = base.getBoundingClientRect();
      let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
      const m = Math.hypot(dx, dy), max = r.width / 2;
      if (m > max) { dx = dx / m * max; dy = dy / m * max; }
      stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.touch.dx = dx / max; this.touch.dy = dy / max;
    };
    base.addEventListener("touchstart", (e) => {
      joyId.id = e.changedTouches[0].identifier;
      setStick(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
      e.preventDefault();
    }, { passive: false });
    window.addEventListener("touchmove", (e) => {
      for (const t of e.changedTouches) if (t.identifier === joyId.id) setStick(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener("touchend", (e) => {
      for (const t of e.changedTouches) if (t.identifier === joyId.id) {
        joyId.id = null; this.touch.dx = this.touch.dy = 0;
        stick.style.transform = "translate(-50%,-50%)";
      }
    });
    document.getElementById("btnFire").addEventListener("touchstart", (e) => { this.touch.fire = true; e.preventDefault(); }, { passive: false });
    window.addEventListener("touchend", () => { this.touch.fire = false; });
    document.getElementById("btnEnter").addEventListener("touchstart", (e) => {
      e.preventDefault(); this.world && this.world.player.tryEnterCar(this.world);
    }, { passive: false });
    document.getElementById("btnAct").addEventListener("touchstart", (e) => { e.preventDefault(); this.tryInteract(); }, { passive: false });

    // dialogue advance on tap
    document.getElementById("dialogue").addEventListener("click", () => this.advanceDialogue());
  },

  readInput() {
    const k = this.keys;
    let up = k["KeyW"] || k["ArrowUp"], down = k["KeyS"] || k["ArrowDown"];
    let left = k["KeyA"] || k["ArrowLeft"], right = k["KeyD"] || k["ArrowRight"];
    // joystick merges
    if (Math.abs(this.touch.dx) > 0.25 || Math.abs(this.touch.dy) > 0.25) {
      left = left || this.touch.dx < -0.25; right = right || this.touch.dx > 0.25;
      up = up || this.touch.dy < -0.25; down = down || this.touch.dy > 0.25;
    }
    return {
      up, down, left, right,
      sprint: !!k["ShiftLeft"] || !!k["ShiftRight"],
      brake: !!k["Space"],
      fire: this.mouse.down || this.touch.fire
    };
  },

  /* ---------------- interact / interiors ---------------- */
  tryInteract() {
    if (!this.world || this.dialogueOpen) return;
    if (this.interiorOpen) { this.closeInterior(); return; }
    const pl = this.world.player;
    if (pl.inCar) { this.flash("Exit the car first (E)"); return; }
    // near a door?
    for (const d of CityMap.doors) {
      if (dist2(pl.x, pl.y, d.x, d.y) < 44 * 44) {
        if (d.id === "gas") {
          // gas station doors are virtual: use nearest landmark
        }
        this.openInterior(d.id === "gas" ? "gas" : d.id);
        return;
      }
    }
    // medkit hot-use
    if (pl.medkits > 0 && pl.health < 100) {
      pl.medkits--; pl.health = Math.min(100, pl.health + 50);
      AudioMan.heal(); this.flash("Used medkit (+50 HP)");
      return;
    }
    this.flash("Nothing to interact with");
  },

  openInterior(id) {
    const cfg = INTERIORS[id];
    if (!cfg) return;
    this.interiorOpen = id;
    document.getElementById("interior").classList.remove("hidden");
    document.getElementById("intTitle").textContent = cfg.title;
    const box = document.getElementById("intItems");
    box.innerHTML = "";
    const pl = this.world.player;
    for (const item of cfg.items) {
      const btn = document.createElement("button");
      btn.className = "intBtn";
      btn.textContent = item.label;
      btn.disabled = !item.can(pl);
      btn.addEventListener("click", () => {
        if (item.can(pl)) { item.act(pl); AudioMan.click(); this.openInterior(id); this.refreshMoney(); }
      });
      box.appendChild(btn);
    }
  },
  closeInterior() {
    this.interiorOpen = null;
    document.getElementById("interior").classList.add("hidden");
  },

  /* ---------------- dialogue ---------------- */
  startDialogue(lines, onDone) {
    this.dialogueOpen = true;
    this.dlgLines = lines.slice();
    this.dlgDone = onDone;
    document.getElementById("dialogue").classList.remove("hidden");
    this.showDlgLine();
  },
  showDlgLine() {
    const [name, text] = this.dlgLines[0];
    document.getElementById("dlgName").textContent = name;
    document.getElementById("dlgText").textContent = text;
  },
  advanceDialogue() {
    this.dlgLines.shift();
    if (this.dlgLines.length === 0) {
      document.getElementById("dialogue").classList.add("hidden");
      this.dialogueOpen = false;
      if (this.dlgDone) this.dlgDone();
    } else this.showDlgLine();
  },

  /* ---------------- wanted / crime / death ---------------- */
  setWanted(n) {
    n = Math.max(0, Math.min(5, n));
    if (n > this.wanted) { Police.losTimer = 0; this.copResisted = true; }
    this.wanted = n;
    if (n === 0) { this.copResisted = false; Police.reset(); }
  },
  onCrime(x, y, stars) {
    if (this.world.player.disguiseT > 0) return;   // disguise hides crimes
    const before = this.wanted;
    this.setWanted(Math.max(this.wanted, Math.min(5, this.wanted + stars)));
    if (this.wanted > before) this.flash(`WANTED ${this.wanted} star${this.wanted > 1 ? "s" : ""}`);
    // alert nearby peds
    for (const p of this.world.peds) p.hearCrime(x, y);
  },
  playerArmed() {
    const pl = this.world.player;
    return pl.weapon !== "fists" && (pl.clip[pl.weapon] > 0 || pl.ammo[pl.weapon] > 0);
  },
  busted() {
    const pl = this.world.player;
    const fine = Math.min(pl.money, 200);
    pl.money -= fine;
    this.setWanted(0);
    for (const c of this.world.cops) c.dead = true;
    this.respawnAt(CityMap.landmarks.police.x, CityMap.landmarks.police.y + 60);
    this.flash(`BUSTED! Fine: $${fine}`);
    pl.health = Math.max(40, pl.health);
  },
  onPlayerDeath() {
    this.deathT = 3;
    document.getElementById("wasted").classList.remove("hidden");
  },
  respawnAt(x, y) {
    const pl = this.world.player;
    pl.dead = false; pl.health = 100; pl.vx = pl.vy = 0; pl.flying = false;
    pl.inCar = null;
    pl.x = x; pl.y = y;
    this.cam.x = x; this.cam.y = y;
  },
  hospitalRespawn() {
    const pl = this.world.player;
    const fee = Math.min(pl.money, 300);
    pl.money -= fee;
    this.setWanted(0);
    for (const c of this.world.cops) c.dead = true;
    this.respawnAt(CityMap.landmarks.hospital.x, CityMap.landmarks.hospital.y + 60);
    document.getElementById("wasted").classList.add("hidden");
    this.flash(`Wasted. Hospital fee: $${fee}`);
    Save.save(this.world, true);
  },

  flash(s) {
    const el = document.getElementById("msg");
    el.textContent = s;
    el.classList.add("show");
    this.msgT = 3;
  },

  /* ---------------- main loop ---------------- */
  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    if (!this.lastFrame) this.lastFrame = t;
    let dt = (t - this.lastFrame) / 1000;
    this.lastFrame = t;
    // clamp dt (tab switch protection) & guard NaN
    dt = Math.min(dt, 0.05);
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    this.dt = dt;

    if (this.running && this.world) this.update(dt);
    this.render();
    this.updateHUD();
  },

  update(dt) {
    this.time += dt * 60;             // clock runs fast (in-game minutes)
    this.dayT = (this.time / (60 * 240)) % 1;  // full day = 4 real minutes

    const world = this.world;
    const pl = world.player;
    const input = this.readInput();

    if (this.deathT > 0) {
      this.deathT -= dt;
      if (this.deathT <= 0) this.hospitalRespawn();
      Physics.updateShake(dt);
      Particles.update(dt);
      return;
    }

    if (this.dialogueOpen || this.interiorOpen) {
      // world paused during menus (fair for the player)
      Physics.updateShake(dt);
      return;
    }

    // ---- player ----
    pl.update(dt, world, input);

    // ---- vehicles (AI + player's) ----
    for (const c of world.cars) {
      if (c.dead) continue;
      if (c.ai && !c.isPlayerCar) {
        if (c.ai.isPolice) Police.chaseUpdate(c, dt, world);
        else c.ai.update(dt, world);
      }
      c.update(dt, world);
    }

    // ---- peds ----
    for (const p of world.peds) {
      p.update(dt, world);
      if (!p.dead) Physics.carVsPed(pl.inCar || HIDDEN_CAR, p) ;
    }
    // cars vs peds (any moving car)
    for (const c of world.cars) {
      if (c.dead || c.speed < 40) continue;
      for (const p of world.peds) {
        if (!p.dead && Physics.carVsPed(c, p)) {
          world.crime(p.x, p.y, c.isPlayerCar ? 1 : 0);
          if (p.dead && c.isPlayerCar) this.onCrime(p.x, p.y, 1);
        }
      }
    }

    // ---- car vs car ----
    for (let i = 0; i < world.cars.length; i++) {
      for (let j = i + 1; j < world.cars.length; j++) {
        Physics.carVsCar(world.cars[i], world.cars[j]);
      }
    }
    // player car vs peds handled above; player on foot vs cars (get pushed)
    if (!pl.inCar) {
      for (const c of world.cars) {
        if (c.dead) continue;
        if (circleVsOBB(pl.x, pl.y, 8, c) && c.speed > 40) {
          Physics.carVsPed(c, pl);
        }
      }
    }

    // ---- cops ----
    for (const cop of world.cops) cop.update(dt, world);
    for (let i = world.cops.length - 1; i >= 0; i--) {
      const cop = world.cops[i];
      if (cop.dead && cop.deadT > 12) world.cops.splice(i, 1);
    }

    // ---- bullets ----
    for (let i = world.bullets.length - 1; i >= 0; i--) {
      const b = world.bullets[i];
      b.update(dt, world);
      if (b.dead) world.bullets.splice(i, 1);
    }

    // ---- pickups (collectibles) ----
    for (const p of world.pickups) {
      if (p.taken) continue;
      if (!pl.inCar && dist2(pl.x, pl.y, p.x, p.y) < 24 * 24) {
        p.taken = true; pl.collectibles++;
        pl.earn(120); AudioMan.pickup();
        this.fx.addText(p.x, p.y - 16, "COLLECTIBLE!", "#7fe08a");
      }
    }

    // ---- systems ----
    Police.update(dt, world);
    Population.update(dt, world);
    Missions.update(dt, world);
    Particles.update(dt);
    Skids.update(dt);
    Physics.updateShake(dt);

    // roadblock cleanup
    for (let i = world.roadblocks.length - 1; i >= 0; i--) {
      world.roadblocks[i].t -= dt;
      if (world.roadblocks[i].t <= 0) world.roadblocks.splice(i, 1);
    }

    // ---- camera: smooth follow with look-ahead & speed zoom ----
    const focus = pl.inCar ? pl.inCar : pl;
    const spd = pl.inCar ? pl.inCar.speed : Math.hypot(pl.vx, pl.vy);
    const lookAhead = Math.min(130, spd * 0.55);
    const tx = focus.x + Math.cos(focus.ang) * lookAhead * (pl.inCar ? 1 : 0.4);
    const ty = focus.y + Math.sin(focus.ang) * lookAhead * (pl.inCar ? 1 : 0.4);
    this.cam.x = lerp(this.cam.x, tx, dt * 4);
    this.cam.y = lerp(this.cam.y, ty, dt * 4);
    const targetZoom = pl.inCar ? 0.82 : 1.05;
    this.cam.zoom = lerp(this.cam.zoom, targetZoom * this.zoomFit(), dt * 2);

    // ---- fx texts ----
    for (let i = this.fx.texts.length - 1; i >= 0; i--) {
      const ft = this.fx.texts[i];
      ft.t -= dt; ft.y -= dt * 24;
      if (ft.t <= 0) this.fx.texts.splice(i, 1);
    }

    // ---- message timer ----
    if (this.msgT > 0) {
      this.msgT -= dt;
      if (this.msgT <= 0) document.getElementById("msg").classList.remove("show");
    }

    // ---- autosave ----
    this.autosaveT -= dt;
    if (this.autosaveT <= 0) { this.autosaveT = 30; Save.save(world, true); }
  },

  /** zoom out slightly on small screens so the view isn't claustrophobic */
  zoomFit() {
    const m = Math.min(this.viewW, this.viewH);
    return clamp(m / 720, 0.62, 1.15);
  },

  /* ---------------- rendering ---------------- */
  render() {
    const ctx = this.ctx;
    const W = this.viewW, H = this.viewH;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#0b0d10";
    ctx.fillRect(0, 0, W, H);
    if (!this.world) return;

    const cam = this.cam;
    const zoom = cam.zoom;
    // letterboxed logical view size
    const viewW = W / zoom, viewH = H / zoom;
    const view = {
      x: cam.x - viewW / 2 + Physics.shakeX,
      y: cam.y - viewH / 2 + Physics.shakeY,
      w: viewW, h: viewH
    };

    ctx.save();
    ctx.translate(W / 2 + Physics.shakeX, H / 2 + Physics.shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-cam.x, -cam.y);

    // 1. ground (prerendered) — draw only the visible slice
    const sx = clamp(view.x, 0, WORLD_W), sy = clamp(view.y, 0, WORLD_H);
    const sw = clamp(view.w, 0, WORLD_W - sx), sh = clamp(view.h, 0, WORLD_H - sy);
    if (sw > 0 && sh > 0) ctx.drawImage(CityMap.groundCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

    // 2. water shimmer
    CityMap.drawWater(ctx, view, this.time / 60);

    // 3. skid marks
    Skids.draw(ctx);

    // 4. pickups
    for (const p of this.world.pickups) {
      if (p.taken || p.x < view.x - 40 || p.x > view.x + view.w + 40 || p.y < view.y - 40 || p.y > view.y + view.h + 40) continue;
      const bob = Math.sin(this.time / 8 + p.x) * 3;
      ctx.fillStyle = "#f5d442";
      ctx.beginPath(); ctx.arc(p.x, p.y + bob, 7, 0, 7); ctx.fill();
      ctx.fillStyle = "#b8922f";
      ctx.font = "bold 9px Arial"; ctx.textAlign = "center";
      ctx.fillText("$", p.x, p.y + bob + 3);
    }

    // 5. collectible crates during cargo missions handled by markers (minimap)

    // 6. dead peds first (under everything)
    for (const p of this.world.peds) if (p.dead) p.draw(ctx);

    // 7. cars
    for (const c of this.world.cars) {
      if (c.x < view.x - 80 || c.x > view.x + view.w + 80 || c.y < view.y - 80 || c.y > view.y + view.h + 80) continue;
      c.draw(ctx);
    }

    // 8. cops + living peds
    for (const c of this.world.cops) if (!c.dead) c.draw(ctx);
    for (const p of this.world.peds) if (!p.dead) {
      if (p.x < view.x - 40 || p.x > view.x + view.w + 40 || p.y < view.y - 40 || p.y > view.y + view.h + 40) continue;
      p.draw(ctx);
    }

    // 9. player (on foot)
    const pl = this.world.player;
    if (!pl.inCar) pl.draw(ctx);

    // 10. buildings (over entities for pseudo-3D)
    CityMap.drawBuildings(ctx, view, cam);

    // 11. props on top (trees canopies over cars)
    CityMap.drawProps(ctx, view, this.time / 60);

    // 12. bullets & particles
    for (const b of this.world.bullets) b.draw(ctx);
    Particles.draw(ctx);

    // 13. mission marker (world space beacon)
    const mk = Missions.marker(this.world);
    if (mk) {
      const pulse = 1 + Math.sin(this.time / 10) * 0.2;
      ctx.strokeStyle = "rgba(245,212,66,0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(mk.x, mk.y, 16 * pulse, 0, 7); ctx.stroke();
      ctx.fillStyle = "rgba(245,212,66,0.9)";
      ctx.beginPath();
      ctx.moveTo(mk.x, mk.y - 34); ctx.lineTo(mk.x - 8, mk.y - 50); ctx.lineTo(mk.x + 8, mk.y - 50);
      ctx.closePath(); ctx.fill();
    }

    // 14. fx texts
    ctx.font = "bold 13px Arial"; ctx.textAlign = "center";
    for (const ft of this.fx.texts) {
      ctx.fillStyle = ft.c;
      ctx.globalAlpha = Math.min(1, ft.t);
      ctx.fillText(ft.s, ft.x, ft.y);
      ctx.globalAlpha = 1;
    }

    // 15. day/night lighting mask
    this.drawLighting(ctx, view);

    ctx.restore();

    // crosshair when armed
    if (!pl.inCar && pl.weapon !== "fists") {
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 1.5;
      const mx = this.mouse.x, my = this.mouse.y;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my); ctx.lineTo(mx - 3, my);
      ctx.moveTo(mx + 3, my); ctx.lineTo(mx + 8, my);
      ctx.moveTo(mx, my - 8); ctx.lineTo(mx, my - 3);
      ctx.moveTo(mx, my + 3); ctx.lineTo(mx, my + 8);
      ctx.stroke();
    }
  },

  /** night darkening + headlights + streetlight halos + heli spotlight */
  drawLighting(ctx, view) {
    // darkness curve: darkest at 0.0 (midnight), bright at 0.5 (noon)
    const t = this.dayT;
    let dark = 0;
    if (t < 0.22) dark = 1 - t / 0.22 * 1;           // dawn ramp
    else if (t < 0.5) dark = 0;
    else if (t < 0.75) dark = (t - 0.5) / 0.25;      // dusk ramp
    else dark = 1;
    dark = clamp(dark, 0, 0.82);

    if (dark > 0.02) {
      // darken scene
      ctx.fillStyle = `rgba(8,10,26,${dark})`;
      ctx.fillRect(view.x, view.y, view.w, view.h);
      // lights punch through using 'lighter'
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      // streetlights
      for (const p of CityMap.props) {
        if (p.kind !== "light") continue;
        if (p.x < view.x - 90 || p.x > view.x + view.w + 90 || p.y < view.y - 90 || p.y > view.y + view.h + 90) continue;
        const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 70);
        g.addColorStop(0, `rgba(255,220,140,${0.32 * dark})`);
        g.addColorStop(1, "rgba(255,220,140,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, 70, 0, 7); ctx.fill();
      }
      // headlights of moving cars
      for (const c of this.world.cars) {
        if (c.dead) continue;
        if (c.x < view.x - 140 || c.x > view.x + view.w + 140 || c.y < view.y - 140 || c.y > view.y + view.h + 140) continue;
        const fx = c.x + Math.cos(c.ang) * c.spec.len * 0.6;
        const fy = c.y + Math.sin(c.ang) * c.spec.len * 0.6;
        const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 110);
        g.addColorStop(0, `rgba(255,240,190,${0.30 * dark})`);
        g.addColorStop(1, "rgba(255,240,190,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.arc(fx, fy, 110, c.ang - 0.5, c.ang + 0.5);
        ctx.closePath(); ctx.fill();
      }
      // helicopter spotlight
      const h = this.world.heli;
      if (h) {
        const g = ctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, 130);
        g.addColorStop(0, "rgba(255,255,220,0.5)");
        g.addColorStop(1, "rgba(255,255,220,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(h.x, h.y, 130, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  },

  /* ---------------- HUD ---------------- */
  minimapCtx: null,
  updateHUD() {
    if (!this.world) return;
    const pl = this.world.player;

    document.getElementById("money").textContent = "$" + Math.floor(pl.money);
    // clock: dayT -> hh:mm
    const mins = Math.floor(this.dayT * 24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    document.getElementById("clock").textContent = `${hh}:${mm}`;
    const w = WEAPONS[pl.weapon];
    document.getElementById("weaponName").textContent = w.name;
    document.getElementById("ammo").textContent = w.melee ? "--"
      : `${pl.clip[pl.weapon]}/${pl.ammo[pl.weapon]}`;

    document.getElementById("healthFill").style.width = pl.health + "%";
    document.getElementById("armorFill").style.width = (pl.armor || 0) + "%";
    document.getElementById("staminaFill").style.width = pl.stamina + "%";

    // stars
    let stars = "";
    for (let i = 0; i < 5; i++) stars += `<span class="${i < this.wanted ? "on" : "off"}">★</span>`;
    document.getElementById("stars").innerHTML = stars;

    // objective text
    const obj = document.getElementById("objective");
    if (Missions.active) obj.textContent = Missions.active.objText || Missions.active.def.title;
    else if (Missions.currentIndex < MISSION_DEFS.length) obj.textContent = "Reach the mission giver near the GARAGE";
    else obj.textContent = "City is yours. Free roam.";

    // minimap
    if (!this.minimapCtx) this.minimapCtx = document.getElementById("minimap").getContext("2d");
    const mm = this.minimapCtx;
    const S = 176;
    const scale = S / WORLD_W;
    const zoomM = 3.2;  // minimap shows a window around the player
    const mw = S / zoomM;
    mm.clearRect(0, 0, S, S);
    mm.save();
    mm.beginPath(); mm.arc(S / 2, S / 2, S / 2 - 1, 0, 7); mm.clip();
    mm.fillStyle = "#0e1a12"; mm.fillRect(0, 0, S, S);
    const cxm = (pl.x * scale - S / 2 / zoomM * (3.2 / 3.2)) ;
    // draw the full prerendered minimap scaled so player is centered
    const srcSize = (S / zoomM) / scale;   // world px shown
    mm.drawImage(CityMap.minimapCanvas,
      (pl.x - srcSize / 2) / TILE, (pl.y - srcSize / 2) / TILE,
      srcSize / TILE, srcSize / TILE,
      0, 0, S, S);

    const toMM = (wx, wy) => [ (wx - pl.x) / srcSize * S + S / 2, (wy - pl.y) / srcSize * S + S / 2 ];
    // mission marker
    const mk = Missions.marker(this.world);
    if (mk) {
      const [mx, my] = toMM(mk.x, mk.y);
      mm.fillStyle = "#f5d442";
      mm.beginPath(); mm.arc(clamp(mx, 6, S - 6), clamp(my, 6, S - 6), 5, 0, 7); mm.fill();
    }
    // police cars (red dots)
    for (const c of this.world.cars) {
      if (c.dead || (c.kind !== "police" && c.kind !== "swat")) continue;
      const [cx2, cy2] = toMM(c.x, c.y);
      mm.fillStyle = "#ff5a4a";
      mm.fillRect(cx2 - 2, cy2 - 2, 4, 4);
    }
    // hospital & garage dots
    for (const [key, col] of [["hospital", "#fff"], ["garage", "#e8a040"], ["police", "#4a8aff"]]) {
      const lm = CityMap.landmarks[key];
      if (!lm) continue;
      const [lx, ly] = toMM(lm.x, lm.y);
      mm.fillStyle = col;
      mm.fillRect(lx - 2, ly - 2, 4, 4);
    }
    // player arrow
    mm.save();
    mm.translate(S / 2, S / 2);
    mm.rotate((pl.inCar ? pl.inCar.ang : pl.ang) + Math.PI / 2);
    mm.fillStyle = "#7fe08a";
    mm.beginPath(); mm.moveTo(0, -7); mm.lineTo(-5, 5); mm.lineTo(5, 5); mm.closePath(); mm.fill();
    mm.restore();
    mm.restore();
    // compass N
    mm.fillStyle = "rgba(255,255,255,0.7)";
    mm.font = "bold 10px Arial"; mm.textAlign = "center";
    mm.fillText("N", S / 2, 10);
  }
};

/* dummy OBB used to avoid null checks when player not in car */
const HIDDEN_CAR = { x: -99999, y: -99999, spec: { len: 0, wid: 0 }, vx: 0, vy: 0, ang: 0 };

/* ============================================================
   GO!
============================================================ */
window.addEventListener("load", () => Game.init());
