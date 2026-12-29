// Улица в лаке: кузов и стёкла отражают дома, окна, деревья и фонари той улицы, по которой едем. Дома стоят на местах,
// поэтому на ходу отражения бегут по борту, как в жизни. Считается прямо в точке: ни второго кадра, ни картинок.
import * as THREE from 'three';

const same = (o) => Object.assign(o, { clone: () => o });
// lane: где мы и куда идёт улица (x, z, направление); wall: до домов слева и справа, пройденный путь, включено ли
const uniforms = {
  streetLane: { value: same(new THREE.Vector4(0, 0, 0, 1)) },
  streetWall: { value: same(new THREE.Vector4(-22, 22, 0, 0)) },
  streetTone: { value: same(new THREE.Vector4(0.5, 0.5, 0.5, 1)) }, // свет на стенах и насколько сейчас день
  streetSnow: { value: 1 },
};

const HEAD = `uniform vec4 streetLane, streetWall, streetTone; uniform float streetSnow;
float roll9(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// луч из точки p в сторону r: цвет того, что он встретит, и насколько это закрывает небо
vec4 street9(vec3 p, vec3 r) {
  vec2 way = streetLane.zw, off = p.xz - streetLane.xy;
  float side = off.x * way.y - off.y * way.x, along = dot(off, way) + streetWall.z, rs = r.x * way.y - r.z * way.x, ra = dot(r.xz, way);
  float day = streetTone.w, base = p.y - 0.7;
  vec4 c = vec4(0.0);
  if (r.y < 0.0) { // дорога, за ней обочина
    float t = min(max(0.15, p.y) / -r.y, 60.0), s = abs(side + rs * t);
    float far = smoothstep(-streetWall.x * 0.45, -streetWall.x * 0.6, s);
    c = vec4(streetTone.rgb * mix(0.2, mix(0.3, 0.95, streetSnow), far) * (0.75 + 0.25 * smoothstep(1.0, 4.0, t)), 0.92 * smoothstep(0.0, -0.03, r.y));
  }
  float wall = rs > 0.0 ? streetWall.y : streetWall.x, t = (wall - side) / (abs(rs) < 1e-3 ? 1e-3 : rs);
  if (t > 0.0) {
    float u = along + ra * t, h = base + r.y * t, own = floor(u / 34.0) + (rs > 0.0 ? 0.0 : 71.0), at = fract(u / 34.0) * 34.0, dice = roll9(vec2(own, 3.0));
    float tall = 9.0 + floor(dice * 4.0) * 4.5 + step(0.86, dice) * 14.0, gap = step(1.5, at) * step(at, 26.0 + 6.0 * roll9(vec2(own, 5.0)));
    float seen = exp(-t * 0.011), soft = max(0.05, t * 0.006); // вдаль дома тонут в дымке
    float house = gap * smoothstep(tall + soft, tall - soft, h) * step(-0.8, h);
    if (house > 0.0) {
      vec3 stone = mix(mix(vec3(0.92, 0.82, 0.66), vec3(0.86, 0.5, 0.32), step(0.45, dice)), vec3(0.62, 0.68, 0.76), step(0.72, dice)) * (rs > 0.0 ? 0.72 : 0.5);
      vec2 cell = vec2(u / 3.2, h / 3.0), f = fract(cell); vec2 px = vec2(t * 0.004 + 0.03);
      float pane = smoothstep(0.2 - px.x, 0.2 + px.x, f.x) * smoothstep(0.8 + px.x, 0.8 - px.x, f.x) * smoothstep(0.24 - px.y, 0.24 + px.y, f.y) * smoothstep(0.8 + px.y, 0.8 - px.y, f.y) * step(0.0, h);
      float lit = step(0.52, roll9(floor(cell) + own)) * (1.0 - day), shop = step(h, 3.0);
      vec3 wallTone = mix(stone * (0.16 + 0.84 * day) * streetTone.rgb, streetTone.rgb * vec3(0.16, 0.2, 0.26), pane * 0.8);
      wallTone += mix(vec3(1.0, 0.6, 0.26), vec3(1.0, 0.86, 0.66), shop) * pane * max(lit, shop * (1.0 - day)) * 2.4;
      c = mix(c, vec4(wallTone, 1.0), house * mix(0.55, 1.0, seen));
    }
    // деревья перед домами
    float tk = t * 0.72, tu = along + ra * tk, th = base + r.y * tk, spot = floor(tu / 7.0), d = length(vec2((fract(tu / 7.0) - 0.5) * 7.0, (th - 4.6) * 0.62)) - 1.4 - 1.1 * roll9(vec2(spot, 9.0));
    float leaf = smoothstep(0.7, -0.5, d + 0.7 * sin(tu * 3.1) * sin(th * 2.7)) * step(0.3, roll9(vec2(spot, rs > 0.0 ? 1.0 : 2.0)));
    c = mix(c, vec4(streetTone.rgb * mix(vec3(0.09, 0.08, 0.07), vec3(0.3, 0.3, 0.32), streetSnow * 0.35), 1.0), leaf * 0.72);
    // фонари вдоль улицы
    float lk = t * 0.42, lu = along + ra * lk, lh = base + r.y * lk; vec2 bulb = vec2((fract(lu / 28.0) - 0.5) * 28.0, lh - 7.6);
    c.rgb += vec3(1.0, 0.72, 0.42) * (1.0 - day) * 34.0 * smoothstep(0.75, 0.1, length(bulb * vec2(0.8, 1.6))) ;
    c.a = max(c.a, (1.0 - day) * smoothstep(0.75, 0.1, length(bulb * vec2(0.8, 1.6))));
  }
  return c;
}`;
const MAPS = `#include <lights_fragment_maps>
#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
if (streetWall.w > 0.5 && roughnessFactor < 0.36) {
  vec3 look9 = normalize(vGlow - cameraPosition);
  vec4 near9 = street9(vGlow, reflect(look9, inverseTransformDirection(normalize(normal), viewMatrix)));
  radiance = mix(radiance, near9.rgb * envMapIntensity, near9.a * (1.0 - smoothstep(0.2, 0.36, roughnessFactor)));
  #ifdef USE_CLEARCOAT
    vec4 coat9 = street9(vGlow, reflect(look9, inverseTransformDirection(normalize(clearcoatNormal), viewMatrix)));
    clearcoatRadiance = mix(clearcoatRadiance, coat9.rgb * envMapIntensity, coat9.a) * (1.0 + 1.3 * streetTone.w); // днём лак блестит сильнее: экран темнее настоящего неба
  #endif
}
#endif`;
// стекло: блик виден целиком, даже если само стекло прозрачное; вскользь оно почти зеркало
const PANE = `#ifdef PANE
{ float spark9 = dot(totalSpecular, vec3(0.3, 0.55, 0.15)), solid9 = clamp(diffuseColor.a + spark9 * 1.15, diffuseColor.a, 1.0);
  outgoingLight = (outgoingLight - totalSpecular) * (diffuseColor.a / solid9) + totalSpecular / solid9; diffuseColor.a = solid9; }
#endif
#include <opaque_fragment>`;

