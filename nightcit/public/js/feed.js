// Лента моментов, как короткие видео: камера кружит вокруг сценки, свайп вверх — следующая.
const $ = (id) => document.getElementById(id);

export function createFeed({ send, show, hide, compose, did }) {
  let items = [], index = 0, open = false, from = null;
  const liked = new Set();

  function render() {
    const m = items[index];
    $('feed-empty').hidden = !!m;
    $('feed-card').hidden = !m;
    if (!m) return hide(false);
    $('feed-author').textContent = `@${m.name}`;
    $('feed-caption').textContent = m.caption;
    $('feed-count').textContent = `${index + 1} / ${items.length}`;
    $('feed-like').textContent = `${liked.has(m.id) ? '❤️' : '🤍'} ${m.likes}`;
    show(m);
  }

  const go = (step) => {
    if (!items.length) return;
    index = (index + step + items.length) % items.length;
    render();
  };

  function close() {
    if (!open) return;
    open = false;
    $('feed').hidden = true;
    document.body.classList.remove('at-feed');
    hide(true);
  }

  $('feed-open').onclick = () => {
    open = true;
    index = 0;
    items = [];
    $('feed').hidden = false;
    document.body.classList.add('at-feed');
    send({ t: 'feed' });
    render();
  };
  $('feed-close').onclick = close;
  $('feed-next').onclick = () => go(1);
  $('feed-prev').onclick = () => go(-1);
  $('feed-like').onclick = () => {
    const m = items[index];
    if (!m || liked.has(m.id)) return;
    liked.add(m.id);
    send({ t: 'like', id: m.id });
    did('like');
    render();
  };
  $('feed-report').onclick = () => {
    const m = items[index];
    if (!m) return;
    send({ t: 'report', id: m.id });
    items.splice(index, 1);
    index = Math.min(index, Math.max(0, items.length - 1));
    render();
  };
  $('feed-new').onclick = () => {
    close();
    compose();
  };
  // свайп по экрану и колесо мыши
  $('feed').addEventListener('pointerdown', (e) => (from = e.target.closest('button') ? null : e.clientY));
  $('feed').addEventListener('pointerup', (e) => {
    if (from !== null && Math.abs(e.clientY - from) > 50) go(e.clientY < from ? 1 : -1);
    from = null;
  });
  let wheel = 0;
  $('feed').addEventListener('wheel', (e) => {
    if (Date.now() - wheel > 500 && e.deltaY) {
      wheel = Date.now();
      go(Math.sign(e.deltaY));
    }
  }, { passive: true });

  return {
    close,
    isOpen: () => open,
    update(m) {
      if (m.items) items = m.items;
      else items = items.map((x) => (x.id === m.item.id ? m.item : x));
      if (open) render();
    },
    key(code) {
      if (code === 'ArrowDown') go(1);
      if (code === 'ArrowUp') go(-1);
    },
  };
}
