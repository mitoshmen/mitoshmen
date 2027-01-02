"""Скорая помощь: красная полоса с линией пульса, надписи, проблесковый маяк на крыше и кабина с перегородкой. Знаков настоящих служб нет."""
import math

from mathutils import Vector

import bpy
import build_cars as cars
from build_cars import spin
from kit3d import MATS, PARTS, mat, rbox, tube

mat('medic_red', (196, 18, 26), 0.3)
mat('medic_yellow', (214, 222, 40), 0.4)
mat('medic_white', (244, 246, 250), 0.35)
RING = [(a * 0.025, b * 0.025) for a in (-1, 0, 1) for b in (-1, 0, 1)]


def steel(face, r):
    """Штампованный серый диск фургона: окна по кругу и ступица."""
    spin('satin', [(r - 0.012, 0.07), (r - 0.03, 0.04), (r * 0.8, 0.05), (r * 0.62, 0.085), (r * 0.48, 0.088), (r * 0.4, 0.07), (0.0, 0.068)], 48)
    spin('plastic', [(0.0, 0.118), (0.04, 0.115), (0.062, 0.1), (0.068, 0.066)], 28)
    for i in range(10):
        a = i / 10 * 2 * math.pi
        spin('under', [(0.0, 0.0725), (0.017, 0.0725), (0.019, 0.066)], 12, (0.0, math.cos(a) * r * 0.74, math.sin(a) * r * 0.74))
    for i in range(6):
        a = (i + 0.5) / 6 * 2 * math.pi
        spin('chrome', [(0.0, 0.102), (0.009, 0.1), (0.011, 0.085)], 8, (0, math.cos(a) * r * 0.5, math.sin(a) * r * 0.5))


