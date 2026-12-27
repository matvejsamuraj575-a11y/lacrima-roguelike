// LACRIMA: движок - ввод, генерация этажей, физика, ИИ
// Логика не зависит от DOM: работает и в браузере, и в headless-тестах.

function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function randPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
function normAng(a) { while (a > Math.PI) a -= 6.283185307; while (a < -Math.PI) a += 6.283185307; return a; }

// ВВОД ---------------------------------------------------------

const KEYS = {};
window.addEventListener('keydown', function (e) {
  KEYS[e.key.toLowerCase()] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault();
  if (typeof onKeyPress === 'function') onKeyPress(e.key.toLowerCase(), e);
});
window.addEventListener('keyup', function (e) { KEYS[e.key.toLowerCase()] = false; });

const P1 = { moveUp: 'w', moveDown: 's', moveLeft: 'a', moveRight: 'd', fireUp: 'arrowup', fireDown: 'arrowdown', fireLeft: 'arrowleft', fireRight: 'arrowright' };
const P2 = { moveUp: 'i', moveDown: 'k', moveLeft: 'j', moveRight: 'l', fireUp: 't', fireDown: 'g', fireLeft: 'f', fireRight: 'h' };

function padSnapshot(idx) {
  const pads = (typeof navigator !== 'undefined' && navigator.getGamepads) ? navigator.getGamepads() : [];
  return (pads && pads[idx]) ? pads[idx] : null;
}
function padAxis(pad, n) { const v = pad.axes[n]; return (typeof v === 'number') ? v : 0; }
function padButton(pad, n) { return pad.buttons && pad.buttons[n] ? pad.buttons[n].pressed : false; }

// ввод игрока: клавиатурная схема + геймпад (если подключён)
function readInput(p, dt) {
  let mx = 0, my = 0, fx = 0, fy = 0;
  const k = p.padIdx === null ? (p.slot === 0 ? P1 : P2) : null;
  if (k) {
    if (KEYS[k.moveLeft]) mx -= 1;
    if (KEYS[k.moveRight]) mx += 1;
    if (KEYS[k.moveUp]) my -= 1;
    if (KEYS[k.moveDown]) my += 1;
    if (KEYS[k.fireLeft]) fx -= 1;
    if (KEYS[k.fireRight]) fx += 1;
    if (KEYS[k.fireUp]) fy -= 1;
    if (KEYS[k.fireDown]) fy += 1;
  }
  const pad = p.padIdx === null ? null : padSnapshot(p.padIdx);
  if (pad) {
    const lx = padAxis(pad, 0), ly = padAxis(pad, 1);
    if (Math.abs(lx) > 0.25) mx = clamp(mx + lx, -1, 1);
    if (Math.abs(ly) > 0.25) my = clamp(my + ly, -1, 1);
    if (padAxis(pad, 2) !== undefined) {
      const rx = padAxis(pad, 2), ry = padAxis(pad, 3);
      if (Math.abs(rx) > 0.35) fx = rx;
      if (Math.abs(ry) > 0.35) fy = ry;
      if (fx === 0 && fy === 0 && (padButton(pad, 0) || padButton(pad, 1) || padButton(pad, 2) || padButton(pad, 3))) {
        if (p.lastAimX !== undefined) { fx = p.lastAimX; fy = p.lastAimY; }
      }
    }
  }
  const l = Math.sqrt(mx * mx + my * my);
  if (l > 1) { mx /= l; my /= l; }
  const fl = Math.sqrt(fx * fx + fy * fy);
  if (fl > 1) { fx /= fl; fy /= fl; }
  return { mx: mx, my: my, fx: fx, fy: fy, fl: fl };
}

// СОСТОЯНИЕ ИГРЫ ------------------------------------------------

const G = {
  mode: 'menu', // menu, game, sandbox
  depth: 0,
  rooms: null, // map 'x,y' -> room
  curX: 0, curY: 0,
  players: [],
  tears: [],
  bullets: [],
  enemies: [],
  pickups: [],
  particles: [],
  explosions: [],
  lasers: [],
  itemsShown: [],
  score: 0,
  time: 0,
  paused: false,
  gameOver: false,
  sandbox: { panel: false, god: true, coins: 99, freeItems: true },
  shake: 0
};

function curRoom() { return G.rooms[G.curX + ',' + G.curY]; }

function playerStats(p) {
  const s = {
    dmg: p.base.dmg, tears: p.base.tears, speed: p.base.speed, range: p.base.range,
    shotSize: p.base.shotSize, multishot: p.base.multishot, orbitals: p.base.orbitals,
    luck: p.base.luck, knockback: 0.15, invulnBonus: 0.2
  };
  for (let i = 0; i < p.items.length; i++) applyItemStats(s, p.items[i], p);
  return s;
}function applyItemStats(s, item, p) {
  if (item.dmg) s.dmg += item.dmg;
  if (item.tears) s.tears += item.tears;
  if (item.speed) s.speed += item.speed;
  if (item.range) s.range += item.range;
  if (item.shotSize) s.shotSize += item.shotSize;
  if (item.multishot) s.multishot += item.multishot;
  if (item.orbitals) s.orbitals += item.orbitals;
  if (item.luck) s.luck += item.luck;
  if (item.knockback) s.knockback += item.knockback;
  if (item.invulnBonus) s.invulnBonus += item.invulnBonus;
  if (item.dmgMult) s.dmg *= item.dmgMult;
  if (item.piercing) s.piercing = true;
  if (item.homing) s.homing = true;
  if (item.explosive) s.explosive = true;
  if (item.bounce) s.bounce = true;
  if (item.chill) s.chill = true;
  if (item.burn) s.burn = true;
  if (item.poison) s.poison = true;
}

