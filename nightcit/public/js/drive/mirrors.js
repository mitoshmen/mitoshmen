// Зеркала в салоне: настоящий вид назад. Все три живут в одной картинке, за кадр обновляется не больше одного,
// поэтому на телефоне это почти ничего не стоит.
import * as THREE from 'three';

const W = 512, H = 296;
// место в общей картинке (доли), угол обзора и куда повёрнуто зеркало
const CELLS = {
  left: { at: [0, 136 / H, 0.5, 160 / H], fov: 21, aspect: 212 / 134, out: 0.16, side: 1 },
  right: { at: [0.5, 136 / H, 0.5, 160 / H], fov: 25, aspect: 212 / 134, out: 0.2, side: -1 },
  mid: { at: [0, 0, 1, 136 / H], fov: 15, aspect: 258 / 69, out: 0, side: 0 },
};
// где висят: от глаз водителя (x влево, y вверх, z вперёд). Стоя экран узкий, поэтому салонное ближе к середине
export const PLACES = {
  wide: { left: [0.72, -0.17, 0.8, 0.34], right: [-1.47, -0.235, 0.87, -0.7], mid: [-0.33, 0.122, 0.5, -0.46] },
  tall: { left: [0.72, -0.17, 0.8, 0.34], right: [-1.47, -0.235, 0.87, -0.7], mid: [-0.03, 0.15, 0.6, -0.04] },
};

const vertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const fragment = `
uniform sampler2D map; uniform vec4 cell; uniform vec2 size; uniform float warn, cabin; varying vec2 vUv;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * size;
  float edge = box(p, size * 0.5, cabin > 0.5 ? 0.028 : 0.042);
  if (edge > 0.0) discard;
  vec3 c = texture2D(map, cell.xy + vec2(1.0 - vUv.x, 1.0 - vUv.y) * cell.zw).rgb;
  if (cabin > 0.5) { // салонное: улица видна через заднее стекло, вокруг тёмный салон и подголовники
    float open = 1.0 - smoothstep(-0.0015, 0.0015, box(p * vec2(1.0 + p.y * 1.6, 1.0) + vec2(0.0, -0.001), vec2(0.108, 0.026), 0.012));
    float rest = min(box(p + vec2(0.05, -0.031), vec2(0.019, 0.018), 0.009), box(p + vec2(-0.05, -0.031), vec2(0.019, 0.018), 0.009));
    c = mix(vec3(0.035, 0.036, 0.04), c * 0.86, open * smoothstep(-0.001, 0.0015, rest));
  }
  else {
    c *= 0.94 * mix(1.0, 0.72, smoothstep(-0.007, 0.0, edge));
    // значок слепой зоны: рядом машина
    vec2 q = p - vec2(warn < 0.0 ? 0.078 : -0.078, -0.044);
    float d = max(abs(q.x) * 0.87 + q.y * -0.5, q.y) - 0.0062;
    if (abs(warn) > 1.5) c = mix(c, vec3(1.0, 0.62, 0.08), 1.0 - smoothstep(0.0, 0.0012, abs(d) - 0.0011));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export function createMirrors(renderer, scene) {
  // «XR» — чтобы three взял те же готовые программы, что и для экрана: иначе каждый материал собирался бы второй раз
  const sheet = new THREE.WebGLRenderTarget(W, H, { stencilBuffer: true, generateMipmaps: false });
  Object.assign(sheet, { isXRRenderTarget: true, scissorTest: true });
  Object.assign(sheet.texture, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
  const eye = new THREE.PerspectiveCamera(20, 1, 0.12, 200), sky = new THREE.Color(), look = new THREE.Vector3(), seen = new THREE.Vector3();
  const nodes = {};
  let inside = null, pinned = null;
  let turn = 0, wait = 0, scale = 1, drawn = 0;

  const glass = (name) => {
    const { at, side } = CELLS[name];
    return new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, toneMapped: false, fog: false,
      uniforms: { map: { value: sheet.texture }, cell: { value: new THREE.Vector4(...at) }, size: { value: new THREE.Vector2(...(side ? [0.212, 0.134] : [0.258, 0.069])) }, warn: { value: side }, cabin: { value: side ? 0 : 1 } },
    });
  };

  function draw(name, me, fit, rig, see) {
    const { at, fov, aspect, out, side } = CELLS[name], sin = Math.sin(me.heading), cos = Math.cos(me.heading);
    const [x, y, z] = side ? [side * (fit.x + 0.27), fit.eye[1] - 0.14, fit.eye[2] + 0.4] : [0, fit.eye[1] + 0.12, fit.tail + 0.25];
    eye.position.set(me.x + x * cos + z * sin, me.y + y, me.z - x * sin + z * cos);
    const back = me.heading + Math.PI - side * out;
    eye.lookAt(look.copy(eye.position).add(seen.set(Math.sin(back), side ? -0.045 : -0.05, Math.cos(back))));
    eye.fov = fov;
    eye.aspect = aspect;
    eye.far = see; // дальше в маленьком зеркале всё равно дымка: заливаем её цветом неба
    eye.updateProjectionMatrix();
    const area = [at[0] * W * scale, at[1] * H * scale, at[2] * W * scale, at[3] * H * scale].map(Math.round);
    sheet.viewport.set(...area);
    sheet.scissor.set(...area);
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = false;
    inside.visible = false;
    if (side) rig.flank(true); // в боковом виден свой борт
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(sky);
    renderer.setClearColor(scene.fog.color, 1);
    renderer.setRenderTarget(sheet);
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    renderer.setClearColor(sky, alpha);
    if (side) rig.flank(false);
    inside.visible = true;
    renderer.shadowMap.autoUpdate = shadows;
    scene.matrixWorldAutoUpdate = true;
  }

  return {
    // три зеркала из модели салона (tools/build_cockpit.py)
    hang(cockpit, parts) {
      inside = cockpit;
      for (const [name, part] of Object.entries(parts)) {
        const node = new THREE.Group().add(part); // у сжатой модели свои масштаб и сдвиг
        node.traverse((o) => {
          if (o.isMesh && o.material.name === 'mirror_glass') {
            o.material = glass(name);
            nodes[name] = { node, face: o };
          }
        });
        cockpit.add(node);
      }
    },
    pin(thing) { nodes.mid.node.add(pinned = thing); }, // повесить на салонное зеркало
    reset() { drawn = 0; },
    arrange(tall) {
      pinned?.scale.setScalar(tall ? 0.62 : 1); // стоя зеркало посередине: ёлочка не должна закрывать дорогу
      for (const [name, [x, y, z, yaw]] of Object.entries(PLACES[tall ? 'tall' : 'wide'])) {
        if (!nodes[name]) continue;
        nodes[name].node.position.set(x, y, z);
        nodes[name].node.rotation.y = yaw;
        if (name === 'right') nodes[name].node.scale.setScalar(1.15); // дальнее зеркало чуть крупнее, иначе в нём ничего не разглядеть
      }
    },
    // every — через сколько кадров обновлять, size — чёткость (1 — полная), see — на сколько метров назад видно
    update(camera, me, fit, rig, { every, size, see }, near) {
      if (scale !== size) {
        scale = size;
        sheet.setSize(Math.round(W * size), Math.round(H * size));
      }
      for (const side of ['left', 'right']) if (nodes[side]) nodes[side].face.material.uniforms.warn.value = CELLS[side].side * (near[side] ? 2 : 1);
      const names = Object.keys(nodes);
      if (wait-- > 0 && drawn >= names.length) return; // только что сели: сначала заполняем все зеркала
      wait = every - 1;
      for (let i = 0; i < names.length; i++) { // по очереди, и только те, что сейчас на экране
        const name = names[(turn = (turn + 1) % names.length)];
        nodes[name].face.getWorldPosition(seen).project(camera);
        if (seen.z < 1 && Math.abs(seen.x) < 1.15 && Math.abs(seen.y) < 1.1) return drawn++, draw(name, me, fit, rig, see);
      }
    },
  };
}

// кто едет сбоку сзади, там, где из машины не видно
export function blindSpot(me, others) {
  const near = { left: false, right: false }, sin = Math.sin(me.heading), cos = Math.cos(me.heading);
  for (const o of others) {
    const dx = o.x - me.x, dz = o.z - me.z, ahead = dx * sin + dz * cos, side = dx * cos - dz * sin;
    if (ahead < 1 && ahead > -9 && Math.abs(side) > 1.2 && Math.abs(side) < 4.4) near[side > 0 ? 'left' : 'right'] = true;
  }
  return near;
}
