import * as THREE from 'three';
import { makeHuman, animateHuman, attachGun } from './human.js';

const ROADS = [-120, -80, -40, 0, 40, 80, 120];
const LANE = 2.6, LIM = 130, ROADW = 10, IX = 700, IZ = 700, FH = 4.5;

const WEPS = {
  pistol:  { n: 'ПИСТОЛЕТ', mag: 30, res: 90,  dmg: 1, rate: 0.22, spread: 0.02,  pel: 1, price: 200,  s: 1 },
  smg:     { n: 'ПП',       mag: 40, res: 160, dmg: 1, rate: 0.09, spread: 0.045, pel: 1, price: 400,  s: 2 },
  shotgun: { n: 'ДРОБОВИК', mag: 8,  res: 32,  dmg: 3, rate: 0.65, spread: 0.11,  pel: 6, price: 700,  s: 3 },
  rifle:   { n: 'ВИНТОВКА', mag: 30, res: 120, dmg: 2, rate: 0.12, spread: 0.015, pel: 1, price: 1100, s: 4 }
};

function rcol() {
  const c = [0xff2255, 0x22ff88, 0x2277ff, 0xffaa22, 0xff22dd, 0x22ddff, 0xe6e8f0, 0xb82020, 0x282c3a, 0x5a8a22, 0xff5500, 0x8a30ff];
  return c[Math.floor(Math.random() * c.length)];
}

class SFX {
  constructor() { this.c = null; this.e = null; this.s = null; }
  init() {
    if (this.c) return;
    try { this.c = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  res() { if (this.c && this.c.state === 'suspended') this.c.resume(); }
  shot(k = 1) {
    if (!this.c) return;
    const t = this.c.currentTime;
    const o = this.c.createOscillator(), g = this.c.createGain();
    o.type = k === 3 ? 'sawtooth' : 'square';
    o.frequency.setValueAtTime(k === 3 ? 95 : 185, t);
    o.frequency.exponentialRampToValueAtTime(35, t + (k === 3 ? 0.17 : 0.08));
    g.gain.setValueAtTime(k === 3 ? 0.25 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (k === 3 ? 0.2 : 0.09));
    o.connect(g); g.connect(this.c.destination);
    o.start(t); o.stop(t + 0.22);
  }
  cash() {
    if (!this.c) return;
    const t = this.c.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = this.c.createOscillator(), g = this.c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.1, t + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.12);
      o.connect(g); g.connect(this.c.destination);
      o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.13);
    });
  }
  engine(on, r = 0) {
    if (!this.c) return;
    if (on && !this.e) {
      this.e = this.c.createOscillator();
      const g = this.c.createGain();
      this.e.type = 'sawtooth'; this.e.frequency.value = 55; g.gain.value = 0.03;
      this.e.connect(g); g.connect(this.c.destination); this.e.start(); this.eg = g;
    } else if (!on && this.e) {
      try { this.e.stop(); } catch (e) {}
      this.e = null;
    }
    if (this.e) this.e.frequency.setTargetAtTime(48 + r * 120, this.c.currentTime, 0.08);
  }
  police(on) {
    if (!this.c) return;
    if (on && !this.s) {
      this.s = this.c.createOscillator();
      const g = this.c.createGain();
      this.s.type = 'triangle'; this.s.frequency.value = 640; g.gain.value = 0.022;
      this.s.connect(g); g.connect(this.c.destination); this.s.start();
    } else if (!on && this.s) {
      try { this.s.stop(); } catch (e) {}
      this.s = null;
    }
  }
}

/* ---------- TEXTURES ---------- */
function groundTex(s = 512) {
  const c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#161820'); g.addColorStop(0.5, '#1d1f2b'); g.addColorStop(1, '#12141c');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 15000; i++) {
    const v = 20 + Math.floor(Math.random() * 34);
    x.fillStyle = `rgb(${v},${v},${v + 6})`;
    x.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  }
  const gl = ['rgba(255,43,214,.075)', 'rgba(34,234,255,.075)', 'rgba(120,44,255,.06)'];
  for (let i = 0; i < 18; i++) {
    const gx = Math.random() * s, gy = Math.random() * s, r = 45 + Math.random() * 90;
    const rg = x.createRadialGradient(gx, gy, 2, gx, gy, r);
    rg.addColorStop(0, gl[i % 3]); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roadTex() {
  const c = document.createElement('canvas'); c.width = 160; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#0f1118'; x.fillRect(0, 0, 160, 512);
  for (let i = 0; i < 6000; i++) {
    const v = 14 + Math.floor(Math.random() * 22);
    x.fillStyle = `rgb(${v},${v},${v + 5})`;
    x.fillRect(Math.random() * 160, Math.random() * 512, 2, 2);
  }
  x.fillStyle = 'rgba(255,43,214,.055)'; x.fillRect(20, 0, 22, 512);
  x.fillStyle = 'rgba(34,234,255,.055)'; x.fillRect(118, 0, 22, 512);
  x.fillStyle = '#ffdd33';
  for (let y = 0; y < 512; y += 64) { x.fillRect(75, y, 4, 34); x.fillRect(81, y, 4, 34); }
  x.fillStyle = '#dcdcdc'; x.fillRect(8, 0, 3, 512); x.fillRect(149, 0, 3, 512);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function swTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#3d3f4b'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cwTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#e6e6ee';
  for (let p = 6; p < 250; p += 26) x.fillRect(p, 4, 14, 56);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function bldTex(base, win, acc, style = 0, sign = '') {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 512, 512);

  if (style === 0) {
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1;
    for (let y = 0; y < 512; y += 14) {
      x.beginPath(); x.moveTo(0, y); x.lineTo(512, y); x.stroke();
      for (let p = (y / 14 % 2) * 16; p < 512; p += 32) {
        x.beginPath(); x.moveTo(p, y); x.lineTo(p, y + 14); x.stroke();
      }
    }
  } else if (style === 1) {
    x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2;
    for (let p = 0; p < 512; p += 64) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, 512); x.stroke(); }
    for (let p = 0; p < 512; p += 42) { x.beginPath(); x.moveTo(0, p); x.lineTo(512, p); x.stroke(); }
  } else {
    x.fillStyle = 'rgba(0,0,0,.22)';
    for (let p = 0; p < 512; p += 48) x.fillRect(p, 0, 6, 512);
  }

  for (let i = 0; i < 4500; i++) {
    const a = Math.random() * 0.12;
    x.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const cols = style === 1 ? 5 : 4, rows = style === 1 ? 10 : 8;
  const w = 512 / cols, h = 512 / rows;
  for (let r = 1; r < rows; r++) for (let co = 0; co < cols; co++) {
    const px = co * w + w * 0.18, py = r * h + h * 0.18;
    const ww = w * 0.64, wh = h * 0.64;
    x.fillStyle = '#07080e'; x.fillRect(px - 4, py - 4, ww + 8, wh + 8);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(px - 4, py - 4, ww + 8, 3);
    if (Math.random() > 0.64) {
      const g = x.createLinearGradient(px, py, px, py + wh);
      g.addColorStop(0, win); g.addColorStop(1, '#101220');
      x.fillStyle = g;
    } else x.fillStyle = '#0a0c16';
    x.fillRect(px, py, ww, wh);
    x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(px, py, ww * 0.38, wh);
    x.fillStyle = 'rgba(0,0,0,.55)';
    x.fillRect(px + ww / 2 - 1, py, 2, wh);
    x.fillRect(px, py + wh / 2 - 1, ww, 2);
  }

  x.fillStyle = '#06070c'; x.fillRect(0, 512 - h, 512, h);
  for (let co = 0; co < cols; co++) {
    const px = co * w + w * 0.1, py = 512 - h + h * 0.16, ww = w * 0.8, wh = h * 0.68;
    x.fillStyle = acc; x.fillRect(px, py, ww, wh);
    x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(px, py, ww, wh * 0.24);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(px + 4, py + wh * 0.24, ww * 0.35, wh * 0.72);
    x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(px + ww * 0.68, py + wh * 0.28, ww * 0.22, wh * 0.72);
  }
  x.fillStyle = acc; x.fillRect(0, 0, 512, 6);

  if (sign) {
    x.fillStyle = 'rgba(5,5,12,.9)'; x.fillRect(0, 512 - h - 46, 512, 46);
    x.strokeStyle = acc; x.lineWidth = 4; x.strokeRect(4, 512 - h - 42, 504, 38);
    x.fillStyle = acc; x.font = 'bold 28px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(sign, 256, 512 - h - 22);
  }

  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plateTex(s) {
  const c = document.createElement('canvas'); c.width = 160; c.height = 48;
  const x = c.getContext('2d');
  x.fillStyle = '#f2f4f8'; x.fillRect(0, 0, 160, 48);
  x.strokeStyle = '#1a2a55'; x.lineWidth = 3; x.strokeRect(3, 3, 154, 42);
  x.fillStyle = '#101010'; x.font = 'bold 20px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(s, 80, 25);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function poolTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,220,255,.5)');
  g.addColorStop(0.45, 'rgba(255,44,214,.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- VEHICLES ---------- */
function wheel(r = 0.37, w = 0.25) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.92 }));
  tire.rotation.z = Math.PI / 2; g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.015, 16), new THREE.MeshStandardMaterial({ color: 0xcfd4e2, metalness: 0.92, roughness: 0.2 }));
  rim.rotation.z = Math.PI / 2; g.add(rim);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.032, r * 1.08), new THREE.MeshStandardMaterial({ color: 0xcfd4e2, metalness: 0.9 }));
    sp.rotation.x = (i / 5) * Math.PI; g.add(sp);
  }
  return g;
}