function makePlayer(slot, charIdx, padIdx) {
  const c = CHARS[charIdx];
  return {
    slot: slot, charIdx: charIdx, padIdx: (padIdx === undefined ? null : padIdx),
    base: c, x: 0, y: 0, r: c.flags.tinyHitbox ? 12 : 17,
    maxHp: c.hp * 2, hp: c.hp * 2, soul: 0, coins: 5,
    items: [], cd: 0, invuln: 0, dead: false,
    aimX: 1, aimY: 0, lastAimX: 1, lastAimY: 0, lastMoved: 0,
    orbAngles: [], shieldFlash: 0
  };
}

// ГЕНЕРАЦИЯ ЭТАЖА ----------------------------------------------

function floorKey(x, y) { return x + ',' + y; }

function makeRoom(room) {
  room.visited = false;
  room.cleared = false;
  room.entered = false;
  room.layout = randPick(LAYOUTS.slice());
  room.enemies = [];
  room.pickups = [];
  room.pedestals = [];
  room.hatch = null;
  room.shopPaid = {};
  if (room.type === 'treasure' || room.type === 'bossAfter') room.pedestals.push({ x: VIEW_W / 2, y: ROFF_Y + TILE * 2.2, item: randPick(ITEMS.slice()), taken: false, price: 0 });
  return room;
}

function genFloor(depth) {
  const rooms = {};
  const maxRooms = 9 + Math.min(7, depth);
  const open = [[0, 0]];
  rooms['0,0'] = makeRoom({ x: 0, y: 0, type: 'start' });
  const deadEnds = [];
  let count = 1;
  let guard = 0;
  while (count < maxRooms && guard < 300) {
    guard++;
    const [bx, by] = randPick(open);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const [dx, dy] = randPick(dirs);
    const nx = bx + dx, ny = by + dy;
    const key = floorKey(nx, ny);
    if (rooms[key]) continue;
    if (Math.abs(nx) > 4 || Math.abs(ny) > 4) continue;
    let neighbors = 0;
    const nd = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < 4; i++) { if (rooms[floorKey(nx + nd[i][0], ny + nd[i][1])]) neighbors++; }
    if (neighbors > 1) continue;
    rooms[key] = makeRoom({ x: nx, y: ny, type: 'normal' });
    open.push([nx, ny]);
    count++;
  }
  // dead ends для особых комнат
  for (const key in rooms) {
    const r = rooms[key];
    if (r.type === 'start') continue;
    let neighbors = 0;
    const nd = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < 4; i++) { if (rooms[floorKey(r.x + nd[i][0], r.y + nd[i][1])]) neighbors++; }
    if (neighbors === 1) deadEnds.push(r);
  }
  function takeDeadEnd() {
    for (let i = 0; i < deadEnds.length; i++) { if (!deadEnds[i].special) { const r = deadEnds[i]; r.special = true; return r; } }
    return null;
  }
  const bossRoom = takeDeadEnd() || randPick(deadEnds);
  bossRoom.type = 'boss';
  const treasure = takeDeadEnd();
  if (treasure) treasure.type = 'treasure';
  const shop = takeDeadEnd();
  if (shop) {
    shop.type = 'shop';
    for (let i = 0; i < 3; i++) shop.pedestals.push({ x: VIEW_W / 2 + (i - 1) * 120, y: ROFF_Y + TILE * 2.2, item: randPick(ITEMS.slice()), taken: false, price: 15 });
    shop.pedestals.push({ x: VIEW_W / 2, y: ROFF_Y + TILE * 4.6, item: null, taken: false, price: 3, heartSale: true });
  }
  return rooms;
}

// СПАВН СУЩНОСТЕЙ ------------------------------------------------

function roomCenterX() { return VIEW_W / 2; }
function roomCenterY() { return ROFF_Y + TILE * ROOM_H / 2; }

function spawnEnemy(def, x, y) {
  const scale = 1 + 0.35 * G.depth;
  const e = {
    def: def, x: x, y: y, r: def.r,
    hp: Math.round(def.hp * (def.boss ? (1 + 0.3 * G.depth) : scale)),
    maxHp: Math.round(def.hp * (def.boss ? (1 + 0.3 * G.depth) : scale)),
    speed: def.speed, dmg: def.dmg, t: 0, cd: def.shoot ? randInt(1, 3) : 0,
    vx: 0, vy: 0, chillT: 0, burnT: 0, poisonT: 0, flash: 0, state: 0, stT: 0, dead: false,
    boss: !!def.boss, hitT: 0
  };
  e.uid = uidCounter++;
  G.enemies.push(e);
  return e;
}

function spawnPickup(kind, x, y) {
  G.pickups.push({ kind: kind, x: x, y: y, t: 0, bob: Math.random() * 6.28 });
}
// ПЕРЕХОД МЕЖДУ КОМНАТАМИ ---------------------------------------

function buildRoomIfNew(room) {
  if (room.built) return;
  room.built = true;
  if (room.type === 'boss') {
    const bdef = BOSSES[FLOORS[G.depth].boss - 1];
    const b = spawnEnemy(bdef, roomCenterX(), ROFF_Y + TILE * 2.2);
    b.isBoss = true;
  } else if (room.type === 'normal') {
    const pool = FLOORS[G.depth].pool;
    const n = randInt(2, 3) + Math.min(4, Math.floor(G.depth * 0.8));
    for (let i = 0; i < n; i++) {
      let sx = randInt(2, ROOM_W - 3), sy = randInt(1, ROOM_H - 2);
      let tries = 0;
      while (cellSolid(room, sx, sy) && tries < 20) { sx = randInt(2, ROOM_W - 3); sy = randInt(1, ROOM_H - 2); tries++; }
      const eid = randPick(pool);
      spawnEnemy(ENEMIES[eid - 1], ROFF_X + (sx + 0.5) * TILE, ROFF_Y + (sy + 0.5) * TILE);
    }
  }
}

