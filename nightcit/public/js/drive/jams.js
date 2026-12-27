// Пробки: насколько забита улица в этот час по Алматы. У всех игроков одинаково, потому что зависит только от часов и улицы.
const HOURS = [0.05, 0.04, 0.03, 0.03, 0.05, 0.1, 0.25, 0.6, 1, 0.95, 0.65, 0.55, 0.6, 0.65, 0.6, 0.6, 0.7, 0.9, 1, 1, 0.8, 0.5, 0.3, 0.15];
const CLASS = [1, 0.85, 0.5, 0.1, 0];
const own = (n) => { const v = Math.sin(n * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); };

export function busy(hour) {
  const h = ((hour % 24) + 24) % 24, i = Math.floor(h);
  return HOURS[i] + (HOURS[(i + 1) % 24] - HOURS[i]) * (h - i);
}
// 0 — свободно, 1 — стоим; у каждой улицы свой характер
export const share = (road) => Math.min(1, CLASS[road.level] * (0.45 + own(road.name * 7 + road.level) * 0.85));
export const jam = (road, hour) => busy(hour) * share(road);
// сколько «часов полной пробки» набежало к моменту hours (часы идут без остановки, с любого начала)
const SUM = HOURS.map((_, i) => HOURS.slice(0, i).reduce((n, v, k) => n + (v + HOURS[(k + 1) % 24]) / 2, 0));
const DAY = SUM[23] + (HOURS[23] + HOURS[0]) / 2;
export function piled(hours) {
  const days = Math.floor(hours / 24), h = hours - days * 24, i = Math.min(23, Math.floor(h)), k = h - i;
  return days * DAY + SUM[i] + HOURS[i] * k + ((HOURS[(i + 1) % 24] - HOURS[i]) * k * k) / 2;
}
export const color = (k) => (k > 0.66 ? '#ff4a3d' : k > 0.38 ? '#ffb01c' : '#35d07f');
export const slower = (k) => 1 + k * 2.2;
// балл как в навигаторах: 0…10
export const score = (hour) => Math.round(busy(hour) * 9);
