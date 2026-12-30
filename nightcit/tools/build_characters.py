"""Собирает public/models/{male,female}.glb в Blender (модуль bpy).

Запуск:  python tools/build_characters.py путь/к/mpfb2
Основа тела, формы и скелет: MakeHuman / MPFB (ассеты CC0),
https://github.com/makehumancommunity/mpfb2
"""
import gzip, json, math, sys
from pathlib import Path
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix

DATA = Path(sys.argv[-1]) / 'src/mpfb/data'
OUT = Path(__import__('os').environ.get('OUT', Path(__file__).resolve().parent.parent / 'public/models'))


def conv(x, y, z):  # MakeHuman (дм, Y вверх) -> Blender (м, Z вверх, лицом в -Y)
    return Vector((x, -z, y)) / 10


def load_base():
    verts, faces, uvs, loops, group = [], {}, [], {}, None
    for line in open(DATA / '3dobjs/base.obj'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            verts.append([float(v) for v in p[1:4]])
        elif p[0] == 'vt':
            uvs.append((float(p[1]), float(p[2])))
        elif p[0] == 'g':
            group = p[1]
        elif p[0] == 'f':
            refs = [v.split('/') for v in p[1:]]
            face = [int(r[0]) - 1 for r in refs]
            faces.setdefault(group, []).append(face)
            if len(refs[0]) > 1 and refs[0][1]:
                loops[tuple(face)] = [uvs[int(r[1]) - 1] for r in refs]
    return verts, faces, loops


def apply_target(verts, name, weight):
    with gzip.open(DATA / 'targets' / (name + '.target.gz'), 'rt') as f:
        for line in f:
            p = line.split()
            if len(p) == 4 and p[0].isdigit():
                v = verts[int(p[0])]
                for k in range(3):
                    v[k] += float(p[k + 1]) * weight


def material(name, rgb, rough=0.8):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    lin = [(c / 255) ** 2.2 for c in rgb]
    bsdf.inputs['Base Color'].default_value = (*lin, 1)
    bsdf.inputs['Roughness'].default_value = rough
    return m


AROUND = 8.0  # сколько единиц развёртки в полном круге


def build(gender):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts, faces, loops = load_base()
    # Центральноазиатские черты: смесь форм asian и caucasian
    apply_target(verts, f'macrodetails/asian-{gender}-young', 0.7)
    apply_target(verts, f'macrodetails/caucasian-{gender}-young', 0.3)
    apply_target(verts, f'macrodetails/universal-{gender}-young-averagemuscle-averageweight', 1.0)
    if gender == 'female':
        for side in ('l', 'r'):
            apply_target(verts, f'eyes/{side}-eye-scale-incr', 0.45)
            apply_target(verts, f'eyes/{side}-eye-height2-incr', 0.35)
        for name, w in (('head/head-oval', 0.6), ('chin/chin-width-decr', 0.55), ('chin/chin-height-decr', 0.25),
                        ('nose/nose-scale-horiz-decr', 0.4), ('nose/nose-volume-decr', 0.35),
                        ('nose/nose-point-up', 0.2), ('mouth/mouth-upperlip-volume-incr', 0.35),
                        ('mouth/mouth-lowerlip-volume-incr', 0.3), ('mouth/mouth-scale-horiz-decr', 0.15),
                        ('mouth/mouth-angles-up', 0.2)):
            apply_target(verts, name, w)
    co = [conv(*v) for v in verts]

    body_ids = {i for f in faces['body'] for i in f}
    floor = min(co[i].z for i in body_ids)
    co = [v - Vector((0, 0, floor)) for v in co]

    def joint(name):
        ids = {i for f in faces[name] for i in f}
        return sum((co[i] for i in ids), Vector()) / len(ids)

    mats = {
        'skin': material('skin', (224, 172, 135), 0.6), 'lips': material('lips', (176, 92, 88), 0.4),
        'brows': material('brows', (38, 27, 22)), 'white': material('white', (235, 232, 228), 0.2),
        'iris': material('iris', (45, 28, 18), 0.1), 'cloth': material('cloth', (58, 130, 220)),
        'cloth2': material('cloth2', (40, 46, 72)), 'shoes': material('shoes', (35, 28, 26), 0.4),
        'hair': material('hair', (26, 18, 14), 0.55), 'trim': material('trim', (214, 168, 62), 0.35),
        'shirt': material('shirt', (240, 238, 232)), 'face': material('face', (224, 172, 135), 0.55),
        'orn': material('orn', (255, 255, 255), 0.5), 'vest': material('vest', (60, 24, 40), 0.6),
        'pupil': material('pupil', (8, 6, 6), 0.1), 'glint': material('glint', (255, 255, 255), 0.05),
        'feather': material('feather', (244, 240, 232), 0.9), 'steel': material('steel', (225, 232, 240), 0.2), 'boot': material('boot', (250, 250, 252), 0.4), 'boot_trim': material('boot_trim', (196, 34, 58), 0.45),
        'puff': material('puff', (58, 130, 220), 0.5), 'knit': material('knit', (40, 46, 72), 0.95), 'bag': material('bag', (18, 122, 104), 0.6),
        'reflect': material('reflect', (232, 236, 240), 0.25), 'zip': material('zip', (30, 32, 38), 0.35), 'carton': material('carton', (176, 128, 78), 0.85),
    }

    # --- скелет ---
    rig = json.load(open(DATA / 'rigs/standard/rig.game_engine.json'))
    rig = rig.get('bones', rig)
    arm = bpy.data.armatures.new('rig')
    rig_ob = bpy.data.objects.new('rig', arm)
    bpy.context.collection.objects.link(rig_ob)
    bpy.context.view_layer.objects.active = rig_ob
    bpy.ops.object.mode_set(mode='EDIT')

    def point(spec):
        return joint(spec['cube_name']) if spec.get('cube_name') in faces else conv(0, 0, 0) + Vector(spec['default_position'])

    for name, b in rig.items():
        e = arm.edit_bones.new(name)
        e.head, e.tail, e.roll = point(b['head']), point(b['tail']), b['roll']
    for name, b in rig.items():
        if b['parent']:
            arm.edit_bones[name].parent = arm.edit_bones[b['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')

    weights = json.load(open(DATA / 'rigs/standard/weights.game_engine.json'))['weights']
    vw = {}
    for bone, pairs in weights.items():
        for i, w in pairs:
            vw.setdefault(i, {})[bone] = w

    def make(name, vlist, flist, wlist, mat_of, uv=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata(vlist, [], flist)
        used = sorted({mat_of(i) for i in range(len(flist))})
        for u in used:
            me.materials.append(mats[u])
        for i, poly in enumerate(me.polygons):
            poly.material_index = used.index(mat_of(i))
            poly.use_smooth = True
        if uv:
            layer = me.uv_layers.new(name='UVMap')
            for i, poly in enumerate(me.polygons):
                for k, loop in enumerate(poly.loop_indices):
                    layer.data[loop].uv = uv[i][k]
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        groups = {}
        for i, w in enumerate(wlist):
            for bone, value in w.items():
                g = groups.get(bone) or groups.setdefault(bone, ob.vertex_groups.new(name=bone))
                g.add([i], value, 'REPLACE')
        ob.parent = rig_ob
        ob.modifiers.new('rig', 'ARMATURE').object = rig_ob
        return ob

    def subset(name, flist, mat, offset=0.0, normals=None):
        ids = sorted({i for f in flist for i in f})
        idx = {v: n for n, v in enumerate(ids)}
        vl = [co[i] + (normals[i] * offset if offset else Vector()) for i in ids]
        mo = mat if callable(mat) else (lambda _n: mat)
        return make(name, vl, [[idx[i] for i in f] for f in flist], [vw.get(i, {}) for i in ids], mo)

    def drape(pos, front, chest_z):
        """Перед груди ложится на плавную поверхность, как свободная ткань."""
        if len(front) < 12:
            return

        def basis(p):
            x2, z = (p.x / 0.17) ** 2, (p.z - chest_z) / 0.11
            return [1, x2, x2 * x2, z, z * z, z * z * z, x2 * z, x2 * z * z]

        a = np.array([basis(pos[i]) for i in front])
        y = np.array([pos[i].y for i in front])
        fit = a @ np.linalg.lstsq(a, y, rcond=None)[0]
        for i, target in zip(front, fit):
            edge = max(abs(pos[i].x) / 0.17, abs(pos[i].z - chest_z) / 0.11)
            blend = max(0.0, min(1.0, (1 - edge) / 0.3))
            pos[i].y += (float(target) - 0.004 - pos[i].y) * blend

    def smoothed(flist, rounds):
        near = {}
        edges = {}
        for f in flist:
            for a, b in zip(f, f[1:] + f[:1]):
                near.setdefault(a, set()).add(b)
                near.setdefault(b, set()).add(a)
                e = (min(a, b), max(a, b))
                edges[e] = edges.get(e, 0) + 1
        fixed = {i for e, n in edges.items() if n == 1 for i in e}
        pos = {i: co[i].copy() for i in near}
        for _ in range(rounds):
            pos = {i: pos[i] if i in fixed else
                   pos[i].lerp(sum((pos[j] for j in near[i]), Vector()) / len(near[i]), 0.6) for i in near}
        chest_z = arm.bones['neck_01'].head_local.z - 0.22
        front = [i for i in near if i not in fixed and abs(co[i].z - chest_z) < 0.11 and abs(co[i].x) < 0.17 and normals[i].y < 0.2]
        drape(pos, front, chest_z)
        return pos

    def face_normals(flist, pos):
        out = {i: Vector() for i in pos}
        for f in flist:
            n = (pos[f[2]] - pos[f[0]]).cross(pos[f[3]] - pos[f[1]]).normalized()
            for i in f:
                out[i] += n
        return {i: n.normalized() for i, n in out.items()}

    def cloth(name, flist, mat, offset, rounds=0, keep=None, trim=None, uvf=None):
        """Слой по форме тела. keep(p) >= 0 оставляет точку; край режется ровно."""
        pos = smoothed(flist, rounds)
        nrm = face_normals(flist, pos)
        thick = offset if callable(offset) else (lambda _c: offset)
        pts = {i: (pos[i] + nrm[i] * thick(co[i]), vw.get(i, {}), co[i]) for i in pos}
        vl, wl, out, mats_of, cache, uvs = [], [], [], [], {}, []

        def emit(key, p, w):
            if key not in cache:
                cache[key] = len(vl)
                vl.append(p)
                wl.append(w)
            return cache[key]

        for f in flist:
            fuv = dict(zip(f, loops.get(tuple(f), [(0, 0)] * 4)))
            for tri in ((f[0], f[1], f[2]), (f[0], f[2], f[3])):
                h = [keep(pts[i][2]) if keep else 1.0 for i in tri]
                poly, src, puv = [], [], []
                for k in range(3):
                    a, b = tri[k], tri[(k + 1) % 3]
                    ha, hb = h[k], h[(k + 1) % 3]
                    if ha >= 0:
                        poly.append(emit(a, pts[a][0], pts[a][1]))
                        src.append(pts[a][2])
                        puv.append(fuv[a])
                    if (ha >= 0) != (hb >= 0):
                        if a > b:
                            a, b, ha, hb = b, a, hb, ha
                        t = ha / (ha - hb)
                        w = {n: pts[a][1].get(n, 0) * (1 - t) + pts[b][1].get(n, 0) * t for n in {*pts[a][1], *pts[b][1]}}
                        poly.append(emit((a, b), pts[a][0].lerp(pts[b][0], t), w))
                        src.append(pts[a][2].lerp(pts[b][2], t))
                        puv.append(tuple(fuv[a][n] * (1 - t) + fuv[b][n] * t for n in (0, 1)))
                if len(poly) >= 3:
                    out.append(poly)
                    mid = sum(src, Vector()) / len(src)
                    mats_of.append('trim' if trim and trim(mid) else mat)
                    if uvf:
                        puv = unwrap([uvf(c) for c in src])
                    uvs.append(puv)
        return make(name, vl, out, wl, lambda n: mats_of[n], uvs)

    def unwrap(uv):
        """Не даёт грани растянуться через шов цилиндрической развёртки."""
        top = max(u for u, _ in uv)
        return [(u + AROUND if top - u > AROUND / 2 else u, v) for u, v in uv]

    body = faces['body']
    normals = {i: Vector() for i in body_ids}
    for f in body:
        n = (co[f[2]] - co[f[0]]).cross(co[f[3]] - co[f[1]]).normalized()
        for i in f:
            normals[i] += n
    for i in normals:
        normals[i].normalize()

    def region(f):
        total = {}
        for i in f:
            for bone, w in vw.get(i, {}).items():
                total[bone] = total.get(bone, 0) + w
        bone = max(total, key=total.get)
        for key, bones in (('head', ('head', 'neck')), ('hand', ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')),
                           ('forearm', ('lowerarm',)), ('upperarm', ('upperarm',)), ('thigh', ('thigh',)),
                           ('shin', ('calf',)), ('foot', ('foot', 'ball')), ('hips', ('pelvis', 'Root'))):
            if bone.startswith(bones):
                return key
        return 'torso'

    parts = {}
    for f in body:
        parts.setdefault(region(f), []).append(f)

    center = lambda f: sum((co[i] for i in f), Vector()) / len(f)
    eyes = [joint('joint-l-eye'), joint('joint-r-eye')]
    eye_z, eye_y = eyes[0].z, eyes[0].y
    mouth_z = min(co[i].z for f in faces['helper-upper-teeth'] for i in f)

    paint_face(gender, mats['face'], parts['head'], co, loops, normals, eyes, mouth_z, make, vw)
    subset('skin_hands', parts['hand'], 'skin')
    subset('skin_forearm', parts['forearm'], 'skin')
    subset('skin_shin', parts['shin'], 'skin')

    for side in ('l', 'r'):
        flist = faces[f'helper-{side}-eye']
        ids = {i for f in flist for i in f}
        mid = sum((co[i] for i in ids), Vector()) / len(ids)
        radius = max((co[i] - mid).length for i in ids)
        for i in ids:
            normals[i] = (co[i] - mid).normalized()
        subset(f'eyes_{side}', flist, 'white')
        front = [f for f in flist if (center(f) - mid).y < -radius * 0.5]
        ring = lambda r, dx=0.0, dz=0.0, mid=mid: (lambda c: r - math.hypot(c.x - mid.x - dx, c.z - mid.z - dz))
        iris = 0.0064 if gender == 'female' else 0.0058
        cloth(f'eyes_iris_{side}', front, 'iris', 0.0002, keep=ring(iris))
        cloth(f'eyes_pupil_{side}', front, 'pupil', 0.0004, keep=ring(iris * 0.45))
        cloth(f'eyes_glint_{side}', front, 'glint', 0.0006, keep=ring(0.0013, 0.002, 0.0022))

    neck = arm.bones['neck_01'].head_local

    def neckline(c):  # спереди вырез ниже, чем сзади
        front = max(0.0, min(1.0, (neck.y - c.y) / 0.08))
        return neck.z + 0.018 - 0.04 * front * max(0.0, 1 - abs(c.x) / 0.07) - c.z

    hips = arm.bones['thigh_l'].head_local.z
    shoulders = parts['torso'] + parts['upperarm'] + parts['head'] + parts['hips'] + parts['thigh']

    def top_cut(hem):
        def keep(c):
            is_arm = abs(c.x) > 0.19 and c.z > hips + 0.2
            return neckline(c) if is_arm else min(neckline(c), c.z - hem)
        return keep

    cloth('tee', shoulders, 'cloth', 0.024, 10, keep=top_cut(hips + 0.015))
    cloth('jacket', shoulders + parts['forearm'], 'cloth', 0.029, 14, keep=top_cut(hips - 0.04))
    vee = lambda c: min((c.z - (neck.z - 0.2)) * 0.3 - abs(c.x), neckline(c), neck.y - c.y)
    cloth('collar', parts['torso'] + parts['head'], 'shirt', 0.035, 10, keep=vee)
    cloth('pants', parts['torso'] + parts['hips'] + parts['thigh'] + parts['shin'], 'cloth2', 0.015, 6,
          keep=lambda c: hips + 0.1 - c.z)

    mid_y = sum(co[i].y for f in parts['torso'] for i in f) / (4 * len(parts['torso']))

    def around(c):
        return (math.atan2(c.x, -(c.y - mid_y)) / (2 * math.pi) + 0.5) * AROUND

    collar_band = lambda c: min(neckline(c), 0.032 - neckline(c), 0.12 - abs(c.x))
    cloth('neck_orn', shoulders, 'orn', 0.033, 10, keep=collar_band,
          uvf=lambda c: (around(c) * 3, neckline(c) / 0.032))

    for side, sign in (('l', 1), ('r', -1)):
        wrist = arm.bones[f'hand_{side}'].head_local
        elbow = arm.bones[f'lowerarm_{side}'].head_local
        axis = (wrist - elbow).normalized()
        one = axis.orthogonal().normalized()
        two = axis.cross(one)
        along = lambda c, wrist=wrist, axis=axis: (wrist - c).dot(axis)
        flist = [f for f in parts['forearm'] if center(f).x * sign > 0]
        cloth(f'cuff_{side}', flist, 'orn', 0.035, keep=lambda c, along=along: min(along(c) - 0.004, 0.05 - along(c)),
              uvf=lambda c, along=along, one=one, two=two, wrist=wrist:
              ((math.atan2((c - wrist).dot(two), (c - wrist).dot(one)) / (2 * math.pi) + 0.5) * AROUND, along(c) / 0.05))

    # Камзол: безрукавка с вырезом спереди
    def vest_cut(c):
        opening = (abs(c.x) - 0.028 - max(0.0, c.z - (neck.z - 0.3)) * 0.22) if c.y < mid_y else 1.0
        return min(0.158 - abs(c.x), c.z - hips - 0.02, neck.z + 0.01 - c.z, opening)

    vest_faces = parts['torso'] + parts['hips'] + parts['upperarm'] + parts['head']
    cloth('vest', vest_faces, 'vest', 0.037, 12, keep=vest_cut)
    edge = lambda c: (abs(c.x) - 0.028 - max(0.0, c.z - (neck.z - 0.3)) * 0.22)
    cloth('vest_orn', parts['torso'] + parts['hips'], 'orn', 0.0385, 12,
          keep=lambda c: min(vest_cut(c), 0.028 - edge(c), mid_y - c.y), uvf=lambda c: (c.z * 14, edge(c) / 0.028))

    # --- зимняя одежда для улиц Алматы: стёганый пуховик, вязаная шапка, термосумка, коробка ---
    def quilt(ob, pitch, depth):
        """Стёжка: сетка вдвое гуще, между швами ткань надута, по швам утянута."""
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True, smooth=0.6)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.normal_update()
        deform = bm.verts.layers.deform.active
        names = {g.index: g.name for g in ob.vertex_groups}
        moves = []
        for v in bm.verts:
            w = {names[k]: x for k, x in v[deform].items()}
            sleeve = sum(x for n, x in w.items() if n.startswith(('upperarm', 'lowerarm', 'hand')))
            side = 'l' if v.co.x > 0 else 'r'
            top, low = arm.bones[f'upperarm_{side}'].head_local, arm.bones[f'hand_{side}'].head_local
            s = (v.co - top).dot((low - top).normalized()) if sleeve > 0.5 else v.co.z
            k = abs(math.sin(math.pi * s / pitch))
            moves.append((v, v.normal * depth * (k ** 0.45 - 0.35)))
        for v, d in moves:
            v.co += d
        bm.to_mesh(ob.data)
        bm.free()
        for p in ob.data.polygons:
            p.use_smooth = True

    puffer = cloth('puffer', shoulders + parts['forearm'], 'puff', 0.043, 14, keep=top_cut(hips - 0.07))
    quilt(puffer, 0.062, 0.017)

    def rings(name, path, mat, w, n=28, close=False):
        # path: (центр, полуширина X, полудлина Y) снизу вверх; наклон — четвёртое число
        vl, fl = [], []
        for c, rx, ry, tip in path:
            vl += [Vector((c.x + math.cos(a) * rx, c.y + math.sin(a) * ry, c.z + math.sin(a) * tip)) for a in (i / n * 2 * math.pi for i in range(n))]
        for r in range(len(path) - 1):
            fl += [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for i in range(n)]
        if close:
            fl += [list(range(n))[::-1], [(len(path) - 1) * n + i for i in range(n)]]
        return make(name, vl, fl, [w] * len(vl), lambda _n: mat)

    # высокий ворот-труба: снаружи вверх, внутрь и вниз
    nk = Vector((0, neck.y - 0.006, neck.z))
    up = lambda dz, dy=0.0: nk + Vector((0, dy, dz))
    rings('puffer_collar', [(up(-0.03), 0.098, 0.098, 0.02), (up(0.004), 0.103, 0.104, 0.02), (up(0.018), 0.092, 0.094, 0.016), (up(0.036), 0.099, 0.1, 0.014),
                            (up(0.05, -0.004), 0.09, 0.093, 0.012), (up(0.048, -0.004), 0.078, 0.081, 0.012), (up(0.0), 0.074, 0.076, 0.01)], 'puff', {'neck_01': 0.4, 'spine_03': 0.6})
    # молния
    cloth('puffer_zip', parts['torso'] + parts['hips'], 'zip', 0.0605 if gender == 'male' else 0.068, 14, keep=lambda c: min(0.0065 - abs(c.x), neckline(c) - 0.01, c.z - hips + 0.065, neck.y - c.y))

    # шапка с отворотом
    female_look = gender == 'female'
    lift = 0.026 if female_look else 0.015
    rim = eye_z + 0.036
    crown = [f for f in parts['head'] if center(f).z > rim - 0.075]
    slope = lambda c: rim - 0.05 * max(0.0, min(1.0, (c.y - eye_y - 0.03) / 0.12))  # сзади шапка ниже и закрывает уши
    crest = max(co[i].z for f in parts['head'] for i in f)
    dome = lambda c: lift + 0.03 * max(0.0, 1 - (crest - c.z) / 0.07) ** 1.5  # макушка чуть вытянута
    cloth('beanie', crown, 'knit', dome, 5, keep=lambda c: c.z - slope(c))
    cloth('beanie_cuff', crown, 'knit', lambda c: lift + 0.007, 5, keep=lambda c: min(c.z - slope(c) + 0.003, slope(c) + 0.042 - c.z))
    vl, fl, n = [], [], 12
    for r in range(9):  # помпон
        a = math.pi * r / 8
        vl += [Vector((math.sin(a) * math.cos(b) * 0.031, eye_y + 0.095 + math.sin(a) * math.sin(b) * 0.031, crest + 0.058 + math.cos(a) * 0.029)) * 1.0 for b in (k / n * 2 * math.pi for k in range(n))]
    fl = [[r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k] for r in range(8) for k in range(n)]
    make('beanie_pompon', vl, fl, [{'head': 1.0}] * len(vl), lambda _n: 'feather')

    def block(name, mid, size, mat, w, bevel=0.018, tilt=0.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3, profile=0.6, affect='EDGES')
        turn = Matrix.Rotation(tilt, 3, 'X')
        vl = [turn @ v.co + mid for v in bm.verts]
        bm.verts.index_update()
        fl = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        return make(name, vl, fl, [w] * len(vl), lambda _n: mat)

    # термосумка курьера за спиной
    chest = arm.bones['spine_03'].head_local
    back = max(co[i].y for f in parts['torso'] for i in f if abs(co[i].z - chest.z) < 0.12) + 0.055
    hold = {'spine_03': 1.0}
    front_y = lambda z: min(co[i].y for f in parts['torso'] for i in f if abs(co[i].z - z) < 0.03 and 0.09 < abs(co[i].x) < 0.15)
    block('bag', Vector((0, back + 0.15, chest.z + 0.03)), (0.4, 0.3, 0.44), 'bag', hold, 0.03)
    block('bag_lid', Vector((0, back + 0.152, chest.z + 0.262)), (0.415, 0.315, 0.03), 'zip', hold, 0.012)
    block('bag_band', Vector((0, back + 0.152, chest.z - 0.07)), (0.406, 0.306, 0.035), 'reflect', hold, 0.006)
    for side, sign in (('l', 1), ('r', -1)):
        vl, fl, n = [], [], 8
        path = [Vector((sign * 0.1, back + 0.02, chest.z + 0.2)), Vector((sign * 0.105, mid_y, neck.z + 0.028)), Vector((sign * 0.108, mid_y - 0.115, neck.z - 0.03)),
                Vector((sign * 0.12, front_y(chest.z + 0.03) - 0.066, chest.z + 0.03)), Vector((sign * 0.168, mid_y - 0.1, chest.z - 0.1)), Vector((sign * 0.17, back + 0.0, chest.z - 0.13))]
        pts = []
        for k in range(len(path) - 1):  # плавная линия через точки
            p0, p1, p2, p3 = path[max(0, k - 1)], path[k], path[k + 1], path[min(len(path) - 1, k + 2)]
            for q in range(6):
                t = q / 6
                pts.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        pts.append(path[-1])
        for k, p in enumerate(pts):
            ahead = (pts[min(len(pts) - 1, k + 1)] - pts[max(0, k - 1)]).normalized()
            wide = Vector((1, 0, 0))
            wide = (wide - ahead * wide.dot(ahead)).normalized()
            out = ahead.cross(wide)
            vl += [p + wide * a + out * b for a, b in ((-0.022, -0.005), (0.022, -0.005), (0.022, 0.005), (-0.022, 0.005))]
        fl = [[k * 4 + i, k * 4 + (i + 1) % 4, k * 4 + 4 + (i + 1) % 4, k * 4 + 4 + i] for k in range(len(pts) - 1) for i in range(4)]
        make(f'bag_strap_{side}', vl, fl, [hold] * len(vl), lambda _n: 'zip')

    # коробка с заказом в руках
    front = min(co[i].y for f in parts['torso'] for i in f if abs(co[i].z - (chest.z - 0.05)) < 0.1) - 0.05
    block('parcel', Vector((0, front - 0.15, chest.z - 0.055)), (0.34, 0.26, 0.17), 'carton', hold, 0.006)
    block('parcel_tape', Vector((0, front - 0.15, chest.z - 0.055)), (0.05, 0.264, 0.174), 'reflect', hold, 0.004)

    # Обувь: стопа, сглаженная в цельный ботинок
    for side, sign in (('l', 1), ('r', -1)):
        foot = [f for f in parts['foot'] if center(f).x * sign > 0]
        ids = {i for f in foot for i in f}
        bm = bmesh.new()
        for i in ids:
            bm.verts.new(co[i] + normals[i] * 0.012)
        hull = bmesh.ops.convex_hull(bm, input=list(bm.verts))
        bmesh.ops.delete(bm, geom=list(set(hull['geom_interior'])), context='VERTS')
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.index_update()
        vl = [v.co.copy() for v in bm.verts]
        fl = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        weight = [{f'ball_{side}' if v.y < joint(f'joint-{side}-toe-1-1').y else f'foot_{side}': 1.0}
                  if f'joint-{side}-toe-1-1' in faces else {f'foot_{side}': 1.0} for v in vl]
        make(f'shoes_{side}', vl, fl, weight, lambda _n: 'shoes')

    # Коньки: белый высокий ботинок, стальное лезвие с зубцом; видны только на катке
    for side in ('l', 'r'):
        shoe = bpy.data.objects[f'shoes_{side}'].data.vertices
        xs, ys, zs = ([v.co[k] for v in shoe] for k in range(3))
        cx, y0, y1 = (min(xs) + max(xs)) / 2, min(ys), max(ys)
        half = (max(xs) - min(xs)) / 2 + 0.014

        def loft(name, rings, matname, w):
            # кольца: (центр Y, высота Z, полуширина X, полудлина Y)
            n, vl = 14, []
            for cy, z, rx, ry in rings:
                vl += [Vector((cx + math.cos(a) * rx, cy + math.sin(a) * ry, z)) for a in (i / n * 2 * math.pi for i in range(n))]
            fl = [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for r in range(len(rings) - 1) for i in range(n)]
            fl += [list(range(n))[::-1], [(len(rings) - 1) * n + i for i in range(n)]]
            make(name, vl, fl, w(vl), lambda _n: matname)

        mid, ln = (y0 + y1) / 2, (y1 - y0) / 2 + 0.012
        heel = y1 - 0.075
        foot = lambda vl: [{f'foot_{side}': 1.0} if v.z < 0.13 else {f'calf_{side}': 1.0} for v in vl]
        loft(f'skate_boot_{side}', [(mid, -0.006, half, ln), (mid, 0.035, half + 0.006, ln + 0.004), (mid + 0.03, 0.075, half * 0.95, ln * 0.7),
                                    (heel, 0.12, half * 0.82, 0.075), (heel, 0.19, half * 0.86, 0.072), (heel, 0.215, half * 0.9, 0.078)], 'boot', foot)
        only_foot = lambda vl: [{f'foot_{side}': 1.0}] * len(vl)
        loft(f'skate_trim_{side}', [(heel, 0.2, half * 0.93, 0.081), (heel, 0.225, half * 0.95, 0.083)], 'boot_trim',
             lambda vl: [{f'calf_{side}': 1.0}] * len(vl))
        loft(f'skate_sole_{side}', [(mid, -0.022, half * 0.8, ln), (mid, -0.004, half * 0.9, ln + 0.008)], 'boot_trim', only_foot)

        vl, fl = [], []
        outline = [(y0 - 0.05, -0.02), (y0 - 0.075, -0.045), (y0 - 0.04, -0.062), (y0 + 0.02, -0.072), (y1 - 0.02, -0.072), (y1 + 0.03, -0.055), (y1 + 0.02, -0.045), (y0 - 0.02, -0.048)]
        for x in (cx - 0.008, cx + 0.008):
            vl += [Vector((x, y, z)) for y, z in outline]
        m = len(outline)
        fl += [list(range(m)), [m + i for i in range(m)][::-1]]
        fl += [[i, m + i, m + (i + 1) % m, (i + 1) % m] for i in range(m)]
        for by in (y0 + 0.03, y1 - 0.04):
            n0 = len(vl)
            vl += [Vector((x, y, z)) for z in (-0.05, -0.018) for y in (by - 0.012, by + 0.012) for x in (cx - 0.012, cx + 0.012)]
            fl += [[n0 + i for i in q] for q in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))]
        make(f'skate_blade_{side}', vl, fl, [{f'foot_{side}': 1.0}] * len(vl), lambda _n: 'steel')

    # --- полы, юбка, чапан: кольца вокруг бёдер ---
    hips_z = arm.bones['thigh_l'].head_local.z
    knee_z = arm.bones['calf_l'].head_local.z
    waist_z = hips_z + 0.13

    def ring_extent(z):
        pts = [co[i] for f in parts['hips'] + parts['torso'] + parts['thigh'] + parts['shin'] for i in f
               if abs(co[i].z - z) < 0.035]
        xs, ys = [p.x for p in pts], [p.y for p in pts]
        return max(abs(min(xs)), max(xs)), (max(ys) - min(ys)) / 2, (max(ys) + min(ys)) / 2

    def skirt(name, hem_z, flare, mat, open_front=False, rows=14, seg=40, band=None, pad=0.022, front='orn'):
        hx, hy, cy = ring_extent(hips_z)
        wx, wy, wcy = ring_extent(waist_z)
        vl, wl, fl, fm, fuv = [], [], [], [], []
        y_mid = {}
        for r in range(rows + 1):
            t = r / rows
            z = waist_z + (hem_z - waist_z) * t
            k = min(1.0, t * 3.5)
            rx = wx + pad + (hx - wx) * k + flare * t
            ry = wy + pad + (hy - wy) * k + flare * t
            y0 = wcy + (cy - wcy) * k
            y_mid[r] = y0
            for s in range(seg):
                a = 2 * math.pi * s / seg - math.pi / 2  # s = 0 спереди
                p = Vector((rx * math.cos(a), y0 + ry * math.sin(a), z))
                vl.append(p)
                leg = min(1.0, max(0.0, (hips_z + 0.02 - z) / 0.22)) * 0.85
                left = min(1.0, max(0.0, 0.5 + p.x / 0.14))
                bone = 'calf' if z < knee_z else 'thigh'
                wl.append({'pelvis': 1 - leg, f'{bone}_l': leg * left, f'{bone}_r': leg * (1 - left)})
        for r in range(rows):
            for s in range(seg):
                if open_front and s in (seg - 1, 0):
                    continue
                a, b = r * seg + s, r * seg + (s + 1) % seg
                fl.append([a, a + seg, b + seg, b])
                fm.append(mat)
                hem = band and r >= rows - band
                edge = open_front and s in (1, seg - 2)
                if hem or edge:
                    # лента чуть снаружи ткани
                    quad = [a, a + seg, b + seg, b]
                    start = len(vl)
                    for q in quad:
                        out = Vector((vl[q].x, vl[q].y - y_mid[q // seg], 0)).normalized()
                        vl.append(vl[q] + out * 0.003)
                        wl.append(wl[q])
                    fl.append([start, start + 1, start + 2, start + 3])
                    fm.append('orn' if hem else front)
                    if hem:
                        top = (rows - band)
                        v0, v1 = (r - top) / band, (r + 1 - top) / band
                        u0, u1 = s / seg * 18, (s + 1) / seg * 18
                        fuv.append((len(fl) - 1, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]))
                    else:
                        c0, c1 = r / rows * 6, (r + 1) / rows * 6
                        fuv.append((len(fl) - 1, [(c0, 0), (c1, 0), (c1, 1), (c0, 1)]))
        table = dict(fuv)
        ob = make(name, vl, fl, wl, lambda n: fm[n], [table.get(n, [(0, 0)] * 4) for n in range(len(fl))])
        for m in ob.data.materials:
            m.use_backface_culling = False
        return ob

    skirt('coat', knee_z - 0.12, 0.11, 'cloth', open_front=True, band=2)
    skirt('skirt', knee_z - 0.22, 0.17, 'cloth', band=2)
    belt_ring = skirt('belt', waist_z - 0.06, 0.0, 'trim', rows=2)
    belt_ring.scale = (1.0, 1.0, 1.0)

    # --- волосы и тақия ---
    female = gender == 'female'
    line = [(0.0, 0.062), (0.045, 0.058), (0.07, 0.038), (0.105, 0.034), (0.125, -0.02), (0.16, -0.055)]

    def above_hairline(c):
        d = c.y - eye_y
        z = line[-1][1]
        if d <= line[0][0]:
            z = line[0][1]
        else:
            for (d0, z0), (d1, z1) in zip(line, line[1:]):
                if d0 <= d <= d1:
                    z = z0 + (z1 - z0) * (d - d0) / (d1 - d0)
                    break
        return c.z - eye_z - z + (0.006 if female else 0.0)

    scalp = [f for f in parts['head'] if above_hairline(center(f)) > -0.02]
    hair_uv = lambda c: (around(c) * 2, (c.z - eye_z) * 7)
    top = lambda c: max(0.0, min(1.0, (c.z - eye_z - 0.05) / 0.06))
    cloth('hair_short', scalp, 'hair', 0.006, keep=above_hairline, uvf=hair_uv)
    cloth('hair_long', scalp, 'hair', 0.012, keep=above_hairline, uvf=hair_uv)
    cloth('hair_bun', scalp, 'hair', 0.008, keep=above_hairline, uvf=hair_uv)
    # Женская основа: объём сверху и прямой пробор
    cloth('hair_f', scalp, 'hair',
          lambda c: 0.008 + 0.017 * top(c) - 0.007 * max(0.0, 1 - abs(c.x) / 0.007) * top(c),
          keep=above_hairline, uvf=hair_uv)
    make_hair(co, parts, scalp, eye_z, eye_y, arm, make, waist_z)

    cap_base = eye_z + 0.066
    cap = [f for f in parts['head'] if center(f).z > cap_base - 0.025]
    cloth('hat', cap, 'cloth2', 0.0165, keep=lambda c: c.z - cap_base - 0.013)
    cloth('hat_band', cap, 'orn', 0.017, keep=lambda c: min(c.z - cap_base, cap_base + 0.013 - c.z),
          uvf=lambda c: (around(c) * 1.5, (c.z - cap_base) / 0.013))

    OUT.mkdir(parents=True, exist_ok=True)
    if __import__('os').environ.get('WEAR'):  # только гардероб: свой файл без тела и движений
        for ob in [o for o in bpy.data.objects if o.type == 'MESH']:
            bpy.data.objects.remove(ob)
        import wardrobe
        wardrobe.sew({**locals(), 'AROUND': AROUND}, material)
        bpy.ops.export_scene.gltf(filepath=str(OUT / f'wear_{gender}.glb'), export_format='GLB', export_animations=False, export_apply=False, export_yup=True)
        return
    animate(rig_ob, gender)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{gender}.glb'), export_format='GLB',
                              export_animation_mode='ACTIONS', export_apply=False, export_yup=True,
                              export_image_format='JPEG', export_image_quality=90)


def paint_face(gender, mat, flist, co, loops, normals, eyes, mouth_z, make, vw):
    """Лицо рисуется прямо в развёртке: брови, ресницы, губы, румянец.

    Текстура умножается на цвет кожи, поэтому белый значит «без изменений».
    """
    size = 1024
    female = gender == 'female'
    all_uv = np.array([uv for f in flist for uv in loops[tuple(f)]])
    low, span = all_uv.min(0), all_uv.max(0) - all_uv.min(0)
    face_uv = [[tuple((np.array(uv) - low) / span) for uv in loops[tuple(f)]] for f in flist]

    rng = np.random.default_rng(7)
    noise = rng.random((size, size))
    soft = (noise + np.roll(noise, 1, 0) + np.roll(noise, 1, 1) + np.roll(noise, (2, 2), (0, 1))) / 4
    image = np.ones((size, size, 3)) * (1 + (soft - 0.5) * 0.05)[..., None]
    eye_x, eye_y, eye_z = abs(eyes[0].x), eyes[0].y, eyes[0].z

    def mix(color, amount):
        return 1 + (np.array(color) - 1) * np.clip(amount, 0, 1)[..., None]

    def shade(pos, grain):
        x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
        front = np.clip((eye_y + 0.035 - y) / 0.015, 0, 1)
        out = np.ones(x.shape + (3,))
        ax = np.abs(x)

        cheek = np.exp(-(((ax - 0.042) / 0.018) ** 2 + ((z - eye_z + 0.038) / 0.015) ** 2)) * front
        out *= mix((1.0, 0.83, 0.84) if female else (1.0, 0.93, 0.91), cheek)

        u = (ax - 0.033) / 0.024
        arc = eye_z + 0.022 + (0.0025 if female else 0.0005) - 0.005 * u * u - (0.001 * u if female else 0)
        thick = (0.0028 if female else 0.0045) * np.clip(1.15 - np.abs(u) * (0.75 if female else 0.45), 0.2, 1)
        brow = np.clip((1 - ((z - arc) / thick) ** 2) * 2.2, 0, 1) * np.clip((1.05 - np.abs(u)) * 6, 0, 1) * front
        hairs = 0.72 + 0.5 * grain
        out *= mix((0.24, 0.18, 0.15), brow * hairs)

        e = (ax - eye_x) / 0.0175
        lid = eye_z + 0.0058 * np.clip(1 - e * e, 0, 1) + 0.0004
        wing = np.clip(e - 0.55, 0, 1) * (0.006 if female else 0.0)
        line = np.exp(-(((z - lid - wing) / (0.0019 if female else 0.0012)) ** 2))
        line *= np.clip((1.3 - np.abs(e)) * 4, 0, 1) * front
        out *= mix((0.12, 0.08, 0.08), line * (1.0 if female else 0.6))
        if female:
            shadow = np.exp(-(((z - lid - 0.005) / 0.0045) ** 2) - ((e - 0.2) / 0.9) ** 2) * front
            out *= mix((0.86, 0.72, 0.70), shadow)

        width, height = (0.024, 0.0105) if female else (0.025, 0.0085)
        lips = 1 - (x / width) ** 2 - ((z - mouth_z) / height) ** 2
        lips = np.clip(lips * 3.5, 0, 1) * np.clip((eye_y + 0.012 - y) / 0.008, 0, 1)
        out *= mix((0.92, 0.56, 0.58) if female else (0.88, 0.66, 0.62), lips)
        part = np.exp(-(((z - mouth_z) / 0.0011) ** 2)) * np.clip((width - ax) / 0.006, 0, 1) * front
        out *= mix((0.55, 0.35, 0.36), part * lips)

        if not female:
            beard = np.clip((mouth_z + 0.02 - z) / 0.02, 0, 1) * np.clip((eye_y + 0.07 - y) / 0.03, 0, 1)
            out *= mix((0.86, 0.86, 0.88), beard * (0.4 + grain))
        return out

    for f, uv in zip(flist, face_uv):
        pos3 = np.array([co[i] for i in f])
        pix = np.array(uv) * (size - 1)
        for tri in ((0, 1, 2), (0, 2, 3)):
            a, b, c = pix[list(tri)]
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
            det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(det) < 1e-9 or x1 < x0 or y1 < y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            l0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / det
            l1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / det
            l2 = 1 - l0 - l1
            inside = (l0 >= -0.04) & (l1 >= -0.04) & (l2 >= -0.04)
            if not inside.any():
                continue
            p = pos3[list(tri)]
            pos = l0[..., None] * p[0] + l1[..., None] * p[1] + l2[..., None] * p[2]
            colors = shade(pos, noise[gy, gx]) * (1 + (soft[gy, gx] - 0.5) * 0.05)[..., None]
            image[gy[inside], gx[inside]] = colors[inside]

    img = bpy.data.images.new(f'face_{gender}', size, size, alpha=True)
    rgba = np.ones((size, size, 4), np.float32)
    rgba[..., :3] = np.clip(image, 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = img
    mat.node_tree.links.new(tex.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])

    ids = sorted({i for f in flist for i in f})
    idx = {v: n for n, v in enumerate(ids)}
    make('skin_head', [co[i] for i in ids], [[idx[i] for i in f] for f in flist],
         [vw.get(i, {}) for i in ids], lambda _n: 'face', face_uv)


def make_hair(co, parts, scalp, eye_z, eye_y, arm, make, waist_z):
    neck_z = arm.bones['neck_01'].head_local.z
    body = [co[i] for key in ('torso', 'hips', 'head') for f in parts[key] for i in f]
    skull = [co[i] for f in scalp for i in f if co[i].z > eye_z]
    half_x = max(abs(p.x) for p in skull) + 0.016
    back_y = max(p.y for p in skull) + 0.018

    def surface(z, front, x_lim=0.14):
        ys = [p.y for p in body if abs(p.z - z) < 0.03 and abs(p.x) < x_lim]
        return (min(ys) if front else max(ys)) if ys else 0.0

    def weight(z):
        head = max(0.0, min(1.0, (z - neck_z + 0.04) / 0.1))
        chest = max(0.0, min(1.0, (z - (waist_z + 0.14)) / 0.2))
        return {'head': head, 'spine_03': (1 - head) * chest, 'spine_02': (1 - head) * (1 - chest)}

    def sheet(name, rows, seg, point, mat='hair'):
        vl, wl, fl, uv = [], [], [], []
        for r in range(rows + 1):
            for s in range(seg + 1):
                p = point(r / rows, s / seg)
                vl.append(p)
                wl.append(weight(p.z))
        for r in range(rows):
            for s in range(seg):
                a = r * (seg + 1) + s
                fl.append([a, a + 1, a + seg + 2, a + seg + 1])
                u0, u1, v0, v1 = s / seg * 8, (s + 1) / seg * 8, r / rows * 2, (r + 1) / rows * 2
                uv.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        ob = make(name, vl, fl, wl, lambda _n: mat, uv)
        for m in ob.data.materials:
            m.use_backface_culling = False
        return ob

    def tube(path, radius, vl, wl, fl, uv, seg=10, twist=0.0):
        """Прядь вдоль пути; radius(t) задаёт толщину."""
        start = len(vl)
        steps = len(path) - 1
        for r, p in enumerate(path):
            d = (path[min(r + 1, steps)] - path[max(r - 1, 0)]).normalized()
            one = d.orthogonal().normalized() if abs(d.z) > 0.999 else d.cross(Vector((0, 1, 0))).normalized()
            two = d.cross(one)
            for s in range(seg):
                ang = 2 * math.pi * s / seg + twist * r
                q = p + (one * math.cos(ang) + two * math.sin(ang) * 0.6) * radius(r / steps)
                vl.append(q)
                wl.append(weight(q.z))
        for r in range(steps):
            for s in range(seg):
                a, b = start + r * seg + s, start + r * seg + (s + 1) % seg
                fl.append([a, b, b + seg, a + seg])
                u0, u1 = s / seg * 2, (s + 1) / seg * 2
                uv.append([(u0, r / 6), (u1, r / 6), (u1, (r + 1) / 6), (u0, (r + 1) / 6)])

    def strands(name, items, mat='hair'):
        vl, wl, fl, uv = [], [], [], []
        for path, radius in items:
            tube(path, radius, vl, wl, fl, uv)
        make(name, vl, fl, wl, lambda _n: mat, uv)

    def curve(points, n):
        """Плавная кривая через опорные точки (Catmull-Rom)."""
        pts = [points[0], *points, points[-1]]
        out = []
        for k in range(len(points) - 1):
            a, b, c, d = pts[k:k + 4]
            for i in range(n):
                t = i / n
                out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                                  + (3 * b - a - 3 * c + d) * t * t * t))
        out.append(points[-1])
        return out

    # Длинные мужские
    def male_long(t, s):
        a = math.pi * s
        x = half_x * math.cos(a) * (1.0 + 0.2 * t)
        y = eye_y + 0.075 + (back_y - eye_y - 0.075) * math.sin(a) + 0.04 * t
        return Vector((x, y, eye_z + 0.03 - 0.3 * t))

    sheet('hair_long_back', 10, 20, male_long)

    # Распущенные волнистые волосы до середины спины
    def flow(t, s):
        start = 40 - 54 * min(1.0, t / 0.28)  # сверху пряди начинаются за висками
        a = math.radians(start + (180 - 2 * start) * s)  # 0 и 180 градусов: виски
        z = eye_z + 0.075 - 0.55 * t
        drop = min(1.0, t / 0.25)
        wave = 0.01 * math.sin(t * 17 + s * 25) * drop
        # верх спрятан под шапкой волос, чтобы не было видно края
        tuck = 0.024 * max(0.0, 1 - t / 0.16)
        x = (half_x - tuck + 0.03 * t + wave) * math.cos(a)
        deep = back_y - eye_y - 0.05 - tuck
        y = eye_y + 0.075 + deep * math.sin(a) + wave
        if math.sin(a) > 0.2:
            y = max(y, surface(z, False) + 0.028 + wave)
        # крайние пряди переходят через плечи на грудь
        edge = max(0.0, 1 - min(s, 1 - s) / 0.2)
        forward = edge * max(0.0, min(1.0, (t - 0.22) / 0.3))
        if forward:
            y += (surface(z, True) - 0.03 + wave - y) * forward
            x += (math.copysign(0.105 - 0.05 * (1 - edge), x) - x) * forward
        ragged = 0.035 * abs(math.sin(s * 31)) * max(0.0, t - 0.7) / 0.3
        return Vector((x, y, z + ragged))

    sheet('hair_flow', 26, 40, flow)

    locks, braids, ties, wisps = [], [], [], []
    for sign in (1, -1):
        temple = Vector((sign * (half_x - 0.012), eye_y + 0.045, eye_z + 0.055))
        cheek = Vector((sign * (half_x + 0.008), eye_y + 0.05, eye_z - 0.05))
        collar = Vector((sign * 0.085, surface(neck_z - 0.04, True) - 0.012, neck_z - 0.04))
        chest = Vector((sign * 0.105, surface(neck_z - 0.2, True) - 0.025, neck_z - 0.2))
        locks.append((curve([temple, cheek, collar, chest], 8), lambda t: 0.009 * (1 - t * t) + 0.001))
        jaw = Vector((sign * (half_x + 0.004), eye_y + 0.035, eye_z - 0.085))
        wisps.append((curve([temple, cheek, jaw], 8), lambda t: 0.005 * (1 - t) + 0.001))

        # Қос бұрым: две косы ложатся на грудь
        path = curve([
            Vector((sign * (half_x - 0.02), eye_y + 0.11, eye_z - 0.02)),
            Vector((sign * 0.092, eye_y + 0.085, eye_z - 0.1)),
            Vector((sign * 0.095, surface(neck_z - 0.04, True) - 0.014, neck_z - 0.045)),
            Vector((sign * 0.11, surface(neck_z - 0.2, True) - 0.032, neck_z - 0.2)),
            Vector((sign * 0.09, surface(waist_z + 0.08, True) - 0.04, waist_z + 0.08)),
        ], 14)
        for k in range(3):  # три пряди, переплетённые по синусоидам
            phase = 2 * math.pi * k / 3
            weave = []
            for i, p in enumerate(path):
                t = i / (len(path) - 1)
                swing = 0.017 * (1 - 0.4 * t)
                angle = i * 0.75 + phase
                weave.append(p + Vector((swing * math.sin(angle), 0.6 * swing * math.sin(2 * angle), 0)))
            braids.append((weave, lambda t: 0.016 * (1 - 0.4 * t)))
        end = path[-1]
        ties.append(([end + Vector((0, 0, 0.012)), end + Vector((0, 0, -0.012))], lambda t: 0.017))
        for off in (-0.008, 0.0, 0.008):
            ties.append(([end + Vector((off, 0, -0.012)), end + Vector((off * 2, 0, -0.07))], lambda t: 0.0035 + 0.003 * t))

    strands('hair_locks', locks)
    strands('braids', braids)
    strands('braid_ties', ties, 'trim')
    strands('hair_wisps', wisps)

    # Высокий пучок из витых прядей
    top_z = max(p.z for p in skull)
    crown = Vector((0, eye_y + 0.115, top_z + 0.022))
    coil = []
    for k in range(4):
        path = []
        for i in range(30):
            t = i / 29
            a = t * 2 * math.pi * 1.6 + k * math.pi / 2
            r = 0.05 * math.sin(math.pi * (0.12 + 0.8 * t))
            path.append(crown + Vector((r * math.cos(a), r * math.sin(a) * 0.9, -0.035 + 0.085 * t)))
        coil.append((path, lambda t: 0.022 * math.sin(math.pi * (0.1 + 0.85 * t))))
    strands('bun_high', coil)

    # Үкі: перья на женской тақие
    feathers = []
    base = Vector((0, eye_y + 0.075, top_z + 0.018))
    for dx, dy, h in ((0, 0, 0.13), (-0.035, 0.015, 0.1), (0.035, 0.015, 0.1), (-0.015, -0.02, 0.09), (0.018, -0.02, 0.085)):
        tip = base + Vector((dx * 1.6, dy + 0.03, h))
        feathers.append((curve([base, base + Vector((dx * 0.6, dy * 0.5, h * 0.65)), tip], 8),
                         lambda t: 0.012 * math.sin(math.pi * (0.08 + 0.88 * t))))
    strands('uki', feathers, 'feather')


