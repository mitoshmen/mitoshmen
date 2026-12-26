// Улицы Алматы: асфальт, разметка, дома с фасадами из Blender, деревья, фонари, сугробы.
// Куски по 200 м строятся на ходу вокруг машины.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { prop } from '../props.js';
import { TILE } from './city.js';

export const light = { night: { value: 0 }, sky: { value: new THREE.Color(0x9fc4ee) } }; // общие для всех материалов
const TREES = { tree_winter: 1.3 };

const image = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = src;
});

// лист 4×3 фасадов превращается в слои одной текстуры; прозрачность хранит, где стекло
async function facadeTexture() {
  const [color, mask] = await Promise.all(['facades', 'facades_mask'].map((n) => image(`img/almaty/${n}.jpg`)));
  const size = color.width / 4, layers = 10;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(size * size * 4 * layers);
  const read = (img, i) => {
    // переворачиваем: у текстуры низ — первая строка
    g.setTransform(1, 0, 0, -1, 0, size);
    g.drawImage(img, (i % 4) * size, Math.floor(i / 4) * size, size, size, 0, 0, size, size);
    return g.getImageData(0, 0, size, size).data;
  };
  for (let i = 0; i < layers; i++) {
    data.set(read(color, i), i * size * size * 4);
    const m = read(mask, i), base = i * size * size * 4;
    for (let k = 0; k < m.length; k += 4) data[base + k + 3] = m[k];
  }
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}

async function tiled(name) {
  const t = await new THREE.TextureLoader().loadAsync(`img/almaty/${name}.jpg`);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  return t;
}

// чтобы плитка не бросалась в глаза, поверх идёт та же картинка в восемь раз крупнее
function untile(material, amount) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
float broad = texture2D(map, vMapUv * 0.117 + 0.31).g / max(0.02, textureLod(map, vMapUv, 9.0).g);
diffuseColor.rgb *= mix(1.0, broad, ${amount.toFixed(2)});`);
  };
  return material;
}

function facadeMaterial(facade) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { facade: { value: facade }, night: light.night, skyTone: light.sky });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 wall; varying vec4 vWall; varying vec3 vSpot; varying vec3 vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall; vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vOut = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2DArray facade; uniform float night; uniform vec3 skyTone;
varying vec4 vWall; varying vec3 vSpot; varying vec3 vOut;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
vec4 tex = texture(facade, vec3(vWall.xy, floor(vWall.z + 0.5)));
diffuseColor.rgb *= pow(tex.rgb, vec3(2.2));
float glass = tex.a;`)
      .replace('#include <emissivemap_fragment>', `
vec2 room = floor(vWall.xy * 4.0) + floor(vWall.w * 97.0);
bool street = vWall.z > 6.5;
float awake = street ? 1.0 : step(0.56, roll(room));
vec3 lamp = mix(vec3(1.0, 0.68, 0.32), vec3(0.78, 0.88, 1.0), step(0.8, roll(room + 3.7)));
totalEmissiveRadiance += lamp * glass * awake * night * (0.35 + 0.65 * roll(room + 1.3)) * (0.35 + tex.r * 1.6);
vec3 toEye = normalize(cameraPosition - vSpot);
float slant = pow(1.0 - max(0.0, dot(toEye, normalize(vOut))), 3.0);
totalEmissiveRadiance += skyTone * glass * (0.04 + 0.4 * slant) * (1.0 - night * 0.85);`);
  };
  return m;
}

