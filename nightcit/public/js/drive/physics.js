// Ход машины: разгон, коробка-автомат, обороты, руль. Без графики, проверяется в Node.
// Машины — те, на которых ездят в Казахстане, под народными именами; значков и марок нет. cabin — салон из cabins.js.
// sprint — секунд до сотни, top — максимальная скорость, км/ч: паспортные данные настоящих машин; power — тяга на бездорожье
// engine: цилиндры, турбина, насколько громкий выхлоп
import { TYRES } from './tuning.js';
export const CARS = {
  dvadtsatka: { title: 'Двадцатка', about: 'седан девяностых, 2.2', cabin: 'retro', model: 'car_dvadtsatka', power: 5.2, sprint: 11.4, top: 190, idle: 750, redline: 6200, ratios: [4.0, 2.3, 1.5, 1.1, 0.88], final: 4.0, wheelbase: 2.68, color: 0x7c8a80, engine: { cyl: 4, turbo: 0, loud: 0.8 } },
  sorokovka: { title: 'Сороковка', about: 'просторный седан, 2.4', cabin: 'sorok', model: 'car_sorokovka', power: 6.0, sprint: 10.1, top: 205, idle: 720, redline: 6300, ratios: [4.0, 2.3, 1.5, 1.1, 0.88], final: 3.8, wheelbase: 2.754, color: 0xb9bdc4, engine: { cyl: 4, turbo: 0, loud: 0.68 } },
  korolla: { title: 'Королла', about: 'семейный седан, 1.6', cabin: 'korolla', model: 'car_korolla', power: 5.2, sprint: 11.0, top: 185, idle: 740, redline: 6500, ratios: [3.7, 2.1, 1.4, 1.05, 0.85], final: 4.1, wheelbase: 2.7, color: 0x9aa1aa, engine: { cyl: 4, turbo: 0, loud: 0.65 } },
  rafik: { title: 'Рафик', about: 'городской кроссовер', cabin: 'rafik', model: 'car_rafik', power: 6.6, sprint: 8.8, top: 190, idle: 720, redline: 6500, ratios: [5.2, 3.0, 1.95, 1.45, 1.22, 1, 0.8], final: 3.9, wheelbase: 2.69, color: 0x3f4c3a, engine: { cyl: 4, turbo: 0, loud: 0.65 } },
  kruzak: { title: 'Крузак', about: 'двухсотый: рамный внедорожник, V8', cabin: 'kruzak', model: 'car_kruzak', power: 7.0, sprint: 8.7, top: 205, idle: 640, redline: 5800, ratios: [4.7, 3.0, 2.1, 1.6, 1.25, 1], final: 3.9, wheelbase: 2.85, color: 0xb4b8bf, engine: { cyl: 8, turbo: 0, loud: 0.9 } },
  jetpis: { title: 'Семидесятка', about: 'японский бизнес-седан, 2.5', cabin: 'semdesyat', model: 'car_jetpis', power: 6.6, sprint: 9.9, top: 210, idle: 650, redline: 6600, ratios: [5.25, 3.03, 1.95, 1.46, 1.22, 1, 0.81], final: 3.4, wheelbase: 2.82, color: 0xf3f4f5, engine: { cyl: 4, turbo: 0, loud: 0.55 } },
  sonata: { title: 'Соната', about: 'корейский седан 2026 года, 2.5', cabin: 'sonata', model: 'car_sonata', power: 7.0, sprint: 8.9, top: 210, idle: 680, redline: 6500, ratios: [4.7, 3.0, 2.0, 1.5, 1.2, 1, 0.8], final: 3.5, wheelbase: 2.85, color: 0xf1f2f4, engine: { cyl: 4, turbo: 0, loud: 0.5 } },
  lexa: { title: 'ES 350', about: 'тихий бизнес-седан, V6 3.5', cabin: 'eska', model: 'car_lexa', power: 8.0, sprint: 7.1, top: 220, idle: 620, redline: 6600, ratios: [5.52, 3.18, 2.05, 1.49, 1.23, 1, 0.8], final: 3.3, wheelbase: 2.87, color: 0x15161a, engine: { cyl: 6, turbo: 0, loud: 0.42 } },
  tulpar: { title: 'Крузак 300', about: 'трёхсотый: рамный внедорожник, V6', cabin: 'trista', model: 'car_tulpar', power: 7.9, sprint: 6.8, top: 210, idle: 660, redline: 5900, ratios: [4.7, 3.0, 2.1, 1.6, 1.25, 1], final: 3.9, wheelbase: 2.85, color: 0xf1f2f4, engine: { cyl: 6, turbo: 0.6, loud: 0.8 } },
  kobalt: { title: 'Кобальт', about: 'рабочая лошадка, 1.5', cabin: 'kobalt', model: 'car_kobalt', power: 4.7, sprint: 12.6, top: 170, idle: 780, redline: 6300, ratios: [3.7, 2.1, 1.4, 1.05, 0.85], final: 4.3, wheelbase: 2.62, color: 0xf1f2f4, engine: { cyl: 4, turbo: 0, loud: 0.68 } },
  onix: { title: 'Оникс', about: 'новый турбоседан', cabin: 'onix', model: 'car_onix', power: 5.4, sprint: 10.4, top: 188, idle: 760, redline: 6200, ratios: [5.2, 3.0, 1.95, 1.45, 1.22, 1, 0.8], final: 4.0, wheelbase: 2.6, color: 0x1b3560, engine: { cyl: 4, turbo: 0.4, loud: 0.62 } },
  malibu: { title: 'Малибу', about: 'большой турбоседан', cabin: 'semdesyat', model: 'car_malibu', power: 7.2, sprint: 9.0, top: 210, idle: 700, redline: 6300, ratios: [5.2, 3.0, 1.95, 1.45, 1.22, 1, 0.8], final: 3.6, wheelbase: 2.83, color: 0x15161c, engine: { cyl: 4, turbo: 0.6, loud: 0.68 } },
  bestik: { title: 'К5', about: 'спортивный корейский седан', cabin: 'modern', model: 'car_bestik', power: 7.4, sprint: 8.6, top: 215, idle: 700, redline: 6500, ratios: [4.7, 3.0, 2.0, 1.5, 1.2, 0.95], final: 3.6, wheelbase: 2.84, color: 0x7d1a22, engine: { cyl: 4, turbo: 0.6, loud: 0.7 } },
  nexia: { title: 'Нексия', about: 'простой седан из Асаки', cabin: 'retro', model: 'car_nexia', power: 4.4, sprint: 12.8, top: 172, idle: 800, redline: 6200, ratios: [3.7, 2.1, 1.4, 1.05, 0.85], final: 4.2, wheelbase: 2.52, color: 0xe9ecf2, engine: { cyl: 4, turbo: 0, loud: 0.8 } },
  matiz: { title: 'Матиз', about: 'маленький и юркий', cabin: 'matiz', model: 'car_matiz', power: 3.7, sprint: 17.5, top: 144, idle: 850, redline: 6000, ratios: [3.7, 2.1, 1.4, 1.05, 0.85], final: 4.6, wheelbase: 2.34, color: 0xc7a21c, engine: { cyl: 4, turbo: 0, loud: 0.75 } },
  akcent: { title: 'Акцент', about: 'такси всех времён', cabin: 'retro', model: 'car_akcent', power: 4.7, sprint: 12.0, top: 177, idle: 780, redline: 6200, ratios: [3.7, 2.1, 1.4, 1.05, 0.85], final: 4.2, wheelbase: 2.44, color: 0x8b929e, engine: { cyl: 4, turbo: 0, loud: 0.72 } },
  qulan: { title: 'Фокус', about: 'семейный седан, 1.8', cabin: 'nemec', model: 'car_qulan', power: 5.9, sprint: 10.7, top: 193, idle: 740, redline: 6600, ratios: [3.9, 2.3, 1.5, 1.12, 0.88], final: 4.1, wheelbase: 2.78, color: 0x23466e, engine: { cyl: 4, turbo: 0, loud: 0.72 } },
  zhiga: { title: 'Жига', about: 'советская классика, «семёрка»', cabin: 'zhiga', model: 'car_zhiga', power: 3.9, sprint: 15.5, top: 150, idle: 850, redline: 6000, ratios: [3.67, 2.1, 1.36, 1, 0.82], final: 4.1, wheelbase: 2.424, color: 0x7a0f18, engine: { cyl: 4, turbo: 0, loud: 0.95 } },
  semerka: { title: 'Семёрка', about: 'баварский флагман, V8', cabin: 'semerka', model: 'car_semerka', power: 9.4, sprint: 5.4, top: 250, idle: 650, redline: 6600, ratios: [5.2, 3.2, 2.1, 1.7, 1.28, 1, 0.82], final: 3.3, wheelbase: 3.21, color: 0x0a0a0c, engine: { cyl: 8, turbo: 0.3, loud: 0.8 } },
  ikspyat: { title: 'Икс-пятый', about: 'баварский внедорожник, V8', cabin: 'classic', model: 'car_ikspyat', power: 7.8, sprint: 7.4, top: 230, idle: 680, redline: 6500, ratios: [4.7, 3.1, 2.1, 1.67, 1.29, 1], final: 3.8, wheelbase: 2.82, color: 0x1b2333, engine: { cyl: 8, turbo: 0, loud: 0.95 } },
  eshka: { title: 'Ешка', about: 'бизнес-седан из Штутгарта', cabin: 'eshka', model: 'car_eshka', power: 8.0, sprint: 7.0, top: 240, idle: 680, redline: 6300, ratios: [4.4, 2.9, 1.95, 1.45, 1, 0.82], final: 3.2, wheelbase: 2.874, color: 0xb9bdc4, engine: { cyl: 6, turbo: 0.3, loud: 0.72 } },
  tseshka: { title: 'Цешка', about: 'седан нулевых, компрессор', cabin: 'eshka', model: 'car_tseshka', power: 6.8, sprint: 9.4, top: 228, idle: 720, redline: 6400, ratios: [3.95, 2.4, 1.5, 1.1, 0.83], final: 3.5, wheelbase: 2.715, color: 0x20262e, engine: { cyl: 4, turbo: 0.4, loud: 0.78 } },
  qaisar: { title: 'Гелик', about: 'квадратный рамный внедорожник', cabin: 'modern', model: 'car_qaisar', power: 7.6, sprint: 6.0, top: 210, idle: 620, redline: 6000, ratios: [4.7, 3.0, 2.1, 1.6, 1.25, 1], final: 4.1, wheelbase: 2.89, color: 0x2f3a30, engine: { cyl: 8, turbo: 0.3, loud: 1.05 } },
  oktasha: { title: 'Окташа', about: 'чешский лифтбек, 1.8 турбо', cabin: 'nemec', model: 'car_oktasha', power: 6.5, sprint: 8.8, top: 214, idle: 760, redline: 6500, ratios: [3.8, 2.2, 1.45, 1.1, 0.88], final: 3.8, wheelbase: 2.578, color: 0x5b636e, engine: { cyl: 4, turbo: 0.6, loud: 0.74 } },
  chetverka: { title: 'Четвёрка', about: 'немецкий седан девяностых', cabin: 'nemec', model: 'car_chetverka', power: 6.0, sprint: 9.4, top: 212, idle: 780, redline: 6500, ratios: [3.7, 2.1, 1.4, 1.05, 0.85], final: 3.9, wheelbase: 2.617, color: 0x13351f, engine: { cyl: 4, turbo: 0.4, loud: 0.82 } },
  altai: { title: 'Эскала', about: 'большой внедорожник, V8', cabin: 'modern', model: 'car_altai', power: 7.4, sprint: 6.7, top: 180, idle: 620, redline: 5900, ratios: [4.7, 3.0, 2.1, 1.6, 1.25, 1], final: 3.9, wheelbase: 3.07, color: 0x0a0a0c, engine: { cyl: 8, turbo: 0, loud: 0.95 } },
};
// служебная машина патруля: в гараже и у игроков её нет, поэтому в общий список она не попадает
Object.defineProperty(CARS, 'kuzet', { value: { title: 'Күзет', cabin: 'modern', model: 'car_kuzet', power: 7.6, sprint: 7.2, top: 230, idle: 750, redline: 6800, ratios: [4.7, 3.0, 2.0, 1.5, 1.2, 0.95], final: 3.7, wheelbase: 2.836, color: 0xf4f6fa, engine: { cyl: 6, turbo: 0.5, loud: 0.9 } } });
// вторая патрульная — на кузове К5; какая досталась, видно по номеру машины
Object.defineProperty(CARS, 'kuzetk', { value: { ...CARS.kuzet, model: 'car_kuzetk' } });
export const patrolOf = (id) => (String(id).charCodeAt(String(id).length - 1) % 2 ? 'kuzet' : 'kuzetk'), isPatrol = (kind) => kind === 'kuzet' || kind === 'kuzetk';
// скорая помощь: её дают на смену, купить нельзя
Object.defineProperty(CARS, 'medik', { value: { title: 'Жедел', cabin: 'nemec', model: 'car_medik', power: 5.2, sprint: 13.5, top: 160, idle: 700, redline: 4600, ratios: [5.0, 2.7, 1.7, 1.25, 1, 0.85], final: 3.9, wheelbase: 3.67, color: 0xf2f4f6, engine: CARS.rafik.engine } });
// каких машин больше нет: кто сидел в старой, пересаживается в похожую
export const HEIRS = { zhetpis: 'jetpis', eska: 'lexa', sonat: 'sonata', sultan: 'semerka', arlan: 'sorokovka', tolqyn: 'rafik', nar: 'kruzak', qarlygash: 'onix', jorga: 'rafik', naizagai: 'malibu', tarlan: 'zhiga', dauyl: 'malibu', barys: 'eshka', sunqar: 'dvadtsatka', samal: 'matiz', qyran: 'semerka', poltinnik: 'sorokovka', pyatpyat: 'sorokovka', semidesyat: 'jetpis', sempyat: 'jetpis', vosmidesyat: 'malibu' };
export const isCar = (kind) => Object.prototype.propertyIsEnumerable.call(CARS, kind);
const WHEEL = 0.36;
// проходимость, 0…1: рамные внедорожники едут по снегу, полям и горам, кроссоверы — потихоньку, седаны ползут и буксуют
const OFF = { kruzak: 1, tulpar: 1, qaisar: 1, altai: 0.85, ikspyat: 0.75, rafik: 0.6, zhiga: 0.28, matiz: 0.1, semerka: 0.08, eshka: 0.1, tseshka: 0.1, kuzet: 0.3, kuzetk: 0.3, medik: 0.35 };
export const offOf = (kind) => OFF[kind] ?? 0.15;
// с шинами из тюнинга: вездеходные вытаскивают и седан
export const reach = (car) => { const own = offOf(car.kind); return own + (1 - own) * TYRES[car.tyres ?? 0].off; };
export const ability = (kind) => (offOf(kind) > 0.8 ? 'Полный привод: поле, снег и горы' : offOf(kind) > 0.5 ? 'Кроссовер: снег и просёлок' : 'Для асфальта: вне дороги буксует');
// где на целине снег глубже: 0 — наст, 1 — сугроб
export const snowdrift = (x, z) => {
  const v = Math.sin(x * 0.071 + Math.sin(z * 0.043) * 2.1) * Math.sin(z * 0.063 - Math.sin(x * 0.037) * 1.7);
  return Math.max(0, Math.min(1, v * 1.7));
};

