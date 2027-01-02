// Деревья: картинки из Blender (tools/render_trees.py), всегда повёрнутые к водителю. Два треугольника на дерево, поэтому их могут быть тысячи.
import * as THREE from 'three';
import { relief } from './relief.js';
import { town } from './towns.js';

// столбец и ряд на листе, высота кадра в метрах (ширина — две трети)
const KINDS = { elm: [0, 0, 11.5], ash: [1, 0, 10.5], poplar: [2, 0, 15.5], birch: [3, 0, 11], spruce: [0, 1, 12], silver: [1, 1, 8.8], pine: [2, 1, 10.5], hedge: [3, 1, 3.6] };
let sheet = null, dressed = '', wanted = 'winter';
const books = new Map(); // сезон → картинка
let slim = false;
export const slimTrees = (on) => (slim = on); // слабому телефону — вдвое меньший лист: вместо 17 МБ памяти 4
function half(map) {
  const { width, height } = map.image, c = Object.assign(document.createElement('canvas'), { width: width / 2, height: height / 2 }), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(map.image, 0, 0, c.width, c.height);
  return new THREE.CanvasTexture(c);
}
async function book(season) {
  if (town.warm) season = 'palms'; // пальмы круглый год
  if (!books.has(season)) books.set(season, new THREE.TextureLoader().loadAsync(`img/almaty/trees${season === 'winter' ? '' : `_${season}`}.webp`).then((map) => Object.assign(slim ? half(map) : map, { colorSpace: THREE.SRGBColorSpace, anisotropy: slim ? 1 : 4 }), (e) => { books.delete(season); throw e; }));
  return books.get(season);
}
// листва по сезону: новый лист качаем, только когда он нужен; старый до этого остаётся
export async function dressTrees(season) {
  wanted = season;
  if (!sheet || dressed === season) return;
  const map = await book(season).catch(() => null);
  if (!map || wanted !== season) return;
  dressed = season;
  sheet.look.map = sheet.shade.map = sheet.far.map = sheet.down.map = shades.map.value = map;
}

// дымка тонет в низине, а вершину холма видно издалека
export const THIN = 'vFogDepth = -mvPosition.z * mix(0.5, 0.22, smoothstep(5.0, 95.0, thinAt));';
const patch = (material, depth, hill = false) => {
  material.customProgramCacheKey = () => `trees-${depth}-${hill}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFine = relief.uFine;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 leaf;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(leaf.z > 0.0 ? uv.x : 1.0 - uv.x, uv.y) * vec2(0.996, 0.994) + 0.002 + leaf.xy) / vec2(4.0, 2.0);')
      .replace('#include <project_vertex>', `
vec4 foot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
vec2 look = cameraPosition.xz - foot.xz;
${depth ? 'look = vec2(viewMatrix[0][2], viewMatrix[2][2]);' : ''}
look /= max(0.001, length(look));
float tall = length(instanceMatrix[1].xyz);
vec4 mvPosition = viewMatrix * vec4(foot.xyz + vec3(look.y, 0.0, -look.x) * position.x * tall / 1.5 + vec3(0.0, position.y * tall, 0.0), 1.0);
gl_Position = projectionMatrix * mvPosition;
${depth ? '' : 'vNormal = normalize((viewMatrix * vec4(look.x * 0.5, 0.8, look.y * 0.5, 0.0)).xyz);'}`);
    if (hill) shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', `float thinAt = foot.y + position.y * tall;\n${THIN}`);
    // вдали тонкие ветки не пропадают: чем мельче картинка, тем они гуще
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
vec2 step1 = dFdx(vMapUv * vec2(2048.0, 1536.0)), step2 = dFdy(vMapUv * vec2(2048.0, 1536.0));
float far = max(0.0, 0.5 * log2(max(dot(step1, step1), dot(step2, step2))));
vec4 sampledDiffuseColor = texture2D(map, vMapUv);
sampledDiffuseColor.a *= 1.0 + far * 0.45;
diffuseColor *= sampledDiffuseColor;${depth ? '' : '\nsnowMass = 0.75 * uFine;'}`).replace('#include <common>', '#include <common>\nuniform float uFine;'); // крона просвечивает против солнца
  };
  return material;
};

// у лежащего дерева обе плоскости освещены одинаково, как крона, а не как лист бумаги
const lying = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvNormal = normalize((viewMatrix * vec4(0.25, 0.8, 0.15, 0.0)).xyz);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; float faceDirection = 1.0;');
  };
  return material;
};

