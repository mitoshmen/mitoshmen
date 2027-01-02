"""Деревья Алматы в четыре времени года: карагач, тополь, берёза, тянь-шаньская ель, сосна, живая изгородь.
Каждое дерево собирается в Blender из тысяч веток и рендерится в Cycles на прозрачном фоне; в игре это плоская картинка,
которая всегда повёрнута к водителю. Запуск: python tools/render_trees.py [winter | spring | summer | autumn | palms] [номера | atlas].
Результат — public/img/almaty/trees.webp и trees_<время года>.webp (4 на 2). Хвойные без снега одни на все три тёплых сезона."""
import math
import random
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent.parent / 'public' / 'img' / 'almaty'
TMP = Path(tempfile.gettempdir()) / 'nightcit_trees'
TMP.mkdir(parents=True, exist_ok=True)
W, H = 512, 768
rnd = random.Random(1)
SEASON = 'winter'
TWIGS = []  # концы веток: там растут листья
# порода → сколько листьев, длина листа в метрах, цвета и их доли
LEAVES = {
    'spring': {0: (52000, 0.085, [((96, 140, 48), 5), ((142, 178, 78), 4), ((172, 196, 104), 1)]),
               1: (70000, 0.085, [((246, 214, 224), 5), ((255, 243, 246), 7), ((232, 176, 196), 2), ((128, 160, 70), 1.2)]),  # цветущая яблоня: Алматы — город яблок
               2: (64000, 0.08, [((108, 146, 56), 5), ((150, 180, 84), 4)]),
               3: (42000, 0.075, [((122, 164, 58), 5), ((164, 194, 88), 4)]),
               7: (17000, 0.05, [((92, 140, 48), 5), ((138, 176, 76), 4)])},
    'summer': {0: (105000, 0.115, [((44, 82, 32), 5), ((70, 110, 44), 5), ((98, 134, 56), 2)]),
               1: (95000, 0.11, [((52, 92, 38), 5), ((82, 122, 50), 5), ((112, 146, 64), 2)]),
               2: (125000, 0.1, [((58, 92, 44), 5), ((88, 120, 60), 4), ((134, 152, 104), 1.6)]),  # у тополя изнанка листа светлая
               3: (80000, 0.09, [((62, 104, 42), 5), ((98, 138, 58), 4)]),
               7: (30000, 0.06, [((42, 82, 32), 5), ((74, 114, 46), 4)])},
    'palms': {1: (80000, 0.07, [((96, 116, 62), 5), ((132, 148, 86), 4), ((74, 92, 48), 3)]),  # гаф — дерево пустыни
              7: (30000, 0.07, [((58, 96, 38), 6), ((92, 128, 52), 3), ((214, 52, 124), 5)])},  # бугенвиллея
    'autumn': {0: (66000, 0.115, [((190, 148, 40), 5), ((142, 126, 48), 3), ((206, 170, 70), 3), ((132, 84, 36), 1.5)]),
               1: (64000, 0.11, [((206, 104, 30), 5), ((172, 58, 28), 4), ((222, 150, 46), 3), ((126, 44, 28), 1.5)]),
               2: (84000, 0.1, [((214, 176, 54), 5), ((176, 154, 56), 3), ((228, 196, 90), 2)]),
               3: (54000, 0.09, [((228, 184, 52), 5), ((206, 148, 38), 4), ((238, 206, 96), 2)]),
               7: (22000, 0.06, [((158, 52, 34), 5), ((176, 96, 40), 3), ((112, 96, 44), 2)])},
}


