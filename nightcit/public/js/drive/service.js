// Заправка, мойка и СТО: состояние своей машины, значок на экране и лист с услугами
import { tg } from '../money.js';
import { CAN, GIFT, KIT, KINDS, cleanCare, cleanGarage, hurt, knock, need, price, pull, tankOf, wear } from './care.js';
import { STATIONS, venueNear } from './venues.js';
import { addDent, dentOf } from './dents.js';

const $ = (id) => document.getElementById(id), KEY = 'nightcit-care', SHOW = 3.6; // секунд идёт работа, если показывать нечего
const TEXT = {
  fuel: { title: 'Бак', act: 'Заправить', done: 'Заправлено' },
  wash: { title: 'Чистота', act: 'Помыть', busy: 'Щётки крутятся…', done: 'Машина блестит' },
  fix: { title: 'Состояние', act: 'Починить', busy: 'Чиним…', done: 'Как новая' },
};
const LIVE = { fuel: 'Заправляем', wash: 'Моем', fix: 'Чиним' };
const some = (v) => (Math.round(v * 10) / 10).toLocaleString('ru-RU');
const bumps = (n) => `${n} ${n === 1 ? 'вмятина' : n < 5 ? 'вмятины' : 'вмятин'}`;

export function createService({ rinse = () => {}, me, here, coins, send, note, sound, fx, route, racing, crew = null, aid = () => null, afoot = () => false, bent = () => {} }) {
  let care, garage, of = '', saved = 0, job = null, warned = 1, smoked = 0, seen = '', shown = '', litres = 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cars: garage ?? {} })); } catch { /* закрытый режим */ } };
  // пересели в другую машину — у неё свой бак и свои вмятины
  function mine() {
    const kind = me()?.kind; // машину ещё не выбрали — показываем свежую
    if (!kind) return (care ??= cleanCare(null));
    if (!garage) try { garage = cleanGarage(JSON.parse(localStorage.getItem(KEY)), kind); } catch { garage = {}; }
    if (of !== kind) {
      if (of) job = null;
      [of, warned] = [kind, 1];
      care = garage[kind] ??= cleanCare(null);
    }
    return care;
  }
  // на смену дают заправленную и целую машину
  const loan = (kind) => { if (kind && mine()) garage[kind] = cleanCare({ fuel: 1, dirt: 0.05, harm: 0 }); };
  const station = () => venueNear(STATIONS, here().x, here().z);
  const nearest = () => STATIONS.map((v) => [Math.hypot(v.x - here().x, v.z - here().z), v]).sort((a, b) => a[0] - b[0])[0];

  const tank = () => tankOf(me().kind), left = (kind) => need(care, kind), room = () => (1 - care.fuel) * tank().litres;
  // сколько литров льём по каждой кнопке: на станции на выбор, на дороге — канистра
  const pours = (at) => (at ? [5, 10, 20].filter((l) => l < room() - 1).concat(room()) : [Math.min(CAN, room())]);
  function chip(text, act, off = false) {
    const b = document.createElement('button');
    Object.assign(b, { type: 'button', textContent: text, onclick: act, disabled: off });
    return b;
  }
  const row = (kind, now, share, ...buttons) => {
    const el = $(`service-${kind}`);
    el.querySelector('b').textContent = TEXT[kind].title;
    el.querySelector('output').textContent = now;
    el.querySelector('i').style.scale = `${share} 1`;
    el.dataset.low = share < 0.2;
    el.querySelector('.acts').replaceChildren(...buttons);
  };
  function sheet() {
    mine();
    const at = station(), [far, best] = nearest(), t = tank(), busy = !!job, k = care.dents.length, sorry = document.createElement('small');
    $('service-where').textContent = at ? at.title : `Ближайшая: ${best.title}, ${far < 1000 ? `${Math.round(far / 10) * 10}\u00a0м` : `${(far / 1000).toFixed(1).replace('.', ',')}\u00a0км`}`;
    $('service-go').hidden = !!at;
    $('service-money').textContent = `${tg(coins())}`;
    const cost = (kind, n, more) => price(kind, n, me().kind, more);
    if (job?.kind === 'fuel' && !job.wait) sorry.textContent = `Льётся: ${some(job.n * t.litres * job.k)} л · ${tg(job.price * job.k)}`;
    else sorry.textContent = `${t.title}, ${t.price}\u00a0₸ за литр. Хватит примерно на ${Math.round(care.fuel * t.range / 1000)}\u00a0км`;
    row('fuel', `${some(care.fuel * t.litres)} из ${t.litres} л`, care.fuel, sorry, ...(room() < 0.5 ? [chip('Полный бак', null, true)] : pours(at).map((l) => chip(`${at ? (l === room() && l > 5 ? 'Полный' : `${some(l)} л`) : `Канистра сюда, ${some(l)} л`} · ${tg(cost('fuel', l / t.litres, { out: !at }))}`, () => order('fuel', l / t.litres), busy))));
    row('wash', `${Math.round((1 - care.dirt) * 100)} %`, 1 - care.dirt, chip(job?.kind === 'wash' ? TEXT.wash.busy : care.dirt < 0.02 ? 'Чистая' : at ? `Помыть · ${tg(cost('wash', care.dirt))}` : 'Мойка на заправке', () => order('wash', care.dirt), !at || busy || care.dirt < 0.02));
    const help = aid()?.offers(at);
    if (help) {
      const say = document.createElement('small');
      say.textContent = help.text;
      $('service-aid').querySelector('output').textContent = help.state;
      $('service-aid').querySelector('.acts').replaceChildren(say, ...help.list.map(([title, act, no]) => chip(title, act, busy || no)));
    }
    const text = `${Math.round((1 - care.harm) * 100)} %${k ? `, ${bumps(k)}` : ''}`;
    if (!hurt(care)) return row('fix', text, 1 - care.harm, chip('Целая', null, true));
    if (job?.kind === 'fix') return row('fix', text, 1 - care.harm, chip(TEXT.fix.busy, null, true));
    const here_ = chip(`${at ? 'Починить' : 'Мастер сюда'} · ${tg(cost('fix', care.harm, { dents: k, out: !at }))}`, () => order('fix', care.harm, k), busy);
    row('fix', text, 1 - care.harm, here_, ...(at ? [] : [chip(`На СТО · ${tg(cost('fix', care.harm, { dents: k }))}`, () => route(nearest()[1]), busy)]));
  }
  function order(kind, n, dents = 0) {
    const cost = price(kind, n, me().kind, { dents, out: !station() });
    if (job || racing()) return;
    if (afoot()) return note('Сначала сядьте в машину', 3000);
    if (Math.abs(me().speed) > 1.5) return note('Сначала остановитесь', 3000);
    if (coins() < cost) return note(`Не хватает ${tg(cost - coins())}. Заработайте в такси, доставке или на дрифте`, 4500);
    job = { kind, n, dents, wait: true, k: 0 };
    send({ t: 'service', do: kind, n, dents });
    sheet();
    setTimeout(() => {
      if (job?.wait) job = null;
    }, 5000);
  }
  $('d-mend').onclick = () => {
    $('service').hidden = false;
    sheet();
  };
  // строка внизу, пока мастера работают: сколько налили и на сколько тенге
  function told(kind, k) {
    const { n, price: sum } = job, text = kind === 'fuel' ? `${(n * tank().litres * k).toFixed(1).replace('.', ',')}\u00a0л · ${tg(sum * k)}` : `${Math.round(k * 100)}\u00a0%`;
    if ($('serve-info').textContent !== text) $('serve-info').textContent = text;
    $('serve-bar').style.scale = `${k} 1`;
  }
  $('serve-skip').onclick = () => crew?.skip();
  $('service-go').onclick = () => {
    const [, v] = nearest();
    route(v);
  };

  return {
    sheet, station, price, loan,
    get care() { return mine(); },
    get pull() { return racing() ? {} : pull(mine()); }, // в гонке все машины равны
    get busy() { return !!job && !job.wait; },
    answer(m) {
      if (aid()?.answer(m)) return;
      if (m.error) {
        job = null;
        note(m.error, 4500);
      } else if (job) {
        Object.assign(job, { wait: false, at: performance.now(), price: m.price, had: { ...care } });
        if (crew) {
          crew.start(job.kind, station());
          $('service').hidden = true;
          $('serve-name').textContent = LIVE[job.kind];
        }
      }
      sheet();
    },
    // завели: ремкомплект чинит мотор, а бесплатная помощь ещё и плеснёт бензина
    revive({ gift = false }) {
      mine();
      care.harm = Math.min(care.harm, gift ? 0.6 : KIT.leaves);
      if (gift) care.fuel = Math.max(care.fuel, GIFT / tank().litres);
      save();
    },
    // at — куда пришлось (car.struck или то же самое), fit — размеры кузова, thin — столб или дерево
    hit(speed, at = null, fit = null) {
      if (racing()) return;
      mine();
      if (at) {
        const dents = addDent(care.dents, dentOf(speed, at, fit, at.thin));
        if (dents !== care.dents) {
          care.dents = dents;
          bent(dents);
        }
      }
      const before = care.harm;
      knock(care, speed);
      if (before < 0.5 && care.harm >= 0.5) note('Машина побита и тянет хуже. Почините: на СТО дешевле, мастер на дорогу — дороже', 5000);
    },
    // metres — сколько проехали за кадр
    frame(dt, t, metres, road) {
      mine();
      if (!racing()) wear(care, metres, { ...road, car: me().kind });
      if (job && !job.wait) {
        const k = (job.k = crew ? crew.frame(dt, t) : Math.min(1, (performance.now() - job.at) / 1000 / SHOW)), { had, kind } = job, over = crew ? !crew.on : k === 1;
        if (crew) told(kind, k);
        if (kind === 'fuel') care.fuel = Math.min(1, had.fuel + job.n * k);
        if (kind === 'fix') care.harm = had.harm * (1 - k);
        if (kind === 'wash') care.dirt = had.dirt * (1 - k), rinse(k);
        if (over) {
          if (kind === 'fix') bent((care.dents = []));
          note(kind === 'fuel' ? `${TEXT.fuel.done}: ${some(job.n * tank().litres)} л за ${tg(job.price)}` : TEXT[kind].done, 3000);
          job = null;
          save();
        }
        if (!$('service').hidden && (t - litres > 0.1 || litres > t || !job)) litres = t, sheet();
      } else if (care.harm > 0.6 && t - smoked > 0.14 && Math.abs(me().speed) < 25) { // из-под капота парит
        smoked = t;
        const { x, z, y, heading: h } = me();
        fx.breath(x + Math.sin(h) * 1.7, y + 1.02, z + Math.cos(h) * 1.7, h, -0.4);
        if (care.harm > 0.85) fx.burn(x + Math.sin(h) * 1.6, y + 1.05, z + Math.cos(h) * 1.6);
      }
      const state = job?.kind === 'fix' ? 'busy' : hurt(care) ? 'on' : '';
      if (state !== shown) {
        shown = state;
        $('d-mend').hidden = !state;
        $('d-mend').disabled = state === 'busy';
        $('d-mend').querySelector('b').textContent = state === 'busy' ? TEXT.fix.busy : TEXT.fix.act;
      }
      for (const level of [0.15, 0.05, 0]) if (care.fuel <= level && warned > level) {
        warned = level;
        note(level ? `Бензина осталось ${some(care.fuel * tank().litres)} л. Заправки есть на карте` : 'Бензин кончился: нужна канистра или буксир', 5500);
      }
      if (care.fuel > 0.2) warned = 1;
      if (t - saved > 5) {
        saved = t;
        save();
      }
      const text = `${Math.round(care.fuel * tank().litres)}`;
      if (text !== seen) {
        seen = text;
        $('care-fuel').textContent = `${text}\u00a0л`;
        $('d-care').dataset.low = care.fuel < 0.15;
      }
    },
  };
}
