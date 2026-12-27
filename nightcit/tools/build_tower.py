"""Телебашня на Көк-Төбе, 371,5 м. Запуск: python tools/build_tower.py [выход.glb] [папка для пробных картинок]
По открытым описаниям: шестнадцатигранный ствол в алюминиевых панелях, 18,5 м у земли, 13 м и 9 м выше, ярусы на 146 и 252 м, над ними антенна 114 м,
на стене к городу мозаика 20 × 8 м. Вход смотрит на север (+Y Blender, −Z игры)."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh

import kit3d
from kit3d import MATS, PARTS, ball, finish, lathe, mat, move, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'tower.glb'
random.seed(8)
for name, color in (('alu', (206, 210, 214)), ('alu_dark', (166, 172, 180)), ('steel', (120, 126, 136)), ('dark', (42, 46, 54)), ('white', (238, 239, 238)), ('red', (206, 44, 38)), ('granite', (92, 88, 90)), ('stone', (196, 184, 164)),
                    ('snow', (240, 244, 250)), ('glass_deck', (28, 44, 62)), ('cabin_hall', (34, 48, 62)), ('pane_rail', (190, 214, 230)), ('glow_red', (255, 44, 36)), ('glow_warm', (255, 214, 150)), ('glow_white', (250, 250, 244)), ('led_line', (224, 230, 238)), ('map_mosaic', (255, 255, 255))):
    mat(name, color)
N = 16
corner = lambda i, r, z: (math.cos((i + 0.5) / N * math.tau) * r, math.sin((i + 0.5) / N * math.tau) * r, z)


def raw(bm, material):
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


def quads(material, list_):
    bm = bmesh.new()
    for q in list_:
        bm.faces.new([bm.verts.new(p) for p in q])
    return raw(bm, material)


def facets(material, profile, n=N, flip=False):
    """гранёное тело: [(радиус, высота)]"""
    out = []
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        for i in range(n):
            a, b = (i - 0.5) / n * math.tau, (i + 0.5) / n * math.tau
            q = [(math.cos(a) * r0, math.sin(a) * r0, z0), (math.cos(b) * r0, math.sin(b) * r0, z0), (math.cos(b) * r1, math.sin(b) * r1, z1), (math.cos(a) * r1, math.sin(a) * r1, z1)]
            out.append(q[::-1] if flip else q)
    return quads(material, out)


def shaft(z0, z1, radius, step):
    """ствол: панель за панелью, между ними тёмные швы, по рёбрам накладки"""
    levels = [z0 + (z1 - z0) * k / round((z1 - z0) / step) for k in range(round((z1 - z0) / step) + 1)]
    facets('steel', [(radius(z) - 0.07, z) for z in levels[::4] + [levels[-1]]])
    panels = {'alu': [], 'alu_dark': []}
    for lo, hi in zip(levels, levels[1:]):
        for i in range(N):
            m = 0.045 / max(1, radius(lo) * 0.39)
            a, b = (i - 0.5 + m) / N * math.tau, (i + 0.5 - m) / N * math.tau
            p = lambda t, z: (math.cos(t) * radius(z), math.sin(t) * radius(z), z)
            panels['alu_dark' if random.random() < 0.16 else 'alu'].append([p(a, lo + 0.05), p(b, lo + 0.05), p(b, hi - 0.05), p(a, hi - 0.05)])
    for m, list_ in panels.items():
        quads(m, list_)
    for i in range(N):  # рёбра
        for lo, hi in zip(levels[::6], [*levels[6::6], levels[-1]]):
            tube('alu_dark', [corner(i, radius(lo) + 0.02, lo), corner(i, radius(hi) + 0.02, hi)], 0.15, 4, 1)


def railing(r, z, n, glass=True):
    if glass:
        facets('pane_rail', [(r, z), (r, z + 1.1)], n)
        facets('pane_rail', [(r - 0.03, z), (r - 0.03, z + 1.1)], n, True)
    for h in (0.6, 1.2):
        lathe('steel', [(r - 0.04, z + h - 0.03), (r + 0.04, z + h - 0.03), (r + 0.04, z + h + 0.03), (r - 0.04, z + h + 0.03)], seg=n, caps=False)
    for i in range(n):
        a = i / n * math.tau
        tube('steel', [(math.cos(a) * r, math.sin(a) * r, z), (math.cos(a) * r, math.sin(a) * r, z + 1.2)], 0.045, 4, 1)


def dish(r, a, out, z):
    """тарелка радиорелейной связи на трубе"""
    c, s = math.cos(a), math.sin(a)
    tube('steel', [(c * (out - 0.9), s * (out - 0.9), z), (c * out, s * out, z)], 0.09, 4, 1)
    lathe('white', [(0.02, 0.0), (r * 0.6, 0.12 * r), (r, 0.36 * r), (r, 0.62 * r), (r * 0.94, 0.62 * r), (r * 0.5, 0.3 * r), (0.02, 0.24 * r)], (c * out, s * out, z), 12, rot=(0, math.pi / 2, a), caps=False)


low = lambda z: 9.25 + (6.5 - 9.25) * min(1, max(0, (z - 6) / 44)) ** 0.7 if z < 50 else 6.5
high = lambda z: 4.5
shaft(6.0, 137.4, low, 3.1)
shaft(158.5, 243, high, 3.0)
# пояса жёсткости
for z, r in ((50, 6.5), (94, 6.5), (200, 4.5)):
    facets('alu_dark', [(r, z - 0.6), (r + 0.35, z - 0.35), (r + 0.35, z + 0.35), (r, z + 0.6)])
# нижний ярус: перевёрнутый конус на рёбрах, открытая галерея на 146 м, остеклённое кольцо, этаж с тарелками
facets('alu', [(6.5, 137), (7.6, 139.6), (12.3, 144.4)], 32)
for i in range(32):
    a = i / 32 * math.tau
    tube('alu_dark', [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((6.7, 137.2), (7.75, 139.5), (12.4, 144.3))], 0.13, 4, 1)
facets('white', [(12.3, 144.4), (12.75, 144.6), (12.75, 145.86), (12.5, 145.98)], 32)
facets('steel', [(12.5, 145.98), (6.2, 145.99)], 32)
railing(12.4, 146, 32)
facets('cabin_hall', [(6.2, 146), (6.2, 149.4)], 32)
for i in range(32):
    a = (i + 0.5) / 32 * math.tau
    tube('alu', [(math.cos(a) * 6.27, math.sin(a) * 6.27, 146), (math.cos(a) * 6.27, math.sin(a) * 6.27, 149.5)], 0.09, 4, 1)
facets('white', [(6.2, 149.4), (10.4, 149.55), (10.8, 149.8), (10.8, 150.5), (10.4, 150.7)], 32)
facets('snow', [(10.4, 150.7), (6.6, 151.0)], 32)
facets('glow_warm', [(9.7, 149.5), (9.3, 149.48)], 32)
facets('alu', [(6.6, 151), (6.6, 153.4), (7.4, 153.7), (7.4, 154.2), (5.0, 157.4), (4.5, 158.6)], 32)
railing(10.3, 150.7, 24, False)
for i in range(18):
    dish(random.choice((0.75, 1.0, 1.35)), i / 18 * math.tau + 0.1, 8.6 + random.uniform(0, 0.8), 152.0 + random.uniform(-0.3, 0.8))
# верхний ярус на 252 м
facets('alu', [(4.5, 242.6), (5.2, 244.4), (8.1, 249.6)], 32)
for i in range(16):
    a = i / 16 * math.tau
    tube('alu_dark', [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((4.6, 242.7), (5.3, 244.3), (8.2, 249.5))], 0.12, 4, 1)
facets('white', [(8.1, 249.6), (8.5, 249.8), (8.5, 250.8)], 32)
facets('glass_deck', [(8.42, 250.8), (8.42, 254.2)], 32)
for i in range(32):
    a = (i + 0.5) / 32 * math.tau
    tube('white', [(math.cos(a) * 8.45, math.sin(a) * 8.45, 250.8), (math.cos(a) * 8.45, math.sin(a) * 8.45, 254.2)], 0.08, 4, 1)
facets('white', [(8.42, 254.2), (8.9, 254.4), (8.9, 255.2), (8.4, 255.5)], 32)
facets('snow', [(8.4, 255.5), (3.4, 256)], 32)
railing(8.2, 255.5, 20, False)
for i in range(9):
    dish(random.choice((0.6, 0.85)), i / 9 * math.tau, 5.2, 257.2)
# антенна: решётчатая этажерка, потом труба с кольцами, красно-белые секции
tube('steel', [(0, 0, 255), (0, 0, 372)], (0.75, 0.16), 8, 1)
sections = [(256, 266, 2.4, 2.1), (266, 276, 2.1, 1.9), (276, 286, 1.9, 1.7), (286, 296, 1.7, 1.5), (296, 306, 1.5, 1.3), (306, 316, 1.3, 1.1), (316, 326, 1.1, 0.95)]
for k, (z0, z1, r0, r1) in enumerate(sections):
    tone = 'white' if k % 2 else 'red'
    at = lambda i, z: (math.cos(i * math.pi / 2 + math.pi / 4) * (r0 + (r1 - r0) * (z - z0) / (z1 - z0)), math.sin(i * math.pi / 2 + math.pi / 4) * (r0 + (r1 - r0) * (z - z0) / (z1 - z0)), z)
    steps = [z0 + (z1 - z0) * j / 4 for j in range(5)]
    for i in range(4):
        tube(tone, [at(i, z0), at(i, z1)], 0.17, 4, 1)
        for a, b in zip(steps, steps[1:]):
            tube(tone, [at(i, a), at(i + 1, b)], 0.08, 3, 1)
            tube(tone, [at(i + 1, a), at(i + 2, a)], 0.09, 3, 1)
        for z in (steps[1] + 0.6, steps[3] + 0.2):  # панельные антенны
            x, y, _ = at(i + 0.5, z)
            move(rbox('white', (0.24, 0.9, 1.9), (0, 0, 0), 0.05), (x * 1.12, y * 1.12, z), (0, 0, i * math.pi / 2 + math.pi / 2))
    lathe('steel', [(r1 + 0.75, z1 - 0.08), (r1 + 0.75, z1 + 0.05)], seg=12)
for k, (z0, z1, r) in enumerate(((326, 336, 0.85), (336, 346, 0.7), (346, 355, 0.55), (355, 363, 0.4), (363, 371.5, 0.22))):
    lathe('white' if k % 2 == 0 else 'red', [(r, z0), (r * 0.9, z1)], seg=10)
    for z in (z0 + 2.4, z0 + 5.4):
        if z < 366:
            for i in range(4):
                a = i * math.pi / 2
                tube('white', [(0, 0, z), (math.cos(a) * (r + 0.95), math.sin(a) * (r + 0.95), z), (math.cos(a) * (r + 0.95), math.sin(a) * (r + 0.95), z + 1.6)], 0.07, 4, 1)
for z, r in ((144.9, 12.9), (255.6, 8.6), (296, 2.0), (326, 1.7), (371.4, 0.0)):
    for i in range(4 if r else 1):
        a = i * math.pi / 2 + 0.4
        ball('glow_red', 0.42, (math.cos(a) * r, math.sin(a) * r, z), sub=1)
# у земли: гранёный двухэтажный корпус на гранитном цоколе, контрфорсы ствола, вход, лестница
facets('granite', [(14.6, -1.5), (14.6, 0.06), (14.4, 0.12), (10.8, 0.13)], 32)
facets('stone', [(10.9, 0.1), (10.9, 1.1)], 16)
facets('stone', [(10.9, 5.7), (11.5, 5.9), (11.5, 6.8), (11.1, 7.0)], 16)
facets('snow', [(11.1, 7.0), (8.4, 7.5)], 16)
facets('dark', [(10.5, 1.1), (10.5, 5.7)], 16)
for i in range(16):
    a0, a1 = (i - 0.5) / 16 * math.tau, (i + 0.5) / 16 * math.tau
    p, q = [(math.cos(a) * 10.9, math.sin(a) * 10.9) for a in (a0, a1)]
    for k in range(4):
        t = k / 4
        s = (k + 1) / 4
        u, v = [(p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m) for m in (t + 0.012, s - 0.012)]
        for z0, z1 in ((1.16, 3.25), (3.65, 5.6)):
            quads('cabin_hall', [[(*u, z0), (*v, z0), (*v, z1), (*u, z1)]])
        tube('stone', [(*u, 1.0), (*u, 5.8)], 0.11 if k else 0.26, 4, 1)
    tube('stone', [(*p, 3.45), (*q, 3.45)], 0.18, 4, 1)
    c = i / 16 * math.tau  # контрфорс от крыши к стволу
    bm = bmesh.new()
    shape = [(10.9, 6.4), (10.7, 7.6), (9.3, 14), (8.25, 26), (7.6, 26), (8.0, 6.4)]
    a, b = [[bm.verts.new((math.cos(c) * r - math.sin(c) * o, math.sin(c) * r + math.cos(c) * o, z)) for r, z in shape] for o in (-0.22, 0.22)]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for k in range(len(shape)):
        n = (k + 1) % len(shape)
        bm.faces.new((a[n], a[k], b[k], b[n]))
    obj_from(bm, 'alu', False)
rbox('white', (8.6, 3.6, 0.42), (0, 12.2, 4.3), 0.12, 2)
rbox('snow', (8.4, 3.4, 0.2), (0, 12.2, 4.58), 0.09, 2)
rbox('glow_warm', (7.2, 0.3, 0.08), (0, 13.2, 4.08), 0.01)
for x in (-3.8, 3.8):
    lathe('white', [(0.26, 0.1), (0.2, 4.1)], (x, 13.5, 0), 12)
rbox('dark', (6.2, 0.5, 3.9), (0, 10.8, 2.0), 0.05)
for x in (-2.2, -0.75, 0.75, 2.2):
    rbox('cabin_hall', (1.3, 0.1, 3.3), (x, 11.08, 1.85), 0.02)
    rbox('steel', (0.05, 0.12, 1.2), (x + 0.5 * (1 if x < 0 else -1), 11.12, 1.3), 0.01)
curve = bpy.data.curves.new('t', 'FONT')
curve.body, curve.size, curve.align_x, curve.align_y, curve.extrude, curve.resolution_u = 'КӨК-ТӨБЕ', 1.35, 'CENTER', 'CENTER', 0.08, 2
word = bpy.data.objects.new('t', curve)
bpy.context.collection.objects.link(word)
me = bpy.data.meshes.new_from_object(word)
bpy.data.objects.remove(word)
word = bpy.data.objects.new('t', me)
bpy.context.collection.objects.link(word)
me.materials.clear()
me.materials.append(MATS['glow_white'])
PARTS.append(word)
move(word, (0, 0, 0), (math.pi / 2, 0, 0))
move(word, (0, 14.0, 5.35), (0, 0, math.pi))
# стена для мозаики на западной стороне: город внизу видит её первой
far = 13.0
aside = math.radians(80)
place = lambda x, out, z: (-math.sin(aside) * (far + out) - math.cos(aside) * -x, math.cos(aside) * (far + out) + math.sin(aside) * x, z)
bm = bmesh.new()
box = [[bm.verts.new(place(x, o, z)) for x, z in ((-10.5, 0), (10.5, 0), (10.5, 9.2), (-10.5, 9.2))] for o in (-1.2, 0)]
bm.faces.new(box[0])
bm.faces.new(box[1])
for k in range(4):
    bm.faces.new((box[0][k], box[0][(k + 1) % 4], box[1][(k + 1) % 4], box[1][k]))
obj_from(bm, 'stone', False)
bm = bmesh.new()
cap = [[bm.verts.new(place(x, o, z)) for x in (-10.7, 10.7)] for o, z in ((-1.3, 9.2), (-1.0, 9.42), (-0.2, 9.42), (0.12, 9.2))]
for a, b in zip(cap, cap[1:]):
    bm.faces.new((a[0], a[1], b[1], b[0]))
obj_from(bm, 'snow')
bodies = lambda co, n: (1, 1, 1)
finish('tower_body', rays=24, reach=2.6, floor=0.0, strength=0.7, tint=bodies)
# светодиодные линии по рёбрам и кольца: их цвет меняет игра
lines = []
for i in range(0, 16, 2):
    for z0, z1, rad in ((9, 50, low), (50, 94, low), (94, 137, low), (159, 200, high), (200, 242.6, high)):
        for a, b in ((z0, (z0 + z1) / 2), ((z0 + z1) / 2, z1)):
            t, d = (i + 0.5) / N * math.tau, 0.022
            f = lambda k, z: (math.cos(t + k * d) * (rad(z) + 0.2), math.sin(t + k * d) * (rad(z) + 0.2), z)
            lines.append([f(-1, a + 0.3), f(1, a + 0.3), f(1, b - 0.3), f(-1, b - 0.3)])
quads('led_line', lines)
for z, r in ((145.2, 12.8), (150.1, 10.84), (250.2, 8.54), (254.8, 8.94), (50, 6.88), (94, 6.88), (200, 4.88), (6.35, 11.54)):
    facets('led_line', [(r, z - 0.16), (r, z + 0.16)], 32)
finish('tower_led')
bm = bmesh.new()
uv = bm.loops.layers.uv.new('UVMap')
face = bm.faces.new([bm.verts.new(place(x, 0.03, z)) for x, z in ((-10, 0.8), (10, 0.8), (10, 8.8), (-10, 8.8))])
for l, t in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
    l[uv].uv = t
bm.normal_update()
out = place(0, 1, 0)
if face.normal.x * out[0] + face.normal.y * out[1] < 0:
    face.normal_flip()
raw(bm, 'map_mosaic')
finish('tower_mosaic')

# та же башня издалека
facets('alu', [(low(z), z) for z in (6, 16, 28, 50, 137)] + [(12.3, 144.4), (12.7, 146.6)])
facets('dark', [(7.2, 146.6), (7.2, 149.5)])
facets('white', [(10.8, 149.5), (10.8, 150.7), (6.6, 151), (6.6, 153.6), (4.5, 158.6)])
facets('alu', [(4.5, 158.6), (4.5, 242.6), (8.3, 249.6)])
facets('dark', [(8.42, 249.6), (8.42, 254.2)])
facets('white', [(8.9, 254.2), (8.9, 255.4), (2.2, 256)])
facets('stone', [(14.6, -1), (14.4, 0.12), (10.9, 0.2), (10.9, 5.7), (11.5, 6.9)])
facets('snow', [(11.5, 6.9), (8.4, 7.5)])
for i in range(16):
    c = i / 16 * math.tau
    quads('alu', [q for o in (1, -1) for q in [[(math.cos(c) * r, math.sin(c) * r, z) for r, z in ((10.8, 6.8), (9.3, 14), (8.25, 26), (8.0, 7))][::o]]])
for k, (z0, z1, r0, r1) in enumerate([*sections, (326, 336, 0.85, 0.75), (336, 346, 0.7, 0.6), (346, 355, 0.55, 0.45), (355, 363, 0.4, 0.35), (363, 371.5, 0.25, 0.2)]):
    facets('white' if k % 2 else 'red', [(r0 * 0.8, z0), (r1 * 0.8, z1)], 5)
for z, r in ((146.4, 12.8), (255.6, 8.8), (371.4, 0.0)):
    for i in range(3 if r else 1):
        ball('glow_red', 0.6, (math.cos(i * 2.1) * r, math.sin(i * 2.1) * r, z), sub=1)
finish('tower_far', rays=20, reach=4, floor=0.0, strength=0.6)

things = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT, OUT.stat().st_size)
if len(sys.argv) > 2:
    from preview import show
    show(things, Path(sys.argv[2]), ['tower_body'], turn=180 + 30, up=6, size=900)
