"""Значок игры: ночь, горы, огни домов и наша машина. Запуск после build_cars.py: python tools/render_icon.py [qaisar.glb до упаковки] [папка]"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
CAR = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'models' / 'cars' / 'qaisar.glb')
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'img'
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.use_denoising = 48, True
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.035, 0.03, 0.11, 1)


def glow(name, color, power):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*color, 1), power
    return m


def solid(name, color, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (*color, 1), rough
    return m


def box(at, size, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    bpy.context.object.scale = size
    bpy.context.object.data.materials.append(material)


bpy.ops.mesh.primitive_plane_add(size=200)
bpy.context.object.data.materials.append(solid('road', (0.02, 0.02, 0.03), 0.22))
wall, warm, pink = solid('wall', (0.03, 0.03, 0.07), 0.6), glow('warm', (1, 0.62, 0.22), 3.2), glow('pink', (1, 0.12, 0.42), 5)
for x, h in ((-9.5, 7), (-6.4, 10), (-3.4, 6.2), (3.6, 6.8), (6.6, 11), (9.7, 7.5)):
    box((x, 16, h / 2), (2.7, 3, h), wall)
    for k in range(int(h / 0.95)):
        for c in range(4):
            if random.random() < 0.55:
                box((x - 0.96 + c * 0.64, 14.48, 0.8 + k * 0.9), (0.36, 0.03, 0.46), warm if random.random() < 0.88 else pink)
# горы
peaks = [(-16, 7), (-11, 11.5), (-7, 9.5), (-2.5, 14.5), (2.5, 11), (7, 13.5), (12, 9), (17, 7)]
line = [(-16, 0), *peaks, (17, 0)]
mesh = bpy.data.meshes.new('hills')
mesh.from_pydata([(x, 30, z) for x, z in line], [], [list(range(len(line)))])
hills = bpy.data.objects.new('hills', mesh)
hills.data.materials.append(glow('hill', (0.11, 0.1, 0.27), 1))
scene.collection.objects.link(hills)

bpy.ops.import_scene.gltf(filepath=CAR)
bpy.context.view_layer.update()
tops = {o.name.split('.')[0]: o for o in scene.objects if o.parent is None}
turn = Matrix.Rotation(math.radians(-24), 4, 'Z')
home = {o.name: o.matrix_world.copy() for o in scene.objects}


def put(name, matrix):
    for o in [tops[name], *tops[name].children_recursive]:
        if o.type == 'MESH':
            c = o.copy()
            c.parent = None
            scene.collection.objects.link(c)
            c.matrix_world = matrix @ home[o.name]


put('car_qaisar', turn)
for side in (-1, 1):
    for y in (1.443, -1.443):
        put('wheel_qaisar', turn @ Matrix.Translation((side * 0.815, -y, 0.39)) @ Matrix.Rotation(0 if side > 0 else math.pi, 4, 'Z') @ Matrix.Scale(1.108, 4))
for name in ('car_qaisar', 'wheel_qaisar'):
    for o in [tops[name], *tops[name].children_recursive]:
        o.hide_render = True
for m in bpy.data.materials:
    base = m.name.split('.')[0]
    if not m.use_nodes or 'Principled BSDF' not in m.node_tree.nodes:
        continue
    b = m.node_tree.nodes['Principled BSDF']
    if base == 'paint':
        for link in list(b.inputs['Base Color'].links):
            m.node_tree.links.remove(link)
        b.inputs['Base Color'].default_value = (0.8, 0.012, 0.03, 1)
        b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value, b.inputs['Coat Weight'].default_value = 0.35, 0.3, 1
    if base == 'headlight':
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (0.85, 0.93, 1, 1), 14
for at, power, color, size in (((-5, -7, 6), 700, (1, 0.72, 0.42), 4), ((6, -4, 4), 520, (1, 0.2, 0.55), 3), ((0, -9, 3), 160, (0.7, 0.8, 1), 5)):
    light = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
    light.data.energy, light.data.color, light.data.size = power, color, size
    light.location = at
    light.rotation_euler = (Vector((0, 0, 0.6)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(light)
cam = scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.lens = 66
cam.location = (0, -10.2, 1.5)
cam.rotation_euler = (Vector((0, 0, 1.15)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam)
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.filepath = str(OUT / 'icon-512.png')
bpy.ops.render.render(write_still=True)
image = bpy.data.images.load(scene.render.filepath)
for size in (192, 180):
    copy = image.copy()
    copy.scale(size, size)
    copy.save_render(str(OUT / f'icon-{size}.png'))
