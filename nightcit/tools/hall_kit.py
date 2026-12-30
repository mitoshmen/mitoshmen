"""Залы, в которые можно войти: общие приёмы. Свет настоящий, его считает Cycles и запекает заранее:
стены, пол и потолок получают карту света, мебель — свет в вершинах. На телефоне лампы не считаются совсем.
Открытые модели — Poly Haven (CC0). Координаты: x вправо, y вглубь зала, вход у y = 0; вещи смотрят в минус Y."""
import json
import math
import os
import random
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

import kit3d
from light import calm
from kit3d import MATS, PARTS, srgb

HAVEN = Path(os.environ.get('HAVEN', '/home/user/zuujis-cc0'))  # папка с открытыми библиотеками polyhaven-*
RANGE = 4.0  # самый яркий свет в карте
FAST = os.environ.get('FAST') == '1'
KIND = {}  # материал → matte, metal, atlas, tile, glow, glass, screen
PLAN = {}
LAMPS = []


def fresh(name, size, high):
    """Начать новый зал."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for d in (MATS, KIND, PLAN, CACHE, CELLS):
        d.clear()
    PARTS.clear()
    LAMPS.clear()
    PLANES.clear()
    PLAN.update(name=name, size=size, high=high, solids=[], seats=[], people=[], uses=[], lane=[], screens={})
    random.seed(name)


# ---------- материалы ----------
def mat(name, color, kind='matte', glow=0.0, image=None, tile=1.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = False
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = 0.35 if kind == 'metal' else 0.8
    m['tile'] = tile
    if glow:
        b.inputs['Emission Color'].default_value = (*srgb(color), 1)
        b.inputs['Emission Strength'].default_value = glow
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    if image:
        tex, uv = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeUVMap')
        tex.image, uv.uv_map = image, 'uv'
        t.links.new(uv.outputs[0], tex.inputs[0])
        t.links.new(tex.outputs[0], b.inputs['Base Color'])
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    MATS[name], KIND[name] = m, kind
    return m


def pixels(path, size):
    im = bpy.data.images.load(str(path))
    im.scale(size, size)
    a = np.empty(size * size * 4, 'f4')
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(size, size, 4)


def picture(name, a):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0])
    im.pixels.foreach_set(np.clip(a, 0, 1).astype('f4').ravel())
    im.pack()
    return im


def tiled(name, repo, texture, tile, tint=(1, 1, 1), gain=1.0, size=512, flat=1.0, grey=0.0):
    """Повторяющаяся текстура; tint красит, flat ниже 1 приглушает рисунок, grey убирает цвет."""
    p = HAVEN / f'polyhaven-{repo}' / texture / '1k'
    a = pixels(p / f'{texture}_diff_1k.jpg', size)
    ao = p / f'{texture}_ao_1k.jpg'
    if ao.exists():
        a[..., :3] *= 0.4 + 0.6 * pixels(ao, size)[..., :1]
    rgb = a[..., :3]
    mean = rgb.mean((0, 1))
    rgb = mean + (rgb - mean) * flat
    if grey:
        rgb = rgb * (1 - grey) + rgb.mean(-1, keepdims=True) * grey
    a[..., :3] = rgb * np.array(tint) * gain
    a[..., 3] = 1
    return mat(name, (200, 200, 200), 'tile', image=picture(name, a), tile=tile)


# ---------- мебель из открытой библиотеки ----------
CACHE, CELLS = {}, {}
ATLAS = 2048


def furniture(*rows):
    """Собирает атлас: (имя, раздел библиотеки, сколько треугольников[, перекраска])."""
    side = 4 if len(rows) > 4 else 2
    cell = (1024 if FAST else ATLAS) // side
    sheet = np.zeros((cell * side, cell * side, 4), 'f4')
    sheet[..., 3] = 1
    for i, (name, repo, count, *dye) in enumerate(rows):
        folder = HAVEN / f'polyhaven-models-{repo}' / name / '1k'
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(folder / f'{name}_1k.gltf'))
        new = [o for o in bpy.data.objects if o not in before]
        meshes = [o for o in new if o.type == 'MESH']
        color_map = lambda im: any(w in f'{im.name}{im.filepath}'.lower() for w in ('diff', 'basecolor'))
        # у нескольких материалов — несколько картинок: делим клетку
        images = []
        for o in meshes:
            for s in o.material_slots:
                tex = next((n.image for n in s.material.node_tree.nodes if n.type == 'TEX_IMAGE' and color_map(n.image)), None)
                if tex and tex not in images:
                    images.append(tex)
        k = math.ceil(math.sqrt(len(images)))
        u0, v0 = i % side, i // side
        for n, im in enumerate(images):
            sub = cell // k
            im.scale(sub, sub)
            a = np.empty(sub * sub * 4, 'f4')
            im.pixels.foreach_get(a)
            a = a.reshape(sub, sub, 4)
            for part, power in (('ao', 0.8), ('nor_gl', 0.9)):  # складки и стёжка с карты рельефа переходят в цвет
                p = folder / 'textures' / Path(im.filepath or im.name).name.replace('diff', part)
                if not p.exists() and part == 'ao':
                    p = folder / 'textures' / Path(im.filepath or im.name).name.replace('diff', 'arm')
                if p.exists():
                    q = pixels(p, sub)
                    a[..., :3] *= (1 - power + power * q[..., :1]) if part == 'ao' else np.clip(1 + power * 1.6 * (q[..., 1:2] - 0.5) + power * 0.7 * (q[..., :1] - 0.5), 0.35, 1.7)
            if dye:
                a[..., :3] = dye[0](a[..., :3])
            y, x = v0 * cell + (n // k) * sub, u0 * cell + (n % k) * sub
            sheet[y:y + sub, x:x + sub] = a
        bm = bmesh.new()
        for o in meshes:
            if o.data.shape_keys:
                o.shape_key_clear()
            me = o.data
            uv = me.uv_layers.active.data
            for poly in me.polygons:
                mt = o.material_slots[poly.material_index].material
                im = next((q.image for q in mt.node_tree.nodes if q.type == 'TEX_IMAGE' and color_map(q.image)), images[0])
                n = images.index(im)
                for li in poly.loop_indices:
                    u, v = uv[li].uv
                    pad = 0.004
                    u, v = min(1 - pad, max(pad, u % 1 if u != 1 else 1)), min(1 - pad, max(pad, v % 1 if v != 1 else 1))
                    uv[li].uv = ((u0 + (n % k + u) / k) / side, (v0 + (n // k + v) / k) / side)
            me.transform(o.matrix_world)
        bpy.ops.object.select_all(action='DESELECT')
        for o in meshes:
            o.select_set(True)
        o = bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.make_single_user(object=True, obdata=True)
        bpy.ops.object.join()
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        total = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if total > count:
            m = o.modifiers.new('d', 'DECIMATE')
            m.ratio = count / total
            bpy.ops.object.modifier_apply(modifier='d')
        me = o.data.copy()
        me.uv_layers[0].name = 'uv'
        for layer in list(me.color_attributes):
            me.color_attributes.remove(layer)
        me.materials.clear()
        lo, hi = np.array([v.co for v in me.vertices]).min(0), np.array([v.co for v in me.vertices]).max(0)
        me.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
        print(name, total, '→', sum(len(p.vertices) - 2 for p in me.polygons), 'размер', np.round(hi - lo, 2))
        CACHE[name] = me
        CELLS[name] = hi - lo
        for q in set(bpy.data.objects) - before:
            bpy.data.objects.remove(q)
    mat('atlas', (200, 200, 200), 'atlas', image=picture('atlas', sheet))
    for me in CACHE.values():
        me.materials.append(MATS['atlas'])


def put(name, x, y, turn=0, z=0.0, size=1.0, tall=None):
    me = CACHE[name].copy()
    if tall:
        size = tall / CELLS[name][2]
    me.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(size, 4))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


# ---------- стены ----------
PLANES = []


def plane(material, corner, along, up, shift=(0, 0)):
    """Прямоугольник стены: лицо в сторону along × up. Свет ляжет на него картой."""
    corner, along, up = Vector(corner), Vector(along), Vector(up)
    me = bpy.data.meshes.new('p')
    me.from_pydata([corner, corner + along, corner + along + up, corner + up], [], [(0, 1, 2, 3)])
    uv, t = me.uv_layers.new(name='uv').data, MATS[material].get('tile', 1)
    w, h = along.length / t, up.length / t
    if KIND[material] == 'screen':
        w = h = 1
    for i, (a, b) in enumerate(((0, 0), (w, 0), (w, h), (0, h))):
        uv[i].uv = (a + shift[0], b + shift[1])
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('p', me)
    bpy.context.collection.objects.link(o)
    (PARTS if KIND[material] in ('screen', 'glow', 'glass') else PLANES).append(o)
    return o


def room(floor, walls, ceiling, holes=(), skirt=None, split=None):
    """Пол, потолок и четыре стены; walls — материал или словарь по сторонам s, n, w, e. holes — [(сторона, от, до, низ, верх)]; split = (высота, материал низа)."""
    w, d = PLAN['size']
    h = PLAN['high']
    a, b = -w / 2, w / 2
    plane(floor, (a, 0, 0), (w, 0, 0), (0, d, 0))
    plane(ceiling, (a, d, h), (w, 0, 0), (0, -d, 0))
    sides = dict(n=((a, d), (1, 0), w), s=((b, 0), (-1, 0), w), w=((a, 0), (0, 1), d), e=((b, d), (0, -1), d))
    for key, ((x, y), (dx, dy), long) in sides.items():
        m = walls[key] if isinstance(walls, dict) else walls
        mine = sorted(q[1:] for q in holes if q[0] == key)
        cuts = sorted({0, long, *(v for q in mine for v in q[:2])})
        for u0, u1 in zip(cuts, cuts[1:]):
            hole = next((q for q in mine if q[0] <= u0 + 0.01 and q[1] >= u1 - 0.01), None)
            for z0, z1 in ([(0, h)] if not hole else [(0, hole[2]), (hole[3], h)]):
                for p, q, name in ([(z0, z1, m)] if not split else [(z0, min(z1, split[0]), split[1]), (max(z0, split[0]), z1, m)]):
                    if q - p > 0.01:
                        plane(name, (x + dx * u0, y + dy * u0, p), (dx * (u1 - u0), dy * (u1 - u0), 0), (0, 0, q - p), (u0 / MATS[name].get('tile', 1), p / MATS[name].get('tile', 1)))
            if skirt and not (hole and hole[2] < 0.05):
                kit3d.rbox(skirt, (u1 - u0, 0.03, 0.1), (0, 0, 0), 0.004).data.transform(Matrix.Translation((x + dx * (u0 + u1) / 2, y + dy * (u0 + u1) / 2, 0.05)) @ Matrix.Rotation(math.atan2(dy, dx), 4, 'Z'))


class at:
    """Построенное внутри поворачивается и встаёт на место."""
    def __init__(self, x, y, turn=0, z=0):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')

    def __enter__(self):
        self.n, self.p = len(PARTS), len(PLANES)

    def __exit__(self, *_):
        for o in PARTS[self.n:] + PLANES[self.p:]:
            o.data.transform(self.m)


def words(text, size, loc, material, turn=0, depth=0.012, align='CENTER'):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.extrude, c.resolution_u = text, size, align, 'CENTER', depth, 3
    font = os.environ.get('FONT')
    if font:
        c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(MATS[material])
    out = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)
    return kit3d.move(out, loc, (math.pi / 2, 0, math.radians(turn)))


def lamp(x, y, z, power, size=0.6, color=(255, 236, 210), down=True, to=None):
    """Невидимый свет под лампой."""
    d = bpy.data.lights.new('l', 'AREA' if down or to else 'POINT')
    d.energy, d.color = power, srgb(color)
    if d.type == 'AREA':
        d.shape, d.size = 'DISK', size
    else:
        d.shadow_soft_size = size / 2
    o = bpy.data.objects.new('l', d)
    o.location = (x, y, z)
    if to:
        o.rotation_euler = (Vector(to) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)
    LAMPS.append(o)


def strip(x, y, z, long, wide, power, color=(255, 236, 210), turn=0, to=None):
    lamp(x, y, z, power, 1, color, to=to)
    d, o = LAMPS[-1].data, LAMPS[-1]
    d.shape, d.size, d.size_y = 'RECTANGLE', long, wide
    if not to:
        o.rotation_euler = (0, 0, math.radians(turn))


# ---------- что знает игра ----------
def solid(x0, y0, x1, y1, h=9.0):
    PLAN['solids'].append([round(v, 3) for v in (min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1), h)])


def around(x, y, w, d, h, turn=0):
    if turn % 180:
        w, d = d, w
    solid(x - w / 2, y - d / 2, x + w / 2, y + d / 2, h)


def seat(x, y, turn, z=0.0):
    """Место посидеть; turn — куда лицом: 0 — к входу."""
    PLAN['seats'].append([round(x, 3), round(y, 3), turn, z])
    return len(PLAN['seats']) - 1


def person(name, look, where, turn=0, sit=False):
    PLAN['people'].append([name, look, where, turn, sit])


def use(kind, x, y, r=1.4, title=''):
    PLAN['uses'].append(dict(kind=kind, x=x, y=y, r=r, title=title))


# ---------- запекание ----------
def merged(parts, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='uv')
        o.data.uv_layers[0].name = 'uv'
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    parts[0].name = name
    return parts[0]


def tight(o, limit=0.45):
    """Длинные грани режем: свет лежит в вершинах, их должно хватать."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for _ in range(4):
        long = [e for e in bm.edges if e.calc_length() > limit]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(o.data)
    bm.free()


