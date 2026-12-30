"""Машины NightCit из открытых моделей. Запуск: python tools/build_open.py папка_с_glb имя… [--out папка] [--shot папка] (нужен bpy).
Исходники — четыре модели с лицензией CC BY 4.0, распакованные из meshopt (авторы и ссылки — в README.md).
Форма остаётся авторской. Убираем знаки марок, надписи, чужие картинки и то, чего не видно снаружи;
краску, стёкла и огни переводим на материалы игры, сетку облегчаем, чтобы тянул телефон."""
import math
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import build_cars as cars
from kit3d import MATS, PARTS, mat

mat('leather_tan', (176, 122, 74), 0.5)
R90, R180 = Matrix.Rotation(math.pi / 2, 4, 'Z'), Matrix.Rotation(math.pi, 4, 'Z')
SIDE = lambda c: 'indicator_l' if c.x > 0 else 'indicator_r'


# ---------- правила: какая грань каким материалом игры становится (None — грань не нужна) ----------
# o — имя детали, m — материал автора, c — середина грани (нос смотрит в −y, левый борт в +x), t — цвет картинки в этом месте
def hatch(o, m, c, t):
    if m in ('Lettering', 'Plate letters', 'Plate frame', 'Number plate', 'Parking sensors', 'Mud flaps', 'Wheel nuts'):
        return None
    if m == 'Wipers and aerial' and c.z > 1.45:
        return None
    if m in ('Chrome', 'Silver trim') and c.y > 1.1 and c.z < 0.85:  # накладки на углах бампера: у заводской машины их нет
        return 'paint'
    if m == 'Tail lamp clear':
        return SIDE(c) if abs(c.x) > 0.5 else 'reverse_light'
    if m in ('Turn signal', 'Side repeater'):
        return SIDE(c)
    return {'Paint': 'paint', 'Black satin': 'plastic', 'Black gloss': 'gloss', 'Trim grey': 'plastic', 'Silver trim': 'chrome', 'Gaps': 'under', 'Grille': 'gloss', 'Lamp housing': 'gloss',
            'Chrome': 'chrome', 'Tail lamp red': 'taillight', 'Reflector red': 'red_glass', 'Glass': 'car_glass', 'Dark glass': 'car_glass', 'Dashboard': 'cabin', 'Screen': 'gloss', 'Seats': 'leather',
            'Satin trim': 'satin', 'Door panels': 'leather_tan', 'Belts': 'cabin', 'Underside': 'under', 'Mirror housing': 'gloss', 'Mirror glass': 'mirror', 'Door handles': 'satin',
            'Wipers and aerial': 'plastic', 'Spoiler sides': 'gloss', 'Third brake light': 'taillight', 'Lamp cover': 'lens', 'Lamp black': 'gloss', 'Lamp chrome': 'chrome', 'Projector lens': 'headlight',
            'Headlight bulb': 'headlight', 'Lamp reflector': 'satin', 'Running light': 'headlight', 'Lamp honeycomb': 'satin', 'Tyre': 'tyre', 'Wheel silver': 'rim', 'Wheel cap': 'gloss'}[m]


def sedan(o, m, c, t):
    r, g, b = t
    if o.startswith('wheel'):
        return 'tyre' if m == 'black.0' else 'rim'
    if o.startswith('Plane'):
        return None
    if m == 'right_front_light':
        if c.y > 0:
            if r > 0.3 and g < 0.25:
                return 'taillight'
            return SIDE(c) if c.z > 0.915 else 'reverse_light'
        return SIDE(c) if c.y > -1.2 or (c.z > 0.75 and abs(c.x) > 0.74) else 'headlight'
    if m == 'glass':
        return 'lens' if c.y < 0 and c.z < 0.9 and c.y < -1.3 else 'car_glass'
    if m == 'black.0':
        return 'under' if c.z < 0.3 or o.startswith('dno') else 'gloss' if c.z > 0.95 else 'plastic'
    if m == 'Salon.0':
        return 'mirror' if o in ('Object.002_Salon.0_0', 'Object.004_Salon.0_0') else 'chrome'
    if m == 'material':
        return 'lens'
    if m == 'zad_far.1':
        return 'taillight' if c.z > 0.875 else SIDE(c) if c.z > 0.81 else 'reverse_light'
    if m == 'primary':
        return 'paint'
    return 'leather' if m == 'Salon.6' else 'cabin'


