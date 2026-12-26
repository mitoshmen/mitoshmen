// Лица карт в SVG: чёткие на любом экране
const SUITS = ['♠', '♣', '♦', '♥'];
const PATHS = [
  'M0-10C3-5 10-2 10 3c0 5-6 6-9 2 0 2 1 4 3 6h-8c2-2 3-4 3-6-3 4-9 3-9-2 0-5 7-8 10-13Z',
  'M0-10a5 5 0 0 1 4 8c5-2 8 1 7 5s-6 5-9 1c0 3 1 5 3 7h-10c2-2 3-4 3-7-3 4-8 3-9-1s2-7 7-5a5 5 0 0 1 4-8Z',
  'M0-11 8 0 0 11-8 0Z',
  'M0 10C-4 5-10 2-10-4c0-6 8-8 10-2 2-6 10-4 10 2 0 6-6 9-10 14Z',
];
const ink = (s) => (s > 1 ? '#c8102e' : '#141726');
const pip = (s, x, y, k = 1) => `<path transform="translate(${x} ${y}) scale(${k} ${y > 75 ? -k : k})" d="${PATHS[s]}" fill="${ink(s)}"/>`;
const PIPS = {
  6: [[32, 32], [68, 32], [32, 75], [68, 75], [32, 118], [68, 118]],
  7: [[32, 32], [68, 32], [50, 53], [32, 75], [68, 75], [32, 118], [68, 118]],
  8: [[32, 32], [68, 32], [50, 53], [32, 75], [68, 75], [50, 97], [32, 118], [68, 118]],
  9: [[32, 30], [68, 30], [32, 60], [68, 60], [50, 75], [32, 90], [68, 90], [32, 120], [68, 120]],
  10: [[32, 30], [68, 30], [50, 45], [32, 60], [68, 60], [32, 90], [68, 90], [50, 105], [32, 120], [68, 120]],
};
const RANK = ['6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
const svg = (body) => `<svg viewBox="0 0 100 150" aria-hidden="true">${body}</svg>`;
const paper = '<rect x="1" y="1" width="98" height="148" rx="9" fill="#fffdf6" stroke="#b9ab8c" stroke-width="1.5"/>';

// валет в шапке, дама в саукеле, король в короне; половинки зеркальны, как на настоящих картах
function figure(rank, s) {
  const robe = s > 1 ? '#c8102e' : '#1f3f8f';
  const hat = [
    `<path d="M36 34q14-16 28 0l2 5H34Z" fill="${robe}"/><path d="M60 26q10-10 16-6-8 2-11 10Z" fill="#e8b23a"/>`,
    '<path d="M38 39 50 13l12 26Z" fill="#c8102e"/><path d="M50 13v-6m-12 32h24M43 30h14" stroke="#e8b23a" stroke-width="3"/><circle cx="50" cy="8" r="3" fill="#e8b23a"/>',
    '<path d="M34 39V22l8 8 8-14 8 14 8-8v17Z" fill="#e8b23a" stroke="#8a6318" stroke-width="1.5"/><circle cx="50" cy="31" r="3" fill="#c8102e"/>',
  ][rank - 5];
  const half = `${hat}<ellipse cx="50" cy="50" rx="12" ry="13" fill="#f2c9a0"/>
    <circle cx="45.5" cy="48" r="1.6"/><circle cx="54.5" cy="48" r="1.6"/><path d="M45 56q5 3 10 0" fill="none" stroke="#7a3b2a" stroke-width="1.6"/>
    ${rank === 7 ? '<path d="M38 54q12 22 24 0-4 8-12 7t-12-7Z" fill="#4a3426"/>' : ''}${rank === 6 ? '<path d="M38 44q-7 18 2 30M62 44q7 18-2 30" fill="none" stroke="#2a1a12" stroke-width="4"/>' : ''}
    <path d="M24 75q4-16 26-14 22-2 26 14Z" fill="${robe}"/><path d="M50 61 40 75h20Z" fill="#fffdf6"/>
    <path d="M28 71q6-8 10-1t-4 4M72 71q-6-8-10-1t4 4" fill="none" stroke="#e8b23a" stroke-width="2.2"/><circle cx="50" cy="70" r="3" fill="#e8b23a"/>`;
  return `<rect x="21" y="6" width="58" height="138" rx="4" fill="#f6e7bd" stroke="${robe}" stroke-width="2"/>${half}<g transform="rotate(180 50 75)">${half}</g><path d="M22 75h56" stroke="#8a6318"/>`;
}

export function playingSVG({ r, s }) {
  const corner = `<text x="11" y="21" font-size="${RANK[r].length > 1 ? 15 : 19}" font-weight="700" font-family="Georgia,serif" text-anchor="middle" fill="${ink(s)}">${RANK[r]}</text>${pip(s, 11, 33, 0.6)}`;
  let middle;
  if (r < 5) middle = PIPS[r + 6].map(([x, y]) => pip(s, x, y, 0.95)).join('');
  else if (r < 8) middle = figure(r, s);
  else middle = `<circle cx="50" cy="75" r="31" fill="none" stroke="#e8b23a" stroke-width="2" stroke-dasharray="3 3"/>${pip(s, 50, 75, 2.3)}`;
  return svg(`${paper}${middle}${corner}<g transform="rotate(180 50 75)">${corner}</g>`);
}

export const BIR_COLORS = { r: '#e0232f', y: '#f2b705', g: '#1f9e54', b: '#1668c9', w: '#15161c' };
function symbol(v, color, x, y, k) {
  let body;
  if (v === 'skip') body = `<circle r="15" fill="none" stroke="${color}" stroke-width="7"/><path d="M-10 10 10-10" stroke="${color}" stroke-width="7"/>`;
  else if (v === 'rev') body = `<path d="M-16 4v-6q0-8 9-8h11v-8l14 12-14 12V-2H-6v6ZM16-4v6q0 8-9 8H-4v8l-14-12L-4-6v8H6v-6Z" fill="${color}"/>`;
  else if (v === 'wild') body = ['#e0232f', '#1668c9', '#f2b705', '#1f9e54'].map((c, i) => `<path transform="rotate(${i * 90})" d="M0 0h17A17 17 0 0 1 0 17Z" fill="${c}"/>`).join('');
  else body = `<text y="12" font-size="${v.length > 1 ? 30 : 38}" font-weight="900" font-family="Arial Black,system-ui" text-anchor="middle" fill="${color}">${v}</text>`;
  return `<g transform="translate(${x} ${y}) scale(${k})">${body}</g>`;
}

export function birSVG({ c, v }) {
  const bg = BIR_COLORS[c];
  const oval = v === 'wild' || v === '+4'
    ? `<g transform="rotate(32 50 75)"><clipPath id="o"><ellipse cx="50" cy="75" rx="33" ry="55"/></clipPath><g clip-path="url(#o)">${['#e0232f', '#1668c9', '#f2b705', '#1f9e54'].map((col, i) => `<rect x="${i % 2 ? 50 : 0}" y="${i > 1 ? 75 : 0}" width="50" height="75" fill="${col}"/>`).join('')}</g></g>`
    : '<ellipse cx="50" cy="75" rx="33" ry="55" transform="rotate(32 50 75)" fill="#fff"/>';
  const front = v === '+4' || v === 'wild';
  const corner = v === 'wild' ? symbol('wild', '#fff', 16, 20, 0.55) : symbol(v, '#fff', 16, 20, 0.45);
  return svg(`<rect x="1" y="1" width="98" height="148" rx="10" fill="#fff"/><rect x="6" y="6" width="88" height="138" rx="7" fill="${bg}"/>${oval}
    ${symbol(v === 'wild' ? 'Бір' : v, '#0008', 53, 78, v === 'wild' ? 0.9 : 1.35)}${symbol(v === 'wild' ? 'Бір' : v, front ? '#fff' : bg, 50, 75, v === 'wild' ? 0.9 : 1.35)}
    ${corner}<g transform="rotate(180 50 75)">${corner}</g>`);
}

export const BACK = svg('<rect x="1" y="1" width="98" height="148" rx="9" fill="#fffdf6"/><rect x="6" y="6" width="88" height="138" rx="6" fill="#7a1430"/><path d="M50 30C78 40 80 62 50 75 20 62 22 40 50 30ZM50 120C22 110 20 88 50 75c30 13 28 35 0 45Z" fill="none" stroke="#e8b23a" stroke-width="3"/><path d="M50 52c-14-10-26 8-12 14m12-14c14-10 26 8 12 14M50 98c-14 10-26-8-12-14m12 14c14 10 26-8 12-14" fill="none" stroke="#e8b23a" stroke-width="2.5"/><circle cx="50" cy="75" r="6" fill="#e8b23a"/>');
export { SUITS };
