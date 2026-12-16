import * as THREE from 'three';

function clothTex(hex, denim = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(hex).getHexString();
  x.fillRect(0, 0, 256, 256);
  if (denim) {
    x.strokeStyle = 'rgba(255,255,255,.08)';
    x.lineWidth = 1;
    for (let i = -256; i < 512; i += 5) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke();
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i - 256, 256); x.stroke();
    }
    x.fillStyle = 'rgba(255,220,160,.06)';
    for (let i = 0; i < 256; i += 64) x.fillRect(0, i, 256, 4);
  } else {
    x.fillStyle = 'rgba(255,255,255,.045)';
    for (let i = 0; i < 256; i += 4) x.fillRect(i, 0, 1, 256);
    x.fillStyle = 'rgba(0,0,0,.1)';
    for (let i = 0; i < 256; i += 4) x.fillRect(0, i, 256, 1);
  }
  for (let i = 0; i < 1800; i++) {
    const a = Math.random() * 0.08;
    x.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,245,225,${a})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function taperedLimb(rTop, rBot, len, mat, seg = 14) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat);
  body.position.y = -len / 2;
  body.castShadow = true;
  g.add(body);
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(rTop, seg, 10), mat);
  topCap.castShadow = true;
  g.add(topCap);
  const botCap = new THREE.Mesh(new THREE.SphereGeometry(rBot, seg, 10), mat);
  botCap.position.y = -len;
  botCap.castShadow = true;
  g.add(botCap);
  return g;
}

