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
  { id: 13, name: 'Берсерк', hp: 30, speed: 140, dmg: 1.5, r: 16, ai: 'berserker', color: '#c0392b', xp: 5 },
  { id: 14, name: 'Сундук-мимик', hp: 40, speed: 0, dmg: 2.0, r: 18, ai: 'chase', color: '#8e6c2f', xp: 10 },
];

// Боссы: по одному на каждый этаж
const BOSSES = [
  { id: 1, name: 'Король слизней', hp: 150, dmg: 2.0, r: 26, ai: 'boss', color: '#27ae60', xp: 100 },
  { id: 2, name: 'Костяной король', hp: 180, dmg: 2.2, r: 26, ai: 'boss', color: '#d9d9d9', xp: 120 },
  { id: 3, name: 'Ведьма болот', hp: 200, dmg: 2.4, r: 24, ai: 'boss', color: '#8e44ad', xp: 140 },
  { id: 4, name: 'Каменный голем', hp: 240, dmg: 2.6, r: 28, ai: 'boss', color: '#7f8c8d', xp: 160 },
  { id: 5, name: 'Пожиратель', hp: 280, dmg: 2.8, r: 30, ai: 'boss', color: '#e67e22', xp: 180 },
  { id: 6, name: 'Матка личинок', hp: 320, dmg: 3.0, r: 30, ai: 'boss', color: '#c0392b', xp: 200 },
  { id: 7, name: 'Тёмный рыцарь', hp: 360, dmg: 3.2, r: 26, ai: 'boss', color: '#34495e', xp: 220 },
  { id: 8, name: 'Владыка подземелья', hp: 450, dmg: 3.5, r: 32, ai: 'boss', color: '#9b59b6', xp: 300 },
];
// Предметы: 36 штук, выпадают с врагов и из сундуков
const ITEMS = [
  { id: 1, name: 'Сердце', desc: '+1 к максимуму здоровья.', mod: { hpMax: 1 } },
  { id: 2, name: 'Большое сердце', desc: '+2 к максимуму здоровья.', mod: { hpMax: 2 } },
  { id: 3, name: 'Кинжал', desc: '+0.5 к урону.', mod: { dmg: 0.5 } },
  { id: 4, name: 'Меч', desc: '+1.0 к урону.', mod: { dmg: 1.0 } },
  { id: 5, name: 'Топор', desc: '+1.5 к урону, чуть медленнее атаки.', mod: { dmg: 1.5 } },
  { id: 6, name: 'Волшебная стрела', desc: '+0.5 к урону слёз.', mod: { dmg: 0.5 } },
  { id: 7, name: 'Щит', desc: 'Снижает получаемый урон на 10%.', mod: { armor: 0.1 } },
  { id: 8, name: 'Кольчуга', desc: 'Снижает получаемый урон на 20%.', mod: { armor: 0.2 } },
  { id: 9, name: 'Сапоги-скороходы', desc: '+15% к скорости передвижения.', mod: { speed: 15 } },
  { id: 10, name: 'Крылатые сандалии', desc: '+25% к скорости передвижения.', mod: { speed: 25 } },
  { id: 11, name: 'Перчатки метателя', desc: '+20% к скорости стрельбы.', mod: { shotSpeed: 20 } },
  { id: 12, name: 'Кольцо силы', desc: '+0.8 к урону.', mod: { dmg: 0.8 } },
  { id: 13, name: 'Зелье жизни', desc: 'Восстанавливает 3 сердца сразу.', mod: { heal: 6 } },
  { id: 14, name: 'Эликсир ярости', desc: '+1 к урону на этот этаж.', mod: { dmg: 1 } },
  { id: 15, name: 'Свиток огня', desc: 'Наносит урон всем врагам в комнате.', mod: { nova: true } },
  { id: 16, name: 'Бомба', desc: 'Взрыв: урон всем врагам рядом.', mod: { bomb: true } },
  { id: 17, name: 'Золотой ключ', desc: 'Открывает золотые сундуки.', mod: { key: true } },
  { id: 18, name: 'Мешок монет', desc: 'Больше монет с врагов.', mod: { coins: 5 } },
  { id: 19, name: 'Древняя реликвия', desc: '+1 к удаче: чаще падают предметы.', mod: { luck: 1 } },
  { id: 20, name: 'Кристалл души', desc: '+1 душа за убийство.', mod: { soul: 1 } },
  { id: 21, name: 'Перо феникса', desc: 'Одно бесплатное возрождение.', mod: { revive: 1 } },
  { id: 22, name: 'Клык волка', desc: '+0.4 к урону.', mod: { dmg: 0.4 } },
  { id: 23, name: 'Флакон яда', desc: 'Атаки отравляют врагов.', mod: { poison: true } },
  { id: 24, name: 'Огниво', desc: 'Шанс поджечь врага при ударе.', mod: { burn: true } },
  { id: 25, name: 'Компас', desc: 'Показывает выход на карте.', mod: { compass: true } },
  { id: 26, name: 'Карта этажа', desc: 'Открывает план этажа.', mod: { map: true } },
  { id: 27, name: 'Свеча', desc: 'Освещает тёмные комнаты.', mod: { light: true } },
  { id: 28, name: 'Колокол', desc: 'Притягивает монеты.', mod: { magnet: true } },
  { id: 29, name: 'Кубок чемпиона', desc: '+0.3 к урону и +10% к скорости.', mod: { dmg: 0.3, speed: 10 } },
  { id: 30, name: 'Корона владыки', desc: '+2 к максимуму здоровья и +0.5 к урону.', mod: { hpMax: 2, dmg: 0.5 } },
  { id: 31, name: 'Рог войны', desc: '+1.2 к урону.', mod: { dmg: 1.2 } },
  { id: 32, name: 'Книга заклинаний', desc: 'Слёзы летят дальше.', mod: { range: 1.0 } },
  { id: 33, name: 'Талисман удачи', desc: '+1 к удаче.', mod: { luck: 1 } },
  { id: 34, name: 'Бутылочка молока', desc: 'Регенерация половины сердца в минуту.', mod: { regen: true } },
  { id: 35, name: 'Оберег от зла', desc: 'Шанс игнорировать удар.', mod: { dodge: 0.1 } },
  { id: 36, name: 'Слеза ангела', desc: 'Слёзы пронзают врагов насквозь.', mod: { pierce: true } },
];
// Этажи: 8 уровней подземелья
const FLOORS = [
  { id: 1, name: 'Подземелье', bossId: 1, enemies: [1, 2, 3, 4], rooms: 6 },
  { id: 2, name: 'Катакомбы', bossId: 2, enemies: [1, 2, 4, 5, 7], rooms: 7 },
  { id: 3, name: 'Пещеры', bossId: 3, enemies: [2, 3, 5, 6, 9], rooms: 8 },
  { id: 4, name: 'Затопленный храм', bossId: 4, enemies: [3, 5, 8, 10, 12], rooms: 8 },
  { id: 5, name: 'Лес теней', bossId: 5, enemies: [5, 8, 9, 11, 13], rooms: 9 },
  { id: 6, name: 'Кузница', bossId: 6, enemies: [6, 7, 10, 11, 14], rooms: 9 },
  { id: 7, name: 'Ледяные чертоги', bossId: 7, enemies: [7, 8, 12, 13, 14], rooms: 10 },
  { id: 8, name: 'Обитель Владыки', bossId: 8, enemies: [9, 10, 11, 12, 13, 14], rooms: 10 },
];

// Раскладки комнат: '#' — стена, '.' — пол, 'D' — дверь
const LAYOUT_STRINGS = [
  '################|................|................|................|................|################',
  '####........####|................|................|................|................|####........####',
  '#######..#######|.....D....D....|................|.....D....D....|................|#######..#######',
  '##............##|................|......D..D......|................|......D..D......|##............##',
  '#####......#####|................|................|................|................|#####......#####',
  '###....DD....###|................|.......D.D......|................|.......D.D......|###....DD....###',
];

function parseLayouts() {
  return LAYOUT_STRINGS.map(function (s) {
    return s.split('|').map(function (row) {
      return row.split('');
    });
  });
}

const LAYOUTS = parseLayouts();

// Сандбокс: враги для тренировочной комнаты
const SANDBOX_ENEMIES = [1, 2, 3, 4, 5, 6];
