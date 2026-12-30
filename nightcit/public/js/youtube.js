// Разбор ссылок YouTube. Без DOM, чтобы проверять в Node.
const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'];

export function parseYouTube(text) {
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!HOSTS.includes(url.hostname)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const id = url.hostname === 'youtu.be' ? parts[0]
    : ['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1]
    : url.searchParams.get('v');
  if (/^[\w-]{11}$/.test(id ?? '')) return { id };
  const list = url.searchParams.get('list');
  return /^[\w-]{5,64}$/.test(list ?? '') ? { list } : null;
}

// next — что играть дальше само, список номеров
export const embedUrl = ({ id, list }, next = []) =>
  `https://www.youtube.com/embed/${id ? `${id}?` : `videoseries?list=${list}&`}autoplay=1&playsinline=1&rel=0${id && next.length ? `&playlist=${next.join(',')}` : ''}`;
