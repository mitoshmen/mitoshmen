// Помощь на дороге: капот и багажник, ремкомплект, буксир до АЗС или СТО, трос между игроками.
// Всё показывает одна плашка внизу экрана (#d-help): слева — что случилось, справа — что можно сделать
import { tg } from '../money.js';
import { KIT, TOW, stalled, towPrice } from './care.js';
import { hasLids } from './lids.js';
import { STATIONS, spotOf, venueNear } from './venues.js';

const $ = (id) => document.getElementById(id), HOOD = 128, BOOT = 256, BOTH = 3;
const way = (m) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} м` : `${(m / 1000).toFixed(1).replace('.', ',')} км`);

export function createRescue({ me, rig, fit, walk, service, hauler, city, who, send, note, sound, mates, put, dark, stars, racing, bogged, hazards, sheet }) {
  let key = '', asked = null, wait = null, asker = null, pulling = 0, menu = 0, mending = null, said = '', job = null, off = {}, progress = 0, left = 0;
  const kits = () => who()?.kits ?? 0, coins = () => who()?.coins ?? 0;

  function show(text, buttons = []) {
    const now = text ? `${text}|${buttons.map((b) => b[0]).join('|')}` : '';
    if (now === key) return;
    key = now;
    $('d-help').hidden = !text;
    if (!text) return;
    $('d-help').firstElementChild.textContent = text;
    $('d-help').lastElementChild.replaceChildren(...buttons.map(([title, act, quiet]) => {
      const b = document.createElement('button');
      Object.assign(b, { type: 'button', textContent: title, className: quiet ? 'quiet' : '', onclick: () => { b.blur(); act(); } });
      return b;
    }));
  }

  // ---------- капот и багажник ----------
  const isOpen = (which) => !!rig().lidOpen(which);
  async function lid(which, open = !isOpen(which)) {
    if (!open && !isOpen(which)) return;
    if (!hasLids(me().kind)) return note('У этой машины не открывается', 2500);
    if (open && Math.abs(me().speed) > 0.6) return note('Сначала остановитесь', 2500);
    const car = rig();
    await car.lid(which, open).catch(() => note('Не загрузилось: проверьте интернет', 3000));
    if (which === 'boot') car.boot({ boot_kit: +(kits() > 0), boot_can: 0 });
    sound.door();
  }
  // человек у бампера: 'hood' — у носа, 'boot' — у кормы
  function side() {
    const m = me(), p = walk.body, f = fit(), dx = p.x - m.x, dz = p.z - m.z, sin = Math.sin(m.heading), cos = Math.cos(m.heading), along = dx * sin + dz * cos, out = Math.abs(dx * cos - dz * sin);
    if (out > f.x + 0.7 || Math.abs((p.y ?? 0) - (m.y ?? 0)) > 1.2) return '';
    return along > f.nose - 0.5 && along < f.nose + 1.7 ? 'hood' : along < f.tail + 0.5 && along > f.tail - 1.7 ? 'boot' : '';
  }

  // ---------- заказы ----------
  function order(kind, more = {}) {
    if (wait || hauler.on) return;
    if (racing()) return note('Сначала закончите гонку', 3000);
    if (kind !== 'patch' && walk.on) return note('Сначала сядьте в машину', 3000);
    if (stars() && kind !== 'kit') return note('Сначала разберитесь с патрулём', 3000);
    if (Math.abs(me().speed) > 1.5) return note('Сначала остановитесь', 3000);
    wait = kind;
    send({ t: 'service', do: kind, ...more });
    setTimeout(() => { if (wait === kind) wait = null; }, 5000);
  }
  const nearest = () => STATIONS.map((v, i) => [Math.hypot(v.x - me().x, v.z - me().z), v, i]).sort((a, b) => a[0] - b[0])[0];
  function tow() {
    const [, v, i] = nearest();
    job = { v };
    order('tow', { to: i });
  }
  const winch = () => order('winch');
  const wild = () => city.roadAt(me().x, me().z, null, me().y ?? 0).gap > 1.5 && !city.paved(me().x, me().z);
  const bay = (v) => ({ ...spotOf(v, 0, 20), heading: v.h });

  // ответ сервера; true — это было наше
  function answer(m) {
    if (!['kit', 'patch', 'tow', 'winch', 'help'].includes(m.do)) return false;
    wait = null;
    if (m.error) note(m.error, 4500);
    else if (m.do === 'kit') {
      note(`Ремкомплект в багажнике: ${kits()} из ${KIT.most}`, 3500);
      if (isOpen('boot')) rig().boot({ boot_kit: 1, boot_can: 0 });
    } else if (m.do === 'patch') mending = { till: 4.2, t: 0 };
    else if (m.do === 'help') {
      service.revive({ gift: true });
      note('Помогли бесплатно: плеснули бензина и завели мотор', 4500);
    } else if (m.do === 'tow') {
      const { v } = job;
      note(m.price ? `Буксир едет: ${tg(m.price)}` : 'Буксир едет. Денег на карте нет — довезут бесплатно', 4000);
      $('service').hidden = true;
      const fly = () => { dark(true); setTimeout(() => { put(bay(v)); dark(false); }, 400); };
      const over = () => { put(bay(v)); note(`Приехали: ${v.title}. Заправьтесь или почините машину`, 5000); $('service').hidden = false; service.sheet(); };
      hauler.call(bay(v), over).then((ok) => ok || fly());
    } else {
      note(`Машина помощи тянет вас на дорогу: ${tg(m.price)}`, 4000);
      $('service').hidden = true;
      const spot = city.place(null, me().x, me().z, 0.5);
      if (spot) hauler.winch(spot, () => put(spot));
    }
    service.sheet();
    return true;
  }

  // строка «Помощь» в листе «Машина»
  function offers(at) {
    const state = stalled(service.care), bad = state || service.care.harm > 0.5 || service.care.fuel < 0.06, list = [], [far] = nearest();
    if (at) list.push([kits() >= KIT.most ? `Ремкомплектов уже ${KIT.most}` : `Ремкомплект · ${tg(KIT.price)}`, () => order('kit'), kits() >= KIT.most]);
    else {
      if (wild()) list.push([`Вытащить на дорогу · ${tg(TOW.winch)}`, winch]);
      if (bad) list.push([`Буксир до станции · ${tg(towPrice(far * 1.3))}`, tow]);
    }
    if (at && state && coins() < KIT.price) list.push(['Помогите, денег нет', () => order('help')]);
    const text = state === 'broken' ? 'Мотор не заводится. Ремкомплект ставят у открытого капота' : state === 'empty' ? 'Бак пустой, машина не едет' : `Ремкомплект заводит сломанную машину. С собой не больше ${KIT.most}`;
    return { state: `Ремкомплект: ${kits()} из ${KIT.most}`, text, list };
  }

  // ---------- трос между игроками ----------
  const mateOf = (id) => mates().find((m) => m.id === id);
  function unhook(tell = true) {
    const id = pulling || hauler.mate;
    if (tell && id) send({ t: 'rope', do: 'off', id });
    if (hauler.mate) hauler.stop();
    pulling = 0;
    hauler.pulling(null);
    sound.door();
  }
  function rope(m) {
    if (m.do === 'ask') {
      if (hauler.on || pulling || walk.on) return void send({ t: 'rope', do: 'no', id: m.id });
      asker = { id: m.id, name: m.name, till: performance.now() + 20_000 };
      sound.notify?.();
    } else if (m.do === 'yes' && asked === m.id) {
      asked = null;
      pulling = m.id;
      note(`${m.name} на тросе. Трогайтесь плавно`, 4000);
    } else if (m.do === 'no') {
      asked = null;
      note(`${m.name} сейчас не может`, 3000);
    } else if (m.do === 'off' && (pulling === m.id || hauler.mate === m.id)) {
      unhook(false);
      note('Трос отцепили', 3000);
    }
  }
  function agree() {
    const { id } = asker, it = mateOf(id);
    asker = null;
    if (!it) return note('Машина уже далеко', 3000);
    send({ t: 'rope', do: 'yes', id });
    hauler.follow(id, () => mateOf(id));
  }
  // рядом стоит игрок с аварийкой: предложить трос
  function needy() {
    const m = me(), f = fit();
    if (Math.abs(m.speed) > 1 || asked || pulling) return null;
    const tail = { x: m.x + Math.sin(m.heading) * f.tail, z: m.z + Math.cos(m.heading) * f.tail };
    return mates().find((o) => !o.out && (o.mask & BOTH) === BOTH && Math.hypot(o.x - tail.x, o.z - tail.z) < 10 && Math.cos(o.h - m.heading) > 0.3) ?? null;
  }

  function lidButtons() {
    return [['hood', 'капот'], ['boot', 'багажник']].map(([k, title]) => [`${isOpen(k) ? 'Закрыть' : 'Открыть'} ${title}`, () => (lid(k), (menu = performance.now() + 9000)), true]);
  }
  function word(t) {
    const m = me(), dead = racing() ? '' : stalled(service.care), now = performance.now();
    if (service.busy) return show('');
    if (mending) return show('Ставим ремкомплект…');
    if (hauler.mate) return show(`Вас тянет ${mateOf(hauler.mate)?.name ?? 'друг'}`, [['Отцепить трос', () => unhook(), true]]);
    if (hauler.on) return show(hauler.kind === 'winch' ? 'Тянем на дорогу' : `Едем на тросе · ещё ${way(left)}`, [['Промотать', () => hauler.skip(), true]]);
    if (pulling) return show(`Тянете: ${mateOf(pulling)?.name ?? 'друг'}`, [['Отцепить трос', () => unhook(), true]]);
    if (asker && now > asker.till) asker = null;
    if (asker) return show(`${asker.name} предлагает трос`, [['Цепляй', agree], ['Не надо', () => { send({ t: 'rope', do: 'no', id: asker.id }); asker = null; }, true]]);
    if (walk.on) {
      const which = walk.mode === 'foot' ? side() : '';
      if (!which) return show('');
      const open = isOpen(which), act = [`${open ? 'Закрыть' : 'Открыть'} ${which === 'hood' ? 'капот' : 'багажник'}`, () => lid(which), open];
      if (which === 'boot' && !$('d-act').hidden) return show(''); // переезд сам открывает и закрывает багажник
      if (which === 'boot') return show(open ? `В багажнике: ${kits() ? `ремкомплект${kits() > 1 ? ` ×${kits()}` : ''}, ` : ''}трос, сумка` : 'Багажник', [act]);
      const hurt = service.care.harm > 0.3;
      return show(!hurt ? 'Капот' : dead ? 'Мотор сломан' : 'Мотор побит', open && hurt ? (kits() ? [['Поставить ремкомплект', () => order('patch')], act] : [['Ремкомплекта нет', () => note('Ремкомплекты продают на АЗС и СТО. Без него — буксир', 4000), true], act]) : [act]);
    }
    const still = Math.abs(m.speed) < 0.8;
    if (menu > now && still) return show('Стоим', lidButtons());
    if (dead && still) return show(dead === 'broken' ? 'Машина сломалась' : 'Бензин кончился', [['Буксир', tow], dead === 'broken' && kits() ? ['Есть ремкомплект', () => note('Выйдите к капоту, откройте его и поставьте ремкомплект', 5000), true] : ['Другая помощь', sheet, true]]);
    if (bogged() > 2.5 || (m.dug > 0.6 && still && wild())) return show('Машина застряла', [[`Вытащить · ${tg(TOW.winch)}`, winch]]);
    const it = needy();
    if (it) return show(`У ${it.name} аварийка`, [['Взять на трос', () => { asked = it.id; send({ t: 'rope', do: 'ask', id: it.id }); note('Предложили трос, ждём ответа', 3000); setTimeout(() => { if (asked === it.id) asked = null; }, 21_000); }]]);
    return show('');
  }

  return {
    answer, offers, rope, lid,
    get mask() { return (isOpen('hood') ? HOOD : 0) | (isOpen('boot') ? BOOT : 0); },
    get mending() { return !!mending; },
    get heavy() { return !!pulling; }, // тянем друга: разгон вялый
    get dead() { return !racing() && !hauler.on && !!stalled(service.care); },
    menu() { menu = performance.now() + 9000; },
    bar(k, rest) { [progress, left] = [k, rest]; },
    stop() { if (pulling || hauler.mate) unhook(); hauler.stop(); mending = null; menu = 0; show(''); },
    frame(dt, t) {
      rig().lidsMove(dt);
      const m = me();
      if (Math.abs(m.speed) > 1.4 && !walk.on) for (const k of ['hood', 'boot']) if (isOpen(k)) lid(k, false);
      if (mending) {
        mending.t += dt;
        if (mending.t > mending.till) {
          mending = null;
          service.revive({ kit: true });
          note('Мотор завёлся. Вмятины правят только на СТО', 4500);
          sound.ignite();
        }
      }
      if (pulling) {
        const it = mateOf(pulling);
        if (!it || Math.hypot(it.x - m.x, it.z - m.z) > 45) unhook(), note('Трос отцепился', 3500);
        else hauler.pulling(it);
      }
      // заглохли на дороге: сама включается аварийка
      const dead = this.dead ? stalled(service.care) : '';
      if (dead !== said && (!dead || Math.abs(m.speed) < 1)) {
        said = dead;
        if (dead) {
          hazards();
          note(dead === 'broken' ? 'Мотор заглох: слишком много ударов. Поможет ремкомплект или буксир' : 'Бензин кончился. Поможет канистра или буксир до заправки', 5500);
        }
      }
      if (t - (off.t ?? -1) > 0.15 || t < off.t) off.t = t, word(t);
    },
  };
}
