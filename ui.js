// LACRIMA: цикл, рендер, меню, HUD, песочница
// Часть 2. Требует data.js и engine.js.

const UI = {
  state: 'title', // title, chars, play, gameover, victory
  menuSel: 0,
  coop: false,
  charSel1: 0,
  charSel2: 1,
  selTarget: 0,
  clickButtons: [],
  sandboxSel: 0,
  sandboxPage: 0
};

// ---------- Методы игрового объекта ----------
function attachGameMethods(g) {
  g.notify = function (msg) { this.toasts.push({ msg: msg, t: 3.0 }); };
  g.spawnPickup = function (type, x, y, amount) { this.pickups.push({ type: type, x: x, y: y, amount: amount || 1, t: 0 }); };
  g.eachPedestal = function (fn) { this.pedestals.forEach(fn); };
  g.onPlayerDeath = function (p) {
    const alive = this.players.some(function (q) { return !q.dead; });
    if (!alive) {
      this.overStats = { floor: this.floorIdx + 1, kills: this.kills, items: 0 };
      this.players.forEach(function (q) { q.items.forEach(function () { g.overStats.items++; }); });
      UI.state = 'gameover';
    } else {
      gameNotify(p.char.name + ' выбывает!');
    }
  };
  g.onBossKilled = function (e) {
    this.kills++;
    const room = this.floor.current;
    room.cleared = true;
    gameAddParticles(e.x, e.y, 40, '#d9d94a');
    if (this.floorIdx >= FLOORS.length - 1) {
      UI.state = 'victory';
      return;
    }
    this.pedestals.push({ x: e.x, y: e.y - 10, item: nextItem(), taken: false, price: 0 });
    this.hatch = { x: e.x, y: e.y + 50 };
    gameNotify('Босс повержен! Люк открыт.');
  };
}

