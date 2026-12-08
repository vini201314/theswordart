import * as THREE from 'three';
import { audio } from './audio.js';
import { startEmbers } from './title.js';
import { humanoid, wolf, slime, pose, Label, TUNICS } from './models.js';
import { buildWorld } from './world.js';
import { Fx } from './fx.js';
import { UI } from './ui.js';

const $ = s => document.querySelector(s);
const clock = () => performance.now() / 1000;
const stopEmbers = startEmbers();
if (matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');

// =============== Tela inicial ===============
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignora */ } } };
let token = store.get('eo.token');
if (!token) { token = (crypto.randomUUID ? crypto.randomUUID() : 't' + Math.random().toString(36).slice(2) + Date.now().toString(36)); store.set('eo.token', token); }
const savedName = store.get('eo.name');
let col = +(store.get('eo.col') || 0);
const nick = $('#nick'), errEl = $('#err');
const sw = $('#swatches');
TUNICS.forEach((c, i) => { const b = document.createElement('button'); b.style.background = '#' + c.toString(16).padStart(6, '0'); b.setAttribute('aria-label', 'Cor ' + (i + 1)); b.onclick = () => { col = i; [...sw.children].forEach((x, j) => x.classList.toggle('on', j === i)); }; sw.appendChild(b); });
sw.children[col].classList.add('on');
if (savedName) { nick.value = savedName; nick.disabled = true; sw.style.display = 'none'; $('#saved').hidden = false; $('#saved').textContent = 'Seu herói está salvo neste navegador. Continue de onde parou.'; }
const showErr = t => { errEl.textContent = t; };

$('#open-settings').onclick = () => $('#settings').classList.remove('hidden');
$('#open-about').onclick = () => $('#about').classList.remove('hidden');
document.querySelectorAll('.win .x').forEach(x => { x.onclick = () => { x.closest('.win').classList.add('hidden'); if (x.closest('#dialog')) UI.dlg = null; }; });

const G = { on: false, renderer: null, scene: null, camera: null, world: null, fx: null, socket: null, id: null };
UI.loadSettings(s => { audio.set(s.music, s.vol / 100); applyGfx(); });

