// Плавность: следим за временем кадра и подбираем чёткость и подробность так, чтобы игра шла без рывков.
export const SCALES = [1, 0.85, 0.72];

// Экран телефона обновляется 90–120 раз в секунду. Столько кадров игре не нужно, а телефон от них греется: рисуем через раз.
// half — ровные 30 кадров: просит игрок или телефон, который не успевает даже с простой картинкой.
export function createGait(cap) {
  const gaps = [];
  let before = 0, drawn = 0, every = 1, period = 1 / 60;
  const gait = {
    half: false,
    get goal() { return Math.max(1 / 60, period * every); }, // сколько должен длиться кадр
    // at — время от браузера в миллисекундах; true — этот кадр пропускаем
    skip(at) {
      const gap = at - before;
      before = at;
      if (gap > 3 && gap < 40) gaps.push(gap);
      if (gaps.length > 40) { // самый частый промежуток — это и есть экран
        gaps.sort((a, b) => a - b);
        period = gaps[10] / 1000;
        gaps.length = 0;
      }
      const screen = Math.min(period, 1 / 40), most = cap ? Math.max(1, Math.round(1 / 60 / screen + 0.05)) : 1;
      every = gait.half ? Math.max(1, Math.round(1 / 30 / screen)) : most;
      if (every > 1 && at - drawn < (every - 0.4) * screen * 1000) return true;
      drawn = at;
      return false;
    },
  };
  return gait;
}

const WINDOW = 45, SLOW = 0.0205, FAST = 0.0178, CALM = 25;

// levels — сколько ступеней подробности ниже текущей. feed(dt, goal) → null или { scale, down }: новая чёткость и на сколько ступеней проще. goal — сколько должен длиться кадр
// tired — проще уже некуда, а кадры всё равно медленные: лучше ровные 30, чем рваные 40
export function createPace(levels) {
  let scale = 0, down = 0, n = 0, sum = 0, rest = 90, slow = 0, fine = 0, before = 0, tried = null, locked = 0, raised = false, spent = 0;
  const now = () => ({ scale: SCALES[scale], down });
  const change = (s, d) => {
    [scale, down] = [s, d];
    rest = 60; // первые кадры после смены не считаем
    n = sum = slow = fine = 0;
    return now();
  };
  return {
    get state() { return now(); },
    get tired() { return spent > 2; },
    feed(dt, goal = 1 / 60) {
      const k = goal * 60;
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
      if (mean > SLOW * k) {
        fine = 0;
        // совсем тяжело (меньше 26 кадров): не ждём и сразу берём картинку проще
        const heavy = mean > Math.max(0.038, goal * 1.6) && down < levels;
        if (++slow < 2 && !heavy) return null;
        const from = [scale, down];
        before = mean;
        if (heavy) change(1, down + 1);
        else if (scale < SCALES.length - 1) change(scale + 1, down);
        else if (down < levels) change(1, down + 1);
        else return spent++, null;
        tried = { from, was: before };
        return now();
      }
      slow = spent = 0;
      if (mean > FAST * k || !scale || raised) return fine = 0, null;
      fine += mean * WINDOW;
      if (fine < CALM) return null;
      raised = true; // возвращаем чёткость один раз, чтобы картинка не прыгала туда-сюда
      return change(scale - 1, down);
    },
  };
}
