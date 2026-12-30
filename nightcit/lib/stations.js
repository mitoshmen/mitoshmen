// Настоящие радиостанции Казахстана. Список берём из открытого каталога Radio Browser, каждую станцию проверяем: в игру попадают только те, что сейчас звучат.
// Звук идёт с серверов самих станций.
const HOSTS = ['de1', 'de2', 'fi1', 'nl1', 'at1'].map((h) => `https://${h}.api.radio-browser.info`);
const QUERY = '/json/stations/search?countrycode=KZ&hidebroken=true&order=clickcount&reverse=true&limit=150';
const HOUR = 3600e3;

// станции с казахской музыкой — в начале списка, порядок остальных не меняется
const NATIVE = /қаз|qaz|kazak|казак|казах|шал[қк]ар|shal[qk]ar|ж[ұу]лдыз|z?h?uldyz|gakku|дала|dala|той|toi|домбыра|dombyra|нұр|nur\b|тәңір|tengri|айтыс|әуен|[әғқңөұүһі]/i;
export const homeFirst = (list) => [...list.filter((s) => NATIVE.test(`${s.title} ${s.about}`)), ...list.filter((s) => !NATIVE.test(`${s.title} ${s.about}`))];

const text = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

// в браузере играют только прямые потоки по https; повторы одной станции убираем
export function pick(list) {
  const out = [], seen = new Set();
  for (const s of Array.isArray(list) ? list : []) {
    const url = String(s.url_resolved || s.url || ''), title = text(s.name, 40), key = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!title || !/^https:\/\/[^\s"']+$/.test(url) || s.hls || s.lastcheckok === 0 || /\.(m3u8?|pls)(\?|$)/i.test(url) || !/^(MP3|AAC|AAC\+|OGG|UNKNOWN)$/i.test(s.codec ?? '') || seen.has(key)) continue;
    seen.add(key);
    out.push({ id: text(s.stationuuid, 40), title, about: text([s.state, String(s.tags ?? '').split(',')[0]].filter(Boolean).join(', '), 40), url });
    if (out.length === 40) break;
  }
  return out;
}

// станция отвечает и шлёт звук, а не страницу с ошибкой
export async function plays({ url }, get = fetch) {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 7000);
  try {
    const res = await get(url, { headers: { 'user-agent': 'NightCit/1.0' }, signal: stop.signal });
    if (!res.ok || !/^(audio\/|application\/(ogg|octet-stream))/i.test(res.headers.get('content-type') ?? '')) return false;
    const { value } = await res.body.getReader().read();
    return value?.length > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(late);
    stop.abort(); // поток бесконечный: дальше не качаем
  }
}
// по нескольку сразу: сервер маленький
async function sift(list, check) {
  const good = [], queue = [...list.entries()];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let next; (next = queue.shift());) if (await check(next[1])) good[next[0]] = next[1]; }));
  return good.filter(Boolean);
}

export function createStations({ get = fetch, check = plays, now = Date.now, log = console.log } = {}) {
  let list = [], fresh = 0, asking = null;
  async function ask() {
    for (const host of HOSTS) {
      try {
        const res = await get(host + QUERY, { headers: { 'user-agent': 'NightCit/1.0' }, signal: AbortSignal.timeout(6000) });
        const found = res.ok ? pick(await res.json()) : [];
        if (!found.length) continue;
        const got = await sift(found, check);
        if (got.length) list = homeFirst(got);
        fresh = now() + HOUR;
        log(`радио: звучат ${got.length} из ${found.length} станций, ${host}`);
        return;
      } catch { /* следующий сервер каталога */ }
    }
    fresh = now() + 60e3; // каталог молчит: старый список годится, спросим через минуту
    log('радио: каталог не ответил');
  }
  return async () => {
    if (now() > fresh) await (asking ??= ask().finally(() => (asking = null)));
    return list;
  };
}