export function makeHuman(opt = {}) {
  const shirt = opt.shirt ?? 0x2e4660;
  const pants = opt.pants ?? 0x1c202a;
  const skin = opt.skin ?? 0xe2ac84;
  const hair = opt.hair ?? 0x1a130d;
  const jacket = opt.jacket ?? true;
  const isCop = opt.isCop ?? false;

  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.58, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ map: clothTex(shirt), roughness: 0.82 });
  const jCol = isCop ? 0x142644 : new THREE.Color(shirt).multiplyScalar(0.66).getHex();
  const jacketMat = new THREE.MeshStandardMaterial({ map: clothTex(jCol), roughness: 0.66, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({ map: clothTex(pants, true), roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe0dcd2, roughness: 0.62 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x16120e, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.82 });
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.22 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x263c56, roughness: 0.12 });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const lip = new THREE.MeshStandardMaterial({ color: 0xa85e56, roughness: 0.55 });
  const beltM = new THREE.MeshStandardMaterial({ color: 0x16120e, roughness: 0.45, metalness: 0.3 });
  const buckle = new THREE.MeshStandardMaterial({ color: 0xd8c8a8, metalness: 0.9, roughness: 0.2 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xffdd22, metalness: 0.9, roughness: 0.15 });

  // Таз (брюки)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.17, 0.2, 16), pantsMat);
  pelvis.scale.set(1.14, 1, 0.72);
  pelvis.position.y = 0.96;
  pelvis.castShadow = true;
  root.add(pelvis);

  // Ремень + пряжка
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.046, 16), beltM);
  belt.scale.set(1.14, 1, 0.72);
  belt.position.y = 1.06;
  root.add(belt);

  const bkl = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.042, 0.02), buckle);
  bkl.position.set(0, 1.06, 0.128);
  root.add(bkl);

  // Торс
  const torso = new THREE.Group();
  torso.position.y = 1.08;

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.145, 0.19, 16), shirtMat);
  waist.scale.set(1.12, 1, 0.68);
  waist.position.y = 0.095;
  waist.castShadow = true;
  torso.add(waist);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.16, 0.32, 16), shirtMat);
  chest.scale.set(1.12, 1, 0.66);
  chest.position.y = 0.35;
  chest.castShadow = true;
  torso.add(chest);

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.198, 16, 12), shirtMat);
  shoulders.scale.set(1.3, 0.48, 0.68);
  shoulders.position.y = 0.5;
  shoulders.castShadow = true;
  torso.add(shoulders);

  if (jacket) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.17, 0.45, 16, 1, true), jacketMat);
    shell.scale.set(1.1, 1, 0.69);
    shell.position.y = 0.25;
    shell.castShadow = true;
    torso.add(shell);
  }

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.025, 8, 18), jacket ? jacketMat : shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.535;
  torso.add(collar);

  const zip = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.44, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x2e2820, metalness: 0.85, roughness: 0.28 })
  );
  zip.position.set(0, 0.28, 0.145);
  torso.add(zip);

  if (isCop) {
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.062, 0.012), badgeMat);
    bd.position.set(-0.1, 0.42, 0.154);
    torso.add(bd);
  }
  root.add(torso);

  // Шея
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.11, 12), skinMat);
  neck.position.y = 1.65;
  neck.castShadow = true;
  root.add(neck);

  // Голова
  const head = new THREE.Group();
  head.position.y = 1.82;

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.106, 20, 16), skinMat);
  skull.scale.set(0.88, 1.12, 0.96);
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.083, 16, 12), skinMat);
  jaw.scale.set(0.86, 0.72, 0.88);
  jaw.position.set(0, -0.058, 0.018);
  head.add(jaw);

  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skinMat);
  chin.position.set(0, -0.092, 0.062);
  head.add(chin);

  [-0.062, 0.062].forEach(x => {
    const ck = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), skinMat);
    ck.scale.set(0.8, 0.75, 0.9);
    ck.position.set(x, -0.02, 0.068);
    head.add(ck);
  });

  const noseB = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.018, 0.064, 8), skinMat);
  noseB.rotation.x = -0.28;
  noseB.position.set(0, -0.012, 0.102);
  head.add(noseB);

  const noseT = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), skinMat);
  noseT.scale.set(1.05, 0.85, 1);
  noseT.position.set(0, -0.042, 0.12);
  head.add(noseT);

  [-0.018, 0.018].forEach(x => {
    const ns = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), skinMat);
    ns.position.set(x, -0.046, 0.11);
    head.add(ns);
  });

  [-0.098, 0.098].forEach(x => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
    ear.scale.set(0.42, 1.15, 0.72);
    ear.position.set(x, -0.006, -0.004);
    head.add(ear);
  });

  [-0.042, 0.042].forEach(x => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 8), new THREE.MeshStandardMaterial({ color: 0x946a52, roughness: 0.7 }));
    socket.scale.set(1.15, 0.75, 0.5);
    socket.position.set(x, 0.012, 0.094);
    head.add(socket);

    const w = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), eyeW);
    w.scale.set(1.15, 0.78, 0.55);
    w.position.set(x, 0.012, 0.102);
    head.add(w);

    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), iris);
    ir.position.set(x, 0.012, 0.111);
    head.add(ir);

    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), pupil);
    pu.position.set(x, 0.012, 0.116);
    head.add(pu);

    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), skinMat);
    lid.position.set(x, 0.014, 0.103);
    head.add(lid);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.009, 0.012), hairMat);
    brow.position.set(x, 0.04, 0.102);
    brow.rotation.z = x < 0 ? -0.08 : 0.08;
    head.add(brow);
  });

  const ul = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.012), lip);
  ul.position.set(0, -0.064, 0.105);
  head.add(ul);
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.011, 0.013), lip);
  ll.position.set(0, -0.075, 0.104);
  head.add(ll);

  const hc = new THREE.Mesh(new THREE.SphereGeometry(0.113, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hc.scale.set(0.93, 1.12, 1.02);
  hc.position.y = 0.008;
  hc.castShadow = true;
  head.add(hc);

  const hb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), hairMat);
  hb.scale.set(0.92, 0.85, 0.72);
  hb.position.set(0, -0.015, -0.045);
  head.add(hb);

  [-0.082, 0.082].forEach(x => {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.05), hairMat);
    sb.position.set(x, -0.015, 0.015);
    head.add(sb);
  });

  if (isCop) {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0a1224, roughness: 0.58 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.116, 0.06, 16), capMat);
    cap.position.y = 0.15;
    head.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.1), capMat);
    brim.position.set(0, 0.12, 0.1);
    head.add(brim);
    const bd2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.01), badgeMat);
    bd2.position.set(0, 0.17, 0.116);
    head.add(bd2);
  }
  root.add(head);

  // Руки
  function makeArm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.228, 1.55, 0);

    const del = new THREE.Mesh(new THREE.SphereGeometry(0.073, 12, 10), jacket ? jacketMat : shirtMat);
    del.scale.set(1.05, 1, 0.95);
    del.castShadow = true;
    sh.add(del);

    const up = taperedLimb(0.063, 0.051, 0.27, jacket ? jacketMat : shirtMat);
    up.position.y = -0.02;
    sh.add(up);

    const el = new THREE.Group();
    el.position.y = -0.29;
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.049, 10, 8), jacket ? jacketMat : shirtMat));

    const fo = taperedLimb(0.048, 0.036, 0.24, skinMat);
    fo.position.y = -0.015;
    el.add(fo);

    const hd = new THREE.Group();
    hd.position.y = -0.255;

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.086, 0.033), skinMat);
    palm.position.y = -0.035;
    palm.castShadow = true;
    hd.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.036, 4, 6), skinMat);
    thumb.rotation.z = side * 0.8;
    thumb.position.set(-side * 0.04, -0.032, 0.012);
    hd.add(thumb);

    for (let f = 0; f < 4; f++) {
      const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.048, 4, 6), skinMat);
      fg.position.set((f - 1.5) * 0.016, -0.1, 0.004);
      fg.rotation.x = -0.25;
      hd.add(fg);
    }
    el.add(hd);
    sh.add(el);
    return { sh, el, hd };
  }
  const aL = makeArm(-1), aR = makeArm(1);
  root.add(aL.sh, aR.sh);

  // Ноги
  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, 0.93, 0);
    hip.add(taperedLimb(0.085, 0.063, 0.4, pantsMat));

    const kn = new THREE.Group();
    kn.position.y = -0.42;
    kn.add(new THREE.Mesh(new THREE.SphereGeometry(0.061, 10, 8), pantsMat));

    const shin = taperedLimb(0.058, 0.043, 0.37, pantsMat);
    shin.position.y = -0.015;
    kn.add(shin);

    const ft = new THREE.Group();
    ft.position.y = -0.4;
    ft.add(new THREE.Mesh(new THREE.SphereGeometry(0.043, 8, 8), soleMat));

    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.07, 0.22), shoeMat);
    sb.position.set(0, -0.02, 0.055);
    sb.castShadow = true;
    ft.add(sb);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), shoeMat);
    toe.scale.set(1, 0.72, 1.1);
    toe.position.set(0, -0.02, 0.155);
    ft.add(toe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.24), soleMat);
    sole.position.set(0, -0.062, 0.055);
    ft.add(sole);

    kn.add(ft);
    hip.add(kn);
    return { hip, kn, ft };
  }
  const lL = makeLeg(-1), lR = makeLeg(1);
  root.add(lL.hip, lR.hip);

  root.userData = {
    armL: aL.sh, elbowL: aL.el, handL: aL.hd,
    armR: aR.sh, elbowR: aR.el, handR: aR.hd,
    legL: lL.hip, kneeL: lL.kn,
    legR: lR.hip, kneeR: lR.kn,
    torso, head, walkPhase: 0
  };
  return root;
}