export function createCar(kind, x = 0, z = 0, heading = 0) {
  return { kind, x, z, y: 0, heading, speed: 0, gear: 1, rpm: CARS[kind].idle, steer: 0, stopped: 0, course: heading, slip: 0 };
}

// Рычаг коробки: 'R', 'N' или 'D'. Возвращает причину, если сейчас нельзя. box — где рычаг
export const lever = (car) => car.box ?? (car.gear < 0 ? 'R' : 'D');
export function shift(car, to) {
  if (to === lever(car)) return null;
  if (to === 'R' && car.speed > 1.6) return 'Сначала остановитесь, потом R';
  if (to === 'D' && car.speed < -1.6) return 'Сначала остановитесь, потом D';
  car.box = to;
  car.gear = to === 'R' ? -1 : to === 'N' ? 0 : Math.max(1, car.gear);
  car.wait = to === 'N' ? 0 : 0.28; // муфты схватывают не сразу
  return null;
}

// Мотор: момент по оборотам через передачу. Силу и сопротивление воздуха подбираем так, чтобы машина набирала сотню и упиралась в потолок, как настоящая
const PULL = new Map(), STALL = 0.34, SHIFT = 0.26; // доля оборотов, до которой проскальзывает гидротрансформатор; секунд на смену передачи
const torque = (x, turbo) => Math.max(0.2, 1 - (x < 0.55 ? 0.9 - 0.7 * Math.min(1, turbo) : 1.3) * (x - 0.55) ** 2 * 1.6);
const turns = (spec, v, gear) => ((v / (2 * Math.PI * WHEEL)) * 60 * spec.ratios[gear - 1] * spec.final) / spec.redline;
function effortOf(spec, v, gear) {
  const x = turns(spec, v, gear), slip = gear === 1 ? 1 + 0.75 * Math.max(0, 1 - x / STALL) : 1;
  return x > 1.02 ? 0 : torque(Math.max(STALL, x), spec.engine.turbo) * slip * spec.ratios[gear - 1] * spec.final * 0.1;
}
function pullOf(kind) {
  const known = PULL.get(kind);
  if (known) return known;
  const spec = CARS[kind], top = spec.top / 3.6, most = Math.max(...spec.ratios.map((_, i) => effortOf(spec, top, i + 1)));
  let low = 0.5, high = 12;
  for (let i = 0; i < 14; i++) {
    const force = (low + high) / 2, car = createCar(kind);
    PULL.set(kind, { force, air: Math.min(0.0005, Math.max(0.0001, (force * most - 0.12) / top ** 2)) });
    let t = 0;
    for (; t < 40 && car.speed < 100 / 3.6; t += 1 / 60) step(car, { gas: 1 }, 1 / 60);
    if (t > (spec.sprint ?? 8)) low = force;
    else high = force;
  }
  return PULL.get(kind);
}

