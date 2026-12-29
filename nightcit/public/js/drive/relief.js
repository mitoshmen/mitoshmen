// Рельеф поверхностей: карты нормалей из Blender (tools/render_surfaces.py, grain и crust). Качаем их, только когда графика не ниже средней.
import * as THREE from 'three';

const flat = new THREE.DataTexture(new Uint8Array([128, 128, 140, 255]), 1, 1);
flat.needsUpdate = true;
export const relief = { grain: { value: flat }, crust: { value: flat }, uFine: { value: 0 } }; // асфальт и снег: красный и зелёный — наклон, синий — шероховатость или блеск; uFine — считать ли рельеф и свет внутри снега: на слабых телефонах нет
let asked = false;
export async function loadRelief() {
  if (asked) return;
  asked = true;
  for (const name of Object.keys(relief)) new THREE.TextureLoader().loadAsync(`img/almaty/${name}.jpg`).then((map) => {
    relief[name].value = Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  }, () => { asked = false; });
}
// наклон точки на ровной земле: bump — из картинки, n — нормаль перед камерой
export const TILT = `uniform sampler2D grain, crust; uniform float uFine;
vec3 tilt(vec3 n, vec2 bump, float k) { vec2 b = (bump - 0.502) * 2.0 * k; return normalize(n + (viewMatrix * vec4(b.x, 0.0, b.y, 0.0)).xyz); }`;
