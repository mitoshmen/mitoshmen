// Медеу и Шымбулак: своя сцена с настоящим рельефом. Каток, лестница на плотину, канатки, лыжи и доска.
// Рельеф и карта — tools/build_tau.py, модели — tools/build_tau_models.py, правила и физика — plan.js.
import { put as write } from '../lang.js';
import { tg } from '../money.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { pulse } from '../drive/stock.js';
import { dressTrees, loadTrees } from '../drive/trees.js';
import { air } from '../drive/season.js';
import { LEVELS, QUALITY, guess, loadSettings, recall, remember } from '../drive/settings.js';
import { createLand } from './land.js';
import { createThings, paintLights } from './things.js';
import { createRider } from './rider.js';
import { createSound } from './sound.js';
import { BOARD, COURSES, LIFT, LIFTS, LIMIT, MISS, RINK, SEA, SKATE, SKI, WALK, createCourse, createRelief, createWalls, crossed, glide, inStadium, medal, onRink, rider, settle, spotsOf, treeHit } from './plan.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const MEDALS = { gold: '🥇 Золото', silver: '🥈 Серебро', bronze: '🥉 Бронза', none: 'Без медали' };
const PLACE = [[-2560, 'Канатка на Шымбулак'], [-1960, 'Медеу'], [-1330, 'Плотина'], [900, 'Дорога на Шымбулак'], [1330, 'Шымбулак'], [2480, 'Трассы Шымбулака'], [9999, 'Перевал Талғар']];

