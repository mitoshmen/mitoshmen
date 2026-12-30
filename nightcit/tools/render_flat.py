"""Картинки квартиры. python tools/render_flat.py flat.glb папка view "1,2,3,…" x,y,z x,y,z имя — вид комнаты с обстановкой
  python tools/render_flat.py flat.glb папка items [сколько частей, номер части, имена вещей] — картинки вещей для покупки (потом png → webp в public/img/flat)"""
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SLOTS = ['sofa', 'tv', 'bed', 'kitchen', 'table', 'corner', 'rug', 'lamp', 'plant', 'decor']
src, out, mode, *rest = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 20, True
sc.view_settings.view_transform = 'AgX'
world = sc.world = bpy.data.worlds.new('w')
world.use_nodes = True
back = world.node_tree.nodes['Background']
things = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
for m in bpy.data.materials:
    b = m.node_tree.nodes.get('Principled BSDF')
    if not b:
        continue
    if m.name.startswith('glow_') or m.name == 'screen_tv':
        b.inputs['Emission Color'].default_value = b.inputs['Base Color'].default_value
        b.inputs['Emission Strength'].default_value = 0.7 if 'screen' in m.name else 5 if mode == 'view' else 1 if 'pink' in m.name or 'blue' in m.name or 'fire' in m.name else 3
    if m.name == 'floor':
        b.inputs['Base Color'].default_value = (0.42, 0.24, 0.12, 1)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sc.collection.objects.link(cam)
sc.camera = cam


def aim(at, to):
    cam.location = at
    cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def light(kind, at, power, size=1.0, color=(1, 0.86, 0.68), rot=(0, 0, 0)):
    o = bpy.data.objects.new('l', bpy.data.lights.new('l', kind))
    o.data.energy, o.data.color, o.location, o.rotation_euler = power, color, at, rot
    if kind == 'AREA':
        o.data.size = size
    sc.collection.objects.link(o)
    return o


if mode == 'view':
    kit, at, to, name = rest
    cls, _, kit = kit.rpartition(':')  # «3:1,2,…» — отделка класса 3
    show = {'room', f'shell_{cls or 1}', *(f'{s}_{n}' for s, n in zip(SLOTS, kit.split(',')))}
    for n, o in things.items():
        o.hide_render = n not in show
    back.inputs[0].default_value = (0.05, 0.08, 0.2, 1)
    for x, y in ((2.7, 2.1), (2.6, -0.7), (-3.9, 1.6)):
        light('AREA', (x, y, 2.35), 90, 0.8)
    light('AREA', (0, -3.4, 2.7), 25, 0.6)
    cam.data.lens = 17
    aim([float(v) for v in at.split(',')], [float(v) for v in to.split(',')])
    sc.render.resolution_x, sc.render.resolution_y = 800, 450
    sc.render.filepath = str(Path(out) / f'{name}.png')
    bpy.ops.render.render(write_still=True)
else:
    parts, mine = (int(v) for v in (rest[:2] or (1, 0)))
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 176
    back.inputs[0].default_value, back.inputs[1].default_value = (0.92, 0.94, 1, 1), 0.75
    light('SUN', (0, 0, 9), 2.6, color=(1, 0.96, 0.9))
    sun = sc.collection.objects[-1]
    # откуда смотреть: поворот вокруг вещи и наклон
    LOOK = {'sofa': (58, 26), 'tv': (-62, 10), 'bed': (52, 28), 'kitchen': (152, 14), 'table': (25, 30), 'corner': (38, 24), 'rug': (60, 48), 'lamp': (30, 4), 'plant': (20, 12), 'decor': (-78, 4)}
    names = sorted(n for n in things if re.fullmatch(r'\w+_\d', n) and (len(rest) < 3 or n in rest[2:]))
    for i, n in enumerate(names):
        if i % parts != mine:
            continue
        for k, o in things.items():
            o.hide_render = k != n
        o, slot = things[n], n[:-2]
        pts = [o.matrix_world @ v.co for v in o.data.vertices]
        if slot in ('lamp', 'plant'):  # только та часть, что в гостиной
            near = {'lamp': Vector((2.75, 2.1, 0)), 'plant': Vector((5.2, 3.65, 0))}[slot]
            if n == 'plant_2':
                near = Vector((-5.2, 3.55, 0))
            if n == 'lamp_1':
                near = Vector((0.35, 3.75, 0))
            pts = [p for p in pts if (p.xy - near.xy).length < 0.95]
        if n == 'plant_3':
            pts = [o.matrix_world @ v.co for v in o.data.vertices if (o.matrix_world @ v.co - Vector((5.7, -2.65, 1.5))).length < 1.3]
        turn, tilt = (math.radians(v) for v in LOOK[slot])
        if n == 'plant_3':
            turn = math.radians(-70)
        way = Vector((math.sin(turn) * math.cos(tilt), -math.cos(turn) * math.cos(tilt), math.sin(tilt)))
        side, up = Vector((math.cos(turn), math.sin(turn), 0)), None
        up = way.cross(side)
        a, b = [p.dot(side) for p in pts], [p.dot(up) for p in pts]
        mid = side * (min(a) + max(a)) / 2 + up * (min(b) + max(b)) / 2 + way * max(p.dot(way) for p in pts)
        cam.data.type, cam.data.ortho_scale = 'ORTHO', max(max(a) - min(a), max(b) - min(b)) * 1.08
        cam.data.clip_end = 60
        aim(mid + way * (0.3 if slot in ('lamp', 'plant') else 6), mid)
        sun.rotation_euler = (math.radians(42), 0, turn + math.radians(-35))
        sc.render.filepath = str(Path(out) / f'{n.replace("_", "-")}.png')
        bpy.ops.render.render(write_still=True)
