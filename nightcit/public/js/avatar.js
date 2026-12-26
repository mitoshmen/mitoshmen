import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { label } from './world.js';
import { dress } from './textures.js';

// Порядок значений совпадает с LOOK в lib/room.js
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
  { key: 'hat', title: 'Тақия', values: [{ value: false, text: 'Без' }, { value: true, text: 'Надеть' }] },
];

const models = [];
export const avatarsReady = () => models.length === 2;
export async function loadModels() {
  const loader = new GLTFLoader();
  const files = await Promise.all(['male', 'female'].map((g) => loader.loadAsync(`models/${g}.glb`)));
  models.push(...files);
}

const COMMON = ['skin_head', 'skin_hands', 'shoes_l', 'shoes_r',
  ...['l', 'r'].flatMap((s) => [`eyes_${s}`, `eyes_iris_${s}`, `eyes_pupil_${s}`, `eyes_glint_${s}`])];
const HAIRSTYLE = [
  [['hair_short'], ['hair_long', 'hair_long_back'], ['hair_bun', 'hair_bun_ball']],
  [['hair_f', 'hair_flow'], ['hair_f', 'braids', 'braid_ties'], ['hair_f', 'bun_high', 'hair_wisps']],
];
function outfit(look) {
  const female = look.g === 1;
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
  if (material === 'cloth2') {
    if (part === 'hat') return dark;
    return look.outfit === 1 ? dark : new THREE.Color(0x2b3150);
  }
  if (material === 'vest') return main.clone().multiplyScalar(0.28);
  return null;
}

export function makeAvatar(name, look) {
  const source = models[look.g] ?? models[0];
  const root = new THREE.Group();
  const model = clone(source.scene);
  model.scale.setScalar(1.3);
  root.add(model);

  const hat = look.hat ? ['hat', 'hat_band', ...(look.g ? ['uki'] : [])] : [];
  const shown = new Set([...COMMON, ...outfit(look), ...HAIRSTYLE[look.g][look.hair], ...hat]);
  if (look.hat) for (const bun of ['hair_bun_ball', 'bun_high']) shown.delete(bun);
  const rig = model.getObjectByName('rig') ?? model;
  for (const part of rig.children) {
    if (part.isBone) continue;
    part.visible = shown.has(part.name);
    part.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.material = mesh.material.clone();
      const color = paint(look, part.name, mesh.material.name);
      if (color) mesh.material.color.copy(color);
      dress(mesh.material);
    });
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(source.animations.map((c) => [c.name, mixer.clipAction(c)]));
  actions.idle.play();

  if (name) {
    const tag = label(name, 0.4);
    tag.position.y = 2.65;
    root.add(tag);
  }
  const pick = (names) => names.flatMap((n) => ['l', 'r'].map((side) => rig.getObjectByName(`${n}_${side}`))).filter(Boolean);
  const skates = pick(['skate_boot', 'skate_trim', 'skate_sole', 'skate_blade']);
  const shoes = pick(['shoes']);
  return { root, mixer, actions, skates, shoes, skating: false, current: 'idle', danceUntil: 0 };
}

export function animate(a, t, dt, moving, sitting, skating = false) {
  if (a.skating !== skating) {
    a.skating = skating;
    for (const s of a.skates) s.visible = skating;
    for (const s of a.shoes) s.visible = !skating;
  }
  const next = sitting ? 'sit' : moving && skating ? 'skate' : moving ? 'walk' : t < a.danceUntil ? 'dance' : 'idle';
  if (next !== a.current) {
    a.actions[a.current].fadeOut(0.2);
    a.actions[next].reset().fadeIn(0.2).play();
    a.current = next;
  }
  a.actions.walk.timeScale = 1.5;
  a.mixer.update(dt);
}
