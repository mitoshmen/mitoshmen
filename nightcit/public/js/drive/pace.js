// Плавность: следим за временем кадра и подбираем чёткость и подробность так, чтобы игра шла без рывков.
export const SCALES = [1, 0.85, 0.72];
const WINDOW = 45, SLOW = 0.0205, FAST = 0.0178, CALM = 25;

// levels — сколько ступеней подробности ниже текущей. feed(dt) → null или { scale, down }: новая чёткость и на сколько ступеней проще
export function createPace(levels) {
  let scale = 0, down = 0, n = 0, sum = 0, rest = 90, slow = 0, fine = 0, before = 0, tried = null, locked = 0, raised = false;
  const now = () => ({ scale: SCALES[scale], down });
  const change = (s, d) => {
    [scale, down] = [s, d];
    rest = 60; // первые кадры после смены не считаем
    n = sum = slow = fine = 0;
    return now();
  };
  return {
    get state() { return now(); },
    feed(dt) {
      if (dt > 0.25 || dt <= 0) return null; // вкладку сворачивали
      if (rest > 0) return rest--, null;
      sum += dt;
      if (++n < WINDOW) return null;
      const mean = sum / n;
      n = sum = 0;
      if (locked > 0) return locked -= mean * WINDOW, null;
      if (tried) { // помогла ли прошлая мера
        const { from, was } = tried, helped = mean < was * 0.93;
        tried = null;
        if (!helped && from.length) {
          // режим экономии заряда держит 30 кадров: хуже картинка — а быстрее не станет
          const capped = Math.abs(mean - 1 / 30) < 0.0015 && Math.abs(was - 1 / 30) < 0.0015;
          if (capped) {
            locked = 60;
            return change(...from);
          }
        }
      }
      if (mean > SLOW) {
        fine = 0;
        // совсем тяжело (меньше 26 кадров): не ждём и сразу берём картинку проще
        const heavy = mean > 0.038 && down < levels;
        if (++slow < 2 && !heavy) return null;
        const from = [scale, down];
        before = mean;
        if (heavy) change(1, down + 1);
        else if (scale < SCALES.length - 1) change(scale + 1, down);
        else if (down < levels) change(1, down + 1);
        else return null;
        tried = { from, was: before };
        return now();
      }
      slow = 0;
      if (mean > FAST || !scale || raised) return fine = 0, null;
      fine += mean * WINDOW;
      if (fine < CALM) return null;
      raised = true; // возвращаем чёткость один раз, чтобы картинка не прыгала туда-сюда
      return change(scale - 1, down);
    },
  };
}
