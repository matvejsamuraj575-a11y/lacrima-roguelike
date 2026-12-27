// LACRIMA: движок - ввод, физика, сущности, ИИ
// Весь код без обратных косых черт, чтобы файл спокойно перезжал через любые редакторы.

// ---------- Утилиты ----------
function rnd(a, b) { return a + Math.random() * (b - a); }
function rndInt(a, b) { return Math.floor(rnd(a, b + 1)); }
function chance(p) { return Math.random() < p; }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }
function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
function lerp(a, b, t) { return a + (b - a) * t; }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// ---------- Звук ----------
const AudioSys = {
  ctx: null,
  enabled: true,
  init: function () {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch (e) { this.ctx = null; }
  },
  beep: function (freq, dur, type, vol) {
    if (!this.enabled || !this.ctx) return;
    try {
      const c = this.ctx;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'square';
      o.frequency.value = freq;
      g.gain.value = (vol || 0.05);
      o.connect(g);
      g.connect(c.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.stop(c.currentTime + dur);
    } catch (e) {}
  },
  shoot: function () { this.beep(620, 0.06, 'triangle', 0.03); },
  hit: function () { this.beep(180, 0.08, 'square', 0.04); },
  hurt: function () { this.beep(120, 0.25, 'sawtooth', 0.08); },
  pickup: function () { this.beep(880, 0.12, 'sine', 0.06); },
  item: function () { this.beep(523, 0.15, 'sine', 0.07); setTimeout(function () {}, 0); },
  boom: function () { this.beep(60, 0.35, 'sawtooth', 0.12); },
  death: function () { this.beep(90, 0.6, 'sawtooth', 0.12); }
};

// ---------- Ввод ----------
const Input = {
  keys: {},
  edgeKeys: {},
  gamepads: {},
  anyPressed: false,
  init: function () {
    const self = this;
    window.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      self.edgeKeys[e.code] = true;
      self.anyPressed = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].indexOf(e.code) >= 0) e.preventDefault();
      AudioSys.init();
    });
    window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    window.addEventListener('mousedown', function () { AudioSys.init(); });
  },
  down: function (code) { return !!this.keys[code]; },
  pressed: function (code) { const v = !!this.edgeKeys[code]; return v; },
  endFrame: function () { this.edgeKeys = {}; },
  // Управление: P1 - WASD + стрелки. P2 - IJKL движение + TFHG стрельба. Геймпады переопределяют для своих слотов.
  moveDir: function (idx) {
    const gp = this.gamepadOf(idx);
    if (gp) {
      let mx = 0, my = 0;
      if (gp.axes.length > 1) { mx = Math.abs(gp.axes[0]) > 0.25 ? gp.axes[0] : 0; my = Math.abs(gp.axes[1]) > 0.25 ? gp.axes[1] : 0; }
      if (gp.buttons[12] && gp.buttons[12].pressed) my = -1;
      if (gp.buttons[13] && gp.buttons[13].pressed) my = 1;
      if (gp.buttons[14] && gp.buttons[14].pressed) mx = -1;
      if (gp.buttons[15] && gp.buttons[15].pressed) mx = 1;
      if (mx !== 0 || my !== 0) return { x: mx, y: my };
    }
    const sets = [
      { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' },
      { up: 'KeyJ', down: 'KeyK', left: 'KeyI', right: 'KeyL' },
      { up: 'KeyT', down: 'KeyG', left: 'KeyF', right: 'KeyH' },
      { up: 'KeyP', down: 'Semicolon', left: 'Comma', right: 'Period' }
    ];
    const s = sets[Math.min(idx, sets.length - 1)];
    let x = 0, y = 0;
    if (this.down(s.left)) x -= 1;
    if (this.down(s.right)) x += 1;
    if (this.down(s.up)) y -= 1;
    if (this.down(s.down)) y += 1;
    return { x: x, y: y };
  },
  aimDir: function (idx) {
    const gp = this.gamepadOf(idx);
    if (gp) {
      let ax = 0, ay = 0;
      if (gp.axes.length > 3) { ax = Math.abs(gp.axes[2]) > 0.3 ? gp.axes[2] : 0; ay = Math.abs(gp.axes[3]) > 0.3 ? gp.axes[3] : 0; }
      if (ax !== 0 || ay !== 0) return { x: ax, y: ay, has: true };
    }
    const sets = [
      { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' },
      { up: 'KeyT', down: 'KeyG', left: 'KeyF', right: 'KeyH' },
      { up: 'KeyP', down: 'Semicolon', left: 'Comma', right: 'Period' },
      { up: 'Key8', down: 'Key2', left: 'Key4', right: 'Key6' }
    ];
    const s = sets[Math.min(idx, sets.length - 1)];
    let x = 0, y = 0;
    if (this.down(s.left)) x -= 1;
    if (this.down(s.right)) x += 1;
    if (this.down(s.up)) y -= 1;
    if (this.down(s.down)) y += 1;
    return { x: x, y: y, has: x !== 0 || y !== 0 };
  },
  interactPressed: function (idx) {
    if (this.pressed('KeyE')) return true;
    const gp = this.gamepadOf(idx);
    if (gp && gp.buttons[2] && gp.buttons[2].pressed) return true;
    return false;
  },
  sandboxPressed: function () { return this.pressed('Tab'); },
  joinPressed: function () {
    return this.pressed('KeyJ') || (navigator.getGamepads && this.pollGamepads().some(function (g) { return g && g.buttons[9] && g.buttons[9].pressed; }));
  },
  pollGamepads: function () {
    if (!navigator.getGamepads) return [];
    try { return Array.prototype.slice.call(navigator.getGamepads()); } catch (e) { return []; }
  },
  gamepadOf: function (idx) {
    const pads = this.pollGamepads();
    const act = pads.filter(function (p) { return p && p.connected; });
    return act[idx] || null;
  }
};

// ---------- Мир: комната и тайлы ----------
// room: {type, gx, gy, cleared, visited, grid (7x13), itemsTaken, shopStock}
function tileSolid(room, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= ROOM_W || ty >= ROOM_H) return true;
  return room.grid[ty][tx] === 1;
}
function tilePit(room, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= ROOM_W || ty >= ROOM_H) return false;
  return room.grid[ty][tx] === 2;
}
function collideCircleGrid(x, y, r, room) {
  // Возвращает скорректированные координаты круга с учётом камней и стен
  const minX = Math.floor((x - r - ROFF_X) / TILE);
  const maxX = Math.floor((x + r - ROFF_X) / TILE);
  const minY = Math.floor((y - r - ROFF_Y) / TILE);
  const maxY = Math.floor((y + r - ROFF_Y) / TILE);
  let nx = x, ny = y;
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (!tileSolid(room, tx, ty)) continue;
      const cx = clamp(nx, ROFF_X + tx * TILE, ROFF_X + (tx + 1) * TILE);
      const cy = clamp(ny, ROFF_Y + ty * TILE, ROFF_Y + (ty + 1) * TILE);
      const dd = dist2(nx, ny, cx, cy);
      if (dd < r * r) {
        const d = Math.sqrt(dd) || 0.001;
        const push = r - d;
        const ux = (nx - cx) / d, uy = (ny - cy) / d;
        nx += ux * push;
        ny += uy * push;
        // Отталкиваем от центра тайла, если центр внутри
        if (dd === 0) { nx += r; }
      }
    }
  }
  return { x: nx, y: ny };
}
function pointHitsTile(x, y, room) {
  const tx = Math.floor((x - ROFF_X) / TILE);
  const ty = Math.floor((y - ROFF_Y) / TILE);
  return tileSolid(room, tx, ty);
}

