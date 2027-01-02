"""Зад салона: public/models/cars/cabins/rest_<салон>.glb. Голова водителя поворачивается почти до заднего стекла,
а у салонов не было пола под ногами сзади, задних дверей, дивана и стоек — в дыры была видна дорога.
own — общий для своих салонов; у открытых моделей зад обрезан, вместо него ставится целый в их размер и цвет.
python tools/build_rest.py папка [салоны] — потом упаковать (pack_models.mjs). Начало — глаза водителя, нос в -Y, руль слева (+X)."""
import math
import sys
from pathlib import Path

import bpy  # noqa: F401
from mathutils import Vector

import build_cars as cars
from build_cars import mix
from cockpit_kit import loft, smooth_step
from kit3d import MATS, PARTS, mat, rbox, srgb, tube

mat('belt', (22, 22, 24), 0.9)
mat('carpet', (20, 20, 22), 0.95)
mat('rest_lining', (150, 147, 142), 0.95)
mat('rest_seat', (40, 40, 43), 0.6)
mat('rest_door', (40, 40, 43), 0.75)
DARK, GREY, SAND, CREAM = (30, 30, 33), (128, 127, 124), (184, 153, 118), (186, 180, 168)
# салон: левая и правая дверь, пояс, крыша, где средняя стойка (назад от глаз), кожа, двери, потолок
REARS = {
    'own': (0.53, -1.29, -0.27, 0.27, 0.5, None, None, None),
    'zhiga': (0.39, -1.05, -0.285, 0.29, 0.3, DARK, DARK, GREY),
    'rafik': (0.38, -1.19, -0.25, 0.27, 0.22, DARK, DARK, DARK),
    'onix': (0.38, -1.19, -0.29, 0.23, 0.24, DARK, DARK, GREY),
    'kruzak': (0.37, -1.25, -0.255, 0.33, 0.2, SAND, SAND, CREAM),
    'matiz': (0.34, -1.03, -0.25, 0.25, 0.33, DARK, DARK, GREY),
    'semerka': (0.4, -1.18, -0.285, 0.29, 0.22, SAND, DARK, CREAM),
    'eshka': (0.39, -1.19, -0.29, 0.22, 0.36, SAND, DARK, GREY),
}
# у этих задний диван модели цел: нужны только пол и борта за обшивкой (лево, право, верх, пол, зад)
TUBS = {'korolla': (0.385, -1.23, -0.32, -1.02, 1.3), 'kobalt': (0.57, -1.12, -0.25, -0.97, 1.55)}
SKINS = {'lining': 'rest_lining', 'seat': 'rest_seat', 'dash_soft': 'rest_door'}


def belt(x, s, y, top):
    """Ремень на стойке: петля наверху и лента до пояса."""
    rbox('button', (0.016, 0.05, 0.036), (x - s * 0.004, y, top), 0.006, 2)
    tube('bolt', [(x - s * 0.008, y, top + 0.004), (x - s * 0.018, y, top + 0.004)], 0.008, 10, 1)
    rows = []
    for i in range(8):
        t = i / 7
        z = mix(top - 0.012, -0.72, t)
        out = x - s * (0.016 + 0.02 * math.sin(t * math.pi)) + s * 0.1 * smooth_step(0.0, 0.5, t) * 0.9
        rows.append([Vector((out, y + d, z)) for d in (-0.022, 0.022)])
    loft('belt', rows if s > 0 else [r[::-1] for r in rows])


def post(s, foot, head, y, wide, dz, skin='lining'):
    """Средняя стойка: мягкая накладка от пояса до крыши, внизу шире."""
    rows = []
    for i in range(11):
        t = i / 10
        z = mix(dz - 0.34, head[1], t)
        x = mix(foot, head[0], smooth_step(0, 1, t) * 0.5 + t * 0.5)
        w = wide * (1.0 - 0.22 * smooth_step(0.0, 0.7, t) + 0.25 * smooth_step(0.8, 1.0, t)) / 2
        rows.append([Vector((x + s * d, y + k * w + 0.05 * t, z)) for d, k in ((0.05, -1.0), (0.012, -0.98), (0.0, -0.8), (-0.008, 0.0), (0.0, 0.8), (0.012, 0.98), (0.05, 1.0))])
    loft(skin, rows if s > 0 else [r[::-1] for r in rows])
    belt(foot - s * 0.03 - s * 0.55 * abs(foot - head[0]) * 0.85, s, y + 0.02, mix(dz - 0.34, head[1], 0.72))


