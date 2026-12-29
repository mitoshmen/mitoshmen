// Новый год для тех, кто гуляет пешком: отсчёт, салют над парком и раскаты. Просыпается только в новогоднюю ночь
import * as THREE from 'three';
import { eve, now } from './astana.js';
import { boomLoop } from './drive/clicks.js';
import { createNewYear } from './drive/newyear.js';
import { createFireworks } from './fireworks.js';
import { master } from './volume.js';

export function createTownNight(scene, renderer, { indoors, light }) {
  const way = new THREE.Vector3(), records = [];
  let show = null, party = null, ctx = null, flying = 0;
  // звук разрешают только после касания
  const wake = () => {
    if (!eve(now())) return;
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  };
  addEventListener('pointerup', wake);
  addEventListener('keydown', wake);
  function boom(far, quiet, size, k) {
    if (ctx?.state !== 'running' || flying > 10) return;
    if (!records[k]) {
      const data = boomLoop(k);
      records[k] = ctx.createBuffer(1, data.length, 22050);
      records[k].copyToChannel(data, 0);
    }
    const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = records[k];
    src.playbackRate.value = 1.25 - size * 0.3;
    low.frequency.value = (600 + 9000 / (1 + (far / 130) ** 2)) * (quiet ? 0.2 : 1);
    gain.gain.value = Math.min(0.6, 0.7 / (1 + (far / 190) ** 1.5)) * (quiet ? 0.35 : 1);
    src.connect(low).connect(gain).connect(master(ctx));
    flying++;
    src.onended = () => flying--;
    src.start(ctx.currentTime + far / 343);
  }
  return {
    update(camera, playing) {
      const date = now();
      if (!playing || !eve(date)) {
        if (show) this.stop();
        return;
      }
      if (!show) {
        const weak = matchMedia('(pointer: coarse)').matches;
        show = createFireworks(scene, { sparks: weak ? 14000 : 30000 });
        party = createNewYear({ sound: { lever() {} }, voice: { ready() {}, say: () => new Audio('voice/ru/new-year.mp3').play().catch(() => {}) } });
      }
      camera.getWorldDirection(way);
      show.facing = Math.atan2(way.x, way.z);
      const inside = indoors(camera.position.x, camera.position.z);
      for (const b of show.update(date, camera.position, { share: 0.7, tall: renderer.domElement.height })) if (b.far < 1100) boom(b.far, inside, b.size, b.crackle ? 2 : Math.random() < 0.5 ? 0 : 1);
      light(show.flare);
      party.update(date);
    },
    stop() {
      show?.stop();
      party?.stop();
    },
  };
}
