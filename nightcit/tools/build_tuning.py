"""Детали тюнинга: диски, насадки глушителя, спойлеры, неоновые трубки. Запуск:
  python tools/build_tuning.py [куда.glb] [папка для картинок], потом сжать: node pack_models.mjs tuning.glb public/models/cars/tuning.glb
Колёса лицом к +X, радиус 0.352, как в build_cars.py; у остального вперёд — минус Y, ноль — место крепления."""
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler, Vector

import build_cars as cars
from build_cars import finish, mix, save, spin
from kit3d import PARTS, lathe, mat, move, obj_from, rbox, tube

TAU = math.tau
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'cars' / 'tuning.glb'
mat('neon', (255, 255, 255), 0.4)
mat('soot', (12, 11, 11), 0.95)
mat('caliper', (196, 20, 28), 0.35, 0.2)


def blade(face, path, height=0.03, edge=0.006):
    """Спица: path — точки (вдоль радиуса, угол, вынос наружу, полуширина); спереди скруглена, сзади открыта"""
    bm = bmesh.new()
    rings = []
    for r, b, x, w in path:
        along, across = Vector((0, math.cos(b), math.sin(b))), Vector((0, -math.sin(b), math.cos(b)))
        rings.append([bm.verts.new(along * r + across * (w * e) + Vector((x - h, 0, 0))) for e, h in ((-1, height), (-0.84, edge), (-0.4, 0), (0.4, 0), (0.84, edge), (1, height))])
    for p, q in zip(rings, rings[1:]):
        for j in range(5):
            bm.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
    obj_from(bm, face)


def hub(face, r=0.05, x=0.1, bolts=5):
    spin(face, [(0.0, x), (r * 0.6, x - 0.001), (r, x - 0.009), (r * 1.12, x - 0.05)], 28)
    spin('gloss', [(0.0, x + 0.003), (0.022, x + 0.002), (0.024, x - 0.006)], 20)
    for i in range(bolts):
        a = (i + 0.5) / bolts * TAU
        spin('satin', [(0.0, x + 0.004), (0.006, x + 0.003), (0.007, x - 0.01)], 6, (0, math.cos(a) * r * 0.76, math.sin(a) * r * 0.76))


def brake():
    """Красный суппорт над диском: виден между спицами"""
    for k in range(5):
        a = math.radians(52 + k * 9)
        rbox('caliper', (0.05, 0.05, 0.034), (0.03, math.cos(a) * 0.165, math.sin(a) * 0.165), 0.008, 1, (a, 0, 0))


def lip(face, r, deep=0.03):
    """Полка обода: чем глубже, тем заметнее"""
    spin(face, [(r + 0.006, 0.112), (r + 0.008, 0.119), (r - 0.001, 0.12), (r - 0.007, 0.112), (r - 0.014, 0.112 - deep), (r - 0.024, 0.104 - deep)], 48)


def lattice(face, r):  # сетка: спицы крест-накрест, как корзинка
    lip(face, r, 0.026)
    n = 10
    for i in range(n):
        for s in (-1, 1):
            a = i / n * TAU
            blade(face, [(mix(0.05, r - 0.016, t), a + s * 0.42 * t, 0.092 + 0.008 * math.sin(math.pi * t), 0.0078) for t in (k / 6 for k in range(7))], 0.022, 0.003)
    for i in range(n * 2):  # болтики по краю
        a = (i + 0.5) / n / 2 * TAU
        spin('satin', [(0.0, 0.094), (0.0036, 0.093), (0.004, 0.084)], 6, (0, math.cos(a) * (r - 0.017), math.sin(a) * (r - 0.017)))
    hub(face, 0.052, 0.102)


def dish(face, r):  # пять широких лучей, утопленных внутрь
    lip(face, r, 0.055)
    for i in range(5):
        a = i / 5 * TAU
        blade(face, [(mix(0.03, r - 0.014, t), a, 0.045 + 0.028 * t ** 2, mix(0.03, 0.036, t) * (1 + 0.5 * max(0, t - 0.75))) for t in (k / 6 for k in range(7))], 0.035, 0.007)
    hub(face, 0.048, 0.06)