// насколько круто машина держит поворот, м/с²: шины с шипами на чищеном асфальте
const HOLD = 15, LOCK = 0.62, STOP = 12; // STOP — тормоз в пол, м/с²

export function step(car, { gas = 0, brake = 0, steer = 0, hand = 0, drift = false, fine = false } = {}, dt, { offroad = false, deep = 0, grade = 0, ice: slick = 0, weak = 1, cap = Infinity } = {}) {
  // ice — насколько скользко, 0…1: длиннее тормозной путь, на старте буксуют колёса, в повороте сносит
  // offroad — под колёсами не дорога, deep — глубина снега там, grade — подъём по ходу машины (тангенс)
  const tyres = TYRES[car.tyres ?? 0], ice = slick * tyres.ice, spec = CARS[car.kind], top = spec.top * tyres.slow / 3.6, pace = Math.abs(car.speed), off = reach(car), hill = 9.8 * grade / Math.hypot(1, grade);
  // руль. Кнопка: короткое нажатие — чуть подправить, держишь — выворачивает до конца. Палец, геймпад и наклон (fine) — сколько отклонили, столько и повернёт
  const back = Math.abs(steer) < Math.abs(car.steer) || steer * car.steer < 0;
  car.lean = steer && !back ? Math.min(1, (car.lean ?? 0) + dt * 4.5) : 0;
  const most = dt * (fine ? 12 : back ? 9 : 2.6 + 4.6 * car.lean - Math.min(1.6, pace * 0.045));
  car.steer += Math.max(-most, Math.min(most, steer - car.steer));

  // педаль тормоза только тормозит: назад — рычаг в R и газ
  car.box ??= 'D';
  car.wait = Math.max(0, (car.wait ?? 0) - dt);
  car.change = Math.max(0, (car.change ?? 0) - dt);
  const reversing = car.box === 'R', neutral = car.box === 'N', before = car.speed, { force, air } = pullOf(car.kind);
  const pull = neutral || car.wait ? 0 : gas;
  let accel = 0;
  if (reversing) {
    const most = Math.min(11, top * 0.24); // задняя передача одна: до сорока километров в час
    if (car.speed > -most) accel -= Math.min(3.6, 1.6 + force * 0.5) * pull * weak * (1 - 0.6 * (pace / most) ** 2);
    if (car.speed > 0.05) accel -= 6 * pull;
    accel -= Math.sign(car.speed) * brake * STOP * (1 - 0.42 * ice);
    car.spin = 0;
  } else {
    const road = force * effortOf(spec, Math.max(0, car.speed), Math.max(1, car.gear)) * (car.change ? 0.25 : 1) * Math.max(0, Math.min(1, (top - car.speed) * 2));
    // вне дороги выручают короткие передачи: снизу тянет сильнее
    const low = spec.power * (1 + 0.35 * Math.max(0, 1 - pace / 14)), k = Math.max(0, Math.min(1, (pace - 8) / 14));
    accel += (pace > cap ? 0 : pull) * weak * (offroad ? Math.max(road, low * (1 - k) + low * 0.62 * k) : road);
    if (car.speed) accel -= Math.sign(car.speed) * brake * STOP * (1 - 0.42 * ice);
    // сцепления хватает не на всю мощность: лишнее уходит в пробуксовку
    const bite = offroad ? (3.4 + 5.6 * off) * (1 - (1 - off) * (0.16 * deep + 0.4 * (car.dug ?? 0))) : 9.5 - 7.4 * ice + pace * 0.15;
    car.spin = ice && pull > 0.7 && pace < 17 ? Math.max(0, Math.min(1, (accel - bite) / 5)) * (1 - pace / 17) : 0;
    if (offroad) {
      car.spin = pull > 0.3 ? Math.max(0, Math.min(1, (accel - bite) / 3.5)) * Math.max(0.25, 1 - pace / 17) : 0;
      if (!brake) accel = Math.min(accel, bite + Math.max(0, accel - bite) * 0.06);
    } else if (ice && !brake) accel = Math.min(accel, bite + (accel - bite) * 0.25);
  }
  if (hand && car.speed) accel -= Math.sign(car.speed) * (drift ? 4 : 6.5);
  // колёса роют снег на месте — машина садится глубже; назад или без газа выбирается
  const digs = offroad && !reversing && pull > 0.6 && pace < 2.6 ? (1 - off) * (0.04 + 0.4 * deep * deep) : reversing && pace > 0.3 ? -0.9 : pull < 0.4 ? -0.05 : -0.12;
  car.dug = offroad || car.dug > 0 ? Math.max(0, Math.min(1, (car.dug ?? 0) + digs * dt)) : 0;
  if (hill && !(pace < 0.25 && !pull && Math.abs(hill) < 9)) accel -= hill; // на склоне тянет вниз, стоящую держит тормоз
  const drag = offroad ? (2.1 + pace * 0.36) * (1 - off) + (0.75 + pace * 0.1 + pace * pace * 0.0014) * off + deep * (1 - off) * 0.7 : 0.12 + pace * pace * air + (pull ? 0 : neutral ? 0.1 : 0.85); // в N мотор не тормозит, машина катится дальше
  car.speed += accel * dt;
  if (car.speed) {
    const slowed = car.speed - Math.sign(car.speed) * drag * dt;
    car.speed = Math.sign(slowed) === Math.sign(car.speed) ? slowed : 0;
  }
  // тормоз останавливает, а не толкает в другую сторону
  if (brake && !pull && before * car.speed < 0) car.speed = 0;
  if (reversing && brake && before < 0 && car.speed > 0) car.speed = 0;

  const wheelRpm = (Math.abs(car.speed) / (2 * Math.PI * WHEEL)) * 60;
  const rpmIn = (gear) => wheelRpm * (gear < 0 ? 4.5 : spec.ratios[gear - 1]) * spec.final;
  // автомат смотрит на газ: под полом крутит до красной зоны, на спокойном ходу переключается раньше
  car.foot = (car.foot ?? gas) + (gas - (car.foot ?? gas)) * Math.min(1, dt * (gas > (car.foot ?? 0) ? 5 : 1.1));
  if (car.gear > 0) {
    const up = spec.redline * (0.46 + 0.4 * car.foot), down = spec.redline * (0.2 + 0.16 * car.foot);
    const was = car.gear;
    while (car.gear < spec.ratios.length && rpmIn(car.gear) > up) car.gear++;
    if (car.gear > was) car.change = SHIFT;
    while (car.gear > 1 && rpmIn(car.gear) < down) car.gear--;
  }
  const { electric } = spec.engine;
  const still = Math.abs(car.speed) < 3 ? 1 : 0, free = electric ? 0 : spec.idle + (spec.redline * 0.93 - spec.idle) * gas; // в N газ просто раскручивает мотор
  const target = neutral ? free : Math.min(spec.redline, Math.max(electric ? 0 : spec.idle + pull * 1100 * still, rpmIn(car.gear) + (car.spin ?? 0) * 2200));
  // сколько мощности сейчас берёт мотор, 0–1: у электромобиля это показывает прибор
  car.load = (car.load ?? 0) + ((neutral ? gas * 0.3 : pull * (electric ? 0.9 : Math.min(1, 0.2 + car.rpm / spec.redline))) - (car.load ?? 0)) * Math.min(1, dt * 6);
  car.rpm += (target - car.rpm) * Math.min(1, dt * (neutral ? (target > car.rpm ? 6 : 2.6) : 12));

  // дрифт включён: под газом в повороте или с ручником задние колёса срываются и скользят
  const v = Math.abs(car.speed), loose = drift && v > 6 && !reversing && (hand || (pull > 0 && Math.abs(car.steer) > 0.35) || Math.abs(car.slip) > 0.2);
  // колёса поворачиваются ровно настолько, насколько машина удержится на этой скорости
  const hold = HOLD * (hand && v > 4 ? 1.9 : loose ? 1.45 : 1) * (offroad ? 0.75 : 1) * (1 - 0.24 * ice);
  const angle = car.steer * Math.min(LOCK, Math.atan((hold * spec.wheelbase) / Math.max(1, v * v)));
  car.heading -= (car.speed / spec.wheelbase) * Math.tan(angle) * dt;
  // машину чуть несёт: направление движения догоняет направление носа, на снегу и с ручником — медленнее
  car.course ??= car.heading;
  const gap = Math.atan2(Math.sin(car.heading - car.course), Math.cos(car.heading - car.course));
  const grip = loose ? (hand ? 1.2 : 1.9) : hand ? 2.2 : offroad ? 4 : drift ? 9 - 4 * ice : 12 - Math.sqrt(ice) * (gas > 0.8 && Math.abs(car.steer) > 0.5 ? 10.6 : 9.4), limit = loose ? 0.95 : 0.75;
  car.slip = Math.max(-limit, Math.min(limit, gap * (1 - Math.min(1, dt * grip))));
  if (v < 2) car.slip = 0;
  if (loose) car.speed -= Math.sign(car.speed) * Math.abs(car.slip) * 3 * dt; // боком едут медленнее
  car.course = car.heading - car.slip;
  car.x += Math.sin(car.course) * car.speed * dt;
  car.z += Math.cos(car.course) * car.speed * dt;
  return car;
}