function applyGfx() {
  const s = UI.settings, r = G.renderer; if (!r) return;
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * +s.q);
  if (r.shadowMap.enabled !== s.shadow) { r.shadowMap.enabled = s.shadow; G.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
  G.world.sun.castShadow = s.shadow; resize();
}
function resize() { if (!G.renderer) return; G.renderer.setSize(innerWidth, innerHeight, false); G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

$('#play').onclick = () => {
  const name = savedName || nick.value.trim();
  if (!savedName && !/^[\p{L}\p{N}][\p{L}\p{N} _-]{2,15}$/u.test(name)) return showErr('Nome inválido: use de 3 a 16 letras ou números.');
  showErr(''); audio.start(); $('#play').disabled = true;
  const socket = io({ transports: ['websocket', 'polling'] }); G.socket = socket;
  socket.on('connect', () => { if (!G.on) socket.emit('join', { name, token, col }); });
  socket.on('connect_error', () => { if (!G.on) { showErr('Não foi possível conectar ao servidor.'); $('#play').disabled = false; socket.disconnect(); } });
  socket.on('err', t => { showErr(t); $('#play').disabled = false; if (!G.on) socket.disconnect(); else { UI.toast(t); setTimeout(() => location.reload(), 2000); } });
  socket.on('init', init => { try { startGame(init); } catch (e) { console.error(e); showErr('Erro ao iniciar o mundo 3D: ' + e.message); $('#play').disabled = false; socket.disconnect(); } });
};

// =============== Jogo ===============
let L, selfEnt, world, fx, camera, renderer, scene, init, myId;
const players = new Map(), mobs = new Map(), npcEnts = [];
const keys = new Set(); const joy = { x: 0, y: 0, mag: 0 };
let yaw = 0, pitch = 0.38, camDist = 9, attackHeld = false, touchBlock = false, wantJump = false, T = 0, zone = '', lastSend = 0, lastSent = '';
const inDungeon = () => L.x > 200;

function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
function mkEnt(model, labelBig = false) {
  const root = new THREE.Group(); root.add(model.g);
  const label = new Label(labelBig); label.sp.position.y = model.top + 0.45; root.add(label.sp);
  scene.add(root);
  return { root, model, label, x: 0, y: 0, z: 0, ry: 0, tx: 0, tz: 0, ty: 0, tr: 0, a: 'idle', atkT: -9, atkC: 0, atkDur: 0.35, hurtT: -9, dead: 0, deadT: 0, t: Math.random() * 10 };
}
function mkPlayer(i, name, c) {
  const hair = [0x3a2a1c, 0x1c1410, 0x8a5a2a, 0xc9a050, 0x6a2a1a][hash(name) % 5], skin = [0xe3b98f, 0xc89868, 0x8a5a3a, 0xf0cfaa][hash(name + 'x') % 4];
  return mkEnt(humanoid({ tunic: TUNICS[c % 6] || TUNICS[0], hair, skin }));
}
function mkMob(type) {
  if (type === 'slime') return mkEnt(slime());
  if (type === 'wolf') return mkEnt(wolf());
  if (type === 'skeleton') return mkEnt(humanoid({ bone: true, skin: 0xe6e0cc, tunic: 0xb8b09a, pants: 0xa8a088, hair: 0xe6e0cc }));
  return mkEnt(humanoid({ skin: 0x5a9a3a, tunic: 0x6a2a2a, pants: 0x3a2a1a, hair: 0x2a3a1a, scale: 1.7, weapon: 'club', crown: true }), true);
}
function stepEnt(e, dt, snap) {
  if (snap) { e.x = e.tx; e.z = e.tz; e.y = e.ty; e.ry = e.tr; }
  else {
    const k = Math.min(1, dt * 12); e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k; e.y += (e.ty - e.y) * k;
    const d = Math.atan2(Math.sin(e.tr - e.ry), Math.cos(e.tr - e.ry)); e.ry += d * Math.min(1, dt * 14);
  }
  e.root.position.set(e.x, e.y, e.z); e.root.rotation.y = e.ry;
  const n = clock(), ad = n - e.atkT;
  if (e.deadFlag) e.dead = Math.min(1, e.dead + dt * 1.8); else e.dead = Math.max(0, e.dead - dt * 3);
  const st = { a: e.a, flash: Math.max(0, 1 - (n - e.hurtT) / 0.25), hurt: Math.max(0, 1 - (n - e.hurtT) / 0.3), dead: e.dead };
  if (ad < e.atkDur) st.atk = { c: e.atkC, u: ad / e.atkDur };
  pose(e.model, st, T + e.t);
}

function startGame(data) {
  init = data; myId = data.id; G.id = myId;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#game'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { throw new Error('seu navegador não suporta WebGL.'); }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.enabled = false;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(60, 1, 0.1, 700);
  Object.assign(G, { renderer, scene, camera });
  world = buildWorld(scene, init); fx = new Fx(scene); G.world = world; G.fx = fx;
  applyGfx();

  for (const n of init.npcs) {
    const hs = hash(n.id), m = humanoid({ tunic: n.color, hair: [0x3a2a1c, 0x1c1410, 0xb8b8b8, 0x8a5a2a][hs % 4], skin: [0xe3b98f, 0xc89868, 0xf0cfaa][hs % 3], weapon: n.role === 'guard' ? 'sword' : 'none' });
    const e = mkEnt(m); const role = { smith: 'Ferreiro', merchant: 'Comerciante', quest: 'Missões', guard: 'Guarda', villager: '' }[n.role];
    e.label.set(n.name, role ? `· ${role}` : '', 0, 0, '#ffd890', false);
    e.tx = e.x = n.x; e.tz = e.z = n.z; e.tr = e.ry = Math.atan2(-n.x, -n.z); e.npc = n; e.t = hs % 10; npcEnts.push(e); stepEnt(e, 0, true);
  }
  L = { x: init.x, z: init.z, y: 0, vy: 0, ry: Math.PI, a: 'idle', dead: false, blocking: false, atkReady: 0, lastAtk: -9, combo: 0, dash: 0 };
  selfEnt = mkPlayer(myId, init.me.name, init.me.col); selfEnt.tx = L.x; selfEnt.tz = L.z; stepEnt(selfEnt, 0, true);
  yaw = 0; UI.setup(G.socket, init, init.me); UI.setScope('g'); UI.chat({ s: 'sys', t: 'Bem-vindo a Eternal Online. Converse com Ser Aldren na praça da Guilda para pegar sua primeira missão.' });
  bindNet(G.socket); bindInput();
  world.setZone('world');
  $('#title').classList.add('hidden'); stopEmbers(); G.on = true; resize();
  requestAnimationFrame(frame);
}

// =============== Rede ===============
function bindNet(socket) {
  socket.on('me', m => { const up = m.lvl > UI.me.lvl; UI.setMe(m); if (up) audio.sfx('level'); });
  socket.on('toast', t => UI.toast(t));
  socket.on('chat', m => UI.chat(m));
  socket.on('leave', id => { const e = players.get(id); if (e) { dispose(e); players.delete(id); } });
  socket.on('tp', p => { L.x = p.x; L.z = p.z; L.y = 0; L.vy = 0; L.dead = false; selfEnt.deadFlag = false; $('#death').classList.add('hidden'); selfEnt.tx = p.x; selfEnt.tz = p.z; sendMove(true); });
  socket.on('disconnect', () => { UI.toast('Conexão perdida. Recarregando...'); setTimeout(() => location.reload(), 2500); });
  socket.on('state', s => {
    const seen = new Set();
    for (const p of s.p) {
      if (p.i === myId) {
        UI.hp = p.h; UI.mh = p.mh; selfEnt.label.set(p.n, 'Nv.' + p.l, p.h, p.mh);
        if (p.d && !L.dead) { L.dead = true; selfEnt.deadFlag = true; $('#death').classList.remove('hidden'); UI.closeAll(); }
        if (!p.d && L.dead) { L.dead = false; selfEnt.deadFlag = false; $('#death').classList.add('hidden'); }
        continue;
      }
      seen.add(p.i); let e = players.get(p.i);
      if (!e) { e = mkPlayer(p.i, p.n, p.c); players.set(p.i, e); e.tx = e.x = p.x; e.tz = e.z = p.z; }
      e.tx = p.x; e.tz = p.z; e.ty = p.y; e.tr = p.r; e.a = p.a; e.deadFlag = !!p.d; e.label.set(p.n, 'Nv.' + p.l, p.h, p.mh);
    }
    for (const [id, e] of players) if (!seen.has(id)) { dispose(e); players.delete(id); }
    for (const m of s.m) {
      let e = mobs.get(m.i);
      if (!e) { e = mkMob(m.t); e.type = m.t; mobs.set(m.i, e); e.tx = e.x = m.x; e.tz = e.z = m.z; }
      const T0 = init.monsterTypes[m.t];
      e.tx = m.x; e.tz = m.z; e.tr = m.r; e.a = m.a === 'walk' ? 'walk' : 'idle'; e.mx = m.x; e.mz = m.z; e.alive = !m.d;
      if (m.d) { if (!e.deadFlag) { e.deadFlag = true; e.deadT = 0; } } else if (e.deadFlag) { e.deadFlag = false; e.root.visible = true; e.x = e.tx; e.z = e.tz; }
      if (m.a === 'atk' && clock() - e.atkT > 0.7) { e.atkT = clock(); e.atkC = 0; e.atkDur = 0.4; }
      e.label.sp.visible = !m.d; e.label.set(T0.name, 'Nv.' + T0.lvl, m.h, m.mh, '#ff9a8a', m.h < m.mh);
    }
  });
  socket.on('hit', h => {
    if (h.k === 'm') { const e = mobs.get(h.id); if (!e) return; e.hurtT = clock(); fx.text(e.x, e.model.top + 0.3, e.z, String(h.d), h.c ? '#ffd24a' : '#ffffff', h.c ? 1.4 : 1); fx.burst(e.x, 1, e.z, 0xff5040, 4, 2); audio.sfx('hit'); }
    else { const e = h.id === myId ? selfEnt : players.get(h.id); if (!e) return; e.hurtT = clock(); fx.text(e.x, 2.7, e.z, (h.b ? '🛡 ' : '') + h.d, h.id === myId ? '#ff6a5a' : '#ffb0a0'); if (h.id === myId) audio.sfx('hurt'); }
  });
  socket.on('fx', f => {
    const e = f.id === myId ? selfEnt : players.get(f.id); if (!e) return;
    const pos = f.id === myId ? L : e, n = clock();
    if (f.t === 'atk') { if (f.id !== myId) { e.atkT = n; e.atkC = f.c; e.atkDur = f.c === 2 ? 0.5 : 0.34; fx.slash(e.x, 0, e.z, e.ry, f.c); } }
    else if (f.t === 'spin') { e.atkT = n; e.atkC = 3; e.atkDur = 0.5; fx.ring(pos.x, pos.z, 0x9fd8ff, 5.2, 0.5); fx.burst(pos.x, 1, pos.z, 0x9fd8ff, 14, 3); audio.sfx('swing'); }
    else if (f.t === 'thrust') { e.atkT = n; e.atkC = 4; e.atkDur = 0.35; fx.thrust(pos.x, 0, pos.z, f.id === myId ? L.ry : e.ry); if (f.id === myId) L.dash = 0.15; audio.sfx('swing'); }
    else if (f.t === 'heal') { fx.burst(pos.x, 0, pos.z, 0x6aff8a, 18); fx.ring(pos.x, pos.z, 0x6aff8a, 2, 0.7); audio.sfx('magic'); }
    else if (f.t === 'mana') { fx.burst(pos.x, 0, pos.z, 0x6ab0ff, 18); audio.sfx('magic'); }
    else if (f.t === 'lvl') { fx.pillar(pos.x, pos.z, 0xffd24a); fx.ring(pos.x, pos.z, 0xffd24a, 4, 1); fx.text(pos.x, 3.2, pos.z, 'NÍVEL!', '#ffd24a', 1.6); }
    else if (f.t === 'portal') { fx.burst(pos.x, 0, pos.z, 0xa07aff, 30, 4); fx.ring(pos.x, pos.z, 0xa07aff, 4, 0.8); }
  });
}
function dispose(e) { scene.remove(e.root); e.label.dispose(); }
function sendMove(force) {
  const t = performance.now(), s = `${L.x.toFixed(2)},${L.z.toFixed(2)},${L.y.toFixed(2)},${L.ry.toFixed(2)},${L.a}`;
  if (!force && ((t - lastSend < 66) || (s === lastSent && t - lastSend < 500))) return;
  lastSend = t; lastSent = s; G.socket.emit('move', { x: L.x, y: L.y, z: L.z, ry: L.ry, a: L.a });
}

// =============== Entrada ===============
function bindInput() {
  const chatin = $('#chatin'), canvas = $('#game');
  const typing = () => document.activeElement === chatin;
  addEventListener('keydown', e => {
    if (!G.on) return;
    if (typing()) { if (e.code === 'Escape') chatin.blur(); return; }
    if (['INPUT', 'SELECT'].includes(document.activeElement.tagName) && e.code !== 'Escape') return;
    if (e.code === 'Enter') { e.preventDefault(); chatin.focus(); return; }
    if (e.code === 'Space') { e.preventDefault(); wantJump = true; }
    if (e.repeat) return;
    if (e.code === 'KeyI') UI.toggle('inv'); else if (e.code === 'KeyJ') UI.toggle('quests'); else if (e.code === 'KeyE') interact();
    else if (/^Digit[1-5]$/.test(e.code)) UI.slot(e.code[5]);
    else if (e.code === 'Escape') { if (UI.anyOpen()) UI.closeAll(); else UI.toggle('settings'); }
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); attackHeld = false; });
  chatin.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const t = chatin.value.trim(); if (t) G.socket.emit('chat', { t, s: UI.scope }); chatin.value = ''; chatin.blur(); e.stopPropagation(); }
  });
  document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => UI.setScope(b.dataset.s); });
  document.querySelectorAll('#icons [data-panel]').forEach(b => { b.onclick = () => UI.toggle(b.dataset.panel); });
  $('#btn-settings').onclick = () => UI.toggle('settings');

  // câmera e ataque (mouse / toque)
  let drag = null;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') { if (e.button === 0) attackHeld = true; else if (e.button === 2) drag = e.pointerId; }
    else if (drag === null) drag = e.pointerId;
    if (drag === e.pointerId) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => { if (drag === e.pointerId) { yaw -= e.movementX * 0.005; pitch = Math.max(-0.05, Math.min(1.25, pitch + e.movementY * 0.004)); } });
  const up = e => { if (e.pointerType === 'mouse' && e.button === 0) attackHeld = false; if (drag === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { camDist = Math.max(4, Math.min(16, camDist + e.deltaY * 0.01)); e.preventDefault(); }, { passive: false });

  // controles de toque
  const stick = $('#stick'), knob = stick.querySelector('i'); let sid = null;
  const sm = e => { const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy), max = r.width / 2; if (m > max) { dx = dx / m * max; dy = dy / m * max; } joy.x = dx / max; joy.y = dy / max; joy.mag = Math.hypot(joy.x, joy.y); knob.style.transform = `translate(${dx}px,${dy}px)`; };
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(sid); sm(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) sm(e); });
  const se = e => { if (e.pointerId === sid) { sid = null; joy.x = joy.y = joy.mag = 0; knob.style.transform = ''; } };
  stick.addEventListener('pointerup', se); stick.addEventListener('pointercancel', se);
  const hold = (sel, on, off) => { const b = $(sel); b.addEventListener('pointerdown', e => { e.preventDefault(); on(); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, off)); };
  hold('#t-atk', () => { attackHeld = true; }, () => { attackHeld = false; });
  hold('#t-block', () => { touchBlock = true; }, () => { touchBlock = false; });
  $('#t-jump').addEventListener('pointerdown', e => { e.preventDefault(); wantJump = true; });
  $('#t-use').addEventListener('pointerdown', e => { e.preventDefault(); interact(); });
  document.querySelectorAll('#tbtns .ts button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); UI.slot(b.dataset.k); }));
}

