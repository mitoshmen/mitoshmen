"""«Сонат»: на кузов одноплатформенного седана (открытая модель, откуда — README) — своя морда и корма. Зовёт build_open.py.
Старые решётка и фонари нужны только как форма: по ним строится гладкая оболочка, на неё ложатся новые детали."""
import math

import bpy
import numpy as np
from mathutils import Vector

from build_cars import curve
from kit3d import PARTS, lathe, mat

mat('old', (90, 90, 90))
MID, TURN = 0.55, 0.62  # середина бампера плоская, дальше развёртка огибает угол


def hull(tree, s):
    """Оболочка носа (s = −1) или кормы (s = 1): развёртка (u — вдоль бампера, z) → точка; щели и ямы закрыты."""
    us, zs = np.linspace(0, 1.42, 72), np.linspace(0.12, 1.12, 68)
    far = np.zeros((len(us), len(zs)))

    def ray(u):
        a = max(0, u - MID) / TURN
        return Vector((min(u, MID), s * 1.35, 0)), Vector((math.sin(a), s * math.cos(a), 0))
    for i, u in enumerate(us):
        base, way = ray(u)
        for j, z in enumerate(zs):
            for k in (1, -1):  # берём обе стороны
                p, d = Vector((base.x * k, base.y, z)), Vector((way.x * k, way.y, 0))
                hit = tree.ray_cast(p + d * 4, -d)[0]
                if hit:
                    far[i, j] = max(far[i, j], (hit - p).dot(d))

    # мимо колёсной арки и под днищем луч ничего ближнего не находит: берём соседний уровень и соседа к середине
    for i in range(len(us)):
        for j in range(len(zs) - 1, -1, -1):
            if far[i, j] < 0.25:
                far[i, j] = far[i, j + 1] if j < len(zs) - 1 else far[i - 1, j] if i else 0.5
            if zs[j] < 0.5:  # низ не заваливается внутрь
                far[i, j] = max(far[i, j], far[i, j + 1] - 0.007)
            if i:
                far[i, j] = min(far[i, j], far[i - 1, j] + 0.04)

    def spread(a, n, pick):
        b = np.pad(a, n, mode='edge')
        return pick(np.stack([b[n + di:n + di + a.shape[0], n + dj:n + dj + a.shape[1]] for di in range(-n, n + 1) for dj in range(-n, n + 1) if di * di + dj * dj <= n * n]), 0)
    shut = np.maximum(far, spread(spread(far, 7, np.max), 7, np.min))
    for _ in range(3):
        shut = np.maximum(spread(shut, 1, np.mean), 0)

    def at(u, z, off=0.0):
        k, a = (1 if u >= 0 else -1), abs(u)
        i, j = min(len(us) - 1.001, a / us[-1] * (len(us) - 1)), min(len(zs) - 1.001, max(0, (z - zs[0]) / (zs[-1] - zs[0]) * (len(zs) - 1)))
        m, n, f, g = int(i), int(j), i % 1, j % 1
        r = (shut[m, n] * (1 - f) + shut[m + 1, n] * f) * (1 - g) + (shut[m, n + 1] * (1 - f) + shut[m + 1, n + 1] * f) * g + off
        base, way = ray(a)
        return Vector(((base.x + way.x * r) * k, base.y + way.y * r, z))
    return at


def both(poly):
    return poly + [(-x, z) for x, z in poly[::-1] if x > 1e-6]


