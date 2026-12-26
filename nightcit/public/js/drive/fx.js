// Снег в воздухе, снежная пыль из-под колёс и следы шин
import * as THREE from 'three';

function flakeTexture() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
  const g = canvas.getContext('2d'), grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, '#ffffffff');
  grad.addColorStop(0.5, '#ffffffb0');
  grad.addColorStop(1, '#ffffff00');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

export function createFx(scene) {
  const map = flakeTexture();
  const cloud = (n, size, opacity) => {
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ map, color: 0xffffff, size, transparent: true, opacity, depthWrite: false }));
    points.frustumCulled = false;
    scene.add(points);
    return points;
  };
  const BOX = 44, TALL = 16;
  const flakes = cloud(1400, 0.13, 0.9), dust = cloud(160, 0.75, 0.32);
  const f = flakes.geometry.attributes.position.array;
  for (let i = 0; i < f.length; i += 3) [f[i], f[i + 1], f[i + 2]] = [Math.random() * BOX, Math.random() * TALL, Math.random() * BOX];
  const puffs = Array.from({ length: 160 }, () => ({ life: 0, vx: 0, vy: 0, vz: 0 }));
  const d = dust.geometry.attributes.position.array.fill(-50);
  let nextPuff = 0;

  // следы: лента из отрезков, самые старые переписываются
  const MARKS = 500;
  const tracks = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(MARKS * 18).fill(-50), 3)),
    new THREE.MeshBasicMaterial({ color: 0x4c5468, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }));
  tracks.frustumCulled = false;
  scene.add(tracks);
  const last = [null, null];
  let mark = 0;

  return {
    setFlakes(n) { flakes.geometry.setDrawRange(0, n); },
    break: () => last.fill(null), // машину переставили: следы не тянем через весь город
    update(dt, eye, wheels, { speed, heading, offroad, sliding }) {
      const wind = 0.6;
      for (let i = 0; i < flakes.geometry.drawRange.count * 3 && i < f.length; i += 3) {
        f[i + 1] -= dt * (1.1 + (i % 5) * 0.22);
        f[i] += dt * wind * (0.5 + (i % 7) / 7);
        // снег остаётся на месте, когда едем: коробка со снежинками просто переносится вслед
        f[i] = eye.x - BOX / 2 + ((((f[i] - eye.x + BOX / 2) % BOX) + BOX) % BOX);
        f[i + 2] = eye.z - BOX / 2 + ((((f[i + 2] - eye.z + BOX / 2) % BOX) + BOX) % BOX);
        if (f[i + 1] < 0) f[i + 1] += TALL;
      }
      flakes.geometry.attributes.position.needsUpdate = true;

      const rate = Math.abs(speed) < 3 ? 0 : (offroad ? 1 : 0.25) * Math.min(1, Math.abs(speed) / 14) + (sliding ? 0.6 : 0);
      for (const w of wheels) {
        if (Math.random() > rate * dt * 50) continue;
        const i = nextPuff++ % puffs.length, p = puffs[i];
        const back = -Math.sign(speed) * (1 + Math.random() * 1.5);
        Object.assign(p, { life: 0.9, vx: Math.sin(heading) * back + Math.random() - 0.5, vy: 0.8 + Math.random(), vz: Math.cos(heading) * back + Math.random() - 0.5 });
        d.set([w.x, 0.15, w.z], i * 3);
      }
      puffs.forEach((p, i) => {
        if (p.life <= 0) return;
        p.life -= dt;
        p.vy -= dt * 1.6;
        d[i * 3] += p.vx * dt;
        d[i * 3 + 1] = p.life > 0 ? Math.max(0.05, d[i * 3 + 1] + p.vy * dt) : -50;
        d[i * 3 + 2] += p.vz * dt;
      });
      dust.geometry.attributes.position.needsUpdate = true;

      const pos = tracks.geometry.attributes.position;
      wheels.forEach((w, n) => {
        const from = last[n];
        if (!from) return void (last[n] = { x: w.x, z: w.z });
        const dx = w.x - from.x, dz = w.z - from.z, len = Math.hypot(dx, dz);
        if (len < 0.7) return;
        last[n] = { x: w.x, z: w.z };
        if (len > 6 || !(offroad || sliding)) return;
        const nx = (-dz / len) * 0.1, nz = (dx / len) * 0.1, y = 0.1;
        pos.array.set([from.x + nx, y, from.z + nz, w.x + nx, y, w.z + nz, w.x - nx, y, w.z - nz, from.x + nx, y, from.z + nz, w.x - nx, y, w.z - nz, from.x - nx, y, from.z - nz], (mark++ % MARKS) * 18);
        pos.needsUpdate = true;
      });
    },
  };
}
