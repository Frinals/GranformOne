import * as THREE from 'three';
import { makeHuman, animateHuman, attachGun } from './human.js';

const CROSS_Z = [-60, 40];
const SIDE_X = [-80, 80];
const LIM = 126;
const FH = 3.6;
const WEPS = {
  pistol:  { n:'ПИСТОЛЕТ', mag:30, res:90,  dmg:1, rate:0.22, spread:0.02,  pel:1, price:200,  s:1 },
  smg:     { n:'ПП',       mag:40, res:160, dmg:1, rate:0.09, spread:0.045, pel:1, price:400,  s:2 },
  shotgun: { n:'ДРОБОВИК', mag:8,  res:32,  dmg:3, rate:0.65, spread:0.11,  pel:6, price:700,  s:3 },
  rifle:   { n:'ВИНТОВКА', mag:30, res:120, dmg:2, rate:0.12, spread:0.015, pel:1, price:1100, s:4 }
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function angLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function rcol() {
  const c = [0xb83a2a, 0x2e5fa8, 0xd9a83a, 0x3f8a5a, 0xd2cfc8, 0x6e42a8, 0x2a2e38, 0x9e3e56];
  return c[Math.floor(Math.random() * c.length)];
}

class SFX {
  constructor(){ this.c=null; this.e=null; this.s=null; }
  init(){ if(this.c) return; try{ this.c=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} }
  res(){ if(this.c && this.c.state==='suspended') this.c.resume(); }
  shot(k=1){
    if(!this.c) return;
    const t=this.c.currentTime, o=this.c.createOscillator(), g=this.c.createGain();
    o.type=k===3?'sawtooth':'square';
    o.frequency.setValueAtTime(k===3?95:185, t);
    o.frequency.exponentialRampToValueAtTime(35, t+0.09);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t+0.12);
    o.connect(g); g.connect(this.c.destination);
    o.start(t); o.stop(t+0.18);
  }
  cash(){
    if(!this.c) return;
    const t=this.c.currentTime;
    [880,1320].forEach((f,i)=>{
      const o=this.c.createOscillator(), g=this.c.createGain();
      o.type='sine'; o.frequency.value=f;
      g.gain.setValueAtTime(0.09, t+i*0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t+i*0.06+0.12);
      o.connect(g); g.connect(this.c.destination);
      o.start(t+i*0.06); o.stop(t+i*0.06+0.13);
    });
  }
  engine(on, r=0){
    if(!this.c) return;
    if(on && !this.e){
      this.e=this.c.createOscillator();
      const g=this.c.createGain();
      this.e.type='sawtooth'; this.e.frequency.value=52; g.gain.value=0.022;
      this.e.connect(g); g.connect(this.c.destination); this.e.start();
    } else if(!on && this.e){
      try{ this.e.stop(); }catch(e){}
      this.e=null;
    }
    if(this.e) this.e.frequency.setTargetAtTime(46+r*105, this.c.currentTime, 0.08);
  }
  police(on){
    if(!this.c) return;
    if(on && !this.s){
      this.s=this.c.createOscillator();
      const g=this.c.createGain();
      this.s.type='triangle'; this.s.frequency.value=640; g.gain.value=0.016;
      this.s.connect(g); g.connect(this.c.destination); this.s.start();
    } else if(!on && this.s){
      try{ this.s.stop(); }catch(e){}
      this.s=null;
    }
  }
}

/* ---------- ПРОЦЕДУРНЫЕ ТЕКСТУРЫ ---------- */
function cvTex(w, h, fn){
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  fn(c.getContext('2d'), w, h);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

function cobbleTex(){
  const t=cvTex(512,512,(x,s)=>{
    x.fillStyle='#3a3128'; x.fillRect(0,0,s,s);
    const rows=16, cols=12;
    for(let r=0;r<rows;r++){
      const y=r*(s/rows);
      for(let c=0;c<cols;c++){
        const off=(r%2)*18;
        const bx=c*(s/cols)-off+2, bw=(s/cols)-4, bh=(s/rows)-4;
        const v=52+Math.floor(Math.random()*34);
        x.fillStyle=`rgb(${v+22},${v+10},${v-4})`;
        x.beginPath();
        x.roundRect(bx, y+2, bw, bh, 5);
        x.fill();
        x.fillStyle='rgba(255,220,170,.08)';
        x.fillRect(bx+2, y+3, bw-4, 3);
        x.fillStyle='rgba(0,0,0,.22)';
        x.fillRect(bx+2, y+bh-2, bw-4, 3);
      }
    }
    for(let i=0;i<6000;i++){
      const a=Math.random()*0.09;
      x.fillStyle=Math.random()>.5?`rgba(0,0,0,${a})`:`rgba(255,230,190,${a})`;
      x.fillRect(Math.random()*s, Math.random()*s, 2, 2);
    }
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}

function roadRoughnessTex(){
  const t=cvTex(256,256,(x,s)=>{
    x.fillStyle='#b0b0b0'; x.fillRect(0,0,s,s);
    for(let i=0;i<24;i++){
      const gx=Math.random()*s, gy=Math.random()*s, r=18+Math.random()*45;
      const g=x.createRadialGradient(gx,gy,2,gx,gy,r);
      g.addColorStop(0,'#2a2a2a'); g.addColorStop(1,'#b0b0b0');
      x.fillStyle=g; x.fillRect(gx-r,gy-r,r*2,r*2);
    }
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}

function facadeTex(base, trim, winGlow, signText){
  return cvTex(1024,1024,(x,s)=>{
    x.fillStyle=base; x.fillRect(0,0,s,s);
    // штукатурка / камень
    for(let i=0;i<18000;i++){
      const a=Math.random()*0.1;
      x.fillStyle=Math.random()>.5?`rgba(0,0,0,${a})`:`rgba(255,240,210,${a})`;
      x.fillRect(Math.random()*s, Math.random()*s, 3, 3);
    }
    // руст по углам и карниз
    x.fillStyle=trim; x.fillRect(0,0,s,26);
    x.fillStyle='rgba(0,0,0,.28)'; x.fillRect(0,26,s,8);
    x.fillStyle=trim; x.fillRect(0,270,s,18);
    x.fillStyle='rgba(0,0,0,.22)'; x.fillRect(0,288,s,6);

    // верхние 4 этажа окон
    const floors=4, cols=5, top=64, bottom=330, availH=s-top-bottom, rowH=availH/floors, colW=s/cols;
    for(let r=0;r<floors;r++){
      for(let c=0;c<cols;c++){
        const wx=c*colW+colW*0.24, wy=top+r*rowH+rowH*0.18, ww=colW*0.52, wh=rowH*0.64;
        // наличник
        x.fillStyle=trim; x.fillRect(wx-8,wy-8,ww+16,wh+16);
        x.fillStyle='rgba(0,0,0,.4)'; x.fillRect(wx-8,wy+wh+5,ww+16,6);
        // стекло
        const lit=Math.random()>0.48;
        if(lit){
          const g=x.createLinearGradient(wx,wy,wx,wy+wh);
          g.addColorStop(0,winGlow); g.addColorStop(1,'#ffb84d');
          x.fillStyle=g;
        } else x.fillStyle='#1a2430';
        x.fillRect(wx,wy,ww,wh);
        // отражение
        x.fillStyle='rgba(255,255,235,.22)'; x.fillRect(wx+2,wy+2,ww*0.34,wh-4);
        // переплёт
        x.fillStyle='rgba(20,14,8,.72)';
        x.fillRect(wx+ww/2-2,wy,4,wh);
        x.fillRect(wx,wy+wh*0.46-2,ww,4);
        // горшки / кондиционер
        if(Math.random()>0.68){
          x.fillStyle='#b8b0a0'; x.fillRect(wx+ww*0.58,wy+wh+8,ww*0.32,14);
          x.fillStyle='#5a554c'; x.fillRect(wx+ww*0.6,wy+wh+12,ww*0.28,3);
        }
      }
    }

    // цоколь и витрины магазинов
    x.fillStyle='#221810'; x.fillRect(0,s-bottom,s,bottom);
    x.fillStyle=trim; x.fillRect(0,s-bottom,s,10);
    const shops=3;
    for(let c=0;c<shops;c++){
      const wx=c*(s/shops)+18, ww=s/shops-36, wy=s-bottom+44, wh=bottom-74;
      const g=x.createLinearGradient(wx,wy,wx,wy+wh);
      g.addColorStop(0,'#ffe09a'); g.addColorStop(0.55,'#ffb84a'); g.addColorStop(1,'#7a4414');
      x.fillStyle=g; x.fillRect(wx,wy,ww,wh);
      // вывеска над витриной
      x.fillStyle='rgba(20,12,6,.88)'; x.fillRect(wx,wy-28,ww,24);
      x.strokeStyle='rgba(255,215,130,.8)'; x.lineWidth=2; x.strokeRect(wx+2,wy-26,ww-4,20);
      x.fillStyle='#ffe2a0'; x.font='bold 14px Georgia'; x.textAlign='center'; x.textBaseline='middle';
      x.fillText(signText||'SHOP', wx+ww/2, wy-14);
      // дверь + блик
      x.fillStyle='rgba(15,8,4,.85)'; x.fillRect(wx+ww*0.68,wy+16,ww*0.24,wh-20);
      x.fillStyle='rgba(255,250,225,.28)'; x.fillRect(wx+4,wy+6,ww*0.28,wh-12);
    }
  });
}

function woodTex(){
  const t=cvTex(256,256,(x,s)=>{
    x.fillStyle='#6b4626'; x.fillRect(0,0,s,s);
    for(let i=0;i<2600;i++){
      const a=Math.random()*0.14;
      x.fillStyle=Math.random()>.5?`rgba(0,0,0,${a})`:`rgba(255,215,160,${a})`;
      x.fillRect(Math.random()*s, Math.random()*s, 14, 2);
    }
    x.strokeStyle='rgba(28,14,4,.5)'; x.lineWidth=2;
    for(let y=0;y<s;y+=40){ x.beginPath(); x.moveTo(0,y); x.lineTo(s,y); x.stroke(); }
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}

function tileTex(){
  const t=cvTex(256,256,(x,s)=>{
    x.fillStyle='#b8a88e'; x.fillRect(0,0,s,s);
    x.strokeStyle='rgba(60,44,26,.4)'; x.lineWidth=2;
    for(let i=0;i<=s;i+=64){
      x.beginPath(); x.moveTo(i,0); x.lineTo(i,s); x.stroke();
      x.beginPath(); x.moveTo(0,i); x.lineTo(s,i); x.stroke();
    }
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}

function plateTex(str){
  return cvTex(160,48,(x,w,h)=>{
    x.fillStyle='#f4efe4'; x.fillRect(0,0,w,h);
    x.strokeStyle='#2a2218'; x.lineWidth=3; x.strokeRect(3,3,w-6,h-6);
    x.fillStyle='#181410'; x.font='bold 20px monospace'; x.textAlign='center'; x.textBaseline='middle';
    x.fillText(str,w/2,h/2+1);
  });
}

function signTex(text, color='#ff6ab0', sub=''){
  return cvTex(512,128,(x,w,h)=>{
    x.fillStyle='rgba(14,8,10,.9)'; x.fillRect(0,0,w,h);
    x.strokeStyle=color; x.lineWidth=5; x.strokeRect(5,5,w-10,h-10);
    x.shadowColor=color; x.shadowBlur=24;
    x.fillStyle=color; x.font='bold 52px Georgia'; x.textAlign='center'; x.textBaseline='middle';
    x.fillText(text,w/2, sub ? h*0.4 : h/2);
    if(sub){
      x.font='bold 24px Arial'; x.fillStyle='#ffe6c0'; x.shadowBlur=8;
      x.fillText(sub,w/2,h*0.74);
    }
  });
}

function glowTex(){
  return cvTex(128,128,(x,w,h)=>{
    const g=x.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2);
    g.addColorStop(0,'rgba(255,240,200,1)');
    g.addColorStop(0.3,'rgba(255,190,90,.55)');
    g.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=g; x.fillRect(0,0,w,h);
  });
}

function clockTex(){
  return cvTex(256,256,(x,w,h)=>{
    x.fillStyle='#f4ead0'; x.beginPath(); x.arc(128,128,116,0,Math.PI*2); x.fill();
    x.strokeStyle='#3a2a18'; x.lineWidth=8; x.stroke();
    for(let i=0;i<12;i++){
      const a=i/12*Math.PI*2;
      x.strokeStyle='#2a1c0e'; x.lineWidth=5;
      x.beginPath();
      x.moveTo(128+Math.cos(a)*96,128+Math.sin(a)*96);
      x.lineTo(128+Math.cos(a)*110,128+Math.sin(a)*110);
      x.stroke();
    }
    x.lineWidth=7;
    x.beginPath(); x.moveTo(128,128); x.lineTo(128,56); x.stroke();
    x.beginPath(); x.moveTo(128,128); x.lineTo(176,150); x.stroke();
    x.fillStyle='#2a1c0e'; x.beginPath(); x.arc(128,128,9,0,Math.PI*2); x.fill();
  });
}

/* ---------- ТРАНСПОРТ ---------- */
function wheel(r=0.37, w=0.26){
  const g=new THREE.Group();
  const tire=new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, w, 20),
    new THREE.MeshStandardMaterial({ color:0x141210, roughness:0.9 })
  );
  tire.rotation.z=Math.PI/2; tire.castShadow=true; g.add(tire);

  const rim=new THREE.Mesh(
    new THREE.CylinderGeometry(r*0.62, r*0.62, w+0.02, 16),
    new THREE.MeshStandardMaterial({ color:0xd4c8b0, metalness:0.92, roughness:0.22 })
  );
  rim.rotation.z=Math.PI/2; g.add(rim);

  for(let i=0;i<5;i++){
    const sp=new THREE.Mesh(
      new THREE.BoxGeometry(w+0.03, 0.035, r*1.08),
      new THREE.MeshStandardMaterial({ color:0xd4c8b0, metalness:0.9, roughness:0.25 })
    );
    sp.rotation.x=(i/5)*Math.PI; g.add(sp);
  }
  return g;
}

function carMesh(color, type='sedan'){
  const g=new THREE.Group();
  const isPol=type==='police', isTax=type==='taxi', isSp=type==='sport';
  const bc=isPol?0xf2eee4:(isTax?0xe6b422:color);
  const paint=new THREE.MeshPhysicalMaterial({ color:bc, metalness:0.68, roughness:isSp?0.16:0.25, clearcoat:0.92, clearcoatRoughness:0.14 });
  const trim=new THREE.MeshStandardMaterial({ color:0x1a1816, metalness:0.5, roughness:0.5 });
  const glass=new THREE.MeshPhysicalMaterial({ color:0x16222c, roughness:0.06, transparent:true, opacity:0.82 });
  const chrome=new THREE.MeshStandardMaterial({ color:0xe8e0cc, metalness:0.95, roughness:0.15 });

  const L=isSp?4.15:4.1, W=1.86, hL=L/2, bY=0.48;
  const sh=new THREE.Shape();
  if(isSp){
    sh.moveTo(-hL,bY); sh.lineTo(-hL-0.04,bY+0.36); sh.lineTo(-hL+0.34,bY+0.42);
    sh.lineTo(-hL+0.85,bY+0.78); sh.lineTo(hL-1.55,bY+0.82); sh.lineTo(hL-0.85,bY+0.5);
    sh.lineTo(hL-0.08,bY+0.36); sh.lineTo(hL,bY+0.26); sh.lineTo(hL,bY); sh.closePath();
  } else {
    sh.moveTo(-hL,bY); sh.lineTo(-hL,bY+0.34); sh.lineTo(-hL+0.18,bY+0.42);
    sh.lineTo(-hL+0.85,bY+0.84); sh.lineTo(hL-1.35,bY+0.86); sh.lineTo(hL-0.72,bY+0.46);
    sh.lineTo(hL-0.08,bY+0.38); sh.lineTo(hL,bY+0.22); sh.lineTo(hL,bY); sh.closePath();
  }
  const geo=new THREE.ExtrudeGeometry(sh, { depth:W, bevelEnabled:true, bevelThickness:0.06, bevelSize:0.05, bevelSegments:2 });
  geo.rotateY(Math.PI/2); geo.translate(-W/2,0,0);
  const body=new THREE.Mesh(geo, paint); body.castShadow=true; g.add(body);

  const skirt=new THREE.Mesh(new THREE.BoxGeometry(W+0.04,0.15,L-0.15), trim);
  skirt.position.y=0.42; g.add(skirt);

  const sideWin=new THREE.Mesh(new THREE.BoxGeometry(W+0.015,0.35,isSp?1.18:1.5), glass);
  sideWin.position.set(0,1.06,-0.18); g.add(sideWin);

  const ws=new THREE.Mesh(new THREE.PlaneGeometry(W-0.24,0.62), glass);
  ws.position.set(0,1.04,1.05); ws.rotation.x=-0.58; g.add(ws);

  const rg=new THREE.Mesh(new THREE.PlaneGeometry(W-0.26,0.52), glass);
  rg.position.set(0,1.06,-1.32); rg.rotation.x=0.56; g.add(rg);

  const grille=new THREE.Mesh(new THREE.BoxGeometry(0.95,0.18,0.06), trim);
  grille.position.set(0,0.67,hL+0.02); g.add(grille);
  for(let i=-1;i<=1;i++){
    const sl=new THREE.Mesh(new THREE.BoxGeometry(0.85,0.02,0.07), chrome);
    sl.position.set(0,0.67+i*0.045,hL+0.035); g.add(sl);
  }

  [-W/2-0.09, W/2+0.09].forEach(mx=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.08,0.09), paint);
    m.position.set(mx,0.97,0.76); g.add(m);
  });

  const hlM=new THREE.MeshStandardMaterial({ color:0xffffff, emissive:0xffe8b0, emissiveIntensity:4.2 });
  [-0.64,0.64].forEach(hx=>{
    const l=new THREE.Mesh(new THREE.BoxGeometry(0.36,0.13,0.04), hlM);
    l.position.set(hx,0.68,hL+0.03); g.add(l);
  });

  const tlM=new THREE.MeshStandardMaterial({ color:0xff2211, emissive:0xff1100, emissiveIntensity:3.2 });
  [-0.64,0.64].forEach(tx=>{
    const t=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.13,0.04), tlM);
    t.position.set(tx,0.72,-hL-0.04); g.add(t);
  });

  const pM=new THREE.MeshBasicMaterial({ map:plateTex(isPol?'POLICE':(isTax?'TAXI 24':'GRF '+Math.floor(100+Math.random()*899))) });
  const pf=new THREE.Mesh(new THREE.PlaneGeometry(0.52,0.15), pM);
  pf.position.set(0,0.45,hL+0.14); g.add(pf);

  const wh=[];
  [[-W/2+0.06,0.37,1.26],[W/2-0.06,0.37,1.26],[-W/2+0.06,0.37,-1.26],[W/2-0.06,0.37,-1.26]].forEach(([x,y,z])=>{
    const w=wheel(0.37,0.25); w.position.set(x,y,z); g.add(w); wh.push(w);
  });

  if(isSp){
    const wing=new THREE.Mesh(new THREE.BoxGeometry(W-0.15,0.06,0.34), trim);
    wing.position.set(0,1.16,-hL+0.14); g.add(wing);
  }

  if(isPol){
    const sM=new THREE.MeshStandardMaterial({ color:0x1a3a9a, roughness:0.35 });
    [-W/2-0.015, W/2+0.015].forEach(sx=>{
      const s=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.24,2.1), sM);
      s.position.set(sx,0.76,0); g.add(s);
    });
    const bb=new THREE.Mesh(new THREE.BoxGeometry(1.18,0.09,0.34), trim);
    bb.position.set(0,1.62,-0.15); g.add(bb);
    const red=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.28), new THREE.MeshStandardMaterial({ color:0xff0000, emissive:0xff0000, emissiveIntensity:4 }));
    red.position.set(-0.36,1.68,-0.15); g.add(red);
    const blue=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.14,0.28), new THREE.MeshStandardMaterial({ color:0x0066ff, emissive:0x0066ff, emissiveIntensity:4 }));
    blue.position.set(0.36,1.68,-0.15); g.add(blue);
    g.userData.siren={ red, blue };
  }
  if(isTax){
    const sg=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.17,0.22), new THREE.MeshStandardMaterial({ color:0xffee44, emissive:0xffaa00, emissiveIntensity:2 }));
    sg.position.set(0,1.63,-0.15); g.add(sg);
  }
  g.userData.wheels=wh;
  g.userData.type=type;
  return g;
}

