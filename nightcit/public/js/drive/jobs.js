// Работа в городе: такси и доставка. Выходим на линию → приходит заказ → едем за ним → везём → получаем тенге.
import { TOWN } from './towns.js';
import { CLASSES, FED, classOf, tg } from '../money.js';
import { offOf } from './physics.js';
import * as THREE from 'three';
import { BAG, PARCEL, act, makeAvatar, stride, wear } from '../avatar.js';
import { BOXES, KINDS, TOUGH, afoot, createComfort, fare, hot, rides } from './orders.js';
import { far as metres } from './friends.js';
import { hasLids } from './lids.js';
import { EXAM, TROUBLES, VAN, pulse, wards } from './medic.js';
import { shape, stockMaterial } from './stock.js';
import { beside, wayIn } from './walk.js';

const $ = (id) => document.getElementById(id);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const WOMEN = ['Айгерим', 'Дана', 'Мадина', 'Аружан', 'Сауле', 'Жанар', 'Камила', 'Әсел'], MEN = ['Ерлан', 'Нурлан', 'Тимур', 'Санжар', 'Арман', 'Данияр', 'Алихан', 'Руслан'];
const CAFES = ['Самсахана', 'Дөнер бұрышы', 'Апа асханасы', 'Лағман үйі', 'Кофе мен нан', 'Бәліш орны', 'Тәтті дүкен'];
const COATS = [0x8a2438, 0x2b4a7a, 0x3c3f48, 0x9a7b4f, 0x35564a, 0x6a48b8, 0xb9b4a8, 0x1f8a63];
const OFFER = 22; // секунд на ответ
const STORE = 'nightcit-work2';
const ABOUT = {
  taxi: (c) => `${c.title}: около ${tg(fare('taxi', 2500, c.pay))} за поездку, аккуратным чаевые до 40%`,
  food: () => `Около ${tg(fare('food', 1750))}, пока горячее — чаевые`,
  cargo: () => `Около ${tg(fare('cargo', 2000))}. Забираем ${BOXES} коробки, грузим в багажник и заносим`,
  vip: (c) => (c === CLASSES[2] ? `Около ${tg(fare('vip', 3000))}: гости гостиниц и деловых центров` : 'Нужна машина бизнес-класса: Ешка, Семёрка, Крузак, Гелик'),
  medic: () => `Около ${tg(fare('medic', 2500))} за вызов. Машину с сиреной дают на смену, успели — премия`,
  tour: () => `Около ${tg(fare('tour', 3000))}. Только внедорожник: везём прямо по склону`,
};

// случайный адрес у дороги: где встать, край тротуара и дверь дома напротив. shop — лучше дом с магазинами
export function doorstep(city, x, z, min, max, { shop = false, rnd = Math.random } = {}) {
  const near = city.segments.filter((s) => {
    if (s.level < 1 || s.level > 3 || s.len < 14 || s.road.link || s.h0 || s.h1 || !city.names[s.name]) return false;
    const away = Math.hypot(s.ax + (s.ux * s.len) / 2 - x, s.az + (s.uz * s.len) / 2 - z);
    return away > min - s.len / 2 && away < max + s.len / 2;
  });
  for (let i = 0; near.length && i < 400; i++) {
    const s = near[Math.floor(rnd() * near.length)];
    const d = s.len * (0.2 + rnd() * 0.6), side = s.road.one || rnd() < 0.5 ? 1 : -1, cx = s.ax + s.ux * d, cz = s.az + s.uz * d, away = Math.hypot(cx - x, cz - z);
    if (away < min || away > max) continue;
    const nx = -s.uz * side, nz = s.ux * side, edge = s.width / 2, at = (o) => ({ x: cx + nx * o, z: cz + nz * o });
    const curb = at(edge + 1.3), stop = at(edge - 1.4);
    if (city.roadAt(curb.x, curb.z).gap < 0.9 || city.blocked(curb.x, curb.z) || city.paved(curb.x, curb.z) || Math.abs(city.decks.at(curb.x, curb.z)) > 0.4) continue;
    let door = null;
    for (let o = edge + 3; o < edge + 34; o += 0.8) {
      const p = at(o);
      if (city.roadAt(p.x, p.z).gap < 0.6) break;
      const house = city.houseAt(p.x, p.z);
      if (!house) continue;
      if (!house.venue && !(shop && i < 250 && house.kind !== 3)) door = at(o - 1.9);
      break;
    }
    if (!door || city.blocked(door.x, door.z)) continue;
    return { x: stop.x, z: stop.z, curb, door, h: Math.atan2(-nx, -nz), street: city.names[s.name] };
  }
  return null;
}

