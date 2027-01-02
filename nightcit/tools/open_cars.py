"""Разметка открытых моделей машин для build_open.py: какой материал автора каким материалом игры становится.
length — длина настоящей машины, м; turn — поворот носом в −y; names — материал (или его начало) → материал игры, None или правило
(c — середина грани, t — цвет и блеск, o — деталь); zones — место в лампе: какой материал в коробке (|x|, y, z) каким становится (turn — поворотник своей стороны, * — любой, кроме краски и стёкол);
badges — где лежат знаки марок и надписи; cap — знак на ступице; blank — гладкая накладка вместо знака; lathe — шину точим заново; alloy — диск из build_cars; plates — высота номеров спереди и сзади."""
import math

from mathutils import Matrix

import kruzak_face
import medik_face
import sonat_face
import trio_face
import trista_face

R90, R180, RX = Matrix.Rotation(math.pi / 2, 4, 'Z'), Matrix.Rotation(math.pi, 4, 'Z'), Matrix.Rotation(-math.pi / 2, 4, 'X')
L90 = Matrix.Rotation(-math.pi / 2, 4, 'Z')
SIDE = lambda c: 'indicator_l' if c.x > 0 else 'indicator_r'
turn = lambda o, c, t: SIDE(c)
F = lambda x0, z0, x1, z1: ((x0, -3.5, z0), (x1, -0.9, z1))  # место на носу и на корме
B = lambda x0, z0, x1, z1: ((x0, 0.9, z0), (x1, 3.5, z1))
low = lambda z, a='under', b='plastic': lambda o, c, t: a if c.z < z else b


def lamp(o, c, t):
    """Фонарь с картинкой: жёлтое — поворотник, красное — стоп, светлое — задний ход или фара."""
    r, g, b = t[:3]
    if r > 0.35 and g < r * 0.45:
        return 'taillight'
    if r > 0.5 and b < r * 0.5:
        return SIDE(c)
    return 'headlight' if c.y < 0 else 'reverse_light'


def tint(hub, rim, axles, low=0.42, lamps=None):
    """Сводные модели: материал записан в цвете и блеске вершин."""
    def rule(o, c, t):
        if o.startswith('wheel'):
            return 'tyre' if math.hypot(c.z - hub, min(abs(c.y - y) for y in axles) if axles else 0) > rim else 'rim_dark' if t[0] < 0.2 and t[5] < 0.5 else 'rim'
        r, g, b, a, rough, metal, glow, paint = t
        got = lamps(c, t) if lamps else None
        if got:
            return got
        if a < 0.5:
            return 'car_glass'
        if paint > 0.5:
            return 'paint'
        if r > 0.35 and g < r * 0.5 and b < r * 0.5:
            return 'taillight' if c.y > 0 else 'under'
        if r > 0.5 and b < r * 0.5:
            return SIDE(c) if abs(c.x) > 0.4 else 'chrome'
        if glow > 0.2:
            return 'headlight' if c.y < 0 else 'reverse_light'
        if metal > 0.5:
            return 'chrome'
        inside = abs(c.x) < 0.68 and -1.0 < c.y < 1.5 and c.z > 0.34
        if inside:
            return 'leather' if r > 0.3 else 'cabin'
        return 'under' if c.z < low else 'plastic' if r < 0.4 else 'satin'
    return rule


def lit(o, c, t):
    """Белые лампы седана: спереди фары, в фонарях — задний ход, в зеркалах — поворотник, под стеклом — стоп-сигнал."""
    return 'headlight' if c.y < -1.5 else SIDE(c) if c.y < 0 else 'taillight' if c.z > 1 else 'reverse_light'


LEXUS = {'paint': 'paint', 'trim': lambda o, c, t: 'under' if c.z < 0.3 else 'gloss' if c.z > 0.6 else 'plastic', 'glass_clear': lambda o, c, t: None if abs(c.x) < 0.1 or abs(c.y) < 1.7 else 'lens', 'chrome': lambda o, c, t: None if abs(c.x) < 0.1 and abs(c.y) > 2.3 else 'chrome', 'light_head': lit, 'light_tail': 'taillight', 'light_amber': turn,
         'glass': 'car_glass', 'rim': 'rim', 'tire': 'tyre', 'brake_disc': 'disc', 'caliper': 'rim_dark', 'inner': low(0.34, 'under', 'leather')}
