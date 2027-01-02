"""Верховая лошадь, мотоцикл и вертолёт.
python tools/build_mounts.py папка horse=bay-horse.glb moto=motorbike.glb [heli]
Лошадь — «Bay Horse» (vinish.dev, CC BY 4.0), сбруя и седло свои, с казахским узором; мотоцикл — «Motorcycle» (eriklys, CC BY 4.0), надписи сняты;
вертолёт построен здесь. Модели смотрят в -Y Blender, то есть в +Z игры."""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit3d  # noqa: E402 — чистит сцену
from kit3d import MATS, PARTS, ball, horns, lathe, mat, rbox, spline, tube  # noqa: E402

OUT = sys.argv[1]
WHAT = dict(a.split('=') if '=' in a else (a, '') for a in sys.argv[2:])


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    PARTS.clear()


def smaller(size):
    for img in bpy.data.images:
        if img.size[0] > size:
            img.scale(size, size)


def save(name, objects, anim=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', use_selection=True, export_apply=not anim, export_animations=anim, export_yup=True, export_image_format='AUTO',
                              **({'export_animation_mode': 'ACTIONS', 'export_force_sampling': True} if anim else {}))
    print('готово', name, sum(len(o.data.polygons) for o in objects if o.type == 'MESH'))


def thin(o, share):
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = share
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
        bpy.ops.object.modifier_move_to_index(modifier='d', index=0)
        bpy.ops.object.modifier_apply(modifier='d')


