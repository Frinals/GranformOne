import * as THREE from 'three';

function fabTex(hex, denim = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(hex).getHexString();
  x.fillRect(0, 0, 128, 128);
  if (denim) {
    x.strokeStyle = 'rgba(255,255,255,.07)';
    x.lineWidth = 1;
    for (let i = 0; i < 128; i += 3) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 32, 128); x.stroke();
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i - 32, 128); x.stroke();
    }
  } else {
    x.fillStyle = 'rgba(255,255,255,.04)';
    for (let i = 0; i < 128; i += 4) x.fillRect(i, 0, 1, 128);
    x.fillStyle = 'rgba(0,0,0,.09)';
    for (let i = 0; i < 128; i += 4) x.fillRect(0, i, 128, 1);
  }
  for (let i = 0; i < 600; i++) {
    const a = Math.random() * 0.07;
    x.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function limb(rTop, rBot, len, mat, seg = 12) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat);
  b.position.y = -len / 2;
  g.add(b);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(rTop, seg, 8), mat));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(rBot, seg, 8), mat);
  bot.position.y = -len;
  g.add(bot);
  return g;
}

export function makeHuman(opt = {}) {
  const shirt = opt.shirt ?? 0x2277dd;
  const pants = opt.pants ?? 0x1b2236;
  const skin = opt.skin ?? 0xe6b28a;
  const hair = opt.hair ?? 0x14100c;
  const isPed = opt.isPed ?? false;
  const jacket = opt.jacket ?? true;
  const isCop = opt.isCop ?? false;

  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.62, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ map: fabTex(shirt), roughness: 0.84 });
  const jacketColor = isCop ? 0x1a2848 : new THREE.Color(shirt).multiplyScalar(0.65).getHex();
  const jacketMat = new THREE.MeshStandardMaterial({ map: fabTex(jacketColor), roughness: 0.72, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({ map: fabTex(pants, true), roughness: 0.88 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e5ee, roughness: 0.65 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.82 });
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.25 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x1c2d42, roughness: 0.15 });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const lip = new THREE.MeshStandardMaterial({ color: 0xa85a54, roughness: 0.55 });
  const beltM = new THREE.MeshStandardMaterial({ color: 0x12131a, roughness: 0.45, metalness: 0.25 });
  const buckle = new THREE.MeshStandardMaterial({ color: 0xc0c6d6, metalness: 0.9, roughness: 0.2 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xffdd22, metalness: 0.9, roughness: 0.15 });

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.168, 0.2, 14), pantsMat);
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.position.y = 0.96;
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.171, 0.171, 0.048, 14), beltM);
  belt.scale.set(1.12, 1, 0.72);
  belt.position.y = 1.06;
  root.add(belt);

  const buckleM = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.02), buckle);
  buckleM.position.set(0, 1.06, 0.124);
  root.add(buckleM);

  const torso = new THREE.Group();
  torso.position.y = 1.08;

  const abd = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.145, 0.19, 14), shirtMat);
  abd.scale.set(1.12, 1, 0.68);
  abd.position.y = 0.095;
  torso.add(abd);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.158, 0.32, 14), shirtMat);
  chest.scale.set(1.12, 1, 0.66);
  chest.position.y = 0.35;
  torso.add(chest);

  const shB = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 10), shirtMat);
  shB.scale.set(1.28, 0.48, 0.68);
  shB.position.y = 0.5;
  torso.add(shB);

  if (jacket) {
    const js = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.168, 0.44, 14, 1, true), jacketMat);
    js.scale.set(1.1, 1, 0.69);
    js.position.y = 0.25;
    torso.add(js);
  }

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 8, 16), jacket ? jacketMat : shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.535;
  torso.add(collar);

  const zip = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.43, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x2b303a, metalness: 0.8, roughness: 0.3 })
  );
  zip.position.set(0, 0.28, 0.142);
  torso.add(zip);

  if (isCop) {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.012), badgeMat);
    badge.position.set(-0.1, 0.42, 0.15);
    torso.add(badge);
  }
  root.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 12), skinMat);
  neck.position.y = 1.65;
  root.add(neck);

  const head = new THREE.Group();
  head.position.y = 1.82;

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 16), skinMat);
  skull.scale.set(0.88, 1.12, 0.96);
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), skinMat);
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

  const nb = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.018, 0.062, 8), skinMat);
  nb.rotation.x = -0.28;
  nb.position.set(0, -0.012, 0.1);
  head.add(nb);

  const nt = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), skinMat);
  nt.scale.set(1.05, 0.85, 1);
  nt.position.set(0, -0.042, 0.118);
  head.add(nt);

  [-0.018, 0.018].forEach(x => {
    const ns = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), skinMat);
    ns.position.set(x, -0.046, 0.108);
    head.add(ns);
  });

  [-0.098, 0.098].forEach(x => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
    e.scale.set(0.42, 1.15, 0.72);
    e.position.set(x, -0.006, -0.004);
    head.add(e);
  });

  [-0.042, 0.042].forEach(x => {
    const sck = new THREE.Mesh(
      new THREE.SphereGeometry(0.023, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x9a6f56, roughness: 0.7 })
    );
    sck.scale.set(1.15, 0.75, 0.5);
    sck.position.set(x, 0.012, 0.094);
    head.add(sck);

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

    const ld = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), skinMat);
    ld.position.set(x, 0.014, 0.103);
    head.add(ld);

    const br = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.009, 0.012), hairMat);
    br.position.set(x, 0.04, 0.102);
    br.rotation.z = x < 0 ? -0.08 : 0.08;
    head.add(br);
  });

  const ul = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.012), lip);
  ul.position.set(0, -0.064, 0.105);
  head.add(ul);

  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.011, 0.013), lip);
  ll.position.set(0, -0.075, 0.104);
  head.add(ll);

  const hc = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hc.scale.set(0.93, 1.12, 1.02);
  hc.position.y = 0.008;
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
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0a1224, roughness: 0.6 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 16), capMat);
    cap.position.y = 0.15;
    head.add(cap);

    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.1), capMat);
    brim.position.set(0, 0.12, 0.1);
    head.add(brim);

    const badge2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.01), badgeMat);
    badge2.position.set(0, 0.17, 0.115);
    head.add(badge2);
  }
  root.add(head);

  function arm(side) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.225, 1.55, 0);

    const del = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), jacket ? jacketMat : shirtMat);
    del.scale.set(1.05, 1, 0.95);
    sh.add(del);

    const up = limb(0.062, 0.05, 0.27, jacket ? jacketMat : shirtMat);
    up.position.y = -0.02;
    sh.add(up);

    const el = new THREE.Group();
    el.position.y = -0.29;
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), jacket ? jacketMat : shirtMat));

    const fo = limb(0.047, 0.036, 0.24, skinMat);
    fo.position.y = -0.015;
    el.add(fo);

    const hd = new THREE.Group();
    hd.position.y = -0.255;

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.085, 0.032), skinMat);
    palm.position.y = -0.035;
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

  const aL = arm(-1), aR = arm(1);
  root.add(aL.sh, aR.sh);

  function leg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, 0.93, 0);
    hip.add(limb(0.084, 0.062, 0.4, pantsMat));

    const kn = new THREE.Group();
    kn.position.y = -0.42;
    kn.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), pantsMat));

    const shin = limb(0.057, 0.042, 0.37, pantsMat);
    shin.position.y = -0.015;
    kn.add(shin);

    const ft = new THREE.Group();
    ft.position.y = -0.4;
    ft.add(new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), soleMat));

    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.22), shoeMat);
    sb.position.set(0, -0.02, 0.055);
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

  const lL = leg(-1), lR = leg(1);
  root.add(lL.hip, lR.hip);

  root.userData = {
    armL: aL.sh, elbowL: aL.el, handL: aL.hd,
    armR: aR.sh, elbowR: aR.el, handR: aR.hd,
    legL: lL.hip, kneeL: lL.kn,
    legR: lR.hip, kneeR: lR.kn,
    torso, head,
    walkPhase: 0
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
  const metal = new THREE.MeshStandardMaterial({ color: 0x1a1c24, metalness: 0.9, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x08080c, roughness: 0.7 });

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
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.05), dark);
    grip.position.set(0, -0.09, -0.13);
    grip.rotation.x = 0.2;
    g.add(grip);
  } else if (type === 'shotgun') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.65), metal));
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.28), dark);
    stock.position.set(0, -0.05, -0.42);
    g.add(stock);
  } else if (type === 'rifle') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.75), metal));
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.06), dark);
    mag.position.set(0, -0.13, 0.08);
    g.add(mag);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.32), dark);
    stock.position.set(0, -0.03, -0.48);
    g.add(stock);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), dark);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.09, 0.08);
    g.add(scope);
  }

  g.rotation.x = Math.PI / 2;
  g.position.set(0, -0.12, 0.02);
  u.handR.add(g);
  u.gun = g;
  u.gunType = type;
    }
