"""Картинки мест для навигатора: python tools/render_places.py имя[:угол] ...  → public/img/places/<имя>.webp. Нужен ffmpeg."""
import math
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'img' / 'places'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'models' / 'landmarks.glb'))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.use_denoising = 10, True
scene.render.resolution_x, scene.render.resolution_y = 480, 300
scene.view_settings.view_transform = 'Standard'
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
tree = world.node_tree
bg = tree.nodes['Background']
coord, split, ramp = (tree.nodes.new('ShaderNode' + n) for n in ('TexCoord', 'SeparateXYZ', 'ValToRGB'))
tree.links.new(coord.outputs['Generated'], split.inputs[0])
tree.links.new(split.outputs['Z'], ramp.inputs[0])
tree.links.new(ramp.outputs[0], bg.inputs[0])
ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.5, (0.95, 0.74, 0.58, 1)
ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.62, (0.2, 0.42, 0.85, 1)
bg.inputs[1].default_value = 0.7
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle, sun.data.color = 3, 0.03, (1, 0.86, 0.68)
scene.collection.objects.link(sun)
bpy.ops.mesh.primitive_plane_add(size=6000)
snow = bpy.data.materials.new('ground')
snow.use_nodes = True
snow.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.8, 0.85, 0.93, 1)
bpy.context.object.data.materials.append(snow)
camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
camera.data.lens, camera.data.clip_end = 38, 8000
scene.collection.objects.link(camera)
scene.camera = camera
bpy.context.view_layer.update()
marks = [o for o in scene.objects if o.name.startswith('lm_')]
for o in marks:
    o.hide_render = True
for word in sys.argv[1:]:
    name, _, angle = word.partition(':')
    o = bpy.data.objects['lm_' + name]
    o.hide_render = False
    corners = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mid = sum(corners, Vector()) / 8
    a = math.radians(float(angle or -60))
    look = Vector((math.cos(a), math.sin(a), 0.1)).normalized()
    sun.rotation_euler = (math.radians(58), 0, a + math.radians(90 + 38))
    camera.rotation_euler = (-look).to_track_quat('-Z', 'Y').to_euler()
    # отъезжаем, пока здание не войдёт в кадр с полями
    right, up = Vector((-math.sin(a), math.cos(a), 0)), Vector((0, 0, 1))
    tan = 18 / 38
    far = max(max(abs((c - mid).dot(right)) / tan, abs((c - mid).dot(up)) / tan * 1.6) + (c - mid).dot(look) for c in corners) * 1.08
    camera.location = mid + look * far
    camera.location.z = max(3, camera.location.z)
    png = OUT / f'{name}.png'
    scene.render.filepath = str(png)
    bpy.ops.render.render(write_still=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-q:v', '78', png.with_suffix('.webp')], check=True)
    png.unlink()
    o.hide_render = True
    print('done', name, flush=True)
