"""Рули и щитки приборов для всех салонов: public/models/cars/cabins/gauges.glb.
Кольца стоят ровно там, где dials.js рисует шкалы: место и радиус берутся оттуда же.
python tools/build_gauges.py папка — потом упаковать (pack_models.mjs).
Щиток: x влево от водителя (так смотрит нос машины), z вверх, к водителю +y; 0,416 × 0,156 м. Руль крутится вокруг y. Руль стоит к водителю стороной +y."""
import json
import math
import subprocess
import sys
from pathlib import Path

import bpy  # noqa: F401
import bmesh
from mathutils import Matrix, Vector

import build_cars as cars
from cockpit_kit import RX, loft, rim, spoke
from kit3d import MATS, PARTS, lathe, mat, obj_from, rbox, tube

ROOT = Path(__file__).resolve().parent.parent
LOOKS = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import { LOOKS } from './public/js/drive/dials.js'; console.log(JSON.stringify(LOOKS))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
for name, color, rough, metal in (('own_trim', (178, 180, 184), 0.32, 0.7), ('own_wood', (84, 46, 24), 0.22, 0), ('bezel', (196, 200, 206), 0.16, 0.95), ('bezel_dark', (58, 60, 66), 0.24, 0.85), ('well', (12, 12, 14), 0.55, 0), ('pad', (34, 34, 37), 0.62, 0), ('seam', (7, 7, 8), 0.9, 0)):
    mat(name, color, rough, metal)
PX = 1 / 3000


# ---------- щиток ----------
def ring(x, y, r, chrome, deep):
    """Кольцо прибора: блестящая фаска, за ней тёмная воронка до циферблата."""
    at = ((624 - x) * PX, 0, (234 - y) * PX)
    big = r > 120 * PX
    w = 0.0042 if big else 0.0022
    face = RX(math.radians(-90))
    lathe(chrome, [(r + w * 0.9, deep * 0.35), (r + w * 0.95, deep * 0.8), (r + w * 0.55, deep), (r + w * 0.1, deep * 0.94), (r - w * 0.12, deep * 0.72)], at, 56 if big else 32, rot=face, caps=False)
    lathe('well', [(r - w * 0.12, deep * 0.72), (r - w * 0.5, deep * 0.3), (r - w * 0.55, 0.0006)], at, 56 if big else 32, rot=face, caps=False)


def pod():
    """Корпус щитка с козырьком: закрывает старый приборный проём там, где он меньше шкал."""
    W, H = 0.208, 0.078
    def frame(k, y, low=0.0):  # скруглённый прямоугольник с мягким верхом
        out = []
        for i in range(48):
            a = math.pi * 2 * i / 48
            c, s = math.cos(a), math.sin(a)
            x = math.copysign(abs(c) ** 0.42, c) * (W + k)
            z = math.copysign(abs(s) ** (0.62 if s > 0 else 0.36), s) * (H + k * (1.0 if s > 0 else 0.55))
            out.append(Vector((x, y if s > 0.05 else min(y, low + 0.01), z)))
        return out
    loft('well', [frame(0.0, 0.0005), frame(0.002, 0.018), frame(0.004, 0.04, 0.012)], True)
    loft('dash_soft', [frame(0.004, 0.04, 0.012), frame(0.007, 0.046, 0.016), frame(0.014, 0.046, 0.016), frame(0.02, 0.036, 0.01), frame(0.026, 0.0, -0.02), frame(0.03, -0.09, -0.09)], True)
    for o in PARTS[-2:]:  # видно с обеих сторон: козырёк тонкий
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
    cars.finish('gauge_pod')


