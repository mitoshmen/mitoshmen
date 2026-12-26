// Ход машины: разгон, коробка-автомат, обороты, руль. Без графики, проверяется в Node.
// Машины придуманы для NightCit; ходовые качества — как у обычных машин своего класса.
// engine: цилиндры, турбина, насколько громкий выхлоп
export const CARS = {
  sultan: { title: 'Сұлтан', about: 'представительский седан', model: 'car_sultan', power: 8.8, top: 250, idle: 650, redline: 6600, ratios: [5.2, 3.2, 2.1, 1.7, 1.28, 1, 0.82], final: 3.3, wheelbase: 3.17, color: 0x0a0a0c, engine: { cyl: 8, turbo: 0.3, loud: 0.75 } },
  altai: { title: 'Алтай', about: 'большой внедорожник', model: 'car_altai', power: 7.4, top: 215, idle: 620, redline: 5900, ratios: [4.7, 3.0, 2.1, 1.6, 1.25, 1], final: 3.9, wheelbase: 3.07, color: 0x0a0a0c, snow: 2.1, engine: { cyl: 8, turbo: 0, loud: 0.95 } },
  dauyl: { title: 'Дауыл', about: 'купе с антикрылом', model: 'car_dauyl', power: 12.4, top: 300, idle: 950, redline: 7600, ratios: [4.1, 2.35, 1.65, 1.25, 1, 0.8], final: 3.75, wheelbase: 2.78, color: 0x9a9da3, engine: { cyl: 6, turbo: 1, loud: 1.15 } },
  barys: { title: 'Барыс', about: 'спортивный седан', model: 'car_barys', power: 9.5, top: 250, idle: 800, redline: 7200, ratios: [4.7, 3.1, 2.1, 1.67, 1.29, 1], final: 3.9, wheelbase: 2.95, color: 0x1d4fa8, engine: { cyl: 6, turbo: 0.7, loud: 0.95 } },
  tulpar: { title: 'Тұлпар', about: 'внедорожник', model: 'car_tulpar', power: 6.4, top: 195, idle: 700, redline: 6000, ratios: [4.8, 3.0, 2.0, 1.5, 1.2, 1], final: 4.3, wheelbase: 2.88, color: 0xe9ecf2, snow: 1.9, engine: { cyl: 6, turbo: 0, loud: 0.75 } },
  sunqar: { title: 'Сұңқар', about: 'седан девяностых', model: 'car_sunqar', power: 5.4, top: 185, idle: 750, redline: 6200, ratios: [4.0, 2.3, 1.5, 1.1, 0.88], final: 4.1, wheelbase: 2.7, color: 0xb3121f, engine: { cyl: 4, turbo: 0, loud: 0.8 } },
  samal: { title: 'Самал', about: 'городской хэтчбек', model: 'car_samal', power: 4.8, top: 170, idle: 780, redline: 6400, ratios: [3.8, 2.1, 1.4, 1.05, 0.85], final: 4.3, wheelbase: 2.47, color: 0x2a9d8f, engine: { cyl: 4, turbo: 0, loud: 0.65 } },
  qyran: { title: 'Қыран', about: 'спорткар', model: 'car_qyran', power: 13.5, top: 310, idle: 950, redline: 8400, ratios: [3.9, 2.6, 1.9, 1.45, 1.15, 0.92, 0.76], final: 4.0, wheelbase: 2.8, color: 0xb51018, snow: 0.8, engine: { cyl: 8, turbo: 0.5, loud: 1.25 } },
};
export const isCar = (kind) => Object.hasOwn(CARS, kind);
const WHEEL = 0.36;

export function createCar(kind, x = 0, z = 0, heading = 0) {
  return { kind, x, z, heading, speed: 0, gear: 1, rpm: CARS[kind].idle, steer: 0, stopped: 0, course: heading, slip: 0 };
}

