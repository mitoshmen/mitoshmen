import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { label } from './world.js';
import { dress } from './textures.js';
import { ITEMS, has } from './wardrobe.js';
import { DANCE_FOR, ownDance } from './dances.js';
import { gripBox } from './grip.js';

// Порядок значений совпадает с LOOK в wardrobe.js
const HAIR = [0x1a120e, 0x4a2c1a, 0x8a5a2b, 0xc9a35b, 0x8d8d92];
const SKIN = [0xf1cbab, 0xdcaa86, 0xbd8560, 0x8d5c40];
const CLOTH = [0x3aa6ff, 0xc2334d, 0x1f8a63, 0x6a48b8, 0xe9e5dc, 0x23242c];
const list = (names) => names.map((text, value) => ({ value, text }));
const colors = (hex, what) => hex.map((swatch, value) => ({ value, swatch, text: `${what} ${value + 1}` }));

export const OPTIONS = [
  { key: 'g', title: 'Кто вы', values: list(['Жігіт', 'Қыз']) },
  { key: 'outfit', title: 'Одежда', values: list(['Городская', 'Костюм', 'Ұлттық']) },
  { key: 'color', title: 'Цвет', values: CLOTH.map((c, i) => ({ value: c, swatch: c, text: `Цвет ${i + 1}` })) },
  { key: 'hair', title: 'Причёска', values: list(['Короткая', 'Длинная', 'Пучок']), female: ['Распущенные', 'Қос бұрым', 'Пучок'] },
  { key: 'hairColor', title: 'Волосы', values: colors(HAIR, 'Цвет волос') },
  { key: 'skin', title: 'Кожа', values: colors(SKIN, 'Тон кожи') },
  { key: 'hat', title: 'Головной убор', values: list(['Без', 'Тақия']) },
];
// вещи из гардероба, которые у игрока уже есть, видны и на первом экране
export const addOwned = (mask) => ITEMS.forEach((it, i) => {
  if (!mask || !has(mask, i)) return;
  let row = OPTIONS.find((o) => o.key === it.slot);
  if (!row) OPTIONS.push((row = { key: it.slot, title: it.titles[0], values: list(['Без']) }));
  row.values.push({ value: it.v, text: [...new Set(it.titles)].join(' / ') });
});

const models = [];
export const avatarsReady = () => models.length === 2;
export async function loadModels() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = await Promise.all(['male', 'female'].map((g) => loader.loadAsync(`models/${g}.glb`)));
  files.forEach(gripBox);
  models.push(...files);
}

// записанные танцы (tools/build_dances.py): качаются, когда кто-то впервые танцует рядом
let clips = null, coming = null;
export const loadDances = () => (coming ??= fetch('models/dances.json').then((r) => r.json()).then(({ fps, bones, clips: all }) => {
  const numbers = (text, scale) => Float32Array.from(new Int16Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer), (v) => v / scale);
  clips = [0, 1].map((g) => Object.fromEntries(Object.entries(all).map(([name, { n, by }]) => {
    const once = name === 'getin' || name === 'handle';
    const times = Float32Array.from({ length: n + 1 }, (_, i) => i / fps), q = numbers(by[g].q, 32767), hips = numbers(by[g].hips, 8000), round = (part, size) => { const out = new Float32Array((n + 1) * size); out.set(part); out.set(once ? part.subarray(-size) : part.subarray(0, size), n * size); return out; };
    return [name, new THREE.AnimationClip(name, n / fps, [...bones.map((b, i) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, round(q.subarray(i * n * 4, (i + 1) * n * 4), 4))), new THREE.VectorKeyframeTrack('pelvis.position', times, round(hips, 3))])];
  })));
}).catch((e) => { coming = null; throw e; }));

const COMMON = ['skin_head', 'skin_hands', 'shoes_l', 'shoes_r',
  ...['l', 'r'].flatMap((s) => [`eyes_${s}`, `eyes_iris_${s}`, `eyes_pupil_${s}`, `eyes_glint_${s}`])];
const HAIRSTYLE = [
  [['hair_short'], ['hair_long', 'hair_long_back'], ['hair_bun', 'hair_bun_ball']],
  [['hair_f', 'hair_flow'], ['hair_f', 'braids', 'braid_ties'], ['hair_f', 'bun_high', 'hair_wisps']],
];
// покупные вещи: от чего начинаются имена частей в wear_*.glb и что взять из основного набора
const WEAR = {
  outfit: { 3: ['sport'], 4: ['under', 'kosuha'], 5: [['tux'], ['gown']], 6: [['under', 'ishik', 'etik'], ['under', 'ishik']], 7: [['under', 'shapan', 'kise', 'etik'], ['royal']] },
  hat: { 2: ['borik'], 3: ['tymaq'], 4: [['qalpaq'], ['saukele']] }, glass: { 1: ['glass'] }, watch: { 1: ['watch'] },
};
const UNDER = { 3: [], 4: ['pants'], 5: [[], ['skin_forearm', 'skin_shin']], 6: ['pants'], 7: [['pants'], ['vest', 'vest_orn']] };
const forWho = (row, g) => (Array.isArray(row?.[0]) || Array.isArray(row?.[1]) ? row[g] : row) ?? [];
const bought = (look) => Object.entries(WEAR).flatMap(([slot, rows]) => forWho(rows[look[slot]], look.g));
const closet = [null, null], loading = [null, null];
const openCloset = (g) => (loading[g] ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`models/wear_${g ? 'female' : 'male'}.glb`)
  .then((file) => (closet[g] = file.scene.getObjectByName('rig') ?? file.scene)).catch((e) => { loading[g] = null; throw e; }));

