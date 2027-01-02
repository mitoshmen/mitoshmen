"""Картинки дороги: самолёт над облаками, посадка, поезд в степи и трасса. Самолёт и поезд свои, без марок и логотипов.
CAR=машина.glb python tools/render_flight.py папка [up down rail road] — (машина для трассы — обычный, не сжатый glb) потом png → webp в public/img."""
import math
import os
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from kit3d import MATS, PARTS, ball, finish, lathe, mat, rbox, tube  # noqa: E402

args = sys.argv[1:]
out, names = Path(args[0]).resolve(), args[1:] or ['up', 'down']
random.seed(4)
R = random.uniform
for name, color, rough, metal in (
    ('hull', (238, 240, 243), 0.22, 0), ('belly', (176, 184, 194), 0.3, 0.2), ('tail', (20, 128, 138), 0.25, 0), ('gold', (226, 176, 74), 0.25, 0.7), ('steel', (176, 182, 190), 0.22, 0.9), ('dark', (26, 30, 36), 0.35, 0),
    ('tyre', (20, 20, 22), 0.8, 0), ('road', (58, 60, 64), 0.8, 0), ('mark', (236, 236, 232), 0.7, 0), ('grass', (150, 128, 92), 0.95, 0)):
    mat(name, color, rough, metal)
for name, color, glow in (('warm', (255, 190, 110), 3), ('red', (255, 40, 30), 9)):
    mat(name, color, 0.4, 0, glow)


