// Рынок: объявления игроков, срочный выкуп и аукцион. Правила и цены — public/js/bazaar.js.
// Вещь остаётся у продавца, пока её не купят; вышел из игры — объявление снято.
import { collect, income, refund, tg } from '../public/js/money.js';
import { AUCTION, LOT_PLATES, NAMES, OWN, TYPES, fair, has, local, quick, step, worth } from '../public/js/bazaar.js';
import { SPOTS, furnishedAt } from '../public/js/flat/rules.js';
import { parsePlate, platePrice } from '../public/js/drive/plates.js';

const lack = (p, sum) => (p.coins < sum ? { error: `Не хватает ${tg(sum - p.coins)}` } : null);

const athome = (p) => p.at === p.id || p.at === -p.id; // сидит у себя в квартире

export class Market {
  ads = []; // { id, type, what, price, seller, name, number, at }
  queue = []; // лоты игроков ждут очереди: { type, what, seller, name }
  lot = null;
  #n = 0;
  #rest = 0;

  // room — город с игроками; say(id, why) — разослать кошелёк, tell(id, m) — сообщить, changed() — перерисовать у всех, кто смотрит
  constructor(room, { paid = () => {}, tell = () => {}, moved = () => {}, changed = () => {}, random = Math.random } = {}) {
    Object.assign(this, { room, paid, tell, moved, changed, random });
  }
  #who(id) { return this.room.players.get(id); }

