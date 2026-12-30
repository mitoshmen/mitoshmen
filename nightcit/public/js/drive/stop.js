// Остановка полицией: инспектор подходит к водительской двери, разговаривает и только потом выписывает протокол.
import { stride } from '../avatar.js';
import { DEEDS } from './police.js';
import { tg } from '../money.js';

const NAMES = ['сержант Асан', 'старший сержант Ерлан', 'лейтенант Дәурен', 'капитан Марат'];
const $ = (id) => document.getElementById(id);

export function createStop({ send, shout, person, floor, scene, me, done }) {
  let man = null, walking = null, now = null;
  function ask(text, answers) {
    $('arrest-say').textContent = text;
    $('arrest-answers').replaceChildren(...answers.map(([title, act], i) => Object.assign(document.createElement('button'), { type: 'button', textContent: title, className: i ? '' : 'main', onclick: act })));
  }
  const clear = () => {
    $('arrest-list').replaceChildren();
    $('arrest-sum').textContent = '';
  };
  // место у водительской двери: руль слева
  const door = () => {
    const m = me(), left = 1.75;
    return { x: m.x + Math.cos(m.heading) * left + Math.sin(m.heading) * 0.35, z: m.z - Math.sin(m.heading) * left + Math.cos(m.heading) * 0.35, ry: m.heading - Math.PI / 2 };
  };
  function tell(talk) {
    ask('Минуту, проверяю по базе…', []);
    send({ t: 'police', deeds: now.deeds, early: now.early, talk });
  }
  return {
    begin(e, unit) {
      now = e;
      const heist = e.deeds.some((d) => d.why === 'heist'), main = e.deeds.map((d) => DEEDS[d.why].toLowerCase()).join(', ');
      clear();
      $('arrest').hidden = false;
      $('arrest-who').textContent = NAMES[Math.floor(Math.random() * NAMES.length)];
      shout('police-hello', 0.9);
      if (unit) {
        try {
          man ??= person('', { g: 0, outfit: 0, hair: 0, hairColor: 0, skin: 1, color: 0x1b2c52, hat: false });
          man.root.position.set(unit.x + Math.cos(unit.heading) * 1.7, unit.y ?? 0, unit.z - Math.sin(unit.heading) * 1.7);
          scene.add(man.root);
          walking = door();
        } catch { walking = null; } // фигуры ещё не загрузились: поговорим без них
      }
      if (heist) return ask('Руки на руль! Вы задержаны за ограбление банка. Где сумка?', [['🙌 Сдаюсь, вот деньги', () => tell('')]]);
      ask(`Сәлеметсіз бе! Патрульная полиция. Причина остановки: ${main}. Ваши документы, пожалуйста.`, [
        ['📄 Вот права', () => tell('')],
        ['🙏 Кешіріңіз, больше не буду', () => tell('sorry')],
        ['🤨 Я ничего не нарушал', () => ask('Есть запись с регистратора. Оформляем полный протокол без скидки или решим спокойно?', [['📄 Хорошо, вот права', () => tell('')], ['😤 Оформляйте', () => tell('argue')]])],
      ]);
    },
    // сервер посчитал штраф
    bill({ sum, short, list, full, early, spare, loot }) {
      $('arrest-list').replaceChildren(...list.map((d) => {
        const li = document.createElement('li');
        li.append(Object.assign(document.createElement('span'), { textContent: DEEDS[d.why] }), Object.assign(document.createElement('b'), { textContent: tg(d.sum) }));
        return li;
      }));
      $('arrest-sum').textContent = spare ? 'Штраф 0 ₸: устное предупреждение' : `${early ? `Остановились сразу, скидка: ${tg(sum)} вместо ${tg(full)}` : `Всего: ${tg(sum)}`}${short}${loot ? `. Сумку изъяли: ${tg(loot)}` : ''}`;
      ask(spare ? 'На первый раз прощаю. Пристегнитесь и соблюдайте правила. Жолыңыз болсын!' : loot ? 'Деньги вернутся в банк. Больше так не делайте.' : 'Вот протокол. Ездите аккуратно, жолыңыз болсын!', [['Понятно, еду дальше', () => {
        $('arrest').hidden = true;
        now = null;
        shout('police-bye', 0.8);
        done();
        walking = null;
        setTimeout(() => !now && man?.root.removeFromParent(), 2500);
      }]]);
    },
    frame(dt) {
      if (!man?.root.parent) return;
      const p = man.root.position, dx = walking ? walking.x - p.x : 0, dz = walking ? walking.z - p.z : 0, d = Math.hypot(dx, dz), v = d > 0.12 ? Math.min(2, d * 2 + 0.4) : 0;
      if (v) {
        p.x += (dx / d) * v * dt;
        p.z += (dz / d) * v * dt;
        man.root.rotation.y = Math.atan2(dx, dz);
      } else if (walking) man.root.rotation.y = walking.ry;
      p.y = floor(p.x, p.z, p.y);
      stride(man, v, dt);
    },
  };
}