// ---------- Игрок ----------
function makePlayer(char, idx, x, y) {
  return {
    char: char, idx: idx, x: x, y: y, vx: 0, vy: 0, r: 16,
    maxHp: char.hp, hp: char.hp, soulHp: 0, coins: 0,
    stats: {
      dmg: char.dmg, tears: char.tears, range: char.range, shotSize: char.shotSize,
      speed: char.speed, multishot: char.multishot || 1, orbitals: char.orbitals || 0,
      luck: char.luck || 1, piercing: false, homing: false, explosive: false,
      bounce: false, chill: false, burn: false, poison: false,
      knockback: 1.0, invulnBonus: 0
    },
    flags: Object.assign({}, char.flags),
    fireCd: 0, invulnT: 0, dead: false, items: [], shootAnim: 0,
    dmgMult: 1, aimMem: { x: 1, y: 0 }
  };
}
function updatePlayer(p, room, dt, game) {
  if (p.dead) return;
  const md = Input.moveDir(p.idx);
  const spd = 175 * p.stats.speed;
  let vx = md.x, vy = md.y;
  const len = Math.hypot(vx, vy);
  if (len > 1) { vx /= len; vy /= len; }
  if (tilePit(room, Math.floor((p.x + vx * spd * dt - ROFF_X) / TILE), Math.floor((p.y - ROFF_Y) / TILE))) { vx = 0; }
  if (tilePit(room, Math.floor((p.x - ROFF_X) / TILE), Math.floor((p.y + vy * spd * dt - ROFF_Y) / TILE))) { vy = 0; }
  p.vx = vx * spd; p.vy = vy * spd;
  let nx = p.x + p.vx * dt;
  let ny = p.y + p.vy * dt;
  let res = collideCircleGrid(nx, p.y, p.r, room);
  nx = res.x;
  res = collideCircleGrid(nx, ny, p.r, room);
  ny = res.y;
  p.x = nx; p.y = ny;
  if (p.invulnT > 0) p.invulnT -= dt;
  // Стрельба
  p.fireCd -= dt;
  const aim = Input.aimDir(p.idx);
  if (aim.has) {
    const al = Math.hypot(aim.x, aim.y) || 1;
    p.aimMem = { x: aim.x / al, y: aim.y / al };
  }
  if (p.fireCd <= 0) {
    const dir = p.aimMem;
    const shooting = aim.has;
    if (shooting) {
      p.fireCd = Math.max(0.14, 1 / p.stats.tears);
      p.shootAnim = 0.15;
      const count = p.stats.multishot;
      const base = Math.atan2(dir.y, dir.x);
      const spread = count === 1 ? 0 : 0.22;
      for (let i = 0; i < count; i++) {
        const a = base + (count > 1 ? (i - (count - 1) / 2) * spread : 0);
        let crit = false;
        if (p.flags.crit && chance(0.04 * p.stats.luck)) crit = true;
        game.tears.push({
          x: p.x, y: p.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430,
          r: 6 * p.stats.shotSize, dmg: p.stats.dmg * p.dmgMult * (crit ? 2 : 1),
          range: p.stats.range * TILE, life: 0, crit: crit,
          piercing: p.stats.piercing, homing: p.stats.homing,
          explosive: p.stats.explosive, bounce: p.stats.bounce,
          chill: p.stats.chill, burn: p.stats.burn, poison: p.stats.poison,
          owner: p, bounces: 1, hitIds: {}
        });
      }
      AudioSys.shoot();
    }
  }
  // Интеракция: пьедесталы и магазин
  game.eachPedestal(function (ped) {
    if (ped.taken) return;
    if (dist2(p.x, p.y, ped.x, ped.y) < 46 * 46) {
      const canAfford = !ped.price || p.coins >= ped.price;
      if (Input.interactPressed(p.idx) && canAfford) {
        ped.taken = true;
        if (ped.price) p.coins -= ped.price;
        applyItem(p, ped.item, game);
        AudioSys.item();
        game.notify(p.char.name + ' берёт: ' + ped.item.name);
      }
    }
  });
  p.shootAnim = Math.max(0, p.shootAnim - dt);
}
function damagePlayer(p, amount, game) {
  if (p.dead || p.invulnT > 0 || (game && game.godMode)) return;
  p.invulnT = 1.0 + (p.stats.invulnBonus || 0) + (p.flags.godAfterHit ? 1.2 : 0);
  let dmg = amount;
  if (p.soulHp > 0) {
    const absorbed = Math.min(p.soulHp, dmg);
    p.soulHp -= absorbed;
    dmg -= absorbed;
  }
  if (dmg > 0) p.hp -= dmg;
  AudioSys.hurt();
  game.shake = 8;
  if (p.hp <= 0) { p.dead = true; AudioSys.death(); game.onPlayerDeath(p); }
}

