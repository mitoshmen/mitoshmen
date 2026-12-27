// Новогодняя ночь в городе: обратный отсчёт, поздравление и салют по кнопке. Сам салют — в fireworks.js
import { newYearOf, toNewYear } from '../astana.js';

const HELLO = 'Жаңа жылыңызбен!';
// что написать за left миллисекунд до полуночи: [крупно или нет, текст]
export function banner(left) {
  if (left > 5 * 60e3 || left < -12e3) return null;
  if (left <= 0) return ['hello', HELLO];
  const s = Math.ceil(left / 1000);
  return s <= 10 ? ['count', String(s)] : ['wait', `До Нового года ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`];
}

export function createNewYear({ sound, voice }) {
  const box = document.getElementById('d-newyear');
  let shown = '', until = 0, before = null, year = 0;
  return {
    get show() { return performance.now() < until ? 0.9 : 0; },
    play(seconds = 45) { until = performance.now() + seconds * 1000; },
    update(date) {
      const left = toNewYear(date), say = banner(left);
      if (left < 60e3 && left > 50e3) voice.ready(['new-year']);
      if (before !== null && before > 0 && left <= 0 && before - left < 5000) voice.say(['new-year']);
      if (say?.[0] === 'count' && shown !== say.join()) sound.lever();
      before = left;
      const key = say?.join() ?? '';
      if (key === shown) return;
      shown = key;
      box.hidden = !say;
      if (!say) return;
      if (say[0] === 'hello') year = newYearOf(date);
      box.className = say[0];
      box.replaceChildren(Object.assign(document.createElement('b'), { textContent: say[1] }));
      if (say[0] === 'hello') box.append(Object.assign(document.createElement('span'), { textContent: `С Новым ${year} годом!` }));
    },
    stop() {
      until = 0;
      shown = '';
      before = null;
      box.hidden = true;
    },
  };
}
