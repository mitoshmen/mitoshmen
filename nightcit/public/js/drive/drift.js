// Очки и тенге за дрифт. Один и тот же расчёт у игрока (на экране) и на сервере (он и платит).
export const RATE = 2.5, MOST = 800, MINUTE = 800; // очков за тенге; потолок за один занос и за минуту: дрифт не выгоднее работы
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createDrift() {
  const d = { points: 0, still: 0 };
  return {
    get points() { return Math.floor(d.points); },
    get tenge() { return Math.min(MOST, Math.floor(d.points / RATE)); },
    // slip — угол между носом машины и движением, speed — м/с. Возвращает тенге, когда занос закончен.
    add(slip, speed, dt) {
      const angle = Math.abs(slip);
      if (angle > 0.16 && angle < 1.4 && speed > 6 && speed < 75) {
        d.points += Math.min(1, angle) * speed * 10 * dt;
        d.still = 0;
        return 0;
      }
      d.still += dt;
      if (!d.points || d.still < 1.1) return 0;
      const paid = this.tenge;
      d.points = 0;
      return paid;
    },
    drop() { d.points = 0; },
  };
}

// Серверная сторона: угол и скорость считаются по присланным координатам, а не берутся на веру
export function createJudge() {
  const drift = createDrift();
  let last = null, minute = 0, paid = 0;
  return (state, on, now) => {
    const from = last;
    last = { x: state.x, z: state.z, now };
    if (!on || !from) return drift.drop(), 0;
    const dt = (now - from.now) / 1000, way = Math.hypot(state.x - from.x, state.z - from.z);
    if (dt <= 0.02 || dt > 1 || way / dt > 90) return 0;
    const slip = way > 0.05 ? wrap(state.h - Math.atan2(state.x - from.x, state.z - from.z)) : 0;
    const tenge = drift.add(slip, way / dt, dt);
    if (now - minute > 60000) [minute, paid] = [now, 0];
    const sum = Math.min(tenge, MINUTE - paid);
    paid += sum;
    return sum;
  };
}
