// LACRIMA: меню, цикл, рендер, HUD, песочница

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const MENU = {
  charIdx: 0, mode: 0, // 0 = 1 игрок, 1 = 2 игрока, 2 = песочница
  modes: ['1 игрок', '2 игрока', 'Песочница']
};

function startGame(charIdx, mode) {
  G.mode = mode === 2 ? 'sandbox' : 'game';
  G.depth = 0;
  G.rooms = genFloor(0);
  G.curX = 0; G.curY = 0;
  G.players = [makePlayer(0, charIdx, null)];
  if (mode === 1) G.players.push(makePlayer(1, (charIdx + 1) % CHARS.length, null));
  G.tears = []; G.bullets = []; G.enemies = []; G.pickups = []; G.particles = []; G.lasers = []; G.explosions = [];
  G.score = 0; G.time = 0; G.paused = false; G.gameOver = false; G.gameWon = false;
  G.itemsShown = [];
  G.sandbox = { panel: false, god: true, coins: 99, freeItems: true };
  const room = curRoom();
  room.visited = true; room.built = true; room.cleared = true;
  for (const p of G.players) { p.x = roomCenterX(); p.y = roomCenterY() + 40; }
  playSound('select');
}
function joinPlayer(charIdx, padIdx) {
  if (G.players.length >= 4) return;
  if (G.players.some(function (p) { return p.padIdx === padIdx; })) return;
  const p = makePlayer(G.players.length, charIdx, padIdx);
  p.x = roomCenterX() + (G.players.length) * 40;
  p.y = roomCenterY() + 40;
  G.players.push(p);
  playSound('select');
}

function onKeyPress(key, e) {
  if (G.mode === 'menu') {
    if (key === 'arrowleft' || key === 'a') { MENU.charIdx = (MENU.charIdx + CHARS.length - 1) % CHARS.length; playSound('select'); }
    if (key === 'arrowright' || key === 'd') { MENU.charIdx = (MENU.charIdx + 1) % CHARS.length; playSound('select'); }
    if (key === 'm') { MENU.mode = (MENU.mode + 1) % MENU.modes.length; playSound('select'); }
    if (key === 'enter') startGame(MENU.charIdx, MENU.mode);
    return;
  }
  if (G.gameOver) {
    if (key === 'enter') startGame(MENU.charIdx, MENU.mode);
    if (key === 'escape') G.mode = 'menu';
    return;
  }
  if (G.gameWon) {
    if (key === 'enter') startGame(MENU.charIdx, MENU.mode);
    if (key === 'escape') G.mode = 'menu';
    return;
  }
  if (key === 'escape' || key === 'p') { if (G.mode !== 'sandbox') G.paused = !G.paused; }
  if (key === 'tab') { if (G.mode === 'sandbox') { G.sandbox.panel = !G.sandbox.panel; e && e.preventDefault && e.preventDefault(); } }
  if (G.sandbox.panel && G.mode === 'sandbox') sandboxPanelKey(key);
  if (G.mode !== 'sandbox' && key === 'enter') joinPlayer((G.players[0].charIdx + G.players.length) % CHARS.length, null);
  if (key === 'e' && G.players.length > 0 && !G.players[0].dead) interactKey(G.players[0]);
  if (key === 'enter' && G.mode === 'sandbox' && G.players.length < 4) joinPlayer((G.players[0].charIdx + G.players.length) % CHARS.length, null);
}

window.addEventListener('gamepadconnected', function (e) {
  if (G.mode !== 'menu' && G.players.length < 4) {
    let freeIdx = null;
    for (let i = 0; i < 4; i++) {
      if (!G.players.some(function (p) { return p.padIdx === i; })) { freeIdx = i; break; }
    }
    if (freeIdx !== null) joinPlayer(randInt(0, CHARS.length - 1), freeIdx);
  }
});

