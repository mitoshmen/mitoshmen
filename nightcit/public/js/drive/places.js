// Известные здания Алматы по разделам; ключи — как в map.json, у каждого своя модель в models/landmarks
export const GROUPS = {
  'Вузы': {
    kbtu: 'КБТУ', satbayev: 'Политех Сәтбаева', kaznu: 'КазНУ, ректорат', mitu: 'Инженерный университет',
    mitu_glass: 'Инженерный университет, стеклянный корпус', kimep: 'КИМЭП', kaznpu: 'Педуниверситет Абая', kaznmu: 'Медуниверситет Асфендиярова',
    kaznau: 'Аграрный университет', narxoz: 'Нархоз', turan: 'Университет «Тұран»', uib: 'Университет международного бизнеса',
    almau: 'AlmaU', aues: 'Энергоуниверситет', alt: 'Транспортный университет', atu: 'Технологический университет',
    kazgasa: 'Архитектурно-строительная академия', arts_academy: 'Академия искусств Жүргенова', sport_academy: 'Академия спорта и туризма', ablaikhan: 'Университет Абылай хана',
    dku: 'Немецко-казахстанский университет', caspian: 'Каспийский университет', nurmubarak: 'Университет «Нұр-Мүбарак»',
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
  },
  'Спорт и отдых': {
    stadium: 'Центральный стадион', sholak: 'Дворец спорта Балуана Шолака', pool: 'Центральный бассейн', arena: 'Алматы Арена',
    arasan: 'Баня «Арасан»', cablecar: 'Канатная дорога на Көк-Төбе',
  },
  'Город': {
    akimat: 'Акимат', residence: 'Резиденция Президента', nbank: 'Национальный банк', tvstudio: 'Телецентр',
    officers: 'Дом офицеров', telecom: 'Дом связи', towers: 'Алматы Тауэрс', nurly_a: 'Нурлы Тау',
    esentai: 'Есентай Тауэр', samal_towers: 'Самал Тауэрс', station: 'Алматы-2', sayran: 'Автовокзал «Сайран»',
    aerovokzal: 'Аэровокзал',
  },
};
export const PLACES = Object.assign({}, ...Object.values(GROUPS));
export const groupOf = (id) => Object.keys(GROUPS).find((g) => id in GROUPS[g]);

// с какого расстояния показывать большое здание, метры
export const FAR = { hotel: 175, esentai: 210, towers: 150, nurly_a: 150, mega: 230, stadium: 190, dostyk_plaza: 190, kaznu: 190, forum: 160, nbank: 130, officers: 120, pupils: 140, arena: 140, sayran: 130, esentai_mall: 140, natlib: 110, bazaar: 120, almaty_hotel: 110, arts: 120, satbayev: 170, narxoz: 150, kazgasa: 200, atakent: 160, samal_towers: 150, kaznau: 130, asia_park: 130, sputnik: 130, almaty_mall: 120, uib: 110, alt: 120, sport_academy: 110, mitu: 50, mitu_glass: 60, dku: 50, german_theatre: 55, kaznmu: 70, uyghur: 70 };