def linear(c):
    return tuple((v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c)


def bark(name, low, high, snow, scale=3.0, patch=0.5):
    """Кора с пятнами; сверху на ветках лежит снег. snow — насколько его много."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    add = lambda kind: t.nodes.new('ShaderNode' + kind)
    b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.95
    coord, noise, ramp = add('TexCoord'), add('TexNoise'), add('ValToRGB')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = scale, 5
    t.links.new(coord.outputs['Object'], noise.inputs['Vector'])
    t.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = patch - 0.1, patch + 0.12
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*linear(low), 1), (*linear(high), 1)
    geo, cut, drift, total, edge, mix = add('NewGeometry'), add('SeparateXYZ'), add('TexNoise'), add('Math'), add('ValToRGB'), add('Mix')
    drift.inputs['Scale'].default_value = 1.7
    t.links.new(coord.outputs['Object'], drift.inputs['Vector'])
    t.links.new(geo.outputs['Normal'], cut.inputs[0])
    total.operation = 'MULTIPLY_ADD'
    total.inputs[1].default_value = 0.5
    t.links.new(cut.outputs['Z'], total.inputs[0])
    t.links.new(drift.outputs['Fac'], total.inputs[2])
    edge.color_ramp.elements[0].position, edge.color_ramp.elements[1].position = min(0.98, 1 - snow), min(1.0, 1.1 - snow)
    t.links.new(total.outputs[0], edge.inputs['Fac'])
    mix.data_type = 'RGBA'
    a, c = [i for i in mix.inputs if i.type == 'RGBA'][:2]
    if SEASON == 'winter':
        t.links.new(edge.outputs['Color'], mix.inputs['Factor'])
    else:
        mix.inputs['Factor'].default_value = 0
    t.links.new(ramp.outputs['Color'], a)
    c.default_value = (0.86, 0.9, 0.97, 1)
    t.links.new([o for o in mix.outputs if o.type == 'RGBA'][0], b.inputs['Base Color'])
    return m


class Wood:
    """Все ветки одного материала — одна кривая: Blender быстро превращает её в трубки."""

    def __init__(self, material, round_=2):
        self.curve = bpy.data.curves.new('w', 'CURVE')
        self.curve.dimensions, self.curve.bevel_depth, self.curve.bevel_resolution = '3D', 1.0, round_
        self.curve.use_fill_caps = True
        self.curve.materials.append(material)
        bpy.context.collection.objects.link(bpy.data.objects.new('w', self.curve))

    def add(self, points, r0, r1):
        s = self.curve.splines.new('POLY')
        s.points.add(len(points) - 1)
        for i, p in enumerate(points):
            s.points[i].co = (*p, 1)
            s.points[i].radius = r0 + (r1 - r0) * i / (len(points) - 1)


def crooked(a, direction, length, bend, sag=0.0, n=5):
    """Изогнутая ветка: точки и направление на конце."""
    out, d, p = [Vector(a)], Vector(direction).normalized(), Vector(a)
    for _ in range(n):
        d = (d + Vector((rnd.gauss(0, bend), rnd.gauss(0, bend), rnd.gauss(0, bend) + sag))).normalized()
        p = p + d * (length / n)
        out.append(p.copy())
    return out, d


def grow(wood, start, direction, length, radius, depth, spread, up, forks=4):
    points, end = crooked(start, direction, length, 0.13, up * 0.16)
    wood.add(points, radius, max(0.006, radius * 0.5))
    if depth <= 1:
        TWIGS.append(points)
    if depth == 0:
        return
    for k in range(forks + (depth < 2) * 2):
        t = rnd.uniform(0.25, 1.0) if k else 1.0
        i = min(len(points) - 2, int(t * (len(points) - 1)))
        p = points[i].lerp(points[i + 1], t * (len(points) - 1) - i)
        side = Matrix.Rotation(rnd.uniform(0, math.tau), 3, end) @ end.orthogonal().normalized()
        d = (end * (1 - spread) + side * spread + Vector((0, 0, up))).normalized()
        grow(wood, p, d, length * rnd.uniform(0.48, 0.74), max(0.007, radius * rnd.uniform(0.42, 0.56)), depth - 1, spread, up, forks)


def elm(height, seed, colors=((52, 44, 38), (92, 80, 70)), lean=0.62, spread=0.5, up=0.16, arms=7, trunk=0.24, snow=0.32):
    rnd.seed(seed)
    wood = Wood(bark('bark', *colors, snow))
    top = height * 0.27
    points, _ = crooked((0, 0, -0.2), (0, 0, 1), top + 0.2, 0.03)
    wood.add(points, trunk * 1.2, trunk * 0.85)
    for i in range(arms):
        a = i / arms * math.tau + rnd.uniform(-0.3, 0.3)
        k = lean * rnd.uniform(0.35, 1.0)
        grow(wood, points[-1] - Vector((0, 0, rnd.uniform(0, 0.4))), (math.cos(a) * k, math.sin(a) * k, 1 - k * 0.4), height * rnd.uniform(0.3, 0.37), trunk * 0.5, 4, spread, up)


# пирамидальный тополь: узкая свеча, ветки почти вдоль ствола
def poplar(height, seed):
    rnd.seed(seed)
    wood = Wood(bark('bark', (84, 80, 68), (134, 128, 112), 0.24))
    points, _ = crooked((0, 0, -0.2), (0, 0, 1), height * 0.95, 0.012, n=12)
    wood.add(points, 0.24, 0.02)
    for i in range(64):
        t = 0.1 + 0.86 * (i / 63)
        a = i * 2.4 + rnd.uniform(-0.3, 0.3)
        z = height * 0.95 * t
        length = height * 0.24 * (1 - t) ** 0.5 * min(1, 0.45 + t * 2.4) * rnd.uniform(0.8, 1.15)
        grow(wood, (0, 0, z), (math.cos(a) * 0.36, math.sin(a) * 0.36, 1), length, 0.05 * (1.1 - t), 2, 0.26, 0.42, 4)


def birch(height, seed):
    rnd.seed(seed)
    white, twig = Wood(bark('white', (60, 54, 50), (222, 218, 210), 0.12, 5, 0.4)), Wood(bark('twig', (74, 52, 46), (104, 76, 66), 0.2))
    points, _ = crooked((0, 0, -0.2), (0, 0, 1), height * 0.92, 0.035, n=10)
    white.add(points, 0.15, 0.02)
    for i in range(38):
        t = 0.2 + 0.76 * i / 37
        k = t * 10
        p = points[int(k)].lerp(points[min(10, int(k) + 1)], k % 1)
        a = i * 2.4
        length = height * 0.24 * (1 - t) ** 0.6 * rnd.uniform(0.8, 1.2) + 0.3
        limb, end = crooked(p, (math.cos(a) * 0.7, math.sin(a) * 0.7, 0.8), length, 0.08, -0.03)
        twig.add(limb, 0.035, 0.01)
        for _ in range(15):  # свисающие прутики
            q = limb[rnd.randint(1, 5)]
            hang, _d = crooked(q, (rnd.gauss(0, 0.5), rnd.gauss(0, 0.5), rnd.uniform(-0.2, 0.5)), rnd.uniform(0.7, 1.5), 0.1, -0.34, 6)
            twig.add(hang, 0.011, 0.005)
            TWIGS.append(hang)
            for _ in range(3):
                more, _d = crooked(hang[rnd.randint(1, 4)], (rnd.gauss(0, 0.5), rnd.gauss(0, 0.5), -0.2), rnd.uniform(0.4, 0.8), 0.1, -0.3, 4)
                twig.add(more, 0.008, 0.004)
                TWIGS.append(more)


# тянь-шаньская ель: узкая, тёмная, ветви свисают, на них снег
def spruce(height, seed, wide=0.17, snow=0.27, green=((18, 38, 30), (44, 72, 54))):
    rnd.seed(seed)
    needles, wood = Wood(bark('needle', *green, snow, 6), 1), Wood(bark('bark', (62, 50, 42), (92, 76, 64), 0.1))
    wood.add([(0, 0, -0.2), (0, 0, height * 0.97)], 0.17, 0.02)
    needles.add([(0, 0, height * 0.93), (0, 0, height)], 0.06, 0.015)
    tiers = int(height * 4.2)
    for i in range(tiers):
        t = i / (tiers - 1)
        z, reach = 0.55 + (height - 0.75) * t, ((1 - t) ** 0.85 * height * wide + 0.12)
        n = max(5, int(11 - t * 5))
        for k in range(n):
            a = k / n * math.tau + i * 0.9 + rnd.uniform(-0.2, 0.2)
            r = reach * rnd.uniform(0.78, 1.14)
            limb, _d = crooked((0, 0, z), (math.cos(a), math.sin(a), 0.22), r, 0.05, -0.17, 7)
            needles.add(limb, 0.05, 0.025)
            for j in range(1, 8):
                for side in (-1, 1):
                    twig = (1 - j / 9) * r * 0.46 + 0.07
                    d = Vector((math.cos(a + side * 0.95), math.sin(a + side * 0.95), -0.28))
                    line, _d = crooked(limb[j], d, twig, 0.08, -0.12, 3)
                    needles.add(line, 0.048, 0.02)
                    if twig > 0.3:
                        for q in (1, 2):
                            more, _d = crooked(line[q], (math.cos(a), math.sin(a), -0.35), twig * 0.42, 0.08, -0.1, 2)
                            needles.add(more, 0.04, 0.018)


def pine(height, seed):
    rnd.seed(seed)
    wood, needles = Wood(bark('bark', (104, 66, 44), (150, 100, 68), 0.12)), Wood(bark('needle', (30, 54, 38), (70, 98, 66), 0.36, 6), 1)
    points, _ = crooked((0, 0, -0.2), (0, 0, 1), height * 0.92, 0.03, n=8)
    wood.add(points, 0.2, 0.05)
    for i in range(34):
        t = 0.38 + 0.6 * i / 33
        p = points[int(t * 8)].lerp(points[min(8, int(t * 8) + 1)], (t * 8) % 1)
        a = i * 2.4
        limb, _d = crooked(p, (math.cos(a), math.sin(a), 0.35), height * 0.27 * (1.12 - t) * rnd.uniform(0.8, 1.25) + 0.4, 0.12, 0.05)
        wood.add(limb, 0.055, 0.015)
        for j in range(2, 6):
            for _ in range(5):  # пучки хвои
                c = limb[j] + Vector((rnd.gauss(0, 0.22), rnd.gauss(0, 0.22), rnd.gauss(0.06, 0.12)))
                for _ in range(16):
                    d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.6, 0.8))).normalized()
                    needles.add([c, c + d * rnd.uniform(0.16, 0.3)], 0.02, 0.006)


# живая изгородь и кусты под снегом: секция 3 м
def hedge(height, seed):
    rnd.seed(seed)
    wood = Wood(bark('bark', (62, 50, 42), (108, 86, 66), 0.36), 1)
    for _ in range(60):
        x = rnd.uniform(-1.15, 1.15)
        for _ in range(3):
            grow(wood, (x, rnd.uniform(-0.3, 0.3), -0.05), (rnd.gauss(0, 0.3), rnd.gauss(0, 0.3), 1), height * rnd.uniform(0.4, 0.55), 0.014, 2, 0.4, 0.3, 3)


# пальма: fan — веерная (вашингтония), иначе финиковая с длинными перьями; dead — юбка из сухих листьев
def palm(height, seed, trunk=0.24, reach=3.1, fronds=46, fan=False, dead=14, lean=0.02):
    rnd.seed(seed)
    wood = Wood(bark('bark', (92, 74, 56), (150, 126, 98), 0, 9))
    green, pale, dry = [Wood(bark(n, a, b, 0, 4), 1) for n, a, b in (('leaf1', (38, 62, 26), (74, 104, 44)), ('leaf2', (84, 112, 50), (126, 148, 78)), ('dry', (120, 96, 60), (164, 138, 92)))]
    points, _ = crooked((0, 0, -0.2), (0, 0, 1), height + 0.2, lean, n=9)
    wood.add(points, trunk * 1.25, trunk * (0.55 if fan else 0.9))
    for i in range(int(height * 7)):  # кольца и обрубки старых листьев
        k = (i + 0.5) / int(height * 7) * 9
        q = points[int(k)].lerp(points[min(9, int(k) + 1)], k % 1)
        a, r = i * 2.4, trunk * (1.15 - 0.3 * k / 9 if not fan else 1.1 - 0.6 * k / 9)
        wood.add([q + Vector((math.cos(a) * r * 0.7, math.sin(a) * r * 0.7, 0)), q + Vector((math.cos(a) * r * 1.35, math.sin(a) * r * 1.35, 0.14))], 0.05, 0.02)
    top = points[-1]
    for i in range(fronds + dead):
        old = i >= fronds
        a = i * 2.39996 + rnd.uniform(-0.15, 0.15)
        t = i / fronds
        rise = rnd.uniform(-1.6, -0.9) if old else 1.5 - 2.0 * t + rnd.uniform(-0.12, 0.12)
        mat_ = dry if old else pale if rnd.random() < 0.3 else green
        d = Vector((math.cos(a), math.sin(a), rise)).normalized()
        if fan:
            stem, end = crooked(top - Vector((0, 0, 0.5 * (i % 5) / 5 + (0.9 if old else 0))), d, reach * 0.55, 0.04, -0.05, 4)
            mat_.add(stem, 0.03, 0.018)
            side = end.cross(Vector((0, 0, 1))).normalized()
            up = side.cross(end).normalized()
            for k in range(26):
                q = (k / 25 - 0.5) * math.radians(230)
                w = (end * math.cos(q) + side * math.sin(q) + up * 0.12 * math.cos(q * 2)).normalized()
                blade, _ = crooked(stem[-1], w, reach * 0.5 * (0.75 + 0.25 * math.cos(q)), 0.03, -0.1, 4)
                mat_.add(blade, 0.034, 0.006)
            continue
        rib, _ = crooked(top - Vector((0, 0, 0.45 if old else 0)), d, reach * rnd.uniform(0.85, 1.1) * (0.7 if old else 1), 0.03, -0.17, 12)
        mat_.add(rib, 0.032, 0.008)
        for k in range(8, 74):  # перья листа: к концу короче, чуть свисают
            s = k / 74 * 12
            q = rib[int(s)].lerp(rib[min(12, int(s) + 1)], s % 1)
            way = (rib[min(12, int(s) + 1)] - rib[int(s)]).normalized() if int(s) < 12 else d
            side = way.cross(Vector((0, 0, 1)))
            side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
            long = 0.62 * math.sin(min(1, (k - 4) / 40) * math.pi / 2) * (1 - (k / 74) ** 3 * 0.65)
            for e in (-1, 1):
                w = (way * 0.75 + side * e + Vector((0, 0, 0.22 - 0.5 * rnd.random()))).normalized()
                mat_.add([q, q + w * long * 0.6, q + w * long + Vector((0, 0, -0.07 - 0.1 * long))], 0.016, 0.005)
    if not fan:  # гроздья фиников
        ripe = Wood(bark('ripe', (150, 84, 30), (206, 138, 52), 0, 20))
        for i in range(7):
            a = i * 2.4
            stalk, _ = crooked(top - Vector((0, 0, 0.3)), (math.cos(a), math.sin(a), -0.1), 0.9, 0.05, -0.25, 5)
            pale.add(stalk, 0.025, 0.015)
            for _ in range(26):
                hang, _ = crooked(stalk[-1], (rnd.gauss(0, 0.5), rnd.gauss(0, 0.5), -1), 0.55, 0.1, -0.3, 3)
                ripe.add(hang, 0.022, 0.03)


def foliage(many, long, tones):
    """Листья одной сеткой: каждый — ромб с изгибом по жилке, свет проходит насквозь."""
    dice = np.random.default_rng(7)
    twigs = np.array([[tuple(p) for p in np.array([list(v) for v in t])[np.linspace(0, len(t) - 1, 4).astype(int)]] for t in TWIGS])
    pick, at = dice.integers(0, len(twigs), many), dice.uniform(0.15, 2.999, many)
    i, k = at.astype(int), (at % 1)[:, None]
    root = twigs[pick, i] * (1 - k) + twigs[pick, i + 1] * k + dice.normal(0, long * 0.35, (many, 3))
    way = dice.normal(0, 1, (many, 3)) + (0, 0, -0.35)
    way /= np.linalg.norm(way, axis=1, keepdims=True)
    up = dice.normal(0, 0.6, (many, 3)) + (0, -0.25, 1)
    side = np.cross(way, up)
    side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    face = np.cross(side, way)
    size = long * dice.uniform(0.65, 1.25, (many, 1))
    verts = np.stack([root, root + way * size * 0.5 + side * size * 0.36 + face * size * 0.12, root + way * size, root + way * size * 0.5 - side * size * 0.36 + face * size * 0.12], 1).reshape(-1, 3)
    mesh = bpy.data.meshes.new('leaves')
    mesh.vertices.add(many * 4)
    mesh.vertices.foreach_set('co', verts.astype(np.float32).ravel())
    mesh.loops.add(many * 6)
    quad = np.arange(many)[:, None] * 4
    mesh.loops.foreach_set('vertex_index', (quad + np.array([0, 1, 2, 0, 2, 3])).ravel().astype(np.int32))
    mesh.polygons.add(many * 2)
    mesh.polygons.foreach_set('loop_start', np.arange(many * 2, dtype=np.int32) * 3)
    share = np.array([w for _, w in tones], float)
    palette = np.array([linear(c) for c, _ in tones])
    color = palette[dice.choice(len(tones), many, p=share / share.sum())] * dice.uniform(0.8, 1.2, (many, 1))
    paint = mesh.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
    paint.data.foreach_set('color', np.repeat(np.c_[color, np.ones(many)], 4, 0).astype(np.float32).ravel())
    mesh.update()
    m = bpy.data.materials.new('leaf')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    tone, matte, clear, mix, out = [t.nodes.new('ShaderNode' + n) for n in ('Attribute', 'BsdfDiffuse', 'BsdfTranslucent', 'MixShader', 'OutputMaterial')]
    tone.attribute_name = 'tone'
    mix.inputs[0].default_value = 0.42
    for b in (matte, clear):
        t.links.new(tone.outputs['Color'], b.inputs['Color'])
    t.links.new(matte.outputs[0], mix.inputs[1])
    t.links.new(clear.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs['Surface'])
    mesh.materials.append(m)
    bpy.context.collection.objects.link(bpy.data.objects.new('leaves', mesh))


def shot(i):
    # хвойные весной, летом и осенью одинаковые
    return TMP / f"{SEASON if SEASON == 'winter' or i in LEAVES[SEASON] else 'palms' if SEASON == 'palms' else 'green'}_{i}.png"


# высота дерева и высота кадра в метрах: ширина кадра — две трети высоты. Те же числа — в streets.js
TREES = [(lambda: elm(9.6, 4), 11.5), (lambda: elm(8.4, 17, lean=0.45, spread=0.42, up=0.26, arms=6, trunk=0.2), 10.5), (lambda: poplar(15, 5), 15.5), (lambda: birch(10.4, 8), 11),
         (lambda: spruce(11.4, 3), 12), (lambda: spruce(8.2, 12, 0.24, 0.34, ((34, 64, 60), (84, 122, 116))), 8.8), (lambda: pine(9.6, 6), 10.5), (lambda: hedge(1.15, 2), 3.6)]


# Дубай: пальмы на тех же местах листа, высоты кадров прежние (они записаны и в trees.js)
PALMS = {0: lambda: palm(8.2, 4), 1: lambda: elm(7.2, 17, ((74, 62, 50), (120, 104, 86)), lean=0.7, spread=0.55, up=0.1, arms=6, trunk=0.2), 2: lambda: palm(12.9, 5, 0.26, 2.7, 40, True, 26),
         3: lambda: palm(7.6, 9, 0.27, 2.9, 42), 4: lambda: palm(9.8, 11, 0.28, 2.4, 38, True, 30), 5: lambda: palm(5.4, 13, 0.3, 2.7, 48, dead=8), 6: lambda: palm(7.2, 21, 0.25, 2.9, 44, lean=0.05)}
def tree(i):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.samples = 'CYCLES', 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    world = scene.world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.8, 0.88, 1, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 2.4, 0.1
    sun.rotation_euler = (math.radians(40), math.radians(-28), 0)
    camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    for o in (sun, camera):
        scene.collection.objects.link(o)
    scene.camera = camera
    build, frame = TREES[i]
    if SEASON == 'palms':
        build = PALMS.get(i, build)
    TWIGS.clear()
    build()
    if SEASON != 'winter' and i in LEAVES[SEASON]:
        foliage(*LEAVES[SEASON][i])
    camera.data.type, camera.data.ortho_scale = 'ORTHO', frame
    camera.location, camera.rotation_euler = (0, -40, frame / 2), (math.radians(90), 0, 0)
    scene.render.filepath = str(shot(i))
    bpy.ops.render.render(write_still=True)


def atlas():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sheet = np.zeros((H * 2, W * 4, 4), np.float32)
    for i in range(8):
        img = bpy.data.images.load(str(shot(i)))
        img.colorspace_settings.name = 'Non-Color'
        a = np.empty(W * H * 4, np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(H, W, 4)
        # под прозрачным — цвет соседних веток, иначе по краям тёмная кайма
        alpha = a[..., 3:4]
        color, weight = a[..., :3] * alpha, alpha.copy()
        full = np.where(alpha > 0.5, a[..., :3], 0)
        known = (alpha > 0.5).astype(np.float32)
        for step in (1, 2, 4, 8, 16, 32, 64):
            c, w = color.copy(), weight.copy()
            for dy, dx in ((0, step), (0, -step), (step, 0), (-step, 0)):
                c += np.roll(color, (dy, dx), (0, 1))
                w += np.roll(weight, (dy, dx), (0, 1))
            color, weight = c, w
            fresh = (known == 0) & (weight > 1e-3)
            full = np.where(fresh, color / np.maximum(weight, 1e-3), full)
            known = np.maximum(known, fresh)
        mean = (a[..., :3] * alpha).sum((0, 1)) / alpha.sum()
        a[..., :3] = np.where(known > 0, full, mean)
        row, col = 1 - i // 4, i % 4
        sheet[row * H:(row + 1) * H, col * W:(col + 1) * W] = a
    img = bpy.data.images.new('trees', W * 4, H * 2, alpha=True)
    img.colorspace_settings.name = 'Non-Color'
    img.alpha_mode = 'STRAIGHT'
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw, img.file_format = str(TMP / f'trees_{SEASON}.png'), 'PNG'
    img.save()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', TMP / f'trees_{SEASON}.png', '-c:v', 'libwebp', '-quality', '82', OUT / ('trees.webp' if SEASON == 'winter' else f'trees_{SEASON}.webp')], check=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and not args[0].isdigit() and args[0] != 'atlas':
        SEASON = args.pop(0)
    for w in args or [*map(str, range(8)), 'atlas']:
        atlas() if w == 'atlas' else tree(int(w))
        print('done', w, flush=True)
