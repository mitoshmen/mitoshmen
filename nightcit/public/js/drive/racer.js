import { tg } from '../money.js';
import * as THREE from 'three';
import { shape, stockMaterial, stockMany } from './stock.js';
import { createDrift } from './drift.js';
import { TOWN } from './towns.js';
import { bestKey, RACES, RIVALS, createPace, createRun, createTrack, showScore } from './races.js';
// Гонки на экране: старт по огням, соперники, ворота, линия на асфальте, место и время. Судит сервер (lib/race.js).
const $ = (id) => document.getElementById(id);
const AHEAD = 24, GAP = 9; // стрелок на асфальте и метров между ними
const clockText = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

export function createRacer({ scene, city, send, note, sound, me, players, own, ready, settle, close }) {
  let tracks = null, race = null, best = {}, invite = null, stage = null;
  const load = () => (tracks ??= fetch(`${TOWN}/races.json`).then((r) => {
    if (!r.ok) throw new Error(`Трассы: ${r.status}`);
    return r.json();
  }).then((all) => Object.fromEntries(Object.entries(all).map(([id, line]) => {
    const track = createTrack(line);
    // линия для карты в углу
    track.route = { x: track.line.map((p) => p[0]), z: track.line.map((p) => p[1]), road: track.line.map((p) => city.roadAt(p[0], p[1], null, p[2]).segment?.road) };
    return [id, track];
  }))).catch((e) => {
    tracks = null;
    throw e;
  }));

  // ---------- ворота, арка, конусы и стрелки ----------
  function build() {
    const mesh = (name) => new THREE.Mesh(shape(name), stockMaterial), group = new THREE.Group();
    const arch = mesh('race_arch'), gates = [mesh('race_gate'), mesh('race_gate')], cones = stockMany(shape('cone'), 10);
    const v = [-0.75, 0, -0.5, 0, 0, 0.35, 0, 0, 0.95, -0.75, 0, 0.1, 0.75, 0, -0.5, 0.75, 0, 0.1]; // стрелка остриём вперёд
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setIndex([0, 1, 2, 0, 2, 3, 4, 2, 1, 4, 5, 2]);
    const arrows = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), AHEAD);
    arrows.setColorAt(0, new THREE.Color());
    arrows.frustumCulled = cones.frustumCulled = false;
    group.add(arch, ...gates, cones, arrows);
    return { group, arch, gates, cones, arrows };
  }
  const o = new THREE.Object3D(), tint = new THREE.Color();
  const stand = (mesh, s, back = Math.PI) => {
    const p = race.track.spot(s);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.h + back;
    mesh.visible = true;
  };
  function gatesUp() {
    const { track, run } = race, { arch, gates } = stage, loop = track.id !== 'mile' && run.next === 0;
    gates.forEach((g, i) => (run.next + i < track.gates.length ? stand(g, track.gates[run.next + i]) : (g.visible = false)));
    if (loop) stand(arch, track.start); // старт; когда его проехали, на том же месте финиш
    else stand(arch, track.finish, 0);
  }
  function arrows() {
    const { track, s, hard } = race, first = Math.ceil((s + 7) / GAP);
    for (let i = 0; i < AHEAD; i++) {
      const at = (first + i) * GAP, p = track.spot(Math.min(at, track.total - 1));
      o.position.set(p.x, p.y + 0.16, p.z);
      o.rotation.set(0, p.h, 0);
      o.scale.set(...(at > track.finish + 20 ? [0, 0, 0] : [1.15, 1, 2.6]));
      o.updateMatrix();
      stage.arrows.setMatrixAt(i, o.matrix);
      // цвет подсказывает скорость: красная — тормозить, жёлтая — отпустить газ
      const k = Math.min(track.line.length - 1, Math.round(at / 6)), over = Math.abs(me().speed) - hard.limits[k];
      stage.arrows.setColorAt(i, tint.set(over > 5 ? 0xff3b30 : over > -1 ? 0xffc53d : 0x35e08a));
    }
    stage.arrows.instanceMatrix.needsUpdate = stage.arrows.instanceColor.needsUpdate = true;
  }

  // ---------- сервер ----------
  async function answer(m) {
    if (m.do === 'tops') return table(m.tops, m.best);
    if (m.do === 'call') return called(m);
    if (m.do === 'late') return note('Эта гонка уже началась. Можно собрать новую: «Дела» → «Гонки»', 4500);
    if (m.do === 'lobby') return lobby(m);
    if (!race || m.n !== race.n) return;
    if (m.do === 'grid') return grid(m);
    if (m.do === 'finish') return finished(m);
    if (m.do === 'table') return rows(m.list);
    if (m.do === 'quit') return race.away.add(m.who);
    if (m.do === 'out') {
      note(m.why, 5000);
      clear();
    }
  }
  async function lobby(m) {
    const at = performance.now() + m.left, slot = m.list.find((r) => r.id === own())?.slot;
    let all;
    try { all = await load(); } catch {
      send({ t: 'race', do: 'leave' });
      return note('Трасса не загрузилась, попробуйте ещё раз');
    }
    if (race?.n === m.n) Object.assign(race, { list: m.list, go: at });
    else {
      clear();
      closed();
      const track = Object.assign(all[m.id], { id: m.id });
      race = { n: m.n, id: m.id, track, run: createRun(track), hard: createPace(track, { power: 9, top: 70, grip: 6 }), list: m.list, slot, go: at, rivals: [], ways: new Map(), away: new Set(), drift: createDrift(), points: 0, s: track.start, lamp: 0, phase: 'wait' };
      if (!stage) stage = build();
      scene.add(stage.group);
      const p = track.slot(slot);
      close();
      settle({ x: p.x, z: p.z, heading: p.h });
      gatesUp();
      for (let i = 0; i < 10; i++) { // конусы вдоль стартовой решётки
        const c = track.spot(track.start - 2 - Math.floor(i / 2) * 4.5, i % 2 ? 3.9 : -3.9);
        o.position.set(c.x, c.y, c.z);
        o.rotation.set(0, i, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        stage.cones.setMatrixAt(i, o.matrix);
      }
      stage.cones.instanceMatrix.needsUpdate = true;
      arrows();
      document.body.classList.add('racing');
      $('d-race').hidden = false;
      $('race-spot').textContent = RACES[m.id].title;
      $('race-time').textContent = '0:00,0';
      $('race-gate').textContent = '';
      $('d-start').hidden = false;
      $('race-end').hidden = true;
      sound.order();
    }
    $('race-names').textContent = m.list.length > 1 ? `На старте: ${m.list.map((r) => r.name).join(', ')}` : 'Ждём соперников. Если никто не приедет, поедете с ботами';
  }
  function grid(m) {
    Object.assign(race, { list: m.list, go: performance.now() + m.left });
    race.rivals = m.rivals.map(({ bot, slot, points }) => {
      const b = RIVALS[bot];
      return { pace: createPace(race.track, b, slot), points, name: b.name, car: { id: `rival${bot}`, order: 40 + bot * 7, kind: b.kind, color: b.color, x: 0, y: 0, z: 0, h: 0, v: 0, climb: 0, signal: 0, hazard: 0, brake: true } };
    });
    $('race-names').textContent = [...m.list.map((r) => r.name), ...race.rivals.map((r) => r.name)].join(', ');
  }
  function called({ n, id, host, left }) {
    if (race || !ready()) return;
    invite = { n, till: performance.now() + left };
    $('call-title').textContent = `${host} зовёт на гонку`;
    $('call-text').textContent = `${RACES[id].title}. ${RACES[id].text}`;
    $('call-bar').getAnimations().forEach((a) => a.cancel());
    $('call-bar').animate([{ scale: '1 1' }, { scale: '0 1' }], { duration: left, fill: 'forwards' });
    $('d-call').hidden = false;
    sound.order();
  }
  const closed = () => {
    invite = null;
    $('d-call').hidden = true;
  };
  const enter = (message) => {
    if (!ready()) return note('Остановитесь и закончите дела: на старт ставят свободную машину', 4500);
    $('race-end').hidden = true;
    send({ t: 'race', ...message });
  };
  $('call-yes').onclick = () => {
    const n = invite?.n;
    closed();
    if (n) enter({ do: 'join', n });
  };
  $('call-no').onclick = closed;
  $('race-quit').onclick = () => quit('Вы сошли с гонки');
  $('race-again').onclick = () => {
    const { id } = race ?? again ?? {};
    if (!id) return;
    clear();
    enter({ do: 'call', id });
  };
  $('race-done').onclick = () => clear();
  let again = null;

  // ---------- таблицы ----------
  function sheet() {
    table({}, best);
    send({ t: 'race', do: 'tops' });
  }
  function table(tops, mine) {
    best = mine ?? best;
    $('race-kinds').replaceChildren(...Object.entries(RACES).map(([id, r]) => {
      const list = el('ol');
      for (const row of tops[id] ?? []) list.append(el('li', { className: row.me ? 'me' : '' }, el('span', { textContent: row.name }), el('b', { textContent: showScore(id, row.score) })));
      const b = el('button', { type: 'button', textContent: 'На старт' });
      b.onclick = () => enter({ do: 'call', id });
      return el('div', {}, el('b', { textContent: r.title }), el('small', { textContent: `${r.text}. Приз до ${tg(r.prize)}` }), list.children.length ? list : el('p', { textContent: 'Рекордов пока нет, поставьте первый' }), el('small', { className: 'own', textContent: best[bestKey(id, TOWN)] ? `Ваш лучший: ${showScore(id, best[bestKey(id, TOWN)])}` : '' }), b);
    }));
  }
  function rows(list) {
    if (!race) return;
    $('race-table').replaceChildren(...list.map((r, i) => el('li', { className: r.id === own() ? 'me' : '' }, el('i', { textContent: r.score === null ? '–' : i + 1 }), el('span', { textContent: r.name }), el('b', { textContent: r.score === null ? (r.gone ? 'сошёл' : 'едет…') : showScore(race.id, r.score) }))));
  }
  function finished({ place, score, prize: sum, record, first }) {
    again = { id: race.id };
    race.phase = 'after';
    race.after = performance.now();
    $('d-race').hidden = $('d-start').hidden = true;
    $('race-place').textContent = `${place}-е место`;
    $('race-score').textContent = `${RACES[race.id].title}: ${showScore(race.id, score)}${first ? '. Рекорд города!' : record ? '. Ваш новый рекорд!' : ''}`;
    $('race-prize').textContent = `+${tg(sum)}`;
    $('race-end').hidden = false;
    best[bestKey(race.id, TOWN)] = record ? score : best[bestKey(race.id, TOWN)];
    sound.coins();
  }
  function clear() {
    if (!race) return;
    race = null;
    scene.remove(stage.group);
    document.body.classList.remove('racing');
    $('d-race').hidden = $('d-start').hidden = $('race-end').hidden = true;
  }
  function quit(text) {
    if (!race) return;
    if (race.phase !== 'after') send({ t: 'race', do: 'leave' });
    clear();
    if (text) note(text, 3500);
  }

  // ---------- каждый кадр ----------
  const since = () => (performance.now() - race.go) / 1000;
  function lights() {
    const left = -since(), n = left > 3 ? 0 : left > 2 ? 1 : left > 1 ? 2 : left > 0 ? 3 : 4;
    $('race-left').textContent = left > 3 ? Math.ceil(left) : n === 4 ? 'Поехали!' : 'Внимание';
    if (n === race.lamp) return;
    race.lamp = n;
    [...$('race-lamps').children].forEach((lamp, i) => (lamp.className = n === 4 ? 'go' : i < n ? 'on' : ''));
    if (n) sound.beep(n === 4);
  }
  function update(before, dt, t) {
    if (invite && performance.now() > invite.till) closed();
    if (!race) return;
    const p = me(), now = since(), { track, run } = race;
    for (const r of race.rivals) {
      const at = r.pace.at(now), c = r.car;
      Object.assign(c, { x: at.x, y: at.y, z: at.z, h: at.h, v: at.v, brake: at.brake || now < 0 });
      r.s = at.s;
    }
    if (race.phase === 'after') {
      if (performance.now() - race.after > 9000 && Math.abs(p.speed) > 6) clear(); // поехал дальше
      return;
    }
    if (now < 1.6) lights();
    else $('d-start').hidden = true;
    if (now < 0) return;
    race.phase = 'run';
    const { s, off } = track.along(p.x, p.z, race.s);
    if (off < 40) race.s = s;
    const slip = race.drift.points;
    race.drift.add(p.slip, Math.abs(p.speed), dt);
    race.points += Math.max(0, race.drift.points - slip);
    const hit = run.move(before, p);
    if (hit?.gate !== undefined) {
      gatesUp();
      sound.beep(false);
    } else if (hit && !race.sent) {
      race.sent = true;
      send({ t: 'race', do: 'done', ms: Math.round((now - dt * (1 - hit.finish)) * 1000) });
    }
    if (t - (race.shown ?? -1) < 0.1) return;
    race.shown = t;
    arrows();
    const points = RACES[race.id].points;
    let place = 1, all = 1 + race.rivals.length;
    if (points) for (const r of race.rivals) place += r.points * Math.min(1, Math.max(0, r.s - track.start) / track.length) > race.points;
    else for (const r of race.rivals) place += r.s > race.s;
    for (const r of race.list) {
      const q = r.id !== own() && !race.away.has(r.id) && players().find((v) => v.id === r.id)?.drive;
      if (!q) continue;
      all++;
      const at = track.along(q.x, q.z, race.ways.get(r.id) ?? track.start).s;
      race.ways.set(r.id, at);
      if (!points) place += at > race.s;
    }
    $('race-spot').textContent = points ? `${Math.round(race.points)} очк.` : `${place} из ${all}`;
    $('race-time').textContent = clockText(now);
    $('race-gate').textContent = off > 45 ? 'Вернитесь на трассу' : run.next < track.gates.length ? `Ворота ${run.next + 1} из ${track.gates.length}` : 'Впереди финиш';
  }

  return {
    answer, update, sheet, quit,
    get on() { return !!race; },
    get hold() { return !!race && race.phase !== 'after' && performance.now() < race.go; }, // красный: машина стоит
    get running() { return race?.phase === 'run' || race?.phase === 'wait'; },
    get slides() { return race?.id === 'drift'; },
    get rivals() { return race?.rivals.map((r) => r.car) ?? []; },
    get route() { return race?.track.route; },
    get from() { return race ? Math.max(0, Math.floor(race.s / 6)) : 0; },
  };
}
