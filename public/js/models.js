import * as THREE from 'three';

const RED = new THREE.Color(0xff2a20);
function mat(model, color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
  m.userData.be = m.emissive.clone(); model.mats.push(m); return m;
}
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; return b; };
const grp = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };

export const TUNICS = [0xb5413a, 0x3b7bb5, 0x4a9a5a, 0xc9a23a, 0x8a4ab0, 0xd0d4dc];

export function humanoid(o = {}) {
  const { skin = 0xe3b98f, tunic = 0x3b7bb5, pants = 0x3b3a48, hair = 0x3a2a1c, scale = 1, weapon = 'sword', crown = false, bone = false } = o;
  const model = { g: new THREE.Group(), mats: [], kind: 'h', top: 2.2 * scale };
  const body = grp(); model.g.add(body); model.body = body;
  const sk = mat(model, skin), tu = mat(model, tunic), pa = mat(model, pants), ha = mat(model, hair), dk = mat(model, 0x2a2018);
  const eyeM = mat(model, bone ? 0x300000 : 0x111111, bone ? { emissive: 0xff2a10, emissiveIntensity: 1.5 } : {}); eyeM.userData.be = eyeM.emissive.clone();
  const legL = grp(-0.17, 0.9), legR = grp(0.17, 0.9);
  for (const l of [legL, legR]) { l.add(box(0.24, 0.9, 0.26, pa, 0, -0.45, 0)); l.add(box(0.27, 0.18, 0.36, dk, 0, -0.84, 0.05)); body.add(l); }
  const torso = grp(0, 0.9); body.add(torso);
  torso.add(box(0.62, 0.72, 0.34, tu, 0, 0.36, 0)); torso.add(box(0.65, 0.1, 0.37, dk, 0, 0.04, 0));
  const head = grp(0, 0.72); torso.add(head);
  head.add(box(0.38, 0.4, 0.38, sk, 0, 0.22, 0));
  if (!bone) { head.add(box(0.41, 0.14, 0.41, ha, 0, 0.44, -0.01)); head.add(box(0.41, 0.3, 0.1, ha, 0, 0.3, -0.16)); }
  head.add(box(0.07, 0.07, 0.03, eyeM, -0.09, 0.26, 0.19), box(0.07, 0.07, 0.03, eyeM, 0.09, 0.26, 0.19));
  if (crown) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.16, 6), mat(model, 0xe6b04a, { metalness: 0.7, roughness: 0.3, emissive: 0x553300 })); c.position.y = 0.52; head.add(c); }
  const mkArm = sx => { const a = grp(sx * 0.42, 0.62); a.add(box(0.2, 0.5, 0.2, tu, 0, -0.25, 0)); a.add(box(0.17, 0.22, 0.17, sk, 0, -0.6, 0)); torso.add(a); return a; };
  const armL = mkArm(-1), armR = mkArm(1);
  const steel = mat(model, 0xd8e2f0, { metalness: 0.8, roughness: 0.25, emissive: 0x1a3a66, emissiveIntensity: 0.6 });
  const sw = grp(0, -0.62, 0.02); sw.rotation.x = Math.PI / 2;
  if (weapon === 'club') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.07, 1.1, 8), mat(model, 0x5a3a20)); c.position.y = 0.5; c.castShadow = true; sw.add(c);
  } else if (weapon !== 'none') {
    sw.add(box(0.07, 0.95, 0.025, steel, 0, 0.62, 0)); sw.add(box(0.32, 0.05, 0.07, mat(model, 0xe6b04a, { metalness: 0.7 }), 0, 0.14, 0));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 6), dk); grip.position.y = 0.02; sw.add(grip);
  }
  armR.add(sw);
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 20), mat(model, 0x4a5a78, { metalness: 0.6, roughness: 0.4 }));
  shield.rotation.x = Math.PI / 2; shield.position.set(-0.06, -0.4, 0.2); shield.castShadow = true; shield.visible = false;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 6, 20), mat(model, 0xe6b04a, { metalness: 0.8 })); shield.add(rim); rim.rotation.x = Math.PI / 2; rim.position.y = 0.04;
  armL.add(shield);
  model.p = { legL, legR, armL, armR, torso, head, shield };
  model.g.scale.setScalar(scale);
  return model;
}

