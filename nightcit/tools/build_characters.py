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
OUT = Path(__file__).resolve().parent.parent / 'public/models'


def conv(x, y, z):  # MakeHuman (дм, Y вверх) -> Blender (м, Z вверх, лицом в -Y)
    return Vector((x, -z, y)) / 10


def load_base():
    verts, faces, group = [], {}, None
    for line in open(DATA / '3dobjs/base.obj'):
        p = line.split()
        if not p:
            continue
        if p[0] == 'v':
            verts.append([float(v) for v in p[1:4]])
        elif p[0] == 'g':
            group = p[1]
        elif p[0] == 'f':
            faces.setdefault(group, []).append([int(v.split('/')[0]) - 1 for v in p[1:]])
    return verts, faces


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


def build(gender):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts, faces = load_base()
    # Центральноазиатские черты: смесь форм asian и caucasian
    apply_target(verts, f'macrodetails/asian-{gender}-young', 0.7)
    apply_target(verts, f'macrodetails/caucasian-{gender}-young', 0.3)
    apply_target(verts, f'macrodetails/universal-{gender}-young-averagemuscle-averageweight', 1.0)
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
        'shirt': material('shirt', (240, 238, 232)),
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

    def make(name, vlist, flist, wlist, mat_of):
        me = bpy.data.meshes.new(name)
        me.from_pydata(vlist, [], flist)
        used = sorted({mat_of(i) for i in range(len(flist))})
        for u in used:
            me.materials.append(mats[u])
        for i, poly in enumerate(me.polygons):
            poly.material_index = used.index(mat_of(i))
            poly.use_smooth = True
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

    def cloth(name, flist, mat, offset, rounds=0, keep=None, trim=None):
        """Слой по форме тела. keep(p) >= 0 оставляет точку; край режется ровно."""
        pos = smoothed(flist, rounds)
        nrm = face_normals(flist, pos)
        pts = {i: (pos[i] + nrm[i] * offset, vw.get(i, {}), co[i]) for i in pos}
        vl, wl, out, mats_of, cache = [], [], [], [], {}

        def emit(key, p, w):
            if key not in cache:
                cache[key] = len(vl)
                vl.append(p)
                wl.append(w)
            return cache[key]

        for f in flist:
            for tri in ((f[0], f[1], f[2]), (f[0], f[2], f[3])):
                h = [keep(pts[i][2]) if keep else 1.0 for i in tri]
                poly, src = [], []
                for k in range(3):
                    a, b = tri[k], tri[(k + 1) % 3]
                    ha, hb = h[k], h[(k + 1) % 3]
                    if ha >= 0:
                        poly.append(emit(a, pts[a][0], pts[a][1]))
                        src.append(pts[a][2])
                    if (ha >= 0) != (hb >= 0):
                        if a > b:
                            a, b, ha, hb = b, a, hb, ha
                        t = ha / (ha - hb)
                        w = {n: pts[a][1].get(n, 0) * (1 - t) + pts[b][1].get(n, 0) * t for n in {*pts[a][1], *pts[b][1]}}
                        poly.append(emit((a, b), pts[a][0].lerp(pts[b][0], t), w))
                        src.append(pts[a][2].lerp(pts[b][2], t))
                if len(poly) >= 3:
                    out.append(poly)
                    mid = sum(src, Vector()) / len(src)
                    mats_of.append('trim' if trim and trim(mid) else mat)
        return make(name, vl, out, wl, lambda n: mats_of[n])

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

    subset('skin_head', parts['head'], 'skin')
    front = [f for f in parts['head'] if center(f).y < eye_y + 0.025]

    def lips_shape(c):
        return 1 - (c.x / 0.024) ** 2 - ((c.z - mouth_z) / 0.0095) ** 2

    def brow_shape(c):
        u = (abs(c.x) - 0.033) / 0.021
        arc = eye_z + 0.0205 - 0.004 * u * u
        return 1 - u * u - ((c.z - arc) / 0.0042) ** 2

    near_mouth = [f for f in front if abs(center(f).x) < 0.04 and abs(center(f).z - mouth_z) < 0.022]
    near_brow = [f for f in front if 0.004 < abs(center(f).x) < 0.066 and eye_z < center(f).z < eye_z + 0.045]
    cloth('lips', near_mouth, 'lips', 0.0006, keep=lips_shape)
    cloth('brows', near_brow, 'brows', 0.0012, keep=brow_shape)
    subset('skin_hands', parts['hand'], 'skin')
    subset('skin_forearm', parts['forearm'], 'skin')
    subset('skin_shin', parts['shin'], 'skin')

    for side in ('l', 'r'):
        flist = faces[f'helper-{side}-eye']
        mid = sum((center(f) for f in flist), Vector()) / len(flist)

        def eye_mat(n, flist=flist, mid=mid):
            return 'iris' if (center(flist[n]) - mid).normalized().y < -0.9 else 'white'
        subset(f'eyes_{side}', flist, eye_mat)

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

    # --- полы, юбка, чапан: кольца вокруг бёдер ---
    hips_z = arm.bones['thigh_l'].head_local.z
    knee_z = arm.bones['calf_l'].head_local.z
    waist_z = hips_z + 0.13

    def ring_extent(z):
        pts = [co[i] for f in parts['hips'] + parts['torso'] + parts['thigh'] + parts['shin'] for i in f
               if abs(co[i].z - z) < 0.035]
        xs, ys = [p.x for p in pts], [p.y for p in pts]
        return max(abs(min(xs)), max(xs)), (max(ys) - min(ys)) / 2, (max(ys) + min(ys)) / 2

    def skirt(name, hem_z, flare, mat, open_front=False, rows=14, seg=40, band=None):
        hx, hy, cy = ring_extent(hips_z)
        wx, wy, wcy = ring_extent(waist_z)
        vl, wl, fl, fm = [], [], [], []
        for r in range(rows + 1):
            t = r / rows
            z = waist_z + (hem_z - waist_z) * t
            k = min(1.0, t * 3.5)
            rx = wx + 0.022 + (hx - wx) * k + flare * t
            ry = wy + 0.022 + (hy - wy) * k + flare * t
            y0 = wcy + (cy - wcy) * k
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
                edge = band and (r >= rows - band or (open_front and s in (1, seg - 2)))
                fm.append('trim' if edge else mat)
        ob = make(name, vl, fl, wl, lambda n: fm[n])
        for m in ob.data.materials:
            m.use_backface_culling = False
        return ob

    skirt('coat', knee_z - 0.12, 0.11, 'cloth', open_front=True, band=2)
    skirt('skirt', knee_z - 0.22, 0.17, 'cloth', band=2)
    belt_ring = skirt('belt', waist_z - 0.06, 0.0, 'trim', rows=2)
    belt_ring.scale = (1.0, 1.0, 1.0)

    # --- волосы и тақия ---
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
        return c.z - eye_z - z

    scalp = [f for f in parts['head'] if above_hairline(center(f)) > -0.02]
    cloth('hair_short', scalp, 'hair', 0.006, keep=above_hairline)
    cloth('hair_long', scalp, 'hair', 0.012, keep=above_hairline)
    cloth('hair_bun', scalp, 'hair', 0.008, keep=above_hairline)
    head_top = max(co[i].z for f in parts['head'] for i in f)
    crown_y = sum(co[i].y for f in scalp for i in f) / (4 * len(scalp))

    def add_shape(name, radius, loc, scale, mat, bone='head'):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=radius)
        bm.verts.index_update()
        vl = [Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + loc for v in bm.verts]
        fl = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        return make(name, vl, fl, [{bone: 1.0}] * len(vl), lambda _n: mat)

    add_shape('hair_bun_ball', 0.055, Vector((0, crown_y + 0.075, head_top - 0.055)), (1, 1, 1), 'hair')

    # Длинные волосы: полукруглая прядь от макушки до лопаток
    vl, fl, wl = [], [], []
    rows, seg, length = 10, 20, 0.36
    skull = [co[i] for f in scalp for i in f if co[i].z > eye_z]
    half_x = max(abs(p.x) for p in skull) + 0.014
    back_y = max(p.y for p in skull) + 0.014
    for r in range(rows + 1):
        t = r / rows
        for s in range(seg + 1):
            a = math.pi * s / seg
            x = half_x * math.cos(a) * (1.0 + 0.2 * t)
            y = eye_y + 0.07 + (back_y - eye_y - 0.07) * math.sin(a) + 0.045 * t
            z = eye_z + 0.03 - length * t
            vl.append(Vector((x, y, z)))
            low = min(1.0, max(0.0, (t - 0.25) / 0.5))
            wl.append({'head': 1 - low, 'spine_03': low})
    for r in range(rows):
        for s in range(seg):
            a = r * (seg + 1) + s
            fl.append([a, a + 1, a + seg + 2, a + seg + 1])
    ob = make('hair_long_back', vl, fl, wl, lambda _n: 'hair')
    ob.data.materials[0].use_backface_culling = False

    cap_base = eye_z + 0.066
    cap = [f for f in parts['head'] if center(f).z > cap_base - 0.025]
    cloth('hat', cap, 'cloth2', 0.0165, keep=lambda c: c.z - cap_base - 0.013)
    cloth('hat_band', cap, 'trim', 0.017, keep=lambda c: min(c.z - cap_base, cap_base + 0.013 - c.z))

    animate(rig_ob, gender)
    OUT.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{gender}.glb'), export_format='GLB',
                              export_animation_mode='ACTIONS', export_apply=False, export_yup=True)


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
