// Настоящие радиостанции Казахстана. Список берём из открытого каталога Radio Browser, звук идёт с серверов самих станций.
const HOSTS = ['de1', 'de2', 'fi1', 'nl1', 'at1'].map((h) => `https://${h}.api.radio-browser.info`);
const QUERY = '/json/stations/search?countrycode=KZ&hidebroken=true&order=clickcount&reverse=true&limit=150';
const HOUR = 3600e3;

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

export function createStations({ get = fetch, now = Date.now, log = console.log } = {}) {
  let list = [], fresh = 0, asking = null;
  async function ask() {
    for (const host of HOSTS) {
      try {
        const res = await get(host + QUERY, { headers: { 'user-agent': 'NightCit/1.0' }, signal: AbortSignal.timeout(6000) });
        const got = res.ok ? pick(await res.json()) : [];
        if (!got.length) continue;
        list = got;
        fresh = now() + HOUR;
        log(`радио: ${got.length} станций, ${host}`);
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