# ---------- лошадь ----------
def horse(path):
    clean()
    bpy.ops.import_scene.gltf(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and 'Body' in o.name)
    for o in list(bpy.data.objects):
        if o not in (arm, body):
            bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a.name == 'Graze':
            bpy.data.actions.remove(a)
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    thin(body, 0.17)
    bpy.context.view_layer.update()
    me = body.data
    world = body.matrix_world
    pts = [world @ v.co for v in me.vertices]
    coat = [i for i, m in enumerate(me.materials) if m.name.startswith('Coat')]
    faces = [tuple(p.vertices) for p in me.polygons if p.material_index in coat]
    tree = BVHTree.FromPolygons(pts, faces)
    on = {v for f in faces for v in f}
    kd = KDTree(len(on))
    for i in on:
        kd.insert(pts[i], i)
    kd.balance()
    names = [g.name for g in body.vertex_groups]
    for name, c, r, mt in (('tack_red', (126, 22, 30), 0.85, 0), ('tack_gold', (214, 168, 74), 0.38, 0.9), ('tack_leather', (70, 38, 20), 0.55, 0), ('tack_silver', (205, 208, 214), 0.28, 1.0), ('tack_felt', (226, 214, 190), 0.95, 0)):
        mat(name, c, r, mt)

    def top(y):
        hit = tree.ray_cast(Vector((0, y, 3)), Vector((0, 0, -1)))[0]
        return hit.z

    def skin_point(y, v, lift=0.0):
        """Точка на боку: v — угол от хребта (рад), влево больше нуля; lift — насколько выше шерсти."""
        zc = top(y) - 0.36
        d = Vector((math.sin(v), 0, math.cos(v)))
        hit, n, _, _ = tree.ray_cast(Vector((0, y, zc)) + d * 1.2, -d)
        if hit is None:
            hit, n = Vector((0, y, zc)) + d * 0.3, d
        return hit + d * lift

    made = []

    def tacked(verts, polys, material, hard=False):
        mesh = bpy.data.meshes.new('tack')
        mesh.from_pydata([tuple(v) for v in verts], [], polys)
        mesh.materials.append(MATS[material])
        for p in mesh.polygons:
            p.use_smooth = not hard
        o = bpy.data.objects.new('tack', mesh)
        bpy.context.collection.objects.link(o)
        made.append(o)
        return o

    def sheet(y0, y1, v0, v1, lift, material, ny=18, nv=36, edge=None, both=False):
        rows = []
        for i in range(ny + 1):
            y = y0 + (y1 - y0) * i / ny
            rows.append([skin_point(y, v0 + (v1 - v0) * j / nv, lift(y, v0 + (v1 - v0) * j / nv) if callable(lift) else lift) for j in range(nv + 1)])
        verts = [p for r in rows for p in r]
        w = nv + 1
        polys = [(a, a + 1, a + w + 1, a + w) for i in range(ny) for j in range(nv) for a in [i * w + j]]
        o = tacked(verts, polys, material)
        m = o.modifiers.new('s', 'SOLIDIFY')
        m.thickness, m.offset = 0.012, 1
        return o

    # чепрак: войлок, по нему красное поле с золотой каймой
    sheet(-0.40, 0.34, -1.72, 1.72, 0.012, 'tack_felt')
    sheet(-0.365, 0.305, -1.62, 1.62, 0.024, 'tack_red')
    for y0, y1 in ((-0.35, -0.328), (0.268, 0.29)):
        sheet(y0, y1, -1.58, 1.58, 0.033, 'tack_gold', 1, 40)
    for s in (-1, 1):
        sheet(-0.35, 0.29, s * 1.53, s * 1.58, 0.033, 'tack_gold', 18, 1)
    # қошқар мүйіз на боках
    for s in (-1, 1):
        for y0 in (-0.235, 0.18):
            for line in horns(0.19):
                path, n = spline([(a, b, 0) for a, b in line], 2), 0
                left, right = [], []
                for i, p in enumerate(path):
                    d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized() * 0.007
                    for bag, k in ((left, 1), (right, -1)):
                        bag.append(skin_point(y0 + p.x - d.y * k, s * (1.47 - (p.y + d.x * k) / 0.36), 0.04))
                m = len(left)
                tacked(left + right, [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)], 'tack_gold')

    # седло: высокая передняя лука, мягкое сиденье, низкая задняя
    def seat(y, v):
        k = (y + 0.24) / 0.44
        front, rear = max(0, 1 - k * 4.2) ** 1.6, max(0, (k - 0.72) / 0.28) ** 1.7
        side = max(0, math.cos(min(1.57, abs(v) * 1.35)))
        return 0.036 + 0.02 * side + front * 0.17 * max(0, 1 - abs(v) / 0.55) + rear * 0.10 * max(0, 1 - abs(v) / 0.9)
    sheet(-0.24, 0.20, -1.0, 1.0, seat, 'tack_leather', 26, 30)
    sheet(-0.13, 0.13, -0.62, 0.62, lambda y, v: seat(y, v) + 0.014 * max(0, 1 - (abs(v) / 0.62) ** 3) * max(0, 1 - (abs(y) / 0.13) ** 4), 'tack_red', 12, 16)
    PARTS.clear()
    crown = skin_point(-0.24, 0, seat(-0.24, 0) + 0.012)
    ball('tack_silver', 0.03, crown, (1, 0.8, 0.7), 2)
    # подпруга и ремни
    sheet(-0.20, -0.13, 1.5, 2.9, 0.014, 'tack_leather', 2, 20)
    sheet(-0.20, -0.13, -2.9, -1.5, 0.014, 'tack_leather', 2, 20)
    for s in (-1, 1):
        strap = [skin_point(-0.05, s * v, 0.05) for v in (0.75, 1.0, 1.25, 1.5)]
        foot = Vector((s * (abs(strap[-1].x) + 0.045), -0.10, strap[-1].z - 0.36))
        tube('tack_leather', [*strap, (strap[-1] + foot) / 2 + Vector((s * 0.01, 0, 0.02)), foot + Vector((0, 0, 0.13))], 0.011, 5, 4)
        for a in range(18):  # стремя
            t0, t1 = math.pi * (a / 9), math.pi * ((a + 1) / 9)
            ring = lambda t: foot + Vector((math.sin(t) * 0.066, 0, 0.066 + math.cos(t) * (0.07 if math.cos(t) > -0.5 else 0.05)))
            tube('tack_silver', [ring(t0), ring(t1)], 0.008, 6, 1)
        rbox('tack_silver', (0.12, 0.07, 0.012), foot + Vector((0, 0, 0.008)), 0.004, 1)
        print('стремя', [round(c, 3) for c in foot])
    print('сиденье', round(skin_point(0.02, 0, seat(0.02, 0)).z, 3), 'лука', [round(c, 3) for c in crown])

    # уздечка: ремни вокруг морды и за ушами
    bones = {b.name: arm.matrix_world @ b.head_local for b in arm.data.bones}
    poll, nose = bones['Head'] + Vector((0, 0, -0.02)), min((pts[i] for i in on), key=lambda p: p.y) + Vector((0, 0.05, 0))
    axis = (nose - poll).normalized()
    across = Vector((1, 0, 0))
    up = across.cross(axis).normalized()

    def loop(along, tilt, lift=0.008, n=26):
        c = poll + axis * along
        out = []
        for i in range(n + 1):
            t = 2 * math.pi * i / n
            d = (across * math.cos(t) + (up * math.cos(tilt) + axis * math.sin(tilt)) * math.sin(t)).normalized()
            hit, _, _, _ = tree.ray_cast(c + d * 0.6, -d)
            out.append((hit if hit is not None else c + d * 0.1) + d * lift)
        return out
    far = (nose - poll).length
    print('голова', [round(c, 2) for c in poll], [round(c, 2) for c in nose], round(far, 2))
    noseband, cheek = loop(far * 0.66, 0), loop(far * 0.10, 0.35)
    for ring_ in (noseband, cheek):
        tube('tack_leather', ring_, 0.0085, 5, 1)
    for s in (0, 13):
        a, b = noseband[s], cheek[s]
        side = [a]
        for k in (0.33, 0.66):
            c = poll + axis * (far * (0.66 - 0.56 * k))
            d = across * (1 if s == 0 else -1)
            hit, _, _, _ = tree.ray_cast(c + d * 0.6, -d)
            side.append((hit if hit is not None else a.lerp(b, k)) + d * 0.009)
        tube('tack_leather', [*side, b], 0.008, 5, 3)
        ball('tack_silver', 0.017, a, (0.6, 1, 1), 1)
        ball('tack_gold', 0.016, b, (0.6, 1, 1), 1)
        # поводья: от рта вдоль шеи к луке
        hand = Vector((0.07 * (1 if s == 0 else -1), -0.34, crown.z + 0.16))
        mid = []
        for k in (0.3, 0.55, 0.8):
            p = a.lerp(hand, k)
            hit, n, _, _ = tree.find_nearest(p)
            reach = Vector((p.x, 0, 0)).normalized() if abs(p.x) > 1e-3 else across
            q = tree.ray_cast(Vector((reach.x * 0.8, p.y, p.z)), -reach)[0]
            mid.append(Vector((reach.x * max(abs(p.x), abs(q.x) + 0.05 if q is not None else 0, 0.17), p.y, p.z)))
        tube('tack_leather', [a, *mid, hand], 0.0075, 5, 5)
        print('повод', [round(c, 3) for c in hand])
    made.extend(PARTS)
    bpy.ops.object.select_all(action='DESELECT')
    for o in made:
        o.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    tack = bpy.context.object
    tack.name = 'tack'
    # сбруя идёт за шкурой: веса ближайшей точки тела, а поводья, сиденье и стремена — ровные
    groups = {n: tack.vertex_groups.new(name=n) for n in names}
    for v in tack.data.vertices:
        p = tack.matrix_world @ v.co
        _, i, _ = kd.find(p)
        rigid = -0.42 < p.y < 0.36
        if rigid:
            groups['Spine'].add([v.index], 1, 'REPLACE')
            continue
        for g in me.vertices[i].groups:
            groups[names[g.group]].add([v.index], g.weight, 'REPLACE')
    tack.parent = arm
    tack.modifiers.new('a', 'ARMATURE').object = arm
    body.name = 'horse'
    arm.name = 'rig'
    arm.data.pose_position = 'POSE'
    smaller(256)
    for n in ('Spine', 'Hips'):
        print(n, [round(c, 3) for c in bones[n]])
    save('horse', [arm, body, tack], True)


