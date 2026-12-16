/* ============================================================
   map.js — VICE GRID
   Procedural city: 80x80 tiles, 32 px per tile (2560x2560 px).
   Layout: a strict grid of 6x6-tile blocks separated by
   2-tile-wide roads (one lane each direction, right-hand
   traffic). Districts: downtown (NE-center), residential,
   industrial (north-east), park (south-west). An east-west
   river with 3 bridges (2 road, 1 pedestrian) cuts the map.

   Exports (global `CityMap`):
     - tiles / solid checks / LOS raycast
     - prerendered ground layer + minimap
     - dynamic draw: buildings (pseudo-3D), props, water shimmer
     - traffic helpers: lane direction, road spawns, signals
     - ped sidewalk loops + crosswalk graph
     - doors -> interiors, landmarks positions
============================================================ */
"use strict";

/* ---------------- constants ---------------- */
const TILE = 32;
const MAPW = 80, MAPH = 80;                 // tiles
const WORLD_W = MAPW * TILE, WORLD_H = MAPH * TILE;

// tile types
const T = { ROAD: 0, SIDEWALK: 1, BUILDING: 2, GRASS: 3, WATER: 4, PLAZA: 5, BRIDGE: 6, DIRT: 7 };

// districts
const D = { DOWNTOWN: 0, RESIDENTIAL: 1, INDUSTRIAL: 2, PARK: 3 };

/* deterministic RNG so the city is identical every load */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(1337);
const rnd  = (a, b) => a + rng() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

