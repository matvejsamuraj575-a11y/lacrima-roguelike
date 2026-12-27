// LACRIMA: Sandbox Roguelike - игровые данные
// Все величины подобраны для 60 FPS-цикла.

const TILE = 56;
const ROOM_W = 13;
const ROOM_H = 7;
const VIEW_W = 960;
const VIEW_H = 540;
const ROFF_X = 116;
const ROFF_Y = 74;
const DOOR_W = 96;
const DOOR_H = 76;

// 12 персонажей: hp в контейнерах, dmg - урон слезы, speed - множитель, tears - выстрелов в секунду
const CHARS = [
  { id: 1, name: 'Затёкший', desc: 'Сбалансированный новичок. Ни одна слеза не потеряна напрасно.', hp: 3, dmg: 3.5, speed: 1.0, tears: 2.5, range: 4.2, shotSize: 1.0, multishot: 1, orbitals: 0, luck: 1, color: '#c8a882', accent: '#4a7fc1', flags: {} },
  { id: 2, name: 'Бочка', desc: 'Огромный запас здоровья, но вертлявость страдает.', hp: 4, dmg: 3.5, speed: 0.85, tears: 2.0, range: 4.2, shotSize: 1.0, multishot: 1, orbitals: 0, luck: 1, color: '#b98d6f', accent: '#8c4a3c', flags: {} },
  { id: 3, name: 'Проныра', desc: 'Быстрый, как шёпот. Но тело хрупкое.', hp: 2, dmg: 3.2, speed: 1.3, tears: 2.6, range: 4.5, shotSize: 0.9, multishot: 1, orbitals: 0, luck: 1, color: '#d9c9a3', accent: '#5aa05a', flags: {} },
  { id: 4, name: 'Шквал', desc: 'Поливает слезами непрерывно, но каждая слаба.', hp: 3, dmg: 2.2, speed: 1.05, tears: 4.6, range: 4.0, shotSize: 0.85, multishot: 1, orbitals: 0, luck: 1, color: '#c8a882', accent: '#7fb1d9', flags: {} },
  { id: 5, name: 'Здоровяк', desc: 'Гора мышц и страхов. Медленный, но каждая слеза как молот.', hp: 5, dmg: 4.6, speed: 0.8, tears: 2.0, range: 4.0, shotSize: 1.2, multishot: 1, orbitals: 0, luck: 1, color: '#a8886c', accent: '#a03c3c', flags: {} },
  { id: 6, name: 'Кроха', desc: 'Малютка: пули промахиваются, но и попасть сложно.', hp: 2, dmg: 3.0, speed: 1.2, tears: 2.8, range: 4.2, shotSize: 0.8, multishot: 1, orbitals: 0, luck: 1, color: '#e0cfae', accent: '#d9a24a', flags: { tinyHitbox: true } },
  { id: 7, name: 'Двойняшки', desc: 'Плачут в два ствола сразу.', hp: 3, dmg: 2.9, speed: 1.0, tears: 2.4, range: 4.2, shotSize: 0.9, multishot: 2, orbitals: 0, luck: 1, color: '#cbb6d9', accent: '#8a5ad9', flags: {} },
  { id: 8, name: 'Хроматик', desc: 'Удача улыбается ярким слезам: иногда бьёт вдвое.', hp: 3, dmg: 3.2, speed: 1.0, tears: 2.6, range: 4.4, shotSize: 1.0, multishot: 1, orbitals: 0, luck: 4, color: '#a3d9c9', accent: '#4ad9b1', flags: { crit: true } },
  { id: 9, name: 'Зрячий', desc: 'Видит врагов даже сквозь стены и на карте этажа.', hp: 3, dmg: 3.4, speed: 1.0, tears: 2.5, range: 4.4, shotSize: 1.0, multishot: 1, orbitals: 0, luck: 1, color: '#d9d9c2', accent: '#d9d94a', flags: { ghostVision: true } },
  { id: 10, name: 'Раненый', desc: 'Одно сердце, но какая ярость!', hp: 1, dmg: 6.5, speed: 1.1, tears: 2.5, range: 4.2, shotSize: 1.0, multishot: 1, orbitals: 0, luck: 1, color: '#d9a3a3', accent: '#d94a4a', flags: {} },
  { id: 11, name: 'Броненосец', desc: 'После удара время замирает: он на миг неуязвим дольше всех.', hp: 3, dmg: 3.3, speed: 0.95, tears: 2.4, range: 4.2, shotSize: 1.0, multishot: 1, orbitals: 0, luck: 1, color: '#9aa3b1', accent: '#5a6c8a', flags: { godAfterHit: true } },
  { id: 12, name: 'Пастырь', desc: 'Два верных дрона кружат рядом и ловят вражьи пули.', hp: 3, dmg: 3.2, speed: 1.0, tears: 2.5, range: 4.2, shotSize: 0.95, multishot: 1, orbitals: 2, luck: 1, color: '#c2b1d9', accent: '#b14ad9', flags: {} }
];