def animate(rig_ob, gender):
    """Ключи задаются вращениями вокруг осей сцены: X вправо, Y назад, Z вверх."""
    bpy.context.view_layer.objects.active = rig_ob
    rig_ob.animation_data_create()
    pose = rig_ob.pose.bones
    rest = {b.name: b.bone.matrix_local.to_quaternion() for b in pose}

    def key(frame, rots, drop=0.0):
        for b in pose:
            b.rotation_mode = 'QUATERNION'
            q = Matrix.Identity(3)
            for axis, deg in rots.get(b.name, []):
                q = Matrix.Rotation(math.radians(deg), 3, axis) @ q
            b.rotation_quaternion = rest[b.name].inverted() @ q.to_quaternion() @ rest[b.name]
            b.keyframe_insert('rotation_quaternion', frame=frame)
        root = pose['pelvis']
        root.location = rest['pelvis'].inverted() @ (rest['Root'] @ Vector() + Vector((0, 0, -drop)))
        root.keyframe_insert('location', frame=frame)

    # Руки в исходной позе разведены, опускаем их вдоль тела
    down = 36
    def arms(extra_l=(), extra_r=()):
        return {'upperarm_l': [('Y', down), *extra_l], 'upperarm_r': [('Y', -down), *extra_r]}

    def action(name, frames):
        act = bpy.data.actions.new(name)
        rig_ob.animation_data.action = act
        for f in frames:
            key(*f)

    action('idle', [(1, {**arms(), 'lowerarm_l': [('X', -8)], 'lowerarm_r': [('X', -8)]}),
                    (30, {**arms(), 'spine_02': [('X', 1.5)], 'head': [('Z', 3)],
                          'lowerarm_l': [('X', -12)], 'lowerarm_r': [('X', -12)]}),
                    (60, {**arms(), 'lowerarm_l': [('X', -8)], 'lowerarm_r': [('X', -8)]})])

    walk = []
    for i in range(9):
        a = math.sin(i / 8 * 2 * math.pi)
        c = math.cos(i / 8 * 2 * math.pi)
        walk.append((1 + i * 3, {
            'thigh_l': [('X', -28 * a)], 'thigh_r': [('X', 28 * a)],
            'calf_l': [('X', 10 + 35 * max(0, c))], 'calf_r': [('X', 10 + 35 * max(0, -c))],
            'spine_02': [('Z', 4 * a)], **arms([('X', 24 * a)], [('X', -24 * a)]),
            'lowerarm_l': [('X', -18)], 'lowerarm_r': [('X', -18)]}, 0.025 * abs(c)))
    action('walk', walk)

    sit = {'thigh_l': [('X', -86)], 'thigh_r': [('X', -86)], 'calf_l': [('X', 86)], 'calf_r': [('X', 86)],
           **arms([('X', -22)], [('X', -22)]), 'lowerarm_l': [('X', -35)], 'lowerarm_r': [('X', -35)]}
    action('sit', [(1, sit, 0.40), (30, sit, 0.40)])

    # Бег: колено высоко, корпус вперёд, локти согнуты
    run = []
    for i in range(9):
        a = math.sin(i / 8 * 2 * math.pi)
        c = math.cos(i / 8 * 2 * math.pi)
        run.append((1 + i * 2, {
            'spine_01': [('X', 7)], 'spine_03': [('X', 5), ('Z', 9 * a)], 'head': [('X', -9), ('Z', -7 * a)],
            'thigh_l': [('X', -12 - 38 * a)], 'thigh_r': [('X', -12 + 38 * a)],
            'calf_l': [('X', 22 + 74 * max(0, c) + 18 * max(0, -a))], 'calf_r': [('X', 22 + 74 * max(0, -c) + 18 * max(0, a))],
            'foot_l': [('X', 16 * max(0, -a))], 'foot_r': [('X', 16 * max(0, a))],
            **arms([('X', 46 * a)], [('X', -46 * a)]),
            'lowerarm_l': [('X', -78)], 'lowerarm_r': [('X', -78)]}, 0.05 - 0.05 * abs(a)))
    action('run', run)

    # Ловит такси: правая рука поднята и машет
    wave = []
    for i in range(9):
        a = math.sin(i / 8 * 4 * math.pi)
        wave.append((1 + i * 4, {**arms(), 'upperarm_r': [('Y', 78 + 5 * a), ('X', -12)], 'lowerarm_r': [('Y', 38 + 22 * a), ('X', -10)],
                                 'lowerarm_l': [('X', -10)], 'spine_03': [('Y', -3)], 'head': [('Z', 6)]}, 0.0))
    action('wave', wave)

    # Несёт коробку: руки держат, ноги идут; hold — стоит с коробкой
    grip = {'upperarm_l': [('Y', down + 2), ('X', -16)], 'upperarm_r': [('Y', -down - 2), ('X', -16)],
            'lowerarm_l': [('Y', 14), ('X', -58), ('Z', -30)], 'lowerarm_r': [('Y', -14), ('X', -58), ('Z', 30)]}
    action('carry', [(f, {**{k: v for k, v in rots.items() if 'arm' not in k}, 'spine_01': [('X', -3)], **grip}, drop) for f, rots, drop in walk])
    action('hold', [(1, {**grip}), (30, {**grip, 'spine_02': [('X', 1.5)], 'head': [('Z', 4)]}), (60, {**grip})])

    # Коньки: наклон вперёд, толчок ногой в сторону и назад
    skate = []
    for i in range(9):
        a = math.sin(i / 8 * 2 * math.pi)
        left, right = max(0.0, a), max(0.0, -a)
        skate.append((1 + i * 4, {
            'spine_01': [('X', 16)], 'spine_03': [('X', 8), ('Z', 7 * a)], 'head': [('X', -14)],
            'thigh_l': [('X', -22 + 42 * left), ('Y', -22 * left)], 'thigh_r': [('X', -22 + 42 * right), ('Y', 22 * right)],
            'calf_l': [('X', 40 - 26 * left)], 'calf_r': [('X', 40 - 26 * right)],
            **arms([('X', 34 * a), ('Y', -14)], [('X', -34 * a), ('Y', 14)]),
            'lowerarm_l': [('X', -30)], 'lowerarm_r': [('X', -30)]}, 0.07))
    action('skate', skate)

    # Қара жорға: руки в стороны, волна плечами, пружинящие колени
    dance = []
    for i in range(9):
        a = math.sin(i / 8 * 4 * math.pi)
        b = math.sin(i / 8 * 2 * math.pi)
        dance.append((1 + i * 3, {
            'upperarm_l': [('Y', -18 - 14 * a), ('X', -20)], 'upperarm_r': [('Y', 18 - 14 * a), ('X', -20)],
            'lowerarm_l': [('X', -55 - 20 * a)], 'lowerarm_r': [('X', -55 + 20 * a)],
            'clavicle_l': [('Y', -12 * a)], 'clavicle_r': [('Y', -12 * a)],
            'spine_01': [('Z', 14 * b)], 'spine_03': [('Y', 7 * a)], 'head': [('Y', -6 * a)],
            'thigh_l': [('X', -10 - 6 * a)], 'thigh_r': [('X', -10 + 6 * a)],
            'calf_l': [('X', 20 + 10 * a)], 'calf_r': [('X', 20 - 10 * a)]}, 0.03 + 0.015 * a))
    action('dance', dance)
    rig_ob.animation_data.action = None


for g in ('male', 'female'):
    build(g)
    print('built', g)
