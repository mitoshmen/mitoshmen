"""Своя морда и корма на кузов открытой модели: гладкая оболочка по старым фарам и бамперам, на неё ложатся новые детали.
Развёртка: u — вдоль бампера от середины, z — высота."""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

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


def rays(tree, s, us, zs):
    """Как далеко от оси развёртки лежит поверхность (0 — луч ничего не нашёл)."""
    far = np.zeros((len(us), len(zs)))
    for i, u in enumerate(us):
        a, u = max(0, u - MID) / TURN, min(u, MID)
        for j, z in enumerate(zs):
            for k in (1, -1):
                p, d = Vector((u * k, s * 1.35, z)), Vector((math.sin(a) * k, s * math.cos(a), 0))
                hit = tree.ray_cast(p + d * 4, -d)[0]
                if hit and (hit - p).dot(d) > 0.25:
                    far[i, j] = max(far[i, j], (hit - p).dot(d))
    return far


def tree_of(names):
    from build_open import triangles
    v = [triangles(o) for o in PARTS if o.name.split('.')[0] in names]
    n = np.cumsum([0] + [len(a) for a, _ in v])
    return BVHTree.FromPolygons(np.concatenate([a for a, _ in v]).tolist(), np.concatenate([t + k for (_, t), k in zip(v, n)]).tolist())


def smooth_hull(s, stiff=2.0, shape=lambda u, z: 0.0, top=1.0, want=None):
    """Гладкая оболочка: точно сходится с оставшейся краской, а старые фары и бамперы обтягивает снаружи. shape — своя лепка поверх."""
    us, zs = np.linspace(0, 1.42, 50), np.linspace(0.1, top, round(46 * (top - 0.1) / 0.9))
    kept, old = rays(tree_of(('paint',)), s, us, zs), rays(tree_of(('old',)), s, us, zs)
    if want:  # форма задана своими размерами: краска внутри арок не в счёт, край сходится с кузовом
        aim = np.array([[want(u, z) or 0 for z in zs] for u in us])
        kept[kept < aim * 0.95] = 0
        old = np.where(kept > 0, 0, aim)
    m, n = kept.shape
    at = lambda i, j: abs(i) * n + j  # слева от середины — зеркало
    rows = []
    for i in range(m):
        for j in range(n):
            for a, b, c in (((i - 1, j), (i, j), (i + 1, j)), ((i, j - 1), (i, j), (i, j + 1))):
                if a[1] >= 0 and c[1] < n and c[0] < m:
                    rows.append(((at(*a), 1), (at(*b), -2), (at(*c), 1)))
            if i + 1 < m and j + 1 < n:
                rows.append(((at(i, j), 1.4), (at(i + 1, j), -1.4), (at(i, j + 1), -1.4), (at(i + 1, j + 1), 1.4)))
    bend = np.zeros((m * n, m * n))
    for row in rows:
        for p, x in row:
            for q, y in row:
                bend[p, q] += x * y
    k, o = kept.ravel(), old.ravel()
    hard, soft = (k > 0) & (k >= o - 0.004), (o > 0) & (o > k + 0.004)
    w = np.where(hard, 40.0, np.where(soft, 3.0 if want else 0.3, 0.0))
    goal = np.where(hard, k, o)
    for _ in range(1 if want else 9):
        got = np.linalg.solve(bend * stiff + np.diag(w + 1e-7), w * goal)
        w = np.where(hard, 40.0, np.where(soft, np.where(goal > got, 0.6, 0.012), 0.0))
    far = got.reshape(m, n)
    knee = int(np.searchsorted(zs, 0.38))
    for j in range(knee):  # самый низ бампера: ровно вниз с лёгким подворотом
        far[:, j] = far[:, knee] - 0.06 * (zs[knee] - zs[j])
    far += np.array([[shape(u, z) for z in zs] for u in us])

    def cubic(q, t):
        return q[1] + 0.5 * t * (q[2] - q[0] + t * (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3] + t * (3 * (q[1] - q[2]) + q[3] - q[0])))

    def skin(u, z, off=0.0):
        k, a = (1 if u >= 0 else -1), min(abs(u), us[-1])
        x, y = a / us[-1] * (m - 1), min(max((z - zs[0]) / (zs[-1] - zs[0]), 0), 1) * (n - 1)
        i, j = min(int(x), m - 2), min(int(y), n - 2)
        r = cubic([cubic([far[min(abs(i + e), m - 1), min(max(j + d, 0), n - 1)] for d in (-1, 0, 1, 2)], y - j) for e in (-1, 0, 1, 2)], x - i) + off
        t = max(0, a - MID) / TURN
        return Vector(((min(a, MID) + math.sin(t) * r) * k, s * 1.35 + s * math.cos(t) * r, z))
    return skin


def both(poly):
    return poly + [(-x, z) for x, z in poly[::-1] if x > 1e-6]