// Стена: машина скользит вдоль неё, а не отскакивает. push(x, z) — куда и на сколько вытолкнуть точку из дома.
// Возвращает силу удара, м/с.
export function slide(car, corners, push) {
  let hit = 0;
  for (let pass = 0; pass < 3; pass++) {
    let deep = null;
    const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
    for (const [side, along] of corners) {
      const out = push(car.x + sin * along + cos * side, car.z + cos * along - sin * side);
      if (out && (!deep || out.depth > deep.depth)) deep = { ...out, along, side };
    }
    if (!deep) break;
    hit = Math.max(hit, shove(car, deep));
  }
  return hit;
}

// самый сильный удар за кадр: где коснулись кузова и куда его вдавило, в координатах машины
function strike(car, hit, x, z, along, side, thin) {
  if (hit <= (car.struck?.hit ?? 0)) return;
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
  car.struck = { hit, along, side, nx: x * cos - z * sin, nz: x * sin + z * cos, thin };
}
const inward = (car, x, z) => -(Math.sin(car.course) * x + Math.cos(car.course) * z) * Math.sign(car.speed || 1);

// вытолкнуть машину из препятствия по нормали: в лоб останавливается, вскользь почти не теряет ход
function shove(car, { x, z, depth, along = 0, side = 0, thin = false }) {
  car.x += x * (depth + 0.01);
  car.z += z * (depth + 0.01);
  const into = inward(car, x, z);
  if (into <= 0) return 0;
  const hit = into * Math.abs(car.speed);
  strike(car, hit, x, z, along, side, thin);
  car.speed *= into > 0.8 ? -0.12 : 1 - 0.75 * into * into;
  if (into > 0.8) return hit;
  // нос разворачивает вдоль стены
  const wall = Math.atan2(z, -x), course = Math.cos(car.heading - wall) >= 0 ? wall : wall + Math.PI;
  const turn = Math.atan2(Math.sin(course - car.heading), Math.cos(course - car.heading));
  car.heading += Math.max(-0.06, Math.min(0.06, turn));
  car.course = car.heading;
  car.slip = 0;
  return hit;
}