// Поведения врагов: chase, fly, hover, hopper, spider, charger, turret, ghost, tank, bomber, host, spawner, berserker, mimic
const ENEMIES = [
  { id: 1, name: 'Слезун', hp: 10, speed: 70, dmg: 0.5, r: 16, ai: 'chase', color: '#c48f7f', xp: 1 },
  { id: 2, name: 'Мошка', hp: 6, speed: 95, dmg: 0.5, r: 10, ai: 'fly', color: '#5a4632', xp: 1 },
  { id: 3, name: 'Плевун', hp: 12, speed: 30, dmg: 0.5, r: 15, ai: 'hover', color: '#7f9fc4', shoot: { cd: 2.2, count: 1, spread: 0, speed: 190 }, xp: 2 },
  { id: 4, name: 'Прыгун', hp: 14, speed: 120, dmg: 0.5, r: 15, ai: 'hopper', color: '#8fc47f', xp: 2 },
  { id: 5, name: 'Паучок', hp: 8, speed: 170, dmg: 0.5, r: 11, ai: 'spider', color: '#4a3c2e', xp: 2 },
  { id: 6, name: 'Таран', hp: 18, speed: 90, dmg: 1.0, r: 17, ai: 'charger', color: '#b14a4a', xp: 3 },
  { id: 7, name: 'Турель', hp: 20, speed: 0, dmg: 0.5, r: 16, ai: 'turret', color: '#6c6c5a', shoot: { cd: 2.6, count: 3, spread: 0.5, speed: 210 }, xp: 3 },
  { id: 8, name: 'Дух', hp: 12, speed: 55, dmg: 0.5, r: 14, ai: 'ghost', color: '#a3c4d9', flags: { ghost: true }, xp: 3 },
  { id: 9, name: 'Кабан', hp: 42, speed: 40, dmg: 1.0, r: 22, ai: 'tank', color: '#6c4a3c', xp: 4 },
  { id: 10, name: 'Бомбышка', hp: 14, speed: 60, dmg: 0.5, r: 15, ai: 'chase', color: '#3c3c4a', flags: { explodeOnDeath: true }, xp: 3 },
  { id: 11, name: 'Домовник', hp: 22, speed: 35, dmg: 1.0, r: 16, ai: 'host', color: '#8a6c4a', flags: { armored: true }, shoot: { cd: 3.0, count: 3, spread: 0.45, speed: 180 }, xp: 4 },
  { id: 12, name: 'Инкубатор', hp: 26, speed: 25, dmg: 0.5, r: 18, ai: 'spawner', color: '#c48fbc', flags: { armored: true }, xp: 4 },
  { id: 13, name: 'Берсерк', hp: 30, speed: 55, dmg: 1.0, r: 18, ai: 'berserker', color: '#c46c4a', xp: 4 },
  { id: 14, name: 'Сундук-мимик', hp: 16, speed: 110, dmg: 1.0, r: 18, ai: 'mimic', color: '#a6843c', xp: 5 }
];

// 8 боссов: каждый этаж - новый
const BOSSES = [
  { id: 1, name: 'Герцог Мошек', hp: 130, r: 40, ai: 'bossFly', color: '#3c3c2e', spawnChild: { id: 2, cd: 3.5 } },
  { id: 2, name: 'Гурда-Утроба', hp: 190, r: 46, ai: 'bossGurdy', color: '#9c5a7f', shoot: { cd: 2.4, count: 8, spread: 6.28, speed: 150 } },
  { id: 3, name: 'Чудовище', hp: 230, r: 44, ai: 'bossJumper', color: '#c4a37f', shoot: { cd: 3.2, count: 12, spread: 6.28, speed: 170 } },
  { id: 4, name: 'Червь-Погребатель', hp: 270, r: 34, ai: 'bossWorm', color: '#b1c47f', shoot: { cd: 4.0, count: 6, spread: 1.2, speed: 200 } },
  { id: 5, name: 'Проклятый Око', hp: 310, r: 38, ai: 'bossEye', color: '#c47f5a', shoot: { cd: 2.8, count: 8, spread: 6.28, speed: 230 } },
  { id: 6, name: 'Крайслер', hp: 360, r: 40, ai: 'bossCharger', color: '#8a4a6c', spawnChild: { id: 6, cd: 4.5 } },
  { id: 7, name: 'Пузан', hp: 420, r: 52, ai: 'bossTank', color: '#7f6c4a', shoot: { cd: 2.6, count: 5, spread: 1.0, speed: 160 } },
  { id: 8, name: 'Отец Всех Слёз', hp: 640, r: 56, ai: 'bossFinal', color: '#2e2e3c', spawnChild: { id: 3, cd: 5.0 } }
];