# ---------- мотоцикл ----------
LOOKS = {'paint': ((196, 16, 20), 0.2, 0.15), 'black': ((20, 21, 23), 0.42, 0.1), 'rubber': ((24, 24, 26), 0.9, 0), 'steel': ((120, 124, 130), 0.34, 0.9), 'engine': ((74, 76, 80), 0.42, 0.85), 'spring': ((232, 150, 24), 0.4, 0.2),
         'leather': ((22, 22, 24), 0.62, 0), 'lamp': ((240, 240, 236), 0.15, 0), 'tail': ((190, 18, 16), 0.25, 0), 'amber': ((240, 120, 20), 0.3, 0), 'screen': ((36, 60, 84), 0.2, 0), 'mirror': ((190, 200, 210), 0.05, 1)}


SIZE = 0.84  # модель крупнее настоящего мотоцикла


def flat(objects):
    """Развёртка мотоцикла — ровные пятна цвета: переносим их в материалы, картинки не нужны."""
    for name, (c, rough, metal) in LOOKS.items():
        mat(name, c, rough, metal)
    slots = list(LOOKS)
    pixels = {}
    for o in objects:
        me = o.data
        looks = []
        for m in me.materials:
            node = m.node_tree.nodes['Principled BSDF'].inputs['Base Color']
            img = node.links[0].from_node.image if node.links and hasattr(node.links[0].from_node, 'image') else None
            if img and img.name not in pixels:
                pixels[img.name] = (list(img.pixels), *img.size)
            looks.append((m.name, img and pixels[img.name]))
        uv = me.uv_layers.active
        kinds = []
        for p in me.polygons:
            name, tex = looks[p.material_index]
            c = (0, 0, 0)
            if tex:
                px, w, h = tex
                u = sum((uv.data[i].uv for i in p.loop_indices), Vector((0, 0))) / len(p.loop_indices)
                k = (min(h - 1, int((u.y % 1) * h)) * w + min(w - 1, int((u.x % 1) * w))) * 4
                c = px[k:k + 3]
            red, green, blue = c
            if name.startswith(('pneu',)):
                kind = 'rubber'
            elif name.startswith('metal'):
                kind = 'steel'
            elif name.startswith('motor'):
                kind = 'engine'
            elif name.startswith('banco'):
                kind = 'leather'
            elif name.startswith(('farol', 'lamp')):
                kind = 'lamp'
            elif name.startswith('painel'):
                kind = 'screen'
            elif name.startswith('retro'):
                kind = 'mirror'
            elif name.startswith(('luzes', 'tail')):
                kind = 'amber' if green > 0.25 else 'tail' if red > 0.2 else 'black'
            elif red > 0.3 and green > 0.2 and blue < 0.2:
                kind = 'spring'
            elif red > 0.3 and green < 0.2:
                kind = 'paint'
            else:
                kind = 'black'
            kinds.append(slots.index(kind))
        me.materials.clear()
        for s in slots:
            me.materials.append(MATS[s])
        for p, k in zip(me.polygons, kinds):
            p.material_index = k
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])


