// LACRIMA: генерация этажей, игровой цикл, рендер, HUD, песочница
// Управление: P1 - WASD + стрелки. P2 - IJKL + TFHG. Геймпады поддерживаются.
// Мультиплеер: локальный кооп (до 4). Через Steam Remote Play Together работает как онлайн.

let game = null;
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
let lastFrame = 0;
let fpsCounter = 60;

gameNotify = function (msg) { if (game) game.toasts.push({ msg: msg, t: 3.0 }); };
gameFloorIdx = function () { return game ? game.floorIdx : 0; };

// ---------- Генерация этажа ----------
function genFloor(idx) {
  const target = Math.min(9, 6 + Math.floor(idx * 1.2));
  const rooms = {};
  const start = { type: 'start', gx: 0, gy: 0, cleared: true, visited: true, grid: emptyGrid() };
  rooms['0,0'] = start;
  const frontier = [start];
  const placed = [start];
  let guard = 0;
  while (placed.length < target && guard < 400) {
    guard++;
    if (!frontier.length) break;
    const from = pick(frontier);
    const dirs = shuffled([{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]);
    let made = false;
    for (let i = 0; i < dirs.length; i++) {
      const nx = from.gx + dirs[i].x, ny = from.gy + dirs[i].y;
      const key = nx + ',' + ny;
      if (rooms[key]) continue;
      const room = { type: 'normal', gx: nx, gy: ny, cleared: false, visited: false, grid: emptyGrid(), layout: rndInt(0, LAYOUTS.length - 1) };
      rooms[key] = room;
      placed.push(room);
      frontier.push(room);
      made = true;
      break;
    }
    if (!made) {
      const fi = frontier.indexOf(from);
      if (fi >= 0) frontier.splice(fi, 1);
    }
  }
  // Тупики: босс, сокровищница, магазин
  const deadEnds = placed.filter(function (r) {
    if (r === start) return false;
    let open = 0;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { if (rooms[(r.gx + d[0]) + ',' + (r.gy + d[1])]) open++; });
    return open === 1;
  });
  shuffled(deadEnds);
  if (deadEnds[0]) { deadEnds[0].type = 'boss'; }
  if (deadEnds[1]) { deadEnds[1].type = 'treasure'; deadEnds[1].cleared = true; }
  if (deadEnds[2]) { deadEnds[2].type = 'shop'; deadEnds[2].cleared = true; }
  if (!deadEnds[0]) {
    // Совсем нет тупиков - делаем боссом самую дальнюю обычную комнату
    let far = null, fd = -1;
    placed.forEach(function (r) {
      if (r === start) return;
      const d = Math.abs(r.gx) + Math.abs(r.gy);
      if (d > fd) { fd = d; far = r; }
    });
    if (far) far.type = 'boss';
  }
  return { idx: idx, rooms: rooms, current: start };
}
function emptyGrid() {
  const g = [];
  for (let r = 0; r < ROOM_H; r++) {
    const row = [];
    for (let c = 0; c < ROOM_W; c++) row.push(0);
    g.push(row);
  }
  return g;
}
function gridFromLayout(li) {
  const src = LAYOUTS[li] || LAYOUTS[0];
  return src.map(function (row) { return row.slice(); });
}

// ---------- Создание игры ----------
function initGame(mode, charIdx1, charIdx2) {
  const p1 = makePlayer(CHARS[charIdx1], 0, VIEW_W / 2, VIEW_H / 2 + 60);
  const players = [p1];
  if (mode === 'coop') {
    const p2 = makePlayer(CHARS[charIdx2], 1, VIEW_W / 2 + 40, VIEW_H / 2 + 60);
    players.push(p2);
  }
  game = {
    state: 'play', mode: mode, players: players,
    floorIdx: 0, floor: genFloor(0),
    tears: [], enemies: [], enemyBullets: [], pickups: [], pedestals: [], beams: [],
    toasts: [], shake: 0, time: 0, kills: 0, godMode: mode === 'sandbox',
    sandboxPanel: false, sandboxTab: 'enemies', menuSel: 0, sandboxPage: 0,
    roomResetNeeded: false, usedItemIds: {}, overStats: null, paused: false
  };
  setupRoom(game.floor.current, null);
  attachGameMethods(game);
}
function changeFloor(delta) {
  game.floorIdx = clamp(game.floorIdx + delta, 0, FLOORS.length - 1);
  game.floor = genFloor(game.floorIdx);
  setupRoom(game.floor.current, null);
  gameNotify('Этаж ' + (game.floorIdx + 1) + ': ' + FLOORS[game.floorIdx].name);
  if (delta > 0) game.players.forEach(function (p) { p.hp = Math.min(p.maxHp, p.hp + 1); });
}

