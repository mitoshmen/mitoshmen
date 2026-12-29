// Радио в машине: только настоящие станции Казахстана. Список проверяет и отдаёт наш сервер (lib/stations.js), звук идёт прямо от станции.
export function createRadio(failed = () => {}) {
  let on = false, station = null, stream = null, volume = 0.6, low = 1;

  function silence() {
    if (stream) {
      stream.onerror = null;
      stream.pause();
      stream.removeAttribute('src'); // иначе браузер продолжает качать поток
      stream.load();
    }
    stream = null;
  }
  function play() {
    silence();
    if (!on || !station) return;
    const mine = (stream = Object.assign(new Audio(station.url), { volume: volume * low })), fail = (e) => mine === stream && e?.name !== 'AbortError' && failed(station, e?.name === 'NotAllowedError');
    mine.onerror = fail;
    mine.play().catch(fail);
  }

  return {
    get on() { return on; },
    get playing() { return station?.id; },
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
      if (stream) stream.volume = v * low;
    },
    // тише, пока говорит навигатор
    duck(quiet) {
      low = quiet ? 0.25 : 1;
      if (stream) stream.volume = volume * low;
    },
    stop: silence,
    resume: () => on && play(),
  };
}
