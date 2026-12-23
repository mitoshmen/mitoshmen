// Лента «моментов». Вместо картинок хранится, кто, где и как стоял: телефон зрителя сам
// разыгрывает сценку в 3D. Поэтому загрузить постороннее фото в игру нельзя.
import { BOUND, EAST, cleanLook } from './room.js';

const POSES = ['idle', 'dance', 'sit'];
const clean = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Moments {
  #items = [];
  #nextId = 1;

  constructor(limit = 60) {
    this.limit = limit;
  }

  add(author, data = {}) {
    const { x, z, ry, y = 0, hour = 20 } = data;
    if (![x, z, ry, y, hour].every(Number.isFinite)) return null;
    const item = {
      id: this.#nextId++, by: author.id, name: author.name, look: cleanLook(author.look),
      x: clamp(x, -BOUND, EAST), y: clamp(y, 0, 6), z: clamp(z, -BOUND, BOUND), ry,
      pose: POSES.includes(data.pose) ? data.pose : 'idle', hour: clamp(Math.floor(hour), 0, 23),
      caption: clean(data.caption, 80), liked: new Set(), reported: new Set(),
    };
    this.#items.unshift(item);
    this.#items.length = Math.min(this.#items.length, this.limit);
    return this.#public(item);
  }

  like(id, who) {
    const item = this.#items.find((m) => m.id === id);
    if (!item || item.by === who || item.liked.has(who)) return null;
    item.liked.add(who);
    return this.#public(item);
  }

  report(id, who) {
    const item = this.#items.find((m) => m.id === id);
    if (!item) return;
    item.reported.add(who);
    if (item.reported.size >= 3) this.#items.splice(this.#items.indexOf(item), 1);
  }

  list() {
    return this.#items.map((m) => this.#public(m));
  }

  #public({ liked, reported, ...rest }) {
    return { ...rest, likes: liked.size };
  }
}
