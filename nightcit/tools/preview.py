"""Пробные снимки моделей: каждая вещь отдельно, три четверти спереди."""
import math

import bpy
from mathutils import Vector


def show(things, folder, only=None, turn=-32, up=16, size=520):
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = 12, True
    scene.render.resolution_x, scene.render.resolution_y = size, size
    scene.view_settings.view_transform = 'Standard'
    for m in bpy.data.materials:  # запечённые тени видны и здесь
        tree, b = m.node_tree, m.node_tree.nodes['Principled BSDF']
        color, mix = tree.nodes.new('ShaderNodeVertexColor'), tree.nodes.new('ShaderNodeMix')
        color.layer_name, mix.data_type, mix.blend_type = 'Color', 'RGBA', 'MULTIPLY'
        mix.inputs[0].default_value = 1
        mix.inputs[6].default_value = b.inputs['Base Color'].default_value
        tree.links.new(color.outputs[0], mix.inputs[7])
        tree.links.new(mix.outputs[2], b.inputs['Base Color'])
        if m.name.startswith('pane_'):
            b.inputs['Alpha'].default_value = 0.35
        if m.name.startswith(('glow_', 'lit_')):
            tree.links.new(mix.outputs[2], b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value = 0.5
    world = scene.world or bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.74, 0.9, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 2.6, (math.radians(48), 0, math.radians(-38))
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    for o in (sun, eye):
        scene.collection.objects.link(o)
    scene.camera = eye
    for o in things:
        o.hide_render = True
    for o in things:
        if only and o.name not in only:
            continue
        o.hide_render = False
        box = [Vector(c) for c in o.bound_box]
        mid, far = sum(box, Vector()) / 8, max((a - b).length for a in box for b in box)
        a, e = math.radians(turn), math.radians(up)
        eye.location = mid + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * far * 1.45
        eye.rotation_euler = (mid - eye.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(folder / f'{o.name}.png')
        bpy.ops.render.render(write_still=True)
        o.hide_render = True