function cellSolid(room, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= ROOM_W || cy >= ROOM_H) return true;
  const v = room.layout[cy][cx];
  return v === 1;
}
function cellPit(room, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= ROOM_W || cy >= ROOM_H) return false;
  return room.layout[cy][cx] === 2;
}

function roomHasEnemies(room) { return room.enemies.length > 0; }

function tryTransition(p) {
  const room = curRoom();
  if (!room.cleared && room.type !== 'start') return false;
  const cx = ROFF_X, cw = TILE * ROOM_W, cy = ROFF_Y, ch = TILE * ROOM_H;
  let nx = G.curX, ny = G.curY;
  if (p.y < ROFF_Y + 28 && p.x > VIEW_W / 2 - DOOR_W / 2 && p.x < VIEW_W / 2 + DOOR_W / 2) ny -= 1;
  else if (p.y > ROFF_Y + TILE * ROOM_H - 28 && p.x > VIEW_W / 2 - DOOR_W / 2 && p.x < VIEW_W / 2 + DOOR_W / 2) ny += 1;
  else if (p.x < ROFF_X + 28 && p.y > roomCenterY() - DOOR_W / 2 && p.y < roomCenterY() + DOOR_W / 2) nx -= 1;
  else if (p.x > ROFF_X + TILE * ROOM_W - 28 && p.y > roomCenterY() - DOOR_W / 2 && p.y < roomCenterY() + DOOR_W / 2) nx += 1;
  else return false;
  if (!G.rooms[floorKey(nx, ny)]) return false;
  // сохраняем сущности текущей комнаты
  room.enemies = G.enemies;
  room.pickups = G.pickups;
  G.curX = nx; G.curY = ny;
  const target = curRoom();
  target.visited = true;
  if (!target.built) {
    G.enemies = []; G.pickups = [];
    buildRoomIfNew(target);
    target.enemies = G.enemies;
    target.pickups = [];
  }
  G.tears = []; G.bullets = []; G.lasers = []; G.explosions = []; G.particles = [];
  G.enemies = target.enemies;
  G.pickups = target.pickups;
  // расставляем игроков у входа
  const ox = G.curX, oy = G.curY;
  for (const q of G.players) {
    if (ny !== G.curY) {
      q.x = VIEW_W / 2 + (q === p ? 0 : 30);
      q.y = ny < G.curY ? ROFF_Y + TILE * ROOM_H - q.r - 10 : ROFF_Y + q.r + 10;
    } else {
      q.y = roomCenterY();
      q.x = nx < G.curX ? ROFF_X + TILE * ROOM_W - q.r - 10 : ROFF_X + q.r + 10;
    }
  }
  void ox;
  if (!target.entered) {
    target.entered = true;
    if (target.type === 'normal' || target.type === 'boss') target.cleared = G.enemies.length === 0;
    else target.cleared = true;
  }
  playSound('door');
  return true;
}

// СТРЕЛЬБА И СЛЁЗЫ ----------------------------------------------

function fireTear(p, dirx, diry, stats) {
  if (dirx === 0 && diry === 0) { dirx = p.aimX; diry = p.aimY; }
  if (dirx === 0 && diry === 0) return;
  const n = stats.multishot;
  const speed = 420;
  const base = Math.atan2(diry, dirx);
  for (let i = 0; i < n; i++) {
    const spread = (n > 1) ? (i - (n - 1) / 2) * 0.16 : 0;
    const a = base + spread;
    G.tears.push({
      x: p.x, y: p.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      r: 6 * stats.shotSize, dmg: stats.dmg, range: stats.range * 120, traveled: 0,
      owner: p, color: p.base.accent, hitSet: {}, dying: 0
    });
  }
  playSound('shoot');
}
function updateTears(dt) {
  for (const t of G.tears) {
    if (t.dying > 0) { t.dying -= dt; continue; }
    if (t.homing) {
      let best = null, bd = 1e9;
      for (const e of G.enemies) { const d = dist(t.x, t.y, e.x, e.y); if (d < bd && d < 260) { bd = d; best = e; } }
      if (best) {
        const a = Math.atan2(best.y - t.y, best.x - t.x);
        t.vx = t.vx * 0.9 + Math.cos(a) * 60;
        t.vy = t.vy * 0.9 + Math.sin(a) * 60;
      }
    }
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.traveled += Math.sqrt(t.vx * t.vx + t.vy * t.vy) * dt;
    if (t.bounce) {
      const cx = Math.floor((t.x - ROFF_X) / TILE), cy = Math.floor((t.y - ROFF_Y) / TILE);
      if (cellSolid(curRoom(), cx, cy)) {
        const px = Math.floor((t.x - t.vx * dt - ROFF_X) / TILE);
        if (px !== cx) t.vx *= -1; else t.vy *= -1;
        t.traveled -= 60;
      }
    }
    if (t.traveled > t.range) t.dying = 0.15;
  }
  // попадания
  for (const t of G.tears) {
    if (t.dying > 0) continue;
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (t.hitSet[e.uid] && t.pierce) continue;
      if (dist(t.x, t.y, e.x, e.y) < e.r + t.r) {
        if (t.hitSet[e.uid]) { if (!t.pierce) { t.dying = 0.1; } continue; }
        t.hitSet[e.uid || 0] = true;
        damageEnemy(e, t.dmg, t);
        if (!t.pierce) t.dying = 0.1;
        if (t.explosive) explode(t.x, t.y, 60, t.dmg * 0.7, t.owner);
        break;
      }
    }
  }
  G.tears = G.tears.filter(function (t) { return t.dying <= 0; });
}

