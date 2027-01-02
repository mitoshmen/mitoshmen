// Руки держат коробку: локти и плечи в движениях «стоит» и «несёт» подгоняются так, чтобы ладони легли на её бока.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export function gripBox({ scene, animations }) {
  const body = clone(scene), box = new THREE.Box3(), v = new THREE.Vector3();
  const clips = animations.filter((c) => c.name === 'hold' || c.name === 'carry'), parcel = body.getObjectByName('parcel');
  if (!clips.length || !parcel) return;
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clips.find((c) => c.name === 'hold') ?? clips[0]).play();
  mixer.update(0);
  body.updateMatrixWorld(true);
  parcel.traverse((m) => {
    if (!m.isMesh) return;
    for (let i = 0; i < m.geometry.attributes.position.count; i++) box.expandByPoint(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld));
  });
  const mid = box.getCenter(new THREE.Vector3()), half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), turn = new THREE.Quaternion(), own = new THREE.Quaternion(), up = new THREE.Quaternion();
  for (const side of ['l', 'r']) {
    const arm = body.getObjectByName(`upperarm_${side}`), elbow = body.getObjectByName(`lowerarm_${side}`), palm = body.getObjectByName(`middle_01_${side}`);
    const goal = new THREE.Vector3(mid.x + Math.sign(palm.getWorldPosition(at).x - mid.x) * (half.x + 0.022), mid.y - half.y * 0.35, mid.z + half.z * 0.1);
    for (let i = 0; i < 60; i++) {
      for (const bone of [elbow, arm]) { // поворот кости так, чтобы ладонь стала ближе к боку коробки
        bone.getWorldPosition(at);
        palm.getWorldPosition(a).sub(at).normalize();
        b.copy(goal).sub(at).normalize();
        turn.setFromUnitVectors(a, b);
        bone.getWorldQuaternion(own);
        bone.parent.getWorldQuaternion(up).invert();
        bone.quaternion.copy(up.multiply(turn.multiply(own)));
        bone.updateMatrixWorld(true);
      }
    }
    for (const clip of clips) for (const bone of [arm, elbow]) {
      const track = clip.tracks.find((t) => t.name === `${bone.name}.quaternion`);
      if (track) track.values = Float32Array.from(track.values, (_, i) => bone.quaternion.toArray()[i % 4]);
    }
  }
}
