import { audio } from './audio.js';

const $ = s => document.querySelector(s);
function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function btn(label, fn, cls = '', disabled = false) { const b = h('button', 'b ' + cls, label); b.disabled = disabled; b.onclick = () => { audio.sfx('ui'); fn(); }; return b; }

const SLOTS = [
  { k: '1', ic: '🌀', n: 'Golpe Giratório', cost: 20, cd: 3000 },
  { k: '2', ic: '🗡️', n: 'Estocada', cost: 25, cd: 4000 },
  { k: '3', ic: '✨', n: 'Cura', cost: 30, cd: 8000 },
  { k: '4', ic: '🧪', item: 'potion_hp' },
  { k: '5', ic: '💧', item: 'potion_en' },
];

export const UI = {
  socket: null, init: null, me: null, hp: 100, mh: 100, cds: {}, dlg: null, scope: 'g', settings: null,

  setup(socket, init, me) {
    this.socket = socket; this.init = init; this.me = me; this.hp = me.hp; this.mh = me.maxhp;
    const hb = $('#hotbar'); hb.innerHTML = '';
    SLOTS.forEach(s => {
      const d = h('div', '', `<small>${s.k}</small>${s.ic}<em></em><u></u>`); d.title = s.n || init.items[s.item].n;
      d.onpointerdown = e => { e.preventDefault(); this.slot(s.k); }; hb.appendChild(d); s.el = d;
    });
    $('#hud').classList.remove('hidden');
    this.setMe(me);
  },

  slot(k) { if (k === '4') this.potion('potion_hp'); else if (k === '5') this.potion('potion_en'); else this.skill(+k); },
  skill(n) {
    const s = SLOTS[n - 1], t = performance.now();
    if (!this.me || t < (this.cds[n] || 0)) return;
    if (this.me.en < s.cost) return this.toast('Energia insuficiente.');
    this.cds[n] = t + s.cd; this.me.en -= s.cost; this.socket.emit('skill', n);
  },
  potion(id) { if (this.me.inv[id] > 0) this.socket.emit('use', id); else this.toast('Sem ' + this.init.items[id].n.toLowerCase() + '.'); },

  setMe(me) {
    this.me = me; this.mh = me.maxhp;
    $('#lv').textContent = me.lvl; $('#pname').textContent = me.name;
    $('#xpb').style.width = Math.min(100, me.xp / me.xpn * 100) + '%';
    $('#hotbar').parentElement.dataset.ok = 1;
    this.renderTracker(); if (!$('#inv').classList.contains('hidden')) this.renderInv();
    if (!$('#quests').classList.contains('hidden')) this.renderQuests();
    if (this.dlg) this.renderDialog();
  },

  tick() {
    const m = this.me; if (!m) return;
    const hp = Math.max(0, Math.min(this.mh, this.hp));
    $('#hpb').style.width = hp / this.mh * 100 + '%'; $('#hpt').textContent = `${Math.ceil(hp)} / ${this.mh}`;
    $('#enb').style.width = Math.min(100, m.en / m.maxen * 100) + '%'; $('#ent').textContent = `${Math.floor(m.en)} / ${m.maxen}`;
    const t = performance.now();
    SLOTS.forEach(s => {
      const u = s.el.querySelector('u'), em = s.el.querySelector('em');
      if (s.item) { const c = m.inv[s.item] || 0; em.textContent = c; s.el.classList.toggle('nomana', c === 0); u.style.transform = 'scaleY(0)'; }
      else { const left = Math.max(0, (this.cds[+s.k] || 0) - t); u.style.transform = `scaleY(${left / s.cd})`; em.textContent = s.cost; s.el.classList.toggle('nomana', m.en < s.cost); }
    });
  },

  toast(text) { const d = h('div', '', ''); d.textContent = text; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 3300); },
  prompt(text) { const p = $('#prompt'); p.style.display = text ? 'block' : 'none'; if (text) p.textContent = text; },

  // ---------- chat ----------
  chat(msg) {
    const log = $('#log'), p = h('p', msg.s);
    if (msg.s === 'sys') p.textContent = msg.t;
    else { const n = h('span', 'n'); n.textContent = msg.n + ': '; p.appendChild(n); p.appendChild(document.createTextNode(msg.t)); }
    log.appendChild(p); while (log.children.length > 120) log.firstChild.remove(); log.scrollTop = log.scrollHeight;
  },
  setScope(s) {
    this.scope = s; $('#log').dataset.tab = s;
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.s === s));
    $('#log').scrollTop = $('#log').scrollHeight;
  },

  // ---------- janelas ----------
  toggle(id) { const w = $('#' + id), open = w.classList.contains('hidden'); this.closeAll(); if (open) { w.classList.remove('hidden'); if (id === 'inv') this.renderInv(); if (id === 'quests') this.renderQuests(); } },
  closeAll() { document.querySelectorAll('.win').forEach(w => w.classList.add('hidden')); this.dlg = null; },
  anyOpen() { return [...document.querySelectorAll('.win')].some(w => !w.classList.contains('hidden')); },

  itemName(id) { const it = this.init.items[id], up = this.me.wup[id] || 0; return it.n + (up ? ` +${up}` : ''); },
  itemInfo(id) {
    const it = this.init.items[id], up = this.me.wup[id] || 0;
    if (it.t === 'weapon') return `Ataque ${it.atk + up * 2}`; if (it.t === 'armor') return `Defesa ${it.def}`;
    return it.heal ? `Recupera ${it.heal} de vida` : `Recupera ${it.en} de energia`;
  },
  renderInv() {
    const m = this.me, I = this.init.items, body = $('#inv .body'); body.innerHTML = '';
    body.appendChild(h('div', 'stats', `<span>Nível <b>${m.lvl}</b></span><span>Ataque <b>${m.atk}</b></span><span>Defesa <b>${m.def}</b></span><span class="gold-t">🪙 ${m.coins}</span>`));
    const ids = Object.keys(m.inv).filter(k => m.inv[k] > 0).sort((a, b) => I[a].t.localeCompare(I[b].t));
    if (!ids.length) body.appendChild(h('p', '', 'Sua mochila está vazia.'));
    for (const id of ids) {
      const it = I[id], eq = m.equip.weapon === id || m.equip.armor === id;
      const r = h('div', 'item' + (eq ? ' eq' : ''), `<div class="ic">${it.ic}</div><div class="t"><b></b><small>${this.itemInfo(id)}${it.req ? ' · Nível ' + it.req : ''}</small></div>`);
      r.querySelector('b').textContent = this.itemName(id) + (it.t === 'potion' ? ` ×${m.inv[id]}` : '');
      if (it.t === 'potion') r.appendChild(btn('Usar', () => this.socket.emit('use', id)));
      else if (!eq) r.appendChild(btn('Equipar', () => this.socket.emit('equip', id), '', m.lvl < (it.req || 1)));
      else if (it.t === 'armor') r.appendChild(btn('Remover', () => this.socket.emit('unequip', 'armor')));
      body.appendChild(r);
    }
  },
  questState(id) { return this.me.quests[id]; },
  renderQuests() {
    const body = $('#quests .body'); body.innerHTML = '';
    for (const [id, q] of Object.entries(this.init.quests)) {
      const st = this.me.quests[id], d = h('div', 'q');
      const status = !st ? (this.me.lvl >= q.req ? 'Disponível com Ser Aldren' : `Requer nível ${q.req}`) : st.s === 'active' ? `Progresso ${st.n}/${q.n}` : st.s === 'ready' ? 'Pronta: entregue ao Ser Aldren' : 'Concluída';
      d.innerHTML = `<b></b><small></small><span></span>`; d.querySelector('b').textContent = q.name; d.querySelector('small').textContent = q.desc; d.querySelector('span').textContent = status + ` · Recompensa: ${q.reward.xp} XP, ${q.reward.coins} moedas` + (q.reward.item ? `, ${this.init.items[q.reward.item].n}` : '');
      body.appendChild(d);
    }
  },
  renderTracker() {
    const t = $('#tracker'); t.innerHTML = '';
    for (const [id, st] of Object.entries(this.me.quests)) {
      if (st.s === 'done') continue; const q = this.init.quests[id], d = h('div', '');
      d.innerHTML = '<b></b><span></span>'; d.querySelector('b').textContent = q.name;
      d.querySelector('span').textContent = st.s === 'ready' ? 'Entregue ao Ser Aldren' : `${this.init.monsterTypes[q.target].name}: ${st.n}/${q.n}`; t.appendChild(d);
    }
  },

  // ---------- diálogo de NPC ----------
  openDialog(npc) { this.closeAll(); this.dlg = { npc, mode: 'main', line: npc.lines[Math.floor(Math.random() * npc.lines.length)] }; $('#dialog').classList.remove('hidden'); this.renderDialog(); },
  renderDialog() {
    const { npc, mode } = this.dlg, m = this.me, I = this.init.items, w = $('#dialog'), body = w.querySelector('.body');
    w.querySelector('h2').textContent = npc.name; body.innerHTML = '';
    const back = () => { this.dlg.mode = 'main'; this.renderDialog(); };
    const go = md => () => { this.dlg.mode = md; this.renderDialog(); };
    const shop = filter => {
      body.appendChild(h('p', 'gold-t', `🪙 ${m.coins}`));
      for (const id of this.init.shop.filter(filter)) {
        const it = I[id], own = it.t !== 'potion' && m.inv[id];
        const r = h('div', 'item', `<div class="ic">${it.ic}</div><div class="t"><b>${it.n}</b><small>${this.itemInfo(id)}${it.req ? ' · Nível ' + it.req : ''}</small></div>`);
        r.appendChild(btn(own ? 'Possui' : `🪙 ${it.price}`, () => this.socket.emit('buy', id), 'gold', own || m.coins < it.price || m.lvl < (it.req || 1))); body.appendChild(r);
      }
      body.appendChild(btn('Voltar', back));
    };
    if (mode === 'buy-pot') return shop(id => I[id].t === 'potion');
    if (mode === 'buy-gear') return shop(id => I[id].t !== 'potion');
    if (mode === 'sell') {
      body.appendChild(h('p', 'gold-t', `🪙 ${m.coins}`)); let any = false;
      for (const id of Object.keys(m.inv)) {
        const it = I[id]; if (!it.price || !(m.inv[id] > 0)) continue; any = true;
        const eq = m.equip.weapon === id || m.equip.armor === id;
        const r = h('div', 'item', `<div class="ic">${it.ic}</div><div class="t"><b></b><small>${eq ? 'Equipado' : ''}</small></div>`);
        r.querySelector('b').textContent = this.itemName(id) + (it.t === 'potion' ? ` ×${m.inv[id]}` : '');
        r.appendChild(btn(`🪙 ${Math.max(1, Math.floor(it.price * 0.4))}`, () => this.socket.emit('sell', id), 'gold', eq)); body.appendChild(r);
      }
      if (!any) body.appendChild(h('p', '', 'Você não tem nada para vender.'));
      return body.appendChild(btn('Voltar', back));
    }
    if (mode === 'quests') {
      for (const [id, q] of Object.entries(this.init.quests)) {
        const st = m.quests[id], d = h('div', 'q'); d.innerHTML = '<b></b><small></small>'; d.querySelector('b').textContent = q.name;
        d.querySelector('small').textContent = `${q.desc} Recompensa: ${q.reward.xp} XP, ${q.reward.coins} moedas${q.reward.item ? ', ' + I[q.reward.item].n : ''}.`;
        if (!st) d.appendChild(btn(m.lvl >= q.req ? 'Aceitar missão' : `Requer nível ${q.req}`, () => this.socket.emit('quest', { id, act: 'accept' }), 'gold', m.lvl < q.req));
        else if (st.s === 'active') d.appendChild(h('span', '', `Em andamento: ${st.n}/${q.n}`));
        else if (st.s === 'ready') d.appendChild(btn('Entregar e receber recompensa', () => this.socket.emit('quest', { id, act: 'claim' }), 'gold'));
        else d.appendChild(h('span', '', 'Concluída ✔'));
        body.appendChild(d);
      }
      return body.appendChild(btn('Voltar', back));
    }
    const p = h('p', '', ''); p.textContent = `“${this.dlg.line}”`; body.appendChild(p);
    const menu = h('div', 'menu-btns'); body.appendChild(menu);
    if (npc.role === 'smith') {
      const id = m.equip.weapon, lv = m.wup[id] || 0, cost = 50 * (lv + 1) + lv * lv * 20, chance = lv < 4 ? 100 : Math.round((0.85 - (lv - 4) * 0.08) * 100);
      menu.appendChild(btn(lv >= 10 ? `${I[id].n} está no limite` : `Melhorar ${I[id].n} +${lv} → +${lv + 1}  (🪙 ${cost}, ${chance}%)`, () => this.socket.emit('upgrade'), 'gold', lv >= 10 || m.coins < cost));
      menu.appendChild(btn('Comprar equipamentos', go('buy-gear'))); menu.appendChild(btn('Vender itens', go('sell')));
    } else if (npc.role === 'merchant') { menu.appendChild(btn('Comprar poções', go('buy-pot'))); menu.appendChild(btn('Vender itens', go('sell'))); }
    else if (npc.role === 'quest') menu.appendChild(btn('Ver missões', go('quests'), 'gold'));
    menu.appendChild(btn('Despedir-se', () => this.closeAll()));
  },

  // ---------- configurações ----------
  loadSettings(apply) {
    let s = { music: true, vol: 55, shadow: true, q: '1' };
    try { Object.assign(s, JSON.parse(localStorage.getItem('eo.settings') || '{}')); } catch (e) { /* ignora */ }
    this.settings = s; this.apply = apply;
    $('#set-music').checked = s.music; $('#set-vol').value = s.vol; $('#set-shadow').checked = s.shadow; $('#set-q').value = s.q;
    const upd = () => {
      s.music = $('#set-music').checked; s.vol = +$('#set-vol').value; s.shadow = $('#set-shadow').checked; s.q = $('#set-q').value;
      try { localStorage.setItem('eo.settings', JSON.stringify(s)); } catch (e) { /* ignora */ }
      apply(s);
    };
    ['#set-music', '#set-vol', '#set-shadow', '#set-q'].forEach(sel => $(sel).addEventListener('input', upd));
    apply(s);
  },
};