export function wolf() {
  const model = { g: new THREE.Group(), mats: [], kind: 'w', top: 1.7 };
  const body = grp(); model.g.add(body); model.body = body;
  const fur = mat(model, 0x7a7e86), dk = mat(model, 0x44484f), eye = mat(model, 0x111111, { emissive: 0xffa020, emissiveIntensity: 1.2 }); eye.userData.be = eye.emissive.clone();
  body.add(box(0.55, 0.52, 1.15, fur, 0, 0.78, 0));
  body.add(box(0.5, 0.2, 0.5, dk, 0, 1.06, 0.3));
  const head = grp(0, 0.92, 0.7); body.add(head);
  head.add(box(0.4, 0.36, 0.42, fur, 0, 0, 0), box(0.22, 0.18, 0.3, dk, 0, -0.08, 0.3), box(0.08, 0.15, 0.06, dk, -0.14, 0.24, -0.05), box(0.08, 0.15, 0.06, dk, 0.14, 0.24, -0.05));
  head.add(box(0.06, 0.05, 0.03, eye, -0.1, 0.06, 0.21), box(0.06, 0.05, 0.03, eye, 0.1, 0.06, 0.21));
  const legs = [];
  for (const [x, z] of [[-0.18, 0.4], [0.18, 0.4], [-0.18, -0.4], [0.18, -0.4]]) { const l = grp(x, 0.52, z); l.add(box(0.15, 0.52, 0.15, dk, 0, -0.26, 0)); body.add(l); legs.push(l); }
  const tail = grp(0, 0.95, -0.6); tail.rotation.x = 0.7; tail.add(box(0.14, 0.14, 0.55, fur, 0, 0, -0.25)); body.add(tail);
  model.p = { head, legs, tail };
  return model;
}

export function slime() {
  const model = { g: new THREE.Group(), mats: [], kind: 's', top: 1.4 };
  const body = grp(); model.g.add(body); model.body = body;
  const m = mat(model, 0x5adf6a, { transparent: true, opacity: 0.88, roughness: 0.25, emissive: 0x1a7a2a, emissiveIntensity: 0.5 }); m.userData.be = m.emissive.clone();
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 14), m); blob.position.y = 0.55; blob.scale.y = 0.78; blob.castShadow = true; body.add(blob);
  const w = mat(model, 0xffffff), k = mat(model, 0x101010);
  for (const x of [-0.25, 0.25]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), w); e.position.set(x, 0.75, 0.55); const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), k); p.position.set(0, 0, 0.1); e.add(p); body.add(e); }
  model.p = { blob };
  return model;
}

