// Снег в воздухе, снежные брызги из-под колёс, дым из трубы и следы шин
import * as THREE from 'three';
import { GRADE } from '../grade.js';
import { glow } from '../glow.js';
import { createFlakes } from './shine.js';
import { createFlight, createRain } from './rain.js';

function softDot() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
  const g = canvas.getContext('2d'), grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, '#ffffffff');
  grad.addColorStop(0.5, '#ffffffb0');
  grad.addColorStop(1, '#ffffff00');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

// рисунок протектора: ёлочка по дну колеи, по краям полосы чисто — там снежные валы
function treadMap() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#8f98ab';
  g.lineWidth = 5;
  for (let y = -32; y < 96; y += 16) {
    g.beginPath();
    g.moveTo(9, y + 14);
    g.lineTo(30, y);
    g.moveTo(34, y + 4);
    g.lineTo(55, y + 18);
    g.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// облако частиц, где у каждой свой размер и прозрачность: клубы растут и тают
function cloud(scene, n, map) {
  const make = (size) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry().setAttribute('position', make(3)).setAttribute('look', make(3)); // look: размер, прозрачность, серость
  const uniforms = { glowMap: glow.glowMap, glowBox: glow.glowBox, map: { value: map }, tall: { value: 600 }, light: { value: new THREE.Color(1, 1, 1) } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 look; uniform float tall; uniform sampler2D glowMap; uniform vec4 glowBox; varying vec2 v; varying vec3 vLamp;
void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); v = look.yz;
  v.x *= smoothstep(0.5, 2.4, -at.z); // у самой камеры клуб тает, а не закрывает экран
  vec3 lamp = texture2D(glowMap, (position.xz - glowBox.xy) * glowBox.z).rgb; vLamp = lamp * max(lamp.r, lamp.b) * glowBox.w * 2.2; // под фонарём клуб светится
  gl_Position = projectionMatrix * at;
  vec4 front = projectionMatrix * (at + vec4(0.0, 0.0, min(look.x * 0.5, 0.9), 0.0)); // клуб не режется о дорогу ровной чертой
  if (front.w > 0.1) gl_Position.z = front.z / front.w * gl_Position.w;
  gl_PointSize = look.y > 0.0 ? min(look.x * projectionMatrix[1][1] * tall * 0.5 / max(0.4, -at.z), min(tall * 0.35, 320.0)) : 0.0; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 light; varying vec2 v; varying vec3 vLamp;
void main() { float a = texture2D(map, gl_PointCoord).a * v.x; if (a < 0.004) discard; gl_FragColor = vec4((light + vLamp) * v.y, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${GRADE}
}` }));
  points.frustumCulled = false;
  points.layers.set(1); // в зеркалах дым и снег из-под колёс не рисуем: у самой камеры они закрывают весь вид
  scene.add(points);
  const pos = geo.attributes.position, look = geo.attributes.look, list = Array.from({ length: n }, () => ({ life: 0 }));
  let next = 0;
  return {
    uniforms,
    // life — секунды, grow — на сколько вырастает за секунду, fall — ускорение вниз (дым — отрицательное)
    base: 0,
    add(x, y, z, vx, vy, vz, { life, size, grow, alpha, fall, shade = 1, drag = 1 }) {
      const i = next++ % n;
      Object.assign(list[i], { life, whole: life, vx, vy, vz, size, grow, alpha, fall, shade, drag });
      pos.setXYZ(i, x, y + this.base, z);
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        const q = list[i];
        if (q.life <= 0) continue;
        q.life -= dt;
        const slow = Math.exp(-q.drag * dt), k = Math.max(0, q.life / q.whole);
        q.vx *= slow;
        q.vz *= slow;
        q.vy -= q.fall * dt;
        q.size += q.grow * dt;
        pos.setXYZ(i, pos.getX(i) + q.vx * dt, Math.max(this.base + 0.04, pos.getY(i) + q.vy * dt), pos.getZ(i) + q.vz * dt);
        look.setXYZ(i, q.size, q.life > 0 ? q.alpha * Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 8 + 0.3) : 0, q.shade);
      }
      pos.needsUpdate = look.needsUpdate = true;
    },
  };
}

const rnd = (v = 1) => (Math.random() - 0.5) * 2 * v;

export function createFx(scene) {
  const map = softDot();
  const flakes = createFlakes(scene), rain = createRain(scene), flight = createFlight(scene), falling = [flakes, rain, flight], screen = new THREE.Vector2();
  const snow = cloud(scene, 520, map), smoke = cloud(scene, 150, map);
  let much = 1, leaves = 1;

  // следы: лента из отрезков, самые старые переписываются. Поперёк отрезка шесть точек: край вала, гребень, дно колеи, гребень, край.
  // В глубоком снегу гребни подняты, поэтому колея объёмная; освещает её то же солнце, что и снег вокруг
  const MARKS = 700, ACROSS = 6, POINTS = ACROSS * 2;
  let base = 0;
  const trail = new THREE.BufferGeometry(), dyn = (n) => new THREE.BufferAttribute(new Float32Array(MARKS * POINTS * n), n).setUsage(THREE.DynamicDrawUsage);
  trail.setAttribute('position', dyn(3)).setAttribute('normal', dyn(3)).setAttribute('color', dyn(4)).setAttribute('uv', dyn(2));
  trail.attributes.position.array.fill(-50);
  trail.setIndex(Array.from({ length: MARKS }, (_, m) => Array.from({ length: ACROSS - 1 }, (_, k) => { const i = m * POINTS + k; return [i, i + 1, i + ACROSS, i + 1, i + ACROSS + 1, i + ACROSS]; })).flat(2));
  const tracks = new THREE.Mesh(trail, new THREE.MeshLambertMaterial({ map: treadMap(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  tracks.material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  tracks.frustumCulled = false;
  tracks.receiveShadow = true;
  scene.add(tracks);
  const SNOWY = [0.42, 0.47, 0.58], BERM = [0.93, 0.95, 1], EARTH = [0.18, 0.14, 0.09], RUBBER = [0.05, 0.05, 0.055];
  const LANE = [0.02, 0.05, 0.12, 0.88, 0.95, 0.98];
  let path = 0;
  // from, to — { x, z, y, r }: r — насколько глубока колея, 0…1; half — полширины шины
  function strip(from, to, half, floor, ink) {
    const m = mark++ % MARKS, dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz) || 1, rx = -dz / len, rz = dx / len, { position, normal, color, uv } = trail.attributes;
    path = (path + len) % 1000;
    for (const [row, w] of [from, to].entries()) {
      const r = w.r, bank = half + 0.05 + 0.09 * r, out = half + 0.12 + 0.34 * r, rise = 0.24 * r, dark = ink * (1 - 0.45 * r);
      const line = [[-out, 0, BERM, 0, -0.25], [-bank, rise, BERM, r > 0.1 ? Math.min(1, 0.45 + r) : 0, 0], [-half, 0.005, floor, dark, 0.75 * r], [half, 0.005, floor, dark, -0.75 * r], [bank, rise, BERM, r > 0.1 ? Math.min(1, 0.45 + r) : 0, 0], [out, 0, BERM, 0, 0.25]];
      line.forEach(([s, up, c, a, tilt], k) => {
        const i = m * POINTS + row * ACROSS + k, n = Math.hypot(1, tilt);
        position.setXYZ(i, w.x + rx * s, w.y + up, w.z + rz * s);
        normal.setXYZ(i, (rx * tilt) / n, 1 / n, (rz * tilt) / n);
        color.setXYZW(i, c[0], c[1], c[2], a);
        uv.setXY(i, LANE[k], (path - (row ? 0 : len)) * 2.2);
      });
    }
    for (const a of [position, normal, color, uv]) {
      a.addUpdateRange(m * POINTS * a.itemSize, POINTS * a.itemSize);
      a.needsUpdate = true;
    }
  }
  const last = [null, null, null, null];
  let mark = 0;
  const some = (rate) => { // дробное число частиц за кадр: 0,3 — это одна в трёх кадрах
    const n = rate * much;
    return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  };

  // брызги из-под одного колеса; out — вбок от машины (наружу поворота), power 0…1
  // stuff: snow — снег, water — брызги из луж, dust — земля и пыль с газона
  const STUFF = { snow: { alpha: 0.42, lumps: 0.95, shade: 1 }, water: { alpha: 0.17, lumps: 0.4, shade: 0.8 }, dust: { alpha: 0.2, lumps: 0.55, shade: 0.34 } };
  function spray(w, heading, speed, out, power, dt, stuff) {
    const own = STUFF[stuff];
    const fx = Math.sin(heading), fz = Math.cos(heading), rx = -fz, rz = fx, v = Math.min(18, Math.abs(speed)), back = -Math.sign(speed);
    for (let i = some(power * dt * 95); i > 0; i--) {
      const side = out * (0.18 + Math.random() * 0.4) * v, along = back * v * (0.08 + Math.random() * 0.2);
      snow.add(w.x + rnd(0.12), 0.1 + Math.random() * 0.12, w.z + rnd(0.12), fx * along + rx * side + rnd(0.7), 0.8 + Math.random() * 0.16 * v * power, fz * along + rz * side + rnd(0.7),
        { life: 0.55 + Math.random() * 0.5, size: 0.22 + Math.random() * 0.2, grow: 1.5 + power, alpha: own.alpha, shade: own.shade, fall: 5.5, drag: 1.4 });
    }
    // комки, которые летят дальше пыли
    for (let i = some(power * dt * 55); i > 0; i--) {
      const side = out * (0.25 + Math.random() * 0.5) * v, along = back * v * Math.random() * 0.3;
      snow.add(w.x, 0.12, w.z, fx * along + rx * side + rnd(0.8), 1.4 + Math.random() * 0.2 * v, fz * along + rz * side + rnd(0.8), { life: 0.7, size: 0.05 + Math.random() * 0.06, grow: 0, alpha: own.lumps, shade: own.shade, fall: 9.8, drag: 0.4 });
    }
  }

  return {
    setFlakes(n, puffs = 1) {
      flakes.count(n);
      rain.count(Math.round(n / 3.4));
      leaves = Math.min(1, n / 9000);
      much = puffs;
    },
    dress: (season) => flight.dress(season),
    // ночью снег и дым не светятся сами
    light(day, tall) {
      for (const c of [snow, smoke]) {
        c.uniforms.light.value.setRGB(0.3 + day * 0.7, 0.33 + day * 0.67, 0.42 + day * 0.58);
        c.uniforms.tall.value = tall;
      }
      for (const f of falling) f.uniforms.air.value.setRGB(0.2 + day * 0.8, 0.21 + day * 0.79, 0.26 + day * 0.74);
    },
    // фары: откуда и куда светят, сила; в луче снежинки вспыхивают
    beam(x, y, z, heading, power) {
      for (const { uniforms } of falling) {
        uniforms.nose.value.set(x, y + 0.7, z);
        uniforms.beam.value.set(Math.sin(heading), Math.cos(heading), power, 0);
      }
    },
    floor(y) { base = snow.base = smoke.base = y; }, // высота дороги под машиной
    break: () => last.fill(null), // машину переставили: следы не тянем через весь город
    // пар из выхлопной трубы: зимой он виден всегда, под газом гуще; rate 0…1
    exhaust(x, z, heading, speed, rate, dt, y = 0.3) {
      for (let i = some(rate * dt * 26); i > 0; i--) smoke.add(x + rnd(0.04), y, z + rnd(0.04), Math.sin(heading) * (speed * 0.35 - 1.3) + rnd(0.25), 0.15 + Math.random() * 0.25, Math.cos(heading) * (speed * 0.35 - 1.3) + rnd(0.25),
        { life: 0.9 + Math.random() * 0.9, size: 0.12, grow: 0.75, alpha: 0.16 + rate * 0.14, fall: -0.28, shade: 0.9 - rate * 0.12, drag: 1.5 });
    },
    // след ботинка на снегу и пар изо рта
    print(x, y, z, h) {
      const fx = Math.sin(h) * 0.15, fz = Math.cos(h) * 0.15;
      strip({ x: x - fx, z: z - fz, y: y + 0.02, r: 0.08 }, { x: x + fx, z: z + fz, y: y + 0.02, r: 0.08 }, 0.055, SNOWY, 0.4);
    },
    breath(x, y, z, h, speed) {
      for (let i = 0; i < 3; i++) smoke.add(x, y, z, Math.sin(h) * (0.5 + speed + rnd(0.15)), 0.08, Math.cos(h) * (0.5 + speed + rnd(0.15)), { life: 0.9, size: 0.07, grow: 0.32, alpha: 0.2, fall: -0.15, shade: 0.95, drag: 2.4 });
    },
    puff(x, z, heading) {
      for (let i = 0; i < 5; i++) smoke.add(x, 0.3, z, -Math.sin(heading) * (1 + Math.random() * 2), 0.2, -Math.cos(heading) * (1 + Math.random() * 2), { life: 1.1, size: 0.16, grow: 1.1, alpha: 0.32, fall: -0.3, shade: 0.42, drag: 2 });
    },
    // брызги и пена на мойке
    spray(x, y, z, vx, vy, vz, { size, grow, life, alpha }) {
      snow.add(x, y - snow.base, z, vx, vy, vz, { life, size, grow, alpha, fall: 5, shade: 1, drag: 1.6 });
    },
    // облачко снега с веток или пыль от упавшего
    heap(x, y, z, white) {
      for (let i = 0; i < 3; i++) snow.add(x + rnd(0.4), y - snow.base, z + rnd(0.4), rnd(0.9), rnd(0.4), rnd(0.9), { life: 0.9 + Math.random() * 0.9, size: 0.5 + Math.random() * 0.5, grow: 0.9, alpha: white ? 0.5 : 0.2, shade: white ? 1 : 0.42, fall: white ? 2.6 : 0.3, drag: 1.6 });
    },
    // шлейф за соседней машиной: зимой снежная пыль, в дождь водяная
    wake(x, y, z, heading, speed, sky, dt) {
      const white = sky.cover > 0.5, wet = !white && sky.soak > 0.25;
      if (!white && !wet) return;
      const own = STUFF[white ? 'snow' : 'water'], fast = Math.min(1, speed / 18), sin = Math.sin(heading), cos = Math.cos(heading);
      for (let i = some(dt * 22 * fast); i > 0; i--) snow.add(x + rnd(0.8), y + 0.15 - snow.base, z + rnd(0.8), sin * speed * 0.35 + rnd(0.8), 0.7 + Math.random() * 0.9 * fast, cos * speed * 0.35 + rnd(0.8), { life: 0.8 + Math.random() * 0.7, size: 0.4 + Math.random() * 0.4, grow: 1.7, alpha: own.alpha * 0.55, shade: own.shade, fall: 0.9, drag: 1.5 });
    },
    // чёрный дым из-под разбитого капота
    burn(x, y, z) {
      smoke.add(x + rnd(0.25), y - smoke.base, z + rnd(0.2), rnd(0.25), 0.9 + Math.random() * 0.5, rnd(0.25), { life: 1.8 + Math.random(), size: 0.35, grow: 0.8, alpha: 0.34, fall: -0.35, shade: 0.2, drag: 0.8 });
    },
    // wheels: передние левое и правое, задние левое и правое
    update(dt, eye, wheels, { rut = null, tyre = 0.1, plow = 0, speed, heading, steer = 0, slip = 0, gas = 0, spin = 0, offroad, sliding, under = false, snowy = false, gust = 0.6, sky, inside = false, renderer }) {
      // в тоннеле ни снега, ни дождя
      flakes.update(dt, eye, base, gust, under, sky.snow);
      rain.update(dt, eye, base, sky, under, inside, renderer.getDrawingBufferSize(screen));
      flight.update(dt, eye, base, sky, under, leaves);
      const white = sky.cover > 0.5, wet = !white && sky.soak > 0.25, stuff = white ? 'snow' : wet && !offroad ? 'water' : 'dust', loose = white ? 1 : wet && !offroad ? sky.soak * 0.8 : offroad ? 0.55 : 0; // сухой асфальт не пылит

      const v = Math.abs(speed);
      if (v > 1.5 && !under && loose) {
        const fast = Math.min(1, v / 16), turn = Math.abs(steer), away = -Math.sign(steer || 1); // поворот направо — снег летит влево
        for (const w of wheels.slice(0, 2)) spray(w, heading, speed, away, (turn > 0.15 ? turn * fast * (offroad ? 1 : 0.75) : offroad ? fast * 0.35 : fast * (wet ? 0.3 : 0.05)) * loose, dt, stuff);
        for (const [i, w] of wheels.slice(2).entries()) spray(w, heading, speed, sliding ? Math.sign(slip) : (i ? 1 : -1) * 0.3, (sliding ? 1 : turn > 0.3 ? turn * fast * 0.6 : Math.max(spin, offroad ? 0.5 * fast + gas * 0.3 : fast * (wet ? 0.5 : 0.12))) * loose, dt, stuff);
      }
      // нос пашет сугроб: снег расходится волной на обе стороны
      if (white && plow > 0.05 && v > 2.5 && !under) for (const [i, w] of wheels.slice(0, 2).entries()) spray(w, heading, speed, i ? 1 : -1, plow * Math.min(1, v / 10) * 0.9, dt, 'snow');
      // на сухом асфальте в заносе дымят шины
      if (!white && !wet && !offroad && !under && v > 4 && (sliding || spin > 0.4)) for (const w of wheels.slice(2)) for (let i = some(dt * 22); i > 0; i--) smoke.add(w.x + rnd(0.1), 0.15, w.z + rnd(0.1), rnd(0.6), 0.35, rnd(0.6), { life: 1.1 + Math.random() * 0.7, size: 0.3, grow: 1.5, alpha: 0.16, fall: -0.2, shade: 0.85, drag: 1.6 });
      snow.update(dt);
      smoke.update(dt);

      wheels.forEach((w, n) => {
        const from = last[n], y = base + 0.1, deep = rut?.[n] ?? 0;
        if (!from) return void (last[n] = { x: w.x, z: w.z, y, r: deep });
        const len = Math.hypot(w.x - from.x, w.z - from.z);
        if (len < (deep > 0.1 ? 0.45 : 0.7)) return;
        const to = { x: w.x, z: w.z, y, r: from.r + (deep - from.r) * 0.45 };
        last[n] = to;
        if (len > 6 || under || !(offroad || (sliding && !wet) || (snowy && white))) return; // на заснеженной улице след остаётся всегда
        strip(from, to, tyre, white ? SNOWY : offroad ? EARTH : RUBBER, white ? 0.62 : 0.34);
      });
    },
  };
}