export function step(car, { gas = 0, brake = 0, steer = 0, hand = 0, drift = false } = {}, dt, { offroad = false } = {}) {
  const spec = CARS[car.kind];
  const top = spec.top / 3.6;
  // руль поворачивается не мгновенно, на скорости — меньше
  car.steer += (steer - car.steer) * Math.min(1, dt * 7);

  const reversing = car.gear === -1;
  let accel = 0;
  if (reversing) {
    if (brake && car.speed > -9) accel -= 4 * brake; // назад — той же педалью
    if (gas) accel += 12 * gas;
  } else {
    accel += gas * spec.power * Math.max(0, 1 - (Math.max(0, car.speed) / top) ** 2);
    if (car.speed > 0) accel -= brake * 13;
  }
  if (hand && car.speed) accel -= Math.sign(car.speed) * (drift ? 4.5 : 8);
  const drag = (offroad ? (3.5 + Math.abs(car.speed) * 0.55) / (spec.snow ?? 1) : 0.35 + car.speed * car.speed * 0.00045);
  const before = car.speed;
  car.speed += accel * dt;
  if (car.speed) {
    const slowed = car.speed - Math.sign(car.speed) * drag * dt;
    car.speed = Math.sign(slowed) === Math.sign(car.speed) ? slowed : 0;
  }
  // тормоз останавливает, а не толкает в другую сторону
  if (!reversing && brake && before > 0 && car.speed < 0) car.speed = 0;
  if (reversing && gas && before < 0 && car.speed > 0) car.speed = 0;

  // задний ход включается, если постоять на тормозе
  car.stopped = Math.abs(car.speed) < 0.2 && brake && !gas ? car.stopped + dt : 0;
  if (!reversing && car.stopped > 0.4) car.gear = -1;
  if (reversing && gas && Math.abs(car.speed) < 0.2) car.gear = 1;

  const wheelRpm = (Math.abs(car.speed) / (2 * Math.PI * WHEEL)) * 60;
  const rpmIn = (gear) => wheelRpm * (gear < 0 ? 4.5 : spec.ratios[gear - 1]) * spec.final;
  if (car.gear > 0) {
    while (car.gear < spec.ratios.length && rpmIn(car.gear) > spec.redline * 0.86) car.gear++;
    while (car.gear > 1 && rpmIn(car.gear) < spec.redline * 0.36) car.gear--;
  }
  const target = Math.min(spec.redline, Math.max(spec.idle + gas * 1100 * (Math.abs(car.speed) < 3 ? 1 : 0), rpmIn(car.gear)));
  car.rpm += (target - car.rpm) * Math.min(1, dt * 12);

  // дрифт включён: под газом в повороте или с ручником задние колёса срываются и скользят
  const fast = Math.abs(car.speed) > 6, loose = drift && fast && !reversing && (hand || (gas > 0 && Math.abs(car.steer) > 0.35) || Math.abs(car.slip) > 0.2);
  const angle = car.steer * (0.6 / (1 + Math.abs(car.speed) * (hand ? 0.02 : loose ? 0.05 : 0.085)));
  car.heading -= (car.speed / spec.wheelbase) * Math.tan(angle) * dt;
  // машину чуть несёт: направление движения догоняет направление носа, на снегу и с ручником — медленнее
  car.course ??= car.heading;
  const gap = Math.atan2(Math.sin(car.heading - car.course), Math.cos(car.heading - car.course));
  const grip = loose ? (hand ? 1.2 : 1.9) : hand ? 2.6 : offroad ? 3.2 : drift ? 9 : 14, most = loose ? 0.95 : 0.7;
  car.slip = Math.max(-most, Math.min(most, gap * (1 - Math.min(1, dt * grip))));
  if (Math.abs(car.speed) < 2) car.slip = 0;
  if (loose) car.speed -= Math.sign(car.speed) * Math.abs(car.slip) * 5.5 * dt; // боком едут медленнее
  car.course = car.heading - car.slip;
  car.x += Math.sin(car.course) * car.speed * dt;
  car.z += Math.cos(car.course) * car.speed * dt;
  return car;
}