function bikeMesh(color){
  const g=new THREE.Group();
  const paint=new THREE.MeshPhysicalMaterial({ color, metalness:0.78, roughness:0.22, clearcoat:0.85 });
  const metal=new THREE.MeshStandardMaterial({ color:0xc8ccd4, metalness:0.92, roughness:0.2 });
  const dark=new THREE.MeshStandardMaterial({ color:0x111218, roughness:0.72 });
  const fr=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.28,1.15), dark); fr.position.y=0.68; g.add(fr);
  const tk=new THREE.Mesh(new THREE.SphereGeometry(0.24,12,10), paint); tk.scale.set(0.9,0.72,1.45); tk.position.set(0,0.94,0.14); g.add(tk);
  const st=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.1,0.56), dark); st.position.set(0,0.92,-0.34); g.add(st);
  [-0.14,0.14].forEach(fx=>{
    const fk=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,0.72,8), metal);
    fk.position.set(fx,0.72,0.62); fk.rotation.x=0.28; g.add(fk);
  });
  const hb=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.64,8), metal);
  hb.rotation.z=Math.PI/2; hb.position.set(0,1.14,0.5); g.add(hb);
  const wF=wheel(0.36,0.15); wF.position.set(0,0.36,0.78); g.add(wF);
  const wR=wheel(0.36,0.19); wR.position.set(0,0.36,-0.78); g.add(wR);
  const rd=new THREE.Group();
  const tr=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.52,0.25), new THREE.MeshStandardMaterial({ color:0x1a1c26 }));
  tr.position.set(0,1.3,-0.08); tr.rotation.x=-0.34; rd.add(tr);
  const hl=new THREE.Mesh(new THREE.SphereGeometry(0.155,14,12), new THREE.MeshPhysicalMaterial({ color:0x12141c, metalness:0.4, roughness:0.25, clearcoat:0.8 }));
  hl.position.set(0,1.64,0.02); rd.add(hl);
  g.add(rd);
  g.userData.wheels=[wF,wR];
  g.userData.type='bike';
  return g;
}

function tramMesh(){
  const g=new THREE.Group();
  const red=new THREE.MeshStandardMaterial({ color:0xb8241a, roughness:0.42, metalness:0.25 });
  const cream=new THREE.MeshStandardMaterial({ color:0xeee6d2, roughness:0.5 });
  const glass=new THREE.MeshStandardMaterial({ color:0xffd98a, emissive:0xffb84a, emissiveIntensity:2.1, roughness:0.25 });
  const dark=new THREE.MeshStandardMaterial({ color:0x1c1814, roughness:0.6 });

  const body=new THREE.Mesh(new THREE.BoxGeometry(2.55,2.7,10.5), red); body.position.y=1.85; body.castShadow=true; g.add(body);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(2.58,0.55,10.52), cream); stripe.position.y=1.25; g.add(stripe);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(2.35,0.22,10.1), dark); roof.position.y=3.28; g.add(roof);

  [-1.29,1.29].forEach(x=>{
    for(let i=-3.6;i<=3.6;i+=1.8){
      const w=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.9,1.25), glass);
      w.position.set(x,2.15,i); g.add(w);
    }
  });
  [-5.27,5.27].forEach(z=>{
    const w=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.0,0.06), glass);
    w.position.set(0,2.15,z); g.add(w);
  });

  const hl=new THREE.Mesh(new THREE.BoxGeometry(0.45,0.28,0.08), new THREE.MeshStandardMaterial({ color:0xffffff, emissive:0xfff0c0, emissiveIntensity:4.2 }));
  hl.position.set(0,1.05,5.3); g.add(hl);

  const pant=new THREE.Group();
  const a1=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,1.1,6), dark); a1.position.set(0,0.55,0.35); a1.rotation.x=0.55; pant.add(a1);
  const a2=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,1.1,6), dark); a2.position.set(0,1.1,-0.2); a2.rotation.x=-0.55; pant.add(a2);
  const bar=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.05,0.12), dark); bar.position.set(0,1.62,0); pant.add(bar);
  pant.position.y=3.35; g.add(pant);

  [-3.2,3.2].forEach(z=>{
    const bogie=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.4,2.2), dark);
    bogie.position.set(0,0.38,z); g.add(bogie);
  });

  const glow=new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex(), color:0xffd08a, transparent:true, opacity:0.9, depthWrite:false, blending:THREE.AdditiveBlending }));
  glow.scale.set(5,5,1); glow.position.set(0,1.4,5.8); g.add(glow);

  g.userData.type='tram';
  return g;
}

/* ---------- ИГРА ---------- */
class Game {
  constructor(){
    this.sfx=new SFX();
    this.ui={};
    ['ov','tasks','taskCount','t1','t1txt','t2','t2txt','hudTop','mv','sv','hpF','arF','wep','mmW','mm','wp','prompt','shop','joy','joyKnob','touchControls','fmO','fmCv','fmC','flash','dmg','dead','loadTxt'].forEach(id=>{
      this.ui[id]=document.getElementById(id);
    });
    this.mmC=this.ui.mm.getContext('2d');
    this.fmC=this.ui.fmCv.getContext('2d');

    this.renderer=new THREE.WebGLRenderer({ canvas:document.getElementById('game'), antialias:true, powerPreference:'high-performance' });
    this.renderer.setClearColor(0x2a1808);
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.22;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.maxAniso=Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene=new THREE.Scene();
    this.scene.fog=new THREE.FogExp2(0xffb266, 0.0026);
    this.baseFov=56;
    this.camera=new THREE.PerspectiveCamera(this.baseFov, 16/9, 0.12, 900);

    // Свет золотого часа
    this.scene.add(new THREE.HemisphereLight(0xffdfb4, 0x4a3724, 1.0));
    const sun=new THREE.DirectionalLight(0xffb452, 3.1);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.camera.near=5; sun.shadow.camera.far=340;
    const sc=72;
    sun.shadow.camera.left=-sc; sun.shadow.camera.right=sc;
    sun.shadow.camera.top=sc; sun.shadow.camera.bottom=-sc;
    sun.shadow.bias=-0.0006;
    this.scene.add(sun, sun.target);
    this.sun=sun;

    const fill=new THREE.DirectionalLight(0x88b8ff, 0.35);
    fill.position.set(40, 60, 80);
    this.scene.add(fill);

    // Состояние
    this.blocks=[];
    this.mapBuildings=[];
    this.specials=[];
    this.traffic=[];
    this.peds=[];
    this.bullets=[];
    this.sparks=[];
    this.pickups=[];
    this.keys={};
    this.started=false;
    this.dead=false;
    this.money=500;
    this.hp=100;
    this.armor=100;
    this.wanted=0;
    this.wantedT=0;
    this.shootCD=0;
    this.reloadT=0;
    this.wk='pistol';
    this.ws={};
    for(const k of Object.keys(WEPS)) this.ws[k]={ mag:WEPS[k].mag, res:WEPS[k].res };
    this.tasks={ cafe:false, tram:false };
    this.toast={ t:0, txt:'' };

    this.player={
      mesh:null, mode:'foot', angle:Math.PI, speed:0, veh:null,
      floor:0, insideB:null, walk:0, run:false, aim:false, nitro:100, nitroA:false
    };
    this.camYaw=Math.PI;
    this.camPitch=0.40;
    this.lastSwipeT=0;
    this.joy={ id:null, x:0, y:0, active:false, cx:0, cy:0 };
    this.swipe={ id:null, lx:0, ly:0 };
    this.tram={ mesh:null, z:25, dir:-1, speed:6.2 };

    this.onResize();
    addEventListener('resize', ()=>this.onResize());
    addEventListener('orientationchange', ()=>setTimeout(()=>{
      document.body.classList.toggle('fl', innerHeight>innerWidth);
      this.onResize();
    }, 140));

    this.buildSky();
    this.buildWorld();
    this.buildSpecials();
    this.buildPlayer();
    this.buildTraffic();
    this.buildPeds();
    this.buildPickups();

    this.bindControls();
    this.bindUI();

    this.clock=new THREE.Clock();
    this.animate();

    if (this.ui.loadTxt) this.ui.loadTxt.textContent='Готово — нажми ИГРАТЬ';
    window.__startGranform = ()=>this.startGame();
    if (window.__pendingStart) this.startGame();
  }

  startGame(){
    if (this.started) return;
    this.sfx.init();
    this.sfx.res();
    this.started=true;
    this.clock.getDelta();
    document.body.classList.toggle('fl', innerHeight>innerWidth);
    this.onResize();
  }

  viewSize(){
    const fl=document.body.classList.contains('fl');
    return fl ? [innerHeight, innerWidth] : [innerWidth, innerHeight];
  }

