import * as THREE from 'three';
import { Label } from './models.js';

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function tex(size, draw, rep) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
const GLOW = (c = 0xffb84a, i = 1.3) => new THREE.MeshStandardMaterial({ color: 0x3a2a14, emissive: c, emissiveIntensity: i });
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; return m; }
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function buildWorld(scene, init) {
  const W = { boxes: [], circles: [], grid: new Map(), upd: [], torches: [], townLights: [], dungeonLights: [] };
  const R = rng(1337);

  // ---------- colisão ----------
  const addBox = (x, z, w, d) => W.boxes.push({ a: x - w / 2, b: x + w / 2, c: z - d / 2, d: z + d / 2 });
  const addCircle = (x, z, r, grid) => {
    const c = { x, z, r };
    if (!grid) return W.circles.push(c);
    const k = Math.floor(x / 8) + ',' + Math.floor(z / 8); if (!W.grid.has(k)) W.grid.set(k, []); W.grid.get(k).push(c);
  };
  W.resolve = (p, r) => {
    for (const b of W.boxes) {
      if (p.x > b.a - r && p.x < b.b + r && p.z > b.c - r && p.z < b.d + r) {
        const dl = p.x - (b.a - r), dr = (b.b + r) - p.x, dt = p.z - (b.c - r), db = (b.d + r) - p.z, m = Math.min(dl, dr, dt, db);
        if (m === dl) p.x = b.a - r; else if (m === dr) p.x = b.b + r; else if (m === dt) p.z = b.c - r; else p.z = b.d + r;
      }
    }
    const chk = c => { const dx = p.x - c.x, dz = p.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz; if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr; } };
    W.circles.forEach(chk);
    const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = W.grid.get((cx + i) + ',' + (cz + j)); if (a) a.forEach(chk); }
  };

  // ---------- céu e luzes ----------
  const sc = document.createElement('canvas'); sc.width = 4; sc.height = 256; const sg = sc.getContext('2d');
  const grad = sg.createLinearGradient(0, 0, 0, 256);
  [[0, '#0e1838'], [0.25, '#2a3668'], [0.4, '#8a5a82'], [0.47, '#f2a362'], [0.5, '#ffd08a'], [0.52, '#5a4a52'], [1, '#2a2a30']].forEach(([o, c]) => grad.addColorStop(o, c));
  sg.fillStyle = grad; sg.fillRect(0, 0, 4, 256);
  const skyT = new THREE.CanvasTexture(sc); skyT.colorSpace = THREE.SRGBColorSpace;
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(W.sky);
  W.hemi = new THREE.HemisphereLight(0xffd8b0, 0x3a4a3a, 0.85); scene.add(W.hemi);
  W.sun = new THREE.DirectionalLight(0xffc98a, 2.0);
  W.sun.castShadow = true; W.sun.shadow.mapSize.set(2048, 2048); W.sun.shadow.bias = -0.0006; W.sun.shadow.normalBias = 0.04;
  Object.assign(W.sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 220 });
  scene.add(W.sun, W.sun.target);
  scene.fog = new THREE.Fog(0xc3a0a0, 70, 280);

  // ---------- chão ----------
  const grass = tex(256, (g, s) => {
    g.fillStyle = '#4f7d3a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) { const h = 90 + Math.random() * 40, l = 22 + Math.random() * 20; g.strokeStyle = `hsl(${h},45%,${l}%)`; g.lineWidth = 1 + Math.random() * 1.5; const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 4 - 2, y - 2 - Math.random() * 5); g.stroke(); }
  }, [110, 110]);
  const dark = tex(256, (g, s) => {
    g.fillStyle = '#2f5230'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) { g.strokeStyle = `hsl(${105 + Math.random() * 30},40%,${14 + Math.random() * 14}%)`; g.lineWidth = 1 + Math.random() * 1.5; const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 4 - 2, y - 2 - Math.random() * 5); g.stroke(); }
  }, [75, 40]);
  const cobble = tex(256, (g, s) => {
    g.fillStyle = '#4c4944'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) for (let x = (y / 32 % 2) * 16; x < s; x += 32) { const l = 48 + Math.random() * 18; g.fillStyle = `hsl(${30 + Math.random() * 15},8%,${l}%)`; g.beginPath(); g.roundRect(x + 2, y + 2, 28, 28, 6); g.fill(); }
  }, [1, 1]);
  const dirt = tex(128, (g, s) => { g.fillStyle = '#7a5f40'; g.fillRect(0, 0, s, s); for (let i = 0; i < 500; i++) { g.fillStyle = `hsl(${28 + Math.random() * 10},30%,${28 + Math.random() * 22}%)`; g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 3, 2 + Math.random() * 3); } }, [1, 1]);
  const stone = tex(256, (g, s) => {
    g.fillStyle = '#2a2830'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 64) for (let x = (y / 64 % 2) * 32; x < s; x += 64) { const l = 18 + Math.random() * 10; g.fillStyle = `hsl(260,8%,${l}%)`; g.fillRect(x + 2, y + 2, 60, 60); }
  }, [1, 1]);
  const plane = (w, d, m, x, y, z) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; scene.add(p); return p; };
  plane(600, 600, M(0xffffff, { map: grass }), 0, 0, 0);
  plane(300, 120, M(0xffffff, { map: dark }), 0, 0.02, 106);
  const rep = (t, x, z) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, z); return c; };
  plane(5, 110, M(0xffffff, { map: rep(dirt, 2, 40) }), 0, 0.04, 97);
  plane(30, 4.5, M(0xffffff, { map: rep(dirt, 12, 2) }), 57, 0.04, 20);
  const circ = new THREE.Mesh(new THREE.CircleGeometry(13, 48), M(0xffffff, { map: rep(cobble, 6, 6) })); circ.rotation.x = -Math.PI / 2; circ.position.y = 0.06; circ.receiveShadow = true; scene.add(circ);
  plane(5, 70, M(0xffffff, { map: rep(cobble, 1, 14) }), 0, 0.06, 4);
  plane(64, 4, M(0xffffff, { map: rep(cobble, 14, 1) }), 10, 0.06, 20);

  // ---------- construções ----------
  const win = GLOW(), wood = M(0x3a2a1e), stoneM = M(0x6a6a6e);
  const lightsMax = { forja: 0xff8a3a, mercado: 0xffc070, taverna: 0xffb050, guilda: 0xffd890 };
  for (const b of init.buildings) {
    const g = new THREE.Group(), ang = Math.atan2(-b.x, -b.z), q = Math.round(ang / (Math.PI / 2)), ry = q * Math.PI / 2;
    g.position.set(b.x, 0, b.z); g.rotation.y = ry;
    const wallM = M(b.wall), roofM = M(b.roof, { roughness: 0.75 });
    g.add(mesh(BOX(b.w + 0.3, 1, b.d + 0.3), stoneM, 0, 0.5, 0), mesh(BOX(b.w, b.h, b.d), wallM, 0, b.h / 2 + 0.5, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(BOX(0.35, b.h, 0.35), wood, sx * b.w / 2, b.h / 2 + 0.5, sz * b.d / 2));
    g.add(mesh(BOX(b.w + 0.2, 0.28, b.d + 0.2), wood, 0, b.h + 0.4, 0), mesh(BOX(b.w + 0.2, 0.22, b.d + 0.2), wood, 0, b.h * 0.55, 0));
    const rh = b.h * 0.6, geo = new THREE.ConeGeometry(1, rh, 4); geo.rotateY(Math.PI / 4);
    const roof = mesh(geo, roofM, 0, b.h + 0.5 + rh / 2, 0); roof.scale.set((b.w + 1.8) / 1.4142, 1, (b.d + 1.8) / 1.4142); g.add(roof);
    g.add(mesh(BOX(0.9, 2.4, 0.9), stoneM, b.w * 0.28, b.h + rh * 0.55 + 0.5, -b.d * 0.2));
    g.add(mesh(BOX(1.5, 2.3, 0.15), wood, 0, 1.65, b.d / 2 + 0.05), mesh(BOX(2.2, 0.3, 0.9), stoneM, 0, 0.15, b.d / 2 + 0.6));
    const wy = b.h * 0.62 + 0.5;
    for (const x of [-b.w * 0.28, b.w * 0.28]) g.add(mesh(BOX(0.9, 0.9, 0.12), win, x, wy, b.d / 2 + 0.03, false));
    for (const s of [-1, 1]) g.add(mesh(BOX(0.12, 0.9, 0.9), win, s * (b.w / 2 + 0.03), wy, 0, false));
    if (b.label) { const L = new Label(true); L.set(b.label, '', 0, 0, '#ffd890', false); L.sp.position.set(0, b.h + rh + 2.6, b.d / 2); g.add(L.sp); }
    if (lightsMax[b.id]) { const l = new THREE.PointLight(lightsMax[b.id], 14, 20, 1.6); l.position.set(0, 2.6, b.d / 2 + 1.6); g.add(l); W.townLights.push(l); }
    if (b.id === 'forja') { const e = mesh(BOX(1.2, 0.7, 1.2), GLOW(0xff5a1a, 2), b.w / 2 + 2, 0.4, 2.5, false); g.add(e); g.add(mesh(BOX(1, 0.5, 0.6), M(0x2a2a2e, { metalness: 0.7 }), b.w / 2 + 3.2, 0.9, 0.4)); }
    scene.add(g);
    const odd = Math.abs(q) % 2 === 1; addBox(b.x, b.z, (odd ? b.d : b.w) + 0.3, (odd ? b.w : b.d) + 0.3);
  }

  // ---------- castelo ----------
  { const c = init.castle, g = new THREE.Group(), sm = M(0x77767c), rm = M(0x2e4a78); g.position.set(c.x, 0, c.z);
    g.add(mesh(BOX(c.w, c.h, c.d), sm, 0, c.h / 2, 0));
    for (const sx of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(5, 5.5, c.h + 10, 14), sm, sx * (c.w / 2), (c.h + 10) / 2, 0)); const cone = mesh(new THREE.ConeGeometry(6.4, 12, 14), rm, sx * (c.w / 2), c.h + 10 + 6, 0); g.add(cone); }
    g.add(mesh(new THREE.CylinderGeometry(6, 6.5, c.h + 18, 14), sm, 0, (c.h + 18) / 2, -2), mesh(new THREE.ConeGeometry(7.6, 15, 14), rm, 0, c.h + 18 + 7.5, -2));
    for (let i = -10; i <= 10; i++) g.add(mesh(BOX(1.8, 1.8, 1.8), sm, i * 2.4, c.h + 0.9, c.d / 2 - 0.9));
    g.add(mesh(BOX(7, 11, 0.6), M(0x2a1e16), 0, 5.5, c.d / 2 + 0.2));
    for (let i = 0; i < 9; i++) g.add(mesh(BOX(1.2, 2.4, 0.3), win, -16 + i * 4, c.h * 0.6, c.d / 2 + 0.1, false));
    for (const sx of [-6, 6]) { const bn = mesh(BOX(2.4, 7, 0.1), M(0x8a2a2a), sx, 17, c.d / 2 + 0.3); g.add(bn); }
    scene.add(g); addBox(c.x, c.z, c.w + 10, c.d + 4);
  }

  // ---------- muralhas ----------
  { const wm = M(0x7e7c80), mer = new THREE.InstancedMesh(BOX(1.6, 1.4, 2.2), wm, 400); let n = 0; const o = new THREE.Object3D();
    for (const w of init.walls) {
      scene.add(mesh(BOX(w.w, 7, w.d), wm, w.x, 3.5, w.z)); addBox(w.x, w.z, w.w, w.d);
      const horiz = w.w > w.d, len = horiz ? w.w : w.d;
      for (let t = -len / 2 + 1; t < len / 2 && n < 400; t += 3) { o.position.set(horiz ? w.x + t : w.x, 7.7, horiz ? w.z : w.z + t); o.rotation.y = horiz ? 0 : Math.PI / 2; o.updateMatrix(); mer.setMatrixAt(n++, o.matrix); }
    }
    mer.count = n; mer.castShadow = true; scene.add(mer);
    for (const [x, z] of init.towers) { scene.add(mesh(new THREE.CylinderGeometry(3, 3.3, 11, 12), wm, x, 5.5, z), mesh(new THREE.ConeGeometry(4, 5, 12), M(0x2e4a78), x, 13.5, z)); addCircle(x, z, 3.2); }
  }

  // ---------- fonte, lampiões, barracas ----------
  { const f = new THREE.Group(); f.position.set(0, 0, 0);
    f.add(mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.9, 24), stoneM, 0, 0.45, 0));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.1, 24), new THREE.MeshStandardMaterial({ color: 0x3a7ab0, emissive: 0x1a4a7a, emissiveIntensity: 0.7, roughness: 0.1, transparent: true, opacity: 0.85 })); water.position.y = 0.88; f.add(water);
    f.add(mesh(new THREE.CylinderGeometry(0.5, 0.7, 3, 10), stoneM, 0, 2, 0), mesh(new THREE.SphereGeometry(0.8, 12, 10), stoneM, 0, 3.7, 0), mesh(new THREE.CylinderGeometry(1.5, 1.2, 0.3, 14), stoneM, 0, 2.4, 0));
    scene.add(f); addCircle(0, 0, 3.9); W.upd.push((dt, t) => { water.material.emissiveIntensity = 0.6 + Math.sin(t * 2) * 0.15; });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.4, x = Math.cos(a) * 11.5, z = Math.sin(a) * 11.5;
      scene.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 3.4, 8), M(0x222226), x, 1.7, z), mesh(BOX(0.5, 0.6, 0.5), GLOW(0xffc060, 2), x, 3.6, z, false)); addCircle(x, z, 0.25); }
    for (const [x, z, c] of [[-8, 7, 0xb5413a], [8, 7, 0x3b7bb5]]) {
      const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = Math.atan2(-x, -z) * 0 + (x < 0 ? 0.4 : -0.4);
      s.add(mesh(BOX(3.2, 1, 1.4), wood, 0, 0.5, 0), mesh(BOX(0.15, 2.6, 0.15), wood, -1.5, 1.3, -0.6), mesh(BOX(0.15, 2.6, 0.15), wood, 1.5, 1.3, -0.6));
      const aw = mesh(BOX(3.6, 0.12, 2.2), M(c), 0, 2.7, -0.2); aw.rotation.x = 0.25; s.add(aw);
      for (let k = 0; k < 4; k++) s.add(mesh(new THREE.SphereGeometry(0.2, 8, 6), M([0xc03030, 0xe0b030, 0x60a040, 0xd07020][k]), -1.1 + k * 0.75, 1.2, 0.1));
      scene.add(s); addBox(x, z, 3.4, 1.8);
    }
  }

  // ---------- floresta, pedras, flores ----------
  { const spots = [];
    for (let i = 0; i < 650; i++) { const x = -140 + R() * 280, z = 46 + R() * 100; if (Math.abs(x) < 4.2 || (Math.abs(z - 38) < 8 && Math.abs(x) < 8)) continue; spots.push([x, z, 0.8 + R() * 0.9]); }
    for (let i = 0; i < 260; i++) { const x = -140 + R() * 280, z = -100 + R() * 146; if (Math.abs(x) < 50 && z > -50 && z < 50) continue; if (z < -60 && Math.abs(x) < 36) continue; if (x > 44 && x < 82 && z > 8 && z < 34) continue; spots.push([x, z, 0.7 + R() * 0.8]); }
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 6), M(0x4a3422), spots.length);
    const cones = [[2.2, 3.2, 3.0], [1.7, 2.9, 4.5], [1.15, 2.5, 5.8]].map(([r, h, y]) => ({ y, m: new THREE.InstancedMesh(new THREE.ConeGeometry(r, h, 7), M(0xffffff), spots.length) }));
    const o = new THREE.Object3D(), col = new THREE.Color();
    spots.forEach(([x, z, s], i) => {
      o.rotation.y = R() * 6; o.scale.setScalar(s); o.position.set(x, 1.2 * s, z); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
      col.setHSL(0.3 + R() * 0.08, 0.45, 0.16 + R() * 0.1);
      for (const c of cones) { o.position.set(x, c.y * s, z); o.updateMatrix(); c.m.setMatrixAt(i, o.matrix); c.m.setColorAt(i, col); }
      addCircle(x, z, 0.55 * s, true);
    });
    trunk.castShadow = true; scene.add(trunk); for (const c of cones) { c.m.castShadow = true; scene.add(c.m); }
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M(0x777780), 90); let rn = 0;
    for (let i = 0; i < 90; i++) { const x = -135 + R() * 270, z = -95 + R() * 240; if (Math.abs(x) < 46 && Math.abs(z) < 46) continue; const s = 0.4 + R() * 1.1; o.position.set(x, s * 0.4, z); o.scale.set(s, s * 0.7, s); o.rotation.set(R(), R() * 6, R()); o.updateMatrix(); rocks.setMatrixAt(rn++, o.matrix); if (s > 0.9) addCircle(x, z, s * 0.8, true); }
    rocks.count = rn; rocks.castShadow = true; scene.add(rocks);
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 5), M(0xffffff), 700), fc = [0xf0e060, 0xe05a8a, 0xffffff, 0x8a8aef, 0xef8a3a];
    for (let i = 0; i < 700; i++) { o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.position.set(-60 + R() * 120, 0.2, -50 + R() * 140); if (Math.abs(o.position.x) < 44 && Math.abs(o.position.z) < 44) o.position.x += 90; o.updateMatrix(); fl.setMatrixAt(i, o.matrix); fl.setColorAt(i, col.setHex(fc[i % 5])); }
    scene.add(fl);
    const gr = new THREE.InstancedMesh(new THREE.ConeGeometry(0.1, 0.7, 4), M(0x5a9a40), 900);
    for (let i = 0; i < 900; i++) { o.rotation.set(0, R() * 3, 0); o.scale.set(1, 0.6 + R() * 0.8, 1); o.position.set(-100 + R() * 200, 0.3, -60 + R() * 200); o.updateMatrix(); gr.setMatrixAt(i, o.matrix); }
    scene.add(gr);
  }

  // ---------- vaga-lumes ----------
  { const n = 180, pos = new Float32Array(n * 3), base = [];
    for (let i = 0; i < n; i++) { const x = -90 + R() * 180, z = 40 + R() * 100, y = 0.8 + R() * 3; base.push([x, y, z, R() * 6]); pos.set([x, y, z], i * 3); }
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), rg = g.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, '#fff'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 32, 32);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.5, color: 0xdfff7a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
    W.upd.push((dt, t) => { const a = geo.attributes.position; for (let i = 0; i < n; i++) { const b = base[i]; a.setXYZ(i, b[0] + Math.sin(t * 0.4 + b[3]) * 1.5, b[1] + Math.sin(t * 0.9 + b[3] * 2) * 0.5, b[2] + Math.cos(t * 0.3 + b[3]) * 1.5); } a.needsUpdate = true; });
  }

  // ---------- portais ----------
  const portalMats = [];
  function arch(x, z, ry, color, bucket) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; const sm = M(0x55545c);
    for (const s of [-1, 1]) { g.add(mesh(BOX(1.4, 7, 1.4), sm, s * 2.7, 3.5, 0), mesh(BOX(1.8, 0.6, 1.8), sm, s * 2.7, 0.3, 0)); }
    g.add(mesh(BOX(7.4, 1.3, 1.5), sm, 0, 7.4, 0), mesh(BOX(2.4, 0.9, 1.5), sm, 0, 8.5, 0));
    const pm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }); portalMats.push(pm);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(4, 6.8), pm); p.position.y = 3.4; g.add(p);
    const l = new THREE.PointLight(color, 10, 14, 1.5); l.position.set(0, 3.5, 1.5); g.add(l); W.torches.push({ l, base: 10 }); bucket.push(l);
    scene.add(g);
    const c = Math.cos(ry), s = Math.sin(ry); for (const o of [-2.7, 2.7]) addCircle(x + o * c, z - o * s, 0.95);
  }
  arch(init.portals.in.x + 2, init.portals.in.z, -Math.PI / 2, 0x8a5aff, W.townLights);
  W.upd.push((dt, t) => { portalMats.forEach((m, i) => { m.opacity = 0.45 + Math.sin(t * 3 + i) * 0.15; }); });

  // ---------- masmorra ----------
  { const cx = 300, cz = 300, sm = M(0x3a3842), g = new THREE.Group(); scene.add(g);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), M(0xffffff, { map: rep(stone, 28, 28) })); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0.02, cz); fl.receiveShadow = true; g.add(fl);
    for (const [x, z, w, d] of [[cx, cz - 53, 110, 3], [cx, cz + 53, 110, 3], [cx - 53, cz, 3, 110], [cx + 53, cz, 3, 110]]) g.add(mesh(BOX(w, 12, d), sm, x, 6, z));
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, x = cx + Math.cos(a) * 30, z = cz + Math.sin(a) * 30; g.add(mesh(new THREE.CylinderGeometry(1, 1.2, 11, 10), sm, x, 5.5, z)); addCircle(x, z, 1.2);
      if (i % 2 === 0) { g.add(mesh(BOX(0.5, 0.5, 0.5), GLOW(0xff7a2a, 2.2), x, 3.2, z + (z > cz ? -1.4 : 1.4), false)); if (i % 4 === 0) { const l = new THREE.PointLight(0xff7a2a, 12, 26, 1.5); l.position.set(x, 3.6, z + (z > cz ? -1.8 : 1.8)); g.add(l); W.torches.push({ l, base: 12 }); W.dungeonLights.push(l); } } }
    const rune = new THREE.Mesh(new THREE.RingGeometry(10, 11, 40), new THREE.MeshBasicMaterial({ color: 0x9a4aff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); rune.rotation.x = -Math.PI / 2; rune.position.set(cx, 0.06, cz + 30); g.add(rune);
    g.add(mesh(BOX(4, 0.8, 4), sm, cx, 0.4, cz + 44), mesh(BOX(3, 4, 1), sm, cx, 2.8, cz + 46));
    for (let i = 0; i < 24; i++) { const s = 0.3 + R() * 0.7; const rk = mesh(new THREE.DodecahedronGeometry(s, 0), sm, cx - 48 + R() * 96, s * 0.4, cz - 48 + R() * 96); g.add(rk); }
    arch(cx, cz - 30, 0, 0x5affb0, W.dungeonLights);
  }
  W.setZone = zone => {
    const d = zone === 'dungeon';
    W.townLights.forEach(l => { l.visible = !d; }); W.dungeonLights.forEach(l => { l.visible = d; });
    W.sky.visible = !d; W.sun.intensity = d ? 0.15 : 2.0; W.hemi.intensity = d ? 0.35 : 0.85; W.hemi.color.set(d ? 0x7a6aaa : 0xffd8b0);
    scene.fog.color.set(d ? 0x120a1c : 0xc3a0a0); scene.fog.near = d ? 10 : 70; scene.fog.far = d ? 90 : 280; scene.background = d ? new THREE.Color(0x120a1c) : null;
  };
  W.update = (dt, t, f, cam) => {
    W.sun.position.set(f.x + 55, 60, f.z + 30); W.sun.target.position.set(f.x, 0, f.z); W.sky.position.copy(cam.position);
    W.upd.forEach(u => u(dt, t)); W.torches.forEach((o, i) => { o.l.intensity = o.base * (0.85 + Math.sin(t * 9 + i * 2) * 0.1 + Math.sin(t * 23 + i) * 0.05); });
  };
  return W;
}