def turbine(face, r):  # лопасти по кругу
    lip(face, r, 0.022)
    for i in range(18):
        a = i / 18 * TAU
        blade(face, [(mix(0.05, r - 0.012, t), a + 0.62 * t ** 1.3, 0.082 + 0.022 * math.sin(math.pi * min(1, t * 1.05)), mix(0.0055, 0.0125, t)) for t in (k / 8 for k in range(9))], 0.03, 0.004)
    hub(face, 0.054, 0.1)


def split(face, r):  # шесть лучей, каждый раздваивается у обода
    lip(face, r, 0.03)
    for i in range(6):
        a = i / 6 * TAU
        blade(face, [(mix(0.03, r * 0.6, t), a, 0.09 + 0.006 * t, 0.02) for t in (0, 0.5, 1)], 0.032, 0.005)
        for s in (-1, 1):
            blade(face, [(mix(r * 0.55, r - 0.014, t), a + s * (0.04 + 0.21 * t), 0.096 - 0.004 * t, mix(0.013, 0.0095, t)) for t in (0, 0.33, 0.66, 1)], 0.03, 0.004)
    hub(face, 0.05, 0.102, 6)


def shanyraq(face, r):  # шаңырақ: купол юрты, три планки крест-накрест в круге, вокруг — лучи-уыки
    lip(face, r, 0.026)
    inner = r * 0.6
    spin(face, [(inner + 0.012, 0.07), (inner + 0.012, 0.1), (inner + 0.006, 0.105), (inner - 0.006, 0.105), (inner - 0.012, 0.1), (inner - 0.012, 0.07)], 48)
    for turn in (0, math.pi / 2):
        for off in (-0.034, 0, 0.034):
            along, across = Vector((0, math.cos(turn), math.sin(turn))), Vector((0, -math.sin(turn), math.cos(turn)))
            half = math.sqrt(inner ** 2 - off ** 2)
            bm = bmesh.new()
            rows = []
            for k in range(9):
                t = k / 4 - 1
                x = 0.1 + 0.016 * (1 - t * t)  # планки выгнуты куполом
                rows.append([bm.verts.new(along * (t * half) + across * (off + 0.0062 * e) + Vector((x - h, 0, 0))) for e, h in ((-1, 0.022), (-0.8, 0.002), (0.8, 0.002), (1, 0.022))])
            for p, q in zip(rows, rows[1:]):
                for j in range(3):
                    bm.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
            obj_from(bm, face)
    for i in range(24):
        a = (i + 0.5) / 24 * TAU
        blade(face, [(mix(inner + 0.008, r - 0.014, t), a, 0.098 - 0.006 * t, mix(0.0068, 0.0095, t)) for t in (0, 0.5, 1)], 0.026, 0.003)


RIMS = [('rim_tor', lattice, 0.266), ('rim_dish', dish, 0.268), ('rim_turbo', turbine, 0.27), ('rim_split', split, 0.266), ('rim_shanyraq', shanyraq, 0.268)]
names = []
for name, face, r in RIMS:
    cars.wheel(name, 0, 0, 0, r, extra=face)
    o = bpy.data.objects[name]
    low = o.copy()  # для машин друзей: та же форма, граней меньше
    low.data = o.data.copy()
    low.name = f'{name}_lo'
    bpy.context.collection.objects.link(low)
    m = low.modifiers.new('d', 'DECIMATE')
    low.data.calc_loop_triangles()
    m.ratio = 1500 / len(low.data.loop_triangles)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True)
    bpy.ops.object.modifier_apply(modifier='d')
    names += [name, low.name]