def box(material, x1, x2, y1, y2, z1, z2, r=0.02):
    return rbox(material, (x2 - x1, y2 - y1, z2 - z1), ((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), r, 2)


def solid(material, top, thick):
    """Крыло или киль: контур сверху, толщина тает к краям."""
    import bmesh
    bm = bmesh.new()
    n = len(top)
    a = [bm.verts.new(Vector(p) + Vector(t) * 0.5) for p, t in zip(top, thick)]
    b = [bm.verts.new(Vector(p) - Vector(t) * 0.5) for p, t in zip(top, thick)]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('s')
    bm.to_mesh(me)
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('s', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def plane(gear=False):
    """Нос в +y, 38 метров."""
    from_ = len(PARTS)
    prof = [(0.02, 19), (0.55, 18.7), (1.1, 17.9), (1.55, 16.6), (1.85, 14.8), (1.95, 12.5), (1.95, -8), (1.8, -11), (1.35, -14.5), (0.75, -17.6), (0.25, -19)]
    lathe('hull', [(r, y) for r, y in prof], (0, 0, 0), 48, rot=(-math.pi / 2, 0, 0))
    for s in (-1, 1):
        solid('hull', [(s * 1.6, 4.6, -0.95), (s * 17.2, -6.4, 0.5), (s * 17.2, -7.9, 0.5), (s * 6, -4.2, -0.5), (s * 1.6, -3.2, -0.95)], [(0, 0, 0.75), (0, 0, 0.16), (0, 0, 0.05), (0, 0, 0.1), (0, 0, 0.16)])
        solid('tail', [(s * 17.15, -6.5, 0.5), (s * 17.6, -7.7, 2.4), (s * 17.6, -8.4, 2.4), (s * 17.15, -7.9, 0.5)], [(0.14, 0, 0)] * 4)
        solid('hull', [(s * 0.6, -14.2, 0.9), (s * 6.4, -17.6, 1.3), (s * 6.4, -18.7, 1.3), (s * 0.6, -17.6, 0.9)], [(0, 0, 0.3), (0, 0, 0.1), (0, 0, 0.04), (0, 0, 0.08)])
        lathe('steel', [(0.0, 1.9), (0.3, 1.7), (0.95, 1.8), (1.12, 2.1), (1.2, 1.5), (1.12, -0.6), (0.8, -1.9), (0.5, -2.2), (0.0, -2.9)], (s * 5.6, 3.6, -2.05), 32, rot=(-math.pi / 2, 0, 0))
        lathe('dark', [(0.0, 2.02), (0.92, 1.84)], (s * 5.6, 3.6, -2.05), 32, rot=(-math.pi / 2, 0, 0))
        solid('belly', [(s * 5.6, 4.4, -0.9), (s * 5.6, 1, -0.9), (s * 5.6, 0.4, -1.4), (s * 5.6, 4.6, -1.3)], [(0.3, 0, 0)] * 4)
        for i in range(34):  # окна
            y = 13.2 - i * 0.74
            rbox('dark', (0.05, 0.28, 0.4), (s * 1.93, y, 0.42), 0.02, 2)
        tube('tail', [(s * 1.9, 14.2, -0.35), (s * 1.96, 11, -0.35), (s * 1.965, -8, -0.35), (s * 1.75, -11.4, -0.1), (s * 1.2, -15, 0.5)], 0.08, 6, 4)
        rbox('dark', (0.7, 0.5, 0.42), (s * 0.55, 17.1, 1.0), 0.1, 3, rot=(-0.75, 0, s * -0.5))
    solid('tail', [(0, -11.8, 1.7), (0, -16.4, 7.6), (0, -18.6, 7.6), (0, -17.6, 1.1)], [(0.4, 0, 0), (0.18, 0, 0), (0.06, 0, 0), (0.1, 0, 0)])
    for s in (-1, 1):  # рисунок на киле: бараньи рога, как на кошме
        x = lambda z: s * (0.23 - (z - 1.7) * 0.021)
        tube('gold', [(x(3.0), -16.3, 3.0), (x(4.6), -16.6, 4.6)], 0.09, 6, 1)
        for q in (-1, 1):
            curl = [(0.0, 4.5), (0.35, 5.15), (0.95, 5.3), (1.25, 4.85), (1.05, 4.4), (0.68, 4.45), (0.66, 4.75)]
            tube('gold', [(x(z), -16.6 + q * y - (z - 4.6) * 0.25, z) for y, z in curl], 0.1, 6, 5)
    if gear:
        for x, y in ((-2.6, -1.5), (2.6, -1.5), (0, 13.2)):
            tube('steel', [(x, y, -1.5), (x, y, -3.3)], 0.13, 8, 1)
            for s in (-0.35, 0.35):
                lathe('tyre', [(0, -0.16), (0.5, -0.16), (0.56, 0), (0.5, 0.16), (0, 0.16)], (x + s, y, -3.35), 24, rot=(0, math.pi / 2, 0))
    return PARTS[from_:]


def turn(parts, matrix):
    for o in parts:
        o.data.transform(matrix)


def clouds(z, size, seed, high, parts=420):
    """Море облаков: сетка, вспученная шумом в несколько слоёв."""
    from mathutils import noise
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=parts, y_subdivisions=parts, size=size, location=(0, size * 0.32, z))
    o = bpy.context.object
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        big = noise.noise(Vector((p.x / 190, p.y / 190, seed)))
        puff = sum(abs(noise.noise(Vector((p.x / k, p.y / k, seed + k)))) * w for k, w in ((74, 1), (33, 0.5), (15, 0.25), (7, 0.13)))
        v.co.z += (big * 0.9 + (0.75 - puff)) * high
    m = bpy.data.materials.new('cloud')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (0.95, 0.96, 0.98, 1), 1
    b.inputs['Subsurface Weight'].default_value, b.inputs['Subsurface Radius'].default_value, b.inputs['Subsurface Scale'].default_value = 0.6, (1, 0.8, 0.6), 7
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()


def up():
    turn(plane(), Matrix.Translation((6, 0, 0)) @ Matrix.Rotation(math.radians(-62), 4, 'Z') @ Matrix.Rotation(math.radians(7), 4, 'X') @ Matrix.Rotation(math.radians(-10), 4, 'Y'))
    clouds(-62, 1700, 3, 34, 620)
    return (-17, -47, -5), (6, 0, 1), 30, 'day'


def down():
    turn(plane(True), Matrix.Translation((-3, 6, 15)) @ Matrix.Rotation(math.radians(180 - 16), 4, 'Z') @ Matrix.Rotation(math.radians(4), 4, 'X'))
    box('grass', -900, 900, -200, 1600, -0.6, -0.02)
    for a, b, material, z in ((-24, 24, 'road', 0.02), (-22.5, -21.7, 'mark', 0.05), (21.7, 22.5, 'mark', 0.05)):
        box(material, a, b, -200, 900, -0.1, z, 0.001)
    for i in range(24):
        box('mark', -0.5, 0.5, -60 + i * 40, -38 + i * 40, 0, 0.05, 0.001)
    for s in (-1, 1):
        for i in range(8):
            box('mark', s * (3.5 + i * 2.1) - 0.7, s * (3.5 + i * 2.1) + 0.7, -38, -8, 0, 0.05, 0.001)
        for i in range(60):
            ball('warm' if i % 6 else 'red', 0.16 + i * 0.006, (s * 25.5, -45 + i * 14, 0.3), (1, 1, 1), 1)
    for i in range(70):  # город на горизонте
        x = -620 + i * 18 + R(-6, 6)
        h = R(14, 46) * (2.4 if abs(x - 120) < 150 and R(0, 1) > 0.5 else 1)
        box('belly', x, x + R(9, 17), 1150 + R(0, 120), 1180 + R(100, 140), 0, h, 0.01)
    return (17, -46, 2.6), (-2, 10, 11.5), 30, 'dusk'


def steppe(size, seed, flat=14, tint=((0.3, 0.2, 0.09), (0.74, 0.78, 0.86))):
    """Степь: мягкие холмы, сухая трава и снег в низинах; у дороги ровно."""
    from mathutils import noise
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=500, y_subdivisions=500, size=size, location=(0, size * 0.42, 0))
    o = bpy.context.object
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        k = min(1, max(0, (abs(p.x) - flat) / 60))
        v.co.z = -0.25 + k * (noise.noise(Vector((p.x / 130, p.y / 130, seed))) * 7 + noise.noise(Vector((p.x / 21, p.y / 21, seed))) * 0.9 + 1.2)
    m = bpy.data.materials.new('steppe')
    m.use_nodes = True
    n, links_ = m.node_tree.nodes, m.node_tree.links
    a, b, mixer = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB'), n['Principled BSDF']
    a.inputs['Scale'].default_value, a.inputs['Detail'].default_value = 0.09, 9
    at = n.new('ShaderNodeTexCoord')
    links_.new(at.outputs['Object'], a.inputs['Vector'])
    links_.new(a.outputs['Fac'], b.inputs[0])
    b.color_ramp.elements[0].position, b.color_ramp.elements[1].position = 0.47, 0.56
    b.color_ramp.elements[0].color, b.color_ramp.elements[1].color = (*tint[0], 1), (*tint[1], 1)
    links_.new(b.outputs[0], mixer.inputs['Base Color'])
    mixer.inputs['Roughness'].default_value = 0.95
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()


