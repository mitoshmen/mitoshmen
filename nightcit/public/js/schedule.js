// Расписание сеансов по астанинскому времени. Без DOM, чтобы проверять в Node.
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const DAY = 24 * 60;

export function onAir(sessions, clock) {
  const t = minutes(clock);
  let current = null, offset = 0, next = null, wait = Infinity;
  for (const s of sessions) {
    const passed = (t - minutes(s.time) + DAY) % DAY;
    if (passed < s.minutes) {
      current = s;
      offset = passed * 60;
    }
    const left = (minutes(s.time) - t + DAY) % DAY || DAY;
    if (left < wait) {
      wait = left;
      next = s;
    }
  }
  return { current, offset, next };
}
