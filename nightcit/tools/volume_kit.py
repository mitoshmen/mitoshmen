"""Здание из настоящих объёмов открытой карты (landmark_parts.json): у каждой части свои контур, высота, крыша и цвет.
Фасад — окна, стекло или гладкая стена; крыши двускатные, вальмовые, шатровые, купола и луковицы."""
import colorsys

from landmark_kit import *
from landmark_kit import PARTS as BIN

VOLUMES = json.loads((HERE / 'landmark_parts.json').read_text())
GLASSY = '#3A5359'


def tint(hexa, soft=0.72, rough=0.8, metal=0.0):
    """Материал цвета с карты; насыщенность чуть убираем: игра на экране сама её поднимает."""
    r, g, b = (int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    s *= 0.8 if l > 0.6 else 0.92
    r, g, b = colorsys.hls_to_rgb(h, l, s * soft)
    q = [min(255, round(v * 255 / 6) * 6) for v in (r, g, b)]
    name = 'lm_c_' + ''.join(f'{v:02x}' for v in q)
    if name not in MATS:
        mat(name, tuple(q), rough, metal)
    return name


def turned(ring, turn=TURN):
    c, s = math.cos(math.radians(-turn)), math.sin(math.radians(-turn))
    out = [(x * c + z * s, x * s - z * c) for x, z in ring]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(out, out[1:] + out[:1]))
    return out if area > 0 else out[::-1]


def size(ring):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2


def frame(ring):
    """Самый узкий прямоугольник вокруг контура: середина, ось вдоль, половины длины и ширины."""
    best = None
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        d = math.hypot(bx - ax, by - ay)
        if d < 0.5:
            continue
        ux, uy = (bx - ax) / d, (by - ay) / d
        us, vs = [x * ux + y * uy for x, y in ring], [-x * uy + y * ux for x, y in ring]
        w, h = max(us) - min(us), max(vs) - min(vs)
        if best is None or w * h < best[0]:
            mu, mv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
            best = (w * h, (mu * ux - mv * uy, mu * uy + mv * ux), (ux, uy), w / 2, h / 2)
    _, c, u, a, b = best
    if a < b:
        u, a, b = (-u[1], u[0]), b, a
    return c, u, a, b


def pitched(ring, z, rise, kind, material, over=0.0):
    """Крыша по контуру: gabled, hipped, round или skillion."""
    (cx, cy), (ux, uy), a, b = frame(ring)
    bm = bmesh.new()
    if over:
        ring = grow(ring, over)
        a, b = a + over, b + over
    verts = [bm.verts.new((x, y, 0)) for x, y in ring]
    for i, j, k in tessellate_polygon([[Vector((x, y, 0)) for x, y in ring]]):
        try:
            bm.faces.new((verts[i], verts[j], verts[k]))
        except ValueError:
            pass
    n, u = Vector((-uy, ux, 0)), Vector((ux, uy, 0))
    c = Vector((cx, cy, 0))
    cuts = [(c, n)]
    if kind == 'hipped':
        for s in (-1, 1):
            tip = c + u * s * (a - b)
            cuts += [(tip, (u * s + n).normalized()), (tip, (u * s - n).normalized())]
    if kind == 'round':
        cuts += [(c + n * b * math.sin(math.radians(q)), n) for q in (-60, -40, -20, 20, 40, 60)]
    for co, no in cuts:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=0.001)
    rim = {}
    for v in bm.verts:
        d = v.co - c
        p, q = abs(d.dot(u)), abs(d.dot(n))
        if kind == 'round':
            h = math.sqrt(max(0, 1 - (q / b) ** 2))
        elif kind == 'skillion':
            h = (d.dot(n) / b + 1) / 2
        else:
            h = 1 - q / b
            if kind == 'hipped':
                h = min(h, (a - p) / b)
        v.co.z = z + rise * max(0, min(1, h))
    # щипцы: край крыши выше стены закрываем стеной
    skirts = []
    for e in bm.edges:
        if len(e.link_faces) == 1:
            p, q = e.verts
            if p.co.z > z + 0.05 or q.co.z > z + 0.05:
                skirts.append((tuple(p.co), tuple(q.co)))
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
        vs = [tuple(v.co) for v in f.verts]
        for i in range(1, len(vs) - 1):
            quad(material, vs[0], vs[i], vs[i + 1], vs[i + 1])
    bm.free()
    return skirts