function car(color, type = 'sedan') {
  const g = new THREE.Group();
  const isPol = type === 'police', isTax = type === 'taxi', isSp = type === 'sport';
  const bc = isPol ? 0xf0f3f8 : (isTax ? 0xffcc00 : color);
  const paint = new THREE.MeshPhysicalMaterial({ color: bc, metalness: 0.72, roughness: isSp ? 0.16 : 0.24, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x101118, metalness: 0.55, roughness: 0.45 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1624, roughness: 0.06, transparent: true, opacity: 0.82 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe0e6f2, metalness: 0.95, roughness: 0.15 });

  const L = isSp ? 4.15 : 4.1, W = 1.86, hL = L / 2, bY = 0.48;
  const sh = new THREE.Shape();
  if (isSp) {
    sh.moveTo(-hL, bY); sh.lineTo(-hL - 0.04, bY + 0.36); sh.lineTo(-hL + 0.34, bY + 0.42);
    sh.lineTo(-hL + 0.85, bY + 0.78); sh.lineTo(hL - 1.55, bY + 0.82); sh.lineTo(hL - 0.85, bY + 0.5);
    sh.lineTo(hL - 0.08, bY + 0.36); sh.lineTo(hL, bY + 0.26); sh.lineTo(hL, bY); sh.closePath();
  } else {
    sh.moveTo(-hL, bY); sh.lineTo(-hL, bY + 0.34); sh.lineTo(-hL + 0.18, bY + 0.42);
    sh.lineTo(-hL + 0.85, bY + 0.84); sh.lineTo(hL - 1.35, bY + 0.86); sh.lineTo(hL - 0.72, bY + 0.46);
    sh.lineTo(hL - 0.08, bY + 0.38); sh.lineTo(hL, bY + 0.22); sh.lineTo(hL, bY); sh.closePath();
  }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
  geo.rotateY(Math.PI / 2); geo.translate(-W / 2, 0, 0);
  g.add(new THREE.Mesh(geo, paint));

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.15, L - 0.15), trim);
  skirt.position.y = 0.42; g.add(skirt);

  const sw = new THREE.Mesh(new THREE.BoxGeometry(W + 0.015, 0.35, isSp ? 1.18 : 1.5), glass);
  sw.position.set(0, 1.06, -0.18); g.add(sw);

  const ws = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.24, 0.62), glass);
  ws.position.set(0, 1.04, 1.05); ws.rotation.x = -0.58; g.add(ws);

  const rg = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.26, 0.52), glass);
  rg.position.set(0, 1.06, -1.32); rg.rotation.x = 0.56; g.add(rg);

  const gr = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.06), trim);
  gr.position.set(0, 0.67, hL + 0.02); g.add(gr);

  for (let i = -1; i <= 1; i++) {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.02, 0.07), chrome);
    sl.position.set(0, 0.67 + i * 0.045, hL + 0.035); g.add(sl);
  }

  [-W / 2 - 0.09, W / 2 + 0.09].forEach(mx => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.09), paint);
    m.position.set(mx, 0.97, 0.76); g.add(m);
  });

  const hlM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff8dd, emissiveIntensity: 3 });
  [-0.64, 0.64].forEach(hx => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.04), hlM);
    l.position.set(hx, 0.68, hL + 0.03); g.add(l);
  });

  const tlM = new THREE.MeshStandardMaterial({ color: 0xff1a1a, emissive: 0xff0000, emissiveIntensity: 2.4 });
  [-0.64, 0.64].forEach(tx => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.04), tlM);
    t.position.set(tx, 0.72, -hL - 0.04); g.add(t);
  });

  const pM = new THREE.MeshBasicMaterial({ map: plateTex(isPol ? 'POLICE' : (isTax ? 'TAXI 24' : 'GRF ' + Math.floor(100 + Math.random() * 899))) });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.15), pM);
  pf.position.set(0, 0.45, hL + 0.14); g.add(pf);
  const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.15), pM);
  pr.position.set(0, 0.48, -hL - 0.14); pr.rotation.y = Math.PI; g.add(pr);

  const wh = [];
  [[-W / 2 + 0.06, 0.37, 1.26], [W / 2 - 0.06, 0.37, 1.26], [-W / 2 + 0.06, 0.37, -1.26], [W / 2 - 0.06, 0.37, -1.26]].forEach(([x, y, z]) => {
    const w = wheel(0.37, 0.25);
    w.position.set(x, y, z); g.add(w); wh.push(w);
  });

  if (isSp) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.06, 0.34), trim);
    wing.position.set(0, 1.16, -hL + 0.14); g.add(wing);
  }

  if (isPol) {
    const sM = new THREE.MeshStandardMaterial({ color: 0x1234cc, roughness: 0.35 });
    [-W / 2 - 0.015, W / 2 + 0.015].forEach(sx => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 2.2), sM);
      s.position.set(sx, 0.77, 0); g.add(s);
    });

    const dM = new THREE.MeshBasicMaterial({ map: plateTex('POLICE 911') });
    [-W / 2 - 0.022, W / 2 + 0.022].forEach((dx, i) => {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.25), dM);
      d.position.set(dx, 0.78, 0); d.rotation.y = i === 0 ? -Math.PI / 2 : Math.PI / 2; g.add(d);
    });

    const bb = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.34), trim);
    bb.position.set(0, 1.62, -0.15); g.add(bb);

    const red = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 3 }));
    red.position.set(-0.36, 1.68, -0.15); g.add(red);

    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), new THREE.MeshStandardMaterial({ color: 0x0055ff, emissive: 0x0055ff, emissiveIntensity: 3 }));
    blue.position.set(0.36, 1.68, -0.15); g.add(blue);

    const lr = new THREE.PointLight(0xff0000, 2.2, 11); lr.position.set(-0.36, 1.72, -0.15); g.add(lr);
    const lb = new THREE.PointLight(0x0055ff, 2.2, 11); lb.position.set(0.36, 1.72, -0.15); g.add(lb);
    g.userData.siren = { red, blue, lr, lb };
  }

  if (isTax) {
    const sg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.17, 0.22), new THREE.MeshStandardMaterial({ color: 0xffee44, emissive: 0xffaa00, emissiveIntensity: 1.5 }));
    sg.position.set(0, 1.63, -0.15); g.add(sg);
  }

  g.userData.wheels = wh;
  g.userData.type = type;
  return g;
}

function bike(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.78, roughness: 0.22, clearcoat: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc2c8d6, metalness: 0.92, roughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.72 });

  const fr = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 1.15), dark); fr.position.y = 0.68; g.add(fr);
  const tk = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), paint); tk.scale.set(0.9, 0.72, 1.45); tk.position.set(0, 0.94, 0.14); g.add(tk);
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.56), dark); st.position.set(0, 0.92, -0.34); g.add(st);

  [-0.14, 0.14].forEach(fx => {
    const fk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), metal);
    fk.position.set(fx, 0.72, 0.62); fk.rotation.x = 0.28; g.add(fk);
  });
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.64, 8), metal);
  hb.rotation.z = Math.PI / 2; hb.position.set(0, 1.14, 0.5); g.add(hb);

  const wF = wheel(0.36, 0.15); wF.position.set(0, 0.36, 0.78); g.add(wF);
  const wR = wheel(0.36, 0.19); wR.position.set(0, 0.36, -0.78); g.add(wR);

  const rd = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.25), new THREE.MeshStandardMaterial({ color: 0x1a1c26 }));
  tr.position.set(0, 1.3, -0.08); tr.rotation.x = -0.34; rd.add(tr);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), new THREE.MeshPhysicalMaterial({ color: 0x12141c, metalness: 0.4, roughness: 0.25, clearcoat: 0.8 }));
  hl.position.set(0, 1.64, 0.02); rd.add(hl);
  const vh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.075, 0.06), new THREE.MeshStandardMaterial({ color: 0x081018, metalness: 0.9, roughness: 0.1 }));
  vh.position.set(0, 1.65, 0.135); rd.add(vh);
  g.add(rd);

  g.userData.wheels = [wF, wR];
  g.userData.type = 'bike';
  return g;
}