// модели из Blender, склеенные по материалам: сотни копий рисуются разом
function parts(name) {
  const holder = new THREE.Group();
  prop(holder, name, 0, 0, 0);
  holder.updateMatrixWorld(true);
  const byMaterial = new Map();
  holder.traverse((o) => {
    if (!o.isMesh) return;
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  return [...byMaterial].map(([source, list]) => {
    // в этой сцене свой свет: снег не должен светиться ночью, а кора в городе серая
    const material = source.clone();
    if (/snow/.test(source.name)) material.emissiveIntensity = 0;
    else if (name === 'tree_winter') material.color.lerp(new THREE.Color(0x4d4640), 0.75);
    return { material, geometry: mergeGeometries(list) };
  });
}

export function glowTexture(inner = 0.02) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = canvas.getContext('2d'), grad = g.createRadialGradient(32, 32, 32 * inner, 32, 32, 32);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.15, '#7c7c7c');
  grad.addColorStop(0.4, '#262626');
  grad.addColorStop(0.7, '#090909');
  grad.addColorStop(1, '#000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const dice = (x, z, n = 0) => { // постоянное «случайное» число для места на карте
  const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

// известные здания (tools/build_landmarks.py); ночью часть окон светится
async function landmarks(scene, city) {
  const { scene: file } = await new GLTFLoader().loadAsync('models/landmarks.glb');
  file.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const m = o.material;
    m.envMapIntensity = 0.8;
    if (!/^lm_(window|curtain|bronze)$/.test(m.name) || m.userData.lit) return;
    m.userData.lit = true;
    m.envMapIntensity = 1.6;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.night = light.night;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSeed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeed = uv.x;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float vSeed;')
        .replace('#include <emissivemap_fragment>', `diffuseColor.rgb *= 0.75 + 0.5 * fract(vSeed * 7.3);
totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.38), vec3(0.8, 0.9, 1.0), step(0.75, fract(vSeed * 13.7))) * step(0.52, vSeed) * night * (0.35 + 0.6 * fract(vSeed * 5.1));`);
    };
  });
  return city.data.marks.map(([name, x, z]) => {
    const holder = new THREE.Group();
    holder.add(file.getObjectByName(`lm_${name}`).clone());
    holder.position.set(x, 0, z);
    scene.add(holder);
    return holder;
  });
}

const LENS = { red: [0.31, 0xff2418], yellow: [0, 0xffb01c], green: [-0.31, 0x16f584] };
const DARK = { red: 0x3a0c0a, yellow: 0x3a2a08, green: 0x07301e };

