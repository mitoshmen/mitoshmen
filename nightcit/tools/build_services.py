"""Входы обычных зданий города: больница, ЦОН, полиция, пожарная часть, банк, аптека, кафе и другие. Запуск: python tools/build_services.py [выход.glb]
svc_* — крыльцо учреждения (9 м), shop_* — дверь с вывеской на первом этаже (4 м). Вид каждого — в списках ниже, где они стоят — tools/build_signs.py.
Слова общие, без имён и эмблем настоящих заведений."""
import math
import sys
from pathlib import Path

import bpy

from kit3d import MATS, PARTS, ball, finish, lathe, mat, rbox, tube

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
mat('glow_red', (255, 60, 50), 0.5)
mat('glow_pink', (255, 120, 190), 0.5)


def words(material, body, size, at, fit):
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
gates('sky', 2, 'АВТОЖУУ')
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
def shop(name, tint, body, ink='glow_word', sign=None):
    rbox('concrete', (2.3, 1.2, 0.16), (0, -0.6, 0.08), 0)
    rbox('graphite', (1.5, 0.12, 2.5), (0, -0.07, 1.4), 0)
    rbox('glass', (1.24, 0.06, 2.2), (0, -0.14, 1.36), 0)
    rbox('metal', (0.05, 0.08, 0.7), (0.42, -0.2, 1.3), 0)
    rbox(tint, (4.2, 0.2, 0.86), (0, -0.14, 3.2), 0.01)
    words(ink, body, 0.62, (0, -0.255, 3.17), 3.8)
    rbox(tint, (2.2, 1.05, 0.08), (0, -0.62, 2.72), 0, rot=(0.16, 0, 0))  # козырёк
    rbox('snow', (2.1, 0.95, 0.06), (0, -0.62, 2.79), 0, rot=(0.16, 0, 0))
    if sign:
        sign()
    finish(f'shop_{name}')


def side_cross():
    rbox('metal', (0.06, 0.5, 0.06), (2.4, -0.3, 3.2), 0)
    rbox('glow_cross', (0.1, 0.8, 0.27), (2.4, -0.75, 3.2), 0)
    rbox('glow_cross', (0.1, 0.27, 0.8), (2.4, -0.75, 3.2), 0)


def terrace():
    for x in (-1.7, 1.75):
        lathe('wood', [(0.36, 0.72), (0.36, 0.76), (0.02, 0.76)], (x, -0.9, 0), 10)
        tube('dark', [(x, -0.9, 0), (x, -0.9, 0.72)], 0.04, 5, 1)


shop('pharmacy', 'green', 'ДӘРІХАНА', sign=side_cross)
shop('dentist', 'teal', 'ТІС ЕМХАНАСЫ')
shop('lab', 'sky', 'ЗЕРТХАНА')
shop('bank', 'blue', 'БАНК', sign=lambda: rbox('graphite', (0.7, 0.3, 1.5), (1.6, -0.2, 0.9), 0.02))
shop('cafe', 'brown', 'ДӘМХАНА', 'glow_gold', terrace)
shop('coffee', 'dark', 'КОФЕ', 'glow_gold', terrace)
shop('restaurant', 'plum', 'МЕЙРАМХАНА', 'glow_gold')
shop('fastfood', 'orange', 'ДОНЕР · БУРГЕР')
shop('lounge', 'dark', 'ЛАУНЖ-БАР', 'glow_pink')
shop('karaoke', 'plum', 'КАРАОКЕ', 'glow_pink')
shop('beauty', 'pink', 'СҰЛУЛЫҚ САЛОНЫ')
shop('gym', 'graphite', 'ФИТНЕС', 'glow_gold')
shop('grocery', 'red', 'АЗЫҚ-ТҮЛІК')
shop('clothes', 'graphite', 'КИІМ')
shop('flowers', 'green', 'ГҮЛДЕР', 'glow_pink')
shop('electronics', 'navy', 'ТЕХНИКА')
shop('hardware', 'orange', 'ҚҰРЫЛЫС ЗАТТАРЫ')
shop('books', 'blue', 'КІТАП')
shop('parts', 'graphite', 'АВТОБӨЛШЕК')
shop('courses', 'sky', 'ОҚУ ОРТАЛЫҒЫ')
shop('notary', 'brown', 'НОТАРИУС', 'glow_gold')
shop('laundry', 'sky', 'КІР ЖУУ')
shop('vet', 'green', 'ВЕТЕМХАНА')
shop('games', 'plum', 'БОУЛИНГ · БИЛЬЯРД', 'glow_blue')
shop('furniture', 'wood', 'ЖИҺАЗ', 'glow_gold')

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True)
print('готово', OUT, OUT.stat().st_size // 1024, 'КБ')
