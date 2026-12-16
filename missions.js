/* ============================================================
   missions.js — VICE GRID
   8 story missions with dialogue, map markers, objectives and
   rewards. Save/load through localStorage (money, mission
   index, position, clock, weapons, collectibles).
============================================================ */
"use strict";

/* ============================================================
   MISSION DEFINITIONS
   Each mission: id, title, giver (npc spot), dialogue lines,
   setup(world) -> creates dynamic state, update(world, m, dt)
   -> returns "done" | null | "failed", reward.
============================================================ */
const MISSION_DEFS = [
  {
    id: 0, title: "Wheels of Fortune", reward: 500,
    brief: [
      ["Big Tony", "Hey kid. Need a driver — someone who doesn't ask questions. That's you."],
      ["Big Tony", "There's a car parked downtown. Bring it to my garage before the paint dries on someone else's deal."]
    ],
    setup(world, m) {
      // spawn target car in downtown
      m.car = new Vehicle(35 * TILE, 21 * TILE, 0, "sports", null);
      world.cars.push(m.car);
      m.goal = { x: CityMap.landmarks.garage.x, y: CityMap.landmarks.garage.y, r: 60 };
      return "Steal the sports car downtown and bring it to the garage.";
    },
    update(world, m) {
      if (!world.cars.includes(m.car) || m.car.dead) return "failed";
      if (world.player.inCar === m.car &&
          dist2(world.player.x, world.player.y, m.goal.x, m.goal.y) < m.goal.r * m.goal.r) {
        world.player.inCar = null;
        m.car.isPlayerCar = false;
        m.car.ai = null;
        world.player.x = m.goal.x + 40;
        world.player.y = m.goal.y + 40;
        return "done";
      }
      return null;
    }
  },
  {
    id: 1, title: "Pizza... and Politics", reward: 700,
    brief: [
      ["Big Tony", "Nice work. Now a soft job: deliver a package to the corner store. No shooting. Probably."]
    ],
    setup(world, m) {
      m.goal = { x: CityMap.landmarks.store.x, y: CityMap.landmarks.store.y, r: 50 };
      return "Deliver the package to the 24/7 store. Keep a low profile.";
    },
    update(world, m) {
      if (Game.wanted >= 2) return "failed";
      if (dist2(world.player.x, world.player.y, m.goal.x, m.goal.y) < m.goal.r * m.goal.r) return "done";
      return null;
    }
  },
  {
    id: 2, title: "Tail the Snitch", reward: 900,
    brief: [
      ["Big Tony", "A snitch is leaving town in a red sedan. Follow him — find out where he hides, then rearrange the hiding part."]
    ],
    setup(world, m) {
      // mark an existing sedan as target, or spawn one near the player
      let car = world.cars.find(c => c.kind === "sedan" && !c.dead && c !== world.player.inCar);
      if (!car) { car = new Vehicle(world.player.x + 200, world.player.y, 0, "sedan", null); car.ai = new TrafficAI(car); world.cars.push(car); }
      car.color = "#c23030";
      m.car = car;
      m.zone = null;
      return "Follow the red sedan without being spotted. Stay within 300m of it.";
    },
    update(world, m) {
      if (m.car.dead) return "failed";
      const d = Math.hypot(world.player.x - m.car.x, world.player.y - m.car.y);
      if (d > 340) { m.failT = (m.failT || 0) + Game.dt; if (m.failT > 4) return "failed"; }
      else m.failT = 0;
      if (!m.zone && d < 60) {
        m.zone = { x: m.car.x, y: m.car.y, r: 70 };
        Game.flash("He stopped. Finish it.");
      }
      if (m.zone) {
        // destination reached & car destroyed or player near zone long enough
        m.holdT = (m.holdT || 0) + Game.dt;
        if (m.holdT > 6 && dist2(world.player.x, world.player.y, m.zone.x, m.zone.y) < 120 * 120) return "done";
      }
      return null;
    }
  },
  {
    id: 3, title: "Heat Wave", reward: 1100,
    brief: [
      ["Fixer", "You made noise, friend. Lose the cops and stay lost. Do that, and the money keeps flowing."],
      ["Fixer", "Survive the heat for 60 seconds. Then we talk."]
    ],
    setup(world, m) {
      Game.setWanted(3);
      m.timer = 60;
      return "Evade the police for 60 seconds.";
    },
    update(world, m) {
      m.timer -= Game.dt;
      if (Game.wanted === 0) return "failed";
      if (m.timer <= 0) { Game.setWanted(0); return "done"; }
      return null;
    }
  },
  {
    id: 4, title: "Dockside Pickup", reward: 1300,
    brief: [
      ["Big Tony", "Crates came in at the industrial docks. Three of them. Collect all three before the union notices."]
    ],
    setup(world, m) {
      // 3 cargo crates in the industrial NE corner
      m.crates = [
        { x: 58 * TILE, y: 8 * TILE, got: false },
        { x: 64 * TILE, y: 14 * TILE, got: false },
        { x: 52 * TILE, y: 12 * TILE, got: false }
      ];
      return "Collect 3 cargo crates from the industrial zone.";
    },
    update(world, m) {
      let left = 0;
      for (const c of m.crates) {
        if (c.got) continue;
        if (dist2(world.player.x, world.player.y, c.x, c.y) < 50 * 50) { c.got = true; AudioMan.pickup(); }
        else left++;
      }
      m.objText = `Collect cargo crates (${3 - left}/3)`;
      if (left === 0) return "done";
      return null;
    }
  },
  {
    id: 5, title: "Special Delivery", reward: 1600,
    brief: [
      ["Big Tony", "Take that cargo... somewhere. Drive carefully — it's fragile. And by fragile I mean explosive."]
    ],
    setup(world, m) {
      m.goal = { x: CityMap.landmarks.garage.x, y: CityMap.landmarks.garage.y, r: 60 };
      m.fragility = 0.6;
      return "Deliver the fragile cargo to the garage. Damage ends the job.";
    },
    update(world, m) {
      const car = world.player.inCar;
      if (car && car.speed > 200) m.strain = (m.strain || 0) + Game.dt;
      if (m.strain > 6) return "failed";
      if (dist2(world.player.x, world.player.y, m.goal.x, m.goal.y) < m.goal.r * m.goal.r) return "done";
      return null;
    }
  },
  {
    id: 6, title: "Badge of Dishonor", reward: 2000,
    brief: [
      ["Fixer", "A detective is sniffing around. His patrol route is predictable. Send a message the whole precinct can read."]
    ],
    setup(world, m) {
      // mark a police car as the target
      const car = new Vehicle(world.player.x + 300, world.player.y, Math.PI, "police", null);
      car.ai = { isPolice: true };
      world.cars.push(car);
      m.car = car;
      return "Destroy the marked police car.";
    },
    update(world, m) {
      if (m.car.dead) return "done";
      if (!world.cars.includes(m.car)) return "failed";
      return null;
    }
  },
  {
    id: 7, title: "King of Vice Grid", reward: 5000,
    brief: [
      ["Big Tony", "Last job. The boss wants the city, and the city has a boss. Cause chaos, survive the storm, and the crown is yours."],
      ["Big Tony", "Bring everything you've got to the downtown plaza."]
    ],
    setup(world, m) {
      Game.setWanted(5);
      m.timer = 90;
      return "Survive 90 seconds at 5 stars, then reach the downtown plaza marker.";
    },
    update(world, m) {
      m.timer -= Game.dt;
      if (Game.wanted < 4) return "failed";
      if (m.timer <= 0) {
        const plaza = { x: 38 * TILE, y: 30 * TILE, r: 70 };
        m.goal = plaza;
        m.objText = "Return to the downtown plaza";
        if (dist2(world.player.x, world.player.y, plaza.x, plaza.y) < plaza.r * plaza.r) {
          Game.setWanted(0);
          return "done";
        }
      }
      return null;
    }
  }
];