export async function createStreets(scene, city, signals) {
  const [facade, snowMap, asphaltMap, marks] = await Promise.all([facadeTexture(), tiled('snow'), tiled('asphalt'), landmarks(scene, city)]);
  const walls = facadeMaterial(facade);
  const snow = untile(new THREE.MeshLambertMaterial({ map: snowMap }), 0.8);
  const asphalt = untile(new THREE.MeshPhongMaterial({ map: asphaltMap, color: new THREE.Color(1.9, 1.95, 2.1), specular: 0x30343c, shininess: 28 }), 0.3);
  const slush = untile(new THREE.MeshLambertMaterial({ map: snowMap, color: 0xaeb4c0 }), 0.8);
  const white = new THREE.MeshLambertMaterial({ color: 0xe6e9ee }), yellow = new THREE.MeshLambertMaterial({ color: 0xf0b429 });
  const pool = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffd6a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const halo = new THREE.PointsMaterial({ map: pool.map, color: 0xffcf8a, size: 2.3, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const poolGeo = new THREE.PlaneGeometry(34, 34).rotateX(-Math.PI / 2);
  const models = Object.fromEntries(['tree_winter', 'road_lamp', 'guard_rail', 'snow_drift', 'traffic_light', 'bus_stop'].map((n) => [n, parts(n)]));

  const lensGeo = new THREE.CircleGeometry(0.125, 18), lens = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  const shine = new THREE.PointsMaterial({ map: pool.map, size: 1.9, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  // перекрёстки и остановки по кускам карты
  const crossings = new Map(), stops = new Map();
  const put = (map, x, z, v) => {
    const k = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  };
  for (const j of signals.junctions) put(crossings, j.x, j.z, j);
  for (let i = 0; i < city.data.stops.length; i += 2) put(stops, city.data.stops[i], city.data.stops[i + 1], [city.data.stops[i], city.data.stops[i + 1]]);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), snow);
  const guv = ground.geometry.attributes.uv;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 300, guv.getY(i) * 300);
  ground.receiveShadow = true;
  scene.add(ground);

  const plates = new Map();
  const plate = (kk, ru) => {
    if (!plates.has(kk)) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 144 });
      const g = canvas.getContext('2d');
      g.fillStyle = '#14508f';
      g.fillRect(0, 0, 512, 144);
      g.strokeStyle = g.fillStyle = '#fff';
      g.lineWidth = 5;
      g.strokeRect(8, 8, 496, 128);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 46px system-ui, sans-serif';
      g.fillText(kk, 256, ru ? 54 : 74, 470);
      g.font = '30px system-ui, sans-serif';
      if (ru) g.fillText(ru, 256, 104, 470);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      plates.set(kk, new THREE.MeshBasicMaterial({ map, color: 0xd8dce4 }));
    }
    return plates.get(kk);
  };
  const plateGeo = new THREE.PlaneGeometry(2.42, 0.66);

  function* build(t, rich) {
    const group = new THREE.Group();
    const ox = t.i * TILE, oz = t.j * TILE; // точка отсчёта куска: у больших координат не хватает точности
    group.position.set(ox, 0, oz);
    const flat = () => ({ pos: [], uv: [] });
    const strips = { slush: flat(), road: flat(), white: flat(), yellow: flat() };
    // полоса вдоль участка дороги: from..to — расстояние от начала, side — сдвиг вправо
    const strip = (to, s, from, till, side, width, y) => {
      if (till <= from) return;
      const nx = -s.uz, nz = s.ux, bx = s.ax - ox, bz = s.az - oz;
      const p = [[from, side - width / 2], [till, side - width / 2], [till, side + width / 2], [from, side + width / 2]].map(([d, o]) => [bx + s.ux * d + nx * o, bz + s.uz * d + nz * o]);
      for (const i of [0, 2, 1, 0, 3, 2]) {
        to.pos.push(p[i][0], y, p[i][1]);
        to.uv.push(p[i][0] / 8, p[i][1] / 8);
      }
    };
    const trees = [], lamps = [], rails = [], drifts = [], pools = [], heads = [], named = new Set();
    for (const s of t.roads) {
      const { road, width: w, level, len } = s;
      const cap = Math.min(w * 0.35, 5), lift = 0.012 - level * 0.002;
      strip(strips.slush, s, -cap, len + cap, 0, w + (level < 3 ? 7 : 3), 0.012 + lift);
      strip(strips.road, s, -cap * 0.8, len + cap * 0.8, 0, w, 0.05 + lift);
      // у перекрёстков разметки нет
      const from = Math.max(0, (road.crossA ? 11 : 0) - s.s0), till = Math.min(len, road.len - (road.crossB ? 11 : 0) - s.s0);
      const lanes = Math.max(1, Math.floor((road.one ? w : w / 2) / 3.5));
      if (level < 3 && !road.link) {
        if (!road.one && level < 2) for (const o of [-0.16, 0.16]) strip(strips.yellow, s, from, till, o, 0.13, 0.085);
        if (level < 2) for (const o of [-1, 1]) strip(strips.white, s, from, till, o * (w / 2 - 0.35), 0.13, 0.085);
        const rows = [];
        if (road.one) for (let i = 1; i < lanes; i++) rows.push((i - lanes / 2) * 3.5);
        else {
          if (level === 2) rows.push(0);
          for (let i = 1; i < lanes; i++) rows.push(w / 4 + (i - lanes / 2) * 3.5, -w / 4 - (i - lanes / 2) * 3.5);
        }
        // штрихи считаются от начала дороги, поэтому на стыках не сбиваются
        for (let d = 9 - ((s.s0 % 9) || 9); d < till; d += 9) for (const o of rows) strip(strips.white, s, Math.max(from, d), Math.min(till, d + 3), o, 0.13, 0.085);
      }
      const at = (d, o) => [s.ax + s.ux * d - s.uz * o, s.az + s.uz * d + s.ux * o];
      const ry = Math.atan2(s.ux, s.uz);
      if (level < 3) {
        for (let d = 6; d < len; d += 13)
          for (const side of road.one ? [1] : [-1, 1]) {
            const n = Math.floor((s.s0 + d) / 13), [x, z] = at(d, side * (w / 2 + (n % 3 ? 3.4 : 2)));
            if (city.roadAt(x, z).gap < 1 || city.blocked(x, z)) continue;
            if (n % 3 === 0) {
              lamps.push([x, z, ry + (side > 0 ? -Math.PI / 2 : Math.PI / 2), 1]);
              const [px, pz] = at(d, side * (w / 2 - 1.5));
              pools.push([px, pz, 0, 1]);
              const [hx, hz] = at(d, side * (w / 2 + 0.15));
              heads.push(hx - ox, 7.85, hz - oz);
            } else if (rich > 0.6 || n % 2) trees.push([x, z, dice(x, z) * 6, TREES.tree_winter * (0.8 + dice(x, z, 1) * 0.5)]);
          }
        if (rich > 0.6)
          for (let d = 4; d < len; d += 9)
            for (const side of [-1, 1]) {
              const [x, z] = at(d, side * (w / 2 + 0.75));
              if (dice(x, z) < 0.35 || city.roadAt(x, z, road).gap < 1.5) continue;
              drifts.push([x, z, ry + Math.PI / 2, 0.75 + dice(x, z, 2) * 0.5]);
            }
        if (road.one && level === 0 && !road.link)
          for (let d = Math.max(from, 2); d < till - 2; d += 4) {
            const [x, z] = at(d, -(w / 2 + 0.5));
            if (city.roadAt(x, z, road).gap > 0.4) rails.push([x, z, ry + Math.PI / 2, 1]);
          }
      }
      const [kk, ru] = city.data.names[s.name];
      if (level < 3 && kk && !named.has(kk) && len > 25) {
        named.add(kk);
        const [x, z] = at(len * 0.4, w / 2 + 2.6);
        if (city.roadAt(x, z).gap > 0.5 && !city.blocked(x, z)) {
          prop(group, 'street_sign', x - ox, 0, z - oz, ry + Math.PI);
          const text = new THREE.Mesh(plateGeo, plate(kk, ru));
          text.position.set(x - ox - s.ux * 0.09, 3, z - oz - s.uz * 0.09);
          text.rotation.y = ry + Math.PI;
          group.add(text);
        }
      }
    }
    // перекрёсток со светофором: стоп-линия, зебра, стойка справа
    const masts = [], heads3 = [], shelters = [];
    const patch = (to, a, along, across, long, wide) => {
      const fx = Math.sin(a.h), fz = Math.cos(a.h);
      strip(to, { ax: a.x + fx * along, az: a.z + fz * along, ux: fx, uz: fz }, 0, long, across, wide, 0.087);
    };
    for (const j of crossings.get(`${t.i},${t.j}`) ?? []) for (const a of j.approaches) {
      const w = a.width, half = a.road.one ? w : w / 2;
      patch(strips.white, a, -0.7, a.road.one ? 0 : w / 4, 0.45, half - 0.5);
      for (let o = -w / 2 + 0.6; o < w / 2 - 0.3; o += 1.05) patch(strips.white, a, 1.4, o, 3, 0.5);
      const rx = -Math.cos(a.h), rz = Math.sin(a.h);
      for (const o of [w / 2 + 1.3, w / 2 + 2.4, w / 2 + 4]) {
        const x = a.x + rx * o - Math.sin(a.h) * 0.9, z = a.z + rz * o - Math.cos(a.h) * 0.9;
        if (city.roadAt(x, z, a.road).gap < 0.3 || city.blocked(x, z)) continue;
        const r = a.h + Math.PI, c = Math.cos(r), s = Math.sin(r);
        masts.push([x, z, r, 1]);
        for (const [lx, ly] of [[-4.6, 5.75], [0, 3.1]]) heads3.push({ j, group: a.group, r, x: x + lx * c + 0.125 * s - ox, y: ly, z: z - lx * s + 0.125 * c - oz });
        break;
      }
    }
    for (const [sx, sz] of stops.get(`${t.i},${t.j}`) ?? []) {
      const s = city.roadAt(sx, sz).segment;
      if (!s || s.level > 2) continue;
      const d = Math.max(3, Math.min(s.len - 3, (sx - s.ax) * s.ux + (sz - s.az) * s.uz)), side = (sx - s.ax) * -s.uz + (sz - s.az) * s.ux > 0 ? 1 : -1, o = side * (s.width / 2 + 2.6);
      const x = s.ax + s.ux * d - s.uz * o, z = s.az + s.uz * d + s.ux * o;
      if (city.roadAt(x, z).gap > 1.5 && !city.blocked(x, z)) shelters.push([x, z, Math.atan2(side * s.uz, -side * s.ux), 1]);
    }
    for (const [name, material] of [['slush', slush], ['road', asphalt], ['white', white], ['yellow', yellow]]) {
      const { pos, uv } = strips[name];
      if (!pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      group.add(Object.assign(new THREE.Mesh(geo, material), { receiveShadow: true }));
    }
    yield;

    // дома: стены по настоящему контуру, окна и этажи целыми
    const W = { pos: [], nor: [], wall: [], col: [] }, R = { pos: [], nor: [], uv: [] };
    const quad = (ax, az, bx, bz, y0, y1, u, v0, v1, layer, seed, tint, dark) => {
      const len = Math.hypot(bx - ax, bz - az), nx = (bz - az) / len, nz = -(bx - ax) / len;
      for (const [x, z, y, uu, vv] of [[bx, bz, y0, u, v0], [ax, az, y0, 0, v0], [ax, az, y1, 0, v1], [bx, bz, y0, u, v0], [ax, az, y1, 0, v1], [bx, bz, y1, u, v1]]) {
        W.pos.push(x - ox, y, z - oz);
        W.nor.push(nx, 0, nz);
        W.wall.push(uu, vv, layer, seed);
        const k = y < 1 ? dark : 1;
        W.col.push(tint[0] * k, tint[1] * k, tint[2] * k);
      }
    };
    const roof = (x, y, z, nx = 0, ny = 1, nz = 0) => {
      R.pos.push(x - ox, y, z - oz);
      R.nor.push(nx, ny, nz);
      R.uv.push((x - ox) / 8, (z - oz) / 8);
    };
    for (const house of t.houses) {
      if (!house.h) continue; // известное здание: стоит отдельной моделью
      const { pts, area, h } = house, size = Math.abs(area), n = pts.length / 2;
      const ring = Array.from({ length: n }, (_, i) => [pts[i * 2], pts[i * 2 + 1]]);
      if (area < 0) ring.reverse();
      const r = dice(house.x, house.z), small = h < 10 && size < 330;
      const style = small ? 6 : h > 40 ? [4, 3, 4, 4][Math.floor(r * 4)] : h > 20 ? [0, 0, 4, 4, 1][Math.floor(r * 5)]
        : size > 2600 ? [5, 3, 5][Math.floor(r * 3)] : [0, 1, 1, 2, 2, 5][Math.floor(r * 6)];
      const storey = style === 2 ? 4 : 3, warm = 0.88 + dice(house.x, house.z, 4) * 0.2, cool = 0.88 + dice(house.x, house.z, 5) * 0.2;
      const tint = [warm, (warm + cool) / 2, cool];
      const base = small ? 0 : 3.4;
      const shop = !small && city.roadAt(house.x, house.z).gap < 26 && r > 0.25;
      const ground = style === 3 || style === 5 ? 9 : shop ? 7 : 8;
      const floors = Math.max(1, Math.round((h - base) / storey)), top = Math.max(h, base + 2.6);
      ring.forEach(([ax, az], i) => {
        const [bx, bz] = ring[(i + 1) % n], len = Math.hypot(bx - ax, bz - az);
        if (len < 0.1) return;
        // короткая стена — глухая, длинная — целое число окон
        const bays = len < 2.2 ? len / 40 : Math.max(1, Math.round(len / 3)) / 4;
        if (base) quad(ax, az, bx, bz, 0, base, bays, 0, 1, ground, r, tint, 0.8);
        quad(ax, az, bx, bz, base, top, bays, 0, (floors * storey) / 12, style, r, tint, base ? 1 : 0.8);
      });
      if (small && n === 4) {
        // четырёхскатная крыша со свесом
        const peak = top + 1.9;
        ring.forEach(([ax, az], i) => {
          const [bx, bz] = ring[(i + 1) % 4], out = 1.1;
          const a = [house.x + (ax - house.x) * out, house.z + (az - house.z) * out], b = [house.x + (bx - house.x) * out, house.z + (bz - house.z) * out];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len;
          for (const [x, y, z] of [[b[0], top - 0.1, b[1]], [a[0], top - 0.1, a[1]], [house.x, peak, house.z]]) roof(x, y, z, nx * 0.4, 0.92, nz * 0.4);
        });
      } else {
        const outline = ring.map(([x, z]) => new THREE.Vector2(x, z));
        for (const f of THREE.ShapeUtils.triangulateShape(outline, [])) for (const i of [f[0], f[2], f[1]]) roof(ring[i][0], top - 0.45, ring[i][1]);
        if (h > 20 && city.blocked(house.x, house.z)) {
          // будка лифта на крыше
          const c = [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, z]) => [house.x + x, house.z + z]);
          c.forEach(([ax, az], i) => quad(ax, az, c[(i + 1) % 4][0], c[(i + 1) % 4][1], top - 0.5, top + 2.4, 0.04, 0, 0.05, 0, r, tint, 1));
          for (const i of [0, 2, 1, 0, 3, 2]) roof(c[i][0], top + 2.4, c[i][1]);
        }
      }
    }
    if (W.pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(W.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(W.nor, 3));
      geo.setAttribute('wall', new THREE.Float32BufferAttribute(W.wall, 4));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(W.col, 3));
      group.add(Object.assign(new THREE.Mesh(geo, walls), { castShadow: true, receiveShadow: true }));
      const top = new THREE.BufferGeometry();
      top.setAttribute('position', new THREE.Float32BufferAttribute(R.pos, 3));
      top.setAttribute('normal', new THREE.Float32BufferAttribute(R.nor, 3));
      top.setAttribute('uv', new THREE.Float32BufferAttribute(R.uv, 2));
      group.add(new THREE.Mesh(top, snow));
    }
    yield;

    const spot = new THREE.Object3D();
    const many = (geometry, material, list, y = 0) => {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach(([x, z, r, k], i) => {
        spot.position.set(x - ox, y, z - oz);
        spot.rotation.set(0, r, 0);
        spot.scale.setScalar(k);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = material !== pool;
      group.add(mesh);
      return mesh;
    };
    for (const [name, list] of [['tree_winter', trees], ['road_lamp', lamps], ['guard_rail', rails], ['snow_drift', drifts], ['traffic_light', masts], ['bus_stop', shelters]])
      if (list.length) for (const { geometry, material } of models[name]) many(geometry, material, list);
    if (heads3.length) {
      const mesh = new THREE.InstancedMesh(lensGeo, lens, heads3.length * 3);
      heads3.forEach((h, i) => Object.values(LENS).forEach(([dy], k) => {
        spot.position.set(h.x, h.y + dy, h.z);
        spot.rotation.set(0, h.r, 0);
        spot.scale.setScalar(1);
        spot.updateMatrix();
        mesh.setMatrixAt(i * 3 + k, spot.matrix);
        mesh.setColorAt(i * 3 + k, tint3.setHex(0));
      }));
      mesh.computeBoundingSphere();
      const dots = new THREE.Points(new THREE.BufferGeometry(), shine);
      for (const name of ['position', 'color']) dots.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(heads3.length * 6), 3));
      dots.frustumCulled = false;
      group.add(mesh, dots);
      group.userData.lamps = { mesh, dots, heads: heads3 };
    }
    if (pools.length) {
      many(poolGeo, pool, pools, 0.11).userData.night = true;
      const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(heads, 3)), halo);
      dots.userData.night = true;
      group.add(dots);
    }
    return group;
  }

  const tint3 = new THREE.Color();
  function relight(group, time) {
    const { mesh, dots, heads } = group.userData.lamps, at = dots.geometry.attributes.position, col = dots.geometry.attributes.color;
    let n = 0;
    heads.forEach((h, i) => {
      const s = signals.state(h.j, h.group, time);
      Object.entries(LENS).forEach(([name, [dy, hex]], k) => {
        const on = s === name || (s === 'ready' && name !== 'green');
        mesh.setColorAt(i * 3 + k, tint3.setHex(on ? hex : DARK[name]));
        if (!on) return;
        at.setXYZ(n, h.x + Math.sin(h.r) * 0.2, h.y + dy, h.z + Math.cos(h.r) * 0.2);
        tint3.multiplyScalar(0.8);
        col.setXYZ(n++, tint3.r, tint3.g, tint3.b);
      });
    });
    dots.geometry.setDrawRange(0, n);
    mesh.instanceColor.needsUpdate = at.needsUpdate = col.needsUpdate = true;
  }

  const shown = new Map(), stale = new Set();
  let job = null;
  const forget = (group) => {
    scene.remove(group);
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.isMesh && [walls, snow, asphalt, slush, white, yellow].includes(o.material)) o.geometry.dispose();
      else if (o.isPoints) o.geometry.dispose();
    });
  };

  return {
    // за кадр — не больше одного шага стройки, чтобы езда не дёргалась; all — построить сразу всё
    update(x, z, see, rich, all = false) {
      ground.position.set(Math.round(x / 8) * 8, 0, Math.round(z / 8) * 8);
      const want = new Map(city.around(x, z, see));
      for (const [k, group] of shown) if (!want.has(k)) {
        forget(group);
        shown.delete(k);
        stale.delete(k);
      }
      if (job && !want.has(job.k)) job = null;
      const order = [...want].filter(([k]) => !shown.has(k) || stale.has(k)).sort(([, a], [, b]) => Math.hypot((a.i + 0.5) * TILE - x, (a.j + 0.5) * TILE - z) - Math.hypot((b.i + 0.5) * TILE - x, (b.j + 0.5) * TILE - z));
      do {
        if (!job) {
          const next = order.shift();
          if (!next) return;
          job = { k: next[0], steps: build(next[1], rich) };
        }
        const { done, value } = job.steps.next();
        if (done) {
          if (shown.has(job.k)) forget(shown.get(job.k));
          stale.delete(job.k);
          shown.set(job.k, value);
          scene.add(value);
          job = null;
        }
      } while (all && (job || order.length));
    },
    // огни светофоров; time — общее время сервера
    signals(time) { for (const group of shown.values()) if (group.userData.lamps) relight(group, time); },
    marks(x, z, far) { for (const m of marks) m.visible = Math.hypot(m.position.x - x, m.position.z - z) < far + 120; },
    rebuild() {
      // старые куски стоят, пока не готова замена: иначе дорога на миг исчезнет
      for (const k of shown.keys()) stale.add(k);
      job = null;
    },
    setNight(k) {
      light.night.value = k;
      pool.opacity = k * 0.42;
      halo.opacity = k * 0.8;
      for (const group of shown.values()) for (const o of group.children) if (o.userData.night) o.visible = k > 0.05;
    },
  };
}