// ---------- Предметы ----------
function applyItem(p, item, game) {
  p.items.push(item);
  const s = p.stats;
  if (item.dmg) s.dmg += item.dmg;
  if (item.tears) s.tears += item.tears;
  if (item.speed) s.speed += item.speed;
  if (item.range) s.range += item.range;
  if (item.shotSize) s.shotSize += item.shotSize;
  if (item.multishot) s.multishot += item.multishot;
  if (item.orbitals) s.orbitals += item.orbitals;
  if (item.luck) s.luck += item.luck;
  if (item.maxHp) { p.maxHp += item.maxHp; p.hp += item.maxHp; }
  if (item.heal) p.hp = Math.min(p.maxHp, p.hp + item.heal);
  if (item.soulHp) p.soulHp += item.soulHp;
  if (item.coins) p.coins += item.coins;
  if (item.dmgMult) p.dmgMult *= item.dmgMult;
  if (item.piercing) s.piercing = true;
  if (item.homing) s.homing = true;
  if (item.explosive) s.explosive = true;
  if (item.bounce) s.bounce = true;
  if (item.chill) s.chill = true;
  if (item.burn) s.burn = true;
  if (item.poison) s.poison = true;
  if (item.knockback) s.knockback += item.knockback;
  if (item.invulnBonus) s.invulnBonus += item.invulnBonus;
  if (game) game.notify(item.name + ': ' + item.desc);
}

