import * as THREE from 'three';

export function decorate(game) {
  addCafeOutdoor(game);
  addRiverAndBridges(game);
  addOverpasses(game);
  addStreetDecor(game);
}

function addCafeOutdoor(game) {
  const scene = game.scene;
  const cafe = game.specials.find(s => s.type === 'cafe');
  if (!cafe || !cafe.doorW) return;

  const doorX = cafe.doorW.x;
  const doorZ = cafe.doorW.z;
  const nx = cafe.nx;
  const standX = doorX + nx * 1.5;

  for (let i = 0; i < 2; i++) {
    const tz = doorZ - 3 + i * 6;
    const tx = standX;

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

function addRiverAndBridges(game) {
  const scene = game.scene;
  const Z_START = 140, Z_END = 170;
  const Z_MID = (Z_START + Z_END) / 2;
  const RIVER_W = Z_END - Z_START;

  const wTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#1e4a68'; x.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 120; i++) {
      const a = Math.random() * 0.35;
      x.fillStyle = `rgba(140,200,240,${a})`;
      x.fillRect(Math.random() * 256, Math.random() * 128, 10 + Math.random() * 30, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(720, RIVER_W),
    new THREE.MeshStandardMaterial({
      map: wTex, roughness: 0.15, metalness: 0.55, color: 0x6a9acc
    })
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

  const bridges = [
    { x: 0, w: 16, style: 'road' },
    { x: 80, w: 12, style: 'road' },
    { x: -40, w: 5, style: 'ped' }
  ];

  bridges.forEach(br => {
    const bx = br.x, bw = br.w;

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(bw, 0.02, RIVER_W + 4),
      new THREE.MeshStandardMaterial({
        color: br.style === 'road' ? 0x4a4a52 : 0x8a7a6a,
        roughness: 0.6, metalness: 0.3
      })
    );
    deck.position.set(bx, 0.02, Z_MID);
    deck.receiveShadow = true;
    scene.add(deck);

    [-bw/2 - 0.1, bw/2 + 0.1].forEach(rx => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 1.0, RIVER_W + 4),
        new THREE.MeshStandardMaterial({ color: 0x2a2620, metalness: 0.6, roughness: 0.4 })
      );
      rail.position.set(bx + rx, 0.9, Z_MID);
      rail.castShadow = true;
      scene.add(rail);

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.1, RIVER_W + 4),
        new THREE.MeshStandardMaterial({ color: 0x1a1612, metalness: 0.7, roughness: 0.35 })
      );
      topRail.position.set(bx + rx, 1.42, Z_MID);
      scene.add(topRail);
    });

    [Z_START + 3, Z_MID, Z_END - 3].forEach(pz => {
      [-bw/2 + 1.5, bw/2 - 1.5].forEach(px => {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 0.5, 3.6, 8),
          new THREE.MeshStandardMaterial({ color: 0x5a5648, roughness: 0.85 })
        );
        pillar.position.set(bx + px, -1.7, pz);
        pillar.castShadow = true;
        scene.add(pillar);
      });
    });

    if (br.style === 'road') {
      [Z_START + 6, Z_MID, Z_END - 6].forEach(lz => {
        [-bw/2 + 0.6, bw/2 - 0.6].forEach(lx => {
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

  const addBlock = (x, z, w, d) => game.blocks.push({ x, z, w, d });
  addBlock(-83, Z_MID, 82, RIVER_W);
  addBlock(-22, Z_MID, 30, RIVER_W);
  addBlock(41, Z_MID, 66, RIVER_W);
  addBlock(105, Z_MID, 38, RIVER_W);
}

function addOverpasses(game) {
  const scene = game.scene;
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

    [-d/2 - 0.05, d/2 + 0.05].forEach(rz => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.85, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x2a2620, metalness: 0.6, roughness: 0.4 })
      );
      rail.position.set(0, h + 0.6, z + rz);
      rail.castShadow = true;
      scene.add(rail);
    });

    [-w/2 + 1.2, w/2 - 1.2].forEach(px => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.42, h, 8),
        new THREE.MeshStandardMaterial({ color: 0x5a5648, roughness: 0.85 })
      );
      pillar.position.set(px, h / 2, z);
      pillar.castShadow = true;
      scene.add(pillar);
    });

    [-w/2 + 2, 0, w/2 - 2].forEach(lx => {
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

    [-1, 1].forEach(side => {
      for (let i = 0; i < 10; i++) {
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, (h - 0.35) / 10, 0.35),
          new THREE.MeshStandardMaterial({ color: 0x8a7a6a, roughness: 0.8 })
        );
        step.position.set(side * (w/2 + 0.7 + i * 0.36), h - ((h - 0.35) / 10) * (i + 0.5) - 0.15, z);
        step.castShadow = true;
        scene.add(step);
      }
    });
  });
}

function addStreetDecor(game) {
  const scene = game.scene;

  for (let z = -140; z <= 100; z += 45) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: 0x2a2825, metalness: 0.7, roughness: 0.6 })
    );
    m.position.set(3, 0.02, z);
    scene.add(m);
  }

  for (let z = -120; z <= 100; z += 55) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const x = side * 74;

    const colors = [0xb83a2a, 0x2e5fa8, 0xd9a83a, 0x3f8a5a, 0x6e42a8];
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