# ---------- шины: надеваются поверх заводской, диск остаётся свой ----------
def lug(size, at, rot, taper=0.82):
    """шашка протектора: сверху чуть уже, низа не видно — его нет"""
    turn = Euler(rot, 'XYZ').to_matrix()
    bm = bmesh.new()
    low, top = ([bm.verts.new(turn @ Vector((x * size[0] / 2 * k, y * size[1] / 2 * k, z * size[2] / 2)) + Vector(at)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for z, k in ((-1, 1), (1, taper)))
    bm.faces.new(top)
    for i in range(4):
        bm.faces.new((low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]))
    obj_from(bm, 'tyre')


def rubber(name, r, half, blocks, tall, wide, studs=False):
    """r — радиус по протектору, half — полширины, blocks — шашек по кругу, tall — глубина рисунка, wide — длина шашки по кругу"""
    base = r - tall
    spin('tyre', [(0.292, -0.112), (0.3, -0.121), (mix(0.3, base, 0.45), -half), (base - 0.012, -half + 0.004), (base, -half + 0.02), (base, half - 0.02), (base - 0.012, half - 0.004), (mix(0.3, base, 0.45), half), (0.3, 0.121), (0.292, 0.112)], 56)
    rows = [(-0.36, 0.0), (0.36, 0.5)] if tall > 0.02 else [(-0.42, 0.0), (0.0, 0.5), (0.42, 0.0)]
    for i in range(blocks):
        for off, shift in rows:
            a = (i + shift) / blocks * TAU
            w = half * (0.62 if tall > 0.02 else 0.34)
            lug((w, wide, tall * 1.5), (off * half * 1.15, -math.sin(a) * (r - tall * 0.75), math.cos(a) * (r - tall * 0.75)), (a, 0, 0.32 * (1 if off < 0 else -1) if off else 0))
            if studs and i % 2:
                rbox('satin', (0.007, 0.007, 0.006), (off * half, -math.sin(a) * (r + 0.001), math.cos(a) * (r + 0.001)), 0.001, 1, (a, 0, 0))
        if tall > 0.02:  # грунтозацепы на плече
            for s in (-1, 1):
                a = (i + (0.0 if s < 0 else 0.5)) / blocks * TAU
                lug((0.016, wide * 0.8, tall * 2.2), (s * (half - 0.002), -math.sin(a) * (r - tall * 1.6), math.cos(a) * (r - tall * 1.6)), (a, 0, 0))
    finish(name)
    o = bpy.data.objects[name]
    names.append(name)
    spin('tyre', [(0.3, -0.12), (r - tall, -half), (r, -half + 0.03), (r, half - 0.03), (r - tall, half), (0.3, 0.12)], 24)
    for i in range(blocks // 2):  # издалека хватает зубцов по краю
        a = i / (blocks // 2) * TAU
        rbox('under', (half * 1.96, wide * 0.7, 0.006), (0, -math.sin(a) * r, math.cos(a) * r), 0.001, 1, (a, 0, 0))
    finish(f'{name}_lo', False)
    names.append(f'{name}_lo')


rubber('tyre_1', 0.366, 0.124, 40, 0.012, 0.034, True)
rubber('tyre_2', 0.398, 0.136, 26, 0.024, 0.05)
rubber('tyre_3', 0.452, 0.162, 22, 0.034, 0.066)

# суппорт отдельно: колесо крутится, он стоит
brake()
finish('caliper')
names.append('caliper')


# ---------- насадки глушителя: смотрят назад, +Y ----------
def tip(x, r, long=0.2, material='chrome', cut=0.02):
    n, bm = 28, bmesh.new()
    rings = []
    for k, y in ((0.93, -long * 0.6), (1.0, -long * 0.45), (1.0, 0.0), (0.985, 0.006), (0.9, 0.004), (0.88, -long * 0.5)):
        rings.append([bm.verts.new((x + math.cos(i / n * TAU) * r * k, y + (cut * math.sin(i / n * TAU) if y > -long * 0.4 else 0), math.sin(i / n * TAU) * r * k)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    obj_from(bm, material)
    bm = bmesh.new()  # закопчённое нутро
    bm.faces.new([bm.verts.new((x + math.cos(i / n * TAU) * r * 0.89, -long * 0.42, math.sin(i / n * TAU) * r * 0.89)) for i in range(n)])
    obj_from(bm, 'soot')


tip(0, 0.05)
finish('pipe_1')
for s in (-1, 1):
    tip(s * 0.052, 0.044)
finish('pipe_2')
tip(0, 0.068, 0.26, 'satin', 0.03)
for i in range(6):  # сварные швы цвета побежалости
    a = i / 6 * TAU
    rbox('gold', (0.008, 0.012, 0.008), (math.cos(a) * 0.069, -0.1, math.sin(a) * 0.069), 0.002)
finish('pipe_3')


# ---------- спойлеры: ширина 1.3 м, ноль на крышке багажника ----------
def foil(material, half, y, z, chord, thick, sweep=0.0, drop=0.0, up=0.0, n=16):
    """крыло: капля в сечении; sweep — концы вперёд, drop — концы вниз"""
    shape = [(0, 0), (0.12, 0.6), (0.35, 1), (0.7, 0.62), (1, 0.06), (0.7, -0.12), (0.35, -0.28), (0.12, -0.26)]
    bm, rings = bmesh.new(), []
    for i in range(n + 1):
        t = i / n * 2 - 1
        k = 1 - 0.18 * abs(t) ** 3
        rings.append([bm.verts.new((t * half, y - sweep * t * t + a * chord * k, z - drop * abs(t) ** 2.4 + b * thick * k + up * a * a * chord)) for a, b in shape])
    for a, b in zip(rings, rings[1:]):
        for j in range(len(shape)):
            bm.faces.new((a[j], a[(j + 1) % len(shape)], b[(j + 1) % len(shape)], b[j]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return obj_from(bm, material)


foil('paint', 0.6, -0.1, 0.0, 0.15, 0.03, 0.09, 0.012, 0.34)
finish('wing_1')
foil('paint', 0.63, -0.14, 0.125, 0.2, 0.028, 0.06, 0.02, 0.22)
for s in (-1, 1):  # ножки
    bm = bmesh.new()
    a = [bm.verts.new((s * 0.45 + e * 0.014, y, z)) for e in (-1, 1) for y, z in ((-0.1, -0.03), (0.03, -0.03), (-0.01, 0.13), (-0.1, 0.13))]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([a[i] for i in f])
    obj_from(bm, 'paint')
rbox('taillight', (0.3, 0.008, 0.012), (0, 0.062, 0.138), 0.003)
finish('wing_2')
foil('gloss', 0.74, -0.2, 0.3, 0.27, 0.03, 0.03, 0.0, 0.2)
foil('gloss', 0.7, -0.02, 0.35, 0.09, 0.014, 0.0, 0.0, 0.5)
for s in (-1, 1):
    tube('gloss', [(s * 0.36, 0.0, -0.03), (s * 0.37, 0.02, 0.12), (s * 0.38, -0.02, 0.25), (s * 0.385, -0.09, 0.31)], 0.013, 8)
    rbox('gloss', (0.012, 0.34, 0.15), (s * 0.74, -0.06, 0.32), 0.005, 1)
    rbox('gloss', (0.07, 0.1, 0.01), (s * 0.36, 0.0, -0.005), 0.003)
finish('wing_3')

# ---------- неоновая трубка метр длиной, вдоль Y ----------
tube('neon', [(0, -0.5, 0), (0, 0, 0), (0, 0.5, 0)], 0.012, 8, 1)
for s in (-1, 1):
    rbox('gloss', (0.03, 0.03, 0.03), (0, s * 0.5, 0), 0.006)
finish('neon_tube', False)

names += ['pipe_1', 'pipe_2', 'pipe_3', 'wing_1', 'wing_2', 'wing_3', 'neon_tube']
save(OUT, names)
if len(sys.argv) > 2:
    from preview import show
    show([bpy.data.objects[n] for n in names if not n.endswith('_lo') and n != 'neon_tube'], Path(sys.argv[2]), size=360)