// ---------- Орбитальные дроны ----------
function updateOrbitals(game, dt) {
  game.players.forEach(function (p) {
    if (p.dead) return;
    const want = p.stats.orbitals;
    if (p.orbitalList === undefined) p.orbitalList = [];
    while (p.orbitalList.length > want) p.orbitalList.pop();
    while (p.orbitalList.length < want) p.orbitalList.push({ angle: Math.random() * 6.28 });
    p.orbitalList.forEach(function (o, i) {
      o.angle += dt * 2.2;
      o.x = p.x + Math.cos(o.angle + i * 6.28 / Math.max(1, want)) * 44;
      o.y = p.y + Math.sin(o.angle + i * 6.28 / Math.max(1, want)) * 44;
    });
  });
}

// ---------- Слёзы ----------
function updateTears(game, dt, room) {
  const self = game;
  for (let i = game.tears.length - 1; i >= 0; i--) {
    const t = game.tears[i];
    t.life += dt;
    if (t.homing) {
      let best = null, bd = 1e9;
      game.enemies.forEach(function (e) {
        const d = dist2(t.x, t.y, e.x, e.y);
        if (d < bd && d < 340 * 340) { bd = d; best = e; }
      });
      if (best) {
        const a = angleTo(t.x, t.y, best.x, best.y);
        const sp = Math.hypot(t.vx, t.vy) || 1;
        const ca = Math.atan2(t.vy, t.vx);
        let da = a - ca;
        while (da > Math.PI) da -= 6.2832;
        while (da < -Math.PI) da += 6.2832;
        const na = ca + clamp(da, -4 * dt, 4 * dt);
        t.vx = Math.cos(na) * sp; t.vy = Math.sin(na) * sp;
      }
    }
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    let dead = t.life * 430 >= t.range;
    if (!dead && pointHitsTile(t.x, t.y, room)) {
      if (t.bounce && t.bounces > 0) {
        t.bounces--;
        const prevX = t.x - t.vx * dt, prevY = t.y - t.vy * dt;
        if (pointHitsTile(prevX, t.y, room)) t.vx = -t.vx; else t.vy = -t.vy;
      } else {
        dead = true;
        if (t.explosive) gameExplode(t.x, t.y, self, t.owner);
      }
    }
    if (!dead && t.explosive && t.owner) {
      game.enemies.forEach(function (e) {
        if (dist2(t.x, t.y, e.x, e.y) < 20 * 20) { dead = true; gameExplode(t.x, t.y, self, t.owner); }
      });
    }
    if (!dead) {
      for (let j = 0; j < game.enemies.length; j++) {
        const e = game.enemies[j];
        if (e.invulnerable) continue;
        if (t.hitIds[e.uid]) continue;
        if (dist2(t.x, t.y, e.x, e.y) < (e.r + t.r) * (e.r + t.r)) {
          damageEnemy(e, t.dmg, t);
          if (t.chill) e.chillT = 2.5;
          if (t.poison) e.poisonT = 3.0;
          if (t.burn) e.burnT = 2.5;
          if (t.explosive) { gameExplode(t.x, t.y, self, t.owner); dead = true; }
          if (t.piercing) { t.hitIds[e.uid] = true; } else { dead = true; }
          break;
        }
      }
    }
    if (dead) game.tears.splice(i, 1);
  }
}