/* ============================================================
   Mission manager
============================================================ */
const Missions = {
  active: null,        // current mission state or null
  currentIndex: 0,     // next mission to offer (story progression)
  markerT: 0,

  /** start dialogue for the next mission when player reaches giver */
  offerPoint() {
    // mission giver stands near the garage
    const g = CityMap.landmarks.garage;
    return { x: g.x - 60, y: g.y + 10, r: 55 };
  },

  start(world, index) {
    const def = MISSION_DEFS[index];
    if (!def) return;
    const state = {};
    const objText = def.setup(world, state) || def.title;
    Missions.active = { def, state, objText, t: 0 };
    Game.startDialogue(def.brief, () => {
      Game.flash("MISSION: " + def.title);
    });
  },

  update(dt, world) {
    // story progression: reach giver spot to launch the next mission
    if (!this.active && this.currentIndex < MISSION_DEFS.length) {
      const p = this.offerPoint();
      const pl = world.player;
      if (dist2(pl.x, pl.y, p.x, p.y) < p.r * p.r && !Game.dialogueOpen) {
        this.start(world, this.currentIndex);
      }
      this.objText = `Story mission "${MISSION_DEFS[this.currentIndex].title}" — go to the garage area (yellow marker)`;
    }

    // tick active mission
    if (this.active) {
      const m = this.active;
      m.t += dt;
      if (m.def.update) {
        const res = m.def.update(world, m.state);
        if (res === "done") {
          world.player.earn(m.def.reward);
          Game.flash(`MISSION PASSED! +$${m.def.reward}`);
          this.currentIndex++;
          this.active = null;
          Save.save(world, true);
        } else if (res === "failed") {
          Game.flash("MISSION FAILED");
          this.active = null;
        }
      }
    }
  },

  /** current objective marker for minimap/HUD */
  marker(world) {
    if (this.active) {
      const s = this.active.state;
      if (s.goal) return s.goal;
      if (s.car && !s.car.dead) return { x: s.car.x, y: s.car.y };
      if (s.crates) {
        for (const c of s.crates) if (!c.got) return c;
      }
      if (s.zone) return s.zone;
      return null;
    }
    const p = this.offerPoint();
    return { x: p.x, y: p.y };
  }
};