function sandboxPanelKey(key) {
  const n = parseInt(key, 10);
  if (n >= 1 && n <= 9) {
    const def = ENEMIES[n - 1];
    if (def) spawnEnemy(def, roomCenterX() + randInt(-120, 120), roomCenterY() + randInt(-80, 80));
  }
  if (key === 'i') curRoom().pedestals.push({ x: roomCenterX(), y: ROFF_Y + TILE * 2.2, item: randPick(ITEMS.slice()), taken: false, price: 0 });
  if (key === 'c') { for (const p of G.players) p.coins += 20; }
  if (key === 'h') { for (const p of G.players) p.hp = p.maxHp; }
  if (key === 'n') goDown();
  if (key === 'v') G.sandbox.god = !G.sandbox.god;
}
// ОБНОВЛЕНИЕ ------------------------------------------------------

function update(dt) {
  if (G.mode === 'menu' || G.paused || G.gameOver || G.gameWon) return;
  G.time += dt;
  if (G.shake > 0) G.shake -= dt * 30;
  for (const p of G.players) updatePlayer(p, dt);
  if (G.mode === 'sandbox') {
    if (G.sandbox.god) for (const p of G.players) { p.invuln = 1; p.coins = 99; }
  }
  updateTears(dt);
  for (const e of G.enemies) { if (!e.dead) updateEnemy(e, dt); }
  updateBullets(dt);
  updateOrbitals(dt);
  updatePickups(dt);
  updateRoomClear(dt);
  for (const pt of G.particles) { pt.t -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.92; pt.vy *= 0.92; }
  G.particles = G.particles.filter(function (pt) { return pt.t > 0; });
  for (const ex of G.explosions) ex.t -= dt;
  G.explosions = G.explosions.filter(function (ex) { return ex.t > 0; });
  for (const is of G.itemsShown) is.t += dt;
  G.itemsShown = G.itemsShown.filter(function (is) { return is.t < 3; });
  const room = curRoom();
  if (room.hatch) room.hatch.t += dt;
}

// РЕНДЕР ----------------------------------------------------------

function rr(x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.fill();
}

function drawCircle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 6.283185307);
  ctx.fill();
}