for (const name of ['standard', 'physical']) {
  const lib = THREE.ShaderLib[name];
  Object.assign(lib.uniforms, uniforms);
  lib.fragmentShader = lib.fragmentShader.replace('#include <common>', `#include <common>\n#ifdef USE_ENVMAP\n${HEAD}\n#endif`).replace('#include <lights_fragment_maps>', MAPS).replace('#include <opaque_fragment>', PANE);
}
export const pane = (m) => {
  m.defines = { ...m.defines, PANE: '' }; // при копировании материала пометка теряется: ставим заново
  return m;
};

const way = new THREE.Vector2(0, 1);
let path = 0, last = null;
export const lacquer = {
  // segment — отрезок дороги (ux, uz, ax, az, width), x, z — где машина
  follow(dt, x, z, segment) {
    if (segment) {
      const turn = way.x * segment.ux + way.y * segment.uz < 0 ? -1 : 1, k = 1 - Math.exp(-dt * 4);
      way.set(way.x + (segment.ux * turn - way.x) * k, way.y + (segment.uz * turn - way.y) * k).normalize();
    }
    if (last) {
      const dx = x - last[0], dz = z - last[1];
      if (Math.hypot(dx, dz) < 20) path = (path + dx * way.x + dz * way.y) % (34 * 7 * 28);
    }
    last = [x, z];
    const side = segment ? (x - segment.ax) * way.y - (z - segment.az) * way.x : 0, half = Math.min(24, (segment?.width ?? 14) / 2 + 13), wall = uniforms.streetWall.value, k = 1 - Math.exp(-dt * 2);
    const shift = Math.max(-half + 5, Math.min(half - 5, side));
    wall.x += (-half - shift - wall.x) * k;
    wall.y += (half - shift - wall.y) * k;
    wall.z = path;
    uniforms.streetLane.value.set(x, z, way.x, way.y);
  },
  on(yes) { uniforms.streetWall.value.w = yes ? 1 : 0; },
  // tone — цвет неба у горизонта, day 0…1, cover — снег
  light(tone, day, cover) {
    uniforms.streetTone.value.set(tone.r, tone.g, tone.b, day);
    uniforms.streetSnow.value = cover;
  },
};
