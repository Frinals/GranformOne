import * as THREE from 'three';

function fabTex(hex, denim=false){
  const c=document.createElement('canvas');c.width=c.height=128;
  const x=c.getContext('2d');
  x.fillStyle='#'+new THREE.Color(hex).getHexString();x.fillRect(0,0,128,128);
  if(denim){
    x.strokeStyle='rgba(255,255,255,.07)';x.lineWidth=1;
    for(let i=0;i<128;i+=3){
      x.beginPath();x.moveTo(i,0);x.lineTo(i+32,128);x.stroke();
      x.beginPath();x.moveTo(i,0);x.lineTo(i-32,128);x.stroke();
    }
  } else {
    x.fillStyle='rgba(255,255,255,.04)';
    for(let i=0;i<128;i+=4)x.fillRect(i,0,1,128);
    x.fillStyle='rgba(0,0,0,.09)';
    for(let i=0;i<128;i+=4)x.fillRect(0,i,128,1);
  }
  for(let i=0;i<600;i++){
    const a=Math.random()*.07;
    x.fillStyle=Math.random()>.5?`rgba(0,0,0,${a})`:`rgba(255,255,255,${a})`;
    x.fillRect(Math.random()*128,Math.random()*128,2,2);
  }
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

function limb(rTop,rBot,len,mat,seg=12){
  const g=new THREE.Group();
  const b=new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBot,len,seg),mat);
  b.position.y=-len/2;g.add(b);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(rTop,seg,8),mat));
  const bot=new THREE.Mesh(new THREE.SphereGeometry(rBot,seg,8),mat);
  bot.position.y=-len;g.add(bot);
  return g;
}