function drawRoom() {
  const room = curRoom();
  const fl = FLOORS[G.depth];
  ctx.save();
  if (G.shake > 0) ctx.translate(randInt(-G.shake, G.shake) * 0.5, randInt(-G.shake, G.shake) * 0.5);
  rr(0, 0, VIEW_W, VIEW_H, 12, '#101014');
  // пол
  for (let ry = 0; ry < ROOM_H; ry++) {
    for (let rx = 0; rx < ROOM_W; rx++) {
      const x = ROFF_X + rx * TILE, y = ROFF_Y + ry * TILE;
      ctx.fillStyle = ((rx + ry) % 2 === 0) ? fl.floor : shade(fl.floor);
      ctx.fillRect(x, y, TILE, TILE);
      if (room.layout[ry][rx] === 1) drawRock(x, y);
      if (room.layout[ry][rx] === 2) drawPit(x, y);
    }
  }
  drawDoors(room, fl);
  // пьедесталы
  for (const ped of room.pedestals) {
    ctx.fillStyle = '#5a5a66';
    ctx.fillRect(ped.x - 14, ped.y + 6, 28, 14);
    if (!ped.taken) {
      if (ped.heartSale) drawHeart(ped.x, ped.y - 4, '#c43c3c');
      else { drawCircle(ped.x, ped.y - 4, 11, ped.item.color); ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', ped.x, ped.y - 1); }
      if (ped.price > 0) { ctx.fillStyle = '#ffd94a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ped.price + ' монет', ped.x, ped.y + 34); }
    }
  }
  if (room.hatch) {
    drawCircle(room.hatch.x, room.hatch.y, 22 + Math.sin(room.hatch.t * 3) * 2, '#1a1a24');
    drawCircle(room.hatch.x, room.hatch.y, 15, '#3c3c54');
    ctx.fillStyle = '#d9d9f0'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('СПУСК', room.hatch.x, room.hatch.y + 4);
  }
  drawEnemies();
  drawPickups();
  drawPlayers();
  drawTears();
  drawBullets();
  drawLasers();
  drawParticles();
  ctx.restore();
}

function shade(hex) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const k = 0.82;
  return 'rgb(' + Math.round(r * k) + ',' + Math.round(g * k) + ',' + Math.round(b * k) + ')';
}

function drawRock(x, y) {
  ctx.fillStyle = '#7a7a70';
  ctx.fillRect(x + 6, y + 4, TILE - 12, TILE - 8);
  ctx.fillStyle = '#96968a';
  ctx.fillRect(x + 6, y + 4, TILE - 12, 10);
  ctx.fillStyle = '#5c5c54';
  ctx.fillRect(x + 6, y + TILE - 12, TILE - 12, 4);
}

function drawPit(x, y) {
  ctx.fillStyle = '#0c0c10';
  ctx.fillRect(x + 4, y + 8, TILE - 8, TILE - 12);
  ctx.fillStyle = '#2a2a34';
  ctx.fillRect(x + 4, y + 4, TILE - 8, 6);
}
function drawDoors(room, fl) {
  const cx0 = ROFF_X, cx1 = ROFF_X + TILE * ROOM_W, cy0 = ROFF_Y, cy1 = ROFF_Y + TILE * ROOM_H;
  const openStyle = room.cleared || room.type === 'start';
  const mk = function (x, y, w, h, exists) {
    if (!exists) { ctx.fillStyle = '#101014'; ctx.fillRect(x, y, w, h); return; }
    ctx.fillStyle = openStyle ? fl.accent : '#2a2a30';
    ctx.fillRect(x, y, w, h);
    if (!openStyle) { ctx.fillStyle = '#4a4a56'; ctx.fillRect(x + 8, y + 8, w - 16, h - 16); }
  };
  mk(VIEW_W / 2 - DOOR_W / 2, cy0 - 34, DOOR_W, 34, !!G.rooms[floorKey(room.x, room.y - 1)]);
  mk(VIEW_W / 2 - DOOR_W / 2, cy1, DOOR_W, 34, !!G.rooms[floorKey(room.x, room.y + 1)]);
  mk(cx0 - 34, roomCenterY() - DOOR_W / 2, 34, DOOR_W, !!G.rooms[floorKey(room.x - 1, room.y)]);
  mk(cx1, roomCenterY() - DOOR_W / 2, 34, DOOR_W, !!G.rooms[floorKey(room.x + 1, room.y)]);
}

function drawEnemies() {
  for (const e of G.enemies) {
    if (e.dead) continue;
    const bounce = Math.sin(e.t * 6) * (e.isBoss ? 2 : 3);
    const y = e.y + bounce;
    if (e.def.ai === 'ghost') ctx.globalAlpha = 0.55;
    drawCircle(e.x, y, e.r, e.flash > 0 ? '#ffffff' : e.def.color);
    if (e.def.ai === 'host' && e.state === 0) {
      drawCircle(e.x, y - 4, e.r * 0.7, '#6c5238');
    }
    if (e.def.ai === 'mimic' && e.state === 0) {
      ctx.fillStyle = '#c9a23c';
      ctx.fillRect(e.x - e.r, y - e.r * 0.6, e.r * 2, e.r * 1.1);
      ctx.fillStyle = '#8a6c1e';
      ctx.fillRect(e.x - e.r, y - 2, e.r * 2, 3);
    }
    // глаза
    if (e.def.ai !== 'turret') {
      drawCircle(e.x - e.r * 0.32, y - e.r * 0.25, Math.max(2, e.r * 0.14), '#fff');
      drawCircle(e.x + e.r * 0.32, y - e.r * 0.25, Math.max(2, e.r * 0.14), '#fff');
      const tgt = nearestPlayer(e);
      if (tgt) {
        const a = Math.atan2(tgt.y - y, tgt.x - e.x);
        drawCircle(e.x + Math.cos(a) * e.r * 0.34, y - e.r * 0.25 + Math.sin(a) * e.r * 0.2, Math.max(1.2, e.r * 0.07), '#1a1a1a');
        drawCircle(e.x - e.r * 0.32 + Math.cos(a) * 2, y - e.r * 0.25 + Math.sin(a) * 2, Math.max(1, e.r * 0.06), '#1a1a1a');
      }
    } else {
      drawCircle(e.x, y, e.r * 0.4, '#3c3c30');
    }
    if (e.isBoss) {
      ctx.fillStyle = '#d9d9d9';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(e.def.name, e.x, y - e.r - 10);
    }
    if (e.chillT > 0) { ctx.globalAlpha = 0.4; drawCircle(e.x, y, e.r + 2, '#a3d9f0'); ctx.globalAlpha = 1; }
    if (e.burnT > 0 || e.poisonT > 0) { ctx.globalAlpha = 0.3; drawCircle(e.x, y, e.r + 3, e.burnT > 0 ? '#d95a2a' : '#4ac45a'); ctx.globalAlpha = 1; }
    ctx.globalAlpha = 1;
  }
}

function drawPickups() {
  for (const it of G.pickups) {
    const bob = Math.sin(it.t * 4 + it.bob) * 3;
    if (it.kind === 'coin') {
      drawCircle(it.x, it.y + bob, 7, '#ffd94a');
      drawCircle(it.x - 2, it.y + bob - 2, 2.5, '#fff2b0');
    } else {
      drawHeart(it.x, it.y + bob, '#c43c3c');
    }
  }
}

function drawHeart(x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x - 4, y - 2, 4.5, 0, 6.283185307);
  ctx.arc(x + 4, y - 2, 4.5, 0, 6.283185307);
  ctx.moveTo(x - 8.2, y);
  ctx.lineTo(x, y + 8);
  ctx.lineTo(x + 8.2, y);
  ctx.closePath();
  ctx.fill();
}