export function createTau({ renderer, send, note, keys, stick, view, me, others, day, muted, exit, did }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.3, 42000), sound = createSound();
  let loading = null, active = false, land, things, plan, relief, walls, spots, courses, self = null, line = null, race = null, level = 'mid', town = null, sent = 0, lit = -1, near = null, looked = 0, seat = null, wide = 0, told = 0, breath = 1, slow = { n: 0, sum: 0 }, asked = false, jump = false, tops = {}, best = {};
  const r = rider(0, 0), eye = new THREE.Vector3(), aim = new THREE.Vector3(), crowd = new Map();
  let mode = WALK;

  // ---------- загрузка ----------
  async function build() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), pics = new THREE.TextureLoader();
    await MeshoptSimplifier.ready;
    const [raw, data, glb, ground, snow] = await Promise.all([
      fetch('tau/height.bin').then((a) => (a.ok ? a.arrayBuffer() : Promise.reject(new Error('рельеф не загрузился')))),
      fetch('tau/plan.json').then((a) => a.json()), loader.loadAsync('models/tau.glb'), pics.loadAsync('tau/ground.webp'), pics.loadAsync('img/almaty/snow.jpg'), loadTrees(),
    ]);
    plan = settle(data);
    relief = createRelief(raw);
    const nodes = new Map(glb.scene.children.map((n) => [n.name, n])), far = nodes.get('far');
    nodes.delete('far');
    things = createThings(scene, relief, plan, nodes, guess(matchMedia('(pointer: coarse)').matches, navigator) !== 'tiny');
    land = createLand(scene, relief, { ground, snow, far, lights: paintLights(plan), touch: matchMedia('(pointer: coarse)').matches });
    walls = createWalls(plan);
    spots = spotsOf(plan);
    courses = Object.fromEntries(Object.keys(COURSES).map((id) => [id, createCourse(plan, id)]));
    fillList();
  }
  const load = () => (loading ??= build().catch((e) => {
    loading = null;
    throw e;
  }));

  // ---------- вход и выход ----------
  async function enter() {
    $('tau-load').hidden = false;
    try {
      await load();
      const s = loadSettings();
      level = s.quality !== 'auto' ? s.quality : recall() ?? guess(matchMedia('(pointer: coarse)').matches, navigator);
      asked = s.quality === 'auto';
      const who = me();
      self = createRider('', who.look, things);
      scene.add(self.root);
      active = true;
      dressTrees('winter');
      town = { ratio: renderer.getPixelRatio(), tone: renderer.toneMapping, exposure: renderer.toneMappingExposure, shadow: [renderer.shadowMap.enabled, renderer.shadowMap.autoUpdate] };
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1;
      setLevel();
      lit = -1;
      light();
      stand('home');
      camera.position.set(r.x, r.y + 3, r.z);
      land.shape(camera.position, true);
      land.grow(camera.position, true);
      await renderer.compileAsync(scene, camera);
    } catch (e) {
      if (active) leave();
      throw e;
    } finally {
      $('tau-load').hidden = true;
    }
    hello();
    document.body.classList.add('at-tau');
    note('Канатка поднимет на Шымбулак. Все места — «Что здесь есть»', 5000);
  }
  const hello = () => active && send({ t: 'tau' });
  function leave() {
    if (!active) return;
    active = false;
    quit();
    alight();
    sound.off();
    scene.remove(self.root);
    self = null;
    for (const [id, o] of crowd) scene.remove(o.root), crowd.delete(id);
    send({ t: 'tau', off: true });
    document.body.classList.remove('at-tau', 'on-snow');
    $('tau-hud').hidden = $('tau-list').hidden = true;
    renderer.setPixelRatio(town.ratio);
    renderer.toneMapping = town.tone;
    renderer.toneMappingExposure = town.exposure;
    [renderer.shadowMap.enabled, renderer.shadowMap.autoUpdate] = town.shadow;
    renderer.shadowMap.needsUpdate = true;
    dispatchEvent(new Event('resize'));
  }
  function setLevel() {
    const q = LEVELS.indexOf(level);
    renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[level].ratio, 1.75));
    renderer.setSize(innerWidth, innerHeight, false);
    land.level(q);
    things.level(q);
    renderer.shadowMap.enabled = renderer.shadowMap.autoUpdate = q > 1;
    slow = { n: 0, sum: 0 };
  }
  // кадры идут медленно — рисуем проще
  function tune(dt) {
    if (!asked || document.hidden || dt > 0.09 || level === 'tiny') return;
    if (++slow.n > 40) slow.sum += dt;
    if (slow.n < 160) return;
    if (slow.sum / 120 > 0.034) {
      level = LEVELS[LEVELS.indexOf(level) - 1];
      remember(level);
      setLevel();
    } else slow = { n: 0, sum: 0 };
  }
  function light() {
    const now = day();
    if (Math.abs(now - lit) < 0.004) return;
    lit = now;
    land.set(now);
    things.set(now);
    pulse.night.value = 1 - now;
    air.uCover.value = 1; // в горах всегда снег
    air.uSoak.value = air.uRain.value = 0;
    pulse.skyTone.value.copy(scene.fog.color);
  }

  // ---------- переходы ----------
  function wearing(to) {
    mode = to;
    Object.assign(r, { vx: 0, vz: 0, vy: 0, lean: 0, tuck: 0, slide: 0, high: 0, flew: 0, down: 0, speed: 0 });
    land.lift('l');
    land.lift('r');
    document.body.classList.toggle('on-snow', to === SKI || to === BOARD);
  }
  function place(x, z, h) {
    Object.assign(r, { x, z, h, y: relief.height(x, z) });
    view.yaw = h + Math.PI;
    view.pitch = 0.16;
    looked = 0;
    camera.position.set(x - Math.sin(h) * 6, r.y + 3, z - Math.cos(h) * 6);
  }
  function stand(id) {
    const s = spots.find((v) => v.id === id);
    wearing(id === 'rink' ? SKATE : COURSES[id]?.gear === SKI ? SKI : WALK);
    place(s.x, s.z, s.h);
    land.shape(camera.position, true);
  }
  // тёмная вуаль, пока под ней меняется место
  let veiled = false;
  function through(change) {
    if (veiled) return;
    veiled = true;
    keys.clear();
    $('lift-veil').classList.add('on');
    setTimeout(() => {
      if (active) change();
      $('lift-veil').classList.remove('on');
      veiled = false;
    }, 420);
  }

  // ---------- канатка ----------
  function board(spot) {
    line = things.lines[spot.lift];
    const from = spot.up ? 4 : line.L + line.arc + 4;
    // ближайшая к перрону кабина: на кресельной линии ждём кабину, если на ногах коньки или лыжи — всё равно
    let pick = null;
    for (const q of line.seats) {
      const u = (((q.u + line.clock - from) % line.loop) + line.loop) % line.loop, gap = Math.min(u, line.loop - u);
      if (!pick || gap < pick.gap) pick = { q, gap, u: u > line.loop / 2 ? u - line.loop : u };
    }
    line.clock -= pick.u;
    seat = { ...pick.q, up: spot.up, spot, gone: 0, was: mode };
    wearing(LIFT);
    if (spot.lift === 'gondola') send({ t: 'ride' });
    looked = 0;
    view.yaw = line.place(seat.u + line.clock).h + Math.PI - 0.5;
    view.pitch = 0.05;
    sound.bell();
    note(spot.up ? `Едем: ${LIFTS[line.id].high}` : `Едем: ${LIFTS[line.id].low}`, 3000);
  }
  function alight() {
    const old = line;
    line = seat = null;
    return old;
  }
  function arrive() {
    const { up, spot, was } = seat, id = alight().id, to = spots.find((s) => s.id === `${id}_${up ? 'high' : 'low'}`);
    wearing(was === SKI || was === BOARD ? was : WALK);
    // сходим на ту сторону, где трасса: вперёд по ходу
    place(to.x, to.z, to.h);
    sound.bell();
    note(up && id === 'combi2' ? 'Перевал Талғар, 3 180 м. Отсюда три с половиной километра вниз' : `${up ? LIFTS[id].high : LIFTS[id].low}${up && spot.lift === 'gondola' ? ': прокат лыж — кнопка справа' : ''}`, 5000);
  }

  // ---------- забеги ----------
  function begin(id) {
    const c = courses[id], g = c.gates[0], back = c.gear === SKI ? 2.5 : 1;
    const gear = c.gear === SKI && mode === BOARD ? BOARD : c.gear;
    wearing(gear);
    place(g.x - Math.sin(g.h) * back, g.z - Math.cos(g.h) * back, g.h);
    race = { c, i: 1, t: 0, wait: 3.2, miss: 0, said: 4 };
    breath = 1;
    things.gates(c);
    things.point(c.gates[1]);
    $('tau-list').hidden = $('tau-result').hidden = true;
  }
  function quit(text) {
    if (!race) return;
    if (race.t) send({ t: 'slope', do: 'off' });
    race = null;
    things.gates(null);
    things.point(null);
    $('tau-race').hidden = true;
    if (text) note(text);
  }
  function racing(dt, ax, az) {
    if (!race) return;
    const { c } = race;
    if (race.wait > 0) {
      race.wait -= dt;
      const n = Math.ceil(race.wait - 0.2);
      if (n !== race.said) {
        race.said = n;
        sound.ding(n > 0 ? 620 : 1240, n > 0 ? 0.12 : 0.5);
        $('tau-count').textContent = n > 0 ? n : 'Пошёл!';
        $('tau-count').hidden = false;
        if (n <= 0) setTimeout(() => ($('tau-count').hidden = true), 700);
      }
      if (race.wait > 0.2) return;
      race.wait = 0;
      send({ t: 'slope', do: 'go', id: c.id });
      return;
    }
    race.t += dt;
    const g = c.gates[race.i], hit = crossed(g, ax, az, r.x, r.z);
    if (hit) {
      race.i++;
      if (hit < 0) race.miss++, sound.ding(260, 0.25), note(`Мимо ворот: +${MISS} с`, 1500);
      else sound.ding(980, 0.08);
      if (race.i >= c.gates.length) return finish();
      things.point(c.gates[race.i]);
    }
    if (Math.hypot(r.x - g.x, r.z - g.z) > 420 || race.t > c.bronze * 4) quit('Забег окончен: вы ушли с трассы');
  }
  function finish() {
    const { c, t, miss } = race, time = t + miss * MISS, m = medal(c.id, time);
    send({ t: 'slope', do: 'done', id: c.id, ms: Math.round(t * 1000), miss });
    race = null;
    things.gates(null);
    things.point(null);
    $('tau-race').hidden = true;
    sound.bell();
    if (c.gear === SKATE) did('skate');
    result(c, `${MEDALS[m]}: ${clock(time)}`, miss ? `Ворот мимо: ${miss}, это +${miss * MISS} с` : 'Чисто, без пропусков');
  }
  let card = 0;
  function result(c, head, text) {
    $('tau-result').hidden = false;
    $('tau-title').textContent = c.title;
    $('tau-time').textContent = head;
    $('tau-more').textContent = text;
    clearTimeout(card);
    card = setTimeout(() => ($('tau-result').hidden = true), 7000);
  }
  // сервер посчитал забег
  function answer(m) {
    if (m.tops) tops = m.tops;
    if (m.best) best = m.best;
    if (active && m.do === 'done') result(COURSES[m.id], `${MEDALS[m.medal]}: ${clock(m.ms / 1000)}`, `+${tg(m.prize)}${m.record ? ', ваш рекорд' : ''}${m.place ? `, ${m.place}-е место сегодня` : ''}`);
    if (active && m.do === 'out') note('Забег не засчитан', 3000);
    if (spots) fillList();
  }

  // ---------- список мест ----------
  function fillList() {
    $('tau-places').replaceChildren(...spots.filter((s) => s.title).map((s) => {
      const b = document.createElement('button'), more = document.createElement('small'), top = s.course && tops[s.course]?.[0], own = s.course && best[s.course];
      b.type = 'button';
      b.textContent = s.title;
      more.textContent = s.course ? [`золото ${clock(COURSES[s.course].gold).replace(/\.0$/, '')}`, own && `вы ${clock(own / 1000)}`, top && `сегодня первый ${top.name} ${clock(top.score / 1000)}`].filter(Boolean).join(', ') : `${Math.round((relief.height(s.x, s.z) + SEA) / 10) * 10} м`;
      b.append(more);
      b.onclick = () => {
        $('tau-list').hidden = true;
        through(() => {
          quit();
          alight();
          stand(s.id);
        });
      };
      return b;
    }));
  }

  // ---------- кнопки ----------
  function use() {
    if (!near || line || race) return;
    if (near.id === 'home') return exit();
    if (near.id === 'ice') return through(() => (stand('rink'), note('Держите ход. Круг на время — кнопка у линии старта', 4000)));
    if (near.id === 'off') return through(() => stand('ice'));
    if (near.lift) return board(near);
    if (near.course) begin(near.course);
  }
  const put = (to) => {
    if (line || race || mode === SKATE) return;
    wearing(mode === to ? WALK : to);
    r.y = relief.height(r.x, r.z);
    if (mode !== WALK) {
      // лицом вниз по склону: сразу поедем
      const g = relief.ground(r.x, r.z);
      if (Math.hypot(g.dx, g.dz) > 0.05) r.h = Math.atan2(-g.dx, -g.dz);
      if (told++ < 2) note(matchMedia('(pointer: coarse)').matches ? 'Джойстик вбок — поворот, вверх — стойка и толчок, вниз — тормоз' : 'A и D — поворот, W — стойка и толчок, S — тормоз, пробел — прыжок', 5000);
    }
  };
  $('tau-act').onclick = use;
  $('tau-ski').onclick = () => put(SKI);
  $('tau-board').onclick = () => put(BOARD);
  $('tau-jump').onpointerdown = () => (jump = true);
  $('tau-open').onclick = () => {
    $('tau-list').hidden = !$('tau-list').hidden;
    if (!$('tau-list').hidden) send({ t: 'slope', do: 'tops' });
  };
  $('tau-close').onclick = () => ($('tau-list').hidden = true);
  $('tau-skip').onclick = () => (line ? through(arrive) : quit('Забег остановлен'));
  let running = false;
  $('tau-run').onclick = () => {
    running = !running;
    $('tau-run').ariaPressed = String(running);
  };
  function key(code) {
    if (code === 'KeyF' || code === 'KeyE') use();
    if (code === 'Digit1') put(SKI);
    if (code === 'Digit2') put(BOARD);
    if (code === 'Space') jump = true;
    if (code === 'KeyM') $('tau-open').click();
    if (code === 'Escape') $('tau-list').hidden = true;
  }

  // ---------- ходьба, коньки, лыжи ----------
  const down = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
  const solid = (x, z) => walls(x, z) || inStadium(x, z) || Math.abs(x) >= LIMIT.x || Math.abs(z) >= LIMIT.z || !!treeHit(relief, x, z, 0.5);
  function walk(dt, side, fwd) {
    const len = Math.min(1, Math.hypot(side, fwd)), fast = running || keys.has('ShiftLeft') || keys.has('ShiftRight');
    let v = 0;
    if (len > 0.15) {
      const a = Math.atan2(-Math.sin(view.yaw) * fwd + Math.cos(view.yaw) * side, -Math.cos(view.yaw) * fwd - Math.sin(view.yaw) * side), g = relief.ground(r.x, r.z), rise = g.dx * Math.sin(a) + g.dz * Math.cos(a);
      const sprint = fast && breath > 0 && !race?.tired;
      v = (sprint ? 6.2 : 3.5) * Math.max(0.35, len) / (1 + Math.max(0, rise) * 0.5 + Math.max(0, rise - 0.7) * 5);
      breath = clamp(breath + dt * (sprint ? -0.05 - Math.max(0, rise) * 0.25 : 0.05), 0, 1);
      if (race) race.tired = breath <= 0 || (race.tired && breath < 0.3);
      r.h += wrap(a - r.h) * Math.min(1, dt * 12);
      const dx = Math.sin(a) * v * dt, dz = Math.cos(a) * v * dt, stuck = solid(r.x, r.z);
      if (stuck || !solid(r.x + dx, r.z)) r.x += dx; else v *= 0.6;
      if (stuck || !solid(r.x, r.z + dz)) r.z += dz; else v *= 0.6;
    } else breath = Math.min(1, breath + dt * 0.12);
    r.speed = v;
    r.y = relief.height(r.x, r.z);
  }
  function skate(dt, side, fwd) {
    const len = Math.min(1, Math.hypot(side, fwd)), push = len > 0.15, a = push ? Math.atan2(-Math.sin(view.yaw) * fwd + Math.cos(view.yaw) * side, -Math.cos(view.yaw) * fwd - Math.sin(view.yaw) * side) : r.h;
    const grip = 1 - Math.exp(-dt * (push ? 1.05 : 0.35)), top = push ? 10.6 * len : 0;
    r.vx += (Math.sin(a) * top - r.vx) * grip;
    r.vz += (Math.cos(a) * top - r.vz) * grip;
    if (onRink(r.x + r.vx * dt, r.z, -0.7)) r.x += r.vx * dt; else r.vx *= -0.3;
    if (onRink(r.x, r.z + r.vz * dt, -0.7)) r.z += r.vz * dt; else r.vz *= -0.3;
    r.speed = Math.hypot(r.vx, r.vz);
    const was = r.h;
    if (r.speed > 0.5) r.h += wrap(Math.atan2(r.vx, r.vz) - r.h) * Math.min(1, dt * 9);
    r.lean += (clamp(-wrap(r.h - was) / Math.max(dt, 0.001) * 0.9, -1, 1) - r.lean) * Math.min(1, dt * 5);
    r.y = 0.06;
    if (r.speed > 4 && Math.random() < dt * 14) land.kick(r.x, r.y, r.z, -r.vx * 0.1, 0.5, -r.vz * 0.1, 1);
  }
  function slide(dt, side, fwd) {
    const input = { turn: side, tuck: Math.max(0, fwd), brake: Math.max(0, -fwd), jump: jump && r.high < 0.12 };
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    for (let i = 0; i < steps; i++) {
      const event = glide(r, input, relief, dt / steps, mode);
      input.jump = false;
      if (event === 'land') {
        sound.thud(Math.min(1, r.hit / 9));
        land.kick(r.x, r.y, r.z, r.vx * 0.3, 2, r.vz * 0.3, 14);
        const skew = r.speed > 5 ? Math.abs(wrap(Math.atan2(r.vx, r.vz) - r.h)) : 0;
        if (r.hit > 10 || skew > 1.1) crash(0.4);
        else if (r.flew > 1.1) note(`Полёт ${r.flew.toFixed(1)} с`, 2000);
        r.flew = 0;
      }
    }
    if (r.high < 2 && !r.down) {
      const tree = treeHit(relief, r.x, r.z, 0.6), house = !tree && (walls(r.x, r.z, 0.2) || inStadium(r.x, r.z));
      if (tree || house) {
        const back = tree ? Math.atan2(r.x - tree.x, r.z - tree.z) : Math.atan2(-r.vx, -r.vz), v = r.speed;
        r.x += Math.sin(back) * (tree ? 0.8 : 1.4);
        r.z += Math.cos(back) * (tree ? 0.8 : 1.4);
        r.vx = Math.sin(back) * Math.min(3, v * 0.25);
        r.vz = Math.cos(back) * Math.min(3, v * 0.25);
        if (v > 5) crash(1);
      }
    }
    // снег из-под кантов и следы
    if (r.high < 0.12) {
      const spray = clamp(r.slide * 0.22 + (input.brake ? r.speed * 0.06 : 0), 0, 2.4);
      if (spray > 0.35 && Math.random() < 0.8) {
        const out = Math.sign(r.vx * Math.cos(r.h) - r.vz * Math.sin(r.h)) || 1;
        land.kick(r.x, r.y, r.z, r.vx * 0.35 + Math.cos(r.h) * out * spray, 0.7 + spray * 0.7, r.vz * 0.35 - Math.sin(r.h) * out * spray, Math.ceil(spray * 1.6));
      }
      const c = Math.cos(r.h), s = Math.sin(r.h);
      if (mode === SKI) for (const [k, o] of [['l', 0.13], ['r', -0.13]]) land.mark(k, r.x + c * o, r.z - s * o, r.h, 0.05 + Math.min(0.1, r.slide * 0.03));
      else land.mark('l', r.x, r.z, r.h, 0.12 + Math.min(0.16, r.slide * 0.04));
    } else land.lift('l'), land.lift('r');
  }
  function crash(hard) {
    r.down = 0.8 + hard;
    sound.thud(1);
    land.kick(r.x, r.y, r.z, r.vx * 0.4, 2.4, r.vz * 0.4, 26);
    note('Осторожнее!', 1400);
  }

  // ---------- камера ----------
  function look(dt) {
    const riding = mode === LIFT, snow = mode === SKI || mode === BOARD, moving = snow || mode === SKATE;
    if (view.dragging) looked = 2.2;
    else looked = Math.max(0, looked - dt);
    if (moving && !looked && r.speed > 1.5) { // камера сама встаёт за спину по ходу
      view.yaw += wrap(Math.atan2(r.vx, r.vz) + Math.PI - view.yaw) * Math.min(1, dt * (snow ? 3.2 : 1.6));
      const g = relief.ground(r.x, r.z), slope = -(g.dx * r.vx + g.dz * r.vz) / r.speed;
      view.pitch += ((snow ? 0.14 + Math.atan(slope) * 0.75 : 0.2) - view.pitch) * Math.min(1, dt * 2.2);
    }
    const dx = -Math.sin(view.yaw) * Math.cos(view.pitch), dy = -Math.sin(view.pitch), dz = -Math.cos(view.yaw) * Math.cos(view.pitch), first = view.first && !r.down;
    aim.set(r.x, r.y + (riding ? 1.35 : snow ? 1.35 : 1.62), r.z);
    const want = (camera.aspect < 1 ? 74 : 62) + (snow ? clamp(r.speed - 8, 0, 24) * 0.75 : 0);
    wide += (want - wide) * (wide ? Math.min(1, dt * 3) : 1);
    if (Math.abs(camera.fov - wide) > 0.05) {
      camera.fov = wide;
      camera.updateProjectionMatrix();
    }
    self.root.visible = !first;
    if (first) {
      camera.position.copy(aim);
      if (!riding) camera.position.x += Math.sin(r.h) * 0.12, camera.position.z += Math.cos(r.h) * 0.12;
      camera.lookAt(aim.x + dx, aim.y + dy, aim.z + dz);
      return;
    }
    const far = riding ? 9.5 : snow ? 5.4 + r.speed * 0.07 : mode === SKATE ? 5.6 : 5;
    let dist = 1.2;
    for (let d = 1.2; d <= far; d += 0.4) {
      const x = aim.x - dx * d, y = aim.y + 0.45 - dy * d, z = aim.z - dz * d;
      if (y < relief.height(x, z) + 0.5 || (!riding && walls(x, z, 0.3) && y < relief.height(x, z) + 9)) break;
      dist = d;
    }
    eye.set(aim.x - dx * dist, aim.y + 0.45 - dy * dist, aim.z - dz * dist);
    camera.position.copy(eye);
    camera.lookAt(aim.x, aim.y + 0.35, aim.z);
  }

  // ---------- надписи ----------
  const text = (id, v) => write($(id), v);
  function hud() {
    const snow = mode === SKI || mode === BOARD, riding = mode === LIFT;
    near = riding || race || veiled ? null : mode === SKATE ? skateSpot() : spots.filter((s) => s.r && Math.hypot(s.x - r.x, s.z - r.z) < s.r).sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z))[0] ?? null;
    $('tau-act').hidden = !near;
    if (near) text('tau-act', near.text);
    $('tau-ski').hidden = $('tau-board').hidden = riding || !!race || mode === SKATE;
    text('tau-ski', mode === SKI ? '🥾 Снять лыжи' : '🎿 Лыжи');
    text('tau-board', mode === BOARD ? '🥾 Снять доску' : '🏂 Доска');
    $('tau-jump').hidden = !snow;
    $('tau-run').hidden = mode !== WALK;
    $('tau-open').hidden = riding || !!race;
    $('tau-skip').hidden = !riding && !race;
    text('tau-skip', riding ? '⏩ Сразу на станцию' : '✕ Закончить забег');
    text('tau-speed', riding ? '' : `${Math.round(r.speed * 3.6)}`);
    $('tau-unit').hidden = riding;
    text('tau-high', `${Math.round(r.y + SEA)} м`);
    text('tau-where', riding ? LIFTS[line.id][seat.up ? 'high' : 'low'] : PLACE.find(([z]) => r.z < z)?.[1] ?? 'Трассы Шымбулака');
    $('tau-race').hidden = !race || race.wait > 0;
    if (race && !race.wait) {
      text('tau-clock', clock(race.t + race.miss * MISS));
      const { c } = race;
      text('tau-goal', race.c.gear === WALK ? `Силы ${Math.round(breath * 100)} %` : `Ворота ${race.i} из ${c.gates.length - 1}`);
      const t = race.t + race.miss * MISS, next = ['gold', 'silver', 'bronze'].find((k) => t <= c[k]);
      text('tau-aim', next ? `${MEDALS[next]} до ${clock(c[next])}` : 'Просто доедьте');
    }
  }
  function skateSpot() {
    const g = courses.lap.gates[0];
    if (Math.hypot(r.x - g.x, r.z - g.z) < 11) return { course: 'lap', text: COURSES.lap.text };
    return Math.hypot(r.x - spots.find((s) => s.id === 'rink').x, r.z - spots.find((s) => s.id === 'rink').z) < 13 ? { id: 'off', text: '🥾 Уйти со льда' } : null;
  }

  // ---------- друзья ----------
  function friends(dt) {
    const seen = new Set();
    for (const p of others()) {
      if (p.at !== 'tau') continue;
      seen.add(p.id);
      let o = crowd.get(p.id);
      if (!o) {
        o = createRider(p.name, p.look, things);
        Object.assign(o, { x: p.x, y: p.y, z: p.z, h: p.ry, speed: 0 });
        scene.add(o.root);
        crowd.set(p.id, o);
      }
      if (Math.hypot(p.x - o.x, p.z - o.z) > 60) Object.assign(o, { x: p.x, y: p.y, z: p.z });
      const k = Math.min(1, dt * 9), x = o.x + (p.x - o.x) * k, z = o.z + (p.z - o.z) * k, gone = Math.hypot(x - o.x, z - o.z) / Math.max(dt, 0.001), turn = wrap(p.ry - o.h);
      o.speed += (gone - o.speed) * Math.min(1, dt * 5);
      Object.assign(o, { x, z, y: o.y + ((p.y ?? 0) - o.y) * k, h: o.h + turn * k });
      const g = relief.ground(x, z), g0 = p.g & 7;
      o.update({ mode: g0, x, y: o.y, z, h: o.h, speed: o.speed, lean: clamp(-turn * 3, -1, 1), tuck: p.g & 8 ? 1 : 0, high: o.y - g.y, pitch: -Math.atan(g.dx * Math.sin(o.h) + g.dz * Math.cos(o.h)), box: p.g & 16 ? 2 : 1 }, dt);
    }
    for (const [id, o] of crowd) if (!seen.has(id)) scene.remove(o.root), crowd.delete(id);
  }

  // ---------- кадр ----------
  function frame(dt, t) {
    const aspect = innerWidth / innerHeight;
    if (Math.abs(camera.aspect - aspect) > 0.001) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight, false);
    }
    $('tau-hud').hidden = false;
    const side = clamp(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x, -1, 1), fwd = clamp(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - stick.y, -1, 1), ax = r.x, az = r.z, locked = veiled || race?.wait > 0;
    let push = false;
    things.frame(dt, t, camera.position, line?.id);
    if (mode === LIFT) {
      seat.gone += dt;
      const p = line.place(seat.u + line.clock), u = (((seat.u + line.clock) % line.loop) + line.loop) % line.loop;
      Object.assign(r, { x: p.x, y: p.y - (seat.box ? 4.12 : 3.94), z: p.z, h: p.h, speed: 0 });
      if ((seat.up ? u > line.L - 6 && u < line.L + line.arc : u > line.loop - line.arc - 6 || u < 2) && seat.gone > 4) arrive();
    } else if (locked) r.speed = 0;
    else if (mode === WALK) walk(dt, side, fwd);
    else if (mode === SKATE) skate(dt, side, fwd);
    else {
      slide(dt, side, fwd);
      push = fwd > 0.1 && r.speed < 4.8 && r.high < 0.1;
    }
    jump = false;
    racing(dt, ax, az);
    const g = relief.ground(r.x, r.z), pitch = -Math.atan(g.dx * Math.sin(r.h) + g.dz * Math.cos(r.h));
    self.update({ mode, x: r.x, y: r.y, z: r.z, h: r.h, speed: r.speed, tuck: push ? 0 : r.tuck, lean: r.lean, high: r.high, pitch, box: 0, push }, dt);
    if (r.down) self.root.rotation.x = Math.sin(Math.min(1, r.down) * Math.PI * 0.5) * 0.9;
    look(dt);
    friends(dt);
    if ((sent += dt) > 0.1) {
      sent = 0;
      send({ t: 'move', x: r.x, y: r.y, z: r.z, ry: r.h, g: mode | (r.tuck > 0.5 ? 8 : 0) | (seat && !seat.box ? 16 : 0) });
    }
    pulse.time.value = t;
    light();
    land.frame(dt, t, camera.position, r, renderer.domElement.height);
    sound.wind(muted() ? 0 : mode === SKI || mode === BOARD ? r.speed : mode === SKATE ? r.speed * 0.4 : 0, r.high < 0.12 ? r.slide + (fwd < 0 ? 3 : 0) : 0);
    hud();
    renderer.render(scene, camera);
    tune(dt);
  }

  const dressed = (id) => { // переоделся: соберём заново в следующем кадре
    const o = crowd.get(id);
    if (o) scene.remove(o.root), crowd.delete(id);
  };
  return { load, enter, leave, frame, key, hello, answer, dressed, get active() { return active; }, debug: { r, scene, camera, stand, begin, put, get race() { return race; }, get line() { return line; }, get land() { return land; }, get relief() { return relief; }, get things() { return things; }, get spots() { return spots; }, set level(v) { level = v; asked = false; setLevel(); }, get level() { return level; } } };
}