// УРОН -----------------------------------------------------------

let uidCounter = 1;
function damageEnemy(e, dmg, src) {
  if (e.dead) return;
  if (e.def.ai === 'host' && e.state === 0 && !e.isBoss) return; // Домовник неуязвим, пока закрыт
  e.hp -= dmg;
  e.flash = 0.12;
  if (src && src.owner) {
    const st = playerStats(src.owner);
    if (st.knockback && !e.isBoss) {
      const a = Math.atan2(e.y - src.owner.y, e.x - src.owner.x);
      e.vx += Math.cos(a) * 140 * st.knockback;
      e.vy += Math.sin(a) * 140 * st.knockback;
    }
    if (st.chill) e.chillT = Math.max(e.chillT, 2.0);
    if (st.burn) e.burnT = Math.max(e.burnT, 3.0);
    if (st.poison) e.poisonT = Math.max(e.poisonT, 3.0);
  }
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  e.dead = true;
  G.score += (e.def.xp || 12) * (e.isBoss ? 30 : 10);
  playSound('kill');
  spawnBurst(e.x, e.y, e.def.color, e.isBoss ? 40 : 8);
  if (e.def.flags && e.def.flags.explodeOnDeath) explode(e.x, e.y, 70, 2.5, null);
  if (e.isBoss) onBossDead(e);
  const roll = Math.random();
  if (roll < 0.25) spawnPickup('coin', e.x, e.y);
  else if (roll < 0.32) spawnPickup('heart', e.x, e.y);
}

function onBossDead(e) {
  const room = curRoom();
  room.cleared = true;
  room.pedestals.push({ x: VIEW_W / 2, y: ROFF_Y + TILE * 1.6, item: randPick(ITEMS.slice()), taken: false, price: 0 });
  if (G.depth >= FLOORS.length - 1) {
    G.gameWon = true;
    playSound('boss');
    return;
  }
  room.hatch = { x: VIEW_W / 2, y: ROFF_Y + TILE * 4.4, t: 0 };
  playSound('boss');
}

function damagePlayer(p, amount, fromX, fromY) {
  if (p.dead || p.invuln > 0) return;
  let dmg = amount;
  const st = playerStats(p);
  if (p.soul > 0) { p.soul = Math.max(0, p.soul - dmg); }
  else p.hp -= dmg;
  p.invuln = 1.0 + st.invulnBonus + (p.base.flags.godAfterHit ? 1.2 : 0);
  p.shieldFlash = 0.4;
  G.shake = Math.min(12, G.shake + 6);
  playSound('hurt');
  spawnBurst(p.x, p.y, '#c43c3c', 10);
  if (p.hp <= 0 && p.soul <= 0) {
    p.dead = true;
    spawnBurst(p.x, p.y, p.base.color, 24);
    if (G.players.every(function (q) { return q.dead; })) {
      G.gameOver = true;
      playSound('death');
    }
  }
}

function explode(x, y, radius, dmg, owner) {
  G.explosions.push({ x: x, y: y, r: radius, t: 0.35, max: 0.35 });
  for (const e of G.enemies) { if (!e.dead && dist(x, y, e.x, e.y) < radius + e.r) damageEnemy(e, dmg, null); }
  for (const p of G.players) { if (!p.dead && dist(x, y, p.x, p.y) < radius + p.r) damagePlayer(p, 1, x, y); }
  G.shake = Math.min(14, G.shake + 8);
  playSound('boom');
}
// ИИ ВРАГОВ ------------------------------------------------------

function enemyShoot(e, count, spread, speed) {
  const target = nearestPlayer(e);
  if (!target) return;
  const base = Math.atan2(target.y - e.y, target.x - e.x);
  for (let i = 0; i < count; i++) {
    const a = base + (count > 1 ? (i - (count - 1) / 2) * (spread === 6.283185307 ? 6.283185307 / count : spread) : 0);
    G.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 7, dmg: 1, t: 0, color: e.def.color });
  }
  playSound('eshoot');
}