export function makeHuman(opt={}){
  const shirt=opt.shirt??0x2277dd;
  const pants=opt.pants??0x1b2236;
  const skin=opt.skin??0xe6b28a;
  const hair=opt.hair??0x14100c;
  const isPed=opt.isPed??false;
  const jacket=opt.jacket??true;
  const isCop=opt.isCop??false;

  const root=new THREE.Group();
  const skinMat=new THREE.MeshStandardMaterial({color:skin,roughness:.62,metalness:.02});
  const shirtMat=new THREE.MeshStandardMaterial({map:fabTex(shirt),roughness:.84});
  const jacketMat=new THREE.MeshStandardMaterial({map:fabTex(isCop?0x1a2848:(new THREE.Color(shirt).multiplyScalar(.65).getHex())),roughness:.72,metalness:.08});
  const pantsMat=new THREE.MeshStandardMaterial({map:fabTex(pants,true),roughness:.88});
  const shoeMat=new THREE.MeshStandardMaterial({color:0xe2e5ee,roughness:.65});
  const soleMat=new THREE.MeshStandardMaterial({color:0x101116,roughness:.9});
  const hairMat=new THREE.MeshStandardMaterial({color:hair,roughness:.82});
  const eyeW=new THREE.MeshStandardMaterial({color:0xf2f2f2,roughness:.25});
  const iris=new THREE.MeshStandardMaterial({color:0x1c2d42,roughness:.15});
  const pupil=new THREE.MeshBasicMaterial({color:0x050505});
  const lip=new THREE.MeshStandardMaterial({color:0xa85a54,roughness:.55});
  const beltM=new THREE.MeshStandardMaterial({color:0x12131a,roughness:.45,metalness:.25});
  const buckle=new THREE.MeshStandardMaterial({color:0xc0c6d6,metalness:.9,roughness:.2});
  const badgeMat=new THREE.MeshStandardMaterial({color:0xffdd22,metalness:.9,roughness:.15});

  // Pelvis + belt
  const pelvis=new THREE.Mesh(new THREE.CylinderGeometry(.155,.168,.2,14),pantsMat);
  pelvis.scale.set(1.12,1,.72);pelvis.position.y=.96;root.add(pelvis);
  const belt=new THREE.Mesh(new THREE.CylinderGeometry(.171,.171,.048,14),beltM);
  belt.scale.set(1.12,1,.72);belt.position.y=1.06;root.add(belt);
  const buckleM=new THREE.Mesh(new THREE.BoxGeometry(.055,.04,.02),buckle);
  buckleM.position.set(0,1.06,.124);root.add(buckleM);

  // Torso
  const torso=new THREE.Group();torso.position.y=1.08;
  const abd=new THREE.Mesh(new THREE.CylinderGeometry(.162,.145,.19,14),shirtMat);
  abd.scale.set(1.12,1,.68);abd.position.y=.095;torso.add(abd);
  const chest=new THREE.Mesh(new THREE.CylinderGeometry(.198,.158,.32,14),shirtMat);
  chest.scale.set(1.12,1,.66);chest.position.y=.35;torso.add(chest);
  const shB=new THREE.Mesh(new THREE.SphereGeometry(.195,14,10),shirtMat);
  shB.scale.set(1.28,.48,.68);shB.position.y=.5;torso.add(shB);
  if(jacket){
    const js=new THREE.Mesh(new THREE.CylinderGeometry(.208,.168,.44,14,1,true),jacketMat);
    js.scale.set(1.1,1,.69);js.position.y=.25;torso.add(js);
  }
  const collar=new THREE.Mesh(new THREE.TorusGeometry(.075,.024,8,16),jacket?jacketMat:shirtMat);
  collar.rotation.x=Math.PI/2;collar.position.y=.535;torso.add(collar);
  const zip=new THREE.Mesh(new THREE.BoxGeometry(.016,.43,.012),new THREE.MeshStandardMaterial({color:0x2b303a,metalness:.8,roughness:.3}));
  zip.position.set(0,.28,.142);torso.add(zip);

  if(isCop){
    const badge=new THREE.Mesh(new THREE.BoxGeometry(.05,.06,.012),badgeMat);
    badge.position.set(-.1,.42,.15);torso.add(badge);
  }
  root.add(torso);

  // Neck
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.052,.062,.11,12),skinMat);
  neck.position.y=1.65;root.add(neck);

  // Head
  const head=new THREE.Group();head.position.y=1.82;
  const skull=new THREE.Mesh(new THREE.SphereGeometry(.105,18,16),skinMat);
  skull.scale.set(.88,1.12,.96);head.add(skull);
  const jaw=new THREE.Mesh(new THREE.SphereGeometry(.082,14,12),skinMat);
  jaw.scale.set(.86,.72,.88);jaw.position.set(0,-.058,.018);head.add(jaw);
  const chin=new THREE.Mesh(new THREE.SphereGeometry(.032,10,8),skinMat);
  chin.position.set(0,-.092,.062);head.add(chin);
  [-.062,.062].forEach(x=>{
    const ck=new THREE.Mesh(new THREE.SphereGeometry(.034,10,8),skinMat);
    ck.scale.set(.8,.75,.9);ck.position.set(x,-.02,.068);head.add(ck);
  });
  const nb=new THREE.Mesh(new THREE.CylinderGeometry(.013,.018,.062,8),skinMat);
  nb.rotation.x=-.28;nb.position.set(0,-.012,.1);head.add(nb);
  const nt=new THREE.Mesh(new THREE.SphereGeometry(.021,10,8),skinMat);
  nt.scale.set(1.05,.85,1);nt.position.set(0,-.042,.118);head.add(nt);
  [-.018,.018].forEach(x=>{
    const ns=new THREE.Mesh(new THREE.SphereGeometry(.012,8,6),skinMat);
    ns.position.set(x,-.046,.108);head.add(ns);
  });
  [-.098,.098].forEach(x=>{
    const e=new THREE.Mesh(new THREE.SphereGeometry(.026,10,8),skinMat);
    e.scale.set(.42,1.15,.72);e.position.set(x,-.006,-.004);head.add(e);
  });
  [-.042,.042].forEach(x=>{
    const sck=new THREE.Mesh(new THREE.SphereGeometry(.023,10,8),new THREE.MeshStandardMaterial({color:0x9a6f56,roughness:.7}));
    sck.scale.set(1.15,.75,.5);sck.position.set(x,.012,.094);head.add(sck);
    const w=new THREE.Mesh(new THREE.SphereGeometry(.017,12,10),eyeW);
    w.scale.set(1.15,.78,.55);w.position.set(x,.012,.102);head.add(w);
    const ir=new THREE.Mesh(new THREE.SphereGeometry(.009,10,8),iris);
    ir.position.set(x,.012,.111);head.add(ir);
    const pu=new THREE.Mesh(new THREE.SphereGeometry(.0045,8,6),pupil);
    pu.position.set(x,.012,.116);head.add(pu);
    const ld=new THREE.Mesh(new THREE.SphereGeometry(.018,10,8,0,Math.PI*2,0,Math.PI*.52),skinMat);
    ld.position.set(x,.014,.103);head.add(ld);
    const br=new THREE.Mesh(new THREE.BoxGeometry(.042,.009,.012),hairMat);
    br.position.set(x,.04,.102);br.rotation.z=x<0?-.08:.08;head.add(br);
  });
  const ul=new THREE.Mesh(new THREE.BoxGeometry(.048,.008,.012),lip);
  ul.position.set(0,-.064,.105);head.add(ul);
  const ll=new THREE.Mesh(new THREE.BoxGeometry(.042,.011,.013),lip);
  ll.position.set(0,-.075,.104);head.add(ll);
  const hc=new THREE.Mesh(new THREE.SphereGeometry(.112,16,12,0,Math.PI*2,0,Math.PI*.56),hairMat);
  hc.scale.set(.93,1.12,1.02);hc.position.y=.008;head.add(hc);
  const hb=new THREE.Mesh(new THREE.SphereGeometry(.095,12,10),hairMat);
  hb.scale.set(.92,.85,.72);hb.position.set(0,-.015,-.045);head.add(hb);
  [-.082,.082].forEach(x=>{
    const sb=new THREE.Mesh(new THREE.BoxGeometry(.022,.07,.05),hairMat);
    sb.position.set(x,-.015,.015);head.add(sb);
  });
  if(isCop){
    // Police cap
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.115,.115,.06,16),new THREE.MeshStandardMaterial({color:0x0a1224,roughness:.6}));
    cap.position.y=.15;head.add(cap);
    const brim=new THREE.Mesh(new THREE.BoxGeometry(.16,.02,.1),new THREE.MeshStandardMaterial({color:0x0a1224,roughness:.6}));
    brim.position.set(0,.12,.1);head.add(brim);
    const badge2=new THREE.Mesh(new THREE.BoxGeometry(.04,.04,.01),badgeMat);
    badge2.position.set(0,.17,.115);head.add(badge2);
  }
  root.add(head);

  // Arms
  function arm(side){
    const sh=new THREE.Group();sh.position.set(side*.225,1.55,0);
    const del=new THREE.Mesh(new THREE.SphereGeometry(.072,12,10),jacket?jacketMat:shirtMat);
    del.scale.set(1.05,1,.95);sh.add(del);
    const up=limb(.062,.05,.27,jacket?jacketMat:shirtMat);
    up.position.y=-.02;sh.add(up);
    const el=new THREE.Group();el.position.y=-.29;
    el.add(new THREE.Mesh(new THREE.SphereGeometry(.048,10,8),jacket?jacketMat:shirtMat));
    const fo=limb(.047,.036,.24,skinMat);
    fo.position.y=-.015;el.add(fo);
    const hd=new THREE.Group();hd.position.y=-.255;
    const palm=new THREE.Mesh(new THREE.BoxGeometry(.07,.085,.032),skinMat);
    palm.position.y=-.035;hd.add(palm);
    const thumb=new THREE.Mesh(new THREE.CapsuleGeometry(.011,.036,4,6),skinMat);
    thumb.rotation.z=side*.8;thumb.position.set(-side*.04,-.032,.012);hd.add(thumb);
    for(let f=0;f<4;f++){
      const fg=new THREE.Mesh(new THREE.CapsuleGeometry(.0095,.048,4,6),skinMat);
      fg.position.set((f-1.5)*.016,-.1,.004);fg.rotation.x=-.25;hd.add(fg);
    }
    el.add(hd);sh.add(el);
    return{sh,el,hd};
  }
  const aL=arm(-1),aR=arm(1);
  root.add(aL.sh,aR.sh);

  // Legs
  function leg(side){
    const hip=new THREE.Group();hip.position.set(side*.095,.93,0);
    hip.add(limb(.084,.062,.4,pantsMat));
    const kn=new THREE.Group();kn.position.y=-.42;
    kn.add(new THREE.Mesh(new THREE.SphereGeometry(.06,10,8),pantsMat));
    const sh=limb(.057,.042,.37,pantsMat);sh.position.y=-.015;kn.add(sh);
    const ft=new THREE.Group();ft.position.y=-.4;
    ft.add(new THREE.Mesh(new THREE.SphereGeometry(.042,8,8),soleMat));
    const sb=new THREE.Mesh(new THREE.BoxGeometry(.095,.07,.22),shoeMat);
    sb.position.set(0,-.02,.055);ft.add(sb);
    const toe=new THREE.Mesh(new THREE.SphereGeometry(.048,10,8),shoeMat);
    toe.scale.set(1,.72,1.1);toe.position.set(0,-.02,.155);ft.add(toe);
    const so=new THREE.Mesh(new THREE.BoxGeometry(.1,.025,.24),soleMat);
    so.position.set(0,-.062,.055);ft.add(so);
    kn.add(ft);hip.add(kn);
    return{hip,kn,ft};
  }
  const lL=leg(-1),lR=leg(1);
  root.add(lL.hip,lR.hip);

  root.userData={
    armL:aL.sh,elbowL:aL.el,handL:aL.hd,
    armR:aR.sh,elbowR:aR.el,handR:aR.hd,
    legL:lL.hip,kneeL:lL.kn,
    legR:lR.hip,kneeR:lR.kn,
    torso,head
  };
  return root;
}

