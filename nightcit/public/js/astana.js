// Время и положение солнца в Астане. Без зависимостей, чтобы проверять в Node.
const LAT = 51.17, LON = 71.43, UTC_OFFSET = 5;
const rad = (d) => (d * Math.PI) / 180;

const local = (date) => new Date(date.getTime() + UTC_OFFSET * 3600e3);
// день, который не меняется: свет под землёй
export const noon = () => new Date(Date.UTC(2026, 5, 15, 13 - UTC_OFFSET));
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

// Сколько миллисекунд до ближайшего Нового года по Астане; после полуночи — сколько прошло, со знаком минус (до 12 часов)
export function toNewYear(date) {
  const d = local(date), y = d.getUTCFullYear(), at = (year) => Date.UTC(year, 0, 1) - d.getTime();
  return at(y) > -12 * 3600e3 ? at(y) : at(y + 1);
}
export const newYearOf = (date) => local(new Date(date.getTime() + 12 * 3600e3)).getUTCFullYear(); // какой год встречаем
// гирлянды и ёлки в городе — с 1 декабря по 14 января
export const festive = (date) => { const d = local(date), m = d.getUTCMonth(); return m === 11 || (m === 0 && d.getUTCDate() <= 14); };
// новогодняя ночь: с 22:00 до 04:00
export const eve = (date) => { const left = toNewYear(date); return left < 2 * 3600e3 && left > -4 * 3600e3; };

// Для проверки: ?hour=14 показывает город в 14:00 по Астане, ?ny=30 — за 30 секунд до Нового года, и часы идут дальше
const born = Date.now();
export function now(search = globalThis.location?.search ?? '') {
  const date = new Date();
  const params = new URLSearchParams(search), ny = Number.parseFloat(params.get('ny'));
  if (Number.isFinite(ny)) return new Date(Date.UTC(local(date).getUTCFullYear() + 1, 0, 1) - UTC_OFFSET * 3600e3 - ny * 1000 + (date.getTime() - born));
  const hour = Number.parseFloat(params.get('hour'));
  if (hour >= 0 && hour < 24) {
    const d = local(date);
    d.setUTCHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0);
    return new Date(d.getTime() - UTC_OFFSET * 3600e3);
  }
  return date;
}
