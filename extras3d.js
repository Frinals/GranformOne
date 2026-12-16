// extras3d.js — самоподключающийся модуль.
// game.js менять НЕ НУЖНО. Просто загрузи этот файл в index.html.

import * as THREE from 'three';

let _done = false;

// Экспортируем decorate — если game.js всё же вызывает decorate(this), тоже сработает.
export function decorate(game) {
  if (_done) return;
  _done = true;
  try {
    const s = game.scene;
    addRiver(s);
    addBridges(s);
    addCafeTerrace(s);
    addOverpasses(s);
    addStreetDecor(s);
    addParkedCars(s);
    console.log('[extras3d] decorations added (via decorate(game))');
  } catch (e) { console.error('[extras3d]', e); }
}

// Хуки на THREE — ловим сцену и камеру без доступа к Game
const _origRender = THREE.WebGLRenderer.prototype.render;
THREE.WebGLRenderer.prototype.render = function (scene, camera) {
  if (!window.__extScene && scene && scene.isScene && scene.fog) window.__extScene = scene;
  if (!window.__extCamera) window.__extCamera = camera;
  return _origRender.apply(this, arguments);
};

// Ждём появления сцены и камеры
const _iv = setInterval(() => {
  if (_done) { clearInterval(_iv); return; }
  if (window.__extScene && window.__extCamera) {
    _done = true;
    clearInterval(_iv);
    try {
      const s = window.__extScene;
      addRiver(s);
      addBridges(s);
      addCafeTerrace(s);
      addOverpasses(s);
      addStreetDecor(s);
      addParkedCars(s);
      console.log('[extras3d] decorations added (self-bootstrap)');
    } catch (e) { console.error('[extras3d]', e); }
  }
}, 150);

// ---------- РЕКА + МОСТЫ ----------
function addRiver(scene) {
  const Z_START = 140, Z_END = 170, Z_MID = 155, W = 30;

  const wTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#1e4a68'; x.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 140; i++) {
      x.fillStyle = `rgba(140,200,240,${Math.random() * 0.35})`;
      x.fillRect(Math.random() * 256, Math.random() * 128, 10 + Math.random() * 30, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(720, W),
    new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.15, metalness: 0.55, color: 0x6a9acc })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.04, Z_MID);
  scene.add(water);

  [[Z_START - 2, 4], [Z_END + 2, 4]].forEach(([zb, w]) => {
    const bank = new THREE.Mesh(
      new THREE.BoxGeometry(400, 0.15, w),
      new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 0.95 })
    );
    bank.position.set(0, 0.08, zb);
    bank.receiveShadow = true;
    scene.add(bank);
  });
}

function addBridges(scene) {
  const bridges = [
    { x: 0, w: 16, road: true },
    { x: 80, w: 12, road: true },
    { x: -40, w: 5, road: false }
  ];
  const Z_START = 140, Z_END = 170, Z_MID = 155, W = Z_END - Z_START + 4;

  bridges.forEach(br => {
    const bx = br.x, bw = br.w;

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(bw, 0.02, W),
      new THREE.MeshStandardMaterial({ color: br.road ? 0x4a4a52 : 0x8a7a6a, roughness: 0.6, metalness: 0.3 })
    );
    deck.position.set(bx, 0.02, Z_MID);
    deck.receiveShadow = true;
    scene.add(deck);

    [-bw / 2 - 0.1, bw / 2 + 0.1].forEach(rx => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 1.0, W),
        new THREE.MeshStandardMaterial({ color: 0x2a2620, metalness: 0.6, roughness: 0.4 })
      );
      rail.position.set(bx + rx, 0.9, Z_MID);
      rail.castShadow = true;
      scene.add(rail);

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.1, W),
        new THREE.MeshStandardMaterial({ color: 0x1a1612, metalness: 0.7, roughness: 0.35 })
      );
      topRail.position.set(bx + rx, 1.42, Z_MID);
      scene.add(topRail);
    });

    [Z_START + 3, Z_MID, Z_END - 3].forEach(pz => {
      [-bw / 2 + 1.5, bw / 2 - 1.5].forEach(px => {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 0.5, 3.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x5a5648, roughness: 0.85 })
        );
        pillar.position.set(bx + px, -1.7, pz);
        pillar.castShadow = true;
        scene.add(pillar);
      });
    });

    if (br.road) {
      [Z_START + 6, Z_MID, Z_END - 6].forEach(lz => {
        [-bw / 2 + 0.6, bw / 2 - 0.6].forEach(lx => {
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.07, 2.4, 6),
            new THREE.MeshStandardMaterial({ color: 0x221e1a })
          );
          pole.position.set(bx + lx, 1.95, lz);
          scene.add(pole);

          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xffe8c0, toneMapped: false })
          );
          bulb.position.set(bx + lx, 3.25, lz);
          scene.add(bulb);
        });
      });
    }
  });
}

