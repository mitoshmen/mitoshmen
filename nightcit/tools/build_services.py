"""Входы обычных зданий города: больница, ЦОН, полиция, пожарная часть, банк, аптека, кафе и другие. Запуск: python tools/build_services.py [выход.glb]
svc_* — крыльцо учреждения (9 м), shop_* — витрина на первом этаже (5,2 м), за стеклом виден зал. Вид каждого — в списках ниже, где они стоят — tools/build_signs.py.
Слова общие, без имён и эмблем настоящих заведений."""
import math
import random
import os
import sys
from pathlib import Path

import bpy

from mathutils import Matrix

from kit3d import MATS, PARTS, ball, finish, lathe, mat, move, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'services.glb'

mat('snow', (238, 243, 250), 0.95)
mat('metal', (112, 118, 126), 0.5, 0.4)
mat('dark', (33, 36, 43), 0.6)
mat('white', (229, 231, 233), 0.6)
mat('glass', (30, 42, 54), 0.12)
mat('concrete', (150, 150, 147), 0.9)
mat('stone', (206, 196, 176), 0.8)
mat('wood', (126, 82, 48), 0.8)
mat('red', (186, 36, 40), 0.6)
mat('blue', (22, 82, 146), 0.6)
mat('sky', (40, 160, 200), 0.6)
mat('sun', (246, 200, 44), 0.6)
mat('navy', (22, 40, 84), 0.6)
mat('green', (22, 128, 84), 0.6)
mat('orange', (214, 104, 30), 0.6)
mat('plum', (120, 40, 104), 0.6)
mat('pink', (206, 72, 130), 0.6)
mat('brown', (92, 58, 38), 0.6)
mat('teal', (20, 120, 128), 0.6)
mat('graphite', (52, 56, 66), 0.6)
mat('glow_word', (250, 250, 244), 0.5)
mat('glow_gold', (255, 214, 130), 0.5)
mat('glow_warm', (255, 206, 141), 0.6)
mat('glow_cross', (70, 230, 140), 0.5)
mat('glow_blue', (90, 150, 255), 0.5)
mat('glow_leaf', (128, 236, 120), 0.5)
mat('glow_red', (255, 60, 50), 0.5)
mat('glow_pink', (255, 120, 190), 0.5)

mat('pane_shop', (196, 214, 224), 0.1)
mat('dim_warm', (222, 178, 120), 0.8)
mat('dim_cream', (236, 222, 196), 0.8)
mat('dim_cool', (214, 226, 234), 0.8)
mat('dim_wine', (104, 34, 44), 0.8)
mat('dim_night', (44, 34, 74), 0.8)
mat('dim_board', (28, 32, 34), 0.8)
mat('dim_goods', (232, 232, 226), 0.7)
mat('dim_red', (206, 52, 46), 0.7)
mat('dim_sun', (240, 184, 48), 0.7)
mat('dim_green', (72, 146, 82), 0.7)
mat('dim_blue', (50, 104, 178), 0.7)
mat('dim_brown', (120, 74, 40), 0.8)
mat('dim_pink', (226, 128, 160), 0.7)
mat('dim_screen', (70, 160, 236), 0.4)
mat('lamp', (250, 236, 206), 0.5)
mat('brick', (146, 78, 58), 0.9)
mat('walnut', (92, 58, 36), 0.8)
mat('oak', (186, 138, 88), 0.8)
mat('cream', (232, 222, 202), 0.8)
mat('steel', (176, 182, 188), 0.35, 0.6)
mat('fir', (34, 84, 52), 0.9)
mat('leather', (128, 70, 40), 0.6)


# за границей те же двери с английскими словами: ABROAD=1 python tools/build_services.py public/models/services_abroad.glb
ABROAD = {} if not os.environ.get('ABROAD') else {
    'АВТОЖУУ': 'CAR WASH', 'АУРУХАНА': 'HOSPITAL', 'ЕМХАНА': 'CLINIC', 'БАЛАБАҚША': 'NURSERY', 'ПОЛИЦИЯ': 'POLICE', 'ӨРТ СӨНДІРУ БӨЛІМІ': 'FIRE STATION', 'ХҚКО · ЦОН': 'SERVICE CENTRE', 'ӘКІМДІК': 'MUNICIPALITY',
    'СОТ': 'COURT', 'ПРОКУРАТУРА': 'PUBLIC PROSECUTION', 'ҚОРҒАНЫС БАСҚАРМАСЫ': 'GOVERNMENT OFFICE', 'ҚОНАҚ ҮЙ': 'HOTEL', 'ЖАТАҚХАНА': 'RESIDENCE', 'СПОРТ КЕШЕНІ': 'SPORTS CLUB', 'БАССЕЙН': 'POOL', 'МОНША': 'HAMMAM',
    'КІТАПХАНА': 'LIBRARY', 'ИНСТИТУТ': 'INSTITUTE', 'ПОШТА': 'POST OFFICE', 'СУПЕРМАРКЕТ': 'SUPERMARKET', 'БАЗАР': 'SOUK', 'АВТОСЕРВИС': 'AUTO SERVICE', 'АВТОПАРК': 'BUS DEPOT', 'ҚОЙМА': 'WAREHOUSE', 'ЗАУЫТ': 'FACTORY',
    'АВТОСАЛОН': 'CAR SHOWROOM', 'МӘЗІР': 'MENU', 'КОФЕ': 'COFFEE', 'ДӘМХАНА': 'CAFE', 'МЕЙРАМХАНА': 'RESTAURANT', 'ДОНЕР · БУРГЕР': 'SHAWARMA · BURGER', 'ДОНЕР': 'GRILL', 'ЛАУНЖ-БАР': 'LOUNGE', 'КАРАОКЕ': 'KARAOKE',
    'СҰЛУЛЫҚ САЛОНЫ': 'BEAUTY SALON', 'ФИТНЕС': 'FITNESS', 'АЗЫҚ-ТҮЛІК': 'GROCERY', 'КИІМ': 'FASHION', 'ГҮЛДЕР': 'FLOWERS', 'ТЕХНИКА': 'ELECTRONICS', 'ҚҰРЫЛЫС ЗАТТАРЫ': 'HARDWARE', 'КІТАП': 'BOOKS',
    'АВТОБӨЛШЕК': 'AUTO PARTS', 'ДӘРІХАНА': 'PHARMACY', 'ТІС ЕМХАНАСЫ': 'DENTAL CLINIC', 'ЗЕРТХАНА': 'LABORATORY', 'БАНК': 'BANK', 'НОТАРИУС': 'TYPING CENTRE', 'ОҚУ ОРТАЛЫҒЫ': 'TRAINING CENTRE', 'КІР ЖУУ': 'LAUNDRY',
    'ВЕТЕМХАНА': 'PET CLINIC', 'БОУЛИНГ · БИЛЬЯРД': 'BOWLING · BILLIARDS', 'ЖИҺАЗ': 'FURNITURE'}


def words(material, body, size, at, fit):
    body = ABROAD.get(body, body)
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.resolution_u = body, size, 1
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', curve)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    k = min(1, fit / o.dimensions.x)
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    mesh.materials.clear()
    mesh.materials.append(MATS[material])
    out = bpy.data.objects.new('t', mesh)
    x, y, z = at
    for v in mesh.vertices:  # буквы лежали на столе, ставим их лицом к улице
        a, b, _ = v.co
        v.co = (x + a * k, y, z + b)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)


def cross(material, x, y, z, size):
    rbox(material, (size, 0.12, size * 0.34), (x, y, z), 0.01)
    rbox(material, (size * 0.34, 0.12, size), (x, y, z), 0.01)


def flag(x, y):
    tube('metal', [(x, y, 0), (x, y, 8.4)], (0.06, 0.035), 6, 1)
    rbox('sky', (0.03, 1.8, 0.9), (x, y - 0.95, 7.8), 0)
    ball('sun', 0.18, (x, y - 0.95, 7.82), (0.25, 1, 1), 1)


def porch(tint, body, ink='glow_word', stone=False, wide=8.6):
    """ступени, стеклянный вход, навес на столбах и вывеска над ним"""
    for i in range(2):
        rbox('concrete', (wide + 0.8 - i * 0.7, 3.5 - i * 0.6, 0.16), (0, -1.75 + i * 0.3, 0.08 + i * 0.16), 0)
    roof = 'stone' if stone else 'white'
    rbox(roof, (wide, 2.9, 0.32), (0, -1.45, 3.7), 0.02)
    rbox('snow', (wide - 0.1, 2.8, 0.12), (0, -1.45, 3.91), 0.03)
    for x in (-wide / 2 + 0.5, wide / 2 - 0.5):
        if stone:
            lathe('stone', [(0.3, 0.32), (0.3, 0.5), (0.21, 0.58), (0.19, 3.3), (0.29, 3.54)], (x, -2.55, 0), 10)
        else:
            rbox(tint, (0.26, 0.26, 3.3), (x, -2.55, 1.9), 0.01)
    rbox('glass', (4.6, 0.1, 2.6), (0, -0.07, 1.7), 0)
    for x in (-2.3, -1.15, 0, 1.15, 2.3):
        rbox('graphite', (0.08, 0.16, 2.7), (x, -0.1, 1.7), 0)
    rbox('graphite', (4.7, 0.16, 0.12), (0, -0.1, 3.05), 0)
    for x in (-1.6, 1.6):
        rbox('glow_warm', (0.7, 0.5, 0.05), (x, -1.5, 3.52), 0)
    rbox(tint, (wide, 0.14, 1.05), (0, -2.94, 4.42), 0.01)
    words(ink, body, 0.86, (0, -3.02, 4.4), wide - 0.8)