// ---------- Враги ----------
let enemyUid = 1;
function makeEnemy(typeId, x, y, floorIdx, isBoss) {
  const base = isBoss ? BOSSES[typeId - 1] : ENEMIES[typeId - 1];
  const e = {
    uid: enemyUid++, type: isBoss ? 'boss' : 'enemy', def: base, boss: !!isBoss,
    x: x, y: y, vx: 0, vy: 0, r: base.r,
    hp: base.hp * (isBoss ? (1 + 0.5 * floorIdx) : (1 + 0.35 * floorIdx)),
    maxHp: base.hp * (isBoss ? (1 + 0.5 * floorIdx) : (1 + 0.35 * floorIdx)),
    ai: base.ai, color: base.color, flags: base.flags || {},
    shootCd: base.shoot ? rnd(0.5, base.shoot.cd) : 0,
    state: 0, stateT: 0, chillT: 0, poisonT: 0, burnT: 0,
    invulnerable: false, armored: !!(base.flags && base.flags.armored),
    spawnCd: base.spawnChild ? rnd(1.5, base.spawnChild.cd) : 0,
    bossIndex: isBoss ? typeId : 0, phase: 0, anim: 0
  };
  if (base.ai === 'host') e.invulnerable = true;
  if (base.ai === 'mimic') e.invulnerable = false;
  return e;
}
function enemyContactDmg(e) {
  const f = gameFloorIdx();
  return e.def.dmg * (1 + 0.12 * f);
}
function updateEnemies(game, room, dt) {
  for (let i = game.enemies.length - 1; i >= 0; i--) {
    const e = game.enemies[i];
    e.anim += dt;
    if (e.chillT > 0) e.chillT -= dt;
    if (e.poisonT > 0) { e.poisonT -= dt; e.hp -= 3 * dt; }
    if (e.burnT > 0) { e.burnT -= dt; e.hp -= 5 * dt; }
    if (e.hp <= 0) { killEnemy(game, e); game.enemies.splice(i, 1); continue; }
    if (e.chillT > 0) { e.x += e.vx * dt * 0.4; e.y += e.vy * dt * 0.4; continue; }
    if (e.kbX || e.kbY) {
      e.x += e.kbX * dt * 4;
      e.y += e.kbY * dt * 4;
      e.kbX *= Math.max(0, 1 - 6 * dt);
      e.kbY *= Math.max(0, 1 - 6 * dt);
      if (Math.abs(e.kbX) < 1) e.kbX = 0;
      if (Math.abs(e.kbY) < 1) e.kbY = 0;
    }
    updateEnemyAI(game, e, room, dt);
  }
}
function enemiesCanShoot(e) {
  return e.def.shoot;
}

