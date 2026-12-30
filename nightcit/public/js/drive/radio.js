// Радио и музыка в машине. Радио: только настоящие станции Казахстана. Список проверяет и отдаёт наш сервер (lib/stations.js), звук идёт прямо от станции.
// песня с телефона играет тем же проигрывателем: { id, title, url, track: true }, ended — доиграла
export function createRadio(failed = () => {}, ended = () => {}) {
  let on = false, station = null, stream = null, volume = 0.6, low = 1;
  const loud = () => {
    if (!stream) return;
    stream.volume = volume * low;
    stream.muted = volume < 0.01; // iPhone громкость страницам не отдаёт, но заглушить можно
  };

  function silence() {
    if (stream) {
      stream.onerror = stream.onended = null;
      stream.pause();
      stream.removeAttribute('src'); // иначе браузер продолжает качать поток
      stream.load();
    }
    stream = null;
  }
  function play() {
    silence();
    if (!on || !station) return;
    const mine = (stream = new Audio(station.url)), fail = (e) => mine === stream && e?.name !== 'AbortError' && failed(station, e?.name === 'NotAllowedError');
    loud();
    mine.onerror = fail;
    mine.onended = () => mine === stream && ended(station);
    mine.play().catch(fail);
  }

  return {
    get on() { return on; },
    get playing() { return station?.id; },
    get track() { return !!station?.track; },
    get at() { return stream?.duration > 0 ? stream.currentTime / stream.duration : 0; },
    get paused() { return !on || !stream || stream.paused; },
    // песню можно остановить на середине
    pause() {
      if (stream) stream.pause();
      on = false;
    },
    unpause() {
      if (!stream) return this.toggle(true);
      on = true;
      stream.play().catch(() => {});
    },
    get title() { return station?.title ?? 'Радио'; },
    // станция: { id, title, url }
    live(next) {
      station = next;
      on = true;
      play();
    },
    toggle(v = !on) {
      on = v && !!station;
      play();
    },
    volume(v) {
      volume = v;
      loud();
    },
    // тише, пока говорит навигатор
    duck(quiet) {
      low = quiet ? 0.25 : 1;
      loud();
    },
    stop: silence,
    resume: () => on && play(),
  };
}