def bake(out, eye, sky=(0.02, 0.02, 0.03), samples=64, light=1024):
    out = Path(out)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 24 if FAST else samples
    s.cycles.max_bounces = 6
    s.cycles.sample_clamp_indirect = 4
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.view_settings.view_transform = 'Standard'
    world = s.world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (*sky, 1)
    if os.environ.get('VIEWS'):
        return views(out)
    light = 512 if FAST else light
    groups = {}
    for o in PARTS:
        m = o.data.materials[0].name
        groups.setdefault('props' if KIND[m] in ('matte', 'metal', 'atlas', 'tile') else KIND[m] if KIND[m] != 'screen' else m, []).append(o)
    named = {k: merged(v, k) for k, v in groups.items()}
    arch = merged(PLANES, 'arch')
    props = named['props']
    tight(props)
    for k, o in named.items():
        if k == 'glass':
            o.visible_shadow = o.visible_diffuse = False
    # карта света для стен
    uv = arch.data.uv_layers.new(name='light')
    arch.data.uv_layers.active = uv
    bpy.ops.object.select_all(action='DESELECT')
    arch.select_set(True)
    bpy.context.view_layer.objects.active = arch
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT='ALL_FACES', PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False, PREF_BOX_DIV=48, PREF_MARGIN_DIV=0.25)
    bpy.ops.object.mode_set(mode='OBJECT')
    im = bpy.data.images.new('light', light, light, float_buffer=True, alpha=True)
    im.generated_color = (0, 0, 0, 0)
    for m in arch.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = im
        m.node_tree.nodes.active = n
    s.render.bake.margin = 0
    s.render.bake.use_clear = True
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES')
    a = np.empty(light * light * 4, 'f4')
    im.pixels.foreach_get(a)
    save_light(a.reshape(light, light, 4), out / f'{PLAN["name"]}-light.png')
    # мебель: свет в вершинах
    layer = props.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    props.data.color_attributes.active_color = layer
    bpy.ops.object.select_all(action='DESELECT')
    props.select_set(True)
    bpy.context.view_layer.objects.active = props
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    soften(props)
    # отражения: панорама зала
    cam = bpy.data.cameras.new('c')
    cam.type, cam.panorama_type = 'PANO', 'EQUIRECTANGULAR'
    c = bpy.data.objects.new('c', cam)
    c.location, c.rotation_euler = eye, (math.pi / 2, 0, 0)
    bpy.context.collection.objects.link(c)
    s.camera = c
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 512, 256, 100
    s.cycles.samples, s.cycles.use_denoising = 48, False
    s.render.image_settings.file_format = 'PNG'
    s.render.filepath = str(out / f'{PLAN["name"]}-env.png')
    bpy.ops.render.render(write_still=True)
    export(out, arch, named)