const CityMap = {
  tiles: new Uint8Array(MAPW * MAPH),   // base type per tile
  crosswalk: new Uint8Array(MAPW * MAPH), // crosswalk flag per tile
  district: new Uint8Array(MAPW * MAPH),
  buildings: [],      // {tx,ty,tw,th,style,ht,color,roofC}
  props: [],          // trees, lights, containers, hydrants, benches...
  doors: [],          // {tx,ty,id,name} -> INTERIORS[id]
  parkingSpots: [],   // {x,y,ang} px coords for parked cars
  landmarks: {},
  riverRows: { a: 44, b: 47 },
  groundCanvas: null,
  minimapCanvas: null,

  /* ---------------- index helpers ---------------- */
  idx(tx, ty) { return ty * MAPW + tx; },
  inMap(tx, ty) { return tx >= 0 && ty >= 0 && tx < MAPW && ty < MAPH; },
  type(tx, ty) { return this.inMap(tx, ty) ? this.tiles[this.idx(tx, ty)] : T.BUILDING; },
  /** solid = blocks walking/driving. Water is solid unless BRIDGE. */
  solidTile(tx, ty) {
    if (!this.inMap(tx, ty)) return true;
    const t = this.tiles[this.idx(tx, ty)];
    return t === T.BUILDING || t === T.WATER;
  },
  solidAtPx(px, py) { return this.solidTile(Math.floor(px / TILE), Math.floor(py / TILE)); },
  isRoad(tx, ty) { const t = this.type(tx, ty); return t === T.ROAD || t === T.BRIDGE; },

  /* ============================================================
     CITY GENERATION
  ============================================================ */
  generate() {
    rng = mulberry32(1337);
    const { a: RA, b: RB } = this.riverRows;

    // ---- 1. base tiles: road grid + block fill ----
    for (let ty = 0; ty < MAPH; ty++) {
      for (let tx = 0; tx < MAPW; tx++) {
        const i = this.idx(tx, ty);
        const roadCol = tx % 8 < 2, roadRow = ty % 8 < 2;
        // river overwrites everything between RA..RB (except bridges later)
        if (ty >= RA && ty <= RB) { this.tiles[i] = T.WATER; continue; }
        if (roadCol || roadRow) this.tiles[i] = T.ROAD;
        else this.tiles[i] = T.SIDEWALK;

        // district by block id
        const bi = Math.floor(tx / 8), bj = Math.floor(ty / 8);
        this.district[i] = this.blockDistrict(bi, bj);
      }
    }

    // ---- 2. bridges over the river ----
    // road bridges at vertical road bands starting col 16 and 40,
    // pedestrian bridge at col 28 (walkway only, no lane).
    this.makeBridge(16, RA, RB, false);
    this.makeBridge(40, RA, RB, false);
    this.makeBridge(28, RA, RB, true);

    // ---- 3. blocks content ----
    for (let bj = 0; bj < 10; bj++) {
      for (let bi = 0; bi < 10; bi++) {
        this.buildBlock(bi, bj);
      }
    }

    // ---- 4. crosswalks around every intersection ----
    for (let bj = 0; bj < 10; bj++) {
      for (let bi = 0; bi < 10; bi++) {
        const c0 = bi * 8, r0 = bj * 8; // intersection top-left tile
        this.crossAt(c0, r0 - 1); this.crossAt(c0 + 1, r0 - 1);
        this.crossAt(c0, r0 + 2); this.crossAt(c0 + 1, r0 + 2);
        this.crossAt(c0 - 1, r0); this.crossAt(c0 - 1, r0 + 1);
        this.crossAt(c0 + 2, r0); this.crossAt(c0 + 2, r0 + 1);
      }
    }

    // ---- 5. street lights along roads, trees in park/residential ----
    this.scatterProps();

    // ---- 6. prerender static layers ----
    this.prerenderGround();
    this.prerenderMinimap();
  },

  blockDistrict(bi, bj) {
    if (bj === 0 && bi >= 5) return D.INDUSTRIAL;         // north-east: factories
    if (bi >= 3 && bi <= 6 && bj >= 2 && bj <= 4) return D.DOWNTOWN;
    if (bi <= 3 && bj >= 7) return D.PARK;                // south-west park zone
    return D.RESIDENTIAL;
  },

  /** carve a bridge: road band cols [tx,tx+1] over river rows */
  makeBridge(tx, ra, rb, pedestrian) {
    for (let ty = ra; ty <= rb; ty++) {
      for (let c = tx; c < tx + 2; c++) {
        this.tiles[this.idx(c, ty)] = pedestrian ? T.BRIDGE : T.BRIDGE;
      }
      // railings visually via props
      this.props.push({ kind: pedestrian ? "rail" : "rail", x: tx * TILE - 6, y: ty * TILE + 16, w: 6, h: TILE });
      this.props.push({ kind: "rail", x: (tx + 2) * TILE, y: ty * TILE + 16, w: 6, h: TILE });
    }
    if (pedestrian) {
      // widen a touch: small promenade pads on both banks
      this.tiles[this.idx(tx, ra - 1)] = T.SIDEWALK;
      this.tiles[this.idx(tx + 1, ra - 1)] = T.SIDEWALK;
      this.tiles[this.idx(tx, rb + 1)] = T.SIDEWALK;
      this.tiles[this.idx(tx + 1, rb + 1)] = T.SIDEWALK;
    }
  },

  crossAt(tx, ty) {
    if (this.inMap(tx, ty) && this.isRoad(tx, ty)) this.crosswalk[this.idx(tx, ty)] = 1;
  },

  /* ------------------------------------------------------------
     Fill one 6x6 block (tiles bi*8+2 .. bi*8+7) with content.
  ------------------------------------------------------------ */
  buildBlock(bi, bj) {
    const bx = bi * 8 + 2, by = bj * 8 + 2;      // block top-left tile
    const dist = this.blockDistrict(bi, bj);
    const setT = (x, y, t) => { if (this.inMap(x, y)) this.tiles[this.idx(x, y)] = t; };

    // sidewalks ring the block (perimeter of the 6x6)
    for (let x = bx; x < bx + 6; x++) for (let y = by; y < by + 6; y++) {
      const edge = (x === bx || x === bx + 5 || y === by || y === by + 5);
      if (this.tiles[this.idx(x, y)] !== T.WATER) setT(x, y, edge ? T.SIDEWALK : T.DIRT);
    }
    // interior 4x4 = ix..ix+3
    const ix = bx + 1, iy = by + 1;

    // ------- landmark override table -------
    const L = this.landmarks;
    const landmarkAt = { "5,2": "police", "3,5": "hospital", "6,7": "garage",
                         "4,4": "gunshop", "2,7": "clothes", "6,4": "store" };
    const lm = landmarkAt[bi + "," + bj];
    if (lm) { this.buildLandmark(ix, iy, lm, bi, bj); return; }

    // gas stations on three chosen blocks (canopy on sidewalk corner)
    const gas = { "2,2": 0, "7,5": 1, "4,8": 2 }[bi + "," + bj];
    if (gas !== undefined) {
      L.gas = L.gas || [];
      L.gas.push({ x: (bx + 3) * TILE, y: (by + 3) * TILE, tx: bx + 3, ty: by + 3 });
      this.props.push({ kind: "canopy", x: (bx + 3) * TILE, y: (by + 3) * TILE });
      // small kiosk building
      this.addBuilding(ix, iy + 2, 2, 2, "shop", (bx + 2) * TILE, (by + 3) * TILE, "gas" + gas);
      for (let x = ix; x < ix + 2; x++) for (let y = iy; y < iy + 2; y++) setT(x, y, T.PLAZA);
      return;
    }

    switch (dist) {
      case D.DOWNTOWN: {
        if (rng() < 0.22) {
          // plaza block: open stone with fountain
          for (let x = ix; x < ix + 4; x++) for (let y = iy; y < iy + 4; y++) setT(x, y, T.PLAZA);
          this.props.push({ kind: "fountain", x: (bx + 3) * TILE, y: (by + 3) * TILE });
          this.props.push({ kind: "bench", x: (bx + 2) * TILE + 10, y: (by + 2) * TILE });
          this.props.push({ kind: "bench", x: (bx + 4) * TILE - 10, y: (by + 4) * TILE });
        } else {
          // 1-2 tall glass buildings
          this.addBuilding(ix, iy, 4, 2, "glass", (bx + 3) * TILE, (by + 2) * TILE, null, rnd(3, 5));
          this.addBuilding(ix, iy + 2, 4, 2, "glass", (bx + 3) * TILE, (by + 4) * TILE, null, rnd(2, 4));
        }
        break;
      }
      case D.INDUSTRIAL: {
        // warehouses + fenced yard + containers
        this.addBuilding(ix, iy, 4, 2, "warehouse", (bx + 3) * TILE, (by + 2) * TILE);
        const n = rndi(2, 4);
        for (let k = 0; k < n; k++) {
          const cx = (bx + rnd(1.2, 4.5)) * TILE, cy = (by + 4.4) * TILE + k * 26;
          this.props.push({ kind: "container", x: cx, y: cy, w: 46, h: 18, solid: true,
                            hue: pick([0, 30, 120, 200]) });
        }
        break;
      }
      case D.PARK: {
        for (let x = ix; x < ix + 4; x++) for (let y = iy; y < iy + 4; y++) setT(x, y, T.GRASS);
        // paths: cross of DIRT through the block
        for (let k = 0; k < 4; k++) { setT(ix + k, iy + 1, T.DIRT); setT(ix + 1, iy + k, T.DIRT); }
        for (let k = 0; k < 8; k++) {
          this.props.push({ kind: "tree", x: (bx + rnd(1.3, 4.7)) * TILE, y: (by + rnd(1.3, 4.7)) * TILE,
                            r: rnd(10, 15), solid: true });
        }
        if (rng() < 0.5) this.props.push({ kind: "bench", x: (bx + 3) * TILE, y: (by + 2) * TILE });
        break;
      }
      default: { // RESIDENTIAL: four 2x2 houses with yards
        for (let hy = 0; hy < 2; hy++) for (let hx = 0; hx < 2; hx++) {
          if (rng() < 0.15) {
            // empty yard with a tree and parked-car spot
            const px = (bx + 2 + hx * 2) * TILE, py = (by + 2 + hy * 2) * TILE;
            this.props.push({ kind: "tree", x: px + 20, y: py + 20, r: 12, solid: true });
            this.parkingSpots.push({ x: px + 30, y: py + 16, ang: 0 });
          } else {
            this.addBuilding(ix + hx * 2, iy + hy * 2, 2, 2, "house",
                             (bx + 2 + hx * 2) * TILE, (by + 2 + hy * 2) * TILE);
          }
        }
        // driveway parking spot on the block edge
        if (rng() < 0.6) this.parkingSpots.push({ x: (bx + 5) * TILE, y: (by + 1) * TILE, ang: Math.PI / 2 });
        break;
      }
    }
  },

  /** add a building rect (tile units) with a style + pseudo-height */
  addBuilding(tx, ty, tw, th, style, doorX, doorY, doorId, ht) {
    const palette = {
      house:     ["#b8595a", "#7d9c6a", "#9a7f62", "#6f8b9c"],
      glass:     ["#3d6d8f", "#2f5a78", "#4a7f96"],
      warehouse: ["#8a7f6d", "#77705f", "#9c8f76"],
      shop:      ["#c2903f", "#3f7ec2", "#57a05a"]
    };
    const colors = palette[style] || palette.house;
    const b = {
      tx, ty, tw, th, style,
      ht: ht || (style === "house" ? 1 : style === "warehouse" ? 1.4 : 2),
      color: pick(colors),
      roofC: null
    };
    b.roofC = shade(b.color, -28);
    this.buildings.push(b);
    // mark tiles solid
    for (let x = tx; x < tx + tw; x++) for (let y = ty; y < ty + th; y++) {
      if (this.inMap(x, y) && this.tiles[this.idx(x, y)] !== T.WATER) this.tiles[this.idx(x, y)] = T.BUILDING;
    }
    // door on the south edge sidewalk
    if (doorId) {
      const dtx = Math.floor(doorX / TILE), dty = Math.floor(doorY / TILE) + th;
      this.doors.push({ tx: dtx, ty: dty, id: doorId, x: dtx * TILE + 16, y: dty * TILE + 16 });
    }
    return b;
  },

  /** landmarks: special buildings with doors/signs */
  buildLandmark(ix, iy, kind, bi, bj) {
    const bx = bi * 8 + 2, by = bj * 8 + 2;
    const cfg = {
      police:   { name: "police",   label: "POLICE",   color: "#2e4f8f" },
      hospital: { name: "hospital", label: "HOSPITAL", color: "#d8d8d8" },
      garage:   { name: "garage",   label: "GARAGE",   color: "#8f6a2e" },
      gunshop:  { name: "gun",      label: "AMMO STORE", color: "#7a2f2f" },
      clothes:  { name: "clothes",  label: "THREADS",  color: "#4f2f7a" },
      store:    { name: "store",    label: "24/7",     color: "#2f7a4f" }
    }[kind];
    const b = this.addBuilding(ix, iy, 4, 2, "shop", (bx + 3) * TILE, (by + 2) * TILE, cfg.name);
    b.color = cfg.color; b.roofC = shade(cfg.color, -30); b.sign = cfg.label;
    this.landmarks[kind] = { x: (bx + 3) * TILE, y: (by + 2) * TILE + 2 * TILE + 24, tx: bx + 3, ty: by + 3 };
    // parking spot next to it
    this.parkingSpots.push({ x: (bx + 1.2) * TILE, y: (by + 2.6) * TILE, ang: Math.PI / 2 });
  },

  scatterProps() {
    // street lights at block corners (every intersection)
    for (let bj = 0; bj < 10; bj++) for (let bi = 0; bi < 10; bi++) {
      const px = (bi * 8 + 1.6) * TILE, py = (bj * 8 + 1.6) * TILE;
      this.props.push({ kind: "light", x: px, y: py });
    }
    // hydrants + extra trees on residential sidewalks
    for (let k = 0; k < 40; k++) {
      const bi = rndi(0, 9), bj = rndi(0, 9);
      if (this.blockDistrict(bi, bj) !== D.RESIDENTIAL) continue;
      this.props.push({ kind: "hydrant", x: (bi * 8 + 2.5 + rndi(0, 3)) * TILE, y: (bj * 8 + 2) * TILE });
    }
    for (let k = 0; k < 50; k++) {
      const bi = rndi(0, 9), bj = rndi(0, 9);
      const d = this.blockDistrict(bi, bj);
      if (d !== D.RESIDENTIAL && d !== D.INDUSTRIAL) continue;
      this.props.push({ kind: "tree", x: (bi * 8 + 2 + rnd(0.2, 0.8)) * TILE,
                        y: (bj * 8 + 2 + rnd(0.2, 0.8)) * TILE, r: rnd(9, 13), solid: true });
    }
  },

  /* ============================================================
     TRAFFIC HELPERS
  ============================================================ */
  /** Right-hand traffic:
      horizontal road bands (rows r0,r0+1): r0 lane -> WEST(-1), r0+1 -> EAST(+1)
      vertical road bands  (cols c0,c0+1): c0 lane -> SOUTH(+1), c0+1 -> NORTH(-1) */
  laneDirAt(px, py) {
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    const vert = tx % 8 < 2, horiz = ty % 8 < 2;
    if (vert && !horiz) return { x: 0, y: (tx % 8 === 0) ? 1 : -1 };         // N-S lane
    if (horiz && !vert) return { x: (ty % 8 === 0) ? -1 : 1, y: 0 };         // E-W lane
    return null; // intersection: no fixed direction
  },
  isIntersection(px, py) {
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    return tx % 8 < 2 && ty % 8 < 2;
  },
  /** lane center pixel for the given road band */
  laneCenterH(row) { return row * TILE + TILE / 2; },
  laneCenterV(col) { return col * TILE + TILE / 2; },

  /** random road point on a lane, facing the lane direction */
  randomRoadSpawn() {
    for (let tries = 0; tries < 50; tries++) {
      const horiz = rng() < 0.5;
      if (horiz) {
        const band = rndi(0, 9) * 8, lane = band + (rng() < 0.5 ? 0 : 1);
        const dir = lane === band ? -1 : 1;
        const x = rnd(2, MAPW - 2) * TILE;
        const p = { x, y: this.laneCenterH(lane), ang: dir === 1 ? 0 : Math.PI, dir: { x: dir, y: 0 } };
        if (this.type(Math.floor(x / TILE), lane) === T.ROAD) return p;
      } else {
        const band = rndi(0, 9) * 8, lane = band + (rng() < 0.5 ? 0 : 1);
        const dir = lane === band ? 1 : -1;
        const y = rnd(2, MAPH - 2) * TILE;
        const p = { x: this.laneCenterV(lane), y, ang: dir === 1 ? Math.PI / 2 : -Math.PI / 2, dir: { x: 0, y: dir } };
        if (this.type(band, Math.floor(y / TILE)) === T.ROAD) return p;
      }
    }
    return { x: 200, y: 200, ang: 0, dir: { x: 1, y: 0 } };
  },

  /** 4-phase traffic signals. Global cycle of 16 s. */
  signalState(time) {
    const t = time % 16;
    if (t < 7)  return { ns: "green", ew: "red" };
    if (t < 8)  return { ns: "yellow", ew: "red" };
    if (t < 15) return { ns: "red", ew: "green" };
    return { ns: "red", ew: "yellow" };
  },

  /** is the crosswalk active for pedestrians at this tile? */
  isCrosswalk(tx, ty) {
    return this.inMap(tx, ty) && this.crosswalk[this.idx(tx, ty)] === 1;
  },

  /* ============================================================
     COLLISION / RAYCAST
  ============================================================ */
  /** Bresenham-ish tile raycast: true if clear line of sight */
  los(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist / (TILE * 0.5));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.solidAtPx(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  },

  /* ============================================================
     PRERENDER: ground layer (everything under cars)
  ============================================================ */
  prerenderGround() {
    const cv = document.createElement("canvas");
    cv.width = WORLD_W; cv.height = WORLD_H;
    const g = cv.getContext("2d");

    for (let ty = 0; ty < MAPH; ty++) {
      for (let tx = 0; tx < MAPW; tx++) {
        const t = this.tiles[this.idx(tx, ty)];
        const x = tx * TILE, y = ty * TILE;
        switch (t) {
          case T.ROAD: {
            g.fillStyle = "#33363b"; g.fillRect(x, y, TILE, TILE);
            // asphalt noise
            if ((tx * 7 + ty * 13) % 5 === 0) { g.fillStyle = "rgba(255,255,255,0.02)"; g.fillRect(x + 4, y + 8, 20, 3); }
            // lane markings: dashed centerline between the two lanes
            const vert = tx % 8 < 2, horiz = ty % 8 < 2;
            g.fillStyle = "#b8a33c";
            if (vert && !horiz && ty % 8 !== 1) {
              if ((ty % 4) < 2) g.fillRect(x + TILE / 2 - 2, y, 4, TILE);
            } else if (horiz && !vert && tx % 8 !== 1) {
              if ((tx % 4) < 2) g.fillRect(x, y + TILE / 2 - 2, TILE, 4);
            }
            // crosswalk stripes
            if (this.crosswalk[this.idx(tx, ty)]) {
              g.fillStyle = "rgba(230,230,230,0.85)";
              if (ty % 8 < 2) for (let s = 0; s < 4; s++) g.fillRect(x + 3 + s * 8, y + 4, 4, 24);
              else            for (let s = 0; s < 4; s++) g.fillRect(x + 4, y + 3 + s * 8, 24, 4);
            }
            break;
          }
          case T.BRIDGE: {
            g.fillStyle = "#4a4a50"; g.fillRect(x, y, TILE, TILE);
            g.fillStyle = "#5c5c64"; g.fillRect(x, y, TILE, 4); g.fillRect(x, y + TILE - 4, TILE, 4);
            break;
          }
          case T.SIDEWALK: {
            g.fillStyle = "#9a9aa0"; g.fillRect(x, y, TILE, TILE);
            g.strokeStyle = "rgba(0,0,0,0.12)"; g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
            break;
          }
          case T.GRASS: {
            g.fillStyle = (tx + ty) % 2 ? "#4f8a43" : "#548f47"; g.fillRect(x, y, TILE, TILE);
            break;
          }
          case T.WATER: {
            g.fillStyle = "#2d5a7a"; g.fillRect(x, y, TILE, TILE);
            break;
          }
          case T.PLAZA: {
            g.fillStyle = "#a8a49c"; g.fillRect(x, y, TILE, TILE);
            g.strokeStyle = "rgba(0,0,0,0.08)"; g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
            break;
          }
          case T.DIRT: {
            g.fillStyle = "#7d8a6a"; g.fillRect(x, y, TILE, TILE);
            break;
          }
          case T.BUILDING: {
            // under-building ground (mostly hidden)
            g.fillStyle = "#6f6a60"; g.fillRect(x, y, TILE, TILE);
            break;
          }
        }
      }
    }
    // river banks: darker edge + pedestrian bridge deck hint
    g.fillStyle = "rgba(20,40,60,0.35)";
    g.fillRect(0, this.riverRows.a * TILE, WORLD_W, 6);
    g.fillRect(0, (this.riverRows.b + 1) * TILE - 6, WORLD_W, 6);

    this.groundCanvas = cv;
  },

  prerenderMinimap() {
    const cv = document.createElement("canvas");
    cv.width = 256; cv.height = 256;
    const g = cv.getContext("2d");
    const s = 256 / MAPW;
    for (let ty = 0; ty < MAPH; ty++) {
      for (let tx = 0; tx < MAPW; tx++) {
        const t = this.tiles[this.idx(tx, ty)];
        let c = "#222";
        if (t === T.ROAD || t === T.BRIDGE) c = "#55585e";
        else if (t === T.SIDEWALK) c = "#7e7e84";
        else if (t === T.BUILDING) {
          const dist = this.district[this.idx(tx, ty)];
          c = dist === D.DOWNTOWN ? "#8fa8c0" : dist === D.INDUSTRIAL ? "#8a7a5c" : "#6e6a62";
        }
        else if (t === T.WATER) c = "#2d5a7a";
        else if (t === T.GRASS || t === T.DIRT) c = "#4f8a43";
        else if (t === T.PLAZA) c = "#a8a49c";
        g.fillStyle = c;
        g.fillRect(tx * s, ty * s, s + 0.5, s + 0.5);
      }
    }
    this.minimapCanvas = cv;
  },

  /* ============================================================
     DYNAMIC DRAW (per frame, culled to viewport)
  ============================================================ */

  /** animated water shimmer over the prerendered ground */
  drawWater(ctx, view, time) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.w, view.h);
    ctx.clip();
    ctx.translate(-view.x, -view.y);
    ctx.fillStyle = "rgba(180,220,255,0.10)";
    const y0 = this.riverRows.a * TILE, y1 = (this.riverRows.b + 1) * TILE;
    for (let x = 0; x < WORLD_W; x += 90) {
      const off = Math.sin(time * 1.2 + x * 0.02) * 8;
      ctx.fillRect(x + off, y0 + 14, 44, 3);
      ctx.fillRect(x + 45 - off, y1 - 22, 40, 3);
    }
    ctx.restore();
  },

  /** buildings with camera-relative pseudo-3D extrusion, drawn back-to-front */
  drawBuildings(ctx, view, cam) {
    const list = this.buildings;
    const vis = [];
    for (const b of list) {
      const bx = b.tx * TILE, by = b.ty * TILE, bw = b.tw * TILE, bh = b.th * TILE;
      if (bx + bw < view.x - 80 || bx > view.x + view.w + 80 ||
          by + bh < view.y - 80 || by > view.y + view.h + 80) continue;
      vis.push(b);
    }
    vis.sort((a, c) => (a.ty + a.th) - (c.ty + c.th));

    for (const b of vis) {
      const bx = b.tx * TILE, by = b.ty * TILE, bw = b.tw * TILE, bh = b.th * TILE;
      const cx = bx + bw / 2, cy = by + bh / 2;
      // roof offset grows with distance from camera center -> parallax
      const px = (cx - cam.x) * 0.028 * b.ht;
      const py = (cy - cam.y) * 0.028 * b.ht;
      const roofX = bx + px, roofY = by + py;

      // ground shadow
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(bx + 5, by + 7, bw, bh);

      // walls (base rect between base and roof edges)
      ctx.fillStyle = shade(b.color, -46);
      ctx.beginPath();
      // base rect -> roof rect outline as one filled path (4 side quads)
      ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx, by + bh); ctx.closePath();
      ctx.moveTo(roofX, roofY); ctx.lineTo(roofX + bw, roofY); ctx.lineTo(roofX + bw, roofY + bh); ctx.lineTo(roofX, roofY + bh); ctx.closePath();
      ctx.fill();
      // wall quads (approximate: fill base-to-roof with even-odd trick)
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = shade(b.color, -46);
      ctx.beginPath();
      ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.lineTo(roofX + bw, roofY); ctx.lineTo(roofX, roofY); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(roofX + bw, roofY + bh); ctx.lineTo(roofX, roofY + bh); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(bx, by); ctx.lineTo(bx, by + bh); ctx.lineTo(roofX, roofY + bh); ctx.lineTo(roofX, roofY); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(bx + bw, by); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(roofX + bw, roofY + bh); ctx.lineTo(roofX + bw, roofY); ctx.closePath(); ctx.fill();
      ctx.restore();

      // roof
      ctx.fillStyle = b.color;
      ctx.fillRect(roofX, roofY, bw, bh);
      ctx.fillStyle = b.roofC;
      ctx.fillRect(roofX + 4, roofY + 4, bw - 8, bh - 8);
      // roof details
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      if (b.style === "glass") {
        for (let gx = roofX + 6; gx < roofX + bw - 10; gx += 14)
          for (let gy = roofY + 6; gy < roofY + bh - 10; gy += 14)
            ctx.fillRect(gx, gy, 8, 8);
      } else if (b.style === "warehouse") {
        ctx.fillRect(roofX + 8, roofY + bh / 2 - 5, bw - 16, 10);
      } else if (b.sign) {
        ctx.fillStyle = "#f5e0a0";
        ctx.font = "bold 13px Arial"; ctx.textAlign = "center";
        ctx.fillText(b.sign, roofX + bw / 2, roofY + bh / 2 + 4);
      }
    }
  },

  /** props: trees, lights, containers, benches... culled */
  drawProps(ctx, view, time) {
    for (const p of this.props) {
      if (p.x < view.x - 60 || p.x > view.x + view.w + 60 ||
          p.y < view.y - 60 || p.y > view.y + view.h + 60) continue;
      switch (p.kind) {
        case "tree": {
          ctx.fillStyle = "rgba(0,0,0,0.3)";
          ctx.beginPath(); ctx.arc(p.x + 4, p.y + 5, p.r, 0, 7); ctx.fill();
          ctx.fillStyle = "#2f6a2c";
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
          ctx.fillStyle = "#3f8a3a";
          ctx.beginPath(); ctx.arc(p.x - p.r * 0.25, p.y - p.r * 0.25, p.r * 0.62, 0, 7); ctx.fill();
          break;
        }
        case "light": {
          ctx.fillStyle = "rgba(0,0,0,0.3)";
          ctx.beginPath(); ctx.arc(p.x + 3, p.y + 4, 4, 0, 7); ctx.fill();
          ctx.fillStyle = "#4a4a50";
          ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 7); ctx.fill();
          ctx.fillStyle = "#d8d0a0";
          ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 7); ctx.fill();
          break;
        }
        case "hydrant": {
          ctx.fillStyle = "#b03a2e";
          ctx.fillRect(p.x - 3, p.y - 5, 6, 10);
          ctx.fillRect(p.x - 5, p.y - 2, 10, 3);
          break;
        }
        case "bench": {
          ctx.fillStyle = "rgba(0,0,0,0.25)"; ctx.fillRect(p.x - 14 + 3, p.y - 4 + 4, 28, 8);
          ctx.fillStyle = "#7a5a34"; ctx.fillRect(p.x - 14, p.y - 4, 28, 8);
          break;
        }
        case "fountain": {
          ctx.fillStyle = "rgba(0,0,0,0.2)";
          ctx.beginPath(); ctx.arc(p.x + 4, p.y + 4, 26, 0, 7); ctx.fill();
          ctx.fillStyle = "#8a8a90"; ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, 7); ctx.fill();
          ctx.fillStyle = "#4a8ab0"; ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, 7); ctx.fill();
          ctx.fillStyle = "rgba(220,240,255,0.7)";
          ctx.beginPath(); ctx.arc(p.x + Math.sin(time * 2) * 4, p.y + Math.cos(time * 2.4) * 4, 3, 0, 7); ctx.fill();
          break;
        }
        case "container": {
          ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(p.x + 4, p.y + 5, p.w, p.h);
          ctx.fillStyle = `hsl(${p.hue},45%,42%)`; ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.fillStyle = `hsl(${p.hue},45%,30%)`;
          for (let s = 4; s < p.w - 4; s += 8) ctx.fillRect(p.x + s, p.y + 3, 3, p.h - 6);
          break;
        }
        case "canopy": {
          ctx.fillStyle = "rgba(0,0,0,0.25)";
          ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 6, 44, 30, 0, 0, 7); ctx.fill();
          ctx.fillStyle = "#c23a2e"; ctx.fillRect(p.x - 44, p.y - 22, 88, 44);
          ctx.fillStyle = "#e8e8e8"; ctx.fillRect(p.x - 40, p.y - 18, 80, 14);
          ctx.fillStyle = "#20242a"; ctx.font = "bold 11px Arial"; ctx.textAlign = "center";
          ctx.fillText("GAS", p.x, p.y - 7);
          ctx.fillStyle = "rgba(255,255,255,0.15)";
          ctx.fillRect(p.x - 44, p.y + 8, 88, 14);
          break;
        }
        case "rail": {
          ctx.fillStyle = "#6a6a72";
          ctx.fillRect(p.x, p.y - p.h / 2, p.w, p.h);
          break;
        }
      }
    }
  }
};

/** small color helper (darken/lighten hex colors) */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
}
