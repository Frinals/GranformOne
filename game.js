import * as THREE from 'three';

// ============================================================
//  ПРОЦЕДУРНЫЕ ТЕКСТУРЫ (без внешних файлов = без загрузки)
// ============================================================

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#26262c';
  ctx.fillRect(0, 0, 512, 512);

  // шум
  for (let i = 0; i < 14000; i++) {
    const v = 28 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // трещины
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    let x = Math.random() * 512, y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let j = 0; j < 7; j++) {
      x += (Math.random() - 0.5) * 70;
      y += (Math.random() - 0.5) * 70;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBuildingTexture(baseColor, windowColor, floors, cols) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');

  // стена
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  // бетонный шум
  for (let i = 0; i < 9000; i++) {
    const a = Math.random() * 0.13;
    ctx.fillStyle = Math.random() > 0.5
      ? `rgba(0,0,0,${a})`
      : `rgba(255,255,255,${a})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  // окна
  const w = 512 / cols;
  const h = 512 / floors;
  const padX = w * 0.22;
  const padY = h * 0.22;

  for (let r = 0; r < floors; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * w + padX;
      const y = r * h + padY;
      const ww = w - padX * 2;
      const wh = h - padY * 2;

      // рама
      ctx.fillStyle = '#14141e';
      ctx.fillRect(x - 3, y - 3, ww + 6, wh + 6);

      // стекло — часть окон светится
      const lit = Math.random() > 0.72;
      ctx.fillStyle = lit ? windowColor : '#0a0a1a';
      ctx.fillRect(x, y, ww, wh);

      // блик
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, y, ww * 0.42, wh);

      // перекладина
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x + ww / 2 - 1, y, 2, wh);
    }
  }

  // витрины первого этажа
  ctx.fillStyle = '#1e1028';
  ctx.fillRect(0, 512 - h, 512, h);
  for (let col = 0; col < cols; col++) {
    const x = col * w + padX;
    const c2 = Math.random() > 0.5 ? '#ffcc44' : '#44ccff';
    ctx.fillStyle = c2;
    ctx.fillRect(x, 512 - h + padY, w - padX * 2, h - padY * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================
//  ИГРА
// ============================================================

class Game {
  constructor() {
    this.canvas = document.getElementById('game');

    // ---- рендерер ----
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x0a0a15);
    this.renderer.shadowMap.enabled = false; // выключено для FPS
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // ---- сцена ----
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x1a0a30, 110, 300);

    // ---- камера ----
    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.1,
      700
    );
    this.camera.position.set(0, 12, -18);

    // ---- свет ----
    this.scene.add(new THREE.AmbientLight(0x8899bb, 1.0));

    const sun = new THREE.DirectionalLight(0xffeedd, 1.5);
    sun.position.set(60, 120, 40);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xff44cc, 0.7);
    rim.position.set(-60, 40, -40);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0x44ccff, 0.4);
    fill.position.set(0, 30, 60);
    this.scene.add(fill);

    // ---- состояние ----
    this.blocks = [];       // AABB зданий для коллизий
    this.keys = {};
    this.speed = 0;
    this.angle = 0;
    this.started = false;

    // ---- мир ----
    this.buildSky();
    this.buildCity();
    this.buildPlayer();

    this.bindInput();
    this.bindUI();

    window.addEventListener('resize', () => this.onResize());

    this.clock = new THREE.Clock();
    this.animate();
  }

  // ---------------- SKY ----------------
  buildSky() {
    const geo = new THREE.SphereGeometry(600, 24, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x080820) },
        mid: { value: new THREE.Color(0x5a1080) },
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

  // ---------------- CITY ----------------
  buildCity() {
    const blockSize = 25;
    const gridCount = 7;
    const start = -gridCount * blockSize / 2;

    // ---- земля ----
    const asphalt = makeAsphaltTexture();
    asphalt.anisotropy = this.maxAniso;
    asphalt.repeat.set(60, 60);

    const groundMat = new THREE.MeshStandardMaterial({
      map: asphalt,
      roughness: 0.95,
      metalness: 0.05
    });
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 600),
      groundMat
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // ---- 4 варианта текстур зданий ----
    const texDefs = [
      { base: '#4a4858', win: '#ffcc44', floors: 14, cols: 5 },
      { base: '#3a3040', win: '#44ccff', floors: 10, cols: 6 },
      { base: '#5a4040', win: '#ff8844', floors: 18, cols: 4 },
      { base: '#404a55', win: '#44ffaa', floors: 12, cols: 5 }
    ];
    const buildingTextures = texDefs.map(d => {
      const t = makeBuildingTexture(d.base, d.win, d.floors, d.cols);
      t.anisotropy = this.maxAniso;
      return t;
    });

    // ---- генерируем здания ----
    const buildingData = [];
    const centerIdx = Math.floor(gridCount / 2);

    for (let bx = 0; bx < gridCount; bx++) {
      for (let bz = 0; bz < gridCount; bz++) {
        // центральный блок — пустая площадь (спавн игрока)
        if (bx === centerIdx && bz === centerIdx) continue;

        const cx = start + bx * blockSize + blockSize / 2;
        const cz = start + bz * blockSize + blockSize / 2;

        // ближе к центру — выше здания (силуэт города)
        const dist = Math.hypot(bx - centerIdx, bz - centerIdx);
        const boost = Math.max(0, 2 - dist * 0.3);

        const r = Math.random();
        if (r < 0.25) {
          // одна башня
          const w = blockSize - 8 - Math.random() * 3;
          const d = blockSize - 8 - Math.random() * 3;
          const h = (10 + Math.random() * 20) * (1 + boost * 0.9);
          buildingData.push({
            x: cx, z: cz, w, d, h,
            texIdx: Math.floor(Math.random() * 4)
          });
        } else if (r < 0.65) {
          // два здания рядом
          const half = (blockSize - 8) / 2;
          for (let s = -1; s <= 1; s += 2) {
            const h = (8 + Math.random() * 18) * (1 + boost * 0.7);
            buildingData.push({
              x: cx + s * (half / 2 + 0.5), z: cz,
              w: half - 1, d: blockSize - 8, h,
              texIdx: Math.floor(Math.random() * 4)
            });
          }
        } else {
          // четыре угловых здания
          const half = (blockSize - 8) / 2 - 1;
          for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
            const h = (6 + Math.random() * 18) * (1 + boost * 0.8);
            buildingData.push({
              x: cx + qx * (half / 2 + 0.5),
              z: cz + qz * (half / 2 + 0.5),
              w: half - 1, d: half - 1, h,
              texIdx: Math.floor(Math.random() * 4)
            });
          }
        }
      }
    }

    // ---- инстансинг по текстурам (4 draw call вместо ~200) ----
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const byTex = [[], [], [], []];
    for (const b of buildingData) byTex[b.texIdx].push(b);

    byTex.forEach((arr, idx) => {
      if (!arr.length) return;
      const mat = new THREE.MeshStandardMaterial({
        map: buildingTextures[idx],
        roughness: 0.85,
        metalness: 0.1
      });
      const inst = new THREE.InstancedMesh(boxGeo, mat, arr.length);
      inst.frustumCulled = true;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < arr.length; i++) {
        const b = arr[i];
        dummy.position.set(b.x, b.h / 2, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        this.blocks.push({
          x: b.x, z: b.z, w: b.w, d: b.d
        });
      }
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
    });

    // ---- фонари на перекрёстках ----
    const lampPositions = [];
    for (let i = 0; i <= gridCount; i++) {
      const x = start + i * blockSize;
      for (let j = 0; j <= gridCount; j++) {
        const z = start + j * blockSize;
        for (const ox of [-3, 3]) for (const oz of [-3, 3]) {
          lampPositions.push({ x: x + ox, z: z + oz });
        }
      }
    }

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 6, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x222233 });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);

    const bulbGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffddff,
      emissive: 0xff44cc,
      emissiveIntensity: 2.2
    });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);

    const dummy = new THREE.Object3D();
    lampPositions.forEach((p, i) => {
      dummy.position.set(p.x, 3, p.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 6.2, p.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    this.scene.add(poleInst, bulbInst);
  }

  // ---------------- PLAYER CAR ----------------
  buildPlayer() {
    this.car = new THREE.Group();

    // кузов
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff2bd6,
      metalness: 0.7,
      roughness: 0.25
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 4), bodyMat);
    body.position.y = 0.75;
    this.car.add(body);

    // кабина
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x111122,
      metalness: 0.9,
      roughness: 0.15
    });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 2), cabinMat);
    cabin.position.set(0, 1.45, -0.2);
    this.car.add(cabin);

    // колёса
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14);
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a0a, metalness: 0.3, roughness: 0.7
    });
    for (const [wx, wz] of [
      [-1.05, 1.35], [1.05, 1.35],
      [-1.05, -1.35], [1.05, -1.35]
    ]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.42, wz);
      this.car.add(w);
    }

    // фары
    const hlGeo = new THREE.BoxGeometry(0.5, 0.2, 0.1);
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xffffdd, emissiveIntensity: 2
    });
    const hl1 = new THREE.Mesh(hlGeo, hlMat);
    hl1.position.set(-0.65, 0.85, 2.02);
    this.car.add(hl1);
    const hl2 = new THREE.Mesh(hlGeo, hlMat);
    hl2.position.set(0.65, 0.85, 2.02);
    this.car.add(hl2);

    // стоп-сигналы
    const tlMat = new THREE.MeshStandardMaterial({
      color: 0xff2222, emissive: 0xff0000, emissiveIntensity: 2
    });
    const tl1 = new THREE.Mesh(hlGeo, tlMat);
    tl1.position.set(-0.65, 0.85, -2.02);
    this.car.add(tl1);
    const tl2 = new THREE.Mesh(hlGeo, tlMat);
    tl2.position.set(0.65, 0.85, -2.02);
    this.car.add(tl2);

    // прожектор фар
    const spot = new THREE.SpotLight(0xffffee, 4, 55, Math.PI / 5, 0.4, 1.5);
    spot.position.set(0, 1.2, 2);
    spot.target.position.set(0, 0.2, 15);
    this.car.add(spot, spot.target);

    // неоновая подсветка
    const glow = new THREE.PointLight(0xff2bd6, 1.6, 7, 2);
    glow.position.set(0, 0.2, 0);
    this.car.add(glow);

    this.car.position.set(0, 0, 0);
    this.scene.add(this.car);
  }

  // ---------------- INPUT ----------------
  bindInput() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  // ---------------- UI / КНОПКА ----------------
  bindUI() {
    const overlay = document.getElementById('startOverlay');
    const newBtn = document.getElementById('newGameBtn');
    const hud = document.getElementById('hud');

    const start = () => {
      if (this.started) return;
      overlay.classList.add('hidden');
      if (hud) hud.classList.remove('hidden');
      this.started = true;
      this.clock.getDelta(); // сброс накопленного dt
    };

    if (!overlay) {
      console.error('❌ #startOverlay не найден в index.html');
      return;
    }

    // Кнопка NEW GAME — только она
    if (newBtn) {
      newBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        start();
      });
    }

    // Клик по пустому месту оверлея — тоже старт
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

  // ---------------- UPDATE ----------------
  update(dt) {
    if (!this.started) return;

    const accel = this.keys['KeyW'] || this.keys['ArrowUp'];
    const brake = this.keys['KeyS'] || this.keys['ArrowDown'];
    const left  = this.keys['KeyA'] || this.keys['ArrowLeft'];
    const right = this.keys['KeyD'] || this.keys['ArrowRight'];
    const hand  = this.keys['Space'];

    const MAX_SPEED   = 26;   // ед/сек вперёд
    const MAX_REVERSE = 10;   // ед/сек назад
    const ACCEL       = 16;
    const BRAKE       = 28;
    const FRICTION    = 1.8;  // сила торможения без газа

    // газ / тормоз
    if (accel) this.speed += ACCEL * dt;
    if (brake) this.speed -= BRAKE * dt;

    // трение при движении без ввода
    if (!accel && !brake) {
      this.speed -= this.speed * FRICTION * dt;
    }

    // ручник
    if (hand) {
      this.speed -= this.speed * 8 * dt;
    }

    // ограничение скорости
    this.speed = Math.max(-MAX_REVERSE, Math.min(MAX_SPEED, this.speed));

    // руль (зависит от скорости)
    const steerFactor = Math.min(1, Math.abs(this.speed) / 8);
    const steerDir = this.speed >= 0 ? 1 : -1;
    const steerSpeed = 2.2 * steerFactor * steerDir;

    if (left)  this.angle += steerSpeed * dt;
    if (right) this.angle -= steerSpeed * dt;

    // следующая позиция
    const fwd = new THREE.Vector3(Math.sin(this.angle), 0, Math.cos(this.angle));
    const next = this.car.position.clone().addScaledVector(fwd, this.speed * dt);

    // коллизия с домами (AABB вокруг машины)
    const carHalf = 1.5;
    let hit = false;
    for (const b of this.blocks) {
      if (next.x + carHalf > b.x - b.w / 2 &&
          next.x - carHalf < b.x + b.w / 2 &&
          next.z + carHalf > b.z - b.d / 2 &&
          next.z - carHalf < b.z + b.d / 2) {
        hit = true;
        break;
      }
    }

    if (!hit) {
      this.car.position.copy(next);
    } else {
      this.speed *= 0.1;
    }

    // границы мира
    const limit = 190;
    if (Math.abs(this.car.position.x) > limit) {
      this.car.position.x = Math.sign(this.car.position.x) * limit;
      this.speed *= 0.3;
    }
    if (Math.abs(this.car.position.z) > limit) {
      this.car.position.z = Math.sign(this.car.position.z) * limit;
      this.speed *= 0.3;
    }

    // вращение машины
    this.car.rotation.y = this.angle;

    // камера — сзади и выше, плавно
    const camDist = 10;
    const camHeight = 6;
    const camTarget = new THREE.Vector3(
      this.car.position.x - Math.sin(this.angle) * camDist,
      camHeight,
      this.car.position.z - Math.cos(this.angle) * camDist
    );
    const lerpFactor = 1 - Math.pow(0.001, dt); // frame-rate independent
    this.camera.position.lerp(camTarget, lerpFactor);
    this.camera.lookAt(
      this.car.position.x,
      this.car.position.y + 1.2,
      this.car.position.z
    );

    // HUD
    const hud = document.getElementById('hud');
    if (hud) {
      hud.textContent =
        `SPEED: ${Math.abs(this.speed * 3.6).toFixed(0)} km/h   |   WASD / Arrows  •  SPACE handbrake`;
    }
  }

  // ---------------- LOOP ----------------
  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

// ---- ТОЧКА ВХОДА ----
window.addEventListener('DOMContentLoaded', () => {
  try {
    new Game();
  } catch (err) {
    console.error('❌ Ошибка запуска игры:', err);
  }
});
 