function drawPlayers() {
  for (const p of G.players) {
    if (p.dead) continue;
    const blink = p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0;
    if (blink) continue;
    for (const o of p.orbitalsArr || []) drawCircle(o.x, o.y, 9, '#d9e4f0');
    const c = p.base;
    drawCircle(p.x, p.y, p.r, c.color);
    drawCircle(p.x, p.y - p.r * 0.15, p.r * 0.86, shade(c.color));
    // глаза смотрят в сторону прицела
    const a = Math.atan2(p.aimY, p.aimX);
    drawCircle(p.x - 5 + Math.cos(a) * 2, p.y - 4 + Math.sin(a) * 2, 3.4, '#fff');
    drawCircle(p.x + 5 + Math.cos(a) * 2, p.y - 4 + Math.sin(a) * 2, 3.4, '#fff');
    drawCircle(p.x - 5 + Math.cos(a) * 3.4, p.y - 4 + Math.sin(a) * 3.4, 1.6, '#1a1a1a');
    drawCircle(p.x + 5 + Math.cos(a) * 3.4, p.y - 4 + Math.sin(a) * 3.4, 1.6, '#1a1a1a');
    if (p.shieldFlash > 0) { ctx.globalAlpha = p.shieldFlash; drawCircle(p.x, p.y, p.r + 6, '#a3d9f0'); ctx.globalAlpha = 1; }
    if (G.mode === 'sandbox') { ctx.fillStyle = '#ffd94a'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('P' + (p.slot + 1), p.x, p.y - p.r - 8); }
  }
}
function drawTears() {
  for (const t of G.tears) {
    const alpha = t.dying > 0 ? t.dying / 0.15 : 1;
    ctx.globalAlpha = alpha;
    drawCircle(t.x, t.y, t.r, t.color);
    drawCircle(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.35, '#ffffff');
    ctx.globalAlpha = 1;
  }
}

function drawBullets() {
  for (const b of G.bullets) {
    drawCircle(b.x, b.y, b.r, b.color);
    drawCircle(b.x - 2, b.y - 2, b.r * 0.4, '#f0f0f0');
  }
}

function drawLasers() {
  for (const l of G.lasers) {
    if (l.t > l.warn) {
      ctx.strokeStyle = 'rgba(200,80,80,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x + Math.cos(l.a) * 1200, l.y + Math.sin(l.a) * 1200);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,60,60,0.85)';
      ctx.lineWidth = l.w;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x + Math.cos(l.a) * 1200, l.y + Math.sin(l.a) * 1200);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = l.w * 0.3;
      ctx.stroke();
    }
  }
}

function drawParticles() {
  for (const pt of G.particles) {
    ctx.globalAlpha = clamp(pt.t * 2, 0, 1);
    drawCircle(pt.x, pt.y, pt.r, pt.color);
    ctx.globalAlpha = 1;
  }
  for (const ex of G.explosions) {
    const k = ex.t / ex.max;
    ctx.globalAlpha = k;
    drawCircle(ex.x, ex.y, ex.r * (1.2 - k * 0.6), '#e8a04a');
    drawCircle(ex.x, ex.y, ex.r * (0.8 - k * 0.5), '#fff0c0');
    ctx.globalAlpha = 1;
  }
}

