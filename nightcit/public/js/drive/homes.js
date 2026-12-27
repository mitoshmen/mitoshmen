// Квартиры снаружи: чьи окна горят в домах, вход у подъезда, покупка, переезд и приглашения в гости
import * as THREE from 'three';
import { canvasTexture, label } from '../kit.js';
import { getJson } from '../patient.js';
import { HOMES, ROOM, SHOW, moveCost } from '../flat/rules.js';
import { DOOR, place } from '../flat/plan.js';
import { PLACES } from './places.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const half = [ROOM.w / 2, ROOM.d / 2], stand = place(...DOOR);

export function createHomes({ scene, send, note, own, coins, ready, go, route, enter, sound, open, close }) {
  let list = [], flats = null, own_ = null, invite = null, night = 0, wait = false, trip = null;
  const windows = new Map();
  getJson('almaty/flats.json').then((data) => {
    flats = data;
    show();
  }).catch(() => {});
  const mine = () => list.find((h) => h.id === own()) ?? null;
  const spot = (h) => flats?.[HOMES[h.jk]?.id]?.spots[h.n] ?? null;
  const title = (jk) => `ЖК «${PLACES[HOMES[jk].id]}»`;

  // ---------- горящее окно: комната видна с улицы ----------
  const rooms = new Map();
  function glimpse(set) { // что видно в окне: стены, шторы, лампа, телевизор, цветы
    const key = [10, 7, 1, 8].map((i) => set[i]).join();
    if (rooms.has(key)) return rooms.get(key);
    const [walls, lamp, tv, plant] = [10, 7, 1, 8].map((i) => set[i]);
    const map = canvasTexture(256, 128, (c) => {
      const base = ['#ffd9a0', '#ffcf90', '#c9cf98', '#d8c0a4', '#f0a878'][walls], grad = c.createRadialGradient(128, 34, 6, 128, 50, 150);
      grad.addColorStop(0, '#fff6dc');
      grad.addColorStop(0.35, base);
      grad.addColorStop(1, '#a8652c');
      c.fillStyle = grad;
      c.fillRect(0, 0, 256, 128);
      if (tv) {
        c.fillStyle = '#9fd0ff';
        c.fillRect(158, 52, 46, 27);
      }
      c.fillStyle = '#5a3a22';
      c.fillRect(52, 88, 78, 22); // диван
      c.fillRect(52, 76, 78, 14);
      if (lamp) {
        c.fillStyle = '#fffbe8';
        if (lamp === 3) c.fillRect(92, 18, 72, 5);
        else for (const [x, y] of lamp === 2 ? [[108, 20], [128, 30], [148, 22]] : [[128, 24]]) c.beginPath(), c.arc(x, y, 7, 0, 7), c.fill();
      }
      if (plant) {
        c.fillStyle = '#2f5a30';
        for (let i = 0; i < 9 + plant * 4; i++) c.beginPath(), c.ellipse(216 + Math.sin(i * 2.4) * 13, 74 - i * 3 + (i % 3) * 5, 9, 4, i, 0, 7), c.fill();
        c.fillRect(209, 96, 14, 14);
      }
      for (const x of [0, 226]) for (let i = 0; i < 5; i++) { // шторы
        c.fillStyle = i % 2 ? '#e9c794' : '#cfa266';
        c.fillRect(x + i * 6, 0, 6, 128);
      }
      c.fillStyle = '#2a2420'; // рамы
      for (const x of [0, 84, 168, 252]) c.fillRect(x, 0, 4, 128);
      c.fillRect(0, 0, 256, 3);
      c.fillRect(0, 125, 256, 3);
    });
    rooms.set(key, map);
    return map;
  }
  let halo = null;
  const soft = () => (halo ??= canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#ffcf8cc0');
    g.addColorStop(0.4, '#ffb45c40');
    g.addColorStop(1, '#ffa84000');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }));
  function show() {
    if (!flats) return;
    const alive = new Set();
    for (const h of list) {
      const s = spot(h);
      if (!s) continue;
      const [x, y, z, nx, nz, w, high] = s, key = `${h.jk}:${h.n}:${h.set}:${h.name}`;
      alive.add(h.id);
      let o = windows.get(h.id);
      if (o?.key !== key) {
        o?.root.removeFromParent();
        const root = new THREE.Group(), pane = new THREE.Mesh(new THREE.PlaneGeometry(w, high), new THREE.MeshBasicMaterial({ map: glimpse(h.set), polygonOffset: true, polygonOffsetFactor: -2 }));
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.6, high * 4.4), new THREE.MeshBasicMaterial({ map: soft(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        const tag = label(h.id === own() ? 'Ваше окно' : h.name, 1.5);
        glow.position.z = 0.25;
        tag.position.set(0, high + 0.9, 0.7);
        root.position.set(x + nx * 0.03, y, z + nz * 0.03);
        root.rotation.y = Math.atan2(nx, nz);
        root.add(pane, glow, tag);
        scene.add(root);
        windows.set(h.id, (o = { root, pane, glow, tag, key }));
      }
      o.lit = h.lit;
    }
    for (const [id, o] of windows) if (!alive.has(id)) {
      o.root.removeFromParent();
      windows.delete(id);
    }
    paint();
  }
  function paint() {
    for (const o of windows.values()) {
      o.pane.visible = o.lit;
      o.pane.material.color.setScalar(0.62 + night * 0.75);
      o.glow.visible = o.lit && night > 0.25;
      o.glow.material.opacity = night * 0.9;
    }
  }

  // ---------- подъезд ----------
  // door: true — это подъезд, а не заведение
  const doorAt = (p, walking) => {
    const at = findDoor(p, walking);
    return at && { ...at, door: true };
  };
  function findDoor(p, walking) {
    if (!flats) return null;
    const jk = HOMES.findIndex(({ id }) => {
      const f = flats[id];
      return Math.hypot(p.x - f.door[0], p.z - f.door[1]) < (walking ? 9 : 24) || (!walking && Math.hypot(p.x - f.road[0], p.z - f.road[1]) < 26);
    });
    if (jk < 0) return null;
    const me = mine(), open = list.filter((h) => h.jk === jk && h.open && h.id !== own());
    if (me?.jk === jk) return { title: 'Домой', about: `${title(jk)}, ${floorOf(me)} этаж`, home: me };
    if (open.length === 1) return { title: `В гости: ${open[0].name}`, about: title(jk), home: open[0] };
    return { title: title(jk), about: open.length ? `${open.length} открытые двери` : `квартира ${HOMES[jk].price} ₸`, jk };
  }
  const floorOf = (h) => spot(h)?.[7] ?? 5;
  const inside = (h) => ({
    id: 'flat', room: [ROOM.x - half[0], ROOM.z - half[1], ROOM.x + half[0], ROOM.z + half[1] + 0.6], at: [stand.x, stand.z], yaw: 0,
    title: h.of === 0 ? title(h.jk) : h.mine ? 'Вы дома' : `В гостях: ${h.name}`, about: h.of === 0 ? 'показная квартира, обстановка для примера' : `${title(h.jk)}, ${floorOf(h)} этаж`, flat: h,
  });
  const guest = (h) => inside({ ...h, of: h.id, mine: h.id === own(), own: own_, set: [...h.set] });
  const sample = (jk) => inside({ of: 0, jk, n: 0, set: [...SHOW], lit: true, mine: false, name: '' });
  // use — нажали «Войти»; far — сразу, без дороги: машина встаёт у дома
  function use(door) {
    if (door.home) enter(guest(door.home));
    else open(door.jk);
  }
  function jump(venue) {
    if (!ready()) return note('Сначала закончите дела на дороге: погоню, заказ или гонку', 4000);
    close();
    go(...flats[HOMES[venue.flat.jk].id].road);
    enter(venue);
  }

  // ---------- лист «Квартира» ----------
  function sheet(first = -1) {
    const me = mine(), guests = list.filter((h) => h.open && h.id !== own());
    $('flats-money').textContent = `${coins()} ₸`;
    $('flats-mine').hidden = !me;
    if (me) {
      $('flats-mine').replaceChildren(make('img', { src: `img/places/${HOMES[me.jk].id}.webp`, alt: '', width: 320, height: 200 }),
        make('div', {}, make('b', { textContent: 'Ваша квартира' }), make('span', { textContent: `${title(me.jk)}, ${floorOf(me)} этаж` }), make('small', { textContent: `Вещей: ${me.set.slice(0, 10).filter(Boolean).length} из 10. Свет ${me.lit ? 'горит' : 'погашен'}, дверь ${me.open ? 'открыта' : 'закрыта'}` })),
        make('div', { className: 'row' }, make('button', { type: 'button', className: 'main', textContent: 'Сразу домой', onclick: () => jump(guest(me)) }), make('button', { type: 'button', textContent: 'Поехать', onclick: () => way(me.jk) })));
    }
    $('flats-guests').hidden = !guests.length;
    $('flats-guests').replaceChildren(make('h3', { textContent: 'Двери открыты' }), ...guests.map((h) => make('div', { className: 'row' }, make('span', { textContent: `${h.name}, ${title(h.jk)}` }), make('button', { type: 'button', textContent: 'Зайти', onclick: () => jump(guest(h)) }))));
    const order = HOMES.map((_, i) => i).sort((a, b) => (b === first) - (a === first) || a - b);
    $('flats-list').replaceChildren(...order.map((jk) => {
      const cost = moveCost(me, jk), home = me?.jk === jk, buy = make('button', { type: 'button', className: 'main', textContent: home ? 'Вы здесь живёте' : cost < 0 ? `Переехать, вернём ${-cost} ₸` : `${me ? 'Переехать' : 'Купить'} за ${cost} ₸`, disabled: home });
      buy.onclick = () => {
        if (wait) return;
        if (coins() < cost) return note(`Не хватает ${cost - coins()} ₸. Заработайте в такси, доставке или на гонках`, 4500);
        if (buy.dataset.sure !== '1') { // второе нажатие подтверждает
          for (const b of $('flats-list').querySelectorAll('[data-sure]')) delete b.dataset.sure;
          buy.dataset.sure = '1';
          buy.textContent = 'Точно? Нажмите ещё раз';
          return setTimeout(() => buy.isConnected && buy.dataset.sure && sheet(first), 3500);
        }
        wait = true;
        delete buy.dataset.sure;
        buy.textContent = 'Оформляем…';
        send({ t: 'flat', do: 'buy', jk });
        setTimeout(() => (wait = false), 4000);
      };
      return make('article', {}, make('img', { src: `img/places/${HOMES[jk].id}.webp`, alt: '', loading: 'lazy', width: 320, height: 200 }), make('b', { textContent: title(jk) }),
        make('small', { textContent: `Квартира ${HOMES[jk].price} ₸` }), buy,
        make('div', { className: 'row' }, make('button', { type: 'button', textContent: 'Посмотреть', onclick: () => jump(sample(jk)) }), make('button', { type: 'button', textContent: 'Дорога', onclick: () => way(jk) })));
    }));
  }
  function way(jk) {
    close();
    const [x, z] = flats[HOMES[jk].id].road;
    route({ x, z, title: title(jk), id: HOMES[jk].id });
  }
  // ---------- приглашение: своя карточка, чтобы не мешать гонкам ----------
  const shut = () => {
    invite = null;
    $('d-guest').hidden = true;
  };
  $('guest-no').onclick = shut;
  $('guest-yes').onclick = () => {
    const h = list.find((o) => o.id === invite);
    shut();
    if (h?.open) jump(guest(h));
    else note('Дверь уже закрыли');
  };

  return {
    sheet, use, doorAt, jump,
    get mine() { return mine(); },
    set(all) {
      list = all;
      show();
      if (!$('flats').hidden) sheet();
    },
    // ответы сервера, которые касаются улицы
    answer(m) {
      if (m.own) own_ = m.own;
      if (m.do === 'call') {
        const h = list.find((o) => o.id === m.of);
        if (!h) return;
        invite = m.of;
        $('guest-title').textContent = `${m.name} зовёт в гости`;
        $('guest-text').textContent = `${title(h.jk)}, ${floorOf(h)} этаж`;
        $('d-guest').hidden = false;
        sound.order();
        clearTimeout(trip);
        trip = setTimeout(shut, 25000);
      }
      if (m.do !== 'buy') return;
      wait = false;
      if (m.error) note(m.error, 4000);
      else {
        note(`${title(m.jk)}: квартира ваша! Заходите и обставляйте`, 5000);
      }
      if (!$('flats').hidden) sheet();
    },
    frame(p, dark) {
      if (Math.abs(dark - night) > 0.02) {
        night = dark;
        paint();
      }
      for (const o of windows.values()) {
        const far = Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z);
        o.root.visible = far < 900;
        o.tag.visible = far < 170;
      }
    },
  };
}
