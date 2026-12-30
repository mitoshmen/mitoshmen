// Известные здания Алматы по разделам; ключи — как в map.json, у каждого своя модель в models/landmarks
export const GROUPS = {
  'Вузы': {
    kbtu: 'КБТУ', satbayev: 'Политех Сәтбаева', kaznu: 'КазНУ, ректорат', mitu: 'Инженерный университет',
    mitu_glass: 'Инженерный университет, стеклянный корпус', kimep: 'КИМЭП', kaznpu: 'Педуниверситет Абая', rvmk: 'Колледж РВМК', kaznmu: 'Медуниверситет Асфендиярова',
    kaznau: 'Аграрный университет', narxoz: 'Нархоз', turan: 'Университет «Тұран»', uib: 'Университет международного бизнеса',
    almau: 'AlmaU', aues: 'Энергоуниверситет', alt: 'Транспортный университет', atu: 'Технологический университет',
    kazgasa: 'Архитектурно-строительная академия', arts_academy: 'Академия искусств Жүргенова', sport_academy: 'Академия спорта и туризма', ablaikhan: 'Университет Абылай хана',
    dku: 'Немецко-казахстанский университет', caspian: 'Каспийский университет', nurmubarak: 'Университет «Нұр-Мүбарак»',
  },
  'Жилые комплексы': {
    mega_towers: 'Мега Тауэрс', comfort_city: 'Комфорт Сити', legenda: 'Легенда', zhastar: 'Жастар', tengiz: 'Тенгиз Тауэрс', theatral: 'Театральный',
    abay130: 'Абай 130', gauhartas: 'Гаухартас', terra: 'Терра', apple_town: 'Эппл Таун', kausar: 'Кәусар', eurasia: 'Евразия',
    stolichny: 'Столичный Центр', afd_plaza: 'AFD Plaza', alfarabi27: 'Аль-Фараби 27', central_avenue: 'Central Avenue', metropole: 'Метрополь',
    samal_deluxe: 'Самал де Люкс', exclusive_res: 'Эксклюзив Резиденс', lumiere: 'Люмьер', maxima: 'Максима', vostochny: 'Восточный парк',
    arbat: 'Арбат', bulvar: 'Ботанический бульвар', arai: 'Арай', almatym: 'Алматым', gorky: 'Парк Горького', dostyk_res: 'Достық Резиденс',
    lake_town: 'Лейк Таун', amanat: 'Аманат', esentai_a: 'Есентай Апартментс',
    rams_city: 'Рамс Сити', rams_garden: 'Рамс Гарден', esentai_city: 'Есентай Сити', four_you: '4YOU', gagarin_park: 'Гагарин Парк', shahristan: 'Шахристан',
    manhattan: 'Манхэттен', alatau_city: 'Алатау Сити', arena_city: 'Арена Сити', exclusive_opera: 'Эксклюзив Опера', nest_grand: 'Нест Гранд',
  },
  'Школы': {
    rfmsh: 'Физматшкола РФМШ', nis: 'Назарбаев школа, физмат', nis_hbn: 'Назарбаев школа, химбио', ktl: 'Лицей «Білім»',
    haileybury: 'Школа Хейлибери', miras: 'Школа «Мирас»', kis: 'Kazakhstan International School', intl_school: 'Алматинская международная школа',
    gym12: 'Гимназия №12', gym159: 'Гимназия №159', lyceum28: 'Лицей №28 Мәншүк Мәметовой', gym56: 'Гимназия №56 Сәтбаева',
    lyceum131: 'Лицей №131 Момышұлы', lyceum178: 'Лицей №178', valikhanov: 'Школа Уәлиханова', gym138: 'Гимназия №138', gym140: 'Гимназия №140',
    gym30: 'Гимназия №30 Снегина',
  },
  'Культура': {
    opera: 'Театр оперы и балета', palace: 'Дворец Республики', auezov: 'Театр Ауэзова', lermontov: 'Театр Лермонтова',
    sats: 'Театр Наталии Сац', puppets: 'Театр кукол', uyghur: 'Уйгурский театр', german_theatre: 'Немецкий театр',
    theatre: 'Алматы Театр', philharmonic: 'Филармония Жамбыла', conservatory: 'Консерватория', students: 'Дворец студентов КазНУ',
    circus: 'Цирк', arman: 'Кинотеатр «Арман»', museum: 'Центральный музей', kasteev: 'Музей Кастеева',
    arts: 'Музей искусств Алматы', natlib: 'Национальная библиотека', pupils: 'Дворец школьников', academy: 'Академия наук',
    wedding: 'Дворец бракосочетания',
  },
  'Храмы и памятники': {
    cathedral: 'Вознесенский собор', mosque: 'Центральная мечеть', nikolsky: 'Никольский собор', sofia: 'Софийский собор',
    monument: 'Монумент Независимости',
  },
  'Гостиницы': {
    hotel: 'Гостиница «Казахстан»', almaty_hotel: 'Гостиница «Алматы»', otyrar: 'Гостиница «Отырар»', dostyk_hotel: 'Гостиница «Достық»',
    tienshan: 'Гостиница «Тянь-Шань»', novotel: 'Гостиница «Новотель»', rixos: 'Гостиница у Сейфуллина',
  },
  'Покупки': {
    tsum: 'ЦУМ', bazaar: 'Көк Базар', esentai_mall: 'Есентай Молл', mega: 'Мега',
    dostyk_plaza: 'Достық Плаза', forum: 'Форум Алматы', ritz: 'Ритц-Палас', atakent: 'Атакент',
    asia_park: 'Asia Park', sputnik: 'Спутник', almaty_mall: 'Алматы Молл',
    mega_park: 'Мега Парк', moskva: 'Москва Метрополитен', grand_park: 'Гранд Парк', adk: 'АДК', globus: 'Глобус', silk_way_city: 'Силк Уэй Сити', promenade: 'Променад',
  },
  'Спорт и отдых': {
    stadium: 'Центральный стадион', sholak: 'Дворец спорта Балуана Шолака', pool: 'Центральный бассейн', arena: 'Алматы Арена', halyk_arena: 'Халық Арена',
    arasan: 'Баня «Арасан»', cablecar: 'Көк-Төбе: канатка, парк и телебашня',
  },
  'Город': {
    akimat: 'Акимат', residence: 'Резиденция Президента', nbank: 'Национальный банк', tvstudio: 'Телецентр',
    officers: 'Дом офицеров', telecom: 'Дом связи', towers: 'Алматы Тауэрс', nurly_a: 'Нурлы Тау',
    esentai: 'Есентай Тауэр', samal_towers: 'Самал Тауэрс', station: 'Алматы-2', sayran: 'Автовокзал «Сайран»',
    aerovokzal: 'Аэровокзал',
  },
  'Бизнес-центры': {
    park_view: 'Парк Вью', sat: 'SAT', ken_dala: 'Кең Дала', baykonyr: 'Байқоңыр', aurora: 'Аврора', bnc: 'BNC Плаза', ablai_plaza: 'Абылай Хан Плаза',
    element: 'Элемент Тауэр', capital: 'Капитал Тауэр', teniz: 'Теңіз Тауэрс',
  },
};
export const HOMES = GROUPS['Жилые комплексы'];
export const PLACES = Object.assign({}, ...Object.values(GROUPS));
export const groupOf = (id) => Object.keys(GROUPS).find((g) => id in GROUPS[g]);