def pickup(o, m, c, t):
    r, g, b = t
    v = (r + g + b) / 3
    if m.startswith('CARPAINT'):
        return 'paint'  # тёмное на картинке — надпись «4X4» и пятна по кромкам
    if m.startswith('TYRE_METAL'):
        return 'rim' if v > 0.42 else 'rim_dark'
    if m.startswith('TYRE_MAT'):
        return 'tyre'
    if m.startswith('GLASS'):
        return 'car_glass' if c.z > 1.42 else 'lens'
    if m == 'FRONT_HEADLIGHTS_Mat':
        return SIDE(c) if r > 0.6 and b < 0.35 else 'headlight' if v > 0.7 else 'satin'
    if m == 'BACK_HEADLIGHTS_Mat':
        return 'taillight' if c.z > 1.27 or c.y < 1 else SIDE(c) if c.z > 1.18 else 'reverse_light'
    if m == 'BACKHEADLIGHT_GLASS_Mat':
        return 'lens'
    if m.startswith('SIDE_MIRROR_GLASS'):
        return 'mirror'
    if m.startswith('SIDE_MIRROR'):
        return 'gloss'
    if m == 'Carbon_Fiber_Body_Mat':
        return 'plastic' if c.z < 2.14 else None  # антенна
    if m == 'STEEL_Mat':
        return 'chrome'
    if m == 'stand_Metal_mat':
        return 'satin'
    if m in ('SEAT_Mat',):
        return 'leather_tan' if v > 0.3 else 'leather'
    if m == 'wiper':
        return 'plastic'
    if m in ('engine_Metal_Mat', 'bottom_Metal_Part_Mat', 'HOOK_MAT'):
        return 'under'
    return 'cabin' if v < 0.3 else 'satin'


def cross(o, m, c, t):
    if m.startswith(('Beam', 'Badge', 'Mat_SolarPower')) or o.startswith(('RearBadge', 'RearWordmark')):
        return None
    if m.startswith('Mat_Indicator'):
        return SIDE(c)
    if m.startswith('Wheel_'):
        return {'Wheel_BrakeDisc': 'disc', 'Wheel_F5_Accent': 'rim'}.get(m, 'rim_dark')
    return {'Paint_Body': 'paint', 'Trim_Dark': 'plastic' if c.z < 0.75 else 'gloss', 'Bumper_Dark': 'plastic', 'Mat_Reverse_L': 'reverse_light', 'Mat_Reverse_R': 'reverse_light', 'Interior_Trim': 'cabin',
            'Glass_Smoked': 'car_glass', 'Mirror_Glass': 'mirror', 'Mat_Brake_Centre': 'taillight', 'Mat_Tail_L': 'taillight', 'Mat_Tail_R': 'taillight', 'Lamp_Housing': 'gloss', 'Mat_Head_L': 'headlight',
            'Mat_Head_R': 'headlight', 'Tyre_Rubber': 'tyre', 'Mat_SolarCells': 'gloss', 'Roof_Glass': 'gloss', 'Interior_Seats': 'leather', 'Mat_WheelWell': 'under', 'Aperture_Seal': 'under'}[m]


