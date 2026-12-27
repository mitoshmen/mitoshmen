"""Панорама Алматы с Көк-Төбе. Нужны bpy, pillow и несжатые модели зданий (build_landmarks.py и другие с папкой вывода).
node tools/houses_list.mjs > houses.json
python tools/render_panorama.py houses.json папка_моделей папка_фасадов день|ночь все|0|1 out.png"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image, ImageDraw

SRC, MODELS, WALLS, TIME, PART, OUT = sys.argv[1:7]
NIGHT = TIME == 'ночь'
HERE = (6536.7, 522.0)  # вершина Көк-Төбе на карте игры
EYE = 215.0  # глаза над подножием
REACH = 11500
bpy.ops.wm.read_factory_settings(use_empty=True)
data = json.loads(Path(SRC).read_text())
rnd = np.random.default_rng(5)


TABLES = {}


def noise(x, y, seed):
    """Градиентный шум Перлина."""
    if seed not in TABLES:
        TABLES[seed] = np.random.default_rng(seed).uniform(0, 2 * math.pi, (256, 256))
    table = TABLES[seed]
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    xf, yf = x - xi, y - yi
    fade = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    u, v = fade(xf), fade(yf)

    def dot(i, j):
        a = table[(xi + i) & 255, (yi + j) & 255]
        return np.cos(a) * (xf - i) + np.sin(a) * (yf - j)
    return (dot(0, 0) * (1 - u) + dot(1, 0) * u) * (1 - v) + (dot(0, 1) * (1 - u) + dot(1, 1) * u) * v


def ground(x, z):
    """Город спускается с юга на север, на востоке и юге холмы предгорий."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    east = np.clip((x - HERE[0] - 700) / 1600, 0, 1)
    south = np.clip((z - HERE[1] - 900) / 1500, 0, 1) * np.clip((x - HERE[0] + 1700) / 900, 0, 1)
    shape = np.shape(x + z)
    fx, fz = np.broadcast_to(x, shape).reshape(-1), np.broadcast_to(z, shape).reshape(-1)
    bumps = (noise(fx / 900, fz / 1300, 77) + 0.5 * noise(fx / 380, fz / 520, 78) + 0.42).reshape(shape)
    return np.clip((z - HERE[1]) * 0.024, -170, 90) + np.maximum(east, south) * np.clip(bumps, 0, 2) * 190


# ---------- материалы: у всех дальних вещей воздушная дымка ----------
HAZE = (0.018, 0.026, 0.06) if NIGHT else (0.50, 0.64, 0.86)


def hazed(m, thick=1 / 19000):
    t = m.node_tree
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    link = out.inputs['Surface'].links[0]
    source = link.from_socket
    view, power, mix, air = (t.nodes.new(k) for k in ('ShaderNodeCameraData', 'ShaderNodeMath', 'ShaderNodeMixShader', 'ShaderNodeEmission'))
    power.operation = 'MULTIPLY_ADD'
    power.inputs[1].default_value = -thick
    power.inputs[2].default_value = 0
    exp = t.nodes.new('ShaderNodeMath')
    exp.operation = 'EXPONENT'
    air.inputs['Color'].default_value = (*HAZE, 1)
    t.links.new(view.outputs['View Distance'], power.inputs[0])
    t.links.new(power.outputs[0], exp.inputs[0])
    t.links.new(exp.outputs[0], mix.inputs['Fac'])
    t.links.new(air.outputs[0], mix.inputs[1])
    t.links.new(source, mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs['Surface'])


