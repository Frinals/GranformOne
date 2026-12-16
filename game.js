import * as THREE from 'three';

// ============================================================
//  КОНСТАНТЫ МИРА
// ============================================================
const ROAD_CENTERS = [-120, -80, -40, 0, 40, 80, 120];
const LANE_OFFSET  = 2.6;
const WORLD_LIMIT  = 130;
const ROAD_W       = 10;

// ============================================================
//  УТИЛИТЫ
// ============================================================
function randColor() {
  const colors = [
    0xff2255, 0x22ff88, 0x2277ff, 0xffaa22, 0xff22dd,
    0x22ddff, 0xf2f2f2, 0xcc2222, 0x333344, 0x66aa22,
    0xff6600, 0xaa44ff
  ];
  return colors[Math.floor(Math.random() * colors.length)];
}

// ============================================================
//  ПРОЦЕДУРНЫЕ ТЕКСТУРЫ ВЫСОКОГО КАЧЕСТВА
// ============================================================
function makeWetAsphaltTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  // базовый тёмный асфальт
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#181a24');
  grad.addColorStop(0.5, '#1e202c');
  grad.addColorStop(1, '#141620');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // мелкая зернистость
  for (let i = 0; i < 16000; i++) {
    const v = 22 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v},${v + 6})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  // неоновые отблески (мокрый эффект)
  const glowColors = ['rgba(255,43,214,0.07)', 'rgba(34,234,255,0.07)', 'rgba(120,44,255,0.06)'];
  for (let i = 0; i < 18; i++) {
    const gx = Math.random() * size;
    const gy = Math.random() * size;
    const r = 40 + Math.random() * 90;
    const rg = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
    rg.addColorStop(0, glowColors[i % glowColors.length]);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  }

  // трещины
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    let x = Math.random() * size, y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let j = 0; j < 6; j++) {
      x += (Math.random() - 0.5) * 55;
      y += (Math.random() - 0.5) * 55;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#10121a';
  ctx.fillRect(0, 0, 160, 512);

  for (let i = 0; i < 6000; i++) {
    const v = 14 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v},${v + 5})`;
    ctx.fillRect(Math.random() * 160, Math.random() * 512, 2, 2);
  }

  // мокрые полосы
  ctx.fillStyle = 'rgba(255,43,214,0.06)';
  ctx.fillRect(20, 0, 20, 512);
  ctx.fillStyle = 'rgba(34,234,255,0.06)';
  ctx.fillRect(120, 0, 20, 512);

  // двойная жёлтая прерывистая
  ctx.fillStyle = '#ffdd33';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(75, y, 4, 34);
    ctx.fillRect(81, y, 4, 34);
  }

  // белые края
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(8, 0, 3, 512);
  ctx.fillRect(149, 0, 3, 512);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3d3f4a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  for (let i = 0; i < 3000; i++) {
    const a = Math.random() * 0.12;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCrosswalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = '#e6e6ee';
  for (let x = 6; x < 250; x += 26) {
    ctx.fillRect(x, 4, 14, 56);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBuildingTexture(base, winColor, accentColor, style = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Фактура стены
  if (style === 0) {
    // кирпичная кладка
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 14) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
      for (let x = (y / 14 % 2) * 16; x < 512; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 14); ctx.stroke();
      }
    }
  } else if (style === 1) {
    // бетонные панели / стеклянные швы
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 512; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
    }
    for (let y = 0; y < 512; y += 42) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
  } else {
    // вертикальные неоновые полосы / современный фасад
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < 512; x += 48) ctx.fillRect(x, 0, 6, 512);
  }

  // Шум
  for (let i = 0; i < 5500; i++) {
    const a = Math.random() * 0.13;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Окна
  const cols = style === 1 ? 5 : 4;
  const rows = style === 1 ? 10 : 8;
  const w = 512 / cols;
  const h = 512 / rows;

  for (let r = 1; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * w + w * 0.18;
      const y = r * h + h * 0.18;
      const ww = w * 0.64;
      const wh = h * 0.64;

      // рама с выступом
      ctx.fillStyle = '#07080e';
      ctx.fillRect(x - 4, y - 4, ww + 8, wh + 8);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x - 4, y - 4, ww + 8, 3);

      // стекло
      const lit = Math.random() > 0.65;
      if (lit) {
        const g = ctx.createLinearGradient(x, y, x, y + wh);
        g.addColorStop(0, winColor);
        g.addColorStop(1, '#111122');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#0a0c16';
      }
      ctx.fillRect(x, y, ww, wh);

      // блик на стекле
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x, y, ww * 0.38, wh);

      // переплёт
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x + ww / 2 - 1, y, 2, wh);
      ctx.fillRect(x, y + wh / 2 - 1, ww, 2);

      // кондиционер под окном
      if (Math.random() > 0.72) {
        ctx.fillStyle = '#222530';
        ctx.fillRect(x + ww * 0.2, y + wh + 4, ww * 0.45, 7);
      }
    }
  }

  // 1-й этаж: магазины и неон
  ctx.fillStyle = '#06070c';
  ctx.fillRect(0, 512 - h, 512, h);

  for (let col = 0; col < cols; col++) {
    const x = col * w + w * 0.1;
    const y = 512 - h + h * 0.16;
    const ww = w * 0.8;
    const wh = h * 0.68;

    ctx.fillStyle = accentColor;
    ctx.fillRect(x, y, ww, wh);

    // вывеска сверху
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(x, y, ww, wh * 0.24);

    // блик витрины
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + 4, y + wh * 0.24, ww * 0.35, wh * 0.72);

    // дверь
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(x + ww * 0.68, y + wh * 0.28, ww * 0.22, wh * 0.72);
  }

  // Неоновая кромка крыши (верхний край текстуры)
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 512, 6);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeLightPoolTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,220,255,0.55)');
  g.addColorStop(0.45, 'rgba(255,44,214,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ============================================================
//  МОДЕЛИ
// ============================================================
function makeHuman(shirtColor = 0x22ddff, pantsColor = 0x1d1e30, isPed = false) {
  const g = new THREE.Group();
  const skinMat  = new THREE.MeshStandardMaterial({ color: 0xffcc99, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const shoeMat  = new THREE.MeshStandardMaterial({ color: 0x0e0e12, roughness: 0.9 });
  const hairMat  = new THREE.MeshStandardMaterial({ color: isPed ? 0x18120e : 0x101018, roughness: 0.9 });

  // Таз
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), pantsMat);
  pelvis.position.y = 0.78;
  g.add(pelvis);

  // Торс + куртка
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), shirtMat);
  torso.position.y = 1.18;
  g.add(torso);

  // Шея
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), skinMat);
  neck.position.y = 1.54;
  g.add(neck);

  // Голова
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 14), skinMat);
  head.position.y = 1.72;
  g.add(head);

  // Волосы / кепка
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hair.position.y = 1.74;
  g.add(hair);

  // Ноги с шарниром в бедре
  const legGeo = new THREE.BoxGeometry(0.16, 0.64, 0.17);
  const shoeGeo = new THREE.BoxGeometry(0.18, 0.1, 0.27);

  const legL = new THREE.Group();
  legL.position.set(-0.13, 0.72, 0);
  const legMeshL = new THREE.Mesh(legGeo, pantsMat);
  legMeshL.position.y = -0.32;
  legL.add(legMeshL);
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(0, -0.67, 0.05);
  legL.add(shoeL);
  g.add(legL);

  const legR = new THREE.Group();
  legR.position.set(0.13, 0.72, 0);
  const legMeshR = new THREE.Mesh(legGeo, pantsMat);
  legMeshR.position.y = -0.32;
  legR.add(legMeshR);
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0, -0.67, 0.05);
  legR.add(shoeR);
  g.add(legR);

  // Руки с шарниром в плече
  const armGeo = new THREE.BoxGeometry(0.12, 0.52, 0.12);
  const handGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

  const armL = new THREE.Group();
  armL.position.set(-0.31, 1.46, 0);
  const armMeshL = new THREE.Mesh(armGeo, shirtMat);
  armMeshL.position.y = -0.26;
  armL.add(armMeshL);
  const handL = new THREE.Mesh(handGeo, skinMat);
  handL.position.y = -0.54;
  armL.add(handL);
  g.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.31, 1.46, 0);
  const armMeshR = new THREE.Mesh(armGeo, shirtMat);
  armMeshR.position.y = -0.26;
  armR.add(armMeshR);
  const handR = new THREE.Mesh(handGeo, skinMat);
  handR.position.y = -0.54;
  armR.add(handR);
  g.add(armR);

  g.userData = { armL, armR, legL, legR, torso, head };
  return g;
}

function animateHumanWalk(mesh, phase, intensity = 1) {
  const u = mesh.userData;
  if (!u.armL) return;
  const swing = Math.sin(phase) * 0.68 * intensity;
  u.armL.rotation.x =  swing;
  u.armR.rotation.x = -swing;
  u.legL.rotation.x = -swing;
  u.legR.rotation.x =  swing;
  u.torso.position.y = 1.18 + Math.abs(Math.sin(phase * 2)) * 0.025 * intensity;
}

function makeWheel(radius = 0.38, width = 0.28) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.9 })
  );
  tire.rotation.z = Math.PI / 2;
  g.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 8),
    new THREE.MeshStandardMaterial({ color: 0xb0b4c0, metalness: 0.9, roughness: 0.25 })
  );
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  return g;
}

function makeCar(color = 0xff2255, type = 'sedan') {
  const g = new THREE.Group();
  const isPolice = type === 'police';
  const isTaxi = type === 'taxi';
  const isSport = type === 'sport';

  const bodyColor = isPolice ? 0xf2f4f8 : (isTaxi ? 0xffcc00 : color);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor, metalness: isSport ? 0.88 : 0.72, roughness: isSport ? 0.18 : 0.28
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x11121a, metalness: 0.4, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x07101c, metalness: 0.95, roughness: 0.08 });

  const length = isSport ? 4.15 : 4.1;
  const height = isSport ? 0.48 : 0.56;

  // Кузов
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, height, length), bodyMat);
  body.position.y = 0.70;
  g.add(body);

  // Капот
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 1.15), bodyMat);
  hood.position.set(0, 0.70 + height / 2 + 0.03, 1.3);
  g.add(hood);

  // Кабина
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, isSport ? 1.75 : 1.95), glassMat);
  cabin.position.set(0, 1.24, -0.15);
  g.add(cabin);

  // Крыша
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.08, isSport ? 1.35 : 1.5), bodyMat);
  roof.position.set(0, 1.53, -0.15);
  g.add(roof);

  // Спойлер для спорткара
  if (isSport) {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 0.34), darkMat);
    spoiler.position.set(0, 1.08, -1.96);
    g.add(spoiler);
  }

  // Бамперы
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.22), darkMat);
  bumperF.position.set(0, 0.52, length / 2 + 0.02);
  g.add(bumperF);
  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.22), darkMat);
  bumperR.position.set(0, 0.52, -length / 2 - 0.02);
  g.add(bumperR);

  // Колёса
  const wheels = [];
  const wPos = [
    [-0.92, 0.38, 1.26], [0.92, 0.38, 1.26],
    [-0.92, 0.38, -1.26], [0.92, 0.38, -1.26]
  ];
  for (const [x, y, z] of wPos) {
    const w = makeWheel(0.38, 0.28);
    w.position.set(x, y, z);
    g.add(w);
    wheels.push(w);
  }

  // Фары
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffffdd, emissiveIntensity: 2.8
  });
  const hlGeo = new THREE.BoxGeometry(0.44, 0.15, 0.06);
  [-0.62, 0.62].forEach(x => {
    const hl = new THREE.Mesh(hlGeo, hlMat);
    hl.position.set(x, 0.75, length / 2 + 0.04);
    g.add(hl);
  });

  // Стоп-сигналы
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xff2222, emissive: 0xff0000, emissiveIntensity: 2.2
  });
  [-0.62, 0.62].forEach(x => {
    const tl = new THREE.Mesh(hlGeo, tlMat);
    tl.position.set(x, 0.75, -length / 2 - 0.04);
    g.add(tl);
  });

  if (isPolice) {
    // синяя полоса
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x1133cc });
    const sL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 2.4), stripeMat);
    sL.position.set(-0.94, 0.80, 0);
    g.add(sL);
    const sR = sL.clone();
    sR.position.x = 0.94;
    g.add(sR);

    // люстра
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.34), darkMat);
    barBase.position.set(0, 1.62, -0.1);
    g.add(barBase);

    const red = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.15, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 3 })
    );
    red.position.set(-0.36, 1.68, -0.1);
    g.add(red);

    const blue = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.15, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x0055ff, emissive: 0x0055ff, emissiveIntensity: 3 })
    );
    blue.position.set(0.36, 1.68, -0.1);
    g.add(blue);

    const lightR = new THREE.PointLight(0xff0000, 2.2, 11);
    lightR.position.set(-0.36, 1.72, -0.1);
    g.add(lightR);

    const lightB = new THREE.PointLight(0x0055ff, 2.2, 11);
    lightB.position.set(0.36, 1.72, -0.1);
    g.add(lightB);

    g.userData.siren = { red, blue, lightR, lightB };
  }

  if (isTaxi) {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.16, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xffee44, emissive: 0xffaa00, emissiveIntensity: 1.4 })
    );
    sign.position.set(0, 1.66, -0.1);
    g.add(sign);
  }

  g.userData.wheels = wheels;
  g.userData.type = type;
  return g;
}

function makeMotorcycle(color = 0xff8800) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.78, roughness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111118, roughness: 0.7 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 1.25), bodyMat);
  frame.position.y = 0.68;
  g.add(frame);

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.5), bodyMat);
  tank.position.set(0, 0.92, 0.15);
  g.add(tank);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.55), darkMat);
  seat.position.set(0, 0.90, -0.32);
  g.add(seat);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.05), darkMat);
  handle.position.set(0, 1.12, 0.56);
  g.add(handle);

  // Райдер
  const rider = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.55, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x1c1c24 })
  );
  torso.position.set(0, 1.30, -0.05);
  torso.rotation.x = -0.28;
  rider.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xffcc99 })
  );
  head.position.set(0, 1.66, 0.04);
  rider.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshStandardMaterial({ color: 0x111111 })
  );
  helmet.position.set(0, 1.68, 0.04);
  rider.add(helmet);
  g.add(rider);

  const wF = makeWheel(0.36, 0.16);
  wF.position.set(0, 0.36, 0.78);
  g.add(wF);
  const wR = makeWheel(0.36, 0.18);
  wR.position.set(0, 0.36, -0.78);
  g.add(wR);

  const hl = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffdd, emissiveIntensity: 2.4 })
  );
  hl.position.set(0, 0.95, 0.72);
  g.add(hl);

  g.userData.wheels = [wF, wR];
  g.userData.type = 'bike';
  return g;
}

// ============================================================
//  ИГРА
// ============================================================
class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.minimap = document.getElementById('minimap');
    this.miniCtx = this.minimap ? this.minimap.getContext('2d') : null;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    const dprCap = ('ontouchstart' in window) ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x070712);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x120620, 120, 330);

    this.baseFov = 65;
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov, window.innerWidth / window.innerHeight, 0.1, 900
    );
    this.camera.position.set(0, 7, -12);

    // Освещение ночного города
    this.scene.add(new THREE.AmbientLight(0x8899cc, 0.85));
    const moon = new THREE.DirectionalLight(0xccddff, 1.15);
    moon.position.set(70, 140, 50);
    this.scene.add(moon);
    const neonRim = new THREE.DirectionalLight(0xff2bd6, 0.65);
    neonRim.position.set(-70, 50, -60);
    this.scene.add(neonRim);
    const cyanRim = new THREE.DirectionalLight(0x22eaff, 0.4);
    cyanRim.position.set(60, 30, 70);
    this.scene.add(cyanRim);

    // Состояние игры
    this.blocks = [];
    this.traffic = [];
    this.peds = [];
    this.bullets = [];
    this.particles = [];
    this.keys = {};
    this.started = false;

    this.money = 0;
    this.hp = 100;
    this.armor = 100;
    this.wanted = 0;
    this.wantedTimer = 0;
    this.shootCooldown = 0;

    this.player = {
      mesh: null,
      mode: 'foot',
      angle: 0,
      speed: 0,
      vehicle: null,
      walkPhase: 0,
      isRunning: false,
      nitro: 0,
      nitroActive: false
    };

    this.mission = null;

    this.buildSky();
    this.buildWorld();
    this.buildPlayer();
    this.buildTraffic();
    this.buildAmbientPeds();
    this.spawnMission();

    this.bindInput();
    this.bindTouchControls();
    this.bindUI();
    window.addEventListener('resize', () => this.onResize());

    this.clock = new THREE.Clock();
    this.animate();
  }

  // ---------------- SKY ----------------
  buildSky() {
    const geo = new THREE.SphereGeometry(750, 24, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x050512) },
        mid: { value: new THREE.Color(0x4a0c70) },
        bot: { value: new THREE.Color(0xff2bd6) }
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y * 0.5 + 0.5;
          vec3 col = h < 0.5
            ? mix(bot, mid, h * 2.0)
            : mix(mid, top, (h - 0.5) * 2.0);
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    this.scene.add(new THREE.Mesh(geo, mat));
  }

  // ---------------- WORLD ----------------
  buildWorld() {
    // Земля (мокрый асфальт)
    const groundTex = makeWetAsphaltTexture();
    groundTex.anisotropy = this.maxAniso;
    groundTex.repeat.set(42, 42);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex, roughness: 0.72, metalness: 0.18
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Дороги
    const roadTexBase = makeRoadTexture();
    roadTexBase.anisotropy = this.maxAniso;

    for (const c of ROAD_CENTERS) {
      // горизонтальная
      const hTex = roadTexBase.clone();
      hTex.needsUpdate = true;
      hTex.repeat.set(1, 9);
      hTex.rotation = Math.PI / 2;
      hTex.center.set(0.5, 0.5);
      const hMat = new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.65, metalness: 0.2 });
      const hRoad = new THREE.Mesh(new THREE.PlaneGeometry(320, ROAD_W), hMat);
      hRoad.rotation.x = -Math.PI / 2;
      hRoad.position.set(0, 0.02, c);
      this.scene.add(hRoad);

      // вертикальная
      const vTex = roadTexBase.clone();
      vTex.needsUpdate = true;
      vTex.repeat.set(1, 9);
      const vMat = new THREE.MeshStandardMaterial({ map: vTex, roughness: 0.65, metalness: 0.2 });
      const vRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 320), vMat);
      vRoad.rotation.x = -Math.PI / 2;
      vRoad.position.set(c, 0.021, 0);
      this.scene.add(vRoad);
    }

    // Центры кварталов
    const blockCenters = [];
    for (let i = 0; i < ROAD_CENTERS.length - 1; i++) {
      blockCenters.push((ROAD_CENTERS[i] + ROAD_CENTERS[i + 1]) / 2);
    }

    // Тротуары
    const swTex = makeSidewalkTexture();
    swTex.anisotropy = this.maxAniso;
    swTex.repeat.set(4, 4);
    const swMat = new THREE.MeshStandardMaterial({ map: swTex, roughness: 0.9 });
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), swMat);
        sw.rotation.x = -Math.PI / 2;
        sw.position.set(bx, 0.03, bz);
        this.scene.add(sw);
      }
    }

    // Пешеходные переходы
    const cwTex = makeCrosswalkTexture();
    cwTex.anisotropy = this.maxAniso;
    const cwMat = new THREE.MeshBasicMaterial({
      map: cwTex, transparent: true, depthWrite: false
    });
    for (const rx of ROAD_CENTERS) {
      for (const rz of ROAD_CENTERS) {
        for (const s of [-1, 1]) {
          const cw1 = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 2.4), cwMat);
          cw1.rotation.x = -Math.PI / 2;
          cw1.rotation.z = Math.PI / 2;
          cw1.position.set(rx, 0.036, rz + s * (ROAD_W / 2 + 1.2));
          this.scene.add(cw1);

          const cw2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, ROAD_W), cwMat);
          cw2.rotation.x = -Math.PI / 2;
          cw2.position.set(rx + s * (ROAD_W / 2 + 1.2), 0.036, rz);
          this.scene.add(cw2);
        }
      }
    }

    // 6 текстур зданий
    const texDefs = [
      { base: '#5b3828', win: '#ffcc44', accent: '#ff44aa', style: 0 }, // кирпич + неон
      { base: '#343a4a', win: '#44ccff', accent: '#22eaff', style: 1 }, // стекло + голубой
      { base: '#4a3525', win: '#ff9944', accent: '#ff6600', style: 0 }, // коричневый + оранж
      { base: '#2f3b42', win: '#44ffaa', accent: '#22ff88', style: 1 }, // бирюза
      { base: '#4f3d5c', win: '#ff44dd', accent: '#ff2bd6', style: 2 }, // фиолет + розовый неон
      { base: '#28323c', win: '#ffee66', accent: '#ffee44', style: 2 }  // тёмный офис + жёлтый
    ];
    const buildingTextures = texDefs.map(d => {
      const t = makeBuildingTexture(d.base, d.win, d.accent, d.style);
      t.anisotropy = this.maxAniso;
      return t;
    });

    // Генерация зданий по кварталам
    const buildingData = [];
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        const r = Math.random();
        if (r < 0.38) {
          const w = 20 + Math.random() * 3;
          const d = 20 + Math.random() * 3;
          const h = 16 + Math.random() * 36;
          buildingData.push({
            x: bx, z: bz, w, d, h,
            tex: Math.floor(Math.random() * texDefs.length)
          });
        } else if (r < 0.76) {
          for (const s of [-1, 1]) {
            const w = 10;
            const d = 20 + Math.random() * 3;
            const h = 12 + Math.random() * 28;
            buildingData.push({
              x: bx + s * 6.5, z: bz, w, d, h,
              tex: Math.floor(Math.random() * texDefs.length)
            });
          }
        } else {
          for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
            const w = 10, d = 10;
            const h = 10 + Math.random() * 24;
            buildingData.push({
              x: bx + qx * 6.5, z: bz + qz * 6.5, w, d, h,
              tex: Math.floor(Math.random() * texDefs.length)
            });
          }
        }
      }
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const byTex = texDefs.map(() => []);
    for (const b of buildingData) byTex[b.tex].push(b);

    const dummy = new THREE.Object3D();
    byTex.forEach((arr, idx) => {
      if (!arr.length) return;
      const mat = new THREE.MeshStandardMaterial({
        map: buildingTextures[idx], roughness: 0.78, metalness: 0.12
      });
      const inst = new THREE.InstancedMesh(boxGeo, mat, arr.length);
      for (let i = 0; i < arr.length; i++) {
        const b = arr[i];
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        this.blocks.push({ x: b.x, z: b.z, w: b.w, d: b.d });
      }
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    });

    // Крыши + неоновые вывески на крышах
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x222430, roughness: 0.9 });
    const roofInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.45, 1), roofMat, buildingData.length
    );
    buildingData.forEach((b, i) => {
      dummy.position.set(b.x, b.h + 0.22, b.z);
      dummy.scale.set(b.w * 0.84, 1, b.d * 0.84);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);
    });
    roofInst.instanceMatrix.needsUpdate = true;
    this.scene.add(roofInst);

    // Неоновые полосы на некоторых крышах
    const neonColors = [0xff2bd6, 0x22eaff, 0xffaa22, 0x44ff88];
    const neonRoofMat = new THREE.MeshBasicMaterial({ color: 0xff2bd6 });
    const neonRoofInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.25, 0.25), neonRoofMat, buildingData.length
    );
    const colorObj = new THREE.Color();
    buildingData.forEach((b, i) => {
      dummy.position.set(b.x, b.h + 0.55, b.z + b.d * 0.39);
      dummy.scale.set(b.w * 0.75, 1, 1);
      dummy.updateMatrix();
      neonRoofInst.setMatrixAt(i, dummy.matrix);
      colorObj.setHex(neonColors[i % neonColors.length]);
      neonRoofInst.setColorAt(i, colorObj);
    });
    if (neonRoofInst.instanceColor) neonRoofInst.instanceColor.needsUpdate = true;
    neonRoofInst.instanceMatrix.needsUpdate = true;
    this.scene.add(neonRoofInst);

    // Фонари (столбы + лампы)
    const lampPos = [];
    for (const rx of ROAD_CENTERS) {
      for (const rz of ROAD_CENTERS) {
        for (const ox of [-4.2, 4.2]) for (const oz of [-4.2, 4.2]) {
          lampPos.push({ x: rx + ox, z: rz + oz });
        }
      }
    }

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 7.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x161826, roughness: 0.8 });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPos.length);

    const bulbGeo = new THREE.SphereGeometry(0.32, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffaaff });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPos.length);

    lampPos.forEach((p, i) => {
      dummy.position.set(p.x, 3.6, p.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 7.4, p.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    this.scene.add(poleInst, bulbInst);

    // Световые пятна на земле под фонарями (дешёвый неон без лагов)
    const poolTex = makeLightPoolTexture();
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const poolInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(11, 11), poolMat, lampPos.length
    );
    lampPos.forEach((p, i) => {
      dummy.position.set(p.x, 0.045, p.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poolInst.setMatrixAt(i, dummy.matrix);
    });
    poolInst.instanceMatrix.needsUpdate = true;
    this.scene.add(poolInst);
    dummy.rotation.set(0, 0, 0);

    // Деревья на тротуарах
    const treePos = [];
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        if (Math.random() < 0.75) {
          for (const s of [-1, 1]) {
            treePos.push({ x: bx + s * 12.4, z: bz + (Math.random() - 0.5) * 14 });
            treePos.push({ x: bx + (Math.random() - 0.5) * 14, z: bz + s * 12.4 });
          }
        }
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.13, 0.17, 1.7, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d281a, roughness: 0.95 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePos.length);

    const leafGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x165938, roughness: 0.85 });
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, treePos.length);

    treePos.forEach((p, i) => {
      dummy.position.set(p.x, 0.85, p.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 2.25, p.z);
      dummy.scale.set(1.05, 1.15, 1.05);
      dummy.updateMatrix();
      leafInst.setMatrixAt(i, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    this.scene.add(trunkInst, leafInst);
  }

  // ---------------- PLAYER ----------------
  buildPlayer() {
    const mesh = makeHuman(0x22ddff, 0x1c2038, false);
    mesh.position.set(0, 0, -20);
    mesh.rotation.y = 0;
    this.scene.add(mesh);
    this.player.mesh = mesh;
    this.player.angle = 0;
  }

  // ---------------- TRAFFIC ----------------
  buildTraffic() {
    const TOTAL = 52;
    for (let i = 0; i < TOTAL; i++) {
      const r = Math.random();
      let type;
      if (r < 0.14) type = 'police';
      else if (r < 0.26) type = 'taxi';
      else if (r < 0.48) type = 'bike';
      else if (r < 0.68) type = 'sport';
      else type = 'sedan';

      let mesh;
      if (type === 'police') mesh = makeCar(0xffffff, 'police');
      else if (type === 'taxi') mesh = makeCar(0xffcc00, 'taxi');
      else if (type === 'bike') mesh = makeMotorcycle(randColor());
      else if (type === 'sport') mesh = makeCar(randColor(), 'sport');
      else mesh = makeCar(randColor(), 'sedan');

      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const roadIndex = Math.floor(Math.random() * ROAD_CENTERS.length);
      const pos = (Math.random() - 0.5) * 250;

      this.scene.add(mesh);

      const baseSpeed =
        type === 'bike' ? 14 + Math.random() * 8 :
        type === 'police' ? 12 + Math.random() * 5 :
        type === 'taxi' ? 9 + Math.random() * 5 :
        7 + Math.random() * 8;

      const entry = {
        mesh, type, axis, dir, roadIndex, pos,
        speed: baseSpeed,
        occupied: 'npc',
        chasing: false,
        wheelSpin: 0
      };
      this.traffic.push(entry);
      this.applyTrafficTransform(entry);
    }
  }

  // ---------------- AMBIENT PEDS ----------------
  buildAmbientPeds() {
    const blockCenters = [];
    for (let i = 0; i < ROAD_CENTERS.length - 1; i++) {
      blockCenters.push((ROAD_CENTERS[i] + ROAD_CENTERS[i + 1]) / 2);
    }

    for (let i = 0; i < 26; i++) {
      const bx = blockCenters[Math.floor(Math.random() * blockCenters.length)];
      const bz = blockCenters[Math.floor(Math.random() * blockCenters.length)];
      const side = Math.floor(Math.random() * 4);
      const offset = 12.4;
      let x = bx, z = bz, angle = 0;

      if (side === 0) { z = bz + offset; angle = Math.PI / 2; }
      else if (side === 1) { z = bz - offset; angle = -Math.PI / 2; }
      else if (side === 2) { x = bx + offset; angle = 0; }
      else { x = bx - offset; angle = Math.PI; }

      const pedMesh = makeHuman(randColor(), 0x1e2030, true);
      pedMesh.position.set(x + (Math.random() - 0.5) * 10, 0, z + (Math.random() - 0.5) * 10);
      pedMesh.rotation.y = angle;
      this.scene.add(pedMesh);

      this.peds.push({
        mesh: pedMesh,
        angle,
        baseAngle: angle,
        speed: 1.6 + Math.random() * 1.4,
        lifetime: 999999, // постоянные пешеходы
        walkPhase: Math.random() * 10,
        ambient: true,
        turnTimer: 2 + Math.random() * 5
      });
    }
  }

  // ---------------- MISSION PICKUP ----------------
  spawnMission() {
    if (this.mission) {
      this.scene.remove(this.mission.group);
    }

    const bx = (Math.random() - 0.5) * 200;
    const bz = (Math.random() - 0.5) * 200;

    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffee22, transparent: true, opacity: 0.75, side: THREE.DoubleSide
    });
    const outerCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.4, 9, 20, 1, true),
      ringMat
    );
    outerCyl.position.y = 4.5;
    group.add(outerCyl);

    const innerCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.2, 9, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22eeff, transparent: true, opacity: 0.55, side: THREE.DoubleSide
      })
    );
    innerCyl.position.y = 4.5;
    group.add(innerCyl);

    const base = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 3.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xffee22, side: THREE.DoubleSide })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.08;
    group.add(base);

    group.position.set(bx, 0, bz);
    this.scene.add(group);

    this.mission = { group, x: bx, z: bz, outerCyl, innerCyl, base };
  }

  applyTrafficTransform(t) {
    const road = ROAD_CENTERS[t.roadIndex];
    if (t.axis === 'x') {
      const lane = t.dir > 0 ? LANE_OFFSET : -LANE_OFFSET;
      t.mesh.position.set(t.pos, 0, road + lane);
      t.mesh.rotation.y = t.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const lane = t.dir > 0 ? -LANE_OFFSET : LANE_OFFSET;
      t.mesh.position.set(road + lane, 0, t.pos);
      t.mesh.rotation.y = t.dir > 0 ? 0 : Math.PI;
    }
  }

  // ---------------- INPUT ----------------
  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && !this.keys['KeyE']) this.handleInteract();
      if (e.code === 'KeyF' && !this.keys['KeyF']) this.handleShoot();
      this.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  bindTouchControls() {
    const tc = document.getElementById('touchControls');
    if (!tc) return;

    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (isTouch) tc.style.display = 'block';

    const buttons = tc.querySelectorAll('button[data-key]');
    buttons.forEach(btn => {
      const code = btn.dataset.key;

      const press = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (code === 'KeyE' && !this.keys['KeyE']) this.handleInteract();
        if (code === 'KeyF' && !this.keys['KeyF']) this.handleShoot();
        this.keys[code] = true;
        btn.style.background = 'rgba(255,43,214,0.85)';
        btn.style.color = '#000';
      };
      const release = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.keys[code] = false;
        btn.style.background = '';
        btn.style.color = '#fff';
      };

      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('contextmenu', e => e.preventDefault());
    });
  }

  handleInteract() {
    if (this.player.mode === 'foot') this.tryEnterVehicle();
    else this.exitVehicle();
  }

  handleShoot() {
    if (!this.started || this.shootCooldown > 0) return;
    this.shootCooldown = 0.22;

    const origin = new THREE.Vector3();
    if (this.player.mode === 'foot') {
      origin.copy(this.player.mesh.position);
      origin.y = 1.35;
    } else if (this.player.vehicle) {
      origin.copy(this.player.vehicle.mesh.position);
      origin.y = 1.1;
    }

    const dir = new THREE.Vector3(
      Math.sin(this.player.angle), 0, Math.cos(this.player.angle)
    );

    // Пуля (трассер)
    const bulletMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffdd44 })
    );
    bulletMesh.position.copy(origin);
    this.scene.add(bulletMesh);

    this.bullets.push({
      mesh: bulletMesh,
      vel: dir.clone().multiplyScalar(65),
      life: 1.1
    });

    // Вспышка выстрела
    if (this.wanted < 1) this.addWanted(1);
  }

  addWanted(amount = 1) {
    this.wanted = Math.min(5, this.wanted + amount);
    this.wantedTimer = Math.max(this.wantedTimer, 14 + this.wanted * 3);
  }

  bindUI() {
    const overlay = document.getElementById('startOverlay');
    const newBtn = document.getElementById('newGameBtn');
    const hud = document.getElementById('hud');
    const hudTop = document.getElementById('hudTop');
    if (!overlay) return;

    const start = () => {
      if (this.started) return;
      overlay.classList.add('hidden');
      if (hud) hud.classList.remove('hidden');
      if (hudTop) hudTop.classList.remove('hidden');
      this.started = true;
      this.clock.getDelta();
    };

    if (newBtn) {
      newBtn.addEventListener('click', (e) => { e.stopPropagation(); start(); });
    }
    overlay.addEventListener('click', (e) => {
      if (e.target === newBtn) return;
      start();
    });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------------- ENTER / EXIT VEHICLE ----------------
  tryEnterVehicle() {
    let nearest = null, nearestDist = 5.0;
    for (const t of this.traffic) {
      if (t.occupied === 'player') continue;
      const d = this.player.mesh.position.distanceTo(t.mesh.position);
      if (d < nearestDist) { nearestDist = d; nearest = t; }
    }
    if (!nearest) return;

    // Выкидываем водителя-пешехода
    if (nearest.occupied === 'npc') {
      const side = new THREE.Vector3(2.3, 0, 0)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), nearest.mesh.rotation.y);
      this.spawnPed(
        nearest.mesh.position.clone().add(side),
        nearest.mesh.rotation.y + Math.PI / 2
      );
      this.addWanted(1);
    }

    nearest.occupied = 'player';
    nearest.chasing = false;
    this.player.vehicle = nearest;
    this.player.mode = 'vehicle';
    this.player.mesh.visible = false;
    this.player.angle = nearest.mesh.rotation.y;
    this.player.speed = 0;
    this.player.nitro = 100;
  }

  exitVehicle() {
    const v = this.player.vehicle;
    if (!v) return;

    const doorOffset = new THREE.Vector3(2.3, 0, 0)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), v.mesh.rotation.y);
    this.player.mesh.position.copy(v.mesh.position).add(doorOffset);
    this.player.mesh.position.y = 0;
    this.player.mesh.visible = true;
    this.player.mesh.rotation.y = v.mesh.rotation.y;
    this.player.angle = v.mesh.rotation.y;
    this.player.speed = 0;
    this.player.mode = 'foot';

    v.occupied = false; // припаркована
    this.player.vehicle = null;
  }

  spawnPed(pos, angle = null) {
    const ped = makeHuman(randColor(), 0x222244, true);
    ped.position.copy(pos);
    ped.position.y = 0;
    this.scene.add(ped);
    this.peds.push({
      mesh: ped,
      angle: angle !== null ? angle : Math.random() * Math.PI * 2,
      baseAngle: angle !== null ? angle : 0,
      speed: 2.6 + Math.random() * 1.5,
      lifetime: 20,
      walkPhase: 0,
      ambient: false,
      turnTimer: 1
    });
  }

  // ---------------- COLLISION ----------------
  checkCollision(pos, radius) {
    for (const b of this.blocks) {
      if (pos.x + radius > b.x - b.w / 2 &&
          pos.x - radius < b.x + b.w / 2 &&
          pos.z + radius > b.z - b.d / 2 &&
          pos.z - radius < b.z + b.d / 2) {
        return true;
      }
    }
    return false;
  }

  // ---------------- UPDATE ----------------
  update(dt) {
    if (!this.started) return;

    if (this.shootCooldown > 0) this.shootCooldown -= dt;

    // Таймер розыска
    if (this.wanted > 0) {
      this.wantedTimer -= dt;
      if (this.wantedTimer <= 0) {
        this.wanted = Math.max(0, this.wanted - 1);
        this.wantedTimer = this.wanted > 0 ? 14 : 0;
      }
    }

    this.updatePlayerFoot(dt);
    this.updatePlayerVehicle(dt);
    this.updateTraffic(dt);
    this.updatePeds(dt);
    this.updateBullets(dt);
    this.updateMission(dt);
    this.updateCamera(dt);
    this.updateHUD();
    this.updateMinimap();
  }

  updatePlayerFoot(dt) {
    if (this.player.mode !== 'foot') return;
    const p = this.player;
    const left  = this.keys['KeyA'] || this.keys['ArrowLeft'];
    const right = this.keys['KeyD'] || this.keys['ArrowRight'];
    const fwd   = this.keys['KeyW'] || this.keys['ArrowUp'];
    const back  = this.keys['KeyS'] || this.keys['ArrowDown'];
    const run   = this.keys['ShiftLeft'] || this.keys['ShiftRight'];

    p.isRunning = !!run;
    const speed = run ? 7.4 : 3.7;

    if (left)  p.angle += 3.2 * dt;
    if (right) p.angle -= 3.2 * dt;

    const dir = new THREE.Vector3(Math.sin(p.angle), 0, Math.cos(p.angle));
    let moveAmount = 0;
    if (fwd) moveAmount = speed;
    if (back) moveAmount = -speed * 0.55;

    if (moveAmount !== 0) {
      const next = p.mesh.position.clone().addScaledVector(dir, moveAmount * dt);
      if (!this.checkCollision(next, 0.42)) {
        p.mesh.position.copy(next);
      }
      p.walkPhase += Math.abs(moveAmount) * dt * 2.8;
    } else {
      p.walkPhase *= 0.8;
    }

    p.mesh.rotation.y = p.angle;
    animateHumanWalk(p.mesh, p.walkPhase, run ? 1.25 : 1.0);

    p.mesh.position.x = Math.max(-WORLD_LIMIT - 5, Math.min(WORLD_LIMIT + 5, p.mesh.position.x));
    p.mesh.position.z = Math.max(-WORLD_LIMIT - 5, Math.min(WORLD_LIMIT + 5, p.mesh.position.z));
  }

  updatePlayerVehicle(dt) {
    if (this.player.mode !== 'vehicle') return;
    const p = this.player;
    const v = p.vehicle;
    if (!v) return;

    const accel = this.keys['KeyW'] || this.keys['ArrowUp'];
    const brake = this.keys['KeyS'] || this.keys['ArrowDown'];
    const left  = this.keys['KeyA'] || this.keys['ArrowLeft'];
    const right = this.keys['KeyD'] || this.keys['ArrowRight'];
    const hand  = this.keys['Space'];
    const nitroKey = this.keys['KeyH'];

    const isBike = v.type === 'bike';
    const isSport = v.type === 'sport';
    const baseMax = isBike ? 35 : (isSport ? 38 : 31);
    const MAX_REV = isBike ? 8 : 10;
    const ACCEL   = isBike ? 22 : (isSport ? 24 : 17);
    const BRAKE_F = isBike ? 30 : 28;
    const FRICTION = 1.6;

    // Нитро
    p.nitroActive = !!(nitroKey && p.nitro > 2 && accel);
    if (p.nitroActive) {
      p.nitro = Math.max(0, p.nitro - 28 * dt);
    } else {
      p.nitro = Math.min(100, p.nitro + 6 * dt);
    }
    const maxSpeed = p.nitroActive ? baseMax * 1.32 : baseMax;
    const curAccel = p.nitroActive ? ACCEL * 1.65 : ACCEL;

    if (accel) p.speed += curAccel * dt;
    if (brake) p.speed -= BRAKE_F * dt;
    if (!accel && !brake) p.speed -= p.speed * FRICTION * dt;
    if (hand) p.speed -= p.speed * 8 * dt;

    p.speed = Math.max(-MAX_REV, Math.min(maxSpeed, p.speed));

    const steerFactor = Math.min(1, Math.abs(p.speed) / 6);
    const steerSpeed = 2.4 * steerFactor;
    const steerDir = p.speed >= 0 ? 1 : -1;

    if (left)  p.angle += steerSpeed * dt * steerDir;
    if (right) p.angle -= steerSpeed * dt * steerDir;

    const fwd = new THREE.Vector3(Math.sin(p.angle), 0, Math.cos(p.angle));
    const next = v.mesh.position.clone().addScaledVector(fwd, p.speed * dt);

    // Коллизия со зданиями
    const hitRadius = 1.45;
    if (this.checkCollision(next, hitRadius)) {
      if (Math.abs(p.speed) > 16) {
        this.hp = Math.max(0, this.hp - 8);
      }
      p.speed *= 0.05;
    } else {
      v.mesh.position.copy(next);
    }

    // Столкновение с трафиком (таран)
    for (const t of this.traffic) {
      if (t === v) continue;
      const dx = v.mesh.position.x - t.mesh.position.x;
      const dz = v.mesh.position.z - t.mesh.position.z;
      if (dx * dx + dz * dz < 7.2) {
        if (Math.abs(p.speed) > 14 && t.occupied === 'npc') {
          this.addWanted(1);
          p.speed *= 0.55;
        } else {
          p.speed *= 0.75;
        }
      }
    }

    v.mesh.position.x = Math.max(-WORLD_LIMIT - 10, Math.min(WORLD_LIMIT + 10, v.mesh.position.x));
    v.mesh.position.z = Math.max(-WORLD_LIMIT - 10, Math.min(WORLD_LIMIT + 10, v.mesh.position.z));
    v.mesh.rotation.y = p.angle;

    if (v.mesh.userData.wheels) {
      const spin = p.speed * dt * 2.6;
      v.mesh.userData.wheels.forEach(w => { w.rotation.x += spin; });
    }
  }

  updateTraffic(dt) {
    const playerPos = this.player.mode === 'vehicle' && this.player.vehicle
      ? this.player.vehicle.mesh.position
      : this.player.mesh.position;

    for (const t of this.traffic) {
      if (t.occupied === 'player') continue;
      if (t.occupied === false) continue; // припаркована

      // Полиция преследует при розыске
      if (this.wanted > 0 && t.type === 'police') {
        t.chasing = true;
      } else if (this.wanted === 0) {
        t.chasing = false;
      }

      if (t.chasing) {
        const dx = playerPos.x - t.mesh.position.x;
        const dz = playerPos.z - t.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        const targetAngle = Math.atan2(dx, dz);
        t.mesh.rotation.y = targetAngle;

        const chaseSpeed = Math.min(28, 15 + this.wanted * 2.2);
        if (dist > 3) {
          t.mesh.position.x += Math.sin(targetAngle) * chaseSpeed * dt;
          t.mesh.position.z += Math.cos(targetAngle) * chaseSpeed * dt;
        }
        if (dist < 3.5 && this.wanted > 0) {
          this.hp = Math.max(0, this.hp - 14 * dt);
        }
      } else {
        t.pos += t.dir * t.speed * dt;
        if (t.pos > WORLD_LIMIT + 12) t.pos = -(WORLD_LIMIT + 12);
        if (t.pos < -(WORLD_LIMIT + 12)) t.pos = WORLD_LIMIT + 12;
        this.applyTrafficTransform(t);
      }

      if (t.mesh.userData.wheels) {
        const spin = t.speed * dt * 2.2;
        t.mesh.userData.wheels.forEach(w => { w.rotation.x += spin; });
      }

      // Мигалки полиции
      if (t.mesh.userData.siren) {
        const s = t.mesh.userData.siren;
        const speed = t.chasing ? 0.022 : 0.012;
        const blink = Math.sin(performance.now() * speed) > 0;
        s.red.material.emissiveIntensity = blink ? 3.4 : 0.2;
        s.blue.material.emissiveIntensity = blink ? 0.2 : 3.4;
        if (s.lightR) s.lightR.intensity = blink ? 3.2 : 0.1;
        if (s.lightB) s.lightB.intensity = blink ? 0.1 : 3.2;
      }
    }
  }

  updatePeds(dt) {
    for (const p of this.peds) {
      p.walkPhase += p.speed * 3 * dt;

      if (p.ambient) {
        p.turnTimer -= dt;
        if (p.turnTimer <= 0) {
          p.turnTimer = 3 + Math.random() * 5;
          p.angle = p.baseAngle + (Math.random() > 0.5 ? 0 : Math.PI);
        }
      }

      p.mesh.position.x += Math.sin(p.angle) * p.speed * dt;
      p.mesh.position.z += Math.cos(p.angle) * p.speed * dt;
      p.mesh.rotation.y = p.angle;
      animateHumanWalk(p.mesh, p.walkPhase, p.ambient ? 0.85 : 1.0);

      if (!p.ambient) p.lifetime -= dt;
    }

    this.peds = this.peds.filter(p => {
      if (p.lifetime <= 0) {
        this.scene.remove(p.mesh);
        return false;
      }
      return true;
    });
  }

  updateBullets(dt) {
    for (const b of this.bullets) {
      b.mesh.position.addScaledVector(b.vel, dt);
      b.life -= dt;

      // Проверка попадания в трафик
      for (const t of this.traffic) {
        if (t.occupied === 'player') continue;
        const d = b.mesh.position.distanceTo(t.mesh.position);
        if (d < 2.0) {
          b.life = 0;
          this.spawnHitSpark(b.mesh.position);
          if (t.type === 'police') {
            this.addWanted(1);
          }
          break;
        }
      }
    }

    this.bullets = this.bullets.filter(b => {
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        return false;
      }
      return true;
    });

    for (const sp of this.particles) {
      sp.life -= dt;
      sp.mesh.scale.multiplyScalar(0.92);
    }
    this.particles = this.particles.filter(sp => {
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        return false;
      }
      return true;
    });
  }

  spawnHitSpark(pos) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.85 })
    );
    m.position.copy(pos);
    this.scene.add(m);
    this.particles.push({ mesh: m, life: 0.25 });
  }

  updateMission(dt) {
    if (!this.mission) return;
    const m = this.mission;
    m.group.rotation.y += dt * 1.6;
    m.outerCyl.position.y = 4.5 + Math.sin(performance.now() * 0.003) * 0.4;
    m.innerCyl.position.y = 4.5 - Math.sin(performance.now() * 0.004) * 0.3;

    const px = this.player.mode === 'foot'
      ? this.player.mesh.position.x
      : (this.player.vehicle ? this.player.vehicle.mesh.position.x : 0);
    const pz = this.player.mode === 'foot'
      ? this.player.mesh.position.z
      : (this.player.vehicle ? this.player.vehicle.mesh.position.z : 0);

    const dist = Math.hypot(px - m.x, pz - m.z);
    if (dist < 3.6) {
      this.money += 500;
      this.armor = 100;
      this.hp = Math.min(100, this.hp + 35);
      if (this.wanted > 0) this.wanted = 0;
      this.spawnMission();
    }
  }

  updateCamera(dt) {
    let targetPos;
    let lookTarget;
    let targetFov = this.baseFov;

    if (this.player.mode === 'foot') {
      const p = this.player.mesh.position;
      const a = this.player.angle;
      targetPos = new THREE.Vector3(
        p.x - Math.sin(a) * 5.5,
        3.6,
        p.z - Math.cos(a) * 5.5
      );
      lookTarget = new THREE.Vector3(p.x, 1.3, p.z);
    } else if (this.player.vehicle) {
      const p = this.player.vehicle.mesh.position;
      const a = this.player.angle;
      const dist = this.player.vehicle.type === 'bike' ? 9.2 : 10.5;
      const speedExtra = Math.min(1.5, Math.abs(this.player.speed) * 0.04);
      targetPos = new THREE.Vector3(
        p.x - Math.sin(a) * (dist + speedExtra),
        5.8,
        p.z - Math.cos(a) * (dist + speedExtra)
      );
      lookTarget = new THREE.Vector3(p.x, 1.3, p.z);

      if (this.player.nitroActive) targetFov = this.baseFov + 10;
      else if (Math.abs(this.player.speed) > 22) targetFov = this.baseFov + 5;
    } else {
      return;
    }

    const k = 1 - Math.pow(0.001, dt);
    this.camera.position.lerp(targetPos, k);
    this.camera.lookAt(lookTarget);

    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  updateHUD() {
    const hud = document.getElementById('hud');
    const prompt = document.getElementById('prompt');
    const moneyEl = document.getElementById('moneyVal');
    const starsEl = document.getElementById('starsVal');
    const hpBar = document.getElementById('hpBar');
    const arBar = document.getElementById('arBar');

    if (moneyEl) moneyEl.textContent = this.money;
    if (starsEl) {
      starsEl.textContent = '★'.repeat(this.wanted) + '☆'.repeat(5 - this.wanted);
    }
    if (hpBar) hpBar.style.width = `${Math.max(0, this.hp)}%`;
    if (arBar) arBar.style.width = `${Math.max(0, this.armor)}%`;

    if (hud) {
      if (this.player.mode === 'foot') {
        hud.innerHTML =
          `🚶 ПЕШКОМ ${this.player.isRunning ? '(БЕГ)' : ''}<br>` +
          `WASD — идти | Shift — бег | F — стрелять | E — сесть в машину`;
      } else {
        const speedKmh = Math.abs(this.player.speed * 3.6).toFixed(0);
        hud.innerHTML =
          `🚗 ТРАНСПОРТ — ${speedKmh} км/ч | НИТРО: ${Math.round(this.player.nitro)}%<br>` +
          `W/S — газ/тормоз | A/D — руль | Space — ручник | H — нитро | F — стрельба | E — выйти`;
      }
    }

    if (prompt) {
      if (this.wanted > 0) {
        prompt.style.display = 'block';
        prompt.style.color = '#ff4455';
        prompt.style.borderColor = '#ff4455';
        prompt.textContent = `⚠ РОЗЫСК ${'★'.repeat(this.wanted)} — ПОЛИЦИЯ ПРЕСЛЕДУЕТ!`;
      } else if (this.player.mode === 'foot') {
        let near = false;
        for (const t of this.traffic) {
          if (t.occupied === 'player') continue;
          if (this.player.mesh.position.distanceTo(t.mesh.position) < 5.0) {
            near = true;
            break;
          }
        }
        if (near) {
          prompt.style.display = 'block';
          prompt.style.color = '#ffee44';
          prompt.style.borderColor = '#ffee44';
          prompt.textContent = 'Нажми E — сесть в транспорт (выкинуть водителя)';
        } else {
          prompt.style.display = 'none';
        }
      } else {
        prompt.style.display = 'none';
      }
    }
  }

  updateMinimap() {
    if (!this.miniCtx) return;
    const ctx = this.miniCtx;
    const W = this.minimap.width, H = this.minimap.height;
    const cx = W / 2, cy = H / 2;
    const scale = 0.85;

    const px = this.player.mode === 'foot'
      ? this.player.mesh.position.x
      : (this.player.vehicle ? this.player.vehicle.mesh.position.x : 0);
    const pz = this.player.mode === 'foot'
      ? this.player.mesh.position.z
      : (this.player.vehicle ? this.player.vehicle.mesh.position.z : 0);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(5,5,16,0.78)';
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.fill();

    // Дороги
    ctx.strokeStyle = '#454a60';
    ctx.lineWidth = 2.5;
    for (const c of ROAD_CENTERS) {
      const dx = (c - px) * scale + cx;
      const dz = (c - pz) * scale + cy;
      ctx.beginPath(); ctx.moveTo(dx, 0); ctx.lineTo(dx, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, dz); ctx.lineTo(W, dz); ctx.stroke();
    }

    // Миссия
    if (this.mission) {
      const mx = (this.mission.x - px) * scale + cx;
      const my = (this.mission.z - pz) * scale + cy;
      ctx.fillStyle = '#ffee22';
      ctx.beginPath();
      ctx.arc(mx, my, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Трафик и копы
    for (const t of this.traffic) {
      const dx = (t.mesh.position.x - px) * scale + cx;
      const dy = (t.mesh.position.z - pz) * scale + cy;
      if (dx < 0 || dx > W || dy < 0 || dy > H) continue;
      ctx.fillStyle = t.type === 'police' ? '#2299ff' :
                      t.type === 'bike' ? '#ffaa22' : '#ff4466';
      ctx.fillRect(dx - 2.5, dy - 2.5, 5, 5);
    }

    // Стрелка игрока
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.player.angle + Math.PI);
    ctx.fillStyle = '#22ffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-5.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    new Game();
  } catch (err) {
    console.error('Game failed to start:', err);
  }
});