function nearestPlayer(e) {
  let best = null, bd = 1e9;
  for (const p of G.players) {
    if (p.dead) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function moveWithCollision(e, dx, dy) {
  const room = curRoom();
  const canGhost = e.def.flags && e.def.flags.ghost;
  let nx = e.x + dx;
  if (!canGhost) {
    const cx = Math.floor((nx + (dx > 0 ? e.r : -e.r) - ROFF_X) / TILE);
    const cy = Math.floor((e.y - ROFF_Y) / TILE);
    if (cellSolid(room, cx, cy) || cellPit(room, cx, cy)) nx = e.x;
  }
  e.x = nx;
  let ny = e.y + dy;
  if (!canGhost) {
    const cy = Math.floor((ny + (dy > 0 ? e.r : -e.r) - ROFF_Y) / TILE);
    const cx = Math.floor((e.x - ROFF_X) / TILE);
    if (cellSolid(room, cx, cy) || cellPit(room, cx, cy)) ny = e.y;
  }
  e.y = ny;
  const cx0 = ROFF_X + e.r, cx1 = ROFF_X + TILE * ROOM_W - e.r, cy0 = ROFF_Y + e.r, cy1 = ROFF_Y + TILE * ROOM_H - e.r;
  e.x = clamp(e.x, cx0, cx1);
  e.y = clamp(e.y, cy0, cy1);
}

function updateEnemy(e, dt) {
  e.t += dt;
  if (e.flash > 0) e.flash -= dt;
  if (e.chillT > 0) e.chillT -= dt;
  if (e.burnT > 0) { e.burnT -= dt; e.hp -= 1.2 * dt; if (e.hp <= 0) { killEnemy(e); return; } }
  if (e.poisonT > 0) { e.poisonT -= dt; e.hp -= 1.0 * dt; if (e.hp <= 0) { killEnemy(e); return; } }
  const slow = e.chillT > 0 ? 0.45 : 1;
  const target = nearestPlayer(e);
  const ai = e.def.ai;
  if (e.burnT > 0 && Math.random() < 0.3) spawnBurst(e.x, e.y - e.r * 0.5, '#d97f4a', 1);
  if (e.poisonT > 0 && Math.random() < 0.3) spawnBurst(e.x, e.y - e.r * 0.5, '#4ac45a', 1);

  if (ai === 'chase' || ai === 'tank' || ai === 'berserker') {
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      let sp = e.speed * slow;
      if (ai === 'berserker') sp = e.speed * slow * (1 + (1 - e.hp / e.maxHp) * 1.6);
      e.vx = e.vx * 0.9 + Math.cos(a) * sp * dt * 6;
      e.vy = e.vy * 0.9 + Math.sin(a) * sp * dt * 6;
      moveWithCollision(e, e.vx * dt * 10, e.vy * dt * 10);
    }
  } else if (ai === 'fly') {
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x) + Math.sin(e.t * 4) * 0.9;
      moveWithCollision(e, Math.cos(a) * e.speed * dt * slow, Math.sin(a) * e.speed * dt * slow);
    }
  } else if (ai === 'hover') {
    if (target) {
      const d = dist(e.x, e.y, target.x, target.y);
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      const dir = d > 220 ? 1 : (d < 150 ? -1 : 0);
      moveWithCollision(e, Math.cos(a) * e.speed * dt * dir * slow, Math.sin(a) * e.speed * dt * dir * slow);
      e.y += Math.sin(e.t * 3) * 12 * dt;
    }
  } else if (ai === 'hopper') {
    e.stT -= dt;
    if (e.state === 0 && e.stT <= 0 && target) {
      e.state = 1; e.stT = 0.45;
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      e.vx = Math.cos(a) * 260; e.vy = Math.sin(a) * 260;
    } else if (e.state === 1) {
      moveWithCollision(e, e.vx * dt * slow, e.vy * dt * slow);
      if (e.stT <= 0) { e.state = 0; e.stT = 0.8; }
    }
  } else if (ai === 'spider') {
    e.stT -= dt;
    if (e.stT <= 0 && target) {
      e.state = 1; e.stT = 0.3;
      const a = Math.atan2(target.y - e.y, target.x - e.x) + (Math.random() - 0.5) * 0.8;
      e.vx = Math.cos(a) * 320; e.vy = Math.sin(a) * 320;
    } else if (e.state === 1) {
      moveWithCollision(e, e.vx * dt * slow, e.vy * dt * slow);
      if (e.stT <= 0) { e.state = 0; e.stT = randInt(4, 9) / 10; }
    }
  } else if (ai === 'charger') {
    if (e.state === 0) {
      e.stT -= dt;
      if (e.stT <= 0 && target) {
        e.state = 1; e.stT = 1.1;
        const a = Math.abs(target.x - e.x) > Math.abs(target.y - e.y) ? (target.x > e.x ? 0 : Math.PI) : (target.y > e.y ? 1.5707963 : -1.5707963);
        e.vx = Math.cos(a) * 330; e.vy = Math.sin(a) * 330;
      }
    } else {
      moveWithCollision(e, e.vx * dt, e.vy * dt);
      if (e.stT <= 0) { e.state = 0; e.stT = 1.0; }
    }
  } else if (ai === 'turret' || ai === 'host') {
    if (ai === 'host') {
      e.stT -= dt;
      if (e.state === 0 && e.stT <= 0) { e.state = 1; e.stT = 1.6; }
      else if (e.state === 1 && e.stT <= 0) { e.state = 0; e.stT = randInt(15, 25) / 10; }
    }
    if (ai !== 'host' || e.state === 1) {
      e.cd -= dt;
      if (e.cd <= 0 && target) {
        const sh = e.def.shoot;
        enemyShoot(e, sh.count, sh.spread, sh.speed);
        e.cd = sh.cd;
      }
    }
  } else if (ai === 'ghost') {
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      moveWithCollision(e, Math.cos(a) * e.speed * dt * slow, Math.sin(a) * e.speed * dt * slow);
    }
  } else if (ai === 'spawner') {
    e.cd -= dt;
    if (e.cd <= 0) {
      const flyDef = ENEMIES[1];
      spawnEnemy(flyDef, e.x + randInt(-20, 20), e.y + randInt(-20, 20));
      e.cd = 4.5;
    }
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      moveWithCollision(e, Math.cos(a) * e.speed * dt * slow, Math.sin(a) * e.speed * dt * slow);
    }
  } else if (ai === 'mimic') {
    if (e.state === 0) {
      if (target && dist(e.x, e.y, target.x, target.y) < 60) { e.state = 1; playSound('hurt'); }
    } else if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      moveWithCollision(e, Math.cos(a) * e.speed * dt * slow, Math.sin(a) * e.speed * dt * slow);
    }
  } else if (ai === 'bossFly') {
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x) + Math.sin(e.t * 2) * 1.2;
      moveWithCollision(e, Math.cos(a) * 85 * dt, Math.sin(a) * 85 * dt);
    }
    e.cd -= dt;
    if (e.cd <= 0) {
      const child = e.def.spawnChild;
      spawnEnemy(ENEMIES[child.id - 1], e.x + randInt(-40, 40), e.y + randInt(-40, 40));
      e.cd = child.cd;
    }
  } else if (ai === 'bossGurdy') {
    e.cd -= dt;
    if (e.cd <= 0) { const sh = e.def.shoot; enemyShoot(e, sh.count, sh.spread, sh.speed); e.cd = sh.cd; }
    if (Math.random() < 0.4) spawnBurst(e.x + randInt(-e.r, e.r), e.y + randInt(-e.r, e.r), e.def.color, 1);
  } else if (ai === 'bossJumper') {
    e.stT -= dt;
    if (e.state === 0 && e.stT <= 0) {
      e.state = 1; e.stT = 0.5;
      const a = Math.atan2(roomCenterY() - e.y, roomCenterX() - e.x);
      e.vx = Math.cos(a) * 90; e.vy = Math.sin(a) * 90;
      if (target) { const b = Math.atan2(target.y - e.y, target.x - e.x); e.vx = Math.cos(b) * 200; e.vy = Math.sin(b) * 200; }
    } else if (e.state === 1) {
      moveWithCollision(e, e.vx * dt, e.vy * dt);
      if (e.stT <= 0) { e.state = 0; e.stT = 1.2; explode(e.x, e.y, 80, 1.2, null); }
    }
    e.cd -= dt;
    if (e.cd <= 0) { const sh = e.def.shoot; enemyShoot(e, sh.count, sh.spread, sh.speed); e.cd = sh.cd; }
  } else if (ai === 'bossWorm') {
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      e.vx = e.vx * 0.95 + Math.cos(a) * 120 * dt;
      e.vy = e.vy * 0.95 + Math.sin(a) * 120 * dt;
      const l = Math.sqrt(e.vx * e.vx + e.vy * e.vy);
      if (l > 150) { e.vx = e.vx / l * 150; e.vy = e.vy / l * 150; }
      moveWithCollision(e, e.vx * dt, e.vy * dt);
    }
    e.cd -= dt;
    if (e.cd <= 0) { const sh = e.def.shoot; enemyShoot(e, sh.count, sh.spread, sh.speed); e.cd = sh.cd; }
    if (Math.random() < 0.5) spawnBurst(e.x + randInt(-20, 20), e.y + randInt(-20, 20), e.def.color, 1);
  } else if (ai === 'bossEye') {
    e.cd -= dt;
    if (e.cd <= 0) {
      if (Math.random() < 0.35) {
        const target2 = nearestPlayer(e);
        if (target2) {
          const a = Math.atan2(target2.y - e.y, target2.x - e.x);
          G.lasers.push({ x: e.x, y: e.y, a: a, t: 0.9, warn: 0.55, w: 26, dmg: 1, owner: e });
        }
        e.cd = 2.2;
      } else { const sh = e.def.shoot; enemyShoot(e, sh.count, sh.spread, sh.speed); e.cd = sh.cd; }
    }
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      moveWithCollision(e, Math.cos(a) * 30 * dt, Math.sin(a) * 30 * dt);
    }
  } else if (ai === 'bossCharger') {
    if (e.state === 0) {
      e.stT -= dt;
      if (e.stT <= 0 && target) {
        e.state = 1; e.stT = 1.6;
        const a = Math.atan2(target.y - e.y, target.x - e.x);
        e.vx = Math.cos(a) * 380; e.vy = Math.sin(a) * 380;
      }
    } else {
      moveWithCollision(e, e.vx * dt, e.vy * dt);
      G.shake = Math.max(G.shake, 3);
      if (e.stT <= 0) { e.state = 0; e.stT = 1.2; }
    }
    e.cd -= dt;
    if (e.cd <= 0) { const child = e.def.spawnChild; spawnEnemy(ENEMIES[child.id - 1], e.x + randInt(-30, 30), e.y + randInt(-30, 30)); e.cd = child.cd; }
  } else if (ai === 'bossTank') {
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      moveWithCollision(e, Math.cos(a) * 26 * dt, Math.sin(a) * 26 * dt);
    }
    e.cd -= dt;
    if (e.cd <= 0) { const sh = e.def.shoot; enemyShoot(e, sh.count, sh.spread, sh.speed); e.cd = sh.cd; }
  } else if (ai === 'bossFinal') {
    const phase = e.hp / e.maxHp < 0.5 ? 2 : 1;
    if (target) {
      const a = Math.atan2(target.y - e.y, target.x - e.x) + Math.sin(e.t * 1.7) * 0.8;
      moveWithCollision(e, Math.cos(a) * 70 * dt * phase, Math.sin(a) * 70 * dt * phase);
    }
    e.cd -= dt;
    if (e.cd <= 0) {
      const roll = Math.random();
      if (roll < 0.4) { enemyShoot(e, 10, 6.283185307, 200); e.cd = 2.0; }
      else if (roll < 0.7) {
        const target2 = nearestPlayer(e);
        if (target2) {
          for (let i = 0; i < 3; i++) G.lasers.push({ x: e.x, y: e.y, a: Math.atan2(target2.y - e.y, target2.x - e.x) + (i - 1) * 0.35, t: 0.9, warn: 0.55, w: 22, dmg: 1, owner: e });
        }
        e.cd = 2.6;
      } else {
        const child = e.def.spawnChild;
        for (let i = 0; i < 3; i++) spawnEnemy(ENEMIES[child.id - 1], e.x + randInt(-60, 60), e.y + randInt(-60, 60));
        e.cd = 3.5;
      }
    }
  }

  // контактный урон
  for (const p of G.players) {
    if (p.dead) continue;
    if (dist(e.x, e.y, p.x, p.y) < e.r + p.r) damagePlayer(p, e.dmg, e.x, e.y);
  }
}