// Дерево, столб, стоящая машина: круг против прямоугольника кузова.
// hold — какой удар (м/с) вещь выдержит: сильнее — ломается, машина проходит дальше и теряет столько, сколько ушло на слом.
// heavy — не ломается, а отъезжает (стоящая машина, бак). В обоих случаях p.broke — сила удара.
export function post(car, { x: half, nose, tail }, p) {
  const { x, z, r, hold = Infinity, heavy = false } = p;
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading), dx = x - car.x, dz = z - car.z;
  const along = dx * sin + dz * cos, side = dx * cos - dz * sin;
  const a = Math.max(tail, Math.min(nose, along)), b = Math.max(-half, Math.min(half, side));
  let ga = a - along, gb = b - side, d = Math.hypot(ga, gb);
  if (d >= r) return 0;
  if (d < 1e-4) { // центр столба уже внутри кузова: выходим через ближайший край
    const out = [[along - nose, 1, 0], [tail - along, -1, 0], [side - half, 0, 1], [-half - side, 0, -1]].sort((p, q) => q[0] - p[0])[0];
    [d, ga, gb] = [out[0], -out[1], -out[2]];
  } else {
    ga /= d;
    gb /= d;
  }
  const way = { x: sin * ga + cos * gb, z: cos * ga - sin * gb, depth: r - d, along: a, side: b, thin: !heavy };
  const hit = Math.max(0, inward(car, way.x, way.z)) * Math.abs(car.speed);
  if (hit > hold) {
    p.broke = hit;
    if (!heavy) {
      const felt = Math.min(hit, hold + (hit - hold) * 0.3);
      strike(car, felt, way.x, way.z, a, b, true);
      car.speed *= Math.sqrt(1 - (hold / hit) ** 2) * 0.94;
      return felt;
    }
  }
  return shove(car, way);
}

