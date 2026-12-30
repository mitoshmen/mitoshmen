// Квартира изнутри: комната из Blender, мебель хозяина, настоящий вид из окна, свет и примерка вещей.
// Модель — tools/build_flat.py, правила и цены — rules.js, расстановка — plan.js, виды из окон сняты в самой игре.
import { tg } from '../money.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { reflections } from '../props.js';
import { EMPTY, HOMES, ROOM, SLOTS, classOfHome, owns, priceOf } from './rules.js';
import { DOOR, EYES, SCALE, busy, layout, nearThing, place } from './plan.js';
import { master } from '../volume.js';
import { TONES, openings, shine, surface } from './surface.js';

const $ = (id) => document.getElementById(id);
const SHINY = /^(steel|steel_black|gold|chrome|gloss_white|lacquer|marble|marble_black|marble_vein|water|glass|glass_smoke|leather|leather_dark|screen|apple|tea)$/;
const FLOORS = ['laminate', 'oak', 'concrete', 'marble'], TILE = [2.4, 1.2, 3, 1.2]; // сколько метров на картинку
// части public/img/flat/photos.webp: слева, снизу, ширина, высота
const PHOTOS = [[0, 0.5, 0.5, 0.5], [0, 0, 0.5, 0.5], [0.5, 0, 0.25, 1], [0.75, 0.5, 0.25, 0.5], [0.75, 0, 0.25, 0.5]];
const LAMP = /^glow_(warm|white|led)$/;
// как сдаёт застройщик: [обои или краска, пол, его цвет], насколько ниже висит свет
const FINISH = [[0xefe6d6, 0, 0xc4ae94], [0xf0efec, 0, 0xd6ccc0], [0xd3d2d0, 1, 0xb0a498], [0xe9edf6, 3, 0xffffff], [0xf2ecdf, 1, 0xdcd0c4], [0xf3f0e6, 3, 0xf6eedc]], LOWER = [-0.3, 0, 0, 0, 0, 0];
export const ROOMS = [ROOM.x - ROOM.w / 2, ROOM.z - ROOM.d / 2, ROOM.x + ROOM.w / 2, ROOM.z + ROOM.d / 2];

