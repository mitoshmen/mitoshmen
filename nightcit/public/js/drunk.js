// Головокружение после крепкого: камера качается, картинка плывёт, ноги несут в сторону.
const DRINK = { water: -2, wine: 1, night: 2, strong: 3 };
const HOLD = 45; // секунд на то, чтобы выветрилась одна ступень

export function createDrunk(canvas, note, now = () => performance.now() / 1000) {
  let level = 0, last = now(), calm = false, shown = '';
  const veil = document.getElementById('veil');
  const toggle = document.getElementById('calm');
  toggle.onclick = () => {
    calm = !calm;
    toggle.textContent = calm ? '😵 Включить эффект' : '🙂 Без головокружения';
  };
  return {
    get level() { return level; },
    drink(item) {
      level = Math.max(0, Math.min(6, level + (DRINK[item] ?? 0)));
      if ((DRINK[item] ?? 0) > 0) note(level > 3 ? 'Всё плывёт… выпейте воды' : 'Тепло пошло по телу');
      else if (item === 'water') note('Стало легче');
    },
    // вызывать каждый кадр после установки камеры
    apply(camera, t) {
      const dt = Math.min(1, t - last);
      last = t;
      level = Math.max(0, level - dt / HOLD);
      const k = calm ? 0 : level;
      toggle.hidden = level <= 0;
      if (k > 0.05) {
        camera.rotateZ(Math.sin(t * 1.3) * 0.028 * k);
        camera.rotateY(Math.sin(t * 0.7) * 0.022 * k);
        camera.rotateX(Math.sin(t * 1.9) * 0.01 * k);
      }
      const filter = k > 0.3 ? `blur(${(k * 0.22 * (1 + Math.sin(t * 2.2))).toFixed(1)}px) saturate(${(1 + k * 0.12).toFixed(2)}) hue-rotate(${Math.round(Math.sin(t) * k * 4)}deg)` : ''; // пусто — обычные цвета города
      if (filter !== shown) canvas.style.filter = shown = filter;
      veil.style.opacity = Math.min(0.85, k * 0.15);
    },
    // ноги не слушаются
    stagger(t) {
      return calm ? 0 : Math.sin(t * 1.7) * Math.min(level, 5) * 0.11;
    },
  };
}