// ПУЛИ ВРАГОВ И ЛАЗЕРЫ ------------------------------------------

function updateBullets(dt) {
  for (const b of G.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt;
    const cx = Math.floor((b.x - ROFF_X) / TILE), cy = Math.floor((b.y - ROFF_Y) / TILE);
    if (cellSolid(curRoom(), cx, cy) || b.t > 6) b.dying = true;
    for (const p of G.players) {
      if (!p.dead && dist(b.x, b.y, p.x, p.y) < p.r + b.r) {
        damagePlayer(p, 0.5, b.x, b.y);
        b.dying = true;
      }
    }
    // дроны-спутники сбивают пули
    for (const p of G.players) {
      for (const o of p.orbitalsArr || []) {
        if (dist(b.x, b.y, o.x, o.y) < 14 + b.r) { b.dying = true; spawnBurst(b.x, b.y, '#a3c4d9', 3); }
      }
    }
  }
  G.bullets = G.bullets.filter(function (b) { return !b.dying; });
  for (const l of G.lasers) {
    l.t -= dt;
    if (l.t < l.warn) {
      for (const p of G.players) {
        if (p.dead) continue;
        // расстояние от точки до луча
        const dx = p.x - l.x, dy = p.y - l.y;
        const ca = Math.cos(l.a), sa = Math.sin(l.a);
        const proj = dx * ca + dy * sa;
        const perp = Math.abs(-dx * sa + dy * ca);
        if (proj > 0 && perp < l.w / 2 + p.r) damagePlayer(p, 1, l.x, l.y);
      }
    }
  }
  G.lasers = G.lasers.filter(function (l) { return l.t > 0; });
}
// ДРОНЫ-СПУТНИКИ --------------------------------------------------