def gates(tint, n, body):
    """ворота гаража: пожарная часть, автосервис, мойка"""
    side = 3.7
    for i in range(n):
        x = (i - (n - 1) / 2) * side
        rbox(tint, (3.2, 0.12, 3.3), (x, -0.1, 1.7), 0.01)
        for z in (0.9, 1.7, 2.5):
            rbox('graphite', (3.1, 0.05, 0.05), (x, -0.18, z), 0)
        rbox('glass', (2.6, 0.06, 0.45), (x, -0.17, 2.15), 0)
        rbox('concrete', (3.4, 2.6, 0.08), (x, -1.3, 0.04), 0)
        rbox('glow_warm', (0.4, 0.2, 0.14), (x, -0.2, 3.62), 0)
    for i in range(n + 1):
        rbox('white', (0.36, 0.26, 3.5), ((i - n / 2) * side, -0.12, 1.75), 0.01)
    rbox('white', (n * side + 0.4, 0.3, 0.2), (0, -0.14, 3.42), 0)
    rbox(tint, (n * side + 0.3, 0.2, 1.05), (0, -0.16, 4.36), 0.01)
    words('glow_word', body, 0.86, (0, -0.28, 4.34), n * side - 0.6)


def car_wash():
    """мойка самообслуживания: три бокса, подсвеченный фриз, пульты, шланги на стрелах, пена и вода на полу"""
    n, w, deep = 2, 4.3, 3.4
    half = n * w / 2 + 0.2
    rbox('concrete', (half * 2 + 0.5, deep + 0.6, 0.12), (0, -deep / 2 - 0.2, 0.06), 0)
    for i in range(n + 1):
        x = (i - n / 2) * w
        rbox('white', (0.36, 0.36, 3.5), (x, -deep + 0.1, 1.8), 0.02)
        rbox('sky', (0.38, 0.38, 0.7), (x, -deep + 0.1, 0.5), 0.02)
        rbox('sun', (0.4, 0.4, 0.1), (x, -deep + 0.1, 0.9), 0)
    for i in range(1, n):  # стенка между боксами
        rbox('dim_cool', (0.08, deep - 0.5, 2.6), ((i - n / 2) * w, -deep / 2 + 0.1, 1.5), 0)
    for i in range(n):
        x = (i - (n - 1) / 2) * w
        rbox('dim_cool', (w - 0.34, 0.05, 3.3), (x, -0.05, 1.8), 0)
        for z in (0.55, 0.62):
            rbox('sky', (w - 0.34, 0.03, 0.05), (x, -0.09, z), 0)
        for y in (-0.8, -2.2):  # лампы и стрела со шлангом
            rbox('glow_word', (w - 1.2, 0.12, 0.05), (x, y, 3.42), 0)
        tube('steel', [(x, -1.5, 3.36), (x + 0.8, -1.5, 3.3), (x + 1.5, -1.5, 3.3)], 0.025, 5, 1)
        tube('dark', [(x + 1.5, -1.5, 3.3), (x + 1.62, -1.2, 2.2), (x + 1.72, -0.7, 1.1), (x + 1.75, -0.25, 1.55)], 0.022, 5, 3)
        tube('sun', [(x + 1.75, -0.25, 1.55), (x + 1.75, -0.2, 0.75)], 0.028, 5, 1)  # пистолет в держателе
        rbox('dark', (0.12, 0.12, 0.3), (x + 1.75, -0.16, 1.3), 0.02)
        rbox('graphite', (0.72, 0.3, 1.5), (x - 1.35, -0.24, 1.15), 0.04)  # пульт с программами
        rbox('dim_screen', (0.5, 0.02, 0.26), (x - 1.35, -0.4, 1.66), 0)
        for k, c in enumerate(('glow_blue', 'glow_pink', 'glow_cross', 'glow_warm')):
            rbox(c, (0.2, 0.03, 0.09), (x - 1.47 + (k % 2) * 0.24, -0.4, 1.36 - (k // 2) * 0.16), 0.01)
        rbox('dark', (w * 0.55, 0.22, 0.02), (x, -1.7, 0.125), 0)  # решётка стока
        for k in range(12):  # пена
            a = k * 2.4
            ball('white', 0.1 + 0.05 * (k % 3), (x + math.cos(a) * (0.35 + k * 0.07), -1.6 + math.sin(a) * (0.2 + k * 0.05), 0.13), (1.5, 1.2, 0.3), 1)
        words('glow_word', str(i + 1), 0.5, (x, -deep - 0.21, 3.9), 0.6)
        ball('glow_cross', 0.09, (x + 0.6, -deep - 0.2, 3.9), (1, 0.4, 1), 1)  # бокс свободен
    rbox('sky', (half * 2 + 0.3, deep + 0.3, 1.2), (0, -deep / 2 - 0.05, 4.1), 0.03)
    rbox('white', (half * 2 + 0.36, deep + 0.36, 0.14), (0, -deep / 2 - 0.05, 4.76), 0)
    rbox('glow_blue', (half * 2 + 0.34, deep + 0.34, 0.07), (0, -deep / 2 - 0.05, 3.53), 0)
    rbox('snow', (half * 2 + 0.2, deep + 0.2, 0.12), (0, -deep / 2 - 0.05, 4.87), 0.04)
    rbox('navy', (5.4, 0.16, 0.95), (0, -deep, 5.4), 0.02)
    words('glow_word', 'АВТОЖУУ', 0.8, (0, -deep - 0.1, 5.38), 4.8)
    rbox('sun', (0.7, 0.6, 1.35), (half + 0.75, -2.2, 0.72), 0.06)  # пылесос
    rbox('dark', (0.5, 0.02, 0.3), (half + 0.75, -2.51, 1.1), 0)
    tube('dark', [(half + 0.75, -2.2, 1.4), (half + 1.2, -2.5, 1.7), (half + 1.3, -2.8, 0.7), (half + 0.9, -2.8, 0.4)], 0.045, 6, 3)


# ---------- учреждения ----------
porch('white', 'АУРУХАНА', 'glow_red')
cross('glow_red', -3.7, -3.02, 5.5, 0.9)
rbox('concrete', (0.9, 5.4, 0.1), (5.3, -2.7, 0.2), 0, rot=(0.06, 0, 0))  # пандус
for y in (-0.6, -2.7, -4.8):
    tube('metal', [(5.72, y, 0.2), (5.72, y, 1.05)], 0.03, 5, 1)
tube('metal', [(5.72, -0.5, 1.05), (5.72, -4.9, 1.05)], 0.03, 5, 1)
finish('svc_hospital')

porch('teal', 'ЕМХАНА')
cross('glow_cross', -3.7, -3.02, 5.5, 0.9)
finish('svc_clinic')

porch('sun', 'БАЛАБАҚША', 'dark')
for i, c in enumerate(('red', 'sky', 'green', 'orange', 'pink')):  # цветные кубики на козырьке и грибок
    rbox(c, (0.62, 0.62, 0.62), (-2.6 + i * 1.3, -2.4, 5.26 if i % 2 else 5.24), 0.05, rot=(0, 0, 0.3 * i))
lathe('white', [(0.16, 0), (0.13, 1.6)], (6.0, -3.6, 0), 8)
lathe('red', [(0.02, 2.3), (0.7, 2.0), (1.15, 1.55), (0.1, 1.6)], (6.0, -3.6, 0), 12)
finish('svc_kinder')

porch('navy', 'ПОЛИЦИЯ')
rbox('glow_blue', (0.5, 0.3, 0.22), (-0.35, -2.8, 5.1), 0.03)
rbox('glow_red', (0.5, 0.3, 0.22), (0.35, -2.8, 5.1), 0.03)
flag(5.6, -2.4)
finish('svc_police')

gates('red', 3, 'ӨРТ СӨНДІРУ БӨЛІМІ')
rbox('white', (2.6, 2.6, 9.5), (7.4, 1.0, 4.75), 0.02)  # каланча
rbox('red', (2.8, 2.8, 0.5), (7.4, 1.0, 9.7), 0.02)
rbox('glass', (1.6, 0.1, 1.2), (7.4, -0.33, 8.4), 0)
rbox('snow', (2.7, 2.7, 0.14), (7.4, 1.0, 10.0), 0.03)
finish('svc_fire')

porch('sky', 'ХҚКО · ЦОН')
flag(5.6, -2.4)
finish('svc_con')

for name, body in (('akimat', 'ӘКІМДІК'), ('court', 'СОТ'), ('prosecutor', 'ПРОКУРАТУРА'), ('draft', 'ҚОРҒАНЫС БАСҚАРМАСЫ')):
    porch({'akimat': 'blue', 'court': 'brown', 'prosecutor': 'navy', 'draft': 'green'}[name], body, 'glow_gold', stone=True)
    flag(5.6, -2.4)
    finish(f'svc_{name}')

porch('graphite', 'ҚОНАҚ ҮЙ', 'glow_gold')
rbox('red', (2.6, 4.6, 0.03), (0, -2.5, 0.36), 0)
for x in (-3.2, 3.2):
    lathe('dark', [(0.36, 0.32), (0.44, 0.9)], (x, -3.0, 0), 10)
    ball('green', 0.52, (x, -3.0, 1.3), (1, 1, 1.2), 1)
finish('svc_hotel')

porch('teal', 'ЖАТАҚХАНА')
finish('svc_dorm')
porch('green', 'СПОРТ КЕШЕНІ')
finish('svc_sport')
porch('sky', 'БАССЕЙН')
finish('svc_pool')
porch('brown', 'МОНША', 'glow_gold')
finish('svc_banya')
porch('brown', 'КІТАПХАНА', 'glow_gold', stone=True)
finish('svc_library')
porch('blue', 'ИНСТИТУТ', stone=True)
finish('svc_institute')
porch('blue', 'ПОШТА')
rbox('blue', (0.6, 0.45, 0.9), (5.2, -1.2, 1.25), 0.03)
rbox('metal', (0.12, 0.12, 0.9), (5.2, -1.2, 0.45), 0)
finish('svc_post')
porch('red', 'СУПЕРМАРКЕТ')
for i in range(4):  # тележки
    for z in (0.45, 0.95):
        rbox('metal', (0.56, 0.05, 0.05), (5.3, -1.0 - i * 0.32, z), 0)
    for x in (5.04, 5.56):
        rbox('metal', (0.04, 0.05, 0.95), (x, -1.0 - i * 0.32, 0.5), 0)
finish('svc_market')
porch('orange', 'БАЗАР', wide=8.6)
for i, c in enumerate(('red', 'green', 'sun')):  # ящики с фруктами
    rbox('wood', (0.9, 0.6, 0.4), (4.9 + (i % 2) * 0.2, -0.8 - i * 0.75, 0.2 + 0.1), 0.01)
    rbox(c, (0.8, 0.5, 0.16), (4.9 + (i % 2) * 0.2, -0.8 - i * 0.75, 0.54), 0.05)
finish('svc_bazar')

gates('graphite', 3, 'АВТОСЕРВИС')
for i in range(3):  # шины у ворот
    lathe('dark', [(0.2, 0), (0.34, 0.02), (0.36, 0.11), (0.34, 0.2), (0.2, 0.22)], (6.4, -0.6, i * 0.23), 12)
finish('svc_autoservice')
car_wash()
finish('svc_wash')
gates('blue', 3, 'АВТОПАРК')
finish('svc_depot')
gates('concrete', 2, 'ҚОЙМА')
finish('svc_store')
gates('orange', 2, 'ЗАУЫТ')
finish('svc_factory')

porch('graphite', 'АВТОСАЛОН')
finish('svc_dealer')


# ---------- первые этажи ----------
# Настоящая витрина: пристройка глубиной 1,25 м, за прозрачным стеклом видно зал. Стена дома — y = 0, улица — в −Y.
W, D = 5.2, 1.25
GOODS = ['dim_red', 'dim_sun', 'dim_green', 'dim_blue', 'dim_goods', 'dim_brown', 'dim_pink']


def b(material, x0, x1, y0, y1, z0, z1, skip='b'):
    """Простая коробка по краям; skip — каких граней не видно: b — сзади, d — снизу, u — сверху."""
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    faces = {'d': (3, 2, 1, 0), 'u': (4, 5, 6, 7), 'f': (0, 1, 5, 4), 'r': (1, 2, 6, 5), 'b': (2, 3, 7, 6), 'l': (3, 0, 4, 7)}
    me = bpy.data.meshes.new('b')
    me.from_pydata(v, [], [f for k, f in faces.items() if k not in skip])
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('b', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


def pin(material, r, x, y, z0, z1, seg=8, top=None):
    lathe(material, [(r, z0), (r if top is None else top, z1)], (x, y, 0), seg)


def sheet(material, x0, x1, y, z0, z1):
    b(material, x0, x1, y, y + 0.01, z0, z1, 'bdulr')


def front(clad, band, body, ink='glow_word', back='dim_cream', floor='oak', door=0, sill=0.5, trim='graphite', lamps=0, bars=(), brick=False):
    """коробка витрины: пол, стены, стекло, дверь, фриз с вывеской. door — где дверь: −1 слева, 0 посередине, 1 справа"""
    h, top = W / 2, 3.86
    b('concrete', -h - 0.06, h + 0.06, -D - 0.42, 0, 0, 0.14, 'bd')
    b(floor, -h + 0.1, h - 0.1, -D + 0.1, 0, 0.14, 0.17, 'bdlrf')
    b(back, -h + 0.2, h - 0.2, -0.05, 0, 0.17, 2.92, 'bdulr')
    for s in (-1, 1):
        x0, x1 = sorted((s * h, s * (h - 0.24)))
        b(clad, x0, x1, -D, 0, 0.14, 2.95, 'bd')
        if brick:  # швы кладки на столбах
            for k in range(11):
                b('concrete', x0 - 0.004, x1 + 0.004, -D - 0.004, 0, 0.3 + k * 0.24, 0.315 + k * 0.24, 'bdu')
        b(back, *sorted((s * (h - 0.24), s * (h - 0.25))), -D + 0.12, -0.05, 0.17, 2.92, 'bduf')
    b('lamp', -h + 0.24, h - 0.24, -D + 0.1, 0, 2.9, 2.95, 'bulr')
    b(clad, -h - 0.04, h + 0.04, -D - 0.05, 0, 2.94, top, 'b')
    b(band, -h + 0.1, h - 0.1, -D - 0.11, -D - 0.04, 3.04, 3.7, 'b')
    b(trim, -h - 0.12, h + 0.12, -D - 0.15, 0, top, top + 0.1, 'b')
    rbox('snow', (W + 0.2, D + 0.1, 0.1), (0, -D / 2 - 0.02, top + 0.14), 0.04)
    words(ink, body, 0.5, (0, -D - 0.125, 3.36), W - 0.7)
    dx = door * (h - 0.24 - 0.62)
    y = -D + 0.05
    for x in (dx - 0.56, dx + 0.56):
        b(trim, x - 0.045, x + 0.045, y - 0.05, y + 0.06, 0.14, 2.94, '')
    b(trim, dx - 0.56, dx + 0.56, y - 0.04, y + 0.05, 2.36, 2.46, '')
    b(trim, dx - 0.52, dx + 0.52, y - 0.04, y + 0.03, 0.14, 0.34, 'd')
    sheet('pane_shop', dx - 0.51, dx + 0.51, y, 0.34, 2.36)
    sheet('pane_shop', dx - 0.51, dx + 0.51, y, 2.46, 2.94)
    b('steel', dx + 0.36, dx + 0.4, y - 0.13, y - 0.09, 0.95, 1.75, '')
    for z in (1.0, 1.68):
        b('steel', dx + 0.36, dx + 0.4, y - 0.1, y, z, z + 0.04, '')
    sheet('white', dx - 0.42, dx - 0.12, y - 0.02, 1.5, 1.72)  # часы работы
    for x0, x1 in ((-h + 0.24, dx - 0.6), (dx + 0.6, h - 0.24)):
        if x1 - x0 < 0.3:
            continue
        b(clad, x0, x1, y - 0.03, y + 0.1, 0.14, sill, 'd')
        b(trim, x0, x1, y - 0.09, y + 0.12, sill, sill + 0.05, 'd')
        n = 1 if x1 - x0 < 2 else 2
        for i in range(1, n):
            b(trim, x0 + (x1 - x0) * i / n - 0.025, x0 + (x1 - x0) * i / n + 0.025, y - 0.03, y + 0.03, sill, 2.94, 'du')
        for z in bars:
            b(trim, x0, x1, y - 0.03, y + 0.03, z, z + 0.04, '')
        sheet('pane_shop', x0, x1, y, sill + 0.05, 2.94)
    for i in range(lamps):  # светильники на гусаках над вывеской
        x = (i - (lamps - 1) / 2) * (W - 1) / max(1, lamps - 1)
        tube('dark', [(x, -D - 0.1, 3.88), (x, -D - 0.34, 4.06), (x, -D - 0.52, 3.94)], 0.018, 4, 2)
        lathe('dark', [(0.09, -0.07), (0.03, 0.03)], (x, -D - 0.52, 3.94), 8)
        b('glow_warm', x - 0.05, x + 0.05, -D - 0.57, -D - 0.47, 3.86, 3.875, '')
    return dx


def pendants(xs, y=-0.6, z=2.25, material='dark'):
    for x in xs:
        b('dark', x - 0.006, x + 0.006, y - 0.006, y + 0.006, z, 2.92, 'bdu')
        lathe(material, [(0.15, z - 0.14), (0.12, z - 0.04), (0.03, z)], (x, y, 0), 10)
        ball('glow_warm', 0.06, (x, y, z - 0.13), (1, 1, 1), 1)


def shelf(x0, x1, rows, z0=0.55, step=0.5, seed=1, tall=(0.16, 0.36), wide=(0.07, 0.16), colors=GOODS, board='oak', y=-0.34):
    """полки с товаром"""
    dice = random.Random(seed)
    for x in (x0, x1):
        b(board, x - 0.02, x + 0.02, y, -0.05, 0.17, z0 + rows * step, 'bd')
    for r in range(rows):
        z = z0 + r * step
        b(board, x0, x1, y, -0.05, z - 0.03, z, 'b')
        x = x0 + 0.05
        while x < x1 - 0.12:
            w, t, c = dice.uniform(*wide), dice.uniform(*tall), dice.choice(colors)
            for _ in range(dice.randint(1, 3)):
                if x + w < x1 - 0.03:
                    b(c, x, x + w * 0.88, y + 0.03, -0.1, z, z + min(t, step - 0.08), 'bd')
                x += w
            x += 0.02


def counter(x0, x1, face='walnut', top='white', y=-0.8, h=1.0, slats=True):
    b(face, x0, x1, y, y + 0.4, 0.17, h, 'bd')
    if slats:
        n = int((x1 - x0) / 0.12)
        for i in range(n):
            x = x0 + (i + 0.5) * (x1 - x0) / n
            b('dark', x - 0.012, x + 0.012, y - 0.004, y, 0.2, h - 0.03, 'bdulr')
    b(top, x0 - 0.05, x1 + 0.05, y - 0.06, y + 0.44, h, h + 0.05, 'b')


def table(x, y=-0.72, cloth=None, r=0.3, h=0.78):
    if cloth:
        lathe(cloth, [(r * 1.12, h - 0.32), (r, h - 0.02), (r, h)], (x, y, 0), 12, 0.1, 6)
    else:
        lathe('oak', [(r, h - 0.03), (r, h)], (x, y, 0), 12)
    pin('dark', 0.03, x, y, 0.17, h - 0.03, 5)
    pin('dark', 0.17, x, y, 0.17, 0.2, 8)


def chair(x, y=-0.6, seat='leather', turn=1):
    b(seat, x - 0.18, x + 0.18, y - 0.18, y + 0.18, 0.56, 0.63, '')
    b(seat, *sorted((x + turn * 0.15, x + turn * 0.2)), y - 0.17, y + 0.17, 0.63, 1.08, '')
    for sx in (-0.15, 0.15):
        for sy in (-0.15, 0.15):
            b('dark', x + sx - 0.015, x + sx + 0.015, y + sy - 0.015, y + sy + 0.015, 0.17, 0.56, 'du')


def stool(x, y=-0.98):
    lathe('leather', [(0.15, 0.74), (0.16, 0.8), (0.12, 0.83)], (x, y, 0), 10)
    pin('steel', 0.02, x, y, 0.17, 0.74, 5)
    pin('steel', 0.13, x, y, 0.17, 0.19, 8)


def cup(x, y, z, k=1.0, material='white'):
    lathe(material, [(0.032 * k, 0), (0.045 * k, 0.09 * k), (0.038 * k, 0.09 * k), (0.03 * k, 0.03 * k)], (x, y, z), 8, caps=False)


def plant(x, y, k=1.0, pot='white', leaf='fir'):
    lathe(pot, [(0.11 * k, 0), (0.16 * k, 0.28 * k)], (x, y, 0.15), 10)
    for i in range(7):
        a = i * 2.4
        tube(leaf, [(x, y, 0.15 + 0.26 * k), (x + math.cos(a) * 0.1 * k, y + math.sin(a) * 0.08 * k, 0.15 + 0.62 * k), (x + math.cos(a) * 0.26 * k, y + math.sin(a) * 0.18 * k, 0.15 + (0.66 + 0.04 * (i % 3)) * k)], (0.035 * k, 0.006), 4, 2)


def fir(x, y, k=1.0, pot='dark'):
    b(pot, x - 0.17 * k, x + 0.17 * k, y - 0.17 * k, y + 0.17 * k, 0.14, 0.14 + 0.34 * k, 'd')
    for i, (r, z) in enumerate(((0.27, 0.42), (0.22, 0.68), (0.15, 0.92))):
        lathe('fir', [(r * k, 0.14 + z * k), (r * 0.25 * k, 0.14 + (z + 0.34) * k)], (x, y, 0), 9, 0.2, 4)
        lathe('snow', [(r * 0.72 * k, 0.14 + (z + 0.12) * k), (r * 0.27 * k, 0.14 + (z + 0.35) * k)], (x, y, 0), 7)


def board(x, y, ink='glow_gold', body='МӘЗІР', turn=0.2):
    """штендер у входа"""
    start = len(PARTS)
    rbox('walnut', (0.56, 0.05, 0.92), (0, 0, 0.46), 0.01, rot=(-0.13, 0, 0))
    b('dark', -0.23, 0.23, -0.045, -0.03, 0.1, 0.86, 'b')
    words(ink, body, 0.13, (0, -0.05, 0.74), 0.4)
    for i in range(3):
        b('white', -0.17, 0.05 + 0.04 * (i % 2), -0.05, -0.045, 0.52 - i * 0.12, 0.54 - i * 0.12, 'b')
        b('white', 0.11, 0.18, -0.05, -0.045, 0.52 - i * 0.12, 0.54 - i * 0.12, 'b')
    for o in PARTS[start:]:
        move(o, (x, y, 0.02), (0, 0, turn))


def awning(x0, x1, one, two, out=0.75, z=2.95, n=None):
    """маркиза в полоску с фестонами и снегом по верху"""
    n = n or max(4, round((x1 - x0) / 0.32))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        m, y0, y1, mid = (one, two)[i % 2], -D - 0.06, -D - out, (a + c) / 2
        me = bpy.data.meshes.new('a')
        v = [(a, y0, z), (c, y0, z), (c, y1, z - 0.42), (a, y1, z - 0.42), (c, y1, z - 0.56), (mid + (c - a) * 0.25, y1, z - 0.62), (mid - (c - a) * 0.25, y1, z - 0.62), (a, y1, z - 0.56)]
        me.from_pydata(v, [], [(3, 2, 1, 0), (0, 1, 2, 3), (3, 7, 6, 5, 4, 2), (2, 4, 5, 6, 7, 3)])
        me.materials.append(MATS[m])
        o = bpy.data.objects.new('a', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)


def picture(x, z, w, h, c, y=-0.06):
    b('walnut', x - w / 2 - 0.03, x + w / 2 + 0.03, y - 0.03, y, z - h / 2 - 0.03, z + h / 2 + 0.03, 'b')
    b(c, x - w / 2, x + w / 2, y - 0.035, y - 0.03, z - h / 2, z + h / 2, 'bdulr')


def neon(material, pts, r=0.022, y=None):
    tube(material, [(x, y if y is not None else -D - 0.1, z) for x, z in pts], r, 5, 1)


def hang(sign, x=W / 2 + 0.02, z=2.55, tint='dark'):
    """круглая вывеска-флажок сбоку, её видно вдоль улицы"""
    b('dark', x - 0.02, x + 0.02, -D - 0.62, -D + 0.05, z + 0.36, z + 0.4, '')
    lathe(tint, [(0.3, -0.05), (0.32, 0), (0.3, 0.05)], (x, -D - 0.36, z), 20, rot=(0, math.pi / 2, 0))
    for s in (-1, 1):
        start = len(PARTS)
        sign()
        for o in PARTS[start:]:
            o.data.transform(Matrix.Translation((x + s * 0.06, -D - 0.36, z)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z'))


def cup_sign():
    lathe('glow_gold', [(0.06, -0.09), (0.12, 0.06), (0.1, 0.06)], (-0.02, 0, 0), 10)
    tube('glow_gold', [(0.09, 0, 0.03), (0.17, 0, 0.0), (0.08, 0, -0.06)], 0.014, 4, 3)
    for x in (-0.06, 0.02):
        tube('glow_gold', [(x, 0, 0.1), (x + 0.025, 0, 0.14), (x, 0, 0.18)], 0.01, 4, 2)


def bread(x, y, z, c='dim_brown', k=1.0):
    ball(c, 0.055 * k, (x, y, z), (1.4, 0.8, 0.7), 1)


def garland(z=2.86, y=None, n=13):
    y = -D - 0.12 if y is None else y
    pts = [(-W / 2 + 0.2 + i * (W - 0.4) / (n - 1), y, z - 0.1 * abs(math.sin(i * math.pi / 3))) for i in range(n)]
    tube('dark', pts, 0.006, 3, 1)
    for p in pts:
        ball('glow_warm', 0.028, (p[0], p[1], p[2] - 0.03), (1, 1, 1.2), 1)


def coffee():
    front('walnut', 'dark', 'КОФЕ', 'glow_gold', 'dim_cream', door=1, sill=0.42, lamps=4)
    for i in range(16):  # рейки по фризу
        b('oak', -2.5 + i * 0.325, -2.44 + i * 0.325, -D - 0.075, -D - 0.05, 3.72, 3.86, 'b')
    counter(-2.2, 0.75, 'walnut', 'cream')
    # кофемашина: корпус, две группы, холдеры, чашки сверху
    b('steel', -1.95, -1.25, -0.78, -0.42, 1.12, 1.52, 'b')
    b('dim_red', -1.93, -1.27, -0.79, -0.78, 1.4, 1.5, 'b')
    b('dark', -1.92, -1.28, -0.86, -0.78, 1.05, 1.1, '')
    for x in (-1.78, -1.44):
        pin('dark', 0.045, x, -0.84, 1.28, 1.36, 8)
        tube('dark', [(x, -0.84, 1.3), (x, -0.98, 1.27)], 0.014, 5, 1)
        cup(x, -0.84, 1.1, 0.9)
    for i in range(6):
        cup(-1.88 + i * 0.11, -0.6, 1.52)
    pin('dark', 0.06, -1.08, -0.62, 1.05, 1.3)  # кофемолка
    pin('pane_shop', 0.05, -1.08, -0.62, 1.3, 1.5, 8, 0.09)
    # витрина с выпечкой
    b('steel', -0.6, 0.6, -0.84, -0.44, 1.05, 1.09, '')
    sheet('pane_shop', -0.6, 0.6, -0.84, 1.09, 1.46)
    for z in (1.1, 1.28):
        b('steel', -0.58, 0.58, -0.78, -0.46, z - 0.012, z, 'b')
        for i in range(8):
            bread(-0.5 + i * 0.145, -0.68, z + 0.035, ('dim_brown', 'dim_sun', 'dim_pink', 'dim_brown')[(i + int(z * 10)) % 4])
    b('steel', -0.6, 0.6, -0.84, -0.44, 1.46, 1.49, '')
    # меловые доски с меню
    for x in (-1.75, -0.75, 0.25):
        b('walnut', x - 0.44, x + 0.44, -0.1, -0.05, 1.9, 2.62, 'b')
        b('dim_board', x - 0.4, x + 0.4, -0.11, -0.1, 1.94, 2.58, 'b')
        for k in range(5):
            b('dim_goods', x - 0.32, x + 0.02 + 0.06 * (k % 3), -0.114, -0.11, 2.44 - k * 0.1, 2.46 - k * 0.1, 'bdulr')
            b('dim_sun', x + 0.22, x + 0.32, -0.114, -0.11, 2.44 - k * 0.1, 2.46 - k * 0.1, 'bdulr')
    pendants((-1.8, -1.05, -0.3, 0.45), -0.72, 2.45)
    b('oak', -2.3, 0.85, -D + 0.12, -D + 0.42, 0.98, 1.03, '')  # стойка у окна
    for x in (-1.95, -1.2, -0.45, 0.3):
        stool(x, -D + 0.52)
    for x in (-1.6, 0.0):
        cup(x, -D + 0.27, 1.03, 1.1)
    awning(-2.36, 1.0, 'dark', 'cream')
    hang(cup_sign)
    board(1.05, -D - 0.62)
    fir(2.42, -D - 0.24, 0.9)
    plant(1.15, -0.4, 1.3, 'cream')


def cafe():
    dx = front('brick', 'walnut', 'ДӘМХАНА', 'glow_gold', 'dim_warm', door=0, sill=0.62, lamps=3, brick=True, bars=(2.3,))
    for s in (-1, 1):
        table(s * 1.45, -0.62, 'dim_goods')
        chair(s * 1.95, -0.6, 'leather', s)
        chair(s * 0.95, -0.6, 'leather', -s)
        cup(s * 1.45 - 0.12, -0.7, 0.79, 1.1)
        cup(s * 1.45 + 0.14, -0.66, 0.79, 1.1)
        lathe('dim_red', [(0.06, 0), (0.09, 0.06), (0.05, 0.13), (0.02, 0.16)], (s * 1.45, -0.55, 0.79), 10)  # чайник
        for e in (0.78, 2.2):  # занавески
            lathe('dim_red', [(0.09, 1.5), (0.045, 1.72), (0.1, 2.28)], (s * e, -D + 0.24, 0), 8, 0.25, 4)
        picture(s * 1.45, 1.95, 0.8, 0.5, 'dim_green' if s > 0 else 'dim_blue')
        fir(s * 2.3, -D - 0.26, 0.85, 'walnut')
    pendants((-1.45, 1.45), -0.62, 2.2, 'dim_sun')
    counter(-0.55, 0.55, 'oak', 'cream', -0.5)
    lathe('dim_sun', [(0.07, 1.05), (0.06, 1.1), (0.13, 1.2), (0.13, 1.4), (0.07, 1.48), (0.02, 1.56)], (0, -0.35, 0), 12)  # самовар
    garland()
    board(0.95, -D - 0.6, turn=-0.2)


def restaurant():
    front('cream', 'plum', 'МЕЙРАМХАНА', 'glow_gold', 'dim_wine', 'walnut', door=0, sill=0.5, trim='walnut', lamps=2)
    for s in (-1, 1):
        lathe('stone', [(0.17, 0.14), (0.17, 0.3), (0.11, 0.38), (0.1, 2.7), (0.17, 2.86), (0.18, 2.94)], (s * 0.78, -D - 0.14, 0), 12)
        table(s * 1.5, -0.68, 'dim_goods', 0.34)
        chair(s * 2.05, -0.62, 'dim_wine', s)
        chair(s * 0.98, -0.62, 'dim_wine', -s)
        for e in (-0.13, 0.13):  # бокалы
            lathe('white', [(0.035, 0), (0.008, 0.02), (0.008, 0.1), (0.04, 0.15), (0.032, 0.21)], (s * 1.5 + e, -0.78, 0.78), 8, caps=False)
        pin('dim_goods', 0.018, s * 1.5, -0.62, 0.78, 0.96, 6)
        ball('glow_warm', 0.022, (s * 1.5, -0.62, 0.99), (1, 1, 1.7), 1)
        for e in (0.74, 2.24):  # тяжёлые шторы
            lathe('dim_wine', [(0.13, 0.6), (0.06, 1.4), (0.15, 2.88)], (s * e, -D + 0.26, 0), 10, 0.25, 5)
        picture(s * 1.5, 1.85, 0.7, 0.9, 'dim_warm')
        # люстра
        lathe('glow_gold', [(0.24, 2.36), (0.26, 2.39), (0.24, 2.42)], (s * 1.5, -0.6, 0), 14, caps=False)
        for k in range(6):
            ball('glow_warm', 0.03, (s * 1.5 + math.cos(k * 1.05) * 0.25, -0.6 + math.sin(k * 1.05) * 0.25, 2.45), (1, 1, 1.5), 1)
        b('dark', s * 1.5 - 0.008, s * 1.5 + 0.008, -0.61, -0.59, 2.4, 2.92, 'bdu')
        fir(s * 2.35, -D - 0.24, 0.95, 'stone')
    b('dim_red', -0.6, 0.6, -D - 0.42, -D + 0.06, 0.141, 0.155, 'bd')  # дорожка
    b('plum', -0.85, 0.85, -D - 0.75, -D, 2.98, 3.03, '')


def fastfood():
    front('graphite', 'orange', 'ДОНЕР · БУРГЕР', 'glow_word', 'dim_goods', 'concrete', door=-1, sill=0.9, trim='dark')
    counter(-0.9, 2.3, 'dim_red', 'steel', -0.72, 1.0, False)
    for i, c in enumerate(('dim_sun', 'dim_red', 'dim_sun', 'dim_red')):  # световое меню
        x = -0.55 + i * 0.75
        b('dark', x - 0.35, x + 0.35, -0.14, -0.05, 2.08, 2.66, 'b')
        b(c, x - 0.32, x + 0.32, -0.15, -0.14, 2.11, 2.63, 'b')
        ball('dim_brown', 0.13, (x - 0.12, -0.15, 2.42), (1, 0.2, 0.55), 1)  # бургер на картинке
        b('dim_green', x - 0.26, x + 0.02, -0.18, -0.15, 2.32, 2.35, 'b')
        ball('dim_brown', 0.12, (x - 0.12, -0.15, 2.28), (1, 0.2, 0.35), 1)
        for k in range(3):
            b('white', x + 0.06, x + 0.27, -0.155, -0.15, 2.48 - k * 0.11, 2.51 - k * 0.11, 'bdulr')
    for x in (1.35, 1.95):  # два вертела с мясом
        b('steel', x - 0.24, x + 0.24, -0.3, -0.24, 1.05, 1.95, 'b')
        b('glow_red', x - 0.14, x + 0.14, -0.31, -0.3, 1.2, 1.85, 'b')
        lathe('dim_brown', [(0.05, 1.12), (0.11, 1.2), (0.17, 1.55), (0.19, 1.78), (0.08, 1.86)], (x, -0.5, 0), 12, 0.08, 6)
        pin('steel', 0.012, x, -0.5, 1.05, 1.98, 5)
    b('dark', -0.7, -0.35, -0.6, -0.4, 1.05, 1.36, 'b')
    for x in (0.1, 0.35, 0.6):  # соусы
        lathe('dim_red' if x < 0.3 else 'dim_sun', [(0.035, 0), (0.035, 0.14), (0.01, 0.2)], (x, -0.62, 1.05), 8)
    b('dim_sun', -W / 2 + 0.1, W / 2 - 0.1, -D - 0.12, -D - 0.04, 3.7, 3.74, 'b')
    awning(-0.95, 2.36, 'red', 'white')
    b('steel', -0.6, 2.2, -D - 0.32, -D + 0.02, 0.96, 1.0, '')  # полка для еды навынос
    board(-2.3, -D - 0.6, body='ДОНЕР', turn=0.15)


def lounge():
    front('dark', 'dark', 'ЛАУНЖ-БАР', 'glow_pink', 'dim_night', 'dark', door=1, sill=0.4, trim='dark')
    neon('glow_pink', [(-2.45, 3.02), (-2.45, 3.74), (2.45, 3.74), (2.45, 3.02), (-2.45, 3.02)], 0.016, -D - 0.13)
    counter(-2.2, 0.4, 'dim_night', 'walnut', -0.62)
    b('glow_pink', -2.2, 0.4, -0.64, -0.625, 0.2, 0.225, '')
    dice = random.Random(4)
    for r in range(3):  # бутылки на светящихся полках
        z = 1.35 + r * 0.42
        b('glow_blue' if r % 2 else 'glow_pink', -2.2, 0.4, -0.24, -0.05, z - 0.02, z, 'b')
        for i in range(15):
            lathe(dice.choice(GOODS), [(0.032, 0), (0.032, 0.17), (0.012, 0.22), (0.012, 0.28)], (-2.1 + i * 0.17, -0.15, z), 6)
    for x in (-1.8, -1.1, -0.4):
        stool(x)
    pendants((-1.6, -0.8, 0.0), -0.75, 2.4, 'walnut')
    b('leather', 0.6, 1.1, -0.5, -0.1, 0.17, 0.6, 'b')
    b('leather', 0.6, 1.1, -0.2, -0.06, 0.6, 1.1, 'b')
    fir(-2.3, -D - 0.25, 0.9)


def karaoke():
    front('navy', 'plum', 'КАРАОКЕ', 'glow_pink', 'dim_night', 'dark', door=0, sill=0.45, trim='dark')
    for s in (-1, 1):  # микрофон и нота из неона в окнах
        b('dim_screen', s * 1.5 - 0.6, s * 1.5 + 0.6, -0.1, -0.05, 1.5, 2.25, 'b')
        for k in range(2):
            b('white', s * 1.5 - 0.4, s * 1.5 + 0.4 - 0.2 * k, -0.105, -0.1, 1.68 - k * 0.1, 1.72 - k * 0.1, 'bdulr')
        b('dim_wine', s * 1.5 - 0.7, s * 1.5 + 0.7, -0.6, -0.12, 0.17, 0.62, 'b')
        b('dim_wine', s * 1.5 - 0.7, s * 1.5 + 0.7, -0.26, -0.1, 0.62, 1.06, 'b')
        table(s * 1.5, -0.9, None, 0.22, 0.6)
    lathe('glow_pink', [(0.02, 1.5), (0.05, 1.52), (0.08, 1.95), (0.15, 1.98), (0.17, 2.1), (0.12, 2.24), (0.02, 2.28)], (-2.05, -D + 0.18, 0), 10)
    neon('glow_blue', [(1.95, 1.6), (1.95, 2.2), (2.2, 2.28), (2.2, 1.72)], 0.02, -D + 0.18)
    for x in (1.87, 2.12):
        ball('glow_blue', 0.08, (x, -D + 0.18, 1.6 if x < 2 else 1.72), (1, 0.4, 0.8), 1)
    ball('steel', 0.2, (0, -0.55, 2.5), (1, 1, 1), 2)  # зеркальный шар
    garland()


def beauty():
    front('cream', 'pink', 'СҰЛУЛЫҚ САЛОНЫ', 'glow_word', 'dim_cream', 'cream', door=1, sill=0.4)
    for x in (-1.75, -0.65, 0.45):  # зеркала с лампочками и кресла мастеров
        b('white', x - 0.42, x + 0.42, -0.09, -0.05, 1.1, 2.3, 'b')
        b('dim_cool', x - 0.34, x + 0.34, -0.1, -0.09, 1.18, 2.22, 'b')
        for k in range(5):
            for s in (-1, 1):
                ball('glow_warm', 0.03, (x + s * 0.38, -0.11, 1.25 + k * 0.23), (1, 1, 1), 1)
        b('white', x - 0.42, x + 0.42, -0.34, -0.05, 0.9, 0.95, 'b')
        for k, c in enumerate(('dim_pink', 'dim_goods', 'dim_blue')):
            pin(c, 0.025, x - 0.28 + k * 0.1, -0.24, 0.95, 1.1 + 0.03 * k, 6)
        pin('steel', 0.03, x, -0.78, 0.17, 0.55, 6)
        pin('steel', 0.2, x, -0.78, 0.17, 0.2, 10)
        rbox('dim_pink', (0.46, 0.44, 0.13), (x, -0.78, 0.6), 0.04)
        rbox('dim_pink', (0.44, 0.1, 0.52), (x, -0.98, 0.94), 0.04)
    pendants((-1.2, -0.1), -0.55, 2.5, 'dim_pink')
    plant(1.1, -0.4, 1.4)
    awning(1.1, 2.4, 'pink', 'white', 0.7)


def gym():
    front('graphite', 'dark', 'ФИТНЕС', 'glow_gold', 'dim_cool', 'dark', door=0, sill=0.3, trim='dark')
    for s in (-1, 1):  # беговые дорожки у окна
        x = s * 1.55
        b('dark', x - 0.3, x + 0.3, -1.0, -0.15, 0.2, 0.32, '')
        b('steel', x - 0.35, x - 0.3, -1.0, -0.15, 0.2, 0.36, '')
        b('steel', x + 0.3, x + 0.35, -1.0, -0.15, 0.2, 0.36, '')
        for e in (-0.32, 0.32):
            tube('steel', [(x + e, -0.25, 0.3), (x + e, -0.2, 1.3), (x + e, -0.55, 1.2)], 0.022, 5, 2)
        b('dark', x - 0.3, x + 0.3, -0.26, -0.2, 1.22, 1.5, '')
        b('dim_screen', x - 0.22, x + 0.22, -0.27, -0.26, 1.28, 1.45, 'b')
        b('glow_gold', x - 0.8, x + 0.8, -0.06, -0.05, 2.3, 2.34, 'b')
    for r in range(3):  # гантели
        b('steel', -0.55, 0.55, -0.4, -0.1, 0.45 + r * 0.38, 0.48 + r * 0.38, 'b')
        for i in range(4):
            x = -0.41 + i * 0.27
            tube('steel', [(x - 0.06, -0.25, 0.55 + r * 0.38), (x + 0.06, -0.25, 0.55 + r * 0.38)], 0.012, 5, 1)
            for e in (-0.07, 0.07):
                lathe('dark', [(0.055, -0.025), (0.055, 0.025)], (x + e, -0.25, 0.55 + r * 0.38), 8, rot=(0, math.pi / 2, 0))


def grocery():
    front('white', 'red', 'АЗЫҚ-ТҮЛІК', 'glow_word', 'dim_cool', 'concrete', door=0, sill=0.55)
    shelf(-2.3, -0.75, 5, 0.5, 0.46, 3)
    shelf(0.75, 2.3, 5, 0.5, 0.46, 9)
    b('dim_blue', -0.5, 0.5, -0.4, -0.05, 0.17, 2.4, 'b')  # холодильник с напитками
    b('dim_cool', -0.45, 0.45, -0.41, -0.4, 0.4, 2.1, 'b')
    for r in range(4):
        for i in range(7):
            lathe(GOODS[(i + r) % 5], [(0.045, 0), (0.045, 0.2), (0.018, 0.26), (0.018, 0.3)], (-0.38 + i * 0.125, -0.46, 0.45 + r * 0.42), 6)
    for i, c in enumerate(('dim_red', 'dim_sun', 'dim_green')):  # ящики у входа
        x = 1.05 + i * 0.6
        b('oak', x - 0.27, x + 0.27, -D - 0.4, -D - 0.04, 0.42, 0.64, 'd')
        b('oak', x - 0.24, x + 0.24, -D - 0.36, -D - 0.06, 0.14, 0.42, 'd')
        for k in range(8):
            ball(c, 0.06, (x - 0.19 + (k % 4) * 0.125, -D - 0.3 + (k // 4) * 0.13, 0.66), (1, 1, 0.9), 1)
    awning(-2.4, 2.4, 'red', 'white', 0.7)


def clothes():
    front('graphite', 'graphite', 'КИІМ', 'glow_word', 'dim_cream', 'oak', door=1, sill=0.22)
    for x, coat, legs in ((-1.9, 'dim_red', 'dark'), (-1.15, 'dim_sun', 'dim_blue'), (-0.4, 'dim_blue', 'dim_brown')):  # манекены
        for s in (-1, 1):
            tube(legs, [(x + s * 0.07, -0.72, 0.3), (x + s * 0.08, -0.72, 1.0)], 0.06, 6, 1)
            tube(coat, [(x + s * 0.17, -0.72, 1.5), (x + s * 0.27, -0.74, 1.25), (x + s * 0.24, -0.8, 0.98)], 0.045, 6, 2)
        lathe(coat, [(0.2, 0.82), (0.16, 1.12), (0.19, 1.42), (0.13, 1.56), (0.05, 1.6)], (x, -0.72, 0), 12)
        lathe('cream', [(0.04, 1.58), (0.045, 1.66), (0.09, 1.74), (0.095, 1.82), (0.05, 1.9)], (x, -0.72, 0), 10)
        pin('white', 0.28, x, -0.72, 0.17, 0.3, 14)
    tube('steel', [(-2.2, -0.25, 1.85), (0.8, -0.25, 1.85)], 0.015, 5, 1)
    for i in range(22):  # вешалки
        b(GOODS[i * 3 % 7], -2.1 + i * 0.13, -2.04 + i * 0.13, -0.42, -0.1, 1.1 + 0.08 * (i % 3), 1.8, 'b')
    pendants((-1.5, -0.6), -0.95, 2.6)


def flowers():
    front('fir', 'fir', 'ГҮЛДЕР', 'glow_pink', 'dim_cream', 'oak', door=0, sill=0.35, trim='white')
    dice = random.Random(7)

    def bunch(x, y, z, k=1.0):
        c = dice.choice(('dim_red', 'dim_pink', 'dim_sun', 'dim_goods'))
        lathe('steel', [(0.07 * k, 0), (0.1 * k, 0.24 * k)], (x, y, z), 8)
        for i in range(8):
            a, r = i * 2.4, 0.045 * math.sqrt(i) * k
            ball(c, 0.05 * k, (x + math.cos(a) * r, y + math.sin(a) * r, z + (0.48 - 0.02 * i) * k), (1, 1, 0.8), 1)
        lathe('fir', [(0.05 * k, 0.2 * k), (0.13 * k, 0.4 * k)], (x, y, z), 7)

    for s in (-1, 1):
        for r in range(3):  # ступеньки с вёдрами цветов
            b('oak', s * 1.55 - 0.75, s * 1.55 + 0.75, -0.95 + r * 0.28, -0.05, 0.17, 0.42 + r * 0.32, 'bd')
            for i in range(4):
                bunch(s * 1.55 - 0.56 + i * 0.37, -0.82 + r * 0.28, 0.42 + r * 0.32)
        for i in range(2):
            bunch(s * (1.3 + i * 0.55), -D - 0.24, 0.14, 1.15)
    garland()
    awning(-0.8, 0.8, 'pink', 'white', 0.7)


def electronics():
    front('graphite', 'navy', 'ТЕХНИКА', 'glow_word', 'dim_cool', 'white', door=1, sill=0.3)
    for i in range(3):  # телевизоры
        x = -1.85 + i * 1.05
        for z, h in ((1.25, 0.56), (1.95, 0.56)):
            b('dark', x - 0.48, x + 0.48, -0.12, -0.05, z, z + h, 'b')
            b('dim_screen', x - 0.45, x + 0.45, -0.125, -0.12, z + 0.03, z + h - 0.03, 'b')
            b(GOODS[(i * 2 + int(z)) % 4], x - 0.45, x + 0.45, -0.13, -0.125, z + 0.03, z + 0.2, 'b')
    for x in (-1.6, 0.1):  # столы с телефонами и ноутбуками
        b('white', x - 0.65, x + 0.65, -1.02, -0.5, 0.82, 0.88, '')
        for e in (-0.6, 0.6):
            b('oak', x + e - 0.03, x + e + 0.03, -1.0, -0.52, 0.17, 0.82, 'du')
        for k in range(3):
            b('steel', x - 0.5 + k * 0.4, x - 0.26 + k * 0.4, -0.9, -0.74, 0.88, 0.895, 'd')
            b('dim_screen', x - 0.5 + k * 0.4, x - 0.26 + k * 0.4, -0.74, -0.73, 0.89, 1.06, '')


def hardware():
    front('sun', 'orange', 'ҚҰРЫЛЫС ЗАТТАРЫ', 'glow_word', 'dim_cream', 'concrete', door=0, sill=0.5)
    shelf(-2.3, -0.75, 4, 0.55, 0.52, 5, (0.2, 0.3), (0.16, 0.24), ['dim_goods', 'dim_sun', 'dim_red', 'dim_blue'], 'steel')
    for i in range(5):  # инструмент на стене
        x = 0.95 + i * 0.3
        b('walnut', x - 0.015, x + 0.015, -0.09, -0.05, 1.3, 1.8, 'b')
        b('steel', x - 0.09, x + 0.09, -0.11, -0.05, 1.8, 1.92 + 0.05 * (i % 2), 'b')
    for s in (-1, 1):  # стремянка
        tube('steel', [(1.6 + s * 0.22, -0.9, 0.17), (1.6 + s * 0.14, -0.55, 2.0)], 0.02, 4, 1)
    for k in range(5):
        b('steel', 1.4, 1.8, -0.86 + k * 0.065, -0.78 + k * 0.065, 0.45 + k * 0.33, 0.48 + k * 0.33, '')
    for i in range(3):
        for k in range(3 - i):
            pin(('white', 'dim_blue', 'dim_red')[(i + k) % 3], 0.13, 0.8 + k * 0.29 + i * 0.14, -D - 0.22, 0.14 + i * 0.27, 0.4 + i * 0.27, 10)


def books():
    front('walnut', 'blue', 'КІТАП', 'glow_gold', 'dim_warm', 'oak', door=0, sill=0.5, trim='walnut', lamps=3)
    for s in (-1, 1):
        shelf(min(s * 0.75, s * 2.3), max(s * 0.75, s * 2.3), 5, 0.5, 0.45, 11 + s, (0.22, 0.34), (0.03, 0.06), board='walnut')
        b('oak', s * 1.5 - 0.6, s * 1.5 + 0.6, -1.0, -0.6, 0.17, 0.66, 'd')
        for i in range(4):  # новинки в витрине
            rbox(GOODS[(i * 2 + s) % 7], (0.2, 0.03, 0.29), (s * 1.5 - 0.42 + i * 0.28, -0.84, 0.82), 0, rot=(-0.25, 0, 0))
    pendants((-1.5, 1.5), -0.7, 2.45, 'dim_sun')


def parts():
    front('graphite', 'graphite', 'АВТОБӨЛШЕК', 'glow_word', 'dim_cool', 'concrete', door=1, sill=0.5)
    shelf(-0.55, 0.95, 4, 0.55, 0.52, 21, (0.18, 0.32), (0.1, 0.18), ['dim_blue', 'dim_red', 'dim_goods', 'dim_sun'], 'steel')
    for r in range(3):  # колёса на стене
        for i in range(2):
            x, z = -1.95 + i * 0.75, 0.55 + r * 0.76
            lathe('dark', [(0.2, -0.09), (0.33, -0.1), (0.35, 0), (0.33, 0.1), (0.2, 0.09)], (x, -0.24, z), 16, rot=(math.pi / 2, 0, 0), caps=False)
            lathe('steel', [(0.21, 0.0), (0.21, 0.07)], (x, -0.24, z), 12, rot=(math.pi / 2, 0, 0))
            for k in range(5):
                a = k * 1.257
                rbox('dark', (0.05, 0.02, 0.12), (x + math.cos(a) * 0.12, -0.32, z + math.sin(a) * 0.12), 0, rot=(0, math.pi / 2 - a, 0))
    for i in range(4):  # шины у входа
        lathe('dark', [(0.2, 0), (0.32, 0.02), (0.34, 0.1), (0.32, 0.18), (0.2, 0.2)], (-2.2, -D - 0.36, 0.14 + i * 0.2), 14)


def office(clad, band, body, ink='glow_word', back='dim_cream', extra=None):
    """приёмная: стойка, вывеска на стене, кресла для ожидания"""
    front(clad, band, body, ink, back, 'white', door=1, sill=0.4)
    rbox('white', (1.7, 0.5, 0.95), (-1.2, -0.55, 0.65), 0.05, 2)
    b(band, -2.05, -0.35, -0.815, -0.8, 0.45, 0.55, 'b')
    b('oak', -2.1, -0.3, -0.85, -0.28, 1.12, 1.17, '')
    b('dark', -1.6, -1.2, -0.52, -0.48, 1.22, 1.5, '')
    b('steel', -1.42, -1.38, -0.54, -0.46, 1.17, 1.24, '')
    for x in (0.2, 0.8):
        rbox(band, (0.5, 0.46, 0.14), (x, -0.42, 0.55), 0.04)
        rbox(band, (0.5, 0.12, 0.5), (x, -0.2, 0.84), 0.04)
        for e in (-0.2, 0.2):
            b('steel', x + e - 0.015, x + e + 0.015, -0.6, -0.24, 0.17, 0.48, 'du')
    pendants((-1.7, -0.7), -0.6, 2.55, 'white')
    plant(1.2, -0.35, 1.2)
    if extra:
        extra()


def pharmacy():
    front('white', 'green', 'ДӘРІХАНА', 'glow_word', 'dim_cool', 'white', door=1, sill=0.45)
    shelf(-2.3, 0.75, 5, 0.95, 0.36, 31, (0.1, 0.22), (0.06, 0.13), ['dim_goods', 'dim_goods', 'dim_green', 'dim_blue', 'dim_red'], 'white', -0.3)
    counter(-2.2, 0.6, 'white', 'dim_green', -0.8, 0.95, False)
    cross('glow_cross', -0.8, -0.82, 0.6, 0.36)
    for x in (-1.9, -1.6, 0.2, 0.4):
        b('dim_goods', x, x + 0.13, -0.72, -0.6, 1.0, 1.2, 'd')
    b('metal', 2.62, 2.66, -D - 0.62, -D + 0.05, 2.5, 2.54, '')  # крест-флажок
    b('glow_cross', 2.59, 2.69, -D - 0.7, -D - 0.1, 2.05, 2.25, '')
    b('glow_cross', 2.59, 2.69, -D - 0.5, -D - 0.3, 1.85, 2.45, '')


def tooth():
    lathe('glow_word', [(0.05, -0.3), (0.1, -0.1), (0.24, 0.05), (0.26, 0.2), (0.16, 0.28), (0.02, 0.24)], (-0.05, -0.12, 2.05), 10)
    lathe('glow_word', [(0.04, -0.3), (0.1, -0.1), (0.2, 0.05)], (0.12, -0.12, 2.05), 8)


def dentist():
    office('white', 'teal', 'ТІС ЕМХАНАСЫ', back='dim_cool', extra=tooth)


def tubes():
    for i in range(6):
        pin(GOODS[i], 0.025, -0.35 + i * 0.09, -0.6, 1.17, 1.36, 6)
    lathe('dim_blue', [(0.02, 2.3), (0.03, 2.1), (0.16, 1.8), (0.02, 1.78)], (0.5, -0.12, 0), 10)


def lab():
    office('white', 'sky', 'ЗЕРТХАНА', back='dim_cool', extra=tubes)


def atm():
    rbox('blue', (0.66, 0.4, 1.75), (1.0, -D - 0.02, 1.02), 0.05)  # банкомат у двери
    b('dim_screen', 0.8, 1.2, -D - 0.235, -D - 0.22, 1.3, 1.58, 'b')
    b('steel', 0.8, 1.2, -D - 0.3, -D - 0.22, 1.02, 1.06, '')
    b('dark', 0.86, 1.14, -D - 0.235, -D - 0.22, 0.78, 0.9, 'b')


def bank():
    office('stone', 'blue', 'БАНК', back='dim_cream', extra=atm)


def branch(clad, band, body, ink, back, tint, seat):
    """отделение банка с улицы: сплошное стекло, стойка с менеджерами, очередь на экране, банкоматы"""
    front(clad, band, body, ink, back, 'white', door=0, sill=0.16, trim='graphite')
    for x in (-1.65, 1.65):
        rbox('white', (1.15, 0.5, 0.06), (x, -0.7, 0.92), 0.02)
        rbox(tint, (1.05, 0.06, 0.72), (x, -0.9, 0.54), 0.02)
        b('dark', x - 0.2, x + 0.2, -0.62, -0.59, 1.0, 1.26, '')
        for e in (-0.3, 0.3):
            rbox(seat, (0.42, 0.4, 0.08), (x + e, -1.12, 0.6), 0.03)
            rbox(seat, (0.42, 0.06, 0.4), (x + e, -1.3, 0.84), 0.03)
        lathe(tint, [(0.2, 2.2), (0.17, 2.36), (0.05, 2.46)], (x, -0.7, 0), 14, caps=False)
        b('dark', x - 0.006, x + 0.006, -0.706, -0.694, 2.44, 2.92, 'bdu')
        ball('glow_warm', 0.07, (x, -0.7, 2.24), (1, 1, 1), 1)
    b(tint, -2.3, 2.3, -0.1, -0.05, 0.17, 2.6, 'b')
    b('dark', -0.46, 0.46, -0.16, -0.1, 1.55, 2.12, '')
    b('dim_screen' if tint == 'dim_blue' else 'dim_goods', -0.42, 0.42, -0.165, -0.16, 1.59, 2.08, 'b')
    for k in range(3):
        b(tint, -0.34, 0.34 - 0.2 * (k % 2), -0.17, -0.165, 1.7 + k * 0.12, 1.75 + k * 0.12, 'b')
    for x in (-2.1, 2.1):  # банкоматы у входа
        rbox(tint, (0.5, 0.34, 1.6), (x, -D - 0.2, 0.94), 0.04)
        b('dim_screen', x - 0.17, x + 0.17, -D - 0.385, -D - 0.37, 1.2, 1.46, 'b')
        b('steel', x - 0.18, x + 0.18, -D - 0.44, -D - 0.37, 0.98, 1.02, '')
        b('dark', x - 0.13, x + 0.13, -D - 0.385, -D - 0.37, 0.72, 0.84, 'b')


def kaspi():
    branch('white', 'red', 'КАСПИЙ', 'glow_word', 'dim_goods', 'dim_red', 'dim_red')


def freedom():
    branch('graphite', 'graphite', 'Freedom', 'glow_leaf', 'dim_cool', 'dim_green', 'dim_goods')


def paper():
    for i in range(9):  # жалюзи и папки
        b('cream', -2.3 + i * 0.14, -2.21 + i * 0.14, -D + 0.18, -D + 0.2, 1.75, 2.88, '')
    shelf(-0.1, 1.0, 2, 1.45, 0.42, 41, (0.28, 0.32), (0.06, 0.08), ['dim_blue', 'dim_red', 'dim_green', 'dim_goods'], 'walnut')


def notary():
    office('walnut', 'brown', 'НОТАРИУС', 'glow_gold', 'dim_warm', paper)


def courses():
    front('white', 'sky', 'ОҚУ ОРТАЛЫҒЫ', 'glow_word', 'dim_cream', 'oak', door=1, sill=0.5)
    b('oak', -2.1, 0.5, -0.09, -0.05, 1.25, 2.35, 'b')
    b('dim_green', -2.03, 0.43, -0.1, -0.09, 1.32, 2.28, 'b')
    words('glow_word', 'Aa Әә 1 2 3', 0.32, (-0.8, -0.11, 1.85), 1.9)
    for x in (-1.7, -0.8, 0.1):
        b('oak', x - 0.33, x + 0.33, -1.0, -0.62, 0.72, 0.76, '')
        for e in (-0.28, 0.28):
            b('steel', x + e - 0.015, x + e + 0.015, -0.95, -0.66, 0.17, 0.72, 'du')
        b(GOODS[int(x * 10) % 4], x - 0.2, x + 0.04, -0.92, -0.72, 0.76, 0.79, 'd')
        chair(x, -0.42, 'dim_blue', 1)
    ball('dim_blue', 0.14, (0.75, -0.5, 1.2), (1, 1, 1), 2)  # глобус
    pin('walnut', 0.02, 0.75, -0.5, 0.95, 1.08, 6)
    b('oak', 0.55, 0.95, -0.7, -0.3, 0.17, 0.95, 'd')


def laundry():
    front('white', 'sky', 'КІР ЖУУ', 'glow_word', 'dim_cool', 'white', door=1, sill=0.35)
    for r in range(2):  # машины в два ряда
        for i in range(4):
            x, z = -1.95 + i * 0.75, 0.2 + r * 0.92
            b('white', x - 0.35, x + 0.35, -0.7, -0.05, z, z + 0.88, 'bd')
            lathe('steel', [(0.24, 0), (0.26, 0.03), (0.2, 0.05)], (x, -0.7, z + 0.4), 16, rot=(math.pi / 2, 0, 0), caps=False)
            lathe('dim_blue', [(0.2, 0.01), (0.2, 0.02)], (x, -0.7, z + 0.4), 12, rot=(math.pi / 2, 0, 0))
            b('dim_screen', x + 0.08, x + 0.28, -0.71, -0.7, z + 0.74, z + 0.82, 'b')
    b('oak', -2.0, 0.6, -1.05, -0.85, 0.5, 0.55, '')


def vet():
    front('green', 'green', 'ВЕТЕМХАНА', 'glow_word', 'dim_cream', 'white', door=1, sill=0.5, trim='white')
    shelf(-2.3, -0.6, 4, 0.55, 0.5, 51, (0.22, 0.36), (0.18, 0.26), board='white')
    counter(-0.35, 0.8, 'white', 'dim_green', -0.7, 0.95, False)
    for x, k in ((-1.6, 1.0), (0.2, 0.72)):  # собака и кошка у стекла
        z = 0.56 if k == 1 else 1.0
        y = -0.95 if k == 1 else -0.55
        c = 'dim_brown' if k == 1 else 'dim_sun'
        lathe(c, [(0.13 * k, 0), (0.15 * k, 0.1 * k), (0.08 * k, 0.36 * k)], (x, y, z), 10)
        ball(c, 0.11 * k, (x, y - 0.04 * k, z + 0.45 * k), (1, 1.1, 0.95), 2)
        ball(c, 0.05 * k, (x, y - 0.15 * k, z + 0.42 * k), (1, 1.3, 0.8), 1)
        ball('dark', 0.018 * k, (x, y - 0.21 * k, z + 0.44 * k), (1, 1, 1), 1)
        for s in (-1, 1):
            lathe(c, [(0.035 * k, 0), (0.004, 0.11 * k)], (x + s * 0.07 * k, y, z + 0.52 * k), 5)
            tube(c, [(x + s * 0.06 * k, y - 0.08 * k, z + 0.28 * k), (x + s * 0.06 * k, y - 0.12 * k, z)], 0.028 * k, 5, 1)
    b('oak', -2.2, -0.7, -1.08, -0.7, 0.17, 0.56, 'd')
    cross('glow_cross', 0.3, -0.1, 2.1, 0.5)


def games():
    front('plum', 'navy', 'БОУЛИНГ · БИЛЬЯРД', 'glow_blue', 'dim_night', 'dark', door=0, sill=0.4, trim='dark')
    for i, (x, y) in enumerate(((-1.5, -0.9), (-1.7, -0.65), (-1.3, -0.65), (-1.9, -0.4), (-1.5, -0.4), (-1.1, -0.4))):  # кегли
        lathe('dim_goods', [(0.05, 0), (0.1, 0.18), (0.09, 0.3), (0.04, 0.48), (0.055, 0.58), (0.02, 0.66)], (x, y, 0.18), 10)
        lathe('dim_red', [(0.044, 0.44), (0.044, 0.49)], (x, y, 0.18), 10, caps=False)
    ball('dim_blue', 0.16, (-0.85, -0.95, 0.33), (1, 1, 1), 2)
    b('walnut', 0.8, 2.25, -0.95, -0.25, 0.7, 0.92, '')  # бильярдный стол
    b('dim_green', 0.88, 2.17, -0.88, -0.32, 0.92, 0.93, 'bd')
    for x in (0.9, 2.15):
        pin('walnut', 0.06, x, -0.85, 0.17, 0.7, 8, 0.08)
    for i in range(7):
        ball(GOODS[i], 0.045, (1.2 + (i % 4) * 0.16, -0.75 + (i // 4) * 0.2, 0.975), (1, 1, 1), 1)
    pendants((1.2, 1.85), -0.6, 2.0, 'dim_green')
    neon('glow_blue', [(-1.9, 1.7), (-1.5, 2.4), (-1.1, 1.7), (-1.9, 1.7)], 0.02, -0.1)


def furniture():
    front('oak', 'walnut', 'ЖИҺАЗ', 'glow_gold', 'dim_cream', 'oak', door=1, sill=0.25, trim='walnut')
    rbox('dim_blue', (1.7, 0.62, 0.3), (-1.2, -0.55, 0.42), 0.07, 2)  # диван
    rbox('dim_blue', (1.7, 0.2, 0.55), (-1.2, -0.28, 0.76), 0.07, 2)
    for x in (-2.0, -0.4):
        rbox('dim_blue', (0.2, 0.62, 0.5), (x, -0.55, 0.5), 0.07, 2)
    for x, c in ((-1.65, 'dim_sun'), (-0.8, 'dim_goods')):
        rbox(c, (0.32, 0.12, 0.3), (x, -0.44, 0.74), 0.05, 2, rot=(-0.3, 0, 0.1))
    pin('dark', 0.015, 0.25, -0.35, 0.17, 1.6, 5)  # торшер
    pin('dark', 0.15, 0.25, -0.35, 0.17, 0.2, 10)
    lathe('glow_warm', [(0.2, 1.55), (0.13, 1.85)], (0.25, -0.35, 0), 12, caps=False)
    table(-1.2, -1.0, None, 0.26, 0.42)
    b('walnut', 0.55, 1.15, -0.45, -0.05, 0.17, 0.9, 'b')  # комод
    for k in range(3):
        b('oak', 0.58, 1.12, -0.46, -0.45, 0.22 + k * 0.23, 0.41 + k * 0.23, 'b')
    picture(-1.2, 1.8, 1.1, 0.6, 'dim_green')
    pendants((-1.2,), -0.6, 2.45, 'dim_sun')


for name, make in dict(pharmacy=pharmacy, dentist=dentist, lab=lab, bank=bank, kaspi=kaspi, freedom=freedom, cafe=cafe, coffee=coffee, restaurant=restaurant, fastfood=fastfood, lounge=lounge, karaoke=karaoke, beauty=beauty, gym=gym, grocery=grocery,
                       clothes=clothes, flowers=flowers, electronics=electronics, hardware=hardware, books=books, parts=parts, courses=courses, notary=notary, laundry=laundry, vet=vet, games=games, furniture=furniture).items():
    make()
    bpy.context.view_layer.update()
    big = []  # для дали и слабых телефонов: без чашек, книг и бутылок
    for o in PARTS:
        if max(o.dimensions) > 0.5 and len(o.data.polygons) < 420:
            twin = o.copy()
            twin.data = o.data.copy()
            bpy.context.collection.objects.link(twin)
            big.append(twin)
    finish(f'shop_{name}', rays=16, reach=0.9, strength=0.55)
    PARTS.extend(big)
    finish(f'shop_{name}_far', rays=8, reach=0.9, strength=0.55)

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT, OUT.stat().st_size // 1024, 'КБ')
