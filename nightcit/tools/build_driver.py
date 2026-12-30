"""Водитель и телефон в салоне: python3 tools/build_driver.py выход.glb папка/makehuman папка/iphone_17
Кисти — базовая модель MakeHuman (CC0), пальцы согнуты вокруг обода здесь; телефон — «IPhone 17 - Free Model», SetixOwyy, CC BY 4.0, без логотипа.
Правая кисть: ноль — середина обода, наружу от руля −X, к водителю +Y, вверх +Z. Левую игра зеркалит. Рукав — от запястья вдоль +Y."""
import json
import math
import sys
from pathlib import Path

import numpy as np
import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, lathe, mat, obj_from, rbox, tube  # noqa: F401
from cockpit_kit import plane

OUT, HUMAN, PHONE = Path(sys.argv[1]), Path(sys.argv[2]) / 'makehuman' / 'data', Path(sys.argv[3])
mat('skin', (255, 255, 255), 0.55)
mat('skin_nail', (255, 226, 214), 0.35)
mat('sleeve', (250, 250, 250), 0.92)
mat('cuff', (225, 225, 225), 0.95)
mat('denim', (44, 52, 78), 0.95)
mat('shoe', (24, 22, 22), 0.6)
mat('phone_glass', (6, 6, 8), 0.06)
mat('phone_body', (150, 156, 168), 0.3, 0.6)
mat('phone_lens', (3, 3, 12), 0.05)
mat('mount', (20, 20, 22), 0.7)
mat('screen_phone', (0, 8, 8), 0.4)
RIM = 0.0165
unit = lambda v: v / np.linalg.norm(v)  # noqa: E731


def turn(axis, a):
    x, y, z = axis
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(a) * k + (1 - math.cos(a)) * k @ k


def hand():
    lines = (HUMAN / '3dobjs' / 'base.obj').read_text().splitlines()
    V = np.array([[float(t) for t in s.split()[1:4]] for s in lines if s.startswith('v ')]) * 0.1
    faces, group = [], ''
    for s in lines:
        if s.startswith('g '):
            group = s[2:].strip()
        elif s.startswith('f ') and group == 'body':
            faces.append([int(t.split('/')[0]) - 1 for t in s.split()[1:]])
    rig = json.loads((HUMAN / 'rigs' / 'default.mhskel').read_text())
    J = lambda n: V[rig['joints'][n]].mean(0)  # noqa: E731
    head, tail = (lambda b: J(rig['bones'][b]['head'])), (lambda b: J(rig['bones'][b]['tail']))
    weights = json.loads((HUMAN / 'rigs' / 'default_weights.mhw').read_text())['weights']
    wrist = head('wrist.R')
    f = unit(head('finger3-1.R') - wrist)
    u = head('finger2-1.R') - head('finger5-1.R')
    u = unit(u - f * (u @ f))
    n = np.cross(f, u)
    n = n if n[1] < 0 else -n  # ладонью вниз
    basis = np.stack([n, -f, u])  # −X наружу, +Y к водителю, +Z вверх
    to = lambda p: (p - centre) @ basis.T  # noqa: E731
    pose = {}

    def chain(names, turns):
        """каждая фаланга поворачивается вокруг своего сустава вместе с предыдущими; возвращает концы фаланг"""
        R, t, ends = np.eye(3), np.zeros(3), []
        for name, spins in zip(names, turns):
            at, r = head(name), np.eye(3)
            for axis, a in spins:
                r = r @ turn(axis, math.radians(a))
            t = t + R @ (at - r @ at)
            R = R @ r
            pose[name] = (R.copy(), t.copy())
            ends.append(R @ tail(name) + t)
        return np.array(ends)

    def search(cost, x, step, low, high):
        """спуск по одной переменной: углов мало, точности хватает"""
        best = cost(x)
        while step > 0.2:
            better = False
            for i in range(len(x)):
                for s in (step, -step):
                    y = x.copy()
                    y[i] = min(high[i], max(low[i], y[i] + s))
                    c = cost(y)
                    if c < best - 1e-9:
                        x, best, better = y, c, True
            if not better:
                step /= 2
        return x
    # пальцы охватывают обод: каждая фаланга ложится на него, большой палец — сверху, вдоль обода
    centre = head('finger3-1.R') + f * 0.002 + n * (RIM + 0.0135) - u * 0.004
    for k in (2, 3, 4, 5):
        names = [f'finger{k}-{i}.R' for i in (1, 2, 3)]
        axis = unit(np.cross(unit(tail(names[0]) - head(names[0])), n))
        side = {2: 4, 3: 0, 4: -3, 5: -8}[k]
        turns = lambda x: [[(n, x[3]), (axis, x[0])], [(axis, x[1])], [(axis, x[2])]]  # noqa: E731, B023

        def cost(x):
            e = to(chain(names, turns(x)))  # noqa: B023
            r = np.hypot(e[:, 0], e[:, 1]) - RIM - np.array([0.0095, 0.0085, 0.0045])
            return (r ** 2).sum() * 1e4 + ((x[:3] - [55, 60, 35]) ** 2).sum() * 2e-4 + (x[3] - side) ** 2 * 1e-3  # noqa: B023
        x = search(cost, np.array([50.0, 50, 30, side]), 16, [28, 40, 20, -12], [90, 105, 75, 15])
        chain(names, turns(x))
        print('палец', k, x.round())
    names = [f'finger1-{i}.R' for i in (1, 2, 3)]
    way = unit(tail(names[1]) - head(names[0]))
    a1, a2 = unit(np.cross(way, n)), unit(np.cross(way, u))
    turns = lambda x: [[(a1, x[0]), (a2, x[1])], [(a2, x[2]), (a1, x[4])], [(a2, x[3])]]  # noqa: E731

    def cost(x):
        e = to(chain(names, turns(x)))
        lie = ((e[2] - [0.004, RIM + 0.008, 0.068]) ** 2).sum() + ((e[1] - [0.0, RIM + 0.011, 0.042]) ** 2).sum()
        return lie * 1e4 + (x ** 2).sum() * 1e-4
    x = search(cost, np.zeros(5), 16, [-20, -45, -30, -30, -30], [60, 45, 55, 60, 45])
    chain(names, turns(x))
    print('большой', x.round())
    moved, total = np.zeros_like(V), np.zeros(len(V))
    for name, list_ in weights.items():
        R, t = pose.get(name, (np.eye(3), np.zeros(3)))
        for i, w in list_:
            moved[i] += w * (R @ V[i] + t)
            total[i] += w
    P = np.where(total[:, None] > 0, moved / np.maximum(total, 1e-9)[:, None], V)
    Q = to(P)
    keep_bones = {i for name, l in weights.items() if name.endswith('.R') and any(k in name for k in ('finger', 'metacarpal', 'wrist', 'lowerarm')) for i, w in l if w > 0.05}
    W = to(wrist[None])[0]
    print('запястье', W.round(3), 'поворот', np.linalg.det(basis).round(2))
    bm = bmesh.new()
    verts = {}
    tips = {k: to((pose[f'finger{k}-3.R'][0] @ tail(f'finger{k}-3.R') + pose[f'finger{k}-3.R'][1])[None])[0] for k in range(1, 6)}
    for face in faces:
        if not all(i in keep_bones for i in face) or min(Q[i][1] for i in face) > W[1] + 0.012:
            continue
        for i in face:
            if i not in verts:
                verts[i] = bm.verts.new(Q[i])
        bm.faces.new([verts[i] for i in face])
    bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v.co.y > W[1]], factor=0.3, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    print('граней', len(bm.faces), {k: v.round(3).tolist() for k, v in tips.items()})
    obj_from(bm, 'skin')
    return W


