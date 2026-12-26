import { isCar } from '../public/js/drive/physics.js';
// Состояние города и правила. Сервер доверяет только этому модулю.
export const BOUND = 60;
export const EAST = 105; // на востоке большой парк
export const HALL = { x: 0, z: -30, w: 26, d: 20 };
export const START_COINS = 100;
export const GIFT = 10;

// Сколько вариантов у каждой настройки; порядок совпадает с public/js/avatar.js
export const LOOK = { g: 2, outfit: 3, hair: 3, hairColor: 5, skin: 4 };

export function cleanLook(look) {
  const out = {};
  for (const [key, n] of Object.entries(LOOK)) {
    const v = look?.[key];
    out[key] = Number.isInteger(v) && v >= 0 && v < n ? v : 0;
  }
  out.color = Number.isInteger(look?.color) ? look.color & 0xffffff : 0x3aa6ff;
  out.hat = look?.hat === true;
  return out;
}

const clean = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const clamp = (v, max = BOUND) => Math.max(-BOUND, Math.min(max, v));
export const inHall = (p) => Math.abs(p.x - HALL.x) <= HALL.w / 2 && Math.abs(p.z - HALL.z) <= HALL.d / 2;

export class Room {
  players = new Map();
  toi = null;
  #nextId = 1;

  join(name, look) {
    const p = {
      id: this.#nextId++,
      name: clean(name, 16) || 'Қонақ',
      look: cleanLook(look),
      x: (Math.random() - 0.5) * 4, z: 8, ry: Math.PI,
      sit: false, coins: START_COINS,
    };
    this.players.set(p.id, p);
    return p;
  }

  leave(id) {
    this.players.delete(id);
  }

  move(id, { x, z, y, ry, sit } = {}) {
    const p = this.players.get(id);
    if (!p || ![x, z, ry].every(Number.isFinite)) return;
    Object.assign(p, { x: clamp(x, EAST), z: clamp(z), y: Number.isFinite(y) ? Math.max(0, Math.min(6, y)) : 0, ry, sit: sit === true });
  }

  // Езда по Алматы: где машина и какая. null — гость снова в городе.
  drive(id, { x, z, h, car, color, l, off } = {}) {
    const p = this.players.get(id);
    if (!p) return;
    if (off) return void (p.drive = null);
    if (![x, z, h].every(Number.isFinite) || !isCar(car)) return;
    const limit = (v) => Math.max(-9000, Math.min(9000, v));
    p.drive = { x: limit(x), z: limit(z), h, car, color: Number.isInteger(color) ? color & 0xffffff : 0x1d4fa8, l: Number.isInteger(l) ? l & 31 : 0 };
  }

  // Голосом можно связаться только с другим гостем, и только находясь в зале
  canTalk(from, to) {
    const a = this.players.get(from), b = this.players.get(to);
    return !!a && !!b && a !== b && inHall(a) && inHall(b);
  }

  chat(text) {
    return clean(text, 120);
  }

  // Возвращает сценарий тамады: [{ at: мс, text, action? }] или null.
  startToi(id) {
    const host = this.players.get(id);
    if (!host || this.toi || !inHall(host)) return null;
    this.toi = { hostId: id };
    const guests = [...this.players.values()].filter((p) => p.id !== id && inHall(p)).slice(0, 8);
    const steps = [
      { text: `Армысыздар, қадірлі қонақтар! Бүгін той иесі — ${host.name}! Қош келдіңіздер!` },
      { text: `Алғашқы тілек той иесіне: ${host.name}, шаңырағың биік болсын!`, action: 'toast' },
      ...guests.map((g) => ({ text: `Келесі сөз құрметті қонағымыз ${g.name} үшін. Қол соғайық!`, action: 'toast' })),
      { text: 'Ал енді ортаға! Қара жорға!', action: 'dance' },
      { text: 'Шашу! Той құтты болсын!', action: 'shashu' },
      { text: `Тойымыз тарқады. ${host.name}, рақмет! Келесі тойда кездескенше!`, action: 'end' },
    ];
    return steps.map((s, i) => ({ at: i * 4500, ...s }));
  }

  endToi() {
    this.toi = null;
  }

  gift(id) {
    const from = this.players.get(id);
    const host = this.toi && this.players.get(this.toi.hostId);
    if (!from || !host || host === from || from.coins < GIFT) return false;
    from.coins -= GIFT;
    host.coins += GIFT;
    return true;
  }
}
