"""Картинки машин для гаража: рендер моделей из public/models/cars в Cycles.
Запуск после build_cars.py и pack_models.mjs: python tools/render_cars.py [имя…] --from папка с несжатыми моделями (сжатые Blender не читает)"""
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'img' / 'cars'
OUT.mkdir(parents=True, exist_ok=True)
# места колёс и цвет — из самой игры
FIT = dict(re.findall(r"^  (\w+): \{ (cowl: .*?) \},$", (ROOT / 'js/drive/carmodel.js').read_text(), re.M))
PAINT = dict(re.findall(r"^  (\w+): \{ title: .*?color: (0x\w+)", (ROOT / 'js/drive/physics.js').read_text(), re.M))
number = lambda kind, key: float(re.search(rf"\b{key}: (-?[\d.]+)", FIT[kind]).group(1))
CARS = {k: (*(number(k, v) for v in ('x', 'front', 'rear', 'wheel')), re.search(r"tyre: '(\w+)'", FIT[k]).group(1), int(c, 16)) for k, c in PAINT.items()}
arg = sys.argv[1:]
FROM = Path(arg.pop(arg.index('--from') + 1)) if '--from' in arg else ROOT / 'models' / 'cars'
CARS = {k: v for k, v in CARS.items() if not [a for a in arg if a in CARS] or k in arg}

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
    bpy.ops.import_scene.gltf(filepath=str(FROM / f'{name}.glb'))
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
        if slot.material.name.split('.')[0] == 'car_glass':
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