# turn — поворот модели носом в −y; wheel — какое колесо берём; skip — детали, которые не нужны целиком;
# plates — высота номера спереди и сзади; drop — коробки, внутри которых удаляем мелкие детали (знаки марок)
CARS = {
    'qarlygash': dict(file='altroz', rule=hatch, turn=R90, wheel='Wheel front left', wheels='Wheel ', plates=(0.55, 0.6), share=dict(gloss=10000, paint=22000, under=9000), proud='Gaps'),
    'qulan': dict(file='ford-focus-sedan', rule=sedan, turn=R180, wheel='wheel.002_', wheels='wheel', skip=('Object.006_black',), drop={'pered': [((-0.13, -3, 0.6), (0.13, -1.7, 0.86))], 'Object.001_black': [((-0.13, 1.9, 0.98), (0.13, 3, 1.13))], 'Object.001_Salon': [((-0.13, 1.9, 0.98), (0.13, 3, 1.13)), ((0.3, 1.9, 0.93), (0.75, 3, 1.13)), ((-0.75, 1.9, 0.93), (-0.3, 3, 1.13))]}, cap=0.05, split={'zad_far': (0.81, 0.875)}, plates=(0.49, 0.86)),
    'nar': dict(file='american-pickup-truck', rule=pickup, turn=Matrix(), wheel=('Object_23', 'Object_24'), wheels=('Object_23', 'Object_24', 'Object_25', 'Object_26', 'Object_27', 'Object_28', 'Object_29', 'Object_30'), skip=('Icosphere',), split={'BACK_HEAD': (1.18, 1.27)}, plates=(0.62, 0.72)),
    'tolqyn': dict(file='ocean', rule=cross, turn=R180, wheel='WheelMesh_F5_FL', like='WheelMesh_F3_FL', wheels='WheelMesh', plates=(0.55, 0.72)),
}
# сколько треугольников оставляем каждому материалу
SHARE = dict(paint=25000, gloss=7500, plastic=8500, chrome=5000, satin=3000, under=3000, car_glass=2600, lens=1500, headlight=2200, taillight=1500, indicator_l=500, indicator_r=500, reverse_light=300,
             mirror=200, red_glass=200, cabin=5500, leather=2600, leather_tan=1600)
WHEEL = dict(tyre=1900, rim=3600, rim_dark=2400, gloss=300, disc=250, under=200, plastic=200)
INSIDE = ('cabin', 'leather', 'leather_tan', 'mirror')
SEE_THROUGH = ('car_glass', 'lens')


class Heap:
    """Треугольники одного материала вместе с авторскими нормалями."""
    def __init__(self):
        self.p, self.n = [], []

    def close(self):
        self.p, self.n = np.concatenate(self.p), np.concatenate(self.n)


def islands(p):
    """Номер цельного куска для каждого треугольника."""
    _, back = np.unique(np.round(p.reshape(-1, 3) / 0.0004).astype(np.int64), axis=0, return_inverse=True)
    t = back.reshape(-1, 3)
    mark = np.arange(back.max() + 1)
    while True:
        low = mark[t].min(1)
        new = mark.copy()
        for k in range(3):
            np.minimum.at(new, t[:, k], low)
        new = new[new]
        if (new == mark).all():
            return mark[t[:, 0]]
        mark = new


def tiny(p, boxes):
    """Знаки марок: куски, которые целиком лежат в отмеченных местах."""
    mark = islands(p)
    gone = np.zeros(len(p), bool)
    for k in np.unique(mark[np.any([((p.mean(1) > a) & (p.mean(1) < b)).all(1) for a, b in boxes], axis=0)]):
        mine = p[mark == k].reshape(-1, 3)
        if any((mine.min(0) > a).all() and (mine.max(0) < b).all() for a, b in boxes):
            gone[mark == k] = True
    return gone


def slice_(p, n, uv, h):
    """Разрез россыпи треугольников ровно по высоте h: граница цвета получается прямой."""
    out = [[], [], []]
    z = p[:, :, 2] - h
    cross = (z.min(1) < -1e-5) & (z.max(1) > 1e-5)
    for a, k in zip((p, n, uv), range(3)):
        out[k].append(a[~cross])
    for i in np.nonzero(cross)[0]:
        for side in (1, -1):
            kept = []
            for j in range(3):
                k = (j + 1) % 3
                if z[i, j] * side >= 0:
                    kept.append([a[i, j] for a in (p, n, uv)])
                if (z[i, j] > 0) != (z[i, k] > 0):
                    t = z[i, j] / (z[i, j] - z[i, k])
                    kept.append([a[i, j] + (a[i, k] - a[i, j]) * t for a in (p, n, uv)])
            for j in range(2, len(kept)):
                for k in range(3):
                    out[k].append(np.stack([kept[0][k], kept[j - 1][k], kept[j][k]])[None])
    return [np.concatenate(a) for a in out]


