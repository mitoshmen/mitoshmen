// Медицинский колледж изнутри: комнаты из Blender, студенты, тренажёр первой помощи и зачёт по анатомии
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { animate, makeAvatar } from '../avatar.js';
import { grain } from '../kit.js';
import { reflections } from '../props.js';
import { master } from '../volume.js';
import { COLLEGE, PUSHES, QUESTIONS, SCALE, SEATS, SEEN, busy, judge, nearLesson, place, roomAt } from './plan.js';

const $ = (id) => document.getElementById(id);
// кто внутри: имя, внешность, место [x, y], куда лицом, сидит ли
const WHITE = 0xf2f4f6;
const PEOPLE = [
  ['Преподаватель', { g: 0, outfit: 1, hair: 0, hairColor: 0, skin: 1, color: WHITE }, [-13.1, 13.3], 90, false],
  ['Студентка', { g: 1, outfit: 1, hair: 1, hairColor: 0, skin: 1, color: WHITE }, 1, 0, true],
  ['Студент', { g: 0, outfit: 1, hair: 1, hairColor: 1, skin: 2, color: WHITE }, 8, 0, true],
  ['Медсестра', { g: 1, outfit: 1, hair: 0, hairColor: 1, skin: 0, color: WHITE }, [2.3, 16.4], -40, false],
  ['Студентка', { g: 1, outfit: 1, hair: 2, hairColor: 2, skin: 1, color: WHITE }, [8.7, 14.4], 90, false],
  ['Студент', { g: 0, outfit: 0, hair: 2, hairColor: 0, skin: 1, color: 0x2f7fb8 }, 36, 0, true],
  ['Вахтёр', { g: 0, outfit: 1, hair: 0, hairColor: 3, skin: 1, color: 0x2b3150 }, [3.9, 3.45], 180, false],
];

