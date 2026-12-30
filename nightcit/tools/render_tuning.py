"""Картинки деталей для экрана тюнинга: python tools/render_tuning.py модель.glb папка (потом png → webp в public/img/tune)"""
import math
import sys
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[1])
out = Path(sys.argv[2])
sc = bpy.context.scene
sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 20, True
sc.render.resolution_x = sc.render.resolution_y = 128
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
w = sc.world = bpy.data.worlds.new('w')
w.use_nodes = True
n = w.node_tree
sky, at, ramp = n.nodes.new('ShaderNodeTexCoord'), n.nodes.new('ShaderNodeSeparateXYZ'), n.nodes.new('ShaderNodeValToRGB')
n.links.new(sky.outputs['Generated'], at.inputs[0])
n.links.new(at.outputs[2], ramp.inputs[0])
ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.35, 0.37, 0.4, 1), (1, 1, 1, 1)
n.links.new(ramp.outputs[0], n.nodes['Background'].inputs[0])
n.nodes['Background'].inputs[1].default_value = 1.5
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
sun.data.energy, sun.rotation_euler = 3.5, (math.radians(50), 0, math.radians(-25))
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
cam.data.type = 'ORTHO'
for o in (sun, cam):
    sc.collection.objects.link(o)
sc.camera = cam
things = [o for o in bpy.data.objects if o.type == 'MESH']
for o in things:
    o.hide_render = True
    o.rotation_mode = 'XYZ'
SHOTS = {'rims-1': 'rim_tor', 'rims-2': 'rim_dish', 'rims-3': 'rim_turbo', 'rims-4': 'rim_split', 'rims-5': 'rim_shanyraq', **{f'tyres-{i}': f'tyre_{i}' for i in (1, 2, 3)}, **{f'pipe-{i}': f'pipe_{i}' for i in (1, 2, 3)}, **{f'wing-{i}': f'wing_{i}' for i in (1, 2, 3)}}
only = sys.argv[3].split(',') if len(sys.argv) > 3 else SHOTS
for name, model in SHOTS.items():
    if name not in only:
        continue
    o = bpy.data.objects[model]
    o.hide_render = False
    kind = name[:4]
    turn, tilt, scale, z = {'rims': (-68, 0, 0.74, 0), 'tyre': (-52, 0, 0.98, 0), 'pipe': (155, 12, 0.32, 0), 'wing': (28, 18, 1.5, 0.12)}[kind]
    o.rotation_euler = (0, 0, math.radians(turn))
    cam.data.ortho_scale = scale
    a = math.radians(tilt)
    cam.location, cam.rotation_euler = (0, -6 * math.cos(a), z + 6 * math.sin(a)), (math.radians(90) - a, 0, 0)
    sc.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    o.hide_render = True
