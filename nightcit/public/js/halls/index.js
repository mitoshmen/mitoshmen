// Залы за дверями на улицах. Весь свет посчитан заранее в Blender (tools/build_halls.py): стенам — картой, мебели — в вершины,
// поэтому ламп в игре нет и зал одинаково красив на слабом и на сильном телефоне.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { animate, makeAvatar } from '../avatar.js';
import { waiter } from '../places/club.js';
import { createDrill, loadMoves } from './drill.js';
import { HALLS, MOVES, RADIUS, SCALE, SET, CARDIO, effort, local, place } from './plan.js';
import { createScreens } from './screens.js';

const $ = (id) => document.getElementById(id);
const RANGE = '4.0'; // как в tools/hall_kit.py: в файле лежит корень из света / RANGE
// яркость зала по каналам (глаз привыкает к тёплым лампам, камера — нет), свет на людях (небо, солнце), блеск пола
const MOOD = {
  lounge: { gain: [1.8, 2.5, 3.7], people: [1, 0.35], tint: 0xffd9b0, floor: 0.88 }, restaurant: { gain: [1, 1.1, 1.25], people: [0.95, 0.3], tint: 0xffe6c8, floor: 0.9 },
  kaspi: { calm: 0.85, gain: [1, 1, 1], people: [1.15, 0.34], tint: 0xffffff, floor: 0.86 }, freedom: { calm: 0.9, gain: [1, 1, 1], people: [1.05, 0.32], tint: 0xffffff, floor: 0.82 },
  gym: { calm: 0.86, gain: [1.25, 1.25, 1.25], people: [0.95, 0.3], tint: 0xf2f6ff, floor: 0.95 },
};
const lit = (m, gain, edit, calm = 1) => { // calm — насколько приглушить кричащие цвета
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, ${calm.toFixed(2)});`);
    edit(s, `vec3(${gain.map((v) => v.toFixed(2))})`);
  };
  return m;
};
const inVertices = (light) => (s, gain) => {
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb *= vColor.rgb * vColor.rgb${light ? ` * ${RANGE} * ${gain}` : ''};`);
};
const inMap = (s, gain) => {
  s.fragmentShader = s.fragmentShader.replace('lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI', `lightMapTexel.rgb * lightMapTexel.rgb * ${RANGE} * ${gain}`);
};