function updateOrbitals(dt) {
  for (const p of G.players) {
    const st = playerStats(p);
    const n = st.orbitals;
    if (!p.orbitalsArr) p.orbitalsArr = [];
    while (p.orbitalsArr.length < n) p.orbitalsArr.push({ a: 0 });
    while (p.orbitalsArr.length > n) p.orbitalsArr.pop();
    for (let i = 0; i < p.orbitalsArr.length; i++) {
      const o = p.orbitalsArr[i];
      o.a = (o.a || 0) + dt * 2.4;
      o.x = p.x + Math.cos(o.a + i * 6.283185307 / n) * 46;
      o.y = p.y + Math.sin(o.a + i * 6.283185307 / n) * 46;
    }
  }
}

// ПИКАПЫ И ПЬЕДЕСТАЛЫ --------------------------------------------

function updatePickups(dt) {
  for (const it of G.pickups) it.t += dt;
  const room = curRoom();
  G.pickups = G.pickups.filter(function (it) {
    for (const p of G.players) {
      if (p.dead) continue;
      if (dist(it.x, it.y, p.x, p.y) < p.r + 14) {
        if (it.kind === 'coin') { p.coins++; playSound('coin'); return false; }
        if (it.kind === 'heart') {
          const st = playerStats(p);
          if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + 2); playSound('heal'); return false; }
          if (st && p.soul < p.maxHp) { p.soul = Math.min(p.maxHp, p.soul + 2); playSound('heal'); return false; }
        }
      }
    }
    return true;
  });
  if (room.pickups !== G.pickups) room.pickups = G.pickups;
  for (const ped of curRoom().pedestals) {
    if (ped.taken) continue;
    for (const p of G.players) {
      if (p.dead) continue;
      if (dist(ped.x, ped.y, p.x, p.y) < p.r + 20) {
        if (ped.price > p.coins) continue;
        if (ped.heartSale) { if (p.hp >= p.maxHp && p.soul >= p.maxHp) continue; p.coins -= ped.price; if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 2); else p.soul = Math.min(p.maxHp, p.soul + 2); ped.taken = true; playSound('heal'); }
        else { p.coins -= ped.price; giveItem(p, ped.item); ped.taken = true; }
        G.itemsShown.push({ name: ped.heartSale ? 'Сердце' : ped.item.name, desc: ped.heartSale ? 'Восстановление' : ped.item.desc, t: 0 });
      }
    }
  }
}

function giveItem(p, item) {
  p.items.push(item);
  const st = item;
  if (st.maxHp) { p.maxHp += st.maxHp * 2; }
  if (st.heal) p.hp = Math.min(p.maxHp, p.hp + st.heal * 2);
  if (st.soulHp) p.soul = Math.min(p.maxHp, p.soul + st.soulHp * 2);
  if (st.coins) p.coins += st.coins;
  playSound('item');
  G.itemsShown.push({ name: item.name, desc: item.desc, t: 0 });
}
// ЧАСТИЦЫ И ЗВУК ---------------------------------------------------

function spawnBurst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283185307;
    const s = 40 + Math.random() * 120;
    G.particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0.4 + Math.random() * 0.4, color: color, r: 2 + Math.random() * 3 });
  }
}

