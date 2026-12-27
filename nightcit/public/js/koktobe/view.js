// Настоящая Алматы вокруг вершины: круговая картинка из Blender (tools/render_panorama.py), днём и ночью
import * as THREE from 'three';
import { GRADE } from '../grade.js';

const LAT = [-45, 20].map(THREE.MathUtils.degToRad), NEAR = [-14, 6].map(THREE.MathUtils.degToRad), SIDES = [-165, -75, 15].map(THREE.MathUtils.degToRad);
export const EYE = 215; // высота глаз над городом на картинке

export function createPanorama(parent) {
  const loader = new THREE.TextureLoader(), empty = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  empty.needsUpdate = true;
  const picture = (name) => {
    const t = loader.load(`img/koktobe/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      day: { value: picture('day') }, night: { value: picture('night') }, near0: { value: empty }, near1: { value: empty }, light: { value: 1 }, close: { value: 0 }, dusk: { value: 0 },
      lat: { value: new THREE.Vector2(...LAT) }, latNear: { value: new THREE.Vector2(...NEAR) }, sides: { value: new THREE.Vector3(...SIDES) },
    },
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D day, night, near0, near1; uniform float light, close, dusk; uniform vec2 lat, latNear; uniform vec3 sides; varying vec3 dir;
      void main() {
        vec3 d = normalize(dir);
        float lon = atan(d.x, -d.z), up = asin(d.y);
        vec2 uv = vec2(lon / 6.2831853 + 0.5, clamp((up - lat.x) / (lat.y - lat.x), 0.002, 0.998));
        vec4 c = mix(textureLod(night, uv, 0.0), textureLod(day, uv, 0.0), light);
        float v = (up - latNear.x) / (latNear.y - latNear.x);
        if (close > 0.5 && v > 0.004 && v < 0.996 && lon > sides.x && lon < sides.z) {
          c = lon < sides.y ? textureLod(near0, vec2((lon - sides.x) / (sides.y - sides.x), v), 0.0) : textureLod(near1, vec2((lon - sides.y) / (sides.z - sides.y), v), 0.0);
        }
        c.rgb *= mix(vec3(1.25), vec3(1.2, 1.17, 1.12), light) * mix(vec3(1.0), vec3(1.15, 0.8, 0.68), dusk);
        float haze = exp(-max(up, 0.0) * 9.0) * 0.55 * (1.0 - c.a);
        vec3 air = mix(vec3(0.05, 0.06, 0.13), mix(vec3(0.72, 0.84, 0.98), vec3(1.0, 0.55, 0.36), dusk), light);
        gl_FragColor = vec4(mix(air, c.rgb, c.a / max(0.001, c.a + haze)), c.a + haze);
        #include <colorspace_fragment>
        ${GRADE}
      }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1300, 64, 48), material);
  ball.renderOrder = -10;
  ball.frustumCulled = false;
  parent.add(ball);
  const u = material.uniforms, tiles = new Map();
  let lens = false;
  // в бинокль подгружается подробная картинка города
  function zoom(on) {
    lens = on;
    u.close.value = 0;
    if (!on) return;
    const time = u.light.value > 0.5 ? 'day' : 'night';
    if (!tiles.has(time)) tiles.set(time, Promise.all([0, 1].map((k) => new Promise((ok, no) => {
      const t = loader.load(`img/koktobe/${time}_${k}.webp`, () => ok(t), undefined, no);
      t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
    }))));
    tiles.get(time).then(([a, b]) => {
      if (!lens) return;
      u.near0.value = a;
      u.near1.value = b;
      u.close.value = 1;
    }).catch(() => tiles.delete(time));
  }
  return {
    zoom,
    follow: (p) => ball.position.set(p.x - parent.position.x, p.y, p.z),
    setTime: (light, dusk) => ((u.light.value = light), (u.dusk.value = dusk)),
  };
}

// куда смотреть, чтобы увидеть здание: направление (как yaw камеры), угол вниз и расстояние
export function bearing([, dx, dz], height = 28) {
  const far = Math.hypot(dx, dz), ground = Math.max(-170, Math.min(90, dz * 0.024));
  return { yaw: Math.atan2(-dx, -dz), up: Math.atan2(ground + height - EYE, far), far };
}
