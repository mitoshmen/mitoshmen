// Песни в телефоне: наши (tools/build_music.py) и свои файлы игрока. Свои лежат в памяти браузера и никуда не отправляются.
export const SONGS = [
  ['tungi', 'Түнгі Алматы', 'лоу-фай', 262], ['tulpar', 'Тұлпар', 'домбыра и бит', 28], ['trassa', 'Әл-Фараби 104', 'синтвейв', 312], ['burylys', 'Бұрылыс', 'дрифт-фонк', 350], ['kar', 'Қар жауып тұр', 'лоу-фай', 205],
].map(([id, title, artist, hue]) => ({ id: `song-${id}`, title, artist: `БХБ, ${artist}`, hue, url: `music/${id}.m4a` }));

const MOST = 30, HEAVY = 25e6;
const name = (file) => file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').slice(0, 70);

export function createShelf() {
  const songs = [];
  let base = null;
  const put = (key, file) => {
    const [artist, title] = name(file).split(' - ', 2);
    songs.push({ id: `mine-${key}`, key, title: title ?? artist, artist: title ? artist : 'с телефона', hue: (key * 67) % 360, url: URL.createObjectURL(file) });
  };
  const act = (mode, work) => new Promise((done, fail) => {
    if (!base) return fail(new Error('нет памяти'));
    const deal = base.transaction('songs', mode), ask = work(deal.objectStore('songs'));
    deal.oncomplete = () => done(ask.result);
    deal.onerror = deal.onabort = () => fail(deal.error);
  });
  const ready = new Promise((done) => {
    let ask;
    try { ask = indexedDB.open('nightcit-music', 1); } catch { return done(); }
    ask.onupgradeneeded = () => ask.result.createObjectStore('songs');
    ask.onerror = ask.onblocked = () => done();
    ask.onsuccess = async () => {
      base = ask.result;
      try {
        for (const key of await act('readonly', (s) => s.getAllKeys())) put(key, await act('readonly', (s) => s.get(key)));
      } catch { /* память закрыта: песни будут до закрытия игры */ }
      done();
    };
  });
  return {
    songs, ready,
    async add(files) {
      await ready;
      let bad = '';
      for (const file of files) {
        if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(file.name)) bad = `«${file.name}» не песня`;
        else if (file.size > HEAVY) bad = `«${file.name}» тяжелее 25 МБ`;
        else if (songs.length >= MOST) bad = `Больше ${MOST} песен не поместится`;
        else {
          const key = Math.max(0, ...songs.map((s) => s.key)) + 1;
          put(key, file);
          await act('readwrite', (s) => s.put(file, key)).catch(() => (bad = 'Песня будет до закрытия игры: память браузера полна'));
        }
      }
      return bad;
    },
    async drop(id) {
      const i = songs.findIndex((s) => s.id === id);
      if (i < 0) return;
      const [{ key, url }] = songs.splice(i, 1);
      URL.revokeObjectURL(url);
      await act('readwrite', (s) => s.delete(key)).catch(() => {});
    },
  };
}