let audioCtx = null;
function playSound(kind) {
  if (typeof AudioContext === 'undefined') return;
  if (!audioCtx) { try { audioCtx = new AudioContext(); } catch (e) { return; } }
  if (audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) {} }
  const t = audioCtx.currentTime;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.connect(g); g.connect(audioCtx.destination);
  const cfg = {
    shoot: [520, 780, 0.04, 0.03, 'square'],
    kill: [180, 60, 0.15, 0.08, 'sawtooth'],
    hurt: [300, 120, 0.25, 0.12, 'triangle'],
    boom: [120, 40, 0.4, 0.2, 'sawtooth'],
    coin: [900, 1300, 0.1, 0.06, 'square'],
    heal: [600, 900, 0.2, 0.08, 'sine'],
    item: [500, 1000, 0.35, 0.1, 'sine'],
    boss: [90, 40, 0.7, 0.2, 'sawtooth'],
    death: [400, 60, 0.9, 0.2, 'triangle'],
    eshoot: [400, 250, 0.08, 0.04, 'triangle'],
    door: [220, 320, 0.12, 0.06, 'sine'],
    select: [700, 900, 0.08, 0.05, 'square']
  }[kind] || [440, 440, 0.1, 0.05, 'sine'];
  o.type = cfg[4];
  o.frequency.setValueAtTime(cfg[0], t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, cfg[1]), t + cfg[2]);
  g.gain.setValueAtTime(cfg[3], t);
  g.gain.exponentialRampToValueAtTime(0.001, t + cfg[2]);
  o.start(t); o.stop(t + cfg[2] + 0.02);
}

// ОЧИСТКА КОМНАТЫ И ПЕРЕХОД --------------------------------------

function updateRoomClear(dt) {
  const room = curRoom();
  G.enemies = G.enemies.filter(function (e) { return !e.dead; });
  if (room.enemies !== G.enemies) room.enemies = G.enemies;
  if (!room.cleared && room.enemies.length === 0 && room.built) {
    room.cleared = true;
    playSound('door');
    if (room.type === 'normal' && Math.random() < 0.22) spawnPickup(Math.random() < 0.6 ? 'coin' : 'heart', roomCenterX() + randInt(-60, 60), roomCenterY() + randInt(-40, 40));
  }
}
// ОБНОВЛЕНИЕ ИГРОКОВ ---------------------------------------------

function updatePlayer(p, dt) {
  if (p.dead) return;
  const st = playerStats(p);
  const inp = readInput(p, dt);
  const sp = 155 * st.speed;
  p.x += inp.mx * sp * dt;
  p.y += inp.my * sp * dt;
  if (inp.mx !== 0 || inp.my !== 0) p.lastMoved = 0.1;
  p.lastMoved -= dt;
  // столкновение со стенами и ямами
  const room = curRoom();
  const cx0 = ROFF_X + p.r, cx1 = ROFF_X + TILE * ROOM_W - p.r, cy0 = ROFF_Y + p.r, cy1 = ROFF_Y + TILE * ROOM_H - p.r;
  if (p.x < cx0) p.x = cx0;
  if (p.x > cx1) p.x = cx1;
  if (p.y < cy0) p.y = cy0;
  if (p.y > cy1) p.y = cy1;
  const cellX = Math.floor((p.x - ROFF_X) / TILE), cellY = Math.floor((p.y - ROFF_Y) / TILE);
  if (cellSolid(room, cellX, cellY)) {
    const centerX = ROFF_X + (cellX + 0.5) * TILE, centerY = ROFF_Y + (cellY + 0.5) * TILE;
    if (Math.abs(p.x - centerX) > Math.abs(p.y - centerY)) p.x += p.x < centerX ? -2.5 : 2.5;
    else p.y += p.y < centerY ? -2.5 : 2.5;
  } else if (cellPit(room, cellX, cellY)) {
    const centerX = ROFF_X + (cellX + 0.5) * TILE, centerY = ROFF_Y + (cellY + 0.5) * TILE;
    if (Math.abs(p.x - centerX) > Math.abs(p.y - centerY)) p.x += p.x < centerX ? -2.5 : 2.5;
    else p.y += p.y < centerY ? -2.5 : 2.5;
  }
  // стрельба
  if (inp.fl > 0) { p.aimX = inp.fx; p.aimY = inp.fy; p.lastAimX = inp.fx; p.lastAimY = inp.fy; }
  p.cd -= dt;
  const fireDelay = Math.max(0.12, 1 / st.tears);
  if (inp.fl > 0 && p.cd <= 0) {
    p.cd = fireDelay;
    fireTear(p, p.aimX, p.aimY, st);
    if (p.base.flags.crit && Math.random() < 0.02 + p.base.luck * 0.05) { /* крит обрабатывается в попадании через luck */ }
  }
  if (p.invuln > 0) p.invuln -= dt;
  if (p.shieldFlash > 0) p.shieldFlash -= dt;
  // переходы
  tryTransition(p);
}

function interactKey(p) {
  const room = curRoom();
  for (const ped of room.pedestals) {
    if (!ped.taken && dist(ped.x, ped.y, p.x, p.y) < 52) {
      if (ped.price > p.coins) continue;
      if (ped.heartSale) { if (p.hp >= p.maxHp && p.soul >= p.maxHp) continue; p.coins -= ped.price; if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 2); else p.soul = Math.min(p.maxHp, p.soul + 2); ped.taken = true; playSound('heal'); }
      else { p.coins -= ped.price; giveItem(p, ped.item); ped.taken = true; }
      G.itemsShown.push({ name: ped.heartSale ? 'Сердце' : ped.item.name, desc: ped.heartSale ? 'Восстановление' : ped.item.desc, t: 0 });
    }
  }
  if (room.hatch && dist(room.hatch.x, room.hatch.y, p.x, p.y) < 60) goDown();
}

function goDown() {
  G.depth++;
  G.rooms = genFloor(G.depth);
  G.curX = 0; G.curY = 0;
  G.tears = []; G.bullets = []; G.enemies = []; G.pickups = []; G.lasers = []; G.explosions = [];
  for (const p of G.players) { p.x = roomCenterX(); p.y = roomCenterY() + 40; }
  const room = curRoom();
  room.visited = true; room.built = true; room.cleared = true;
  playSound('door');
}
