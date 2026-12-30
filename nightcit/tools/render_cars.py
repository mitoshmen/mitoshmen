"""Картинки машин для гаража: рендер моделей из public/models/cars в Cycles.
Запуск после build_cars.py и pack_models.mjs: python tools/render_cars.py [имя…]"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'img' / 'cars'
OUT.mkdir(parents=True, exist_ok=True)
# колёса: сдвиг вбок, перед, зад, размер, диск (как в public/js/drive/carmodel.js); цвет кузова
CARS = {'tolqyn': (0.826, 1.374, -1.374, 1.12, 'wheel_tolqyn', 0xdfe3e6), 'nar': (0.875, 1.732, -1.732, 1.25, 'wheel_nar', 0x7c1a16), 'qulan': (0.786, 1.391, -1.391, 0.897, 'wheel_qulan', 0x23466e),
        'qarlygash': (0.761, 1.251, -1.251, 0.888, 'wheel_qarlygash', 0xb8481a), 'kuzet': (0.8, 1.48, -1.345, 1, 'wheel_steel', 0xf4f6fa), 'qaisar': (0.8, 1.47, -1.42, 1.2, 'wheel_block', 0x2f3a30), 'jorga': (0.8, 1.345, -1.345, 1.05, 'wheel_fork', 0x8e1420),
        'naizagai': (0.79, 1.4375, -1.4375, 1.0, 'wheel_aero', 0x3c4a63), 'tarlan': (0.685, 1.36, -1.064, 0.853, 'wheel_steel', 0xd8c9a4), 'arlan': (0.8, 1.48, -1.345, 1, 'wheel_wing', 0xf1f2f4), 'sultan': (0.83, 1.7, -1.47, 1.05, 'wheel_blade', 0x0a0a0c), 'altai': (0.89, 1.72, -1.35, 1.225, 'wheel_mono', 0x0a0a0c),
        'dauyl': (0.845, 1.41, -1.37, 1.02, 'wheel_six', 0x9a9da3), 'barys': (0.8, 1.5, -1.45, 1, 'wheel_sport', 0x183a78),
        'tulpar': (0.84, 1.46, -1.42, 1.12, 'wheel_suv', 0xe9ecf2), 'sunqar': (0.725, 1.38, -1.32, 0.935, 'wheel_classic', 0x8c0f1a),
        'samal': (0.75, 1.25, -1.22, 0.935, 'wheel_sport', 0x1f5f63), 'qyran': (0.975, 1.486, -1.314, 1.09, 'wheel_qyran', 0xb51018)}
CARS = {k: v for k, v in CARS.items() if k in (sys.argv[1:] or CARS)}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 480, 248
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.72, 0.8, 0.95, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle = 3.2, 0.3
sun.rotation_euler = (math.radians(45), math.radians(-25), 0)
camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
camera.data.lens = 78
for o in (sun, camera):
    scene.collection.objects.link(o)
scene.camera = camera
turn = Matrix.Rotation(math.radians(-40), 4, 'Z')
camera.location = Vector((0, -11.5, 2.5))
camera.rotation_euler = (math.radians(81.5), 0, 0)

# дома вокруг: лаку нужно что-то отражать
for x, y, h in ((-25, -18, 14), (-28, 12, 20), (26, -15, 16), (30, 16, 12), (0, -44, 15), (5, 42, 15)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, h / 2))
    bpy.context.object.scale = (10, 18, h)
    bpy.context.object.visible_camera = False


def tree(o):
    return [o, *o.children_recursive]


def put(name, matrix):
    # модель вместе с частями; сжатые узлы хранят свой масштаб, поэтому двигаем поверх него
    made = []
    for o in tree(tops[name]):
        if o.type == 'MESH':
            c = o.copy()
            c.hide_render = False
            c.parent = None
            scene.collection.objects.link(c)
            c.matrix_world = matrix @ home[o.name]
            made.append(c)
    return made


home = {}
for name, (x, front, rear, size, wheel, color) in CARS.items():
    old = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / 'models' / 'cars' / f'{name}.glb'))
    bpy.context.view_layer.update()
    came = [o for o in scene.objects if o not in old]
    tops = {o.name.split('.')[0]: o for o in came if o.parent is None}
    for o in came:
        home[o.name] = o.matrix_world.copy()
        o.hide_render = True
    shown = put(f'car_{name}', turn)
    for slot in (slot for o in shown for slot in o.material_slots):
        if slot.material.name.split('.')[0] == 'paint':
            node = slot.material.node_tree.nodes['Principled BSDF']
            for link in list(node.inputs['Base Color'].links):
                slot.material.node_tree.links.remove(link)
            node.inputs['Base Color'].default_value = (*(((color >> s & 255) / 255) ** 2.2 for s in (16, 8, 0)), 1)
            node.inputs['Metallic'].default_value, node.inputs['Roughness'].default_value = 0.4, 0.35
            node.inputs['Coat Weight'].default_value, node.inputs['Coat Roughness'].default_value = 1, 0.03
        if slot.material.name.split('.')[0] == 'car_glass' and name != 'qyran':
            node = slot.material.node_tree.nodes['Principled BSDF']
            node.inputs['Alpha'].default_value = 0.5
    for side in (-1, 1):
        for y in (front, rear):
            shown += put(wheel, turn @ Matrix.Translation((side * x, -y, 0.352 * size)) @ Matrix.Rotation(0 if side > 0 else math.pi, 4, 'Z') @ Matrix.Scale(size, 4))
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.3 if color < 0x202020 else 0.8  # чёрная краска не должна светлеть от неба
    sun.data.energy = 2.2 if color < 0x202020 else 3.2
    scene.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    for o in [*shown, *came]:
        bpy.data.objects.remove(o)
