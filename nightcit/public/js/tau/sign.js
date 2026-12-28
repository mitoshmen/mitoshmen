// Въезд в горы на краю карты города: синий дорожный щит на раме над дорогой: его не закрывают деревья
import * as THREE from 'three';
import { canvasTexture } from '../kit.js';
import { GATE } from './plan.js';

export function createSign(scene) {
  const group = new THREE.Group(), steel = new THREE.MeshLambertMaterial({ color: 0x8b9098 });
  const face = canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#1550a8';
    c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = '#fff';
    c.lineWidth = 12;
    c.strokeRect(20, 20, 984, 472);
    c.fillStyle = '#fff';
    c.textBaseline = 'middle';
    c.font = '700 116px Inter, Arial, sans-serif';
    for (const [y, name, way] of [[150, 'Медеу', '↑'], [340, 'Шымбулақ', '↑']]) {
      c.textAlign = 'left';
      c.fillText(name, 70, y);
      c.textAlign = 'right';
      c.fillText(way, 950, y);
    }
    c.beginPath(); // горы
    c.moveTo(70, 460);
    for (const [x, y] of [[200, 420], [260, 440], [420, 405], [520, 445], [700, 412], [950, 460]]) c.lineTo(x, y);
    c.fill();
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshLambertMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.35 }));
  plate.position.y = 7;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 3).rotateY(Math.PI), steel);
  back.position.set(0, 7, -0.02);
  group.add(plate, back);
  for (const x of [-6.4, 6.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 8.2, 10), steel);
    post.position.set(x, 4.1, -0.2);
    group.add(post);
  }
  for (const y of [6, 8]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.16, 0.16), steel);
    beam.position.set(0, y, -0.2);
    group.add(beam);
  }
  group.visible = false;
  scene.add(group);
  return {
    stand: (x, z, h) => (group.position.set(x, 0, z), (group.rotation.y = h)),
    look: (p) => (group.visible = Math.hypot(p.x - GATE.x, p.z - GATE.z) < 600),
  };
}
