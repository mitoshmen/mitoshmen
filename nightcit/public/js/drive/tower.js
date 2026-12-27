// Телебашня Көк-Төбе (tools/build_tower.py): подробная вблизи, простая издалека, мозаика на стене и вечерняя подсветка.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fuse, patch, pulse } from './stock.js';

// подсветка меняется каждые 20 секунд: небо и золото флага, белая с синим, рассвет, изумруд
const SHOWS = [['#19b5e8', '#ffcf33'], ['#e8f2ff', '#2f6bff'], ['#ff4f8b', '#ffb347'], ['#1fd28a', '#24c4ff']].map((pair) => pair.map((c) => new THREE.Color(c)));
let file = null;

// haze — насколько башню застилает дымка по сравнению с домами: её видно через весь город
export async function createTower(haze = 1) {
  const [{ scene }, map] = await Promise.all([(file ??= new GLTFLoader().loadAsync('models/tower.glb')), new THREE.TextureLoader().loadAsync('img/almaty/mosaic.jpg')]).catch((e) => { file = null; throw e; });
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8, flipY: false });
  const own = { lampA: { value: new THREE.Color() }, lampB: { value: new THREE.Color() }, flood: { value: 0 } };
  const tuned = (material, key, glow) => {
    const was = material.onBeforeCompile;
    material.onBeforeCompile = (shader, r) => {
      was.call(material, shader, r);
      Object.assign(shader.uniforms, own, { time: pulse.time });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y;')
        .replace('#include <fog_vertex>', `#ifdef USE_FOG\nvFogDepth = -mvPosition.z * ${haze.toFixed(2)};\n#endif`);
      const head = shader.fragmentShader.includes('uniform float time;') ? '' : 'uniform float time;';
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vHigh; uniform vec3 lampA, lampB; uniform float flood; ${head}
vec3 show() { return mix(lampA, lampB, 0.5 + 0.5 * sin(vHigh * 0.035 - time * 0.9)); }`).replace('#include <opaque_fragment>', `${glow}\n#include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => `tower-${key}-${haze}`;
    return material;
  };
  // прожекторы светят снизу и от каждого яруса вверх
  const skin = tuned(patch(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xd2d6dc, alphaToCoverage: true })), 'skin', `float from = vHigh < 146.0 ? vHigh : vHigh < 252.0 ? vHigh - 146.0 : vHigh - 252.0;
outgoingLight += diffuseColor.rgb * show() * flood * (0.3 + 1.3 * exp(-max(0.0, from) / 40.0));`);
  const led = tuned(new THREE.MeshBasicMaterial({ color: 0x59606c }), 'led', 'outgoingLight = mix(outgoingLight, show() * 1.7, flood);');
  const art = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 });
  const part = (name, material) => {
    const node = scene.getObjectByName(name);
    let geometry = null;
    if (material === art) node.traverse((o) => {
      if (!o.isMesh) return;
      geometry = new THREE.BufferGeometry().setIndex(o.geometry.index); // в файле числа сжаты до целых: разворачиваем
      for (const [key, a] of Object.entries(o.geometry.attributes)) if (key !== 'color') geometry.setAttribute(key, new THREE.Float32BufferAttribute(Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize)), a.itemSize));
      geometry.applyMatrix4(o.matrixWorld);
    });
    return Object.assign(new THREE.Mesh(geometry ?? fuse(node), material), { castShadow: true, receiveShadow: material === skin, frustumCulled: false });
  };
  scene.updateMatrixWorld(true);
  const root = Object.assign(new THREE.Group(), { name: 'tower' }), near = new THREE.Group().add(part('tower_body', skin), part('tower_mosaic', art)), far = part('tower_far', skin), lines = part('tower_led', led);
  // зарево вокруг ствола и у каждого яруса: издалека вечером башня светится
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = canvas.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, v] of [[0, 'ff'], [0.25, '80'], [0.55, '28'], [1, '00']]) grad.addColorStop(k, `#ffffff${v}`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const dot = new THREE.CanvasTexture(canvas), auras = [[90, 60, 260, 0], [150, 70, 70, 1], [252, 60, 60, 1], [310, 26, 130, 0]].map(([y, w, h, tone]) => {
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    o.position.y = y;
    o.scale.set(w, h, 1);
    o.userData.tone = tone;
    return o;
  });
  root.add(near, far, lines, ...auras);
  far.visible = lines.castShadow = false;
  const tint = new THREE.Color();
  return {
    root,
    // night 0…1, hour — часы по Астане: разноцветной башня стоит с 20:00 до 02:00, потом горит ровный белый
    light(night, hour, t) {
      const party = hour >= 20 || hour < 2, i = Math.floor(t / 20), k = Math.min(1, (t % 20) / 3);
      [own.lampA, own.lampB].forEach(({ value }, n) => (party ? value.copy(SHOWS[(i + SHOWS.length - 1) % SHOWS.length][n]).lerp(tint.copy(SHOWS[i % SHOWS.length][n]), k) : value.setRGB(0.95, 0.93, 0.85)));
      own.flood.value = night * (party ? 1 : 0.55);
      for (const o of auras) {
        o.material.color.copy(o.userData.tone ? own.lampB.value : own.lampA.value);
        o.material.opacity = own.flood.value * 0.42;
        o.visible = own.flood.value > 0.02;
      }
      art.emissiveIntensity = night * 0.55;
    },
    from(distance) {
      near.visible = distance < 700;
      far.visible = !near.visible;
    },
  };
}