def take(o, matrix, rule, heaps, name=None, split={}, drop=(), proud=None):
    """Раскладываем грани детали по материалам игры."""
    me = o.data
    me.calc_loop_triangles()
    count = len(me.loop_triangles)
    if not count or abs(matrix.determinant()) < 1e-9:  # запасные колёса и лучи фар автор сжал в точку
        return
    grab = lambda src, key, size, kind='f': (lambda a: (src.foreach_get(key, a), a)[1])(np.empty(len(src) * size, 'f' if kind == 'f' else 'i')).reshape(-1, size)
    co = grab(me.vertices, 'co', 3)
    tri = grab(me.loop_triangles, 'vertices', 3, 'i')
    loops = grab(me.loop_triangles, 'loops', 3, 'i')
    slot = grab(me.loop_triangles, 'material_index', 1, 'i')[:, 0]
    nor = grab(me.corner_normals, 'vector', 3)
    m = np.array(matrix)
    co = co @ m[:3, :3].T + m[:3, 3]
    nor = nor @ np.linalg.inv(m[:3, :3])
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    p, n = co[tri], nor[loops]
    if np.linalg.det(m[:3, :3]) < 0:
        p, n = p[:, ::-1], n[:, ::-1]
    uv = grab(me.uv_layers[0].data, 'uv', 2)[loops] if me.uv_layers else np.zeros((count, 3, 2))
    if drop:
        good = ~tiny(p, drop)
        p, n, uv, slot = p[good], n[good], uv[good], slot[good]
    for k, material in enumerate(me.materials):
        mine = slot == k
        if not mine.any():
            continue
        title = material.name
        picture = next((x.image for x in material.node_tree.nodes if x.type == 'TEX_IMAGE' and x.image and any(l.to_node.type != 'NORMAL_MAP' for l in x.outputs[0].links)), None)
        if picture and title not in PIX:
            w, h = picture.size
            PIX[title] = np.array(picture.pixels[:], 'f').reshape(h, w, -1)[:, :, :3]

        def ask(at, q):
            if not picture:
                return [rule(o.name, title, Vector(x), (1, 1, 1)) for x in at]
            a = PIX[title]
            color = a[(np.mod(q[:, 1], 1) * (a.shape[0] - 1)).astype(int), (np.mod(q[:, 0], 1) * (a.shape[1] - 1)).astype(int)]
            return [rule(o.name, title, Vector(x), tuple(t)) for x, t in zip(at, color)]

        def put(got, p, n):
            for one in set(got) - {None}:
                ids = [i for i, g in enumerate(got) if g == one]
                heaps.setdefault(one, Heap())
                heaps[one].p.append(p[ids] + n[ids] * (0.001 if title == proud else 0))
                heaps[one].n.append(n[ids])
        a, b, c = p[mine], n[mine], uv[mine]
        for start, heights in split.items():
            for h in heights if title.startswith(start) else ():
                a, b, c = slice_(a, b, c, h)
        if len(a):
            put(ask(a.mean(1), c.mean(1)), a, b)


PIX = {}


def solid(points, material, weld=0.0004):
    """Сетка из россыпи треугольников: совпавшие вершины сварены."""
    key = np.round(points.reshape(-1, 3) / weld).astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    faces = back.reshape(-1, 3)
    good = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    me = bpy.data.meshes.new('m')
    me.from_pydata(points.reshape(-1, 3)[first].tolist(), [], faces[good].tolist())
    me.validate()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new(material, me)
    bpy.context.collection.objects.link(o)
    return o


