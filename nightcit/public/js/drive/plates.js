// Казахстанские номера: «123 ABC 02». Правила общие для игры и сервера.
export const REGIONS = { '01': 'Астана', '02': 'Алматы', '03': 'Ақмола', '04': 'Ақтөбе', '05': 'Алматы облысы', '06': 'Атырау', '07': 'Батыс Қазақстан', '08': 'Жамбыл', '09': 'Қарағанды', 10: 'Қостанай', 11: 'Қызылорда', 12: 'Маңғыстау', 13: 'Түркістан', 14: 'Павлодар', 15: 'Солтүстік Қазақстан', 16: 'Шығыс Қазақстан', 17: 'Шымкент', 18: 'Абай', 19: 'Жетісу', 20: 'Ұлытау' };
export const CHANGE = 2_000, CHOSEN = 10_000, FINE = 50_000, RARE = 150_000;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const RUDE = ['FUK', 'FUC', 'SEX', 'ASS', 'KKK', 'NZI', 'SUK', 'HUY', 'XUY', 'HUI', 'BLT', 'EBL', 'GAY', 'FAG'];

export function parsePlate(text) {
  const m = /^(\d{3}) ?([A-Z]{3}) ?(\d{2})$/.exec(String(text ?? '').trim().toUpperCase());
  if (!m || m[1] === '000' || !Object.hasOwn(REGIONS, m[3]) || RUDE.includes(m[2])) return null;
  return { digits: m[1], letters: m[2], region: m[3], text: `${m[1]} ${m[2]} ${m[3]}` };
}

// обычный номер дешевле, красивый дороже
export function platePrice({ digits: d, letters: l }) {
  const same = d[0] === d[1] && d[1] === d[2], word = l[0] === l[1] && l[1] === l[2];
  if (same && word) return RARE;
  if (same || word || /^00[1-9]$/.test(d) || /^[1-9]00$/.test(d)) return FINE;
  return CHOSEN;
}

export function randomPlate(random = Math.random, region = '02') {
  for (;;) {
    const digits = String(1 + Math.floor(random() * 999)).padStart(3, '0');
    const letters = Array.from({ length: 3 }, () => LETTERS[Math.floor(random() * 26)]).join('');
    const plate = parsePlate(`${digits} ${letters} ${region}`);
    if (plate && platePrice(plate) === CHOSEN) return plate;
  }
}
