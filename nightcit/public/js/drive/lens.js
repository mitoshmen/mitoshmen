// Объектив: город сначала рисуется на картинку с глубиной, а потом она доводится до вида с камеры.
// Тени в углах и под вещами, лучи солнца между деревьями, отражения в мокрой дороге, размытие на скорости, цвет под время суток.
// На слабых телефонах всего этого нет: там кадр сразу идёт на экран (settings.js, lens).
import * as THREE from 'three';

const CARS = 6;
const DEPTH = `uniform sampler2D depth; uniform vec2 range, wide; varying vec2 at;
float deep(vec2 p) { return range.x * range.y / (range.y - texture2D(depth, p).r * (range.y - range.x)); }
vec3 place(vec2 p, float z) { return vec3((p * 2.0 - 1.0) * wide * z, -z); }
vec2 onto(vec3 p) { return p.xy / (wide * -p.z) * 0.5 + 0.5; }
const int BAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
float tile4(vec2 p) { ivec2 i = ivec2(p) & 3; return (float(BAYER[i.x + i.y * 4]) + 0.5) / 16.0; }
float grit(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

// половинный размер: красный — насколько тесно вокруг точки, зелёный — лучи, синий — глубина, чтобы не размазать через край
const MIST = `${DEPTH} uniform vec3 sun; uniform float beams, night;
void main() {
  float z = deep(at), open = 1.0, ray = 0.0, dice = tile4(gl_FragCoord.xy);
  if (z < 90.0 && z > 1.7) {
    vec2 px = 1.5 / vec2(textureSize(depth, 0));
    vec3 p = place(at, z), l = place(at - vec2(px.x, 0.0), deep(at - vec2(px.x, 0.0))), r = place(at + vec2(px.x, 0.0), deep(at + vec2(px.x, 0.0))), d = place(at - vec2(0.0, px.y), deep(at - vec2(0.0, px.y))), u = place(at + vec2(0.0, px.y), deep(at + vec2(0.0, px.y)));
    vec3 n = normalize(cross(abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p));
    float reach = 1.15, shut = 0.0;
    vec2 k = min(vec2(0.13), reach / (wide * z) * 0.5);
    for (int i = 0; i < AO; i++) {
      float a = (dice + float(i) * 0.381966) * 6.2831853, far = sqrt((float(i) + 0.5) / float(AO));
      vec2 q = at + vec2(cos(a), sin(a)) * far * k;
      vec3 v = place(q, deep(q)) - p;
      float len = dot(v, v);
      shut += max(0.0, dot(v, n) - 0.025 - z * 0.0025) / (len + 0.09) * smoothstep(reach * reach * 2.2, reach * reach * 0.5, len);
    }
    open = clamp(1.0 - shut * 1.25 / float(AO), 0.0, 1.0);
    open = mix(open, 1.0, smoothstep(45.0, 90.0, z));
  }
  if (beams > 0.004 && sun.z < -0.05) {
    vec2 to = onto(sun) - at;
    float near = max(0.0, dot(normalize(place(at, 1.0)), sun));
    if (near > 0.3) {
      // светит само солнце и небо вокруг него: чем ближе проба к солнцу, тем она важнее, там и пробы чаще
      float sum = 0.0, all = 1e-4;
      for (int i = 0; i < RAYS; i++) {
        float u = 1.0 - (float(i) + dice) / float(RAYS), left = u * u;
        vec2 q = at + to * (1.0 - left);
        float w = exp(-length(to * left / vec2(wide.y / wide.x, 1.0)) * 7.0);
        vec2 rim = smoothstep(vec2(-0.02), vec2(0.04), q) * smoothstep(vec2(-0.02), vec2(0.04), 1.0 - q);
        sum += step(0.999999, texture2D(depth, clamp(q, 0.001, 0.999)).r) * w * mix(0.35, 1.0, rim.x * rim.y);
        all += w;
      }
      ray = sum / all * pow(smoothstep(0.3, 1.0, near), 1.6) * 1.5 * (z > range.y * 0.9 ? 0.5 : 1.0) * beams;
    }
  }
  gl_FragColor = vec4(open, ray, sqrt(min(1.0, z / 90.0)), 1.0);
}`;

const LOOK = `${DEPTH} uniform sampler2D scene, mist; uniform vec2 grain; uniform vec3 sunTone, move, dark, light, up; uniform mat4 back, forth; uniform vec4 cars[${CARS}]; uniform vec3 boxes[${CARS}]; uniform float wet, floorY, time, rain, blur, contrast, amount, mine;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + 1.0), f.x), f.y); }
void main() {
  vec4 raw = texture2D(scene, at);
  float z = deep(at), dice = grit(gl_FragCoord.xy);
  vec3 c = raw.rgb, p = place(at, z), spot = (back * vec4(p, 1.0)).xyz;
  // дорога сама говорит, насколько она мокрая: это записано в прозрачности точки
  float gloss = 1.0 - raw.a;
  if (wet > 0.01 && gloss > 0.02 && z < 160.0 && abs(spot.y - floorY) < 0.5) {
    vec3 eye = normalize(p), n = up;
    vec2 wave = vec2(soft(spot.xz * 1.6 + time * vec2(0.5, 0.3)), soft(spot.xz * 1.6 - time * vec2(0.3, 0.45) + 9.0)) - 0.5;
    n = normalize(n + mat3(forth) * vec3(wave.x, 0.0, wave.y) * (0.012 + 0.05 * rain));
    vec3 way = reflect(eye, n);
    way = normalize(way + up * (dice - 0.35) * (1.0 - gloss) * 0.07); // просто мокрый асфальт размазывает отражение вверх, лужа — нет
    float glance = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(-eye, n)), 4.0), step0 = 0.35 + z * 0.045, gone = step0 * (0.4 + dice), found = 0.0;
    vec2 q = at;
    float last = 0.0;
    for (int i = 0; i < HOPS; i++) {
      vec3 h = p + way * gone;
      if (h.z > -0.2) break;
      q = onto(h);
      if (q.x < 0.0 || q.x > 1.0 || q.y > 1.0 || q.y < 0.0) break;
      float there = deep(q), over = -h.z - there;
      if (over > 0.0 && over < step0 * 2.2 + gone * 0.22) {
        vec2 a = onto(p + way * last), b = q; // уточняем место попадания
        for (int j = 0; j < 3; j++) {
          vec2 m = (a + b) * 0.5;
          float along = (last + gone) * 0.5;
          if (-(p + way * along).z > deep(m)) { b = m; gone = along; } else { a = m; last = along; }
        }
        q = b; found = 1.0; break;
      }
      last = gone;
      step0 *= GROW;
      gone += step0;
    }
    if (found < 0.5 && q.y < 1.0 && q.x > 0.0 && q.x < 1.0 && deep(q) > range.y * 0.5) found = 1.0; // луч ушёл в небо
    vec2 rim = smoothstep(vec2(0.0), vec2(0.12, 0.09), q) * smoothstep(vec2(0.0), vec2(0.12, 0.09), 1.0 - q);
    vec2 smear = vec2(0.0, (1.0 - gloss) * 0.02 + 0.002);
    if (found > 0.5) c = mix(c, (texture2D(scene, q).rgb * 2.0 + texture2D(scene, q + smear).rgb + texture2D(scene, q - smear).rgb) * 0.25, min(0.92, glance * 1.5) * smoothstep(0.02, 0.75, gloss) * rim.x * rim.y * wet * smoothstep(160.0, 90.0, z));
  }
  vec3 extra = c - raw.rgb;
  // скорость: точка смазывается туда, где она была в прошлый миг; машины рядом — со своей скоростью, своя — неподвижна
  c = raw.rgb;
  if (blur > 0.5 && z > 0.3) {
    vec3 shift = z < 1.3 && mine > 0.5 ? vec3(0.0) : move;
    for (int i = 0; i < ${CARS}; i++) {
      vec2 o = spot.xz - cars[i].xy, way = cars[i].zw;
      if (abs(dot(o, way)) < boxes[i].y && abs(o.x * way.y - o.y * way.x) < boxes[i].x && spot.y > floorY + 0.09 && spot.y < floorY + 2.6) {
        if (i == 0 && mine > 0.5) { shift = vec3(0.0); break; }
        shift -= mat3(forth) * vec3(way.x, 0.0, way.y) * boxes[i].z;
      }
    }
    vec3 was = p + shift;
    vec2 trail = (onto(vec3(was.xy, min(was.z, -0.15))) - at);
    float len = length(trail);
    trail *= min(1.0, 0.055 / max(len, 1e-5));
    if (len > 0.0012) {
      float sum = 1.0;
      for (int i = 0; i < TAPS; i++) {
        vec2 q = at + trail * ((float(i) + dice) / float(TAPS) - 0.5) * 1.6;
        float fair = step(z * 0.9 - 0.7, deep(q)); // ближняя вещь не размазывается по дальней
        c += texture2D(scene, q).rgb * fair;
        sum += fair;
      }
      c /= sum;
    }
  }
  c += extra;
  // тени в углах и лучи: берём из половинной картинки четыре точки, край чужой вещи не берём
  float ao = 0.0, ray = 0.0, own = sqrt(min(1.0, z / 90.0)), sum = 1e-4;
  for (int i = 0; i < 4; i++) {
    vec4 m = texture2D(mist, (floor(at / grain + 0.5) + vec2(i & 1, i >> 1) * 2.0 - 1.0) * grain);
    float fair = 1e-3 + max(0.0, 1.0 - abs(m.b - own) * 22.0);
    ao += m.r * fair; ray += m.g * 0.25; sum += fair;
  }
  c *= mix(vec3(1.0), mix(vec3(0.0, 0.01, 0.035), vec3(1.0), ao / sum), amount);
  c = 1.0 - (1.0 - c) * (1.0 - min(vec3(1.0), sunTone * ray));
  // цвет: тени уходят в один тон, света в другой, и немного плёночного контраста
  float l = dot(c, vec3(0.213, 0.715, 0.072));
  c += dark * (1.0 - l) * (1.0 - l) * l * 4.0 + light * l * l * (1.0 - l) * 4.0;
  c = mix(c, c * c * (3.0 - 2.0 * c), contrast);
  vec2 e = at - 0.5;
  c *= 1.0 - dot(e, e) * 0.2;
  gl_FragColor = vec4(c + (dice - 0.5) / 255.0, 1.0);
}`;

const full = 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const triangle = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

// samples — сглаживание краёв: на телефоне точки мелкие, двух проб хватает, а памяти и работы вдвое меньше
export function createLens(renderer, samples = 4) {
  const share = { depth: { value: null }, range: { value: new THREE.Vector2() }, wide: { value: new THREE.Vector2() } };
  const mistOnly = { ...share, sun: { value: new THREE.Vector3() }, beams: { value: 0 }, night: { value: 0 } };
  const own = {
    ...share, scene: { value: null }, mist: { value: null }, grain: { value: new THREE.Vector2() }, sunTone: { value: new THREE.Color() }, move: { value: new THREE.Vector3() }, dark: { value: new THREE.Color() }, light: { value: new THREE.Color() }, up: { value: new THREE.Vector3() },
    back: { value: new THREE.Matrix4() }, forth: { value: new THREE.Matrix4() }, cars: { value: Array.from({ length: CARS }, () => new THREE.Vector4()) }, boxes: { value: Array.from({ length: CARS }, () => new THREE.Vector3()) },
    wet: { value: 0 }, floorY: { value: 0 }, time: { value: 0 }, rain: { value: 0 }, blur: { value: 0 }, mine: { value: 1 }, contrast: { value: 0.07 }, amount: { value: 1 },
  };
  const stage = new THREE.Scene(), eye = new THREE.Camera(), sheet = new THREE.Mesh(triangle, null), size = new THREE.Vector2();
  sheet.frustumCulled = false;
  stage.add(sheet);
  stage.matrixWorldAutoUpdate = false;
  let plan = null, picture = null, half = null, mist = null, look = null, broken = false;
  const was = new THREE.Vector3(), step = new THREE.Vector3();
  let known = false;

  function drop() {
    picture?.depthTexture.dispose();
    picture?.dispose();
    half?.dispose();
    picture = half = null;
  }
  const make = (fragmentShader, uniforms, defines) => new THREE.ShaderMaterial({ vertexShader: full, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  function ready() {
    renderer.getDrawingBufferSize(size);
    if (picture?.width === size.x && picture.height === size.y) return;
    drop();
    // «XR» — чтобы three взял те же программы, что для экрана (как в mirrors.js)
    picture = new THREE.WebGLRenderTarget(size.x, size.y, { samples, stencilBuffer: true, generateMipmaps: false, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedInt248Type, undefined, undefined, undefined, THREE.NearestFilter, THREE.NearestFilter, undefined, THREE.DepthStencilFormat) });
    picture.isXRRenderTarget = true;
    Object.assign(picture.texture, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' });
    half = new THREE.WebGLRenderTarget(Math.ceil(size.x / 2), Math.ceil(size.y / 2), { depthBuffer: false, generateMipmaps: false });
    share.depth.value = picture.depthTexture;
    own.scene.value = picture.texture;
    own.mist.value = half.texture;
    own.grain.value.set(1 / half.width, 1 / half.height);
    // телефон может не согласиться на такую картинку: тогда рисуем по-старому
    renderer.setRenderTarget(picture);
    const gl = renderer.getContext();
    broken = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    if (broken) drop();
  }
  const pass = (material, to) => {
    sheet.material = material;
    renderer.setRenderTarget(to);
    renderer.render(stage, eye);
  };

  return {
    get on() { return !!plan && !broken; },
    level(next) {
      if (plan === next) return;
      plan = next ?? null;
      mist?.dispose();
      look?.dispose();
      drop();
      if (!plan) return;
      mist = make(MIST, mistOnly, { AO: plan.ao, RAYS: plan.rays });
      look = make(LOOK, own, { TAPS: plan.taps, HOPS: plan.hops, GROW: plan.hops > 16 ? '1.12' : '1.3' });
    },
    drop,
    // air: sun — направление на солнце, beams — сила лучей, tone — их цвет, dark и light — цвет теней и светов, wet, rain; cars — [x, z, sin, cos, полуширина, полудлина, скорость]
    draw(scene, camera, { dt, time, air, cars, floor, blur, speed, mine }) {
      if (plan && !broken) ready();
      if (!plan || broken) return renderer.render(scene, camera);
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      const tall = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
      share.range.value.set(camera.near, camera.far);
      share.wide.value.set(tall * camera.aspect, tall);
      own.back.value.copy(camera.matrixWorld);
      own.forth.value.copy(camera.matrixWorldInverse);
      own.up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      mistOnly.sun.value.copy(air.sun).transformDirection(camera.matrixWorldInverse);
      mistOnly.beams.value = air.beams;
      own.sunTone.value.copy(air.tone);
      own.dark.value.copy(air.dark);
      own.light.value.copy(air.light);
      own.contrast.value = 0.07 * air.day - 0.05 * (1 - air.day); // ночью тени чуть приоткрыты
      own.wet.value = air.wet;
      own.mine.value = mine ? 1 : 0; // первая в списке — своя: и кузов, и салон всегда чёткие
      own.rain.value = air.rain;
      own.time.value = time % 1000;
      own.floorY.value = floor;
      // сдвиг камеры за одну шестидесятую секунды: поворот головы не размываем, от него укачивает
      step.copy(camera.position).sub(was);
      was.copy(camera.position);
      const fast = known && dt > 0 ? step.length() / dt : 0, open = 0.02;
      known = true;
      own.blur.value = blur && fast > 4 && fast < 110 && speed > 4 ? 1 : 0; // камеру могут и подвинуть: без скорости не размываем
      if (own.blur.value) {
        own.move.value.copy(step).multiplyScalar((open / dt) * Math.min(1, speed / fast)).applyQuaternion(eye.quaternion.copy(camera.quaternion).invert());
        eye.quaternion.identity();
      }
      own.cars.value.forEach((v, i) => {
        const car = cars[i];
        if (!car) return void own.boxes.value[i].set(0, 0, 0);
        v.set(car[0], car[1], car[2], car[3]);
        own.boxes.value[i].set(car[4], car[5], car[6] * open);
      });
      pass(mist, half);
      pass(look, null);
    },
  };
}