// ---------- Комнаты ----------
function setupRoom(room, fromDir) {
  const fl = FLOORS[game.floorIdx];
  room.grid = room.type === 'start' || room.type === 'boss' || room.type === 'shop' || room.type === 'treasure' ? emptyGrid() : gridFromLayout(room.layout);
  game.enemies = []; game.tears = []; game.enemyBullets = []; game.pickups = []; game.pedestals = []; game.beams = [];
  particles = [];
  // Позиции игроков: со стороны двери, откуда пришли
  const cx = ROFF_X + ROOM_W * TILE / 2, cy = ROFF_Y + ROOM_H * TILE / 2;
  if (fromDir === 'left') { game.players.forEach(function (p, i) { p.x = ROFF_X + 40; p.y = cy + i * 30 - 15; }); }
  else if (fromDir === 'right') { game.players.forEach(function (p, i) { p.x = ROFF_X + ROOM_W * TILE - 40; p.y = cy + i * 30 - 15; }); }
  else if (fromDir === 'up') { game.players.forEach(function (p, i) { p.x = cx + i * 40 - 20; p.y = ROFF_Y + 40; }); }
  else if (fromDir === 'down') { game.players.forEach(function (p, i) { p.x = cx + i * 40 - 20; p.y = ROFF_Y + ROOM_H * TILE - 40; }); }
  else { game.players.forEach(function (p, i) { p.x = cx + i * 40 - 20; p.y = cy + 40; }); }
  room.visited = true;
  room.clearedChests = room.clearedChests || {};
  if (room.type === 'treasure' && !room.itemTaken) {
    game.pedestals.push({ x: cx, y: cy, item: nextItem(), taken: false, price: 0 });
  }
  if (room.type === 'shop' && !room.shopBuilt) {
    room.shopBuilt = true;
    for (let i = 0; i < 3; i++) {
      game.pedestals.push({ x: cx - 160 + i * 160, y: cy, item: nextItem(), taken: false, price: 15 });
    }
  }
  if (room.type === 'normal' && !room.cleared) {
    const pool = fl.pool;
    const count = rndInt(3, 6) + Math.floor(game.floorIdx / 2);
    for (let i = 0; i < count; i++) {
      let x = cx + rnd(-180, 180), y = cy + rnd(-90, 90);
      const res = collideCircleGrid(x, y, 20, room);
      game.enemies.push(makeEnemy(pick(pool), res.x, res.y, game.floorIdx, false));
    }
    if (chance(0.12)) {
      const mm = makeEnemy(14, cx, cy - 80, game.floorIdx, false);
      mm.state = 0;
      game.enemies.push(mm);
    }
  }
  if (room.type === 'boss' && !room.cleared) {
    game.enemies.push(makeEnemy(fl.boss, cx, cy - 60, game.floorIdx, true));
  }
  if (game.mode === 'sandbox') {
    game.enemies = [];
    room.cleared = true;
  }
}
function neighborOf(room, dx, dy) {
  return game.floor.rooms[(room.gx + dx) + ',' + (room.gy + dy)] || null;
}
function doorOpen(room, dx, dy) {
  if (!neighborOf(room, dx, dy)) return false;
  if (game.mode === 'sandbox') return true;
  return room.cleared;
}
function nextItem() {
  const free = ITEMS.filter(function (it) { return !game.usedItemIds[it.id]; });
  if (!free.length) return pick(ITEMS);
  const it = pick(free);
  game.usedItemIds[it.id] = true;
  return it;
}
function tryDoorTransition() {
  const room = game.floor.current;
  if (game.roomResetNeeded) return;
  const doors = [
    { dx: 1, dy: 0, name: 'right', x: ROFF_X + ROOM_W * TILE - 6, y: ROFF_Y + ROOM_H * TILE / 2, hw: 14, hh: DOOR_H / 2 },
    { dx: -1, dy: 0, name: 'left', x: ROFF_X + 6, y: ROFF_Y + ROOM_H * TILE / 2, hw: 14, hh: DOOR_H / 2 },
    { dx: 0, dy: -1, name: 'up', x: ROFF_X + ROOM_W * TILE / 2, y: ROFF_Y + 6, hw: DOOR_W / 2, hh: 14 },
    { dx: 0, dy: 1, name: 'down', x: ROFF_X + ROOM_W * TILE / 2, y: ROFF_Y + ROOM_H * TILE - 6, hw: DOOR_W / 2, hh: 14 }
  ];
  for (let i = 0; i < game.players.length; i++) {
    const p = game.players[i];
    if (p.dead) continue;
    for (let j = 0; j < doors.length; j++) {
      const d = doors[j];
      if (!doorOpen(room, d.dx, d.dy)) continue;
      if (Math.abs(p.x - d.x) < d.hw && Math.abs(p.y - d.y) < d.hh) {
        const next = neighborOf(room, d.dx, d.dy);
        setupRoom(next, d.name);
        game.floor.current = next;
        return;
      }
    }
  }
}

// ---------- Сборка награды ----------
function onRoomCleared(room) {
  if (game.mode === 'sandbox') return;
  room.cleared = true;
  if (room.type === 'normal' && chance(0.35)) {
    const r = Math.random();
    if (r < 0.55) game.spawnPickup('coin', VIEW_W / 2 + rnd(-60, 60), VIEW_H / 2 + rnd(-40, 40), 1);
    else if (r < 0.85) game.spawnPickup('heart', VIEW_W / 2 + rnd(-60, 60), VIEW_H / 2 + rnd(-40, 40), 1);
    else game.spawnPickup('soul', VIEW_W / 2 + rnd(-60, 60), VIEW_H / 2 + rnd(-40, 40), 1);
  }
}

// ---------- Спавн ----------