// HUD --------------------------------------------------------------

function drawHUD() {
  const room = curRoom();
  // сердца первого игрока
  let x = 18, y = 18;
  for (const p of G.players) {
    for (let i = 0; i < p.maxHp; i += 2) {
      const filled = p.hp - i;
      if (filled >= 2) drawHeart(x, y, '#c43c3c');
      else if (filled === 1) { drawHeart(x, y, '#3a2a2a'); drawHeart(x, y, 'rgba(196,60,60,0.55)'); }
      else drawHeart(x, y, '#3a2a2a');
      x += 20;
    }
    for (let i = 0; i < p.soul; i += 2) { drawHeart(x, y, '#4a4ad9'); x += 20; }
    if (G.players.length > 1) {
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('P' + (p.slot + 1), x + 6, y + 5);
      x += 30;
    }
    ctx.fillStyle = '#ffd94a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(p.coins + ' монет', x, y + 6);
    x = 18; y += 34;
  }
  // статы
  const st = playerStats(G.players[0]);
  ctx.fillStyle = 'rgba(16,16,20,0.7)';
  ctx.fillRect(18, 92, 150, 60);
  ctx.fillStyle = '#cfcfd8'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('Урон ' + st.dmg.toFixed(1), 26, 108);
  ctx.fillText('Темп ' + st.tears.toFixed(1) + '/с', 26, 122);
  ctx.fillText('Скорость ' + st.speed.toFixed(2), 26, 136);
  ctx.fillText('Дальность ' + st.range.toFixed(1), 26, 150);
  // этаж
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(FLOORS[G.depth].name + ' - этаж ' + (G.depth + 1), VIEW_W / 2, 24);
  // миникарта
  drawMinimap();
  // боссбар
  const boss = G.enemies.find(function (e) { return e.isBoss && !e.dead; });
  if (boss) {
    ctx.fillStyle = 'rgba(16,16,20,0.8)';
    ctx.fillRect(VIEW_W / 2 - 160, VIEW_H - 34, 320, 20);
    ctx.fillStyle = '#c43c3c';
    ctx.fillRect(VIEW_W / 2 - 158, VIEW_H - 32, 316 * clamp(boss.hp / boss.maxHp, 0, 1), 16);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(boss.def.name, VIEW_W / 2, VIEW_H - 39);
  }
  // всплывающие предметы
  let iy = 60;
  for (const is of G.itemsShown) {
    ctx.globalAlpha = clamp(3 - is.t, 0, 1);
    ctx.fillStyle = 'rgba(16,16,20,0.85)';
    ctx.fillRect(VIEW_W / 2 - 140, iy, 280, 40);
    ctx.fillStyle = '#ffd94a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(is.name, VIEW_W / 2, iy + 17);
    ctx.fillStyle = '#cfcfd8'; ctx.font = '11px sans-serif';
    ctx.fillText(is.desc, VIEW_W / 2, iy + 32);
    ctx.globalAlpha = 1;
    iy += 44;
  }
}
function drawMinimap() {
  const mw = 150, mh = 110;
  const mx = VIEW_W - mw - 14, my = 14;
  ctx.fillStyle = 'rgba(10,10,14,0.7)';
  ctx.fillRect(mx, my, mw, mh);
  const cs = 16;
  for (const key in G.rooms) {
    const r = G.rooms[key];
    const gx = mx + mw / 2 + (r.x - G.curX) * (cs + 4) - cs / 2;
    const gy = my + mh / 2 + (r.y - G.curY) * (cs + 4) - cs / 2;
    if (gx < mx || gy < my || gx + cs > mx + mw || gy + cs > my + mh) continue;
    let color = '#2e2e38';
    if (r.visited) color = r.type === 'boss' ? '#c43c3c' : (r.type === 'treasure' ? '#ffd94a' : (r.type === 'shop' ? '#5ad9a0' : '#5a5a6c'));
    if (r.type === 'boss' && !r.visited && G.players.some(function (p) { return p.base.flags.ghostVision; })) color = '#c46c6c';
    ctx.fillStyle = color;
    ctx.fillRect(gx, gy, cs, cs);
    if (r.x === G.curX && r.y === G.curY) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(gx + 1, gy + 1, cs - 2, cs - 2); }
  }
}