// Отбойник: линия из секций по 4 м. from — где машина была кадр назад: по этому решаем, с какой она стороны.
// sections: { x, z, ux, uz, give(вдоль, сторона) } — give: насколько балку уже отогнуло в этом месте
export const RAIL = 2;
export function rails(car, { x: half, nose, tail }, from, sections) {
  if (!sections.length) return null;
  let touched = null;
  const hit = slide(car, [[half, nose], [0, nose], [-half, nose], [half, nose / 2], [-half, nose / 2], [half, 0], [-half, 0], [half, tail / 2], [-half, tail / 2], [half, tail], [0, tail], [-half, tail]], (x, z) => {
    let out = null;
    for (const s of sections) {
      const on = (x - s.x) * s.ux + (z - s.z) * s.uz;
      if (Math.abs(on) > RAIL + 0.05) continue;
      const home = (from.x - s.x) * -s.uz + (from.z - s.z) * s.ux >= 0 ? 1 : -1; // с этой стороны машина и должна остаться
      const off = ((x - s.x) * -s.uz + (z - s.z) * s.ux) * home + s.give(on, home), depth = 0.1 - off;
      if (depth <= 0 || depth > 4 || (out && depth <= out.depth)) continue;
      out = { x: -s.uz * home, z: s.ux * home, depth };
      touched = { x: s.x + s.ux * on, z: s.z + s.uz * on, nx: -out.x, nz: -out.z };
    }
    return out;
  });
  return touched && { ...touched, hit };
}
