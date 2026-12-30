"""Карты двух банков, станок, который их печатает, и телефоны из магазина. Всё своё: без логотипов, с қошқар мүйіз.
python build_cards.py <папка> [имена…]  →  PNG с прозрачным фоном"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(sys.argv[1])
ONLY = sys.argv[2:]


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def fresh(w, h, wide, cam=(0, 0, 10), look=(0, 0, 0)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising = 32, True
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    c.data.type, c.data.ortho_scale = 'ORTHO', wide
    c.location = cam
    c.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(c)
    s.camera = c
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.82, 1, 1)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.55


def lamp(at, size, power, color=(1, 1, 1), look=(0, 0, 0)):
    d = bpy.data.lights.new('l', 'AREA')
    d.size, d.energy, d.color = size, power, color
    o = bpy.data.objects.new('l', d)
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def mat(color, rough=0.4, metal=0.0, glow=0.0, brushed=False, coat=0.0):
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    t, b = m.node_tree, m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    b.inputs['Coat Weight'].default_value = coat
    if glow:
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*srgb(color), 1), glow
    if brushed:  # шлифованный металл
        n, p, u, x = (t.nodes.new(k) for k in ('ShaderNodeTexNoise', 'ShaderNodeBump', 'ShaderNodeMapping', 'ShaderNodeTexCoord'))
        u.inputs['Scale'].default_value = (0.6, 90, 1)
        n.inputs['Scale'].default_value = 5
        p.inputs['Strength'].default_value = 0.12
        t.links.new(x.outputs['Object'], u.inputs[0])
        t.links.new(u.outputs[0], n.inputs['Vector'])
        t.links.new(n.outputs[0], p.inputs['Height'])
        t.links.new(p.outputs[0], b.inputs['Normal'])
    return m


def slab(w, h, d, r, m, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.01, n=14):
    """Плашка со скруглёнными углами: лежит в XY, верх в z = at.z + d / 2."""
    c = bpy.data.curves.new('s', 'CURVE')
    c.dimensions, c.fill_mode, c.extrude = '2D', 'BOTH', max(0.0001, d / 2 - bevel)
    c.bevel_depth, c.bevel_resolution = bevel, 3
    pts = []
    for cx, cy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n + 1):
            q = math.radians(a + 90 * k / n)
            pts.append((cx * (w / 2 - r - bevel) + math.cos(q) * r, cy * (h / 2 - r - bevel) + math.sin(q) * r))
    s = c.splines.new('POLY')
    s.points.add(len(pts) - 1)
    for p, (x, y) in zip(s.points, pts):
        p.co = (x, y, 0, 1)
    s.use_cyclic_u = True
    c.materials.append(m)
    o = bpy.data.objects.new('s', c)
    o.location, o.rotation_euler = at, rot
    bpy.context.scene.collection.objects.link(o)
    return o


def line(pts, thick, m, z=0.0):
    c = bpy.data.curves.new('l', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', thick, 3
    s = c.splines.new('POLY')
    s.points.add(len(pts) - 1)
    for p, (x, y) in zip(s.points, pts):
        p.co = (x, y, z, 1)
    c.materials.append(m)
    o = bpy.data.objects.new('l', c)
    bpy.context.scene.collection.objects.link(o)
    return o


def horns(x, y, k, m, z, thick=0.016, turn=0.0):
    """Қошқар мүйіз: два завитка на стебле и ромб."""
    def put(pts):
        c, s = math.cos(turn), math.sin(turn)
        line([(x + (a * c - b * s) * k, y + (a * s + b * c) * k) for a, b in pts], thick, m, z)
    for side in (-1, 1):
        curl = []
        for i in range(46):
            a, r = i / 45 * math.pi * 2.9, 0.46 * (1 - i / 45 * 0.8)
            curl.append((side * (0.46 - math.cos(a) * r), 0.42 + math.sin(a) * r))
        put([(0, -0.5), (0, 0.42)] if side > 0 else [(-0.42, -0.5), (0.42, -0.5)])
        put(curl)
    put([(0, 0.62), (0.17, 0.86), (0, 1.1), (-0.17, 0.86), (0, 0.62)])


def shoot(name):
    bpy.context.scene.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)


# ---------- карты: 8.56 × 5.4 см, ширина кадра 8.8 ----------
CARDS = {
    'kaspi-0': dict(base='#d8a441', metal=0.95, rough=0.3, brushed=True, line='#8a5a12', lm=1.0),
    'kaspi-1': dict(base='#d2201b', metal=0.15, rough=0.28, line='#ff6a55', lm=0.3),
    'fridom-0': dict(base='#16a34a', metal=0.2, rough=0.3, line='#8ff0ae', lm=0.3),
    'fridom-1': dict(base='#15181c', metal=0.7, rough=0.34, brushed=True, line='#38d06f', lm=0.8),
}


def card(name):
    v = CARDS[name]
    fresh(720, 456, 8.72)
    lamp((-5, 5, 6), 5, 520, (1, 0.95, 0.88))
    lamp((5, -3, 7), 6, 260, (0.8, 0.9, 1))
    lamp((1, 6, 2.2), 3, 160)
    slab(8.56, 5.4, 0.08, 0.32, mat(v['base'], v['rough'], v['metal'], brushed=v.get('brushed', False), coat=0.5), bevel=0.012)
    orn = mat(v['line'], 0.3, v['lm'])
    for i in range(5):  # лента завитков по правому краю
        horns(3.35, -2.02 + i * 0.99, 0.56, orn, 0.04, 0.02)
    if name.startswith('fridom'):  # степь: волны холмов
        for k in range(9):
            line([(-4.2 + i * 0.13, -2.55 + k * 0.17 + math.sin(i * 0.13 + k * 0.42) * (0.34 - k * 0.02)) for i in range(52)], 0.011, orn, 0.04)
    else:  # лучи солнца
        for k in range(17):
            a = math.radians(4 + k * 5.4)
            line([(-4.24 + math.cos(a) * r, -2.66 + math.sin(a) * r) for r in (1.1, 2.05 + (k % 2) * 0.35)], 0.011, orn, 0.04)
    gold = mat('#e9c46a', 0.25, 1)
    slab(1.18, 0.92, 0.03, 0.14, gold, (-3.1, 0.62, 0.05), bevel=0.008)
    dark = mat('#7a5a1c', 0.5, 0.6)
    for x1, y1, x2, y2 in ((-3.69, 0.62, -3.35, 0.62), (-2.85, 0.62, -2.51, 0.62), (-3.35, 0.2, -3.35, 1.04), (-2.85, 0.2, -2.85, 1.04), (-3.35, 0.84, -2.85, 0.84), (-3.35, 0.4, -2.85, 0.4)):
        line([(x1, y1), (x2, y2)], 0.012, dark, 0.066)
    pale = mat('#ffffff', 0.4)
    for r in (0.16, 0.3, 0.44):  # бесконтактная оплата
        line([(-2.25 + math.cos(math.radians(a)) * r, 0.62 + math.sin(math.radians(a)) * r) for a in range(-42, 43, 6)], 0.022, pale, 0.045)
    shoot(name)


# ---------- станок: печатает карту и выталкивает её из щели ----------
def machine():
    fresh(900, 560, 14.4, (0, -9, 7.4), (0, 0, 1.75))
    lamp((-7, -6, 10), 6, 1500, (1, 0.96, 0.9), (0, 0, 1))
    lamp((7, -5, 6), 5, 700, (0.8, 0.88, 1), (0, 0, 1))
    lamp((0, 6, 9), 5, 600)
    body, dark, soft = mat('#dfe3e8', 0.32, coat=0.4), mat('#20252d', 0.4), mat('#aab2bd', 0.35, 0.6)
    slab(12.2, 6, 3.4, 0.7, body, (0, 0, 1.7), bevel=0.22)
    slab(11.2, 4.9, 0.3, 0.5, dark, (0, 0.2, 3.42), bevel=0.08)
    slab(12.4, 6.2, 0.35, 0.7, soft, (0, 0, 0.18), bevel=0.05)
    up = (math.pi / 2, 0, 0)
    slab(10.4, 1.2, 0.2, 0.3, dark, (0, -2.98, 1.55), up, 0.04)      # щель
    slab(9.3, 0.34, 0.1, 0.12, mat('#05070a', 0.9), (0, -3.1, 1.55), up, 0.02)
    slab(9.6, 0.05, 0.12, 0.02, mat('#39e07a', glow=7), (0, -3.09, 2.06), up, 0.005)
    slab(3.3, 1.9, 0.12, 0.16, mat('#0d1b2c', 0.15, coat=1), (-3.1, 0.35, 3.62), bevel=0.03)
    for i, w in enumerate((2.5, 1.7, 2.1)):
        slab(w, 0.13, 0.02, 0.05, mat('#59c4ff', glow=3.2), (-3.1 - (2.5 - w) / 2, 0.85 - i * 0.42, 3.7), bevel=0.004)
    for i, c in enumerate(('#39e07a', '#ffb347', '#e2424d')):
        slab(0.7, 0.7, 0.2, 0.26, mat(c, 0.35, coat=0.6), (1.1 + i * 1.15, 0.35, 3.62), bevel=0.06)
    horns(4.75, 0.2, 0.62, mat('#c79a3f', 0.3, 1), 3.62, 0.035)
    for i in range(9):  # решётка вентилятора
        slab(0.09, 1.5, 0.08, 0.04, dark, (5.98, -1.6 + i * 0.36, 1.9), (0, math.pi / 2, 0), 0.01)
    shoot('machine')


# ---------- телефоны: спинка и экран рядом, 7 × 15 см ----------
PHONES = [('qarapaiym', '#3a4452', 0.55, 0.1, 1, 0.45), ('bars', '#4b7bd8', 0.3, 0.2, 2, 0.85), ('tulpar', '#1f8f7d', 0.25, 0.35, 3, 0.95), ('alma', '#c9bfae', 0.32, 0.85, 3, 1.15), ('samruq', '#7a4fd0', 0.22, 0.45, 2, 1.2)]


def phone(name):
    _, color, rough, metal, eyes, r = next(p for p in PHONES if p[0] == name)
    fresh(480, 500, 17, (1.55, -5.5, 13), (0.55, 0, 0))
    lamp((-7, 5, 9), 6, 1000, (1, 0.96, 0.9))
    lamp((8, -4, 8), 6, 600, (0.8, 0.9, 1))
    lamp((0, 9, 4), 4, 420)
    shell, rim, ink = mat(color, rough, metal, coat=0.6), mat(color, 0.25, 1), mat('#07090d', 0.12, coat=1)
    turn, flip = math.radians(9), name == 'samruq'

    def at(x, y, z, side):
        a = turn * side
        cx, cy = (-2.5, 0.5) if side > 0 else (3.0, -0.5)
        return (cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a), z)
    rot = (0, 0, turn)
    # спинка
    for h, dy in (((7.1, 3.62), (7.1, -3.62)) if flip else ((14.2, 0),)):
        slab(7, h, 0.75, r, rim, at(0, dy, 0, 1), rot, 0.16)
        slab(6.8, h - 0.2, 0.12, r, shell, at(0, dy, 0.37, 1), rot, 0.05)
    if eyes == 1:
        spots = [(0, 5.3)]
    elif flip:
        spots = [(-2.2, 5.9), (-0.3, 5.9)]
        slab(6.1, 6.1, 0.05, 0.8, ink, at(0, 3.62, 0.43, 1), rot, 0.02)
    elif eyes == 2:
        spots = [(-2.2, 5.6), (-2.2, 3.7)]
    else:
        spots = [(-2.2, 5.7), (-2.2, 3.7), (-0.4, 4.7)]
        slab(4.3, 4.3, 0.3, 1.1, shell, at(-1.25, 4.7, 0.46, 1), rot, 0.1)
    for x, y in spots:
        for d, z, m in ((1.75, 0.55, rim), (1.45, 0.64, ink)):
            slab(d, d, 0.34, d / 2 - 0.06, m, at(x, y, z, 1), rot, 0.05)
        slab(0.6, 0.6, 0.1, 0.27, mat('#26406b', 0.05, coat=1), at(x, y, 0.82, 1), rot, 0.02)
    horns(*at(0, -1.2 if not flip else -3.6, 0, 1)[:2], 1.15, rim, 0.45, 0.035, turn)
    # экран
    rot = (0, 0, -turn)
    slab(7, 14.2, 0.75, r, rim, at(0, 0, 0.95, -1), rot, 0.16)
    slab(6.75, 13.95, 0.08, r, ink, at(0, 0, 1.33, -1), rot, 0.03)
    glow = mat('#1c4fa0', glow=1.0)
    n, x, g = (glow.node_tree.nodes.new(k) for k in ('ShaderNodeValToRGB', 'ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ'))
    mm = glow.node_tree.nodes.new('ShaderNodeMath')
    mm.operation = 'MULTIPLY_ADD'
    mm.inputs[1].default_value, mm.inputs[2].default_value = 1 / 13, 0.5
    n.color_ramp.elements[0].color, n.color_ramp.elements[1].color = (*srgb('#0b1236'), 1), (*srgb('#ff9d6b'), 1)
    n.color_ramp.elements.new(0.55).color = (*srgb(color if name not in ('qarapaiym', 'alma') else '#3f63c9'), 1)
    link = glow.node_tree.links.new
    link(x.outputs['Object'], g.inputs[0]); link(g.outputs[1], mm.inputs[0]); link(mm.outputs[0], n.inputs[0]); link(n.outputs[0], glow.node_tree.nodes['Principled BSDF'].inputs['Emission Color'])
    glow.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0, 0, 0, 1)
    slab(6.35, 13.5, 0.03, max(0.3, r - 0.2), glow, at(0, 0, 1.4, -1), rot, 0.01)
    icons = ['#e4574c', '#35b95a', '#21b8a6', '#ffb53d', '#8b6bff', '#4aa8ff', '#f27aa0', '#ffffff']
    for i in range(16):
        slab(1.05, 1.05, 0.03, 0.26, mat(icons[(i * 5 + 2) % 8], glow=0.75), at(-2.3 + (i % 4) * 1.53, 0.4 - (i // 4) * 1.62, 1.44, -1), rot, 0.01)
    if eyes > 1:
        slab(1.7, 0.42, 0.03, 0.18, ink, at(0, 6.1, 1.44, -1), rot, 0.01)
    shoot(name)


JOBS = {**{k: card for k in CARDS}, 'machine': lambda _: machine(), **{p[0]: phone for p in PHONES}}
for job, run in JOBS.items():
    if not ONLY or job in ONLY:
        run(job)