const PUFFER = ['puffer', 'puffer_collar', 'puffer_zip'], BEANIE = ['beanie', 'beanie_cuff', 'beanie_pompon'];
export const BAG = ['bag', 'bag_lid', 'bag_band', 'bag_strap_l', 'bag_strap_r'], PARCEL = ['parcel', 'parcel_tape'];
function outfit(look, street, warm) {
  const female = look.g === 1;
  if (look.outfit > 2) return forWho(UNDER[look.outfit], look.g);
  if (street && !warm && look.outfit !== 2) return [...PUFFER, 'pants']; // на улицу Алматы зимой — в пуховике
  if (look.outfit === 0) return ['tee', 'skin_forearm', 'pants'];
  if (look.outfit === 1) return ['jacket', 'collar', 'pants'];
  return female
    ? ['jacket', 'skirt', 'vest', 'vest_orn', 'neck_orn', 'cuff_l', 'cuff_r', 'skin_shin']
    : ['jacket', 'collar', 'pants', 'coat', 'belt', 'neck_orn', 'cuff_l', 'cuff_r'];
}

// Цвет материала зависит от образа
function paint(look, part, material) {
  const main = new THREE.Color(look.color);
  const dark = main.clone().multiplyScalar(0.35);
  if (material === 'skin' || material === 'face') return new THREE.Color(SKIN[look.skin]);
  if (material === 'hair') return new THREE.Color(HAIR[look.hairColor]);
  if (material === 'cloth') return main;
  if (material === 'puff') return main.clone().lerp(new THREE.Color(0x2a2f3a), 0.28); // плащёвка не такая яркая
  if (material === 'knit') return main.clone().lerp(new THREE.Color(0x20242f), 0.72);
  if (material === 'cloth2') {
    if (part === 'hat') return dark;
    return look.outfit === 1 ? dark : new THREE.Color(0x2b3150);
  }
  if (material === 'vest') return main.clone().multiplyScalar(0.28);
  if (material === 'velvet') return main.clone().lerp(new THREE.Color(0x120810), 0.6);
  if (material === 'satin') return main.clone().lerp(new THREE.Color(0x2a0a18), 0.4);
  if (material === 'sport') return main.clone().lerp(new THREE.Color(0x14161c), 0.3);
  if (material === 'suit') return main.clone().multiplyScalar(0.03).add(new THREE.Color(0x0d0e12));
  return null;
}

// руки водителя в салоне: кожа и рукав того же цвета, что на улице
const SLEEVE = { 2: 'cloth', 3: 'sport', 6: 'velvet', 7: 'velvet' };
export const armTints = (look) => {
  const skin = SKIN[look.skin] ?? SKIN[0], plain = { 4: 0x1e1a19, 5: look.g ? skin : paint(look, '', 'suit').getHex() }[look.outfit];
  return { skin, cloth: plain ?? (look.g && look.outfit === 6 ? 0x7a6248 : paint(look, '', SLEEVE[look.outfit] ?? 'puff').getHex()) };
};

