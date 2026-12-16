import * as THREE from 'three';

function skinTex(base) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * 0.06;
    x.fillStyle = Math.random() > 0.5 ? `rgba(180,120,90,${a})` : `rgba(255,220,190,${a})`;
    x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function clothTex(hex, denim = false) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#' + new THREE.Color(hex).getHexString(); x.fillRect(0, 0, 256, 256);
  if (denim) {
    x.strokeStyle = 'rgba(255,255,255,0.06)'; x.lineWidth = 1;
    for (let i = -256; i < 512; i += 3) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke(); }
    x.strokeStyle = 'rgba(0,0,0,0.1)'; x.lineWidth = 1;
    for (let i = -256; i < 512; i += 3) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i - 256, 256); x.stroke(); }
  } else {
    x.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 256; i += 3) x.fillRect(i, 0, 1, 256);
    x.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 256; i += 3) x.fillRect(0, i, 256, 1);
  }
  for (let i = 0; i < 1200; i++) {
    const a = Math.random() * 0.08;
    x.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,240,220,${a})`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function limbSeg(rTop, rBot, len, mat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 16, 4), mat);
  body.position.y = -len / 2; body.castShadow = true; g.add(body);
  const topJ = new THREE.Mesh(new THREE.SphereGeometry(rTop, 14, 10), mat);
  topJ.castShadow = true; g.add(topJ);
  const botJ = new THREE.Mesh(new THREE.SphereGeometry(rBot, 14, 10), mat);
  botJ.position.y = -len; g.add(botJ);
  return g;
}

function finger(radius, length, mat) {
  const g = new THREE.Group();
  const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length * 0.5, 4, 8), mat);
  seg1.position.y = -length * 0.25; g.add(seg1);
  const knuckle = new THREE.Group(); knuckle.position.y = -length * 0.5;
  const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.85, length * 0.4, 4, 8), mat);
  seg2.position.y = -length * 0.2; knuckle.add(seg2);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.85, 8, 6), mat);
  tip.position.y = -length * 0.4; knuckle.add(tip);
  g.add(knuckle); return g;
}

function hand(side, skinMat) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.028), skinMat);
  palm.position.y = -0.045; palm.castShadow = true; g.add(palm);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.085, 0.008), skinMat);
  back.position.set(0, -0.04, 0.018); g.add(back);
  const thumb = new THREE.Group();
  thumb.position.set(-side * 0.038, -0.02, 0.005);
  thumb.rotation.z = side * 0.7; thumb.rotation.x = -0.3;
  const ts1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.032, 4, 8), skinMat);
  ts1.position.y = -0.02; thumb.add(ts1);
  const ts2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.028, 4, 8), skinMat);
  ts2.position.y = -0.058; thumb.add(ts2);
  g.add(thumb);
  const fL = [0.052, 0.058, 0.055, 0.045], fR = [0.0095, 0.0095, 0.009, 0.0085];
  for (let i = 0; i < 4; i++) {
    const f = finger(fR[i], fL[i], skinMat);
    f.position.set(-0.026 + i * 0.0175, -0.09, 0);
    f.rotation.x = -0.28;
    g.add(f);
  }
  return g;
}

export function makeHuman(opt = {}) {
  const shirt = opt.shirt ?? 0x2e4660;
  const pants = opt.pants ?? 0x1c202a;
  const skin = opt.skin ?? 0xe2ac84;
  const hair = opt.hair ?? 0x1a130d;
  const jacket = opt.jacket ?? true;
  const isCop = opt.isCop ?? false;
  const shirtType = opt.shirtType ?? 'jacket';

  const root = new THREE.Group();
  const skinBase = '#' + new THREE.Color(skin).getHexString();
  const skinMat = new THREE.MeshStandardMaterial({ map: skinTex(skinBase), roughness: 0.55, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ map: clothTex(shirt, false), roughness: 0.82 });
  const jColor = isCop ? 0x142644 : new THREE.Color(shirt).multiplyScalar(0.62).getHex();
  const jacketMat = new THREE.MeshStandardMaterial({ map: clothTex(jColor, false), roughness: 0.68, metalness: 0.06 });
  const pantsMat = new THREE.MeshStandardMaterial({ map: clothTex(pants, true), roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.6 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 0.9 });
  const lacesMat = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.78, metalness: 0.05 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.15 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2a4058, roughness: 0.1, metalness: 0.3 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x030303 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xa85a58, roughness: 0.42 });
  const lipUpperMat = new THREE.MeshStandardMaterial({ color: 0x8a4848, roughness: 0.5 });
  const browMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.85 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x12100c, roughness: 0.4, metalness: 0.35 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd4c498, metalness: 0.92, roughness: 0.18 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xffdd33, metalness: 0.95, roughness: 0.15 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x3a3630, metalness: 0.6, roughness: 0.35 });
  const zipperMat = new THREE.MeshStandardMaterial({ color: 0x2e2a24, metalness: 0.85, roughness: 0.25 });

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.145, 0.22, 16, 3), pantsMat);
  pelvis.scale.set(1.18, 1, 0.72); pelvis.position.y = 0.98; pelvis.castShadow = true; root.add(pelvis);
  const hipTop = new THREE.Mesh(new THREE.SphereGeometry(0.158, 16, 10), pantsMat);
  hipTop.scale.set(1.18, 0.5, 0.72); hipTop.position.y = 1.08; root.add(hipTop);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.174, 0.05, 18), beltMat);
  belt.scale.set(1.18, 1, 0.72); belt.position.y = 1.09; root.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.024), buckleMat);
  buckle.position.set(0, 1.09, 0.132); root.add(buckle);

  const torso = new THREE.Group(); torso.position.y = 1.10;
  const lowerAbd = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.158, 0.15, 16, 2), shirtMat);
  lowerAbd.scale.set(1.14, 1, 0.66); lowerAbd.position.y = 0.075; lowerAbd.castShadow = true; torso.add(lowerAbd);
  const midTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.16, 0.16, 16, 2), shirtMat);
  midTorso.scale.set(1.14, 1, 0.66); midTorso.position.y = 0.23; midTorso.castShadow = true; torso.add(midTorso);
  const upperChest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.175, 0.20, 16, 2), shirtMat);
  upperChest.scale.set(1.14, 1, 0.68); upperChest.position.y = 0.42; upperChest.castShadow = true; torso.add(upperChest);
  const shoulderRidge = new THREE.Mesh(new THREE.SphereGeometry(0.205, 18, 12), shirtMat);
  shoulderRidge.scale.set(1.34, 0.42, 0.72); shoulderRidge.position.y = 0.56; shoulderRidge.castShadow = true; torso.add(shoulderRidge);

  if (jacket) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.178, 0.48, 18, 3, true), jacketMat);
    shell.scale.set(1.12, 1, 0.70); shell.position.y = 0.30; shell.castShadow = true; torso.add(shell);
    const leftLapel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.02), jacketMat);
    leftLapel.position.set(-0.045, 0.34, 0.152); leftLapel.rotation.z = 0.08; torso.add(leftLapel);
    const rightLapel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.02), jacketMat);
    rightLapel.position.set(0.045, 0.34, 0.152); rightLapel.rotation.z = -0.08; torso.add(rightLapel);
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 8), buttonMat);
      btn.rotation.x = Math.PI / 2; btn.position.set(0, 0.42 - i * 0.11, 0.162); torso.add(btn);
    }
  }
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.48, 0.01), zipperMat);
  zipper.position.set(0, 0.30, 0.150); torso.add(zipper);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.026, 10, 20), jacket ? jacketMat : shirtMat);
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.585; torso.add(collar);

  if (jacket && !isCop) {
    [-0.10, 0.10].forEach(x => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.008), jacketMat);
      p.position.set(x, 0.30, 0.152); torso.add(p);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.014), jacketMat);
      fl.position.set(x, 0.345, 0.154); torso.add(fl);
    });
  }
  if (isCop) {
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 8), badgeMat);
    badge.rotation.x = Math.PI / 2; badge.position.set(-0.105, 0.42, 0.155); torso.add(badge);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 }));
    radio.position.set(0.115, 0.44, 0.14); torso.add(radio);
  }
  root.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.066, 0.10, 14, 2), skinMat);
  neck.position.y = 1.70; neck.castShadow = true; root.add(neck);
  const neckBase = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 8), skinMat);
  neckBase.scale.set(1, 0.5, 1); neckBase.position.y = 1.65; root.add(neckBase);
  const adams = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), skinMat);
  adams.position.set(0, 1.71, 0.055); root.add(adams);

  const head = new THREE.Group(); head.position.y = 1.88;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.108, 22, 18), skinMat);
  cranium.scale.set(0.88, 1.14, 1.02); cranium.position.set(0, 0.015, -0.008); cranium.castShadow = true; head.add(cranium);
  const faceFront = new THREE.Mesh(new THREE.SphereGeometry(0.098, 20, 16), skinMat);
  faceFront.scale.set(0.86, 1.05, 0.92); faceFront.position.set(0, -0.015, 0.022); head.add(faceFront);
  const jawRounded = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), skinMat);
  jawRounded.scale.set(0.92, 0.72, 0.88); jawRounded.position.set(0, -0.075, 0.025); head.add(jawRounded);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat);
  chin.scale.set(1, 0.85, 0.9); chin.position.set(0, -0.118, 0.055); head.add(chin);
  [-0.062, 0.062].forEach(x => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
    cheek.scale.set(0.85, 0.7, 0.9); cheek.position.set(x, -0.025, 0.058); head.add(cheek);
  });
  const browRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.09, 4, 8), skinMat);
  browRidge.rotation.z = Math.PI / 2; browRidge.position.set(0, 0.028, 0.09); browRidge.rotation.x = 0.3; head.add(browRidge);

  const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.019, 0.062, 10), skinMat);
  noseBridge.rotation.x = -0.30; noseBridge.position.set(0, -0.008, 0.104); noseBridge.castShadow = true; head.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), skinMat);
  noseTip.scale.set(1.05, 0.85, 1.0); noseTip.position.set(0, -0.042, 0.122); noseTip.castShadow = true; head.add(noseTip);
  [-0.018, 0.018].forEach(x => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), skinMat);
    nostril.position.set(x, -0.046, 0.112); head.add(nostril);
  });

  [-0.098, 0.098].forEach((x, idx) => {
    const ear = new THREE.Group(); ear.position.set(x, -0.006, -0.008);
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), skinMat);
    outer.scale.set(0.38, 1.15, 0.72); outer.castShadow = true; ear.add(outer);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc08860, roughness: 0.7 }));
    inner.scale.set(0.5, 1.0, 0.5); inner.position.set(idx === 0 ? 0.006 : -0.006, 0, 0.004); ear.add(inner);
    head.add(ear);
  });

  [-0.043, 0.043].forEach(x => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), new THREE.MeshStandardMaterial({ color: 0x9a6e56, roughness: 0.72 }));
    socket.scale.set(1.15, 0.78, 0.5); socket.position.set(x, 0.010, 0.088); head.add(socket);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 12), eyeWhiteMat);
    white.scale.set(1.12, 0.82, 0.62); white.position.set(x, 0.010, 0.098); head.add(white);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.010, 12, 10), irisMat);
    iris.position.set(x, 0.010, 0.109); head.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.005, 10, 8), pupilMat);
    pupil.position.set(x, 0.010, 0.114); head.add(pupil);
    const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    highlight.position.set(x - 0.004, 0.014, 0.118); head.add(highlight);
    const upperLid = new THREE.Mesh(new THREE.SphereGeometry(0.020, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), skinMat);
    upperLid.position.set(x, 0.012, 0.100); head.add(upperLid);
    const lowerLid = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), skinMat);
    lowerLid.position.set(x, 0.008, 0.100); head.add(lowerLid);
    const browInner = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.010), browMat);
    browInner.position.set(x - 0.012, 0.040, 0.100); browInner.rotation.z = x < 0 ? 0.1 : -0.1; head.add(browInner);
    const browOuter = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.007, 0.010), browMat);
    browOuter.position.set(x + (x < 0 ? 0.012 : -0.012), 0.038, 0.095); browOuter.rotation.z = x < 0 ? -0.15 : 0.15; head.add(browOuter);
  });

  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.042, 4, 8), lipUpperMat);
  upperLip.rotation.z = Math.PI / 2; upperLip.position.set(0, -0.068, 0.100); upperLip.scale.set(1, 0.6, 1); head.add(upperLip);
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.036, 4, 8), lipMat);
  lowerLip.rotation.z = Math.PI / 2; lowerLip.position.set(0, -0.078, 0.100); lowerLip.scale.set(1, 0.75, 1.1); head.add(lowerLip);
  const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.004, 0.005), new THREE.MeshBasicMaterial({ color: 0x2a1818 }));
  mouthLine.position.set(0, -0.072, 0.103); head.add(mouthLine);
  const philtrum = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.004), skinMat);
  philtrum.position.set(0, -0.056, 0.102); head.add(philtrum);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.scale.set(0.92, 1.10, 1.00); hairCap.position.y = 0.012; hairCap.castShadow = true; head.add(hairCap);
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.098, 16, 12), hairMat);
  hairBack.scale.set(0.90, 0.92, 0.72); hairBack.position.set(0, -0.005, -0.048); head.add(hairBack);
  [-0.086, 0.086].forEach(x => {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.06, 0.042), hairMat);
    sb.position.set(x, -0.020, 0.012); head.add(sb);
  });
  const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), hairMat);
  fringe.scale.set(0.94, 0.62, 1.02); fringe.position.set(0, 0.055, -0.008); fringe.rotation.x = -0.15; head.add(fringe);
  const topHair = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 8), hairMat);
  topHair.scale.set(1.05, 0.42, 1.05); topHair.position.set(0, 0.095, 0.008); topHair.rotation.y = 0.3; head.add(topHair);

  if (isCop) {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0a1224, roughness: 0.55 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.118, 0.045, 20), capMat);
    band.position.y = 0.12; head.add(band);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.110, 0.045, 20), capMat);
    crown.position.y = 0.16; head.add(crown);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), capMat);
    top.scale.set(1, 0.6, 1); top.position.y = 0.16; head.add(top);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.11), capMat);
    brim.position.set(0, 0.10, 0.108); brim.rotation.x = 0.15; head.add(brim);
    const capBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 6), badgeMat);
    capBadge.rotation.x = Math.PI / 2; capBadge.position.set(0, 0.155, 0.116); head.add(capBadge);
  }
  root.add(head);

  function makeArm(side) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.232, 1.58, 0);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), jacket ? jacketMat : shirtMat);
    deltoid.scale.set(1.05, 1.02, 0.95); deltoid.castShadow = true; shoulder.add(deltoid);
    const upperArm = limbSeg(0.064, 0.052, 0.27, jacket ? jacketMat : shirtMat);
    upperArm.position.y = -0.025; shoulder.add(upperArm);
    const elbow = new THREE.Group(); elbow.position.y = -0.30;
    elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.050, 12, 10), jacket ? jacketMat : shirtMat));
    const forearmMat = (shirtType === 'tshirt') ? skinMat : (jacket ? jacketMat : skinMat);
    const forearm = limbSeg(0.048, 0.036, 0.245, forearmMat);
    forearm.position.y = -0.015; elbow.add(forearm);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.028, 0.028, 12), skinMat);
    wrist.position.y = -0.265; elbow.add(wrist);
    const handGroup = hand(side, skinMat);
    handGroup.position.y = -0.28; elbow.add(handGroup);
    shoulder.add(elbow);
    return { shoulder, elbow, hand: handGroup };
  }
  const aL = makeArm(-1), aR = makeArm(1);
  root.add(aL.shoulder, aR.shoulder);

  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(side * 0.098, 0.94, 0);
    hip.add(limbSeg(0.088, 0.068, 0.42, pantsMat));
    const knee = new THREE.Group(); knee.position.y = -0.44;
    knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), pantsMat));
    const kneecap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), pantsMat);
    kneecap.position.set(0, -0.008, 0.04); knee.add(kneecap);
    const shin = limbSeg(0.062, 0.042, 0.38, pantsMat);
    shin.position.y = -0.02; knee.add(shin);
    const calf = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), pantsMat);
    calf.scale.set(0.95, 1.5, 1.1); calf.position.set(0, -0.14, -0.022); knee.add(calf);
    const foot = new THREE.Group(); foot.position.y = -0.415;
    foot.add(new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 0.85 })));
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.072, 0.20), shoeMat);
    upper.position.set(0, -0.020, 0.045); upper.castShadow = true; foot.add(upper);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), shoeMat);
    toe.scale.set(1.0, 0.72, 1.15); toe.position.set(0, -0.020, 0.155); foot.add(toe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.024, 0.24), soleMat);
    sole.position.set(0, -0.062, 0.048); sole.castShadow = true; foot.add(sole);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.06), shoeMat);
    tongue.position.set(0, 0.018, 0.075); foot.add(tongue);
    for (let i = 0; i < 3; i++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.006, 0.008), lacesMat);
      lace.position.set(0, 0.018, 0.042 + i * 0.022); foot.add(lace);
    }
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.045, 0.03), soleMat);
    heel.position.set(0, 0.005, -0.048); foot.add(heel);
    knee.add(foot); hip.add(knee);
    return { hip, knee, foot };
  }
  const lL = makeLeg(-1), lR = makeLeg(1);
  root.add(lL.hip, lR.hip);

  root.userData = {
    armL: aL.shoulder, elbowL: aL.elbow, handL: aL.hand,
    armR: aR.shoulder, elbowR: aR.elbow, handR: aR.hand,
    legL: lL.hip, kneeL: lL.knee, footL: lL.foot,
    legR: lR.hip, kneeR: lR.knee, footR: lR.foot,
    torso, head, walkPhase: 0
  };
  return root;
}

export function animateHuman(m, phase, int = 1, run = false, aim = false) {
  const u = m && m.userData;
  if (!u || !u.armL) return;
  const sw = Math.sin(phase) * (run ? 0.85 : 0.55) * int;
  u.legL.rotation.x = -sw * 0.95;
  u.legR.rotation.x = sw * 0.95;
  u.kneeL.rotation.x = Math.max(0, Math.sin(phase)) * (run ? 1.0 : 0.55) * int;
  u.kneeR.rotation.x = Math.max(0, -Math.sin(phase)) * (run ? 1.0 : 0.55) * int;
  const targetLean = run ? 0.08 : 0.015;
  u.torso.rotation.x += (targetLean - u.torso.rotation.x) * 0.15;
  if (aim) {
    u.armL.rotation.x = -1.42; u.armR.rotation.x = -1.48;
    u.elbowL.rotation.x = -0.15; u.elbowR.rotation.x = -0.08;
    u.armL.rotation.z = 0.05; u.armR.rotation.z = -0.05;
  } else {
    u.armL.rotation.x = sw * 0.90; u.armR.rotation.x = -sw * 0.90;
    u.elbowL.rotation.x = -0.20 - Math.max(0, -Math.sin(phase)) * (run ? 0.85 : 0.52) * int;
    u.elbowR.rotation.x = -0.20 - Math.max(0, Math.sin(phase)) * (run ? 0.85 : 0.52) * int;
    u.armL.rotation.z = 0; u.armR.rotation.z = 0;
  }
  u.torso.position.y = 1.10 + Math.abs(Math.sin(phase * 2)) * (run ? 0.028 : 0.015) * int;
  u.torso.rotation.z = Math.sin(phase) * 0.028 * int;
  u.torso.rotation.y = Math.sin(phase) * 0.055 * int;
  u.head.rotation.y = -Math.sin(phase) * 0.045 * int;
  u.head.rotation.x = run ? -0.06 : 0;
  u.head.position.y = 1.88 + Math.abs(Math.sin(phase * 2)) * 0.012 * int;
}

export function attachGun(human, type = 'pistol') {
  if (!human || !human.userData || !human.userData.handR) return;
  const u = human.userData;
  if (u.gun && u.gun.parent) u.gun.parent.remove(u.gun);
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.92, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.68 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.72 });
  if (type === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.052, 0.21), metal);
    slide.position.z = -0.02; g.add(slide);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 8), metal);
    barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.095; g.add(barrel);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.05), dark);
    grip.position.set(0, -0.085, -0.075); grip.rotation.x = 0.28; g.add(grip);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 10, Math.PI), dark);
    guard.rotation.x = Math.PI / 2; guard.rotation.z = Math.PI / 2;
    guard.position.set(0, -0.035, -0.015); g.add(guard);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.014), dark);
    sight.position.set(0, 0.032, 0.092); g.add(sight);
  } else if (type === 'smg') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.075, 0.42), metal));
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.16, 0.05), dark);
    mag.position.set(0, -0.12, 0.05); mag.rotation.x = -0.05; g.add(mag);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.13, 0.055), dark);
    grip.position.set(0, -0.09, -0.14); grip.rotation.x = 0.28; g.add(grip);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.14), dark);
    stock.position.set(0, -0.01, -0.28); g.add(stock);
    const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 12), dark);
    supp.rotation.x = Math.PI / 2; supp.position.z = 0.29; g.add(supp);
  } else if (type === 'shotgun') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.62, 12), metal);
    barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.08; g.add(barrel);
    const barrel2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 10), metal);
    barrel2.rotation.x = Math.PI / 2; barrel2.position.set(0, -0.018, 0.08); g.add(barrel2);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.30), wood);
    stock.position.set(0, -0.055, -0.40); stock.rotation.x = -0.06; g.add(stock);
    const foreEnd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.16), wood);
    foreEnd.position.set(0, -0.032, 0.10); g.add(foreEnd);
  } else {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.062, 0.50), metal));
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 0.28), dark);
    stock.position.set(0, -0.03, -0.35); g.add(stock);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.19, 0.06), dark);
    mag.position.set(0, -0.14, 0.06); mag.rotation.x = 0.15; g.add(mag);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.13, 0.05), dark);
    grip.position.set(0, -0.09, -0.10); grip.rotation.x = 0.3; g.add(grip);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 14), dark);
    scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.088, 0.05); g.add(scope);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.08, 10), dark);
    muzzle.rotation.x = Math.PI / 2; muzzle.position.z = 0.28; g.add(muzzle);
  }
  g.rotation.x = Math.PI / 2;
  g.position.set(0, -0.13, 0.03);
  g.scale.setScalar(0.95);
  u.handR.add(g);
  u.gun = g;
  u.gunType = type;
                                                        }