def done(name):
    from build_cars import shade
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    PARTS.clear()
    shade(o)
    return o


def sleeve(name, long, a, b, cuff):
    """рукав куртки: a — у запястья, b — дальний конец; складки волной"""
    rows, seg = 16, 18
    bm = bmesh.new()
    grid = []
    for i in range(rows + 1):
        k = i / rows
        r = a + (b - a) * k ** 0.8
        ring = []
        for j in range(seg):
            q = j / seg * math.tau
            fold = 0.0028 * math.sin(k * 26 + math.sin(q * 2 + k * 5) * 1.6) * (1 - 0.4 * k) * (0.6 + 0.4 * math.cos(q))
            ring.append(bm.verts.new((math.cos(q) * (r + fold) * 1.06, k * long, math.sin(q) * (r + fold) * 0.96)))
        grid.append(ring)
    for p, q in zip(grid, grid[1:]):
        for j in range(seg):
            bm.faces.new((p[j], q[j], q[(j + 1) % seg], p[(j + 1) % seg]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    obj_from(bm, 'sleeve')
    ball(material='sleeve', r=1, loc=(0, 0 if not cuff else long, 0), scale=((a if not cuff else b) * 1.05, 0.035, (a if not cuff else b) * 0.96), sub=3)
    if not cuff:
        ball(material='sleeve', r=1, loc=(0, long, 0), scale=(b * 1.05, 0.07, b * 0.96), sub=3)
    if cuff:
        lathe('cuff', [(a * 0.8, -0.006), (a * 1.0, -0.02), (a * 1.1, -0.008), (a * 1.12, 0.012), (a * 1.08, 0.03), (a * 1.0, 0.034)], (0, 0, 0), 22, rot=(math.radians(-90), 0, 0), caps=False)
    return done(name)


def limb(material, points, radii, folds=0.003):
    """штанина или рукав по точкам: круглые кольца поперёк пути, складки у сгибов"""
    P = [Vector(p) for p in points]
    bm = bmesh.new()
    grid, seg, n = [], 20, 26
    for i in range(n + 1):
        k = i / n * (len(P) - 1)
        j = min(int(k), len(P) - 2)
        t = k - j
        t = t * t * (3 - 2 * t) if 0 < j else t
        c, r = P[j].lerp(P[j + 1], t), radii[j] + (radii[j + 1] - radii[j]) * t
        way = (P[min(j + 1, len(P) - 1)] - P[j]).normalized()
        if t > 0.7 and j + 2 < len(P):
            way = way.lerp((P[j + 2] - P[j + 1]).normalized(), (t - 0.7) / 0.6).normalized()
        elif t < 0.3 and j:
            way = way.lerp((P[j] - P[j - 1]).normalized(), (0.3 - t) / 0.6).normalized()
        side = way.cross(Vector((0, 0, 1))).normalized() if abs(way.z) < 0.95 else Vector((1, 0, 0))
        up = side.cross(way)
        ring = []
        for q in range(seg):
            a = q / seg * math.tau
            w = r + folds * math.sin(k * 21 + math.sin(a * 2 + k * 4) * 1.8) + folds * 0.6 * math.sin(a * 5 + k * 9)
            ring.append(bm.verts.new(c + side * math.cos(a) * w + up * math.sin(a) * w * 0.94))
        grid.append(ring)
    for p, q in zip(grid, grid[1:]):
        for j in range(seg):
            bm.faces.new((p[j], q[j], q[(j + 1) % seg], p[(j + 1) % seg]))
    obj_from(bm, material)


def lap():
    """Что видно, если опустить глаза: полы куртки, джинсы, ботинки. Ноль — глаза водителя, вперёд −Y."""
    for s in (-1, 1):
        reach = 0.03 if s < 0 else 0.0  # правая нога на педали газа
        limb('denim', [(s * 0.09, 0.14, -0.70), (s * 0.13, -0.12, -0.70), (s * 0.165, -0.36, -0.705), (s * 0.15, -0.5 - reach, -0.88), (s * 0.13, -0.6 - reach, -1.06)], [0.094, 0.088, 0.066, 0.058, 0.056], 0.0035)
        rbox('shoe', (0.092, 0.25, 0.075), (s * 0.13, -0.68 - reach, -1.1), 0.032, 3, rot=(math.radians(28), 0, 0))
    ball('sleeve', 1, (0, 0.19, -0.5), scale=(0.185, 0.1, 0.27), sub=4)
    return done('driver_lap')


def phone():
    """Телефон в держателе на дефлекторе: лежит экраном к водителю (+Y), ноль — середина экрана"""
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(PHONE / 'scene.gltf'))
    k = 0.1496 / 0.982
    looks = {'Material.001': 'phone_glass', 'Material.002': 'phone_glass', 'Material.003': 'phone_lens', 'Material.004': 'phone_body', 'Material.005': 'mark', 'Material.006': 'phone_body'}
    for o in [o for o in bpy.context.scene.objects if o not in before]:
        if o.type != 'MESH':
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.transform(o.matrix_world)
        name = o.data.materials[0].name.split('.0')[0] + '.0' + o.data.materials[0].name.split('.0')[1][:2]
        if name == 'Material.006':  # логотип на задней крышке
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > -0.4], context='VERTS')
        bm.transform(Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(k, 4))
        obj_from(bm, looks[name])
    front = 0.012 * k + 0.0004
    # экран со скруглёнными углами; развёртка по всему прямоугольнику
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    w, h, c = 0.0332, 0.0722, 0.0095
    ring = [(sx * (w - c) + c * math.cos(math.radians(a + t)), sz * (h - c) + c * math.sin(math.radians(a + t))) for sx, sz, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for t in range(0, 91, 15)]
    face = bm.faces.new([bm.verts.new((x, front, z)) for x, z in reversed(ring)])
    for loop in face.loops:
        loop[uv].uv = (0.5 - loop.vert.co.x / w / 2, 0.5 + loop.vert.co.z / h / 2)
    obj_from(bm, 'screen_phone', smooth=False)
    rbox('phone_glass', (0.019, 0.0006, 0.0055), (0, front + 0.0003, 0.066), 0.0026, 3)  # вырез камеры
    for s in (-1, 1):  # лапки держателя
        rbox('mount', (0.006, 0.02, 0.03), (s * 0.0385, -0.004, -0.004), 0.002, 2)
    rbox('mount', (0.076, 0.008, 0.034), (0, -0.0125, -0.004), 0.003, 2)
    rbox('mount', (0.03, 0.02, 0.006), (0, -0.002, -0.0775), 0.002, 2)
    tube('mount', [(0, -0.012, -0.01), (0, -0.03, -0.018), (0, -0.05, -0.02)], 0.007, 10, 4)
    return done('phone')


wrist = hand()
hand_ = done('driver_hand')
sleeve('driver_fore', 0.265, 0.036, 0.047, True)
sleeve('driver_upper', 0.4, 0.05, 0.066, False)
lap()
phone()
from build_cars import save  # noqa: E402
save(OUT, ['driver_hand', 'driver_fore', 'driver_upper', 'driver_lap', 'phone'])
print('WRIST', wrist.round(4).tolist())
