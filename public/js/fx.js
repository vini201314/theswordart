import * as THREE from 'three';

const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide };

export class Fx {
  constructor(scene) { this.scene = scene; this.list = []; }
  add(obj, life, upd) { this.scene.add(obj); this.list.push({ obj, life, max: life, upd }); return obj; }

  ring(x, z, color, radius, life = 0.5) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 40), new THREE.MeshBasicMaterial({ color, opacity: 0.9, ...ADD }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.15, z);
    this.add(m, life, (o, k) => { o.scale.setScalar(0.3 + radius * (1 - (1 - k) * (1 - k))); o.material.opacity = 0.9 * (1 - k); });
  }
  slash(x, y, z, ry, c) {
    const g = new THREE.Group(); g.position.set(x, y + 1.1, z); g.rotation.y = ry;
    let geo;
    if (c === 1) { geo = new THREE.RingGeometry(1.0, 1.7, 28, 1, Math.PI / 2 - 1.1, 2.2); geo.rotateX(Math.PI / 2); }
    else if (c === 2) geo = new THREE.RingGeometry(1.1, 2.1, 28, 1, Math.PI / 2 - 1.2, 2.4);
    else geo = new THREE.RingGeometry(1.0, 1.6, 24, 1, -0.9, 1.8);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c === 2 ? 0xffe9a8 : 0xbfe6ff, opacity: 0.85, ...ADD }));
    m.position.z = 1.2; if (c === 0) m.rotation.z = 0.7;
    g.add(m);
    this.add(g, 0.22, (o, k) => { m.material.opacity = 0.85 * (1 - k); g.scale.setScalar(1 + k * 0.25); });
  }
  thrust(x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 7), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, opacity: 0.8, ...ADD }));
    m.position.set(x + Math.sin(ry) * 3.8, y + 1.1, z + Math.cos(ry) * 3.8); m.rotation.y = ry;
    this.add(m, 0.3, (o, k) => { o.material.opacity = 0.8 * (1 - k); o.scale.x = 1 - k * 0.7; o.scale.y = 1 - k * 0.7; });
  }
  burst(x, y, z, color, n = 16, up = 2.5) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color, opacity: 1, ...ADD }));
      const a = Math.random() * 6.28, r = Math.random() * 0.9;
      m.position.set(x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r);
      const v = 1 + Math.random() * up;
      this.add(m, 0.9 + Math.random() * 0.4, (o, k, dt) => { o.position.y += v * dt; o.material.opacity = 1 - k; });
    }
  }
  pillar(x, z, color) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color, opacity: 0.6, ...ADD }));
    m.position.set(x, 4.5, z);
    this.add(m, 1.1, (o, k) => { o.material.opacity = 0.6 * (1 - k); o.scale.set(1 - k * 0.4, 1, 1 - k * 0.4); });
  }
  text(x, y, z, str, color = '#fff', size = 1) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
    g.font = '900 54px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#000'; g.strokeText(str, 128, 62); g.fillStyle = color; g.fillText(str, 128, 62);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    s.scale.set(1.9 * size, 0.71 * size, 1); s.position.set(x + (Math.random() - 0.5) * 0.6, y, z); s.renderOrder = 10;
    this.add(s, 1.0, (o, k, dt) => { o.position.y += dt * 1.6; o.material.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; });
    s.userData.dispose = () => { t.dispose(); s.material.dispose(); };
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]; f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.obj);
        f.obj.traverse(o => { if (o.userData.dispose) o.userData.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material && !o.isSprite) o.material.dispose(); });
        this.list.splice(i, 1);
      } else f.upd(f.obj, 1 - f.life / f.max, dt);
    }
  }
}