/* ============================================================
   Save system — localStorage
============================================================ */
const Save = {
  KEY: "vicegrid_save_v1",

  save(world, silent) {
    const pl = world.player;
    const data = {
      money: pl.money,
      health: pl.health,
      armor: pl.armor,
      x: pl.inCar ? pl.inCar.x : pl.x,
      y: pl.inCar ? pl.inCar.y : pl.y,
      weapon: pl.weapon,
      ammo: pl.ammo,
      clip: pl.clip,
      medkits: pl.medkits,
      collectibles: pl.collectibles,
      outfit: pl.outfit,
      missionIndex: Missions.currentIndex,
      time: Game.time,
      dayT: Game.dayT
    };
    try {
      localStorage.setItem(this.KEY, JSON.stringify(data));
      if (!silent) Game.flash("Game saved");
    } catch (e) { console.warn("save failed", e); }
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  },

  clear() {
    try { localStorage.removeItem(this.KEY); } catch (e) {}
  }
};

/* ============================================================
   Collectibles (hidden packages) — 20 spread across the city
============================================================ */
function spawnCollectibles(world) {
  const r2 = mulberry32(99);
  world.pickups = [];
  for (let i = 0; i < 20; i++) {
    let x, y, ok = false, guard = 0;
    while (!ok && guard++ < 50) {
      x = Math.floor(r2() * MAPW) * TILE + 16;
      y = Math.floor(r2() * MAPH) * TILE + 16;
      const t = CityMap.type(Math.floor(x / TILE), Math.floor(y / TILE));
      ok = t === T.SIDEWALK || t === T.GRASS || t === T.PLAZA || t === T.DIRT;
    }
    world.pickups.push({ x, y, taken: false });
  }
}