export function animateHuman(m,phase,int=1,run=false,aim=false){
  const u=m.userData;if(!u||!u.armL)return;
  const sw=Math.sin(phase)*(run?.82:.55)*int;
  u.legL.rotation.x=-sw*.92;u.legR.rotation.x=sw*.92;
  u.kneeL.rotation.x=Math.max(0,Math.sin(phase))*(run?.95:.55)*int;
  u.kneeR.rotation.x=Math.max(0,-Math.sin(phase))*(run?.95:.55)*int;
  if(aim){
    u.armL.rotation.x=-1.35;u.armR.rotation.x=-1.42;
    u.elbowL.rotation.x=-.22;u.elbowR.rotation.x=-.12;
  } else {
    u.armL.rotation.x=sw*.88;u.armR.rotation.x=-sw*.88;
    u.elbowL.rotation.x=-.22-Math.max(0,-Math.sin(phase))*.52*int;
    u.elbowR.rotation.x=-.22-Math.max(0,Math.sin(phase))*.52*int;
  }
  u.torso.position.y=1.08+Math.abs(Math.sin(phase*2))*.02*int;
  u.torso.rotation.z=Math.sin(phase)*.022*int;
  u.torso.rotation.x=run?.06:.015;
  u.head.rotation.y=-Math.sin(phase)*.025;
  u.head.rotation.x=run?-.04:0;
}