/* ---------- GAME ---------- */
class Game {
  constructor() {
    this.sfx = new SFX();
    this.canvas = document.getElementById('game');
    this.mm = document.getElementById('mm');
    this.mmC = this.mm.getContext('2d');
    this.fmO = document.getElementById('fmO');
    this.fmCv = document.getElementById('fmCv');
    this.fmC = this.fmCv.getContext('2d');

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x070712);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x120622, 120, 330);
    this.baseFov = 64;
    this.camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 900);
    this.camera.position.set(0, 7, -12);

    this.scene.add(new THREE.AmbientLight(0x8a9acc, 0.88));
    const moon = new THREE.DirectionalLight(0xd0e0ff, 1.25); moon.position.set(70, 140, 50); this.scene.add(moon);
    const rim = new THREE.DirectionalLight(0xff2bd6, 0.72); rim.position.set(-70, 50, -60); this.scene.add(rim);
    const cy = new THREE.DirectionalLight(0x22eaff, 0.45); cy.position.set(60, 30, 70); this.scene.add(cy);

    this.blocks = [];
    this.allB = [];
    this.enters = [];
    this.guns = [];
    this.traffic = [];
    this.peds = [];
    this.bullets = [];
    this.sparks = [];
    this.keys = {};

    this.started = false;
    this.dead = false;
    this.money = 0;
    this.hp = 100;
    this.armor = 100;
    this.wanted = 0;
    this.wantedT = 0;
    this.shootCD = 0;
    this.reloadT = 0;

    this.wk = 'pistol';
    this.ws = {};
    for (const k of Object.keys(WEPS)) this.ws[k] = { mag: WEPS[k].mag, res: WEPS[k].res };

    this.P = {
      mesh: null, mode: 'foot', angle: 0, speed: 0, veh: null,
      walk: 0, run: false, aim: false, nitro: 100, nitroA: false,
      floor: 0, iMode: null, ret: new THREE.Vector3(), retA: 0
    };
    this.mission = null;

    // Bind UI first so start button always works
    this.bindUI();
    this.bindMap();
    this.bindShop();
    this.bindInput();
    this.bindTouch();

    this.buildSky();
    this.buildWorld();
    this.buildInteriors();
    this.buildPlayer();
    this.buildTraffic();
    this.buildPeds();
    this.spawnMission();

    this.orient();
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.orient(), 150));

    this.clock = new THREE.Clock();
    this.animate();
  }

  orient() {
    const p = window.innerHeight > window.innerWidth;
    document.body.classList.toggle('fl', p);
    this.onResize();
  }

  onResize() {
    const r = document.body.classList.contains('fl');
    const w = r ? window.innerHeight : window.innerWidth;
    const h = r ? window.innerWidth : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, ('ontouchstart' in window) ? 1.5 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  addBox(parent, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  buildSky() {
    const g = new THREE.SphereGeometry(750, 24, 16);
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x050512) },
        mid: { value: new THREE.Color(0x4a0c70) },
        bot: { value: new THREE.Color(0xff2bd6) }
      },
      vertexShader: `varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 p;
        void main(){ float h=normalize(p).y*.5+.5; vec3 c=h<.5?mix(bot,mid,h*2.0):mix(mid,top,(h-.5)*2.0); gl_FragColor=vec4(c,1.0); }`
    });
    this.scene.add(new THREE.Mesh(g, m));
  }

  buildWorld() {
    const gt = groundTex(); gt.anisotropy = this.maxAniso; gt.repeat.set(42, 42);
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.7, metalness: 0.2 }));
    gr.rotation.x = -Math.PI / 2; this.scene.add(gr);

    const rb = roadTex(); rb.anisotropy = this.maxAniso;
    for (const c of ROADS) {
      const hT = rb.clone(); hT.needsUpdate = true; hT.repeat.set(1, 9); hT.rotation = Math.PI / 2; hT.center.set(0.5, 0.5);
      const hr = new THREE.Mesh(new THREE.PlaneGeometry(320, ROADW), new THREE.MeshStandardMaterial({ map: hT, roughness: 0.64, metalness: 0.22 }));
      hr.rotation.x = -Math.PI / 2; hr.position.set(0, 0.02, c); this.scene.add(hr);

      const vT = rb.clone(); vT.needsUpdate = true; vT.repeat.set(1, 9);
      const vr = new THREE.Mesh(new THREE.PlaneGeometry(ROADW, 320), new THREE.MeshStandardMaterial({ map: vT, roughness: 0.64, metalness: 0.22 }));
      vr.rotation.x = -Math.PI / 2; vr.position.set(c, 0.021, 0); this.scene.add(vr);
    }

    const bc = [];
    for (let i = 0; i < ROADS.length - 1; i++) bc.push((ROADS[i] + ROADS[i + 1]) / 2);

    const swT = swTex(); swT.repeat.set(4, 4);
    const swM = new THREE.MeshStandardMaterial({ map: swT, roughness: 0.9 });
    for (const bx of bc) for (const bz of bc) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), swM);
      s.rotation.x = -Math.PI / 2; s.position.set(bx, 0.03, bz); this.scene.add(s);
    }

    const cwM = new THREE.MeshBasicMaterial({ map: cwTex(), transparent: true, depthWrite: false });
    for (const rx of ROADS) for (const rz of ROADS) for (const s of [-1, 1]) {
      const c1 = new THREE.Mesh(new THREE.PlaneGeometry(ROADW, 2.4), cwM);
      c1.rotation.x = -Math.PI / 2; c1.rotation.z = Math.PI / 2;
      c1.position.set(rx, 0.036, rz + s * (ROADW / 2 + 1.2)); this.scene.add(c1);

      const c2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, ROADW), cwM);
      c2.rotation.x = -Math.PI / 2;
      c2.position.set(rx + s * (ROADW / 2 + 1.2), 0.036, rz); this.scene.add(c2);
    }

    const tds = [
      { b: '#5b3828', w: '#ffcc44', a: '#ff44aa', s: 0 },
      { b: '#343a4a', w: '#44ccff', a: '#22eaff', s: 1 },
      { b: '#4a3525', w: '#ff9944', a: '#ff6600', s: 0 },
      { b: '#2f3b42', w: '#44ffaa', a: '#22ff88', s: 1 },
      { b: '#4f3d5c', w: '#ff44dd', a: '#ff2bd6', s: 2 },
      { b: '#28323c', w: '#ffee66', a: '#ffee44', s: 2 }
    ];
    const bT = t => { const x = bldTex(t.b, t.w, t.a, t.s); x.anisotropy = this.maxAniso; return x; };
    const bTextures = tds.map(bT);
    const eT = bT({ b: '#2d3e5c', w: '#66ddff', a: '#22ddff', s: 1 });
    const gT = bldTex('#4a2a1a', '#ffbb44', '#ffaa22', 0, 'GUN SHOP');
    gT.anisotropy = this.maxAniso;

    const sp = new Map();
    [[0, 0], [0, 6], [6, 0], [6, 6]].forEach(([x, z]) => sp.set(`${x},${z}`, 'gun'));
    [[1, 1], [1, 5], [5, 1], [5, 5], [3, 0]].forEach(([x, z]) => { if (!sp.has(`${x},${z}`)) sp.set(`${x},${z}`, 'enter'); });

    const bData = [];
    for (let ix = 0; ix < bc.length; ix++) for (let iz = 0; iz < bc.length; iz++) {
      const bx = bc[ix], bz = bc[iz], sp_ = sp.get(`${ix},${iz}`);
      if (sp_ === 'gun') {
        const w = 16, d = 13, h = 9.5;
        const g = this.enterableB(w, d, h, gT, 0xffaa22, true);
        g.position.set(bx, 0, bz); this.scene.add(g);

        this.blocks.push({ x: bx, z: bz - 1, w, d: d - 2.2 });
        this.blocks.push({ x: bx - w / 2 + 0.5, z: bz, w: 1.2, d });
        this.blocks.push({ x: bx + w / 2 - 0.5, z: bz, w: 1.2, d });

        const door = { x: bx, z: bz + d / 2 + 1.7 };
        this.guns.push({ x: bx, z: bz, dx: door.x, dz: door.z, w, d });
        this.enters.push({ x: door.x, z: door.z, bx, bz, type: 'gun', title: 'ОРУЖЕЙНЫЙ', w, d });
        bData.push({ x: bx, z: bz, w, d, h, special: 'gun' });
        continue;
      }
      if (sp_ === 'enter') {
        const w = 18, d = 16, h = 26 + Math.random() * 14;
        const g = this.enterableB(w, d, h, eT, 0x22ddff, false);
        g.position.set(bx, 0, bz); this.scene.add(g);

        this.blocks.push({ x: bx, z: bz - 1, w, d: d - 2.2 });
        this.blocks.push({ x: bx - w / 2 + 0.5, z: bz, w: 1.2, d });
        this.blocks.push({ x: bx + w / 2 - 0.5, z: bz, w: 1.2, d });

        const door = { x: bx, z: bz + d / 2 + 1.7 };
        this.enters.push({ x: door.x, z: door.z, bx, bz, type: 'tower', title: 'ДОМ • 3 ЭТАЖА', w, d });
        bData.push({ x: bx, z: bz, w, d, h, special: 'enter' });
        continue;
      }

      const r = Math.random();
      if (r < 0.38) {
        bData.push({ x: bx, z: bz, w: 20 + Math.random() * 3, d: 20 + Math.random() * 3, h: 16 + Math.random() * 36, tex: Math.floor(Math.random() * 6) });
      } else if (r < 0.76) {
        for (const s of [-1, 1]) bData.push({ x: bx + s * 6.5, z: bz, w: 10, d: 20 + Math.random() * 3, h: 12 + Math.random() * 28, tex: Math.floor(Math.random() * 6) });
      } else {
        for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
          bData.push({ x: bx + qx * 6.5, z: bz + qz * 6.5, w: 10, d: 10, h: 10 + Math.random() * 24, tex: Math.floor(Math.random() * 6) });
        }
      }
    }
    this.allB = bData;

    const byT = tds.map(() => []);
    for (const b of bData) if (!b.special) byT[b.tex].push(b);

    const box = new THREE.BoxGeometry(1, 1, 1);
    const dm = new THREE.Object3D();

    byT.forEach((a, i) => {
      if (!a.length) return;
      const im = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ map: bTextures[i], roughness: 0.78, metalness: 0.12 }), a.length);
      a.forEach((b, k) => {
        dm.position.set(b.x, b.h / 2, b.z);
        dm.scale.set(b.w, b.h, b.d);
        dm.updateMatrix();
        im.setMatrixAt(k, dm.matrix);
        this.blocks.push({ x: b.x, z: b.z, w: b.w, d: b.d });
      });
      im.instanceMatrix.needsUpdate = true;
      this.scene.add(im);
    });

    const rI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.45, 1), new THREE.MeshStandardMaterial({ color: 0x222430, roughness: 0.9 }), bData.length);
    bData.forEach((b, i) => {
      dm.position.set(b.x, b.h + 0.22, b.z);
      dm.scale.set(b.w * 0.84, 1, b.d * 0.84);
      dm.updateMatrix();
      rI.setMatrixAt(i, dm.matrix);
    });
    rI.instanceMatrix.needsUpdate = true;
    this.scene.add(rI);

    // lamps
    const lp = [];
    for (const rx of ROADS) for (const rz of ROADS) for (const ox of [-4.2, 4.2]) for (const oz of [-4.2, 4.2]) lp.push({ x: rx + ox, z: rz + oz });
    const pI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.11, 7.2, 6), new THREE.MeshStandardMaterial({ color: 0x161826 }), lp.length);
    const bI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffaaff }), lp.length);
    const plI = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), lp.length);
    lp.forEach((p, i) => {
      dm.position.set(p.x, 3.6, p.z); dm.scale.set(1, 1, 1); dm.rotation.set(0, 0, 0); dm.updateMatrix(); pI.setMatrixAt(i, dm.matrix);
      dm.position.set(p.x, 7.4, p.z); dm.updateMatrix(); bI.setMatrixAt(i, dm.matrix);
      dm.position.set(p.x, 0.045, p.z); dm.rotation.set(-Math.PI / 2, 0, 0); dm.updateMatrix(); plI.setMatrixAt(i, dm.matrix);
    });
    pI.instanceMatrix.needsUpdate = true; bI.instanceMatrix.needsUpdate = true; plI.instanceMatrix.needsUpdate = true;
    this.scene.add(pI, bI, plI);
    dm.rotation.set(0, 0, 0);

    // trees
    const tp = [];
    for (const bx of bc) for (const bz of bc) if (Math.random() < 0.72) for (const s of [-1, 1]) {
      tp.push({ x: bx + s * 12.4, z: bz + (Math.random() - 0.5) * 14 });
      tp.push({ x: bx + (Math.random() - 0.5) * 14, z: bz + s * 12.4 });
    }
    const tI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.17, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0x3d281a, roughness: 0.95 }), tp.length);
    const lI = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.95, 1), new THREE.MeshStandardMaterial({ color: 0x165938, roughness: 0.85 }), tp.length);
    tp.forEach((p, i) => {
      dm.position.set(p.x, 0.85, p.z); dm.scale.set(1, 1, 1); dm.updateMatrix(); tI.setMatrixAt(i, dm.matrix);
      dm.position.set(p.x, 2.25, p.z); dm.scale.set(1.05, 1.15, 1.05); dm.updateMatrix(); lI.setMatrixAt(i, dm.matrix);
    });
    tI.instanceMatrix.needsUpdate = true; lI.instanceMatrix.needsUpdate = true;
    this.scene.add(tI, lI);
  }

  enterableB(w, d, h, tex, acc, isGun) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.1 }));
    body.position.y = h / 2; g.add(body);

    this.addBox(g, w + 0.5, 0.5, d + 0.5, new THREE.MeshStandardMaterial({ color: 0x202330, roughness: 0.9 }), 0, h + 0.25, 0);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.16), new THREE.MeshBasicMaterial({ map: plateTex(isGun ? 'GUN SHOP' : 'ENTER') }));
    sign.position.set(0, 2.85, d / 2 + 0.12); g.add(sign);

    this.addBox(g, 2.1, 2.55, 0.22, new THREE.MeshStandardMaterial({ color: 0x11131c }), 0, 1.275, d / 2 + 0.05);
    this.addBox(g, 1.65, 2.25, 0.12, new THREE.MeshStandardMaterial({ color: acc, emissive: acc, emissiveIntensity: 1.2 }), 0, 1.15, d / 2 + 0.14);

    const lt = new THREE.PointLight(acc, 2.2, 12);
    lt.position.set(0, 2.6, d / 2 + 1.2); g.add(lt);
    return g;
  }

  buildInteriors() {
    const rW = 16, rD = 14, wH = 4.2;
    const wM = new THREE.MeshStandardMaterial({ color: 0x3b3f52, roughness: 0.8 });
    const fM = new THREE.MeshStandardMaterial({ color: 0x252838, roughness: 0.75, metalness: 0.15 });
    const cM = new THREE.MeshStandardMaterial({ color: 0x1a1c28, roughness: 0.9 });
    const tM = new THREE.MeshStandardMaterial({ color: 0x12141e, roughness: 0.5 });

    this.iRoot = new THREE.Group();
    this.iRoot.position.set(IX, 0, IZ);
    this.iRoot.visible = false;
    this.scene.add(this.iRoot);

    this.floorG = [];

    for (let f = 0; f < 3; f++) {
      const fg = new THREE.Group();
      fg.position.y = f * FH;
      fg.visible = false;

      this.addBox(fg, rW, 0.16, rD, fM, 0, -0.08, 0);
      this.addBox(fg, rW, 0.14, rD, cM, 0, wH + 0.07, 0);

      this.addBox(fg, rW, wH, 0.35, wM, 0, wH / 2, -rD / 2);
      this.addBox(fg, 0.35, wH, rD, wM, -rW / 2, wH / 2, 0);
      this.addBox(fg, 0.35, wH, rD, wM, rW / 2, wH / 2, 0);

      this.addBox(fg, rW / 2 - 1.2, wH, 0.35, wM, -(rW / 4 + 0.6), wH / 2, rD / 2);
      this.addBox(fg, rW / 2 - 1.2, wH, 0.35, wM, rW / 4 + 0.6, wH / 2, rD / 2);
      this.addBox(fg, 2.4, wH - 2.4, 0.35, wM, 0, 2.4 + (wH - 2.4) / 2, rD / 2);

      this.addBox(
        fg, 2, 2.35, 0.16,
        new THREE.MeshStandardMaterial({ color: f === 0 ? 0x22ddff : 0x444a60, emissive: f === 0 ? 0x1188cc : 0, emissiveIntensity: f === 0 ? 1.2 : 0 }),
        0, 1.18, rD / 2 - 0.05
      );

      this.addBox(fg, 2.4, 2.5, 0.25, tM, 0, 1.25, -rD / 2 + 0.22);
      this.addBox(fg, 1.7, 2.15, 0.1, new THREE.MeshStandardMaterial({ color: 0xffaa22, emissive: 0xff7700, emissiveIntensity: 1.1 }), 0, 1.15, -rD / 2 + 0.36);

      const lt = new THREE.PointLight(0xfff0dd, 1.8, 18);
      lt.position.set(0, wH - 0.4, 0);
      fg.add(lt);

      if (f === 0) {
        this.addBox(fg, 3.4, 0.95, 1.1, tM, 3.6, 0.48, -2.2);
        this.addBox(fg, 2.6, 0.7, 0.95, new THREE.MeshStandardMaterial({ color: 0x303a58 }), -4.2, 0.35, 2.5);
      } else if (f === 1) {
        this.addBox(fg, 0.3, 2.2, 7.5, wM, 2.2, 1.1, -0.5);
        this.addBox(fg, 2, 0.78, 1, tM, -2.8, 0.39, -2.4);
        this.addBox(fg, 2, 0.78, 1, tM, 4.4, 0.39, 1.8);
      } else {
        const cm = new THREE.MeshStandardMaterial({ color: 0x5a4328, roughness: 0.85 });
        [[-4.5, -2.5, 1.4], [-2.8, -2.5, 1.2], [4.2, 2.2, 1.5]].forEach(([cx, cz, cs]) => {
          this.addBox(fg, cs, cs, cs, cm, cx, cs / 2, cz);
        });
      }

      const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.45), new THREE.MeshBasicMaterial({ map: plateTex(`FLOOR ${f + 1}`) }));
      sg.position.set(-4.5, 2.6, -rD / 2 + 0.2);
      fg.add(sg);

      this.iRoot.add(fg);
      this.floorG.push(fg);
    }

    // Gun shop interior
    const gg = new THREE.Group();
    gg.position.y = FH * 3.1;
    gg.visible = false;

    this.addBox(gg, 14, 0.16, 12, new THREE.MeshStandardMaterial({ color: 0x26202a, roughness: 0.7 }), 0, -0.08, 0);
    this.addBox(gg, 14, 0.14, 12, cM, 0, 4.2, 0);
    this.addBox(gg, 14, 4.2, 0.35, wM, 0, 2.1, -6);
    this.addBox(gg, 0.35, 4.2, 12, wM, -7, 2.1, 0);
    this.addBox(gg, 0.35, 4.2, 12, wM, 7, 2.1, 0);
    this.addBox(gg, 5.2, 4.2, 0.35, wM, -4.4, 2.1, 6);
    this.addBox(gg, 5.2, 4.2, 0.35, wM, 4.4, 2.1, 6);
    this.addBox(gg, 3.6, 1.8, 0.35, wM, 0, 3.3, 6);

    this.addBox(gg, 6.8, 1.1, 1.2, new THREE.MeshStandardMaterial({ color: 0x2c2434, roughness: 0.6 }), 0, 0.55, -2.2);
    this.addBox(gg, 9.5, 2.6, 0.25, new THREE.MeshStandardMaterial({ color: 0x16141e, roughness: 0.6 }), 0, 2.3, -5.75);

    [-2.8, -1.4, 0, 1.4, 2.8].forEach((gx, i) => {
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.12), new THREE.MeshStandardMaterial({ color: 0xd0d6e4, metalness: 0.9, roughness: 0.2 }));
      gun.position.set(gx, 2.3, -5.55);
      gun.rotation.z = i % 2 === 0 ? 0.12 : -0.12;
      gg.add(gun);
    });

    const gsg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshBasicMaterial({ map: plateTex('GUNS & AMMO') }));
    gsg.position.set(0, 3.35, -5.72);
    gg.add(gsg);

    const glt = new THREE.PointLight(0xffbb44, 2.2, 16);
    glt.position.set(0, 3.7, 0);
    gg.add(glt);

    this.gunG = gg;
    this.iRoot.add(gg);
  }

  buildPlayer() {
    const m = makeHuman({ shirt: 0x2277dd, pants: 0x1b2236, skin: 0xe6b28a, hair: 0x14100c, jacket: true });
    m.position.set(0, 0, -20);
    this.scene.add(m);
    this.P.mesh = m;
    this.P.angle = 0;
    attachGun(m, 'pistol');
  }

  buildTraffic() {
    for (let i = 0; i < 40; i++) {
      const r = Math.random();
      const t = r < 0.15 ? 'police' : r < 0.27 ? 'taxi' : r < 0.48 ? 'bike' : r < 0.7 ? 'sport' : 'sedan';
      const m = t === 'police' ? car(0xffffff, 'police') :
                t === 'taxi' ? car(0xffcc00, 'taxi') :
                t === 'bike' ? bike(rcol()) :
                t === 'sport' ? car(rcol(), 'sport') : car(rcol(), 'sedan');

      const ax = Math.random() < 0.5 ? 'x' : 'z';
      const d = Math.random() < 0.5 ? 1 : -1;
      const ri = Math.floor(Math.random() * ROADS.length);
      const p = (Math.random() - 0.5) * 250;
      this.scene.add(m);

      const e = {
        mesh: m, type: t, axis: ax, dir: d, roadIndex: ri, pos: p,
        speed: t === 'bike' ? 14 + Math.random() * 8 : t === 'police' ? 12 + Math.random() * 5 : t === 'taxi' ? 9 + Math.random() * 5 : 7 + Math.random() * 8,
        occupied: 'npc', chasing: false, state: 'patrol',
        footM: null, shootCD: 0, footTimer: 0
      };
      this.traffic.push(e);
      this.applyT(e);
    }
  }

  buildPeds() {
    const bc = [];
    for (let i = 0; i < ROADS.length - 1; i++) bc.push((ROADS[i] + ROADS[i + 1]) / 2);

    for (let i = 0; i < 24; i++) {
      const bx = bc[Math.floor(Math.random() * bc.length)];
      const bz = bc[Math.floor(Math.random() * bc.length)];
      const side = Math.floor(Math.random() * 4);
      let x = bx, z = bz, a = 0;
      if (side === 0) { z += 12.4; a = Math.PI / 2; }
      else if (side === 1) { z -= 12.4; a = -Math.PI / 2; }
      else if (side === 2) { x += 12.4; a = 0; }
      else { x -= 12.4; a = Math.PI; }

      const skin = [0xe6b28a, 0xd89a72, 0xf0c49e, 0xb87c55][Math.floor(Math.random() * 4)];
      const pm = makeHuman({ shirt: rcol(), pants: 0x1e2030, skin, hair: 0x15100c, isPed: true, jacket: Math.random() > 0.5 });
      pm.position.set(x + (Math.random() - 0.5) * 9, 0, z + (Math.random() - 0.5) * 9);
      pm.rotation.y = a;
      this.scene.add(pm);

      this.peds.push({
        mesh: pm, angle: a, baseA: a,
        speed: 1.5 + Math.random() * 1.2,
        life: 999999, walk: Math.random() * 10,
        ambient: true, turnT: 2 + Math.random() * 5, fleeT: 0
      });
    }
  }

  spawnMission() {
    if (this.mission) this.scene.remove(this.mission.group);
    const bx = (Math.random() - 0.5) * 190;
    const bz = (Math.random() - 0.5) * 190;

    const g = new THREE.Group();
    const o = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffee22, transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
    o.position.y = 4.5; g.add(o);

    const i = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 9, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x22eeff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    i.position.y = 4.5; g.add(i);

    const b = new THREE.Mesh(new THREE.RingGeometry(2.1, 3.1, 24), new THREE.MeshBasicMaterial({ color: 0xffee22, side: THREE.DoubleSide }));
    b.rotation.x = -Math.PI / 2; b.position.y = 0.08; g.add(b);

    g.position.set(bx, 0, bz);
    this.scene.add(g);
    this.mission = { group: g, x: bx, z: bz, outer: o, inner: i };
  }

  applyT(t) {
    const r = ROADS[t.roadIndex];
    if (t.axis === 'x') {
      const l = t.dir > 0 ? LANE : -LANE;
      t.mesh.position.set(t.pos, 0, r + l);
      t.mesh.rotation.y = t.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const l = t.dir > 0 ? -LANE : LANE;
      t.mesh.position.set(r + l, 0, t.pos);
      t.mesh.rotation.y = t.dir > 0 ? 0 : Math.PI;
    }
  }

  bindInput() {
    window.addEventListener('keydown', e => {
      if (e.code === 'KeyE' && !this.keys.KeyE) this.interact();
      if (e.code === 'KeyF' && !this.keys.KeyF) this.shoot();
      if (e.code === 'KeyM' && !this.keys.KeyM) this.toggleMap();
      if (e.code === 'KeyR' && !this.keys.KeyR) this.startReload();
      if (['1', '2', '3', '4'].includes(e.key)) {
        const mp = { '1': 'pistol', '2': 'smg', '3': 'shotgun', '4': 'rifle' };
        const k = mp[e.key];
        if (this.ws[k].mag > 0 || this.ws[k].res > 0) {
          this.wk = k;
          attachGun(this.P.mesh, k);
        }
      }
      this.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
  }

  bindTouch() {
    const tc = document.getElementById('tc');
    if (!tc) return;
    if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) tc.style.display = 'block';

    tc.querySelectorAll('button[data-k]').forEach(b => {
      const c = b.dataset.k;
      const p = e => {
        e.preventDefault(); e.stopPropagation();
        if (c === 'KeyE' && !this.keys.KeyE) this.interact();
        if (c === 'KeyF' && !this.keys.KeyF) this.shoot();
        this.keys[c] = true;
        b.style.background = 'rgba(255,43,214,.85)';
        b.style.color = '#000';
      };
      const r = e => {
        e.preventDefault(); e.stopPropagation();
        this.keys[c] = false;
        b.style.background = '';
        b.style.color = '#fff';
      };
      b.addEventListener('pointerdown', p);
      b.addEventListener('pointerup', r);
      b.addEventListener('pointercancel', r);
      b.addEventListener('pointerleave', r);
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
  }

  bindUI() {
    const o = document.getElementById('ov');
    const b = document.getElementById('btn');
    if (!o) return;

    const start = () => {
      if (this.started) return;
      this.sfx.init();
      this.sfx.res();

      try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) {}
      try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) {}

      o.classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
      document.getElementById('top').classList.remove('hidden');
      this.started = true;
      this.orient();
      this.clock.getDelta();
    };

    if (b) b.addEventListener('click', e => { e.stopPropagation(); start(); });
    o.addEventListener('click', e => { if (e.target === b) return; start(); });
  }

  bindMap() {
    const w = document.getElementById('mmW');
    const c = document.getElementById('fmC');
    w?.addEventListener('click', e => { e.stopPropagation(); this.toggleMap(); });
    c?.addEventListener('click', e => { e.stopPropagation(); this.toggleMap(false); });
  }

  bindShop() {
    document.getElementById('shop')?.querySelectorAll('button[data-b]').forEach(b => {
      b.addEventListener('click', e => { e.stopPropagation(); this.buy(b.dataset.b); });
    });
  }

  toggleMap(f) {
    if (!this.fmO) return;
    const o = f !== undefined ? f : !this.fmO.classList.contains('open');
    this.fmO.classList.toggle('open', o);
    if (o) this.drawFullMap();
  }

  buy(item) {
    const w = WEPS[item];
    if (w && this.money >= w.price) {
      this.money -= w.price;
      this.ws[item].mag = w.mag;
      this.ws[item].res = w.res;
      this.wk = item;
      attachGun(this.P.mesh, item);
      this.sfx.cash();
    } else if (item === 'ammo' && this.money >= 80) {
      this.money -= 80;
      this.ws[this.wk].res += WEPS[this.wk].mag;
      this.sfx.cash();
    } else if (item === 'armor' && this.money >= 250) {
      this.money -= 250;
      this.armor = 100;
      this.sfx.cash();
    }
  }

  interact() {
    const p = this.P;
    if (p.mode === 'vehicle') { this.exitVeh(); return; }

    if (p.mode === 'interior') {
      const z = p.mesh.position.z - IZ;
      if (p.iMode === 'tower' && z < -3.1) {
        p.floor = (p.floor + 1) % 3;
        p.mesh.position.z = IZ - 3.6;
        this.updInterior();
        return;
      }
      if (z > 4.1) { this.exitB(); return; }
      return;
    }

    for (const en of this.enters) {
      if (Math.hypot(p.mesh.position.x - en.x, p.mesh.position.z - en.z) < 3.6) {
        this.enterB(en);
        return;
      }
    }
    this.tryVeh();
  }

  enterB(en) {
    const p = this.P;
    p.ret.copy(p.mesh.position);
    p.retA = p.angle;
    p.mode = 'interior';
    p.iMode = en.type;
    p.floor = 0;
    p.mesh.position.set(IX, 0, IZ + 3.2);
    p.angle = Math.PI;
    p.mesh.rotation.y = Math.PI;
    this.iRoot.visible = true;
    this.updInterior();
  }

  exitB() {
    const p = this.P;
    p.mode = 'foot';
    p.iMode = null;
    p.floor = 0;
    p.mesh.position.copy(p.ret);
    p.angle = p.retA;
    p.mesh.rotation.y = p.angle;
    this.iRoot.visible = false;
    document.getElementById('shop')?.classList.remove('open');
  }

  updInterior() {
    const p = this.P;
    this.floorG.forEach((fg, i) => { fg.visible = p.iMode === 'tower' && i === p.floor; });
    this.gunG.visible = p.iMode === 'gun';
    p.mesh.position.y = p.iMode === 'tower' ? p.floor * FH : FH * 3.1;
  }

  tryVeh() {
    let nr = null, nd = 5;
    for (const t of this.traffic) {
      if (t.occupied === 'player' || t.state === 'foot') continue;
      const d = this.P.mesh.position.distanceTo(t.mesh.position);
      if (d < nd) { nd = d; nr = t; }
    }
    if (!nr) return;

    if (nr.occupied === 'npc') {
      const s = new THREE.Vector3(2.3, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), nr.mesh.rotation.y);
      this.spawnPed(nr.mesh.position.clone().add(s), nr.mesh.rotation.y + Math.PI / 2);
      this.addWanted(1);
    }

    nr.occupied = 'player';
    nr.chasing = false;
    this.P.veh = nr;
    this.P.mode = 'vehicle';
    this.P.mesh.visible = false;
    this.P.angle = nr.mesh.rotation.y;
    this.P.speed = 0;
    this.P.nitro = 100;
  }

  exitVeh() {
    const v = this.P.veh;
    if (!v) return;
    const o = new THREE.Vector3(2.3, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.mesh.rotation.y);
    this.P.mesh.position.copy(v.mesh.position).add(o);
    this.P.mesh.position.y = 0;
    this.P.mesh.visible = true;
    this.P.mesh.rotation.y = v.mesh.rotation.y;
    this.P.angle = v.mesh.rotation.y;
    this.P.speed = 0;
    this.P.mode = 'foot';
    v.occupied = false;
    this.P.veh = null;
    this.sfx.engine(false);
  }

  spawnPed(pos, angle = null) {
    const m = makeHuman({ shirt: rcol(), pants: 0x222244, skin: 0xe6b28a, isPed: true });
    m.position.copy(pos);
    m.position.y = 0;
    this.scene.add(m);
    this.peds.push({
      mesh: m, angle: angle ?? Math.random() * Math.PI * 2,
      baseA: angle ?? 0, speed: 2.6 + Math.random() * 1.5,
      life: 20, walk: 0, ambient: false, turnT: 1, fleeT: 0
    });
  }

  addWanted(n = 1) {
    this.wanted = Math.min(5, this.wanted + n);
    this.wantedT = Math.max(this.wantedT, 14 + this.wanted * 3);
  }

  startReload() {
    const ws = this.ws[this.wk], w = WEPS[this.wk];
    if (ws.mag < w.mag && ws.res > 0 && this.reloadT <= 0) this.reloadT = 1.1;
  }

  shoot() {
    if (!this.started || this.dead || this.shootCD > 0 || this.reloadT > 0 || this.P.mode === 'interior') return;
    const w = WEPS[this.wk], ws = this.ws[this.wk];
    if (ws.mag <= 0) { if (ws.res > 0) this.startReload(); return; }

    ws.mag--;
    this.shootCD = w.rate;
    this.P.aim = true;
    setTimeout(() => { this.P.aim = false; }, 220);

    const o = new THREE.Vector3();
    if (this.P.mode === 'foot') { o.copy(this.P.mesh.position); o.y = 1.35; }
    else if (this.P.veh) { o.copy(this.P.veh.mesh.position); o.y = 1.15; }

    for (let i = 0; i < w.pel; i++) {
      const s = (Math.random() - 0.5) * w.spread * 2;
      const d = new THREE.Vector3(Math.sin(this.P.angle + s), 0, Math.cos(this.P.angle + s));
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffdd44 }));
      m.position.copy(o);
      this.scene.add(m);
      this.bullets.push({ mesh: m, vel: d.multiplyScalar(75), life: 1, dmg: w.dmg, fromPlayer: true });
    }

    this.sfx.shot(w.s);
    if (this.wanted < 1) this.addWanted(1);
    if (ws.mag === 0 && ws.res > 0) this.startReload();

    // NPCs flee from gunshots
    for (const pd of this.peds) {
      if (pd.mesh.position.distanceTo(this.P.mesh.position) < 40) {
        pd.fleeT = 6;
        pd.angle = Math.atan2(pd.mesh.position.x - this.P.mesh.position.x, pd.mesh.position.z - this.P.mesh.position.z);
        pd.speed = 4.5 + Math.random() * 1.5;
      }
    }
  }

  collide(p, r, list = this.blocks) {
    for (const b of list) {
      if (p.x + r > b.x - b.w / 2 && p.x - r < b.x + b.w / 2 && p.z + r > b.z - b.d / 2 && p.z - r < b.z + b.d / 2) return true;
    }
    return false;
  }

  update(dt) {
    if (!this.started) return;

    if (this.shootCD > 0) this.shootCD -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const ws = this.ws[this.wk], w = WEPS[this.wk];
        const need = w.mag - ws.mag, take = Math.min(need, ws.res);
        ws.mag += take; ws.res -= take;
      }
    }

    if (this.wanted > 0) {
      this.wantedT -= dt;
      if (this.wantedT <= 0) {
        this.wanted = Math.max(0, this.wanted - 1);
        this.wantedT = this.wanted > 0 ? 14 : 0;
      }
    }

    this.updFoot(dt);
    this.updVeh(dt);
    this.updTraffic(dt);
    this.updPeds(dt);
    this.updBullets(dt);
    this.updMission();
    this.updCam(dt);
    this.updHUD();
    this.updMM();
  }

  updFoot(dt) {
    const p = this.P;
    if (p.mode !== 'foot' && p.mode !== 'interior') return;

    const L = this.keys.KeyA || this.keys.ArrowLeft;
    const R = this.keys.KeyD || this.keys.ArrowRight;
    const F = this.keys.KeyW || this.keys.ArrowUp;
    const B = this.keys.KeyS || this.keys.ArrowDown;
    const run = (this.keys.ShiftLeft || this.keys.ShiftRight) && !p.aim;

    p.run = !!run;
    const sp = p.run ? 7.2 : 3.6;
    if (L) p.angle += 3.1 * dt;
    if (R) p.angle -= 3.1 * dt;

    const d = new THREE.Vector3(Math.sin(p.angle), 0, Math.cos(p.angle));
    let mv = 0;
    if (F) mv = sp;
    if (B) mv = -sp * 0.55;

    if (mv !== 0) {
      const n = p.mesh.position.clone().addScaledVector(d, mv * dt);
      if (p.mode === 'interior') {
        let lx = n.x - IX, lz = n.z - IZ;
        const rW = p.iMode === 'gun' ? 6.3 : 7.4;
        const rD = p.iMode === 'gun' ? 5.4 : 6.4;
        if (p.iMode === 'gun' && Math.abs(lx) < 3.4 && lz < -1.3) lz = -1.3;
        if (Math.abs(lx) < rW && Math.abs(lz) < rD) {
          p.mesh.position.x = IX + lx;
          p.mesh.position.z = IZ + lz;
        }
      } else {
        if (!this.collide(n, 0.42)) p.mesh.position.copy(n);
      }
      p.walk += Math.abs(mv) * dt * 2.8;
    } else p.walk *= 0.82;

    p.mesh.rotation.y = p.angle;
    animateHuman(p.mesh, p.walk, p.run ? 1.2 : 0.95, p.run, p.aim);

    if (p.mode === 'foot') {
      p.mesh.position.x = Math.max(-LIM - 4, Math.min(LIM + 4, p.mesh.position.x));
      p.mesh.position.z = Math.max(-LIM - 4, Math.min(LIM + 4, p.mesh.position.z));
    }
  }

  updVeh(dt) {
    const p = this.P;
    if (p.mode !== 'vehicle' || !p.veh) return;
    const v = p.veh;

    const A = this.keys.KeyW || this.keys.ArrowUp;
    const B = this.keys.KeyS || this.keys.ArrowDown;
    const L = this.keys.KeyA || this.keys.ArrowLeft;
    const R = this.keys.KeyD || this.keys.ArrowRight;
    const H = this.keys.Space;
    const N = this.keys.KeyH;

    const isB = v.type === 'bike', isS = v.type === 'sport';
    const bM = isB ? 35 : isS ? 38 : 31;
    const mR = isB ? 8 : 10;
    const AC = isB ? 22 : isS ? 24 : 17;

    p.nitroA = !!(N && p.nitro > 2 && A);
    p.nitro = p.nitroA ? Math.max(0, p.nitro - 28 * dt) : Math.min(100, p.nitro + 6 * dt);
    const maxS = p.nitroA ? bM * 1.32 : bM;
    const cA = p.nitroA ? AC * 1.65 : AC;

    if (A) p.speed += cA * dt;
    if (B) p.speed -= 28 * dt;
    if (!A && !B) p.speed -= p.speed * 1.6 * dt;
    if (H) p.speed -= p.speed * 8 * dt;
    p.speed = Math.max(-mR, Math.min(maxS, p.speed));

    const st = 2.4 * Math.min(1, Math.abs(p.speed) / 6) * (p.speed >= 0 ? 1 : -1);
    if (L) p.angle += st * dt;
    if (R) p.angle -= st * dt;

    const fwd = new THREE.Vector3(Math.sin(p.angle), 0, Math.cos(p.angle));
    const n = v.mesh.position.clone().addScaledVector(fwd, p.speed * dt);

    if (this.collide(n, 1.45)) {
      if (Math.abs(p.speed) > 16) this.damage(8);
      p.speed *= 0.05;
    } else {
      v.mesh.position.copy(n);
    }

    for (const t of this.traffic) {
      if (t === v || t.state === 'foot') continue;
      const dx = v.mesh.position.x - t.mesh.position.x;
      const dz = v.mesh.position.z - t.mesh.position.z;
      if (dx * dx + dz * dz < 7.2) {
        if (Math.abs(p.speed) > 14 && t.occupied === 'npc') this.addWanted(1);
        p.speed *= 0.55;
      }
    }

    v.mesh.position.x = Math.max(-LIM - 8, Math.min(LIM + 8, v.mesh.position.x));
    v.mesh.position.z = Math.max(-LIM - 8, Math.min(LIM + 8, v.mesh.position.z));
    v.mesh.rotation.y = p.angle;

    if (v.mesh.userData.wheels) {
      const s = p.speed * dt * 2.6;
      v.mesh.userData.wheels.forEach(w => { w.rotation.x += s; });
    }
    this.sfx.engine(true, Math.min(1, Math.abs(p.speed) / 30));
  }

  updTraffic(dt) {
    const tgt = this.P.mode === 'vehicle' && this.P.veh ? this.P.veh.mesh.position : this.P.mesh.position;
    let sn = false;

    for (const t of this.traffic) {
      if (t.occupied === 'player') continue;
      if (t.occupied === false && t.state !== 'foot') continue;

      if (t.state === 'foot') {
        const dx = tgt.x - t.footM.position.x;
        const dz = tgt.z - t.footM.position.z;
        const d = Math.hypot(dx, dz);
        const ang = Math.atan2(dx, dz);
        t.footM.rotation.y = ang;

        t.footM.userData.walkPhase = (t.footM.userData.walkPhase || 0) + dt * 3;
        if (d > 4) {
          t.footM.position.x += Math.sin(ang) * 6 * dt;
          t.footM.position.z += Math.cos(ang) * 6 * dt;
        }

        animateHuman(t.footM, t.footM.userData.walkPhase, 1.1, true, true);

        t.shootCD -= dt;
        if (t.shootCD <= 0 && d < 25 && d > 2) {
          t.shootCD = 0.9 + Math.random() * 0.4;
          const o = new THREE.Vector3(t.footM.position.x, 1.35, t.footM.position.z);
          const sp = (Math.random() - 0.5) * 0.1;
          const dir = new THREE.Vector3(Math.sin(ang + sp), 0, Math.cos(ang + sp));
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff6644 }));
          m.position.copy(o);
          this.scene.add(m);
          this.bullets.push({ mesh: m, vel: dir.multiplyScalar(60), life: 0.9, dmg: 8, fromPlayer: false });
          this.sfx.shot(1);
        }

        if (this.wanted === 0) {
          t.footTimer -= dt * 3;
          if (t.footTimer <= 0) {
            this.scene.remove(t.footM);
            t.footM = null;
            t.state = 'patrol';
            t.chasing = false;
            t.mesh.visible = true;
          }
        }

        if (d < 30) sn = true;
        continue;
      }

      if (this.wanted > 0 && t.type === 'police') t.chasing = true;
      else if (this.wanted === 0) t.chasing = false;

      if (t.chasing) {
        const dx = tgt.x - t.mesh.position.x;
        const dz = tgt.z - t.mesh.position.z;
        const d = Math.hypot(dx, dz);
        const ang = Math.atan2(dx, dz);
        t.mesh.rotation.y = ang;

        const cs = Math.min(28, 15 + this.wanted * 2.2);
        if (d > 15) {
          t.mesh.position.x += Math.sin(ang) * cs * dt;
          t.mesh.position.z += Math.cos(ang) * cs * dt;
        } else if (d <= 15 && !t.footM) {
          t.mesh.visible = false;
          const cop = makeHuman({ shirt: 0x1a2848, pants: 0x0a1224, skin: 0xe6b28a, isCop: true, jacket: true });
          cop.position.set(t.mesh.position.x, 0, t.mesh.position.z);
          this.scene.add(cop);
          attachGun(cop, 'pistol');
          t.footM = cop;
          t.state = 'foot';
          t.footTimer = 25;
          t.shootCD = 0.5;
          continue;
        }

        if (d < 35) sn = true;
      } else {
        t.pos += t.dir * t.speed * dt;
        if (t.pos > LIM + 12) t.pos = -(LIM + 12);
        if (t.pos < -LIM - 12) t.pos = LIM + 12;
        this.applyT(t);
      }

      if (t.mesh.userData.wheels) {
        const s = t.speed * dt * 2.2;
        t.mesh.userData.wheels.forEach(w => { w.rotation.x += s; });
      }

      if (t.mesh.userData.siren) {
        const s = t.mesh.userData.siren;
        const b = Math.sin(performance.now() * (t.chasing ? 0.022 : 0.012)) > 0;
        s.red.material.emissiveIntensity = b ? 3.4 : 0.2;
        s.blue.material.emissiveIntensity = b ? 0.2 : 3.4;
        s.lr.intensity = b ? 3.2 : 0.1;
        s.lb.intensity = b ? 0.1 : 3.2;
      }
    }

    this.sfx.police(sn);
  }

  updPeds(dt) {
    for (const p of this.peds) {
      if (p.fleeT > 0) {
        p.fleeT -= dt;
        p.walk += p.speed * 3 * dt;
      } else {
        if (p.ambient) {
          p.turnT -= dt;
          if (p.turnT <= 0) {
            p.turnT = 3 + Math.random() * 5;
            p.angle = p.baseA + (Math.random() > 0.5 ? 0 : Math.PI);
          }
        }
        p.walk += p.speed * 3 * dt;
      }

      p.mesh.position.x += Math.sin(p.angle) * p.speed * dt;
      p.mesh.position.z += Math.cos(p.angle) * p.speed * dt;
      p.mesh.rotation.y = p.angle;
      animateHuman(p.mesh, p.walk, p.fleeT > 0 ? 1.4 : 0.85, p.fleeT > 0, false);
      if (!p.ambient) p.life -= dt;
    }

    this.peds = this.peds.filter(p => {
      if (p.life <= 0) { this.scene.remove(p.mesh); return false; }
      return true;
    });
  }

  updBullets(dt) {
    for (const b of this.bullets) {
      b.mesh.position.addScaledVector(b.vel, dt);
      b.life -= dt;

      if (b.fromPlayer) {
        for (const t of this.traffic) {
          if (t.occupied === 'player') continue;
          const tp = t.state === 'foot' ? t.footM.position : t.mesh.position;
          if (b.mesh.position.distanceTo(tp) < 2) {
            b.life = 0;
            this.spark(b.mesh.position);
            if (t.type === 'police') this.addWanted(1);
            break;
          }
        }
      } else {
        const pp = this.P.mode === 'vehicle' && this.P.veh ? this.P.veh.mesh.position : this.P.mesh.position;
        if (b.mesh.position.distanceTo(pp) < 2) {
          b.life = 0;
          this.spark(b.mesh.position);
          this.damage(b.dmg);
        }
      }
    }

    this.bullets = this.bullets.filter(b => {
      if (b.life <= 0) { this.scene.remove(b.mesh); return false; }
      return true;
    });

    for (const s of this.sparks) {
      s.life -= dt;
      s.mesh.scale.multiplyScalar(0.9);
    }
    this.sparks = this.sparks.filter(s => {
      if (s.life <= 0) { this.scene.remove(s.mesh); return false; }
      return true;
    });
  }

  spark(p) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.85 }));
    m.position.copy(p);
    this.scene.add(m);
    this.sparks.push({ mesh: m, life: 0.25 });
  }

  damage(a) {
    if (this.dead) return;
    if (this.armor > 0) {
      this.armor = Math.max(0, this.armor - a);
      this.hp = Math.max(0, this.hp - a * 0.25);
    } else {
      this.hp = Math.max(0, this.hp - a);
    }

    const d = document.getElementById('dmg');
    if (d) { d.style.opacity = '1'; setTimeout(() => { d.style.opacity = '0'; }, 150); }

    if (this.hp <= 0) this.die();
  }

  die() {
    if (this.dead) return;
    this.dead = true;

    const lost = Math.floor(this.money * 0.3);
    this.money = Math.max(0, this.money - lost);

    const el = document.getElementById('dead');
    if (el) el.style.display = 'flex';

    setTimeout(() => {
      if (this.P.mode === 'vehicle') this.exitVeh();
      if (this.P.mode === 'interior') this.exitB();
      this.P.mesh.position.set(0, 0, -20);
      this.P.angle = 0;
      this.P.mesh.rotation.y = 0;

      this.hp = 100;
      this.armor = 100;
      this.wanted = 0;
      this.wantedT = 0;

      for (const t of this.traffic) {
        if (t.state === 'foot') {
          this.scene.remove(t.footM);
          t.footM = null;
          t.state = 'patrol';
          t.chasing = false;
          t.mesh.visible = true;
        }
      }

      if (el) el.style.display = 'none';
      this.dead = false;
    }, 2400);
  }

  updMission() {
    if (!this.mission || this.P.mode === 'interior') return;
    const m = this.mission;
    m.group.rotation.y += 0.02;
    m.outer.position.y = 4.5 + Math.sin(performance.now() * 0.003) * 0.4;

    const px = this.P.mode === 'vehicle' && this.P.veh ? this.P.veh.mesh.position.x : this.P.mesh.position.x;
    const pz = this.P.mode === 'vehicle' && this.P.veh ? this.P.veh.mesh.position.z : this.P.mesh.position.z;

    if (Math.hypot(px - m.x, pz - m.z) < 3.6) {
      this.money += 500;
      this.armor = 100;
      this.hp = Math.min(100, this.hp + 35);
      this.wanted = 0;
      this.sfx.cash();
      this.spawnMission();
    }
  }

  updCam(dt) {
    let tp, lt, tf = this.baseFov;
    const p = this.P;

    if (p.mode === 'vehicle' && p.veh) {
      const pos = p.veh.mesh.position, a = p.angle;
      const d = p.veh.type === 'bike' ? 9 : 10.5;
      tp = new THREE.Vector3(pos.x - Math.sin(a) * d, 5.8, pos.z - Math.cos(a) * d);
      lt = new THREE.Vector3(pos.x, 1.3, pos.z);
      if (p.nitroA) tf += 10;
      else if (Math.abs(p.speed) > 22) tf += 5;
    } else {
      const pos = p.mesh.position, a = p.angle;
      const by = pos.y + (p.mode === 'interior' ? 3.4 : 3.6);
      tp = new THREE.Vector3(pos.x - Math.sin(a) * 5.4, by, pos.z - Math.cos(a) * 5.4);
      lt = new THREE.Vector3(pos.x, pos.y + 1.35, pos.z);
    }

    const k = 1 - Math.pow(0.001, dt);
    this.camera.position.lerp(tp, k);
    this.camera.lookAt(lt);

    if (Math.abs(this.camera.fov - tf) > 0.1) {
      this.camera.fov += (tf - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  updHUD() {
    const mv = document.getElementById('mv');
    const sv = document.getElementById('sv');
    const hpF = document.getElementById('hpF');
    const arF = document.getElementById('arF');
    const wep = document.getElementById('wep');
    const hud = document.getElementById('hud');
    const pr = document.getElementById('prompt');
    const shop = document.getElementById('shop');

    if (mv) mv.textContent = this.money;
    if (sv) sv.textContent = '★'.repeat(this.wanted) + '☆'.repeat(5 - this.wanted);
    if (hpF) hpF.style.width = this.hp + '%';
    if (arF) arF.style.width = this.armor + '%';

    const w = WEPS[this.wk], ws = this.ws[this.wk];
    if (wep) wep.textContent = `${w.n} ${ws.mag}/${ws.res}${this.reloadT > 0 ? ' ...' : ''}`;

    const p = this.P;
    if (hud) {
      if (p.mode === 'interior') {
        hud.innerHTML = p.iMode === 'gun'
          ? `ОРУЖЕЙНЫЙ МАГАЗИН`
          : `ЭТАЖ ${p.floor + 1} / 3`;
      } else if (p.mode === 'foot') {
        hud.innerHTML = p.run ? 'БЕГ' : 'ПЕШКОМ';
      } else {
        hud.innerHTML = `${Math.abs(p.speed * 3.6).toFixed(0)} км/ч • NITRO ${Math.round(p.nitro)}%`;
      }
    }

    if (shop) {
      const near = p.mode === 'interior' && p.iMode === 'gun' && (p.mesh.position.z - IZ) < -0.8;
      shop.classList.toggle('open', near);
    }

    if (pr) {
      if (this.wanted > 0) {
        pr.style.display = 'block';
        pr.style.color = '#ff4455';
        pr.style.borderColor = '#ff4455';
        pr.textContent = `РОЗЫСК ${'★'.repeat(this.wanted)}`;
      } else if (p.mode === 'interior') {
        const z = p.mesh.position.z - IZ;
        if (p.iMode === 'tower' && z < -2.6) {
          pr.style.display = 'block';
          pr.style.color = '#ffaa22';
          pr.style.borderColor = '#ffaa22';
          pr.textContent = 'E — другой этаж';
        } else if (z > 3.4) {
          pr.style.display = 'block';
          pr.style.color = '#22ddff';
          pr.style.borderColor = '#22ddff';
          pr.textContent = 'E — выйти';
        } else pr.style.display = 'none';
      } else if (p.mode === 'foot') {
        let txt = null;
        for (const en of this.enters) {
          if (Math.hypot(p.mesh.position.x - en.x, p.mesh.position.z - en.z) < 3.6) {
            txt = `E — войти: ${en.title}`;
            break;
          }
        }
        if (!txt) {
          for (const t of this.traffic) {
            if (t.occupied !== 'player' && t.state !== 'foot' && p.mesh.position.distanceTo(t.mesh.position) < 5) {
              txt = 'E — сесть в машину';
              break;
            }
          }
        }
        if (txt) {
          pr.style.display = 'block';
          pr.style.color = '#ffee44';
          pr.style.borderColor = '#ffee44';
          pr.textContent = txt;
        } else pr.style.display = 'none';
      } else pr.style.display = 'none';
    }
  }

  updMM() {
    const c = this.mmC;
    const W = 200, H = 200, cx = 100, cy = 100, sc = 0.85;
    const p = this.P;
    const px = p.mode === 'vehicle' && p.veh ? p.veh.mesh.position.x : p.mesh.position.x;
    const pz = p.mode === 'vehicle' && p.veh ? p.veh.mesh.position.z : p.mesh.position.z;

    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(5,5,16,.8)';
    c.beginPath(); c.arc(cx, cy, 98, 0, Math.PI * 2); c.fill();

    c.strokeStyle = '#454a60'; c.lineWidth = 2;
    for (const r of ROADS) {
      const dx = (r - px) * sc + cx, dz = (r - pz) * sc + cy;
      c.beginPath(); c.moveTo(dx, 0); c.lineTo(dx, H); c.stroke();
      c.beginPath(); c.moveTo(0, dz); c.lineTo(W, dz); c.stroke();
    }

    if (this.mission) {
      const mx = (this.mission.x - px) * sc + cx;
      const my = (this.mission.z - pz) * sc + cy;
      c.fillStyle = '#ffee22';
      c.beginPath(); c.arc(mx, my, 5.5, 0, Math.PI * 2); c.fill();
    }

    for (const en of this.enters) {
      const dx = (en.x - px) * sc + cx, dy = (en.z - pz) * sc + cy;
      c.fillStyle = en.type === 'gun' ? '#ffaa22' : '#44aaff';
      c.fillRect(dx - 3, dy - 3, 6, 6);
    }

    for (const t of this.traffic) {
      const tp = t.state === 'foot' ? t.footM.position : t.mesh.position;
      const dx = (tp.x - px) * sc + cx, dy = (tp.z - pz) * sc + cy;
      if (dx < 0 || dx > W || dy < 0 || dy > H) continue;
      c.fillStyle = t.type === 'police' ? '#2299ff' : t.type === 'bike' ? '#ffaa22' : '#ff4466';
      c.fillRect(dx - 2, dy - 2, 4, 4);
    }

    c.save();
    c.translate(cx, cy);
    c.rotate(-p.angle + Math.PI);
    c.fillStyle = '#22ffff';
    c.beginPath();
    c.moveTo(0, -8); c.lineTo(5.5, 7); c.lineTo(0, 3.5); c.lineTo(-5.5, 7);
    c.closePath(); c.fill();
    c.restore();
  }

  drawFullMap() {
    const c = this.fmC;
    if (!c) return;
    const W = this.fmCv.width, H = this.fmCv.height, span = 310;
    const sc = Math.min(W, H) / span;
    const tx = x => W / 2 + x * sc, tz = z => H / 2 + z * sc;

    c.fillStyle = '#050712'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#14182a'; c.fillRect(tx(-150), tz(-150), 300 * sc, 300 * sc);

    c.strokeStyle = '#3c4460'; c.lineWidth = Math.max(2, ROADW * sc);
    for (const r of ROADS) {
      c.beginPath(); c.moveTo(tx(-150), tz(r)); c.lineTo(tx(150), tz(r)); c.stroke();
      c.beginPath(); c.moveTo(tx(r), tz(-150)); c.lineTo(tx(r), tz(150)); c.stroke();
    }

    for (const b of this.allB) {
      c.fillStyle = b.special === 'gun' ? '#ffaa22' : b.special === 'enter' ? '#44aaff' : '#2c3350';
      c.fillRect(tx(b.x - b.w / 2), tz(b.z - b.d / 2), b.w * sc, b.d * sc);
      c.strokeStyle = 'rgba(255,255,255,.16)';
      c.lineWidth = 1;
      c.strokeRect(tx(b.x - b.w / 2), tz(b.z - b.d / 2), b.w * sc, b.d * sc);
    }

    for (const en of this.enters) {
      c.fillStyle = en.type === 'gun' ? '#ffdd22' : '#66ffff';
      c.beginPath(); c.arc(tx(en.x), tz(en.z), 4.5, 0, Math.PI * 2); c.fill();
    }

    if (this.mission) {
      c.fillStyle = '#ffee22';
      c.beginPath(); c.arc(tx(this.mission.x), tz(this.mission.z), 6, 0, Math.PI * 2); c.fill();
    }

    for (const t of this.traffic) {
      const tp = t.state === 'foot' ? t.footM.position : t.mesh.position;
      c.fillStyle = t.type === 'police' ? '#ff3355' : 'rgba(255,255,255,.45)';
      c.fillRect(tx(tp.x) - 2, tz(tp.z) - 2, 4, 4);
    }

    const p = this.P;
    const px = p.mode === 'vehicle' && p.veh ? p.veh.mesh.position.x : p.mesh.position.x;
    const pz = p.mode === 'vehicle' && p.veh ? p.veh.mesh.position.z : p.mesh.position.z;

    c.save();
    c.translate(tx(px), tz(pz));
    c.rotate(-p.angle + Math.PI);
    c.fillStyle = '#22ffff';
    c.beginPath();
    c.moveTo(0, -9); c.lineTo(6, 8); c.lineTo(0, 4); c.lineTo(-6, 8);
    c.closePath(); c.fill();
    c.restore();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

function boot() {
  try {
    new Game();
  } catch (e) {
    console.error('GranformOne start error:', e);
    const ov = document.getElementById('ov');
    if (ov) {
      ov.innerHTML = `<div style="color:#ff4466;font-size:16px;text-align:center;padding:20px">Ошибка запуска:<br><small>${e && e.message ? e.message : e}</small></div>`;
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
                                                 }