def thin(o, faces):
    """Меньше граней, форма та же."""
    if len(o.data.polygons) <= faces:
        return
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = faces / len(o.data.polygons)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='d')


def triangles(o):
    v = np.empty(len(o.data.vertices) * 3, 'f')
    o.data.vertices.foreach_get('co', v)
    o.data.calc_loop_triangles()
    t = np.empty(len(o.data.loop_triangles) * 3, 'i')
    o.data.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3), t.reshape(-1, 3)


def unseen(parts, rays=26):
    """Убираем грани, до которых снаружи не долетает ни один взгляд: они только грузят телефон."""
    vs, fs, n = [], [], 0
    for o in parts:
        if o.name.split('.')[0] in SEE_THROUGH:
            continue
        v, t = triangles(o)
        vs.append(v)
        fs.append(t + n)
        n += len(v)
    tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist())
    dirs = []
    for i in range(rays):
        z = 1 - (i + 0.5) / rays * 1.25
        a = i * 2.399963
        dirs.append(Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)))
    for o in parts:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        open_ = set()
        for f in bm.faces:
            p = f.calc_center_median() + f.normal * 0.002
            if any(d.dot(f.normal) > 0.05 and tree.ray_cast(p, d)[0] is None for d in dirs):
                open_.update(f.verts)
        gone = [f for f in bm.faces if not any(v in open_ for v in f.verts)]
        bmesh.ops.delete(bm, geom=gone, context='FACES')
        bm.to_mesh(o.data)
        bm.free()