export function createCollege({ scene, world, self, note, weak }) {
  const root = new THREE.Group(), rooms = new Map(), people = [];
  const origin = place(0, 0);
  root.position.set(origin.x, 0, origin.z);
  root.visible = false;
  let loading = null, open = false, day = 1, pane = null, chest = null, press = 0, here = null;

  function look(m, looks) {
    if (looks.has(m.name)) return looks.get(m.name);
    let out;
    if (m.name.startsWith('glow_')) {
      out = new THREE.MeshBasicMaterial({ color: m.color, fog: false });
      if (m.name === 'glow_day') pane = out;
    } else if (m.name === 'steel' || m.name === 'glass') {
      out = m.clone();
      Object.assign(out, { envMap: reflections, envMapIntensity: m.name === 'glass' ? 0.25 : 0.7, vertexColors: true });
      if (m.transparent) out.depthWrite = false;
    } else {
      out = new THREE.MeshLambertMaterial({ color: m.color, vertexColors: true });
      out.color.setRGB(1.16, 1.07, 0.95); // тёплый свет ламп
      grain(out);
    }
    out.name = m.name;
    looks.set(m.name, out);
    return out;
  }
  const load = () => (loading ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/college.glb').then(({ scene: file }) => {
    const looks = new Map();
    file.scale.setScalar(SCALE);
    for (const node of [...file.children]) {
      node.traverse((o) => {
        if (!o.isMesh) return;
        o.material = look(o.material, looks);
        if (o.material.transparent) o.renderOrder = 2;
      });
      if (node.name === 'chest') chest = node;
      else if (node.name !== 'manikin') rooms.set(node.name, node);
    }
    root.add(file);
    scene.add(root);
    if (chest) chest.userData.y = chest.position.y;
    setTime(day);
  }).catch((e) => {
    loading = null;
    throw e;
  }));

  function crowd() {
    if (people.length) return;
    for (const [name, face, at, turn, sit] of weak() ? PEOPLE.filter((_, i) => i % 2 === 0) : PEOPLE) {
      const a = makeAvatar(name, { hat: false, ...face }), spot = Array.isArray(at) ? { ...place(...at), ry: (turn * Math.PI) / 180, y: 0 } : SEATS[at];
      a.root.position.set(spot.x, spot.y, spot.z);
      a.root.rotation.y = spot.ry;
      a.root.visible = false;
      scene.add(a.root);
      people.push({ a, sit, room: roomAt(spot.x, spot.z), spot });
    }
  }
  async function enter() {
    await load();
    crowd();
    open = root.visible = true;
    document.body.classList.add('at-college');
    here = null;
    const [x1, z1, x2, z2] = COLLEGE.room;
    world.away({ x: (x1 + x2) / 2, y: 0, z: (z1 + z2) / 2 }, [x1 - 1, z1 - 1, x2 + 1, z2 + 4], true); // свет ламп от часа не зависит
    world.dim(0.95, 0.34);
  }
  function leave() {
    if (!open) return;
    open = root.visible = false;
    document.body.classList.remove('at-college');
    for (const p of people) p.a.root.visible = false;
    stop();
    world.away(null);
    world.dim(1, 1);
  }
  function setTime(d) {
    day = d;
    pane?.color.setRGB(0.02 + 0.72 * d, 0.03 + 0.84 * d, 0.09 + 0.95 * d);
  }

  // ---------- занятия ----------
  let ctx = null, task = null, times = [], timer = 0, asked = [], right = 0;
  const beep = (freq, loud, long) => {
    try {
      ctx ??= new (window.AudioContext ?? window.webkitAudioContext)();
      ctx.resume?.();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.frequency.value = freq;
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + long);
      o.connect(g).connect(master(ctx));
      o.start(t);
      o.stop(t + long);
    } catch { /* без звука */ }
  };
  const button = (text, act) => Object.assign(document.createElement('button'), { type: 'button', textContent: text, onclick: act });
  function show(title, text, ...buttons) {
    $('lesson-title').textContent = title;
    $('lesson-text').textContent = text;
    $('lesson-row').replaceChildren(...buttons);
  }
  function start(kind) {
    stop();
    task = kind;
    $('lesson').hidden = false;
    if (kind === 'quiz') {
      asked = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 5);
      right = 0;
      return ask(0);
    }
    times = [];
    $('lesson-heart').hidden = false;
    $('lesson-heart').textContent = '❤';
    const push = button('Нажать', null);
    push.id = 'lesson-push';
    push.onpointerdown = (e) => {
      e.preventDefault();
      pump();
    };
    show('Непрямой массаж сердца', `Нажимайте в такт сердцу: ${PUSHES} раз, 100–120 в минуту. На компьютере — пробел`, push);
    timer = setInterval(() => {
      $('lesson-heart').classList.toggle('beat');
      beep(880, 0.05, 0.06);
    }, 60000 / 110);
  }
  function pump() {
    if (task !== 'cpr') return;
    const t = performance.now() / 1000;
    if (times.length && t - times.at(-1) > 3) times = []; // отвлеклись — сначала
    times.push(t);
    press = 1;
    beep(120, 0.3, 0.09);
    const n = times.length, beat = n > 3 ? Math.round((60 * 3) / (t - times[n - 4])) : 0;
    $('lesson-text').textContent = `${n} из ${PUSHES}${beat ? `, темп ${beat} в минуту${beat < 100 ? ' — быстрее' : beat > 120 ? ' — медленнее' : ' — хорошо'}` : ''}`;
    if (n < PUSHES) return;
    const r = judge(times);
    stop(true);
    show(r.passed ? '✅ Зачёт' : 'Ещё раз', `Средний темп ${r.beat} в минуту, в такт ${r.good}% нажатий.${r.passed ? ' Так держать!' : ' Нужно 100–120 в минуту и ровно.'}`, button('Повторить', () => start('cpr')), button('Закрыть', () => stop()));
  }
  function ask(i) {
    if (i === asked.length) {
      show(right >= 4 ? '✅ Зачёт по анатомии' : 'Пока не зачёт', `Верных ответов: ${right} из ${asked.length}`, button('Ещё раз', () => start('quiz')), button('Закрыть', () => stop()));
      return;
    }
    const [q, yes, ...no] = asked[i], options = [yes, ...no].sort(() => Math.random() - 0.5);
    const row = options.map((o) => button(o, () => {
      for (const b of row) {
        b.disabled = true;
        if (b.textContent === yes) b.className = 'yes';
        else if (b.textContent === o) b.className = 'no';
      }
      right += o === yes;
      beep(o === yes ? 880 : 220, 0.15, 0.2);
      setTimeout(() => task === 'quiz' && ask(i + 1), 1100);
    }));
    show(`Вопрос ${i + 1} из ${asked.length}`, q, ...row);
  }
  function stop(keep = false) {
    clearInterval(timer);
    task = keep ? 'done' : null;
    $('lesson-heart').hidden = true;
    if (!keep) $('lesson').hidden = true;
  }
  $('lesson-close').onclick = () => stop();
  $('lesson-open').onclick = () => {
    const kind = nearLesson(self.x, self.z);
    if (kind) start(kind);
  };
  addEventListener('keydown', (e) => {
    if (!open || e.repeat || (e.target instanceof Element && e.target.matches('input'))) return;
    if (e.code === 'Space' && task === 'cpr') {
      e.preventDefault();
      pump();
    } else if (e.code === 'Escape' && task) stop();
    else if (e.code === 'KeyF' && !task && !$('lesson-open').hidden) $('lesson-open').click();
  });

  return {
    load, enter, leave, setTime, blocked: busy,
    get open() { return open; },
    seats: SEATS,
    // раз в кадр, пока гость внутри
    frame(dt, t) {
      const room = open ? roomAt(self.x, self.z) : null;
      if (!open) return;
      if (room !== here) {
        here = room;
        for (const [name, node] of rooms) node.visible = SEEN[room].includes(name);
        for (const p of people) p.a.root.visible = SEEN[room].includes(p.room);
      }
      for (const p of people) if (p.a.root.visible) animate(p.a, t + p.spot.x, dt, false, p.sit);
      const near = nearLesson(self.x, self.z);
      $('lesson-open').hidden = !near || !!task;
      if (near) $('lesson-open').textContent = near === 'cpr' ? '❤ Первая помощь' : '🦴 Зачёт по анатомии';
      if (task && !near) stop();
      press = Math.max(0, press - dt * 6);
      if (chest) chest.position.y = chest.userData.y - Math.sin(Math.min(1, press) * Math.PI * 0.5) * 0.05;
    },
  };
}