export function animateHuman(m, phase, int = 1, run = false, aim = false) {
  const u = m && m.userData;
  if (!u || !u.armL) return;
  const sw = Math.sin(phase) * (run ? 0.82 : 0.55) * int;
  u.legL.rotation.x = -sw * 0.92;
  u.legR.rotation.x = sw * 0.92;
  u.kneeL.rotation.x = Math.max(0, Math.sin(phase)) * (run ? 0.95 : 0.55) * int;
  u.kneeR.rotation.x = Math.max(0, -Math.sin(phase)) * (run ? 0.95 : 0.55) * int;
  if (aim) {
    u.armL.rotation.x = -1.35;
    u.armR.rotation.x = -1.42;
    u.elbowL.rotation.x = -0.22;
    u.elbowR.rotation.x = -0.12;
  } else {
    u.armL.rotation.x = sw * 0.88;
    u.armR.rotation.x = -sw * 0.88;
    u.elbowL.rotation.x = -0.22 - Math.max(0, -Math.sin(phase)) * 0.52 * int;
    u.elbowR.rotation.x = -0.22 - Math.max(0, Math.sin(phase)) * 0.52 * int;
  }
  u.torso.position.y = 1.08 + Math.abs(Math.sin(phase * 2)) * 0.02 * int;
  u.torso.rotation.z = Math.sin(phase) * 0.022 * int;
  u.torso.rotation.x = run ? 0.06 : 0.015;
  u.head.rotation.y = -Math.sin(phase) * 0.025;
  u.head.rotation.x = run ? -0.04 : 0;
}

export function attachGun(human, type = 'pistol') {
  if (!human || !human.userData || !human.userData.handR) return;
  const u = human.userData;
  if (u.gun && u.gun.parent) u.gun.parent.remove(u.gun);
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.9, roughness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.7 });
  if (type === 'pistol') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.22), metal));
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.05), dark);
    grip.position.set(0, -0.09, -0.06);
    grip.rotation.x = 0.25;
    g.add(grip);
  } else if (type === 'smg') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.42), metal));
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.05), dark);
    mag.position.set(0, -0.12, 0.05);
    g.add(mag);
  } else if (type === 'shotgun') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.65), metal));
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.28), dark);
    stock.position.set(0, -0.05, -0.42);
    g.add(stock);
  } else {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.75), metal));
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.06), dark);
    mag.position.set(0, -0.13, 0.08);
    g.add(mag);
  }
  g.rotation.x = Math.PI / 2;
  g.position.set(0, -0.12, 0.02);
  u.handR.add(g);
  u.gun = g;
  u.gunType = type;
}