// street — для улиц Алматы: рост как у людей рядом с машинами, зимняя одежда; warm — тепло, пуховик и шапка не нужны
export function makeAvatar(name, look, { street = false, warm = false } = {}) {
  const source = models[look.g] ?? models[0];
  const root = new THREE.Group();
  const model = clone(source.scene);
  model.scale.setScalar(street ? 1.03 : 1.3);
  root.add(model);

  const extra = bought(look), wait = extra.length && !closet[look.g]; // вещи ещё едут: пока в обычном
  const parts = (l) => {
    const hat = l.hat === 1 || l.hat === true ? ['hat', 'hat_band', ...(l.g ? ['uki'] : [])] : [], cap = street && !warm && !l.hat && l.outfit < 4;
    const set = new Set([...COMMON, ...outfit(l, street, warm), ...HAIRSTYLE[l.g][l.hair], ...hat, ...(cap ? BEANIE : [])]);
    if (l.hat || cap) for (const bun of ['hair_bun_ball', 'bun_high']) set.delete(bun);
    return set;
  };
  const real = parts(look), shown = wait ? parts({ ...look, outfit: look.outfit > 2 ? 0 : look.outfit, hat: look.hat > 1 ? 0 : look.hat }) : real;
  const rig = model.getObjectByName('rig') ?? model;
  const finish = (mesh, name) => {
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    mesh.castShadow = street;
    mesh.material = mesh.material.clone();
    const color = paint(look, name, mesh.material.name);
    if (color) mesh.material.color.copy(color);
    dress(mesh.material);
  };
  // надеть вещи из гардероба: те же кости, что у человека
  const clothe = () => {
    const bones = new Map();
    for (const part of closet[look.g].children) {
      if (part.isBone || !extra.includes(part.name.split('_')[0])) continue;
      const mine = part.clone();
      mine.traverse((mesh) => {
        if (!mesh.isSkinnedMesh) return;
        const { skeleton } = mesh;
        if (!bones.has(skeleton)) bones.set(skeleton, new THREE.Skeleton(skeleton.bones.map((b) => rig.getObjectByName(b.name)), skeleton.boneInverses));
        mesh.bind(bones.get(skeleton), mesh.bindMatrix);
        finish(mesh, part.name);
      });
      rig.add(mine);
    }
  };
  for (const part of [...rig.children]) {
    if (part.isBone) continue;
    part.visible = shown.has(part.name);
    // лишние вещи не держим: сумка и коробка бывают только на улице
    if (!part.visible && !real.has(part.name) && (street ? !BAG.includes(part.name) && !PARCEL.includes(part.name) : [...PUFFER, ...BEANIE, ...BAG, ...PARCEL].includes(part.name))) {
      rig.remove(part);
      continue;
    }
    part.traverse((mesh) => {
      finish(mesh, part.name);
    });
  }
  if (extra.length && !wait) clothe();
  else if (wait) openCloset(look.g).then(() => {
    clothe();
    for (const name of new Set([...shown, ...real])) {
      const part = rig.getObjectByName(name);
      if (part) part.visible = real.has(name);
    }
  }).catch(() => { /* не скачалось: останется в обычном */ });

  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(source.animations.map((c) => [c.name, mixer.clipAction(c)]));
  actions.idle.play();

  if (name) {
    const tag = label(name, 0.4);
    tag.position.y = street ? 2.12 : 2.65;
    root.add(tag);
  }
  const pick = (names) => names.flatMap((n) => ['l', 'r'].map((side) => rig.getObjectByName(`${n}_${side}`))).filter(Boolean);
  const skates = pick(['skate_boot', 'skate_trim', 'skate_sole', 'skate_blade']);
  const shoes = pick(['shoes']);
  return { root, rig, mixer, actions, woman: look.g === 1, skates, shoes, skating: false, current: 'idle', danceUntil: 0, dance: ownDance(name || String(look.color)) };
}

export function animate(a, t, dt, moving, sitting, skating = false) {
  if (a.skating !== skating) {
    a.skating = skating;
    for (const s of a.skates) s.visible = skating;
    for (const s of a.shoes) s.visible = !skating;
  }
  act(a, sitting ? 'sit' : moving && skating ? 'skate' : moving ? 'walk' : t < a.danceUntil ? a.dance : 'idle', dt, t < a.danceUntil && !moving && !sitting ? 1 : 1.5);
}

// играть движение name; rate — во сколько раз быстрее записанного
export function act(a, name, dt, rate = 1) {
  if (!a.actions[name]) { // записанный танец ещё не готов — пока обычный
    const clip = clips?.[+a.woman][name];
    if (clip) a.actions[name] = a.mixer.clipAction(clip);
    else loadDances().catch(() => {}), (name = 'dance');
  }
  if (name !== a.current) {
    a.actions[a.current].fadeOut(0.2);
    a.actions[name].reset().fadeIn(0.2).play();
    a.current = name;
  }
  a.actions[name].timeScale = rate;
  a.mixer.update(dt);
}
// показать движение name в точке k от 0 до 1 — посадка в машину вперёд, выход — назад
export function pose(a, name, k, dt) {
  act(a, name, 0, 0);
  if (a.current === name) a.actions[name].time = k * (a.actions[name].getClip().duration - 1 / 15);
  a.mixer.update(dt);
}
// надеть или снять вещи: сумку курьера, коробку в руках
export function wear(a, parts, on) {
  for (const name of parts) {
    const part = a.rig.getObjectByName(name);
    if (part) part.visible = on;
  }
}
const clock = () => performance.now() / 1000;
// станцевать: имя танца из dances.js
export function perform(a, name, long = DANCE_FOR) {
  a.dance = name;
  a.danceUntil = clock() + long;
}
// идёт, бежит или стоит — по скорости; load — в руках коробка
export function stride(a, speed, dt, load = false) {
  const v = Math.abs(speed);
  if (v < 0.25) act(a, load ? 'hold' : clock() < a.danceUntil ? a.dance : 'idle', dt);
  else if (load) act(a, 'carry', dt, v / 1.75);
  else if (v < 3.6) act(a, 'walk', dt, v / 1.75);
  else act(a, 'run', dt, v / 5);
}