def restyle(tree):
    from build_gelik import band, dense, grow, sheet, soft
    for o in [o for o in PARTS if o.name.split('.')[0] == 'old']:
        PARTS.remove(o)
        bpy.data.objects.remove(o)
    for s in (-1, 1):
        skin = hull(tree, s)
        out = lambda c, s=s: Vector((c.x * 0.8, s, 0))
        lay = lambda d: (lambda u, z: skin(u, z, d))
        middle = lambda ring: sum((skin(*p) for p in ring), Vector()) / len(ring)

        def plate(material, ring, up, edge=None, step=0.05):
            """Накладка на бампер с торцом."""
            ring = dense(ring, step)
            sheet(material, ring, lay(up), out, step=step)
            c = middle(ring)
            band(edge or material, [skin(*p, up) for p in ring], [skin(*p, -0.012) for p in ring], lambda p: p - c)

        def rim(material, ring, wide, up):
            """Окантовка: полоса вокруг контура."""
            ring = dense(ring, 0.04)
            big = grow(ring, wide)
            c = middle(ring)
            band(material, [skin(*p, up) for p in ring], [skin(*p, up) for p in big], out)
            band(material, [skin(*p, up) for p in big], [skin(*p, -0.01) for p in big], lambda p: p - c)

        def line(material, points, wide, up, taper=0.0):
            pts = dense(points, 0.03, False)
            a, b = [], []
            for i, p in enumerate(pts):
                q, r = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
                t = Vector((r[0] - q[0], r[1] - q[1])).normalized()
                w = wide / 2 * (1 - taper * i / len(pts))
                a.append(skin(p[0] - t.y * w, p[1] + t.x * w, up))
                b.append(skin(p[0] + t.y * w, p[1] - t.x * w, up))
            band(material, a, b, out, False)

        def shell(top, low, holes=()):
            """Сам бампер: от кромки капота или багажника до низа, по бокам — до колёсной арки."""
            edge = []
            for i in range(15):
                z = low + (top[-1][1] - low) * i / 14
                arch = 1.418 + math.sqrt(max(0, 0.375 ** 2 - (z - 0.325) ** 2)) if z < 0.7 else 1.45
                u = 1.41
                while u > 0.8 and s * skin(u, z).y < arch:
                    u -= 0.01
                edge.append((min(u, top[-1][0]), z))
            ring = both([*top, *edge[::-1], (0, low)])
            sheet('paint', ring, lay(-0.003), out, holes, step=0.045)
            row = dense([(-edge[0][0], low), (edge[0][0], low)], 0.05, False)
            band('plastic', [skin(*p, -0.003) for p in row], [skin(p[0] * 0.96, low + 0.02, -0.4) for p in row], (0, 0, -1), False)

        flip = lambda poly, k: [(k * a, b) for a, b in poly]
        if s < 0:
            mouth = soft(both([(0, 0.725), (0.44, 0.725), (0.66, 0.655), (0.7, 0.6), (0.5, 0.31), (0.42, 0.285), (0, 0.285)]), 0.03, 4)
            shell([(0, 0.8), (0.5, 0.79), (0.95, 0.83), (1.2, 0.84)], 0.2, [mouth])
            plate('gloss', mouth, 0.004)
            rim('chrome', mouth, 0.016, 0.012)
            # сетка решётки: ромбы, редеющие к краям
            inside = lambda u, z: abs(u) < curve([(0.285, 0.4), (0.31, 0.485), (0.6, 0.68), (0.655, 0.635), (0.725, 0.42)], z) and 0.3 < z < 0.715
            for row in range(10):
                for k in range(-11, 12):
                    u, z = (k + 0.5 * (row % 2)) * 0.066, 0.312 + row * 0.044
                    if not inside(abs(u) + 0.02, z) or (abs(u) < 0.28 and 0.4 < z < 0.535):
                        continue
                    w = 0.024 - 0.01 * abs(u) / 0.68
                    a, b = [skin(u + p, z + q, 0.007) for p, q in ((-w, 0), (0, 0.016), (w, 0), (0, -0.016))], skin(u, z, 0.016)
                    band('satin', a, [b] * 4, out)
            for k in (1, -1):
                # узкая фара уходит на крыло, хром от неё идёт по кромке капота
                lamp = soft(flip([(0.5, 0.735), (0.72, 0.725), (0.98, 0.762), (1.13, 0.83), (0.98, 0.822), (0.74, 0.79), (0.52, 0.765)], k), 0.012, 3)
                plate('gloss', lamp, 0.004)
                rim('satin', lamp, 0.004, 0.006)
                line('headlight', flip([(0.53, 0.755), (0.74, 0.777), (0.98, 0.808), (1.1, 0.825)], k), 0.012, 0.009)
                line('indicator_l' if k > 0 else 'indicator_r', flip([(0.86, 0.757), (0.98, 0.775), (1.06, 0.803)], k), 0.012, 0.009)
                for u, z in ((0.6, 0.745), (0.7, 0.748), (0.79, 0.757)):
                    p = skin(k * u, z, 0.0)
                    lathe('satin', [(0.017, 0.012), (0.017, 0.0), (0.014, -0.002)], p, 14, rot=(math.pi / 2, 0, k * 0.35))
                    lathe('headlight', [(0.014, 0.01), (0.009, 0.015), (0, 0.017)], p, 14, rot=(math.pi / 2, 0, k * 0.35))
                # боковой воздухозаборник
                vent = soft(flip([(0.78, 0.59), (1.0, 0.6), (0.93, 0.42), (0.74, 0.34), (0.66, 0.37)], k), 0.02, 3)
                plate('plastic', vent, 0.004)
                line('chrome', flip([(0.735, 0.6), (0.65, 0.4), (0.72, 0.322), (0.94, 0.392)], k), 0.014, 0.01)
                line('headlight', flip([(0.79, 0.47), (0.91, 0.5)], k), 0.02, 0.009)
            lip = both([(0, 0.262), (0.5, 0.262), (0.95, 0.31), (0.95, 0.285), (0.5, 0.225), (0, 0.225)])
            plate('plastic', soft(lip, 0.01, 2), 0.008)
        else:
            shell([(0, 0.985), (0.6, 0.985), (0.9, 0.985), (1.25, 0.93)], 0.2)
            # фонари буквой «Н»: тонкая перемычка во всю ширину и по скобе с каждой стороны
            strip = soft(both([(0, 0.982), (0.6, 0.975), (0.6, 0.905), (0, 0.907)]), 0.008, 2)
            plate('gloss', strip, 0.005)
            line('taillight', [(-0.6, 0.926), (0, 0.928), (0.6, 0.926)], 0.02, 0.009)
            for k in (1, -1):
                case = soft(flip([(0.44, 0.965), (0.8, 0.968), (1.08, 0.935), (1.06, 0.84), (0.9, 0.772), (0.52, 0.79), (0.6, 0.85)], k), 0.02, 3)
                plate('red_glass', case, 0.007)
                rim('gloss', case, 0.007, 0.009)
                line('taillight', flip([(0.5, 0.945), (0.8, 0.946), (1.05, 0.922)], k), 0.026, 0.012)
                line('taillight', flip([(1.045, 0.915), (1.03, 0.853), (0.9, 0.797), (0.57, 0.806)], k), 0.026, 0.012)
                line('taillight', flip([(0.655, 0.89), (0.8, 0.89), (0.93, 0.88)], k), 0.02, 0.012)
                line('indicator_l' if k > 0 else 'indicator_r', flip([(0.7, 0.857), (0.95, 0.853)], k), 0.024, 0.012)
                line('reverse_light', flip([(0.62, 0.828), (0.76, 0.826)], k), 0.02, 0.012)
                line('taillight', flip([(0.62, 0.43), (0.95, 0.455)], k), 0.02, 0.008)
            skirt = soft(both([(0, 0.4), (0.5, 0.4), (0.62, 0.37), (1.0, 0.4), (0.98, 0.21), (0, 0.19)]), 0.02, 3)
            plate('plastic', skirt, 0.006)
            line('chrome', [(-0.96, 0.385), (-0.62, 0.35), (-0.45, 0.31), (0.45, 0.31), (0.62, 0.35), (0.96, 0.385)], 0.012, 0.012)
            for u in (-0.3, -0.1, 0.1, 0.3):
                line('gloss', [(u, 0.3), (u, 0.225)], 0.02, 0.014)
