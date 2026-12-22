// Время и положение солнца в Астане. Без зависимостей, чтобы проверять в Node.
const LAT = 51.17, LON = 71.43, UTC_OFFSET = 5;
const rad = (d) => (d * Math.PI) / 180;

const local = (date) => new Date(date.getTime() + UTC_OFFSET * 3600e3);
export const astanaClock = (date) => local(date).toISOString().slice(11, 16);

export function sunElevation(date) {
  const day = (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5;
  const decl = rad(-23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365));
  const solar = date.getUTCHours() + date.getUTCMinutes() / 60 + LON / 15;
  const h = rad(15 * (solar - 12));
  return (Math.asin(Math.sin(rad(LAT)) * Math.sin(decl) + Math.cos(rad(LAT)) * Math.cos(decl) * Math.cos(h)) * 180) / Math.PI;
}

// 0 — ночь, 1 — день, между ними сумерки
export function daylight(date) {
  const t = Math.max(0, Math.min(1, (sunElevation(date) + 6) / 14));
  return t * t * (3 - 2 * t);
}

// Для проверки: ?hour=14 показывает город в 14:00 по Астане
export function now(search = globalThis.location?.search ?? '') {
  const date = new Date();
  const hour = Number.parseFloat(new URLSearchParams(search).get('hour'));
  if (hour >= 0 && hour < 24) {
    const d = local(date);
    d.setUTCHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0);
    return new Date(d.getTime() - UTC_OFFSET * 3600e3);
  }
  return date;
}
