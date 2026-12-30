"""Другие города для tools/build_almaty.py: центр карты, здания отдельными моделями, жилые комплексы.
Запуск: python tools/build_almaty.py <папка с данными> astana | shymkent. Ключи зданий у городов не совпадают."""

TOWNS = {
    'astana': {
        'center': (51.1300, 71.4300),
        'LANDMARKS': {
            # левый берег: главная ось от Хан Шатыра до пирамиды
            'khan_shatyr': (51.13250, 71.40386), 'opera_astana': (51.13546, 71.41066), 'mosque_nur': (51.12667, 71.41557), 'transport_tower': (51.13136, 71.41651),
            'kazmedia': (51.13106, 71.42003), 'ktz': (51.13098, 71.42155), 'emerald': (51.13092, 71.42399), 'emerald_b': (51.13040, 71.42310), 'korme': (51.12855, 71.42035),
            'north_lights': (51.12833, 71.42213), 'keruen': (51.12778, 71.42530), 'natlib_astana': (51.12731, 71.42719), 'kmg_a': (51.13092, 71.41224), 'kmg_b': (51.13003, 71.41245),
            'ibc': (51.13414, 71.41295), 'rixos_astana': (51.13378, 71.42138), 'asia_park_astana': (51.12806, 71.41163), 'forte': (51.12637, 71.41850),
            'abu_dhabi': (51.12205, 71.42796), 'abu_dhabi_b': (51.12253, 71.42708), 'abu_dhabi_c': (51.12220, 71.42918),
            'talan': (51.12468, 71.43226), 'moskva_bc': (51.12458, 71.43455), 'spb_bc': (51.12446, 71.43613), 'etalon': (51.12389, 71.43593), 'mfa': (51.13161, 71.43210),
            'defence': (51.12490, 71.42824), 'arc_north': (51.12843, 71.43535), 'arc_south': (51.12659, 71.43556), 'ministries': (51.12941, 71.44126), 'ministries_b': (51.12407, 71.43925),
            'mazhilis': (51.12784, 71.44133), 'senate': (51.12756, 71.44192), 'government': (51.12541, 71.44073), 'supreme_court': (51.12953, 71.44400),
            'concert_hall': (51.12275, 71.44197), 'akorda': (51.12580, 71.44635), 'president_library': (51.11635, 71.44287), 'syganaq': (51.12050, 71.44095),
            'pyramid': (51.12312, 71.46346), 'independence': (51.12077, 71.47205), 'arts_university': (51.12278, 71.47290), 'national_museum': (51.11818, 71.46904),
            'hazret_sultan': (51.12545, 71.47214), 'pupils_palace': (51.13742, 71.46360), 'astana_mall': (51.14008, 71.46613),
            # EXPO и стадионы
            'expo_sphere': (51.08923, 71.41623), 'expo_c1': (51.09079, 71.41853), 'expo_c2': (51.08901, 71.41955), 'expo_c3': (51.08755, 71.41805), 'expo_c4': (51.08788, 71.41345),
            'congress': (51.09280, 71.42147), 'mega_silk_way': (51.08909, 71.40729), 'ballet': (51.09922, 71.41978), 'grand_mosque': (51.07291, 71.40967),
            'astana_arena': (51.10814, 71.40273), 'barys_arena': (51.10922, 71.39463), 'alau': (51.10471, 71.40515), 'velodrome': (51.11003, 71.40733),
            'athletics': (51.10333, 71.39383), 'wrestling': (51.11441, 71.40941), 'nazarbayev_uni': (51.09044, 71.39836),
            # север: цирк, старый центр
            'circus_astana': (51.14482, 71.41891), 'keruen_city': (51.14538, 71.41393), 'ailand': (51.14809, 71.41668), 'saryarka_mall': (51.13838, 71.41083),
            'triumph': (51.14043, 71.41506), 'military_museum': (51.15592, 71.43142), 'zhastar_palace': (51.17005, 71.42782), 'respublika': (51.16362, 71.42882),
            'artem': (51.17314, 71.43682), 'eurasia_mall': (51.14868, 71.47284), 'eurasia_mall_b': (51.14786, 71.47328), 'eurasia_mall_c': (51.14801, 71.47451), 'enu': (51.15782, 71.46778)},
        # этих в данных нет или контур — только подножие: круг, радиус в метрах
        'ROUND': {'baiterek': (51.12829, 71.43050, 9), 'kazakh_eli': (51.12365, 71.46763, 8)},
        'HOMES': {
            'highvill': 'Хайвил Астана', 'highvill_ishim': '^(ЖК )?Highvill (Ishim|GOLD)', 'seoul': '^BI City Seoul', 'tokyo': '^BI City Tokyo', 'viva_plaza': 'Viva Plaza',
            'expo_boulevard': '^EXPO Boulevard', 'promenade_expo': '^Promenade EXPO', 'triumfalny': 'Триумфальный', 'grandkomplex': 'Гра?н?дкомплекс|Грандкомплекс', 'infinity': '^Инфинити',
            'aqzam': '^Aqzam', 'sancy': 'Sancy', 'akbulak': 'Akbulak Riviera', 'expo_plaza': '^Expo Plaza', 'arena_towers': 'Arena Towers', 'evolution': '^Evolution-',
            'capital_park': '^Capital Park Sky', 'grand_astana': 'Гранд Астана Элит', 'french_quarter': 'Французский квар', 'italian_quarter': 'Итальянский квартал',
            'vivaldi': '^Vivaldi$', 'stolichny_astana': 'Столичный-1', 'zhagalau': '^Жагалау-3', 'expo_residence': '^EXPO Residence', 'vostok_astana': 'Премьер Палас'},
    },
    'shymkent': {
        'center': (42.3290, 69.5980),
        'LANDMARKS': {
            'shymkent_plaza': (42.31451, 69.58778), 'circus_shymkent': (42.32840, 69.58486), 'opera_shymkent': (42.31967, 69.57227), 'ice_shymkent': (42.32565, 69.59452),
            'khadisha': (42.32531, 69.59627), 'hotel_shymkent': (42.31908, 69.58209), 'mega_planet': (42.31936, 69.59596), 'tsum_shymkent': (42.31796, 69.59521),
            'assembly': (42.32655, 69.59041), 'auezov_uni': (42.32049, 69.59165), 'auezov_uni_b': (42.32123, 69.58987), 'tech_college': (42.32690, 69.59470),
            'philharmonic_shymkent': (42.31259, 69.60063), 'metallurg': (42.31393, 69.56462), 'korme_shymkent': (42.35685, 69.64384), 'dk_turkestan': (42.35819, 69.64438),
            'akimat_shymkent': (42.35750, 69.64241), 'akmeshit': (42.35151, 69.52929), 'seitzhan_mosque': (42.35589, 69.64914), 'ordabasy_mosque': (42.30893, 69.60140),
            'kolos': (42.30492, 69.57463), 'hyper_house': (42.34531, 69.61404), 'rahima': (42.35561, 69.63716), 'fantasy_world': (42.35396, 69.61392), 'stadium_shymkent': (42.33566, 69.59275),
            'ramada_shymkent': (42.34612, 69.61175), 'kazan_church': (42.31884, 69.60543), 'press_museum': (42.32884, 69.59253)},
        'ROUND': {'ordabasy_monument': (42.31750, 69.59650, 9)},
        'HOMES': {'tamerlan': 'Tamerlan Residence', 'medina': 'Медина, жилой', 'firkan': 'Фиркан'},
    },
}