// 36 предметов. apply(p) меняет статы игрока p
const ITEMS = [
  { id: 1, name: 'Железный крест', desc: 'Урон +1', color: '#8a8a96', dmg: 1.0 },
  { id: 2, name: 'Слёзы спешки', desc: 'Скорострельность +0.7', color: '#4a7fc1', tears: 0.7 },
  { id: 3, name: 'Кроссовки', desc: 'Скорость +0.15', color: '#5aa05a', speed: 0.15 },
  { id: 4, name: 'Дальнобойные слёзы', desc: 'Дальность +2', color: '#7fb1d9', range: 2.0 },
  { id: 5, name: 'Красный камень', desc: '+1 контейнер сердец и лечение', color: '#c43c3c', maxHp: 1, heal: 2 },
  { id: 6, name: 'Тройная стрельба', desc: 'Стрельба веером из трёх', color: '#d9a24a', multishot: 1, dmgMult: 0.85 },
  { id: 7, name: 'Иглы', desc: 'Слёзы пробивают врагов', color: '#c0c0c8', piercing: true },
  { id: 8, name: 'Компас слёз', desc: 'Слёзы ищут цель сами', color: '#4ad9b1', homing: true },
  { id: 9, name: 'Бомбовые слёзы', desc: 'Слёзы взрываются', color: '#c46c4a', explosive: true },
  { id: 10, name: 'Резиновые слёзы', desc: 'Слёзы отскакивают', color: '#4ac4d9', bounce: true },
  { id: 11, name: 'Мухоловка', desc: '+1 дрон-спутник', color: '#6c5a4a', orbitals: 1 },
  { id: 12, name: 'Счастливый клевер', desc: 'Удача +2', color: '#5ad94a', luck: 2 },
  { id: 13, name: 'Свежая душа', desc: '+1 сердечная броня', color: '#4a4ad9', soulHp: 1 },
  { id: 14, name: 'Аптечка', desc: 'Полное лечение', color: '#d94a4a', heal: 99 },
  { id: 15, name: 'Кошелёк', desc: '+10 монет', color: '#d9c24a', coins: 10 },
  { id: 16, name: 'Гигантский кулак', desc: 'Урон +1.5, слёзы крупнее', color: '#a03c3c', dmg: 1.5, shotSize: 0.5 },
  { id: 17, name: 'Эспрессо', desc: 'Скорострельность +0.5, скорость +0.1', color: '#5a3c2e', tears: 0.5, speed: 0.1 },
  { id: 18, name: 'Кристалл льда', desc: 'Слёзы замораживают врагов', color: '#a3d9f0', chill: true },
  { id: 19, name: 'Горькое сердце', desc: 'Урон +1', color: '#7f4a5a', dmg: 1.0 },
  { id: 20, name: 'Ускоритель', desc: 'Скорость +0.2, скорострельность +0.3', color: '#d9d94a', speed: 0.2, tears: 0.3 },
  { id: 21, name: 'Второе я', desc: 'Стрельба веером из трёх', color: '#8a5ad9', multishot: 1, dmgMult: 0.9 },
  { id: 22, name: 'Стена слёз', desc: 'Крупные слёзы, урон +0.4', color: '#7fa3c4', shotSize: 0.3, dmg: 0.4 },
  { id: 23, name: 'Воспламенитель', desc: 'Слёзы поджигают врагов', color: '#d95a4a', burn: true },
  { id: 24, name: 'Гадюка', desc: 'Укусы отравляют врагов', color: '#4ac45a', poison: true },
  { id: 25, name: 'Магнит', desc: 'Даль +1, слёзы ищут цель', color: '#8a8ad9', range: 1.0, homing: true },
  { id: 26, name: 'Стальные сапоги', desc: 'Отбрасывание усилено', color: '#6c6c7f', knockback: 0.4 },
  { id: 27, name: 'Астролябия', desc: '+2 дрона-спутника', color: '#d9b14a', orbitals: 2 },
  { id: 28, name: 'Чёрная месса', desc: 'Урон +1, мрачные слёзы', color: '#2e2e4a', dmg: 1.0 },
  { id: 29, name: 'Осколок души', desc: '+1 броня, скорострельность +0.2', color: '#5a5ad9', soulHp: 1, tears: 0.2 },
  { id: 30, name: 'Титан', desc: 'Урон +0.8, слёзы крупнее', color: '#a3a3a3', dmg: 0.8, shotSize: 0.2 },
  { id: 31, name: 'Гром и молния', desc: 'Взрывные слёзы, урон +0.3', color: '#d9d9f0', explosive: true, dmg: 0.3 },
  { id: 32, name: 'Водопад', desc: 'Скорострельность +1.0', color: '#4a9fc1', tears: 1.0 },
  { id: 33, name: 'Пулемёт печали', desc: 'Скорострельность +1.5, урон -0.3', color: '#5a6c7f', tears: 1.5, dmg: -0.3 },
  { id: 34, name: 'Слёзы правды', desc: 'Урон +0.5, дальность +1', color: '#c4c4d9', dmg: 0.5, range: 1.0 },
  { id: 35, name: 'Амулет бессмертия', desc: 'После удара дольше неуязвим', color: '#d9b14a', invulnBonus: 1.5 },
  { id: 36, name: 'Хрустальный глаз', desc: 'Урон +0.3, удача +1', color: '#4ac4d9', dmg: 0.3, luck: 1 }
];