def flip(poly, k):
    return [(k * a, b) for a, b in poly]


def side(k):
    return 'indicator_l' if k > 0 else 'indicator_r'


def eyes(face, spots, k, size=0.017):
    """Линзы ближнего и дальнего."""
    for u, z in spots:
        p = face.at(k * u, z)
        turn = (math.pi / 2, 0, k * (0.35 + max(0, u - 0.6)))
        lathe('satin', [(size, 0.012), (size, 0.0), (size - 0.003, -0.002)], p, 16, rot=turn)
        lathe('headlight', [(size - 0.003, 0.01), (size * 0.55, 0.015), (0, 0.017)], p, 16, rot=turn)


def bare():
    """Старые фары, решётки и бамперы больше не нужны."""
    for o in [o for o in PARTS if o.name.split('.')[0] == 'old']:
        PARTS.remove(o)
        bpy.data.objects.remove(o)


class Skin:
    """Нос (s = −1) или корма (s = 1), на которой рисуем."""

    def __init__(self, tree, s, arch=(1.418, 0.375, 0.325), shape=None, top=1.0, want=None):
        global band, dense, grow, sheet
        from build_gelik import band, dense, grow, sheet  # build_gelik сам зовёт build_open: раньше нельзя
        self.at, self.s, self.arch = hull(tree, s) if tree else smooth_hull(s, shape=shape or (lambda u, z: 0.0), top=top, want=want), s, arch

    def metres(self, z):
        """Рисуем в настоящих метрах вдоль бампера: расстояние от середины → u."""
        us = [i / 200 * 1.41 for i in range(201)]
        pts = [self.at(u, z) for u in us]
        far = [0]
        for a, b in zip(pts, pts[1:]):
            far.append(far[-1] + (b - a).length)
        return lambda w: math.copysign(float(np.interp(abs(w), far, us)), w)

    def out(self, c):
        return Vector((c.x * 0.8, self.s, 0))

    def plate_at(self, z, gap):
        """Где стоять номеру, чтобы ни одна полоса решётки его не проткнула."""
        return max((self.at(u, z + d).y * self.s for u in (0, 0.13, 0.27) for d in (-0.07, 0, 0.07))) * self.s + self.s * gap

    def lay(self, d):
        return lambda u, z: self.at(u, z, d)

    def middle(self, ring):
        return sum((self.at(*p) for p in ring), Vector()) / len(ring)

    def plate(self, material, ring, up, edge=None, step=0.05):
        """Накладка на бампер с торцом."""
        ring = dense(ring, step)
        sheet(material, ring, self.lay(up), self.out, step=step)
        c = self.middle(ring)
        band(edge or material, [self.at(*p, up) for p in ring], [self.at(*p, -0.012) for p in ring], lambda p: p - c)

    def rim(self, material, ring, wide, up):
        """Окантовка: полоса вокруг контура."""
        ring = dense(ring, 0.04)
        big = grow(ring, wide)
        c = self.middle(ring)
        band(material, [self.at(*p, up) for p in ring], [self.at(*p, up) for p in big], self.out)
        band(material, [self.at(*p, up) for p in big], [self.at(*p, -0.01) for p in big], lambda p: p - c)

    def line(self, material, points, wide, up, taper=0.0):
        pts = dense(points, 0.03, False)
        a, b = [], []
        for i, p in enumerate(pts):
            q, r = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            t = Vector((r[0] - q[0], r[1] - q[1])).normalized()
            w = wide / 2 * (1 - taper * i / len(pts))
            a.append(self.at(p[0] - t.y * w, p[1] + t.x * w, up))
            b.append(self.at(p[0] + t.y * w, p[1] - t.x * w, up))
        band(material, a, b, self.out, False)

    def shell(self, top, low, holes=(), stop=1.45):
        """Сам бампер: от кромки капота или багажника до низа, по бокам — до колёсной арки."""
        edge = []
        for i in range(15):
            z = low + (top[-1][1] - low) * i / 14
            arch = self.arch[0] + math.sqrt(max(0, self.arch[1] ** 2 - (z - self.arch[2]) ** 2)) if z < self.arch[1] + self.arch[2] else stop
            u = 1.41
            while u > 0.8 and self.s * self.at(u, z).y < max(arch, stop if stop != 1.45 else 0):
                u -= 0.01
            edge.append((min(u, top[-1][0]), z))
        ring = both([*top, *edge[::-1], (0, low)])
        sheet('paint', ring, self.lay(-0.003), self.out, holes, step=0.045)
        row = dense([(-edge[0][0], low), (edge[0][0], low)], 0.05, False)
        band('plastic', [self.at(*p, -0.003) for p in row], [self.at(p[0] * 0.96, low + 0.02, -0.4) for p in row], (0, 0, -1), False)