// =============== Lógica por frame ===============
function nearestMob(r) {
  let best = null, bd = r;
  for (const e of mobs.values()) { if (!e.alive) continue; const d = Math.hypot(e.x - L.x, e.z - L.z); if (d < bd) { bd = d; best = e; } }
  return best;
}
function attack() {
  const t = clock(); if (L.dead || t < L.atkReady) return;
  const m = nearestMob(5);
  if (m) L.ry = Math.atan2(m.x - L.x, m.z - L.z); else if (!L.moving) L.ry = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
  L.combo = (t - L.lastAtk < 1.1) ? (L.combo + 1) % 3 : 0; L.lastAtk = t; L.atkReady = t + (L.combo === 2 ? 0.65 : 0.42);
  selfEnt.atkT = t; selfEnt.atkC = L.combo; selfEnt.atkDur = L.combo === 2 ? 0.5 : 0.34;
  sendMove(true); G.socket.emit('attack'); audio.sfx('swing'); fx.slash(L.x, L.y, L.z, L.ry, L.combo);
}
function nearestInteract() {
  let best = null, bd = 3.6;
  for (const e of npcEnts) { const d = Math.hypot(e.x - L.x, e.z - L.z); if (d < bd) { bd = d; best = { npc: e.npc }; } }
  if (best) return best;
  const p = inDungeon() ? init.portals.out : init.portals.in;
  if (Math.hypot(p.x - L.x, p.z - L.z) < 4.5) return { portal: true };
  return null;
}
function interact() {
  if (!G.on || L.dead) return;
  if (UI.dlg) return UI.closeAll();
  const it = nearestInteract(); if (!it) return;
  if (it.npc) UI.openDialog(it.npc); else G.socket.emit('portal');
}
function zoneName() {
  if (L.x > 200) return 'Catacumbas de Vael';
  if (Math.abs(L.x) < 42 && L.z > -42 && L.z < 42) return 'Vila de Alvorada';
  if (L.z > 46) return L.z > 90 ? 'Floresta Sussurrante' : 'Estrada do Sul';
  if (L.z < -44) return 'Muralhas do Castelo';
  return 'Arredores de Alvorada';
}