export function createFlat({ scene, camera, world, self, send, note, wallet, refit }) {
  let cls = 1;
  const root = new THREE.Group(), looks = new Map(), glows = [], shiny = [], kit = new Map(), images = new Map(), lights = [];
  root.position.set(ROOM.x, 0, ROOM.z);
  root.visible = false;
  let loading = null, plan = layout(EMPTY), set = [...EMPTY], host = null, open = false, lit = true, glow = 1, day = 1, shown = [], shades = [], wall, floor, tv, pane;
  let trial = null, tab = 0, wait = false;

  // ---------- материалы ----------
  const texture = (file, repeat = true) => {
    if (!images.has(file)) {
      const map = new THREE.TextureLoader().load(`img/flat/${file}`);
      map.colorSpace = THREE.SRGBColorSpace;
      if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 4;
      images.set(file, map);
    }
    return images.get(file);
  };
  function look(m) {
    if (looks.has(m.name)) return looks.get(m.name);
    let out;
    if (m.name.startsWith('glow_')) {
      out = new THREE.MeshLambertMaterial({ color: 0x000000, emissive: m.color });
      glows.push({ out, lamp: LAMP.test(m.name), full: { glow_fire: 1.25, glow_screen: 0.9 }[m.name] ?? 1.15 });
    } else if (m.name === 'screen_tv') {
      out = tv = new THREE.MeshBasicMaterial({ map: texture('../start.webp', false) });
    } else if (m.name.startsWith('photo_')) {
      out = new THREE.MeshLambertMaterial({ map: texture('photos.webp', false) });
    } else if (SHINY.test(m.name)) {
      out = m.clone();
      Object.assign(out, { envMap: reflections, envMapIntensity: m.name.startsWith('glass') ? 0.22 : /white|^marble/.test(m.name) ? 0.4 : 0.75, vertexColors: true });
      if (TONES[m.name]) out.color.setHex(TONES[m.name]);
      shiny.push({ out, full: out.envMapIntensity });
      if (/^(steel|gold|chrome)/.test(m.name)) out.roughness = Math.max(out.roughness, 0.24);
      if (m.transparent) Object.assign(out, { depthWrite: false, side: THREE.DoubleSide });
    } else {
      out = new THREE.MeshLambertMaterial({ color: m.color, vertexColors: true, side: THREE.DoubleSide, transparent: m.transparent, opacity: m.opacity, depthWrite: !m.transparent });
      if (TONES[m.name]) out.color.setHex(TONES[m.name]);
      if (m.name === 'wall') wall = out;
      else if (m.name === 'floor') floor = out;
      if (!m.transparent) surface(out, m.name);
    }
    out.name = m.name;
    looks.set(m.name, out);
    return out;
  }
  // картинка во весь экран телевизора: он висит на стене справа от окна
  function picture(geo) {
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox, { position } = geo.attributes, uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) uv.set([(position.getZ(i) - min.z) / (max.z - min.z), (position.getY(i) - min.y) / (max.y - min.y)], i * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  // снимок в раме: своя часть общей картинки; ширина — вдоль стены
  function framed(geo, [left, low, wide, high]) {
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox, { position, normal } = geo.attributes, side = Math.abs(normal.getX(0)) > 0.5, uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      const u = side ? (position.getZ(i) - min.z) / (max.z - min.z) : (position.getX(i) - min.x) / (max.x - min.x), back = side ? normal.getX(0) > 0 : normal.getZ(0) < 0;
      uv.set([left + wide * (back ? 1 - u : u), low + (high * (position.getY(i) - min.y)) / (max.y - min.y)], i * 2);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  // развёртка пола и стен по месту: пол сверху, стены — вдоль себя и вверх
  function unwrap(mesh) {
    if (mesh.material === tv) return picture(mesh.geometry);
    const { position, normal } = mesh.geometry.attributes, uv = new Float32Array(position.count * 2), p = new THREE.Vector3(), n = new THREE.Vector3();
    mesh.updateMatrixWorld();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(root.position).divideScalar(SCALE);
      n.fromBufferAttribute(normal, i);
      uv.set(mesh.material.name === 'floor' ? [p.x, p.z] : [Math.abs(n.x) > 0.5 ? p.z : p.x, p.y], i * 2);
    }
    mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  // ---------- вид из окна: снят из этой же квартиры днём и ночью, ночь плавно сменяет день ----------
  function windowView() {
    pane = new THREE.ShaderMaterial({
      uniforms: { sun: { value: null }, moon: { value: null }, day: { value: 1 } }, fog: false,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D sun, moon; uniform float day; varying vec2 at;
void main() {
  // за краем снимка город продолжается отражением
  vec2 p = vec2(1.0 - abs(1.0 - abs(at.x)), clamp(at.y, 0.004, 0.996));
  vec3 a = texture2D(sun, p).rgb, b = texture2D(moon, p).rgb, evening = a * vec3(0.72, 0.5, 0.52);
  vec3 c = day > 0.5 ? mix(evening + b * 0.5, a, day * 2.0 - 1.0) : mix(b, evening + b * 0.5, day * 2.0);
  gl_FragColor = vec4(c, 1.0);
}`,
    });
    // снимок шириной 120°: на 40 метрах это стена 138 × 52; по краям она загибается к дому
    const far = 40, half = Math.tan(Math.PI / 3) * far, high = half * 2 * (768 / 2048), geo = new THREE.BufferGeometry();
    const xs = [-half - 60, -half, half, half + 60], zs = [-far + 52, -far, -far, -far + 52], us = [-0.42, 0, 1, 1.42];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xs.flatMap((x, i) => [x, 2 - high / 2, zs[i], x, 2 + high / 2, zs[i]]), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(us.flatMap((u) => [u, 0, u, 1]), 2));
    geo.setIndex([0, 2, 1, 2, 3, 1, 2, 4, 3, 4, 5, 3, 4, 6, 5, 6, 7, 5]);
    const m = new THREE.Mesh(geo, pane);
    m.frustumCulled = false;
    root.add(m);
    // выше и ниже снимка — небо и снег
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(Math.PI / 2), (pane.lid = new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide })));
    lid.position.y = 2 + high / 2;
    root.add(lid);
    const snow = new THREE.Mesh(new THREE.PlaneGeometry(400, 40).rotateX(-Math.PI / 2), (pane.snow = new THREE.MeshBasicMaterial({ fog: false })));
    snow.position.set(0, 2 - high / 2, -28);
    root.add(snow);
  }
  function outlook(id) {
    for (const [key, name] of [['sun', 'day'], ['moon', 'night']]) {
      const file = `view/${id}-${name}.webp`, fresh = !images.has(file), map = texture(file, false);
      if (fresh) map.colorSpace = THREE.NoColorSpace; // шейдер пишет цвет на экран как есть
      pane.uniforms[key].value = map;
    }
  }

  // ---------- мягкие тени под мебелью ----------
  const shade = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 box; varying vec2 p; varying vec2 half_; void main() { p = box.xy; half_ = box.zw; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; varying vec2 half_; void main() { vec2 d = abs(p) - half_ + 0.1; float far = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); gl_FragColor = vec4(0.03, 0.025, 0.04, 0.5 * (1.0 - smoothstep(-0.12, 0.42, far))); }',
  });
  function shadows() {
    const pos = [], box = [], index = [];
    for (const [x1, y1, x2, y2, h] of plan.solids) {
      if (h < 0.1) continue;
      const a = (x2 - x1) / 2, b = (y2 - y1) / 2, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, m = 0.42, n = pos.length / 3;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const u = s * (a + m), v = t * (b + m);
        pos.push((cx + u) * SCALE, 0.055, -(cy + v) * SCALE);
        box.push(u, v, a, b);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('box', new THREE.Float32BufferAttribute(box, 4));
    geo.setIndex(index);
    shades[0]?.geometry.dispose();
    shades[0]?.removeFromParent();
    root.add((shades = [new THREE.Mesh(geo, shade)])[0]);
  }

  // ---------- загрузка ----------
  const load = () => (loading ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/flat.glb').then(({ scene: file }) => {
    const inner = new THREE.Group();
    inner.scale.setScalar(SCALE);
    root.add(inner);
    scene.add(root);
    file.updateMatrixWorld();
    for (const node of [...file.children]) {
      kit.set(node.name, node);
      node.visible = node.name === 'room';
      inner.add(node);
      node.traverse((o) => {
        if (!o.isMesh) return;
        const photo = o.material.name.match(/^photo_(\d)/)?.[1];
        o.material = look(o.material);
        if (photo) framed(o.geometry, PHOTOS[photo]);
        if (/^(wall|floor|screen_tv)$/.test(o.material.name)) unwrap(o);
        if (o.material.transparent) o.renderOrder = 2;
      });
    }
    windowView();
    // тёплые лампы: гостиная, стол и кухня, спальня
    for (const [x, y, z, power] of [[2.6, 1.9, 1.95, 15], [2.4, -1.5, 1.95, 13], [-3.9, 1.5, 1.95, 11]]) {
      const p = new THREE.PointLight(0xffe3c4, power, 17, 1.35);
      p.position.set(x * SCALE, z * SCALE, -y * SCALE);
      root.add(p);
      lights.push({ p, power });
    }
  }).catch((e) => {
    loading = null;
    throw e;
  }));

  // ---------- обстановка ----------
  function furnish(next) {
    set = [...next];
    for (const node of shown) node.visible = false;
    shown = set.map((item, slot) => kit.get(`${SLOTS[slot].id}_${item}`)).filter(Boolean);
    for (const node of shown) node.visible = true;
    for (const part of ['shell', 'trim']) {
      shown.push(kit.get(`${part}_${cls}`));
      shown.at(-1).visible = true;
    }
    const hung = kit.get(`lamp_${set[7]}`);
    hung.position.y = (hung.userData.y ??= hung.position.y) + LOWER[cls];
    plan = layout(set, cls);
    shadows();
    const paint = set[10], [plain, base, tone] = FINISH[cls], ground = set[11] || base;
    wall.map = texture(paint === 4 ? 'brick.jpg' : 'plaster.jpg');
    wall.map.repeat.setScalar(paint === 4 ? 1 / 1.6 : 1 / 2);
    wall.color.setHex(paint === 4 ? 0xffffff : SLOTS[10].items[paint][2] ?? plain);
    floor.map = texture(`${FLOORS[ground]}.jpg`);
    floor.map.repeat.setScalar(1 / TILE[ground]);
    floor.map.rotation = ground === 1 ? Math.PI / 4 : 0;
    floor.color.setHex(set[11] ? 0xffffff : tone);
    wall.needsUpdate = floor.needsUpdate = true;
    openings(cls, ground);
  }
  // сильнее ламп мебель днём освещает окно: общий свет города внутри приглушён
  function light() {
    for (const { p, power } of lights) p.intensity = power * glow * (0.55 + 0.45 * (1 - day));
    for (const g of glows) g.out.emissiveIntensity = g.lamp ? 0.03 + g.full * glow : g.full;
    for (const s of shiny) s.out.envMapIntensity = s.full * (0.12 + 0.3 * day + 0.6 * glow); // в темноте лак не светится
    world.dim((0.62 + 0.34 * day) * (0.42 + 0.58 * glow), 0.12);
    pane.uniforms.day.value = day;
    shine(day, glow);
    pane.snow.color.setRGB(0.05 + 0.6 * day, 0.055 + 0.64 * day, 0.1 + 0.68 * day);
    pane.lid.color.setRGB(0.02 + 0.3 * day, 0.03 + 0.5 * day, 0.1 + 0.85 * day);
  }

  // ---------- вход и выход ----------
  // flat = { of, name, jk, set, lit, mine }
  async function enter(flat) {
    await load();
    host = flat;
    lit = flat.lit;
    glow = lit ? 1 : 0;
    outlook(HOMES[flat.jk].id);
    cls = classOfHome(flat.jk);
    furnish(flat.set);
    if (!open) {
      open = true;
      root.visible = true;
      world.away(root.position, [ROOMS[0] - 1, ROOMS[1] - 0.6, ROOMS[2] + 1, ROOMS[3] + 4]);
    }
    const at = place(...DOOR);
    Object.assign(self, { x: at.x, z: at.z, y: 0, ry: Math.PI, sit: false });
    buttons();
  }
  function leave() {
    if (!open) return;
    fitting(false);
    open = false;
    host = null;
    root.visible = false;
    world.away(null);
    world.dim(1, 1);
    buttons();
  }
  // хозяин что-то переставил или выключил свет
  function refresh(list) {
    if (!open || !host?.of || host.of < 0) return;
    const now = list.find((h) => h.id === host.of);
    if (!now) return;
    Object.assign(host, now);
    lit = now.lit;
    if (!trial) furnish(now.set);
    buttons();
  }
  function buttons() {
    const mine = open && host?.mine;
    document.body.classList.toggle('at-home', open);
    for (const id of ['flat-fit', 'flat-lamp', 'flat-door', 'flat-call']) $(id).hidden = !mine;
    if (!mine) return;
    $('flat-lamp').textContent = lit ? '💡 Погасить свет' : '💡 Зажечь свет';
    $('flat-door').textContent = host.open ? '🔓 Дверь открыта' : '🔒 Дверь закрыта';
  }
  $('flat-lamp').onclick = () => send({ t: 'flat', do: 'lamp', on: !lit });
  $('flat-door').onclick = () => {
    send({ t: 'flat', do: 'door', on: !host.open });
    note(host.open ? 'Дверь закрыта, гости вышли' : 'Дверь открыта: друзья могут зайти сами');
  };
  $('flat-call').onclick = () => send({ t: 'flat', do: 'call' });

  // ---------- примерка: сначала смотрим, потом покупаем ----------
  function fitting(on) {
    if (on === !!trial) return;
    trial = on ? [...host.set] : null;
    $('fit').hidden = !on;
    document.body.classList.toggle('fitting', on);
    if (on) tabs(), items();
    else {
      if (open) furnish(host.set);
      camera.clearViewOffset();
      refit();
    }
  }
  function tabs() {
    $('fit-tabs').replaceChildren(...SLOTS.map((s, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', role: 'tab', textContent: s.title });
      b.ariaSelected = String(i === tab);
      b.onclick = () => {
        trial = [...host.set]; // непокупленное возвращается в магазин
        furnish(trial);
        tab = i;
        for (const x of $('fit-tabs').children) x.ariaSelected = String(x === b);
        b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        items();
      };
      return b;
    }));
  }
  function items() {
    const slot = SLOTS[tab];
    $('fit-items').replaceChildren(...slot.items.map(([title, price, paint], i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio' }), mine = owns(host.own, tab, i);
      b.ariaChecked = String(trial[tab] === i);
      if (tab < 10 && (i || slot.id === 'lamp')) b.append(Object.assign(document.createElement('img'), { src: `img/flat/${slot.id}-${i}.webp`, alt: '', width: 72, height: 72 }));
      else if (tab >= 10) {
        const dot = document.createElement('i');
        if (slot.id === 'floor' || i === 4) dot.style.background = `center / 200% url(img/flat/${slot.id === 'floor' ? FLOORS[i] : 'brick'}.jpg)`;
        else dot.style.background = `#${(paint ?? 0xf2efe8).toString(16).padStart(6, '0')}`;
        b.append(dot);
      }
      b.append(title);
      if (i) b.append(Object.assign(document.createElement('small'), { textContent: mine ? 'Ваше' : `${tg(price)}`, className: mine ? 'mine' : '' }));
      b.onclick = () => {
        trial[tab] = i;
        furnish(trial);
        if (owns(host.own, tab, i)) send({ t: 'flat', do: 'item', slot: tab, item: i });
        items();
      };
      return b;
    }));
    foot();
  }
  function foot() {
    const item = trial[tab], mine = owns(host.own, tab, item);
    $('fit-money').textContent = `${tg(wallet())}`;
    $('fit-buy').hidden = mine;
    if (!mine) $('fit-buy').textContent = wait ? 'Покупаем…' : `Купить «${SLOTS[tab].items[item][0]}» за ${tg(priceOf(tab, item))}`;
  }
  $('flat-fit').onclick = () => fitting(true);
  $('fit-close').onclick = () => fitting(false);
  $('fit-buy').onclick = () => {
    if (wait) return;
    const price = priceOf(tab, trial[tab]);
    if (wallet() < price) return note(`Не хватает ${tg(price - wallet())}. Заработайте в такси, доставке или на гонках`, 4500);
    wait = true;
    foot();
    send({ t: 'flat', do: 'item', slot: tab, item: trial[tab] });
    setTimeout(() => {
      wait = false;
      if (trial) foot();
    }, 4000);
  };
  function answer(m) {
    if (m.do !== 'item') return;
    wait = false;
    if (host?.mine && m.own) host.own = m.own;
    if (m.error) note(m.error, 4000);
    else {
      if (host?.mine) host.set[m.slot] = m.item;
      if (m.price) note(`«${SLOTS[m.slot].items[m.item][0]}» теперь ваше`);
    }
    if (trial) items();
  }

  // камера примерки: вещь в свободной от панели части экрана
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), put = ([x, y, z], out) => out.set(ROOM.x + x * SCALE, z * SCALE, ROOM.z - y * SCALE);
  let was = null;
  function stage(dt) {
    const [from, to] = EYES[SLOTS[tab].id], k = was ? 1 - Math.exp(-dt * 5) : 1, tall = innerHeight > innerWidth, panel = $('fit').getBoundingClientRect();
    was ??= { eye: new THREE.Vector3(), aim: new THREE.Vector3() };
    was.eye.lerp(put(from, eye), k);
    was.aim.lerp(put(to, aim), k);
    camera.position.copy(was.eye);
    camera.lookAt(was.aim);
    if (tall) camera.setViewOffset(innerWidth, innerHeight, 0, (innerHeight - panel.top) / 2, innerWidth, innerHeight);
    else camera.setViewOffset(innerWidth, innerHeight, (innerWidth - panel.left) / 2, 0, innerWidth, innerHeight);
  }

  // ---------- рояль: своя короткая мелодия в пентатонике ----------
  let ctx = null;
  function piano() {
    ctx ??= new AudioContext();
    ctx.resume?.();
    const scale = [0, 2, 4, 7, 9, 12, 14, 16], tune = [4, 5, 4, 3, 2, 3, 4, 2, 1, 2, 3, 1, 0, 1, 2, 0], t0 = ctx.currentTime + 0.05;
    const key = (note_, at, loud, long) => {
      const f = 261.63 * 2 ** (note_ / 12), gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, at + long);
      gain.connect(master(ctx));
      for (const [n, a] of [[1, 1], [2, 0.42], [3, 0.2], [4, 0.09]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f * n * (1 + n * n * 0.00012);
        g.gain.value = a;
        o.connect(g).connect(gain);
        o.start(at);
        o.stop(at + long);
      }
    };
    tune.forEach((n, i) => {
      key(scale[n], t0 + i * 0.34, 0.16, 1.8);
      if (i % 4 === 0) for (const low of [-24, -17, -12]) key(scale[tune[i] % 3] + low, t0 + i * 0.34 + (low + 24) * 0.012, 0.09, 2.6);
    });
  }

  return {
    load, enter, leave, furnish, refresh, answer, stage, buttons, piano,
    get open() { return open; },
    get of() { return open ? host.of : undefined; },
    get host() { return host; },
    get lit() { return lit; },
    get fitting() { return !!trial; },
    get seats() { return open ? plan.seats : []; },
    close: () => fitting(false),
    blocked: (x, z, y = 0) => busy(plan, x, z, y),
    ceiling: ROOM.h - 0.25,
    near: () => (open ? nearThing(set, self.x, self.z) : null),
    get corner() { return set[5]; },
    setTime(d) {
      day = d;
      if (open) light();
    },
    frame(dt) {
      if (!open) return;
      if (!trial) was = null;
      const want = lit ? 1 : 0;
      if (Math.abs(glow - want) > 0.004) {
        glow += (want - glow) * Math.min(1, dt * 7);
        light();
      }
      const t = performance.now() / 1000, fire = glows.find((g) => g.out.name === 'glow_fire');
      if (fire) fire.out.emissiveIntensity = 1.05 + Math.sin(t * 11) * 0.12 + Math.sin(t * 17.3) * 0.1;
      if (tv && set[1]) { // отсветы фильма
        const s = Math.sin(t * 0.9) * Math.sin(t * 2.3 + 1);
        tv.color.setScalar(0.92 + s * 0.14);
      }
    },
  };
}

