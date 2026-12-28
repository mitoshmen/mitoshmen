"""Свет на склонах Медеу и Шымбулака и дальние хребты (Blender).
Запуск: python tools/render_tau.py <папка с bake/> [размер] — после build_tau.py. Пишет bake/shade.png и bake/far.glb."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

BAKE = Path(sys.argv[1]) / 'bake'
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
SUN = (-0.52, 0.66, 0.54)  # откуда светит: запад, верх, юг — как в public/js/tau/index.js
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def grid(name, H, half, keep=None):
    n = H.shape[0]
    axis = np.linspace(-half, half, n)
    X, Z = np.meshgrid(axis, axis)
    co = np.stack([X, -Z, H], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange(n * n).reshape(n, n)
    quads = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1)
    if keep is not None:
        quads = quads[keep]
    quads = quads.reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(co))
    me.vertices.foreach_set('co', co.ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set('vertex_index', quads.ravel().astype(np.int32))
    me.polygons.add(len(quads))
    me.polygons.foreach_set('loop_start', np.arange(0, quads.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


H = np.load(BAKE / 'world.npz')['H'].astype(np.float32)
F = np.load(BAKE / 'far.npy')
near = grid('near', H, 3200)
near.data.polygons.foreach_set('use_smooth', np.ones(len(near.data.polygons), bool))

# дальние горы: кольцо вокруг подробной части, край заведён под неё
n = F.shape[0]
c = (np.arange(n - 1) + 0.5) * 150 - 27000
CX, CZ = np.meshgrid(c, c)
inner = (np.abs(CX) < 3000) & (np.abs(CZ) < 3000)
axis = np.linspace(-27000, 27000, n)
VX, VZ = np.meshgrid(axis, axis)
under = (np.abs(VX) < 3200) & (np.abs(VZ) < 3200)
G = F - np.where(under, 60, 0)
ring = np.hypot(CX, CZ) < 26900
far = grid('far', G, 27000, ring & ~inner)

white = bpy.data.materials.new('white')
white.use_nodes = True
bsdf = next(k for k in white.node_tree.nodes if k.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1)
bsdf.inputs['Roughness'].default_value = 1
bsdf.inputs['Specular IOR Level'].default_value = 0
near.data.materials.append(white)
far.data.materials.append(white)

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.1
sun.data.angle = math.radians(2.5)
from mathutils import Vector
sun.rotation_euler = Vector((SUN[0], -SUN[2], SUN[1])).to_track_quat('Z', 'Y').to_euler()
scene.collection.objects.link(sun)
world = bpy.data.worlds.new('sky')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.62, 1, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = 0.75
scene.world = world
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 6400
cam.data.clip_end = 9000
cam.location = (0, 0, 5000)
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = 'CYCLES'
scene.cycles.samples = 20
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.view_settings.view_transform = 'Standard'
scene.render.filepath = str(BAKE / 'shade.png')
bpy.ops.render.render(write_still=True)

# дальние горы легче: плоское упрощаем сильно, хребты оставляем
bpy.context.view_layer.objects.active = far
near.select_set(False)
mod = far.modifiers.new('light', 'DECIMATE')
mod.ratio = 26000 / (len(far.data.polygons) * 2)
bpy.ops.object.modifier_apply(modifier='light')
far.data.polygons.foreach_set('use_smooth', np.ones(len(far.data.polygons), bool))
bpy.data.objects.remove(near)
far.data.materials.clear()
for ob in list(scene.objects):
    ob.select_set(ob is far)
bpy.ops.export_scene.gltf(filepath=str(BAKE / 'far.glb'), use_selection=True, export_materials='NONE')
print('дальние горы', len(far.data.vertices), 'вершин')