def views(out):
    """Быстрый взгляд на зал до запекания: VIEWS='x,y,z>x,y,z:угол …'"""
    s = bpy.context.scene
    for o in PARTS:
        k = KIND[o.data.materials[0].name]
        if k == 'glass':
            o.visible_shadow = False
    s.cycles.samples, s.cycles.use_denoising = 10, True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 800, 450, 100
    for i, v in enumerate(os.environ['VIEWS'].split()):
        a, b = v.split('>')
        b, fov = b.split(':')
        a, b = Vector(map(float, a.split(','))), Vector(map(float, b.split(',')))
        cam = bpy.data.cameras.new('c')
        cam.angle = math.radians(float(fov))
        c = bpy.data.objects.new('c', cam)
        c.location, c.rotation_euler = a, (b - a).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.collection.objects.link(c)
        s.camera = c
        s.render.filepath = str(out / f'{PLAN["name"]}-{i}.png')
        bpy.ops.render.render(write_still=True)


def save_light(a, path):
    """Сглаживает шум внутри каждого куска, залипает края, пишет корень из света."""
    rgb, k = a[..., :3].copy(), (a[..., 3] > 0.5).astype('f4')
    def blur(v, w):
        for ax in (0, 1):
            v = sum(np.roll(v, i, ax) * c for i, c in ((-2, 0.06), (-1, 0.24), (0, 0.4), (1, 0.24), (2, 0.06)))
        return v
    num, den = blur(rgb * k[..., None], 0), blur(k[..., None], 0)
    rgb = np.where(k[..., None] > 0, num / np.maximum(den, 1e-4), 0)
    for _ in range(6):  # поля вокруг кусков, чтобы на швах не было тёмных линий
        near, count = np.zeros_like(rgb), np.zeros_like(k)
        for ax, i in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(k, i, ax)
            near += np.roll(rgb, i, ax) * r[..., None]
            count += r
        grow = (k == 0) & (count > 0)
        rgb[grow] = near[grow] / count[grow][:, None]
        k = np.where(grow, 1, k)
    print('свет стен: среднее', rgb[k > 0].mean(0).round(3), 'самый яркий', rgb.max().round(2))
    out = np.ones((*k.shape, 4), 'f4')
    out[..., :3] = calm(np.sqrt(np.clip(rgb / RANGE, 0, 1)), k > 0)
    im = bpy.data.images.new('out', a.shape[1], a.shape[0], alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(out.ravel())
    im.file_format = 'PNG'
    im.save(filepath=str(path))


def soften(o):
    """Свет в одинаковых вершинах усредняется, цвет вещи умножается на свет; в файл идёт корень."""
    me = o.data
    n = len(me.loops)
    col = np.empty(n * 4, 'f4')
    me.color_attributes['Color'].data.foreach_get('color', col)
    col = col.reshape(-1, 4)[:, :3]
    vi = np.empty(n, 'i4')
    me.loops.foreach_get('vertex_index', vi)
    nor = np.empty(n * 3, 'f4')
    me.corner_normals.foreach_get('vector', nor)
    co = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)[vi]
    key = np.concatenate([np.round(co * 200), np.round(nor.reshape(-1, 3) * 3)], 1).astype('i4')
    _, at_, count = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    at_ = at_.ravel()
    mean = np.stack([np.bincount(at_, col[:, i]) for i in range(3)], 1) / count[:, None]
    light = mean[at_]
    # шум: каждая вершина немного берёт у соседей по грани
    fl = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('loop_total', fl)
    face = np.repeat(np.arange(len(fl)), fl)
    avg = np.stack([np.bincount(face, light[:, i]) for i in range(3)], 1) / fl[:, None]
    light = light * 0.6 + avg[face] * 0.4
    mean = np.stack([np.bincount(at_, light[:, i]) for i in range(3)], 1) / count[:, None]
    light = mean[at_]
    print('свет мебели: среднее', light.mean(0).round(3), 'самый яркий', light.max().round(2))
    slot = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('material_index', slot)
    slot = slot[face]
    for i, m in enumerate(me.materials):
        kind, c = KIND[m.name], np.array(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:3])
        k = slot == i
        if kind == 'matte':
            light[k] *= c
        elif kind == 'metal':
            light[k] = c * (0.3 + 0.7 * np.clip(light[k], 0, 2))
    out = np.ones((n, 4), 'f4')
    out[:, :3] = np.sqrt(np.clip(light / RANGE, 0, 1))
    me.color_attributes['Color'].data.foreach_set('color', out.ravel())
    # материалов остаётся мало: одноцветные сливаются в matte, блестящие — в metal
    kinds, order = [], []
    for m in me.materials:
        k = KIND[m.name]
        k = m.name if k in ('atlas', 'tile') else k
        if k not in order:
            order.append(k)
        kinds.append(order.index(k))
    slot = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('material_index', slot)
    keep = {m.name: m for m in me.materials}
    me.materials.clear()
    for k in order:
        me.materials.append(plain(k) if k in ('matte', 'metal') else keep[k])
    me.polygons.foreach_set('material_index', np.array(kinds)[slot])