def smooth(o, heaps, near=0.88):
    """Блики как у автора: нормали берём с исходной подробной сетки."""
    me = o.data
    names = [m.name.split('.')[0] for m in me.materials]
    trees = {}
    for k in names:
        if k in heaps and k not in trees:
            p = heaps[k].p
            trees[k] = BVHTree.FromPolygons(p.reshape(-1, 3).tolist(), np.arange(len(p) * 3).reshape(-1, 3).tolist())
    out = [None] * len(me.loops)
    for f in me.polygons:
        f.use_smooth = True
        name = names[f.material_index]
        for li in f.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            k = trees[name].find_nearest(v.lerp(f.center, 0.06))[2] if name in trees else None
            if k is None:
                out[li] = f.normal.copy()
                continue
            p, n = heaps[name].p[k], heaps[name].n[k]
            a, b, c = (Vector(x) for x in p)
            e, g, w = b - a, c - a, v - a
            d00, d01, d11, d20, d21 = e.dot(e), e.dot(g), g.dot(g), w.dot(e), w.dot(g)
            den = d00 * d11 - d01 * d01
            y, z = ((d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den) if abs(den) > 1e-16 else (1 / 3, 1 / 3)
            y, z = max(0, min(1, y)), max(0, min(1, z))
            m = Vector(n[0]) * max(0, 1 - y - z) + Vector(n[1]) * y + Vector(n[2]) * z
            out[li] = m.normalized() if m.length > 1e-6 and m.normalized().dot(f.normal) > 0.45 else f.normal.copy()
    # почти одинаковые нормали в одной вершине — одна общая: вершин в файле вдвое меньше
    around = {}
    for li, l in enumerate(me.loops):
        around.setdefault(l.vertex_index, []).append(li)
    for loops in around.values():
        groups = []
        for li in loops:
            home = next((g for g in groups if out[g[0]].dot(out[li]) > near), None)
            home.append(li) if home else groups.append([li])
        for g in groups:
            mean = sum((out[li] for li in g), Vector()).normalized()
            for li in g:
                out[li] = mean
    me.normals_split_custom_set(out)


def assemble(heaps, share, cull=False):
    parts = []
    for name, heap in heaps.items():
        heap.close()
        o = solid(heap.p, name)
        thin(o, max(4000, share.get(name, 400) * 4))
        parts.append(o)
    if cull:
        unseen(parts)
    for o in parts[:]:
        name = o.name.split('.')[0]
        thin(o, share.get(name, 400))
        if len(o.data.polygons):
            smooth(o, heaps)
            o.data.validate(clean_customdata=False)
        else:
            parts.remove(o)
            bpy.data.objects.remove(o)
    return parts


def build(name, folder):
    spec = CARS[name]
    was = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(Path(folder) / f"{spec['file']}.glb"))
    bpy.context.view_layer.update()
    came = [o for o in bpy.context.scene.objects if o not in was]
    whole, wheel, hubs = {}, {}, []
    for o in came:
        if o.type != 'MESH' or o.name.startswith(spec.get('skip', ('\0',))):
            continue
        at = spec['turn'] @ o.matrix_world
        if o.name.startswith(spec['wheels']):
            box = [at @ Vector(c) for c in o.bound_box]
            hubs.append(((min(p.x for p in box) + max(p.x for p in box)) / 2, (min(p.y for p in box) + max(p.y for p in box)) / 2, (max(p.z for p in box) - min(p.z for p in box))))
            if o.name.startswith(spec['wheel']):
                like = next((q for q in came if q.name == spec.get('like')), None)
                take(o, spec['turn'] @ like.matrix_world if like else at, spec['rule'], wheel)
        else:
            take(o, at, spec['rule'], whole, split=spec.get('split', {}), drop=next((v for k, v in spec.get('drop', {}).items() if o.name.startswith(k)), ()), proud=spec.get('proud'))
    for o in came:
        bpy.data.objects.remove(o)
    hubs = [h for h in hubs if h[2] > 0.5]
    front, rear = [h for h in hubs if h[1] < 0], [h for h in hubs if h[1] > 0]
    mean = lambda a: sum(a) / len(a)
    size = max(h[2] for h in hubs) / 2
    shift = (mean([h[1] for h in front]) + mean([h[1] for h in rear])) / 2
    x = mean([abs(h[0]) for h in hubs])
    # колесо: середина в нуле, диск наружу (+x), радиус 0.352 — под общий размер игры
    if 'cap' in spec:  # знак марки на колпачке ступицы: снимаем и ставим гладкий колпачок
        every = np.concatenate([a for h in wheel.values() for a in h.p]).reshape(-1, 3)
        mid = (every.min(0) + every.max(0)) / 2
        box = [(tuple(mid - (1, spec['cap'], spec['cap'])), tuple(mid + (1, spec['cap'], spec['cap'])))]
        for h in wheel.values():
            h.p, h.n = np.concatenate(h.p), np.concatenate(h.n)
            good = ~tiny(h.p, box)
            h.p, h.n = [h.p[good]], [h.n[good]]
    parts = assemble(wheel, WHEEL)
    lo, hi = cars.bounds(parts)
    side = 1 if (lo.x + hi.x) > 0 else -1
    centre = (lo + hi) / 2
    fit = Matrix.Scale(0.352 * 2 / (hi.z - lo.z), 4) @ Matrix.Translation(-centre)
    if side < 0:
        fit = R180 @ fit
    for o in parts:
        o.data.transform(fit)
    PARTS.clear()
    PARTS.extend(parts)
    if 'cap' in spec:
        near = [v.co.x for o in parts for v in o.data.vertices if o.name.startswith('rim') and math.hypot(v.co.y, v.co.z) < 0.08]
        face = max(near)
        cars.spin('gloss', [(0, face + 0.002), (0.03, face + 0.0015), (0.036, face - 0.004), (0.037, face - 0.03)], 20)
    cars.finish(f'wheel_{name}')
    # кузов: середина между осями в нуле
    for heap in whole.values():
        for a in heap.p:
            a[:, :, 1] -= shift
    parts = assemble(whole, {**SHARE, **spec.get('share', {})}, True)
    PARTS.extend(parts)
    v = [triangles(o) for o in parts if o.name.split('.')[0] not in INSIDE]
    n = np.cumsum([0] + [len(a) for a, _ in v])
    tree = BVHTree.FromPolygons(np.concatenate([a for a, _ in v]).tolist(), np.concatenate([t + k for (_, t), k in zip(v, n)]).tolist())
    for back, z in zip((False, True), spec['plates']):
        s = 1 if back else -1
        ys = [h[0].y for q in (-0.24, 0, 0.24) for d in (-0.05, 0, 0.05) if (h := tree.ray_cast(Vector((q, s * 4, z + d)), Vector((0, -s, 0))))[0]]
        cars.plate_box(max(ys, key=lambda y: y * s), z, back)
    lo, hi = cars.bounds(PARTS)
    print(f"FIT {name}: x {x:.3f} front {-(mean([h[1] for h in front]) - shift):.3f} rear {-(mean([h[1] for h in rear]) - shift):.3f} wheel {size / 0.352:.3f} nose {-lo.y:.2f} tail {-hi.y:.2f} height {hi.z:.2f} wide {hi.x:.2f}", flush=True)
    for m in ('headlight', 'taillight', 'indicator_l', 'reverse_light'):
        mine = [o for o in PARTS if o.name.split('.')[0] == m]
        if mine:
            a, b = cars.bounds(mine)
            print('  ', m, 'x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f' % (a.x, b.x, a.y, b.y, a.z, b.z))
    # упрощённая копия для потока машин: без салона
    keep = PARTS[:]
    PARTS[:] = [o for o in keep if o.name.split('.')[0] not in (*INSIDE[:3], 'lens')]
    low = cars.join_copy()
    PARTS[:] = keep
    cars.lighter(low, f'car_{name}', 6800, False)
    smooth(low, whole, 0.6)
    cars.shade(low, 24)
    cars.finish(f'car_{name}')
    return x, mean([h[1] for h in front]) - shift, mean([h[1] for h in rear]) - shift, size / 0.352