def moto(path):
    clean()
    bpy.ops.import_scene.gltf(filepath=path)
    parts = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in parts:
        o.data.transform(Matrix.Scale(SIZE, 4) @ Matrix.Rotation(math.pi, 4, 'Z'))
    for o in list(bpy.data.objects):
        if o not in parts:
            bpy.data.objects.remove(o)
    wheels = {'wheel_f': (-1.115 * SIZE, 0.405 * SIZE), 'wheel_r': (0.765 * SIZE, 0.405 * SIZE)}
    got = {k: [] for k in wheels}
    body = []
    for o in parts:
        name = o.name.lower()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        seen, bags = set(), {k: set() for k in wheels}
        for f0 in bm.faces:
            if f0 in seen:
                continue
            stack, isle = [f0], []
            seen.add(f0)
            while stack:
                f = stack.pop()
                isle.append(f)
                for v in f.verts:
                    for g in v.link_faces:
                        if g not in seen:
                            seen.add(g)
                            stack.append(g)
            vs = [v.co for f in isle for v in f.verts]
            for k, (y, z) in wheels.items():
                c = sum(vs, Vector()) / len(vs)
                if all(math.hypot(p.y - y, p.z - z) < 0.43 * SIZE and abs(p.x) < 0.14 for p in vs) and math.hypot(c.y - y, c.z - z) < 0.06:
                    bags[k].update(isle)
        taken = set().union(*bags.values())
        for k, fs in bags.items():
            if not fs:
                continue
            keep = bm.copy()
            index = {f.index for f in fs}
            keep.faces.ensure_lookup_table()
            bmesh.ops.delete(keep, geom=[f for f in keep.faces if f.index not in index], context='FACES')
            m = bpy.data.meshes.new(k)
            keep.to_mesh(m)
            for s in o.data.materials:
                m.materials.append(s)
            q = bpy.data.objects.new(k, m)
            bpy.context.collection.objects.link(q)
            got[k].append(q)
        if taken:
            bmesh.ops.delete(bm, geom=list(taken), context='FACES')
            bm.to_mesh(o.data)
        bm.free()
        if 'farol' in name:
            o.data.materials[0].name = 'lamp'
            o.name = 'lamp'
        elif 'luzes' in name:
            o.data.materials[0].name = 'tail'
            o.name = 'tail'
        else:
            body.append(o)
    rest = [o for o in bpy.data.objects if o.name in ('lamp', 'tail')]

    def glue(objects, name, share, at=None):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        o = bpy.context.object
        o.name = name
        thin(o, share)
        if at:
            o.data.transform(Matrix.Translation((0, -at[0], -at[1])))
            o.location = (0, *at)
        return o
    flat([*body, *sum(got.values(), []), *rest])
    done = [glue(body, 'body', 0.33), *(glue(got[k], k, 0.4, at) for k, at in wheels.items()), *rest]
    save('moto', done)