function updateEnemyAI(game, e, room, dt) {
  const targ = nearestPlayer(game, e.x, e.y);
  if (!targ) return;
  const f = gameFloorIdx();
  const spdMult = (1 + 0.05 * f) * (e.chillT > 0 ? 0.45 : 1);
  const shoot = e.def.shoot;
  switch (e.ai) {
    case 'chase': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * e.def.speed * spdMult;
      e.vy = Math.sin(a) * e.def.speed * spdMult;
      break;
    }
    case 'fly': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * e.def.speed * spdMult + Math.cos(e.anim * 6) * 40;
      e.vy = Math.sin(a) * e.def.speed * spdMult + Math.sin(e.anim * 6) * 40;
      break;
    }
    case 'hover': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      const d = dist(e.x, e.y, targ.x, targ.y);
      const dir = d > 260 ? 1 : -1;
      e.vx = Math.cos(a) * e.def.speed * dir * spdMult;
      e.vy = Math.sin(a) * e.def.speed * dir * spdMult;
      break;
    }
    case 'hopper': {
      e.stateT -= dt;
      if (e.state === 0 && e.stateT <= 0) {
        e.state = 1; e.stateT = 0.55;
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        e.vx = Math.cos(a) * e.def.speed * 2.2 * spdMult;
        e.vy = Math.sin(a) * e.def.speed * 2.2 * spdMult;
      } else if (e.state === 1 && e.stateT <= 0) {
        e.state = 0; e.stateT = rnd(0.4, 0.9); e.vx = 0; e.vy = 0;
      }
      break;
    }
    case 'spider': {
      e.stateT -= dt;
      if (e.state === 0 && e.stateT <= 0) {
        e.state = 1; e.stateT = 0.35;
        const a = angleTo(e.x, e.y, targ.x, targ.y) + rnd(-0.4, 0.4);
        e.vx = Math.cos(a) * e.def.speed * 1.8 * spdMult;
        e.vy = Math.sin(a) * e.def.speed * 1.8 * spdMult;
      } else if (e.state === 1 && e.stateT <= 0) {
        e.state = 0; e.stateT = rnd(0.5, 1.0); e.vx = 0; e.vy = 0;
      }
      break;
    }
    case 'charger': {
      e.stateT -= dt;
      if (e.state === 0) {
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        if (Math.abs(Math.cos(a)) > Math.abs(Math.sin(a))) e.vx = Math.sign(Math.cos(a)) * e.def.speed * 2.6 * spdMult, e.vy = 0;
        else e.vy = Math.sign(Math.sin(a)) * e.def.speed * 2.6 * spdMult, e.vx = 0;
        e.state = 1; e.stateT = 1.1;
      } else if (e.stateT <= 0) { e.state = 0; e.stateT = rnd(0.6, 1.2); }
      break;
    }
    case 'turret': {
      e.vx = 0; e.vy = 0;
      break;
    }
    case 'ghost': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * e.def.speed * spdMult;
      e.vy = Math.sin(a) * e.def.speed * spdMult;
      break;
    }
    case 'tank': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * e.def.speed * spdMult;
      e.vy = Math.sin(a) * e.def.speed * spdMult;
      break;
    }
    case 'host': {
      // Скрыт под панцирем: неуязвим, периодически высовывается и стреляет
      e.stateT -= dt;
      if (e.state === 0 && e.stateT <= 0) { e.state = 1; e.stateT = 2.2; e.invulnerable = false; }
      else if (e.state === 1 && e.stateT <= 0) { e.state = 0; e.stateT = rnd(1.5, 2.5); e.invulnerable = true; }
      break;
    }
    case 'spawner': {
      e.vx = 0; e.vy = 0;
      e.spawnCd -= dt;
      if (e.spawnCd <= 0) {
        e.spawnCd = 5.0;
        for (let k = 0; k < 2; k++) {
          game.enemies.push(makeEnemy(2, e.x + rnd(-30, 30), e.y + rnd(-30, 30), f, false));
        }
      }
      break;
    }
    case 'berserker': {
      const rage = 1 + (1 - e.hp / e.maxHp) * 1.6;
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * e.def.speed * rage * spdMult;
      e.vy = Math.sin(a) * e.def.speed * rage * spdMult;
      break;
    }
    case 'mimic': {
      e.stateT -= dt;
      if (e.state === 0) {
        e.vx = 0; e.vy = 0;
        if (dist(e.x, e.y, targ.x, targ.y) < 70) { e.state = 1; e.stateT = 9999; AudioSys.beep(200, 0.3, 'sawtooth', 0.1); }
      } else {
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        e.vx = Math.cos(a) * e.def.speed * spdMult;
        e.vy = Math.sin(a) * e.def.speed * spdMult;
      }
      break;
    }
    // ---------- Боссы ----------
    case 'bossFly': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * 85 + Math.cos(e.anim * 2) * 70;
      e.vy = Math.sin(a) * 85 + Math.sin(e.anim * 2.4) * 70;
      break;
    }
    case 'bossGurdy': {
      e.vx = Math.cos(e.anim * 0.7) * 30;
      e.vy = Math.sin(e.anim * 0.9) * 30;
      break;
    }

    case 'bossJumper': {
      e.stateT -= dt;
      if (e.state === 0 && e.stateT <= 0) {
        e.state = 1; e.stateT = 0.9;
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        e.vx = Math.cos(a) * 420; e.vy = Math.sin(a) * 420;
      } else if (e.state === 1 && e.stateT <= 0) {
        e.state = 0; e.stateT = rnd(0.8, 1.4); e.vx = 0; e.vy = 0;
        const n = 10 + Math.floor(e.def.r / 6);
        for (let k = 0; k < n; k++) {
          const ang = k * 6.2832 / n;
          game.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 190, vy: Math.sin(ang) * 190, r: 9, dmg: 1 });
        }
      }
      break;
    }
    case 'bossWorm': {
      e.stateT -= dt;
      if (e.state === 0) {
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        if (Math.abs(Math.cos(a)) > Math.abs(Math.sin(a))) e.vx = Math.sign(Math.cos(a)) * 200, e.vy = 0;
        else e.vy = Math.sign(Math.sin(a)) * 200, e.vx = 0;
        e.state = 1; e.stateT = 1.4;
      } else if (e.stateT <= 0) { e.state = 0; e.stateT = rnd(0.4, 0.9); }
      break;
    }
    case 'bossEye': {
      const d = dist(e.x, e.y, targ.x, targ.y);
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      const dir = d > 220 ? 1 : -0.6;
      e.vx = Math.cos(a) * 110 * dir;
      e.vy = Math.sin(a) * 110 * dir;
      break;
    }
    case 'bossCharger': {
      e.stateT -= dt;
      if (e.state === 0 && e.stateT <= 0) {
        e.state = 1; e.stateT = 1.0;
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        e.vx = Math.cos(a) * 380; e.vy = Math.sin(a) * 380;
      } else if (e.state === 1 && e.stateT <= 0) {
        e.state = 0; e.stateT = 1.0; e.vx = 0; e.vy = 0;
      }
      break;
    }
    case 'bossTank': {
      const a = angleTo(e.x, e.y, targ.x, targ.y);
      e.vx = Math.cos(a) * 45;
      e.vy = Math.sin(a) * 45;
      break;
    }
    case 'bossFinal': {
      e.stateT -= dt;
      if (e.state === 0 && e.stateT <= 0) {
        e.phase = (e.phase + 1) % 3;
        if (e.phase === 0) { e.state = 1; e.stateT = 2.5; }       // спавн слуг
        if (e.phase === 1) { e.state = 1; e.stateT = 2.0; }       // веер пуль
        if (e.phase === 2) { e.state = 2; e.stateT = 2.6; }       // лазер
        e.vx = 0; e.vy = 0;
      } else if (e.state === 2 && e.stateT <= 0) { e.state = 0; e.stateT = 0.8; }
      if (e.phase === 0 && e.state === 1) {
        const a = angleTo(e.x, e.y, targ.x, targ.y);
        e.vx = Math.cos(a) * 70; e.vy = Math.sin(a) * 70;
      }
      break;
    }
  }
  // Общая стрельба
  if (shoot) {
    e.shootCd -= dt;
    if (e.shootCd <= 0) {
      e.shootCd = shoot.cd * rnd(0.85, 1.15);
      for (let k = 0; k < shoot.count; k++) {
        let a;
        if (shoot.spread > 3) a = k * 6.2832 / shoot.count + e.anim;
        else a = angleTo(e.x, e.y, targ.x, targ.y) + (k - (shoot.count - 1) / 2) * shoot.spread;
        game.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * shoot.speed, vy: Math.sin(a) * shoot.speed, r: 8, dmg: 0.5 });
      }
      AudioSys.beep(140, 0.1, 'square', 0.03);
    }
  }
  // Спавн детей у боссов
  if (e.def.spawnChild) {
    e.spawnCd -= dt;
    if (e.spawnCd <= 0) {
      e.spawnCd = e.def.spawnChild.cd;
      const kid = makeEnemy(e.def.spawnChild.id, e.x + rnd(-40, 40), e.y + rnd(-40, 40), f, false);
      game.enemies.push(kid);
      game.notify(e.def.name + ' зовёт подмогу!');
    }
  }
  // Лазер финального босса
  if (e.ai === 'bossFinal' && e.state === 2) {
    game.beams.length = 0;
    const dirs = [0, 1, 2, 3];
    dirs.forEach(function (k) {
      game.beams.push({ x: e.x, y: e.y, a: k * 1.5708, t: 2.6 - e.stateT, telegraph: e.stateT > 0.5 });
    });
  }
  // Движение и коллизии
  if (!e.flags.ghost) {
    let nx = e.x + e.vx * dt;
    let ny = e.y + e.vy * dt;
    const res = collideCircleGrid(nx, ny, e.r * 0.8, room);
    e.x = res.x; e.y = res.y;
  } else {
    e.x = clamp(e.x + e.vx * dt, ROFF_X + 10, ROFF_X + ROOM_W * TILE - 10);
    e.y = clamp(e.y + e.vy * dt, ROFF_Y + 10, ROFF_Y + ROOM_H * TILE - 10);
  }
}
function nearestPlayer(game, x, y) {
  let best = null, bd = 1e18;
  game.players.forEach(function (p) {
    if (p.dead) return;
    const d = dist2(x, y, p.x, p.y);
    if (d < bd) { bd = d; best = p; }
  });
  return best;
}
function damageEnemy(e, dmg, tear) {
  const crit = tear && tear.crit;
  e.hp -= dmg;
  if (tear) {
    e.kbX = (tear.vx / Math.hypot(tear.vx, tear.vy) || 0) * 40;
    e.kbY = (tear.vy / Math.hypot(tear.vx, tear.vy) || 1) * 40;
  }
  AudioSys.hit();
  if (crit) gameNotify('Крит!');
  gameAddParticles(e.x, e.y, 4, e.color);
}
function killEnemy(game, e) {
  const f = gameFloorIdx();
  game.kills++;
  gameAddParticles(e.x, e.y, e.boss ? 30 : 8, e.color);
  if (!e.boss && chance(0.22)) game.spawnPickup('coin', e.x, e.y, 1);
  if (!e.boss && chance(0.06)) game.spawnPickup(chance(0.6) ? 'heart' : 'soul', e.x, e.y, 1);
  if (e.boss) game.onBossKilled(e);
}

