// Заправка, мойка и СТО: состояние своей машины, значок на экране и лист с услугами
import { tg } from '../money.js';
import { KINDS, cleanCare, hurt, knock, need, price, pull, wear } from './care.js';
import { STATIONS, venueNear } from './venues.js';
import { addDent, dentOf } from './dents.js';

const $ = (id) => document.getElementById(id), KEY = 'nightcit-care', SHOW = 3.2, MEND = 1.8; // секунд идёт работа и бесплатный ремонт на ходу
const TEXT = {
  fuel: { title: 'Бак', now: (c) => `${Math.round(c.fuel * 100)} %`, act: 'Заправить', busy: 'Льётся…', done: 'Полный бак' },
  wash: { title: 'Чистота', now: (c) => `${Math.round((1 - c.dirt) * 100)} %`, act: 'Помыть', busy: 'Щётки крутятся…', done: 'Машина блестит' },
  fix: { title: 'Состояние', now: (c) => `${Math.round((1 - c.harm) * 100)} %`, act: 'Починить', busy: 'Чиним…', done: 'Как новая' },
};

export function createService({ me, here, coins, electric, send, note, sound, fx, route, racing, bent = () => {} }) {
  let care, saved = 0, job = null, warned = 1, smoked = 0, seen = '', mending = null, clinked = 0, shown = '';
  try { care = cleanCare(JSON.parse(localStorage.getItem(KEY))); } catch { care = cleanCare(null); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(care)); } catch { /* закрытый режим */ } };
  const station = () => venueNear(STATIONS, here().x, here().z);
  const nearest = () => STATIONS.map((v) => [Math.hypot(v.x - here().x, v.z - here().z), v]).sort((a, b) => a[0] - b[0])[0];

  function sheet() {
    const at = station(), [far, best] = nearest();
    $('service-where').textContent = at ? at.title : `Ближайшая: ${best.title}, ${far < 1000 ? `${Math.round(far / 10) * 10}\u00a0м` : `${(far / 1000).toFixed(1).replace('.', ',')}\u00a0км`}`;
    $('service-go').hidden = !!at;
    $('service-money').textContent = `${tg(coins())}`;
    for (const kind of KINDS) {
      const row = $(`service-${kind}`), left = need(care, kind), cost = price(kind, left, electric()), button = row.querySelector('button'), busy = job?.kind === kind;
      const title = kind === 'fuel' && electric() ? 'Заряд' : TEXT[kind].title;
      row.querySelector('b').textContent = title;
      row.querySelector('output').textContent = TEXT[kind].now(care);
      row.querySelector('i').style.scale = `${1 - left} 1`;
      row.dataset.low = left > 0.8;
      if (kind === 'fix') {
        button.disabled = !!mending || !hurt(care);
        button.textContent = mending ? TEXT.fix.busy : hurt(care) ? 'Починить · 0\u00a0₸' : 'Порядок';
        continue;
      }
      button.disabled = !at || !!job || left < 0.02;
      button.textContent = busy ? (kind === 'fuel' && electric() ? 'Заряжаем…' : TEXT[kind].busy) : left < 0.02 ? 'Порядок' : `${kind === 'fuel' && electric() ? 'Зарядить' : TEXT[kind].act} · ${tg(cost)}`;
    }
  }
  // ремонт бесплатный, где угодно и на ходу: педали не отнимаем
  function mend() {
    if (mending || racing() || !hurt(care)) return;
    mending = { at: performance.now(), harm: care.harm };
    if (!$('service').hidden) sheet();
  }
  $('d-mend').onclick = $('service-fix').querySelector('button').onclick = mend;
  for (const kind of KINDS.filter((k) => k !== 'fix')) $(`service-${kind}`).querySelector('button').onclick = () => {
    const left = need(care, kind), cost = price(kind, left, electric());
    if (job) return;
    if (coins() < cost) return note(`Не хватает ${tg(cost - coins())}. Заработайте в такси, доставке или на дрифте`, 4500);
    job = { kind, wait: true, from: 0 };
    send({ t: 'service', do: kind, n: left, electric: electric() });
    sheet();
    setTimeout(() => {
      if (job?.wait) job = null;
    }, 5000);
  };
  $('service-go').onclick = () => {
    const [, v] = nearest();
    route(v);
  };

  return {
    sheet, station, price,
    get care() { return care; },
    get pull() { return racing() ? {} : pull(care); }, // в гонке все машины равны
    get busy() { return !!job && !job.wait; },
    answer(m) {
      if (m.error) {
        job = null;
        note(m.error, 4500);
      } else job = { kind: m.do, at: performance.now(), had: { ...care } };
      sheet();
    },
    // at — куда пришлось (car.struck или то же самое), fit — размеры кузова, thin — столб или дерево
    hit(speed, at = null, fit = null) {
      if (racing()) return;
      if (at) {
        const dents = addDent(care.dents, dentOf(speed, at, fit, at.thin));
        if (dents !== care.dents) {
          care.dents = dents;
          bent(dents);
        }
      }
      const before = care.harm;
      knock(care, speed);
      if (before < 0.5 && care.harm >= 0.5) note('Машина побита и тянет хуже. Нажмите «Починить» — это бесплатно', 5000);
    },
    // metres — сколько проехали за кадр
    frame(dt, t, metres, road) {
      if (!racing()) wear(care, metres, road);
      if (job && !job.wait) {
        const k = Math.min(1, (performance.now() - job.at) / 1000 / SHOW), { had, kind } = job, car = me();
        if (kind === 'fuel') care.fuel = had.fuel + (1 - had.fuel) * k;
        if (kind === 'wash') care.dirt = had.dirt * (1 - k);
        if (t - smoked > 0.12) {
          smoked = t;
          const a = Math.random() * 7;
          if (kind === 'wash') fx.puff(car.x + Math.cos(a) * 1.6, car.z + Math.sin(a) * 1.6, a);
          sound.work(kind);
        }
        if (k === 1) {
          note(kind === 'fuel' && electric() ? 'Батарея заряжена' : TEXT[kind].done, 3000);
          job = null;
          save();
        }
        if (!$('service').hidden) sheet();
      } else if (care.harm > 0.6 && t - smoked > 0.14 && Math.abs(me().speed) < 25) { // из-под капота парит
        smoked = t;
        const { x, z, y, heading: h } = me();
        fx.breath(x + Math.sin(h) * 1.7, y + 1.02, z + Math.cos(h) * 1.7, h, -0.4);
        if (care.harm > 0.85) fx.burn(x + Math.sin(h) * 1.6, y + 1.05, z + Math.cos(h) * 1.6);
      }
      if (mending) {
        const k = Math.min(1, (performance.now() - mending.at) / 1000 / MEND);
        care.harm = mending.harm * (1 - k);
        if (t - clinked > 0.16 || clinked > t) {
          clinked = t;
          sound.work('fix');
        }
        if (k === 1) {
          mending = null;
          bent((care.dents = []));
          note(TEXT.fix.done, 3000);
          save();
        }
        if (!$('service').hidden) sheet();
      }
      const state = mending ? 'busy' : hurt(care) ? 'on' : '';
      if (state !== shown) {
        shown = state;
        $('d-mend').hidden = !state;
        $('d-mend').disabled = state === 'busy';
        $('d-mend').querySelector('b').textContent = state === 'busy' ? TEXT.fix.busy : TEXT.fix.act;
      }
      for (const level of [0.15, 0.05, 0]) if (care.fuel <= level && warned > level) {
        warned = level;
        note(level ? `${electric() ? 'Заряда' : 'Бензина'} осталось ${Math.round(care.fuel * 100)} %. Заправки есть на карте` : 'Бак пуст: машина еле едет. Дотяните до заправки', 5500);
      }
      if (care.fuel > 0.2) warned = 1;
      if (t - saved > 5) {
        saved = t;
        save();
      }
      const text = `${Math.round(care.fuel * 100)}`;
      if (text !== seen) {
        seen = text;
        $('care-fuel').textContent = `${text}%`;
        $('d-care').dataset.low = care.fuel < 0.15;
      }
    },
  };
}