// с какого расстояния показывать большое здание, метры
export const FAR = { rvmk: 50, apple_town: 230, amanat: 120, kausar: 120, lake_town: 130, gauhartas: 160, abay130: 150, arai: 150, legenda: 200, bulvar: 100, terra: 140, comfort_city: 190, mega_towers: 330, lumiere: 140, metropole: 290, central_avenue: 180, alfarabi27: 190, afd_plaza: 200, tengiz: 150, theatral: 80, zhastar: 140, eurasia: 120, almatym: 190, stolichny: 110, arbat: 130, exclusive_res: 120, vostochny: 130, maxima: 160, dostyk_res: 190, samal_deluxe: 90, gorky: 130, rfmsh: 80, nis: 95, nis_hbn: 115, ktl: 80, haileybury: 60, miras: 120, kis: 115, intl_school: 105, gym12: 105, gym159: 90, lyceum28: 70, gym56: 70, lyceum131: 95, lyceum178: 75, valikhanov: 95, gym138: 85, gym140: 105, gym30: 95, hotel: 175, esentai: 210, towers: 150, nurly_a: 150, mega: 230, stadium: 190, dostyk_plaza: 190, kaznu: 190, forum: 160, nbank: 130, officers: 120, pupils: 140, arena: 140, sayran: 130, esentai_mall: 140, natlib: 110, bazaar: 120, almaty_hotel: 110, arts: 120, satbayev: 170, narxoz: 150, kazgasa: 200, atakent: 160, samal_towers: 150, kaznau: 130, asia_park: 130, sputnik: 130, almaty_mall: 120, uib: 110, alt: 120, sport_academy: 110, mitu: 50, mitu_glass: 60, dku: 50, german_theatre: 55, kaznmu: 70, uyghur: 70, rams_city: 325, rams_garden: 105, esentai_city: 330, four_you: 190, gagarin_park: 90, shahristan: 200, manhattan: 110, alatau_city: 385, arena_city: 60, exclusive_opera: 60, nest_grand: 75, park_view: 50, aurora: 50, sat: 50, baykonyr: 55, ken_dala: 65, bnc: 50, ablai_plaza: 95, globus: 105, adk: 130, grand_park: 230, mega_park: 160, moskva: 140, silk_way_city: 75, promenade: 50, halyk_arena: 125, element: 50, capital: 50, teniz: 50 };
// комплексы шире обычного: сколько метров от отметки до крайнего дома, чтобы не пропадали, пока мы у края
export const WIDE = {alatau_city: 370, rams_city: 320, mega_towers: 280, esentai_city: 1070, metropole: 230};