// ---------- Игровой апдейт ----------
function updateGame(dt) {
  game.time += dt;
  game.shake = Math.max(0, game.shake - 40 * dt);
  game.toasts.forEach(function (t) { t.t -= dt; });
  game.toasts = game.toasts.filter(function (t) { return t.t > 0; });
  const room = game.floor.current;
  game.players.forEach(function (p) { updatePlayer(p, room, dt, game); });
  updateOrbitals(game, dt);
  updateTears(game, dt, room);
  updateEnemies(game, room, dt);
  updateEnemyBullets(game, room, dt);
  updateParticles(dt);
  // Контакт врагов и игроков
  game.enemies.forEach(function (e) {
    if (e.invulnerable) return;
    if (e.ai === 'mimic' && e.state === 0) return;
    game.players.forEach(function (p) {
      if (p.dead) return;
      if (dist2(e.x, e.y, p.x, p.y) < (e.r + p.r) * (e.r + p.r)) {
        damagePlayer(p, e.def.dmg * (1 + 0.12 * game.floorIdx), game);
      }
    });
  });
  // Подбор предметов
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const pk = game.pickups[i];
    pk.t += dt;
    let taken = false;
    game.players.forEach(function (p) {
      if (p.dead || taken) return;
      if (dist2(pk.x, pk.y, p.x, p.y) < (p.r + 12) * (p.r + 12)) {
        if (pk.type === 'coin') { p.coins += 1; AudioSys.pickup(); taken = true; }
        else if (pk.type === 'heart') { if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + 1); AudioSys.pickup(); taken = true; } }
        else if (pk.type === 'soul') { p.soulHp += 1; AudioSys.pickup(); taken = true; }
      }
    });
    if (taken) game.pickups.splice(i, 1);
  }
  // Люк на следующий этаж
  if (game.hatch) {
    game.players.forEach(function (p) {
      if (p.dead) return;
      if (dist2(p.x, p.y, game.hatch.x, game.hatch.y) < 34 * 34) {
        game.hatch = null;
        changeFloor(1);
      }
    });
  }
  // Очистка комнаты
  if (!room.cleared && room.type !== 'start' && game.enemies.length === 0 && !game.roomResetNeeded) {
    onRoomCleared(room);
  }
  tryDoorTransition();
  if (Input.pressed('Escape') || Input.pressed('KeyP')) game.paused = !game.paused;
  if (game.mode === 'sandbox' && Input.sandboxPressed()) game.sandboxPanel = !game.sandboxPanel;
}
// ---------- Рендер ----------
function drawRoom() {
  const fl = FLOORS[game.floorIdx];
  ctx.fillStyle = fl.accent;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const ox = ROFF_X, oy = ROFF_Y, w = ROOM_W * TILE, h = ROOM_H * TILE;
  ctx.fillStyle = fl.wall;
  ctx.fillRect(ox - 30, oy - 30, w + 60, h + 60);
  ctx.fillStyle = fl.floor;
  ctx.fillRect(ox, oy, w, h);
  // Плитки пола
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  for (let r = 1; r < ROOM_H; r++) {
    ctx.beginPath();
    ctx.moveTo(ox, oy + r * TILE);
    ctx.lineTo(ox + w, oy + r * TILE);
    ctx.stroke();
  }
  for (let c = 1; c < ROOM_W; c++) {
    ctx.beginPath();
    ctx.moveTo(ox + c * TILE, oy);
    ctx.lineTo(ox + c * TILE, oy + h);
    ctx.stroke();
  }
  const room = game.floor.current;
  for (let r = 0; r < ROOM_H; r++) {
    for (let c = 0; c < ROOM_W; c++) {
      const t = room.grid[r][c];
      if (t === 1) {
        const x = ox + c * TILE, y = oy + r * TILE;
        ctx.fillStyle = fl.accent;
        roundRect(x + 4, y + 4, TILE - 8, TILE - 8, 8);
        ctx.fill();
        ctx.fillStyle = '#8a8a7a';
        roundRect(x + 7, y + 7, TILE - 14, TILE - 14, 6);
        ctx.fill();
      } else if (t === 2) {
        const x = ox + c * TILE, y = oy + r * TILE;
        ctx.fillStyle = '#141210';
        roundRect(x + 3, y + 3, TILE - 6, TILE - 6, 10);
        ctx.fill();
      }
    }
  }
  // Двери
  drawDoor(1, 0, room, fl);
  drawDoor(-1, 0, room, fl);
  drawDoor(0, -1, room, fl);
  drawDoor(0, 1, room, fl);
  if (game.hatch) {
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(game.hatch.x, game.hatch.y, 26, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = '#d9c24a';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawDoor(dx, dy, room, fl) {
  const open = doorOpen(room, dx, dy);
  let x, y, w, h;
  if (dx === 1) { x = ROFF_X + ROOM_W * TILE - 26; y = ROFF_Y + ROOM_H * TILE / 2 - DOOR_H / 2; w = 30; h = DOOR_H; }
  else if (dx === -1) { x = ROFF_X - 4; y = ROFF_Y + ROOM_H * TILE / 2 - DOOR_H / 2; w = 30; h = DOOR_H; }
  else if (dy === -1) { x = ROFF_X + ROOM_W * TILE / 2 - DOOR_W / 2; y = ROFF_Y - 4; w = DOOR_W; h = 30; }
  else { x = ROFF_X + ROOM_W * TILE / 2 - DOOR_W / 2; y = ROFF_Y + ROOM_H * TILE - 26; w = DOOR_W; h = 30; }
  ctx.fillStyle = open ? '#3c3020' : '#241c14';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = open ? '#d9c24a' : '#6c563c';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
}function drawPlayer(p) {
  if (p.dead) return;
  const bob = Math.sin(game.time * 8 + p.idx) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 16, 14, 6, 0, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = p.invulnT > 0 && Math.floor(p.invulnT * 10) % 2 === 0 ? '#ffffff' : p.char.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, p.r, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = p.char.accent;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob - 10, p.r * 0.75, 3.4, 6.1);
  ctx.fill();
  // Глаза в сторону прицела
  const ax = p.aimMem.x, ay = p.aimMem.y;
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(p.x - 5 + ax * 4, p.y - 3 + bob + ay * 3, 2.6, 0, 6.2832);
  ctx.arc(p.x + 5 + ax * 4, p.y - 3 + bob + ay * 3, 2.6, 0, 6.2832);
  ctx.fill();
  p.orbitalList = p.orbitalList || [];
  p.orbitalList.forEach(function (o) {
    ctx.fillStyle = '#d9d9f0';
    ctx.beginPath();
    ctx.arc(o.x, o.y, 9, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = '#6c6c8a';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}
function drawEnemies() {
  game.enemies.forEach(function (e) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + e.r * 0.8, e.r * 0.8, e.r * 0.3, 0, 0, 6.2832);
    ctx.fill();
    if (e.invulnerable) ctx.globalAlpha = 0.55;
    if (e.chillT > 0) ctx.globalAlpha = 0.8;
    if (e.ai === 'mimic' && e.state === 0) {
      ctx.fillStyle = '#a6843c';
      roundRect(e.x - 18, e.y - 14, 36, 28, 4);
      ctx.fill();
      ctx.fillStyle = '#6c5626';
      ctx.fillRect(e.x - 2, e.y - 14, 4, 28);
    } else {
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#1a1410';
      ctx.beginPath();
      ctx.arc(e.x - e.r * 0.3, e.y - e.r * 0.15, e.r * 0.18, 0, 6.2832);
      ctx.arc(e.x + e.r * 0.3, e.y - e.r * 0.15, e.r * 0.18, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (e.hp < e.maxHp && !e.boss) {
      const w = e.r * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 8, w, 4);
      ctx.fillStyle = '#c43c3c';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 8, w * clamp(e.hp / e.maxHp, 0, 1), 4);
    }
  });
  // Лучи
  game.beams.forEach(function (bm) {
    const len = 470;
    const x2 = bm.x + Math.cos(bm.a) * len, y2 = bm.y + Math.sin(bm.a) * len;
    if (bm.telegraph) {
      ctx.strokeStyle = 'rgba(212,60,60,0.35)';
      ctx.lineWidth = 12;
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 8;
    }
    ctx.beginPath();
    ctx.moveTo(bm.x, bm.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });
}function drawTears() {
  game.tears.forEach(function (t) {
    ctx.fillStyle = t.crit ? '#f0d24a' : '#bfe3f2';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.35, 0, 6.2832);
    ctx.fill();
  });
  game.enemyBullets.forEach(function (b) {
    ctx.fillStyle = '#d94a4a';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, 6.2832);
    ctx.fill();
  });
}
function drawPickupsAndPedestals() {
  game.pickups.forEach(function (pk) {
    const bob = Math.sin(pk.t * 6) * 2;
    if (pk.type === 'coin') {
      ctx.fillStyle = '#d9c24a';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 7, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#a6843c';
      ctx.fillRect(pk.x - 1.5, pk.y - 3 + bob, 3, 6);
    } else {
      const col = pk.type === 'heart' ? '#d94a4a' : '#5a5ad9';
      drawHeartShape(pk.x, pk.y + bob, col, 9);
    }
  });
  game.pedestals.forEach(function (pd) {
    if (pd.taken) return;
    ctx.fillStyle = '#6c6c5a';
    roundRect(pd.x - 16, pd.y + 6, 32, 18, 4);
    ctx.fill();
    const bob = Math.sin(game.time * 3 + pd.x) * 3;
    ctx.fillStyle = pd.item.color;
    ctx.beginPath();
    ctx.arc(pd.x, pd.y - 12 + bob, 11, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pd.item.name, pd.x, pd.y - 34 + bob);
    if (pd.price) {
      ctx.fillStyle = '#d9c24a';
      ctx.fillText(pd.price + ' монет', pd.x, pd.y + 40);
    }
  });
  particles.forEach(function (p) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  });
  ctx.globalAlpha = 1;
}
function drawHeartShape(x, y, color, s) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x - s * 0.4, y - s * 0.3, s * 0.45, 0, 6.2832);
  ctx.arc(x + s * 0.4, y - s * 0.3, s * 0.45, 0, 6.2832);
  ctx.moveTo(x - s * 0.82, y - s * 0.15);
  ctx.lineTo(x, y + s * 0.75);
  ctx.lineTo(x + s * 0.82, y - s * 0.15);
  ctx.fill();
}function drawHUD() {
  // Сердца и статы каждого игрока
  game.players.forEach(function (p, i) {
    const bx = 16, by = 16 + i * 74;
    ctx.fillStyle = 'rgba(20,16,12,0.55)';
    roundRect(bx - 6, by - 6, 210, 66, 8);
    ctx.fill();
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f0ede4';
    ctx.fillText(p.char.name + (p.dead ? ' (выбыл)' : ''), bx, by + 2);
    for (let h = 0; h < p.maxHp; h++) {
      const hx = bx + 8 + h * 22, hy = by + 18;
      drawHeartShape(hx, hy, '#3a2a2a', 9);
      const fill = clamp(p.hp - h, 0, 1);
      if (fill > 0) drawHeartShape(hx, hy, '#d94a4a', 9 * fill);
    }
    for (let h = 0; h < p.soulHp; h++) {
      const hx = bx + 8 + (p.maxHp + h) * 22;
      if (hx > bx + 200) break;
      drawHeartShape(hx, by + 18, '#5a5ad9', 9);
    }
    ctx.fillStyle = '#d9c24a';
    ctx.fillText('Монеты: ' + p.coins + '  Урон: ' + p.stats.dmg.toFixed(1) + '  Темп: ' + p.stats.tears.toFixed(1), bx, by + 48);
  });
  // Название этажа
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Этаж ' + (game.floorIdx + 1) + ': ' + FLOORS[game.floorIdx].name, VIEW_W / 2, 26);
  // Миникарта
  drawMinimap();
  // Полоса босса
  const boss = game.enemies.find(function (e) { return e.boss; });
  if (boss) {
    const bw = 300;
    ctx.fillStyle = 'rgba(20,16,12,0.6)';
    roundRect(VIEW_W / 2 - bw / 2 - 4, VIEW_H - 44, bw + 8, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#c43c3c';
    ctx.fillRect(VIEW_W / 2 - bw / 2, VIEW_H - 40, bw * clamp(boss.hp / boss.maxHp, 0, 1), 16);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(boss.def.name, VIEW_W / 2, VIEW_H - 52);
  }
  // Тосты
  ctx.font = '13px sans-serif';
  game.toasts.forEach(function (t, i) {
    ctx.fillStyle = 'rgba(20,16,12,0.7)';
    const w = ctx.measureText(t.msg).width + 20;
    roundRect(VIEW_W / 2 - w / 2, VIEW_H - 70 - i * 26, w, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#f0ede4';
    ctx.fillText(t.msg, VIEW_W / 2, VIEW_H - 55 - i * 26);
  });
  if (game.paused) {
    ctx.fillStyle = 'rgba(10,8,6,0.7)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('Пауза', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '14px sans-serif';
    ctx.fillText('Esc - продолжить. М - вернуться в меню.', VIEW_W / 2, VIEW_H / 2 + 24);
    UI.clickButtons.push({ x: VIEW_W / 2 - 110, y: VIEW_H / 2 + 44, w: 220, h: 30, label: 'В меню', fn: function () { UI.state = 'title'; game = null; } });
  }
}
function drawMinimap() {
  const mw = 22, mh = 15;
  const bx = VIEW_W - 190, by = 12;
  ctx.fillStyle = 'rgba(20,16,12,0.55)';
  roundRect(bx - 8, by - 6, 186, 110, 8);
  ctx.fill();
  Object.keys(game.floor.rooms).forEach(function (k) {
    const r = game.floor.rooms[k];
    if (!r.visited) {
      // показываем только посещённые и соседние с посещёнными
    }
    const known = r.visited || neighborOf(game.floor.current, r.gx - game.floor.current.gx, r.gy - game.floor.current.gy) === r;
    if (!known) return;
    const x = bx + 80 + r.gx * (mw + 3), y = by + 44 + r.gy * (mh + 3);
    ctx.fillStyle = r === game.floor.current ? '#d9c24a' : (r.cleared ? '#6c6c5a' : '#8a5a4a');
    ctx.fillRect(x, y, mw, mh);
    if (r.type === 'boss') {
      ctx.fillStyle = '#c43c3c';
      ctx.fillRect(x + 2, y + 2, mw - 4, mh - 4);
    }
    if (r.type === 'treasure') {
      ctx.fillStyle = '#4ad9b1';
      ctx.fillRect(x + 2, y + 2, mw - 4, mh - 4);
    }
    if (r.type === 'shop') {
      ctx.fillStyle = '#4a7fc1';
      ctx.fillRect(x + 2, y + 2, mw - 4, mh - 4);
    }
  });
  if (game.players[0].flags.ghostVision) {
    Object.keys(game.floor.rooms).forEach(function (k) {
      const r = game.floor.rooms[k];
      if (r.visited) return;
      const x = bx + 80 + r.gx * (mw + 3), y = by + 44 + r.gy * (mh + 3);
      ctx.strokeStyle = 'rgba(217,217,74,0.5)';
      ctx.strokeRect(x, y, mw, mh);
    });
  }
}
// ---------- Панель песочницы ----------
function drawSandboxPanel() {
  if (!game.sandboxPanel) return;
  const px = 250, py = 90, pw = 460, ph = 370;
  ctx.fillStyle = 'rgba(16,14,12,0.92)';
  roundRect(px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = '#d9c24a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f0ede4';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ПЕСОЧНИЦА', px + pw / 2, py + 30);
  ctx.font = '12px sans-serif';
  ctx.fillText('Tab - закрыть панель. God Mode: ' + (game.godMode ? 'вкл' : 'выкл'), px + pw / 2, py + 48);
  UI.clickButtons.push({ x: px + pw - 130, y: py + 36, w: 120, h: 22, label: 'God Mode', fn: function () { game.godMode = !game.godMode; } });
  // Вкладки
  const tabs = ['enemies', 'items', 'actions'];
  const tabNames = { enemies: 'Враги', items: 'Предметы', actions: 'Действия' };
  tabs.forEach(function (t, i) {
    const bx = px + 16 + i * 140;
    const sel = game.sandboxTab === t;
    ctx.fillStyle = sel ? '#d9c24a' : '#3a342c';
    roundRect(bx, py + 58, 130, 26, 6);
    ctx.fill();
    ctx.fillStyle = sel ? '#1a1610' : '#f0ede4';
    ctx.fillText(tabNames[t], bx + 65, py + 76);
    UI.clickButtons.push({ x: bx, y: py + 58, w: 130, h: 26, label: tabNames[t], fn: (function (tab) { return function () { game.sandboxTab = tab; }; })(t) });
  });
  if (game.sandboxTab === 'enemies') {
    const per = 4;
    const maxPage = Math.ceil(ENEMIES.length / per);
    game.sandboxPage = ((game.sandboxPage % maxPage) + maxPage) % maxPage;
    ENEMIES.slice(game.sandboxPage * per, game.sandboxPage * per + per).forEach(function (en, i) {
      const bx = px + 20 + i * 105, by = py + 110;
      ctx.fillStyle = '#3a342c';
      roundRect(bx, by, 96, 60, 6);
      ctx.fill();
      ctx.fillStyle = en.color;
      ctx.beginPath();
      ctx.arc(bx + 48, by + 22, 13, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#f0ede4';
      ctx.font = '11px sans-serif';
      const lines = splitText(en.name, 14);
      lines.forEach(function (ln, li) { ctx.fillText(ln, bx + 48, by + 44 + li * 13); });
      UI.clickButtons.push({ x: bx, y: by, w: 96, h: 60, label: en.name, fn: (function (id, ex, ey) { return function () { spawnSandboxEnemy(id, ex, ey); }; })(en.id, VIEW_W / 2, VIEW_H / 2) });
    });
    ctx.fillStyle = '#f0ede4';
    ctx.fillText('< ' + (game.sandboxPage + 1) + ' / ' + maxPage + ' > (кнопки слева/справа)', px + pw / 2, py + ph - 12);
    UI.clickButtons.push({ x: px + 20, y: py + ph - 32, w: 30, h: 24, label: '<', fn: function () { game.sandboxPage--; } });
    UI.clickButtons.push({ x: px + pw - 50, y: py + ph - 32, w: 30, h: 24, label: '>', fn: function () { game.sandboxPage++; } });
  }
  if (game.sandboxTab === 'items') {
    const per = 8;
    const maxPage = Math.ceil(ITEMS.length / per);
    game.sandboxPage = ((game.sandboxPage % maxPage) + maxPage) % maxPage;
    ITEMS.slice(game.sandboxPage * per, game.sandboxPage * per + per).forEach(function (it, i) {
      const bx = px + 20 + (i % 4) * 105, by = py + 110 + Math.floor(i / 4) * 66;
      ctx.fillStyle = '#3a342c';
      roundRect(bx, by, 96, 58, 6);
      ctx.fill();
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(bx + 20, by + 20, 9, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#f0ede4';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'left';
      splitText(it.name, 10).slice(0, 2).forEach(function (ln, li) { ctx.fillText(ln, bx + 32, by + 14 + li * 12); });
      ctx.textAlign = 'center';
      UI.clickButtons.push({ x: bx, y: by, w: 96, h: 58, label: it.name, fn: (function (item) { return function () { game.players.filter(function (p) { return !p.dead; }).forEach(function (p) { applyItem(p, item, game); }); }; })(it) });
    });
    UI.clickButtons.push({ x: px + 20, y: py + ph - 32, w: 30, h: 24, label: '<', fn: function () { game.sandboxPage--; } });
    UI.clickButtons.push({ x: px + pw - 50, y: py + ph - 32, w: 30, h: 24, label: '>', fn: function () { game.sandboxPage++; } });
  }
  if (game.sandboxTab === 'actions') {
    const acts = [
      { label: '+10 монет всем', fn: function () { game.players.forEach(function (p) { p.coins += 10; }); } },
      { label: 'Полное здоровье', fn: function () { game.players.forEach(function (p) { p.hp = p.maxHp; p.soulHp += 2; }); } },
      { label: 'Очистить комнату', fn: function () { game.enemies.length = 0; } },
      { label: 'Спавн сокровищницы', fn: function () { game.pedestals.push({ x: VIEW_W / 2, y: VIEW_H / 2, item: nextItem(), taken: false, price: 0 }); } },
      { label: 'Этаж +1', fn: function () { changeFloor(1); } },
      { label: 'Этаж -1', fn: function () { changeFloor(-1); } }
    ];
    acts.forEach(function (a, i) {
      const bx = px + 20 + (i % 2) * 215, by = py + 110 + Math.floor(i / 2) * 50;
      ctx.fillStyle = '#3a342c';
      roundRect(bx, by, 205, 40, 6);
      ctx.fill();
      ctx.fillStyle = '#f0ede4';
      ctx.font = '12px sans-serif';
      ctx.fillText(a.label, bx + 102, by + 24);
      UI.clickButtons.push({ x: bx, y: by, w: 205, h: 40, label: a.label, fn: a.fn });
    });
  }
  ctx.textAlign = 'center';
}
function splitText(s, maxChars) {
  const words = s.split(' ');
  const lines = [''];
  words.forEach(function (w) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length > maxChars) lines.push(w);
    else lines[lines.length - 1] = (cur + ' ' + w).trim();
  });
  return lines;
}
function spawnSandboxEnemy(id, x, y) {
  game.enemies.push(makeEnemy(id, x, y, game.floorIdx, false));
  AudioSys.pickup();
}
// ---------- Меню ----------
function drawMenu() {
  ctx.fillStyle = '#141014';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Декоративные слёзы
  for (let i = 0; i < 14; i++) {
    const x = (i * 71 + 40) % VIEW_W;
    const y = (game ? 0 : 0) + 30 + (i * 97) % (VIEW_H - 40);
    ctx.fillStyle = 'rgba(120,160,200,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, 14 + (i % 3) * 6, 0, 6.2832);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#bfe3f2';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText('LACRIMA', VIEW_W / 2, 110);
  ctx.fillStyle = '#8a96a8';
  ctx.font = '16px sans-serif';
  ctx.fillText('Рогалик-песочница о слезах подземелья', VIEW_W / 2, 140);
  UI.clickButtons = [];
  if (UI.state === 'title') {
    const btns = [
      { label: 'Играть', fn: function () { UI.state = 'chars'; } },
      { label: 'Песочница', fn: function () { initGame('sandbox', UI.charSel1, UI.charSel2); UI.state = 'play'; } },
      { label: 'Управление', fn: function () { UI.state = 'help'; } }
    ];
    btns.forEach(function (b, i) {
      drawMenuButton(VIEW_W / 2 - 130, 200 + i * 64, 260, 48, b.label, i === UI.menuSel);
      UI.clickButtons.push({ x: VIEW_W / 2 - 130, y: 200 + i * 64, w: 260, h: 48, label: b.label, fn: b.fn });
    });
    ctx.fillStyle = '#6c7686';
    ctx.font = '13px sans-serif';
    ctx.fillText('Steam Remote Play Together: запусти игру через Steam как стороннюю игру и пригласи друзей.', VIEW_W / 2, VIEW_H - 40);
  }
  if (UI.state === 'chars') {
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Выбор персонажей', VIEW_W / 2, 70);
    const modeBtn = UI.coop ? 'Режим: 2 игрока' : 'Режим: 1 игрок';
    drawMenuButton(VIEW_W / 2 - 110, 84, 220, 34, modeBtn, false);
    UI.clickButtons.push({ x: VIEW_W / 2 - 110, y: 84, w: 220, h: 34, label: modeBtn, fn: function () { UI.coop = !UI.coop; } });
    CHARS.forEach(function (c, i) {
      const col = i % 6, row = Math.floor(i / 6);
      const bx = 60 + col * 142, by = 140 + row * 128;
      const sel1 = i === UI.charSel1, sel2 = UI.coop && i === UI.charSel2;
      ctx.fillStyle = sel1 || sel2 ? '#d9c24a' : '#2a2420';
      roundRect(bx, by, 130, 116, 8);
      ctx.fill();
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(bx + 65, by + 34, 20, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(bx + 65, by + 20, 14, 3.4, 6.1);
      ctx.fill();
      ctx.fillStyle = '#f0ede4';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(c.name, bx + 65, by + 72);
      ctx.font = '9px sans-serif';
      ctx.fillStyle = '#a8b0a0';
      splitText(c.desc, 20).slice(0, 3).forEach(function (ln, li) { ctx.fillText(ln, bx + 65, by + 86 + li * 10); });
      if (sel1) { ctx.strokeStyle = '#4a7fc1'; ctx.lineWidth = 3; ctx.strokeRect(bx - 2, by - 2, 134, 120); }
      if (sel2) { ctx.strokeStyle = '#c44a4a'; ctx.lineWidth = 3; ctx.strokeRect(bx - 5, by - 5, 140, 126); }
      UI.clickButtons.push({ x: bx, y: by, w: 130, h: 116, label: c.name, fn: (function (idx) { return function () { if (UI.coop && UI.selTarget === 1) { UI.charSel2 = idx; UI.selTarget = 0; } else { UI.charSel1 = idx; } }; })(i) });
    });
    if (UI.coop) {
      drawMenuButton(VIEW_W / 2 - 210, VIEW_H - 56, 200, 36, 'Выбрать: Игрок 1', UI.selTarget === 0);
      UI.clickButtons.push({ x: VIEW_W / 2 - 210, y: VIEW_H - 56, w: 200, h: 36, label: 'P1', fn: function () { UI.selTarget = 0; } });
      drawMenuButton(VIEW_W / 2 + 10, VIEW_H - 56, 200, 36, 'Выбрать: Игрок 2', UI.selTarget === 1);
      UI.clickButtons.push({ x: VIEW_W / 2 + 10, y: VIEW_H - 56, w: 200, h: 36, label: 'P2', fn: function () { UI.selTarget = 1; } });
    }
    drawMenuButton(VIEW_W / 2 - 130, VIEW_H - 112, 260, 44, UI.coop ? 'Начать вдвоём' : 'Начать (1 игрок)', false);
    UI.clickButtons.push({ x: VIEW_W / 2 - 130, y: VIEW_H - 112, w: 260, h: 44, label: 'start', fn: function () { initGame(UI.coop ? 'coop' : 'single', UI.charSel1, UI.charSel2); UI.state = 'play'; } });
  }
  if (UI.state === 'help') {
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Управление', VIEW_W / 2, 80);
    ctx.font = '15px sans-serif';
    const lines = [
      'Игрок 1: WASD - ходьба, стрелки - стрельба, E - действие',
      'Игрок 2: IJKL - ходьба, TFHG - стрельба (или геймпад)',
      'Геймпады: стик слева - ходьба, стик справа - стрельба, X - действие',
      'Tab - панель песочницы (в режиме песочницы), Esc/P - пауза',
      'Монеты за врагов. Магазин: подойди к полке и нажми E',
      'После босса открывается люк на следующий этаж',
      '8 этажей, 8 боссов, 12 персонажей, 36 предметов, 14 врагов',
      'Steam Remote Play Together превращает локальный кооп в онлайн'
    ];
    lines.forEach(function (ln, i) { ctx.fillText(ln, VIEW_W / 2, 130 + i * 32); });
    drawMenuButton(VIEW_W / 2 - 100, VIEW_H - 70, 200, 40, 'Назад', false);
    UI.clickButtons.push({ x: VIEW_W / 2 - 100, y: VIEW_H - 70, w: 200, h: 40, label: 'back', fn: function () { UI.state = 'title'; } });
  }
  if (UI.state === 'gameover') {
    ctx.fillStyle = 'rgba(60,10,10,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('ПОДПОЛЬЕ ПОГЛОТИЛО ВАС', VIEW_W / 2, 200);
    ctx.font = '18px sans-serif';
    const st = game ? game.overStats : null;
    if (st) ctx.fillText('Этаж: ' + st.floor + '  Убито врагов: ' + st.kills + '  Предметов: ' + st.items, VIEW_W / 2, 260);
    drawMenuButton(VIEW_W / 2 - 220, 320, 200, 44, 'Заново', false);
    UI.clickButtons.push({ x: VIEW_W / 2 - 220, y: 320, w: 200, h: 44, label: 'retry', fn: function () { initGame(game.mode, UI.charSel1, UI.charSel2); UI.state = 'play'; } });
    drawMenuButton(VIEW_W / 2 + 20, 320, 200, 44, 'В меню', false);
    UI.clickButtons.push({ x: VIEW_W / 2 + 20, y: 320, w: 200, h: 44, label: 'menu', fn: function () { UI.state = 'title'; game = null; } });
  }
  if (UI.state === 'victory') {
    ctx.fillStyle = 'rgba(20,50,20,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f0ede4';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('ПРЕСТОЛ ПАЛ!', VIEW_W / 2, 210);
    ctx.font = '18px sans-serif';
    if (game) ctx.fillText('Все 8 этажей пройдены. Убито: ' + game.kills, VIEW_W / 2, 260);
    drawMenuButton(VIEW_W / 2 - 100, 320, 200, 44, 'В меню', false);
    UI.clickButtons.push({ x: VIEW_W / 2 - 100, y: 320, w: 200, h: 44, label: 'menu', fn: function () { UI.state = 'title'; game = null; } });
  }
}
function drawMenuButton(x, y, w, h, label, active) {
  ctx.fillStyle = active ? '#d9c24a' : '#2e2822';
  roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = active ? '#f0d24a' : '#6c563c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = active ? '#1a1610' : '#f0ede4';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
}
// ---------- Клик мыши ----------
canvas.addEventListener('mousedown', function (ev) {
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (VIEW_W / rect.width);
  const my = (ev.clientY - rect.top) * (VIEW_H / rect.height);
  UI.clickButtons.forEach(function (b) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) b.fn();
  });
});

// ---------- Главный цикл ----------
function frame(ts) {
  const dt = Math.min(0.033, (ts - lastFrame) / 1000 || 0.016);
  lastFrame = ts;
  fpsCounter = lerp(fpsCounter, 1 / Math.max(0.001, dt), 0.05);
  UI.clickButtons = [];
  if (UI.state === 'title' || UI.state === 'chars' || UI.state === 'help') {
    if (game) drawGame();
    else drawMenu();
  } else if (UI.state === 'play' && game) {
    if (!game.paused) updateGame(dt);
    drawGame();
    if (Input.pressed('KeyM')) { UI.state = 'title'; game = null; }
  } else if (UI.state === 'gameover' || UI.state === 'victory') {
    drawMenu();
  }
  Input.endFrame();
  requestAnimationFrame(frame);
}
function drawGame() {
  ctx.save();
  if (game.shake > 0) {
    ctx.translate(rnd(-game.shake, game.shake) * 0.4, rnd(-game.shake, game.shake) * 0.4);
  }
  drawRoom();
  drawPickupsAndPedestals();
  drawEnemies();
  drawTears();
  game.players.forEach(drawPlayer);
  ctx.restore();
  drawHUD();
  if (game.mode === 'sandbox') drawSandboxPanel();
}
Input.init();
requestAnimationFrame(frame);