// ---------- Пули врагов ----------
function updateEnemyBullets(game, room, dt) {
  for (let i = game.enemyBullets.length - 1; i >= 0; i--) {
    const b = game.enemyBullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    let dead = false;
    if (pointHitsTile(b.x, b.y, room)) dead = true;
    game.players.forEach(function (p) {
      if (p.dead) return;
      if (dist2(b.x, b.y, p.x, p.y) < (p.r + b.r) * (p.r + b.r)) {
        damagePlayer(p, b.dmg, game);
        dead = true;
      }
    });
    // Дроны сбивают пули
    game.players.forEach(function (p) {
      if (!p.orbitalList) return;
      p.orbitalList.forEach(function (o) {
        if (dist2(b.x, b.y, o.x, o.y) < 14 * 14) dead = true;
      });
    });
    if (dead) gameAddParticles(b.x, b.y, 3, '#d94a4a');
    if (dead) game.enemyBullets.splice(i, 1);
  }
  // Лучы
  for (let i = game.beams.length - 1; i >= 0; i--) {
    const bm = game.beams[i];
    if (!bm.telegraph && bm.t > 0) {
      game.players.forEach(function (p) {
        if (p.dead) return;
        const rel = angleTo(bm.x, bm.y, p.x, p.y);
        let da = rel - bm.a;
        while (da > Math.PI) da -= 6.2832;
        while (da < -Math.PI) da += 6.2832;
        if (Math.abs(da) < 0.12 && dist(bm.x, bm.y, p.x, p.y) < 460) damagePlayer(p, 2, game);
      });
    }
    if (bm.t < -1.2) game.beams.splice(i, 1);
    else bm.t -= dt;
  }
}

// ---------- Взрывы и частицы ----------
function gameExplode(x, y, game, srcPlayer) {
  AudioSys.boom();
  gameAddParticles(x, y, 26, '#d9a24a');
  game.enemies.forEach(function (e) {
    if (dist(x, y, e.x, e.y) < 95) damageEnemy(e, (srcPlayer ? 22 * srcPlayer.dmgMult : 15), null);
  });
  game.players.forEach(function (p) {
    if (!p.dead && dist(x, y, p.x, p.y) < 80) damagePlayer(p, 1, game);
  });
}
let particles = [];
function gameAddParticles(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x, y: y,
      vx: rnd(-90, 90), vy: rnd(-120, 20),
      life: rnd(0.3, 0.7), t: 0, color: color
    });
  }
  if (particles.length > 500) particles.splice(0, particles.length - 500);
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 260 * dt;
    if (p.t >= p.life) particles.splice(i, 1);
  }
}
// Совместимость вызовов из других модулей
let gameNotify = function (msg) {};
let gameFloorIdx = function () { return 0; };