def range_(y, high, seed):
    """Снежный хребет на горизонте."""
    from mathutils import noise
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=420, y_subdivisions=70, size=1, location=(0, y, 0))
    o = bpy.context.object
    o.scale = (4600, 900, 1)
    bpy.context.view_layer.update()
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        ridge = 1 - abs(v.co.y * 2)
        rough = sum((1 - abs(noise.noise(Vector((p.x / k, p.y / k, seed + k))) * 2)) * w for k, w in ((520, 0.6), (210, 0.3), (85, 0.14), (34, 0.06)))
        v.co.z = ridge * rough * high - 6
    m = bpy.data.materials.new('range')
    m.use_nodes = True
    n, links_ = m.node_tree.nodes, m.node_tree.links
    geo, sep, ramp_ = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB')
    links_.new(geo.outputs['Position'], sep.inputs[0])
    scale = n.new('ShaderNodeMath')
    scale.operation, scale.inputs[1].default_value = 'DIVIDE', high
    links_.new(sep.outputs['Z'], scale.inputs[0])
    links_.new(scale.outputs[0], ramp_.inputs[0])
    ramp_.color_ramp.elements[0].position, ramp_.color_ramp.elements[1].position = 0.3, 0.62
    ramp_.color_ramp.elements[0].color, ramp_.color_ramp.elements[1].color = (0.13, 0.18, 0.28, 1), (0.74, 0.82, 0.94, 1)
    links_.new(ramp_.outputs[0], n['Principled BSDF'].inputs['Base Color'])
    n['Principled BSDF'].inputs['Roughness'].default_value = 1
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()


