'use strict';
// Fonte única de verdade do mundo: o servidor usa e envia ao cliente no "init".

const ITEMS = {
  sword_basic:   { n: 'Espada de Treino',   t: 'weapon', atk: 4,  price: 0,    ic: '🗡️' },
  sword_iron:    { n: 'Espada de Ferro',    t: 'weapon', atk: 10, price: 180,  ic: '⚔️', req: 2 },
  sword_steel:   { n: 'Lâmina de Aço',      t: 'weapon', atk: 18, price: 520,  ic: '⚔️', req: 5 },
  sword_runic:   { n: 'Espada Rúnica',      t: 'weapon', atk: 30, price: 1500, ic: '🔱', req: 9 },
  armor_leather: { n: 'Couraça de Couro',   t: 'armor',  def: 4,  price: 120,  ic: '🦺', req: 1 },
  armor_chain:   { n: 'Cota de Malha',      t: 'armor',  def: 9,  price: 430,  ic: '🛡️', req: 4 },
  armor_plate:   { n: 'Armadura de Placas', t: 'armor',  def: 16, price: 1200, ic: '🛡️', req: 8 },
  potion_hp:     { n: 'Poção de Vida',      t: 'potion', heal: 60, price: 25,  ic: '🧪' },
  potion_en:     { n: 'Poção de Energia',   t: 'potion', en: 60,   price: 20,  ic: '💧' },
};
const SHOP = Object.keys(ITEMS).filter(k => k !== 'sword_basic');

const MONSTERS = {
  slime:       { name: 'Gosma Verde',   lvl: 1,  hp: 40,  atk: 6,  spd: 2.4, aggro: 9,  range: 1.6, rate: 1400, xp: 14,  coin: [3, 8],     respawn: 10000, leash: 28 },
  wolf:        { name: 'Lobo Cinzento', lvl: 3,  hp: 95,  atk: 13, spd: 5.6, aggro: 14, range: 1.9, rate: 1100, xp: 34,  coin: [8, 16],    respawn: 14000, leash: 34 },
  skeleton:    { name: 'Esqueleto',     lvl: 6,  hp: 190, atk: 22, spd: 3.6, aggro: 14, range: 2.0, rate: 1200, xp: 70,  coin: [15, 30],   respawn: 16000, leash: 34 },
  goblin_king: { name: 'Rei Goblin',    lvl: 10, hp: 1000, atk: 40, spd: 3.4, aggro: 22, range: 3.0, rate: 1500, xp: 600, coin: [150, 250], respawn: 60000, leash: 45, boss: true },
};

const SPAWNS = [
  { type: 'slime',       n: 10, cx: 0,   cz: 72,  r: 24 },
  { type: 'wolf',        n: 8,  cx: 0,   cz: 116, r: 26 },
  { type: 'skeleton',    n: 8,  cx: 300, cz: 300, r: 22 },
  { type: 'goblin_king', n: 1,  cx: 300, cz: 330, r: 0 },
];

const QUESTS = {
  q1: { name: 'Gosma Incômoda',  desc: 'As gosmas invadiram a estrada do sul. Derrote 6 delas.',           target: 'slime',       n: 6, req: 1,  reward: { xp: 90,   coins: 80 } },
  q2: { name: 'Presas na Floresta', desc: 'Lobos rondam a floresta profunda. Derrote 6 lobos cinzentos.',  target: 'wolf',        n: 6, req: 3,  reward: { xp: 280,  coins: 220, item: 'potion_hp', qty: 3 } },
  q3: { name: 'Ossos Inquietos', desc: 'Algo desperta na masmorra a leste. Derrote 8 esqueletos.',          target: 'skeleton',    n: 8, req: 6,  reward: { xp: 650,  coins: 480, item: 'armor_chain' } },
  q4: { name: 'O Rei sob a Pedra', desc: 'O Rei Goblin comanda a masmorra. Derrote-o.',                     target: 'goblin_king', n: 1, req: 8,  reward: { xp: 1800, coins: 1000, item: 'sword_runic' } },
};

const SPAWN = { x: 0, z: 18 };
const PORTALS = {
  in:  { x: 70,  z: 20,  to: { x: 300, z: 280 } },
  out: { x: 300, z: 270, to: { x: 62,  z: 20 } },
};

