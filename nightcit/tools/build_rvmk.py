"""Республиканский медицинский колледж на Калдаякова, 54, снаружи (как запускать — в build_landmarks.py).
Контур и место крыльца — с открытой карты; мятные стены, ленты окон, синяя вывеска над козырьком, чёрные перила и круглый знак — с фотографии входа.
Число этажей в открытых данных не указано: взято четыре, у северного крыла два."""
import math
import random

from kit3d import lathe, mat, rbox, tube
from landmark_kit import Side, block, finish, outline, rect, slab

random.seed(54)
mat('lm_shop', (74, 96, 112), 0.1, 0.2)
mat('lm_c_a3c8cb', (163, 200, 203), 0.8)
mat('lm_c_1f63b5', (31, 99, 181), 0.5)
mat('lm_c_25282c', (37, 40, 44), 0.6)
MINT, BLUE, IRON = 'lm_c_a3c8cb', 'lm_c_1f63b5', 'lm_c_25282c'
ring = outline('rvmk')


def wing(x0, y0, x1, y1, floors, tall=3.4, base=1.3, hide=()):
    """Корпус: цоколь, ленты окон, белёсые полки между этажами; hide — стороны, которые закрыты соседним корпусом."""
    top = base + floors * tall
    block(rect(x0 - 0.06, y0 - 0.06, x1 + 0.06, y1 + 0.06), 0, base, 'lm_granite', None, roof=None, parapet=0)
    block(rect(x0, y0, x1, y1), base, top, MINT, None, parapet=0.9)
    sides = dict(S=Side((x0, y0), (x1, y0)), E=Side((x1, y0), (x1, y1)), N=Side((x1, y1), (x0, y1)), W=Side((x0, y1), (x0, y0)))
    for key, s in sides.items():
        if key in hide:
            continue
        n = max(1, round(s.long / 3.1))
        for f in range(floors):
            z = base + f * tall
            s.box('lm_concrete', 0, s.long, z - 0.12, z + 0.16, 0, 0.42)
            for i in range(n):
                u0, u1 = i * s.long / n, (i + 1) * s.long / n
                s.panel('lm_white', u0 + 0.16, u1 - 0.16, z + 0.98, z + 2.78, 0.05)
                w = (u1 - u0 - 0.44) / 3
                for k in range(3):
                    a = u0 + 0.22 + k * w
                    s.panel('lm_window', a + 0.05, a + w - 0.05, z + 1.05, z + 2.71, 0.09, random.random())
        s.box('lm_concrete', -0.3, s.long + 0.3, top - 0.1, top + 0.22, 0, 0.55)
    return top


wing(-28.1, 11, 29.1, 24.3, 4)
wing(-28, -40.9, 29.2, -27.5, 4)
wing(-9.7, -27.5, 12.1, 11, 4, hide='SN')
wing(-9.6, 24.3, 9.5, 50.3, 2, 4.2, hide='S')

# ---------- крыльцо: площадка, ступени на запад, квадратные столбы ----------
FLOOR, SOFFIT, TOP = 1.36, 4.75, 6.95
slab('lm_concrete', -20, -5.6, -9.7, 1.9, 0, FLOOR)
for i in range(8):
    slab('lm_concrete', -20 - (8 - i) * 0.34, -5.6, -19.9, 1.9, i * 0.17 - 0.02, (i + 1) * 0.17)
for y in (-5.0, 1.3):
    for x in (-19.5, -15.2, -11):
        slab('lm_concrete', x - 0.26, y - 0.26, x + 0.26, y + 0.26, FLOOR, SOFFIT)
slab('lm_white', -20.3, -6.2, -9.7, 2.5, SOFFIT, SOFFIT + 0.25)
slab(BLUE, -20.45, -6.35, -9.7, 2.65, SOFFIT + 0.2, TOP)
FRONT = Side((-20.45, 2.65), (-20.45, -6.35))
FRONT.box('lm_white', 0, FRONT.long, SOFFIT + 0.06, SOFFIT + 0.2, 0, 0.05)
FRONT.sign('РЕСПУБЛИКАЛЫҚ', 'lm_sign', 4.5, 6.36, 0.74, 0.03, 0.05)
FRONT.sign('МЕДИЦИНА КОЛЛЕДЖІ', 'lm_sign', 4.5, 5.52, 0.74, 0.03, 0.05)
# тёмная кромка с наклоном назад
slab(IRON, -20.75, -6.65, -9.7, 2.95, TOP, TOP + 0.16)
slab('lm_snow', -20.6, -6.5, -9.7, 2.8, TOP + 0.16, TOP + 0.3)
# вход
W = Side((-9.7, 1.6), (-9.7, -5.3))
W.panel('lm_white', 0.5, 6.4, FLOOR, FLOOR + 3.0, 0.06)
for i in range(4):
    a = 0.65 + i * 1.42
    W.panel('lm_shop', a, a + 1.32, FLOOR + 0.12, FLOOR + 2.25, 0.1, 0.3 + i * 0.1)
    W.panel('lm_curtain', a, a + 1.32, FLOOR + 2.35, FLOOR + 2.9, 0.1, 0.3)
    if i in (1, 2):
        W.box('lm_grey', a + (1.16 if i == 1 else 0.1), a + (1.22 if i == 1 else 0.16), FLOOR + 0.8, FLOOR + 1.5, 0.1, 0.18)
for x in (-18, -14.5, -11.5):  # плафоны под козырьком
    lathe('lm_sign', [(0.2, 0), (0.24, 0.1)], (x, -1.85, SOFFIT - 0.1), 12)


def rail(points):
    """Чёрные перила: два прута и частые стойки."""
    for up in (1.0, 0.18):
        tube(IRON, [(x, y, z + up) for x, y, z in points], 0.035 if up == 1 else 0.02, 4, 1)
    for (ax, ay, az), (bx, by, bz) in zip(points, points[1:]):
        n = max(2, round(math.hypot(bx - ax, by - ay) / 0.3))
        for i in range(n + 1):
            k = i / n
            x, y, z = ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k
            slab(IRON, x - 0.013, y - 0.013, x + 0.013, y + 0.013, z, z + 1)


for y in (-5.5, 1.8):
    rail([(-22.7, y, 0.1), (-20, y, FLOOR), (-9.8, y, FLOOR)])

# круглый знак слева от ступеней
x, y = -23.2, 4.6
slab(BLUE, x - 0.09, y - 0.09, x + 0.09, y + 0.09, 0, 1.6)
rbox(BLUE, (0.06, 1.1, 0.12), (x, y, 1.5), 0.0)
for material, r, thick in ((BLUE, 1.02, 0.14), ('lm_white', 0.92, 0.18)):
    lathe(material, [(r, -thick / 2), (r, thick / 2)], (x, y, 2.55), 28, rot=(0, math.pi / 2, 0))
sign = Side((x - 0.09, y + 1), (x - 0.09, y - 1))
sign.sign('РМК', 'lm_sign_red', 1, 2.72, 0.74, 0.02, 0.02)
sign.box(BLUE, 0.9, 1.1, 1.95, 2.35, 0.0, 0.03)

finish('lm_rvmk')