// МЕНЮ --------------------------------------------------------------

function drawMenu() {
  rr(0, 0, VIEW_W, VIEW_H, 12, '#14141c');
  ctx.fillStyle = '#d9d9e4';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LACRIMA', VIEW_W / 2, 90);
  ctx.fillStyle = '#7a7a8a';
  ctx.font = '15px sans-serif';
  ctx.fillText('Рогалик-песочница о слезах подземелий', VIEW_W / 2, 118);
  // карточка персонажа
  const c = CHARS[MENU.charIdx];
  ctx.fillStyle = 'rgba(30,30,42,0.9)';
  ctx.fillRect(VIEW_W / 2 - 240, 140, 480, 110);
  drawCircle(VIEW_W / 2 - 180, 195, 34, c.color);
  drawCircle(VIEW_W / 2 - 180, 188, 28, shade(c.color));
  drawCircle(VIEW_W / 2 - 188, 186, 5, '#fff');
  drawCircle(VIEW_W / 2 - 172, 186, 5, '#fff');
  drawCircle(VIEW_W / 2 - 188, 186, 2.4, '#1a1a1a');
  drawCircle(VIEW_W / 2 - 172, 186, 2.4, '#1a1a1a');
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(c.name, VIEW_W / 2 + 30, 172);
  ctx.fillStyle = '#cfcfd8';
  ctx.font = '13px sans-serif';
  wrapText(c.desc, VIEW_W / 2 + 30, 194, 380, 18);
  ctx.fillStyle = '#8a8a9a';
  ctx.font = '12px sans-serif';
  ctx.fillText('HP ' + c.hp + '  Урон ' + c.dmg + '  Темп ' + c.tears + '/с  Скорость ' + c.speed, VIEW_W / 2 + 30, 238);
  ctx.fillStyle = '#5a5a6a';
  ctx.font = '12px sans-serif';
  ctx.fillText('СТРЕЛКИ - выбрать персонажа   M - режим   ENTER - играть', VIEW_W / 2, 285);
  // режим
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Режим: ' + MENU.modes[MENU.mode] + '   (M - сменить)', VIEW_W / 2, 318);
  // сетка персонажей
  for (let i = 0; i < CHARS.length; i++) {
    const col = i % 6, row = Math.floor(i / 6);
    const x = VIEW_W / 2 - 250 + col * 84, y = 345 + row * 72;
    const sel = i === MENU.charIdx;
    ctx.fillStyle = sel ? 'rgba(255,217,74,0.18)' : 'rgba(30,30,42,0.8)';
    ctx.fillRect(x, y, 72, 60);
    if (sel) { ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 2; ctx.strokeRect(x, y, 72, 60); }
    drawCircle(x + 36, y + 24, 16, CHARS[i].color);
    drawCircle(x + 32, y + 22, 2.6, '#fff');
    drawCircle(x + 40, y + 22, 2.6, '#fff');
    ctx.fillStyle = '#a8a8b8'; ctx.font = '9px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(CHARS[i].name, x + 36, y + 52);
  }
  // управление
  ctx.fillStyle = '#6a6a7a';
  ctx.font = '12px sans-serif';
  ctx.fillText('P1: WASD - ходьба, СТРЕЛКИ - стрельба, E - действие', VIEW_W / 2, VIEW_H - 66);
  ctx.fillText('P2: IJKL - ходьба, TFHG - стрельба; геймпады подключаются автоматически', VIEW_W / 2, VIEW_H - 46);
  ctx.fillText('ENTER в игре - присоединить нового игрока (до 4). Мультиплеер онлайн - через Steam Remote Play Together', VIEW_W / 2, VIEW_H - 26);
}

