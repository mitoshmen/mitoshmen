// Что можно купить на ходу: перекус и аптечка. Один список цен и для экрана, и для сервера.
export const SNACKS = {
  water: { title: 'Су', about: 'бутылка воды', price: 250, energy: 12, icon: '💧' },
  samsa: { title: 'Самса', about: 'горячая, с мясом', price: 600, energy: 34, icon: '🥟' },
  coffee: { title: 'Кофе', about: 'бодрит за рулём', price: 900, energy: 28, icon: '☕' },
  doner: { title: 'Донер', about: 'большой, в лаваше', price: 1_600, energy: 65, icon: '🌯' },
  bandage: { title: 'Бинт', about: 'из дәріханы', price: 1_200, hp: 25, icon: '🩹' },
  medkit: { title: 'Аптечка', about: 'лечит почти всё', price: 4_500, hp: 70, icon: '⛑️' },
};
export const DOCTOR = 6_000; // скорая и приёмный покой, если здоровье кончилось
export const priceOfSnack = (id) => (id === 'doctor' ? DOCTOR : Object.hasOwn(SNACKS, id) ? SNACKS[id].price : undefined);