const ease = u => u * u * (3 - 2 * u);
export function pose(m, st, t) {
  if (m.kind === 'h') poseH(m, st, t); else if (m.kind === 'w') poseW(m, st, t); else poseS(m, st, t);
  const a = st.flash || 0;
  for (const x of m.mats) x.emissive.copy(x.userData.be).lerp(RED, Math.min(1, a));
}
function poseH(m, st, t) {
  const p = m.p, a = st.a || 'idle';
  let sw = 0, amp = 0;
  if (a === 'walk') { sw = Math.sin(t * 8); amp = 0.6; } else if (a === 'run') { sw = Math.sin(t * 13); amp = 1; }
  p.legL.rotation.x = sw * amp * 0.9; p.legR.rotation.x = -sw * amp * 0.9;
  p.armL.rotation.set(-sw * amp * 0.7, 0, -0.06); p.armR.rotation.set(sw * amp * 0.7 - 0.25, 0, 0.06);
  p.torso.rotation.set(0, 0, 0); m.body.rotation.set(0, 0, 0); m.body.position.y = 0;
  const b = Math.sin(t * 2) * 0.015; p.torso.position.y = 0.9 + (a === 'idle' ? b : 0);
  if (a === 'idle') { p.armL.rotation.z = -0.06 - b * 3; p.armR.rotation.z = 0.06 + b * 3; }
  if (a === 'jump') { p.legL.rotation.x = -0.5; p.legR.rotation.x = 0.4; p.armL.rotation.x = -2.3; p.armR.rotation.x = -2.3; }
  p.shield.visible = a === 'block';
  if (a === 'block') { p.armL.rotation.set(-1.45, 0, 0.2); p.armR.rotation.set(-0.7, 0, 0); p.torso.rotation.x = 0.1; }
  if (st.atk) {
    const u = Math.min(1, st.atk.u), c = st.atk.c, e = ease(u);
    if (c === 0) { p.armR.rotation.set(-2.5 + 3.1 * e, 0, 0.1); p.torso.rotation.y = -0.4 + 0.8 * e; }
    else if (c === 1) { p.armR.rotation.set(-1.5, 0, 1.1 - 2.4 * e); p.torso.rotation.y = 0.6 - 1.2 * e; }
    else if (c === 2) { const k = u < 0.4 ? u / 0.4 : (u - 0.4) / 0.6; p.armR.rotation.x = u < 0.4 ? -0.5 - 2.6 * k : -3.1 + 3.9 * ease(k); p.torso.rotation.x = u < 0.4 ? -0.2 * k : 0.4 * k; }
    else if (c === 3) { m.body.rotation.y = u * Math.PI * 2; p.armR.rotation.set(-1.57, 0, 0); p.armL.rotation.set(-1.57, 0, 0); }
    else { p.armR.rotation.set(-1.57, 0, 0); p.torso.rotation.x = 0.35; p.legL.rotation.x = -0.6; p.legR.rotation.x = 0.5; }
  }
  if (st.hurt > 0) m.body.rotation.x += 0.25 * st.hurt;
  if (st.dead > 0) { m.body.rotation.x = -st.dead * Math.PI / 2; m.body.position.y = st.dead * 0.12; }
}
function poseW(m, st, t) {
  const p = m.p, a = st.a || 'idle', mv = a === 'walk' ? 1 : 0, s = Math.sin(t * 14) * 0.8 * mv;
  p.legs[0].rotation.x = s; p.legs[3].rotation.x = s; p.legs[1].rotation.x = -s; p.legs[2].rotation.x = -s;
  p.tail.rotation.z = Math.sin(t * 5) * 0.3; p.head.rotation.x = 0; m.body.position.set(0, Math.abs(s) * 0.05, 0); m.body.rotation.set(0, 0, 0);
  if (st.atk) { const k = Math.sin(Math.min(1, st.atk.u) * Math.PI); p.head.rotation.x = 0.7 * k; m.body.position.z = 0.55 * k; }
  if (st.dead > 0) { m.body.rotation.z = st.dead * Math.PI / 2; m.body.position.y = st.dead * 0.3; }
}
function poseS(m, st, t) {
  const a = st.a || 'idle', b = m.p.blob, hop = a === 'walk' ? Math.abs(Math.sin(t * 5)) : 0;
  const sq = 1 + Math.sin(t * 3) * 0.04;
  b.scale.set(sq, 0.78 / sq + hop * 0.15, sq); m.body.position.y = hop * 0.5; m.body.position.z = 0;
  if (st.atk) { const k = Math.sin(Math.min(1, st.atk.u) * Math.PI); m.body.position.z = 0.7 * k; b.scale.y = 0.78 - 0.25 * k; }
  if (st.dead > 0) { b.scale.set(1 + st.dead * 0.5, Math.max(0.05, 0.78 * (1 - st.dead)), 1 + st.dead * 0.5); }
}

export class Label {
  constructor(big = false) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 80; this.c = c; this.key = '';
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    const s = big ? 1.7 : 1; this.sp.scale.set(3.2 * s, 0.8 * s, 1);
  }
  set(name, sub, hp, mh, color = '#ffffff', bar = true) {
    const k = `${name}|${sub}|${hp}|${mh}|${bar}|${color}`; if (k === this.key) return; this.key = k;
    const x = this.c.getContext('2d'); x.clearRect(0, 0, 320, 80);
    x.font = '700 28px "Alegreya Sans", sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.85)';
    const text = sub ? `${name}  ${sub}` : name; x.strokeText(text, 160, 32); x.fillStyle = color; x.fillText(text, 160, 32);
    if (bar && mh > 0) {
      x.fillStyle = 'rgba(0,0,0,.85)'; x.fillRect(60, 46, 200, 16);
      x.fillStyle = color === '#ff9a8a' ? '#d04a42' : '#4ac05a'; x.fillRect(63, 49, 194 * Math.max(0, Math.min(1, hp / mh)), 10);
    }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.sp.material.dispose(); }
}
