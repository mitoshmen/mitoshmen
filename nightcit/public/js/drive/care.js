import { cleanDents } from './dents.js';
import { priceOfCar } from '../money.js';

// Уход за машиной: бак, чистота и целость, всё от 0 до 1; dents — вмятины (dents.js). Один список цен и для экрана, и для сервера.
const DUST = 16000; // метров по чистому асфальту до грязной машины
export const FRESH = { fuel: 0.8, dirt: 0.12, harm: 0 };
// цены на заправках Алматы в декабре 2026, тенге за литр
export const FUELS = { 92: { title: 'АИ-92', price: 260 }, 95: { title: 'АИ-95', price: 325 } };
// бак в литрах, расход на 100 км по городу, что льём
const TANKS = {
  matiz: [35, 7, 92], zhiga: [39, 10, 92], nexia: [50, 9.5, 92], akcent: [45, 9, 92], kobalt: [46, 8.5, 92], onix: [44, 7.5, 92], dvadtsatka: [70, 12, 92], chetverka: [62, 11.5, 95],
  oktasha: [55, 10.5, 95], qulan: [55, 9.5, 95], korolla: [55, 9, 95], tseshka: [62, 12, 95], sorokovka: [70, 11.5, 95], bestik: [60, 10.5, 95], malibu: [61, 10.5, 95], jetpis: [60, 10, 92], sonata: [60, 9.5, 95], lexa: [60, 11, 95],
  rafik: [55, 9.5, 95], eshka: [80, 12.5, 95], semerka: [80, 15, 95], ikspyat: [93, 17, 95], kruzak: [138, 18, 95], altai: [98, 19, 95], tulpar: [110, 16, 95], qaisar: [100, 20, 95],
};
const FASTER = 6; // бензин уходит в шесть раз быстрее настоящего: город сжат, а заправляться надо
export const tankOf = (car) => { const [litres, use, sort] = TANKS[car] ?? [55, 10, 95]; return { litres, use, ...FUELS[sort], range: (litres / use) * 100_000 / FASTER }; };
// мойка самой грязной машины; ремонт: мотор и подвеска целиком — часть цены машины, каждая вмятина отдельно
const WASH = 2_500, FIX = 12_000, SHARE = 0.03, DENT = 1_200;
export const VISIT = 2_000, OUT = 1.5, CAN = 10; // на дороге: вызов мастера и его наценка; литров в канистре
export const KINDS = ['fuel', 'wash', 'fix'];
// ремкомплект: с собой не больше двух, заводит разбитую машину, но вмятины не правит
export const KIT = { price: 9_000, most: 2, leaves: 0.25 };
export const DEAD = 0.9; // побита сильнее — мотор глохнет
export const TOW = { base: 4_000, km: 1_500, winch: 3_000 }; // буксир: вызов, километр, вытащить на дорогу
export const GIFT = 5; // литров в долг тому, у кого пусто и в баке, и на карте
export const towPrice = (metres) => Math.ceil((TOW.base + (metres / 1000) * TOW.km) / 100) * 100;
export const cleanKits = (n) => (Number.isInteger(n) ? Math.max(0, Math.min(KIT.most, n)) : 0);
// почему машина не едет: empty — нет бензина, broken — сломалась
export const stalled = (care) => (care.harm >= DEAD ? 'broken' : care.fuel <= 0 ? 'empty' : '');
/** Цена: amount — сколько сделать (0…1), dents — сколько вмятин править, out — на дороге, а не на станции */
export function price(kind, amount, car, { dents = 0, out = false } = {}) {
  if (!KINDS.includes(kind)) return undefined;
  const t = tankOf(car), sum = kind === 'fuel' ? t.litres * t.price * amount : kind === 'wash' ? WASH * amount : (FIX + priceOfCar(car) * SHARE) * amount + DENT * dents;
  return Math.max(10, Math.ceil((sum * (out && kind === 'fix' ? OUT : 1) + (out ? VISIT : 0)) / 10 - 1e-9) * 10);
}

const unit = (v, or) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : or);
export const cleanCare = (v) => ({ fuel: unit(v?.fuel, FRESH.fuel), dirt: unit(v?.dirt, FRESH.dirt), harm: unit(v?.harm, FRESH.harm), dents: cleanDents(v?.dents) });
// сколько осталось сделать
export const need = (care, kind) => (kind === 'fuel' ? 1 - care.fuel : kind === 'wash' ? care.dirt : care.harm);

// проехали metres: газ в пол тратит больше, снег и дворы пачкают сильнее
export function wear(care, metres, { gas = 0, offroad = false, snow = 0, car = '' } = {}) {
  care.fuel = Math.max(0, care.fuel - (metres * (0.7 + 0.6 * gas)) / tankOf(car).range);
  care.dirt = Math.min(1, care.dirt + (metres * (1 + snow * 1.4) * (offroad ? 3 : 1)) / DUST);
}
// удар: speed — сколько метров в секунду погасила преграда. Мелкие касания не считаются
export function knock(care, speed) {
  if (speed > 3) care.harm = Math.min(1, care.harm + (speed - 2) * 0.015);
}
// есть ли что чинить: и вмятина без потери тяги считается
export const hurt = (care) => care.harm >= 0.02 || care.dents.length > 0;
// битая машина тянет хуже; пустая и сломанная не едет сама: буксир, канистра или ремкомплект
export const pull = (care) => ({ weak: (1 - 0.3 * Math.max(0, (care.harm - 0.35) / 0.65)) * (stalled(care) ? 0 : 1) });

// у каждой машины свой бак, грязь и вмятины: { kind: care }. Раньше запись была одна на все машины — она достаётся той, на которой едут
export function cleanGarage(raw, kind) {
  const out = {};
  if (raw?.cars && typeof raw.cars === 'object') for (const [k, v] of Object.entries(raw.cars).slice(0, 60)) if (Object.hasOwn(TANKS, k)) out[k] = cleanCare(v);
  if (raw && !raw.cars) out[kind] = cleanCare({ ...raw, fuel: Math.max(raw.fuel || 0, 0.3) });
  return out;
}