def tub(name, left, right, sill, floor, back, front=-0.8):
    """Пол и борта сразу за обшивкой: закрывают любую щель до дороги."""
    c = 0.05
    ring = lambda z, k: [(left - k, front, z), (left - k, back - k, z), (right + k, back - k, z), (right + k, front, z)]
    loft('carpet', [[Vector(p) for p in ring(sill, 0)], [Vector(p) for p in ring(floor + c, 0)], [Vector(p) for p in ring(floor, c)]])
    loft('carpet', [[Vector((left - c, y, floor)) for y in (front, back - c)], [Vector((right + c, y, floor)) for y in (front, back - c)]])


def rear(name, left, right, belt_line, roof, post_at, *_):
    """Весь зад: двери, стойки, диван с подголовниками, полка, рамка заднего стекла, крыша."""
    mid, half, dz, up = (left + right) / 2, (left - right) / 2, belt_line + 0.27, roof - 0.27
    k0 = half / 0.91
    for s, x0 in ((1, left), (-1, right)):
        profile = ((-0.03, -0.27), (0.0, -0.272), (0.018, -0.285), (0.022, -0.33), (0.004, -0.37), (0.0, -0.42), (0.004, -0.47), (0.05, -0.5), (0.055, -0.55), (0.02, -0.62), (0.012, -0.8), (0.0, -1.02))
        rows = []
        for i in range(13):
            y = mix(post_at - 0.04, 1.5, i / 12)
            rise = 0.05 * smooth_step(1.0, 1.5, y) + dz
            rows.append([Vector((x0 - s * (d + 0.1 * smooth_step(1.15, 1.5, y)), y, z + rise)) for d, z in profile])
        loft('dash_soft', rows if s > 0 else [r[::-1] for r in rows])
        tube('trim_silver', [(x0 - s * (0.011 + 0.1 * smooth_step(1.15, 1.5, y)), y, dz - 0.385 + 0.05 * smooth_step(1.0, 1.5, y)) for y in (0.64, 0.8, 1.0, 1.2, 1.35)], 0.006, 6, 2)
        rbox('seat', (0.085, 0.42, 0.05), (x0 - s * 0.045, 0.88, dz - 0.505), 0.02, 4)
        rbox('under', (0.012, 0.13, 0.05), (x0 - s * 0.018, 0.68, dz - 0.42), 0.012, 3)
        rbox('trim_silver', (0.012, 0.1, 0.018), (x0 - s * 0.028, 0.68, dz - 0.42), 0.005, 3)
        post(s, x0 - s * 0.045, (x0 - s * 0.185, roof - 0.02), post_at, 0.17, dz)
        # задняя стойка: широкая, заваленная к середине
        rows = []
        for i in range(9):
            t = i / 8
            y, z, x = mix(1.72, 1.3, t ** 0.9), mix(dz - 0.24, roof - 0.03, t), mix(x0 - s * 0.1, x0 - s * 0.27, t)
            rows.append([Vector((x + s * d, y + k * mix(0.34, 0.16, t), z)) for d, k in ((0.03, -1.0), (0.0, -0.9), (-0.014, -0.3), (-0.02, 0.4), (-0.03, 1.0))])
        loft('lining', rows if s > 0 else [r[::-1] for r in rows])
        # верх дверей и резинка стекла
        tube('lining', [(x0 - s * 0.19, post_at - 0.08, roof - 0.02), (x0 - s * 0.2, 0.8, roof - 0.025), (x0 - s * 0.25, 1.25, roof - 0.055)], 0.045, 8, 4)
        tube('under', [(x0 - s * 0.01, post_at + 0.08, dz - 0.268), (x0 - s * 0.03, 1.1, dz - 0.255), (x0 - s * 0.1, 1.5, dz - 0.222)], 0.007, 6, 3)
        tube('under', [(x0 - s * 0.105, 1.34, dz - 0.235), (x0 - s * 0.2, 1.12, roof - 0.07)], 0.012, 6, 1)  # форточка
    # крыша: край заходит под потолок модели
    rows = []
    for i in range(9):
        t = i / 8
        y = mix(0.5, 1.42, t)
        rows.append([Vector((mid + u * mix(0.74, 0.62, t) * k0, y, roof - 0.05 * t * t - 0.03 * u * u)) for u in (k / 8 * 2 - 1 for k in range(9))])
    loft('lining', rows)
    tube('lining', [(mid + u * 0.62 * k0, 1.42, roof - 0.055 - 0.03 * u * u) for u in (k / 6 * 2 - 1 for k in range(7))], 0.02, 8, 2)
    # диван
    for side in (1, -1):
        x = mid + side * 0.4 * k0
        for k in range(4):
            rbox('seat', (0.58 * k0, 0.125, 0.15), (x, 0.84 + k * 0.118, -0.68 - k * 0.012), 0.045, 4)
        for k in range(5):
            rbox('seat', (0.58 * k0, 0.13, 0.13), (x, 1.34 + k * 0.032, -0.57 + k * 0.105), 0.045, 4, rot=(-0.28, 0, 0))
        rbox('seat', (0.27, 0.1, 0.16), (x, 1.5, 0.0), 0.045, 4, rot=(-0.2, 0, 0))
        for s in (-1, 1):
            tube('trim_silver', [(x + s * 0.06, 1.49, -0.14), (x + s * 0.06, 1.495, -0.04)], 0.006, 6, 1)
        rbox('button', (0.03, 0.03, 0.06), (x - side * 0.17, 1.25, -0.585), 0.008, 2, rot=(-0.3, 0, 0))  # замок ремня
        rbox('own_red', (0.02, 0.012, 0.01), (x - side * 0.17, 1.242, -0.556), 0.002, 1)
    rbox('seat', (0.25 * k0, 0.5, 0.13), (mid, 1.03, -0.69), 0.04, 3)
    rbox('seat', (0.25 * k0, 0.14, 0.56), (mid, 1.41, -0.38), 0.045, 3, rot=(-0.28, 0, 0))
    # полка, рамка заднего стекла с нитями обогрева
    loft('dash_low', [[Vector((mid + u * 0.86 * k0, y, z)) for u in (k / 4 * 2 - 1 for k in range(5))] for y, z in ((1.42, -0.5), (1.46, -0.2), (1.5, -0.165), (1.75, -0.16), (2.02, -0.15))])
    tube('under', [(mid + u * 0.7 * k0, 2.02, -0.14) for u in (k / 6 * 2 - 1 for k in range(7))], 0.016, 6, 1)
    for k in range(7):
        t = (k + 1) / 8
        y, z, w = mix(2.0, 1.44, t), mix(-0.13, roof - 0.07, t), mix(0.68, 0.58, t) * k0
        tube('wire', [(mid - w, y, z), (mid + w, y, z)], 0.0012, 4, 1)
    # спинка водителя до плеч: у открытых моделей она срезана, чтобы не лезла в глаза
    for k in range(4):
        rbox('seat', (0.32, 0.11, 0.13), (0, 0.27 + k * 0.03, -0.68 + k * 0.12), 0.04, 4, rot=(-0.24, 0, 0))
    for s in (-1, 1):
        rbox('seat', (0.1, 0.15, 0.42), (s * 0.195, 0.28, -0.48), 0.045, 4, rot=(-0.24, s * -0.06, 0))
    tub(name, left + 0.03, right - 0.03, belt_line - 0.06, -0.99, 1.62, 0.3 if name == 'own' else -0.8)


if __name__ == '__main__':
    mat('bolt', (150, 152, 156), 0.35, 0.8)
    mat('own_red', (170, 30, 24), 0.5)
    mat('wire', (96, 60, 34), 0.7)
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, spec in {**REARS, **TUBS}.items():
        if sys.argv[2:] and name not in sys.argv[2:]:
            continue
        if name in TUBS:
            tub(name, *spec)
        else:
            rear(name, *spec)
        for skin, color in zip(('rest_seat', 'rest_door', 'rest_lining'), spec[5:]):
            if color:
                MATS[skin].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(color), 1)
        if name in REARS and spec[5]:  # своя отделка вместо общей
            for o in PARTS:
                for i, m in enumerate(o.data.materials):
                    if m.name in SKINS:
                        o.data.materials[i] = MATS[SKINS[m.name]]
        cars.finish(f'rest_{name}')
        cars.save(out / f'rest_{name}.glb', [f'rest_{name}'])