export function attachGun(human,type='pistol'){
  if(human.userData.gun) human.userData.handR.remove(human.userData.gun);
  const g=new THREE.Group();
  const metal=new THREE.MeshStandardMaterial({color:0x1a1c24,metalness:.9,roughness:.28});
  const dark=new THREE.MeshStandardMaterial({color:0x08080c,roughness:.7});
  if(type==='pistol'){
    const b=new THREE.Mesh(new THREE.BoxGeometry(.04,.06,.22),metal);g.add(b);
    const grip=new THREE.Mesh(new THREE.BoxGeometry(.04,.14,.05),dark);
    grip.position.set(0,-.09,-.06);grip.rotation.x=.25;g.add(grip);
  } else if(type==='smg'){
    const b=new THREE.Mesh(new THREE.BoxGeometry(.045,.08,.42),metal);g.add(b);
    const mag=new THREE.Mesh(new THREE.BoxGeometry(.04,.16,.05),dark);
    mag.position.set(0,-.12,.05);g.add(mag);
    const grip=new THREE.Mesh(new THREE.BoxGeometry(.04,.12,.05),dark);
    grip.position.set(0,-.09,-.13);grip.rotation.x=.2;g.add(grip);
  } else if(type==='shotgun'){
    const b=new THREE.Mesh(new THREE.BoxGeometry(.05,.06,.65),metal);g.add(b);
    const stock=new THREE.Mesh(new THREE.BoxGeometry(.05,.1,.28),dark);
    stock.position.set(0,-.05,-.42);g.add(stock);
  } else if(type==='rifle'){
    const b=new THREE.Mesh(new THREE.BoxGeometry(.045,.06,.75),metal);g.add(b);
    const mag=new THREE.Mesh(new THREE.BoxGeometry(.04,.18,.06),dark);
    mag.position.set(0,-.13,.08);g.add(mag);
    const stock=new THREE.Mesh(new THREE.BoxGeometry(.05,.1,.32),dark);
    stock.position.set(0,-.03,-.48);g.add(stock);
    const scope=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.22,10),dark);
    scope.rotation.x=Math.PI/2;scope.position.set(0,.09,.08);g.add(scope);
  }
  g.position.set(0,-.14,.12);
  human.userData.handR.add(g);
  human.userData.gun=g;
  human.userData.gunType=type;
                                                  }