// 8 этажей-глав: палитры и пулы врагов
const FLOORS = [
  { name: 'Подвал', wall: '#4a3826', floor: '#5c4630', accent: '#3c2e1e', pool: [1, 1, 2, 2, 3, 4, 5], boss: 1 },
  { name: 'Гнилые Тоннели', wall: '#3c4a2e', floor: '#4a5c38', accent: '#2e3c1e', pool: [1, 2, 3, 4, 5, 6, 10], boss: 2 },
  { name: 'Катакомбы', wall: '#6c6c60', floor: '#8a8a7a', accent: '#4a4a42', pool: [2, 3, 5, 6, 7, 8, 10], boss: 3 },
  { name: 'Ледяные Глубины', wall: '#3c5a6c', floor: '#4a708a', accent: '#2e4a5c', pool: [3, 5, 6, 8, 9, 11, 12], boss: 4 },
  { name: 'Грудная Каверна', wall: '#6c3c46', floor: '#8a4a58', accent: '#4a2e38', pool: [5, 6, 8, 9, 11, 12, 13], boss: 5 },
  { name: 'Утроба', wall: '#7f2e38', floor: '#a34a52', accent: '#5c1e28', pool: [6, 9, 11, 12, 13, 14], boss: 6 },
  { name: 'Смоляные Грёзы', wall: '#26262e', floor: '#3c3c46', accent: '#1a1a20', pool: [8, 9, 11, 12, 13, 14], boss: 7 },
  { name: 'Престол Тьмы', wall: '#3c2646', floor: '#4a305c', accent: '#2a1a38', pool: [9, 11, 12, 13, 14, 2, 6], boss: 8 }
];

// Пресеты раскладок комнат: 0 пол, 1 камень, 2 яма
// Каждая раскладка - массив из 7 строк по 13 символов (буквы в строках, чтобы не было запутанности)
const LAYOUT_STRINGS = [
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '.1.........1.',
  '.............',
  '.............',
  '.1.........1.',
  '.............',
  '.............',
  '.............',
  '.............',
  '.2.........2.',
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '.111.111.111.',
  '.1.........1.',
  '.1.1.....1.1.',
  '.1...111...1.',
  '.1.........1.',
  '.111.111.111.',
  '.............',
  '..1.......1..',
  '...1.....1...',
  '....1...1....',
  '.....111.....',
  '....1...1....',
  '..1.......1..',
  '.............',
  '.............',
  '..2.......2..',
  '....11.11....',
  '.....1.1.....',
  '.....1.1.....',
  '....11.11....',
  '..2.......2..',
  '.............',
  '.............',
  '.11..111..11.',
  '..1...1...1..',
  '......1......',
  '..1...1...1..'
];

function parseLayouts() {
  const layouts = [];
  for (let i = 0; i < LAYOUT_STRINGS.length; i += 7) {
    const rows = [];
    for (let r = 0; r < 7; r++) {
      const line = LAYOUT_STRINGS[i + r];
      const row = [];
      for (let c = 0; c < 13; c++) {
        row.push(line[c] === '.' ? 0 : Number(line[c]));
      }
      rows.push(row);
    }
    layouts.push(rows);
  }
  return layouts;
}
const LAYOUTS = parseLayouts();

// Сандбокс: список врагов для панели спавна
const SANDBOX_ENEMIES = ENEMIES.map(function (e) { return { id: e.id, name: e.name }; });

