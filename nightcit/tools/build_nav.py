"""Навигатор в 3D: стрелки поворота над перекрёстком, стрелка на дороге и метка финиша.
Запуск: python tools/build_nav.py выход.glb [картинка.png]; потом node tools/pack_models.mjs выход.glb public/models/nav.glb
Blender: перёд −Y (в игре +Z), верх Z."""
import math
import sys

import bpy
from mathutils import Matrix, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, rough=0.35, metal=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = glow
    return m


AMBER, WHITE, DARK, PINK = material('nav_amber', (1.0, 0.42, 0.03), glow=0.9), material('nav_white', (0.95, 0.96, 1.0), glow=0.5), material('nav_dark', (0.02, 0.028, 0.05), 0.3, 0.6), material('nav_pink', (1.0, 0.05, 0.25), 0.18, glow=0.7)


def solid(outline, thick, bevel, mat, inset=None):
    """плоский контур (x, z) → толстая деталь со скруглёнными краями"""
    curve = bpy.data.curves.new('c', 'CURVE')
    curve.dimensions = '2D'
    curve.fill_mode = 'BOTH'
    for line in [outline] + ([inset] if inset else []):
        s = curve.splines.new('POLY')
        s.points.add(len(line) - 1)
        for p, (x, y) in zip(s.points, line):
            p.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = thick / 2 - bevel, bevel, 3
    o = bpy.data.objects.new('c', curve)
    scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    mesh.materials.clear()
    mesh.materials.append(mat)
    return mesh


def shape(name, meshes):
    """meshes: [(сетка, матрица)] → один предмет с именем"""
    made = []
    for mesh, m in meshes:
        mesh.transform(m)
        o = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(o)
        made.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in made:
        o.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    bpy.ops.object.shade_auto_smooth(angle=math.radians(40)) if hasattr(bpy.ops.object, 'shade_auto_smooth') else bpy.ops.object.shade_smooth()
    bpy.ops.object.convert(target='MESH')
    return o


def lathe(profile, steps=48):
    verts, faces = [], []
    for r, z in profile:
        for i in range(steps):
            a = 2 * math.pi * i / steps
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(profile) - 1):
        for i in range(steps):
            k = (i + 1) % steps
            faces.append((j * steps + i, j * steps + k, (j + 1) * steps + k, (j + 1) * steps + i))
    mesh = bpy.data.meshes.new('l')
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    return mesh


STAND = Matrix.Rotation(math.pi / 2, 4, 'X')  # контур из плоскости встаёт лицом к −Y
def chevron(w, h, t):
    """шеврон остриём вверх контура"""
    return [(-w / 2, -h / 2), (0, h / 2 - t), (w / 2, -h / 2), (w / 2, -h / 2 + t), (0, h / 2), (-w / 2, -h / 2 + t)][::-1]


# три шеврона в ряд остриём вперёд (−Y): стоят над перекрёстком лицом к водителю сбоку, в игре их поворачивают
def side(grow):
    return [(x * grow, y * grow) for x, y in chevron(1.9, 1.5, 0.72)]


wall = Matrix.Rotation(math.pi / 2, 4, 'Z') @ STAND @ Matrix.Rotation(math.pi / 2, 4, 'Z')  # плоскость YZ, остриё в −Y
parts = []
for i in range(3):
    move = Matrix.Translation((0, 1.35 - i * 1.35, 0))
    parts += [(solid(side(1.13), 0.2, 0.05, DARK), move @ wall), (solid(side(1.0), 0.34, 0.09, AMBER), move @ wall)]
turn = shape('nav_turn', parts)

# разворот: толстая дуга со стрелкой в той же плоскости
arc, R, T = [], 1.05, 0.31
for i in range(25):
    a = math.pi * i / 24
    arc.append((R * math.cos(a), R * math.sin(a)))
outer = [((R + T) * math.cos(math.pi * i / 24), (R + T) * math.sin(math.pi * i / 24)) for i in range(25)]
inner = [((R - T) * math.cos(math.pi * i / 24), (R - T) * math.sin(math.pi * i / 24)) for i in range(25)][::-1]
hook = [(R + T, -1.25)] + outer + [(-R - T, -0.25), (-R - 0.8, -0.25), (-R, -1.35), (-R + 0.8, -0.25), (-R + T, -0.25)] + inner + [(R - T, -1.25)]
back = shape('nav_back', [(solid(hook, 0.34, 0.08, AMBER), STAND)])

# стрелка, лежащая на дороге: шеврон остриём вперёд
flat = shape('nav_road', [(solid(chevron(1.5, 1.05, 0.5), 0.07, 0.03, WHITE), Matrix.Rotation(math.pi, 4, 'Z'))])

# метка финиша: капля с белой сердцевиной, кольца на земле
drop = [(0.0, 0.0), (0.05, 0.03)]
for i in range(1, 25):  # от острия к широкой части и шапке
    k = i / 24
    if k < 0.5:
        q = k / 0.5
        drop.append((0.05 + 1.0 * math.sin(q * math.pi / 2) ** 1.35 * 1.12, 0.03 + 2.35 * q))
    else:
        a = (k - 0.5) / 0.5 * math.pi / 2
        drop.append((1.17 * math.cos(a), 2.38 + 1.17 * math.sin(a)))
body = lathe(drop)
body.materials.append(PINK)
rim = solid([(0.74 * math.cos(a * math.pi / 24), 0.74 * math.sin(a * math.pi / 24)) for a in range(48)], 2.52, 0.05, WHITE)
dot = solid([(0.34 * math.cos(a * math.pi / 24), 0.34 * math.sin(a * math.pi / 24)) for a in range(48)], 2.66, 0.05, PINK)
up = Matrix.Translation((0, 0, 2.42)) @ STAND
pin = shape('nav_pin', [(body, Matrix()), (rim, up), (dot, up)])


def ring(r, w, h):
    return lathe([(r - w, 0), (r - w, h * 0.7), (r - w * 0.7, h), (r + w * 0.7, h), (r + w, h * 0.7), (r + w, 0)], 64)


rings = []
for r, w, mat in ((1.5, 0.13, WHITE), (2.5, 0.09, PINK)):
    m = ring(r, w, 0.12)
    m.materials.append(mat)
    rings.append((m, Matrix()))
ground = shape('nav_ring', rings)

for o in (turn, back, flat, pin, ground):
    print(o.name, len(o.data.polygons), [round(v, 2) for v in o.dimensions])
bpy.ops.export_scene.gltf(filepath=sys.argv[1], export_format='GLB', export_yup=True, export_apply=True)

if len(sys.argv) > 2:
    for o, at, a in ((turn, (-4.2, 0, 1.6), -math.pi / 2), (back, (-0.2, 0, 1.6), 0), (flat, (0.2, -3.4, 0.05), 0), (pin, (4.2, 0, 0.6), 0), (ground, (4.2, 0, 0), 0)):
        o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(a, 4, 'Z')
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    cam.location = (0, -13, 4.5)
    cam.rotation_euler = (Vector((0, 0, 1.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3, (0.7, 0.3, 0.4)
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new('w')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.12, 0.15, 0.22, 1)
    scene.render.engine, scene.cycles.samples, scene.cycles.use_denoising = 'CYCLES', 16, True
    scene.render.resolution_x, scene.render.resolution_y = 960, 420
    scene.view_settings.view_transform = 'Standard'
    scene.render.filepath = sys.argv[2]
    bpy.ops.render.render(write_still=True)
