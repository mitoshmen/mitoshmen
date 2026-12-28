// Деревья: картинки из Blender (tools/render_trees.py), всегда повёрнутые к водителю. Два треугольника на дерево, поэтому их могут быть тысячи.
import * as THREE from 'three';

// столбец и ряд на листе, высота кадра в метрах (ширина — две трети)
const KINDS = { elm: [0, 0, 11.5], ash: [1, 0, 10.5], poplar: [2, 0, 15.5], birch: [3, 0, 11], spruce: [0, 1, 12], silver: [1, 1, 8.8], pine: [2, 1, 10.5], hedge: [3, 1, 3.6] };
let sheet = null, dressed = '', wanted = 'winter';
const books = new Map(); // сезон → картинка
async function book(season) {
  if (!books.has(season)) books.set(season, new THREE.TextureLoader().loadAsync(`img/almaty/trees${season === 'winter' ? '' : `_${season}`}.webp`).then((map) => Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }), (e) => { books.delete(season); throw e; }));
  return books.get(season);
}
// листва по сезону: новый лист качаем, только когда он нужен; старый до этого остаётся
export async function dressTrees(season) {
  wanted = season;
  if (!sheet || dressed === season) return;
  const map = await book(season).catch(() => null);
  if (!map || wanted !== season) return;
  dressed = season;
  sheet.look.map = sheet.shade.map = sheet.far.map = map;
}

// дымка тонет в низине, а вершину холма видно издалека
export const THIN = 'vFogDepth = -mvPosition.z * mix(0.9, 0.3, smoothstep(5.0, 95.0, thinAt));';
const patch = (material, depth, hill = false) => {
  material.customProgramCacheKey = () => `trees-${depth}-${hill}`;
  material.onBeforeCompile = (shader) => {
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
diffuseColor *= sampledDiffuseColor;`);
  };
  return material;
};

export async function loadTrees() {
  if (sheet) return;
  const season = wanted, map = await book(season);
  dressed = season;
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  sheet = {
    card,
    look: patch(new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide }), false),
    far: patch(new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide }), false, true),
    shade: patch(new THREE.MeshDepthMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide, depthPacking: THREE.RGBADepthPacking }), true),
  };
}

// list: [порода, x, z, размер]; x и z — от начала группы, пятое — высота склона
export function plant(list, hill = false) {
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
  return mesh;
}