// Тень дерева на земле: та же картинка, положенная от ствола прочь от солнца. Чем дальше от ствола, тем она мягче.
// Там, где видеокарта считает тени сама (высокая графика), картинка начинается за их краем
export const shades = { way: { value: new THREE.Vector2(0, 1) }, power: { value: 0 }, from: { value: 0 }, map: { value: null } };
const cast = new THREE.ShaderMaterial({
  uniforms: shades, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  vertexShader: `attribute vec4 leaf; uniform vec2 way; uniform float power; varying vec2 vAt, vOwn; varying float vFar;
void main() {
  if (power < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 foot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float tall = length(instanceMatrix[1].xyz); vec2 side = normalize(vec2(-way.y, way.x));
  vec3 spot = vec3(foot.x, foot.y + 0.15, foot.z);
  spot.xz += way * position.y * tall + side * position.x * tall / 1.5;
  vOwn = uv; vAt = (vec2(leaf.z > 0.0 ? uv.x : 1.0 - uv.x, uv.y) * vec2(0.96, 0.98) + vec2(0.02, 0.005) + leaf.xy) / vec2(4.0, 2.0);
  vFar = distance(spot, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
}`,
  fragmentShader: `uniform sampler2D map; uniform float power, from; varying vec2 vAt, vOwn; varying float vFar;
void main() {
  float a = texture2D(map, vAt, 1.6 + 3.0 * vOwn.y).a, edge = smoothstep(0.0, 0.12, vOwn.x) * smoothstep(1.0, 0.88, vOwn.x) * smoothstep(1.0, 0.9, vOwn.y);
  a *= power * edge * (0.95 - 0.35 * vOwn.y) * smoothstep(210.0, 120.0, vFar) * smoothstep(from - 8.0, from, vFar);
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.02, 0.035, 0.09, a);
}`,
});

export async function loadTrees() {
  if (sheet) return;
  const season = wanted, map = await book(season);
  dressed = season;
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  shades.map.value = map;
  sheet = {
    card,
    look: patch(new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide }), false),
    far: patch(new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide }), false, true),
    down: lying(new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide })),
    shade: patch(new THREE.MeshDepthMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide, depthPacking: THREE.RGBADepthPacking }), true),
  };
}

// list: [порода, x, z, размер]; x и z — от начала группы, пятое — высота склона
// ground — деревья стоят на ровной земле, и на ней видна их тень
export function plant(list, hill = false, ground = false) {
  const mesh = new THREE.InstancedMesh(sheet.card.clone(), hill ? sheet.far : sheet.look, list.length), spot = new THREE.Matrix4(), leaf = new Float32Array(list.length * 4);
  list.forEach(([kind, x, z, k, y = 0], i) => {
    const [col, row, tall] = KINDS[kind], n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, own = n - Math.floor(n);
    mesh.setMatrixAt(i, spot.makeScale(tall * k, tall * k, tall * k).setPosition(x, y - 0.03, z));
    leaf.set([col, 1 - row, own > 0.5 ? 1 : -1, own], i * 4);
  });
  mesh.geometry.setAttribute('leaf', new THREE.InstancedBufferAttribute(leaf, 4));
  mesh.customDepthMaterial = sheet.shade;
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += 10;
  mesh.castShadow = true;
  if (ground) { // места общие с деревьями: срубили дерево — пропала и тень
    const dark = new THREE.InstancedMesh(mesh.geometry, cast, list.length);
    dark.instanceMatrix = mesh.instanceMatrix;
    dark.boundingSphere = new THREE.Sphere().copy(mesh.boundingSphere);
    dark.boundingSphere.radius += 32;
    dark.renderOrder = 1;
    dark.layers.set(1); // в зеркалах не нужна
    mesh.add(dark);
  }
  return mesh;
}

// Сваленное дерево: карточка сквозь ствол уже не поворачивается к водителю, поэтому плоскостей две. Начало — на срезе, крона вверх
export const tallOf = (kind) => KINDS[kind][2];
export function felled(kind, k, cut) {
  const [col, row, tall] = KINDS[kind], h = tall * k, w = h / 3, from = cut / h, pos = [], uv = [], nor = [], index = [];
  for (const [n, a] of [Math.PI / 4, -Math.PI / 4].entries()) {
    const c = Math.cos(a) * w, s = Math.sin(a) * w;
    pos.push(-c, 0, -s, c, 0, s, c, h - cut, s, -c, h - cut, -s);
    for (const [u, v] of [[0, from], [1, from], [1, 1], [0, 1]]) uv.push((u * 0.996 + 0.002 + col) / 4, (v * 0.994 + 0.002 + 1 - row) / 2);
    for (let i = 0; i < 4; i++) nor.push(-Math.sin(a) * 0.4, 0.9, Math.cos(a) * 0.4);
    index.push(...[0, 1, 2, 0, 2, 3].map((i) => i + n * 4));
  }
  const geo = new THREE.BufferGeometry().setIndex(index);
  for (const [name, list, size] of [['position', pos, 3], ['uv', uv, 2], ['normal', nor, 3]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return Object.assign(new THREE.Mesh(geo, sheet.down), { castShadow: true });
}