function wrapText(text, x, y, width, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line + w + ' ';
    if (ctx.measureText(test).width > width && line) { ctx.fillText(line, x, yy); line = w + ' '; yy += lh; }
    else line = test;
  }
  ctx.fillText(line, x, yy);
}
function drawSandboxPanel() {
  const w = 420, h = 400;
  const x = VIEW_W - w - 16, y = 16;
  ctx.fillStyle = 'rgba(10,10,16,0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#4a4a5c'; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#ffd94a'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('ПЕСОЧНИЦА (Tab - закрыть)', x + 16, y + 26);
  ctx.fillStyle = '#cfcfd8'; ctx.font = '12px sans-serif';
  ctx.fillText('God-режим: ' + (G.sandbox.god ? 'ВКЛ (V)' : 'ВЫКЛ (V)'), x + 16, y + 48);
  ctx.fillText('I - предмет на пьедестал   C - +20 монет   H - лечение', x + 16, y + 68);
  ctx.fillText('N - следующий этаж   ENTER - добавить игрока', x + 16, y + 88);
  ctx.fillText('Спавн врагов по цифрам 1-9:', x + 16, y + 110);
  for (let i = 0; i < 9; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const bx = x + 16 + col * 130, by = y + 124 + row * 46;
    ctx.fillStyle = 'rgba(60,60,76,0.9)';
    ctx.fillRect(bx, by, 118, 38);
    drawCircle(bx + 18, by + 19, 9, ENEMIES[i].color);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), bx + 18, by + 23);
    ctx.fillStyle = '#cfcfd8'; ctx.font = '11px sans-serif';
    ctx.fillText(ENEMIES[i].name, bx + 34, by + 23);
  }
  ctx.fillStyle = '#8a8a9a'; ctx.font = '11px sans-serif';
  ctx.fillText('Остальные враги и боссы: меняйте этаж клавишей N', x + 16, y + 306);
  ctx.fillText('Этаж: ' + FLOORS[G.depth].name + ' (' + (G.depth + 1) + '/8)', x + 16, y + 326);
  ctx.fillText('Очки: ' + G.score + '   Время: ' + Math.floor(G.time) + ' с', x + 16, y + 346);
}

function drawGameOver() {
  ctx.fillStyle = 'rgba(8,8,12,0.85)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#c43c3c';
  ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('СЛЕЗЫ КОНЧИЛИСЬ', VIEW_W / 2, 210);
  ctx.fillStyle = '#cfcfd8'; ctx.font = '16px sans-serif';
  ctx.fillText('Очки: ' + G.score + '   Этаж: ' + (G.depth + 1) + ' - ' + FLOORS[G.depth].name, VIEW_W / 2, 250);
  ctx.fillText('Время: ' + Math.floor(G.time) + ' с   Предметы: ' + G.players[0].items.length, VIEW_W / 2, 276);
  ctx.fillStyle = '#ffd94a';
  ctx.fillText('ENTER - заново   ESC - в меню', VIEW_W / 2, 320);
}

// ЦИКЛ --------------------------------------------------------------

let lastTime = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0.016);
  lastTime = ts;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (G.mode === 'menu') { drawMenu(); return; }
  drawRoom();
  drawHUD();
  if (G.mode === 'sandbox' && G.sandbox.panel) drawSandboxPanel();
  if (G.paused) {
    ctx.fillStyle = 'rgba(8,8,12,0.7)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ПАУЗА', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '14px sans-serif'; ctx.fillStyle = '#a8a8b8';
    ctx.fillText('ESC - продолжить', VIEW_W / 2, VIEW_H / 2 + 34);
  }
  if (G.gameWon) drawWin();
}

function drawWin() {
  ctx.fillStyle = 'rgba(8,8,12,0.85)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ПОБЕДА!', VIEW_W / 2, 200);
  ctx.fillStyle = '#cfcfd8'; ctx.font = '16px sans-serif';
  ctx.fillText('Отец Всех Слёз повержен на этаже ' + (G.depth + 1), VIEW_W / 2, 244);
  ctx.fillText('Очки: ' + G.score + '   Время: ' + Math.floor(G.time) + ' с', VIEW_W / 2, 270);
  ctx.fillStyle = '#ffd94a';
  ctx.fillText('ENTER - заново   ESC - в меню', VIEW_W / 2, 314);
}

requestAnimationFrame(frame);
