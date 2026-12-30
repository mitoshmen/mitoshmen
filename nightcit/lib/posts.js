// «Сурет»: посты с фотографией. Фото не загружают: пост помнит место, машину и подпись,
// а картинку собирает телефон зрителя из снимков самой игры. Чужое фото сюда не попадёт.
import { existsSync } from 'node:fs';
import { isCar } from '../public/js/drive/physics.js';

const clean = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const isPlace = (id) => typeof id === 'string' && /^[a-z0-9_]{2,24}$/.test(id) && existsSync(new URL(`../public/img/places/${id}.webp`, import.meta.url));

export class Posts {
  #items = [];
  #nextId = 1;

  constructor(limit = 80) {
    this.limit = limit;
  }

  add(author, { place, car, text, tone } = {}) {
    if (!isPlace(place)) return null;
    const item = {
      id: this.#nextId++, by: author.id, name: author.name, place, car: isCar(car) ? car : null, tone: Number.isInteger(tone) ? tone & 3 : 0,
      text: clean(text, 120), at: Date.now(), liked: new Set(), reported: new Set(),
    };
    this.#items.unshift(item);
    this.#items.length = Math.min(this.#items.length, this.limit);
    return item;
  }

  like(id, who) {
    const item = this.#items.find((m) => m.id === id);
    if (!item || item.by === who || item.liked.has(who)) return null;
    item.liked.add(who);
    return item;
  }

  report(id, who) {
    const item = this.#items.find((m) => m.id === id);
    if (!item || item.by === who) return;
    item.reported.add(who);
    if (item.reported.size >= 3) this.#items.splice(this.#items.indexOf(item), 1);
  }

  // список для одного зрителя: свои лайки и свои посты он видит отмеченными
  list(who) {
    return this.#items.map(({ liked, reported, ...m }) => ({ ...m, likes: liked.size, mine: m.by === who, liked: liked.has(who) }));
  }
}