  // всё, что видно в этом городе. Чужие объявления — от людей, которые сейчас в игре
  list(p, now = Date.now()) {
    this.ads = this.ads.filter((a) => this.#who(a.seller) && has(this.#who(a.seller), a.type, a.what));
    const mine = this.ads.filter((a) => a.seller === p.id), others = this.ads.filter((a) => a.seller !== p.id).map(({ seller, ...a }) => a);
    return { own: { cars: p.cars, jk: p.flat.jk, biz: p.biz[0] }, mine, list: [...others.reverse(), ...local(p.town, now).filter((a) => !this.#sold.has(`${p.town}${a.id}`))], lot: this.show(), queue: this.queue.length };
  }
  #sold = new Set(); // эти объявления жителей уже купили

  // ---------- передать вещь ----------
  #take(p, type, what, now) {
    if (type === 'car') p.cars = p.cars.filter((k) => k !== what);
    else if (type === 'home') p.flat = { ...p.flat, jk: -1, n: 0 };
    else {
      if (income(p.biz, now)) collect(p, now); // касса остаётся прежнему хозяину
      const mask = p.biz[0] & ~(1 << what);
      p.biz = mask ? [mask, now] : [0, 0];
    }
  }
  // можно ли этому игроку такая вещь
  #wants(p, type, what) {
    if (has(p, type, what)) return { error: { car: 'Такая машина у вас уже есть', home: 'Вы уже живёте здесь', biz: 'Такой бизнес у вас уже есть' }[type] };
    return null;
  }
  #give(p, type, what, now) {
    if (type === 'car') p.cars = [...p.cars, what];
    else if (type === 'home') {
      const busy = new Set([...this.room.players.values()].filter((q) => q !== p && q.flat.jk === what).map((q) => q.flat.n)), n = Array.from({ length: SPOTS }, (_, i) => i).find((i) => !busy.has(i)) ?? 0;
      p.flat = furnishedAt(p.flat, what, n);
    } else {
      if (income(p.biz, now)) collect(p, now);
      p.biz = [p.biz[0] | (1 << what), now];
    }
  }
  // прежнее жильё уходит в зачёт по цене срочного выкупа, но денег сверх цены не дают
  cost(p, type, price) {
    return type === 'home' && p.flat.jk >= 0 ? Math.max(0, price - quick('home', p.flat.jk)) : price;
  }

  // ---------- объявления ----------
  sell(id, { type, what, price, now = Date.now() }) {
    const p = this.#who(id);
    if (!p || !TYPES.includes(type) || !has(p, type, what)) return { error: 'Это не ваше' };
    if (type === 'home' && athome(p)) return { error: 'Сначала выйдите из квартиры' };
    if (!fair(type, what, price)) return { error: `Цена от ${tg(worth(type, what) * 0.5)} до ${tg(worth(type, what) * 1.5)}` };
    if (this.ads.some((a) => a.seller === id && a.type === type && a.what === what)) return { error: 'Объявление уже висит' };
    if (this.#onSale(id, type, what)) return { error: 'Эта вещь уже на аукционе' };
    if (this.ads.filter((a) => a.seller === id).length >= OWN) return { error: `Не больше ${OWN} объявлений сразу` };
    this.ads.push({ id: `p${++this.#n}`, type, what, price, seller: id, name: p.name, number: p.sim?.[1] ?? null, town: p.town, at: now });
    this.changed();
    return { ok: true };
  }
  drop(id, ad) {
    this.ads = this.ads.filter((a) => a.id !== ad || a.seller !== id);
    this.changed();
    return { ok: true };
  }
  fast(id, { type, what, now = Date.now() }) {
    const p = this.#who(id);
    if (!p || !TYPES.includes(type) || !has(p, type, what)) return { error: 'Это не ваше' };
    if (type === 'home' && athome(p)) return { error: 'Сначала выйдите из квартиры' };
    if (this.#onSale(id, type, what)) return { error: 'Эта вещь уже на аукционе' };
    this.#take(p, type, what, now);
    if (type === 'home') this.moved(id);
    const sum = quick(type, what);
    refund(p, sum);
    this.ads = this.ads.filter((a) => a.seller !== id || a.type !== type || a.what !== what);
    this.changed();
    return { sum };
  }
  buy(id, ad, now = Date.now()) {
    const p = this.#who(id);
    if (!p) return { error: 'Сначала войдите в город' };
    const own = this.ads.find((a) => a.id === ad), a = own ?? local(p.town, now).find((o) => o.id === ad && !this.#sold.has(`${p.town}${o.id}`)), from = own && this.#who(own.seller);
    if (!a || (own && (!from || !has(from, a.type, a.what)))) return { error: 'Уже продано' };
    if (from === p) return { error: 'Это ваше объявление' };
    if (a.type === 'home' && athome(p)) return { error: 'Сначала выйдите из квартиры' };
    const sum = this.cost(p, a.type, a.price), bad = this.#wants(p, a.type, a.what) ?? lack(p, sum);
    if (bad) return bad;
    if (from) {
      this.#take(from, a.type, a.what, now);
      refund(from, a.price);
      if (a.type === 'home') this.moved(from.id);
      this.ads = this.ads.filter((o) => o !== own);
      this.paid(from.id, 'Продажа по объявлению');
      this.tell(from.id, { do: 'sold', type: a.type, what: a.what, sum: a.price, name: p.name });
    } else {
      this.#sold.add(`${p.town}${a.id}`);
      if (this.#sold.size > 3000) this.#sold.clear();
    }
    p.coins -= sum;
    this.#give(p, a.type, a.what, now);
    if (a.type === 'home') this.moved(p.id);
    this.changed();
    return { price: sum, type: a.type, what: a.what };
  }

  // ---------- аукцион: один зал на всех ----------
  #onSale(id, type, what) {
    return [this.lot, ...this.queue].some((l) => l && l.seller === id && l.type === type && l.what === what);
  }
  put(id, { type, what }) {
    const p = this.#who(id);
    if (!p || !['car', 'biz'].includes(type) || !has(p, type, what)) return { error: 'На аукцион берут свои машины и бизнес' };
    if (this.#onSale(id, type, what)) return { error: 'Уже в очереди' };
    if (this.queue.filter((l) => l.seller === id).length >= 2) return { error: 'Не больше двух лотов в очереди' };
    this.ads = this.ads.filter((a) => a.seller !== id || a.type !== type || a.what !== what);
    this.queue.push({ type, what, seller: id, name: p.name });
    this.changed();
    return { ok: true, turn: this.queue.length };
  }
  #next(now) {
    let l = null;
    while (this.queue.length && !l) {
      const q = this.queue.shift(), p = this.#who(q.seller);
      if (p && has(p, q.type, q.what)) l = q;
    }
    if (!l) {
      const r = this.random();
      if (r < 0.25) {
        const text = `${LOT_PLATES[Math.floor(this.random() * LOT_PLATES.length)]} 02`;
        if ([...this.room.players.values()].every((p) => p.plate !== text)) l = { type: 'plate', what: text };
      }
      if (!l) {
        const all = local('almaty', now + Math.floor(this.random() * 40) * 86400e3).filter((a) => (r > 0.8 ? a.type === 'biz' : a.type === 'car')), { type, what } = all[Math.floor(this.random() * all.length)];
        l = { type, what };
      }
    }
    const full = this.full(l);
    // жители торгуются до своего потолка: чаще до 70–95 % цены
    this.lot = { ...l, id: ++this.#n, full, price: Math.round((full * AUCTION.start) / 1000) * 1000, top: 0, leader: '', bids: 0, ends: now + AUCTION.long * 1000, most: full * (0.62 + this.random() * 0.36), next: now + 6000 };
    this.changed(true);
  }
  full(l) { return l.type === 'plate' ? platePrice(parsePlate(l.what)) : worth(l.type, l.what); }
  show() {
    if (!this.lot) return null;
    const { id, type, what, full, price, top, leader, bids, ends, name, seller } = this.lot;
    return { id, type, what, full, price, top, leader, bids, left: Math.max(0, ends - Date.now()), name, seller, step: step(price) };
  }
  bid(id, lot, now = Date.now()) {
    const p = this.#who(id), l = this.lot;
    if (!p || !l || l.id !== lot || now > l.ends) return { error: 'Торги уже закончились' };
    if (l.seller === id) return { error: 'Это ваш лот' };
    if (l.top === id) return { error: 'Ваша ставка и так первая' };
    const sum = l.bids ? l.price + step(l.price) : l.price, bad = (l.type === 'plate' ? null : this.#wants(p, l.type, l.what)) ?? lack(p, sum);
    if (bad) return bad;
    this.#raise(l, sum, id, p.name, now);
    return { ok: true, sum };
  }
  #raise(l, sum, id, name, now) {
    const old = l.top;
    Object.assign(l, { price: sum, top: id, leader: name, bids: l.bids + 1, next: now + 3000 + this.random() * 7000 });
    if (l.ends - now < AUCTION.late * 1000) l.ends = now + AUCTION.late * 1000; // ставка в последнюю секунду — ещё немного времени
    if (old && old !== id) this.tell(old, { do: 'beaten', sum, name });
    this.changed(true);
  }
  // раз в секунду. open — кто-нибудь смотрит торги
  tick(open, now = Date.now()) {
    const l = this.lot;
    if (!l) {
      if ((open || this.queue.length) && now >= this.#rest) this.#next(now);
      return;
    }
    if (now < l.ends) {
      const sum = l.bids ? l.price + step(l.price) : l.price;
      if (now >= l.next && l.ends - now > 2500 && sum <= l.most) this.#raise(l, sum, 0, NAMES[Math.floor(this.random() * NAMES.length)], now);
      return;
    }
    this.lot = null;
    this.#rest = now + AUCTION.pause * 1000;
    this.#close(l, now);
    this.changed(true);
  }
  #close(l, now) {
    const from = l.seller ? this.#who(l.seller) : null, p = l.top ? this.#who(l.top) : null;
    if (l.seller && (!from || !has(from, l.type, l.what))) return;
    if (!l.bids) return from && this.tell(from.id, { do: 'unsold', type: l.type, what: l.what });
    if (l.top && (!p || p.coins < l.price || (l.type !== 'plate' && this.#wants(p, l.type, l.what)))) { // денег уже нет — лот снят
      if (p) this.tell(p.id, { do: 'broke' });
      return from && this.tell(from.id, { do: 'unsold', type: l.type, what: l.what });
    }
    if (l.type === 'plate') {
      if (!p) return;
      if ([...this.room.players.values()].some((q) => q.plate === l.what)) return this.tell(p.id, { do: 'broke' });
      p.coins -= l.price;
      p.plate = l.what;
    } else {
      if (from) {
        this.#take(from, l.type, l.what, now);
        refund(from, l.price);
        this.paid(from.id, 'Продажа на аукционе');
        this.tell(from.id, { do: 'sold', type: l.type, what: l.what, sum: l.price, name: l.leader });
      }
      if (p) p.coins -= l.price, this.#give(p, l.type, l.what, now);
    }
    if (p) {
      this.paid(p.id, 'Аукцион');
      this.tell(p.id, { do: 'won', type: l.type, what: l.what, sum: l.price });
    }
  }
}