def shot(name, folder, fit, low=False):
    """Снимки для проверки: нос, корма, борт, крупно решётка."""
    scene = bpy.context.scene
    x, front, rear, size = fit
    seen = [bpy.data.objects[f"car_{name}{'_lo' if low else ''}"]]
    for s in (1, -1):
        for y in (front, rear):
            o = bpy.data.objects[f'wheel_{name}'].copy()
            scene.collection.objects.link(o)
            o.matrix_world = Matrix.Translation((s * x, y, 0.352 * size)) @ Matrix.Rotation(0 if s > 0 else math.pi, 4, 'Z') @ Matrix.Scale(size, 4)
            seen.append(o)
    for o in scene.objects:
        o.hide_render = o not in seen
    world = scene.world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.82, 0.95, 1)
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy = 3
    sun.rotation_euler = (0.8, 0.3, 0.4)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    for o in (sun, cam):
        scene.collection.objects.link(o)
    scene.camera = cam
    MATS['car_glass'].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 1 if low else 0.45
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 14
    scene.cycles.use_denoising = False
    scene.render.threads_mode, scene.render.threads = 'FIXED', 2
    scene.render.resolution_x, scene.render.resolution_y = 800, 470
    scene.view_settings.view_transform = 'Standard'
    for i, (eye, at, lens) in enumerate((((5.2, -7.6, 2.0), (0, 0, 0.75), 55), ((-5.2, 7.6, 2.2), (0, 0, 0.75), 55), ((2.6, front - 1.2, 0.7), (x, front, 0.35), 62), ((0.9, -6.5, 1.1), (0, -2, 0.75), 72), ((-0.9, 6.5, 1.3), (0, 2, 0.8), 72))):
        cam.data.lens = lens
        cam.location = eye
        cam.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(Path(folder) / f"{name}{'-lo' if low else ''}-{i}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    arg = sys.argv[1:]
    value = lambda key: arg[arg.index(key) + 1] if key in arg else None
    out = Path(value('--out') or cars.OUT)
    for name in [a for a in arg if a in CARS]:
        fit = build(name, arg[0])
        cars.save(out / f'{name}.glb', [f'car_{name}', f'wheel_{name}'])
        cars.save(out / f'flow-{name}.glb', [f'car_{name}_lo'])
        if value('--shot'):
            shot(name, value('--shot'), fit, '--low' in arg)