def plain(name):
    return bpy.data.materials.get(f'={name}') or bpy.data.materials.new(f'={name}')


def export(out, arch, named):
    for o in LAMPS:
        o.hide_render = True
    glow = named.get('glow')
    if glow:
        me = glow.data
        layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            c = me.materials[poly.material_index].node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value
            for li in poly.loop_indices:
                layer.data[li].color = (*(math.sqrt(v) for v in c[:3]), 1)
        me.color_attributes.active_color = layer
        me.materials.clear()
        me.materials.append(plain('glow'))
        for poly in me.polygons:
            poly.material_index = 0
    tri = 0
    for o in (arch, *named.values()):
        o.select_set(True)
        tri += sum(len(p.vertices) - 2 for p in o.data.polygons)
        for m in o.data.materials:
            for n in list(m.node_tree.nodes) if m.node_tree else []:
                if n.type == 'TEX_IMAGE' and n.image and n.image.name == 'light':
                    m.node_tree.nodes.remove(n)
    arch.data.uv_layers.active = arch.data.uv_layers['uv']
    bpy.ops.export_scene.gltf(filepath=str(out / f'{PLAN["name"]}.glb'), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=True, use_selection=False, export_lights=False, export_cameras=False,
                              export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_animations=False, export_image_format='JPEG', export_image_quality=88)
    (out / f'{PLAN["name"]}.json').write_text(json.dumps(PLAN, ensure_ascii=False, separators=(',', ':')))
    print(PLAN['name'], tri, 'треугольников')
