'use strict';
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const db = require('./db');
const D = require('./data');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');
const app = express();
app.use('/vendor/three', express.static(path.join(ROOT, 'node_modules', 'three')));
app.use(express.static(path.join(ROOT, 'public')));
app.get('/healthz', async (_req, res) => {
  try { await db.ping(); res.status(200).json({ ok: true }); }
  catch (_error) { res.status(503).json({ ok: false }); }
});
const server = http.createServer(app);
const io = new Server(server, { transports: ['websocket', 'polling'] });

// ---------- Utilidades ----------
const players = new Map();
const now = () => Date.now();
const rnd = (a, b) => a + Math.random() * (b - a);
const r2 = v => Math.round(v * 100) / 100;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const xpNeed = l => Math.floor(40 * l * Math.pow(l, 0.6) + 20);
const inDungeon = o => o.x > 200;

function stats(p) {
  const w = D.ITEMS[p.equip.weapon], a = p.equip.armor && D.ITEMS[p.equip.armor];
  const up = p.equip.weapon ? (p.wup[p.equip.weapon] || 0) : 0;
  return {
    maxhp: 100 + (p.lvl - 1) * 22,
    maxen: 100 + (p.lvl - 1) * 4,
    atk: 6 + p.lvl * 2 + (w ? w.atk : 0) + up * 2,
    def: (a ? a.def : 0) + Math.floor(p.lvl / 2),
  };
}
function selfData(p) {
  const s = stats(p);
  return { name: p.name, lvl: p.lvl, xp: p.xp, xpn: xpNeed(p.lvl), hp: Math.ceil(p.hp), en: Math.floor(p.en), ...s,
    coins: p.coins, inv: p.inv, equip: p.equip, wup: p.wup, quests: p.quests, col: p.col };
}
const send = p => p.s.emit('me', selfData(p));
const toast = (p, t) => p.s.emit('toast', t);
function save(p) {
  const d = { name: p.name, col: p.col, lvl: p.lvl, xp: p.xp, coins: p.coins, inv: p.inv, equip: p.equip, wup: p.wup, quests: p.quests, x: p.x, z: p.z, hp: p.hp };
  if (inDungeon(p)) { d.x = D.PORTALS.out.to.x; d.z = D.PORTALS.out.to.z; }
  const previous = p.saveQueue || Promise.resolve();
  p.saveQueue = previous.catch(() => {}).then(() => db.saveCharacter(p.token, p.name, d, now())).catch(error => {
    console.error(`Falha ao salvar personagem ${p.name}:`, error.message);
    return false;
  });
  return p.saveQueue;
}
function newChar(name, col) {
  return { name, col: (col >= 0 && col < 6) ? col : 0, lvl: 1, xp: 0, coins: 50, inv: { potion_hp: 3, sword_basic: 1 },
    equip: { weapon: 'sword_basic', armor: null }, wup: {}, quests: {}, x: D.SPAWN.x, z: D.SPAWN.z, hp: 100 };
}
const near = (p, role, r = 7) => D.NPCS.some(n => n.role === role && Math.hypot(n.x - p.x, n.z - p.z) < r);

function addXp(p, amount) {
  p.xp += amount;
  let up = false;
  while (p.xp >= xpNeed(p.lvl)) { p.xp -= xpNeed(p.lvl); p.lvl++; up = true; }
  if (up) {
    const s = stats(p); p.hp = s.maxhp; p.en = s.maxen;
    io.emit('fx', { t: 'lvl', id: p.sid });
    toast(p, `Nível ${p.lvl}!`);
  }
}

// ---------- Monstros ----------
const monsters = [];
for (const sp of D.SPAWNS) {
  for (let i = 0; i < sp.n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * sp.r;
    const T = D.MONSTERS[sp.type];
    const x = sp.cx + Math.cos(a) * r, z = sp.cz + Math.sin(a) * r;
    monsters.push({ i: monsters.length, type: sp.type, T, x, z, hx: x, hz: z, hp: T.hp, mh: T.hp, ry: 0, a: 'idle',
      dead: false, respawn: 0, target: null, cd: 0, atkAt: 0, wx: x, wz: z, wt: 0, sp });
  }
}

