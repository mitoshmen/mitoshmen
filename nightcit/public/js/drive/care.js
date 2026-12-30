import { cleanDents } from './dents.js';

// Уход за машиной: бак, чистота и целость, всё от 0 до 1; dents — вмятины (dents.js). Один список цен и для экрана, и для сервера.
const RANGE = 24000, DUST = 16000; // метров на полном баке; метров по чистому асфальту до грязной машины
export const FRESH = { fuel: 0.8, dirt: 0.12, harm: 0 };
// полный бак и мойка самой грязной машины; ремонт бесплатный и делается где угодно
export const PRICES = { fuel: 6_000, wash: 2_000, fix: 0 };
export const KINDS = Object.keys(PRICES);
export const price = (kind, amount, electric = false) => PRICES[kind] && Math.max(10, Math.ceil((PRICES[kind] * amount * (kind === 'fuel' && electric ? 0.4 : 1)) / 10 - 1e-9) * 10);

const unit = (v, or) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : or);
export const cleanCare = (v) => ({ fuel: unit(v?.fuel, FRESH.fuel), dirt: unit(v?.dirt, FRESH.dirt), harm: unit(v?.harm, FRESH.harm), dents: cleanDents(v?.dents) });
// сколько осталось сделать
export const need = (care, kind) => (kind === 'fuel' ? 1 - care.fuel : kind === 'wash' ? care.dirt : care.harm);

// проехали metres: газ в пол тратит больше, снег и дворы пачкают сильнее
export function wear(care, metres, { gas = 0, offroad = false, snow = 0 } = {}) {
  care.fuel = Math.max(0, care.fuel - (metres * (0.7 + 0.6 * gas)) / RANGE);
  care.dirt = Math.min(1, care.dirt + (metres * (1 + snow * 1.4) * (offroad ? 3 : 1)) / DUST);
}
// удар: speed — сколько метров в секунду погасила преграда. Мелкие касания не считаются
export function knock(care, speed) {
  if (speed > 3) care.harm = Math.min(1, care.harm + (speed - 2) * 0.015);
}
// есть ли что чинить: и вмятина без потери тяги считается
export const hurt = (care) => care.harm >= 0.02 || care.dents.length > 0;
// битая машина тянет хуже, пустая едет «на парах»: дотянуть до заправки можно всегда
export const pull = (care) => ({ weak: 1 - 0.3 * Math.max(0, (care.harm - 0.35) / 0.65), cap: care.fuel <= 0 ? 11 : Infinity });
