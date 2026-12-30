// Модели из Blender (tools/build_props.py). Грузятся один раз до постройки города.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const models = new Map();
export let reflections = null; // карта отражений для шаров и других гладких вещей

// envMap — только для этих моделей: на всю сцену он пересвечивает снег днём
export async function loadProps(envMap) {
  reflections = envMap;
  const { scene } = await new GLTFLoader().loadAsync('models/props.glb');
  for (const node of [...scene.children]) models.set(node.name, node);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    Object.assign(o.material, { envMap, envMapIntensity: o.material.name === 'pocket' ? 0 : 0.45 });
    if (o.material.transparent) o.material.depthWrite = false;
  });
}

// блюда из меню (tools/build_food.py) нужны только в баре: грузятся, когда открыли меню
let kitchen = null;
export const loadFood = () => (kitchen ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/food.glb').then(({ scene }) => {
  for (const node of [...scene.children]) models.set(node.name, new THREE.Group().add(node)); // у сжатой модели свой масштаб
}).catch(() => { kitchen = null; }));
export const hasProp = (name) => models.has(name);

export function prop(parent, name, x, y, z, ry = 0, scale = 1) {
  const node = models.get(name).clone();
  node.position.set(x, y, z);
  node.rotation.set(0, ry, 0);
  node.scale.setScalar(scale);
  parent.add(node);
  return node;
}