function updateLocal(dt) {
  const n = clock();
  L.blocking = !L.dead && (keys.has('KeyF') || touchBlock) && n - selfEnt.atkT > selfEnt.atkDur;
  let ix = 0, iz = 0;
  if (!L.dead && document.activeElement !== $('#chatin')) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    ix += joy.x; iz -= joy.y;
  }
  const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const dx = -sy * iz + cy * ix, dz = -cy * iz - sy * ix;
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || joy.mag > 0.75;
  let speed = run ? 9.5 : 5.5; if (L.blocking) speed *= 0.4; if (n - selfEnt.atkT < 0.3) speed *= 0.5;
  L.moving = len > 0.08;
  if (L.moving && n - selfEnt.atkT > 0.3) { const tr = Math.atan2(dx, dz), d = Math.atan2(Math.sin(tr - L.ry), Math.cos(tr - L.ry)); L.ry += d * Math.min(1, dt * 16); }
  if (!L.dead) { L.x += dx * speed * dt; L.z += dz * speed * dt; }
  if (L.dash > 0) { L.x += Math.sin(L.ry) * 20 * dt; L.z += Math.cos(L.ry) * 20 * dt; L.dash -= dt; }
  if (wantJump && L.y <= 0.001 && !L.dead) L.vy = 8.5; wantJump = false;
  L.vy -= 24 * dt; L.y += L.vy * dt; if (L.y < 0) { L.y = 0; L.vy = 0; }
  world.resolve(L, 0.45);
  if (L.x > 200) { L.x = Math.min(345, Math.max(255, L.x)); L.z = Math.min(350, Math.max(255, L.z)); } else { L.x = Math.min(140, Math.max(-140, L.x)); L.z = Math.min(150, Math.max(-100, L.z)); }
  L.a = L.blocking ? 'block' : L.y > 0.05 ? 'jump' : L.moving ? (run ? 'run' : 'walk') : 'idle';
  if (attackHeld && !L.dead && !UI.anyOpen()) attack();
  sendMove(false);
  Object.assign(selfEnt, { tx: L.x, tz: L.z, ty: L.y, tr: L.ry, a: L.a });
  selfEnt.x = L.x; selfEnt.z = L.z; selfEnt.y = L.y; selfEnt.ry = L.ry;
  if (UI.me) UI.me.en =