export function createHalls({ scene, world, self, note, weak, day, others, bank, heist = () => null }) {
  const kept = new Map(), textures = new THREE.TextureLoader();
  let now = null, training = null, near = null, shadows = null;
  const pic = (url, set = {}) => Object.assign(textures.load(url), set);

  async function build(id) {
    const h = HALLS[id], mood = MOOD[id], few = weak();
    const [file, plan] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`models/halls/${id}.glb`).then((g) => g.scene),
      fetch(`models/halls/${id}.json`).then((r) => r.json()), id === 'gym' ? loadMoves() : null,
    ]);
    const light = pic(`models/halls/${id}-light.webp`, { flipY: false, channel: 1, generateMipmaps: false, minFilter: THREE.LinearFilter });
    const env = pic(`models/halls/${id}-env.webp`, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.SRGBColorSpace });
    const screens = createScreens(id), looks = new Map(), views = [], root = new THREE.Group(), stay = [];
    const look = (m, arch) => {
      const key = `${arch}:${m.name}`;
      if (looks.has(key)) return looks.get(key);
      const map = m.map ?? null, set = { fog: false, map, color: map ? 0xffffff : m.color };
      let out;
      if (map) map.anisotropy = few ? 1 : 4;
      if (m.name.startsWith('screen_view') || m.name === 'mirror' || m.name.startsWith('screen_')) {
        out = new THREE.MeshBasicMaterial({ fog: false });
        if (m.name === 'screen_view') views.push(out);
        else if (m.name === 'mirror') Object.assign(out, { color: new THREE.Color(0xaab2ba), envMap: env, reflectivity: 1 });
        else out.map = screens.texture(m.name.slice(7));
      } else if (m.name === 'glass') out = new THREE.MeshBasicMaterial({ fog: false, color: 0xbfd2dc, transparent: true, opacity: 0.1, depthWrite: false });
      else if (arch) {
        out = lit(new THREE.MeshBasicMaterial({ ...set, lightMap: light }), mood.gain, inMap, mood.calm);
        if (m.name === 'floor' && !few) Object.assign(out, { transparent: true, opacity: mood.floor }); // под полом — отражение зала
      } else if (m.name.includes('glow')) out = lit(new THREE.MeshBasicMaterial({ fog: false, vertexColors: true }), [1, 1, 1], inVertices(false));
      else {
        out = lit(new THREE.MeshBasicMaterial({ ...set, color: 0xffffff, side: THREE.DoubleSide, vertexColors: true }), mood.gain, inVertices(true), mood.calm);
        if (m.name.includes('metal')) Object.assign(out, { envMap: env, reflectivity: 0.75, combine: THREE.MixOperation });
      }
      out.name = m.name;
      out.customProgramCacheKey = () => `hall:${arch}:${m.name.includes('glow')}:${m.name.startsWith('screen')}:${mood.gain}:${mood.calm}`;
      looks.set(key, out);
      return out;
    };
    const floors = [];
    file.traverse((o) => {
      if (!o.isMesh) return;
      const arch = !!o.geometry.attributes.uv1;
      o.material = look(o.material, arch);
      if (o.material.transparent) o.renderOrder = o.material.name === 'floor' ? 1 : 2;
      
      o.matrixAutoUpdate = true;
    });
    const at = place(h, 0, 0);
    root.position.set(at.x, 0, at.z);
    root.scale.setScalar(SCALE);
    root.add(file);
    if (!few && mood.floor < 1) { // отражение в полированном полу: тот же зал вверх ногами
      const low = file.clone();
      low.scale.y *= -1;
      const drop = [];
      low.traverse((o) => { if (o.isMesh && (o.material.name === 'floor' || o.material.name === 'glass')) drop.push(o); });
      for (const o of drop) o.removeFromParent();
      root.add(low);
    }
    if (!few) file.traverse((o) => { // зеркало в фитнесе: видно зал и себя; на слабом телефоне — готовый снимок зала
      if (o.material?.name !== 'mirror') return;
      const at = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrix), size = at.getSize(new THREE.Vector3()), mid = at.getCenter(new THREE.Vector3());
      const glass = new Reflector(new THREE.PlaneGeometry(size.x, size.y), { textureWidth: 1024, textureHeight: 256, color: 0xc4c9ce, clipBias: 0.002, multisample: 0 });
      glass.position.copy(mid).add(new THREE.Vector3(0, 0, 0.004));
      root.add(glass);
      o.visible = false;
    });
    // за окнами, дальше картинки, — цвет вечера, а не небо города
    const night = new THREE.Mesh(new THREE.BoxGeometry(h.w + 8, 20, h.d + 8).translate(0, 4, -h.d / 2), new THREE.MeshBasicMaterial({ color: 0x1b2233, side: THREE.BackSide, fog: false }));
    root.add(night);
    // город за окнами
    const town = views.length ? ['day', 'night'].map((n) => pic(`models/halls/street-${n}.webp`, { flipY: false, colorSpace: THREE.SRGBColorSpace })) : null;
    if (town) for (const v of views) {
      v.map = town[1];
      v.onBeforeCompile = (s) => {
        s.uniforms.noon = { value: town[0] };
        s.uniforms.day = v.userData.day ??= { value: 0 };
        s.fragmentShader = `uniform sampler2D noon; uniform float day;\n${s.fragmentShader}`.replace('#include <map_fragment>', 'vec2 seen = vec2(vMapUv.x, 0.08 + vMapUv.y * 0.84); diffuseColor.rgb *= mix(texture2D(map, seen).rgb, texture2D(noon, seen).rgb, day);');
      };
      v.customProgramCacheKey = () => 'hall:view';
    }
    const seats = plan.seats.map(([x, y, turn, up]) => ({ ...place(h, x, y), y: up * SCALE, ry: (turn * Math.PI) / 180 }));
    const people = [], drills = [];
    for (const [name, face, where, turn, sit] of plan.people) {
      if (few && sit && people.length % 2) { people.push(null); continue; }
      const a = makeAvatar(/^(Гост|Клиент|Трейдер)/.test(name) ? null : name, { hat: false, ...face }), spot = Array.isArray(where) ? { ...place(h, ...where), y: 0, ry: (turn * Math.PI) / 180 } : seats[where];
      a.root.position.set(spot.x, spot.y, spot.z);
      a.root.rotation.y = spot.ry;
      people.push({ a, sit, spot, tag: a.root.children.find((o) => o.isSprite) });
      people.at(-1).tag?.scale.multiplyScalar(0.62);
      stay.push(a.root);
    }
    (plan.stations ?? []).forEach(([name, x, y, turn, who], i) => {
      const spot = { ...place(h, x, y), ry: (turn * Math.PI) / 180 }, d = createDrill(name, who ?? 0, spot, looks);
      stay.push(d.parts);
      if (who !== null && !(few && i % 2)) {
        const colors = [0x2f6fd0, 0xd23b5c, 0x2a2d35, 0x3aa07a];
        d.join(makeAvatar(null, { g: who, outfit: 0, hair: i % 3, hairColor: 0, skin: 1 + (i % 2), color: colors[i % 4], hat: false }));
        stay.push(d.guest.root);
        d.busy = true;
      }
      drills.push(d);
    });
    let server = null, serve = null;
    if (plan.waiter) {
      const point = ([x, y]) => { const p = place(h, x, y); return new THREE.Vector3(p.x, 0, p.z); };
      server = waiter(scene, plan.waiter[0], { hat: false, ...plan.waiter[1] }, plan.lane.map(point), point(plan.tap), (fn) => { serve = fn; });
    }
    scene.add(root, ...stay);
    return { h, mood, plan, root, screens, seats, people, drills, stay, views, server, get serve() { return serve; } };
  }
  const load = (id) => {
    if (!kept.has(id)) kept.set(id, build(id).catch((e) => {
      kept.delete(id);
      throw e;
    }));
    return kept.get(id);
  };

  // мягкая тень под каждым: без неё человек «висит» над полом
  function shade(list) {
    if (!shadows) {
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(0.45, 'rgba(0,0,0,.3)'); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }), 48);
      shadows.frustumCulled = false;
      shadows.renderOrder = 1.5;
      scene.add(shadows);
    }
    const m = new THREE.Matrix4();
    let n = 0;
    for (const p of list) if (n < 48) shadows.setMatrixAt(n++, m.makeTranslation(p.x, (p.y ?? 0) + 0.025, p.z));
    shadows.count = n;
    shadows.instanceMatrix.needsUpdate = true;
    shadows.visible = true;
  }

  // ---------- тренировка ----------
  function start(d) {
    training = { d, from: { x: self.x, z: self.z, ry: self.ry }, time: 0, sets: 0 };
    d.borrow();
    Object.assign(self, { x: d.spot.x, z: d.spot.z, y: 0, ry: d.spot.ry });
    $('lesson').hidden = false;
    $('lesson-heart').hidden = true;
    $('lesson-title').textContent = MOVES[d.name];
    $('lesson-row').replaceChildren(Object.assign(document.createElement('button'), { type: 'button', textContent: 'Закончить', onclick: stop }));
  }
  function stop() {
    if (!training) return;
    const { d, from, time: spent } = training;
    training = null;
    d.release();
    Object.assign(self, from);
    $('lesson').hidden = true;
    if (spent > 4) note(`${MOVES[d.name]}: ${effort(d.name, spent, d.long)}. Молодец!`);
  }
  function use(u) {
    if (u.drill) return start(u.drill);
    bank(u);
  }
  function closest() {
    const [p, q] = local(now.h, self.x, self.z);
    let best = null, far = Infinity;
    for (const u of now.plan.uses) {
      const d = Math.hypot(p - u.x, q - u.y);
      if (u.kind !== 'menu' && d < u.r && d < far) [best, far] = [u, d];
    }
    for (const d of now.drills) {
      const away = Math.hypot(self.x - d.spot.x, self.z - d.spot.z);
      if (!d.busy && away < 2.6 && away < far) [best, far] = [{ kind: 'gym', title: MOVES[d.name], drill: d }, away];
    }
    return best;
  }
  $('hall-use').onclick = () => near && use(near);
  $('lesson-close').addEventListener('click', stop);
  addEventListener('keydown', (e) => {
    if (!now || e.repeat || (e.target instanceof Element && e.target.matches('input'))) return;
    if (training && (e.code === 'Escape' || e.code === 'KeyF')) stop();
    else if (e.code === 'KeyF' && !$('hall-use').hidden) $('hall-use').click();
  });

  return {
    load,
    get open() { return !!now; },
    get id() { return now?.h.hall ?? null; },
    get seats() { return now.seats; },
    get ceiling() { return now.h.high - 0.25; },
    get training() { return !!training; },
    get tint() { return now.mood.tint; },
    order: (o) => now?.server?.order(o),
    stop,
    blocked(x, z, up = 0) {
      const { plan, h } = now, [p, q] = local(h, x, z), r = RADIUS / SCALE, high = up / SCALE;
      if (p < -h.w / 2 + r || p > h.w / 2 - r || q > h.d - r) return true;
      return plan.solids.some(([x1, y1, x2, y2, top]) => high < top && p > x1 - r && p < x2 + r && q > y1 - r && q < y2 + r);
    },
    async enter(id) {
      now = await load(id);
      for (const o of [now.root, ...now.stay]) o.visible = true;
      document.body.classList.add('at-college');
      const [x1, z1, x2, z2] = now.h.room;
      world.away({ x: 200, y: 0, z: (z1 + z2) / 2 }, [x1 - 1, z1 - 8, x2 + 1, z2 + 4], true); // свет ламп от часа не зависит
      world.dim(...now.mood.people);
      near = null;
    },
    leave() {
      if (!now) return;
      stop();
      for (const o of [now.root, ...now.stay]) o.visible = false;
      now.server?.hide();
      if (shadows) shadows.visible = false;
      $('hall-use').hidden = $('hall-rob').hidden = true;
      document.body.classList.remove('at-college');
      now = null;
      world.away(null);
      world.dim(1, 1);
    },
    // раз в кадр, пока гость внутри; avatar — сам игрок
    frame(dt, t, camera, avatar) {
      if (!now) return;
      now.serve?.(t, camera);
      now.screens.frame(t, weak());
      for (const v of now.views) if (v.userData.day) v.userData.day.value = day();
      for (const p of now.people) if (p) {
        const scared = !!heist()?.on; // все садятся на пол и не мешают
        animate(p.a, t + p.spot.x, dt, false, p.sit || scared);
        if (!p.sit) p.a.root.position.y = p.spot.y - (scared ? 0.52 : 0);
        const far = camera.position.distanceTo(p.a.root.position);
        if (p.tag) p.tag.visible = far > 3.6 && far < 8; // имена издали закрывали бы вывески
      }
      if (training) {
        const was = Math.floor(training.time / training.d.long);
        training.time += dt;
        const n = Math.floor(training.time / training.d.long);
        $('lesson-text').textContent = effort(training.d.name, training.time, training.d.long);
        if (n > was && n % SET === 0 && !CARDIO.has(training.d.name)) note(`Подход ${n / SET} готов 💪`, 2500);
      }
      for (const d of now.drills) d.frame(dt, d === training?.d ? avatar : null);
      near = training || heist()?.on ? null : closest();
      $('hall-use').hidden = !near;
      const desk = !near || near.drill || !['kaspi', 'freedom'].includes(now.h.hall) || near.title === 'Банкомат' || near.title === 'Биржа';
      if ($('hall-rob').hidden !== desk) $('hall-rob').hidden = desk;
      if (near) $('hall-use').textContent = near.drill ? `🏋 ${near.title}` : `🏦 ${near.title}`;
      shade([...now.people.filter((p) => p && !p.sit).map((p) => p.spot), ...(training ? [] : self.sit ? [] : [self]), ...others().filter((p) => !p.sit && p.z < -40)]);
    },
  };
}