def plane_dash():
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    vs = [bm.verts.new((x * 0.208, 0, z * 0.078)) for x, z in ((1, -1), (-1, -1), (-1, 1), (1, 1))]
    f = bm.faces.new(vs)
    for loop, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = c
    me = bpy.data.meshes.new('s')
    bm.to_mesh(me)
    me.materials.append(MATS['screen_dash'])
    o = bpy.data.objects.new('s', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    cars.finish('gauge_screen', False)


# ---------- рули ----------
def cushion(outline, high, material='pad', at=(0, 0), seam=True):
    """Подушка: контур (угол → радиус) и мягкий купол."""
    N = 64
    def row(k, y):
        out = []
        for i in range(N):
            a = math.pi * 2 * i / N
            r = outline(a) * k
            out.append(Vector((at[0] + math.cos(a) * r, y, at[1] + math.sin(a) * r)))
        return out
    loft(material, [row(0.97, -0.03), row(1.0, -0.004), row(0.985, high * 0.34), row(0.94, high * 0.6), row(0.82, high * 0.82), row(0.55, high * 0.96), row(0.25, high), row(0.004, high)], True)
    if seam:  # щель вокруг подушки
        path = [v + Vector((0, 0.0012, 0)) for v in row(1.006, -0.003)]
        tube('seam', [tuple(p) for p in path] + [tuple(path[0])], 0.0016, 5, 1)


def poly(points, soft=0.35):
    """Контур подушки по углам (градусы) и радиусам, плавно."""
    pts = sorted((math.radians(a) % (2 * math.pi), r) for a, r in points)
    def f(a):
        a %= 2 * math.pi
        for i in range(len(pts)):
            (a0, r0), (a1, r1) = pts[i], pts[(i + 1) % len(pts)]
            if i == len(pts) - 1:
                a1 += 2 * math.pi
            b = a if a >= a0 else a + 2 * math.pi
            if a0 <= b <= a1:
                t = (b - a0) / (a1 - a0)
                t = t * t * (3 - 2 * t) * soft + t * (1 - soft)
                return r0 + (r1 - r0) * t
        return pts[0][1]
    return f


def box_shape(w, h, n=3.2, tip=0.0):
    """Скруглённый прямоугольник: n — насколько острые углы, tip — шире сверху."""
    def f(a):
        c, s = math.cos(a), math.sin(a)
        ww = w * (1 + tip * s)
        return (abs(c / ww) ** n + abs(s / h) ** n) ** (-1 / n)
    return f


def badge(r, y, z=0.0):
    """Знак игры: кольцо с хвостиком."""
    tube('own_trim', [(math.cos(a) * r, y, z + math.sin(a) * r) for a in (i / 36 * 2 * math.pi for i in range(37))], r * 0.16, 6, 1)
    tube('own_trim', [(r * 0.28, y, z - r * 0.3), (r * 1.08, y, z - r * 1.06)], r * 0.15, 6, 1)


def keypad(x, z, w, h, cols, rows, turn=0.0, face='piano', y=0.0165):
    """Блок кнопок на спице с рисками-подписями."""
    start = len(PARTS)
    rbox(face, (w, 0.008, h), (0, y - 0.004, 0), 0.005, 3)
    cw, ch = (w - 0.005) / cols, (h - 0.005) / rows
    for i in range(cols):
        for j in range(rows):
            cx, cz = (i - (cols - 1) / 2) * cw, (j - (rows - 1) / 2) * ch
            rbox('button', (cw - 0.0022, 0.0034, ch - 0.0022), (cx, y + 0.0009, cz), 0.0014, 2)
            rbox('mark', (0.0055, 0.0007, 0.0011), (cx, y + 0.0029, cz), 0.0002)
            if (i + j) % 2:  # «плюс»
                rbox('mark', (0.0011, 0.0007, 0.0055), (cx, y + 0.0029, cz), 0.0002)
    for o in PARTS[start:]:
        o.data.transform(Matrix.Translation((x, 0, z)) @ Matrix.Rotation(turn, 4, 'Y'))


def wheel_nineties():
    rim()
    cushion(box_shape(0.094, 0.062, 3.6, 0.1), 0.03, at=(0, -0.004))
    rbox('seam', (0.15, 0.0012, 0.0012), (0, 0.0262, -0.022), 0.0004)
    for s in (-1, 1):
        spoke([(s * 0.075, 0, 0.018), (s * 0.174, 0, 0.036)], 0.022, 0.018, 'pad')
        spoke([(s * 0.06, 0, -0.045), (s * 0.13, 0, -0.122)], 0.021, 0.017, 'pad')
        rbox('button', (0.022, 0.005, 0.015), (s * 0.114, 0.0105, 0.025), 0.003, 2, rot=(0, -s * 0.18, 0))
    badge(0.0105, 0.0305)
    cars.finish('wheel_nineties')


def wheel_sedan(name, wood=False):
    """Просторный седан: подушка щитом, серебристые накладки, кнопки музыки и круиза."""
    rim()
    cushion(poly([(90, 0.056), (52, 0.068), (18, 0.078), (-8, 0.076), (-42, 0.072), (-90, 0.082), (-138, 0.072), (-172, 0.076), (162, 0.078), (128, 0.068)], 0.8), 0.029)
    for s in (-1, 1):
        spoke([(s * 0.066, 0, 0.006), (s * 0.175, 0, 0.016)], 0.031, 0.022, 'pad')
        spoke([(s * 0.082, 0, -0.019), (s * 0.168, 0, -0.005)], 0.0042, 0.0032, 'own_trim', 0.004, 0.0045)
        keypad(s * 0.116, 0.013, 0.046, 0.026, 2, 2, -s * 0.09)
        spoke([(s * 0.026, 0, -0.062), (s * 0.04, 0, -0.174)], 0.0115, 0.0095, 'own_trim')
    spoke([(0, 0, -0.07), (0, 0, -0.172)], 0.02, 0.024, 'well', 0.01, -0.006)
    if wood:  # верх обода под дерево
        arc = [math.radians(48 + i * 84 / 20) for i in range(21)]
        tube('own_wood', [(math.cos(a) * 0.183, 0.0012, math.sin(a) * 0.183) for a in arc], 0.0168, 12, 1)
    badge(0.0125, 0.0295)
    cars.finish(name)


def wheel_german():
    """Три широкие спицы, круглая подушка с канавкой, под ней металлическая скоба."""
    rim()
    cushion(lambda a: 0.066 + 0.006 * max(0, -math.sin(a)) ** 2, 0.027)
    tube('seam', [(math.cos(a) * 0.05, 0.0238, math.sin(a) * 0.05) for a in (math.radians(200 + i * 140 / 24) for i in range(25))], 0.0011, 5, 1)
    for s in (-1, 1):
        spoke([(s * 0.056, 0, 0.004), (s * 0.175, 0, 0.014)], 0.033, 0.023, 'pad')
        keypad(s * 0.115, 0.0095, 0.04, 0.032, 1, 3, -s * 0.06, 'own_trim' if False else 'piano')
        spoke([(s * 0.012, 0, -0.07), (s * 0.02, 0, -0.174)], 0.0062, 0.0056, 'own_trim', 0.006, 0.003)
    spoke([(0, 0, -0.06), (0, 0, -0.174)], 0.03, 0.024, 'pad')
    badge(0.0115, 0.0275)
    cars.finish('wheel_german')


def wheel_estate():
    """Четыре спицы бизнес-седана: широкая подушка, матовый металл, джойстики под большие пальцы."""
    rim()
    cushion(box_shape(0.088, 0.066, 3.0, 0.04), 0.029, at=(0, -0.002))
    for s in (-1, 1):
        spoke([(s * 0.07, 0, 0.02), (s * 0.175, 0, 0.03)], 0.026, 0.02, 'own_trim')
        keypad(s * 0.122, 0.025, 0.036, 0.03, 2, 2, -s * 0.1)
        spoke([(s * 0.056, 0, -0.05), (s * 0.118, 0, -0.134)], 0.017, 0.014, 'pad')
        spoke([(s * 0.066, 0, -0.064), (s * 0.114, 0, -0.13)], 0.004, 0.0034, 'own_trim', 0.004, 0.004)
    badge(0.0155, 0.0295)
    cars.finish('wheel_estate')


def wheel_sport():
    """Новый спортивный: компактная подушка, чёрный лак, двойная нижняя спица, лепестки передач."""
    rim()
    cushion(poly([(90, 0.045), (45, 0.058), (0, 0.07), (-35, 0.066), (-90, 0.066), (-145, 0.066), (180, 0.07), (135, 0.058)], 0.9), 0.027)
    for s in (-1, 1):
        spoke([(s * 0.058, 0, 0.004), (s * 0.175, 0, 0.011)], 0.027, 0.02, 'piano')
        spoke([(s * 0.066, 0, 0.0268), (s * 0.17, 0, 0.029)], 0.0026, 0.0022, 'own_trim', 0.004, 0.005)
        keypad(s * 0.114, 0.008, 0.052, 0.027, 3, 2, -s * 0.06)
        lathe('bezel_dark', [(0.0062, 0.016), (0.0062, 0.022), (0.005, 0.0235), (0.0, 0.0235)], (s * 0.114, 0, 0.008), 20, rot=RX(math.radians(-90)))
        spoke([(s * 0.03, 0, -0.056), (s * 0.05, 0, -0.17)], 0.0095, 0.0085, 'piano')
        spoke([(s * 0.036, 0, -0.062), (s * 0.054, 0, -0.168)], 0.0024, 0.0022, 'own_trim', 0.004, 0.004)
        rbox('piano', (0.014, 0.028, 0.058), (s * 0.13, -0.024, 0.038), 0.005, 2, rot=(0, -s * 0.2, 0))
    badge(0.0125, 0.0275)
    cars.finish('wheel_sport')


if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    made = ['gauge_pod', 'gauge_screen']
    pod()
    plane_dash()
    for look, L in LOOKS.items():
        for d in L['dials'] if L.get('rings', True) else []:
            if d['r'] > 120 or look not in ('optitron', 'touring'):
                ring(d['x'], d['y'], d['r'] * PX, 'bezel_dark' if look in ('optitron', 'nineties') or d['r'] < 120 else 'bezel', 0.014 if d['r'] > 120 else 0.005)
        if PARTS:
            made.append(f'gauge_{look}')
            cars.finish(made[-1])
    wheel_nineties()
    wheel_sedan('wheel_sedan')
    wheel_sedan('wheel_wood', True)
    wheel_german()
    wheel_estate()
    wheel_sport()
    cars.save(out / 'gauges.glb', made + ['wheel_nineties', 'wheel_sedan', 'wheel_wood', 'wheel_german', 'wheel_estate', 'wheel_sport'])
