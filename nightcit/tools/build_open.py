"""Машины NightCit из открытых моделей. Запуск: python tools/build_open.py папка_с_glb имя… [--out папка] [--shot папка] (нужен bpy).
Исходники — модели с лицензией CC BY 4.0, распакованные из meshopt и Draco (авторы и ссылки — в README.md), разметка — в open_cars.py.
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
from open_cars import CARS as WILD

mat('leather_tan', (176, 122, 74), 0.5)
R90, R180 = Matrix.Rotation(math.pi / 2, 4, 'Z'), Matrix.Rotation(math.pi, 4, 'Z')
SIDE = lambda c: 'indicator_l' if c.x > 0 else 'indicator_r'


# ---------- правила: какая грань каким материалом игры становится (None — грань не нужна) ----------
# o — имя детали, m — материал автора, c — середина грани (нос смотрит в −y, левый борт в +x), t — цвет картинки в этом месте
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


# turn — поворот модели носом в −y; wheel — какое колесо берём; skip — детали, которые не нужны целиком;
# plates — высота номера спереди и сзади; drop — коробки, внутри которых удаляем мелкие детали (знаки марок)
CARS = {
    'qulan': dict(file='ford-focus-sedan', rule=sedan, turn=R180, wheel='wheel.002_', wheels='wheel', skip=('Object.006_black',), drop={'pered': [((-0.13, -3, 0.6), (0.13, -1.7, 0.86))], 'Object.001_black': [((-0.13, 1.9, 0.98), (0.13, 3, 1.13))], 'Object.001_Salon': [((-0.13, 1.9, 0.98), (0.13, 3, 1.13)), ((0.3, 1.9, 0.93), (0.75, 3, 1.13)), ((-0.75, 1.9, 0.93), (-0.3, 3, 1.13))]}, cap=0.05, split={'zad_far': (0.81, 0.875)}, plates=(0.49, 0.86)),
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


def unseen(parts, rays=26, keep=()):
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
        open_, back = set(), []
        for f in bm.faces:
            p = f.calc_center_median() + f.normal * 0.002
            if any(d.dot(f.normal) > 0.05 and tree.ray_cast(p, d)[0] is None for d in dirs):
                open_.update(f.verts)
            elif any(d.dot(f.normal) < -0.05 and tree.ray_cast(f.calc_center_median() - f.normal * 0.002, d)[0] is None for d in dirs):
                open_.update(f.verts)
                back.append(f)  # автор нарисовал грань наизнанку
        bmesh.ops.reverse_faces(bm, faces=back)
        gone = [f for f in bm.faces if not any(v in open_ for v in f.verts)] if o.name.split('.')[0] not in keep else []
        bmesh.ops.delete(bm, geom=gone, context='FACES')
        bm.to_mesh(o.data)
        bm.free()


def one_skin(o, gap=0.035):
    """У автора две обшивки в паре миллиметров друг от друга: внутреннюю убираем, иначе она проступает пятнами."""
    v, t = triangles(o)
    tree = BVHTree.FromPolygons(v.tolist(), t.tolist())
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    gone = []
    for f in bm.faces:
        a, b, c = (q.co for q in f.verts)
        out = Vector((f.calc_center_median().x * 1.2, f.calc_center_median().y * 0.5, f.calc_center_median().z - 0.6))
        n = f.normal if f.normal.dot(out) > 0 else -f.normal
        mid = (a + b + c) / 3
        if sum(tree.ray_cast(p + n * 0.0006, n, gap)[0] is not None for p in (mid, mid.lerp(a, 0.7), mid.lerp(b, 0.7), mid.lerp(c, 0.7))) >= 3:
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    # левый борт у автора мятый: повторяем правый
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_outer=True, dist=0.0005)
    twin = bmesh.ops.duplicate(bm, geom=[*bm.verts, *bm.edges, *bm.faces])['geom']
    bmesh.ops.scale(bm, vec=(-1, 1, 1), verts=[q for q in twin if isinstance(q, bmesh.types.BMVert)])
    bmesh.ops.reverse_faces(bm, faces=[q for q in twin if isinstance(q, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


SHARES = {'paint': 9999, 'plastic': 1100, 'under': 450, 'gloss': 750, 'chrome': 650, 'satin': 200, 'car_glass': 320, 'headlight': 200, 'taillight': 200, 'red_glass': 150, 'reverse_light': 110, 'indicator_l': 130, 'indicator_r': 130}


def thrift(low, faces, weld=0.0012):
    """Упрощение для потока по кускам: иначе мелкая решётка съедает треугольники у кузова и стёкол."""
    names, pieces, count = [m.name.split('.')[0] for m in low.data.materials], [], {}
    lo, hi = cars.bounds([low])
    bm = bmesh.new()  # стекло поверх фар в потоке глухое: без него видно саму фару
    bm.from_mesh(low.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] == 'car_glass' and (c := f.calc_center_median()).z < hi.z * 0.62 and abs(c.y) > 1.3], context='FACES')
    bm.to_mesh(low.data)
    bm.free()
    low.data.calc_loop_triangles()
    for t in low.data.loop_triangles:
        count[t.material_index] = count.get(t.material_index, 0) + 1
    want = {i: min(n, SHARES.get(names[i], n if names[i].startswith('plate') else 150)) for i, n in count.items() if names[i] != 'paint'}
    want.update({i: min(n, max(2600, faces - sum(want.values()))) for i, n in count.items() if names[i] == 'paint'})
    for i, n in count.items():
        o = low.copy()
        o.data = low.data.copy()
        bpy.context.collection.objects.link(o)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != i], context='FACES')
        if want[i] < n:  # россыпь треугольников сначала сшиваем: по несшитому упрощение рвёт кузов в клочья
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld if names[i] == 'paint' else 0.0012)
            bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0004)
        bm.to_mesh(o.data)
        bm.free()
        o.data.calc_loop_triangles()
        n = len(o.data.loop_triangles)
        if want[i] < n:
            m = o.modifiers.new('d', 'DECIMATE')
            m.ratio = want[i] / n
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='d')
            if names[i] in ('under', 'plastic', 'gloss'):  # днище после упрощения выпускает шипы наружу и к земле
                bm = bmesh.new()
                bm.from_mesh(o.data)
                out = [f for f in bm.faces if any(not (lo.x < v.co.x < hi.x and lo.y < v.co.y < hi.y and v.co.z > lo.z) for v in f.verts) or names[i] == 'under' and (min(v.co.z for v in f.verts) < 0.17 or max(e.calc_length() for e in f.edges) > 1.6)]
                bmesh.ops.delete(bm, geom=out, context='FACES')
                bm.to_mesh(o.data)
                bm.free()
        if names[i].startswith('plate'):  # рамка номера после упрощения чуть вспухает: номер — перед ней
            o.data.transform(Matrix.Translation((0, -0.006 if names[i] == 'plate_f' else 0.006, 0)))
        pieces.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in pieces:
        o.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    bpy.data.objects.remove(low)
    return pieces[0]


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
            m = m.normalized() if m.length > 1e-6 else f.normal
            out[li] = m if m.dot(f.normal) > 0.45 else -m if m.dot(f.normal) < -0.45 else f.normal.copy()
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


def assemble(heaps, share, cull=False, weld=0.0004, keep=()):
    parts = []
    for name, heap in heaps.items():
        heap.close()
        o = solid(heap.p, name, weld if name == 'paint' else 0.0004)
        if name in keep:
            one_skin(o)
        thin(o, max(4000, share.get(name, 400) * 4))
        parts.append(o)
    if cull:
        unseen(parts, keep=keep)
    for o in parts[:]:
        name = o.name.split('.')[0]
        thin(o, share.get(name, 400))
        if len(o.data.polygons):
            if name in keep:  # у грубой модели авторские нормали рвут блики: считаем свои по форме
                bpy.ops.object.select_all(action='DESELECT')
                o.select_set(True)
                bpy.context.view_layer.objects.active = o
                bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
                m = o.modifiers.new('n', 'WEIGHTED_NORMAL')
                m.keep_sharp = True
                bpy.ops.object.modifier_apply(modifier='n')
            else:
                smooth(o, heaps)
            o.data.validate(clean_customdata=False)
        else:
            parts.remove(o)
            bpy.data.objects.remove(o)
    return parts


def pixels(material):
    picture = next((x.image for x in material.node_tree.nodes if x.type == 'TEX_IMAGE' and x.image and any(l.to_node.type != 'NORMAL_MAP' for l in x.outputs[0].links)), None) if material and material.node_tree else None
    if not picture:
        return None
    w, h = picture.size
    return np.array(picture.pixels[:], 'f').reshape(h, w, -1)[:, :, :3]


def loose(spec, folder):
    """Вся модель россыпью: (деталь, материал, вершины, нормали, цвет граней, развёртка) в метрах, нос в −y, колёса на земле."""
    path, got = Path(folder) / spec['file'], []
    if path.suffix == '.npz':
        z = np.load(path)
        p = z['v'][z['f']]
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        n = np.repeat((n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12))[:, None], 3, 1)
        for i, title in enumerate(z['mn']):
            mine = z['m'] == i
            if mine.any():
                got.append(['', str(title), p[mine], round_normals(p[mine], n[mine]), z['tc'][mine], None])
    else:
        was = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        bpy.context.view_layer.update()
        came = [o for o in bpy.context.scene.objects if o not in was]
        for o in came:
            me = o.data
            if o.type != 'MESH' or not len(me.polygons) or abs(o.matrix_world.determinant()) < 1e-12 or o.name.startswith(spec.get('skip', ('\0',))):
                continue
            me.calc_loop_triangles()
            grab = lambda src, key, size, kind='f': (lambda a: (src.foreach_get(key, a), a)[1])(np.empty(len(src) * size, 'f' if kind == 'f' else 'i')).reshape(-1, size)
            co, tri, loops = grab(me.vertices, 'co', 3), grab(me.loop_triangles, 'vertices', 3, 'i'), grab(me.loop_triangles, 'loops', 3, 'i')
            slot, nor, m = grab(me.loop_triangles, 'material_index', 1, 'i')[:, 0], grab(me.corner_normals, 'vector', 3), np.array(o.matrix_world)
            nor = nor @ np.linalg.inv(m[:3, :3])
            nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
            p, n = (co @ m[:3, :3].T + m[:3, 3])[tri], nor[loops]
            if np.linalg.det(m[:3, :3]) < 0:
                p, n = p[:, ::-1], n[:, ::-1]
            paint = np.concatenate([grab(me.attributes[k].data, 'color' if 'COLOR' in me.attributes[k].data_type else 'value', 4) for k in ('_TINT', '_PBR')], 1)[tri[:, 0]] if '_TINT' in me.attributes else None
            corners = grab(me.uv_layers[0].data, 'uv', 2)[loops] if me.uv_layers else None
            uv = corners.mean(1) if me.uv_layers else None
            for k, material in enumerate(me.materials or [None]):
                mine = slot == k
                if not mine.any():
                    continue
                color = paint[mine] if paint is not None else np.ones((mine.sum(), 3))
                image = pixels(material) if uv is not None and paint is None else None
                if image is not None:
                    q = uv[mine]
                    color = image[(np.mod(q[:, 1], 1) * (image.shape[0] - 1)).astype(int), (np.mod(q[:, 0], 1) * (image.shape[1] - 1)).astype(int)]
                got.append([o.name, material.name if material else '', p[mine], n[mine], color, corners[mine] if uv is not None else None])
        for o in came:
            bpy.data.objects.remove(o)
    r = np.array(spec['turn'])[:3, :3]
    for g in got:
        g[2], g[3] = g[2] @ r.T, g[3] @ r.T
    every = np.concatenate([g[2].reshape(-1, 3) for g in got])
    lo, hi = every.min(0), every.max(0)
    k = spec['length'] / (hi[1] - lo[1])
    for g in got:
        g[2] = (g[2] - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * k + [0, 0, spec.get('lift', 0)]
    if 'tall' in spec:  # крыша выше, чем у донора: от этой высоты и вверх
        for g in got:
            g[2][:, :, 2] += np.maximum(0, g[2][:, :, 2] - spec['tall'][0]) * (spec['tall'][1] - 1)
    if spec.get('twin'):  # борта у автора разные: оставляем целый, второй — его зеркало
        for g in got:
            good = one_side(g[2], g[3])
            g[2], g[3], g[4] = g[2][good], g[3][good], g[4][good]
            p, n, color = [], [], []
            whole = g[2][:, :, 0].min(1) >= 0
            part = ~whole & (g[2][:, :, 0].max(1) > 0)
            if part.any():
                q, k = slab(g[2][part], g[3][part], 0, 0)
                mine = q[:, :, 0].mean(1) > 0
                p, n, color = [q[mine]], [k[mine]], [np.repeat(g[4][part][:1], mine.sum(), 0)]
            p, n, color = np.concatenate([g[2][whole], *p]), np.concatenate([g[3][whole], *n]), np.concatenate([g[4][whole], *color])
            g[2], g[3] = (np.concatenate([a, a[:, ::-1] * (-1, 1, 1)]) for a in (p, n))
            g[4], g[5] = np.concatenate([color, color]), None
    if 'inner' in spec:  # у автора кузов без сидений: берём их из другой открытой модели
        file, title, size, at = spec['inner']
        for g in loose(dict(file=file, turn=spec['turn'], length=spec['length']), folder):
            if g[1] == title:
                g[1], g[2] = 'inner', g[2] * size + at
                got.append(g)
    return got


def round_normals(p, n, near=0.72):
    """У модели нет своих нормалей: сглаживаем всё, что гнётся плавно."""
    _, back = np.unique(np.round(p.reshape(-1, 3) / 0.0005).astype(np.int64), axis=0, return_inverse=True)
    flat = n.reshape(-1, 3)
    order = np.argsort(back.ravel(), kind='stable')
    out = flat.copy()
    for group in np.split(order, np.nonzero(np.diff(back.ravel()[order]))[0] + 1):
        a = flat[group]
        s = (a @ a.T > near).astype('f') @ a
        out[group] = s / (np.linalg.norm(s, axis=1, keepdims=True) + 1e-12)
    return out.reshape(n.shape)


def slab(p, n, axis, at):
    """Разрез по плоскости, как slice_, но по любой оси."""
    turn = [(axis + 1) % 3, (axis + 2) % 3, axis]
    a, b, _ = slice_(p[:, :, turn], n[:, :, turn], np.zeros((len(p), 3, 2)), at)
    back = np.argsort(turn)
    return a[:, :, back], b[:, :, back]


def outside(p, n, long):
    """Чёрный пластик снаружи (решётка, пороги) — не салон: внутри салона грани облегчаются сильнее."""
    c = p.mean(1)
    out = (abs(c[:, 1]) > long * 0.36) | (abs(c[:, 0]) > 0.78) | (c[:, 2] < 0.34)
    return [(m, p[k], n[k]) for m, k in (('plastic', out), ('cabin', ~out)) if k.any()]


def carve(m, p, n, box, new):
    """Вырезаем из материала коробку (|x|, y, z) с ровными краями: так в фаре появляются поворотник, стоп и задний ход."""
    done = []
    for s in (1, -1) if box[0][0] >= 0 else (1,):
        a, b = np.array(box[0]), np.array(box[1])
        if s < 0:
            a[0], b[0] = -b[0], -a[0]
        near = (p.max(1) > a).all(1) & (p.min(1) < b).all(1)
        rest, q, k = (p[~near], n[~near]), p[near], n[near]
        if near.any():
            for axis in range(3):
                for at in (a[axis], b[axis]):
                    if abs(at) < 2.6:
                        q, k = slab(q, k, axis, at)
            c = q.mean(1)
            mine = ((c > a) & (c < b)).all(1)
            name = (SIDE(Vector((s, 0, 0))) if new == 'turn' else new)
            if name and mine.any():
                done.append((name, q[mine], k[mine]))
            p, n = np.concatenate([rest[0], q[~mine]]), np.concatenate([rest[1], k[~mine]])
    return done + ([(m, p, n)] if len(p) else [])


def one_side(p, n):
    """Лист с двух сторон одной сеткой: остаётся сторона, которая смотрит наружу, иначе на кузове тёмные пятна."""
    a, b, c = p[:, 0], p[:, 1], p[:, 2]
    out = (np.cross(b - a, c - a) * ((a + b + c) / 3 * (1.2, 0.5, 1) - (0, 0, 0.6))).sum(1)
    way = np.argsort(-out, kind='stable')
    key = np.sort((np.round(p[way] / 0.0004).astype(np.int64) * (1, 20011, 400000009)).sum(2), 1)
    good = np.sort(way[np.unique(key, axis=0, return_index=True)[1]])
    return good


def sort_out(spec, folder):
    """Раскладываем россыпь по материалам игры: кузов, переднее левое колесо и места ступиц."""
    names = sorted(spec['names'], key=len, reverse=True)
    pile = []
    for o, title, p, n, color, _ in loose(spec, folder):
        title = title.removeprefix(spec.get('prefix', ''))
        key = next((k for k in names if title.startswith(k)), None)
        if key is None:
            print('   НЕТ ПРАВИЛА', repr(title), len(p))
            continue
        rule = spec['names'][key]
        if rule is None:
            continue
        got = np.array([rule] * len(p) if isinstance(rule, str) else [rule(o, Vector(c), t) or '' for c, t in zip(p.mean(1).tolist(), color.tolist())])
        for one in set(got.tolist()) - {''}:
            mine = np.nonzero(got == one)[0]
            mine = mine[one_side(p[mine], n[mine])]
            pile.append((one, p[mine], n[mine]))
    long = spec['length']
    pile = [piece for m, p, n in pile for piece in (outside(p, n, long) if m == 'cabin' else [(m, p, n)])]
    for want, box, new in spec.get('zones', ()):
        pile = [piece for m, p, n in pile for piece in (carve(m, p, n, box, new) if (m in want.split() or want == '*' and m not in ('paint', 'lens', 'red_glass', 'car_glass')) else [(m, p, n)])]
    # стекло над фарами и фонарями — прозрачное, а не тонированное, как окна
    roof = max(p[:, :, 2].max() for m, p, _ in pile if m == 'car_glass')
    pile = [piece for m, p, n in pile for piece in (lambda low: [('lens', p[low], n[low]), (m, p[~low], n[~low])] if low.any() else [(m, p, n)])((p[:, :, 2].mean(1) < roof * 0.62) & (abs(p[:, :, 1].mean(1)) > 1.3) if m == 'car_glass' else np.zeros(len(p), bool))]
    rubber = None if 'hubs' in spec else np.concatenate([p for m, p, _ in pile if m == 'tyre'])
    hubs = [(sx * x, y, r, r, 0.11) for x, front, rear, r in [spec['hubs']] for sx in (1, -1) for y in (front, rear)] if rubber is None else []  # кузов без колёс: места ступиц заданы
    for sx in (1, -1) if rubber is not None else ():
        for sy in (-1, 1):
            q = rubber[(rubber[:, :, 0].mean(1) * sx > 0) & (rubber[:, :, 1].mean(1) * sy > 0)].reshape(-1, 3)
            lo, hi = q.min(0), q.max(0)
            hubs.append(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, max(hi[2] - lo[2], hi[1] - lo[1]) / 2, (hi[0] - lo[0]) / 2))
    whole, wheel = {}, {}
    for m, p, n in pile:
        free = np.ones(len(p), bool)
        for i, (x, y, z, r, w) in enumerate(hubs):
            mine = (np.hypot(p[:, :, 1] - y, p[:, :, 2] - z) < r + 0.003).all(1) & (abs(p[:, :, 0] - x) < w + 0.03).all(1)
            free &= ~mine
            to = {'tyre': 'tyre', 'rim_dark': 'rim_dark', 'disc': 'disc', 'gloss': 'rim_dark', 'plastic': 'rim_dark', 'chrome': 'rim', 'rim': 'rim', 'satin': 'rim'}.get(m)
            if i == 0 and to and mine.any():
                wheel.setdefault(to, Heap())
                wheel[to].p.append(p[mine])
                wheel[to].n.append(n[mine])
        if spec.get('badges') and m in ('paint', 'chrome', 'gloss', 'plastic', 'satin', 'cabin', 'under', 'leather') and free.any():
            free[free] &= ~tiny(p[free], [((-b[0], a[1], a[2]), (b[0], b[1], b[2])) if a[0] == 0 else s for a, b in spec['badges'] for s in ([(a, b)] if a[0] == 0 else [(a, b), ((-b[0], *a[1:]), (-a[0], *b[1:]))])])
        if free.any() and m != 'tyre':
            whole.setdefault(m, Heap())
            whole[m].p.append(p[free])
            whole[m].n.append(n[free])
    return whole, wheel, hubs


def build(name, folder):
    if name in WILD:
        spec = WILD[name]
        whole, wheel, four = sort_out(spec, folder)
        return finish_car(name, spec, whole, wheel, [(x, y, r * 2) for x, y, _, r, _ in four])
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
    return finish_car(name, spec, whole, wheel, [h for h in hubs if h[2] > 0.5])


def make_wheel(name, spec, wheel):
    """Колесо: середина в нуле, диск наружу (+x), радиус 0.352 — под общий размер игры."""
    if 'cap' in spec:  # знак марки на колпачке ступицы: снимаем и ставим гладкий колпачок
        every = np.concatenate([a for h in wheel.values() for a in h.p]).reshape(-1, 3)
        mid = (every.min(0) + every.max(0)) / 2
        box = [(tuple(mid - (1, spec['cap'], spec['cap'])), tuple(mid + (1, spec['cap'], spec['cap'])))]
        for h in wheel.values():
            h.p, h.n = np.concatenate(h.p), np.concatenate(h.n)
            good = ~tiny(h.p, box)
            h.p, h.n = [h.p[good]], [h.n[good]]
    rubber = wheel.pop('tyre') if spec.get('lathe') else None  # рваный протектор из тысяч кусков: шину точим заново по размерам авторской
    if rubber:
        q, w = np.concatenate(rubber.p).reshape(-1, 3), np.concatenate([a for h in wheel.values() for a in h.p]).reshape(-1, 3)
        disc = np.concatenate(wheel['rim'].p).reshape(-1, 3)
        mid = (disc.min(0) + disc.max(0)) / 2
        far = lambda a: np.hypot(a[:, 1] - mid[1], a[:, 2] - mid[2])
        big, (left, right) = np.percentile(far(q), 98), np.percentile(q[:, 0], (2, 98))  # одиночные куски мимо шины не в счёт
        mid[0] = (left + right) / 2
        small, wide = np.percentile(far(disc), 99.5) / big * 0.352, (right - left) / 2 / big * 0.352
        print('LATHE', name, 'диск', round(small, 3), 'ширина', round(wide * 2, 3), flush=True)
        for h in wheel.values():
            h.p = [(a - mid) for a in h.p]
    parts = assemble(wheel, WHEEL)
    lo, hi = cars.bounds(parts)
    side = 1 if (lo.x + hi.x) > 0 else -1
    centre = (lo + hi) / 2
    fit = Matrix.Scale(0.352 * 2 / (hi.z - lo.z), 4) @ Matrix.Translation(-centre)
    if rubber:
        fit = Matrix.Scale(0.352 / big, 4)
        side = 1  # берём левое переднее колесо
    if side < 0:
        fit = R180 @ fit
    for o in parts:
        o.data.transform(fit)
    PARTS.clear()
    PARTS.extend(parts)
    if rubber:
        a, w = small - 0.004, wide
        cars.spin('tyre', [(a - 0.008, -w * 0.8), (a + 0.008, -w * 0.94), (a + 0.036, -w), (0.322, -w * 0.975), (0.341, -w * 0.87), (0.3495, -w * 0.71), (0.352, -w * 0.42), (0.352, w * 0.42), (0.3495, w * 0.71), (0.341, w * 0.87), (0.322, w * 0.975), (a + 0.036, w), (a + 0.008, w * 0.94), (a - 0.008, w * 0.8)], 52)
    if 'cap' in spec:
        k = spec.get('button', 0.037) / 0.037
        near = [v.co.x for o in parts for v in o.data.vertices if o.name.startswith('rim') and math.hypot(v.co.y, v.co.z) < 0.08 * max(1, k / 1.9)]
        face = max(near)
        cars.spin('rim' if k > 1 else 'gloss', [(0, face + 0.002), (0.037 * k - 0.007, face + 0.0015), (0.037 * k - 0.001, face - 0.004), (0.037 * k, face - 0.03)], 20 if k == 1 else 32)
    cars.finish(f'wheel_{name}')


def dome(material, y, z, wide, tall, s, seg=20):
    """Выпуклая овальная накладка на нос (s = −1) или корму."""
    bm = bmesh.new()
    rings = [[bm.verts.new((math.cos(a) * wide * r, y + s * h, z + math.sin(a) * tall * r)) for a in (i / seg * 2 * math.pi for i in range(seg))] for r, h in ((1, -0.03), (1, 0.001), (0.94, 0.006), (0.6, 0.0095))]
    top = bm.verts.new((0, y + s * 0.011, z))
    for a, b in zip(rings, rings[1:] + [None]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i])[::-s] if b else (a[i], a[j], top)[::-s])
    return cars.obj_from(bm, material)


def backing(at, low, top, material='under'):
    """Тёмная стенка за сквозной решёткой, чтобы сквозь нос не было видно дорогу. at — [(x, y), …] от середины к борту."""
    bm = bmesh.new()
    line = [(-x, y) for x, y in reversed(at) if x] + list(at)
    a, b = ([bm.verts.new((x, y, z)) for x, y in line] for z in (low, top))
    for i in range(len(line) - 1):
        bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    return cars.obj_from(bm, material)


def finish_car(name, spec, whole, wheel, hubs):
    front, rear = [h for h in hubs if h[1] < 0], [h for h in hubs if h[1] > 0]
    mean = lambda a: sum(a) / len(a)
    size = max(h[2] for h in hubs) / 2
    shift = (mean([h[1] for h in front]) + mean([h[1] for h in rear])) / 2
    x = mean([abs(h[0]) for h in hubs])
    # колесо: середина в нуле, диск наружу (+x), радиус 0.352 — под общий размер игры
    if 'alloy' in spec:
        cars.wheel(f'wheel_{name}', *spec['alloy'], **spec.get('alloy_more', {}))
    else:
        make_wheel(name, spec, wheel)
    # кузов: середина между осями в нуле
    for heap in whole.values():
        for a in heap.p:
            a[:, :, 1] -= shift
    parts = assemble(whole, {**SHARE, **spec.get('share', {})}, True, spec.get('stitch', 0.0004), ('paint',) if spec.get('whole') else ())
    PARTS.extend(parts)
    v = [triangles(o) for o in parts if o.name.split('.')[0] not in INSIDE]
    n = np.cumsum([0] + [len(a) for a, _ in v])
    tree = BVHTree.FromPolygons(np.concatenate([a for a, _ in v]).tolist(), np.concatenate([t + k for (_, t), k in zip(v, n)]).tolist())
    stand = spec['restyle'](tree) if 'restyle' in spec and spec.get('late') else None
    for back, z in zip((False, True), spec['plates']):
        if stand:
            cars.plate_box(stand[back], z, back)
            continue
        s = 1 if back else -1
        ys = [h[0].y for q in (-0.24, -0.12, 0, 0.12, 0.24) for d in (-0.05, 0, 0.05) if (h := tree.ray_cast(Vector((q, s * 4, z + d)), Vector((0, -s, 0))))[0]]
        cars.plate_box(spec['plate_y'] if s < 0 and 'plate_y' in spec else max(ys, key=lambda y: y * s, default=s * 2), z, back)
    if 'restyle' in spec and not stand:
        spec['restyle'](tree)
    for s, z, wide, tall, material in spec.get('blank', ()):  # на месте знака марки — гладкая накладка
        ys = [h[0].y for q in (-wide * 0.7, 0, wide * 0.7) for d in (-tall * 0.6, 0, tall * 0.6) if (h := tree.ray_cast(Vector((q, s * 4, z + d)), Vector((0, -s, 0))))[0]]
        PARTS.append(dome(material, max(ys, key=lambda y: y * s), z, wide, tall, s))
    if 'behind' in spec:
        PARTS.append(backing(*spec['behind']))
    lo, hi = cars.bounds(PARTS)
    print(f"FIT {name}: x {x:.3f} front {-(mean([h[1] for h in front]) - shift):.3f} rear {-(mean([h[1] for h in rear]) - shift):.3f} wheel {size / 0.352:.3f} nose {-lo.y:.2f} tail {-hi.y:.2f} height {hi.z:.2f} wide {hi.x:.2f}", flush=True)
    for m in ('headlight', 'taillight', 'indicator_l', 'indicator_r', 'reverse_light', 'mirror'):
        mine = [o for o in PARTS if o.name.split('.')[0] == m]
        if mine:
            a, b = cars.bounds(mine)
            print('  ', m, 'x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f' % (a.x, b.x, a.y, b.y, a.z, b.z))
    # упрощённая копия для потока машин: без салона
    keep = PARTS[:]
    PARTS[:] = [o for o in keep if o.name.split('.')[0] not in (*INSIDE[:3], 'lens')]
    low = cars.join_copy()
    PARTS[:] = keep
    low = thrift(low, spec.get('flow', 6800), spec.get('weld', 0.0012))
    cars.lighter(low, f'car_{name}', 1e9, False)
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
    for name in [a for a in arg if a in CARS or a in WILD]:
        fit = build(name, arg[0])
        cars.save(out / f'{name}.glb', [f'car_{name}', f'wheel_{name}'])
        cars.save(out / f'flow-{name}.glb', [f'car_{name}_lo'])
        if value('--shot'):
            shot(name, value('--shot'), fit, '--low' in arg)
