"""Большие картинки машин для автосалона: студия, мягкий свет, Cycles.
Каждая машина снята дважды — в белой и в чёрной краске. Игра складывает их и получает любой цвет (public/js/drive/stage.js).
Запуск: python tools/render_stage.py папка_с_несжатыми_моделями куда [имя…]"""
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

JS = Path(__file__).resolve().parent.parent / 'public/js/drive'
FIT = dict(re.findall(r"^  (\w+): \{ (cowl: .*?) \},$", (JS / 'carmodel.js').read_text(), re.M))
FROM, OUT, *NAMES = sys.argv[1:]
FROM, OUT = Path(FROM), Path(OUT)
OUT.mkdir(parents=True, exist_ok=True)
number = lambda kind, key: float(re.search(rf"\b{key}: (-?[\d.]+)", FIT[kind]).group(1))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.render.resolution_x, scene.render.resolution_y = 1280, 600
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.5, 0.56, 0.66, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.16


def soft(at, aim, size, power):
    lamp = bpy.data.objects.new('soft', bpy.data.lights.new('soft', 'AREA'))
    lamp.data.shape, lamp.data.size, lamp.data.size_y, lamp.data.energy = 'RECTANGLE', *size, power
    lamp.location = at
    lamp.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(lamp)


soft((0, 0, 6.5), (0, 0, 0), (1.6, 7), 300)      # длинная лампа над крышей: блик вдоль кузова
soft((-5.5, -7, 2.6), (0, 0, 0.8), (2.2, 1.6), 150)  # спереди слева
soft((8, -2, 2.2), (0, 0, 0.7), (0.8, 4.5), 210)     # узкая полоса по борту
soft((2, 9, 3.4), (0, 0, 1), (7, 1), 220)          # контур сзади

bpy.ops.mesh.primitive_plane_add(size=60)
floor = bpy.context.object
floor.is_shadow_catcher = True

cam = scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.lens = 85
scene.collection.objects.link(cam)

tree = lambda o: [o, *o.children_recursive]
for name in NAMES or FIT:
    path = FROM / f'{name}.glb'
    if not path.exists():
        continue
    old = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    came = [o for o in scene.objects if o not in old]
    tops = {o.name.split('.')[0]: o for o in came if o.parent is None}
    home = {o.name: o.matrix_world.copy() for o in came}
    for o in came:
        o.hide_render = True
    turn, shown = Matrix.Rotation(math.radians(-36), 4, 'Z'), []

    def put(what, matrix):
        for o in tree(tops[what]):
            if o.type == 'MESH':
                c = o.copy()
                c.parent, c.hide_render = None, False
                scene.collection.objects.link(c)
                c.matrix_world = matrix @ home[o.name]
                shown.append(c)

    put(f'car_{name}', turn)
    x, front, rear, size = (number(name, k) for k in ('x', 'front', 'rear', 'wheel'))
    wheel = re.search(r"tyre: '(\w+)'", FIT[name]).group(1)
    for side in (-1, 1):
        for y in (front, rear):
            put(wheel, turn @ Matrix.Translation((side * x, -y, 0.352 * size)) @ Matrix.Rotation(0 if side > 0 else math.pi, 4, 'Z') @ Matrix.Scale(size, 4))
    paint = {}
    for slot in (s for o in shown for s in o.material_slots):
        kind, node = slot.material.name.split('.')[0], slot.material.node_tree.nodes.get('Principled BSDF')
        if not node:
            continue
        if kind == 'paint':
            for link in list(node.inputs['Base Color'].links):
                slot.material.node_tree.links.remove(link)
            node.inputs['Metallic'].default_value, node.inputs['Roughness'].default_value = 0, 0.4
            node.inputs['Coat Weight'].default_value, node.inputs['Coat Roughness'].default_value = 1, 0.03
            paint[slot.material.name] = node.inputs['Base Color']
        if kind == 'car_glass':
            node.inputs['Base Color'].default_value = (0.01, 0.012, 0.015, 1)
            node.inputs['Alpha'].default_value, node.inputs['Roughness'].default_value = 0.72, 0.12
            node.inputs['Specular IOR Level'].default_value = 0.08  # лампа не должна белеть в стекле
    # камера подстраивается под размер: маленькая машина и джип одинаково крупно
    spots = [o.matrix_world @ Vector(c) for o in shown for c in o.bound_box]
    low, high = (Vector(f(p[i] for p in spots) for i in range(3)) for f in (min, max))
    wide, tall, mid = high.x - low.x, high.z - low.z, (low.x + high.x) / 2
    away = max(wide * 1.04, tall * 2.4) * 85 / 36 + 2
    cam.location = (mid, -away, 1.35)
    cam.rotation_euler = (Vector((mid, 0, tall * 0.44)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for tag, tone in (('w', 0.8), ('k', 0.0)):
        for socket in paint.values():
            socket.default_value = (tone, tone, tone, 1)
        scene.render.filepath = str(OUT / f'{name}-{tag}.png')
        bpy.ops.render.render(write_still=True)
    for o in [*shown, *came]:
        bpy.data.objects.remove(o)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
