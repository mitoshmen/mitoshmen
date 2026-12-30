// Ограбление банка: три замка на хранилище, пока воет сигнализация. Деньги считает сервер, здесь — только игра.
const $ = (id) => document.getElementById(id);
export const LOCKS = 3, TIME = 45;
// замок: стрелка ходит по кругу, нажать надо в светлой части. at — где стрелка (0…1), zone — [начало, ширина]
export const hits = (at, [from, wide]) => (at - from + 1) % 1 <= wide;

export function createHeist({ send, note, leave, sound }) {
  let on = false, lock = 0, left = 0, spin = 0, zone = [0, 0.2], loot = 0, wait = false, siren = 0, ctx = null;
  const turn = () => {
    zone = [Math.random(), 0.2 - lock * 0.035];
    $('heist-dial').style.setProperty('--from', `${zone[0]}turn`);
    $('heist-dial').style.setProperty('--wide', `${zone[1] * 100}%`);
    $('heist-text').textContent = `Замок ${lock + 1} из ${LOCKS}. Жмите, когда стрелка на светлом`;
  };
  function wail(t) { // сирена банка: две ноты по полсекунды
    if (sound.muted || t < siren) return;
    siren = t + 1;
    try {
      ctx ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
      for (const [i, f] of [880, 660].entries()) {
        const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.5;
        Object.assign(o, { type: 'square' }).frequency.value = f;
        g.gain.setValueAtTime(0.028, at);
        g.gain.setValueAtTime(0, at + 0.46);
        o.connect(g).connect(ctx.destination);
        o.start(at);
        o.stop(at + 0.5);
      }
    } catch { /* звука нет */ }
  }
  function stop(run) {
    if (!on) return;
    on = false;
    $('heist').hidden = true;
    document.body.classList.remove('alarm');
    if (run) leave();
  }
  $('heist-hit').onclick = () => {
    if (!on || wait) return;
    if (!hits(spin, zone)) {
      left -= 5;
      $('heist-dial').animate([{ translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0 0' }], 180);
      return void ($('heist-text').textContent = 'Мимо! Минус пять секунд');
    }
    wait = true;
    send({ t: 'heist', do: 'grab' });
  };
  $('heist-run').onclick = () => stop(true);
  return {
    get on() { return on; },
    get loot() { return loot; },
    drop() { loot = 0; stop(false); },
    ask: () => send({ t: 'heist', do: 'start' }),
    answer(m) {
      wait = false;
      if (m.error) return note(m.error, 4500);
      if (m.do === 'start') {
        [on, lock, left, loot] = [true, 0, TIME, 0];
        $('heist-sum').textContent = '0 ₸';
        $('heist').hidden = false;
        document.body.classList.add('alarm');
        turn();
        note('🚨 Сигнализация! Полиция уже едет. Откройте замки и бегите к машине', 5000);
      } else if (m.do === 'grab') {
        loot = m.loot;
        lock++;
        $('heist-sum').textContent = m.text;
        if (lock < LOCKS) turn();
        else {
          note(`💰 В сумке ${m.text}. Бегом к машине!`, 4000);
          stop(true);
        }
      }
    },
    frame(dt, t) {
      if (!on) return;
      wail(t);
      spin = (spin + dt * (0.42 + lock * 0.14)) % 1;
      left -= dt;
      $('heist-dial').style.setProperty('--at', `${spin}turn`);
      const text = `${Math.max(0, Math.ceil(left))} с`;
      if ($('heist-time').textContent !== text) $('heist-time').textContent = text;
      if (left <= 0) {
        note(loot ? 'Полиция у входа! Уходим с тем, что есть' : 'Не успели: замок не поддался. Бегите!', 4500);
        stop(true);
      }
    },
  };
}
