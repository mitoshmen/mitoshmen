// Одинаковых вещей на квартале сотни, а в кадре нужна часть. Рядом со зрителем решаем про каждую вещь отдельно:
// близкие — подробно, средние — проще, дальние — совсем просто, а то, что за спиной, не рисуем вовсе.
// Главный список (mesh) остаётся как был: по нему ломаются и чинятся вещи (wreck.js), сам он в это время спрятан.
import * as THREE from 'three';

const NEAR = 34, MID = 78, BACK = 16;

export function sifter() {
  let sx = 0, sz = 0, way = null, round = 0;
  function split(mesh) {
    const { near, plain, deep } = mesh.userData, n = mesh.count;
    const sets = [near, plain, deep ?? plain].map((geometry, k, all) => {
      if (k === 2 && geometry === all[1]) return null;
      const s = new THREE.InstancedMesh(geometry, mesh.material, n);
      s.instanceColor = mesh.instanceColor && new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      Object.assign(s, { frustumCulled: false, matrixAutoUpdate: false, count: 0, onBeforeShadow: mesh.onBeforeShadow, onAfterShadow: mesh.onAfterShadow });
      s.matrixWorld.copy(mesh.matrixWorld);
      s.matrixWorldAutoUpdate = false;
      s.userData.part = true;
      return s;
    });
    return { sets, version: -1, round: -1 };
  }
  return {
    // один раз за кадр: x, z — зритель, look — куда смотрит камера (или null, если нужно всё вокруг: зеркала, поворот головы)
    look(x, z, look) {
      const turn = look === null || way === null ? look !== way : Math.abs(Math.sin((look - way) / 2)) > 0.06;
      if (!turn && Math.hypot(x - sx, z - sz) < 3) return;
      [sx, sz, way] = [x, z, look];
      round++;
    },
    // показать вещи куска по одной; rich — подробная модель нужна
    show(group, mesh, rich) {
      const s = (mesh.userData.split ??= split(mesh));
      if (!s.sets[0].parent) for (const set of s.sets) if (set) group.add(set);
      mesh.visible = false;
      for (const set of s.sets) if (set) set.castShadow = mesh.castShadow;
      if (s.round === round && s.version === mesh.instanceMatrix.version && s.rich === rich) return;
      [s.round, s.version, s.rich] = [round, mesh.instanceMatrix.version, rich];
      const from = mesh.instanceMatrix.array, tone = mesh.instanceColor?.array, ox = group.position.x - sx, oz = group.position.z - sz, fx = way === null ? 0 : Math.sin(way), fz = way === null ? 0 : Math.cos(way);
      for (const set of s.sets) if (set) set.count = 0;
      for (let i = 0; i < mesh.count; i++) {
        const o = i * 16;
        if (!from[o + 5] && !from[o]) continue; // сбитая вещь
        const x = from[o + 12] + ox, z = from[o + 14] + oz;
        if (way !== null && x * fx + z * fz < -BACK) continue;
        const d = x * x + z * z, set = d < NEAR * NEAR && rich ? s.sets[0] : d < MID * MID || !s.sets[2] ? s.sets[1] : s.sets[2], k = set.count++;
        for (let c = 0; c < 16; c++) set.instanceMatrix.array[k * 16 + c] = from[o + c];
        if (tone) for (let c = 0; c < 3; c++) set.instanceColor.array[k * 3 + c] = tone[i * 3 + c];
      }
      for (const set of s.sets) if (set) {
        set.visible = set.count > 0;
        if (!set.count) continue;
        for (const a of [set.instanceMatrix, set.instanceColor]) if (a) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, set.count * a.itemSize);
          a.needsUpdate = true;
        }
      }
    },
    // кусок далеко: снова рисуется одним списком
    hide(mesh) {
      if (!mesh.userData.split) return;
      for (const set of mesh.userData.split.sets) if (set) {
        set.removeFromParent();
        set.dispose();
      }
      mesh.userData.split = null;
    },
  };
}