function questProgress(p, type) {
  for (const [id, q] of Object.entries(p.quests)) {
    const def = D.QUESTS[id];
    if (q.s === 'active' && def.target === type) {
      q.n = Math.min(def.n, q.n + 1);
      if (q.n >= def.n) { q.s = 'ready'; toast(p, `Missão concluída: ${def.name}. Volte ao Ser Aldren.`); }
    }
  }
}
function killMonster(m, p) {
  m.dead = true; m.hp = 0; m.respawn = now() + m.T.respawn; m.target = null;
  addXp(p, m.T.xp);
  p.coins += Math.floor(rnd(m.T.coin[0], m.T.coin[1] + 1));
  if (Math.random() < (m.T.boss ? 1 : 0.12)) {
    p.inv.potion_hp = (p.inv.potion_hp || 0) + (m.T.boss ? 3 : 1);
    toast(p, 'Item encontrado: Poção de Vida');
  }
  questProgress(p, m.type);
  send(p);
}
function hurtMonster(m, p, mult) {
  if (m.dead) return;
  const s = stats(p);
  const crit = Math.random() < 0.1;
  const dmg = Math.max(1, Math.round(s.atk * mult * rnd(0.85, 1.15) * (crit ? 1.8 : 1)));
  m.hp -= dmg; m.target = p.sid;
  io.emit('hit', { k: 'm', id: m.i, d: dmg, c: crit ? 1 : 0 });
  if (m.hp <= 0) killMonster(m, p);
}
function hurtPlayer(p, m) {
  const t = now();
  const s = stats(p);
  let dmg = Math.max(1, Math.round(m.T.atk * rnd(0.9, 1.1) - s.def * 0.6));
  let blocked = 0;
  if (p.blocking && p.en >= 4) { dmg = Math.max(1, Math.ceil(dmg * 0.3)); p.en -= 4; blocked = 1; }
  p.hp -= dmg; p.lastHit = t;
  io.emit('hit', { k: 'p', id: p.sid, d: dmg, b: blocked });
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.deadAt = t; p.blocking = false;
    p.coins = Math.floor(p.coins * 0.9);
    toast(p, 'Você foi derrotado. Perdeu 10% das moedas.');
    send(p);
  }
}
const arcTargets = (p, range, minDot) => {
  const fx = Math.sin(p.ry), fz = Math.cos(p.ry);
  return monsters.filter(m => {
    if (m.dead) return false;
    const d = dist(m, p); if (d > range) return false;
    if (d < 1.3) return true;
    return ((m.x - p.x) * fx + (m.z - p.z) * fz) / d >= minDot;
  });
};

// ---------- Laço do servidor (20 Hz) ----------
const DT = 0.05;
function tick() {
  const t = now();
  const ps = [...players.values()];
  for (const p of ps) {
    const s = stats(p);
    if (p.dead) {
      if (t - p.deadAt > 4000) {
        p.dead = false; p.hp = s.maxhp; p.en = s.maxen; p.x = D.SPAWN.x; p.z = D.SPAWN.z;
        p.s.emit('tp', { x: p.x, z: p.z }); send(p);
      }
      continue;
    }
    p.en = Math.min(s.maxen, p.en + 6 * DT);
    if (t - p.lastHit > 5000) p.hp = Math.min(s.maxhp, p.hp + (1 + p.lvl * 0.3) * DT);
    p.blockHold = p.blocking;
    if (t - p.lastSend > 1000) { p.lastSend = t; send(p); }
  }
  for (const m of monsters) {
    if (m.dead) {
      if (t >= m.respawn) { m.dead = false; m.hp = m.mh; m.x = m.hx; m.z = m.hz; m.target = null; }
      continue;
    }
    let tg = m.target ? players.get(m.target) : null;
    if (tg && (tg.dead || dist(tg, m) > m.T.leash + 6 || Math.hypot(m.x - m.hx, m.z - m.hz) > m.T.leash)) { tg = null; m.target = null; }
    if (!tg) {
      let bd = m.T.aggro;
      for (const p of ps) { if (p.dead) continue; const d = dist(p, m); if (d < bd) { bd = d; tg = p; } }
      if (tg) m.target = tg.sid;
    }
    m.a = 'idle';
    if (tg) {
      const dx = tg.x - m.x, dz = tg.z - m.z, d = Math.hypot(dx, dz) || 1;
      m.ry = Math.atan2(dx, dz);
      if (d > m.T.range * 0.85) { m.x += dx / d * m.T.spd * DT; m.z += dz / d * m.T.spd * DT; m.a = 'walk'; }
      else if (t >= m.cd) { m.cd = t + m.T.rate; m.atkAt = t; hurtPlayer(tg, m); }
      if (t - m.atkAt < 400) m.a = 'atk';
    } else {
      if (m.hp < m.mh) m.hp = Math.min(m.mh, m.hp + m.mh * 0.05 * DT);
      if (t > m.wt) {
        const home = Math.hypot(m.x - m.hx, m.z - m.hz) > 12;
        const a = Math.random() * Math.PI * 2, r = rnd(2, 8);
        m.wx = (home ? m.hx : m.x) + Math.cos(a) * r; m.wz = (home ? m.hz : m.z) + Math.sin(a) * r;
        m.wt = t + rnd(3000, 7000);
      }
      const dx = m.wx - m.x, dz = m.wz - m.z, d = Math.hypot(dx, dz);
      if (d > 0.6) { m.ry = Math.atan2(dx, dz); m.x += dx / d * m.T.spd * 0.4 * DT; m.z += dz / d * m.T.spd * 0.4 * DT; m.a = 'walk'; }
    }
  }
  io.volatile.emit('state', {
    p: ps.map(p => ({ i: p.sid, n: p.name, x: r2(p.x), y: r2(p.y), z: r2(p.z), r: r2(p.ry), a: p.a, h: Math.ceil(p.hp), mh: stats(p).maxhp, l: p.lvl, d: p.dead ? 1 : 0, c: p.col })),
    m: monsters.map(m => ({ i: m.i, t: m.type, x: r2(m.x), z: r2(m.z), r: r2(m.ry), h: Math.ceil(m.hp), mh: m.mh, a: m.a, d: m.dead ? 1 : 0 })),
  });
}
const tickTimer = setInterval(tick, DT * 1000);
const saveTimer = setInterval(() => { for (const p of players.values()) save(p); }, 30000);

