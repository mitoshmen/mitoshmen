// Известные здания по городам и разделам; ключи — как в map.json, у каждого своя модель в models/landmarks
import { TOWN } from './towns.js';
const ALMATY = {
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
const ASTANA = {
  'Главное': {
    baiterek: 'Бәйтерек', khan_shatyr: 'Хан Шатыр', akorda: 'Ақорда', pyramid: 'Дворец мира и согласия', hazret_sultan: 'Мечеть Әзірет Сұлтан', grand_mosque: 'Соборная мечеть Астаны',
    mosque_nur: 'Мечеть Нұр Астана', independence: 'Дворец Независимости', national_museum: 'Национальный музей', kazakh_eli: 'Монумент «Қазақ Елі»', expo_sphere: 'Сфера «Нұр Әлем», EXPO',
  },
  'Культура': {
    opera_astana: 'Астана Опера', ballet: 'Астана Балет', concert_hall: 'Концертный зал «Қазақстан»', circus_astana: 'Цирк Астаны', congress: 'Конгресс-центр', arts_university: 'Университет искусств',
    natlib_astana: 'Национальная академическая библиотека', president_library: 'Президентская библиотека', pupils_palace: 'Дворец школьников', zhastar_palace: 'Дворец «Жастар»',
    military_museum: 'Военно-исторический музей', korme: 'Выставочный центр «Көрме»', nazarbayev_uni: 'Назарбаев Университет', enu: 'ЕНУ Гумилёва',
  },
  'Спорт': {
    astana_arena: 'Астана Арена', barys_arena: 'Барыс Арена', alau: 'Ледовый дворец «Алау»', velodrome: 'Велотрек «Сарыарқа»', athletics: 'Легкоатлетический комплекс', wrestling: 'Дворец единоборств',
  },
  'Город': {
    ministries: 'Дом министерств', government: 'Дом Правительства', mazhilis: 'Мәжіліс', senate: 'Сенат', supreme_court: 'Верховный суд', mfa: 'Министерство иностранных дел', defence: 'Министерство обороны',
    arc_north: 'Дуга у Бәйтерека, север', arc_south: 'Дуга у Бәйтерека, юг', kazmedia: 'Казмедиа орталығы',
  },
  'Бизнес-центры': {
    abu_dhabi: 'Абу-Даби Плаза', talan: 'Талан Тауэрс', emerald: 'Изумрудный квартал', ktz: 'Башня КТЖ', transport_tower: 'Транспорт Тауэр', kmg_a: 'Арка у Хан Шатыра, север', kmg_b: 'Арка у Хан Шатыра, юг',
    ibc: 'Международный бизнес-центр', moskva_bc: 'Бизнес-центр «Москва»', spb_bc: 'Бизнес-центр «Санкт-Петербург»', etalon: 'Эталонный центр', forte: 'Башня банка у Достық', syganaq: 'Сығанақ', rixos_astana: 'Гостиница у бульвара',
  },
  'Покупки': {
    mega_silk_way: 'Мега Силк Уэй', keruen: 'Керуен', keruen_city: 'Керуен Сити', asia_park_astana: 'Азия Парк', saryarka_mall: 'Сарыарқа', astana_mall: 'Астана Молл', ailand: 'Думан и Ailand',
    respublika: 'Республика Плаза', artem: 'Артём', eurasia_mall: 'Евразия',
  },
  'Жилые комплексы': {
    north_lights: 'Северное сияние', triumph: 'Триумф Астаны', highvill: 'Хайвил Астана', highvill_ishim: 'Хайвил Ишим', seoul: 'BI City Seoul', tokyo: 'BI City Tokyo', viva_plaza: 'Viva Plaza',
    expo_boulevard: 'Экспо Бульвар', promenade_expo: 'Променад Экспо', expo_plaza: 'Экспо Плаза', expo_residence: 'Экспо Резиденс', triumfalny: 'Триумфальный', grandkomplex: 'Градкомплекс', infinity: 'Инфинити',
    aqzam: 'AQZAM', sancy: 'Sancy', akbulak: 'Акбулак Ривьера', arena_towers: 'Арена Тауэрс', evolution: 'Эволюшн', capital_park: 'Капитал Парк', grand_astana: 'Гранд Астана', french_quarter: 'Французский квартал',
    italian_quarter: 'Итальянский квартал', vivaldi: 'Вивальди', stolichny_astana: 'Столичный', zhagalau: 'Жағалау', vostok_astana: 'Премьер Палас',
  },
};
const SHYMKENT = {
  'Главное': {
    ordabasy_monument: 'Монумент «Отан-Ана», площадь Ордабасы', akmeshit: 'Ақмешіт', opera_shymkent: 'Театр оперы и балета', circus_shymkent: 'Цирк', korme_shymkent: 'Выставочный центр «Көрме»',
    assembly: 'Ассамблея народа Казахстана', press_museum: 'Музей жертв репрессий', akimat_shymkent: 'Акимат', fantasy_world: 'Наурыз парк',
  },
  'Культура': {
    philharmonic_shymkent: 'Филармония', metallurg: 'ДК «Металлург»', dk_turkestan: 'ДК «Туркестан»', auezov_uni: 'Университет Ауэзова', tech_college: 'Колледж новых технологий',
  },
  'Храмы': { seitzhan_mosque: 'Мечеть Сейітжан қари', ordabasy_mosque: 'Мечеть Ордабасы', kazan_church: 'Церковь Николая Чудотворца' },
  'Спорт': { stadium_shymkent: 'Стадион Қажымұқан', ice_shymkent: 'Ледовый дворец' },
  'Гостиницы': { khadisha: 'Гостиница «Хадиша»', hotel_shymkent: 'Гостиница «Шымкент»', ramada_shymkent: 'Гостиница у Темірлан' },
  'Покупки': { shymkent_plaza: 'Шымкент Плаза', mega_planet: 'Мега Планет', tsum_shymkent: 'ЦУМ', kolos: 'Колос', hyper_house: 'Гипер Хаус', rahima: 'Рахима Плаза' },
  'Жилые комплексы': { tamerlan: 'Тамерлан Резиденс', medina: 'Медина', firkan: 'Фиркан Сити' },
};
const TARAZ = {
  'Главное': {
    karakhan: 'Мавзолей Қарахан', dauitbek: 'Мавзолей Дәуітбек', baidibek: 'Памятник Бәйдібек батыру', akimat_taraz: 'Областной акимат', city_akimat: 'Городской акимат', drama_taraz: 'Драматический театр',
    station_taraz: 'Вокзал Тараз', bus_taraz: 'Автовокзал',
  },
  'Культура': {
    museum_taraz: 'Краеведческий музей', gallery_taraz: 'Галерея искусств', dostyk_taraz: 'Достық үйі', dk_taraz: 'Городской дом культуры', dk_rail: 'ДК железнодорожников', press_taraz: 'Баспасөз үйі',
    taraz_uni: 'Таразский университет', taraz_uni_b: 'Таразский университет, корпус', taraz_pedagog: 'Педагогический институт', nis_taraz: 'НИШ Тараз',
  },
  'Храмы': { hibatulla: 'Мечеть Һибатулла Тарази', aulie_ata: 'Мечеть Әулие-Ата', keneskhan: 'Мечеть Кеңесхан қажы', uspenie: 'Успенский собор' },
  'Спорт': { taraz_arena: 'Тараз Арена', stadium_taraz: 'Центральный стадион' },
  'Гостиницы': { hotel_zhambyl: 'Гостиница «Жамбыл»', premier_taraz: 'Гостиница «Премьер»' },
  'Покупки': { mart_taraz: 'ТЦ «Март»', dosnar: 'ТЦ «Доснар»', sulpak_taraz: 'Сулпак', arai_plaza: 'Бизнес-центр «Арай»', balasagun: 'Баласағұн' },
  'Жилые комплексы': { atshabar: 'Атшабар' },
};
const TURKISTAN = {
  'Главное': {
    yassawi: 'Мавзолей Қожа Ахмет Ясауи', keruen_saray: 'Керуен-Сарай', samuruk: 'Театр «Алтын Самұрық»', takia: 'Ворота Тәкия', khan_ordasy: 'Хан Ордасы', amphitheatre: 'Амфитеатр',
    keruen_arena: 'Арена Керуен-Сарая', monsha: 'Шығыс моншасы', station_turkistan: 'Вокзал Түркістан', departments: 'Дом департаментов',
  },
  'Культура': {
    drama_turkistan: 'Музыкально-драматический театр', farab: 'Библиотека «Фараб»', azret_museum: 'Музей «Әзірет Сұлтан»', yassawi_museum: 'Музей Ясауи', old_museum: 'Музей Туркестана', seitmetov: 'Театр Сейтметова',
    media_turkistan: 'Медиацентр', dostyk_turkistan: 'Достық үйі', pupils_turkistan: 'Дворец школьников', tourism_uni: 'Университет туризма', yassawi_campus: 'Университет Ясауи', yassawi_uni: 'Клиника университета',
  },
  'Храмы': { yassawi_mosque: 'Мечеть Ахмета Ясауи', square_mosque: 'Мечеть у Керуен-Сарая', ak_mosque: 'Ақ мешіт' },
  'Спорт': { turkistan_arena: 'Түркістан Арена', aqualife: 'Бассейн' },
  'Гостиницы': { hampton: 'Гостиница у театра', khanaka: 'Гостиница «Ханака»', ramada_turkistan: 'Гостиница у Туран Молла', eurasia_hotel: 'Гостиница «Евразия»' },
  'Покупки': { turan_mall: 'Туран Молл', turkistan_plaza: 'Түркістан Плаза' },
  'Жилые комплексы': {},
};
const DUBAI = {
  'Главное': {
    burj_khalifa: 'Бурдж-Халифа', burj_al_arab: 'Бурдж-аль-Араб', dubai_frame: 'Дубайская рамка', museum_future: 'Музей будущего', emirates_office: 'Башня Эмирейтс', emirates_hotel: 'Гостиница в башне Эмирейтс',
    trade_tower: 'Всемирный торговый центр', zabeel_one: 'Башня Забиль с висячей галереей', zabeel_two: 'Вторая башня Забиль',
  },
  'Культура': { dubai_opera: 'Дубайская опера' },
  'Храмы': { jumeirah_mosque: 'Мечеть Джумейра' },
  'Гостиницы': { jumeirah_beach: 'Гостиница-волна', palace_downtown: 'Гостиница-дворец', address_downtown: 'Гостиница у фонтанов', mall_address: 'Гостиница у торгового центра', rose_rayhaan: 'Башня Роуз' },
  'Покупки': { souk_bahar: 'Рынок Сук-аль-Бахар' },
  'Жилые комплексы': {},
};
const ALL = { dubai: DUBAI, almaty: ALMATY, astana: ASTANA, shymkent: SHYMKENT, taraz: TARAZ, turkistan: TURKISTAN };
export const groupsOf = (town) => ALL[town];
export const GROUPS = ALL[TOWN];
export const HOMES = GROUPS['Жилые комплексы'];
export const PLACES = Object.assign({}, ...Object.values(GROUPS));
export const groupOf = (id) => Object.keys(GROUPS).find((g) => id in GROUPS[g]);

// с какого расстояния показывать большое здание, метры
export const FAR = {
  burj_khalifa: 640, burj_al_arab: 290, dubai_frame: 165, museum_future: 120, emirates_office: 290, emirates_hotel: 260, trade_tower: 150, zabeel_one: 270, zabeel_two: 220, dubai_opera: 120, jumeirah_mosque: 60, jumeirah_beach: 230,
  palace_downtown: 190, address_downtown: 270, mall_address: 180, rose_rayhaan: 250, souk_bahar: 120,
  taraz_arena: 85, nis_taraz: 105, dk_rail: 50, station_taraz: 55, sulpak_taraz: 140, arai_plaza: 50, dk_taraz: 50, balasagun: 75, hibatulla: 50, taraz_pedagog: 60, uspenie: 50, taraz_uni: 170, hotel_zhambyl: 50, taraz_uni_b: 60, press_taraz: 50, city_akimat: 50, drama_taraz: 60, akimat_taraz: 60, premier_taraz: 50, stadium_taraz: 140, keneskhan: 50, karakhan: 50, dauitbek: 50, mart_taraz: 125, aulie_ata: 50, dostyk_taraz: 50, gallery_taraz: 50, museum_taraz: 50, dosnar: 70, bus_taraz: 50, station_turkistan: 50, seitmetov: 50, ak_mosque: 50, takia: 50, khan_ordasy: 50, eurasia_hotel: 50, amphitheatre: 50, yassawi: 50, khanaka: 75, old_museum: 50, yassawi_mosque: 55, azret_museum: 55, monsha: 50, yassawi_museum: 55, tourism_uni: 65, farab: 50, hampton: 50, turkistan_plaza: 50, drama_turkistan: 55, samuruk: 50, square_mosque: 50, keruen_arena: 65, yassawi_campus: 145, yassawi_uni: 225, aqualife: 50, departments: 120, media_turkistan: 50, turkistan_arena: 175, turan_mall: 65, ramada_turkistan: 50, dostyk_turkistan: 50, pupils_turkistan: 75, keruen_saray: 400, atshabar: 110,
  rvmk: 50, apple_town: 230, amanat: 120, kausar: 120, lake_town: 130, gauhartas: 160, abay130: 150, arai: 150, legenda: 200, bulvar: 100, terra: 140, comfort_city: 190, mega_towers: 330, lumiere: 140, metropole: 290, central_avenue: 180, alfarabi27: 190, afd_plaza: 200, tengiz: 150, theatral: 80, zhastar: 140, eurasia: 120, almatym: 190, stolichny: 110, arbat: 130, exclusive_res: 120, vostochny: 130, maxima: 160, dostyk_res: 190, samal_deluxe: 90, gorky: 130, rfmsh: 80, nis: 95, nis_hbn: 115, ktl: 80, haileybury: 60, miras: 120, kis: 115, intl_school: 105, gym12: 105, gym159: 90, lyceum28: 70, gym56: 70, lyceum131: 95, lyceum178: 75, valikhanov: 95, gym138: 85, gym140: 105, gym30: 95, hotel: 175, esentai: 210, towers: 150, nurly_a: 150, mega: 230, stadium: 190, dostyk_plaza: 190, kaznu: 190, forum: 160, nbank: 130, officers: 120, pupils: 140, arena: 140, sayran: 130, esentai_mall: 140, natlib: 110, bazaar: 120, almaty_hotel: 110, arts: 120, satbayev: 170, narxoz: 150, kazgasa: 200, atakent: 160, samal_towers: 150, kaznau: 130, asia_park: 130, sputnik: 130, almaty_mall: 120, uib: 110, alt: 120, sport_academy: 110, mitu: 50, mitu_glass: 60, dku: 50, german_theatre: 55, kaznmu: 70, uyghur: 70, rams_city: 325, rams_garden: 105, esentai_city: 330, four_you: 190, gagarin_park: 90, shahristan: 200, manhattan: 110, alatau_city: 385, arena_city: 60, exclusive_opera: 60, nest_grand: 75, park_view: 50, aurora: 50, sat: 50, baykonyr: 55, ken_dala: 65, bnc: 50, ablai_plaza: 95, globus: 105, adk: 130, grand_park: 230, mega_park: 160, moskva: 140, silk_way_city: 75, promenade: 50, halyk_arena: 125, element: 50, capital: 50, teniz: 50,
  athletics: 120, barys_arena: 165, nazarbayev_uni: 195, khan_shatyr: 115, alau: 165, astana_arena: 135, mega_silk_way: 285, grand_mosque: 220, wrestling: 100, velodrome: 110, opera_astana: 105, saryarka_mall: 95, asia_park_astana: 105, kmg_a: 190, kmg_b: 85, ibc: 80, keruen_city: 100, triumph: 110, expo_c4: 140, defence: 180, abu_dhabi_c: 50, mfa: 110, talan: 85, military_museum: 80, respublika: 140, abu_dhabi: 115, natlib_astana: 55, abu_dhabi_b: 90, keruen: 90, rixos_astana: 90, korme: 110, ktz: 100, north_lights: 105, emerald_b: 75, emerald: 130, congress: 105, ballet: 190, expo_c2: 130, expo_c1: 125, expo_c3: 205, expo_sphere: 60, transport_tower: 50, mosque_nur: 70, forte: 90, kazmedia: 140, circus_astana: 105, ailand: 135, zhastar_palace: 60, artem: 95, akorda: 65, president_library: 50, supreme_court: 80, mazhilis: 75, senate: 60, concert_hall: 105, syganaq: 55, government: 100, moskva_bc: 70, arc_south: 270, etalon: 50, spb_bc: 50, arc_north: 230, pupils_palace: 90, pyramid: 50, astana_mall: 130, enu: 95, national_museum: 150, eurasia_mall_c: 100, eurasia_mall_b: 95, arts_university: 70, eurasia_mall: 105, independence: 120, hazret_sultan: 85, zhagalau: 250, seoul: 155, arena_towers: 330, tokyo: 165, evolution: 150, stolichny_astana: 85, expo_boulevard: 330, expo_residence: 220, expo_plaza: 170, triumfalny: 155, infinity: 205, promenade_expo: 240, viva_plaza: 60, aqzam: 60, grandkomplex: 235, akbulak: 60, french_quarter: 130, capital_park: 60, vivaldi: 95, highvill_ishim: 215, highvill: 330, italian_quarter: 70, grand_astana: 80, vostok_astana: 60, sancy: 60, akmeshit: 75, circus_shymkent: 50, hotel_shymkent: 80, opera_shymkent: 105, metallurg: 60, shymkent_plaza: 105, kolos: 75, philharmonic_shymkent: 60, ordabasy_mosque: 50, kazan_church: 50, khadisha: 85, mega_planet: 70, tsum_shymkent: 65, auezov_uni_b: 155, auezov_uni: 90, assembly: 50, ice_shymkent: 65, tech_college: 110, press_museum: 50, stadium_shymkent: 165, fantasy_world: 50, ramada_shymkent: 50, hyper_house: 55, rahima: 100, dk_turkestan: 50, korme_shymkent: 50, akimat_shymkent: 50, seitzhan_mosque: 90, medina: 60, tamerlan: 85, firkan: 80, baiterek: 130, kazakh_eli: 110, ordabasy_monument: 70 };
// небоскрёбы, которые видно через весь город: с какого расстояния, метры. Вблизи — как все, вдали — силуэт в дымке
export const GIANTS = { burj_khalifa: 7000, burj_al_arab: 3200, dubai_frame: 2200, emirates_office: 2600, emirates_hotel: 2400, zabeel_one: 2400, address_downtown: 2000, rose_rayhaan: 2200 };
// комплексы шире обычного: сколько метров от отметки до крайнего дома, чтобы не пропадали, пока мы у края
export const WIDE = { keruen_saray: 420, alatau_city: 370, rams_city: 320, mega_towers: 280, esentai_city: 1070, metropole: 230, zhagalau: 240, arena_towers: 320, expo_boulevard: 330, expo_residence: 210, promenade_expo: 230, grandkomplex: 220, highvill_ishim: 200, highvill: 390 };