# ---------- вертолёт ----------
def heli():
    clean()
    for name, c, r, mt, gl, al in (
            ('paint_white', (236, 238, 242), 0.22, 0.1, 0, 1), ('paint_teal', (12, 110, 122), 0.24, 0.2, 0, 1), ('paint_gold', (222, 170, 62), 0.3, 0.6, 0, 1), ('glass', (34, 48, 58), 0.05, 0.2, 0, 0.42), ('dark', (26, 28, 32), 0.6, 0, 0, 1),
            ('metal', (150, 155, 162), 0.35, 0.9, 0, 1), ('blade', (52, 55, 60), 0.5, 0.2, 0, 1), ('seat', (120, 84, 54), 0.6, 0, 0, 1), ('liner', (78, 82, 88), 0.8, 0, 0, 1), ('lamp', (255, 244, 220), 0.2, 0, 2, 1),
            ('nav_red', (255, 40, 30), 0.3, 0, 3, 1), ('nav_green', (40, 255, 110), 0.3, 0, 3, 1), ('screen', (60, 150, 190), 0.3, 0, 1.2, 1)):
        mat(name, c, r, mt, gl, al)
    # сечения: [вдоль, полуширина, низ, верх, степень]; нос в -Y
    rows = [(-2.35, 0.04, 1.02, 1.08, 2.0), (-2.30, 0.28, 0.84, 1.24, 2.0), (-2.12, 0.50, 0.70, 1.46, 2.1), (-1.80, 0.68, 0.60, 1.78, 2.2), (-1.40, 0.80, 0.54, 2.06, 2.4), (-0.90, 0.86, 0.50, 2.20, 2.6), (-0.30, 0.88, 0.50, 2.24, 2.7), (0.40, 0.87, 0.52, 2.24, 2.7),
            (0.95, 0.80, 0.60, 2.22, 2.6), (1.45, 0.64, 0.82, 2.16, 2.4), (1.95, 0.42, 1.14, 2.06, 2.2), (2.45, 0.27, 1.40, 1.98, 2.0), (3.2, 0.20, 1.50, 1.93, 2.0), (4.4, 0.165, 1.56, 1.90, 2.0), (5.8, 0.13, 1.62, 1.88, 2.0), (6.35, 0.10, 1.66, 1.86, 2.0)]
    N, fine = 64, []
    for i in range(len(rows) - 1):
        p = [rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]]
        for k in range(8):
            q = k / 8
            fine.append([0.5 * (2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q * q + (3 * b - a - 3 * c + d) * q ** 3) for a, b, c, d in zip(*p)])
    fine.append(list(rows[-1]))

    def at(y):
        for a, b in zip(fine, fine[1:]):
            if a[0] <= y <= b[0]:
                k = (y - a[0]) / (b[0] - a[0])
                return [u + (v - u) * k for u, v in zip(a, b)]
        return fine[-1]

    def point(y, t, grow=0.0):
        _, w, lo, hi, p = at(y)
        c, s = math.cos(t), math.sin(t)
        return Vector((math.copysign(abs(c) ** (2 / p), c) * (w + grow), y, (lo + hi) / 2 + math.copysign(abs(s) ** (2 / p), s) * ((hi - lo) / 2 + grow)))

    LINES = (-2.2, -1.17, -1.06, -0.62, -0.20, -0.06, 0.74)

    def kind(y, t):
        """Цвет по месту на обшивке: границы идут по сечениям, поэтому ровные. t — угол от борта, вверх больше нуля."""
        u = t if abs(t) <= math.pi / 2 else math.copysign(math.pi, t) - t
        if -2.2 < y < -1.17 and u > -0.18 and u < 1.53:
            return 'glass'
        if 1.1 < u < 1.5 and -1.17 < y < -0.62:
            return 'glass'
        if -0.12 < u < 0.72 and (-1.06 < y < -0.20 or -0.06 < y < 0.74):
            return 'glass'
        return 'paint_teal' if u < -0.62 else 'paint_gold' if u < -0.52 else 'paint_white'

    def shell(grow, flip, only=None):
        ys = []
        for a, b in zip(fine, fine[1:]):
            n = 3 if b[0] < 1.2 else 1
            ys += [a[0] + (b[0] - a[0]) * k / n for k in range(n)]
        ys = sorted({round(y, 4) for y in ys if all(abs(y - l) > 0.012 for l in LINES)} | {fine[-1][0], *LINES})
        bm = bmesh.new()
        rings = [[bm.verts.new(point(y, 2 * math.pi * k / (N * 2), grow)) for k in range(N * 2)] for y in ys]
        slots = ['paint_white', 'paint_teal', 'paint_gold', 'glass'] if not flip else ['liner', 'glass']
        for a, b in zip(rings, rings[1:]):
            for i in range(N * 2):
                j = (i + 1) % (N * 2)
                vs = (a[i], a[j], b[j], b[i]) if not flip else (b[i], b[j], a[j], a[i])
                y, turn = (a[0].co.y + b[0].co.y) / 2, 2 * math.pi * (i + 0.5) / (N * 2)
                what = kind(y, turn if turn <= math.pi else turn - 2 * math.pi)
                if flip and (what == 'glass' or y > 1.3):
                    continue
                bm.faces.new(vs).material_index = slots.index(what if not flip else 'liner')
        if not flip:
            bm.faces.new(rings[0])
            bm.faces.new(rings[-1][::-1])
        me = bpy.data.meshes.new('shell')
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        if not flip:
            # соседние мелкие грани одного цвета склеиваются: форма та же, треугольников меньше
            bmesh.ops.dissolve_limit(bm, angle_limit=0.03, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'})
            bmesh.ops.triangulate(bm, faces=bm.faces)
        else:
            bmesh.ops.dissolve_limit(bm, angle_limit=0.08, verts=bm.verts, edges=bm.edges)
            bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.normal_update()
        bm.to_mesh(me)
        for s in slots:
            me.materials.append(MATS[s])
        o = bpy.data.objects.new('shell', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)
    shell(0, False)
    shell(-0.035, True)
    # рамки стёкол и двери
    for s in (-1, 1):
        for y0, y1 in ((-1.10, -0.16), (-0.10, 0.78)):
            edge = []
            for y, z in ((y0, 0.72), (y0, 1.99), (y1, 1.99), (y1, 0.72), (y0, 0.72)):
                edge.append((y, z))
            path = []
            for (a, b), (c, d) in zip(edge, edge[1:]):
                for k in range(8):
                    y, z = a + (c - a) * k / 8, b + (d - b) * k / 8
                    _, w, lo, hi, p = at(y)
                    u = (z - (lo + hi) / 2) / ((hi - lo) / 2)
                    path.append((s * (w * max(0, 1 - abs(u) ** p) ** (1 / p) + 0.002), y, z))
            tube('dark', [*path, path[0]], 0.008, 4, 1)
            rbox('metal', (0.03, 0.15, 0.03), (s * (at(y1 - 0.14)[1] + 0.012), y1 - 0.14, 1.16), 0.012, 2)
    # пол, приборы, кресла, ручка управления
    rbox('dark', (1.24, 2.2, 0.05), (0, -0.3, 0.77), 0.01, 1)
    rbox('dark', (0.62, 0.34, 0.42), (0, -1.62, 1.14), 0.06, 3, (0.28, 0, 0))
    for x in (-0.15, 0.15):
        rbox('screen', (0.25, 0.012, 0.17), (x, -1.455, 1.22), 0.01, 1, (0.28, 0, 0))
    for x, y in ((0.4, -0.72), (-0.4, -0.72), (0.5, 0.38), (0, 0.42), (-0.5, 0.38)):
        rbox('seat', (0.5, 0.5, 0.14), (x, y, 1.0), 0.05, 3)
        rbox('seat', (0.5, 0.13, 0.66), (x, y + 0.28, 1.34), 0.05, 3, (-0.16, 0, 0))
        rbox('seat', (0.3, 0.1, 0.18), (x, y + 0.35, 1.76), 0.04, 3, (-0.16, 0, 0))
        rbox('dark', (0.4, 0.4, 0.2), (x, y, 0.84), 0.02, 1)
    for x in (0.4, -0.4):
        tube('dark', [(x, -1.0, 0.76), (x, -1.06, 1.02), (x, -1.12, 1.24)], 0.017, 6, 3)
        ball('dark', 0.032, (x, -1.12, 1.27), (0.8, 0.8, 1.5), 2)
    # мотор, выхлоп, мачта
    rbox('paint_white', (0.84, 1.75, 0.46), (0, 0.42, 2.38), 0.17, 5)
    rbox('dark', (0.5, 0.03, 0.2), (0, -0.46, 2.42), 0.01, 1)
    for s in (-1, 1):
        rbox('dark', (0.03, 0.7, 0.16), (s * 0.415, 0.25, 2.42), 0.01, 1)
        tube('metal', [(s * 0.2, 1.1, 2.5), (s * 0.24, 1.38, 2.55), (s * 0.34, 1.6, 2.6)], (0.1, 0.085), 12, 4)
    lathe('metal', [(0.0, 2.5), (0.16, 2.5), (0.1, 2.66), (0.055, 2.72), (0.055, 3.02), (0, 3.02)], (0, 0, 0), 20)
    # хвост: киль, стабилизатор, дуга
    def fin(pts, x0, x1, material):
        bm = bmesh.new()
        a = [bm.verts.new((x0, y, z)) for y, z in pts]
        b = [bm.verts.new((x1, y, z)) for y, z in pts]
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            bm.faces.new((a[j], a[i], b[i], b[j]))
        o = kit3d.obj_from(bm, material, False)
        m = o.modifiers.new('b', 'BEVEL')
        m.width, m.segments = 0.018, 2
    fin([(5.75, 1.84), (6.05, 1.86), (6.72, 2.92), (6.42, 2.94)], -0.035, 0.035, 'paint_teal')
    fin([(5.9, 1.68), (6.25, 1.68), (6.42, 1.12), (6.2, 1.1)], -0.03, 0.03, 'paint_teal')
    for s in (-1, 1):
        rbox('paint_white', (0.95, 0.34, 0.045), (s * 0.58, 4.75, 1.74), 0.02, 2)
        fin([(4.52, 1.52), (4.98, 1.52), (5.06, 2.06), (4.72, 2.06)], s * 1.05 - 0.018, s * 1.05 + 0.018, 'paint_teal')
    # полозья
    for s in (-1, 1):
        tube('metal', [(s * 1.06, -1.95, 0.30), (s * 1.06, -1.72, 0.10), (s * 1.06, -1.4, 0.045), (s * 1.06, 0, 0.045), (s * 1.06, 1.45, 0.045)], 0.042, 10, 5)
        for y in (-0.95, 0.75):
            tube('metal', [(s * 1.06, y, 0.06), (s * 0.9, y, 0.34), (s * 0.55, y, 0.56)], 0.034, 8, 4)
        rbox('dark', (0.16, 0.5, 0.02), (s * 1.0, -0.62, 0.42), 0.008, 1)
        tube('metal', [(s * 1.0, -0.85, 0.42), (s * 0.93, -0.86, 0.3)], 0.015, 5, 1)
        ball('nav_red' if s > 0 else 'nav_green', 0.035, (s * 1.07, 4.75, 1.74), sub=2)
    ball('lamp', 0.1, (0, -1.72, 0.585), (1, 1, 0.55), 2)
    ball('nav_red', 0.045, (0, 1.2, 2.63), sub=2)
    # бортовой номер
    for s in (-1, 1):
        t = bpy.data.curves.new('no', 'FONT')
        t.body, t.size, t.align_x, t.align_y, t.extrude = 'QALA', 0.3, 'CENTER', 'CENTER', 0.0015
        o = bpy.data.objects.new('no', t)
        bpy.context.collection.objects.link(o)
        o.data.materials.append(MATS['paint_teal'])
        o.matrix_world = Matrix.Translation((s * 0.214, 3.35, 1.73)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        PARTS.append(o)

    def join(objects, name, origin=(0, 0, 0)):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()
        o = bpy.context.object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.data.transform(Matrix.Translation(-Vector(origin)))
        o.location = origin
        o.name = name
        return o
    body = join(list(PARTS), 'body')
    PARTS.clear()
    lathe('metal', [(0, -0.09), (0.13, -0.09), (0.16, 0), (0.1, 0.07), (0, 0.1)], (0, 0, 0), 18)
    for k in range(3):
        a = k * 2 * math.pi / 3
        arm = Matrix.Rotation(a, 4, 'Z')
        before = len(PARTS)
        rbox('metal', (0.55, 0.13, 0.05), (0.38, 0, 0.01), 0.015, 1)
        bm = bmesh.new()
        prev = None
        for r in (0.62, 1.1, 2, 3, 4, 4.7, 4.95):  # лопасть: скручена и чуть провисает
            w, tw, z = 0.15 if r > 0.9 else 0.09, 0.16 * (1 - r / 6), 0.02 + 0.06 * math.sin(r / 5 * math.pi) - 0.05 * (r / 5) ** 2
            if r > 4.8:
                w = 0.1
            ring = [bm.verts.new((r, c * w * math.cos(tw) + 0.03, z + c * w * math.sin(tw) + h)) for c, h in ((-1, 0), (-0.3, 0.018), (1, 0), (-0.3, -0.012))]
            if prev:
                for i in range(4):
                    bm.faces.new((prev[i], prev[(i + 1) % 4], ring[(i + 1) % 4], ring[i]))
            prev = ring
        bm.faces.new(prev)
        kit3d.obj_from(bm, 'blade')
        rbox('paint_gold', (0.16, 0.31, 0.028), (4.72, 0.03, -0.004), 0.004, 1)
        for o in PARTS[before:]:
            o.data.transform(arm)
    rotor = join(list(PARTS), 'rotor', (0, 0, 0))
    rotor.location = (0, 0, 3.04)
    PARTS.clear()
    lathe('metal', [(0, -0.05), (0.07, -0.05), (0.07, 0.05), (0, 0.05)], (0, 0, 0), 12, rot=(0, math.pi / 2, 0))
    for k in range(2):
        rbox('blade', (0.02, 0.12, 0.8), (0, 0, (k * 2 - 1) * 0.46), 0.006, 1, (0, 0, 0))
        rbox('paint_gold', (0.022, 0.122, 0.07), (0, 0, (k * 2 - 1) * 0.8), 0.004, 1)
    tail = join(list(PARTS), 'rotor_tail')
    tail.location = (0.14, 6.32, 2.18)
    save('heli', [body, rotor, tail])


if 'horse' in WHAT:
    horse(WHAT['horse'])
if 'moto' in WHAT:
    moto(WHAT['moto'])
if 'heli' in WHAT:
    heli()