// ---------- Conexões ----------
const cleanName = n => {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  return /^[\p{L}\p{N}][\p{L}\p{N} _-]{2,15}$/u.test(n) ? n : null;
};

io.on('connection', socket => {
  const P = () => players.get(socket.id);

  socket.on('join', async d => {
    if (players.has(socket.id) || socket.data.joining) return;
    socket.data.joining = true;
    d = d || {};
    const token = String(d.token || '');
    if (!/^[\w-]{8,64}$/.test(token)) return socket.emit('err', 'Identificador inválido.');
    try {
      for (const o of [...players.values()]) {
        if (o.token === token) {
          o.s.emit('err', 'Sua conta entrou em outra aba.');
          await save(o);
          players.delete(o.sid);
          io.emit('leave', o.sid);
          o.s.disconnect(true);
        }
      }
      let c = await db.loadCharacter(token);
      if (!c) {
        const name = cleanName(d.name);
        if (!name) return socket.emit('err', 'Nome inválido: use de 3 a 16 letras ou números.');
        if (await db.nameExists(name)) return socket.emit('err', 'Esse nome já está em uso.');
        c = newChar(name, Number(d.col));
        try { await db.insertCharacter(token, name, c, now()); }
        catch (error) {
          if (error.code === 'ER_DUP_ENTRY') {
            const existing = await db.loadCharacter(token);
            if (existing) c = existing;
            else return socket.emit('err', 'Esse nome já está em uso.');
          } else throw error;
        }
      }
      c.inv = c.inv || {}; c.equip = c.equip || { weapon: 'sword_basic', armor: null }; c.wup = c.wup || {}; c.quests = c.quests || {};
      const p = Object.assign(c, { sid: socket.id, s: socket, token, y: 0, ry: 0, a: 'idle', blocking: false, dead: false, deadAt: 0,
        lastHit: 0, lastAtk: 0, atkReady: 0, combo: 0, cd: {}, lastMove: now(), lastChat: 0, lastSend: now() });
      if (!socket.connected) return;
      const statsNow = stats(p);
      p.hp = Math.min(statsNow.maxhp, Math.max(1, c.hp || statsNow.maxhp)); p.en = statsNow.maxen;
      players.set(socket.id, p);
      socket.emit('init', { id: socket.id, me: selfData(p), x: p.x, z: p.z, items: D.ITEMS, shop: D.SHOP, quests: D.QUESTS, npcs: D.NPCS,
        buildings: D.BUILDINGS, walls: D.WALLS, towers: D.TOWERS, castle: D.CASTLE, portals: D.PORTALS, monsterTypes: D.MONSTERS });
      io.emit('chat', { n: '', t: `${p.name} entrou no mundo.`, s: 'sys' });
    } catch (error) {
      console.error('Falha ao entrar no mundo:', error);
      socket.emit('err', 'Não foi possível carregar seu personagem. Tente novamente.');
    } finally {
      socket.data.joining = false;
    }
  });

  socket.on('move', m => {
    const p = P(); if (!p || p.dead || !m) return;
    let { x, y, z, ry, a } = m;
    if (![x, y, z, ry].every(Number.isFinite)) return;
    const t = now(), dt = Math.min(1, (t - p.lastMove) / 1000 + 0.15);
    p.lastMove = t;
    if (Math.hypot(x - p.x, z - p.z) > 16 * dt + 1) { socket.emit('tp', { x: p.x, z: p.z }); return; }
    if (inDungeon({ x })) { x = Math.min(345, Math.max(255, x)); z = Math.min(350, Math.max(255, z)); }
    else { x = Math.min(140, Math.max(-140, x)); z = Math.min(150, Math.max(-100, z)); }
    p.x = x; p.z = z; p.y = Math.min(6, Math.max(0, y)); p.ry = ry;
    p.a = ['idle', 'walk', 'run', 'jump', 'block'].includes(a) ? a : 'idle';
    p.blocking = p.a === 'block';
  });

  socket.on('attack', () => {
    const p = P(), t = now(); if (!p || p.dead || t < p.atkReady) return;
    p.combo = (t - p.lastAtk < 1100) ? (p.combo + 1) % 3 : 0;
    p.lastAtk = t; p.atkReady = t + (p.combo === 2 ? 650 : 420);
    io.emit('fx', { t: 'atk', id: p.sid, c: p.combo });
    const targets = arcTargets(p, 3.4, -0.1).sort((a, b) => dist(a, p) - dist(b, p));
    const list = p.combo === 2 ? targets : targets.slice(0, 1);
    for (const m of list) hurtMonster(m, p, [1, 1.15, 1.7][p.combo]);
  });

  const SK = {
    1: { en: 20, cd: 3000, run: p => { io.emit('fx', { t: 'spin', id: p.sid }); for (const m of arcTargets(p, 5.2, -1)) hurtMonster(m, p, 1.7); } },
    2: { en: 25, cd: 4000, run: p => { io.emit('fx', { t: 'thrust', id: p.sid }); for (const m of arcTargets(p, 7, 0.7)) hurtMonster(m, p, 2.6); } },
    3: { en: 30, cd: 8000, run: p => { const s = stats(p); p.hp = Math.min(s.maxhp, p.hp + 30 + p.lvl * 6); io.emit('fx', { t: 'heal', id: p.sid }); } },
  };
  socket.on('skill', n => {
    const p = P(), t = now(), sk = SK[n]; if (!p || p.dead || !sk) return;
    if (t < (p.cd[n] || 0)) return;
    if (p.en < sk.en) return toast(p, 'Energia insuficiente.');
    p.en -= sk.en; p.cd[n] = t + sk.cd; p.atkReady = Math.max(p.atkReady, t + 350);
    sk.run(p); send(p);
  });

  socket.on('use', id => {
    const p = P(); const it = D.ITEMS[id];
    if (!p || p.dead || !it || it.t !== 'potion' || !(p.inv[id] > 0)) return;
    const s = stats(p);
    if (it.heal) p.hp = Math.min(s.maxhp, p.hp + it.heal);
    if (it.en) p.en = Math.min(s.maxen, p.en + it.en);
    if (--p.inv[id] <= 0) delete p.inv[id];
    io.emit('fx', { t: it.heal ? 'heal' : 'mana', id: p.sid });
    send(p);
  });

  socket.on('equip', id => {
    const p = P(); const it = D.ITEMS[id];
    if (!p || !it || !(p.inv[id] > 0) || (it.t !== 'weapon' && it.t !== 'armor')) return;
    if (p.lvl < (it.req || 1)) return toast(p, `Requer nível ${it.req}.`);
    p.equip[it.t] = id; send(p);
  });
  socket.on('unequip', slot => {
    const p = P(); if (!p || slot !== 'armor') return;
    p.equip.armor = null; send(p);
  });

  socket.on('buy', id => {
    const p = P(); const it = D.ITEMS[id];
    if (!p || p.dead || !it || !D.SHOP.includes(id)) return;
    if (!near(p, it.t === 'potion' ? 'merchant' : 'smith')) return toast(p, 'Chegue mais perto do vendedor.');
    if (p.lvl < (it.req || 1)) return toast(p, `Requer nível ${it.req}.`);
    if (it.t !== 'potion' && p.inv[id]) return toast(p, 'Você já possui este item.');
    if (p.coins < it.price) return toast(p, 'Moedas insuficientes.');
    p.coins -= it.price; p.inv[id] = (p.inv[id] || 0) + 1; send(p);
  });
  socket.on('sell', id => {
    const p = P(); const it = D.ITEMS[id];
    if (!p || p.dead || !it || !it.price || !(p.inv[id] > 0) || !(near(p, 'merchant') || near(p, 'smith'))) return;
    if (p.equip.weapon === id || p.equip.armor === id) return toast(p, 'Desequipe o item antes de vender.');
    p.coins += Math.max(1, Math.floor(it.price * 0.4));
    if (--p.inv[id] <= 0) delete p.inv[id];
    send(p);
  });
  socket.on('upgrade', () => {
    const p = P(); if (!p || p.dead || !near(p, 'smith')) return;
    const id = p.equip.weapon; if (!id) return;
    const lv = p.wup[id] || 0;
    if (lv >= 10) return toast(p, 'Esta arma já está no limite.');
    const cost = 50 * (lv + 1) + lv * lv * 20;
    if (p.coins < cost) return toast(p, 'Moedas insuficientes.');
    p.coins -= cost;
    const chance = lv < 4 ? 1 : 0.85 - (lv - 4) * 0.08;
    if (Math.random() < chance) { p.wup[id] = lv + 1; toast(p, `${D.ITEMS[id].n} melhorada para +${lv + 1}!`); }
    else toast(p, 'A melhoria falhou. As moedas foram perdidas.');
    send(p);
  });

  socket.on('quest', d => {
    const p = P(); if (!p || p.dead || !d || !near(p, 'quest')) return;
    const def = D.QUESTS[d.id]; if (!def) return;
    const q = p.quests[d.id];
    if (d.act === 'accept' && !q) {
      if (p.lvl < def.req) return toast(p, `Requer nível ${def.req}.`);
      p.quests[d.id] = { s: 'active', n: 0 }; toast(p, `Missão aceita: ${def.name}`); send(p);
    } else if (d.act === 'claim' && q && q.s === 'ready') {
      q.s = 'done';
      addXp(p, def.reward.xp); p.coins += def.reward.coins;
      if (def.reward.item) p.inv[def.reward.item] = (p.inv[def.reward.item] || 0) + (def.reward.qty || 1);
      toast(p, 'Recompensa recebida!'); send(p);
    }
  });

  socket.on('portal', () => {
    const p = P(); if (!p || p.dead) return;
    for (const key of ['in', 'out']) {
      const pt = D.PORTALS[key];
      if (Math.hypot(pt.x - p.x, pt.z - p.z) < 5 && (key === 'in') === !inDungeon(p)) {
        p.x = pt.to.x; p.z = pt.to.z; p.lastMove = now();
        socket.emit('tp', { x: p.x, z: p.z }); io.emit('fx', { t: 'portal', id: p.sid }); return;
      }
    }
  });

  socket.on('chat', d => {
    const p = P(); const t = now();
    if (!p || !d || t - p.lastChat < 500) return;
    const text = String(d.t || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text) return;
    p.lastChat = t;
    const msg = { n: p.name, t: text, s: d.s === 'l' ? 'l' : 'g', i: p.sid };
    if (msg.s === 'g') io.emit('chat', msg);
    else for (const o of players.values()) if (dist(o, p) < 30) o.s.emit('chat', msg);
  });

  socket.on('disconnect', async () => {
    const p = P(); if (!p) return;
    players.delete(socket.id);
    await save(p);
    io.emit('leave', socket.id);
    io.emit('chat', { n: '', t: `${p.name} saiu do mundo.`, s: 'sys' });
  });
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(tickTimer);
  clearInterval(saveTimer);
  for (const p of players.values()) save(p);
  await Promise.all([...players.values()].map(p => p.saveQueue));
  io.close();
  await db.close();
  process.exit(0);
}
process.on('SIGINT', () => { void shutdown().catch(error => console.error('Falha no encerramento:', error)); });
process.on('SIGTERM', () => { void shutdown().catch(error => console.error('Falha no encerramento:', error)); });

db.initializeDatabase().then(() => {
  server.listen(Number(PORT), '0.0.0.0', () => console.log(`Eternal Online rodando na porta ${PORT}`));
}).catch(error => {
  console.error('Falha ao inicializar MySQL:', error);
  process.exitCode = 1;
});