def restyle(tree):
    def side(y, z, s=1):
        xs = [abs(h[0].x) for a, b in RING if (h := tree.ray_cast(Vector((s * 3, y + a, z + b)), Vector((-s, 0, 0))))[0]]
        return (Vector((s * max(xs), y, z)), Vector((s, 0, 0))) if xs else None

    def above(x, y):
        zs = [h[0].z for a, b in RING if (h := tree.ray_cast(Vector((x + a, y + b, 4)), Vector((0, 0, -1))))[0]]
        return (Vector((x, y, max(zs))), Vector((0, 0, 1))) if zs else None

    def end(x, z, back):
        k = 1 if back else -1
        ys = [h[0].y * k for a, b in RING if (h := tree.ray_cast(Vector((x + a, k * 5, z + b)), Vector((0, -k, 0))))[0]]
        return (Vector((x, k * max(ys), z)), Vector((0, k, 0))) if ys else None

    def film(material, at, nu, nv, flip, off=0.004, jump=0.05):
        """Плёнка: сетка точек, уложенная на кузов."""
        verts = [(lambda h: h[0] + h[1] * off if h else None)(at(i / nu, j / nv)) for i in range(nu + 1) for j in range(nv + 1)]
        faces = []
        for i in range(nu):
            for j in range(nv):
                f = [i * (nv + 1) + j, i * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j]
                if all(verts[k] for k in f) and max((verts[a] - verts[b]).length for a, b in ((f[0], f[2]), (f[1], f[3]))) < jump + 0.16:
                    faces.append(f[::-1] if flip else f)
        me = bpy.data.meshes.new('p')
        me.from_pydata([v or Vector() for v in verts], [], faces)
        o = bpy.data.objects.new('p', me)
        bpy.context.collection.objects.link(o)
        me.materials.append(MATS[material])
        for f in me.polygons:
            f.use_smooth = True
        PARTS.append(o)

    for s in (1, -1):
        band = lambda y0, y1, z0, z1, s=s: lambda u, v: side(y0 + (y1 - y0) * u, z0 + (z1 - z0) * v, s)
        film('medic_red', band(-2.0, 2.78, 0.99, 1.17), 120, 5, s > 0)
        film('medic_yellow', band(-2.0, 2.78, 0.94, 0.975), 120, 2, s > 0)
        # линия пульса по красной полосе
        beat = [(-1.9, 1.08), (-0.55, 1.08), (-0.47, 1.1), (-0.4, 1.04), (-0.32, 1.155), (-0.24, 1.005), (-0.17, 1.1), (-0.1, 1.08), (2.7, 1.08)]
        for (a, b), (c, d) in zip(beat, beat[1:]):
            n = max(2, int(math.hypot(c - a, d - b) / 0.04))
            way = math.hypot(c - a, d - b)
            px, pz = -(d - b) / way * 0.008, (c - a) / way * 0.008
            film('medic_white', lambda u, v, a=a, b=b, c=c, d=d, px=px, pz=pz: side(a + (c - a) * u + px * (v * 2 - 1), b + (d - b) * u + pz * (v * 2 - 1), s), n, 1, s > 0, 0.0065)
        cars.letters('ЖЕДЕЛ ЖӘРДЕМ', 'medic_red', lambda y, z, s=s: side(y, z, s), (1.85, 1.74), 1.5, 0.006, s)
        cars.letters('103', 'medic_red', lambda y, z, s=s: side(y, z, s), (1.85, 1.45), 0.56, 0.006, s)
    cars.letters('103', 'medic_red', lambda x, z: end(-x, z, True), (0.34, 1.07), 0.3, 0.008, 1)
    cars.letters('ЖЕДЕЛ ЖӘРДЕМ', 'medic_red', lambda x, z: end(x, z, False), (0, 2.16), 0.95, 0.01, 1)
    # маяк: низкая балка с двумя синими колпаками
    y = -0.35
    z = max(above(x, y)[0].z for x in (-0.5, 0, 0.5))
    for x in (-0.5, 0.5):
        rbox('plastic', (0.06, 0.22, 0.08), (x, y, z), 0.012, 2)
    rbox('gloss', (1.34, 0.3, 0.045), (0, y, z + 0.055), 0.02, 3)
    for x in (-0.44, 0.44):
        rbox('beacon_b', (0.42, 0.26, 0.095), (x, y, z + 0.12), 0.035, 4)
    rbox('medic_white', (0.42, 0.24, 0.085), (0, y, z + 0.115), 0.025, 3)
    for x in (-0.3, 0.3):  # синие вспышки в решётке
        hit = end(x, 0.79, False)
        if hit:
            rbox('beacon_b', (0.15, 0.02, 0.035), (x, hit[0].y - 0.008, 0.79), 0.006, 2)
    for x in (-0.62, 0.62):  # задние маячки под кромкой крыши: скорую видно и сзади
        hit = end(x, 2.2, True)
        if hit:
            rbox('plastic', (0.3, 0.05, 0.1), (x, hit[0].y + 0.012, 2.2), 0.015, 2)
            rbox('beacon_b', (0.26, 0.06, 0.07), (x, hit[0].y + 0.035, 2.2), 0.02, 3)
    # кабина: торпедо, три кресла и глухая перегородка за ними
    rbox('cabin', (1.62, 0.5, 0.34), (0, -1.55, 1.12), 0.07, 3)
    rbox('cabin', (1.7, 2.1, 0.05), (0, -1.0, 0.62), 0.01, 1)
    rbox('cabin', (1.78, 0.04, 1.62), (0, 0.02, 1.45), 0.01, 1)
    for x in (0.5, -0.12, -0.52):
        w = 0.48 if x > 0 else 0.4
        rbox('leather', (w, 0.5, 0.16), (x, -0.5, 0.92), 0.05, 3)
        rbox('leather', (w, 0.14, 0.66), (x, -0.2, 1.28), 0.05, 3, (0.16, 0, 0))
        rbox('leather', (w * 0.55, 0.1, 0.2), (x, -0.12, 1.7), 0.04, 3, (0.1, 0, 0))
    ring = [(0.5 + math.cos(a) * 0.19, -1.13 - math.sin(a) * 0.09, 1.33 + math.sin(a) * 0.17) for a in (i / 24 * 2 * math.pi for i in range(25))]
    tube('cabin', ring, 0.014, 6)