// ---------- ТЕРРАСА КАФЕ ----------
function addCafeTerrace(scene) {
  // Кафе в game.js: x=19, depX=14, nx=-1 → дверь на x=12, z=-35
  const doorX = 12, doorZ = -35;
  const tx0 = doorX - 1.5;

  for (let i = 0; i < 2; i++) {
    const tz = doorZ - 3 + i * 6;
    const tx = tx0;

    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x6b4626, roughness: 0.7 })
    );
    top.position.set(tx, 0.76, tz);
    top.castShadow = true;
    scene.add(top);

    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 0.74, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1612 })
    );
    leg.position.set(tx, 0.38, tz);
    scene.add(leg);

    [-1, 1].forEach(side => {
      const chair = new THREE.Group();
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.05, 0.35),
        new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.7 })
      );
      seat.position.y = 0.45;
      chair.add(seat);

      const back = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.45, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.7 })
      );
      back.position.set(0, 0.68, side * 0.16);
      chair.add(back);
      chair.position.set(tx, 0, tz + side * 0.7);
      scene.add(chair);
    });

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x222222 })
    );
    pole.position.set(tx, 1.1, tz);
    scene.add(pole);

    const umb = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 0.45, 10),
      new THREE.MeshStandardMaterial({ color: 0xd04040, roughness: 0.7 })
    );
    umb.position.set(tx, 2.35, tz);
    umb.castShadow = true;
    scene.add(umb);
  }
}

// ---------- ЭСТАКАДЫ ----------
function addOverpasses(scene) {
  [-90, 70].forEach(z => {
    const h = 7.5, w = 17, d = 2.5;

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.35, d),
      new THREE.MeshStandardMaterial({ color: 0x6a6a72, roughness: 0.7, metalness: 0.3 })
    );
    deck.position.set(0, h, z);
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);

    [-d / 2 - 0.05, d / 2 + 0.05].forEach(rz => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.85, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x2a2620, metalness: 0.6, roughness: 0.4 })
      );
      rail.position.set(0, h + 0.6, z + rz);
      rail.castShadow = true;
      scene.add(rail);
    });

    [-w / 2 + 1.2, w / 2 - 1.2].forEach(px => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.42, h, 8),
        new THREE.MeshStandardMaterial({ color: 0x5a5648, roughness: 0.85 })
      );
      pillar.position.set(px, h / 2, z);
      pillar.castShadow = true;
      scene.add(pillar);
    });

    [-w / 2 + 2, 0, w / 2 - 2].forEach(lx => {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe8c0, toneMapped: false })
      );
      lamp.position.set(lx, h + 1.85, z);
      scene.add(lamp);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6),
        new THREE.MeshStandardMaterial({ color: 0x221e1a })
      );
      pole.position.set(lx, h + 1.35, z);
      scene.add(pole);
    });
  });
}

// ---------- ДЕТАЛИ УЛИЦ ----------
function addStreetDecor(scene) {
  for (let z = -140; z <= 100; z += 45) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: 0x2a2825, metalness: 0.7, roughness: 0.6 })
    );
    m.position.set(3, 0.02, z);
    scene.add(m);
  }
}

// ---------- ПРИПАРКОВАННЫЕ МАШИНЫ ----------
function addParkedCars(scene) {
  const colors = [0xb83a2a, 0x2e5fa8, 0xd9a83a, 0x3f8a5a, 0x6e42a8];

  for (let z = -120; z <= 100; z += 55) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const x = side * 74;

    const g = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.7, 4),
      new THREE.MeshPhysicalMaterial({
        color: colors[Math.floor(Math.random() * 5)],
        metalness: 0.7, roughness: 0.25, clearcoat: 0.9
      })
    );
    body.position.y = 0.7;
    body.castShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.5, 1.8),
      new THREE.MeshPhysicalMaterial({
        color: 0x16222c, roughness: 0.1, transparent: true, opacity: 0.8
      })
    );
    cabin.position.set(0, 1.25, -0.1);
    g.add(cabin);

    g.position.set(x, 0, z);
    g.rotation.y = side > 0 ? 0 : Math.PI;
    scene.add(g);
  }
}