  onResize(){
    const [w,h]=this.viewSize();
    const dpr=Math.min(devicePixelRatio||1, ('ontouchstart' in window)?1.5:2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const cv=this.renderer.domElement;
    cv.style.width='100%'; cv.style.height='100%';
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
    this.vw=w; this.vh=h;
  }

  addBox(parent, w, h, d, mat, x, y, z, cast=true, recv=true){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
    m.position.set(x,y,z);
    m.castShadow=cast;
    m.receiveShadow=recv;
    parent.add(m);
    return m;
  }

  buildSky(){
    const sunDir=new THREE.Vector3(0,0.085,-1).normalize();
    const mat=new THREE.ShaderMaterial({
      side:THREE.BackSide,
      depthWrite:false,
      fog:false,
      uniforms:{
        top:{ value:new THREE.Color(0x243c6e) },
        mid:{ value:new THREE.Color(0xff9a44) },
        bot:{ value:new THREE.Color(0xffe4b4) },
        sd:{ value:sunDir }
      },
      vertexShader:`varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader:`
        uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sd;
        varying vec3 p;
        void main(){
          vec3 d=normalize(p);
          float h=clamp(d.y*0.5+0.5,0.0,1.0);
          vec3 c=h<0.5 ? mix(bot,mid,smoothstep(0.0,0.5,h)) : mix(mid,top,smoothstep(0.5,1.0,h));
          float sdw=max(dot(d,sd),0.0);
          c += vec3(1.0,0.72,0.34)*pow(sdw,24.0)*1.6;
          c += vec3(1.0,0.84,0.52)*pow(sdw,4.5)*0.38;
          gl_FragColor=vec4(c,1.0);
        }`
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(780,24,16), mat));

    // Диск солнца + ореол
    const sunMesh=new THREE.Mesh(
      new THREE.SphereGeometry(14,20,16),
      new THREE.MeshBasicMaterial({ color:0xfff4d0, fog:false, toneMapped:false })
    );
    sunMesh.position.set(0,19,-255);
    this.scene.add(sunMesh);

    const halo=new THREE.Sprite(new THREE.SpriteMaterial({
      map:glowTex(), color:0xffb452, transparent:true, opacity:0.98,
      depthWrite:false, blending:THREE.AdditiveBlending, fog:false
    }));
    halo.scale.set(150,150,1);
    halo.position.set(0,21,-250);
    this.scene.add(halo);

    // Объёмные лучи вдоль бульвара
    for(let i=0;i<5;i++){
      const ray=new THREE.Mesh(
        new THREE.PlaneGeometry(26+i*8, 190),
        new THREE.MeshBasicMaterial({
          map:glowTex(), color:0xffc46a, transparent:true, opacity:0.08,
          depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, fog:false
        })
      );
      ray.position.set((i-2)*7, 16, -130);
      ray.rotation.x=-0.14;
      ray.rotation.z=(i-2)*0.09;
      this.scene.add(ray);
    }
  }

  buildWorld(){
    // Земля
    const ground=new THREE.Mesh(
      new THREE.PlaneGeometry(720,720),
      new THREE.MeshStandardMaterial({ map:cobbleTex(), roughness:0.9 })
    );
    ground.rotation.x=-Math.PI/2;
    ground.position.y=-0.03;
    ground.receiveShadow=true;
    this.scene.add(ground);

    // Мокрый асфальт/брусчатка главного бульвара
    const rTex=cobbleTex();
    rTex.anisotropy=this.maxAniso;
    rTex.repeat.set(2,38);
    const rRough=roadRoughnessTex();
    rRough.anisotropy=this.maxAniso;
    rRough.repeat.set(2,38);
    const roadMat=new THREE.MeshStandardMaterial({
      map:rTex, roughnessMap:rRough, roughness:0.75, metalness:0.18, color:0x4a4036
    });

    const blvd=new THREE.Mesh(new THREE.PlaneGeometry(16,380), roadMat);
    blvd.rotation.x=-Math.PI/2;
    blvd.position.set(0,0,-22);
    blvd.receiveShadow=true;
    this.scene.add(blvd);

    // Солнечная дорожка на мокром асфальте (аддитивный блик)
    const sunPath=new THREE.Mesh(
      new THREE.PlaneGeometry(11,260),
      new THREE.MeshBasicMaterial({
        map:glowTex(), color:0xffc068, transparent:true, opacity:0.26,
        depthWrite:false, blending:THREE.AdditiveBlending
      })
    );
    sunPath.rotation.x=-Math.PI/2;
    sunPath.position.set(0,0.055,-95);
    this.scene.add(sunPath);

    // Поперечные улицы
    const cTex=cobbleTex();
    cTex.anisotropy=this.maxAniso;
    cTex.repeat.set(16,1);
    const cMat=new THREE.MeshStandardMaterial({ map:cTex, roughness:0.7, metalness:0.15, color:0x463c32 });
    CROSS_Z.forEach(z=>{
      const r=new THREE.Mesh(new THREE.PlaneGeometry(300,10), cMat);
      r.rotation.x=-Math.PI/2;
      r.position.set(0,0.012,z);
      r.receiveShadow=true;
      this.scene.add(r);
    });

    // Боковые улицы
    const sTex=cobbleTex();
    sTex.anisotropy=this.maxAniso;
    sTex.repeat.set(1,38);
    const sMat=new THREE.MeshStandardMaterial({ map:sTex, roughness:0.72, metalness:0.15, color:0x463c32 });
    SIDE_X.forEach(x=>{
      const r=new THREE.Mesh(new THREE.PlaneGeometry(10,380), sMat);
      r.rotation.x=-Math.PI/2;
      r.position.set(x,0.014,-22);
      r.receiveShadow=true;
      this.scene.add(r);
    });

    // Тротуары
    const swT=cobbleTex();
    swT.anisotropy=this.maxAniso;
    swT.repeat.set(1,16);
    const swMat=new THREE.MeshStandardMaterial({ map:swT, roughness:0.88, color:0x9a8a72 });
    const segs=[[-182,-66],[-54,34],[46,128]];
    segs.forEach(([a,b])=>{
      const len=b-a, mid=(a+b)/2;
      [-10.2, 10.2].forEach(x=>{
        const s=new THREE.Mesh(new THREE.PlaneGeometry(4.2, len), swMat);
        s.rotation.x=-Math.PI/2;
        s.position.set(x,0.06,mid);
        s.receiveShadow=true;
        this.scene.add(s);

        const curb=new THREE.Mesh(
          new THREE.BoxGeometry(0.28,0.15,len),
          new THREE.MeshStandardMaterial({ color:0xb4a68e, roughness:0.8 })
        );
        curb.position.set(x + (x>0?-2.05:2.05), 0.075, mid);
        curb.castShadow=true; curb.receiveShadow=true;
        this.scene.add(curb);
      });
    });

    // Зебры
    CROSS_Z.forEach(z=>{
      [z-5.8, z+5.8].forEach(cz=>{
        for(let sx=-6.8; sx<=6.8; sx+=1.4){
          const st=new THREE.Mesh(
            new THREE.PlaneGeometry(0.72,3.2),
            new THREE.MeshBasicMaterial({ color:0xf2ead4, transparent:true, opacity:0.78 })
          );
          st.rotation.x=-Math.PI/2;
          st.position.set(sx,0.042,cz);
          this.scene.add(st);
        }
      });
    });

    // Трамвайные рельсы
    const railMat=new THREE.MeshStandardMaterial({ color:0xd8be84, metalness:0.94, roughness:0.18 });
    [-1.2, 1.2].forEach(x=>{
      const rail=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.045,370), railMat);
      rail.position.set(x,0.046,-22);
      this.scene.add(rail);
      const groove=new THREE.Mesh(
        new THREE.BoxGeometry(0.26,0.02,370),
        new THREE.MeshStandardMaterial({ color:0x1a1510 })
      );
      groove.position.set(x,0.032,-22);
      this.scene.add(groove);
    });

    // Шпалы
    const sleeperGeo=new THREE.BoxGeometry(3.4,0.025,0.28);
    const sleeperMat=new THREE.MeshStandardMaterial({ color:0x5a5048, roughness:0.95 });
    const sleepers=new THREE.InstancedMesh(sleeperGeo, sleeperMat, 88);
    const dm=new THREE.Object3D();
    for(let i=0;i<88;i++){
      dm.position.set(0,0.028,-178+i*4.1);
      dm.updateMatrix();
      sleepers.setMatrixAt(i,dm.matrix);
    }
    sleepers.instanceMatrix.needsUpdate=true;
    sleepers.receiveShadow=true;
    this.scene.add(sleepers);

    // Опоры и провода
    const poleMat=new THREE.MeshStandardMaterial({ color:0x2c2620, metalness:0.5, roughness:0.6 });
    const wireMat=new THREE.MeshStandardMaterial({ color:0x1a1612, roughness:0.7 });
    for(let z=-165; z<=125; z+=35){
      [-5.6, 5.6].forEach(x=>{
        const p=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.12,6.5,6), poleMat);
        p.position.set(x,3.25,z);
        p.castShadow=true;
        this.scene.add(p);
      });
      const beam=new THREE.Mesh(new THREE.BoxGeometry(11.2,0.08,0.08), poleMat);
      beam.position.set(0,6.3,z);
      this.scene.add(beam);
    }
    [-0.75, 0.75].forEach(x=>{
      const wire=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.03,370), wireMat);
      wire.position.set(x,6.02,-22);
      this.scene.add(wire);
    });

    // Деревья, фонари, лавки, столбики
    const specialZ=[-35,15,58,-85];
    const treePos=[];
    for(let z=-168; z<=118; z+=12.5){
      if(CROSS_Z.some(cz=>Math.abs(z-cz)<7.5)) continue;
      if(specialZ.some(sz=>Math.abs(z-sz)<5)) continue;
      treePos.push({ x:-9.8, z });
      treePos.push({ x:9.8, z });
    }

    const trunkI=new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16,0.22,2.9,7),
      new THREE.MeshStandardMaterial({ color:0x4a3422, roughness:0.95 }),
      treePos.length
    );
    const leafGeo=new THREE.IcosahedronGeometry(1.6,1);
    const leafMat=new THREE.MeshStandardMaterial({ color:0x587c34, roughness:0.9 });
    const leafI=new THREE.InstancedMesh(leafGeo, leafMat, treePos.length*3);
    let li=0;
    treePos.forEach((p,i)=>{
      dm.position.set(p.x,1.45,p.z); dm.scale.set(1,1,1); dm.rotation.set(0,0,0); dm.updateMatrix();
      trunkI.setMatrixAt(i,dm.matrix);
      dm.position.set(p.x,3.65,p.z); dm.scale.set(1.35,1.15,1.35); dm.rotation.set(0.3,i,0.2); dm.updateMatrix();
      leafI.setMatrixAt(li++,dm.matrix);
      dm.position.set(p.x+0.85,3.15,p.z-0.55); dm.scale.set(0.95,0.9,0.95); dm.rotation.set(0.5,i+2,0.4); dm.updateMatrix();
      leafI.setMatrixAt(li++,dm.matrix);
      dm.position.set(p.x-0.75,3.25,p.z+0.6); dm.scale.set(0.9,0.85,0.9); dm.rotation.set(-0.4,i+1,0.3); dm.updateMatrix();
      leafI.setMatrixAt(li++,dm.matrix);
      this.blocks.push({ x:p.x, z:p.z, w:0.6, d:0.6 });
    });
    trunkI.instanceMatrix.needsUpdate=true; leafI.instanceMatrix.needsUpdate=true;
    trunkI.castShadow=true; leafI.castShadow=true; leafI.receiveShadow=true;
    this.scene.add(trunkI, leafI);

    // Фонари
    const lampPos=[];
    for(let z=-162; z<=116; z+=24){
      if(CROSS_Z.some(cz=>Math.abs(z-cz)<7)) continue;
      lampPos.push({ x:-8.9, z });
      lampPos.push({ x:8.9, z });
    }
    const lampPoleI=new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08,0.11,5.6,6),
      new THREE.MeshStandardMaterial({ color:0x221e1a, metalness:0.4, roughness:0.6 }),
      lampPos.length
    );
    const lampHeadI=new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.27,8,8),
      new THREE.MeshBasicMaterial({ color:0xffe4ae, toneMapped:false }),
      lampPos.length
    );
    const poolMat=new THREE.MeshBasicMaterial({
      map:glowTex(), transparent:true, opacity:0.55, depthWrite:false, blending:THREE.AdditiveBlending
    });
    const poolI=new THREE.InstancedMesh(new THREE.PlaneGeometry(9.5,9.5), poolMat, lampPos.length);
    lampPos.forEach((p,i)=>{
      dm.rotation.set(0,0,0); dm.scale.set(1,1,1);
      dm.position.set(p.x,2.8,p.z); dm.updateMatrix(); lampPoleI.setMatrixAt(i,dm.matrix);
      dm.position.set(p.x,5.55,p.z); dm.updateMatrix(); lampHeadI.setMatrixAt(i,dm.matrix);
      dm.position.set(p.x,0.095,p.z); dm.rotation.set(-Math.PI/2,0,0); dm.updateMatrix(); poolI.setMatrixAt(i,dm.matrix);
    });
    lampPoleI.instanceMatrix.needsUpdate=true; lampHeadI.instanceMatrix.needsUpdate=true; poolI.instanceMatrix.needsUpdate=true;
    this.scene.add(lampPoleI, lampHeadI, poolI);

    // Лавки
    const benchWood=new THREE.MeshStandardMaterial({ color:0x7a5632, roughness:0.8 });
    const benchIron=new THREE.MeshStandardMaterial({ color:0x24201c, metalness:0.5, roughness:0.5 });
    for(let z=-140; z<=100; z+=31){
      if(CROSS_Z.some(cz=>Math.abs(z-cz)<8)) continue;
      [-9.1, 9.1].forEach(x=>{
        const g=new THREE.Group();
        this.addBox(g,1.8,0.09,0.48,benchWood,0,0.46,0);
        this.addBox(g,1.8,0.45,0.08,benchWood,0,0.72,-0.22);
        this.addBox(g,0.08,0.46,0.44,benchIron,-0.8,0.23,0);
        this.addBox(g,0.08,0.46,0.44,benchIron,0.8,0.23,0);
        g.position.set(x,0.06,z);
        g.rotation.y=x>0?Math.PI/2:-Math.PI/2;
        this.scene.add(g);
      });
    }

    // Столбики безопасности вдоль тротуара
    const bollardGeo=new THREE.CylinderGeometry(0.09,0.11,0.85,8);
    const bollardMat=new THREE.MeshStandardMaterial({ color:0x1e1a16, metalness:0.5, roughness:0.5 });
    const bollardPos=[];
    for(let z=-170; z<=120; z+=4.5){
      if(CROSS_Z.some(cz=>Math.abs(z-cz)<6)) continue;
      if(specialZ.some(sz=>Math.abs(z-sz)<3)) continue;
      bollardPos.push({ x:-8.1, z });
      bollardPos.push({ x:8.1, z });
    }
    const bollardI=new THREE.InstancedMesh(bollardGeo, bollardMat, bollardPos.length);
    bollardPos.forEach((p,i)=>{
      dm.rotation.set(0,0,0); dm.scale.set(1,1,1);
      dm.position.set(p.x,0.46,p.z); dm.updateMatrix(); bollardI.setMatrixAt(i,dm.matrix);
    });
    bollardI.instanceMatrix.needsUpdate=true;
    bollardI.castShadow=true;
    this.scene.add(bollardI);

    // Европейские дома вдоль бульвара
    const defs=[
      { base:'#b88a5a', trim:'#e8d8b8', win:'#ffd27a', sign:'CAFE' },
      { base:'#a86a4a', trim:'#e2c8a0', win:'#ffc86a', sign:'BAKERY' },
      { base:'#8a7a6a', trim:'#d8ccb4', win:'#ffe098', sign:'MARKET' },
      { base:'#c9b08a', trim:'#f4e8cc', win:'#ffd280', sign:'BOOKS' }
    ];
    const fMats=defs.map(d=>{
      const t=facadeTex(d.base,d.trim,d.win,d.sign);
      t.anisotropy=this.maxAniso;
      return new THREE.MeshStandardMaterial({ map:t, roughness:0.8, metalness:0.05 });
    });
    const roofMat=new THREE.MeshStandardMaterial({ color:0x3a2c22, roughness:0.9 });
    const trimMat=new THREE.MeshStandardMaterial({ color:0xd8c8a8, roughness:0.75 });
    const railMat2=new THREE.MeshStandardMaterial({ color:0x1a1612, metalness:0.5, roughness:0.5 });

    const rows=[];
    for(let z=-160; z<=118; z+=21){
      if(CROSS_Z.some(cz=>Math.abs(z-cz)<13)) continue;
      rows.push(z);
    }
    const regData=[];
    rows.forEach(z=>{
      [-38, 38].forEach(x=>{
        const h=16+Math.random()*16, lenZ=17, depX=19;
        regData.push({ x, z, w:depX, d:lenZ, h, tex:Math.floor(Math.random()*4), nx:x>0?-1:1 });
      });
    });

    const boxG=new THREE.BoxGeometry(1,1,1);
    const byTex=defs.map(()=>[]);
    regData.forEach(b=>byTex[b.tex].push(b));
    byTex.forEach((arr, idx)=>{
      if(!arr.length) return;
      const im=new THREE.InstancedMesh(boxG, fMats[idx], arr.length);
      arr.forEach((b,i)=>{
        dm.rotation.set(0,0,0);
        dm.position.set(b.x, b.h/2, b.z);
        dm.scale.set(b.w, b.h, b.d);
        dm.updateMatrix();
        im.setMatrixAt(i, dm.matrix);
        this.blocks.push({ x:b.x, z:b.z, w:b.w, d:b.d });
        this.mapBuildings.push({ x:b.x, z:b.z, w:b.w, d:b.d, type:'reg' });
      });
      im.instanceMatrix.needsUpdate=true;
      im.castShadow=true; im.receiveShadow=true;
      this.scene.add(im);
    });

    // Крыши
    const roofI=new THREE.InstancedMesh(boxG, roofMat, regData.length);
    regData.forEach((b,i)=>{
      dm.position.set(b.x, b.h+0.25, b.z);
      dm.scale.set(b.w+0.7, 0.5, b.d+0.7);
      dm.updateMatrix();
      roofI.setMatrixAt(i, dm.matrix);
    });
    roofI.instanceMatrix.needsUpdate=true;
    roofI.castShadow=true;
    this.scene.add(roofI);

    // 3D-балконы на домах, смотрящих на бульвар
    const balconyData=[];
    regData.forEach(b=>{
      const fw=b.x + b.nx*(b.w/2);
      const fls=Math.floor(b.h/FH)-1;
      for(let f=1; f<=fls; f++){
        [-0.3, 0, 0.3].forEach(k=>{
          if(Math.random()>0.72) balconyData.push({ x:fw + b.nx*0.55, y:f*FH+0.55, z:b.z + k*b.d, nx:b.nx });
        });
      }
    });
    const slabI=new THREE.InstancedMesh(boxG, trimMat, balconyData.length);
    const railI=new THREE.InstancedMesh(boxG, railMat2, balconyData.length*3);
    let rIdx=0;
    balconyData.forEach((b,i)=>{
      dm.rotation.set(0,0,0);
      dm.position.set(b.x, b.y, b.z);
      dm.scale.set(1.15, 0.14, 2.3);
      dm.updateMatrix();
      slabI.setMatrixAt(i, dm.matrix);

      // передние перила
      dm.position.set(b.x + b.nx*0.52, b.y+0.45, b.z);
      dm.scale.set(0.06, 0.78, 2.3);
      dm.updateMatrix();
      railI.setMatrixAt(rIdx++, dm.matrix);
      // боковые перила
      [-1.12, 1.12].forEach(dz=>{
        dm.position.set(b.x, b.y+0.45, b.z+dz);
        dm.scale.set(1.1, 0.78, 0.06);
        dm.updateMatrix();
        railI.setMatrixAt(rIdx++, dm.matrix);
      });
    });
    slabI.instanceMatrix.needsUpdate=true; railI.instanceMatrix.needsUpdate=true;
    slabI.castShadow=true; railI.castShadow=true;
    this.scene.add(slabI, railI);

    // Башня с часами в конце бульвара
    const tower=new THREE.Group();
    const tMat=new THREE.MeshStandardMaterial({ color:0xc89c64, roughness:0.82 });
    const tTrim=new THREE.MeshStandardMaterial({ color:0xead6aa, roughness:0.72 });
    this.addBox(tower, 11, 34, 11, tMat, 0, 17, 0);
    this.addBox(tower, 12.5, 1, 12.5, tTrim, 0, 34.5, 0);
    this.addBox(tower, 8, 6, 8, tMat, 0, 38, 0);
    const spire=new THREE.Mesh(
      new THREE.ConeGeometry(6.4, 7.5, 4),
      new THREE.MeshStandardMaterial({ color:0x5a3a24, roughness:0.8 })
    );
    spire.rotation.y=Math.PI/4; spire.position.y=44.8; spire.castShadow=true;
    tower.add(spire);

    const cMat=new THREE.MeshBasicMaterial({ map:clockTex(), toneMapped:false });
    const c1=new THREE.Mesh(new THREE.CircleGeometry(3.1,24), cMat); c1.position.set(0,38,4.08); tower.add(c1);
    const c2=new THREE.Mesh(new THREE.CircleGeometry(3.1,24), cMat); c2.position.set(-4.08,38,0); c2.rotation.y=-Math.PI/2; tower.add(c2);

    for(let i=0;i<4;i++){
      const win=new THREE.Mesh(
        new THREE.BoxGeometry(1.3,2.4,0.15),
        new THREE.MeshStandardMaterial({ color:0xffd88a, emissive:0xffb050, emissiveIntensity:1.8 })
      );
      win.position.set(i%2?1.8:-1.8, 24+i*3, 5.52);
      tower.add(win);
    }
    tower.position.set(0,0,-185);
    this.scene.add(tower);

    // Трамвай
    const tr=tramMesh();
    tr.position.set(0,0,this.tram.z);
    this.scene.add(tr);
    this.tram.mesh=tr;
  }

  buildSpecials(){
    const defs=[
      { type:'cafe', name:'КАВА', sub:'COFFEE', x:19, z:-35, depX:14, lenZ:16, floors:1, floorH:4.4, accent:0xff5aa8, wall:0xd9bfa0, signCol:'#ff6ab0' },
      { type:'gun',  name:'ОРУЖИЕ', sub:'GUN SHOP', x:-19, z:-35, depX:14, lenZ:15, floors:1, floorH:4.4, accent:0xffaa22, wall:0xc8b49a, signCol:'#ffbb33' },
      { type:'gun',  name:'ОРУЖИЕ', sub:'GUN SHOP', x:19, z:15, depX:14, lenZ:14, floors:1, floorH:4.4, accent:0xffaa22, wall:0xbfa88e, signCol:'#ffbb33' },
      { type:'apartment', name:'ПОДЪЕЗД', sub:'№ 12', x:-19, z:15, depX:14, lenZ:15, floors:3, floorH:FH, accent:0x6ab8ff, wall:0xc2b092, signCol:'#77ccff' },
      { type:'apartment', name:'ПОДЪЕЗД', sub:'№ 24', x:19, z:58, depX:14, lenZ:15, floors:3, floorH:FH, accent:0x6ab8ff, wall:0xd0bc9c, signCol:'#77ccff' },
      { type:'gun',  name:'ОРУЖИЕ', sub:'GUN SHOP', x:-19, z:58, depX:14, lenZ:14, floors:1, floorH:4.4, accent:0xffaa22, wall:0xc4ad90, signCol:'#ffbb33' }
    ];
    defs.forEach(d=>this.buildSpecial(d));
  }

  buildSpecial(def){
    const b={ ...def };
    b.nx=b.x>0?-1:1;
    b.totalH=b.floors*b.floorH+0.9;
    b.gapW=2.6; b.gapH=2.75; b.blocks=[]; b.floorGroups=[]; b.doorOpen=0;

    const frontX=b.nx*b.depX/2;
    const backX=-b.nx*b.depX/2;
    const t=0.35;
    const g=new THREE.Group();
    g.position.set(b.x,0,b.z);
    this.scene.add(g);
    b.group=g;

    const wallMat=new THREE.MeshStandardMaterial({ color:b.wall, roughness:0.86 });
    const trimMat=new THREE.MeshStandardMaterial({ color:0xe6d6b8, roughness:0.75 });
    const darkMat=new THREE.MeshStandardMaterial({ color:0x241c14, roughness:0.7 });
    const roofMat=new THREE.MeshStandardMaterial({ color:0x3a2c22, roughness:0.9 });

    // Внешние/внутренние стены
    this.addBox(g, t, b.totalH, b.lenZ, wallMat, backX, b.totalH/2, 0);
    this.addBox(g, b.depX, b.totalH, t, wallMat, 0, b.totalH/2, -b.lenZ/2);
    this.addBox(g, b.depX, b.totalH, t, wallMat, 0, b.totalH/2, b.lenZ/2);

    const segLen=b.lenZ/2 - b.gapW/2;
    const segMid=(b.lenZ/2 + b.gapW/2)/2;
    this.addBox(g, t, b.totalH, segLen, wallMat, frontX, b.totalH/2, -segMid);
    this.addBox(g, t, b.totalH, segLen, wallMat, frontX, b.totalH/2, segMid);
    this.addBox(g, t, b.totalH-b.gapH, b.gapW, wallMat, frontX, b.gapH+(b.totalH-b.gapH)/2, 0);

    this.addBox(g, b.depX+0.7, 0.4, b.lenZ+0.7, roofMat, 0, b.totalH+0.2, 0);
    this.addBox(g, b.depX+0.25, 0.2, b.lenZ+0.25, trimMat, 0, b.totalH-0.02, 0);

    const fOut=b.nx>0?1:-1;

    // Окна верхних этажей
    for(let f=1; f<b.floors; f++){
      [-0.3, 0, 0.3].forEach(k=>{
        const wz=k*b.lenZ;
        const wy=f*b.floorH + b.floorH*0.55;
        this.addBox(g, 0.12, 1.5, 1.15, trimMat, frontX+fOut*0.08, wy, wz);
        const lit=Math.random()>0.35;
        const wm=new THREE.MeshStandardMaterial({
          color:lit?0xffd88a:0x1e2a38,
          emissive:lit?0xffb050:0x000000,
          emissiveIntensity:lit?1.4:0,
          roughness:0.3
        });
        const wg=new THREE.Mesh(new THREE.BoxGeometry(0.05,1.15,0.85), wm);
        wg.position.set(frontX+fOut*0.16, wy, wz);
        g.add(wg);
      });
    }

    // Витрины 1-го этажа
    if(b.type!=='apartment'){
      [-0.31, 0.31].forEach(k=>{
        const wz=k*b.lenZ;
        const wy=b.floorH*0.52;
        this.addBox(g, 0.1, 1.9, b.lenZ*0.28, darkMat, frontX+fOut*0.06, wy, wz);
        const gm=new THREE.MeshStandardMaterial({
          color:0xffd488, emissive:0xffb450, emissiveIntensity:1.6, roughness:0.2
        });
        const gl=new THREE.Mesh(new THREE.BoxGeometry(0.05,1.62,b.lenZ*0.25), gm);
        gl.position.set(frontX+fOut*0.13, wy, wz);
        g.add(gl);
      });
    }

    // Дверная рама
    this.addBox(g, 0.22, b.gapH+0.2, 0.22, darkMat, frontX+fOut*0.12, (b.gapH+0.2)/2, -b.gapW/2-0.06);
    this.addBox(g, 0.22, b.gapH+0.2, 0.22, darkMat, frontX+fOut*0.12, (b.gapH+0.2)/2, b.gapW/2+0.06);
    this.addBox(g, 0.24, 0.24, b.gapW+0.5, darkMat, frontX+fOut*0.12, b.gapH+0.12, 0);

    // Вывеска
    const sTex=signTex(b.name, b.signCol, b.sub);
    const sMat=new THREE.MeshBasicMaterial({ map:sTex, transparent:true, toneMapped:false, side:THREE.DoubleSide });
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.6,1.15), sMat);
    sign.position.set(frontX+fOut*0.34, b.gapH+0.95, 0);
    sign.rotation.y=b.nx>0?Math.PI/2:-Math.PI/2;
    g.add(sign);

    // Козырёк
    if(b.type==='cafe' || b.type==='gun'){
      const awMat=new THREE.MeshStandardMaterial({ color:b.type==='cafe'?0x9a2e4a:0x8a5a1a, roughness:0.7 });
      const aw=this.addBox(g, 1.1, 0.12, b.gapW+1.2, awMat, frontX+fOut*0.62, b.gapH+0.42, 0);
      aw.rotation.z=b.nx>0?-0.2:0.2;
    }

    // Ореол у входа
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({
      map:glowTex(), color:b.accent, transparent:true, opacity:0.65,
      depthWrite:false, blending:THREE.AdditiveBlending
    }));
    glow.scale.set(4.8,4.8,1);
    glow.position.set(frontX+fOut*1.15, 1.55, 0);
    g.add(glow);

    // Открывающаяся дверь
    const hinge=new THREE.Group();
    hinge.position.set(frontX, b.gapH/2+0.05, b.gapW/2-0.12);
    g.add(hinge);

    const doorMat=new THREE.MeshStandardMaterial({
      color:b.type==='apartment'?0x4a3422:0x2a2622, roughness:0.55, metalness:0.2
    });
    this.addBox(hinge, 0.08, b.gapH-0.15, b.gapW-0.22, doorMat, 0, 0, -(b.gapW-0.22)/2);

    if(b.type!=='apartment'){
      const dg=new THREE.Mesh(
        new THREE.BoxGeometry(0.09,1.5,0.7),
        new THREE.MeshStandardMaterial({ color:0xffd890, emissive:0xffb450, emissiveIntensity:1.15 })
      );
      dg.position.set(0, 0.15, -(b.gapW-0.22)/2);
      hinge.add(dg);
    }

    const handle=new THREE.Mesh(
      new THREE.SphereGeometry(0.06,8,8),
      new THREE.MeshStandardMaterial({ color:0xd8b060, metalness:0.9, roughness:0.25 })
    );
    handle.position.set(fOut*0.08, -0.05, -(b.gapW-0.22)+0.25);
    hinge.add(handle);
    b.door=hinge;

    // Коллизии стен снаружи
    const wx=b.x, wz=b.z;
    this.blocks.push({ x:wx+b.nx*(b.depX/2), z:wz-segMid, w:t+0.2, d:segLen });
    this.blocks.push({ x:wx+b.nx*(b.depX/2), z:wz+segMid, w:t+0.2, d:segLen });
    this.blocks.push({ x:wx-b.nx*(b.depX/2), z:wz, w:t+0.2, d:b.lenZ });
    this.blocks.push({ x:wx, z:wz-b.lenZ/2, w:b.depX, d:t+0.2 });
    this.blocks.push({ x:wx, z:wz+b.lenZ/2, w:b.depX, d:t+0.2 });
    for(let f=1; f<b.floors; f++){
      this.blocks.push({ x:wx+b.nx*(b.depX/2), z:wz, w:t+0.2, d:b.gapW, floor:f });
    }

    b.frontWX=b.x+b.nx*b.depX/2;
    b.backWX=b.x-b.nx*b.depX/2;
    b.doorW={ x:b.frontWX, z:b.z };

    // Интерьеры
    const floorWood=new THREE.MeshStandardMaterial({ map:woodTex(), roughness:0.75 });
    const floorTile=new THREE.MeshStandardMaterial({ map:tileTex(), roughness:0.65 });
    const ceilMat=new THREE.MeshStandardMaterial({ color:0x2e241a, roughness:0.9 });
    const woodMat=new THREE.MeshStandardMaterial({ color:0x6a4628, roughness:0.7 });
    const counterMat=new THREE.MeshStandardMaterial({ color:0x3a2a1c, roughness:0.55, metalness:0.15 });
    const metalMat=new THREE.MeshStandardMaterial({ color:0x9a9488, metalness:0.85, roughness:0.3 });

    for(let f=0; f<b.floors; f++){
      const fg=new THREE.Group();
      fg.position.y=f*b.floorH;
      fg.visible=(f===0);
      g.add(fg);
      b.floorGroups.push(fg);

      const fMat=b.type==='apartment' && f===0 ? floorTile : (b.type==='gun'?floorTile:floorWood);
      this.addBox(fg, b.depX-0.7, 0.12, b.lenZ-0.7, fMat, 0, -0.06, 0, false, true);
      this.addBox(fg, b.depX-0.5, 0.1, b.lenZ-0.5, ceilMat, 0, b.floorH-0.05, 0, false, false);

      const pl=new THREE.PointLight(
        b.type==='cafe'?0xffc880:(b.type==='gun'?0xffd9a0:0xffe0b0), 18, 15, 2
      );
      pl.position.set(0, b.floorH-0.5, 0);
      fg.add(pl);

      [[-2,-2],[2,2],[-2,2],[2,-2]].forEach(([lx,lz])=>{
        const bulb=new THREE.Mesh(
          new THREE.SphereGeometry(0.13,8,8),
          new THREE.MeshBasicMaterial({ color:0xffe6b8, toneMapped:false })
        );
        bulb.position.set(lx, b.floorH-0.28, lz);
        fg.add(bulb);
        const cord=new THREE.Mesh(
          new THREE.CylinderGeometry(0.015,0.015,0.3,5),
          new THREE.MeshStandardMaterial({ color:0x1a1612 })
        );
        cord.position.set(lx, b.floorH-0.12, lz);
        fg.add(cord);
      });

      const addBlk=(lx,lz,w,d)=>b.blocks.push({ x:b.x+lx, z:b.z+lz, w, d, floor:f });

      if(b.type==='cafe'){
        const cx=-b.nx*4.0;
        this.addBox(fg, 1.1, 1.05, 6.2, counterMat, cx, 0.525, 0);
        this.addBox(fg, 1.3, 0.1, 6.5, new THREE.MeshStandardMaterial({ color:0xe8d8b8, roughness:0.4 }), cx, 1.07, 0);
        addBlk(cx, 0, 1.3, 6.5);

        this.addBox(fg, 0.7, 0.65, 1.1, metalMat, cx, 1.02, -2.0);
        this.addBox(fg, 0.8, 0.5, 1.4, new THREE.MeshStandardMaterial({ color:0xffe4b0, emissive:0xffb050, emissiveIntensity:0.95, transparent:true, opacity:0.82 }), cx, 1.02, 1.6);

        const barista=makeHuman({ shirt:0x6a2a2a, pants:0x1e1e24, jacket:false });
        const bx=-b.nx*5.2, bz=-0.4;
        barista.position.set(bx, 0, bz);
        barista.rotation.y=b.nx>0?Math.PI/2:-Math.PI/2;
        fg.add(barista);
        animateHuman(barista, 0.2, 0.08, false, false);
        b.specialPoint=new THREE.Vector3(b.x+bx, b.z+bz);

        [[-b.nx*1.8,-3.6],[-b.nx*1.8,3.6],[-b.nx*-0.4,-3.4],[-b.nx*-0.4,3.4]].forEach(([tx,tz])=>{
          const top=new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.55,0.06,14), woodMat);
          top.position.set(tx, 0.76, tz); top.castShadow=true; fg.add(top);
          const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.1,0.74,8), metalMat);
          leg.position.set(tx, 0.38, tz); fg.add(leg);
          [[0,0.78],[0.78,0],[0,-0.78],[-0.78,0]].forEach(([ox,oz])=>{
            const ch=new THREE.Group();
            const seat=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.06,0.4), woodMat); seat.position.y=0.45; ch.add(seat);
            const bk=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.45,0.06), woodMat); bk.position.set(0,0.68,-0.18); ch.add(bk);
            const cl=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,0.45,6), metalMat); cl.position.y=0.22; ch.add(cl);
            ch.position.set(tx+ox, 0, tz+oz);
            ch.lookAt(tx, 0, tz);
            fg.add(ch);
          });
          addBlk(tx, tz, 1.1, 1.1);
        });

        const ns=new THREE.Mesh(
          new THREE.PlaneGeometry(3.2,1.2),
          new THREE.MeshBasicMaterial({ map:signTex('КАВА','#ff7ab8','FRESH COFFEE'), transparent:true, toneMapped:false })
        );
        ns.position.set(-b.nx*(b.depX/2-0.25), 2.5, 0);
        ns.rotation.y=b.nx>0?-Math.PI/2:Math.PI/2;
        fg.add(ns);
      }

      if(b.type==='gun'){
        const cx=-b.nx*3.8;
        this.addBox(fg, 1.0, 1.0, 6.0, counterMat, cx, 0.5, 0);
        const glassTop=new THREE.Mesh(
          new THREE.BoxGeometry(1.05,0.06,6.0),
          new THREE.MeshStandardMaterial({ color:0xbfe8ff, transparent:true, opacity:0.45, roughness:0.1, metalness:0.3 })
        );
        glassTop.position.set(cx, 1.03, 0);
        fg.add(glassTop);
        addBlk(cx, 0, 1.2, 6.2);

        for(let i=-2;i<=2;i++){
          const gun=new THREE.Mesh(
            new THREE.BoxGeometry(0.14,0.12,0.7),
            new THREE.MeshStandardMaterial({ color:0x2a2c32, metalness:0.9, roughness:0.25 })
          );
          gun.position.set(cx, 0.86, i*1.05);
          gun.rotation.y=Math.PI/2;
          fg.add(gun);
        }

        const seller=makeHuman({ shirt:0x3a3a40, pants:0x1a1c22, jacket:true });
        const sx=-b.nx*5.0, sz=-1.0;
        seller.position.set(sx, 0, sz);
        seller.rotation.y=b.nx>0?Math.PI/2:-Math.PI/2;
        fg.add(seller);
        animateHuman(seller, 0.3, 0.06, false, false);
        b.specialPoint=new THREE.Vector3(b.x+sx, b.z+sz);

        const rw=new THREE.Mesh(
          new THREE.BoxGeometry(0.16,2.4,7.2),
          new THREE.MeshStandardMaterial({ color:0x1a1612, roughness:0.6 })
        );
        rw.position.set(-b.nx*(b.depX/2-0.5), 1.9, 0);
        fg.add(rw);

        for(let r=0;r<2;r++) for(let i=-3;i<=3;i++){
          const g2=new THREE.Mesh(
            new THREE.BoxGeometry(0.1,0.16,0.9),
            new THREE.MeshStandardMaterial({ color:r?0x8a8478:0x2a2c32, metalness:0.9, roughness:0.25 })
          );
          g2.position.set(-b.nx*(b.depX/2-0.68), 2.35-r*0.85, i*1.0);
          g2.rotation.y=Math.PI/2;
          fg.add(g2);
        }

        const ns=new THREE.Mesh(
          new THREE.PlaneGeometry(3.6,1.1),
          new THREE.MeshBasicMaterial({ map:signTex('GUNS','#ffbb33','AMMO • ARMS'), transparent:true, toneMapped:false })
        );
        ns.position.set(-b.nx*(b.depX/2-0.3), 3.15, 0);
        ns.rotation.y=b.nx>0?-Math.PI/2:Math.PI/2;
        fg.add(ns);

        [[-b.nx*1.6,-4.2],[-b.nx*1.6,4.2]].forEach(([bx,bz])=>{
          this.addBox(fg, 0.9, 0.7, 0.9, new THREE.MeshStandardMaterial({ color:0x5a4a2a, roughness:0.85 }), bx, 0.35, bz);
          addBlk(bx, bz, 1.0, 1.0);
        });

        const target=new THREE.Mesh(
          new THREE.CircleGeometry(0.6,18),
          new THREE.MeshBasicMaterial({ map:cvTex(128,128,(x,s)=>{
            x.fillStyle='#f0e8d8'; x.fillRect(0,0,s,s);
            [50,34,18].forEach((r,i)=>{ x.fillStyle=i%2?'#f0e8d8':'#c8281a'; x.beginPath(); x.arc(64,64,r,0,Math.PI*2); x.fill(); });
          }) })
        );
        target.position.set(b.nx*(b.depX/2-0.3), 1.8, 0);
        target.rotation.y=b.nx>0?-Math.PI/2:Math.PI/2;
        fg.add(target);
      }

      if(b.type==='apartment'){
        const ex=-b.nx*(b.depX/2-0.22);
        this.addBox(fg, 0.16, 2.35, 1.7, new THREE.MeshStandardMaterial({ color:0x5a5650, metalness:0.7, roughness:0.35 }), ex, 1.2, 0);
        this.addBox(fg, 0.08, 2.1, 1.3, new THREE.MeshStandardMaterial({ color:0x8a8a8a, metalness:0.85, roughness:0.25 }), ex+b.nx*0.1, 1.15, 0);
        const btn=new THREE.Mesh(new THREE.SphereGeometry(0.06,8,8), new THREE.MeshBasicMaterial({ color:0xffaa33, toneMapped:false }));
        btn.position.set(ex+b.nx*0.18, 1.2, 1.05);
        fg.add(btn);
        b.elevatorPoint=new THREE.Vector3(b.x+(-b.nx*(b.depX/2-1.5)), 0, b.z);

        if(f===0){
          for(let i=0;i<3;i++) for(let r=0;r<2;r++){
            this.addBox(
              fg, 0.08, 0.3, 0.55,
              new THREE.MeshStandardMaterial({ color:0x6a665e, metalness:0.6, roughness:0.4 }),
              b.nx*2.2, 1.25+r*0.36, -b.lenZ/2+0.45+i*0.62
            );
          }
          const rug=new THREE.Mesh(
            new THREE.PlaneGeometry(2.4,3.6),
            new THREE.MeshStandardMaterial({ color:0x7a2a2a, roughness:0.9 })
          );
          rug.rotation.x=-Math.PI/2; rug.position.set(0,0.015,0); fg.add(rug);

          for(let i=0;i<6;i++){
            this.addBox(
              fg, 1.6, 0.16, 0.34,
              new THREE.MeshStandardMaterial({ color:0x8a8478, roughness:0.8 }),
              b.nx*3.6, 0.16+i*0.28, b.lenZ/2-1.2-i*0.36
            );
          }

          [[b.nx*1.0,-b.lenZ/2+1.2],[b.nx*1.0,b.lenZ/2-1.2]].forEach(([px,pz])=>{
            const pot=new THREE.Mesh(
              new THREE.CylinderGeometry(0.22,0.17,0.4,8),
              new THREE.MeshStandardMaterial({ color:0x8a4a2a, roughness:0.8 })
            );
            pot.position.set(px,0.2,pz); fg.add(pot);
            const pl=new THREE.Mesh(
              new THREE.IcosahedronGeometry(0.42,1),
              new THREE.MeshStandardMaterial({ color:0x4a7a32, roughness:0.85 })
            );
            pl.position.set(px,0.85,pz); fg.add(pl);
          });
        } else {
          [-4.4, 4.4].forEach(dz=>{
            this.addBox(
              fg, 0.14, 2.15, 1.1,
              new THREE.MeshStandardMaterial({ color:0x5a3a22, roughness:0.6 }),
              ex+b.nx*0.04, 1.08, dz
            );
            const num=new THREE.Mesh(
              new THREE.PlaneGeometry(0.5,0.24),
              new THREE.MeshBasicMaterial({ map:plateTex(String(f*10+Math.round(dz)+30)) })
            );
            num.position.set(ex+b.nx*0.13, 1.75, dz);
            num.rotation.y=b.nx>0?Math.PI/2:-Math.PI/2;
            fg.add(num);
          });
          this.addBox(fg, 2.6, 0.08, 0.5, woodMat, b.nx*3.2, 0.45, -b.lenZ/2+1.4);
          addBlk(b.nx*3.2, -b.lenZ/2+1.4, 2.7, 0.6);

          [-3,3].forEach(lz=>{
            const br=new THREE.Mesh(
              new THREE.SphereGeometry(0.11,8,8),
              new THREE.MeshBasicMaterial({ color:0xffd9a0, toneMapped:false })
            );
            br.position.set(b.nx*(b.depX/2-0.5), 2.3, lz);
            fg.add(br);
          });
        }
      }
    }

    this.specials.push(b);
    this.mapBuildings.push({ x:b.x, z:b.z, w:b.depX, d:b.lenZ, type:b.type });
  }

  buildPlayer(){
    const m=makeHuman({ shirt:0x334a66, pants:0x1b1e26, jacket:true });
    m.position.set(0,0,18);
    m.rotation.y=Math.PI;
    this.scene.add(m);
    this.player.mesh=m;
    this.player.angle=Math.PI;
    attachGun(m,'pistol');
  }

  buildTraffic(){
    const add=(axis,road,dir,pos,type)=>{
      const mesh=type==='police'?carMesh(0xffffff,'police'):
                 type==='taxi'?carMesh(0xe6b422,'taxi'):
                 type==='bike'?bikeMesh(rcol()):
                 type==='sport'?carMesh(rcol(),'sport'):carMesh(rcol(),'sedan');
      this.scene.add(mesh);
      const e={
        mesh, type, axis, road, dir, pos,
        speed:type==='bike'?13+Math.random()*6:type==='police'?11+Math.random()*4:type==='taxi'?8+Math.random()*4:7+Math.random()*6,
        state:'patrol', occupied:'npc', chasing:false, cop:null, copCD:0
      };
      this.traffic.push(e);
      this.applyT(e);
    };
    for(let i=0;i<10;i++) add('z',0,Math.random()<0.5?1:-1,(Math.random()-0.5)*280, i<2?'police':i<4?'taxi':i===4?'bike':'sedan');
    SIDE_X.forEach(x=>{
      for(let i=0;i<4;i++) add('z',x,Math.random()<0.5?1:-1,(Math.random()-0.5)*280, Math.random()<0.25?'bike':'sedan');
    });
    CROSS_Z.forEach(z=>{
      for(let i=0;i<4;i++) add('x',z,Math.random()<0.5?1:-1,(Math.random()-0.5)*220, i===0?'police':Math.random()<0.3?'bike':'sedan');
    });
  }

  applyT(t){
    if(t.axis==='z'){
      const x=t.road - t.dir*2.8;
      t.mesh.position.set(x,0,t.pos);
      t.mesh.rotation.y=t.dir>0?0:Math.PI;
    } else {
      const z=t.road + t.dir*2.4;
      t.mesh.position.set(t.pos,0,z);
      t.mesh.rotation.y=t.dir>0?Math.PI/2:-Math.PI/2;
    }
  }

  buildPeds(){
    const skins=[0xe2ac84,0xd09a70,0xf0c49e,0xb87c55];
    for(let i=0;i<26;i++){
      const z=-150+Math.random()*260;
      const x=(Math.random()<0.5?-1:1)*(8.8+Math.random()*2.4);
      const pm=makeHuman({ shirt:rcol(), pants:0x1e2030, skin:skins[i%4], isPed:true, jacket:Math.random()>0.5 });
      pm.position.set(x,0.06,z);
      const dir=Math.random()<0.5?0:Math.PI;
      pm.rotation.y=dir;
      this.scene.add(pm);
      this.peds.push({ mesh:pm, angle:dir, baseA:dir, speed:1.2+Math.random()*0.8, walk:Math.random()*6, fleeT:0 });
    }
  }

  buildPickups(){
    const pts=[[-9,5],[9,-20],[-9,-80],[9,70],[-9,30],[9,-110],[-4,-140],[4,95]];
    pts.forEach(([x,z])=>{
      const g=new THREE.Group();
      const box=new THREE.Mesh(
        new THREE.BoxGeometry(0.55,0.32,0.32),
        new THREE.MeshStandardMaterial({ color:0x2a8a4a, emissive:0x116633, emissiveIntensity:0.85, roughness:0.5 })
      );
      box.position.y=0.5;
      box.rotation.y=Math.random()*3;
      g.add(box);
      const gl=new THREE.Sprite(new THREE.SpriteMaterial({
        map:glowTex(), color:0x66ff88, transparent:true, opacity:0.65,
        depthWrite:false, blending:THREE.AdditiveBlending
      }));
      gl.scale.set(2.2,2.2,1); gl.position.y=0.55; g.add(gl);
      g.position.set(x,0.06,z);
      this.scene.add(g);
      this.pickups.push({ group:g, x, z, active:true, t:0 });
    });
  }

  bindUI(){
    const { mmW, fmO, fmC, shop } = this.ui;
    mmW?.addEventListener('click', e=>{ e.stopPropagation(); this.toggleMap(); });
    fmC?.addEventListener('click', e=>{ e.stopPropagation(); this.toggleMap(false); });
    shop?.querySelectorAll('button[data-b]').forEach(b=>{
      b.addEventListener('click', e=>{ e.stopPropagation(); this.buy(b.dataset.b); });
    });
    this.ui.touchControls.querySelectorAll('button[data-k]').forEach(b=>{
      const code=b.dataset.k;
      const down=e=>{
        e.preventDefault(); e.stopPropagation();
        if(code==='KeyE') this.interact();
        else if(code==='KeyF') this.photoOrShoot();
        else this.keys[code]=true;
        b.style.background='rgba(255,170,50,.9)'; b.style.color='#000';
      };
      const up=e=>{
        e.preventDefault(); e.stopPropagation();
        this.keys[code]=false;
        b.style.background=''; b.style.color='#fff';
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      b.addEventListener('contextmenu', e=>e.preventDefault());
    });
  }

  bindControls(){
    addEventListener('keydown', e=>{
      if(!this.started) return;
      if(e.code==='KeyE' && !this.keys.KeyE) this.interact();
      if(e.code==='KeyF' && !this.keys.KeyF) this.photoOrShoot();
      if(e.code==='KeyM' && !this.keys.KeyM) this.toggleMap();
      if(e.code==='KeyR' && !this.keys.KeyR) this.startReload();
      if(['1','2','3','4'].includes(e.key)){
        const mp={ '1':'pistol', '2':'smg', '3':'shotgun', '4':'rifle' };
        const k=mp[e.key];
        if(this.ws[k].mag>0 || this.ws[k].res>0){ this.wk=k; attachGun(this.player.mesh,k); }
      }
      this.keys[e.code]=true;
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e=>{ this.keys[e.code]=false; });

    const joy=this.ui.joy, knob=this.ui.joyKnob;
    const localPoint=e=>{
      const fl=document.body.classList.contains('fl');
      const w=fl?innerHeight:innerWidth, h=fl?innerWidth:innerHeight;
      const cx=innerWidth/2, cy=innerHeight/2;
      if(fl){
        return { x:cx+(e.clientY-cy), y:cy-(e.clientX-cx), w, h };
      }
      return { x:e.clientX, y:e.clientY, w, h };
    };

    addEventListener('pointerdown', e=>{
      if(!this.started || this.dead) return;
      if(e.target.closest?.('#mmW,#shop,#fmO,button')) return;
      const pt=localPoint(e);
      if(pt.x < pt.w*0.5){
        if(this.joy.id!==null) return;
        this.joy.id=e.pointerId;
        this.joy.active=true;
        this.joy.cx=pt.x; this.joy.cy=pt.y;
        joy.style.display='block';
        joy.style.left=(pt.x-44)+'px';
        joy.style.top=(pt.y-44)+'px';
        knob.style.left='25px'; knob.style.top='25px';
        this.joy.x=0; this.joy.y=0;
      } else {
        if(this.swipe.id!==null) return;
        this.swipe.id=e.pointerId;
        this.swipe.lx=e.clientX; this.swipe.ly=e.clientY;
      }
    });

    addEventListener('pointermove', e=>{
      if(!this.started || this.dead) return;
      if(e.pointerId===this.joy.id){
        const pt=localPoint(e);
        const dx=pt.x-this.joy.cx, dy=pt.y-this.joy.cy;
        const len=Math.hypot(dx,dy), max=36;
        const k=len>max ? max/len : 1;
        const kx=dx*k, ky=dy*k;
        knob.style.left=(25+kx)+'px';
        knob.style.top=(25+ky)+'px';
        this.joy.x=kx/max;
        this.joy.y=ky/max;
      } else if(e.pointerId===this.swipe.id){
        const fl=document.body.classList.contains('fl');
        const dx=e.clientX-this.swipe.lx, dy=e.clientY-this.swipe.ly;
        this.swipe.lx=e.clientX; this.swipe.ly=e.clientY;
        const ldx=fl?dy:dx, ldy=fl?-dx:dy;
        this.camYaw -= ldx*0.0055;
        this.camPitch = clamp(this.camPitch + ldy*0.004, 0.14, 0.92);
        this.lastSwipeT = performance.now()/1000;
      }
    });

    const end=e=>{
      if(e.pointerId===this.joy.id){
        this.joy.id=null; this.joy.active=false;
        this.joy.x=0; this.joy.y=0;
        joy.style.display='none';
      }
      if(e.pointerId===this.swipe.id) this.swipe.id=null;
    };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  toggleMap(f){
    const o=f!==undefined?f:!this.ui.fmO.classList.contains('open');
    this.ui.fmO.classList.toggle('open', o);
    if(o) this.drawFullMap();
  }

  toastMsg(txt){
    this.toast.txt=txt;
    this.toast.t=2.2;
  }

  buy(item){
    if(this.dead) return;
    const w=WEPS[item];
    if(w){
      if(this.money < w.price){ this.toastMsg('Недостаточно денег'); return; }
      this.money-=w.price;
      this.ws[item].mag=w.mag;
      this.ws[item].res=w.res;
      this.wk=item;
      attachGun(this.player.mesh, item);
      this.sfx.cash();
      this.toastMsg(`Куплено: ${w.n}`);
    } else if(item==='ammo'){
      if(this.money<80){ this.toastMsg('Недостаточно денег'); return; }
      this.money-=80;
      this.ws[this.wk].res += WEPS[this.wk].mag;
      this.sfx.cash();
      this.toastMsg('Патроны +');
    } else if(item==='armor'){
      if(this.money<250){ this.toastMsg('Недостаточно денег'); return; }
      this.money-=250;
      this.armor=100;
      this.sfx.cash();
      this.toastMsg('Броня 100%');
    }
  }

  startReload(){
    const ws=this.ws[this.wk], w=WEPS[this.wk];
    if(ws.mag<w.mag && ws.res>0 && this.reloadT<=0) this.reloadT=1.1;
  }

  shoot(){
    if(!this.started || this.dead || this.shootCD>0 || this.reloadT>0) return;
    if(this.player.insideB) return;
    const w=WEPS[this.wk], ws=this.ws[this.wk];
    if(ws.mag<=0){ if(ws.res>0) this.startReload(); return; }
    ws.mag--;
    this.shootCD=w.rate;
    this.player.aim=true;
    setTimeout(()=>{ this.player.aim=false; }, 220);

    const o=new THREE.Vector3();
    if(this.player.mode==='foot'){ o.copy(this.player.mesh.position); o.y+=1.35; }
    else if(this.player.veh){ o.copy(this.player.veh.mesh.position); o.y=1.15; }

    for(let i=0;i<w.pel;i++){
      const s=(Math.random()-0.5)*w.spread*2;
      const d=new THREE.Vector3(Math.sin(this.player.angle+s),0,Math.cos(this.player.angle+s));
      const m=new THREE.Mesh(
        new THREE.SphereGeometry(0.085,6,6),
        new THREE.MeshBasicMaterial({ color:0xffdd44, toneMapped:false })
      );
      m.position.copy(o);
      this.scene.add(m);
      this.bullets.push({ mesh:m, vel:d.multiplyScalar(75), life:1, dmg:w.dmg, fromPlayer:true });
    }
    this.sfx.shot(w.s);
    if(this.wanted<1) this.addWanted(1);
    if(ws.mag===0 && ws.res>0) this.startReload();

    for(const pd of this.peds){
      if(pd.mesh.position.distanceTo(this.player.mesh.position)<38){
        pd.fleeT=6;
        pd.angle=Math.atan2(
          pd.mesh.position.x-this.player.mesh.position.x,
          pd.mesh.position.z-this.player.mesh.position.z
        );
        pd.speed=4.2+Math.random()*1.2;
      }
    }
  }

  photoOrShoot(){
    if(!this.started || this.dead) return;
    const tramPos=this.tram.mesh.position;
    const pp=this.player.mode==='vehicle'&&this.player.veh ? this.player.veh.mesh.position : this.player.mesh.position;
    const nearTram=Math.hypot(pp.x-tramPos.x, pp.z-tramPos.z)<38;
    if(!this.tasks.tram && !this.player.insideB && nearTram){
      this.tasks.tram=true;
      this.money+=500;
      const f=this.ui.flash;
      f.style.opacity='1';
      setTimeout(()=>{ f.style.opacity='0'; }, 70);
      this.sfx.cash();
      this.toastMsg('📷 Трамвай снят! +$500');
      this.updateTasksUI();
      return;
    }
    this.shoot();
  }

  addWanted(n=1){
    this.wanted=Math.min(5, this.wanted+n);
    this.wantedT=Math.max(this.wantedT, 15+this.wanted*3);
  }

  interact(){
    if(!this.started || this.dead) return;
    const p=this.player;
    if(p.mode==='vehicle'){ this.exitVeh(); return; }

    if(p.insideB){
      const b=p.insideB;
      const ep=b.elevatorPoint;
      if(ep && b.floors>1){
        const d=Math.hypot(p.mesh.position.x-ep.x, p.mesh.position.z-ep.z);
        if(d<3.2){
          p.floor=(p.floor+1)%b.floors;
          p.mesh.position.set(b.x-b.nx*(b.depX/2-2.6), p.floor*b.floorH, b.z);
          this.showFloor(b, p.floor);
          this.toastMsg(`Этаж ${p.floor+1}/${b.floors}`);
          return;
        }
      }
      const dd=Math.hypot(p.mesh.position.x-b.doorW.x, p.mesh.position.z-b.doorW.z);
      if(dd<3.2){
        p.mesh.position.set(b.frontWX+b.nx*1.6, 0, b.z);
        p.insideB=null;
        p.floor=0;
        p.angle=b.nx>0?Math.PI/2:-Math.PI/2;
        this.showFloor(b, 0, true);
        return;
      }
      return;
    }

    for(const b of this.specials){
      const d=Math.hypot(p.mesh.position.x-b.doorW.x, p.mesh.position.z-b.doorW.z);
      if(d<3.4){
        p.insideB=b;
        p.floor=0;
        p.mesh.position.set(b.frontWX-b.nx*1.5, 0, b.z);
        p.angle=-b.nx*Math.PI/2;
        p.mesh.rotation.y=p.angle;
        this.showFloor(b, 0);
        return;
      }
    }
    this.tryVeh();
  }

  showFloor(b, floor, outside=false){
    b.floorGroups.forEach((fg,i)=>{ fg.visible = outside ? (i===0) : (i===floor); });
  }

  tryVeh(){
    let nr=null, nd=5.0;
    for(const t of this.traffic){
      if(t.occupied==='player' || t.state==='foot') continue;
      const d=this.player.mesh.position.distanceTo(t.mesh.position);
      if(d<nd){ nd=d; nr=t; }
    }
    if(!nr) return;
    if(nr.occupied==='npc'){
      const side=new THREE.Vector3(2.3,0,0).applyAxisAngle(new THREE.Vector3(0,1,0), nr.mesh.rotation.y);
      this.spawnPed(nr.mesh.position.clone().add(side), nr.mesh.rotation.y+Math.PI/2);
      this.addWanted(1);
    }
    nr.occupied='player';
    nr.chasing=false;
    nr.state='patrol';
    this.player.veh=nr;
    this.player.mode='vehicle';
    this.player.mesh.visible=false;
    this.player.angle=nr.mesh.rotation.y;
    this.player.speed=0;
    this.player.nitro=100;
  }

  exitVeh(){
    const v=this.player.veh;
    if(!v) return;
    const o=new THREE.Vector3(2.3,0,0).applyAxisAngle(new THREE.Vector3(0,1,0), v.mesh.rotation.y);
    this.player.mesh.position.copy(v.mesh.position).add(o);
    this.player.mesh.position.y=0;
    this.player.mesh.visible=true;
    this.player.mesh.rotation.y=v.mesh.rotation.y;
    this.player.angle=v.mesh.rotation.y;
    this.player.speed=0;
    this.player.mode='foot';
    v.occupied=false;
    this.player.veh=null;
    this.sfx.engine(false);
  }

  spawnPed(pos, angle=null){
    const m=makeHuman({ shirt:rcol(), pants:0x222436, isPed:true });
    m.position.copy(pos); m.position.y=0.06;
    this.scene.add(m);
    this.peds.push({
      mesh:m, angle:angle??Math.random()*Math.PI*2, baseA:angle??0,
      speed:3.0+Math.random()*1.2, walk:0, fleeT:5
    });
  }

  collide(pos, r, floor){
    for(const b of this.blocks){
      if(b.floor!==undefined && b.floor!==floor) continue;
      if(pos.x+r>b.x-b.w/2 && pos.x-r<b.x+b.w/2 && pos.z+r>b.z-b.d/2 && pos.z-r<b.z+b.d/2) return true;
    }
    return false;
  }

  damage(a){
    if(this.dead) return;
    if(this.armor>0){ this.armor=Math.max(0,this.armor-a); this.hp=Math.max(0,this.hp-a*0.25); }
    else this.hp=Math.max(0,this.hp-a);
    const d=this.ui.dmg;
    d.style.opacity='1';
    setTimeout(()=>{ d.style.opacity='0'; }, 150);
    if(this.hp<=0) this.die();
  }

  die(){
    if(this.dead) return;
    this.dead=true;
    const lost=Math.floor(this.money*0.3);
    this.money=Math.max(0,this.money-lost);
    this.ui.dead.style.display='flex';
    setTimeout(()=>{
      if(this.player.mode==='vehicle') this.exitVeh();
      if(this.player.insideB){ this.showFloor(this.player.insideB, 0, true); this.player.insideB=null; }
      this.player.floor=0;
      this.player.mesh.position.set(0,0,18);
      this.player.mesh.position.y=0;
      this.player.angle=Math.PI;
      this.player.mesh.rotation.y=Math.PI;
      this.camYaw=Math.PI;
      this.hp=100; this.armor=100; this.wanted=0; this.wantedT=0;
      for(const t of this.traffic){
        if(t.state==='foot'){
          if(t.cop) this.scene.remove(t.cop);
          t.cop=null; t.state='patrol'; t.chasing=false; t.mesh.visible=true;
        }
      }
      this.ui.dead.style.display='none';
      this.dead=false;
    }, 2400);
  }

  updateTasksUI(){
    const done=(this.tasks.cafe?1:0)+(this.tasks.tram?1:0);
    this.ui.taskCount.textContent=`${done}/2`;
    this.ui.t1.classList.toggle('done', this.tasks.cafe);
    this.ui.t2.classList.toggle('done', this.tasks.tram);
    if(this.tasks.cafe) this.ui.t1txt.textContent='Найти «Кава» — выполнено';
    if(this.tasks.tram) this.ui.t2txt.textContent='Снять трамвай — выполнено';
  }

  update(dt){
    if(!this.started) return;
    if(this.toast.t>0) this.toast.t-=dt;
    if(this.shootCD>0) this.shootCD-=dt;
    if(this.reloadT>0){
      this.reloadT-=dt;
      if(this.reloadT<=0){
        const ws=this.ws[this.wk], w=WEPS[this.wk];
        const take=Math.min(w.mag-ws.mag, ws.res);
        ws.mag+=take; ws.res-=take;
      }
    }
    if(this.wanted>0){
      this.wantedT-=dt;
      if(this.wantedT<=0){
        this.wanted=Math.max(0,this.wanted-1);
        this.wantedT=this.wanted>0?15:0;
      }
    }
    if(this.keys.KeyF && ['smg','rifle'].includes(this.wk)) this.shoot();

    this.updateTram(dt);
    this.updateDoors(dt);
    this.updatePlayerFoot(dt);
    this.updatePlayerVeh(dt);
    this.updateTraffic(dt);
    this.updatePeds(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateTasks(dt);
    this.updateCamera(dt);
    this.updateHUD();
    this.updateMinimap();

    const pp=this.player.mode==='vehicle'&&this.player.veh ? this.player.veh.mesh.position : this.player.mesh.position;
    this.sun.position.set(pp.x+55, 45, pp.z-120);
    this.sun.target.position.set(pp.x, 0, pp.z);
    this.sun.target.updateMatrixWorld();
  }

  updateTram(dt){
    const tr=this.tram;
    tr.z += tr.dir*tr.speed*dt;
    if(tr.z<-170){ tr.z=-170; tr.dir=1; }
    if(tr.z>120){ tr.z=120; tr.dir=-1; }
    tr.mesh.position.set(0,0,tr.z);
    tr.mesh.rotation.y = tr.dir>0 ? 0 : Math.PI;

    const p=this.player;
    const pp=p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position;
    if(p.mode==='foot' && !p.insideB && Math.abs(pp.x)<2.1 && Math.abs(pp.z-tr.z)<6.2){
      this.damage(26*dt);
      pp.x = pp.x>=0 ? 3.2 : -3.2;
    }
  }

  updateDoors(dt){
    const pp=this.player.mode==='vehicle'&&this.player.veh ? this.player.veh.mesh.position : this.player.mesh.position;
    for(const b of this.specials){
      const dist=Math.hypot(pp.x-b.doorW.x, pp.z-b.doorW.z);
      const target=(dist<5.5 && !this.player.insideB) ? 1 : 0;
      b.doorOpen += (target-b.doorOpen)*Math.min(1,dt*6);
      b.door.rotation.y = b.doorOpen * b.nx * 1.25;
    }
  }

  updatePlayerFoot(dt){
    const p=this.player;
    if(p.mode!=='foot') return;

    let jx=0, jy=0;
    if(this.joy.active){ jx=this.joy.x; jy=this.joy.y; }
    else {
      if(this.keys.KeyA||this.keys.ArrowLeft) jx-=1;
      if(this.keys.KeyD||this.keys.ArrowRight) jx+=1;
      if(this.keys.KeyW||this.keys.ArrowUp) jy-=1;
      if(this.keys.KeyS||this.keys.ArrowDown) jy+=1;
    }
    const run=!!(this.keys.ShiftLeft||this.keys.ShiftRight) && !p.aim;
    p.run=run;

    const mag=Math.hypot(jx,jy);
    const fwd=clamp(-jy,-1,1), str=clamp(jx,-1,1);
    let moved=false;

    if(mag>0.08 && !this.dead){
      const camF=new THREE.Vector3(Math.sin(this.camYaw),0,Math.cos(this.camYaw));
      const camR=new THREE.Vector3(-Math.cos(this.camYaw),0,Math.sin(this.camYaw));
      const dir=camF.multiplyScalar(fwd).add(camR.multiplyScalar(str));
      if(dir.lengthSq()>0.0001){
        dir.normalize();
        const sp=(run?7.0:3.6)*Math.min(1,mag*1.4);
        const next=p.mesh.position.clone().addScaledVector(dir, sp*dt);
        const fl=p.insideB ? p.floor : 0;
        if(!this.collide(next, 0.42, fl)){
          p.mesh.position.x=next.x;
          p.mesh.position.z=next.z;
        }
        const targetAng=Math.atan2(dir.x, dir.z);
        p.angle=angLerp(p.angle, targetAng, Math.min(1,dt*10));
        p.walk += sp*dt*2.4;
        moved=true;
      }
    }
    if(!moved) p.walk*=0.82;

    if(!p.insideB){
      for(const b of this.specials){
        const inX=p.mesh.position.x > b.x-b.depX/2+0.35 && p.mesh.position.x < b.x+b.depX/2-0.35;
        const inZ=p.mesh.position.z > b.z-b.lenZ/2+0.35 && p.mesh.position.z < b.z+b.lenZ/2-0.35;
        if(inX && inZ){
          p.insideB=b; p.floor=0; p.mesh.position.y=0;
          this.showFloor(b, 0);
          break;
        }
      }
    } else {
      const b=p.insideB;
      const fW=b.x+b.nx*b.depX/2;
      const out = b.nx<0 ? p.mesh.position.x < fW-0.65 : p.mesh.position.x > fW+0.65;
      if(out && Math.abs(p.mesh.position.z-b.z) < b.gapW/2+0.6){
        p.insideB=null; p.floor=0; p.mesh.position.y=0;
        this.showFloor(b, 0, true);
      }
    }

    if(p.insideB) p.mesh.position.y=p.floor*p.insideB.floorH;
    else p.mesh.position.y=0;

    if(!p.insideB){
      p.mesh.position.x=clamp(p.mesh.position.x,-124,124);
      p.mesh.position.z=clamp(p.mesh.position.z,-172,132);
    }
    p.mesh.rotation.y=p.angle;
    animateHuman(p.mesh, p.walk, run?1.15:0.95, run, p.aim);
  }

  updatePlayerVeh(dt){
    const p=this.player;
    if(p.mode!=='vehicle' || !p.veh) return;
    const v=p.veh;

    let jx=0, jy=0;
    if(this.joy.active){ jx=this.joy.x; jy=this.joy.y; }
    else {
      if(this.keys.KeyA||this.keys.ArrowLeft) jx-=1;
      if(this.keys.KeyD||this.keys.ArrowRight) jx+=1;
      if(this.keys.KeyW||this.keys.ArrowUp) jy-=1;
      if(this.keys.KeyS||this.keys.ArrowDown) jy+=1;
    }
    const throttle=clamp(-jy,-1,1);
    const steerIn=clamp(jx,-1,1);
    const isB=v.type==='bike', isSp=v.type==='sport', isPol=v.type==='police';
    const baseMax=isB?34:(isSp?36:(isPol?33:28));
    const maxRev=9, accel=isB?21:(isSp?23:16);

    p.nitroA=!!(this.keys.KeyH && p.nitro>2 && throttle>0.1);
    p.nitro = p.nitroA ? Math.max(0,p.nitro-26*dt) : Math.min(100,p.nitro+5*dt);
    const maxS=p.nitroA ? baseMax*1.3 : baseMax;
    const cA=p.nitroA ? accel*1.6 : accel;

    if(throttle>0) p.speed += cA*throttle*dt;
    else if(throttle<0) p.speed += 28*throttle*dt;
    else p.speed -= p.speed*1.5*dt;
    if(this.keys.Space) p.speed -= p.speed*8*dt;
    p.speed=clamp(p.speed, -maxRev, maxS);

    const now=performance.now()/1000;
    const recentSwipe = now-this.lastSwipeT < 0.45;
    const spdFactor=Math.min(1, Math.abs(p.speed)/8);

    if(Math.abs(steerIn)>0.05){
      p.angle -= steerIn * 2.3 * spdFactor * dt * (p.speed>=0?1:-1);
    }
    if(recentSwipe && Math.abs(p.speed)>2){
      p.angle = angLerp(p.angle, this.camYaw, Math.min(1,dt*2.2));
    }

    const fwd=new THREE.Vector3(Math.sin(p.angle),0,Math.cos(p.angle));
    const next=v.mesh.position.clone().addScaledVector(fwd, p.speed*dt);

    if(this.collide(next, 1.45, 0)){
      if(Math.abs(p.speed)>16) this.damage(8);
      p.speed*=0.05;
    } else {
      v.mesh.position.copy(next);
    }

    for(const t of this.traffic){
      if(t===v || t.state==='foot') continue;
      const dx=v.mesh.position.x-t.mesh.position.x, dz=v.mesh.position.z-t.mesh.position.z;
      if(dx*dx+dz*dz<7.2){
        if(Math.abs(p.speed)>14 && t.occupied==='npc') this.addWanted(1);
        p.speed*=0.55;
      }
    }

    v.mesh.position.x=clamp(v.mesh.position.x,-126,126);
    v.mesh.position.z=clamp(v.mesh.position.z,-174,134);
    v.mesh.rotation.y=p.angle;

    if(v.mesh.userData.wheels){
      const spin=p.speed*dt*2.6;
      v.mesh.userData.wheels.forEach(w=>{ w.rotation.x+=spin; });
    }
    this.sfx.engine(true, Math.min(1, Math.abs(p.speed)/30));
  }

  updateTraffic(dt){
    const p=this.player;
    const target = p.insideB ? new THREE.Vector3(p.insideB.doorW.x,0,p.insideB.doorW.z)
      : (p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position);
    let sirenNear=false;

    for(const t of this.traffic){
      if(t.occupied==='player') continue;

      if(t.state==='foot'){
        const dx=target.x-t.cop.position.x, dz=target.z-t.cop.position.z;
        const d=Math.hypot(dx,dz), ang=Math.atan2(dx,dz);
        t.cop.rotation.y=ang;
        t.cop.userData.walkPhase=(t.cop.userData.walkPhase||0)+dt*4;
        if(!p.insideB && d>3.5){
          const nx=t.cop.position.x+Math.sin(ang)*5.6*dt;
          const nz=t.cop.position.z+Math.cos(ang)*5.6*dt;
          if(!this.collide(new THREE.Vector3(nx,0,nz), 0.4, 0)){
            t.cop.position.x=nx; t.cop.position.z=nz;
          }
        }
        animateHuman(t.cop, t.cop.userData.walkPhase, 1.2, true, true);
        t.copCD-=dt;
        if(t.copCD<=0 && !p.insideB && d<26 && d>2){
          t.copCD=0.85+Math.random()*0.35;
          const o=new THREE.Vector3(t.cop.position.x,1.35,t.cop.position.z);
          const sp=(Math.random()-0.5)*0.12;
          const dir=new THREE.Vector3(Math.sin(ang+sp),0,Math.cos(ang+sp));
          const m=new THREE.Mesh(
            new THREE.SphereGeometry(0.085,6,6),
            new THREE.MeshBasicMaterial({ color:0xff5533, toneMapped:false })
          );
          m.position.copy(o);
          this.scene.add(m);
          this.bullets.push({ mesh:m, vel:dir.multiplyScalar(58), life:1.0, dmg:8, fromPlayer:false });
          this.sfx.shot(1);
        }
        if(this.wanted===0){
          t.copLeave=(t.copLeave||0)+dt;
          if(t.copLeave>6){
            this.scene.remove(t.cop);
            t.cop=null; t.state='patrol'; t.mesh.visible=true; t.chasing=false;
          }
        } else t.copLeave=0;
        if(d<32) sirenNear=true;
        continue;
      }

      if(this.wanted>0 && t.type==='police') t.chasing=true;
      else if(this.wanted===0) t.chasing=false;

      if(t.chasing){
        const dx=target.x-t.mesh.position.x, dz=target.z-t.mesh.position.z;
        const d=Math.hypot(dx,dz), ang=Math.atan2(dx,dz);
        t.mesh.rotation.y=ang;
        const cs=Math.min(26, 15+this.wanted*2);
        if(d>14){
          const nx=t.mesh.position.x+Math.sin(ang)*cs*dt;
          const nz=t.mesh.position.z+Math.cos(ang)*cs*dt;
          if(!this.collide(new THREE.Vector3(nx,0,nz), 1.3, 0)){
            t.mesh.position.x=nx; t.mesh.position.z=nz;
          }
        } else if(d<=14 && !t.cop){
          t.mesh.visible=false;
          const cop=makeHuman({ shirt:0x1a2848, pants:0x0a1224, isCop:true, jacket:true });
          cop.position.set(t.mesh.position.x, 0, t.mesh.position.z);
          this.scene.add(cop);
          attachGun(cop,'pistol');
          t.cop=cop; t.state='foot'; t.copCD=0.5; t.copLeave=0;
          continue;
        }
        if(d<38) sirenNear=true;
      } else {
        t.pos += t.dir*t.speed*dt;
        if(t.axis==='z'){ if(t.pos>132) t.pos=-172; if(t.pos<-172) t.pos=132; }
        else { if(t.pos>118) t.pos=-118; if(t.pos<-118) t.pos=118; }
        this.applyT(t);
      }

      if(t.mesh.userData.wheels){
        const spin=t.speed*dt*2.2;
        t.mesh.userData.wheels.forEach(w=>{ w.rotation.x+=spin; });
      }
      if(t.mesh.userData.siren){
        const s=t.mesh.userData.siren;
        const b=Math.sin(performance.now()*(t.chasing?0.022:0.012))>0;
        s.red.material.emissiveIntensity=b?3.8:0.2;
        s.blue.material.emissiveIntensity=b?0.2:3.8;
      }
    }
    this.sfx.police(sirenNear);
  }

  updatePeds(dt){
    for(const pd of this.peds){
      if(pd.fleeT>0){ pd.fleeT-=dt; pd.walk+=pd.speed*3*dt; }
      else { pd.walk+=pd.speed*3*dt; }
      pd.mesh.position.x += Math.sin(pd.angle)*pd.speed*dt;
      pd.mesh.position.z += Math.cos(pd.angle)*pd.speed*dt;
      pd.mesh.rotation.y=pd.angle;
      animateHuman(pd.mesh, pd.walk, pd.fleeT>0?1.35:0.85, pd.fleeT>0, false);
      if(pd.fleeT<=0 && pd.speed>2.2){ pd.speed=1.3; pd.angle=pd.baseA; }
    }
  }

  updateBullets(dt){
    for(const b of this.bullets){
      b.mesh.position.addScaledVector(b.vel, dt);
      b.life-=dt;
      if(b.fromPlayer){
        for(const t of this.traffic){
          if(t.occupied==='player') continue;
          const tp=t.state==='foot'?t.cop.position:t.mesh.position;
          if(b.mesh.position.distanceTo(tp)<2.0){
            b.life=0; this.spark(b.mesh.position);
            if(t.type==='police') this.addWanted(1);
            break;
          }
        }
      } else {
        const p=this.player;
        if(!p.insideB){
          const pp=p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position;
          if(b.mesh.position.distanceTo(pp)<2.0){
            b.life=0; this.spark(b.mesh.position); this.damage(b.dmg);
          }
        }
      }
    }
    this.bullets=this.bullets.filter(b=>{
      if(b.life<=0){ this.scene.remove(b.mesh); return false; }
      return true;
    });
    for(const s of this.sparks){ s.life-=dt; s.mesh.scale.multiplyScalar(0.9); }
    this.sparks=this.sparks.filter(s=>{
      if(s.life<=0){ this.scene.remove(s.mesh); return false; }
      return true;
    });
  }

  spark(pos){
    const m=new THREE.Mesh(
      new THREE.SphereGeometry(0.3,6,6),
      new THREE.MeshBasicMaterial({ color:0xffbb44, transparent:true, opacity:0.85, toneMapped:false })
    );
    m.position.copy(pos);
    this.scene.add(m);
    this.sparks.push({ mesh:m, life:0.25 });
  }

  updatePickups(dt){
    const p=this.player;
    const pp=p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position;
    for(const pk of this.pickups){
      if(pk.active){
        pk.group.rotation.y += dt*1.8;
        if(!p.insideB && Math.hypot(pp.x-pk.x, pp.z-pk.z)<2.2){
          pk.active=false; pk.t=22; pk.group.visible=false;
          this.money+=100; this.sfx.cash(); this.toastMsg('+$100');
        }
      } else {
        pk.t-=dt;
        if(pk.t<=0){ pk.active=true; pk.group.visible=true; }
      }
    }
  }

  updateTasks(dt){
    const p=this.player;
    const cafe=this.specials.find(b=>b.type==='cafe');
    const tramPos=this.tram.mesh.position;
    const pp=p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position;

    if(!this.tasks.cafe && cafe && cafe.specialPoint){
      const d=Math.hypot(pp.x-cafe.doorW.x, pp.z-cafe.doorW.z);
      this.ui.t1txt.textContent=`Найти «Кава» • ${Math.round(d)} м`;
      if(p.insideB===cafe && cafe.specialPoint){
        const target=new THREE.Vector3(cafe.specialPoint.x, p.mesh.position.y, cafe.specialPoint.z);
        if(p.mesh.position.distanceTo(target)<4.5){
          this.tasks.cafe=true;
          this.money+=500;
          this.sfx.cash();
          this.toastMsg('☕ Кава найдена! +$500');
          this.updateTasksUI();
        }
      }
    }
    if(!this.tasks.tram){
      const d=Math.hypot(pp.x-tramPos.x, pp.z-tramPos.z);
      this.ui.t2txt.textContent=`Снять трамвай • ${Math.round(d)} м`;
    }

    const shootBtn=this.ui.touchControls.querySelector('.shoot');
    if(shootBtn){
      const nearTram=Math.hypot(pp.x-tramPos.x, pp.z-tramPos.z)<38;
      shootBtn.textContent=(!this.tasks.tram && nearTram && !p.insideB) ? '📷 СНЯТЬ ТРАМВАЙ' : 'ОГОНЬ';
    }

    let target=null, label='';
    if(!this.tasks.cafe && cafe && cafe.specialPoint){
      target=new THREE.Vector3(cafe.specialPoint.x, 2.2, cafe.specialPoint.z);
      label='<b>Кава</b>';
    } else if(!this.tasks.tram){
      target=new THREE.Vector3(tramPos.x, 3.4, tramPos.z);
      label='<b>Трамвай</b>';
    }

    const wp=this.ui.wp;
    if(target && !this.dead){
      const v=target.clone().project(this.camera);
      const behind=v.z>1;
      if(!behind && v.x>-1.15 && v.x<1.15 && v.y>-1.15 && v.y<1.15){
        const sx=(v.x*0.5+0.5)*this.vw;
        const sy=(-v.y*0.5+0.5)*this.vh;
        const dist=Math.round(Math.hypot(pp.x-target.x, pp.z-target.z));
        wp.style.display='block';
        wp.style.left=sx+'px';
        wp.style.top=sy+'px';
        wp.innerHTML=`${label} • ${dist} м`;
      } else wp.style.display='none';
    } else wp.style.display='none';
  }

  updateCamera(dt){
    const p=this.player;
    let target, dist;
    if(p.mode==='vehicle' && p.veh){
      target=p.veh.mesh.position.clone();
      target.y=1.4;
      dist=p.veh.type==='bike' ? 7.6 : 9.8;
      const now=performance.now()/1000;
      if(now-this.lastSwipeT>1.4){
        this.camYaw=angLerp(this.camYaw, p.angle, Math.min(1,dt*1.8));
      }
    } else {
      target=p.mesh.position.clone();
      target.y+=1.3;
      dist=5.2;
    }
    const pitch=this.camPitch;
    const horiz=dist*Math.cos(pitch);
    const vert=dist*Math.sin(pitch)+1.15;
    const fwd=new THREE.Vector3(Math.sin(this.camYaw),0,Math.cos(this.camYaw));
    const desired=target.clone().addScaledVector(fwd, -horiz);
    desired.y=target.y+vert;

    this.camera.position.lerp(desired, 1-Math.pow(0.0015, dt));
    this.camera.lookAt(target);

    let tf=this.baseFov;
    if(p.mode==='vehicle' && p.nitroA) tf+=9;
    else if(p.mode==='vehicle' && Math.abs(p.speed)>22) tf+=4;
    if(Math.abs(this.camera.fov-tf)>0.1){
      this.camera.fov += (tf-this.camera.fov)*Math.min(1,dt*6);
      this.camera.updateProjectionMatrix();
    }
  }

  updateHUD(){
    const u=this.ui;
    u.mv.textContent=this.money;
    u.sv.textContent='★'.repeat(this.wanted)+'☆'.repeat(5-this.wanted);
    u.hpF.style.width=this.hp+'%';
    u.arF.style.width=this.armor+'%';

    const w=WEPS[this.wk], ws=this.ws[this.wk];
    u.wep.textContent=`${w.n} ${ws.mag}/${ws.res}${this.reloadT>0?' ...':''}`;

    const p=this.player;
    let shopOpen=false;
    if(p.insideB && p.insideB.type==='gun' && p.insideB.specialPoint){
      const d=Math.hypot(p.mesh.position.x-p.insideB.specialPoint.x, p.mesh.position.z-p.insideB.specialPoint.z);
      shopOpen=d<7.5;
    }
    u.shop.classList.toggle('open', shopOpen);

    let txt='';
    if(this.toast.t>0){
      txt=this.toast.txt;
    } else if(this.dead){
      txt='';
    } else if(this.wanted>0 && !p.insideB){
      txt=`РОЗЫСК ${'★'.repeat(this.wanted)} — ПОЛИЦИЯ ПРЕСЛЕДУЕТ`;
    } else if(p.insideB){
      const b=p.insideB;
      if(b.elevatorPoint && b.floors>1 && Math.hypot(p.mesh.position.x-b.elevatorPoint.x, p.mesh.position.z-b.elevatorPoint.z)<3.2){
        txt=`E — лифт (этаж ${p.floor+1}/${b.floors})`;
      } else if(Math.hypot(p.mesh.position.x-b.doorW.x, p.mesh.position.z-b.doorW.z)<3.2){
        txt='E — выйти на улицу';
      } else if(b.type==='gun' && shopOpen){
        txt='Оружейный магазин — выбери оружие внизу';
      } else if(b.type==='cafe'){
        txt='Кофейня «КАВА» ☕';
      } else {
        txt=`${b.name} • этаж ${p.floor+1}/${b.floors}`;
      }
    } else {
      let near=null;
      for(const b of this.specials){
        if(Math.hypot(p.mesh.position.x-b.doorW.x, p.mesh.position.z-b.doorW.z)<3.4){ near=b; break; }
      }
      if(near) txt=`E — войти: ${near.name}`;
      else {
        for(const t of this.traffic){
          if(t.occupied!=='player' && t.state!=='foot' && p.mesh.position.distanceTo(t.mesh.position)<5){
            txt='E — сесть в машину (выкинуть водителя)';
            break;
          }
        }
      }
    }
    u.prompt.style.display=txt ? 'block' : 'none';
    u.prompt.textContent=txt;
  }

  updateMinimap(){
    const c=this.mmC, W=200, H=200, cx=100, cy=100, sc=0.78;
    const p=this.player;
    const pp=p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position;

    c.clearRect(0,0,W,H);
    c.fillStyle='rgba(18,13,8,.84)';
    c.beginPath(); c.arc(cx,cy,98,0,Math.PI*2); c.fill();

    c.strokeStyle='#6a5c48'; c.lineWidth=4;
    const dx0=(0-pp.x)*sc+cx;
    c.beginPath(); c.moveTo(dx0,0); c.lineTo(dx0,H); c.stroke();
    SIDE_X.forEach(r=>{ const dx=(r-pp.x)*sc+cx; c.beginPath(); c.moveTo(dx,0); c.lineTo(dx,H); c.stroke(); });
    CROSS_Z.forEach(r=>{ const dy=(r-pp.z)*sc+cy; c.beginPath(); c.moveTo(0,dy); c.lineTo(W,dy); c.stroke(); });

    c.strokeStyle='rgba(255,205,120,.75)'; c.lineWidth=1.2;
    c.beginPath(); c.moveTo(dx0,0); c.lineTo(dx0,H); c.stroke();

    for(const b of this.specials){
      const dx=(b.x-pp.x)*sc+cx, dy=(b.z-pp.z)*sc+cy;
      c.fillStyle=b.type==='cafe'?'#ff66aa':(b.type==='gun'?'#ffaa22':'#55aaff');
      c.fillRect(dx-4,dy-4,8,8);
    }

    const tx=(0-pp.x)*sc+cx, ty=(this.tram.z-pp.z)*sc+cy;
    c.fillStyle='#ffdd55'; c.fillRect(tx-3,ty-7,6,14);

    for(const t of this.traffic){
      if(t.type!=='police') continue;
      const tp=t.state==='foot'?t.cop.position:t.mesh.position;
      const dx=(tp.x-pp.x)*sc+cx, dy=(tp.z-pp.z)*sc+cy;
      c.fillStyle='#ff3355'; c.fillRect(dx-2.5,dy-2.5,5,5);
    }

    for(const pk of this.pickups){
      if(!pk.active) continue;
      const dx=(pk.x-pp.x)*sc+cx, dy=(pk.z-pp.z)*sc+cy;
      c.fillStyle='#55ff88'; c.fillRect(dx-2,dy-2,4,4);
    }

    c.save();
    c.translate(cx,cy);
    c.rotate(-p.angle+Math.PI);
    c.fillStyle='#33ffff';
    c.beginPath();
    c.moveTo(0,-8); c.lineTo(5.5,7); c.lineTo(0,3.5); c.lineTo(-5.5,7);
    c.closePath(); c.fill();
    c.restore();
  }

  drawFullMap(){
    const c=this.fmC, W=this.ui.fmCv.width, H=this.ui.fmCv.height;
    c.fillStyle='#0a0c14'; c.fillRect(0,0,W,H);
    const sc=Math.min(W,H)/330, tx=x=>W/2+x*sc, tz=z=>H/2+(z+20)*sc;

    c.strokeStyle='#4a4034'; c.lineWidth=18*sc;
    c.beginPath(); c.moveTo(tx(0),tz(-200)); c.lineTo(tx(0),tz(160)); c.stroke();
    c.lineWidth=10*sc;
    SIDE_X.forEach(x=>{ c.beginPath(); c.moveTo(tx(x),tz(-200)); c.lineTo(tx(x),tz(160)); c.stroke(); });
    CROSS_Z.forEach(z=>{ c.beginPath(); c.moveTo(tx(-150),tz(z)); c.lineTo(tx(150),tz(z)); c.stroke(); });

    c.strokeStyle='rgba(255,205,120,.8)'; c.lineWidth=2;
    c.beginPath(); c.moveTo(tx(0),tz(-200)); c.lineTo(tx(0),tz(160)); c.stroke();

    for(const b of this.mapBuildings){
      c.fillStyle=b.type==='cafe'?'#ff66aa':b.type==='gun'?'#ffaa22':b.type==='apartment'?'#55aaff':'#2a3148';
      c.fillRect(tx(b.x-b.w/2), tz(b.z-b.d/2), b.w*sc, b.d*sc);
      c.strokeStyle='rgba(255,240,210,.18)'; c.lineWidth=1;
      c.strokeRect(tx(b.x-b.w/2), tz(b.z-b.d/2), b.w*sc, b.d*sc);
    }

    c.fillStyle='#c49a64'; c.fillRect(tx(-5.5), tz(-190.5), 11*sc, 11*sc);
    c.fillStyle='#ffee55'; c.fillRect(tx(-1.5), tz(this.tram.z-5), 3*sc, 10*sc);

    for(const t of this.traffic){
      if(t.type!=='police') continue;
      const tp=t.state==='foot'?t.cop.position:t.mesh.position;
      c.fillStyle='#ff3355';
      c.beginPath(); c.arc(tx(tp.x), tz(tp.z), 4, 0, Math.PI*2); c.fill();
    }

    const p=this.player;
    const pp=p.mode==='vehicle'&&p.veh ? p.veh.mesh.position : p.mesh.position;
    c.save();
    c.translate(tx(pp.x), tz(pp.z));
    c.rotate(-p.angle+Math.PI);
    c.fillStyle='#33ffff';
    c.beginPath();
    c.moveTo(0,-10); c.lineTo(6.5,9); c.lineTo(0,4.5); c.lineTo(-6.5,9);
    c.closePath(); c.fill();
    c.restore();
  }

  animate(){
    requestAnimationFrame(()=>this.animate());
    const dt=Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

function boot(){
  try {
    new Game();
  } catch (e) {
    console.error('GranformOne start error:', e);
    const t=document.getElementById('loadTxt');
    if(t) t.textContent='Ошибка: ' + (e && e.message ? e.message : e);
  }
}

if (document.readyState==='loading') addEventListener('DOMContentLoaded', boot);
else boot();
