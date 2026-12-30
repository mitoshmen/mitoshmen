// Обычные здания города: где стоят — services в map.json (tools/build_signs.py), как выглядят — models/services.glb (tools/build_services.py)
// вид: [название, ещё слова для поиска]
export const SERVICES = {
  svc_hospital: ['Больница', 'госпиталь аурухана'], svc_clinic: ['Поликлиника', 'емхана врач'], shop_pharmacy: ['Аптека', 'дәріхана'], shop_dentist: ['Стоматология', 'тіс емханасы зубной'], shop_lab: ['Лаборатория', 'анализы зертхана'],
  svc_con: ['ЦОН', 'хқко центр обслуживания населения'], svc_akimat: ['Акимат', 'әкімдік'], svc_police: ['Полиция', 'участок'], svc_fire: ['Пожарная часть', 'өрт сөндіру'], svc_court: ['Суд', 'сот'], svc_prosecutor: ['Прокуратура', ''], svc_draft: ['Военкомат', 'қорғаныс'],
  shop_kaspi: ['Каспий', 'каспи kaspi банк банкомат постамат'], shop_freedom: ['Freedom', 'фридом банк биржа банкомат'], shop_bank: ['Банк', 'обменник'], svc_post: ['Почта', 'пошта'], shop_notary: ['Нотариус', 'юрист'], svc_hotel: ['Гостиница', 'отель қонақ үй'],
  svc_kinder: ['Детский сад', 'балабақша'], svc_library: ['Библиотека', 'кітапхана'], svc_institute: ['Институт', 'университет'], shop_courses: ['Учебный центр', 'курсы оқу орталығы'], svc_dorm: ['Общежитие', 'жатақхана'],
  svc_market: ['Супермаркет', ''], shop_grocery: ['Продукты', 'минимаркет магазин азық-түлік'], svc_bazar: ['Рынок', 'базар'], shop_clothes: ['Одежда', 'магазин киім'], shop_electronics: ['Техника', 'магазин телефоны'], shop_furniture: ['Мебель', 'жиһаз магазин'], shop_hardware: ['Стройматериалы', 'құрылыс магазин'], shop_flowers: ['Цветы', 'гүлдер'], shop_books: ['Книги', 'кітап магазин'],
  shop_restaurant: ['Ресторан', 'мейрамхана еда'], shop_cafe: ['Кафе', 'дәмхана еда'], shop_coffee: ['Кофейня', 'кофе'], shop_fastfood: ['Донер и бургеры', 'еда фастфуд'], shop_lounge: ['Лаунж-бар', 'кальянная бар'], shop_karaoke: ['Караоке', 'бар'], shop_games: ['Боулинг и бильярд', 'боулинг бильярдная'],
  shop_gym: ['Фитнес-клуб', 'спортзал'], svc_sport: ['Спорткомплекс', 'спорт кешені'], svc_pool: ['Бассейн', ''], svc_banya: ['Баня', 'сауна монша'], shop_beauty: ['Салон красоты', 'парикмахерская сұлулық'], shop_laundry: ['Прачечная', 'химчистка кір жуу'], shop_vet: ['Ветклиника', 'ветемхана'],
  svc_autoservice: ['Автосервис', 'сто шиномонтаж ремонт'], svc_wash: ['Автомойка', 'автожуу'], shop_parts: ['Автозапчасти', 'автомагазин автобөлшек'], svc_dealer: ['Автосалон', ''], svc_depot: ['Автопарк', 'автобусный парк таксопарк'],
  svc_factory: ['Завод', 'фабрика зауыт'], svc_store: ['Склад', 'логистический центр қойма'],
};
// ближайшее место каждого вида: { kind, title, x, z, away }
export function nearest(list, me) {
  const best = new Map();
  for (const [x, z, face, kind] of list ?? []) {
    const away = Math.hypot(x - me.x, z - me.z);
    if (SERVICES[kind] && !(best.get(kind)?.away <= away)) best.set(kind, { kind, title: SERVICES[kind][0], x: x + Math.sin(face) * 6, z: z + Math.cos(face) * 6, away });
  }
  return Object.keys(SERVICES).filter((kind) => best.has(kind)).map((kind) => best.get(kind));
}
