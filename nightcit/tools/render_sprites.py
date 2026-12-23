"""Картинки фигур для экранов игр: рендер моделей из public/models/props.glb в Cycles.
Запуск после build_props.py: python tools/render_sprites.py"""
import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'img' / 'games'
OUT.mkdir(parents=True, exist_ok=True)
NAMES = [f'cm_{c}{p}' for c in 'wb' for p in 'prnbqk'] + [f'dr_{c}{k}' for c in 'wb' for k in ('man', 'king')] + ['asyk', 'saka']

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'models' / 'props.glb'))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.render.resolution_x = scene.render.resolution_y = 160
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.75, 0.8, 0.95, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.55
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3
sun.data.angle = 0.3
sun.rotation_euler = (math.radians(40), math.radians(-30), 0)
camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
camera.data.type = 'ORTHO'
for o in (sun, camera):
    scene.collection.objects.link(o)
scene.camera = camera

objects = {o.name: o for o in scene.objects if o.type == 'MESH'}
for name in NAMES:
    for o in objects.values():
        o.hide_render = True
    o = objects[name]
    o.hide_render = False
    # шахматы смотрим сбоку-сверху, шашки и асыки — почти сверху
    tilt = math.radians(32 if name.startswith('cm_') else 68)
    size, mid = {'c': (1.45, 0.6), 'd': (1.0, 0.16), 'a': (2.2, 0.35), 's': (2.2, 0.35)}[name[0]]
    camera.data.ortho_scale = size
    camera.location = Vector((0, -math.cos(tilt), math.sin(tilt))) * 8 + Vector((0, 0, mid))
    camera.rotation_euler = (math.radians(90) - tilt, 0, 0)
    scene.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('sprite', name)