// место на склоне, куда заедет внедорожник: светло, не круто и рядом нет деревьев
export function lookout(city, hill, rnd = Math.random) {
  const [hx, hz] = city.data.hill;
  for (let i = 0; i < 500; i++) {
    const a = rnd() * Math.PI * 2, r = 70 + rnd() * 330, x = hx + Math.sin(a) * r, z = hz + Math.cos(a) * r, h = hill.ground(x, z);
    if (h < 14 || Math.hypot(hill.ground(x + 6, z) - hill.ground(x - 6, z), hill.ground(x, z + 6) - hill.ground(x, z - 6)) > 5.4 || hill.posts(x, z).some((p) => Math.hypot(p.x - x, p.z - z) < 6) || city.roadAt(x, z).gap < 12) continue;
    return { x, z, h: a, curb: { x: x + 2.4, z }, door: { x: x + 9, z: z + 3 }, street: 'Көк-Төбе, смотровая на склоне' };
  }
  return null;
}

export function createJobs({ scene, city, hill, own, car, fit, here, walking, man, floor, guide, who, send, note, sound, voice, paid, limit, trunk = () => {}, warm = () => false, lend = async () => true }) {
  let quiet = false, lending = false, on = null, job = null, offer = null, seek = null, seekAt = 0, next = 0, clock = 0, comfort = null, spoken = -9, subtitle = 0, drawn = '';
  const leaving = []; // кто вышел и уходит домой
  const mark = new THREE.Mesh(shape('job_ring'), stockMaterial), pin = new THREE.Mesh(shape('job_arrow'), stockMaterial), board = new THREE.Mesh(shape('cafe_board'), stockMaterial);
  for (const o of [mark, pin, board]) {
    o.visible = false;
    scene.add(o);
  }
  board.castShadow = true;
  const stats = (() => {
    const empty = Object.fromEntries(Object.keys(KINDS).map((k) => [k, { n: 0, sum: 0, stars: 0 }]));
    try {
      const old = JSON.parse(localStorage.getItem(STORE));
      for (const k in empty) for (const f in empty[k]) if (Number.isFinite(old?.[k]?.[f])) empty[k][f] = old[k][f];
    } catch { /* закрытый режим */ }
    return empty;
  })();
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  // ---------- люди ----------
  function guest(at, h, color = pick(COATS)) {
    const g = Math.random() < 0.5 ? 1 : 0;
    const a = makeAvatar('', { g, outfit: 0, hair: Math.floor(Math.random() * 3), hairColor: Math.floor(Math.random() * 2), skin: Math.floor(Math.random() * 3), color, hat: false }, { street: true, warm: warm() });
    a.root.position.set(at.x, floor(at.x, at.z, 0), at.z);
    a.root.rotation.y = h;
    scene.add(a.root);
    return Object.assign(a, { g, x: at.x, z: at.z, h });
  }
  const place = (a) => {
    a.root.position.set(a.x, floor(a.x, a.z, car().y), a.z);
    a.root.rotation.y += wrap(a.h - a.root.rotation.y) * 0.2;
  };
  // идёт к точке; true — дошёл
  function step(a, to, dt, v = 2.3) {
    const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz), k = Math.min(1, (v * dt) / (d || 1));
    a.x += dx * k;
    a.z += dz * k;
    if (d > 0.05) a.h = Math.atan2(dx, dz);
    stride(a, d < 0.05 ? 0 : v, dt);
    place(a);
    return d < 0.25;
  }
  const gone = (a) => a && scene.remove(a.root);
  function say(key, who) {
    const text = voice.line(`pf-${key}`);
    voice.tell(`${who.g ? 'pf' : 'pm'}-${key}`);
    $('d-say').textContent = `${job?.name ?? ''}${job?.name ? ': ' : ''}«${text}»`;
    $('d-say').hidden = false;
    subtitle = clock + 4;
    spoken = clock;
  }

  // ---------- заказы ----------
  // из нескольких адресов берём тот, до которого не надо ехать в объезд через полгорода; по одному за раз, чтобы игра не замирала
  function* handy(start, find) {
    let best = null, least = Infinity;
    for (let i = 0; i < 5 && least > 1.7; i++) {
      const spot = find(), k = spot && guide.reach(start, spot) / Math.hypot(spot.x - start.x, spot.z - start.z);
      if (spot && k < least) [best, least] = [spot, k];
      yield;
    }
    return best;
  }
  function* invite() {
    const p = here(), me = car(), food = on === 'food', vip = on === 'vip';
    const [hx, hz] = city.data.hill ?? [0, 0], tour = on === 'tour', medic = on === 'medic', far = tour && Math.hypot(hx - p.x, hz - p.z) > 3800; // туристов ищем поближе к горе
    const from = yield* handy(me, () => (far ? doorstep(city, hx, hz, 700, 2600) : doorstep(city, p.x, p.z, 250, 1500, { shop: food }) ?? doorstep(city, p.x, p.z, 200, 3500, { shop: food })));
    const beds = medic && from ? wards(city, from) : []; // везём туда, куда прямее дорога
    const to = tour ? from && lookout(city, hill) : medic ? from && (yield* handy({ x: from.x, z: from.z }, () => beds.shift())) : from && (yield* handy({ x: from.x, z: from.z }, () => doorstep(city, from.x, from.z, food ? 700 : vip ? 1600 : 900, food ? 2800 : vip ? 5600 : 4200)));
    if (!to || !on) return void (next = clock + 6);
    const way = Math.hypot(to.x - from.x, to.z - from.z), trouble = medic && pick(TROUBLES), sum = fare(on, way, (on === 'taxi' ? CLASSES[classOf(me.kind)].pay : 1) * (well() ? FED : 1)), name = pick(Math.random() < 0.5 ? WOMEN : MEN), cafe = on === 'cargo' ? `Переезд: ${name}` : pick(CAFES);
    offer = { kind: on, from, to, way, sum, name, cafe, trouble, till: clock + OFFER };
    $('offer-title').textContent = `${tg(sum)} · ${rides(on) ? `${name}, ${(4.4 + Math.random() * 0.6).toFixed(1).replace('.', ',')} ★` : cafe}`;
    $('offer-text').textContent = `${metres(Math.hypot(from.x - p.x, from.z - p.z))} до ${on === 'food' ? 'кафе' : 'клиента'}, потом ${metres(way)}: ${to.street}`;
    if (medic) {
      $('offer-title').textContent = `Вызов: ${trouble}`;
      $('offer-text').textContent = `${metres(Math.hypot(from.x - p.x, from.z - p.z))} до больного, потом ${metres(way)} до больницы · ${tg(sum)}`;
    }
    $('offer-bar').getAnimations().forEach((a) => a.cancel());
    $('offer-bar').animate([{ scale: '1 1' }, { scale: '0 1' }], { duration: OFFER * 1000, fill: 'forwards' });
    $('d-offer').hidden = false;
    sound.order();
  }
  function decline(wait = 3) {
    seek = null;
    offer = null;
    $('d-offer').hidden = true;
    next = clock + wait;
  }
  function accept() {
    if (!offer) return;
    const o = offer;
    decline();
    send({ t: 'job', cmd: 'take', kind: o.kind, from: [o.from.x, o.from.z], to: [o.to.x, o.to.z] });
    job = { ...o, phase: 'go', who: null, held: false, done: 0 };
    const who = rides(o.kind) ? guest(o.from.curb, o.from.h) : o.kind === 'food' ? guest(o.from.door, o.from.h, 0x127a68) : guest(o.from.door, o.from.h);
    job.who = who;
    if (rides(o.kind)) job.name = pick(who.g ? WOMEN : MEN);
    else {
      job.client = job.name;
      job.name = o.cafe;
      if (o.kind === 'cargo') job.name = job.client;
      board.position.set(o.from.door.x + Math.cos(o.from.h) * 1.5, floor(o.from.door.x, o.from.door.z, 0), o.from.door.z - Math.sin(o.from.h) * 1.5);
      board.rotation.y = o.from.h + 0.25;
      board.visible = o.kind === 'food';
    }
    route(o.from, rides(o.kind) ? `Забрать: ${job.name}` : o.cafe);
    show();
  }
  const route = (at, title) => guide.go({ x: at.x, z: at.z, title, about: at.street, job: true });
  function drop(text) {
    if (job) {
      gone(job.mate);
      send({ t: 'job', cmd: 'drop' });
      gone(job.who);
      if (guide.target?.job) guide.stop();
      carry(false);
    }
    job = null;
    mark.visible = pin.visible = board.visible = false;
    $('d-act').hidden = true;
    next = clock + 6;
    if (text) note(text, 4500);
    show();
  }
  // рукам курьера: коробка видна, пока несём пешком
  function carry(yes) {
    if (man()) wear(man(), PARCEL, yes);
  }
  function dress() {
    if (man()) wear(man(), BAG, on === 'food');
  }

  const well = () => (who()?.fed ?? 0) > Date.now(); // сыт
  function shift(kind) { // выйти на линию или закончить
    if (!on && !own()) return note('На тест-драйве не работают. Возьмите в гараже свою машину', 4500);
    if (!on && kind === 'tour' && offOf(car().kind) < TOUGH) return note('В горы туристов возят на внедорожнике: Рафик, Икс-пятый, Крузак, Крузак 300, Гелик или Эскала', 5500);
    if (!on && kind === 'vip' && classOf(car().kind) !== 2) return note('На трансфер берут машину бизнес-класса: Ешка, Семёрка, Крузак, Крузак 300 или Гелик', 5000);
    if (!on && kind === 'medic') return void duty();
    if (!on && kind === 'cargo' && !walking() && !hasLids(car().kind)) return note('Для переезда нужен багажник: возьмите другую машину', 4500);
    if (on) {
      drop(job ? 'Смена закончена, заказ отменён' : 'Смена закончена');
      decline();
      if (on === 'medic') lend(null);
      on = null;
    } else {
      on = kind;
      next = clock + 2.5;
      note(kind === 'cargo' ? 'Ищем, кому помочь с переездом' : kind === 'vip' ? 'Ждём гостя: ездите плавно, чаевые хорошие' : kind === 'tour' ? 'Ищем туристов: их везут по склону на Көк-Төбе' : kind === 'taxi' ? 'Вы на линии: ищем пассажира рядом' : 'Вы на линии: ищем заказ в кафе рядом', 4000);
    }
    dress();
    sheet();
    show();
  }

  // смена в скорой: своя машина ждёт, пока ездим на служебной
  async function duty() {
    if (lending) return;
    if (walking()) return note('Сначала сядьте в машину: на станции её обменяют на скорую', 4500);
    if (Math.abs(car().speed) > 1.5) return note('Остановитесь, чтобы пересесть в скорую', 4000);
    lending = true;
    note('Пересаживаемся в скорую…', 2500);
    const ok = await lend(VAN);
    lending = false;
    if (!ok) return note('Машина не загрузилась, проверьте интернет', 4500);
    on = 'medic';
    quiet = false;
    next = clock + 2.5;
    note('Смена в скорой началась. Ждите вызова: с сиреной вас пропускают, а камеры не штрафуют', 6000);
    dress();
    sheet();
    show();
  }

  // ---------- что на экране ----------
  function sheet() {
    const level = classOf(car()?.kind);
    $('work-fed').textContent = well() ? 'Вы сыты: заказы на 10% дороже' : `Поешьте ${TOWN === 'almaty' ? 'в БХБ или Event Bar' : 'в клубе'}: сытому платят на 10% больше`;
    for (const kind of Object.keys(KINDS)) {
      const { n, sum, stars } = stats[kind], b = $(`work-${kind}`);
      b.ariaPressed = String(on === kind);
      b.disabled = !!on && on !== kind;
      b.lastElementChild.textContent = on === kind ? 'Закончить смену' : 'Выйти на линию';
      b.querySelector('small').textContent = `${ABOUT[kind](CLASSES[level])}${n ? `. Уже ${n}: ${tg(sum)}${rides(kind) ? `, ${(stars / n).toFixed(1).replace('.', ',')} ★` : ''}` : ''}`;
    }
  }
  function show() {
    $('d-work').ariaPressed = String(!!on);
    $('d-work').hidden = !!job;
    $('d-work').lastElementChild.textContent = on ? 'Ждём заказ' : 'Дела';
    $('d-job').hidden = !job;
    $('d-job').dataset.kind = on ?? '';
    $('job-wail').hidden = job?.kind !== 'medic';
    $('job-wail').ariaPressed = String(!quiet);
  }
  function strip() {
    if (!job) return;
    const p = here(), at = job.phase === 'go' || job.phase === 'board' ? job.from : job.to, away = metres(Math.hypot(at.x - p.x, at.z - p.z));
    let title, info;
    if (job.kind === 'medic') {
      const left = Math.round((job.hot ?? 0) - clock);
      title = job.phase === 'ride' ? `Больница · ${away}` : job.phase === 'go' ? `Больной · ${away}` : job.phase === 'care' ? 'Фельдшер осматривает' : 'Ведут к машине';
      info = job.phase === 'ride' ? `${pulse(left, hot(job.way, 'medic'), comfort.stars)}${left > 0 ? ` · ${left} с` : ''}` : `${job.trouble[0].toUpperCase()}${job.trouble.slice(1)} · ${tg(job.sum)}`;
    } else if (rides(job.kind)) {
      title = job.phase === 'go' ? `${job.name} · ${away}` : job.phase === 'board' ? `${job.name} садится` : `${job.name} · ${away}`;
      info = job.phase === 'ride' ? '★'.repeat(comfort.stars) + '☆'.repeat(5 - comfort.stars) : job.phase === 'go' ? `Ждёт вас · ${tg(job.sum)}` : `${tg(job.sum)}`;
    } else {
      const left = job.phase === 'ride' && job.hot ? Math.round(job.hot - clock) : 0;
      title = job.phase === 'go' ? `${job.cafe} · ${away}` : `${job.client} · ${away}`;
      info = job.kind === 'cargo' ? `${job.phase === 'go' ? 'Погрузка' : 'Разгрузка'}: ${job.done} из ${BOXES} · ${tg(job.sum)}` : job.phase === 'go' ? `Заберите заказ · ${tg(job.sum)}` : left > 0 ? `Горячее ещё ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Остывает!';
    }
    const now = title + info;
    if (now === drawn) return;
    drawn = now;
    $('job-title').textContent = title;
    $('job-info').textContent = info;
  }
  const button = (text) => {
    if ($('d-act').hidden === !!text) $('d-act').hidden = !text;
    if (text && $('d-act').textContent !== text) $('d-act').textContent = text;
  };

  // ---------- каждый кадр ----------
  function target(at, t, dt) { // светящееся кольцо и стрелка
    mark.visible = pin.visible = !!at;
    if (!at) return;
    const y = floor(at.x, at.z, 0);
    mark.position.set(at.x, y + 0.05, at.z);
    mark.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
    pin.position.set(at.x, y + 2.5 + Math.sin(t * 2.4) * 0.15, at.z);
    pin.rotation.y = t * 1.6;
  }
  function update(dt, t, feel) {
    clock = t;
    if (!$('d-say').hidden && t > subtitle) $('d-say').hidden = true;
    for (let i = leaving.length - 1; i >= 0; i--) {
      const a = leaving[i], to = a.path[0];
      if (to && step(a, to, dt, 1.7)) a.path.shift();
      if (!to || t > a.till) {
        gone(a);
        leaving.splice(i, 1);
      }
    }
    if (on && !job) {
      if (offer && t > offer.till) decline(5);
      else if (!offer && t > next && t > seekAt) {
        seekAt = t + 0.12;
        seek ??= invite();
        if (seek.next().done) seek = null;
      }
    }
    if (!job) return;
    const me = car(), foot = walking(), still = Math.abs(me.speed) < 0.6 && !foot, { who } = job;
    if (rides(job.kind)) {
      if (job.phase === 'go') {
        const away = Math.hypot(me.x - who.x, me.z - who.z);
        act(who, away < 90 ? 'wave' : 'idle', dt);
        who.h = away < 90 ? Math.atan2(me.x - who.x, me.z - who.z) : job.from.h;
        place(who);
        target(job.from, t, dt);
        if (still && away < 17) {
          job.phase = job.kind === 'medic' ? 'care' : 'board';
          job.path = wayIn(me, fit(), who.x, who.z, -1, -0.6);
          if (job.kind === 'medic') {
            job.mate = guest(beside(me, -(fit().x + 0.85), 0.9), me.heading - Math.PI / 2, 0xc41a22);
            sound.door();
          }
          if (guide.target?.job) guide.stop();
        }
      } else if (job.phase === 'care') { // фельдшер подходит и осматривает, потом оба идут к боковой двери
        target(null);
        const { mate } = job, side = { x: who.x + Math.sin(who.h) * 0.9, z: who.z + Math.cos(who.h) * 0.9 };
        act(who, 'idle', dt);
        place(who);
        if (job.exam) {
          mate.h = Math.atan2(who.x - mate.x, who.z - mate.z);
          act(mate, 'idle', dt);
          place(mate);
          if (t > job.exam) job.phase = 'board';
        } else {
          who.h = Math.atan2(mate.x - who.x, mate.z - who.z);
          if (step(mate, side, dt, 3)) job.exam = t + EXAM;
        }
      } else if (job.phase === 'board') {
        target(null);
        if (Math.hypot(me.x - who.x, me.z - who.z) > 22) return void (job.phase = 'go');
        if (job.mate) step(job.mate, { x: who.x - Math.sin(who.h) * 0.9 + Math.cos(who.h) * 0.4, z: who.z - Math.cos(who.h) * 0.9 - Math.sin(who.h) * 0.4 }, dt, 2.1);
        const [a, b] = job.path[0];
        if (step(who, beside(me, a, b), dt, job.mate ? 1.7 : 2.6)) job.path.shift();
        if (job.path.length) return;
        if (!still) return void (job.path = [[a, b]]);
        gone(who);
        gone(job.mate);
        sound.door();
        send({ t: 'job', cmd: 'pick' });
        comfort = createComfort();
        job.phase = 'ride';
        job.hot = clock + hot(job.way, job.kind);
        route(job.to, job.mate ? 'Больница' : `Везём: ${job.name}`);
        setTimeout(() => job?.phase === 'ride' && say(job.mate ? 'medic-go' : `hello-${1 + Math.floor(Math.random() * 3)}`, who), 900);
      } else {
        target(job.to, t, dt);
        const word = foot ? null : comfort.feel(dt, { ...feel, over: job.mate ? 0 : Math.max(0, Math.abs(me.speed) * 3.6 - (limit() || 60)), speed: Math.abs(me.speed), slip: me.slip });
        if (word && t - spoken > (word === 'crash' ? 3 : 9)) say(word, who);
        if (still && Math.hypot(me.x - job.to.x, me.z - job.to.z) < 24) {
          const { stars } = comfort, out = beside(me, -(fit().x + 0.75), -0.6);
          Object.assign(who, out, { h: me.heading - Math.PI / 2, till: t + 14, path: [job.to.curb, job.to.door] });
          place(who);
          scene.add(who.root);
          sound.door();
          leaving.push(who);
          if (job.mate) {
            Object.assign(job.mate, beside(me, -(fit().x + 0.9), -1.6), { h: who.h, till: t + 14, path: [job.to.curb, job.to.door] });
            place(job.mate);
            scene.add(job.mate.root);
            leaving.push(job.mate);
          }
          say(job.mate ? (job.hot > clock ? 'medic-thanks' : 'medic-late') : stars > 3 ? 'bye-5' : stars > 1 ? 'bye-3' : 'bye-1', who);
          finish({ stars });
        }
      }
    } else {
      const p = here(), goal = job.phase === 'go' ? job.from.door : job.to.door, away = Math.hypot(p.x - goal.x, p.z - goal.z);
      if (who) {
        who.h = away < 25 ? Math.atan2(p.x - who.x, p.z - who.z) : job.phase === 'go' ? job.from.h : job.to.h;
        act(who, job.phase === 'ride' && away < 60 && away > 6 ? 'wave' : 'idle', dt);
        place(who);
      }
      if (job.kind === 'cargo') {
        // к двери за коробкой, с коробкой к багажнику; на месте — наоборот
        const toCar = job.held === (job.phase === 'go'), tail = beside(me, 0, fit().tail - 0.9), at = toCar ? tail : goal, by = Math.hypot(p.x - at.x, p.z - at.z);
        target(foot ? at : goal, t, dt);
        const near = Math.hypot(me.x - goal.x, me.z - goal.z) < 60; // машина стоит у этого дома
        job.step = foot && near && by < (toCar ? 1.9 : 2.8) ? (job.phase === 'go' ? (toCar ? 'Положить в багажник' : 'Взять коробку') : toCar ? 'Достать коробку' : 'Отдать коробку') : '';
        if (toCar && foot && by < 6 && near && !job.open) trunk(job.open = true);
        button(job.step);
      } else {
        target(goal, t, dt);
        button(foot && away < 2.8 ? (job.phase === 'go' ? 'Взять заказ' : 'Отдать заказ') : '');
      }
    }
    strip();
  }
  function hand() { // кнопка у двери кафе или клиента
    if (!job || !afoot(job.kind) || $('d-act').hidden) return;
    $('d-act').hidden = true;
    if (job.kind === 'cargo') return haul();
    if (job.phase === 'go') {
      send({ t: 'job', cmd: 'pick' });
      say('take', job.who);
      sound.coins();
      const old = job.who;
      Object.assign(old, { till: clock + 9, path: [{ x: old.x, z: old.z }, { x: old.x - Math.sin(job.from.h) * 1.2, z: old.z - Math.cos(job.from.h) * 1.2 }] });
      leaving.push(old);
      job.who = guest(job.to.door, job.to.h);
      job.client = pick(job.who.g ? WOMEN : MEN);
      job.phase = 'ride';
      job.hot = clock + hot(job.way);
      job.name = '';
      board.visible = false;
      carry(true);
      route(job.to, `Клиент: ${job.client}`);
    } else {
      const left = job.hot - clock, { who } = job;
      job.name = job.client;
      say(left > 0 ? 'thanks' : 'late', who);
      Object.assign(who, { till: clock + 8, path: [{ x: who.x, z: who.z }, { x: who.x - Math.sin(job.to.h) * 1.2, z: who.z - Math.cos(job.to.h) * 1.2 }] });
      wear(who, PARCEL, true);
      leaving.push(who);
      carry(false);
      finish({});
    }
  }
  function haul() { // коробка: взять, положить, достать, отдать
    const { who } = job, load = job.phase === 'go';
    job.held = !job.held;
    carry(job.held);
    sound.door();
    if (job.held) return;
    job.done++;
    if (job.done < BOXES) return load && job.done === 1 ? say('box-take', who) : undefined;
    if (load) {
      send({ t: 'job', cmd: 'pick' });
      trunk(job.open = false);
      leaving.push(Object.assign(who, { till: clock + 9, path: [{ x: who.x - Math.sin(job.from.h) * 1.2, z: who.z - Math.cos(job.from.h) * 1.2 }] }));
      job.who = guest(job.to.door, job.to.h);
      Object.assign(job, { phase: 'ride', done: 0, client: pick(job.who.g ? WOMEN : MEN), hot: clock + hot(job.way, 'cargo') });
      job.name = job.client;
      route(job.to, `Везём вещи: ${job.client}`);
    } else {
      say(job.hot > clock ? 'box-thanks' : 'box-late', who);
      leaving.push(Object.assign(who, { till: clock + 8, path: [{ x: who.x - Math.sin(job.to.h) * 1.2, z: who.z - Math.cos(job.to.h) * 1.2 }] }));
      trunk(false);
      finish({});
    }
  }
  function finish(how) {
    send({ t: 'job', cmd: 'done', ...how });
    job.how = how;
    done = job;
    if (guide.target?.job) guide.stop();
    job = null;
    mark.visible = pin.visible = false;
    next = clock + 9;
    show();
  }
  let done = null;
  // ответ сервера
  function answer({ cmd, ok, sum, tips, bank }) {
    if (cmd === 'take' && !ok) return drop('Заказ уже отдали другому, ждём следующий');
    if (cmd === 'pick' && !ok) return drop('Заказ отменён: клиент не нашёл вашу машину');
    if (cmd !== 'done' || !done) return;
    if (!ok) note('Заказ не засчитан: доставлен слишком быстро или не туда', 5000);
    else {
      const s = stats[done.kind];
      s.n++;
      s.sum += sum + tips;
      s.stars += done.how.stars ?? 0;
      try { localStorage.setItem(STORE, JSON.stringify(stats)); } catch { /* закрытый режим */ }
      note(`${KINDS[done.kind].title}: ${tg(sum)}${tips ? ` и чаевые ${tg(tips)}` : ''}${done.how.stars ? ` · ${'★'.repeat(done.how.stars)}` : ''}${bank ? ` · в кредит ушло ${tg(bank)}` : ''}`, 5000);
      paid(sum + tips - (bank ?? 0));
      sheet();
    }
    done = null;
  }

  $('work-taxi').onclick = () => shift('taxi');
  $('work-food').onclick = () => shift('food');
  $('work-tour').onclick = () => shift('tour');
  $('work-cargo').onclick = () => shift('cargo');
  $('work-vip').onclick = () => shift('vip');
  $('work-medic').onclick = () => shift('medic');
  $('job-wail').onclick = () => {
    quiet = !quiet;
    show();
  };
  $('work-tour').hidden = !city.data.hill; // туры в горы есть там, где есть гора
  $('offer-yes').onclick = accept;
  $('offer-no').onclick = () => decline();
  $('job-drop').onclick = () => drop('Заказ отменён');
  $('d-act').onclick = hand;
  sheet();
  show();
  return {
    update, answer, sheet, drop, accept, dress,
    get on() { return on; },
    get busy() { return !!job; },
    get job() { return job; },
    get offer() { return offer; },
    get code() { return on === 'taxi' ? 1 : on === 'food' ? 2 : on === 'medic' && job && !quiet ? 3 : 0; },
    get wail() { return on === 'medic' && !!job && !quiet; }, // сирена включена
    get loaded() { return job?.kind === 'food' ? job.phase === 'ride' : !!job?.held; },
    stop() { // ушли в заведение
      decline();
      if (on) shift(on);
    },
  };
}
