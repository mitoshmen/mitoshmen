// Снег в воздухе, снежные брызги из-под колёс, дым из трубы и следы шин
import * as THREE from 'three';
import { GRADE } from '../grade.js';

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

// облако частиц, где у каждой свой размер и прозрачность: клубы растут и тают
function cloud(scene, n, map) {
  const make = (size) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry().setAttribute('position', make(3)).setAttribute('look', make(3)); // look: размер, прозрачность, серость
  const uniforms = { map: { value: map }, tall: { value: 600 }, light: { value: new THREE.Color(1, 1, 1) } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 look; uniform float tall; varying vec2 v;
void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); v = look.yz; gl_Position = projectionMatrix * at;
  vec4 front = projectionMatrix * (at + vec4(0.0, 0.0, min(look.x * 0.5, 0.9), 0.0)); // клуб не режется о дорогу ровной чертой
  if (front.w > 0.1) gl_Position.z = front.z / front.w * gl_Position.w;
  gl_PointSize = look.y > 0.0 ? min(look.x * projectionMatrix[1][1] * tall * 0.5 / max(0.4, -at.z), tall * 0.7) : 0.0; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 light; varying vec2 v;
void main() { float a = texture2D(map, gl_PointCoord).a * v.x; if (a < 0.004) discard; gl_FragColor = vec4(light * v.y, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${GRADE}
}` }));
  points.frustumCulled = false;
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
  const BOX = 44, TALL = 16;
  const flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(1400 * 3), 3)),
    new THREE.PointsMaterial({ map, color: 0xffffff, size: 0.13, transparent: true, opacity: 0.9, depthWrite: false }));
  flakes.frustumCulled = false;
  scene.add(flakes);
  const f = flakes.geometry.attributes.position.array;
  for (let i = 0; i < f.length; i += 3) [f[i], f[i + 1], f[i + 2]] = [Math.random() * BOX, Math.random() * TALL, Math.random() * BOX];
  const snow = cloud(scene, 520, map), smoke = cloud(scene, 150, map);
  let much = 1;

  // следы: лента из отрезков, самые старые переписываются
  const MARKS = 700;
  let base = 0;
  const tracks = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(MARKS * 18).fill(-50), 3)),
    new THREE.MeshBasicMaterial({ color: 0x4c5468, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }));
  tracks.frustumCulled = false;
  scene.add(tracks);
  const last = [null, null, null, null];
  let mark = 0;
  const some = (rate) => { // дробное число частиц за кадр: 0,3 — это одна в трёх кадрах
    const n = rate * much;
    return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  };

  // брызги из-под одного колеса; out — вбок от машины (наружу поворота), power 0…1
  function spray(w, heading, speed, out, power, dt) {
    const fx = Math.sin(heading), fz = Math.cos(heading), rx = -fz, rz = fx, v = Math.min(18, Math.abs(speed)), back = -Math.sign(speed);
    for (let i = some(power * dt * 95); i > 0; i--) {
      const side = out * (0.18 + Math.random() * 0.4) * v, along = back * v * (0.08 + Math.random() * 0.2);
      snow.add(w.x + rnd(0.12), 0.1 + Math.random() * 0.12, w.z + rnd(0.12), fx * along + rx * side + rnd(0.7), 0.8 + Math.random() * 0.16 * v * power, fz * along + rz * side + rnd(0.7),
        { life: 0.55 + Math.random() * 0.5, size: 0.22 + Math.random() * 0.2, grow: 1.5 + power, alpha: 0.42, fall: 5.5, drag: 1.4 });
    }
    // комки, которые летят дальше пыли
    for (let i = some(power * dt * 55); i > 0; i--) {
      const side = out * (0.25 + Math.random() * 0.5) * v, along = back * v * Math.random() * 0.3;
      snow.add(w.x, 0.12, w.z, fx * along + rx * side + rnd(0.8), 1.4 + Math.random() * 0.2 * v, fz * along + rz * side + rnd(0.8), { life: 0.7, size: 0.05 + Math.random() * 0.06, grow: 0, alpha: 0.95, fall: 9.8, drag: 0.4 });
    }
  }

  return {
    setFlakes(n, puffs = 1) {
      flakes.geometry.setDrawRange(0, n);
      much = puffs;
    },
    // ночью снег и дым не светятся сами
    light(day, tall) {
      for (const c of [snow, smoke]) {
        c.uniforms.light.value.setRGB(0.3 + day * 0.7, 0.33 + day * 0.67, 0.42 + day * 0.58);
        c.uniforms.tall.value = tall;
      }
    },
    floor(y) { base = snow.base = smoke.base = y; }, // высота дороги под машиной
    break: () => last.fill(null), // машину переставили: следы не тянем через весь город
    // пар из выхлопной трубы: зимой он виден всегда, под газом гуще; rate 0…1
    exhaust(x, z, heading, speed, rate, dt, y = 0.3) {
      for (let i = some(rate * dt * 26); i > 0; i--) smoke.add(x + rnd(0.04), y, z + rnd(0.04), Math.sin(heading) * (speed * 0.35 - 1.3) + rnd(0.25), 0.15 + Math.random() * 0.25, Math.cos(heading) * (speed * 0.35 - 1.3) + rnd(0.25),
        { life: 0.9 + Math.random() * 0.9, size: 0.12, grow: 0.75, alpha: 0.16 + rate * 0.14, fall: -0.28, shade: 0.9 - rate * 0.12, drag: 1.5 });
    },
    puff(x, z, heading) {
      for (let i = 0; i < 5; i++) smoke.add(x, 0.3, z, -Math.sin(heading) * (1 + Math.random() * 2), 0.2, -Math.cos(heading) * (1 + Math.random() * 2), { life: 1.1, size: 0.16, grow: 1.1, alpha: 0.32, fall: -0.3, shade: 0.42, drag: 2 });
    },
    // wheels: передние левое и правое, задние левое и правое
    update(dt, eye, wheels, { speed, heading, steer = 0, slip = 0, gas = 0, offroad, sliding, under = false, snowy = false }) {
      flakes.visible = !under; // в тоннеле снег не идёт
      for (let i = 0; i < flakes.geometry.drawRange.count * 3 && i < f.length; i += 3) {
        f[i + 1] -= dt * (1.1 + (i % 5) * 0.22);
        f[i] += dt * 0.6 * (0.5 + (i % 7) / 7);
        // снег остаётся на месте, когда едем: коробка со снежинками просто переносится вслед
        f[i] = eye.x - BOX / 2 + ((((f[i] - eye.x + BOX / 2) % BOX) + BOX) % BOX);
        f[i + 2] = eye.z - BOX / 2 + ((((f[i + 2] - eye.z + BOX / 2) % BOX) + BOX) % BOX);
        if (f[i + 1] < base) f[i + 1] += TALL;
        else if (f[i + 1] > base + TALL) f[i + 1] -= TALL;
      }
      flakes.geometry.attributes.position.needsUpdate = true;

      const v = Math.abs(speed);
      if (v > 1.5 && !under) {
        const fast = Math.min(1, v / 16), turn = Math.abs(steer), away = -Math.sign(steer || 1); // поворот направо — снег летит влево
        for (const w of wheels.slice(0, 2)) spray(w, heading, speed, away, turn > 0.15 ? turn * fast * (offroad ? 1 : 0.75) : offroad ? fast * 0.35 : fast * 0.05, dt);
        for (const [i, w] of wheels.slice(2).entries()) spray(w, heading, speed, sliding ? Math.sign(slip) : (i ? 1 : -1) * 0.3, sliding ? 1 : turn > 0.3 ? turn * fast * 0.6 : offroad ? 0.5 * fast + gas * 0.3 : fast * 0.12, dt);
      }
      snow.update(dt);
      smoke.update(dt);

      const pos = tracks.geometry.attributes.position;
      wheels.forEach((w, n) => {
        const from = last[n];
        if (!from) return void (last[n] = { x: w.x, z: w.z });
        const dx = w.x - from.x, dz = w.z - from.z, len = Math.hypot(dx, dz);
        if (len < 0.7) return;
        last[n] = { x: w.x, z: w.z };
        if (len > 6 || under || !(offroad || sliding || snowy)) return; // на заснеженной улице след остаётся всегда
        const nx = (-dz / len) * 0.1, nz = (dx / len) * 0.1, y = base + 0.1;
        pos.array.set([from.x + nx, y, from.z + nz, w.x + nx, y, w.z + nz, w.x - nx, y, w.z - nz, from.x + nx, y, from.z + nz, w.x - nx, y, w.z - nz, from.x - nx, y, from.z - nz], (mark++ % MARKS) * 18);
        pos.needsUpdate = true;
      });
    },
  };
}