CARS = {
    # скорая: фургон без колёс и марок (автор и ссылка — в README), полосы и маяк — medik_face.py
    'medik': dict(file='sprinter.glb', length=5.91, lift=0.243, turn=R180, hubs=(0.83, -1.95, 1.72, 0.358), plates=(0.52, 0.62), restyle=medik_face.restyle, alloy=(0, 0, 0), alloy_more=dict(extra=medik_face.steel), flow=9000,
                  names={'paint': 'paint', 'rubber': lambda o, c, t: 'under' if c.z < 0.3 else 'plastic', 'alloy': 'gloss', 'smoke': 'lens', 'red': 'taillight', 'shade': 'car_glass', 'glass': 'car_glass', 'mirror': 'mirror', 'ice': 'headlight',
                         'warm': lambda o, c, t: SIDE(c) if c.z > 0.93 else 'chrome', 'amber': turn, 'silver': lambda o, c, t: 'chrome' if c.y < 0 else 'reverse_light', 'chrome': 'chrome', 'black': 'gloss'}),
    'dvadtsatka': dict(weld=0.003, flow=11000, badges=[F(0, 0.6, 0.07, 0.7), B(0.3, 0.85, 0.7, 0.93)], zones=[('taillight', B(0.64, 0.7, 0.9, 0.9), 'turn'), ('*', B(0.29, 0.765, 0.395, 0.85), 'reverse_light'), ('chrome', F(0.44, 0.63, 0.58, 0.74), 'headlight')], lathe=True, file='c20.glb', length=4.76, turn=RX, plates=(0.5, 0.77), names={
        'carpaint': 'paint', 'black': low(0.36, 'under', 'cabin'), 'tire': 'tyre', 'windowglass': 'car_glass', 'material': 'rim', 'chrome': 'chrome', 'clearglass': 'lens', 'brakedisk': 'disc',
        'redglass': 'taillight', 'mattemetal': 'satin', 'Material__': None, 'orangeglass': turn, 'mirror': 'mirror'}),
    'sorokovka': dict(whole=True, stitch=0.004, blank=[(-1, 0.755, 0.075, 0.055, 'chrome')], cap=0.07, badges=[F(0, 0.6, 0.15, 0.85), B(0, 0.95, 0.12, 1.12), B(0.4, 0.97, 0.8, 1.08)], zones=[('*', F(0.775, 0.69, 0.9, 0.85), 'turn'), ('*', B(0.42, 0.82, 0.555, 0.95), 'reverse_light'), ('*', B(0.565, 0.85, 0.82, 0.95), 'turn')], lathe=True, file='c40.npz', length=4.82, turn=R180, plates=(0.45, 0.88), names={
        'Matte__FF808040': 'paint', 'grey__spec': 'cabin', 'black__spec': low(0.4), 'mesh1': 'under', 'glass__spec': 'car_glass', 'Matte__FF999999': 'chrome', 'Matte__FF0A0A0A__env_6_spec_': 'gloss',
        'Matte__FF0A0A0A__env_6_spec': 'plastic', 'plastick__spec': 'cabin', 'Matte__FF0A0A0A': 'tyre', 'hongse': 'taillight', 'Material.005': 'gloss', 'plastic_black2__spec_': 'gloss', 'plastic_black2': 'plastic',
        'Matte__FF8F8F8F': 'rim', 'Matte__FF252525': 'under', 'nomres': None, 'Matte__FF0D0D0D': 'rim_dark', 'Matte__FFAEAEAE': 'rim', 'fls__spec': 'headlight', 'interior__spec': 'satin',
        'vehiclelights128__spec_F': 'headlight', 'vehiclelights128': None, 'Material.00': 'plastic'}),
    'kobalt': dict(lathe=True, blank=[(-1, 0.7, 0.085, 0.035, 'gloss')], cap=0.04, badges=[F(0, 0.6, 0.2, 0.8), B(0, 0.8, 0.14, 1), B(0.3, 0.74, 0.55, 0.9)], zones=[('chrome satin headlight reverse_light', B(0.56, 0.845, 0.8, 0.93), 'turn'), ('chrome satin headlight reverse_light', B(0.56, 0.77, 0.8, 0.845), 'reverse_light'), ('*', B(0.63, 0.925, 0.755, 0.985), 'taillight'), ('*', B(0.595, 0.72, 0.745, 0.775), 'taillight'), ('*', F(0.52, 0.59, 0.6, 0.665), 'turn')], file='cobalt.glb', length=4.479, turn=L90, plates=(0.42, 0.87), names={'car': tint(0.32, 0.225, (-1.39, 1.33)), 'glass': 'car_glass'}),
    'nexia': dict(lathe=True, badges=[F(0, 0.55, 0.1, 0.72), B(0.3, 0.93, 0.7, 1.05), B(0, 0.92, 0.05, 1.0)], zones=[('headlight', F(0.6, 0.5, 0.9, 0.8), 'turn'), ('headlight', F(0.2, 0.5, 0.4, 0.8), 'chrome'), ('taillight', B(0.49, 0.82, 0.66, 0.885), 'turn'), ('taillight', B(0.3, 0.7, 0.58, 0.79), 'reverse_light')], file='nexia.glb', length=4.516, turn=L90, plates=(0.4, 0.83), names={'car': tint(0.3, 0.19, (-1.31, 1.18)), 'glass': 'car_glass'}),
    'matiz': dict(badges=[F(0, 0.62, 0.1, 0.72), B(0.25, 0.88, 0.6, 0.98), B(0, 0.88, 0.06, 0.95)], zones=[('cabin', ((0, -0.9, 1.33), (0.62, 1.4, 1.7)), 'paint'), ('*', F(0.33, 0.54, 0.42, 0.63), 'turn'), ('taillight', B(0.4, 0.81, 0.8, 0.86), 'turn'), ('taillight', B(0.4, 0.7, 0.8, 0.785), 'reverse_light')], file='matiz.glb', length=3.495, turn=L90, plates=(0.4, 0.75), names={'car': tint(0.275, 0.18, (-1.1, 1.25)), 'glass': 'car_glass'}),
    'onix': dict(blank=[(-1, 0.665, 0.085, 0.026, 'chrome')], cap=0.04, badges=[F(0, 0.62, 0.14, 0.76), B(0, 0.9, 0.14, 1.05), B(0.28, 0.65, 0.6, 0.76)], zones=[('taillight', B(0.3, 0.8, 0.55, 0.935), 'turn'), ('*', B(0.49, 0.52, 0.72, 0.58), 'reverse_light')], file='onix/scene.gltf', length=4.474, turn=R180, plates=(0.5, 0.52), names={
        'primary': 'paint', 'instance_0.0': low(0.34, 'under', 'cabin'), 'onix_90_8.0': 'car_glass', 'wheel.013': 'rim', 'wheel.009': 'rim', 'wheel.005': 'rim', 'wheel.1': 'rim', 'wheel.010': 'tyre', 'wheel.014': 'tyre',
        'wheel.2': 'tyre', 'wheel.006': 'tyre', 'glass': 'lens', 'onix_90_4.0': 'satin', 'onix_90_1.0': 'headlight', 'onix_90_1.2': 'satin', 'group_1.1': 'chrome', 'onix_90_1.3': turn, 'onix_90_2.0': 'plastic', 'wheel.': 'rim_dark',
        'group_5.0': None, 'frontbump': None, 'right_rear_light': 'taillight', 'right_front_light': 'headlight', 'group_6.0': 'cabin', 'onix_90_21.1': 'headlight', 'onix_90_4.1': None, 'material_0': None, 'instance_2.2': None}),
    'bestik': dict(cap=0.05, badges=[F(0, 0.72, 0.12, 0.84), B(0, 0.98, 0.14, 1.06)], file='optima/optima.glb', length=4.905, turn=Matrix(), plates=(0.42, 0.55), names={
        **{f'o{i}.': m for m, ids in {
            'paint': '34 36 42 80 112 120', 'gloss': '26 38 70 72 74 76 78 104 122 130', 'plastic': '84 94 96 114', 'under': '28', 'chrome': '40 30 32 124 118 116', 'satin': '92 98 102',
            'car_glass': '134 136 138 140 142 144 146 148 150 152', 'lens': '44 46', 'headlight': '100', 'taillight': '56 58 60 62 64 66 68 106', 'reverse_light': '50 54',
            'rim': '4 18', 'tyre': '16 24', 'rim_dark': '6 20', 'disc': '8 22', 'cabin': '160'}.items() for i in ids.split()},
        'o48.': turn, 'o52.': turn, 'o126.': turn, 'o128.': turn, 'o132.': turn,
        **{f'o{i}.': None for i in (10, 12, 14, 82, 86, 88, 90, 108, 110, 154, 158)}}),
    'sonat': dict(cap=0.05, badges=[F(0, 0.72, 0.12, 0.84), B(0, 0.98, 0.14, 1.06)], file='optima/optima.glb', length=4.905, turn=Matrix(), plates=(0.468, 0.56), restyle=sonat_face.restyle, alloy=(5, 0.17, 0.021, 0.262), names={
        **{f'o{i}.': m for m, ids in {
            'paint': '34 36 42 120', 'gloss': '26 70 72 74 76 78 104 122 130', 'under': '28', 'chrome': '40 30 32 124 118 92', 'satin': '102',
            'car_glass': '134 136 138 140 142 144 146 148 150 152', 'old': '44 46 48 50 52 54 56 58 60 62 64 66 68 80 112 114 116 84 94 96 98 100 106', 'tyre': '16 24', 'rim': '4 18', 'cabin': '160'}.items() for i in ids.split()},
        'o38.': lambda o, c, t: 'paint' if c.y < 1.0 else 'gloss', 'o126.': turn, 'o128.': turn, 'o132.': turn,
        **{f'o{i}.': None for i in (6, 8, 10, 12, 14, 20, 22, 82, 86, 88, 90, 108, 110, 154, 158)}}),
    'malibu': dict(cap=0.045, badges=[F(0, 0.5, 0.13, 0.65), B(0, 0.84, 0.13, 0.96), B(0.25, 0.9, 0.62, 0.99), ((0.8, -1.6, 0.55), (1.1, -0.3, 0.95))], zones=[('chrome satin', B(0.58, 0.7, 0.85, 0.92), 'turn'), ('chrome satin', B(0.3, 0.7, 0.58, 0.9), 'reverse_light')], file='malibu/scene.gltf', length=4.933, turn=Matrix(), plates=(0.45, 0.8), names={
        'malibu_blackmetal': low(0.4, 'under', 'gloss'), 'malibuleather': 'cabin', 'malibupaint': 'paint', 'malibuglass': 'car_glass', 'malibutyre': 'tyre', 'white': 'rim', 'malibuchrome': 'chrome', 'malibured': 'taillight',
        'tled': 'taillight', 'material': 'headlight', 'malibu_rim': 'satin', 'malibuorange': turn}),
    'akcent': dict(lathe=True, cap=0.045, badges=[F(0, 0.55, 0.12, 0.75), B(0, 0.8, 0.1, 0.92)], zones=[('taillight', B(0.4, 0.775, 0.645, 0.885), 'reverse_light'), ('taillight', B(0.645, 0.775, 0.9, 0.885), 'turn')], file='accent/scene.gltf', length=4.235, turn=Matrix(), plates=(0.48, 0.78), names={
        'Total': low(0.34, 'under', 'cabin'), 'Kuzov': 'paint', 'material_0': lambda o, c, t: 'tyre' if abs(c.x) > 0.6 and c.z < 0.61 and min(abs(c.y + 1.3), abs(c.y - 1.12)) < 0.31 else 'plastic', 'Steklo': 'car_glass',
        'Plastik': 'plastic', 'Metal': 'rim_dark', 'Kolpak': 'rim', 'Stops': 'taillight', 'Fara': lamp, 'steklo_fary': 'lens', 'Hrom_fary': 'chrome', 'Refleno': turn, 'Gos_nomer': None, 'Hrom': 'chrome', 'Povorotnik': turn}),
    'korolla': dict(lathe=True, alloy=(5, 0.14, 0.019, 0.255), badges=[F(0, 0.55, 0.14, 0.85), B(0, 0.95, 0.12, 1.12), B(0.35, 0.95, 0.75, 1.06)], zones=[('chrome', F(0.5, 0.66, 0.605, 0.8), 'headlight'), ('chrome', F(0.62, 0.67, 0.77, 0.84), 'headlight'), ('reverse_light', B(0.6, 0.8, 0.9, 1), 'turn'), ('paint', F(0.11, 0.66, 0.41, 0.735), 'chrome')], file='corolla/scene.gltf', length=4.62, turn=Matrix(), plates=(0.42, 0.78), names={
        'main_paint': lambda o, c, t: 'chrome' if 'frontlights' in o else 'cabin' if 'dashboard' in o else 'paint', 'dark_plastic_grainy': 'cabin', 'invisible_dark': 'under', 'Material.004': 'car_glass', 'carpet': 'under', 'leather': 'leather', 'seat_fabric': 'leather', 'plastic1': 'plastic', 'fabric_high': 'cabin',
        'Material.013': 'rim', 'Material.011': 'tyre', 'tyre_side': 'tyre', 'car_plastic': 'cabin', 'belts': 'cabin', 'klosz': 'lens', 'M_dashboard': 'cabin', 'M_Steering_wheel': 'cabin', 'Material.008': None, 'Material.005': 'taillight',
        'Material.010': None, 'Material.003': 'reverse_light', 'miror': 'mirror', 'speaker': None, 'screen': None, 'Material.014': turn, 'Material.0': None, 'smal_screen': None}),
    **{kind: dict(cap=0.07, file='lc200/scene.gltf', turn=Matrix(), **more, names={
        'Black_plastic_PL': lambda o, c, t: 'cabin' if abs(c.x) < 0.64 and -0.7 < c.y < -0.45 and 0.9 < c.z < 1.34 else 'paint', 'BrownInterior': 'leather_tan', 'Metallic_1': 'car_glass', 'Tire': 'tyre', 'Metallic_0': 'rim', 'GrayInterior': 'cabin',
        'Metal_Black_Dixon': 'paint', 'BlackMatt': 'plastic', 'Regular': 'cabin', 'Black_gem': 'cabin', 'Glass.001': 'lens', 'Brake_Disc': 'disc', 'WhiteInterior': 'cabin', 'BrakeCaliper': None, 'RedChrome': 'taillight', 'RedGlass': 'red_glass',
        'WoodPanel': 'cabin', 'Rust': None, 'Metallic': 'satin', 'Glass_Without': None, 'Signal': turn, 'Chrome2': 'rim', 'material': lambda o, c, t: 'headlight' if c.y < 0 else 'reverse_light', 'BrakeLight': 'taillight', 'Screen': 'cabin',
        'Black_and': 'rim', 'HeadlightGlass': 'headlight', 'Headlight': 'headlight', 'Taillight': 'reverse_light'}) for kind, more in {
        'kruzak': dict(restyle=kruzak_face.restyle, plate_y=-2.349, badges=[F(0, 0.8, 0.2, 1.12), B(0, 1.0, 0.15, 1.28)], zones=[('paint', ((-0.445, -3, 0.79), (0.445, -2.1, 1.125)), 'chrome'), ('paint', ((0.5, -3, 0.97), (0.9, -1.95, 1.095)), 'gloss'), ('paint', ((-1.2, -3, 0), (1.2, 3, 0.4)), 'under'), ('paint', B(0.5, 1.02, 0.755, 1.06), 'reverse_light'), *kruzak_face.CUT], length=4.95, plates=(0.62, 0.98)),
        'tulpar': dict(late=True, restyle=trista_face.restyle, alloy=(6, 0.19, 0.022, 0.255), badges=[B(0, 1.0, 0.15, 1.28)], zones=[('paint', ((0.45, -1.3, 1.868), (0.85, 2.2, 2.05)), 'satin'), *trista_face.CUT], length=4.985, plates=(0.52, 0.96))}.items()},
    'lexa': dict(badges=[F(0, 0.5, 0.11, 0.72), B(0, 0.88, 0.1, 1.02), B(0.2, 0.62, 0.66, 0.765), ((0.8, -1.5, 0.45), (1.0, -0.2, 0.95))], file='es350.glb', inner=('es300h.glb', 'interior', (0.985, 1, 0.985), (0, 0, 0)), length=4.975, turn=R180, plates=(0.47, 0.73), behind=([(0, -2.2), (0.45, -2.16), (0.66, -2.02)], 0.2, 0.74), blank=[(-1, 0.635, 0.085, 0.055, 'gloss')], names={**LEXUS}),
    'jetpis': dict(late=True, restyle=trio_face.camry, alloy=(10, 0.07, 0.0085, 0.262), badges=[B(0, 0.86, 0.13, 1.04), ((0.8, -1.5, 0.45), (1.0, -0.2, 0.95))], file='es350.glb', inner=('es300h.glb', 'interior', (0.985, 1, 0.985), (0, 0, 0)), tall=(0.78, 1.055),
                   length=4.885, turn=R180, plates=(0.44, 0.765), zones=trio_face.cut(-1.83, 1.9, 0.788, 0.923), names={**LEXUS}),
    'sonata': dict(twin=True, late=True, restyle=trio_face.sonata, alloy=(5, 0.17, 0.021, 0.262), badges=[B(0, 0.86, 0.13, 1.04), ((0.8, -1.5, 0.45), (1.0, -0.2, 0.95))], file='accord.glb', inner=('es300h.glb', 'interior', (0.97, 1, 0.985), (0, 0, 0)),
                   length=4.91, turn=R180, plates=(0.42, 0.7), zones=[('car_glass', ((-0.65, 1.05, 1.02), (0.65, 2.05, 1.5)), None), ('gloss plastic', ((-0.56, 0.95, 1.3), (0.56, 1.17, 1.5)), None), *trio_face.cut(-1.8, 1.9, 0.788, 0.948, -0.035)], names={**LEXUS}),
    'semerka': dict(badges=[F(0, 0.75, 0.08, 0.9), B(0, 0.88, 0.08, 1.03)], zones=[('headlight', F(0.77, 0.63, 0.84, 0.76), 'turn'), ('taillight', B(0.62, 0.86, 0.9, 0.915), 'turn'), ('taillight', B(0.43, 0.79, 0.59, 0.84), 'reverse_light'), ('satin', F(0.51, 0.62, 0.79, 0.74), 'headlight')], file='f01/scene.gltf', length=5.21, turn=R90, plates=(0.5, 0.82), names={
        'Body_Color': 'paint', 'M_0136': low(0.42, 'under', 'plastic'), 'Interior_1': 'leather_tan', 'Leather_1': 'leather_tan', 'Carpet': 'under', 'Translucent_Glass': lambda o, c, t: 'lens' if c.y < -2 and c.z < 0.8 else 'car_glass', 'Mold': 'tyre',
        'M_0131': lambda o, c, t: 'rim' if abs(c.x) > 0.66 and c.z < 0.7 else 'satin', 'Leather_3': 'cabin', 'M_0137': 'gloss', 'M_0132': 'satin', 'Chrome_02': 'chrome', 'Interior_2': 'cabin', 'M_0133': 'gloss', 'Wood': 'cabin', 'Interior_3': 'cabin',
        'Taillight': 'taillight', 'M_0135': 'gloss', 'BM7L': 'cabin', 'Metal_Steel': None, 'Leather_2': 'cabin', 'Grill': 'gloss', 'M_0093': 'mirror', 'LCD': 'cabin', 'M_0134': 'rim_dark', 'Gar': 'satin', 'M_0130': lambda o, c, t: 'headlight' if c.y < 0 else 'chrome',
        'Translucent_Angel': 'headlight', 'Rear_Fog': 'chrome', 'material': None, 'Headlights_1': 'satin', 'M_0021': 'taillight', 'BMW': None}),
    'ikspyat': dict(blank=[(-1, 0.965, 0.036, 0.026, 'paint')], badges=[F(0, 0.9, 0.08, 1.02), B(0, 0.98, 0.08, 1.12), B(0.35, 0.95, 0.75, 1.1), ((0.8, -1.6, 0.6), (1.1, -0.3, 0.9))], zones=[('chrome satin headlight gloss', F(0.71, 0.77, 0.82, 0.9), 'turn'), ('reverse_light', B(0.63, 0.9, 0.9, 1.2), 'turn'), ('chrome', F(0.44, 0.77, 0.55, 0.88), 'headlight'), ('chrome', F(0.59, 0.77, 0.7, 0.88), 'headlight')], file='x5.glb', length=4.667, turn=Matrix(), plates=(0.56, 0.95), names={
        'paint': 'paint', 'black_ext': 'plastic', 'fabric': 'leather', 'black_downj': 'under', 'metal_3': 'under', 'glass_light': 'lens', 'glass': 'car_glass', 'CAR_rim': 'rim', 'CAR_tyre': 'tyre', 'material': 'cabin', 'motor': None,
        'CAR_diskbrake': 'disc', 'CAR_': None, 'chrome_ao': 'chrome', 'yellow': None, 'red_lights': 'taillight', 'rear_light_glass': 'lens', 'black_light': 'gloss', 'chrome_lights': 'chrome', 'Front': None, 'license': None, 'fara_pered': lamp,
        'mirror': 'mirror', 'pribors2': 'cabin', 'grey_cluster': 'cabin', 'logo_1': None, 'Material_': None, 'WHITE': None, 'plastic': 'cabin', 'Needles': None, 'gauge': None}),
    'tseshka': dict(cap=0.02, button=0.088, zones=[('*', B(0.5, 0.855, 0.75, 0.9), 'turn'), ('*', B(0.45, 0.79, 0.75, 0.835), 'reverse_light'), ('chrome', F(0.61, 0.705, 0.73, 0.76), 'turn'), ('chrome', F(0.44, 0.59, 0.54, 0.71), 'headlight'), ('chrome', F(0.58, 0.59, 0.72, 0.7), 'headlight'), ('lens', ((0.85, -1.2, 0.93), (1.05, -0.3, 1.0)), 'turn')], lathe=True, file='w203.glb', length=4.53, turn=RX, plates=(0.47, 0.86), names={
        'carpaint': 'paint', 'black': low(0.36, 'under', 'cabin'), 'windowglass': 'car_glass', 'tire': 'tyre', 'material': 'rim', 'chrome': 'chrome', 'clearglass': 'lens', 'redglass': 'taillight', 'Material__': None, 'mirror': 'mirror', 'orangeglass': turn}),
    'eshka': dict(cap=0.045, badges=[F(0, 0.5, 0.14, 0.78), F(0, 0.79, 0.06, 0.85), B(0, 0.9, 0.09, 1.05)], zones=[('reverse_light', B(0.64, 0.6, 0.95, 0.9), 'turn'), ('chrome satin headlight', F(0.7, 0.735, 0.88, 0.82), 'turn')], file='w212.glb', length=4.88, turn=R180, plates=(0.45, 0.85), names={
        'mat_body': 'paint', 'mat_salon': 'cabin', 'mat_bottom': 'under', 'mat_leather': 'leather', 'mat_plastic': 'plastic', 'mat_wheels': 'rim', 'mat_chrome': 'chrome', 'mat_tires': 'tyre', 'mat_glass': 'car_glass', 'mat_brakes': 'disc',
        'mat_rubber': 'plastic', 'mat_lights_glass2': 'taillight', 'mat_lights_glass': 'lens', 'mat_lights': lamp}),
    'oktasha': dict(blank=[(-1, 0.746, 0.036, 0.034, 'chrome'), (1, 0.945, 0.046, 0.046, 'chrome')], badges=[B(0.35, 0.94, 0.75, 1.05), B(0.33, 0.9, 0.48, 1.0)], zones=[('chrome', F(0.55, 0.59, 0.685, 0.73), 'headlight'), ('chrome', F(0.69, 0.57, 0.8, 0.73), 'turn'), ('chrome satin', B(0.47, 0.86, 0.68, 0.95), 'turn'), ('chrome satin', B(0.47, 0.77, 0.68, 0.86), 'reverse_light')], file='octavia.glb', length=4.572, turn=Matrix(), plates=(0.45, 0.85), names={
        'black': low(0.4, 'under', 'cabin'), 'car_paint': 'paint', 'gum3': 'tyre', 'silver0': 'rim', 'glass': 'car_glass', 'door': 'cabin', 'chrome': 'chrome', 'red_l': 'taillight', 'r_glass': 'red_glass', 'logo0': None, 'gum2': 'rim_dark'}),
    'chetverka': dict(badges=[F(0, 0.55, 0.16, 0.72)], zones=[('chrome', F(0.655, 0.57, 0.85, 0.72), 'turn'), ('chrome', F(0.38, 0.59, 0.5, 0.7), 'headlight'), ('taillight red_glass', B(0.4, 0.795, 0.8, 0.84), 'turn')], file='a4.glb', length=4.479, turn=Matrix(), plates=(0.42, 0.78), names={
        'Car_Paint_-_All_Colors_-_Calip': None, 'Car_Paint': 'paint', 'Black_Diffuse': 'under', 'Metal_-_Chrome_-_Rough_0.2': 'under', 'Leather': 'cabin', 'Metal.001': 'rim', 'tire': 'tyre', 'Glass_ext': 'car_glass', 'brake-disc': 'disc',
        'Plastic_ext_matt': 'plastic', 'MetalStainless': 'under', 'Metal_-_Chrome': 'chrome', 'Plastic_ext_gloss': 'gloss', 'Alu_ext': 'chrome', 'headligth': None, 'Glass_-_Red_-_Rough': 'taillight', 'Glass_-_Red': 'red_glass', 'Glass_-_Clear_-_B': 'lens',
        'Glass_-_Clear': 'lens', 'Metal_-_Black': 'plastic', 'Metal-dark': None, 'Headlight_Metal': 'gloss', 'Headlamp': 'headlight', 'glass-white': 'reverse_light', 'Rubber': 'plastic'}),
    'rafik': dict(cap=0.045, badges=[F(0, 0.75, 0.14, 0.98), B(0, 1.05, 0.12, 1.19), B(0.4, 0.85, 0.7, 0.94)], zones=[('plastic satin chrome', B(0.45, 1.08, 0.64, 1.16), 'reverse_light'), ('plastic satin chrome', B(0.64, 1.07, 0.74, 1.16), 'turn'), ('plastic satin', F(0.57, 0.86, 0.77, 0.95), 'headlight')], file='rav4.glb', length=4.6, turn=L90, plates=(0.52, 0.9), prefix='2021_Toyota_RAV4_Adventure_', names={
        'Interior': 'cabin', 'UnderCarrier': 'under', 'Adventure_Rock': 'paint', 'Black1': 'plastic', 'BlackChrome': 'gloss', 'BlackTrims': 'plastic', 'Windows': 'car_glass', 'WindowsTrims': 'gloss', 'Tires': 'tyre', 'Grille1': 'plastic',
        'Grille2': 'under', 'lambert1': 'plastic', 'Rims1': 'rim_dark', 'Rims2': 'rim', 'WhiteRoof': 'paint', 'BrakeRotors': 'disc', 'Calipers': None, 'ChromeTrims': 'chrome', 'SilverSkid': 'satin', 'RedMain': 'taillight', 'Red1': 'taillight',
        'HeadLightsGlass': 'lens', 'RedBrakeLightsGlass': 'red_glass', 'DRLs': 'headlight', 'material': None, 'Material': None, 'BrakeLightsGlass': 'lens', 'Mirrors': 'mirror', 'Reflectors': 'taillight', 'OrangeSide': turn, 'DarkRed': 'taillight',
        'AdventureBadge': None}),
    'zhiga': dict(badges=[F(0, 0.6, 0.06, 0.73)], zones=[('chrome', F(0.37, 0.59, 0.57, 0.725), 'headlight')], file='lada/scene.gltf', length=4.145, turn=L90, plates=(0.42, 0.7), names={
        'Material.039': 'cabin', 'Material': 'paint', 'Black_Mat': low(0.36, 'under', 'cabin'), 'Bottom': 'under', 'Glass_2': 'mirror', 'Glass': 'car_glass', 'Door_Plating': 'cabin', 'INTERIOR': 'cabin', 'Disc_details': 'rim_dark', 'Disc': 'rim',
        'KAMA': 'tyre', 'Bumper_2': 'plastic', 'Bumper_1': 'chrome', 'Plastic': 'plastic', 'Grill': 'chrome', 'Mirror': 'plastic', 'Brakes': None, 'Body2': 'paint', 'Body': 'chrome', 'Radiator': 'under', 'F_Reflector': 'chrome', 'Rear_Glass': lamp,
        'Rear_Reflector': None, 'F_Glass_2': None, 'F_Glass': 'lens', 'F_Turn_S': turn, 'Lock': None, 'Rear_Ligts': None, 'Logo': None, 'Rep_Signal_1': turn, 'Rep_Signal_2': None, 'F_Lights': 'headlight'}),
}