Math.min(UI.me.maxen, UI.me.en + 6 * dt);
  UI.tick();
}

function drawMini() {
  const c = $('#mini'), ctx = c.getContext('2d'), size = c.width, center = size / 2;
  const scale = size / 120;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath(); ctx.arc(center, center, center - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = inDungeon() ? '#21192f' : '#253528'; ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(220,210,180,.12)'; ctx.lineWidth = 1;
  for (let i = -60; i <= 60; i += 20) {
    ctx.beginPath(); ctx.moveTo(center + i * scale, 0); ctx.lineTo(center + i * scale, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, center + i * scale); ctx.lineTo(size, center + i * scale); ctx.stroke();
  }
  const dot = (x, z, color, radius) => {
    const dx = center + (x - L.x) * scale, dy = center + (z - L.z) * scale;
    if (Math.hypot(dx - center, dy - center) > center - 5) return;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(dx, dy, radius, 0, Math.PI * 2); ctx.fill();
  };
  if (inDungeon()) {
    ctx.strokeStyle = '#716a7e'; ctx.lineWidth = 3; ctx.strokeRect(center + (255 - L.x) * scale, center + (255 - L.z) * scale, 90 * scale, 90 * scale);
  } else {
    ctx.fillStyle = 'rgba(180,165,125,.3)'; ctx.fillRect(center - L.x * scale - 42 * scale, center - L.z * scale - 42 * scale, 84 * scale, 84 * scale);
    ctx.strokeStyle = '#b6a47b'; ctx.lineWidth = 2; ctx.strokeRect(center + (-42 - L.x) * scale, center + (-42 - L.z) * scale, 84 * scale, 84 * scale);
  }
  for (const e of npcEnts) dot(e.x, e.z, '#f0c45c', 3);
  for (const e of mobs.values()) if (e.alive) dot(e.x, e.z, '#e96960', 2.5);
  for (const e of players.values()) dot(e.x, e.z, '#76baff', 3);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(center, center, 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(center, center); ctx.lineTo(center + Math.sin(L.ry) * 9, center + Math.cos(L.ry) * 9); ctx.stroke();
  ctx.restore();
}

function frame(now) {
  if (!G.on) return;
  const dt = Math.min(0.05, Math.max(0, (now - (frame.last || now)) / 1000));
  frame.last = now; T += dt;
  updateLocal(dt);
  const nextZone = zoneName();
  if (nextZone !== zone) {
    zone = nextZone; $('#zone').textContent = zone;
    world.setZone(inDungeon() ? 'dungeon' : 'world');
  }
  const focus = { x: L.x, y: L.y, z: L.z };
  const horizontal = camDist * Math.cos(pitch);
  camera.position.set(L.x + Math.sin(yaw) * horizontal, L.y + 1.6 + camDist * Math.sin(pitch), L.z + Math.cos(yaw) * horizontal);
  camera.lookAt(L.x, L.y + 1.45, L.z);
  for (const e of players.values()) { stepEnt(e, dt, false); e.root.visible = !e.deadFlag || e.dead < 1; }
  for (const e of mobs.values()) { stepEnt(e, dt, false); e.root.visible = e.alive || e.dead < 1; }
  for (const e of npcEnts) stepEnt(e, dt, false);
  stepEnt(selfEnt, dt, true);
  world.update(dt, T, focus, camera);
  fx.update(dt);
  drawMini();
  renderer.render(scene, camera);
  const target = nearestInteract();
  UI.prompt(target ? (target.npc ? `E · Conversar com ${target.npc.name}` : 'E · Usar portal') : '');
  requestAnimationFrame(frame);
}
