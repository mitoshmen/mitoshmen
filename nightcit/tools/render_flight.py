"""Картинки перелёта: самолёт над облаками и посадка. Самолёт свой, без марок и логотипов.
python tools/render_flight.py папка [up down] — потом png → webp в public/img."""
import math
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


SKY = {'day': ((0.5, 0.68, 0.95), (0.08, 0.25, 0.68), 1.0, (1, 0.93, 0.82), 4.2, (1.0, 0.1, 0.85)), 'dusk': ((1.0, 0.56, 0.3), (0.12, 0.2, 0.48), 0.8, (1, 0.62, 0.38), 2.4, (1.25, 0, 0.75))}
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
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'EMPTY')]:
        bpy.data.objects.remove(o)
    PARTS.clear()
    eye, look, lens, air = globals()[name]()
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
