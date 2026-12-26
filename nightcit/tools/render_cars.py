"""Картинки машин для гаража: рендер моделей из public/models/props.glb в Cycles.
Запуск после build_props.py: python tools/render_cars.py"""
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'img' / 'cars'
OUT.mkdir(parents=True, exist_ok=True)
# колёса: сдвиг вбок, перед, зад, размер (как в public/js/drive/carmodel.js); цвет кузова
CARS = {'barys': (0.8, 1.5, -1.45, 1, 0x1d4fa8), 'tulpar': (0.84, 1.46, -1.42, 1.12, 0xe9ecf2),
        'sunqar': (0.73, 1.38, -1.32, 0.93, 0xb3121f), 'samal': (0.74, 1.25, -1.22, 0.92, 0x2a9d8f)}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'models' / 'props.glb'))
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
camera.data.lens = 62
for o in (sun, camera):
    scene.collection.objects.link(o)
scene.camera = camera
turn = Matrix.Rotation(math.radians(-40), 4, 'Z')
camera.location = Vector((0, -11.5, 2.5))
camera.rotation_euler = (math.radians(81.5), 0, 0)

objects = {o.name: o for o in scene.objects if o.type == 'MESH'}
for o in objects.values():
    o.hide_render = True
for name, (x, front, rear, size, color) in CARS.items():
    body = objects[f'car_{name}'].copy()
    shown = [body]
    body.matrix_world = turn
    for slot in body.material_slots:
        if slot.material.name.split('.')[0] == 'paint':
            shade = slot.material.node_tree.nodes['Principled BSDF'].inputs['Base Color']
            shade.default_value = (*(((color >> s & 255) / 255) ** 2.2 for s in (16, 8, 0)), 1)
    for side in (-1, 1):
        for y in (front, rear):
            w = objects['wheel'].copy()
            w.matrix_world = turn @ Matrix.Translation((side * x, -y, 0.352 * size)) @ Matrix.Scale(size, 4)
            shown.append(w)
    for o in shown:
        o.hide_render = False
        scene.collection.objects.link(o)
    scene.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    for o in shown:
        bpy.data.objects.remove(o)
