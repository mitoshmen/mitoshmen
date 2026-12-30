"""Камень, мозаика и панно станций метро: public/img/metro/*.webp. Нужны numpy, scipy и Pillow.
  python tools/build_metro_tex.py [имена…]
Рисунок свой, по мотивам настоящих залов: камень, узор и сюжет панно те же, что на станции, чужих снимков внутри нет."""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent.parent / 'public' / 'img' / 'metro'
OUT.mkdir(parents=True, exist_ok=True)
R = np.random.default_rng(7)
only = set(sys.argv[1:])
jobs = []


def job(f):
    jobs.append(f)
    return f


def save(name, a, q=78):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    im.convert('RGB').save(OUT / f'{name}.webp', quality=q, method=6)
    print(name, im.size, (OUT / f'{name}.webp').stat().st_size // 1024, 'КБ')


def noise(w, h, size, seed=0, octaves=4):
    """Бесшовный шум 0…1."""
    r, out, amp = np.random.default_rng(seed), np.zeros((h, w)), 1.0
    for _ in range(octaves):
        g = gaussian_filter(r.standard_normal((h, w)), max(0.6, size), mode='wrap')
        out += g / g.std() * amp
        size, amp = size / 2, amp * 0.55
    return np.clip(out / 4 + 0.5, 0, 1)


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return np.array(a, float) * (1 - t) + np.array(b, float) * t


def veins(w, h, seed, size=26, sharp=14):
    n = noise(w, h, size, seed) + 0.25 * noise(w, h, size / 3, seed + 1)
    return np.exp(-np.abs(n - n.mean()) * sharp)


def blocks(a, bw, bh, seam=(0, 0, 0), k=0.35, seed=3, vary=0.08, shift=0.5, width=1):
    """Швы кладки и разный тон соседних плит."""
    h, w, _ = a.shape
    r = np.random.default_rng(seed)
    out = a.copy()
    for j in range(round(h / bh)):
        off = int(bw * shift) if j % 2 else 0
        for i in range(round(w / bw)):
            t = 1 + r.uniform(-vary, vary)
            xs = (np.arange(int(i * bw), int((i + 1) * bw)) + off) % w
            y0, y1 = int(j * bh), int((j + 1) * bh)
            out[y0:y1, xs] *= t
            out[y0:y1, xs[:width]] = out[y0:y1, xs[:width]] * (1 - k) + np.array(seam) * k
        out[int(j * bh):int(j * bh) + width] = out[int(j * bh):int(j * bh) + width] * (1 - k) + np.array(seam) * k
    return out


def beige(w, h, seed=11, a=(226, 196, 150), b=(200, 160, 112)):
    band = noise(w, h, 14, seed) * 0.5 + 0.5 * gaussian_filter(np.random.default_rng(seed).standard_normal((h, w)), (3, 40), mode='wrap') / 0.06 * 0.12 + 0.1
    return mix(a, b, np.clip(band, 0, 1)) + R.normal(0, 3, (h, w, 1))


@job
def m_beige():
    save('m_beige', blocks(beige(512, 512), 128, 85.4, (110, 80, 50), 0.4))


@job
def m_trav():  # травертин с пазами рядами, как у театра Ауэзова
    a = blocks(beige(512, 512, 21, (232, 204, 160), (206, 166, 118)), 170.7, 64, (120, 86, 54), 0.25, vary=0.06)
    for k in range(8):
        y = k * 64
        a[y:y + 5] = np.array((112, 80, 50))
        a[y + 5:y + 7] = a[y + 5:y + 7] * 0.6 + 100
    save('m_trav', a)


@job
def m_brown():  # тёмный «императорский» мрамор арок
    w = 512
    base = mix((64, 40, 28), (104, 70, 50), noise(w, w, 22, 31))
    v = np.maximum(veins(w, w, 33, 20, 22), veins(w, w, 37, 9, 26) * 0.7)
    save('m_brown', blocks(mix(0, 1, v) * (np.array((206, 176, 146)) - base) * 0.62 + base, 256, 256, (30, 18, 12), 0.6, vary=0.05, shift=0))


@job
def m_tile():  # коричневая плитка за путями
    w = 512
    save('m_tile', blocks(mix((92, 46, 30), (134, 78, 50), noise(w, w, 7, 41)), 128, 128, (44, 24, 16), 0.7, vary=0.16, shift=0, width=2))


@job
def m_grey():
    w = 512
    save('m_grey', blocks(mix((84, 72, 64), (112, 98, 88), noise(w, w, 5, 43)), 256, 128, (50, 42, 38), 0.6, vary=0.06))


@job
def m_white():
    w = 512
    a = mix((236, 232, 220), (206, 200, 184), noise(w, w, 30, 51))
    save('m_white', a - (veins(w, w, 53, 24, 26) * 42)[..., None] * np.array((1, 0.9, 0.95)))


@job
def m_green():
    w = 512
    a = mix((16, 44, 34), (32, 72, 56), noise(w, w, 18, 61))
    save('m_green', a + (veins(w, w, 63, 16, 34) * 58)[..., None] * np.array((0.8, 1, 0.9)))


def panels(c, seed, px, seam):
    w = 512
    a = np.ones((w, w, 3)) * np.array(c, float) + R.normal(0, 1.5, (w, w, 1))
    a *= (1 + 0.05 * np.sin(np.linspace(0, 2 * math.pi, w)))[:, None, None]
    return blocks(a, px, px, seam, 0.55, seed, 0.025, 0, 2)


@job
def p_white():
    save('p_white', panels((214, 218, 222), 71, 128, (96, 102, 112)))


@job
def p_blue():
    save('p_blue', panels((22, 98, 186), 73, 256, (6, 34, 78)))


# ---------- узоры стен ----------
def mosaic(im, size=5, jitter=0.1, grout=0.5, seed=5):
    """Из рисунка — мозаика: ровные кусочки смальты, у каждого свой тон, между ними шов."""
    a = np.asarray(im.convert('RGB')).astype(float)
    h, w = a.shape[0] // size, a.shape[1] // size
    a = a[:h * size, :w * size].reshape(h, size, w, size, 3).mean((1, 3))
    r = np.random.default_rng(seed)
    a = a * (1 + r.normal(0, jitter, (h, w, 1))) + r.normal(0, 5, (h, w, 3))
    a = a.repeat(size, 0).repeat(size, 1)
    edge = np.ones((size, size))
    edge[0], edge[:, 0] = grout, grout
    edge[1:2, 1:] = 1.12
    return np.clip(a * np.tile(edge, (h, w))[..., None], 0, 255)


def spline(pts, n=10, closed=True):
    """Плавная линия через точки."""
    p, out, m = [np.array(q, float) for q in pts], [], len(pts)
    for i in range(m if closed else m - 1):
        a, b, c, d = (p[(i + k) % m] if closed else p[min(max(i + k, 0), m - 1)] for k in (-1, 0, 1, 2))
        for t in np.arange(n) / n:
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out if closed else out + [tuple(p[-1])]


def curl(cx, cy, r0, r1, a0, turns, n=40):
    return [(cx + math.cos(a0 + turns * 2 * math.pi * i / n) * (r0 + (r1 - r0) * i / n), cy + math.sin(a0 + turns * 2 * math.pi * i / n) * (r0 + (r1 - r0) * i / n)) for i in range(n + 1)]


@job
def w_almaly():  # ромбы и бараньи рога
    w, k = 512, 2
    im = Image.new('RGB', (w * k, w * k), (226, 204, 176))
    d = ImageDraw.Draw(im)
    dark, W = (148, 112, 84), w * k
    for q in (-1, 0, 1):
        for s in (1, -1):
            for off, wd in ((0, 34), (64, 12)):
                for u in (-off, off) if off else (0,):
                    x = q * W + (0 if s > 0 else W)
                    d.line([(x + u - s * W, -W), (x + u + s * W * 2, W * 2)], fill=dark, width=wd)
    for cx, cy in ((W / 2, 0), (W / 2, W), (0, W / 2), (W, W / 2)):  # в каждом ромбе четыре пары завитков
        for turn in range(4):
            c, s = math.cos(turn * math.pi / 2), math.sin(turn * math.pi / 2)
            for m in (-1, 1):
                pts = [(m * 10, -40), *[(m * (62 + math.cos(a) * r), -118 + math.sin(a) * r) for a, r in ((math.pi - 0.2 + t * 1.55 * math.pi * 2 / 1.55 * 1.35 / 1.35 * 0.78, 54 - 40 * t) for t in np.arange(24) / 23)]]
                d.line([(cx + x * c - y * s, cy + x * s + y * c) for x, y in pts], fill=dark, width=20, joint='curve')
        d.polygon([(cx, cy - 34), (cx + 34, cy), (cx, cy + 34), (cx - 34, cy)], fill=dark)
    save('w_almaly', mosaic(im.resize((w, w), 3), 4, 0.06, 0.8), 74)


@job
def w_silk():  # тёмные рёбра расходятся кверху и скрещиваются
    w, h, n = 512, 1024, 4
    im = Image.new('RGB', (w * 2, h * 2), (232, 222, 192))
    d = ImageDraw.Draw(im)
    step = w * 2 / n
    for i in range(-2 * n, 3 * n):
        for s in (-1, 1):
            pts = [((i + 0.5) * step + s * step * 1.5 * max(0, t - 0.12) ** 1.7, h * 2 * (1 - t)) for t in np.arange(41) / 40]
            d.line(pts, fill=(78, 56, 46), width=22, joint='curve')
    a = np.asarray(im.resize((w, h), 3)).astype(float)
    save('w_silk', a * (1 + 0.1 * (noise(w, h, 1.2, 81) - 0.5)[..., None]) + R.normal(0, 5, (h, w, 1)), 74)


@job
def w_frieze():  # резной карниз
    w, h = 512, 64
    H = np.zeros((h * 2, w * 2))
    im = Image.new('L', (w * 2, h * 2), 60)
    d = ImageDraw.Draw(im)
    for x in range(0, w * 2 + 1, 128):
        for m in (-1, 1):
            d.line([(x + m * 4, 110), *[(x + m * (30 + math.cos(a) * r), 58 + math.sin(a) * r) for a, r in ((math.pi - t * 5.2, 26 - 18 * t) for t in np.arange(20) / 19)]], fill=230, width=9)
        d.ellipse([x + 54, 50, x + 74, 78], fill=230)
    d.rectangle([0, 0, w * 2, 12], fill=240)
    d.rectangle([0, h * 2 - 12, w * 2, h * 2], fill=240)
    H = gaussian_filter(np.asarray(im).astype(float), 2.2, mode='wrap') / 255
    gy, gx = np.gradient(H)
    a = mix((150, 112, 84), (224, 190, 152), H) * (1 + 5 * (gx * 0.5 + gy * 0.8))[..., None]
    save('w_frieze', Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize((w, h), 3))


# ---------- полы: 11 × 7,75 м, повторяются вдоль зала ----------
FW, FH = 1024, 720
PX = FW / 11


def granite(c, seed, grain=16):
    return np.ones((FH, FW, 3)) * np.array(c, float) + (gaussian_filter(np.random.default_rng(seed).standard_normal((FH, FW)), 0.7) * grain)[..., None]


def lay(base, spec, seam=None):
    """Плиты другого камня по маске; seam — шаг швов в метрах."""
    a = base.copy()
    for c, draw, seed in spec:
        m = Image.new('L', (FW * 2, FH * 2), 0)
        draw(ImageDraw.Draw(m), lambda x, y: ((x + 5.5) * PX * 2, y * PX * 2))
        k = np.asarray(m.resize((FW, FH), 3)).astype(float) / 255
        a = a * (1 - k[..., None]) + granite(c, seed) * k[..., None]
    if seam:
        for x in np.arange(-5.5, 5.5, seam):
            a[:, int((x + 5.5) * PX)] *= 0.8
        n = round(7.75 / seam)
        for j in range(n):
            a[int(j * FH / n)] *= 0.8
    return a


def rect(d, p, x0, y0, x1, y1, **kw):
    d.rectangle([*p(min(x0, x1), min(y0, y1)), *p(max(x0, x1), max(y0, y1))], **{'fill': 255, **kw})


def horns2(d, p, x, y, s, wd, turns=4):
    for t in range(turns):
        c, q = math.cos(t * 2 * math.pi / turns), math.sin(t * 2 * math.pi / turns)
        for m in (-1, 1):
            pts = [(m * 0.03, 0.06), (m * 0.06, 0.3), *[(m * (0.24 + math.cos(a) * r), 0.36 + math.sin(a) * r) for a, r in ((math.pi + 0.3 - k * 4.6, 0.17 - 0.1 * k) for k in np.arange(16) / 15)]]
            d.line([p(x + (u * c - v * q) * s, y + (u * q + v * c) * s) for u, v in pts], fill=255, width=wd, joint='curve')


@job
def f_silk():
    def dark(d, p):
        for i in range(-6, 7):
            for j in range(16):
                if (i + j) % 2 or (abs(i) < 5 and abs(j * 0.516 - 3.87) < 1.75 and math.hypot(i * 0.4, j * 0.516 - 3.87) < 1.7):
                    continue
                x, y = i * 0.4, j * 0.516 + 0.0
                d.polygon([p(x, y - 0.1), p(x + 0.1, y), p(x, y + 0.1), p(x - 0.1, y)], fill=255)
        for s in (-1, 1):
            rect(d, p, s * 2.62, 0, s * 2.7, 7.75)
            rect(d, p, s * 2.94, 0, s * 3.02, 7.75)
            for j in range(15):
                y = (j + 0.5) * 7.75 / 15
                d.line([p(s * 2.7, y - 0.2), p(s * 2.82, y), p(s * 2.7, y + 0.2)], fill=255, width=9)
                d.line([p(s * 2.94, y - 0.26 + 0.26), p(s * 2.82, y + 0.26), p(s * 2.94, y + 0.52)], fill=255, width=9)
        c = p(0, 3.87)
        for r in (1.62, 1.16):
            q = r * PX * 2
            d.ellipse([c[0] - q, c[1] - q, c[0] + q, c[1] + q], outline=255, width=12)

    def tan(d, p):
        c = p(0, 3.87)
        for i in range(20):
            a = i * math.pi / 10
            x, y = math.cos(a) * 1.39, 3.87 + math.sin(a) * 1.39
            pts = curl(0, 0, 0.17, 0.05, a, 1.1, 14)
            d.line([p(x + u, y + v) for u, v in pts], fill=255, width=12)
        horns2(d, p, 0, 3.87, 1.62, 20)

    def side(d, p):
        for s in (-1, 1):
            rect(d, p, s * 3.02, 0, s * 5.5, 7.75)
    save('f_silk', lay(granite((214, 208, 190), 1), [((178, 112, 84), side, 2), ((52, 54, 52), dark, 3), ((186, 120, 72), tan, 4)], 0.775), 72)


@job
def f_almaly():
    def tan(d, p):
        for j in range(2):
            y0 = j * 3.875 + 0.35
            rect(d, p, -2.2, y0, 2.2, y0 + 3.15, fill=0, outline=255, width=24)
            for i in (-1, 0, 1):
                x, y = i * 1.36, y0 + 1.575
                d.line([p(x - 0.62, y), p(x, y - 1.3), p(x + 0.62, y), p(x, y + 1.3), p(x - 0.62, y)], fill=255, width=16)
                horns2(d, p, x, y, 0.95, 13)

    def side(d, p):
        for s in (-1, 1):
            rect(d, p, s * 2.7, 0, s * 3.05, 7.75)
            rect(d, p, s * 4.3, 0, s * 4.6, 7.75)
    save('f_almaly', lay(granite((222, 208, 178), 5), [((126, 82, 60), tan, 6), ((128, 78, 60), side, 7)], 0.775), 72)


@job
def f_ray():
    def red(d, p):
        for x in (0, 1.75, -1.75, 3.5, -3.5):
            rect(d, p, x - 0.2, 0, x + 0.2, 7.75)
        for j in range(3):
            rect(d, p, -4.4, j * 2.583, 4.4, j * 2.583 + 0.4)
        for s in (-1, 1):
            rect(d, p, s * 4.4, 0, s * 4.75, 7.75)

    def cream(d, p):
        for i in (-3, -1, 1, 3):
            for j in range(3):
                x, y = i * 0.875, j * 2.583 + 1.49
                rect(d, p, x - 0.36, y - 0.72, x + 0.36, y + 0.72)
    save('f_ray', lay(granite((196, 184, 164), 8), [((148, 92, 72), red, 9), ((226, 216, 196), cream, 10)], 0.4305), 72)


@job
def f_abay():
    def pale(d, p):
        for j in range(5):
            for i in range(-1, 2):
                x, y = i * 1.5 + (0.38 if j % 2 else -0.38), j * 1.55
                rect(d, p, x - 0.38, y + 0.1, x + 0.38, y + 0.78)

    def grey(d, p):
        for j in range(5):
            for i in range(-1, 2):
                x, y = i * 1.5 + (0.38 if j % 2 else -0.38), j * 1.55 + 0.775
                rect(d, p, x - 0.38, y + 0.1, x + 0.38, y + 0.78)
        for s in (-1, 1):
            rect(d, p, s * 4.2, 0, s * 4.5, 7.75)
    save('f_abay', lay(granite((196, 142, 98), 12), [((222, 202, 168), pale, 13), ((146, 122, 104), grey, 14)], 0.775), 72)


@job
def f_theatre():
    def dark(d, p):
        for j in range(2):
            y0 = j * 3.875
            for g, wd in ((0.25, 26), (0.75, 12)):
                rect(d, p, -2.4 + g, y0 + g, 2.4 - g, y0 + 3.875 - g, fill=0, outline=255, width=wd)
            horns2(d, p, 0, y0 + 1.94, 1.5, 18)
        for s in (-1, 1):
            rect(d, p, s * 2.7, 0, s * 3.0, 7.75)
            rect(d, p, s * 4.2, 0, s * 4.5, 7.75)
    save('f_theatre', lay(granite((168, 122, 96), 15), [((92, 62, 54), dark, 16)], 0.775), 72)


@job
def f_baik():
    def dark(d, p):
        for j in range(4):
            rect(d, p, -5.5, j * 1.9375, 5.5, j * 1.9375 + 0.62)
        for s in (-1, 1):
            rect(d, p, s * 2.9, 0, s * 3.6, 7.75)
    save('f_baik', lay(granite((168, 162, 156), 17), [((104, 100, 102), dark, 18)], 0.646), 72)


@job
def f_alatau():
    def brown(d, p):
        for j in range(3):
            y = j * 2.583
            for s in (-1, 1):
                d.polygon([p(s * 0.2, y + 0.3), p(s * 4.2, y + 1.5), p(s * 4.2, y + 2.0), p(s * 0.2, y + 0.8)], fill=255)
        for s in (-1, 1):
            rect(d, p, s * 4.3, 0, s * 4.6, 7.75)
    save('f_alatau', lay(granite((186, 180, 170), 19), [((150, 122, 100), brown, 20)], 0.646), 72)


@job
def f_frame():
    def pale(d, p):
        for i in range(-3, 4):
            for j in range(5):
                if (i + j) % 2:
                    rect(d, p, i * 1.5 - 0.7, j * 1.55 + 0.05, i * 1.5 + 0.7, j * 1.55 + 1.5)
    save('f_frame', lay(granite((206, 194, 178), 22), [((232, 226, 214), pale, 23)], 0.775), 72)


# ---------- панно ----------
class Sheet:
    """Холст в метрах: x вправо от середины, z вверх."""
    def __init__(self, x0, z0, x1, z1, px=100, bg=(0, 0, 0)):
        self.x0, self.z1, self.k = x0, z1, px * 2
        self.size = (int((x1 - x0) * px), int((z1 - z0) * px))
        self.im = Image.new('RGB', (self.size[0] * 2, self.size[1] * 2), bg)
        self.d = ImageDraw.Draw(self.im)

    def p(self, x, z):
        return (x - self.x0) * self.k, (self.z1 - z) * self.k

    def poly(self, pts, c, smooth=False):
        self.d.polygon([self.p(*q) for q in (spline(pts) if smooth else pts)], fill=c)

    def line(self, pts, c, w=0.03, smooth=False):
        self.d.line([self.p(*q) for q in (spline(pts, 8, False) if smooth else pts)], fill=c, width=max(1, int(w * self.k)), joint='curve')

    def disc(self, x, z, r, c, rz=None):
        a, b = self.p(x - r, z + (rz or r)), self.p(x + r, z - (rz or r))
        self.d.ellipse([*a, *b], fill=c)

    def done(self):
        return self.im.resize(self.size, 3)


def tone(c, k):
    return tuple(int(min(255, max(0, v * k))) for v in c)


@job
def a_raiymbek():  # батыр на белом коне, степь и горы
    s = Sheet(-4.2, 0, 4.2, 2.6, 120, (120, 158, 166))
    a = np.asarray(s.im).astype(float)
    y = np.linspace(0, 1, a.shape[0])[:, None, None]
    s.im = Image.fromarray(np.clip(np.array((104, 146, 158)) * (1 - y) + np.array((182, 200, 190)) * y + 40 * (noise(a.shape[1] // 8, a.shape[0] // 8, 9, 101).repeat(8, 0).repeat(8, 1)[:a.shape[0], :a.shape[1], None] - 0.5), 0, 255).astype('uint8').repeat(1, 0))
    s.d = ImageDraw.Draw(s.im)
    s.poly([(-4.2, 0.5), (-3.6, 1.05), (-3.2, 0.95), (-2.6, 1.45), (-2.3, 1.2), (-1.7, 1.38), (-1.0, 0.95), (0, 0.8), (1.5, 0.75), (4.2, 0.6), (4.2, 0.3), (-4.2, 0.3)], (150, 160, 168))
    for x, z in ((-3.6, 1.05), (-2.6, 1.45), (-1.7, 1.38)):
        s.poly([(x, z), (x - 0.22, z - 0.24), (x - 0.06, z - 0.2), (x + 0.05, z - 0.3), (x + 0.26, z - 0.22)], (226, 230, 226))
    s.poly([(-4.2, 0.62), (-2, 0.7), (0, 0.62), (2, 0.8), (4.2, 0.72), (4.2, 0), (-4.2, 0)], (58, 104, 160), True)
    r = np.random.default_rng(4)
    for k in range(9):
        z = 0.62 - k * 0.075
        c = [(74, 126, 156), (120, 152, 116), (164, 150, 86), (86, 122, 88), (178, 132, 76), (112, 104, 74), (142, 92, 62), (96, 104, 62), (70, 76, 48)][k]
        s.poly([(-4.4, z + r.uniform(-.03, .03)), *[(x, z + r.uniform(-0.05, 0.05)) for x in np.arange(-3.6, 4, 0.8)], (4.4, z), (4.4, -0.1), (-4.4, -0.1)], c)
    for k in range(260):  # трава
        x, z = r.uniform(-4.2, 4.2), r.uniform(-0.02, 0.22)
        s.line([(x, z), (x + r.uniform(-.05, .05), z + r.uniform(.05, .13))], [(196, 160, 84), (120, 84, 50), (66, 84, 44)][k % 3], 0.018)
    X = lambda pts, dx=0.15, dz=0.05, m=1.0: [(x * m + dx, z * m + dz) for x, z in pts]
    white, shadow, dark, gold = (232, 226, 212), (178, 166, 150), (72, 50, 40), (196, 150, 72)
    # хвост, дальние ноги, корпус, шея с головой, ближние ноги
    s.poly(X([(0.98, 1.12), (1.2, 1.16), (1.42, 0.95), (1.5, 0.6), (1.42, 0.35), (1.3, 0.5), (1.2, 0.8), (1.02, 0.98)]), dark, True)
    s.poly(X([(-0.42, 0.95), (-0.62, 0.78), (-0.95, 0.72), (-1.02, 0.5), (-0.93, 0.5), (-0.88, 0.62), (-0.58, 0.62), (-0.25, 0.78)]), shadow, True)
    s.poly(X([(0.62, 0.86), (0.72, 0.6), (0.62, 0.38), (0.66, 0.12), (0.56, 0.1), (0.5, 0.38), (0.5, 0.62), (0.42, 0.82)]), shadow, True)
    s.poly(X([(-0.5, 1.28), (-0.2, 1.2), (0.3, 1.18), (0.75, 1.26), (1.02, 1.16), (1.06, 0.9), (0.9, 0.7), (0.5, 0.74), (0.1, 0.7), (-0.35, 0.74), (-0.58, 0.95)]), white, True)
    s.poly(X([(-0.3, 1.2), (-0.42, 1.5), (-0.66, 1.76), (-0.8, 1.84), (-0.95, 1.7), (-1.12, 1.46), (-1.08, 1.36), (-0.96, 1.36), (-0.84, 1.46), (-0.72, 1.4), (-0.66, 1.1), (-0.5, 0.86)]), white, True)
    s.poly(X([(-0.78, 1.82), (-0.74, 1.97), (-0.68, 1.8)]), shadow)
    s.poly(X([(-0.72, 1.86), (-0.5, 1.72), (-0.3, 1.42), (-0.2, 1.22), (-0.34, 1.26), (-0.48, 1.48), (-0.66, 1.7)]), (196, 176, 146), True)
    s.poly(X([(-0.5, 0.9), (-0.72, 0.6), (-0.6, 0.42), (-0.62, 0.3), (-0.72, 0.3), (-0.78, 0.44), (-0.86, 0.66), (-0.62, 1.0)]), white, True)
    s.poly(X([(0.98, 0.98), (1.02, 0.68), (0.86, 0.46), (0.98, 0.2), (0.96, 0.04), (0.82, 0.04), (0.84, 0.2), (0.7, 0.46), (0.76, 0.66), (0.68, 0.9)]), white, True)
    s.line(X([(0.0, 0.72), (0.4, 0.78), (0.8, 0.74)]), shadow, 0.05, True)
    s.line(X([(-0.96, 1.62), (-0.86, 1.46), (-0.4, 1.3), (-0.02, 1.36)]), dark, 0.03, True)
    s.disc(*X([(-0.9, 1.64)])[0], 0.025, dark)
    for x, z in ((-0.67, 0.28), (0.89, 0.03), (-0.97, 0.49), (0.6, 0.09)):
        s.disc(*X([(x, z)])[0], 0.07, dark, 0.045)
    # потник, плащ, всадник
    s.poly(X([(-0.12, 1.28), (0.42, 1.26), (0.5, 0.9), (0.2, 0.82), (-0.08, 0.92)]), (150, 62, 44), True)
    s.line(X([(-0.08, 0.94), (0.2, 0.85), (0.48, 0.92)]), gold, 0.04, True)
    s.poly(X([(0.02, 1.98), (0.38, 1.9), (0.8, 1.66), (1.15, 1.6), (1.0, 1.4), (1.1, 1.22), (0.7, 1.24), (0.4, 1.14), (0.2, 1.3)]), (122, 74, 40), True)
    s.poly(X([(0.3, 1.8), (0.75, 1.55), (0.95, 1.36), (0.6, 1.3), (0.35, 1.3)]), (158, 104, 58), True)
    s.poly(X([(-0.1, 1.36), (0.26, 1.36), (0.18, 1.08), (-0.02, 0.82), (-0.04, 0.72), (-0.22, 0.7), (-0.2, 0.86), (-0.1, 1.06)]), (92, 62, 48), True)
    s.poly(X([(-0.14, 1.96), (0.12, 2.0), (0.32, 1.88), (0.3, 1.5), (0.28, 1.32), (-0.1, 1.32), (-0.12, 1.55), (-0.22, 1.8)]), (150, 128, 96), True)
    for k in range(5):
        s.line(X([(-0.14, 1.82 - k * 0.1), (0.29, 1.8 - k * 0.1)]), (104, 84, 62), 0.022)
    s.line(X([(-0.12, 1.36), (0.28, 1.36)]), gold, 0.05)
    s.poly(X([(-0.16, 1.92), (-0.3, 1.72), (-0.36, 1.5), (-0.24, 1.42), (-0.16, 1.62), (-0.02, 1.8)]), (120, 98, 72), True)
    s.disc(*X([(-0.02, 2.12)])[0], 0.115, (196, 150, 112), 0.13)
    s.poly(X([(-0.12, 2.06), (-0.02, 1.94), (0.06, 2.04)]), dark)
    s.poly(X([(-0.17, 2.16), (-0.13, 2.27), (-0.02, 2.36), (0.0, 2.48), (0.03, 2.36), (0.13, 2.27), (0.16, 2.08), (0.1, 2.1), (0.05, 2.18)]), (176, 142, 84))
    s.line(X([(-0.42, 1.0), (0.1, 1.5), (0.5, 1.96)]), dark, 0.02)
    for m in (-1, 1):  # кайма: светлый камень с узором
        s.poly([(m * 4.2, 0), (m * 3.15, 0), (m * 3.0, 1.1), (m * 3.35, 1.75), (m * 3.35, 2.6), (m * 4.2, 2.6)], (226, 206, 178))
        s.line([(m * 3.15, 0), (m * 3.0, 1.1), (m * 3.35, 1.75), (m * 3.35, 2.6)], (178, 122, 74), 0.2)
        for k in range(9):
            t = k / 8
            x, z = (3.17 - 0.13 * t * 2, 0.08 + t * 2 * 1.02) if t < 0.5 else (3.06 + (t - 0.5) * 0.62, 1.16 + (t - 0.5) * 2.4)
            s.poly([(m * (x + 0.02), z), (m * x - 0.07, z + 0.09), (m * (x + 0.02), z + 0.18), (m * x + 0.09, z + 0.09)], (236, 218, 186))
        for i in range(7):
            for j in range(12):
                x, z = 3.5 + i * 0.13 + (j % 2) * 0.065, j * 0.22
                s.poly([(m * x, z), (m * (x + 0.05), z + 0.1), (m * x, z + 0.2), (m * (x - 0.05), z + 0.1)], (204, 180, 150))
    save('a_raiymbek', mosaic(s.done(), 4, 0.07, 0.72), 80)


@job
def a_alatau():  # Заилийский Алатау: снег наверху, склоны штрихами
    s = Sheet(-6.4, 0, 6.4, 2.9, 90, (52, 128, 176))
    r = np.random.default_rng(12)
    for k in range(10):
        s.poly([(-6.4, 2.9 - k * 0.2), (6.4, 2.9 - k * 0.2), (6.4, 0), (-6.4, 0)], tone((44 + k * 9, 118 + k * 8, 170 + k * 5), 1))
    pal = [[(196, 212, 222), (140, 168, 190), (104, 140, 170)], [(92, 128, 150), (120, 112, 132), (64, 104, 128), (150, 120, 110)], [(74, 116, 98), (120, 130, 84), (58, 96, 104), (140, 104, 84), (98, 84, 110)], [(50, 92, 70), (92, 122, 74), (128, 116, 78), (44, 78, 84), (110, 78, 70)]]
    for layer, (z0, amp, n) in enumerate(((1.75, 0.75, 9), (1.25, 0.55, 8), (0.8, 0.5, 9), (0.35, 0.45, 7))):
        xs = np.linspace(-6.8, 6.8, 2 * n + 1) + r.uniform(-.25, .25, 2 * n + 1)
        for i in range(1, 2 * n, 2):
            x, l, q = xs[i], xs[i - 1] - 0.35, xs[i + 1] + 0.35
            top = z0 + amp * r.uniform(0.55, 1) * (1 - 0.35 * abs(x) / 6.4)
            low = z0 - 0.75
            for side, (a, b) in enumerate((((l, low), (x, top)), ((x, top), (q, low)))):
                edge = (x + r.uniform(-.1, .1), low)
                tri = [a, b, edge]
                base = pal[layer][r.integers(len(pal[layer]))]
                s.poly(tri, tone(base, 1.1 if side == 0 else 0.72))
                m = 16  # штрихи вдоль склона
                for j in range(m):
                    t = (j + 0.5) / m
                    p0 = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                    if r.random() < 0.8:
                        s.line([p0, (p0[0] + (edge[0] - x) * 0.3 + (0.06 if side else -0.06), low)], tone(pal[layer][r.integers(len(pal[layer]))], r.uniform(0.7, 1.35)), 0.022)
            if layer < 2:  # снежная шапка
                h = 0.3 if layer == 0 else 0.16
                f = lambda t, sd: (x + ((l if sd < 0 else q) - x) * t, top + (low - top) * t)
                s.poly([(x, top), f(h, -1), (x - 0.14, top - h * 0.75), (x - 0.02, top - h * 1.5), (x + 0.1, top - h * 0.7), f(h, 1)], (238, 242, 244))
                s.poly([(x, top), (x + 0.02, top - h), (x + 0.1, top - h * 0.7), f(h, 1)], (184, 204, 220))
    save('a_alatau', mosaic(s.done(), 3, 0.08, 0.74), 78)


@job
def a_almaly():  # витраж: яблоня посередине, слева караван, справа город в цвету
    w, h, k = 600, 660, 100
    s = Sheet(-3, 0, 3, 6.6, k, (150, 190, 206))
    for j in range(12):
        s.poly([(-3, 6.6 - j * 0.4), (3, 6.6 - j * 0.4), (3, 0), (-3, 0)], [(74, 122, 170), (92, 144, 184), (120, 166, 196), (150, 188, 204), (184, 206, 204), (214, 218, 196), (230, 216, 170), (226, 196, 130), (200, 176, 110), (140, 158, 92), (86, 130, 84), (56, 100, 82)][j])
    r = np.random.default_rng(21)
    s.poly([(-3, 2.3), (-2, 2.9), (-1.2, 2.4), (-0.3, 2.7), (0.6, 2.4), (1.5, 3), (3, 2.4), (3, 0), (-3, 0)], (150, 160, 150), True)
    s.poly([(-3, 1.5), (-1.5, 1.8), (0, 1.5), (1.6, 1.7), (3, 1.5), (3, 0), (-3, 0)], (196, 166, 96), True)
    for i in range(3):  # караван
        x, z = -2.45 + i * 0.72, 1.62 + 0.05 * (i % 2)
        c = (112, 70, 42)
        s.poly([(x - 0.24, z), (x - 0.2, z + 0.22), (x - 0.1, z + 0.4), (x - 0.02, z + 0.24), (x + 0.08, z + 0.42), (x + 0.2, z + 0.2), (x + 0.28, z + 0.42), (x + 0.38, z + 0.5), (x + 0.42, z + 0.42), (x + 0.32, z + 0.32), (x + 0.24, z + 0.04), (x + 0.16, z)], c, True)
        for q in (-0.18, -0.08, 0.1, 0.2):
            s.line([(x + q, z + 0.08), (x + q + 0.02, z - 0.3)], c, 0.05)
    for x, a, b, c in ((1.35, 0.42, 0.8, (206, 170, 120)), (1.85, 0.36, 1.15, (190, 140, 96)), (2.35, 0.46, 0.75, (214, 184, 136)), (2.72, 0.3, 1.3, (180, 130, 90))):  # город
        s.poly([(x - a / 2, 1.5), (x - a / 2, 1.5 + b), (x + a / 2, 1.5 + b), (x + a / 2, 1.5)], c)
        s.disc(x, 1.5 + b, a / 2, (66, 140, 160), a * 0.62)
        s.line([(x, 1.5 + b + a * 0.55), (x, 1.5 + b + a)], (222, 180, 80), 0.04)
        s.poly([(x - 0.07, 1.5), (x - 0.07, 1.78), (x, 1.88), (x + 0.07, 1.78), (x + 0.07, 1.5)], (92, 60, 44))
    s.poly([(-0.28, 0.4), (-0.16, 1.4), (-0.2, 2.5), (-0.7, 3.4), (-0.5, 3.5), (-0.1, 2.9), (-0.04, 3.9), (0.1, 3.9), (0.14, 2.9), (0.6, 3.6), (0.76, 3.5), (0.24, 2.5), (0.2, 1.4), (0.34, 0.4)], (104, 66, 40))
    leaf = [(74, 134, 70), (110, 160, 78), (52, 110, 88), (150, 176, 92), (40, 96, 74), (176, 190, 110)]
    for i in range(230):
        a, q = r.uniform(0, 2 * math.pi), math.sqrt(r.uniform(0, 1))
        x, z, t = math.cos(a) * q * 1.95, 4.3 + math.sin(a) * q * 1.5, r.uniform(0, 2 * math.pi)
        c, e = math.cos(t), math.sin(t)
        s.poly([(x + u * c - v * e, z + u * e + v * c) for u, v in ((-0.2, 0), (-0.05, 0.09), (0.2, 0), (-0.05, -0.09))], leaf[i % 6], True)
    for i in range(16):
        a = i * 2.4
        x, z = math.cos(a) * (0.35 + 0.1 * i), 4.25 + math.sin(a) * (0.25 + 0.075 * i)
        s.disc(x, z, 0.19, (184, 34, 34))
        s.disc(x - 0.06, z + 0.06, 0.07, (240, 130, 90))
    for i in range(60):  # цвет справа
        x, z = r.uniform(1, 3), 3 + r.uniform(0, 2.6) * r.random() ** 0.4
        s.disc(x, z, r.uniform(.06, .13), [(240, 186, 200), (250, 222, 226), (226, 140, 170)][i % 3])
    for i in range(70):  # внизу листва завитками
        x, z = r.uniform(-3, 3), r.uniform(0, 1.05)
        s.line([(x + u, z + v) for u, v in curl(0, 0, 0.26, 0.03, r.uniform(0, 6), r.choice([-0.8, 0.8]), 14)], [(40, 84, 130), (60, 130, 100), (196, 140, 60), (150, 60, 50), (110, 160, 190)][i % 5], 0.09)
    a = np.asarray(s.done()).astype(float)
    # куски стекла: ячейки вокруг случайных точек, свинцовые швы
    pts = r.uniform((0, 0), (w, h), (1100, 2))
    yy, xx = np.mgrid[0:h, 0:w]
    q = np.stack([xx + 5 * np.sin(yy / 23), yy + 5 * np.sin(xx / 19)], -1).reshape(-1, 2)
    dist, idx = cKDTree(pts).query(q, k=2)
    cell = idx[:, 0].reshape(h, w)
    lead = (dist[:, 1] - dist[:, 0]).reshape(h, w) < 1.2
    mean = np.stack([np.bincount(cell.ravel(), a[..., c].ravel(), 1100) / np.maximum(1, np.bincount(cell.ravel(), minlength=1100)) for c in range(3)], -1)
    glass = mean[cell] * 0.55 + a * 0.45
    glass *= (0.82 + 0.5 * r.random(1100)[cell])[..., None] * (0.92 + 0.16 * noise(w, h, 5, 23))[..., None]
    glass[lead] = (30, 30, 34)
    for x in range(0, w + 1, 75):
        glass[:, max(0, x - 3):x + 3] = (214, 214, 210)
    for z in range(0, h + 1, 94):
        glass[max(0, z - 3):z + 3] = (214, 214, 210)
    save('a_almaly', glass, 80)


@job
def a_abay():  # бронзовый Абай на стене со стихами, внизу город
    s = Sheet(-3, 0, 3, 6.6, 120, (0, 0, 0))
    w, h = s.im.size
    st = gaussian_filter(np.random.default_rng(31).standard_normal((h, w)), (90, 1.6), mode='wrap')
    a = mix((196, 194, 184), (156, 152, 142), np.clip(st / st.std() * 0.22 + 0.5, 0, 1))
    for z in range(0, h, 170):
        a[z:z + 2] *= 0.8
        for x in range((z // 170 % 2) * 130, w, 262):
            a[z:z + 170, x:x + 2] *= 0.86
    s.im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    s.d = ImageDraw.Draw(s.im)
    font = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf', 34)
    words = ['Ғылым таппай мақтанба,', 'Орын таппай баптанба,', 'Құмарланып шаттанба,', 'Ойнап босқа күлуге.', '', 'Бес нәрседен қашық бол,', 'Бес нәрсеге асық бол,', 'Адам болам десеңіз.', 'Тілеуің, өмірің алдыңда,', 'Оған қайғы жесеңіз.', '', 'Өсек, өтірік, мақтаншақ,', 'Еріншек, бекер мал шашпақ —', 'Бес дұшпаның, білсеңіз.', 'Талап, еңбек, терең ой,', 'Қанағат, рақым, ойлап қой —', 'Бес асыл іс, көнсеңіз.']
    for i, t in enumerate(words[:11]):
        s.d.text(s.p(0.62, 5.1 - i * 0.25), t, font=font, fill=(146, 104, 50))
    for i, t in enumerate(words[11:]):
        s.d.text(s.p(-2.85, 4.5 - i * 0.25), t, font=font.font_variant(size=30), fill=(146, 104, 50))
    # город флорентийской мозаикой
    r = np.random.default_rng(33)
    for m in (-1, 1):
        for i in range(16):
            x, bw, bh = m * (1.25 + i * 0.12), r.uniform(.18, .4), r.uniform(.2, .75) * (0.4 + i / 14)
            s.poly([(x, 0.35), (x, 0.35 + bh), (x + m * bw, 0.35 + bh * 1.05), (x + m * bw, 0.35)], [(226, 226, 220), (74, 92, 98), (120, 70, 58), (150, 170, 170), (48, 62, 70), (196, 186, 164)][i % 6])
        for i in range(12):
            s.disc(m * (1.2 + i * 0.17), 0.36, 0.14, [(44, 84, 62), (70, 116, 76), (32, 62, 54)][i % 3], 0.11)
    # рельеф: рисуем высоту, свет считаем по наклону
    H = Sheet(-3, 0, 3, 6.6, 120)
    H.im = Image.new('L', H.im.size, 0)
    H.d = ImageDraw.Draw(H.im)
    lo, hi = 90, 230
    robe = [(-0.62, 4.1), (-0.95, 3.75), (-1.12, 3.0), (-1.1, 2.4), (-1.0, 1.55), (-0.5, 1.42), (0.28, 1.46), (0.42, 1.6), (0.4, 2.6), (0.6, 3.3), (0.52, 3.85), (0.24, 4.12), (-0.2, 4.25)]
    H.line(spline(robe), hi, 0.1)
    for pts in ([(-0.38, 4.2), (-0.62, 3.2), (-0.72, 2.2), (-0.78, 1.5)], [(-0.04, 4.2), (0.1, 3.3), (0.12, 2.3), (0.08, 1.48)], [(-0.24, 4.1), (-0.24, 3.0), (-0.3, 1.5)], [(-0.94, 3.7), (-0.86, 3.1), (-0.98, 2.4)], [(0.42, 3.8), (0.3, 3.2), (0.22, 2.4), (0.26, 1.6)]):
        H.line(pts, hi, 0.1, True)
    for q in ((-0.86, 3.5), (-0.78, 3.86), (-0.95, 3.2)):  # узор на рукаве
        H.line([(q[0] + u, q[1] + v) for u, v in curl(0, 0, 0.13, 0.03, 0.6, 1.1, 14)], hi, 0.045)
    H.poly([(-0.66, 3.28), (0.3, 3.3), (0.3, 3.06), (-0.66, 3.04)], 200)
    H.poly([(-0.18, 3.6), (0.42, 3.72), (0.58, 3.4), (0.36, 3.34), (-0.1, 3.42)], 235, True)  # руки
    H.poly([(-0.5, 3.52), (0.0, 3.56), (0.06, 3.42), (-0.42, 3.36)], 235, True)
    H.poly([(-0.5, 4.16), (-0.14, 3.98), (0.16, 4.18), (0.1, 4.36), (-0.4, 4.36)], 150, True)
    face = [(-0.4, 4.6), (-0.38, 4.84), (-0.16, 4.98), (0.06, 4.84), (0.09, 4.6), (0.04, 4.42), (-0.15, 4.3), (-0.34, 4.42)]
    H.poly(face, 200, True)
    H.poly([(-0.37, 4.52), (-0.28, 4.5), (-0.16, 4.44), (-0.03, 4.5), (0.06, 4.52), (0.03, 4.36), (-0.07, 4.2), (-0.16, 4.13), (-0.26, 4.2), (-0.34, 4.34)], 150, True)  # борода
    H.line([(-0.31, 4.47), (-0.24, 4.535), (-0.16, 4.55), (-0.08, 4.535), (-0.01, 4.47)], 245, 0.045, True)  # усы
    for x in (-0.27, -0.05):
        H.line([(x - 0.065, 4.735), (x, 4.755), (x + 0.065, 4.735)], 245, 0.028, True)
        H.line([(x - 0.045, 4.68), (x + 0.045, 4.68)], 120, 0.022)
    H.line([(-0.16, 4.72), (-0.155, 4.63)], 245, 0.05)
    H.poly([(-0.42, 4.8), (-0.41, 4.96), (-0.3, 5.1), (-0.16, 5.15), (-0.02, 5.1), (0.09, 4.96), (0.1, 4.8), (-0.16, 4.87)], 235, True)  # тақия
    for x in (-0.55, 0.0):
        H.poly([(x - 0.2, 1.5), (x - 0.24, 1.22), (x + 0.12, 1.18), (x + 0.1, 1.48)], 200, True)
    for m, z, l in ((-1, 1.05, 1.0), (1, 1.2, 0.9), (-1, 0.86, 0.7), (1, 0.98, 1.1)):
        H.line([(-0.2 + m * t * l, z + 0.1 * math.sin(t * 7 + z * 9)) for t in np.arange(9) / 8], 200, 0.06, True)
    for i, (x, z, bw, bh) in enumerate(((-1.9, 0.75, .2, .5), (-1.5, .8, .36, .14), (-1.42, .5, .5, .24), (-0.9, .42, .3, .16), (-.45, .3, .5, .14), (.1, .55, .28, .2), (.5, .66, .24, .3), (.95, .8, .24, .14), (.9, .5, .4, .2), (.75, 2.1, .24, .14), (1.05, 1.62, .5, .2), (1.3, .98, .12, .28))):
        H.poly([(x, z), (x, z + bh), (x + bw, z + bh), (x + bw, z)], 150)
        for j in range(5):
            H.line([(x + bw * (.15 + j * .17), z + .03), (x + bw * (.25 + j * .15), z + bh - .03)], 240, 0.02)
    g = np.asarray(H.im).astype(float)
    mask = gaussian_filter((g > 0).astype(float), 1.2)
    f = gaussian_filter(g, 4) + gaussian_filter(g, 1.6)
    gy, gx = np.gradient(f)
    light = np.clip(0.62 + (-gx * 0.6 - gy * 0.9) * -0.035, 0.12, 1.7)
    bronze = mix((116, 66, 34), (222, 158, 96), np.clip(g / 255, 0, 1)) * light[..., None] + (np.clip(light - 1.15, 0, 1) * 160)[..., None]
    sh = gaussian_filter(np.roll((g > 0).astype(float), (8, 7), (0, 1)), 4)[..., None]
    a = np.asarray(s.im).astype(float) * (1 - 0.45 * sh)
    a = a * (1 - mask[..., None]) + bronze * mask[..., None]
    save('a_abay', Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize(s.size, 3), 82)


@job
def a_silk():  # красная глина, золотой рельеф: караван и памятники стран Шёлкового пути
    s = Sheet(-3, 0, 3, 6.6, 120)
    s.im = Image.new('L', s.im.size, 0)
    s.d = ImageDraw.Draw(s.im)
    F = 200
    def camel(x, z, k=1.0, c=F):
        P = lambda pts: [(x + u * k, z + v * k) for u, v in pts]
        s.poly(P([(-0.4, 0.42), (-0.38, 0.62), (-0.24, 0.9), (-0.12, 0.66), (0.0, 0.7), (0.12, 0.94), (0.26, 0.66), (0.4, 0.62), (0.5, 0.84), (0.6, 1.02), (0.76, 1.06), (0.82, 0.96), (0.68, 0.9), (0.6, 0.6), (0.44, 0.4), (0.2, 0.36), (-0.2, 0.36)]), c, True)
        for q, t in ((-0.34, -0.03), (-0.22, 0.05), (0.26, -0.05), (0.38, 0.04)):
            s.line(P([(q, 0.45), (q + t, 0.2), (q + t * 0.4, 0)]), c, 0.075 * k)
        s.line(P([(-0.4, 0.6), (-0.5, 0.36)]), c, 0.04 * k)
        s.poly(P([(-0.14, 0.74), (0.02, 0.62), (0.16, 0.76), (0.14, 0.46), (-0.12, 0.46)]), 250)
        s.poly(P([(-0.08, 0.72), (-0.1, 1.05), (0.1, 1.05), (0.08, 0.72)]), 235)
        s.disc(x, z + 1.14 * k, 0.09 * k, 235)
    def dome(x, z, w, h, c=F):
        s.poly([(x - w / 2, z), (x - w / 2, z + h * 0.55), (x + w / 2, z + h * 0.55), (x + w / 2, z)], c)
        s.poly([(x - w * 0.3, z + h * 0.55), (x - w * 0.36, z + h * 0.72), (x, z + h), (x + w * 0.36, z + h * 0.72), (x + w * 0.3, z + h * 0.55)], c, True)
        s.poly([(x - w * 0.14, z), (x - w * 0.14, z + h * 0.3), (x, z + h * 0.42), (x + w * 0.14, z + h * 0.3), (x + w * 0.14, z)], 60)
        for m in (-1, 1):
            s.poly([(x + m * w * 0.62 - 0.03, z), (x + m * w * 0.62 - 0.025, z + h * 0.85), (x + m * w * 0.62 + 0.025, z + h * 0.85), (x + m * w * 0.62 + 0.03, z)], c)
    def pagoda(x, z, w, h):
        for i in range(5):
            q, y = w * (1 - i * 0.16), z + i * h / 5.4
            s.poly([(x - q * 0.36, y), (x - q * 0.36, y + h / 7), (x + q * 0.36, y + h / 7), (x + q * 0.36, y)], F)
            s.poly([(x - q * 0.6, y + h / 7 + 0.03), (x - q * 0.34, y + h / 5.4), (x + q * 0.34, y + h / 5.4), (x + q * 0.6, y + h / 7 + 0.03), (x, y + h / 7 - 0.01)], F)
        s.line([(x, z + h * 0.92), (x, z + h * 1.06)], F, 0.03)
    def pyramid(x, z, w, h):
        s.poly([(x - w / 2, z), (x, z + h), (x + w / 2, z)], F)
        s.poly([(x, z + h), (x + w / 2, z), (x + w * 0.16, z)], 120)
    def arena(x, z, w, h):
        s.poly([(x - w / 2, z), (x - w / 2, z + h * 0.8), (x - w * 0.1, z + h), (x + w / 2, z + h), (x + w / 2, z)], F, False)
        for j in range(3):
            for i in range(7):
                q, y = x - w * 0.42 + i * w * 0.14, z + 0.05 + j * h * 0.27
                s.poly([(q - 0.03, y), (q - 0.03, y + h * 0.13), (q, y + h * 0.18), (q + 0.03, y + h * 0.13), (q + 0.03, y)], 50)
    def gate(x, z, w, h):  # портал мавзолея
        s.poly([(x - w / 2, z), (x - w / 2, z + h), (x + w / 2, z + h), (x + w / 2, z)], F)
        s.poly([(x - w * 0.26, z), (x - w * 0.26, z + h * 0.55), (x, z + h * 0.82), (x + w * 0.26, z + h * 0.55), (x + w * 0.26, z)], 70)
        s.disc(x, z + h, w * 0.26, F, h * 0.24)
    arena(-1.9, 4.2, 1.0, 0.6), pyramid(-0.8, 4.2, 0.9, 0.66), dome(0.35, 4.2, 0.66, 0.85), gate(1.35, 4.2, 0.62, 0.72), pagoda(2.15, 4.2, 0.6, 0.95)
    gate(-2.1, 2.75, 0.8, 0.85), dome(-1.0, 2.75, 0.6, 0.8), pagoda(0.0, 2.75, 0.62, 1.0), pyramid(1.0, 2.75, 0.7, 0.55), dome(1.95, 2.75, 0.74, 0.9)
    for i in range(5):
        camel(-2.1 + i * 1.05, 1.15, 0.92)
        if i:
            s.line([(-2.1 + (i - 1) * 1.05 + 0.6, 2.0), (-2.1 + i * 1.05 - 0.45, 1.75)], 180, 0.02, True)
    for z in (2.52, 3.98, 1.0, 5.4):
        s.line([(-2.55, z), (2.55, z)], 170, 0.045)
    for x in np.arange(-2.4, 2.5, 0.4):
        s.line([(x + u, 5.75 + v) for u, v in curl(0, 0, 0.13, 0.03, 1.5, 1.2, 14)], 190, 0.04)
        s.line([(x + u, 0.75 + v) for u, v in curl(0, 0, 0.13, 0.03, 1.5, -1.2, 14)], 190, 0.04)
    g = np.asarray(s.im).astype(float)
    f = gaussian_filter(g, 3) + gaussian_filter(g, 1.2)
    gy, gx = np.gradient(f)
    light = np.clip(0.95 + (gx * 0.6 + gy * 0.9) * 0.02, 0.35, 1.5)[..., None]
    h, w = g.shape
    clay = blocks(mix((158, 74, 46), (186, 98, 62), noise(w, h, 9, 41)), 80, 44, (92, 40, 26), 0.6, 9, 0.1, 0.5, 3)[:h, :w]
    k = gaussian_filter((g > 20).astype(float), 1.2)[..., None]
    a = clay * (1 - k) + mix((170, 120, 62), (236, 196, 124), np.clip(g / 255, 0, 1)) * k
    save('a_silk', Image.fromarray(np.clip(a * light, 0, 255).astype('uint8')).resize(s.size, 3), 80)


@job
def a_theatre():  # сцена из спектакля: пара на лестнице, гости в нарядах, занавес
    s = Sheet(-3, 0, 3, 6.6, 110, (222, 182, 96))
    r = np.random.default_rng(51)
    for i in range(40):  # лучи шанырака
        a, b = math.pi * i / 40, math.pi * (i + 1) / 40
        s.poly([(0, 4.6), (math.cos(a) * 5, 4.6 + math.sin(a) * 5), (math.cos(b) * 5, 4.6 + math.sin(b) * 5)], [(238, 214, 150), (210, 162, 84), (226, 196, 130), (190, 206, 190)][i % 4])
    for q, c in ((1.5, (150, 196, 190)), (1.25, (236, 226, 196)), (1.0, (206, 80, 60)), (0.9, (240, 224, 180))):
        s.disc(0, 5.7, q, c, q * 0.36)
    for i in range(24):
        a = i * math.pi / 12
        s.line([(math.cos(a) * 0.25, 5.7 + math.sin(a) * 0.09), (math.cos(a) * 0.88, 5.7 + math.sin(a) * 0.32)], (168, 60, 50), 0.035)
    for i in range(16):
        x = -1.5 + i * 0.2
        s.line([(x * 0.5, 5.35), (x * 1.5, 4.3)], [(226, 236, 224), (120, 170, 176)][i % 2], 0.06)
    for m in (-1, 1):  # занавес складками
        for i, c in enumerate(((112, 24, 30), (170, 44, 40), (132, 30, 36), (196, 70, 50), (120, 26, 34), (178, 50, 44))):
            q = 3.1 - i * 0.24
            s.poly([(m * 3.1, 6.6), (m * (q - 1.5), 6.6), (m * (q - 0.7), 5.4), (m * (q - 0.1), 4.2), (m * (q + 0.05), 2.6), (m * 3.1, 2.4)], c, True)
        s.line([(m * 0.5, 6.4), (m * 1.2, 5.4), (m * 1.85, 4.2), (m * 2.0, 2.8)], (226, 182, 88), 0.09, True)
    for i in range(9):  # лестница с узором
        z, w = 0.0 + i * 0.25, 1.75 - i * 0.09
        s.poly([(-w, z), (-w, z + 0.25), (w, z + 0.25), (w, z)], [(216, 196, 158), (196, 170, 128)][i % 2] if i > 1 else [(140, 60, 44), (166, 84, 54)][i])
        for j in range(int(w / 0.12)):
            for m in (-1, 1):
                s.line([(m * (j * 0.24 + 0.04), z + 0.06), (m * (j * 0.24 + 0.12), z + 0.18), (m * (j * 0.24 + 0.2), z + 0.06)], (166, 128, 86), 0.018)
    SKIN = (226, 180, 140)
    def man(x, z, k, robe, trim, hat, sash=(214, 170, 76), instrument=False, turn=1):
        P = lambda pts: [(x + u * k * turn, z + v * k) for u, v in pts]
        s.poly(P([(-0.2, 1.36), (-0.34, 1.2), (-0.4, 0.6), (-0.44, 0.02), (0.42, 0.02), (0.38, 0.6), (0.34, 1.2), (0.2, 1.36)]), robe, True)
        s.poly(P([(-0.44, 0.02), (-0.43, 0.14), (0.41, 0.14), (0.42, 0.02)]), trim)
        s.poly(P([(-0.06, 1.36), (-0.07, 0.05), (0.07, 0.05), (0.06, 1.36)]), trim)
        s.line(P([(-0.37, 0.82), (0.37, 0.82)]), sash, 0.09 * k)
        for m in (-1, 1):
            s.line(P([(m * 0.29, 1.22), (m * 0.42, 0.92), (m * 0.14 if m > 0 else m * 0.36, 0.72)]), tone(robe, 0.82), 0.15 * k, True)
            s.disc(*P([(m * 0.14 if m > 0 else m * 0.36, 0.7)])[0], 0.055 * k, SKIN)
            s.line(P([(m * 0.22, 1.1), (m * 0.3, 1.0), (m * 0.2, 0.95), (m * 0.22, 1.05)]), trim, 0.025 * k, True)
        s.disc(*P([(0, 1.52)])[0], 0.13 * k, SKIN, 0.155 * k)
        s.poly(P([(-0.09, 1.45), (0, 1.33), (0.09, 1.45)]), (60, 40, 34))
        s.poly(P([(-0.2, 1.6), (0.2, 1.6), (0.16, 1.7), (-0.16, 1.7)]), (90, 58, 40))
        s.poly(P([(-0.15, 1.68), (0, 1.95), (0.15, 1.68)]), hat, True)
        if instrument:
            s.disc(*P([(0.1, 0.66)])[0], 0.17 * k, (176, 112, 58), 0.22 * k)
            s.line(P([(0.1, 0.7), (-0.55, 1.15)]), (120, 70, 38), 0.05 * k)
    def lady(x, z, k, dress, vest, trim, tall=True, turn=1):
        P = lambda pts: [(x + u * k * turn, z + v * k) for u, v in pts]
        for i in range(4):  # юбка оборками
            q = 0.5 - i * 0.07
            s.poly(P([(-q, 0.02 + i * 0.2), (-q + 0.08, 0.28 + i * 0.2), (q - 0.08, 0.28 + i * 0.2), (q, 0.02 + i * 0.2)]), tone(dress, 1 - 0.1 * (i % 2)), True)
            s.line(P([(-q + 0.03, 0.05 + i * 0.2), (q - 0.03, 0.05 + i * 0.2)]), tone(dress, 0.7), 0.025 * k)
        s.poly(P([(-0.15, 1.34), (-0.24, 1.18), (-0.18, 0.86), (-0.3, 0.42), (0.3, 0.42), (0.18, 0.86), (0.24, 1.18), (0.15, 1.34)]), vest, True)
        s.line(P([(0, 1.3), (0, 0.44)]), trim, 0.045 * k)
        s.line(P([(-0.28, 0.46), (0.28, 0.46)]), trim, 0.04 * k)
        for m in (-1, 1):
            s.line(P([(m * 0.2, 1.2), (m * 0.33, 0.92), (m * 0.1, 0.8)]), dress, 0.12 * k, True)
            s.disc(*P([(m * 0.09, 0.79)])[0], 0.045 * k, SKIN)
        s.disc(*P([(0, 1.48)])[0], 0.11 * k, SKIN, 0.14 * k)
        s.poly(P([(-0.1, 1.56), (-0.2, 1.0), (-0.28, 0.6), (-0.36, 1.0), (-0.14, 1.75), (0.05, 1.8), (0.1, 1.6)]), (240, 238, 230), True)
        if tall:
            s.poly(P([(-0.13, 1.58), (0, 2.14), (0.13, 1.58)]), vest)
            s.line(P([(-0.12, 1.62), (0.12, 1.62)]), trim, 0.05 * k)
            s.disc(*P([(0, 2.16)])[0], 0.05 * k, trim)
        else:
            s.disc(*P([(0, 1.62)])[0], 0.2 * k, (240, 238, 230), 0.13 * k)
    man(-1.75, 3.0, 0.72, (150, 90, 120), (226, 190, 100), (120, 40, 50)), man(1.75, 3.0, 0.72, (60, 110, 110), (222, 170, 80), (160, 60, 50), turn=-1)
    s.poly([(-0.25, 3.6), (-0.9, 3.1), (-1.6, 2.7), (-1.5, 2.45), (-0.5, 2.3), (0.3, 2.3)], (244, 242, 234), True)
    lady(-0.28, 2.3, 1.12, (246, 242, 232), (70, 150, 150), (230, 190, 90)), man(0.5, 2.32, 1.12, (206, 104, 50), (240, 214, 140), (70, 130, 140), turn=-1)
    man(-2.65, 1.1, 0.95, (120, 36, 44), (214, 160, 80), (90, 40, 40)), man(2.6, 1.15, 0.95, (56, 96, 60), (226, 196, 90), (160, 50, 44), turn=-1)
    man(-1.75, 1.0, 1.02, (40, 52, 96), (222, 180, 90), (60, 60, 70)), lady(-2.25, 0.25, 1.12, (240, 234, 214), (214, 160, 50), (120, 60, 40))
    lady(-1.3, 0.1, 1.15, (70, 150, 130), (44, 62, 130), (230, 190, 90), False), lady(-0.78, -0.05, 0.8, (226, 140, 140), (170, 40, 44), (240, 200, 110))
    man(2.05, 0.85, 1.05, (230, 160, 50), (150, 50, 40), (220, 210, 190), instrument=True, turn=-1), lady(1.95, 0.0, 1.0, (238, 232, 222), (150, 44, 40), (226, 190, 90), turn=-1)
    man(1.25, 0.05, 1.08, (118, 44, 36), (206, 150, 84), (40, 110, 100), instrument=True), lady(2.65, 0.0, 1.05, (90, 150, 80), (230, 180, 60), (150, 50, 40), turn=-1)
    save('a_theatre', mosaic(s.done(), 3, 0.06, 0.78), 82)


@job
def r_medal():  # медальоны: всадник, домбыра, юрта, олень — четыре на одном листе
    s = Sheet(-2, -2, 2, 2, 128)
    s.im = Image.new('L', s.im.size, 0)
    s.d = ImageDraw.Draw(s.im)
    for n, (cx, cz) in enumerate(((-1, 1), (1, 1), (-1, -1), (1, -1))):
        s.disc(cx, cz, 0.97, 220), s.disc(cx, cz, 0.86, 80)
        P = lambda pts: [(cx + u, cz + v) for u, v in pts]
        for i in range(7):
            s.line(P(curl(-0.62 + i * 0.2, -0.6 + 0.04 * (i % 2), 0.13, 0.03, 1 + i, 1.1, 14)), 150, 0.04)
        if n == 0:
            s.poly(P([(-0.45, -0.1), (-0.2, 0.1), (0.25, 0.08), (0.42, 0.3), (0.6, 0.36), (0.62, 0.26), (0.48, 0.18), (0.42, -0.1), (0.3, -0.2), (-0.3, -0.22)]), 200, True)
            for q, t in ((-0.36, -0.14), (-0.24, 0.1), (0.26, -0.06), (0.36, 0.2)):
                s.line(P([(q, -0.15), (q + t, -0.32), (q + t * 1.4, -0.48)]), 200, 0.07)
            s.poly(P([(-0.1, 0.1), (-0.12, 0.42), (0.1, 0.42), (0.12, 0.08)]), 235, True), s.disc(cx, cz + 0.53, 0.09, 235)
            s.line(P([(0.05, 0.38), (0.3, 0.45), (0.5, 0.62)]), 235, 0.06)
        elif n == 1:
            for m in (-1, 1):
                s.poly(P([(m * 0.12, -0.4), (m * 0.62, -0.42), (m * 0.55, 0.1), (m * 0.34, 0.3), (m * 0.16, 0.05)]), 190, True), s.disc(cx + m * 0.34, cz + 0.42, 0.12, 225, 0.14)
                s.poly(P([(m * 0.34 - 0.16, 0.48), (m * 0.34, 0.74), (m * 0.34 + 0.16, 0.48)]), 200, True)
            s.disc(cx - 0.3, cz - 0.12, 0.15, 245, 0.18), s.line(P([(-0.3, -0.05), (0.16, 0.34)]), 245, 0.05)
        elif n == 2:
            s.poly(P([(-0.6, -0.35), (-0.58, 0.02), (-0.36, 0.28), (0, 0.42), (0.36, 0.28), (0.58, 0.02), (0.6, -0.35)]), 190, False)
            for i in range(9):
                s.line(P([(-0.52 + i * 0.13, -0.34), (-0.52 + i * 0.13 + 0.1, 0.0)]), 120, 0.022), s.line(P([(-0.42 + i * 0.13, -0.34), (-0.52 + i * 0.13, 0.0)]), 120, 0.022)
            s.poly(P([(-0.12, -0.35), (-0.12, 0.02), (0.12, 0.02), (0.12, -0.35)]), 240), s.line(P([(-0.58, 0.03), (0.58, 0.03)]), 240, 0.06)
        else:
            s.poly(P([(-0.5, -0.1), (-0.3, 0.12), (0.15, 0.1), (0.34, 0.34), (0.5, 0.36), (0.44, 0.2), (0.32, -0.05), (0.2, -0.2), (-0.35, -0.22)]), 210, True)
            for q in (-0.4, -0.28, 0.12, 0.24):
                s.line(P([(q, -0.15), (q - 0.06, -0.5)]), 210, 0.055)
            for m in (-1, 1):
                s.line(P([(0.38, 0.36), (0.36 + m * 0.14, 0.56), (0.3 + m * 0.3, 0.7)]), 235, 0.04, True), s.line(P([(0.37 + m * 0.1, 0.5), (0.4 + m * 0.02, 0.68)]), 235, 0.035)
    g = np.asarray(s.im).astype(float)
    f = gaussian_filter(g, 5) + gaussian_filter(g, 2)
    gy, gx = np.gradient(f)
    a = mix((186, 160, 122), (228, 208, 172), np.clip(gaussian_filter(g, 2) / 230, 0, 1)) * np.clip(0.96 + (gx * 0.6 + gy * 0.9) * 0.022, 0.4, 1.4)[..., None]
    save('r_medal', Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize(s.size, 3), 80)


for f in jobs:
    if not only or f.__name__ in only:
        f()