def hull(material, rows, glass=None):
    """Вагон: сечения [вдоль, полуширина, низ, верх, скругление]; glass — какие грани стеклянные."""
    import bmesh
    if glass:  # нос плавный: сечения между заданными — по сплайну
        fine = []
        for i in range(len(rows) - 1):
            p0, p1, p2, p3 = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
            fine += [tuple(0.5 * (2 * b + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q * q + (3 * b - a - 3 * c + d) * q ** 3) for a, b, c, d in zip(p0, p1, p2, p3)) for q in (k / 8 for k in range(8))]
        rows = fine + [rows[-1]]
    bm, rings = bmesh.new(), []
    for y, w, lo, hi, r in rows:
        ring = []
        for cx, cz, a0 in ((w - r, hi - r, 0), (-w + r, hi - r, 90), (-w + r * 0.4, lo + r * 0.4, 180), (w - r * 0.4, lo + r * 0.4, 270)):
            q = r if a0 < 180 else r * 0.4
            ring += [bm.verts.new((cx + math.cos(math.radians(a0 + k * 15)) * q, y, cz + math.sin(math.radians(a0 + k * 15)) * q)) for k in range(7)]
        rings.append(ring)
    faces = [bm.faces.new((a[i], a[(i + 1) % 28], b[(i + 1) % 28], b[i])) for a, b in zip(rings, rings[1:]) for i in range(28)]
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = len(f.verts) == 4
    if glass:
        for k, f in enumerate(faces):
            f.material_index = int(glass(f.calc_center_median().y, k % 28))
    me = bpy.data.meshes.new('h')
    bm.to_mesh(me)
    me.materials.append(MATS[material])
    me.materials.append(MATS['dark'])
    o = bpy.data.objects.new('h', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def rail():
    # поезд: белый с бирюзовой полосой, нос к зрителю (-y)
    nose = [(-0.0, 0.5, 1.0, 1.9, 0.4), (0.25, 0.95, 0.72, 2.3, 0.6), (0.9, 1.25, 0.55, 2.85, 0.75), (2.0, 1.42, 0.5, 3.5, 0.8), (3.4, 1.48, 0.5, 3.92, 0.8), *((5 + k * 2, 1.5, 0.5, 4.05, 0.7) for k in range(8))]
    hull('hull', nose, lambda y, i: 0.62 < y < 2.7 and 2 <= i <= 10)
    for s in (-1, 1):
        ball('warm', 0.13, (s * 0.6, 0.06, 1.5), (1.5, 0.6, 0.7), 2)
        rbox('dark', (0.05, 1.0, 0.8), (s * 1.485, 4.6, 2.75), 0.1, 3)
    for c in range(8):
        y0 = 19.5 + c * 16.5
        hull('hull', [(y0 + k * 2, 1.5, 0.5, 4.05, 0.7) for k in range(9)])
        rbox('dark', (2.6, 0.5, 3.1), (0, y0 - 0.25, 2.2), 0.05, 2)
        for s in (-1, 1):
            for i in range(7):
                rbox('dark', (0.05, 1.5, 0.85), (s * 1.485, y0 + 2.4 + i * 1.9, 2.72), 0.12, 3)
            rbox('steel', (0.04, 0.9, 2.3), (s * 1.49, y0 + 0.85, 2.05), 0.06, 2)
            for a in (1.5, 14.5):
                lathe('tyre', [(0, -0.07), (0.42, -0.07), (0.46, 0), (0.42, 0.07), (0, 0.07)], (s * 0.76, y0 + a, 0.46), 20, rot=(0, math.pi / 2, 0))
    for s in (-1, 1):
        for k in range(74):
            box('tail', s * 1.5 - 0.02, s * 1.5 + 0.02, 3.4 + k * 2, 5.4 + k * 2, 1.35, 1.75, 0.001)
            box('gold', s * 1.505 - 0.02, s * 1.505 + 0.02, 3.4 + k * 2, 5.4 + k * 2, 1.2, 1.3, 0.001)
    for o in PARTS:  # состав уходит лёгкой дугой
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            p.x += (max(0, p.y) ** 2) * 0.0016
            v.co = o.matrix_world.inverted() @ p
    bend = lambda y: max(0, y) ** 2 * 0.0016
    ys = [-40 + i for i in range(208)]
    for x in (-0.76, 0.76):
        tube('steel', [(x + bend(y), y, 0.0) for y in ys], 0.06, 6, 1)
    for i in range(330):
        y = -38 + i * 0.62
        rbox('belly', (2.5, 0.26, 0.16), (bend(y), y, -0.16), 0.02, 1)
    for a, b in zip(ys, ys[1:]):
        for w, z in ((2.3, -0.24), (3.2, -0.5)):
            x = bend((a + b) / 2)
            box('belly' if w < 3 else 'grass', x - w, x + w, a, b, z - 0.3, z, 0.0)
    for i in range(8):  # контактная сеть
        y = -12 + i * 24
        x = bend(y) + 3.9
        tube('steel', [(x, y, -0.4), (x, y, 7.4)], 0.11, 8, 1)
        tube('steel', [(x, y, 6.6), (x - 3.9, y, 6.2)], 0.05, 6, 1)
    tube('dark', [(bend(y), y, 5.75) for y in ys], 0.018, 4, 1)
    tube('dark', [(bend(y), y, 6.5) for y in ys], 0.02, 4, 1)
    steppe(1500, 11, 9)
    range_(1750, 210, 5)
    return (-6.6, -10.5, 1.9), (2.4, 17, 2.6), 30, 'gold'


def bring(path, x, y, turn=0.0, clip=None, frame=0):
    """Поставить готовую модель из tools/build_mounts.py; clip — в каком движении."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'ARMATURE' and clip:
            action = next(a for a in bpy.data.actions if a.name.startswith(clip))
            for t in o.animation_data.nla_tracks:
                t.mute = True
            o.animation_data.action = action
            o.animation_data.action_slot = action.slots[0]
            bpy.context.scene.frame_set(frame)
        if 'Icosphere' in o.name:
            o.hide_render = True
    hub = bpy.data.objects.new('hub', None)
    bpy.context.collection.objects.link(hub)
    for o in new:
        if o.parent is None:
            o.parent = hub
    hub.location, hub.rotation_euler = (x, y, 0), (0, 0, turn)
    return hub


def horse():
    bring(os.environ['MOUNTS'] + '/horse.glb', 0, 0, 0.75, 'Gallop', 5)
    steppe(900, 23, 3)
    range_(1500, 240, 5)
    return (1.0, -7.6, 1.35), (0.1, 0, 1.35), 38, 'gold'


def moto():
    box('road', -5.6, 5.6, -40, 1500, -0.3, 0.0, 0.001)
    for s in (-1, 1):
        box('mark', s * 4.4 - 0.08, s * 4.4 + 0.08, -40, 1500, -0.1, 0.012, 0.001)
    for i in range(90):
        box('mark', -0.08, 0.08, -30 + i * 12, -24 + i * 12, -0.1, 0.012, 0.001)
    bring(os.environ['MOUNTS'] + '/moto.glb', 1.7, 0, 0.62)
    steppe(1500, 7, 10)
    range_(1750, 260, 9)
    return (0.9, -5.0, 0.95), (1.65, 0, 0.78), 38, 'gold'


def heli():
    bring(os.environ['MOUNTS'] + '/heli.glb', 0, 0, 0.7).location.z = 62
    steppe(3000, 31, 0)
    range_(1500, 330, 12)
    return (1.5, -15.5, 65.2), (1.2, 0, 63.6), 34, 'gold'


def road():
    box('road', -5.6, 5.6, -40, 1500, -0.3, 0.0, 0.001)
    for s in (-1, 1):
        box('mark', s * 4.4 - 0.08, s * 4.4 + 0.08, -40, 1500, -0.1, 0.012, 0.001)
        for i in range(60):
            box('mark', s * 6.3 - 0.06, s * 6.3 + 0.06, -20 + i * 18, -19.88 + i * 18, -0.3, 0.9, 0.01)
            box('red', s * 6.3 - 0.065, s * 6.3 + 0.065, -20.03 + i * 18, -19.85 + i * 18, 0.66, 0.78, 0.001)
    for i in range(90):
        box('mark', -0.08, 0.08, -30 + i * 12, -24 + i * 12, -0.1, 0.012, 0.001)
    for i in range(24):  # столбы с проводами
        y = -10 + i * 38
        tube('belly', [(-15, y, -1), (-15, y, 8.2)], 0.13, 7, 1)
        tube('belly', [(-16.1, y, 7.6), (-13.9, y, 7.6)], 0.07, 6, 1)
        for x in (-16, -15, -14):
            tube('dark', [(x, y, 7.75), (x, y + 19, 7.05), (x, y + 38, 7.75)], 0.014, 4, 6)
    if os.environ.get('CAR'):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.environ['CAR'])
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.parent is None:
                o.matrix_world = Matrix.Translation((2.3, 7.5, 0)) @ Matrix.Rotation(math.pi, 4, 'Z') @ o.matrix_world
    steppe(1500, 7, 10)
    range_(1750, 230, 9)
    return (0.2, -7.5, 2.2), (1.2, 22, 2.3), 30, 'gold'



def medic():
    """Скорая на заснеженной улице: CAR — models/cars/medik.glb без сжатия, с колёсами."""
    box('road', -7, 7, -40, 400, -0.3, 0.0, 0.001)
    for s in (-1, 1):
        box('mark', s * 7.1 - 0.15, s * 7.1 + 0.15, -40, 400, -0.1, 0.14, 0.01)
    for i in range(40):
        box('mark', -2.6, -2.45, -30 + i * 9, -26 + i * 9, -0.1, 0.012, 0.001)
    bring(os.environ['CAR'], 1.0, 9.5, math.radians(-28))
    for m in bpy.data.materials:  # кузов белый, маяк горит
        if 'paint' in m.name:
            for l in [l for l in m.node_tree.links if l.to_socket.name == 'Base Color']:
                m.node_tree.links.remove(l)
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.88, 0.9, 0.92, 1)
        if m.name.startswith('beacon_b'):
            m.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (0.05, 0.2, 1, 1)
            m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 14
    steppe(900, 11, 9)
    range_(1500, 260, 4)
    return (-1.3, 0.6, 1.5), (0.9, 9.5, 1.35), 40, 'gold'


SKY = {'gold': ((0.95, 0.62, 0.38), (0.05, 0.17, 0.5), 0.55, (1, 0.72, 0.45), 3.6, (1.15, 0, -0.9)), 'day': ((0.5, 0.68, 0.95), (0.08, 0.25, 0.68), 1.0, (1, 0.93, 0.82), 4.2, (1.0, 0.1, 0.85)), 'dusk': ((1.0, 0.56, 0.3), (0.12, 0.2, 0.48), 0.8, (1, 0.62, 0.38), 2.4, (1.25, 0, 0.75))}
sc = bpy.context.scene
sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 48, True
sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = 'AgX', 'AgX - Medium High Contrast', 0.5
world = sc.world = bpy.data.worlds.new('w')
world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
coords, split, ramp = nodes.new('ShaderNodeTexCoord'), nodes.new('ShaderNodeSeparateXYZ'), nodes.new('ShaderNodeValToRGB')
links.new(coords.outputs['Generated'], split.inputs[0])
links.new(split.outputs['Z'], ramp.inputs[0])
links.new(ramp.outputs[0], nodes['Background'].inputs[0])
ramp.color_ramp.elements[1].position = 0.45
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sc.collection.objects.link(cam)
sc.camera, cam.data.clip_end = cam, 5000
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
sc.collection.objects.link(sun)
for name in names:
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'EMPTY', 'ARMATURE')]:
        bpy.data.objects.remove(o)
    PARTS.clear()
    eye, look, lens, air = globals()[name]()
    if PARTS:
        finish(name)
    low, high, power, tint, sunny, rot = SKY[air]
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*low, 1), (*high, 1)
    nodes['Background'].inputs[1].default_value = power
    sun.data.energy, sun.data.color, sun.data.angle, sun.rotation_euler = sunny, tint, 0.03, rot
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    cam.location, cam.data.lens = eye, lens
    cam.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('готово', name, flush=True)