def material(name, color=(0.8, 0.8, 0.8), rough=0.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    return m, b, m.node_tree


def lit(tree, uv, shape, bsdf, share, strength, cells):
    """Ночью горит часть окон: у каждой клетки своё случайное число."""
    n, link = tree.nodes, tree.links.new
    scale, floor, seed, add, noise, on, mul, ramp = (n.new(k) for k in ('ShaderNodeVectorMath', 'ShaderNodeVectorMath', 'ShaderNodeAttribute', 'ShaderNodeVectorMath', 'ShaderNodeTexWhiteNoise', 'ShaderNodeMath', 'ShaderNodeMath', 'ShaderNodeValToRGB'))
    scale.operation, floor.operation, add.operation = 'MULTIPLY', 'FLOOR', 'ADD'
    scale.inputs[1].default_value = (cells, cells, 1)
    seed.attribute_name = 'seed'
    noise.noise_dimensions = '3D'
    on.operation, on.inputs[1].default_value = 'LESS_THAN', share
    mul.operation = 'MULTIPLY'
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (1, 0.52, 0.2, 1), (1, 0.86, 0.62, 1)
    ramp.color_ramp.elements.new(0.92).color = (0.6, 0.78, 1, 1)
    link(uv, scale.inputs[0])
    link(scale.outputs[0], floor.inputs[0])
    link(floor.outputs[0], add.inputs[0])
    link(seed.outputs['Vector'], add.inputs[1])
    link(add.outputs[0], noise.inputs['Vector'])
    link(noise.outputs['Value'], on.inputs[0])
    link(on.outputs[0], mul.inputs[0])
    if shape is None:
        mul.inputs[1].default_value = 1
    else:
        link(shape, mul.inputs[1])
    link(noise.outputs['Color'], ramp.inputs['Fac'])
    link(ramp.outputs[0], bsdf.inputs['Emission Color'])
    power = n.new('ShaderNodeMath')
    power.operation, power.inputs[1].default_value = 'MULTIPLY', strength
    link(mul.outputs[0], power.inputs[0])
    link(power.outputs[0], bsdf.inputs['Emission Strength'])


def mesh(name, verts, faces, mats, index=None, uv=None, seed=None, colors=None):
    """verts (n,3), faces (m,k) одинаковой длины."""
    me = bpy.data.meshes.new(name)
    faces = np.asarray(faces)
    m, k = faces.shape
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', np.asarray(verts, np.float32).ravel())
    me.loops.add(m * k)
    me.loops.foreach_set('vertex_index', faces.ravel().astype(np.int32))
    me.polygons.add(m)
    me.polygons.foreach_set('loop_start', np.arange(0, m * k, k, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(m, k, np.int32))
    for one in mats:
        me.materials.append(one)
    if index is not None:
        me.polygons.foreach_set('material_index', np.asarray(index, np.int32))
    if uv is not None:
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    if seed is not None:
        me.attributes.new('seed', 'FLOAT_VECTOR', 'FACE').data.foreach_set('vector', np.asarray(seed, np.float32).ravel())
    if colors is not None:
        me.attributes.new('tone', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.asarray(colors, np.float32).ravel())
    me.update()
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


# ---------- земля: снег, улицы, скверы одной картинкой ----------
SIZE, HALF = 8192, 9000
k = SIZE / (2 * HALF)
P = lambda x, z: ((x - HERE[0] + HALF) * k, (z - HERE[1] + HALF) * k)
snow = rnd.normal(0, 1, (256, 256))
base = np.asarray(Image.fromarray((np.clip(snow * 7 + 214, 120, 255)).astype(np.uint8)).resize((SIZE, SIZE), Image.BICUBIC)).astype(np.float32)
for cells, power in ((1024, 9), (3000, 12)):
    base += np.asarray(Image.fromarray((np.clip(rnd.normal(0, power, (cells, cells)) + 128, 0, 255)).astype(np.uint8)).resize((SIZE, SIZE), Image.BICUBIC)).astype(np.float32) - 128
base += rnd.normal(0, 7, base.shape)
floor = Image.fromarray(np.dstack([np.clip(base * v, 0, 255) for v in (0.93, 0.95, 1.0)]).astype(np.uint8))
glow = Image.new('RGB', (SIZE, SIZE))
draw, shine = ImageDraw.Draw(floor), ImageDraw.Draw(glow)
for level, width, ax, az, bx, bz in sorted(data['roads'], key=lambda r: -r[0]):
    a, b = P(ax, az), P(bx, bz)
    draw.line([a, b], (74, 76, 82) if level < 3 else (112, 114, 120), max(1, round(width * k)))
    if level < 3:
        shine.line([a, b], (58, 30, 11), max(1, round(width * k)))
    else:
        shine.line([a, b], (16, 9, 4), 1)
for level, width, ax, az, bx, bz in data['roads']:  # фонари и машины
    long = math.hypot(bx - ax, bz - az)
    for d in np.arange(12, long, 34 if level < 2 else 48):
        x, y = P(ax + (bx - ax) * d / long, az + (bz - az) * d / long)
        shine.point([(x, y), (x + 1, y)], (255, 176, 84))
    if level < 2:
        for d in rnd.uniform(0, long, int(long / (14 if level == 0 else 26))):
            side = 1 if rnd.random() < 0.5 else -1
            x, y = P(ax + (bx - ax) * d / long - (bz - az) / long * side * 4, az + (bz - az) * d / long + (bx - ax) / long * side * 4)
            shine.point([(x, y)], (255, 240, 210) if side > 0 else (255, 40, 24))
            draw.point([(x, y)], [(230, 230, 232), (30, 32, 38), (150, 30, 32), (40, 70, 130)][int(rnd.integers(4))])
folder = Path(OUT).with_suffix('')
folder.mkdir(parents=True, exist_ok=True)
floor.save(folder / 'floor.png')
glow.save(folder / 'glow.png')
m, bsdf, tree = material('floor')
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = bpy.data.images.load(str(folder / 'floor.png'))
tex.extension = 'EXTEND'
tree.links.new(tex.outputs[0], bsdf.inputs['Base Color'])
if NIGHT:
    g = tree.nodes.new('ShaderNodeTexImage')
    g.image = bpy.data.images.load(str(folder / 'glow.png'))
    g.extension = 'EXTEND'
    tree.links.new(g.outputs[0], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 4
hazed(m)
n = 220
gx, gz = np.meshgrid(np.linspace(-HALF, HALF, n + 1), np.linspace(-HALF, HALF, n + 1))
verts = np.stack([gx.ravel(), -gz.ravel(), ground(gx.ravel() + HERE[0], gz.ravel() + HERE[1])], 1)
i = (np.arange(n)[:, None] * (n + 1) + np.arange(n)).ravel()
faces = np.stack([i, i + n + 1, i + n + 2, i + 1], 1)
uv = np.stack([verts[:, 0] / (2 * HALF) + 0.5, verts[:, 1] / (2 * HALF) + 0.5], 1)[faces.ravel()]
mesh('floor', verts, faces, [m], uv=uv)
far, fb, ft = material('plain', (0.62, 0.66, 0.74))
hazed(far)
mesh('plain', [(-9e4, -9e4, -190), (9e4, -9e4, -190), (9e4, 9e4, -190), (-9e4, 9e4, -190)], [[0, 1, 2, 3]], [far])

# ---------- дома ----------
# частный сектор у подножия: на карте игры его мало, дома ставим рядами там, где свободно
busy = Image.new('L', (4096, 4096))
bk = 4096 / 8000
B = lambda x, z: ((x - HERE[0] + 4000) * bk, (z - HERE[1] + 4000) * bk)
ink = ImageDraw.Draw(busy)
for level, width, ax, az, bx, bz in data['roads']:
    ink.line([B(ax, az), B(bx, bz)], 255, round((width + 26) * bk))
for h, style, pts in data['houses']:
    ink.polygon([B(*q) for q in zip(pts[::2], pts[1::2])], 255, 255, 8)
busy, more, garden = np.asarray(busy), [], []
for gx0 in range(-3800, 3800, 150):
    for gz0 in range(-3800, 3400, 150):
        away = math.hypot(gx0, gz0)
        dense = float(noise(np.array([gx0 / 800.0]), np.array([gz0 / 800.0]), 60)[0]) + 0.28 - (0.25 if gx0 > 1500 else 0)
        if away < 420 or dense < 0:
            continue
        turn = float(noise(np.array([gx0 / 1500.0]), np.array([gz0 / 1500.0]), 61)[0]) * 1.4
        for u in range(-70, 70, 23):
            for v in (-62, -24, 14, 52):
                x = gx0 + u * math.cos(turn) - v * math.sin(turn) + rnd.uniform(-3, 3)
                z = gz0 + u * math.sin(turn) + v * math.cos(turn) + rnd.uniform(-3, 3)
                px, pz = (int(q) for q in B(x + HERE[0], z + HERE[1]))
                if not (0 <= px < 4096 and 0 <= pz < 4096) or busy[pz, px] or rnd.random() < 0.2:
                    continue
                w, d, r = rnd.uniform(4, 7), rnd.uniform(4, 6), turn + rnd.uniform(-0.1, 0.1)
                more.append([rnd.choice([3.6, 4, 6.5]), 6, [q for a, b in ((-w, -d), (-w, d), (w, d), (w, -d)) for q in (HERE[0] + x + a * math.cos(r) - b * math.sin(r), HERE[1] + z + a * math.sin(r) + b * math.cos(r))]])
                garden += [(HERE[0] + x + rnd.uniform(-12, 12), HERE[1] + z + rnd.uniform(-12, 12)) for _ in range(3)]
wild = np.stack([rnd.uniform(-5500, 5500, 90000), rnd.uniform(-5000, 5000, 90000)], 1)
wild = wild[(noise(wild[:, 0] / 520, wild[:, 1] / 520, 62) + 0.4 * noise(wild[:, 0] / 160, wild[:, 1] / 160, 63) > 0.27) & (wild[:, 0] > -1500 + 900 * noise(wild[:, 0] / 900, wild[:, 1] / 900, 64))]
data['houses'] += more
print('частных домов', len(more), 'диких деревьев', len(wild), flush=True)
quads, tops, count = {}, [], 0
for h, style, pts in data['houses']:
    x, z = np.array(pts[::2]), np.array(pts[1::2])
    away = math.hypot(x.mean() - HERE[0], z.mean() - HERE[1])
    if not 330 < away < REACH:
        continue
    count += 1
    y0 = float(ground(x.mean(), z.mean()))
    X, Y = x - HERE[0], -(z - HERE[1])
    seed = rnd.uniform(0, 900, 3)
    list_ = quads.setdefault(style, [[], [], []])
    s = 0
    for a in range(len(X)):
        b = (a + 1) % len(X)
        long = math.hypot(X[b] - X[a], Y[b] - Y[a])
        list_[0].append([(X[a], Y[a], y0 - 6), (X[b], Y[b], y0 - 6), (X[b], Y[b], y0 + h), (X[a], Y[a], y0 + h)])
        list_[1].append([(s / 12, -0.5), ((s + long) / 12, -0.5), ((s + long) / 12, h / 12), (s / 12, h / 12)])
        list_[2].append(seed)
        s += round(long / 3) * 3
    tops.append((X, Y, y0 + h, style == 6))
print('домов', count, flush=True)
for style, (q, uv, seed) in quads.items():
    m, bsdf, tree = material(f'wall{style}')
    coord = tree.nodes.new('ShaderNodeUVMap')
    paint = tree.nodes.new('ShaderNodeTexImage')
    paint.image = bpy.data.images.load(f'{WALLS}/color_{style}.png')
    tree.links.new(coord.outputs[0], paint.inputs[0])
    tree.links.new(paint.outputs[0], bsdf.inputs['Base Color'])
    if NIGHT:
        mask = tree.nodes.new('ShaderNodeTexImage')
        mask.image = bpy.data.images.load(f'{WALLS}/mask_{style}.png')
        mask.image.colorspace_settings.name = 'Non-Color'
        tree.links.new(coord.outputs[0], mask.inputs[0])
        lit(tree, coord.outputs[0], mask.outputs[0], bsdf, 0.25, 4.2, 4)
    hazed(m)
    q = np.array(q)
    mesh(f'walls{style}', q.reshape(-1, 3), np.arange(len(q) * 4).reshape(-1, 4), [m], uv=np.array(uv).reshape(-1, 2), seed=np.array(seed))
roof, rb, rt = material('roof', (0.78, 0.82, 0.9))
tile, tb, tt = material('tile', (0.42, 0.24, 0.2))
hazed(roof)
hazed(tile)
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402

V, F, I = [], [], []
for X, Y, top, small in tops:
    base = len(V)
    if small and len(X) < 9:  # частный дом: скатная крыша
        cx, cy = X.mean(), Y.mean()
        V += [(a, b, top) for a, b in zip(X, Y)] + [(cx, cy, top + 2.8)]
        F += [(base + a, base + (a + 1) % len(X), base + len(X)) for a in range(len(X))]
        I += [0 if rnd.random() < 0.7 else 1] * len(X)
    else:
        V += [(a, b, top) for a, b in zip(X, Y)]
        t = tessellate_polygon([[Vector((a, b, 0)) for a, b in zip(X, Y)]])
        F += [(base + a, base + b, base + c) for a, b, c in t]
        I += [0] * len(t)
mesh('roofs', V, F, [roof, tile], index=I)

# ---------- деревья: 120 тысяч с карты и сады частных домов ----------
T = np.array(data['trees']).reshape(-1, 2)
yard = [(X.mean() + HERE[0] + rnd.uniform(-14, 14), HERE[1] - Y.mean() + rnd.uniform(-14, 14)) for X, Y, _, small in tops if small for _ in range(2)]
T = np.vstack([T, yard, garden, wild + np.array(HERE)])
away = np.hypot(T[:, 0] - HERE[0], T[:, 1] - HERE[1])
T = T[(away > 330) & (away < 7000)]
high, wide = rnd.uniform(5, 11, len(T)), rnd.uniform(1.6, 3.2, len(T))
unit = np.array([(1, 0, 0.45), (0, 1, 0.5), (-1, 0, 0.45), (0, -1, 0.4), (0, 0, 1), (0, 0, 0.12)])
pos = np.stack([T[:, 0] - HERE[0], HERE[1] - T[:, 1], ground(T[:, 0], T[:, 1])], 1)
verts = (unit[None] * np.stack([wide, wide, high], 1)[:, None] + pos[:, None]).reshape(-1, 3)
tri = np.array([(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)])
mats = []
for c in ((0.16, 0.12, 0.09), (0.3, 0.27, 0.25), (0.07, 0.12, 0.08)):
    m, _, _ = material('tree', c)
    hazed(m)
    mats.append(m)
mesh('trees', verts, (tri[None] + np.arange(len(T))[:, None, None] * 6).reshape(-1, 3), mats, index=np.repeat(rnd.choice(3, len(T), p=[0.5, 0.3, 0.2]), 8))

# ---------- известные здания: те же модели, что в игре ----------
done = 0
for name, x, z in data['marks']:
    file = Path(MODELS) / f'{name}.glb'
    away = math.hypot(x - HERE[0], z - HERE[1])
    if not file.exists() or not 330 < away < 9500:
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(file))
    for o in set(bpy.data.objects) - before:
        if o.parent is None:
            o.location.x += x - HERE[0]
            o.location.y += HERE[1] - z
            o.location.z += float(ground(x, z))
    done += 1
for m in bpy.data.materials:
    if m.name.startswith('lm_') and m.use_nodes:
        tree = m.node_tree
        bsdf = next((q for q in tree.nodes if q.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None:
            continue
        if NIGHT and ('window' in m.name or 'curtain' in m.name):
            coord = tree.nodes.new('ShaderNodeUVMap')
            lit(tree, coord.outputs[0], None, bsdf, 0.28, 2.2, 1)
        elif 'window' in m.name or 'curtain' in m.name:
            bsdf.inputs['Base Color'].default_value = (0.10, 0.16, 0.24, 1)
            bsdf.inputs['Roughness'].default_value = 0.12
        hazed(m)
print('известных зданий', done, flush=True)


# ---------- Заилийский Алатау ----------
nx, nz = 1500, 420
xs, zs = np.meshgrid(np.linspace(-42000, 42000, nx), 3300 + np.linspace(0, 1, nz) ** 1.25 * 20500)
bend = noise(xs / 9000, zs / 9000, 3) * 2600
ridge, size, weight, total = np.zeros_like(xs), 1.0, 1.0, 0.0
for o in range(8):
    r = 1 - np.abs(noise((xs + bend) / 5200 * size, zs / 6400 * size, 20 + o)) * 1.9
    ridge += np.clip(r, 0, 1) ** 2 * weight
    total += weight
    size *= 2.07
    weight *= 0.48
ridge /= total
t = np.clip((zs - 3300) / 13500, 0, 1)
high = (4100 * t ** 1.3 * (0.42 + 0.72 * ridge) + 170 * t ** 0.4 * (ridge + 0.4)) * (0.86 + 0.2 * noise(xs / 14000, zs / 30000, 9))
high += 40
dx, dz = np.gradient(high, axis=1) / np.gradient(xs, axis=1), np.gradient(high, axis=0) / np.gradient(zs, axis=0)
steep = np.hypot(dx, dz)
patch = noise(xs / 420, zs / 420, 40) + noise(xs / 130, zs / 130, 41) * 0.6
rock = np.clip((steep - 0.62 + patch * 0.35) * 3.2, 0, 1) * np.clip((high - 500) / 500, 0, 1)
wood = np.clip((patch + 0.35 - np.clip(dz, -1, 1) * 0.4) * 3, 0, 1) * np.clip((high - 260) / 300, 0, 1) * np.clip((1750 - high) / 420, 0, 1)
snow_, stone, spruce = np.array([0.86, 0.9, 0.97]), np.array([0.2, 0.19, 0.21]), np.array([0.05, 0.085, 0.075])
tone = snow_[None, None] * (1 - rock[..., None]) + stone[None, None] * rock[..., None]
tone = tone * (1 - wood[..., None] * 0.82) + spruce[None, None] * wood[..., None] * 0.82
verts = np.stack([xs.ravel(), -zs.ravel(), high.ravel()], 1)
i = (np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)).ravel()
m, bsdf, tree = material('mountain')
ink = tree.nodes.new('ShaderNodeAttribute')
ink.attribute_name = 'tone'
tree.links.new(ink.outputs['Color'], bsdf.inputs['Base Color'])
hazed(m, 1 / 30000)
hill = mesh('mountain', verts, np.stack([i, i + nx, i + nx + 1, i + 1], 1), [m], colors=np.dstack([tone, np.ones_like(xs)]).reshape(-1, 4))
hill.data.shade_smooth()

# ---------- свет и камера ----------
scene = bpy.context.scene
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
back = world.node_tree.nodes['Background']
back.inputs[0].default_value = (0.02, 0.035, 0.09, 1) if NIGHT else (0.42, 0.6, 0.98, 1)
back.inputs[1].default_value = 0.55 if NIGHT else 0.62
light = bpy.data.lights.new('sun', 'SUN')
light.energy, light.angle = (0.28, 0.02) if NIGHT else (4.2, 0.01)
light.color = (0.62, 0.72, 1) if NIGHT else (1, 0.86, 0.68)
sun = bpy.data.objects.new('sun', light)
sun.rotation_euler = (math.radians(62), 0, math.radians(-52))  # с юго-запада
bpy.context.collection.objects.link(sun)
cam = bpy.data.cameras.new('cam')
cam.type = 'PANO'
cam.clip_end = 2e5
pano = cam if hasattr(cam, 'panorama_type') else cam.cycles
pano.panorama_type = 'EQUIRECTANGULAR'
lon, lat, size = {'все': ((-180, 180), (-45, 20), (4096, 740)), '0': ((-165, -75), (-14, 6), (3240, 720)), '1': ((-75, 15), (-14, 6), (3240, 720))}[PART]
pano.longitude_min, pano.longitude_max = (math.radians(v) for v in lon)
pano.latitude_min, pano.latitude_max = (math.radians(v) for v in lat)
eye = bpy.data.objects.new('cam', cam)
eye.location = (0, 0, EYE)
eye.rotation_euler = (math.pi / 2, 0, 0)
bpy.context.collection.objects.link(eye)
scene.camera = eye
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(sys.argv[7]) if len(sys.argv) > 7 else 40
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.render.film_transparent = True
scale = float(sys.argv[8]) if len(sys.argv) > 8 else 1
scene.render.resolution_x, scene.render.resolution_y = (round(v * scale) for v in size)
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
