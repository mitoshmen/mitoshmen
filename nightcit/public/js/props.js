// Модели из Blender (tools/build_props.py). Грузятся один раз до постройки города.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

export function prop(parent, name, x, y, z, ry = 0, scale = 1) {
  const node = models.get(name).clone();
  node.position.set(x, y, z);
  node.rotation.set(0, ry, 0);
  node.scale.setScalar(scale);
  parent.add(node);
  return node;
}