const BUILDINGS = [
  { id: 'forja',   x: -26, z: -8,  w: 9,  d: 8,  h: 5, wall: '#7a6a5a', roof: '#4a3a36', label: 'Forja' },
  { id: 'mercado', x: 26,  z: -8,  w: 9,  d: 8,  h: 5, wall: '#8a7a62', roof: '#7a2e2e', label: 'Mercado' },
  { id: 'guilda',  x: 0,   z: -31, w: 16, d: 10, h: 8, wall: '#8d8a86', roof: '#2e4a6a', label: 'Salão da Guilda' },
  { id: 'taverna', x: -27, z: 17,  w: 10, d: 9,  h: 6, wall: '#8a6e4e', roof: '#5a3a24', label: 'Taverna do Corvo' },
  { id: 'casa1',   x: 27,  z: 17,  w: 8,  d: 7,  h: 5, wall: '#a08a6e', roof: '#5a4a3a', label: '' },
  { id: 'casa2',   x: -16, z: -27, w: 6,  d: 6,  h: 4.5, wall: '#9a8870', roof: '#6a3a2a', label: '' },
  { id: 'casa3',   x: 16,  z: -27, w: 6,  d: 6,  h: 4.5, wall: '#8e7d68', roof: '#3e5a4a', label: '' },
  { id: 'casa4',   x: -13, z: 30,  w: 7,  d: 6,  h: 4.5, wall: '#a09078', roof: '#6a4a3a', label: '' },
  { id: 'casa5',   x: 13,  z: 30,  w: 7,  d: 6,  h: 4.5, wall: '#928068', roof: '#5a2e2e', label: '' },
];

const WALLS = [
  { x: 0,     z: -42, w: 84, d: 2 },
  { x: -42,   z: 0,   w: 2,  d: 84 },
  { x: -23.5, z: 42,  w: 37, d: 2 },
  { x: 23.5,  z: 42,  w: 37, d: 2 },
  { x: 42,    z: -13.5, w: 2, d: 57 },
  { x: 42,    z: 33.5,  w: 2, d: 17 },
];
const TOWERS = [[-5, 42], [5, 42], [42, 15], [42, 25], [-42, -42], [42, -42], [-42, 42]];
const CASTLE = { x: 0, z: -84, w: 54, d: 26, h: 26 };

const NPCS = [
  { id: 'gorrim', name: 'Gorrim Martelo-Cinza', role: 'smith', x: -19, z: -6, color: 0x6a3a2a,
    lines: ['O fogo da forja nunca se apaga. Traga seu aço e eu o deixo afiado.', 'Cada melhoria deixa a lâmina mais perigosa. Mas o metal também tem limites.'] },
  { id: 'mirela', name: 'Mirela Vendaval', role: 'merchant', x: 19, z: -6, color: 0x7a2e5a,
    lines: ['Poções frescas, preços justos! Quase sempre.', 'Compro o que você não precisa mais. Por menos do que valeu, claro.'] },
  { id: 'aldren', name: 'Ser Aldren', role: 'quest', x: 0, z: -22, color: 0x2e4a7a,
    lines: ['A Guilda precisa de espadas dispostas. Há trabalho para quem tem coragem.', 'Cada missão concluída fortalece a cidade.'] },
  { id: 'guarda1', name: 'Guarda do Portão', role: 'guard', x: -3.5, z: 38, color: 0x555a66,
    lines: ['A estrada sul leva à floresta. Gosmas perto da estrada, lobos mais adiante.', 'Dentro dos muros você está seguro. Fora deles, nem tanto.'] },
  { id: 'guarda2', name: 'Guarda do Portão', role: 'guard', x: 3.5, z: 38, color: 0x555a66,
    lines: ['Mantenha a espada embainhada na praça, viajante.', 'A masmorra fica a leste, além do portão. Leve poções.'] },
  { id: 'guarda3', name: 'Sentinela Leste', role: 'guard', x: 38, z: 20, color: 0x555a66,
    lines: ['O portal de pedra a leste leva às catacumbas. Poucos voltam sem cicatrizes.', 'Não vá sem armadura decente.'] },
  { id: 'hilda', name: 'Hilda, a Taverneira', role: 'villager', x: -20, z: 17, color: 0x8a5a3a,
    lines: ['Entre quando quiser. A sopa de cogumelo é a melhor do reino.', 'Ouvi dizer que um rei goblin vive nas catacumbas. Ouvi também que ele ronca.'] },
  { id: 'pip', name: 'Pip', role: 'villager', x: 6, z: 7, color: 0x3a7a5a,
    lines: ['Um dia eu vou ser aventureiro! Você é aventureiro? Posso ver a espada?', 'Joguei uma moeda na fonte. Desejei um cachorro.'] },
  { id: 'fenna', name: 'Velha Fenna', role: 'villager', x: 20, z: 22, color: 0x6a5a7a,
    lines: ['No meu tempo, os lobos tinham medo da gente.', 'As estrelas estão estranhas esta noite. Sempre estão.'] },
  { id: 'orvan', name: 'Orvan, o Cartógrafo', role: 'villager', x: -7, z: -13, color: 0x5a6a3a,
    lines: ['Floresta ao sul, catacumbas a leste, castelo ao norte. Lembre disso e não se perde.', 'O mapa no canto da tela é obra minha. De certa forma.'] },
];

module.exports = { ITEMS, SHOP, MONSTERS, SPAWNS, QUESTS, SPAWN, PORTALS, BUILDINGS, WALLS, TOWERS, CASTLE, NPCS };