def round_top(kind, material, ring, z, rise, rib=None):
    cx, cy = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    r = math.sqrt(size(ring) / math.pi)
    if kind == 'dome':
        dome(material, cx, cy, z, r, rise or r, rib)
    elif kind == 'onion':
        onion(material, cx, cy, z, r * 0.95)
    else:
        for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
            quad(material, (ax, ay, z), (bx, by, z), (cx, cy, z + rise), (cx, cy, z + rise))
    return cx, cy, r


def volumes(name, wall=None, storey=3.6, bay=3.4, w=0.5, h=0.6, window='lm_window', least=6, glass='lm_skin', skip=(), roof=None, plain=(), cornice=None, pier=None, change=None):
    """Все части здания. skip — номера частей, которые рисуем отдельно; change — {номер: свои параметры}."""
    done = []
    for i, q in enumerate(VOLUMES.get(name, [])):
        own = dict(q, **(change or {}).get(i, {}))
        ring = turned(q['ring'])
        area = size(ring)
        if i in skip or area < least:
            continue
        high, low = own.get('high') or 4, own.get('low') or 0
        kind = own.get('roof') or 'flat'
        (_, _), _, a, b = frame(ring)
        rise = own.get('rise') or {'flat': 0, 'dome': min(b, high - low), 'onion': 0, 'pyramidal': min(b * 1.2, (high - low) * 0.6), 'round': b * 0.5}.get(kind, min(b * 0.45, 5, (high - low) * 0.5))
        body = max(low + 0.3, high - rise) if kind != 'dome' or high - low > rise + 0.5 else low + 0.05
        color = own.get('wall') or wall or '#D8CDB6'
        glassy = own.get('stuff') == 'glass' or color == GLASSY
        paint = 'lm_louver' if glassy else tint(color)
        top = tint(own['top'], 0.8, 0.6) if own.get('top') and kind != 'flat' else roof or ('lm_snow' if kind in ('flat', 'gabled', 'hipped', 'skillion', 'round') else paint)
        if body - low > 0.4:
            solid = i in plain or area < 25 or body - low < 2.2
            if glassy and not solid:
                block(ring, low, body, 'lm_louver', None, roof='lm_snow' if kind == 'flat' else None, parapet=0)
                for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
                    s = Side((ax, ay), (bx, by))
                    if s.long > 0.8:
                        s.glass(0, s.long, low, body, max(1, round(s.long / 1.6)), max(1, round((body - low) / storey)), 0.08, glass, 0.12)
            else:
                block(ring, low, body, paint, None if solid else window, own.get('storey', storey), own.get('bay', bay), own.get('w', w), own.get('h', h), pier if not solid else None, parapet=0.5 if kind == 'flat' and not solid else 0, cornice=cornice if area > 200 else None, roof='lm_snow' if kind == 'flat' else None)
        if kind in ('gabled', 'hipped', 'round', 'skillion'):
            for p, q_ in pitched(ring, body, rise, kind, top, 0.0):
                base = [(p[0], p[1], body), (q_[0], q_[1], body)]
                side = paint if not glassy else 'lm_louver'
                quad(side, base[0], base[1], q_, p)
                quad(side, base[1], base[0], p, q_)
        elif kind in ('dome', 'onion', 'pyramidal'):
            round_top(kind, top, ring, body, rise)
        done.append((i, ring, low, body, high, paint))
    return done
