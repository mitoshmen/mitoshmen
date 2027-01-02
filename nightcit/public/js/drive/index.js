// Режим езды по Алматы: своя сцена, машина, камеры, приборы, карта, боты и другие водители
import { lang, put } from '../lang.js';
import { hallOf } from '../halls/plan.js';
import { tg } from '../money.js';
import * as THREE from 'three';
import { astanaClock, daylight, eve, festive, now, toNewYear } from '../astana.js';
import { prop } from '../props.js';
import { label } from '../kit.js';
import { CARS, ability, createCar, isPatrol, offOf, post, rails as rails_, slide, step, lever, shift as moveLever, snowdrift } from './physics.js';
import { createFriends } from './friends.js';
import { autoFull, canFull, goFull, hintOnce, isApp, isFull, switchFull } from '../screen.js';
import { blindSpot, createMirrors } from './mirrors.js';
import { createPace } from './pace.js';
import { createCity } from './city.js';
import { createStreets } from './streets.js';
import { createPeople } from './people.js';
import { createRails } from './rails.js';
import { pulse, shape, stockMaterial } from './stock.js';
import { BUS, makeBus } from './bus.js';
import { createFlat, createHill } from './hill.js';
import { createShore } from './shore.js';
import { createTower } from './tower.js';
import { createTraffic } from './traffic.js';
import { getBytes, getJson, watch } from '../patient.js';
import { ON, PERIOD } from './clicks.js';
import { airlight, beat } from './lamps.js';
import { DOORUP, createWheels, RISE, makeCar, loadCars, loadCar, loadFlow, loadRest, standIn, hasCar, makeCockpit, drawPlate, roofOf, FIT, LEFT, RIGHT, HEAD, BRAKE, BACK, HORN, HIGH } from './carmodel.js';
import { createSignals, CYCLE } from './signals.js';
import { createDrift } from './drift.js';
import { createSound } from './sound.js';
import { createRadio } from './radio.js';
import { createVoice } from './voice.js';
import { CHANGE, REGIONS, parsePlate, platePrice, randomPlate } from './plates.js';
import { createLens } from './lens.js';
import { createSky } from './sky.js';
import { createFx } from './fx.js';
import { createRuts, pushed, frostOver, shove } from './rut.js';
import { createWreck } from './wreck.js';
import { addDent, dentOf } from './dents.js';
import { createGlow } from '../glow.js';
import { sheen } from './shine.js';
import { light as town0 } from './houses.js';
import { createDash } from './dash.js';
import { CABINS } from './cabins.js';
import { createStage } from './stage.js';
import { createMedia, createPhone } from './phone.js';
import { lacquer } from './lacquer.js';
import { air } from './season.js';
import { createClimate, degrees } from './climate.js';
import { slippery } from '../weather.js';
import { dressTrees, slimTrees } from './trees.js';
import { createGlass } from './glass.js';
import { ratioOf, loadSettings, saveSettings, chipName, guess, lower, LEVELS, QUALITY, ease, recall, thrifty, remember } from './settings.js';
import { createMapView } from './mapview.js';
import { createCity3d } from './city3d.js';
import { busy } from './jams.js';
import { createNavigator } from './navigator.js';
import { createFireworks } from '../fireworks.js';
import { createNewYear } from './newyear.js';
import { createSergek, limitOf } from './sergek.js';
import { setMaster } from '../volume.js';
import { DEEDS, STARS, createPolice } from './police.js';
import { RULES, createPdd, wrongWay } from './pdd.js';
import { createStop } from './stop.js';
import { createPatrols } from './patrol.js';
import { FAR, PLACES, groupOf } from './places.js';
import { createHomes } from './homes.js';
import { createCrew } from './crew.js';
import { createService } from './service.js';
import { createTow } from './tow.js';
import { createRescue } from './rescue.js';
import { STATIONS as PUMPS, VENUES, inRoom, localOf, lot, spotOf, venueNear } from './venues.js';
import { COLLEGE } from '../college/plan.js';
import { HILL } from '../koktobe/plan.js';
import { GATE } from '../tau/plan.js';
import { createSign } from '../tau/sign.js';
import { BAG, armTints, avatarsReady, loadDances, makeAvatar, perform, pose, stride, wear } from '../avatar.js';
import { hasLids } from './lids.js';
import { REACH, atDoor, createWalk, doors, nearCar } from './walk.js';
import { createJobs } from './jobs.js';
import { createJourney } from './journey.js';
import { createTrip } from './trip.js';
import { chaseView, createMount } from './saddle.js';
import { about as donerTerms, createDoner } from './doner.js';
import { createClip } from './clip.js';
import { createStable } from './stable.js';
import { createAfar } from './afar.js';
import { MOUNTS, RIDES, rideStep, saddleUp } from '../mounts.js';
import { createTuner } from './tuner.js';
import { createMarket } from './market.js';
import { createRacer } from './racer.js';
import { COLORS } from './tuning.js';
import { TOWN, cameBy, town as SITE } from './towns.js';

const $ = (id) => document.getElementById(id);
const STREETS = SITE.streets;
const LOW = 0.015; // панель чуть ниже глаз, чем в модели: над ней виден капот
const LEAN = 0.14; // голова у подголовника: руль и щиток видны целиком, а не из-под носа
const VIEWS = ['сзади', 'из салона', 'с капота', 'сверху'];
const BOT_PLATES = Array.from({ length: 48 }, (_, i) => {
  let n = i * 7919 + 13; // номера ботов у всех игроков одинаковые
  return randomPlate(() => ((n = (n * 48271) % 2147483647) / 2147483647), i % 6 ? SITE.code : { almaty: '05', astana: '03', shymkent: '13', taraz: '02', turkistan: '17', dubai: '01' }[TOWN]).text;
});
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createDrive({ renderer, gait, idle = () => {}, send, note, onEnter, onNear, others: all, clock, who, id }) {
  // кто едет по другому городу, здесь не виден; в помещениях встречаются все
  const others = () => all().filter((p) => !p.drive || (p.town ?? 'almaty') === TOWN);
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 9000);
  camera.layers.enable(1);
  const settings = loadSettings();
  const touch = matchMedia('(pointer: coarse)').matches;
  let stuck = 0, told = 0, sideLook = 0, signalAt = -1e9;
  const firstLevel = () => guess(touch, navigator, chipName(renderer.getContext()));
  let level = lower(recall() ?? 'high', firstLevel());

  const broken = [], scars = new Map(); // сломанное до загрузки улиц; вмятины других игроков: id → список
  let wreck = null;
  const residents = { list: [], own: null }; // кто где живёт: приходит раньше, чем загрузится город
  let homes = null, service = null;
  let city = null, signals, streets, traffic, sky, fx, me, rig, cockpit, wheelView, driver, cabinLive, headlights, view2d, guide, sergek, people, pressed = 0;
  let police = null, patrols = null, voice = null, lean = 0, walls = 0, above = 0, lampMap, gateSign = null, sky2 = null, party = null, gust = 0.6, clockNow = 0;
  let rails = null, ride = null; // трамвай и поездка в нём: { n — номер трамвая, at — место, want — просит выйти }
  const walk = createWalk(), here = () => (walk.on ? walk.body : me); // где сам игрок: в машине или пешком
  let man = null, crew = null, camWas = 0, leaving = false, wide = false, jobs = null, seatWas = 0, racer = null, gridding = false, hauler = null, rescue = null;
  const chasers = [], feet = { gas: 0, brake: 0 };
  let hudAt = 0, eyes = 0, loading = false, active = false, cam = 0, sent = 0, street = '', checked = 0, night = 0, clockAt = -100, town = null;
  let body = null, signal = 0, hazard = false, lampsOn = null, far = 0, turned = 0, wheelTurn = null, lastAccel = 0, crashed = -10, bentAt = -10, scraped = -10, since = -1, honking = false, lampAt = -1, tenge = 0, plate = '777 KZT 02', scored = 0, limit = 0;
  const cars = new Map(), drivers = new Map(), held = new Set();
  const choice = { kind: 'nexia', color: CARS.nexia.color };
  const sound = createSound(), radio = createRadio((st, blocked) => silentStation(st, blocked), () => onSong()), drift = createDrift();
  const tuner = createTuner({
    send, note, sound, choice, rig: () => rig, fit: () => FIT[choice.kind], money: () => tenge,
    ready: () => !duty && !walk.on && !leaving && Math.abs(me.speed) < 0.6 && !jobs.busy && !police.units.length && !racer?.on,
    motor: () => sound.motor(tuner.voiced(CARS[choice.kind])),
    aim: () => { orbit = pitch = 0; },
    blocked: (x, z) => city.blocked(x, z) || posts(x, z, me.y).some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 0.7),
    stage: (on) => {
      if (on) seatWas = cam;
      view(on ? 0 : seatWas);
    },
  });
  const seconds = () => clock() / 1000 - 1.75e9; // общее время: по нему едут боты и горят светофоры
  // время суток в Алматы в часах; ?hour= в адресе сдвигает его вместе с солнцем
  const realHours = (time) => (time + 1.75e9) / 3600 + 5;
  const shift = (() => {
    const [h, m] = astanaClock(now()).split(':').map(Number);
    return Math.round((h + m / 60 - (realHours(seconds()) % 24)) * 10) / 10 || 0;
  })();
  const hours = (time) => realHours(time) + shift;
  const hour = () => hours(seconds()) % 24;
  const dashCanvas = $('dash'), dash = createDash(dashCanvas);
  const phone = createPhone(() => view2d), media = createMedia(() => view2d); // телефон в держателе и штатный экран
  const live = (canvas) => Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, anisotropy: 4 });
  const dialsTexture = live(dash.inside), phoneTexture = live(phone.canvas), mediaTexture = live(media.canvas), radioTexture = live(dash.radio.canvas);
  let dialsWide = 0;
  let thrift = 0; // на сколько ступеней облегчили выбранную вручную графику
  const eased = new Map();
  const quality = () => {
    const name = settings.quality === 'auto' ? level : settings.quality, down = settings.quality === 'auto' ? 0 : thrift, key = `${name}:${down}`;
    if (!eased.has(key)) eased.set(key, ease(QUALITY[name] ?? QUALITY.mid, down, touch));
    return eased.get(key);
  };

  slimTrees(quality().rich < 0.5);

  const stage = createStage($('garage-big'));
  const press = (id, on) => ($(id).ariaPressed = String(!!on));

  // ---------- экран: стоя, лёжа или повёрнутый ----------
  const size = () => {
    const w = innerWidth, h = innerHeight;
    const flip = active && settings.screen === 'land' && h > w;
    document.body.classList.toggle('turned', flip);
    document.body.classList.toggle('tall', !flip && h > w);
    return flip ? [h, w] : [w, h];
  };
  function fit() {
    if (!active) return;
    const [w, h] = size(), q = quality();
    renderer.setPixelRatio(ratioOf(q, touch) * sharp);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    $('drive').style.setProperty('--k', settings.size / 100);
    fx?.setFlakes(q.flakes, q.puffs);
    renderer.shadowMap.enabled = renderer.shadowMap.autoUpdate = q.shadow > 0;
    lens.level(plain && settings.quality === 'auto' ? null : q.lens);
    sky?.shadows(q.shadow, !!q.lens, !q.lite);
    streets?.relief(q.rich >= 0.7);
    clockAt = -100;
  }
  addEventListener('resize', fit);

  // если кадры идут медленно, сами снижаем чёткость, а потом и подробность (pace.js)
  let pace = null, sharp = 1, start0 = null, plain = !!recall() && thrifty();
  let framed = performance.now(), counted = 0;
  function tune(dt) {
    if (settings.fps === 'on') {
      counted++;
      const past = (performance.now() - framed) / 1000;
      if (past > 0.5) {
        const dot = renderer.getPixelRatio();
        $('d-fps').textContent = `${Math.round(counted / past)} FPS · ${Math.round(innerWidth * dot)}×${Math.round(innerHeight * dot)}`;
        [framed, counted] = [performance.now(), 0];
      }
    }
    if ($('d-fps').hidden !== (settings.fps !== 'on')) $('d-fps').hidden = settings.fps !== 'on';
    if (document.hidden) return;
    if (touch && pace?.tired && !gait.half) { // проще уже некуда: ровные 30 кадров приятнее рваных
      gait.half = true;
      pace = null;
      return;
    }
    if (settings.quality !== 'auto') { // выбрали сами: ступень не меняем, а чёткость подстраиваем под телефон
      pace ??= createPace(2);
      const next = pace.feed(dt, gait.goal);
      if (!next) return;
      const far = quality().see;
      [sharp, thrift] = [next.scale, next.down];
      if (quality().see !== far) streets.rebuild();
      return fit();
    }
    if (!pace) {
      start0 = level;
      pace = createPace(LEVELS.indexOf(level));
    }
    const next = pace.feed(dt, gait.goal);
    if (!next) return;
    if (lens.on) { // первым делом выключаем объектив: город остаётся прежним, а кадр легче
      plain = true;
      pace = null;
      remember(level, plain);
      return fit();
    }
    const wish = LEVELS[LEVELS.indexOf(start0) - next.down];
    sharp = next.scale;
    if (wish !== level) {
      remember(level = wish, plain);
      streets.rebuild();
      if (rig.full && quality().lite) setCar();
    }
    fit();
  }

  // погода и время года: город переодевается весь сразу
  const climate = createClimate({ settings, now, thunder: (far) => sound.thunder(far) });
  const glass = createGlass();
  let warmMan = climate.warm, flashing = 0, airAt = 0;
  function seasonTurned(season) {
    dressTrees(season);
    fx?.dress(season);
    if (warmMan === climate.warm) return;
    warmMan = climate.warm;
    redress(); // пуховик снят или надет
  }
  function redress() {
    if (!man) return;
    const old = man;
    man = null;
    if (!old.root.parent) return;
    old.root.parent.remove(old.root);
    if (self()) scene.add(man.root);
  }
  climate.turned = seasonTurned;

  let shore = null, hill = null, tower = null, tyres = null, model = null; // model — объёмная карта города
  const mirrors = createMirrors(renderer, scene);
  const lens = createLens(renderer, touch ? 2 : 4);
  // кадр: своя машина для объектива неподвижна, соседние — со своей скоростью
  function shoot(dt, t) {
    if (kitchen.on) return; // за прилавком город не виден: не греем телефон
    if (model?.on) return model.draw(dt, t);
    const list = [], add = (kind, x, z, h, v) => {
      const { half, nose, tail } = kind.half ? kind : box(kind), mid = (nose + tail) / 2, sin = Math.sin(h), cos = Math.cos(h);
      list.push([x + sin * mid, z + cos * mid, sin, cos, half + 0.35, (nose - tail) / 2 + 0.3, v, Math.hypot(x - camera.position.x, z - camera.position.z)]);
    };
    if (lens.on) {
      for (const { bot } of cars.values()) add(bot.bus ? BUSBOX : bot.kind, bot.x, bot.z, bot.h, bot.v);
      for (const { car, v } of drivers.values()) add(car.kind, car.root.position.x, car.root.position.z, car.root.rotation.y, v ?? 0);
      for (const u of police.units) add(u.kind, u.x, u.z, u.heading, u.speed);
      list.sort((a, b) => a[7] - b[7]);
      if (!walk.on) {
        list.length = Math.min(list.length, 5);
        add(me.kind, me.x, me.z, me.heading, me.speed);
        list.unshift(list.pop());
      }
    }
    lacquer.on(!under && !quality().lite);
    lens.draw(scene, camera, { dt, time: t, air: under ? { ...sky.view, beams: 0, wet: 0 } : sky.view, cars: list, floor: walk.on ? walk.body.y : me.y, blur: settings.blur === 'on' && (cam === 0 || cam === 3), speed: walk.on ? 0 : Math.abs(me.speed), mine: !walk.on });
    clip.frame();
  }
  function scenery() {
    hill = tower ? createHill(scene, city, streets.snow, tower) : createFlat();
    if (SITE.warm) shore ??= createShore(scene, city); // море и зелёные парки
    city.ground = hill.ground; // патруль тоже знает, где склон
  }

  // свои вмятины: на кузов, на стекло салона и другим игрокам
  function dress(dents, tell = true) {
    if (!rig) return;
    rig.dent(dents);
    const worst = dents.filter((d) => d[2] > 1 && d[5] > 0.2).sort((a, b) => b[5] - a[5])[0];
    glass.split(worst ? worst[0] - FIT[me.kind].eye[0] + 0.38 : null, worst ? 1 + Math.abs(worst[0] * 7 + worst[5] * 13) : 1);
    if (tell) send({ t: 'dents', list: dents });
  }
  // края экрана краснеют и бьются в такт сердцу: чем сильнее удар, тем ярче и дольше
  function hurt(k) {
    if (k <= 0) return;
    const red = 0.35 + 0.65 * k, el = $('d-hurt');
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: red }, { opacity: red * 0.55, offset: 0.16 }, { opacity: red * 0.95, offset: 0.3 }, { opacity: red * 0.4, offset: 0.52 }, { opacity: red * 0.6, offset: 0.64 }, { opacity: 0 }], 900 + 2700 * k);
    if (k > 0.45) sound.stun(k);
  }
  // удар: звук, толчок, вмятина и осколки. at — car.struck
  function smash(t, hit, at) {
    crashed = t;
    sound.crash(Math.min(1, hit / 16));
    drift.drop();
    jolt = Math.max(jolt, Math.min(1, hit / 14));
    service.hit(hit, at, FIT[me.kind]);
    navigator.vibrate?.(hit > 9 ? [60, 40, 90] : 40);
    hurt(Math.min(1, (hit - 2) / 11));
    if (!racer?.on) body?.hit(hit);
    if (!at) return;
    const sin = Math.sin(me.heading), cos = Math.cos(me.heading), x = me.x + sin * at.along + cos * at.side, z = me.z + cos * at.along - sin * at.side;
    wreck.shed(x, z, Math.atan2(sin * at.nz + cos * at.nx, cos * at.nz - sin * at.nx), hit, choice.color, me.y + 0.6, at.nz < -0.6);
    if (hit > 7) sound.glass(Math.min(1, hit / 18));
  }

  // служебная машина на смену (скорая): своя пока стоит
  let duty = null;
  const driven = () => (duty ? { kind: duty, color: CARS[duty].color } : choice);
  async function lend(kind) {
    if (kind) try { await loadFlow(kind); } catch { return false; }
    duty = kind;
    service.loan(kind);
    Object.assign(me, createCar(driven().kind, me.x, me.z, me.heading), { y: me.y });
    setCar();
    return true;
  }
  // своя машина: сразу простая, как только скачалась подробная — она
  async function setCar() {
    const mine = ++pressed, { kind, color } = driven(), simple = quality().lite;
    const put = (full) => {
      if (rig) scene.remove(rig.root);
      rig = makeCar(kind, color, { full, plate, rich: full && quality() !== QUALITY.low, mine: true });
      headlights = new THREE.SpotLight(0xffefd2, 0, 60, 0.5, 0.6, 1);
      headlights.position.set(0, 2, 1.6); // выше настоящих фар: иначе свет скользит по дороге и её не видно
      headlights.target.position.set(0, 0, 6);
      rig.root.add(headlights, headlights.target);
      rig.root.position.set(me.x, me.y, me.z);
      rig.root.rotation.set(0, me.heading, 0, 'YXZ');
      if (cockpit) rig.root.add(cockpit);
      rig.dress(tuner.build(kind))?.then?.(() => rig?.kind === kind && view(cam));
      scene.add(rig.root);
      if (service) dress(service.care.dents, false);
      view(cam);
    };
    cockpit = wheelView = cabinLive = driver = null;
    put(!simple && hasCar(kind));
    sound.motor(duty ? CARS[kind] : tuner.voiced(CARS[kind]));
    try {
      const [, made] = await Promise.all([rig.full ? null : loadCar(kind, simple), makeCockpit(kind, { dials: dialsTexture, media: mediaTexture, radio: radioTexture, phone: phoneTexture }, mirrors, armTints(who().look))]);
      if (mine !== pressed) return;
      cockpit = made.root;
      wheelView = made.wheel;
      driver = made.driver;
      cabinLive = made.live;
      cockpit.position.set(...FIT[kind].eye);
      cockpit.position.y += RISE - LOW;
      cockpit.add(glass.root);
      renderer.compileAsync(cockpit, camera, scene).catch(() => {});
      put(!simple);
    } catch (e) {
      console.error(e); // нет сети: едем на простой модели
    }
  }

  function view(n) {
    cam = n % VIEWS.length;
    const seat = cam === 1 && !walk.on;
    if (cockpit) cockpit.visible = seat;
    rig.inner((cam === 1 || cam === 2) && !walk.on, seat);
    $('d-cam').ariaLabel = `Камера: ${VIEWS[cam]}`;
    mirrors.reset();
    document.body.classList.toggle('cabin', seat);
    $('d-gauge').classList.toggle('inside', seat); // в салоне смотрим на настоящий щиток
  }

  function teleport(x, z, name, deep) {
    // не ставим машину на чужую
    let spot = city.place(name, x, z, 0.5, deep);
    const taken = (p) => others().some((o) => o.drive && Math.hypot(o.drive.x - p.x, o.drive.z - p.z) < 9);
    for (let i = 0; spot && i < 12 && taken(spot); i++) spot = city.place(name, x + (Math.random() - 0.5) * 60 * i, z + (Math.random() - 0.5) * 60 * i, 0.15 + Math.random() * 0.7, deep);
    if (spot) settle(spot);
  }
  function settle(spot) {
    rescue?.stop();
    document.body.classList.remove('onrail');
    unsaddle(true);
    if (walk.on) { // перенеслись на карте: сразу за рулём
      walk.stop();
      seated();
    }
    ride = null;
    leaving = false;
    if (!gridding) racer?.quit('Вы сошли с гонки');
    if (jobs?.busy) jobs.drop('Вы перенеслись по карте, заказ отменён');
    putCar(spot);
    people.reset();
    drift.drop();
    chase = null;
    orbit = pitch = 0;
    streets.update(me.x, me.z, Math.round(quality().see), quality().rich, true);
  }
  function putCar(spot) {
    Object.assign(me, { y: 0, dug: 0 }, spot, { speed: 0, gear: 1, box: 'D', steer: 0, course: spot.heading, slip: 0 });
    fx.break();
    if (!spot.y) me.y = city.decks.at(me.x, me.z, 0, me.heading);
  }

  // ---------- пешком ----------
  const box = (kind) => {
    const f = FIT[kind];
    return { half: f.x + 0.14, nose: f.nose, tail: f.tail };
  };
  const BUSBOX = { half: BUS.x, nose: BUS.nose, tail: BUS.tail };
  // высота под ногами: тротуар и двор на бордюр выше дороги
  const floor = (x, z, y) => {
    const deck = city.decks.at(x, z, y);
    return Math.max(deck + (Math.abs(deck) < 0.3 && city.roadAt(x, z).gap > 0.15 && !city.paved(x, z) ? 0.14 : 0), deck > -1 ? rails?.floor(x, z) ?? 0 : -99, deck > -1 ? hill.ground(x, z) : -99);
  };
  // высота под колёсами: мост, тоннель или склон горы
  const rise = (x, z, y, h) => {
    const deck = city.decks.at(x, z, y, h);
    return deck > -1 ? Math.max(deck, hill.ground(x, z)) : deck;
  };
  const barrier = (x, z, y) => (y > -2 && (city.push(x, z) || rails?.push(x, z, true))) || (hill.ground(x, z) > 0.2 ? null : city.decks.wall(x, z, y));
  function posts(x, z, y) {
    const list = [];
    streets.touch({ x, z, y, heading: 0, speed: 0 }, { x: 0.3, nose: 0.3, tail: -0.3 }, (p) => list.push(p));
    return y > -2 ? list.concat(rails?.posts(x, z) ?? [], hill.posts(x, z)) : list;
  }
  const person = (name, look) => {
    const a = makeAvatar(name, look, { street: true, warm: climate.warm });
    const shade = new THREE.Mesh(blob.geo, blob.mat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.05;
    a.root.add(shade);
    return a;
  };
  const blob = { geo: new THREE.CircleGeometry(0.34, 16), mat: new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.38, depthWrite: false }) };
  const self = () => (man ??= avatarsReady() ? person('', who().look) : null);
  // фонарь такси на крыше: у себя и у друзей
  function sign(car, on) {
    if (!!car.taxi === on) return;
    if (on) {
      const [y, z] = roofOf(car.kind);
      car.taxi = new THREE.Mesh(shape('taxi_sign'), stockMaterial);
      car.taxi.position.set(0, y, z);
      car.body.add(car.taxi);
    } else {
      car.body.remove(car.taxi);
      car.taxi = null;
    }
  }

  function afoot() {
    const on = walk.on;
    document.body.classList.toggle('afoot', on);
    held.clear();
    for (const id of [...fingers.keys()]) hold(id, null);
    drop();
    letGo();
    if (self()) {
      if (on) scene.add(man.root);
      else scene.remove(man.root);
    }
    view(cam);
    for (const id of ['d-light', 'd-limit', 'd-eye']) if (on) $(id).hidden = true;
  }
  // ---------- лошадь, мотоцикл, вертолёт ----------
  let steed = null, wanted2 = null; // steed: { kind, m — модель, on — верхом, b — место }; wanted2 — на что сядем, когда выйдем из машины
  const astrideNow = () => !!steed?.on;
  const closeBy = () => steed && !steed.on && Math.hypot(steed.b.x - walk.body.x, steed.b.z - walk.body.z) < (steed.kind === 'heli' ? 4 : 2.8);
  function mount(kind) {
    if (!walk.on) {
      wanted2 = kind;
      if (!leaving) door();
      return;
    }
    if (walk.mode !== 'foot' || ride) return void (wanted2 = kind);
    wanted2 = null;
    if (steed && !(steed.kind === kind && closeBy())) unsaddle(true);
    const b = walk.body;
    if (steed) Object.assign(b, { x: steed.b.x, z: steed.b.z, y: steed.b.y, heading: steed.b.heading, speed: 0 });
    steed = { kind, m: steed?.m ?? createMount(scene, kind, blob), on: true, b: saddleUp(b) };
    b.act = null;
    b.speed = b.vx = b.vz = 0;
    if (kind === 'moto') sound.motor(MOTO), sound.ignite();
    else sound.lever();
    riding();
    note({ horse: 'Джойстик ведёт лошадь, кнопка бега — галоп', moto: 'Джойстик вперёд — газ, назад — тормоз', heli: matchMedia('(pointer: coarse)').matches ? 'Стрелки справа — выше и ниже, джойстик — вперёд и поворот' : 'Пробел — вверх, Shift — вниз, W и A/D — вперёд и поворот' }[kind], 6000);
  }
  function riding() {
    const kind = astrideNow() ? steed.kind : null, c = document.body.classList;
    c.toggle('riding', !!kind);
    c.toggle('flying', kind === 'heli');
    c.toggle('galloping', kind === 'horse');
    $('d-pace').hidden = !kind || kind === 'horse';
    lift.up = lift.down = false;
  }
  // слезть; away — убрать с улицы совсем
  function unsaddle(away = false) {
    if (!steed) return;
    const { b, kind, on, m } = steed;
    if (on) {
      overlook(null);
      if (kind === 'moto') sound.motor(tuner.voiced(CARS[me.kind]));
      sound.chopper(0);
      steed.on = false;
      steed.b = { ...b, speed: 0, lean: 0, nod: 0, air: false };
      const side = kind === 'heli' ? 1.9 : 1.05;
      const to = [1, -1].map((k) => ({ x: b.x + Math.cos(b.heading) * side * k, z: b.z - Math.sin(b.heading) * side * k })).find((p) => !city.blocked(p.x, p.z) && !(barrier(p.x, p.z, b.y)?.depth > 0)) ?? b;
      if (self()) man.root.rotation.set(0, b.heading, 0);
      walk.stand(to.x, to.z, b.heading, floor(to.x, to.z, b.y));
    }
    if (away) m.drop(), (steed = null);
    riding();
  }
  const MOTO = { model: 'moto', idle: 1200, redline: 10500, engine: { cyl: 4, turbo: 0, loud: 1.15 } }, lift = { up: false, down: false };
  for (const way of ['up', 'down']) {
    const b = $(`f-${way}`);
    b.onpointerdown = (e) => { lift[way] = true; b.setPointerCapture(e.pointerId); };
    b.onpointerup = b.onpointercancel = () => (lift[way] = false);
  }
  let hoofs = 0, whirl = 0, afar = null;
  // с высоты видно дальше: простой вид города за пределами подробного
  function overlook(b) {
    const flying = !!b?.air && steed.kind === 'heli', k = flying ? Math.max(0, Math.min(1, (b.y - 18) / 60)) : 0, q = quality(), reach = q.rich > 0.9 ? 3400 : q.rich > 0.6 ? 2400 : q.rich > 0.3 ? 1500 : 900;
    if (!k && !sky.high) return;
    afar ??= createAfar({ scene, city, streets });
    const high = Math.round(k * 20) / 20 * reach;
    if (high !== sky.high) sky.high = high, paint(now());
    camera.near = k ? 0.12 + k * 0.7 : 0.12;
    afar.update(b ?? walk.body, high ? reach : 0, q.rich);
  }
  const roof = (x, z) => city.houseAt(x, z)?.h ?? 0;
  const rough = (x, z) => city.roadAt(x, z).gap > 0.6 && !city.paved(x, z);
  function gallop(dt, t, input, solid) {
    const b = walk.body, { kind } = steed;
    input.up = lift.up || held.has('hand');
    input.down = lift.down || held.has('run');
    const hit = rideStep(b, kind, input, walk.yaw, Math.min(dt, 0.05), { push: barrier, posts: posts(b.x, b.z, b.y), cars: solid, floor, sea: city.sea, rough, roof });
    if (hit > 5) {
      sound.crash(Math.min(1, hit / 20));
      jolt = Math.min(1, hit / 16);
      if (hit > 11) body?.hit(hit);
    }
    walk.follow(b, dt, t, kind === 'horse' ? 1.6 : 3.2);
    const v = Math.abs(b.speed);
    if (kind === 'horse') { // копыта: шаг, рысь, галоп
      const was = Math.floor(hoofs);
      hoofs += v * dt / (v > 6 ? 0.85 : v > 2.5 ? 0.62 : 0.42);
      if (Math.floor(hoofs) !== was && (v < 6 || Math.floor(hoofs) % 4)) {
        const soft = climate.now.cover > 0.5 && rough(b.x, b.z);
        sound.hoof(Math.min(1, 0.45 + v / 16), soft);
        if (soft) fx.print(b.x + Math.cos(b.heading) * 0.16 * (was % 2 ? 1 : -1), b.y, b.z - Math.sin(b.heading) * 0.16 * (was % 2 ? 1 : -1), b.heading);
      }
    } else if (kind === 'heli') sound.chopper(whirl += ((steed.m.spin ?? 0) - whirl) * Math.min(1, dt * 2), input.up ? 1 : input.down ? -0.4 : 0);
    if (t - paced > 0.15 && kind !== 'horse') {
      paced = t;
      $('d-pace').innerHTML = `<b>${Math.round(v * 3.6)}</b> км/ч${kind === 'heli' ? ` <b>${Math.max(0, Math.round(b.y))}</b> м` : ''}`;
    }
  }
  let paced = 0;
  // звук мотоцикла: шесть передач, обороты растут в каждой заново
  const revs = (input) => {
    const v = Math.abs(walk.body.speed), step = 8.6, gear = Math.min(6, Math.floor(v / step) + 1), k = Math.min(1, (v - (gear - 1) * step) / step);
    return { rpm: v < 0.5 && input.y <= 0 ? MOTO.idle : (gear === 1 ? 2200 : 5600) + k * (gear === 1 ? 7000 : 4200), redline: MOTO.redline, gas: Math.max(0, input.y), gear, speed: v, slip: 0 };
  };

  // кнопка с дверью: выйти, сесть или подать машину
  function door() {
    if (!active || warming) return;
    if (walk.on) {
      if (walk.busy || ride) return;
      if (astrideNow()) {
        const { b, kind } = steed;
        if (Math.abs(b.speed) > 3 || b.air) return note(kind === 'heli' ? 'Сначала посадите вертолёт' : 'Сначала остановитесь');
        if (b.y - floor(b.x, b.z, b.y) > 1) return note('Вы на крыше: отсюда только по воздуху');
        return unsaddle();
      }
      if (closeBy()) return mount(steed.kind);
      const far = nearCar(me, FIT[me.kind], walk.body.x, walk.body.z);
      if (far < REACH) return void walk.enter(me, FIT[me.kind]);
      return void (far > 40 && fetchCar());
    }
    if (police.stars) return note('Сначала разберитесь с патрулём');
    if (racer.running) return note('Сначала закончите гонку или нажмите «Сойти»');
    if (!self()) return note('Ещё секунду: персонаж загружается');
    loadDances().catch(() => {}); // там же посадка и выход
    leaving = !leaving; // машина сама тормозит, потом открывается дверь
  }
  function stepOut() {
    leaving = false;
    const fitted = FIT[me.kind];
    const spot = doors(me, fitted).find((p) => !city.blocked(p.x, p.z) && !(barrier(p.x, p.z, me.y)?.depth > 0) && !posts(p.x, p.z, me.y).some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.3));
    if (!spot) return note('Здесь дверь не открыть, отъедьте немного');
    Object.assign(me, { speed: 0, gear: 1, box: 'D', rpm: CARS[me.kind].idle, slip: 0, spin: 0, steer: 0 });
    walk.leave(me, spot, me.y, fitted);
    swing();
    signal = 0;
    hazard = city.roadAt(me.x, me.z, null, me.y).gap < 0 && !city.paved(me.x, me.z); // бросили на дороге — мигает аварийка
    sound.blinker(false);
    honk(false);
    radio.stop();
    if (!walk.door) sound.door();
    drift.drop();
    lights();
    afoot();
  }
  // дверь водителя открывается и закрывается вместе с человеком
  let ajar = false;
  function swing() {
    if (walk.door === ajar) return;
    ajar = walk.door;
    rig.lid('door', ajar).catch(() => {});
    if (ajar) sound.lever();
    else setTimeout(() => sound.door(), 330); // хлопнула
  }
  function seated() { // снова за рулём
    hazard = false;
    fx.break();
    chase = null;
    orbit = pitch = 0;
    swing();
    afoot();
    if (!hasLids(me.kind)) sound.door();
    sound.ignite();
    radio.resume();
    lights();
  }
  // машина далеко: водитель подгоняет её к ближайшей улице
  function fetchCar() {
    const p = walk.body, spot = city.place('', p.x, p.z);
    if (jobs.busy) return note('Сначала закончите заказ: машина ждёт там, где вы её оставили');
    if (!spot || Math.hypot(spot.x - p.x, spot.z - p.z) > 160) return note('Сюда машину не подать, выйдите к улице');
    putCar(spot);
    hazard = true;
    lights();
    note('Машину подали: она стоит на улице рядом, мигает аварийкой', 5000);
  }
  function showDoor() {
    const b = $('d-door');
    let text = '';
    if (!walk.on) text = !police.stars && (leaving || Math.abs(me.speed) < 7) ? (leaving ? 'Тормозим…' : 'Выйти') : '';
    else if (astrideNow()) text = steed.b.air || Math.abs(steed.b.speed) > 3 ? '' : steed.kind === 'heli' ? 'Выйти' : 'Слезть';
    else if (walk.mode === 'foot' && closeBy()) text = 'Сесть';
    else if (walk.mode === 'foot' && !ride) {
      const far = nearCar(me, FIT[me.kind], walk.body.x, walk.body.z);
      text = far < REACH ? 'Сесть' : far > 40 ? 'Подать машину' : '';
    }
    if (b.hidden !== !text) b.hidden = !text;
    if (text) put(b.lastElementChild, text);
  }

  // вышли из метро: стоим у входа этой станции, машина осталась там, где её оставили
  function emerge(i) {
    const [name, , , x, z, h] = city.transit.metro[i], out = 7.4;
    if (!self()) return teleport(x, z);
    const at = { x: x + Math.sin(h) * out, z: z + Math.cos(h) * out };
    walk.stand(at.x, at.z, h, floor(at.x, at.z, 0));
    afoot();
    showDoor();
    const far = Math.hypot(me.x - at.x, me.z - at.z);
    note(far > 160 ? `Вы у станции «${name}». Машину можно подать кнопкой справа` : `Вы у станции «${name}»`, 5000);
  }

  // ---------- трамвай ----------
  const TRAMBOX = { half: 1.36, nose: 5.35, tail: -5.35 }, FARE = 5;
  function board({ tram, dir, wait, end }) {
    if (end) return note('Это конечная: сядьте на другой стороне');
    if (!tram) return note(`Трамвай придёт через ${Math.ceil(wait)} с. Подождите на перроне`);
    if (jobs.busy) return note('Сначала закончите заказ');
    const seats = [[-0.35, 1.9], [0.35, 3.1], [0.3, -1.9], [-0.35, -3.1], [0, 0.4]];
    ride = { n: tram.n, at: seats[Math.floor(Math.random() * seats.length)], from: tram.stop, want: false, h: null, dir, next: null };
    send({ t: 'ride' });
    walk.stand(walk.body.x, walk.body.z, rails.seat(tram.n, seconds(), [0, 0]).h, 0.35);
    walk.spin(dir ? -0.75 : 0.75); // вид наискосок: виден весь трамвай
    document.body.classList.add('onrail');
    sound.door();
    sound.chime();
    note(who()?.coins >= FARE ? `Проезд ${tg(FARE)}. Осматривайтесь, кнопка камеры меняет вид` : 'Сегодня везём бесплатно', 3500);
  }
  function askStop() {
    ride.want = !ride.want;
    sound.lever();
    asked = 0;
  }
  function seatInfo() {
    const { t } = ride, name = (i) => rails.line.stops[i].name, halt = t.stop >= 0;
    return { ride: true, title: halt && t.stop !== ride.from ? `Остановка «${name(t.stop)}»` : t.next >= 0 ? `Дальше «${name(t.next)}»` : 'Конечная', about: ride.want ? 'двери откроются — выйдете' : halt ? `отправление через ${Math.ceil(t.left)} с` : `${Math.round(Math.abs(t.v) * 3.6)} км/ч, осталось ${Math.ceil(t.left)} с` };
  }
  // едем: место считается от трамвая, а он — по общим часам
  function roll() {
    const p = walk.body, { t, x, z, y, h } = rails.seat(ride.n, seconds(), ride.at, ride);
    if (ride.h0 !== undefined) walk.spin(wrap(h - ride.h0));
    ride.h0 = h;
    Object.assign(p, { x, z, y, heading: h, course: h, vx: 0, vz: 0, speed: 0 });
    sound.tram(Math.abs(t.v));
    if (t.stop < 0 && t.next !== ride.next) {
      ride.next = t.next;
      ride.from = -1;
      sound.chime();
      if (t.next >= 0) note(`Келесі аялдама: ${rails.line.stops[t.next].name}`, 3500);
    }
    const last = t.stop >= 0 && t.stop === (t.dir ? 0 : rails.line.stops.length - 1);
    if (!t.open || t.stop === ride.from || !(ride.want || last)) return null;
    const out = rails.exit(t);
    walk.stand(out.x, out.z, out.heading, out.y);
    document.body.classList.remove('onrail');
    ride = null;
    sound.tram(0);
    sound.door();
    note(last ? 'Конечная, приехали' : `Вы вышли: «${rails.line.stops[t.stop].name}»`);
    return null;
  }

  // подъехать к зданию: ближайшая улица, откуда его видно целиком, носом в его сторону
  function visit(name) {
    const [, x, z] = city.data.marks.find((m) => m[0] === name);
    const far = FAR[name] ?? 95;
    let best = null;
    for (const [, t] of city.around(x, z, 3)) for (const s of t.roads) for (let d = 4; d < s.len - 4; d += 8) {
      const cx = s.ax + s.ux * d, cz = s.az + s.uz * d, away = Math.hypot(cx - x, cz - z);
      const score = Math.abs(away - far) + (s.level > 2 ? 60 : 0) + 40 * (1 - Math.abs((x - cx) * s.ux + (z - cz) * s.uz) / away);
      if (away > 45 && (!best || score < best.score) && !city.blocked(cx, cz)) best = { score, s, cx, cz };
    }
    if (!best) return teleport(x, z);
    const { s, cx, cz } = best, forth = s.road.one || (x - cx) * s.ux + (z - cz) * s.uz > 0 ? 1 : -1, side = s.road.one ? 0 : s.width / 4;
    settle({ x: cx - s.uz * forth * side, z: cz + s.ux * forth * side, heading: Math.atan2(s.ux * forth, s.uz * forth) });
    orbit = wrap(Math.atan2(x - me.x, z - me.z) - me.heading) * 0.8; // камера сразу повёрнута к зданию
    pitch = -0.12;
    orbitTill = performance.now() + 6000;
  }

  // встать на парковку у входа, носом к зданию
  function park(v) {
    // у заведения — носом к улице, на заправке — вдоль колонок
    const { to } = lot(v), turn = v.h + (v.station ? Math.PI / 2 : Math.PI), h = Math.atan2(Math.sin(turn), Math.cos(turn));
    const free = (v.station ? [[7, 19.3], [-7, 19.3], [7, 14.7], [-7, 14.7]] : [0, 3, -3].map((a) => [a, to - 2.4])).map((p) => spotOf(v, ...p)).find((p) => !others().some((o) => o.drive && Math.hypot(o.drive.x - p.x, o.drive.z - p.z) < 2.6));
    settle({ ...(free ?? spotOf(v, 0, to + 2)), heading: h });
    pitch = -0.14; // камера ненадолго поднята, чтобы было видно вывеску
    orbitTill = performance.now() + 7000;
  }

  // карта и машины качаются, пока выбирают машину; если не вышло — спросим снова по кнопке
  let map = null;
  const prepare = () => {
    map ??= Promise.all([getJson(`${TOWN}/map.json`), getBytes(`${TOWN}/houses.bin`).catch(() => null)]).catch((e) => {
      map = null;
      throw e;
    });
    map.catch(() => {});
    loadCars().catch(() => {});
    return map;
  };
  const painted = () => new Promise((ok) => { // дать экрану показать новую надпись перед долгой работой
    setTimeout(ok, 120);
    requestAnimationFrame(() => setTimeout(ok, 0));
  });
  // пока открыт гараж, видеокарта собирает все материалы и принимает картинки: потом на ходу ничего не дёргается
  async function warm() {
    const late = new Promise((ok) => setTimeout(ok, 8000));
    // машина из потока и автобус со всеми огнями: их материалы понадобятся через секунду
    const guests = [makeCar(standIn('sorokovka'), 0xffffff, { pooled: true }), makeBus(0x1f9d4a, 1)], walker = self();
    try {
      tyres ??= createWheels(scene);
      for (const { root, lights: shine } of guests) {
        root.position.set(me.x, me.y, me.z);
        scene.add(root);
        shine(LEFT | RIGHT | HEAD | BRAKE | BACK, 1, true);
      }
      if (walker) {
        walker.root.position.set(me.x + Math.sin(me.heading) * 6, me.y, me.z + Math.cos(me.heading) * 6);
        scene.add(walker.root);
      }
      weather(performance.now() / 1000);
      camera.position.set(me.x, me.y + 2.4, me.z);
      await Promise.race([late, renderer.compileAsync(scene, camera)]);
      for (let i = 0; i < 4; i++) {
        camera.lookAt(me.x + Math.sin(me.heading + (i * Math.PI) / 2), me.y + 2.2, me.z + Math.cos(me.heading + (i * Math.PI) / 2));
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        await painted();
      }
    } catch (e) {
      console.error(e); // не вышло заранее — соберётся на ходу
    } finally {
      for (const { root } of guests) scene.remove(root);
      if (walker) scene.remove(walker.root);
    }
  }
  let warming = false;
  async function start() {
    if (loading) return;
    tuner.remember();
    if (duty) jobs.stop(); // выбрали свою машину — смена в скорой закончена
    autoFull(settings.screen === 'land');
    if (active) { // сменили машину, не выходя с улицы
      loading = true;
      try { await loadFlow(choice.kind); } catch { return note('Машина не загрузилась, проверьте интернет'); } finally { loading = false; }
      Object.assign(me, createCar(choice.kind, me.x, me.z, me.heading), { y: me.y });
      $('garage').hidden = true;
      return setCar();
    }
    loading = true;
    const go = $('garage-go');
    go.textContent = 'Загружаем улицы…';
    go.ariaBusy = 'true';
    let text = 'Поехали';
    // ответа долго нет — значит, сервер спал и просыпается
    const slow = setTimeout(() => (go.textContent = 'Сервер просыпается, до минуты…'), 5000);
    let quiet = null;
    try {
      if (!city) {
        const [data, small] = await prepare();
        clearTimeout(slow);
        go.textContent = 'Строим город…';
        await painted();
        const loaded = createCity(data, undefined, small);
        quiet = watch((k) => (go.textContent = `Загружаем улицы… ${Math.round(k * 100)}%`));
        signals = createSignals(loaded);
        [streets, , tower, rails] = await Promise.all([createStreets(scene, loaded, signals, touch || quality().lite, (group) => renderer.compileAsync(group, camera, scene)), loadCars(), loaded.data.hill && createTower(0.13), loaded.transit && createRails(scene, loaded).catch((e) => (console.error(e), null))]);
        city = loaded;
        traffic = createTraffic(city, seconds, signals, hours);
        sergek = createSergek(city, signals);
        view2d = createMapView(city);
        people = createPeople(scene, city);
        police = createPolice(city);
        patrols = createPatrols(scene, city);
        voice = createVoice({ sound, radio, settings, streets: city.names });
        sky = createSky(scene, renderer);
        fx = createFx(scene);
        fx.dress(climate.season);
        wreck = createWreck({
          scene, streets, fx, sound, blocked: (x, z) => city.blocked(x, z), much: () => ({ tiny: 0.3, low: 0.55, mid: 0.85 }[level] ?? 1),
          season: () => ({ name: climate.season, cover: climate.now.cover }),
        });
        for (const m of broken.splice(0)) wreck.put(m, m.ago ?? 0);
        sky2 = createFireworks(scene, { sparks: { tiny: 4500, low: 11000, mid: 26000 }[level] ?? 40000 });
        party = createNewYear({ sound, voice });
        lampMap = createGlow(settings.quality === 'tiny' ? 256 : 512);
        if (loaded.data.hill) {
          gateSign = createSign(scene);
          const gateway = city.place(null, GATE.x, GATE.z, 0.5, 4);
          const gs = Math.sin(gateway.heading), gc = Math.cos(gateway.heading);
          gateSign.stand(gateway.x + gs * 9, gateway.z + gc * 9, gateway.heading + Math.PI);
        }
        scenery();
        poles();
        guide = createNavigator({
          scene, city, view: view2d, places: places(), streets: STREETS, hour, day: () => night < 0.5, settings, note, voice,
          leave: (id) => {
            if (id === TOWN) return note(`Вы уже ${SITE.at}`);
            toggle('trip', true);
            trip.open(id);
          },
          position: here, drivers: () => [...drivers.values()].map(({ p }) => whereIs(p)), cams: sergek.list,
          teleport: (x, z, id) => {
            const v = [...VENUES, ...PUMPS].find((o) => o.id === id);
            if (v) park(v);
            else if (PLACES[id]) visit(id);
            else if (id === GATE.id) teleport(x, z, null, 4);
            else if (/^(metro|lrt)-/.test(id ?? '')) teleport(x, z, null, 4);
            else teleport(x, z);
          }, onOpen: (open) => {
            toggle('citymap', open);
            if (open) guide.open();
          },
          onVoice: (value) => {
            settings.voice = value;
            saveSettings(settings);
            showSettings();
            guide.hello();
          },
        });
      }
      jobs ??= createJobs({
        scene, city, car: () => me, fit: () => FIT[me.kind], hill, own: () => market.mine(me.kind), here, walking: () => walk.on, man: self, floor, guide, who, send, note, sound, voice, paid, lend, limit: () => limit, warm: () => climate.warm, trunk: (open) => rescue?.mask & 256 ? open || rescue.lid('boot', false) : open && rescue?.lid('boot', true),
      });
      crew ??= createCrew({
        scene, me: () => me, rig: () => rig, person, fx, sound, wreck: () => wreck, put: (spot) => (putCar(spot), (chase = null)),
        others: () => others().map((p) => p.drive).filter(Boolean),
        turnTo: (n) => { if (n === null) view(camWas); else camWas = cam, view(n); },
      });
      service ??= createService({
        crew, afoot: () => walk.on, aid: () => rescue,
        me: () => me, here, coins: () => who()?.coins ?? 0, send, note, sound, fx, racing: () => !!racer?.on,
        bent: (dents) => dress(dents),
        rinse: (k) => Object.assign(coat, { top: Math.min(coat.top, 1 - k), low: Math.min(coat.low, 1 - k) }), // мойка смывает и снег
        route: (v) => {
          toggle('citymap', true);
          guide.open();
          guide.choose(pump(v));
        },
      });
      hauler ??= createTow({
        scene, me: () => me, path: (a, b) => guide.path(a, b), blocked: (x, z) => city.blocked(x, z), rise: (x, z, y) => floor(x, z, y ?? 0), say: note,
        others: () => [...[...cars.values()].map((c) => c.bot), ...[...drivers.values()].map((d) => d.car.root.position)],
        dark: (on) => $('d-veil').classList.toggle('on', on), bar: (k, left) => rescue.bar(k, left),
      });
      rescue ??= createRescue({
        me: () => me, rig: () => rig, fit: () => FIT[me.kind], walk, service, hauler, city, who, send, note, sound, stars: () => police.stars, racing: () => !!racer?.on, bogged: () => bogged,
        mates: () => [...drivers].map(([id, d]) => ({ id, name: d.p.name, kind: d.car.kind, x: d.car.root.position.x, y: d.car.root.position.y, z: d.car.root.position.z, h: d.car.root.rotation.y, mask: d.p.drive?.l ?? 0, out: !!d.p.drive?.f })),
        put: (spot) => (putCar(spot), (chase = null)), dark: (on) => $('d-veil').classList.toggle('on', on),
        hazards: () => { hazard = true; if (since < 0) since = clockNow; }, sheet: () => { $('service').hidden = false; service.sheet(); },
      });
      $('d-lids').onclick = () => {
        $('d-menu').hidden = true;
        if (walk.on) note('Подойдите к капоту или к багажнику', 3000);
        else if (Math.abs(me.speed) > 0.8) note('Сначала остановитесь', 2500);
        else rescue.menu();
      };
      homes ??= createHomes({
        scene, who, send, note, sound, own: id, coins: () => who()?.coins ?? 0, enter: exit, go: (x, z) => teleport(x, z, null, 4),
        ready: () => active && !leaving && !jobs.busy && !police.units.length && !racer.on,
        close: () => toggle('flats', false),
        open: (jk, n) => {
          toggle('flats', true);
          homes.sheet(jk, n);
        },
        route: (place) => {
          toggle('citymap', true);
          guide.open();
          guide.choose(place);
        },
      });
      homes.set(residents.list);
      homes.answer({ own: residents.own });
      racer ??= createRacer({
        scene, city, send, note, sound, me: () => me, players: others, own: id,
        ready: () => active && !leaving && Math.abs(me.speed) < 1.5 && !jobs.busy && !police.units.length,
        close: () => {
          for (const id of ['races', 'work', 'citymap', 'friends', 'setup', 'radio', 'flats', 'service', 'trip', 'mounts']) $(id).hidden = true;
          tuner.close();
          guide.stop();
        },
        settle: (spot) => {
          gridding = true;
          settle(spot);
          gridding = false;
        },
      });
      await loadCar(choice.kind, quality().lite);
    } catch (e) {
      console.error(e);
      text = 'Не загрузилось. Нажмите ещё раз';
      send({ t: 'oops', text: `${e?.name}: ${e?.message} ${e?.stack ?? ''}` }); // причина видна в журнале сервера
      note(/fetch|load|network|abort|time|\d{3}$/i.test(`${e?.name} ${e?.message}`) ? 'Не получилось загрузить карту, проверьте интернет' : `Ошибка игры: ${e?.message}`, 12000);
      return;
    } finally {
      clearTimeout(slow);
      quiet?.();
      if (!city || text !== 'Поехали') {
        loading = false;
        go.textContent = text;
        go.ariaBusy = null;
      }
    }
    const keep = me;
    me = Object.assign(createCar(choice.kind, keep?.x, keep?.z, keep?.heading), { y: keep?.y ?? 0 });
    active = true;
    clockAt = -100;
    town = { ratio: renderer.getPixelRatio(), tone: renderer.toneMapping, exposure: renderer.toneMappingExposure, shadow: [renderer.shadowMap.enabled, renderer.shadowMap.autoUpdate] };
    idle(); // память под тени помещений на улице не нужна
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    document.body.classList.add('driving');
    warming = true;
    go.textContent = 'Почти готово…';
    setCar();
    send({ t: 'dents', list: service.care.dents });
    if (!keep) {
      if (cameBy() === 'rail' && SITE.rail) visit(SITE.rail); // приехали поездом — выходим у вокзала
      else if (SITE.start) teleport(...SITE.start);
      else park(VENUES.find((v) => v.id === 'hall'));
      note(`Это ${SITE.title}. Клуб, кино, библиотека, игры и каток есть на карте: выберите и езжайте по маршруту`, 8000);
    }
    else {
      streets.update(here().x, here().z, Math.round(quality().see), quality().rich, true);
      afoot();
    }
    fit();
    if (!keep) await warm();
    if (!quality().lite) loadRest(() => new Promise((ok) => setTimeout(ok, 1500))); // остальные машины потока — понемногу, уже на ходу
    warming = loading = false;
    pace = null;
    go.textContent = text;
    go.ariaBusy = null;
    document.body.classList.remove('picking');
    stage.drop();
    $('garage').hidden = true;
    $('drive').hidden = false;
    fit();
    sound.on();
    sound.motor(tuner.voiced(CARS[choice.kind]));
    if (!walk.on) {
      sound.ignite();
      radio.resume();
    }
    money(tenge, plate);
    if (!keep && hintOnce()) howTo(true);
    if (settings.drift === 'on') note('Дрифт включён: входите в поворот под газом');
  }

  let near = null, asked = 0; // заведение, у которого стоим
  const inside = (v) => others().filter((o) => !o.drive && inRoom(v.room, o)).length;
  // нижняя станция канатки: отсюда поднимаются на Көк-Төбе
  function cableStation() {
    const [, x, z] = city.data.marks.find((m) => m[0] === HILL.mark) ?? [];
    return Math.hypot(here().x - x, here().z - z) < 130 ? HILL : null;
  }
  // колледж: крыльцо на Калдаякова, на машине — с улицы напротив
  function campus() {
    const [, x, z] = city.data.marks.find((m) => m[0] === COLLEGE.mark) ?? [], [a, b] = COLLEGE.porch;
    return Math.hypot(here().x - x - a, here().z - z - b) < (walk.on ? 26 : 45) ? COLLEGE : null;
  }
  // двери на первых этажах, за которыми есть зал: лаунж-бар, мейрамхана, банки, фитнес
  let hallDoors = null;
  function hallDoor(p) {
    hallDoors ??= city.data.services.flatMap(([x, z, face, kind]) => (hallOf(kind) ? [[x, z, Math.sin(face), Math.cos(face), hallOf(kind)]] : []));
    let best = null, far = walk.on ? 5 : 15;
    for (const [x, z, s, c, hall] of hallDoors) {
      const dx = p.x - x, dz = p.z - z, out = dx * s + dz * c, away = Math.hypot(dx, dz);
      if (away < far && out > 0) [best, far] = [hall, away];
    }
    return best;
  }
  function approach(t) {
    if (t - asked < 0.25) return;
    asked = t;
    const p = here();
    if (ride) near = seatInfo();
    else near = (walk.on && rails?.waiting(p, seconds())) || (walk.on || Math.abs(me.speed) < 4 ? venueNear(VENUES, p.x, p.z) ?? (walk.on ? null : venueNear(PUMPS, p.x, p.z)) ?? rails?.gateAt(p, walk.on, seconds()) ?? cableStation() ?? campus() ?? (walk.on || Math.abs(me.speed) < 1 ? hallDoor(p) : null) ?? (Math.hypot(p.x - GATE.x, p.z - GATE.z) < GATE.r ? GATE : null) ?? homes.doorAt(p, walk.on) : null);
    if (near?.venue && walk.on) { // пешком — только у самых дверей
      const [a, b] = localOf(near, p.x, p.z);
      if (Math.abs(a) > 9 || b > near.d / 2 + 7) near = null;
    }
    if (walk.busy || astrideNow()) near = null;
    if (police.stars) near = null; // пока за нами погоня, в заведении не спрячешься
    $('d-enter').hidden = !near;
    if (!near) return;
    onNear(near);
    const n = near.room ? inside(near) : 0;
    $('enter-icon').setAttribute('href', near.station ? '#i-fuel' : near.ride || near.rail ? '#i-steer' : '#i-door');
    $('enter-do').textContent = near.ride ? (ride.want ? 'Едем до остановки' : 'Выйти') : near.rail ? (near.tram ? 'Сесть' : 'Ждём') : near.station ? 'Обслужить' : 'Войти';
    $('enter-name').textContent = near.title;
    $('enter-info').textContent = n ? `внутри ${n} чел.` : near.about;
  }

  function exit(venue) {
    active = false;
    clip.stop();
    crew?.stop();
    rescue?.stop();
    held.clear();
    guide.stop();
    police.reset();
    $('d-chase').hidden = $('d-siren').hidden = $('arrest').hidden = true;
    radio.stop();
    sound.off();
    lampMap.off();
    sky2.stop();
    party.stop();
    honking = leaving = false;
    ride = null;
    tuner.close();
    racer.quit();
    jobs.stop();
    drift.drop();
    send({ t: 'drive', off: true });
    for (const id of ['drive', 'citymap', 'setup', 'radio', 'friends', 'garage', 'work', 'flats', 'biz', 'service']) $(id).hidden = true;
    document.body.classList.remove('driving', 'turned', 'tall', 'cabin', 'afoot', 'onrail');
    (lens.drop(), lacquer.on(false));
    renderer.setPixelRatio(town.ratio);
    renderer.toneMapping = town.tone;
    renderer.toneMappingExposure = town.exposure;
    [renderer.shadowMap.enabled, renderer.shadowMap.autoUpdate] = town.shadow;
    renderer.shadowMap.needsUpdate = true;
    dispatchEvent(new Event('resize'));
    onEnter(venue);
  }

  // ---------- тенге, номер, дрифт ----------
  function money(sum, text) {
    tenge = sum;
    if (text && text !== plate) {
      plate = text;
      rig?.plate(plate);
    }
    drawPlate($('plate-now'), plate);
    $('d-money').textContent = $('garage-money').textContent = `${tg(tenge)}`;
    price();
    market.refresh();
  }
  const paid = (sum) => {
    const box = $('d-score');
    box.hidden = false;
    box.className = 'paid';
    box.textContent = `+${tg(sum)}`;
    scored = performance.now() + 1800;
    sound.coins();
  };
  // ---------- езда по правилам ----------
  let points = 100;
  try { points = Math.max(0, Math.min(100, Number(localStorage.getItem('nightcit-pdd') ?? 100) || 0)); } catch { /* закрытый режим */ }
  const pdd = createPdd(points);
  function byRules(dt, t, road, lit) {
    if (racer.on || police.stars || jobs?.wail) return; // скорой на вызове можно
    const wrong = settings.police === 'on' && road.gap < 0.2 && Math.abs(me.y) < 0.6 && wrongWay(road.segment, me), dark = night > 0.6 && !lit;
    for (const e of pdd.update(dt, t, { speed: Math.abs(me.speed), over: limit ? Math.abs(me.speed) * 3.6 - limit : 0, wrong, dark })) {
      if (e.type === 'clean') send({ t: 'clean' });
      else {
        note(`ПДД ${e.points}: ${RULES[e.why]}`, 2500);
        if (e.why === 'wrong' || e.why === 'dark') police.deed(e.why, t, me, { patrols: squad });
      }
      try { localStorage.setItem('nightcit-pdd', pdd.points); } catch { /* закрытый режим */ }
    }
  }
  const stop = createStop({ send, shout: (...a) => voice?.shout(...a), person, floor, scene, me: () => me, done: () => { held.clear(); police.release(clockNow); } });
  let loot = null; // сумка из банка: { sum, text, hot — погоня началась }

  const fined = ({ sum, paid: taken = sum, why, again = 1, list = [], full, early, spare, loot: taken2 }) => {
    const short = taken < sum ? `, списали ${tg(taken)}: больше нет` : '';
    if (why === 'speed') $('ticket-sum').textContent = sum ? `Штраф ${tg(sum)}${again > 1 ? ` (нарушение ${again}-е, дороже)` : ''}${short}` : 'Предупреждение';
    else if (why === 'police') {
      stop.bill({ sum, short, list, full, early, spare, loot: taken2 });
      if (taken2) loot = null;
    } else if (sum) $('ticket-sum').textContent = `Штраф ${tg(sum)}${short}`;
  };
  const wanted = () => parsePlate(`${$('plate-digits').value} ${$('plate-letters').value} ${$('plate-region').value}`);
  function price() {
    const p = wanted(), cost = p && platePrice(p);
    $('plate-take').textContent = p ? `Взять за ${tg(cost)}` : 'Введите 3 цифры и 3 буквы';
    $('plate-take').disabled = !p || cost > tenge || p.text === plate;
    $('plate-random').disabled = tenge < CHANGE;
    drawPlate($('plate-new'), p?.text ?? `${$('plate-digits').value.padEnd(3, '·')} ${$('plate-letters').value.toUpperCase().padEnd(3, '·')} ${$('plate-region').value}`);
  }
  $('plate-region').replaceChildren(...Object.entries(REGIONS).sort(([a], [b]) => a - b).map(([code, name]) => Object.assign(document.createElement('option'), { value: code, textContent: `${code} ${name}` })));
  $('plate-region').value = SITE.code;
  $('plate-digits').oninput = (e) => {
    e.target.value = e.target.value.replace(/\D/g, '');
    price();
  };
  $('plate-letters').oninput = (e) => {
    e.target.value = e.target.value.replace(/[^a-z]/gi, '').toUpperCase();
    price();
  };
  $('plate-region').onchange = price;
  $('plate-take').onclick = () => send({ t: 'plate', text: wanted().text });
  $('plate-random').textContent = `Случайный за ${tg(CHANGE)}`;
  $('plate-random').onclick = () => send({ t: 'plate', region: $('plate-region').value });
  const plated = (m) => {
    $('plate-note').textContent = m.error ?? `Готово: ${m.plate}, списано ${tg(m.price)}`;
    if (m.error) return;
    sound.coins();
    if (police?.wanted) note('Новый номер: патруль вас больше не ищет');
    police?.forget();
  };

  // ---------- радио ----------
  let stations = [], deaf = 0, onSong = () => {};
  function showRadio() {
    const live = radio.on && !radio.track;
    $('radio-power').textContent = live ? 'Выключить' : 'Включить';
    for (const b of $('radio-list').children) b.ariaChecked = String(live && radio.playing === b.dataset.id);
    $('d-tune').textContent = radio.on ? `♪ ${radio.title}` : '';
  }
  function listenTo(st) {
    $('radio-note').textContent = '';
    settings.station = st.id;
    saveSettings(settings);
    radio.live(st);
    showRadio();
  }
  // станция замолчала: сами переходим на следующую
  function silentStation(st, blocked) {
    if (st.track) { // песня с телефона не открылась
      radio.pause();
      note(blocked ? 'Нажмите ещё раз: браузер ждёт касания' : `«${st.title}» не открывается`, 3000);
      return showRadio();
    }
    if (blocked) {
      radio.toggle(false);
      $('radio-note').textContent = 'Нажмите «Включить» ещё раз: браузер ждёт касания.';
      return showRadio();
    }
    stations = stations.filter((s) => s !== st);
    drawStations();
    const next = ++deaf < 6 && stations[0];
    if (next) listenTo(next);
    else radio.toggle(false);
    $('radio-note').textContent = next ? `«${st.title}» молчит, включили «${next.title}».` : 'Станции сейчас не отвечают. Попробуйте чуть позже.';
    showRadio();
  }
  function drawStations() {
    $('radio-list').replaceChildren(...stations.map((st) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio' });
      b.dataset.id = st.id;
      b.append(Object.assign(document.createElement('b'), { textContent: st.title }), Object.assign(document.createElement('small'), { textContent: st.about }));
      b.onclick = () => {
        deaf = 0;
        listenTo(st);
      };
      return b;
    }));
  }
  // список даёт наш сервер: только станции Казахстана, которые сейчас звучат
  async function askStations() {
    if (stations.length) return;
    $('radio-wait').textContent = 'Ищем станции…';
    try { stations = await (await fetch('radio.json')).json(); } catch { /* ниже скажем, что не вышло */ }
    $('radio-wait').textContent = stations.length ? '' : 'Список станций сейчас не отвечает. Откройте радио ещё раз чуть позже.';
    drawStations();
    showRadio();
  }
  $('radio-power').onclick = () => {
    deaf = 0;
    if (radio.on && !radio.track) radio.toggle(false);
    else {
      const st = stations.find((s) => s.id === settings.station) ?? stations[0];
      if (st) listenTo(st);
    }
    showRadio();
  };

  // ---------- карта ----------
  const toggle = (id, open) => {
    const panel = $(id), show = open ?? panel.hidden;
    if (show) tuner.close();
    for (const other of ['citymap', 'setup', 'radio', 'friends', 'work', 'races', 'flats', 'biz', 'service', 'weather', 'trip', 'mounts']) $(other).hidden = other !== id || !show;
    return show;
  };
  const pump = (v) => ({ id: v.id, img: 'azs', title: v.title, group: 'Заправки', ...spotOf(v, 0, 20) });
  const places = () => [
    ...VENUES.map((v) => ({ id: v.id, title: v.title, venue: true, group: 'Заведения', ...spotOf(v, 0, lot(v).to) })),
    ...(gateSign ? [{ ...GATE, venue: true, group: 'Заведения' }] : []),
    ...PUMPS.map(pump),
    ...Object.entries(PLACES).map(([id, title]) => {
      const [, x, z] = city.data.marks.find((m) => m[0] === id);
      return { id, title, x, z, group: groupOf(id) };
    }),
    ...(city.transit?.metro ?? []).map(([name, , , x, z], i) => ({ id: `metro-${i}`, img: 'metro', title: name, about: 'станция метро', x, z, group: 'Метро', tint: '#ff5a4a', small: true })),
    ...(city.transit?.stops ?? []).map(({ i, s, name }) => ({ id: `lrt-${i}`, img: 'lrt', title: `ЛРТ ${name}`, about: 'остановка трамвая', x: city.transit.on(s).x, z: city.transit.on(s).z, group: 'ЛРТ', tint: '#19c0c8', small: true })),
  ];
  $('d-map').onclick = $('minimap').onclick = () => toggle('citymap') && guide.open();
  $('map-close').onclick = () => toggle('citymap', false);
  $('map-3d').onclick = () => {
    toggle('citymap', false);
    model ??= createCity3d({
      renderer, city, places: places(), quality, position: () => ({ ...here(), heading: walk.on ? walk.body.heading : me.heading }),
      onPick: (place) => {
        toggle('citymap', true);
        guide.open();
        guide.choose(place);
      },
    });
    model.open();
  };
  $('d-work').onclick = () => toggle('work') && (jobs.sheet(), journey.sheet());
  $('work-tune').onclick = () => {
    toggle('work', false);
    tuner.show();
  };
  $('work-race').onclick = () => toggle('races') && racer.sheet();
  $('work-flat').onclick = () => toggle('flats') && homes.sheet();
  $('work-biz').onclick = () => toggle('biz') && market.sheet();
  $('biz-close').onclick = () => toggle('biz', false);
  $('flats-close').onclick = () => toggle('flats', false);
  $('d-care').onclick = () => toggle('service') && service.sheet();
  $('service-close').onclick = () => toggle('service', false);
  $('races-close').onclick = () => toggle('races', false);
  $('garage-tune').onclick = () => start().then(() => active && setTimeout(tuner.show, 300));
  $('work-close').onclick = () => toggle('work', false);
  $('work').addEventListener('click', (e) => e.target.closest('#work-taxi, #work-food, #work-tour') && toggle('work', false));

  // ---------- друзья и полный экран ----------
  const everyone = all;
  const friends = createFriends({ me: here, players: everyone, plate: () => plate, cars: CARS, note, jump: (x, z) => (toggle('friends', false), teleport(x, z)), route: (place) => (toggle('friends', false), toggle('citymap', true), guide.open(), guide.choose(place)) });
  $('d-plate').onclick = $('d-friends').onclick = () => toggle('friends') && friends.show();
  $('friends-close').onclick = () => toggle('friends', false);
  $('friends-invite').onclick = () => friends.invite();
  $('friends-chat').onsubmit = (e) => {
    e.preventDefault();
    const text = $('friends-msg').value.trim();
    if (text) send({ t: 'chat', text });
    $('friends-msg').value = '';
    $('friends-msg').blur();
    toggle('friends', false);
  };
  for (const b of $('friends-quick').children) b.onclick = () => {
    send({ t: 'chat', text: b.textContent });
    toggle('friends', false);
  };
  $('d-full').hidden = isApp();
  const howTo = (open) => ($('apple').hidden = !open);
  $('apple-close').onclick = () => howTo(false);
  // меню: всё, что нужно не каждую минуту
  const menu = (on = $('d-menu').hidden) => {
    $('d-menu').hidden = !on;
    $('d-menu-open').ariaExpanded = $('d-menu-open').ariaPressed = String(on);
  };
  $('d-menu-open').onclick = () => menu();
  for (const b of $('d-menu').querySelectorAll('[data-tap]')) b.addEventListener('click', () => $(b.dataset.tap).click());
  $('d-menu').addEventListener('click', (e) => e.target.closest('button') && !e.target.closest('#d-cops, #d-ears, #d-sound') && menu(false));
  const copsNow = () => {
    $('d-cops').dataset.on = settings.police === 'on';
    $('d-cops').lastElementChild.textContent = settings.police === 'on' ? 'Полиция есть' : 'Без полиции';
  };
  $('d-cops').onclick = () => {
    $('setup').querySelector(`[data-set="police"] [data-value="${settings.police === 'on' ? 'off' : 'on'}"]`).click();
    note(settings.police === 'on' ? 'Полиция снова на дорогах' : 'Полиция выключена: никто не догоняет и не останавливает', 2500);
  };
  $('d-songs').onclick = () => toggle('radio') && askStations();
  $('d-eat').onclick = () => $('drive').querySelector('.vital').click();
  $('d-full').onclick = async () => (canFull ? await switchFull(settings.screen === 'land') : howTo(true));
  const fullNow = () => ($('d-full').ariaPressed = String(isFull()));
  document.addEventListener('fullscreenchange', fullNow);
  document.addEventListener('webkitfullscreenchange', fullNow);

  // ---------- «Сергек»: столбы с камерами рядом с машиной и карточка нарушения ----------
  const masts = [];
  function poles() {
    for (let i = 0; i < 12; i++) {
      const mast = new THREE.Mesh(shape('camera_pole'), stockMaterial);
      scene.add(mast);
      mast.visible = false;
      masts.push(mast);
    }
  }
  function placePoles() {
    const p = here(), list = sergek.near(p.x, p.z, 260).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    masts.forEach((mast, i) => {
      const c = list[i];
      mast.visible = !!c;
      if (!c) return;
      const side = c.road.width / 2 + 1.1; // справа по ходу, стрела над дорогой
      mast.position.set(c.x - Math.cos(c.h) * side, city.decks.at(c.x, c.z, 0, c.h), c.z + Math.sin(c.h) * side);
      mast.rotation.y = c.h;
    });
  }
  let ticket = null, ticketTill = 0; // кого снимать в конце кадра
  function showTicket({ cam: at, kmh, red }) {
    const g = $('ticket-photo').getContext('2d'), w = canvas.width, h = canvas.height, k = Math.min(w / 320, h / 180);
    g.drawImage(canvas, (w - 320 * k) / 2, (h - 180 * k) / 2, 320 * k, 180 * k, 0, 0, 320, 180);
    g.fillStyle = '#000a';
    g.fillRect(0, 158, 320, 22);
    g.fillStyle = '#fff';
    g.font = '600 12px ui-monospace, monospace';
    g.fillText(`${plate}  ${kmh} км/ч  ${astanaClock(now())}`, 8, 173);
    $('ticket-text').textContent = red ? 'Проезд на красный' : `${kmh} км/ч, можно ${at.limit}`;
    $('ticket-sum').textContent = '';
    $('d-ticket').hidden = false;
    ticketTill = performance.now() + 5200;
  }
  const flash = () => {
    sound.shutter();
    $('d-flash').getAnimations().forEach((a) => a.cancel());
    $('d-flash').animate([{ opacity: 0.85 }, { opacity: 0 }], 420);
  };

  const journey = createJourney({ who, send, note, sound, close: () => toggle('work', false) });
  const trip = createTrip({ who, send, note, sound, ready: () => !police.units.length && !jobs?.busy && !racer?.on && !hauler?.on && !ride, close: () => toggle('trip', false) });
  const clip = createClip({
    canvas: renderer.domElement, sound, note, tall: () => settings.clip !== 'wide', close: () => { $('d-menu').hidden = true; toggle('setup', false); },
    info: () => ({ town: SITE.title, place: street || SITE.title, speed: walk.on ? undefined : Math.round(Math.abs(me.speed) * 3.6) }),
  });
  $('d-clip').onclick = clip.start;
  const stable = createStable({
    who, send, note, sound,
    ready: () => (police.stars || police.units.length || jobs?.busy || racer?.on || hauler?.on || ride ? 'Сначала закончите дела на дороге: погоню, заказ или гонку' : !walk.on && Math.abs(me.speed) > 7 ? 'Сначала остановите машину' : ''),
    go: (kind) => { toggle('mounts', false); mount(kind); },
  });
  const kitchen = createDoner({
    send, note, sound, paid: (sum) => paid(sum),
    ready: () => (jobs?.on ? 'Сначала закончите смену' : police.units.length || racer?.on || hauler?.on ? 'Сначала закончите дела на дороге' : !walk.on && Math.abs(me.speed) > 1 ? 'Сначала остановитесь' : ''),
  });
  $('work-doner').querySelector('small').textContent = donerTerms();
  $('work-doner').onclick = () => {
    kitchen.open();
    if (kitchen.on) toggle('work', false);
  };
  $('work-mounts').onclick = () => toggle('mounts') && stable.sheet();
  $('mounts-close').onclick = () => toggle('mounts', false);
  $('work-trip').onclick = () => toggle('trip') && trip.open();
  $('trip-close').onclick = () => toggle('trip', false);
  // ---------- гараж ----------
  const market = createMarket({
    who, send, note, sound, choice, start,
    look: () => $('garage-cars').querySelector(`[data-kind="${choice.kind}"]`)?.scrollIntoView({ block: 'nearest' }),
    home: () => { // машину вернули в салон: пересаживаемся на свою
      const own = $('garage-cars').querySelector('[data-own="true"]');
      own.click();
      start().then(() => ($('garage').hidden = false));
    },
  });
  const pick = (box, button) => { for (const x of box.children) x.ariaChecked = String(x === button); };
  $('garage-cars').replaceChildren(...market.order().map((kind) => {
    const car = CARS[kind], b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio' });
    b.dataset.kind = kind;
    b.append(Object.assign(document.createElement('img'), { src: `img/cars/${kind}.png`, alt: '', width: 320, height: 165 }), Object.assign(document.createElement('b'), { textContent: car.title }), document.createElement('small'));
    b.onclick = () => {
      Object.assign(choice, { kind, color: tuner.hue(kind, car.color) });
      $('garage-name').textContent = car.title;
      $('garage-about').textContent = `${car.about[0].toUpperCase()}${car.about.slice(1)}`;
      $('garage-stats').replaceChildren(...[['Скорость', `${car.top} км/ч`, car.top / 300], ['До сотни', `${String(car.sprint).replace('.', ',')} с`, Math.min(1, 4 / car.sprint)], ['Дорога', ability(kind).split(':')[0], offOf(kind)]].map(([name, value, k]) => {
        const row = document.createElement('div');
        row.append(...[['dt', name], ['dd', value], ['i', '']].map(([tag, textContent]) => Object.assign(document.createElement(tag), { textContent })));
        row.style.setProperty('--n', k);
        return row;
      }));
      stage.show(kind, choice.color);
      pick($('garage-cars'), b);
      market.garage();
      pick($('garage-colors'), [...$('garage-colors').children].find((c) => c.dataset.color === `#${choice.color.toString(16).padStart(6, '0')}`));
    };
    return b;
  }));
  $('garage-colors').replaceChildren(...COLORS.map((color, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio', ariaLabel: `Цвет ${i + 1}` });
    b.dataset.color = color;
    b.style.background = color;
    b.onclick = () => {
      choice.color = Number.parseInt(color.slice(1), 16);
      stage.show(choice.kind, choice.color);
      pick($('garage-colors'), b);
    };
    return b;
  }));
  $('garage-cars').querySelector(`[data-kind="${CARS[tuner.last] ? tuner.last : 'nexia'}"]`).click();
  money(0, plate);
  $('garage-close').onclick = () => ($('garage').hidden = true);

  // ---------- настройки ----------
  const rows = document.querySelectorAll('#setup [data-set], #weather [data-set]');
  const showSettings = () => {
    for (const box of rows) for (const b of box.children) b.ariaChecked = String(b.dataset.value === settings[box.dataset.set]);
    $('set-size').value = settings.size;
    $('d-wheel').hidden = settings.steer !== 'wheel';
    $('d-stick').hidden = settings.steer !== 'stick';
    $('d-arrows').hidden = settings.steer !== 'buttons';
    $('d-drift').ariaPressed = String(settings.drift === 'on');
    copsNow();
  };
  $('d-sky').onclick = () => toggle('weather') && climate.show();
  $('weather-close').onclick = () => toggle('weather', false);
  addEventListener('lang', () => {
    if (settings.voice === 'off') return;
    settings.voice = lang();
    saveSettings(settings);
    showSettings();
  });
  for (const box of rows) for (const b of box.children) b.onclick = () => {
    const key = box.dataset.set;
    settings[key] = b.dataset.value;
    saveSettings(settings);
    showSettings();
    if (key === 'quality') {
      if (settings.quality === 'auto') {
        remember(null);
        plain = false;
        level = firstLevel();
      }
      pace = null;
      sharp = 1;
      thrift = 0;
      streets.rebuild();
      setCar();
    }
    if (key === 'rate') {
      gait.half = settings.rate === '30';
      pace = null;
    }
    if (key === 'voice') guide?.hello();
    if (key === 'drift') drift.drop();
    if (key === 'weather') climate.refresh();
    held.clear();
    fit();
  };
  $('set-size').oninput = (e) => {
    settings.size = Number(e.target.value);
    saveSettings(settings);
    fit();
  };
  // громкости: вся игра, своя машина, город, голоса, радио
  const mixer = () => {
    setMaster(settings.vAll / 100);
    sound.level('car', settings.vCar / 100);
    sound.level('city', settings.vCity / 100);
    sound.level('voice', settings.vVoice / 100);
    radio.volume((settings.radio / 100) * (settings.vAll / 100));
  };
  const sliders = document.querySelectorAll('[data-level]');
  const showMixer = () => { for (const el of sliders) {
    el.value = settings[el.dataset.level];
    el.nextElementSibling && (el.nextElementSibling.textContent = `${el.value}%`);
  } };
  for (const el of sliders) el.oninput = () => {
    settings[el.dataset.level] = Number(el.value);
    saveSettings(settings);
    mixer();
    showMixer();
  };
  mixer();
  showMixer();
  $('volume-ios').hidden = (() => { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; })();
  $('d-setup').onclick = () => toggle('setup');
  $('setup-close').onclick = () => toggle('setup', false);
  $('radio-close').onclick = () => toggle('radio', false);
  showSettings();
  // сенсорные руль и педали — только там, где есть палец
  document.body.classList.toggle('touch', touch);
  addEventListener('pointerdown', (e) => e.pointerType === 'touch' && document.body.classList.add('touch'), true);

  // ---------- управление ----------
  const turnSignal = (bit) => {
    sound.lever();
    hazard = false;
    signal = signal === bit ? 0 : bit;
    signalAt = performance.now();
    since = -1; // новый рычаг — мигание с начала
    sound.blinker(false);
    turned = 0;
    lights();
  };
  const lights = () => {
    press('d-left', !hazard && signal === LEFT);
    press('d-right', !hazard && signal === RIGHT);
    press('d-hazard', hazard);
    const mode = lampsOn ?? +(night > 0.3); // 0 — ходовые, 1 — ближний, 2 — дальний
    press('d-lights', mode > 0);
    $('d-lights').dataset.beam = mode;
    $('d-lights').ariaLabel = ['Фары: ходовые огни', 'Фары: ближний свет', 'Фары: дальний свет'][mode];
    $('beam-icon').setAttribute('href', mode === 2 ? '#i-high' : '#i-lights');
  };
  const ACTIONS = {
    'd-left': () => turnSignal(LEFT),
    'd-right': () => turnSignal(RIGHT),
    'd-hazard': () => {
      sound.lever();
      hazard = !hazard;
      signal = 0;
      since = -1;
      sound.blinker(false);
      lights();
    },
    'd-lights': () => {
      sound.lever();
      lampsOn = ((lampsOn ?? +(night > 0.3)) + 1) % 3; // ходовые → ближний → дальний
      lights();
      note(`${['Ходовые огни', 'Ближний свет', 'Дальний свет'][lampsOn]}${lampsOn === 1 ? '. Подержите кнопку — моргнёте дальним' : ''}`, 1800);
    },
    'd-drift': () => {
      settings.drift = settings.drift === 'on' ? 'off' : 'on';
      saveSettings(settings);
      drift.drop();
      showSettings();
      note(settings.drift === 'on' ? 'Дрифт включён: газ и руль в поворот, за занос платят тенге' : 'Дрифт выключен: машина держит дорогу');
    },
    'd-cam': () => {
      if (walk.on) wide = !wide; // пешком: из-за плеча или из глаз
      else view(cam + 1);
    },
    'd-door': door,
    'd-exit': () => {
      held.clear();
      $('garage').hidden = !$('garage').hidden;
    },
    'd-enter': () => near && (near.ride ? askStop() : near.rail ? board(near) : near.station ? toggle('service', true) && service.sheet() : near.door ? homes.use(near) : exit(near)),
    'd-sound': () => {
      sound.muted = !sound.muted;
      press('d-sound', !sound.muted);
    },
  };
  for (const [id, act] of Object.entries(ACTIONS)) $(id).onclick = act;

  // сигнал звучит, пока держат кнопку
  const honk = (on) => {
    honking = on;
    sound.horn('me', on, 1, rig?.kind);
    $('d-horn').classList.toggle('down', on);
  };
  $('d-horn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    $('d-horn').setPointerCapture(e.pointerId);
    honk(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('d-horn').addEventListener(type, () => honk(false));

  // моргнуть дальним: коротко нажал — две вспышки, держишь — горит. Кто едет впереди, уступает полосу
  const asks = [];
  let winkAt = -9, winkHeld = false;
  const wink = (on) => {
    const t = performance.now() / 1000;
    if (on) {
      if (winkHeld) return;
      winkAt = t;
      sound.lever();
      asks.push({ x: me.x, z: me.z, heading: me.heading, at: Math.round(t * 10), till: performance.now() + 700 });
      if (asks.length > 4) asks.shift();
    }
    winkHeld = on;
    $('d-lights').classList.toggle('down', on);
  };
  const beaming = () => {
    const d = performance.now() / 1000 - winkAt;
    return winkHeld ? d < 0.16 || d > 0.3 : d < 0.16 || (d > 0.3 && d < 0.46);
  };
  // фары: коротко нажали — другой режим, подержали — моргнули дальним
  let winkSoon = 0, winked = false;
  $('d-lights').addEventListener('pointerdown', (e) => {
    winked = false;
    $('d-lights').setPointerCapture(e.pointerId);
    winkSoon = setTimeout(() => wink((winked = true)), 220);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('d-lights').addEventListener(type, () => {
    clearTimeout(winkSoon);
    if (winkHeld && winked) wink(false);
  });
  $('d-lights').addEventListener('click', (e) => winked && e.detail && e.stopImmediatePropagation(), true);

  // ---------- рычаг коробки ----------
  const gate = $('d-box'), ball = gate.firstElementChild, knobs = [...gate.querySelectorAll('button')];
  let boxShown = '';
  const gearTo = (to) => {
    if (walk.on || police.mode === 'stopped') return;
    const no = moveLever(me, to);
    sound.shift(!!no);
    if (no) note(no, 2200);
  };
  // рычаг тянут пальцем или просто тыкают в букву; с клавиатуры — обычная кнопка
  const slot = (y) => knobs.reduce((a, b) => (Math.abs(b.offsetTop + b.offsetHeight / 2 - y) < Math.abs(a.offsetTop + a.offsetHeight / 2 - y) ? b : a));
  const seatBall = (b) => (ball.style.translate = `0 ${knobs.indexOf(b) * 100}%`);
  let pulling = null;
  const grab = (e) => e.clientY - gate.getBoundingClientRect().top - gate.clientTop;
  gate.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    gate.setPointerCapture(e.pointerId);
    pulling = slot(grab(e));
    gate.classList.add('down');
    seatBall(pulling);
  });
  gate.addEventListener('pointermove', (e) => {
    const to = pulling && slot(grab(e));
    if (!to || to === pulling) return;
    pulling = to;
    seatBall(to);
    navigator.vibrate?.(6);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) gate.addEventListener(type, () => {
    if (!pulling) return;
    const to = pulling.dataset.gear;
    pulling = null;
    gate.classList.remove('down');
    if (type === 'pointerup') gearTo(to);
    boxShown = '';
  });
  for (const b of knobs) b.onclick = (e) => e.detail || gearTo(b.dataset.gear);
  function showBox() {
    const now = lever(me);
    if (now === boxShown || pulling) return;
    boxShown = now;
    for (const b of knobs) {
      b.ariaChecked = String(b.dataset.gear === now);
      if (b.dataset.gear === now) seatBall(b);
    }
  }

  const fingers = new Map(); // палец → что он держит
  const hold = (id, button) => {
    const old = fingers.get(id);
    if (old === button) return;
    if (button) fingers.set(id, button);
    else fingers.delete(id);
    for (const b of [old, button]) if (b) {
      const on = [...fingers.values()].includes(b);
      b.classList.toggle('down', on);
      held[on ? 'add' : 'delete'](b.dataset.key);
    }
  };
  // соседние кнопки — одна площадка: палец можно перевести с «влево» на «вправо» или с газа на тормоз, не отрывая
  const pad = (box, buttons) => {
    const pick = (e) => buttons.reduce((near, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - e.offsetX) < Math.abs(near.offsetLeft + near.offsetWidth / 2 - e.offsetX) ? b : near));
    box.addEventListener('pointerdown', (e) => {
      const button = buttons.find((b) => b.contains(e.target));
      if (!button && e.target !== box) return;
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      hold(e.pointerId, button ?? pick(e));
      if (navigator.vibrate) navigator.vibrate(8);
    });
    box.addEventListener('pointermove', (e) => fingers.has(e.pointerId) && box.hasPointerCapture(e.pointerId) && e.target === box && hold(e.pointerId, pick(e)));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(type, (e) => box === e.target && hold(e.pointerId, null));
  };
  const keyed = (name) => $('drive').querySelector(`[data-key="${name}"]`);
  pad($('d-arrows'), [keyed('left'), keyed('right')]);
  pad($('d-pedals'), [keyed('brake'), keyed('gas')]);
  pad($('d-hand'), [keyed('hand')]);
  $('drive').addEventListener('contextmenu', (e) => e.preventDefault());
  // руль и плавная дорожка ведут себя одинаково: где палец лёг, там и середина, отпустил — сами возвращаются прямо.
  // Палец ушёл дальше края — середина едет за ним, поэтому обратно поворачивает сразу
  let thumb = null, tail = null;
  const TURN = 118; // на сколько градусов поворачивается нарисованный руль
  function slider(rail, reachOf, paint) {
    const slideTo = (x) => {
      const reach = reachOf(rail.clientWidth);
      thumb.mid = Math.max(x - reach, Math.min(x + reach, thumb.mid));
      const v = (x - thumb.mid) / reach, soft = Math.max(0, Math.abs(v) - 0.05) / 0.95;
      wheelTurn = Math.sign(v) * soft ** 1.35;
      paint(v, reach);
    };
    rail.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (thumb) return;
      rail.setPointerCapture(e.pointerId);
      rail.classList.add('down');
      const off = e.offsetX - rail.clientWidth / 2;
      thumb = { id: e.pointerId, mid: Math.abs(off) > rail.clientWidth * 0.22 ? rail.clientWidth / 2 : e.offsetX }; // ткнул в край — сразу повернул
      tail = () => {
        rail.classList.remove('down');
        paint(0, 0);
      };
      slideTo(e.offsetX);
      navigator.vibrate?.(8);
    });
    rail.addEventListener('pointermove', (e) => thumb?.id === e.pointerId && slideTo(e.offsetX));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) rail.addEventListener(type, drop);
  }
  const drop = (e) => {
    if (!thumb || (e && thumb.id !== e.pointerId)) return;
    thumb = wheelTurn = null;
    tail?.();
  };
  const knob = $('d-stick').lastElementChild, rim = $('d-wheel').firstElementChild;
  slider($('d-stick'), (w) => w * 0.3, (v, reach) => (knob.style.translate = v ? `${v * reach}px 0` : ''));
  slider($('d-wheel'), (w) => w * 0.42, (v) => (rim.style.rotate = v ? `${v * TURN}deg` : ''));

  // ходьба: круглый джойстик слева и кнопка бега справа
  const pace2 = { id: null, x: 0, y: 0, run: false }, disc = $('f-stick'), cap = disc.firstElementChild;
  const lead = (e) => {
    const r = disc.clientWidth / 2, x = (e.offsetX - r) / (r * 0.8), y = (e.offsetY - r) / (r * 0.8), len = Math.max(1, Math.hypot(x, y));
    Object.assign(pace2, { x: x / len, y: y / len });
    cap.style.translate = `${pace2.x * r * 0.62}px ${pace2.y * r * 0.62}px`;
  };
  function letGo() {
    Object.assign(pace2, { id: null, x: 0, y: 0, run: false });
    cap.style.translate = '';
    $('f-run').classList.remove('down');
  }
  disc.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pace2.id = e.pointerId;
    disc.setPointerCapture(e.pointerId);
    lead(e);
  });
  disc.addEventListener('pointermove', (e) => pace2.id === e.pointerId && lead(e));
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) disc.addEventListener(type, (e) => {
    if (pace2.id !== e.pointerId) return;
    Object.assign(pace2, { id: null, x: 0, y: 0 });
    cap.style.translate = '';
  });
  $('f-run').onclick = () => $('f-run').classList.toggle('down', (pace2.run = !pace2.run));

  // наклон телефона как руль: ноль — как держали в первую секунду
  let level0 = null;
  const tilt = (e) => {
    if (settings.steer !== 'tilt' || e.beta === null) return;
    const turned = document.body.classList.contains('turned') ? 90 : screen.orientation?.angle ?? window.orientation ?? 0;
    const roll = turned === 90 ? e.beta : turned === 270 || turned === -90 ? -e.beta : e.gamma;
    level0 ??= Math.abs(roll) < 25 ? roll : 0;
    const v = roll - level0;
    lean = Math.sign(v) * Math.min(1, Math.max(0, Math.abs(v) - 2) / 24) ** 1.15;
  };
  async function tilting(ask) {
    lean = 0;
    level0 = null;
    removeEventListener('deviceorientation', tilt);
    if (settings.steer !== 'tilt') return;
    const need = window.DeviceOrientationEvent?.requestPermission; // iPhone спрашивает разрешение, и только по нажатию
    if (need && ask && (await need.call(DeviceOrientationEvent).catch(() => 'denied')) !== 'granted') {
      settings.steer = 'stick';
      saveSettings(settings);
      showSettings();
      return note('Телефон не разрешил следить за наклоном. Включили руль под палец');
    }
    addEventListener('deviceorientation', tilt);
  }
  tilting(false);
  addEventListener('pointerup', () => settings.steer === 'tilt' && level0 === null && tilting(true), true);
  $('setup').querySelector('[data-set="steer"]').addEventListener('click', () => tilting(true));
  $('salute').onclick = () => {
    if (!party) return;
    toggle('setup', false);
    party.play();
    sky2.year(now(), camera.position);
  };

  const KEYS = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', KeyB: 'behind', ShiftLeft: 'run', ShiftRight: 'run' };
  const STROLL = ['d-cam', 'd-map', 'd-door', 'd-enter']; // что из клавиш работает пешком
  const GEARS = { Digit1: 'R', Digit2: 'N', Digit3: 'D' };
  const TAPS = { KeyC: 'd-cam', KeyV: 'd-cam', KeyF: 'd-door', KeyT: 'd-drift', KeyM: 'd-map', KeyQ: 'd-left', KeyE: 'd-right', KeyX: 'd-hazard', KeyL: 'd-lights', KeyP: 'd-mend', Enter: 'd-enter' };
  addEventListener('keydown', (e) => {
    if (!active || /^(INPUT|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range') return;
    if (e.code === 'KeyH') return void (e.repeat || walk.on || honk(true));
    if (e.code === 'KeyG') return void (e.repeat || walk.on || wink(true));
    if (GEARS[e.code]) return void (e.repeat || gearTo(GEARS[e.code]));
    if (KEYS[e.code]) {
      held.add(KEYS[e.code]);
      e.preventDefault();
    } else if (e.code === 'Enter' && !e.repeat && (jobs?.offer || !$('d-act').hidden)) $(jobs.offer ? 'offer-yes' : 'd-act').click();
    else if (TAPS[e.code] && !e.repeat && (!walk.on || STROLL.includes(TAPS[e.code]))) $(TAPS[e.code]).click();
    else if (e.code === 'Escape') toggle('setup', ['setup', 'citymap', 'radio'].every((id) => $(id).hidden));
  });
  addEventListener('keyup', (e) => (e.code === 'KeyH' ? honk(false) : e.code === 'KeyG' ? wink(false) : held.delete(KEYS[e.code])));
  addEventListener('blur', () => {
    for (const id of [...fingers.keys()]) hold(id, null);
    held.clear();
    honk(false);
    wink(false);
    drop();
  });

  // ---------- другие машины ----------
  const list = [];
  // чужой всадник, мотоциклист или пилот: едет плавно между вестями с сервера
  function mounted(t, d, dt, k) {
    const kind = RIDES[d.m[0] - 1], [x, z, h] = d.f;
    if (t.steed?.kind !== kind) {
      t.steed?.drop();
      t.steed = createMount(scene, kind, blob);
      t.sb = { x, z, y: d.m[1], heading: h, speed: 0, lean: 0, nod: 0 };
    }
    const b = t.sb, ox = b.x, oz = b.z, far = Math.hypot(x - ox, z - oz) > 40, turn = wrap(h - b.heading) * k;
    Object.assign(b, far ? { x, z } : { x: ox + (x - ox) * k, z: oz + (z - oz) * k });
    b.y += (d.m[1] - b.y) * k;
    b.heading = wrap(b.heading + turn);
    b.air = kind === 'heli' && d.m[1] > floor(b.x, b.z, 0) + 0.6;
    const v = far ? 0 : Math.hypot(b.x - ox, b.z - oz) / Math.max(dt, 0.001);
    b.speed += (v - b.speed) * Math.min(1, dt * 5);
    const lean = Math.max(-0.8, Math.min(0.8, Math.atan(b.speed * turn / Math.max(dt, 0.001) / 9.8)));
    b.lean += ((kind === 'heli' ? lean * 0.3 : lean) - b.lean) * Math.min(1, dt * 4);
    b.nod = b.air ? 0.2 * b.speed / MOUNTS.heli.top : 0;
    t.steed.update(dt, b, t.man, night);
    return t.steed.ready;
  }
  const whereIs = ({ drive: d }) => (d.f ? { x: d.f[0], z: d.f[1], h: d.f[2] } : d);
  function showOthers(dt, blink) {
    const eye = here();
    list.length = 0;
    me.parked = walk.on;
    list.push(me, ...police.units);
    if (walk.on && !ride) list.push(walk.body);
    if (rails) list.push(...rails.points());
    const seen = new Set(), foreign = [];
    for (const p of others()) {
      const d = p.drive;
      if (!d || !CARS[d.car]) continue;
      seen.add(p.id);
      d.parked = !!d.f;
      list.push(d);
      if (d.f) list.push({ x: d.f[0], z: d.f[1] });
      let t = drivers.get(p.id);
      const kind = standIn(d.car);
      if (kind !== d.car && !quality().lite) loadFlow(d.car).catch(() => {});
      if (t && (t.car.kind !== kind || t.color !== d.color)) {
        scene.remove(t.car.root);
        if (t.man) scene.remove(t.man.root);
        t = null;
      }
      if (!t) {
        const car = makeCar(kind, d.color, { plate: p.plate ?? undefined, pooled: true });
        const tag = label(p.name, 0.55);
        tag.position.y = 2.5;
        car.root.add(tag);
        car.root.position.set(d.x, rise(d.x, d.z, me.y, d.h), d.z);
        car.root.rotation.y = d.h;
        scene.add(car.root);
        drivers.set(p.id, (t = { car, color: d.color, plate: p.plate, tag }));
      }
      t.p = p;
      if (t.plate !== p.plate) t.car.plate((t.plate = p.plate));
      const { root } = t.car, k = Math.min(1, dt * 9), ox = root.position.x, oz = root.position.z;
      root.position.x += (d.x - ox) * k;
      root.position.z += (d.z - oz) * k;
      root.position.y += (rise(root.position.x, root.position.z, root.position.y, d.h) - root.position.y) * k;
      const turn = wrap(d.h - root.rotation.y);
      root.rotation.y += turn * k;
      t.v = dt > 0 ? Math.min(90, Math.hypot(root.position.x - ox, root.position.z - oz) / dt) : 0;
      t.car.roll((root.position.x - ox) * Math.sin(d.h) + (root.position.z - oz) * Math.cos(d.h), -turn * 2);
      if (t.build !== d.u) t.car.dress((t.build = d.u));
      if (t.dents !== scars.get(p.id)) t.car.dent((t.dents = scars.get(p.id)) ?? []);
      t.car.lights(d.l ?? 0, night, blink);
      if (d.car === 'medik') t.car.beacon(d.j === 3 ? performance.now() / 1000 : null);
      if (Math.hypot(d.x - eye.x, d.z - eye.z) < 90) for (const [which, bit] of [['hood', 128], ['boot', 256], ['door', DOORUP]]) if (t.car.lidOpen(which) !== !!(d.l & bit)) t.car.lid(which, !!(d.l & bit)).catch(() => {});
      t.car.lidsMove(dt);
      const away = Math.hypot(d.x - eye.x, d.z - eye.z);
      root.visible = away < 700;
      // вышел из машины: видим его самого
      if (d.f && !t.man && avatarsReady()) {
        t.man = person(p.name, p.look);
        t.man.root.position.set(d.f[0], me.y, d.f[1]);
        scene.add(t.man.root);
      }
      t.tag.visible = !d.f;
      sign(t.car, d.j === 1);
      if (t.man) {
        const { root: legs } = t.man, on = !!d.f && Math.hypot(d.f[0] - eye.x, d.f[1] - eye.z) < (d.m?.[0] === 3 ? 900 : d.m ? 260 : 160);
        legs.visible = on;
        if (!on && t.steed) t.steed.drop(), (t.steed = null);
        if (on) {
          if (d.m) {
            legs.visible = mounted(t, d, dt, k);
            continue;
          }
          if (t.steed) t.steed.drop(), (t.steed = null), legs.rotation.set(0, d.f[2], 0);
          const px = legs.position.x, pz = legs.position.z, jump = Math.hypot(d.f[0] - px, d.f[1] - pz) > 12 ? 1 : k;
          legs.position.set(px + (d.f[0] - px) * jump, floor(px, pz, city.decks.at(px, pz, eye.y)), pz + (d.f[1] - pz) * jump);
          legs.rotation.y += wrap(d.f[2] - legs.rotation.y) * k;
          t.pace = (t.pace ?? 0) + ((jump === 1 ? 0 : Math.hypot(legs.position.x - px, legs.position.z - pz) / Math.max(dt, 0.001)) - (t.pace ?? 0)) * Math.min(1, dt * 6);
          const into = d.f[3] / 100;
          if (into > 0) {
            legs.position.y += atDoor(FIT[t.car.kind]).lift * Math.max(0, Math.min(1, (into - 0.2) * 2));
            t.sit = (t.sit ?? into) + (into - (t.sit ?? into)) * Math.min(1, dt * 12);
            pose(t.man, 'getin', t.sit, dt);
          } else t.sit = undefined, stride(t.man, t.pace, dt);
          if (t.job !== d.j) wear(t.man, BAG, (t.job = d.j) === 2);
        }
      }
      (d.cops ?? []).forEach(([x, z, h], i) => foreign.push({ id: `${p.id}:${i}`, x, z, h, smooth: true }));
      sound.horn(p.id, !!(d.l & HORN) && away < 160, 1 / (1 + (away / 22) ** 2), d.car); // чужой сигнал слышно рядом
    }
    for (const [id, t] of drivers) if (!seen.has(id)) {
      scene.remove(t.car.root);
      t.car.scrap();
      if (t.man) scene.remove(t.man.root);
      t.steed?.drop();
      sound.horn(id, false);
      drivers.delete(id);
    }

    const q = quality(), bots = racer.running ? racer.rivals : settings.bots === 'on' ? traffic.update(dt, eye.x, eye.z, Math.min(420, q.see * 170), q.bots, list, jobs?.wail ? [...police.units, me] : police.units, asks.filter((w) => performance.now() < w.till)) : [];
    const alive = new Set();
    for (const bot of bots) {
      alive.add(bot.id);
      let c = cars.get(bot.id);
      if (!c) {
        const car = bot.bus ? makeBus(bot.color, 1 + (bot.order % 230)) : makeCar(standIn(bot.kind), bot.color, { plate: BOT_PLATES[bot.order % BOT_PLATES.length], pooled: true });
        car.root.rotation.order = 'YXZ';
        scene.add(car.root);
        cars.set(bot.id, (c = { car, bot }));
      }
      c.bot = bot;
      const { root } = c.car, moved = c.x === undefined ? 0 : Math.hypot(bot.x - c.x, bot.z - c.z);
      [c.x, c.z] = [bot.x, bot.z];
      root.position.set(bot.x, bot.y, bot.z);
      root.rotation.x = -bot.climb;
      c.steer = (c.steer ?? 0) * 0.9 - wrap(bot.h - root.rotation.y) * 1.5;
      root.rotation.y = bot.h;
      c.car.roll(moved, c.steer);
      const warn = bot.hazard > 0 ? LEFT | RIGHT : bot.signal;
      bot.hazard = Math.max(0, bot.hazard - dt);
      c.car.lights(warn | (bot.high ? HIGH : 0) | (night > 0.3 ? HEAD : 0) | (bot.brake || bot.v < 0.5 ? BRAKE : 0), night, blink);
    }
    for (const [id, c] of cars) if (!alive.has(id)) {
      scene.remove(c.car.root);
      c.car.scrap?.();
      cars.delete(id);
    }
    tyres ??= createWheels(scene);
    tyres.begin();
    for (const { car } of drivers.values()) tyres.add(car);
    for (const { car, bot } of cars.values()) if (!bot.bus) tyres.add(car);
    chasers.length = 0;
    for (const u of police.units) chasers.push({ id: u.id, x: u.x, z: u.z, y: u.y, h: u.heading, climb: u.climb, steer: u.steer, brake: u.speed < 0.5, v: u.speed, course: u.course });
    chasers.push(...foreign.filter((u) => Math.hypot(u.x - eye.x, u.z - eye.z) < 420));
    patrols.show(chasers, dt, performance.now() / 1000, night, blink);
    for (const car of patrols.cars()) tyres.add(car);
    hear();
    tyres.end();
  }

  // что слышно вокруг: сирены и три ближайшие машины, с какой стороны и насколько близко
  const wailing = new Set();
  function hear() {
    const p = here(), facing = walk.on ? walk.yaw : me.heading, sin = Math.sin(facing), cos = Math.cos(facing), vx = Math.sin(p.course) * p.speed, vz = Math.cos(p.course) * p.speed;
    const ear = (o, h, v) => {
      const dx = o.x - p.x, dz = o.z - p.z, far = Math.hypot(dx, dz) || 0.1, closing = ((vx - Math.sin(h) * v) * dx + (vz - Math.cos(h) * v) * dz) / far;
      return { far, side: Math.max(-1, Math.min(1, ((dz * sin - dx * cos) / far) * Math.min(1, far / 6))), shift: 343 / (343 - Math.max(-80, Math.min(80, closing))), v };
    };
    const now = new Set();
    if (police.mode !== 'stopped') for (const [i, u] of chasers.map((u) => ({ id: u.id, ...ear(u, u.h, u.v ?? 12) })).sort((a, b) => a.far - b.far).slice(0, 2).entries()) {
      if (u.far > 260 || (police.mode === 'leave' && !u.id.includes(':'))) continue;
      now.add(u.id);
      sound.siren(u.id, (i ? 0.5 : 1) / (1 + (u.far / 32) ** 1.6), u.side * 0.8, u.shift);
    }
    if (jobs?.wail) now.add('me'), sound.siren('me', walk.on ? 0.5 / (1 + (Math.hypot(me.x - p.x, me.z - p.z) / 32) ** 1.6) : cam === 1 ? 0.3 : 0.42, 0);
    for (const [id, { p: q }] of drivers) if (q.drive?.j === 3) {
      const u = ear(q.drive, q.drive.h, 12);
      if (u.far < 260) now.add(id), sound.siren(id, 1 / (1 + (u.far / 32) ** 1.6), u.side * 0.8, u.shift);
    }
    for (const id of wailing) if (!now.has(id)) sound.siren(id, 0);
    wailing.clear();
    for (const id of now) wailing.add(id);
    const near = [...cars.values()].map(({ bot }) => ({ id: bot.id, electric: CARS[bot.kind]?.engine.electric, ...ear(bot, bot.h, bot.v) }));
    for (const [id, { p: q }] of drivers) if (!q.drive.f) near.push({ id, ...ear(q.drive, q.drive.h, 10) });
    sound.around(near.filter((c) => c.far < 45 && !c.electric).sort((a, b) => a.far - b.far).slice(0, 3));
  }

  // где коснулись: dx, dz — от нас к тому, во что врезались
  function touchAt(dx, dz, h = me.heading, fit = FIT[me.kind]) {
    const sin = Math.sin(h), cos = Math.cos(h), along = dx * sin + dz * cos, side = dx * cos - dz * sin, long = Math.hypot(dx, dz) || 1;
    const end = Math.abs(along) / fit.nose > Math.abs(side) / fit.x;
    return { along: end ? Math.sign(along) * fit.nose : Math.max(fit.tail, Math.min(fit.nose, along)), side: end ? Math.max(-fit.x, Math.min(fit.x, side)) : Math.sign(side) * fit.x, nx: end ? (-side / long) * 0.4 : -Math.sign(side), nz: end ? -Math.sign(along) : (-along / long) * 0.3 };
  }

  // удар о машину: каждая — два круга, спереди и сзади
  function bump(t) {
    if (rails && me.y > -2) for (const { bodies, v, dir } of rails.trams) for (const b of bodies) {
      if (Math.hypot(b.x - me.x, b.z - me.z) > 9) continue;
      const sin = Math.sin(b.h), cos = Math.cos(b.h);
      for (const a of [-1.3, 1.3]) {
        const dx = me.x + Math.sin(me.heading) * a - b.x, dz = me.z + Math.cos(me.heading) * a - b.z, side = dx * cos - dz * sin, along = dx * sin + dz * cos;
        const deep = 2.25 - Math.abs(side), end = 6.1 - Math.abs(along);
        if (deep <= 0 || end <= 0) continue;
        const [ox, oz] = end < deep ? [sin * Math.sign(along) * end, cos * Math.sign(along) * end] : [cos * Math.sign(side) * deep, -sin * Math.sign(side) * deep];
        if (!city.blocked(me.x + ox, me.z + oz)) [me.x, me.z] = [me.x + ox, me.z + oz];
        if (t - crashed < 0.6) continue;
        const force = Math.abs(me.speed * Math.cos(me.heading - b.h) - v) * (end < deep ? 1 : 0.35);
        crashed = t;
        if (force < 1) continue;
        sound.bell();
        smash(t, force, touchAt(-ox, -oz));
        me.speed *= 0.3;
      }
    }
    const near = [...[...cars.values()].map((c) => ({ x: c.bot.x, z: c.bot.z, h: c.bot.h, y: c.bot.y, bot: c.bot, car: c.car, c })), ...[...drivers.values()].map((d) => ({ x: d.car.root.position.x, z: d.car.root.position.z, h: d.car.root.rotation.y, y: d.car.root.position.y })), ...police.units.map((u) => ({ x: u.x, z: u.z, h: u.heading, y: u.y, unit: u }))];
    for (const o of near) {
      if (Math.hypot(o.x - me.x, o.z - me.z) > (o.bot?.bus ? 9 : 6) || Math.abs(o.y - me.y) > 2) continue;
      for (const a of [-1.3, 1.3]) for (const b of o.bot?.bus ? [-4.8, -2.4, 0, 2.4, 4.8] : [-1.3, 1.3]) {
        const dx = me.x + Math.sin(me.heading) * a - o.x - Math.sin(o.h) * b, dz = me.z + Math.cos(me.heading) * a - o.z - Math.cos(o.h) * b;
        const d = Math.hypot(dx, dz);
        if (d >= 1.85 || d === 0) continue;
        const before = me.speed, nx = me.x + (dx / d) * (1.85 - d), nz = me.z + (dz / d) * (1.85 - d);
        if (!city.blocked(nx, nz)) [me.x, me.z] = [nx, nz];
        if (t - crashed > 0.6) {
          // чем прямее удар, тем больше теряем; задеть боком — почти не мешает
          const into = Math.max(0, -Math.sign(me.speed) * (Math.sin(me.heading) * dx + Math.cos(me.heading) * dz) / d);
          const force = into * Math.abs(me.speed - (o.bot?.v ?? 0) * Math.cos(me.heading - o.h)), mx = (me.x + Math.sin(me.heading) * a + o.x + Math.sin(o.h) * b) / 2, mz = (me.z + Math.cos(me.heading) * a + o.z + Math.cos(o.h) * b) / 2;
          smash(t, Math.max(0.5, force), touchAt(mx - me.x, mz - me.z));
          // чужой машине достаётся не меньше
          if (o.c && !o.bot.bus && force > 4) o.car.dent((o.c.dents = addDent(o.c.dents ?? [], dentOf(force, touchAt(mx - o.x, mz - o.z, o.h, FIT[o.bot.kind]), FIT[o.bot.kind]))));
          me.speed *= 1 - 0.8 * into;
        }
        if (o.bot) o.bot.hazard = 6;
        const fault = Math.abs(before) > 4 && (o.unit ? before > o.unit.speed + 4 || o.unit.block : o.bot);
        if (fault && !racer.on) pdd.miss('crash', t);
        if (fault && !racer.on) police.deed(o.unit ? 'ram' : 'crash', t, me, { patrols: squad });
      }
    }
  }

  // небо, туман и свет: пока погода меняется — несколько раз в секунду
  function paint(t) {
    airAt = t;
    const date = climate.date(), [h, m] = astanaClock(date).split(':').map(Number);
    sky.set(daylight(date), h + m / 60, Math.round(quality().see), climate.now, flashing);
  }
  function weather(t) {
    if (t - clockAt < 4) {
      if ((climate.moving && t - airAt > 0.12) || flashing > 0.02) paint(t);
      return;
    }
    clockAt = t;
    const date = now(), day = daylight(climate.date()), [h, m] = astanaClock(date).split(':').map(Number);
    night = 1 - day;
    paint(t);
    people.dress(climate);
    dressTrees(climate.season); // в горах деревья всегда зимние: после них переодеваем
    streets.setNight(night);
    rails?.night(night);
    streets.hour(h + m / 60, eve(date), festive(date) && climate.season === 'winter');
    lampMap.power(0.1 + night * 1.6);
    sheen.tall.value = renderer.domElement.height;
    // снег идёт волнами: то редкий, то метель; у всех игроков одинаково
    const wave = seconds() / 60;
    gust = Math.max(0.1, Math.min(1, (0.55 + 0.3 * Math.sin(wave / 3.1) + 0.25 * Math.sin(wave / 1.3 + 2)) * (0.55 + 0.75 * climate.now.wind)));
    fx.light(day, renderer.domElement.height);
    headlights.intensity = 0;
    streets.marks(here().x, here().z, quality().see * 200, quality().rich);
    gateSign?.look(here());
    lights();
  }

  // ближайший светофор впереди: цвет и сколько секунд осталось
  function showLight(time) {
    let best = null, near = 110;
    for (const j of signals.near(me.x, me.z, 110)) for (const a of j.approaches) {
      const dx = a.x - me.x, dz = a.z - me.z, ahead = dx * Math.sin(me.heading) + dz * Math.cos(me.heading), aside = Math.abs(dx * Math.cos(me.heading) - dz * Math.sin(me.heading));
      if (ahead > 0 && ahead < near && aside < a.width / 2 + 2 && Math.abs(wrap(a.h - me.heading)) < 0.6) [best, near] = [{ j, a }, ahead];
    }
    $('d-light').hidden = !best;
    if (!best) return;
    const state = signals.state(best.j, best.a.group, time);
    let left = 0;
    while (left < CYCLE && signals.state(best.j, best.a.group, time + left) === state) left += 0.5;
    $('d-light').dataset.state = state;
    $('d-light').lastElementChild.textContent = Math.ceil(left);
  }

  // ---------- новогодняя ночь ----------
  const dawn = new THREE.Color();
  let cheer = 0; // стоим или едем медленно под салютом: взгляд поднимается к небу
  function celebrate(dt) {
    const p = here(), facing = walk.on ? walk.yaw : me.heading;
    sky2.facing = walk.on ? facing : chase ?? me.heading;
    const booms = sky2.update(now(), camera.position, { share: { tiny: 0.4, low: 0.6, mid: 0.85 }[level] ?? 1, show: party.show, tall: renderer.domElement.height, day: 1 - night });
    // вспышки освещают снег, дома и машины
    dawn.copy(sky2.flare).multiplyScalar(0.25 + 0.6 * night);
    dawn.r += flashing * 0.8;
    dawn.g += flashing * 0.9;
    dawn.b += flashing * 1.2;
    lampMap.flash(dawn);
    const cos = Math.cos(facing);
    for (const b of booms) if (b.far < 1100) sound.boom(b.far, Math.max(-1, Math.min(1, ((b.z - p.z) * Math.sin(facing) - (b.x - p.x) * cos) / b.far)), b.size, b.crackle);
    party.update(now());
    const left = toNewYear(now()), look = (party.show || (left < 3000 && left > -12 * 60e3)) && p.speed < 9 && Math.abs(p.y) < 0.5 ? 1 : 0;
    cheer += (look - cheer) * Math.min(1, dt * (look ? 1.1 : 2.4));
  }

  // ---------- полиция ----------
  const squad = []; // патрули в потоке рядом
  let nagAt = 0;
  function chased(dt, t) {
    squad.length = 0;
    for (const { bot } of cars.values()) if (isPatrol(bot.kind)) squad.push(bot);
    const most = { tiny: 1, low: 2 }[settings.quality === 'auto' ? level : settings.quality] ?? 3;
    const events = police.update(dt, t, me, { limit, patrols: squad, bots: [...cars.values()].map((c) => c.bot), most, on: settings.police === 'on' && !jobs?.wail });
    for (const e of events) {
      if (e.type === 'start') {
        if (e.bot !== null) traffic.take(e.bot);
        note(e.why === 'heist' ? '🚨 Погоня! Оторвитесь и спрячьтесь, тогда деньги ваши' : `🚓 ${DEEDS[e.why]}! Остановитесь сразу — штраф вдвое меньше`, 5000);
        voice.shout(['wanted', 'heist', 'wrong', 'dark'].includes(e.why) ? 'police-found' : `police-${e.why}`);
        nagAt = t + 7;
      } else if (e.type === 'join') voice.shout('police-help', 0.7);
      else if (e.type === 'out') note('🚓 Патруль разбил машину и отстал', 3500);
      else if (e.type === 'block') note('🚧 Впереди перекрыли улицу. Объезжайте', 4000);
      else if (e.type === 'lost') {
        note('Патруль потерял вас. Не попадайтесь на глаза', 4000);
        voice.shout('police-lost', 0.6);
      } else if (e.type === 'found') voice.shout('police-found');
      else if (e.type === 'escaped' && loot) {
        send({ t: 'heist', do: 'safe' });
        loot = null;
      } else if (e.type === 'escaped') note('Оторвались! Но номер запомнили: ещё 2,5 минуты сторонитесь патрулей и камер или смените номер в гараже', 8000);
      else if (e.type === 'caught') {
        held.clear();
        drift.drop();
        for (const id of ['citymap', 'setup', 'radio', 'friends', 'garage', 'work', 'flats', 'biz', 'service']) $(id).hidden = true;
        stop.begin(e, police.units.reduce((a, u) => (!a || u.far < a.far ? u : a), null));
      }
    }
    if (loot && (police.mode === 'chase' ? (loot.hot = true) : loot.hot && police.mode === 'calm')) if (police.mode === 'calm') { // полицию выключили или нас перенесли
      send({ t: 'heist', do: 'drop' });
      note('Сумку с деньгами потеряли по дороге', 3500);
      loot = null;
    }
    const { mode, stars, units } = police, near = Math.min(...units.map((u) => u.far), 999);
    if (mode === 'chase' && t > nagAt && near < 60) {
      nagAt = t + 9 + Math.random() * 5;
      voice.shout(`police-stop-${1 + Math.floor(Math.random() * 3)}`, 1 / (1 + near / 45));
    }
    const hot = mode === 'chase' || mode === 'search';
    if ($('d-chase').hidden !== !hot) $('d-chase').hidden = !hot;
    if (hot) {
      let text = mode === 'search' ? `Ищут ещё ${police.left(t)} с` : near < 12 ? 'Рядом!' : near < 900 ? `Погоня · ${Math.round(near / 10) * 10} м` : 'Погоня';
      if (loot && t % 4 < 1.6) text = `💰 ${loot.text}`;
      put($('chase-text'), text);
      const row = '★'.repeat(stars) + '☆'.repeat(STARS - stars);
      if ($('chase-stars').textContent !== row) $('chase-stars').textContent = row;
      $('d-chase').dataset.mode = mode;
    }
    const glare = mode === 'chase' && near < 45;
    if ($('d-siren').hidden === glare) $('d-siren').hidden = !glare;
  }

  let chase = null;
  // осмотр: тянем пальцем или мышью по экрану, на ходу камера сама возвращается
  let orbit = 0, pitch = 0, orbitTill = 0, grabbed = null;
  // в салоне голова поворачивается почти до заднего стекла, вверх до люка и вниз до сидений и держится дольше
  function glance(right, down) {
    const seat = cam === 1 && !walk.on;
    orbit = wrap(orbit - right);
    if (seat) orbit = Math.max(-2.7, Math.min(2.7, orbit));
    pitch = Math.max(seat ? -0.75 : -0.35, Math.min(seat ? 0.95 : 0.9, pitch + down));
    orbitTill = performance.now() + (seat ? 4000 : 1500);
  }
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (active) grabbed = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', (e) => {
    if (!active || grabbed?.id !== e.pointerId) return;
    let dx = e.clientX - grabbed.x, dy = e.clientY - grabbed.y;
    if (document.body.classList.contains('turned')) [dx, dy] = [dy, -dx];
    if (walk.on) {
      walk.turn(dx * 0.006, dy * 0.0045, clockNow);
      return void Object.assign(grabbed, { x: e.clientX, y: e.clientY });
    }
    Object.assign(grabbed, { x: e.clientX, y: e.clientY });
    glance(dx * (cam === 1 ? 0.0052 : 0.007), dy * 0.004);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => {
    if (grabbed?.id === e.pointerId) grabbed = null;
  });
  // геймпад: курки — газ и тормоз, левый стик — руль, A — ручник, правый стик — осмотр
  function gamepad() {
    const p = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard');
    if (!p) return null;
    const dead = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86), x = dead(p.axes[0]);
    return { gas: p.buttons[7].value, brake: p.buttons[6].value, steer: Math.sign(x) * Math.abs(x) ** 1.4, hand: +p.buttons[0].pressed, look: dead(p.axes[2]), side: x, ahead: -dead(p.axes[1]), tilt: dead(p.axes[3]) };
  }

  // что слышно на улице
  const listen = (t, more) => sound.weather(t, climate.now, { under, warm: climate.warm, night, ...more });

  // общее для езды и ходьбы: дома, огни, прохожие, потоки машин вокруг игрока
  function town1(dt, t, q, blink) {
    const p = here();
    hill.update(seconds(), p.x, p.z);
    rails?.update(seconds(), p.x, p.z, { tiny: 2, low: 4 }[settings.quality === 'auto' ? level : settings.quality] ?? 8);
    tower?.light(night, hour(), t);
    const eye = camera.matrixWorld.elements; // в салоне нужно и то, что сзади: оно в зеркалах
    streets.update(p.x, p.z, Math.round(q.see), q.rich, false, cam === 1 && !walk.on ? null : Math.atan2(-eye[8], -eye[10]));
    wreck.update(dt, p);
    pulse.time.value = sheen.time.value = t;
    const was = flashing;
    flashing = climate.step(dt);
    if (was > 0.02 && flashing <= 0.02) paint(t);
    town0.clock.value = t % 1000;
    lampMap.update(p.x, p.z, () => streets.shines(), streets.stamp);
    approach(t);
    people.update(dt, p.x, p.z, Math.round(q.people * (0.25 + 0.75 * busy(hour()))));
    showOthers(dt, blink);
    sign(rig, jobs.on === 'taxi');
    if (duty) rig.beacon(jobs.wail ? t : null);
    market.frame(me.kind, !walk.on && !leaving && !jobs.busy && !police.units.length && !racer.on);
    if (!racer.on) jobs.update(dt, t, { accel: lastAccel, hit: jolt });
  }
  // четыре раза в секунду: светофоры, метки, столбы камер
  function now4(t, q) {
    if (t - lampAt <= 0.25) return false;
    lampAt = t;
    streets.signals(seconds());
    streets.marks(here().x, here().z, q.see * 200, q.rich);
    placePoles();
    return true;
  }
  function titles(t, road, lotHere) {
    const p = here(), name = lotHere ? venueNear([...VENUES, ...PUMPS], p.x, p.z)?.title ?? 'Парковка' : road.name || 'Двор';
    if (name !== street) $('d-street').textContent = street = name;
    const online = everyone().length + 1;
    $('d-online').textContent = `${online} онлайн · ПДД ${pdd.points}`;
    $('d-count').textContent = online > 1 ? online : '';
    document.body.classList.toggle('lush', ['mid', 'high'].includes(level)); // размытое стекло — где телефон тянет
    if (!$('friends').hidden) friends.show();
    friends.arrive(t);
  }
  function aroundMe(p, facing) {
    return { x: p.x, z: p.z, turn: facing - Math.PI, hour: hour(), day: night < 0.5, route: racer.route ?? guide.route, from: racer.route ? racer.from : guide.from, me: { x: p.x, z: p.z, heading: facing }, car: walk.on ? me : null, cams: sergek.near(p.x, p.z, 420), bots: [...cars.values()].map((c) => c.bot).filter((b) => b.kind !== 'kuzet'), drivers: [...drivers.values()].map(({ p: o }) => whereIs(o)), cops: [...squad, ...police.units.map((u) => ({ x: u.x, z: u.z, hot: true }))] };
  }

  // упёрлись в бампер и идём — толкаем машину; возвращает, в какую сторону она едет
  let heaved = 0;
  function lug(dt, input) {
    const fit = FIT[me.kind], a = walk.yaw + Math.atan2(-input.x, input.y), much = Math.min(1, Math.hypot(input.x, input.y)), way = shove(me, fit, walk.body, { x: Math.sin(a) * much, z: Math.cos(a) * much });
    if (!way) {
      me.speed = heaved = 0;
      return 0;
    }
    heaved += dt;
    if (heaved < 0.25) return way; // задели — ещё не толкаем
    const was = me.dug ?? 0, soft = climate.season === 'winter' && city.roadAt(me.x, me.z, null, me.y).gap > 2.5 && !city.paved(me.x, me.z), corners = [[fit.x, fit.front], [-fit.x, fit.front], [fit.x, fit.rear], [-fit.x, fit.rear]].map(([k, l]) => ({ x: me.x + Math.cos(me.heading) * k + Math.sin(me.heading) * l, z: me.z - Math.sin(me.heading) * k + Math.cos(me.heading) * l }));
    const go = pushed(me, way, dt, { weight: fit.wheel > 1.05 ? 1.7 : 1, deep: soft ? ruts.under(snowdrift(me.x, me.z), corners) : 0 }), to = { x: me.x + Math.sin(me.heading) * go, z: me.z + Math.cos(me.heading) * go }, end = way > 0 ? fit.nose : fit.tail;
    const edge = [to.x + Math.sin(me.heading) * end, to.z + Math.cos(me.heading) * end];
    if (city.blocked(...edge) || barrier(...edge, me.y)?.depth > 0 || posts(...edge, me.y).some((o) => Math.hypot(o.x - edge[0], o.z - edge[1]) < o.r + 0.4)) return void (me.speed = 0), way;
    Object.assign(me, to);
    me.y = floor(me.x, me.z, me.y);
    sunk += ((soft ? 0.03 + 0.09 * snowdrift(me.x, me.z) + 0.1 * me.dug : 0) - sunk) * Math.min(1, dt * 3);
    if (soft) for (const w of corners) ruts.press(w.x, w.z);
    rig.roll(go, 0);
    if (was > 0 && me.dug === 0) note('Вытолкали! Садитесь и трогайтесь мягко', 4000);
    return way;
  }

  // ---------- кадр пешком ----------
  function stroll(dt, t, q) {
    const p = walk.body, pad = gamepad(), on = (key) => (held.has(key) ? 1 : 0), clip = (v) => Math.max(-1, Math.min(1, v));
    if (pad) {
      if (pad.look || pad.tilt) walk.turn(pad.look * dt * 2.8, pad.tilt * dt * 1.6, t);
    }
    const input = { x: clip(on('right') - on('left') + pace2.x + (pad?.side ?? 0)), y: clip(on('gas') - on('brake') - pace2.y + (pad?.ahead ?? 0)), run: !body?.tired && (held.has('run') || pace2.run || pad?.gas > 0.4 )};
    const closeTo = (o, r = 14) => Math.hypot(o.x - p.x, o.z - p.z) < r, solid = [{ x: me.x, z: me.z, y: me.y, heading: me.heading, box: box(me.kind) }];
    for (const { bot } of cars.values()) if (closeTo(bot)) solid.push({ x: bot.x, z: bot.z, y: bot.y, h: bot.h, box: bot.bus ? BUSBOX : box(bot.kind) });
    for (const { car } of drivers.values()) if (closeTo(car.root.position)) solid.push({ x: car.root.position.x, z: car.root.position.z, y: car.root.position.y, h: car.root.rotation.y, box: box(car.kind) });
    for (const u of police.units) if (closeTo(u)) solid.push({ x: u.x, z: u.z, y: u.y, h: u.heading, box: box(u.kind) });
    if (rails && !ride) for (const { bodies } of rails.trams) for (const b of bodies) if (closeTo(b)) solid.push({ ...b, y: 0, box: TRAMBOX });
    const up2 = astrideNow();
    const done = ride ? roll(dt) : up2 ? gallop(dt, t, input, solid) : walk.update(Math.min(dt, 0.1), t, input, me, FIT[me.kind], { push: barrier, posts: posts(p.x, p.z, p.y), cars: solid, floor, sea: city.sea });
    swing();
    if (done === 'in') {
      seated();
      return;
    }
    if (wanted2 && walk.mode === 'foot' && !ride) mount(wanted2);
    const first = wide && walk.mode === 'foot';
    const heave = !ride && !up2 && walk.mode === 'foot' && Math.abs(p.y - me.y) < 1.2 ? lug(dt, input) : 0;
    rescue.frame(dt, t);
    leant += ((heave || rescue.mending ? 0.34 : 0) - leant) * Math.min(1, dt * 7);
    if (steed) steed.m.update(dt, steed.b, up2 && self() ? man : null, night, up2 && wide);
    if (up2 && self()) man.root.visible = !first && steed.m.ready;
    else if (self()) {
      man.root.visible = !first;
      man.root.position.set(p.x, p.y + (p.lift || 0), p.z);
      man.root.rotation.y = p.heading;
      man.root.rotation.x = leant;
      if (p.act) pose(man, p.act.name, p.act.k, dt);
      else stride(man, heave ? Math.max(0.5, p.speed) : p.speed, dt, jobs.loaded || !!heave);
    }
    overlook(up2 ? p : null);
    const step = ride || up2 ? 0 : walk.footfall(dt);
    if (step) {
      const road = city.roadAt(p.x, p.z, null, p.y);
      lacquer.follow(dt, p.x, p.z, road.gap < 30 ? road.segment : null);
      const snowy = climate.now.cover > 0.5 && (road.gap > 0 || (road.segment?.level ?? 4) > 1);
      sound.step(p.speed > 3.6 ? 1 : 0.6, snowy);
      if (snowy) fx.print(p.x + Math.cos(p.heading) * 0.11 * step, p.y, p.z - Math.sin(p.heading) * 0.11 * step, p.heading);
    }
    const blink = t % PERIOD < ON;
    beat(t, t, night);
    rig.lights(hazard ? LEFT | RIGHT : 0, night, blink);
    rig.root.position.set(me.x, me.y - sunk, me.z);
    rig.root.rotation.set(0, me.heading, 0, 'YXZ');
    frostOver(coat, dt, { falling: climate.now.snow, frost: climate.cold > 0.3, white: climate.now.cover > 0.5 });
    headlights.intensity = 0;
    fx.floor(p.y);
    fx.beam(p.x, p.y, p.z, p.heading, 0);
    town1(dt, t, q, blink);
    if (police.units.length) chased(dt, t); // патруль уезжает
    celebrate(dt);
    if (up2) camera.fov = chaseView(camera, target, p, steed.m, { look: walk.yaw, pitch: walk.pitch, first, tall: camera.aspect < 1, blocked: p.y > -2 ? city.blocked : () => false, dt, up: cheer });
    else camera.fov = walk.view(camera, target, dt, { first, tall: camera.aspect < 1, blocked: p.y > -2 ? city.blocked : () => false, up: cheer, far: ride ? 15 : 0 });
    under = city.decks.inside(p.x, p.z, p.y);
    camera.updateProjectionMatrix();
    sky.follow(p.x, p.z, t);
    fx.update(dt, camera.position, [], { speed: 0, heading: p.heading, under, gust, sky: climate.now, renderer });
    listen(t, { inside: !!ride });
    if (t - breathAt > 3.4) {
      breathAt = t - Math.random();
      if (!under && !ride && climate.cold > 0.3 && walk.mode === 'foot') fx.breath(p.x + Math.sin(p.heading) * 0.2, p.y + 1.58, p.z + Math.cos(p.heading) * 0.2, p.heading, p.speed);
    }
    if (up2 && steed.kind === 'moto') sound.drive(revs(input));
    else sound.drive({ rpm: CARS[me.kind].idle, redline: CARS[me.kind].redline, gas: 0, gear: 1, speed: 0, slip: 0, off: true });
    now4(t, q);
    if (t - checked > 0.2) {
      checked = t;
      titles(t, city.roadAt(p.x, p.z, null, p.y), city.paved(p.x, p.z));
      guide.update(t, { eye: null, limit: 0 });
      if (!$('minimap').hidden) view2d.draw($('minimap'), { ...aroundMe(p, walk.yaw), span: 260, low: 0.5, size: 15 });
    }
    report(t, hazard ? LEFT | RIGHT : 0);
    guide.frame(t);
    homes.frame(camera.position, night);
    rig.care(service.care.dirt, service.care.harm, coat.top, coat.low);
    shoot(dt, t);
    if (!$('d-ticket').hidden && performance.now() > ticketTill) $('d-ticket').hidden = true;
    if (!$('d-score').hidden && performance.now() > scored) $('d-score').hidden = true;
  }
  function report(t, mask) {
    if (t - sent <= 0.1) return;
    sent = t;
    const cm = (v) => Math.round(v * 100) / 100, p = walk.body;
    send({ t: 'drive', x: me.x, z: me.z, h: me.heading, car: me.kind, color: driven().color, l: mask | rescue.mask | (ajar ? DOORUP : 0), ...(tuner.shown && !duty && { u: tuner.shown }), ...(jobs.on && { j: jobs.code || undefined }), d: settings.drift === 'on' && !walk.on && !racer.on ? 1 : 0, ...(walk.on && { f: [cm(p.x), cm(p.z), cm(p.heading), ...(p.act?.name === 'getin' ? [Math.max(1, Math.round(p.act.k * 100))] : [])], ...(astrideNow() && { m: [RIDES.indexOf(steed.kind) + 1, cm(p.y)] }) }), ...(police.units.length && { cops: police.units.slice(0, 3).map((u) => [cm(u.x), cm(u.z), Math.round(u.heading * 1000) / 1000]) }) });
  }

  const target = new THREE.Vector3();
  let under = false, dialAt = 0, tow = 0, breathAt = 0, jolt = 0, reel = 6.3, climb = 0, grade = 0, sideways = 0, stuckAt = -99, bogged = 0, sunk = 0, leant = 0;
  const ruts = createRuts(), coat = { top: 0.3, low: 0.12 };
  function frame(dt, t) {
    if (warming) return;
    clockNow = t;
    tune(dt);
    weather(t);
    const q = quality();
    showDoor();
    if (walk.on) return stroll(dt, t, q);
    const stopped = police.mode === 'stopped', stick = gamepad(), on = (key) => (held.has(key) && !stopped ? 1 : 0), keys = on('right') - on('left');
    const free = !keys && (wheelTurn ?? (settings.steer === 'tilt' && lean || stick?.steer || null)), steer = stopped ? 0 : keys || free || 0;
    // педаль уходит в пол не мгновенно: коротким нажатием можно чуть подкатить
    feet.gas = on('gas') ? Math.min(1, Math.max(0.45, feet.gas) + dt * 2.4) : 0;
    feet.brake = on('brake') ? Math.min(1, Math.max(0.4, feet.brake) + dt * 3.2) : 0;
    if (leaving && me.speed < 0.3 && me.speed > -1.5) return stepOut();
    const input = tuner.open || racer.hold || service.busy || hauler.on ? { gas: 0, brake: 0, steer: 0, hand: 1, drift: false } : { gas: leaving ? 0 : feet.gas || (!stopped && stick?.gas) || 0, brake: stopped || leaving ? +(me.speed > 0.2) : feet.brake || stick?.brake || 0, steer, hand: on('hand') || (!stopped && stick?.hand) || 0, drift: settings.drift === 'on' || racer.slides, fine: free !== false && free !== null };
    const before = { x: me.x, z: me.z, speed: me.speed, heading: me.heading };
    const road = city.roadAt(me.x, me.z, null, me.y ?? 0);
    lacquer.follow(dt, me.x, me.z, road.gap < 30 ? road.segment : null);
    const lotHere = city.paved(me.x, me.z), offroad = road.gap > 0.3 && !lotHere;
    // зимой скользко: проспекты чистят и солят, в переулках укатанный снег, во дворах почти каток; в тоннеле сухо
    const ice = settings.ice !== 'on' || me.y < -2 ? 0 : slippery(climate.now, lotHere ? 0.7 : [0.32, 0.38, 0.55, 0.75, 0.8][road.segment?.level ?? 4] * (offroad ? 1.15 : 1), gust);
    me.ice = ice;
    const wild = road.gap > 2.5 && !lotHere, bed = (k, l) => ({ x: me.x + Math.cos(me.heading) * k * FIT[me.kind].x + Math.sin(me.heading) * l, z: me.z - Math.sin(me.heading) * k * FIT[me.kind].x + Math.cos(me.heading) * l });
    const drifted = wild && climate.season === 'winter' && climate.now.cover > 0.5, deep = drifted ? ruts.under(snowdrift(me.x, me.z), [bed(1, FIT[me.kind].front), bed(-1, FIT[me.kind].front), bed(1, FIT[me.kind].rear), bed(-1, FIT[me.kind].rear)]) : 0;
    me.tyres = tuner.tyres;
    // мелкие шаги: на слабом телефоне машина едет так же, как на быстром
    const towed = hauler.on;
    if (towed) me.speed = 0;
    const force = service.pull;
    for (let left = dt; left > 1e-4; left -= 1 / 60) step(me, input, Math.min(left, 1 / 60), { offroad: wild, deep, grade, ice, ...force, ...(rescue.heavy && { weak: (force.weak ?? 1) * 0.55 }) });
    // забуксовал: один раз подсказать, что делать
    bogged = wild && me.dug > 0.6 && Math.abs(me.speed) < 1.6 && !towed ? bogged + dt : 0;
    if (bogged > 0.6 && t - stuckAt > 25) stuckAt = t, note(hill.ground(me.x, me.z) > 2 ? 'Седан в гору не едет: нужен внедорожник. Включите R и сдайте назад' : 'Забуксовали! Раскачайте машину: R и газ, потом D. Или выйдите и толкните её сзади', 6000);
    const fitted = FIT[me.kind];
    // телефон: когда руль отпущен, машина сама выравнивается вдоль улицы, если и так едет почти прямо
    if (!steer && !input.hand && document.body.classList.contains('touch') && road.segment && road.gap < 0 && Math.abs(me.speed) > 7 && Math.abs(me.slip) < 0.1) {
      const way = Math.atan2(road.segment.ux, road.segment.uz), off = Math.abs(wrap(way - me.heading)) < Math.PI / 2 ? wrap(way - me.heading) : wrap(way + Math.PI - me.heading);
      if (Math.abs(off) < 0.22) me.heading += off * Math.min(1, dt * 1.6);
    }
    me.struck = null;
    if (city.sea(me.x, me.z) && !city.sea(before.x, before.z)) { // берег: дальше вода
      Object.assign(me, { x: before.x, z: before.z, speed: me.speed * -0.2 });
      if (t - stuckAt > 12) stuckAt = t, note('Дальше вода');
    }
    // стена дома: скользим вдоль неё
    let hit = slide(me, [[fitted.x, fitted.nose], [0, fitted.nose], [-fitted.x, fitted.nose], [fitted.x, 0], [-fitted.x, 0], [fitted.x, fitted.tail], [0, fitted.tail], [-fitted.x, fitted.tail]], me.y < -2 ? () => null : (x, z) => city.push(x, z) ?? rails?.push(x, z));
    // перила эстакады и стенка насыпи
    hit = Math.max(hit, slide(me, [[fitted.x, fitted.nose], [-fitted.x, fitted.nose], [fitted.x, fitted.tail], [-fitted.x, fitted.tail]], (x, z) => (hill.ground(me.x, me.z) > 0.2 ? null : city.decks.wall(x, z, me.y))));
    // деревья, столбы и стоящие машины держат, заборы и скамейки разлетаются
    if (me.y > -2) for (const p of [...(rails?.posts(me.x, me.z) ?? []), ...hill.posts(me.x, me.z)]) hit = Math.max(hit, post(me, fitted, p));
    const way = () => me.course + (me.speed < 0 ? Math.PI : 0), tell = (one) => send({ t: 'wreck', ...one });
    // отбойник твёрдый: держит машину и гнётся
    if (Math.abs(me.y) < 1) {
      const rail = rails_(me, fitted, before, streets.guards(me.x, me.z));
      if (rail) {
        hit = Math.max(hit, rail.hit);
        if (rail.hit > 3.2 && t - bentAt > 0.35) {
          bentAt = t;
          tell(wreck.bend(rail.x, rail.z, Math.atan2(rail.nx, rail.nz), rail.hit));
        }
        if (Math.abs(me.speed) > 5) { // скребём бортом
          wreck.sparks(3, rail.x, 0.6, rail.z, Math.sin(me.course) * me.speed * 0.5, Math.cos(me.course) * me.speed * 0.5);
          if (t - scraped > 0.16) {
            scraped = t;
            sound.scrape(Math.min(1, Math.abs(me.speed) / 25));
          }
        }
      }
    }
    const hard = (p) => {
      const course = way();
      hit = Math.max(hit, post(me, fitted, p));
      if (p.broke && p.what && t - (p.what.hitAt ?? -9) > 0.5) {
        p.what.hitAt = t;
        const along = (me.x - p.what.x) * Math.sin(p.what.r) + (me.z - p.what.z) * Math.cos(p.what.r); // в какое место стоящей машины
        tell(wreck.smash(p.what, course, p.broke, Math.max(-2.3, Math.min(2.3, along))));
      }
    };
    const soft = (what) => {
      const fast = Math.abs(me.speed);
      me.speed *= what.flat ? 0.86 : 0.95;
      jolt = Math.max(jolt, 0.3);
      tell(wreck.smash(what, way(), fast));
      if (fast > 6) service.hit(Math.min(7, fast * 0.32), { along: me.speed > 0 ? fitted.nose : fitted.tail, side: 0, nx: 0, nz: me.speed > 0 ? -1 : 1 }, fitted);
    };
    // кадры редкие, машина быстрая: проверяем весь путь, а не только конец, иначе столб проскочим насквозь
    const end = { x: me.x, z: me.z }, hops = Math.min(8, Math.ceil(Math.hypot(end.x - before.x, end.z - before.z) / 1.1));
    for (let k = 1; k <= hops || k === 1; k++) {
      if (hops > 1) [me.x, me.z] = [before.x + ((end.x - before.x) * k) / hops, before.z + ((end.z - before.z) * k) / hops];
      const was = hit;
      streets.touch(me, fitted, hard, soft);
      if (hit > was && hops > 1) break; // ударились: дальше в этом кадре не едем
    }
    if (hit > 3 && t - crashed > 0.4) smash(t, hit, me.struck);
    const sin = Math.sin(me.heading), cos = Math.cos(me.heading);
    // эстакада: высота под передними и задними колёсами
    const front = rise(me.x + sin * 1.4, me.z + cos * 1.4, me.y, me.heading), rear = rise(me.x - sin * 1.4, me.z - cos * 1.4, me.y, me.heading);
    grade = (front - rear) / 2.8;
    sideways += (Math.atan2(hill.ground(me.x + cos * 0.8, me.z - sin * 0.8) - hill.ground(me.x - cos * 0.8, me.z + sin * 0.8), 1.6) - sideways) * Math.min(1, dt * 8);
    me.y += ((front + rear) / 2 - me.y) * Math.min(1, dt * 14);
    climb += (Math.atan2(front - rear, 2.8) - climb) * Math.min(1, dt * 10);
    fx.floor(me.y);
    shore?.frame(t);
    bump(t);

    // поворотник гаснет сам, когда поворот закончен
    turned += wrap(me.heading - before.heading);
    if (!signal && !hazard && settings.police === 'on' && !racer.on && Math.abs(turned) > 1.15 && Math.abs(me.steer) < 0.15 && Math.abs(me.speed) > 3 && road.gap < 0.5) pdd.miss('wink', t);
    if (Math.abs(me.steer) < 0.05 && !signal) turned = 0;
    if (signal && Math.abs(turned) > 0.6 && Math.abs(me.steer) < 0.15) {
      signal = 0;
      lights();
    }
    // своё мигание начинается с нажатия рычага и идёт в такт со звуком, у остальных — общее
    const winking = !!(signal || hazard);
    if (!winking) since = -1;
    else if (since < 0) since = t;
    const blink = winking && (t - since) % PERIOD < ON, others = t % PERIOD < ON;
    beat(t - Math.max(0, since), t, night);
    sound.blinker(winking, t - since, cam === 1);
    // камера на перекрёстке
    const time = seconds();
    if (!racer.on && !jobs.wail && me.speed > 1.5 && Math.abs(me.y) < 2.5 && signals.ran(before, me, me.course, time)) {
      flash();
      ticket = { kmh: Math.round(me.speed * 3.6), red: true };
      send({ t: 'redlight' });
      pdd.miss('red', t);
      police.deed('red', t, me, { patrols: squad });
    }
    const shot = !racer.on && !jobs.wail && Math.abs(me.y) < 2.5 && sergek.pass(before, me, me.course, me.speed);
    if (shot?.over) {
      flash();
      ticket = shot;
      send({ t: 'speeding', over: shot.over });
      if (shot.over >= 55 && settings.police === 'on' && police.report(shot.over, t)) note('📸 Слишком быстро: камера передала номер патрулю', 4500);
    }
    if (shot && settings.police === 'on') police.pass(t, me);
    chased(dt, t);
    stop.frame(dt);
    byRules(dt, t, road, !!(lampsOn ?? night > 0.3));
    racer.update(before, dt, t);
    if (settings.drift === 'on' && !racer.on) {
      drift.add(me.slip, Math.abs(me.speed), dt);
      if (drift.points > 30) {
        $('d-score').hidden = false;
        $('d-score').className = '';
        $('d-score').textContent = `Дрифт ${Math.round(Math.abs(me.slip) * 57)}° · ${tg(drift.tenge)}`;
        scored = performance.now() + 700;
      }
    }
    if (!$('d-score').hidden && performance.now() > scored) $('d-score').hidden = true;
    const mode = lampsOn ?? +(night > 0.3), winkHigh = beaming(), lit = mode > 0, high = winkHigh || mode === 2;
    const braking = input.brake && Math.abs(me.speed) > 0.05;
    // держит тормоз на месте — видимо, хочет назад: подсказка про рычаг, не чаще двух раз
    stuck = input.brake && !walk.on && Math.abs(me.speed) < 0.05 && lever(me) === 'D' && police.mode !== 'stopped' ? stuck + dt : 0;
    if (stuck > 1.6 && told < 2) {
      told++;
      stuck = -1e9;
      note(touch ? 'Назад: нажмите R и держите газ' : 'Назад: включите R (клавиша 1) и держите газ', 3000);
    }
    const mask = (hazard ? LEFT | RIGHT : signal) | (lit ? HEAD : 0) | ((braking || input.hand) && !crew.on && !towed ? BRAKE : 0) | (me.gear < 0 ? BACK : 0) | (honking ? HORN : 0) | (high ? HIGH : 0);
    showBox();

    if (crew.on) Object.assign(me, before, { speed: 0, y: 0, struck: null }); // на мойке и подъёмнике машину ведёт crew.js
    if (towed) {
      Object.assign(me, before, { struck: null });
      hauler.frame(dt, t, others);
      me.course = me.heading;
      me.slip = me.dug = 0;
      me.y = floor(me.x, me.z, me.y);
      me.rpm = 0;
    } else if (rescue.dead) me.rpm = Math.max(0, me.rpm - 9000 * dt);
    rescue.frame(dt, t);
    sunk += ((drifted ? 0.03 + 0.09 * snowdrift(me.x, me.z) + 0.1 * (me.dug ?? 0) : 0) - sunk) * Math.min(1, dt * 3);
    rig.root.position.set(me.x, me.y + crew.lift - sunk, me.z);
    rig.root.rotation.set(-climb, me.heading, sideways, 'YXZ');
    // кузов клюёт носом при торможении и кренится в повороте
    const accel = (me.speed - before.speed) / Math.max(dt, 0.001);
    lastAccel += (Math.max(-13, Math.min(9, accel)) - lastAccel) * Math.min(1, dt * 6);
    rig.body.rotation.x = -lastAccel * 0.0045;
    rig.body.rotation.z += (-me.steer * Math.min(1, Math.abs(me.speed) / 14) * 0.062 - rig.body.rotation.z) * Math.min(1, dt * 7);
    rig.roll(me.speed * dt, me.steer);
    rig.lights(mask, night, blink);
    // ближний: дорога на 35 м, выше бампера встречных не светит; дальний добивает до конца улицы
    far += ((high ? 1 : 0) - far) * Math.min(1, dt * (high ? 26 : 14));
    headlights.intensity = lit || high ? (25 + night * (170 + far * 260)) * rig.sight : 0;
    headlights.distance = 60 + far * 130;
    headlights.angle = 0.42 - far * 0.04;
    headlights.target.position.set(0, 2 - (0.47 - far * 0.32) * 10, 11.6);
    airlight(far, (0.07 + 0.1 * climate.now.snow + 0.02 * far) * night * rig.sight);
    if (wheelView) wheelView.rotation.z = me.steer * 2.2;
    if (cam === 1) driver?.update(dt, me.steer * 2.2);
    fx.beam(me.x + Math.sin(me.heading) * fitted.nose, me.y, me.z + Math.cos(me.heading) * fitted.nose, me.heading, lit ? night : 0);
    town1(dt, t, q, others);

    const behind = held.has('behind'), rush = Math.min(1, Math.abs(me.speed) / 45);
    camera.fov = (camera.aspect < 1 ? 78 : 56) + rush * 17;
    jolt *= Math.exp(-dt * 6);
    if (stick?.look || stick?.tilt) glance(stick.look * dt * 3, stick.tilt * dt * 1.6);
    if (crew.on && !tuner.open) crew.view(camera);
    else if (tuner.open) tuner.view(camera, target, me, orbit, pitch, dt);
    else if (cam === 0 || cam === 3) {
      // на разгоне камера отстаёт, на торможении догоняет; в заносе смотрит туда, куда едем, а не куда нос
      tow += (lastAccel * 0.11 - tow) * Math.min(1, dt * 3);
      const bulk = duty ? 1 : 0, back = (cam === 3 ? 13 : (camera.aspect < 1 ? 7.4 : 6.3) + bulk * 2.9) + tow + rush * 0.9, up = cam === 3 ? 9 : 2.35 + bulk * 1.5;
      eyes += ((guide.route && cam === 0 && camera.aspect > 1.7 && document.body.classList.contains('touch') ? 0.62 : 0) - eyes) * Math.min(1, dt * 2); // телефон лёжа: подсказка сверху, опускаем горизонт
      const course = me.speed > 2 ? wrap(me.heading - me.slip * 0.8 - me.steer * 0.13 * Math.min(1, me.speed / 12)) : me.heading; // камера заглядывает в поворот
      chase = chase === null ? course : chase + wrap(course - chase) * Math.min(1, dt * (3 + rush * 3.5));
      if (!grabbed && performance.now() > orbitTill && Math.abs(me.speed) > 2) {
        orbit -= orbit * Math.min(1, dt * 3);
        pitch -= pitch * Math.min(1, dt * 3);
      }
      // патруль вплотную сзади закрыл бы всё собой: камера приподнимается над ним
      const over = chasers.some((u) => {
        const dx = u.x - me.x, dz = u.z - me.z, sin = Math.sin(chase + orbit), cos = Math.cos(chase + orbit), f = -dx * sin - dz * cos;
        return f > 2 && f < back + 4 && Math.abs(dx * cos - dz * sin) < 2.4;
      });
      above += ((over && cam === 0 ? 2.5 : 0) - above) * Math.min(1, dt * 2.5);
      const around = behind ? Math.PI : orbit, angle = chase + around, lift = Math.max(0.5, up + above + pitch * back), lead = 4 * Math.max(0, Math.cos(around)) - 1.2 * Math.min(1, Math.abs(around));
      // дом за спиной не закрывает машину: камера подъезжает ближе
      let reach = back;
      if (lift < 8 && me.y > -2) while (reach > 2.6 && city.blocked(me.x - Math.sin(angle) * reach, me.z - Math.cos(angle) * reach)) reach -= 0.4;
      reel += (reach - reel) * (reach < reel ? Math.min(1, dt * 14) : Math.min(1, dt * 4));
      const rough = (offroad ? 0.035 : 0.006) * rush + jolt * 0.16, sx = Math.sin(t * 41) * rough, sy = Math.sin(t * 53 + 1) * rough;
      camera.position.set(me.x - Math.sin(angle) * reel + cos * sx, me.y + lift + sy, me.z - Math.cos(angle) * reel - sin * sx);
      camera.position.y = Math.max(camera.position.y, hill.ground(camera.position.x, camera.position.z) + 1.1); // склон не закрывает машину
      camera.lookAt(target.set(me.x + Math.sin(chase) * lead, me.y + Math.sin(climb) * lead * 1.4 + (camera.aspect < 1 ? 0 : -0.1) + eyes * 2.2 + cheer * lead * (camera.aspect < 1 ? 0.32 : 0.42) + Math.min(1, Math.abs(around)) * 0.5 - Math.min(0, pitch) * 26, me.z + Math.cos(chase) * lead));
    } else {
      const [ex, ey, ez] = cam === 1 ? [fitted.eye[0], fitted.eye[1] + RISE - 0.01, fitted.eye[2] - LEAN] : [0, fitted.lampY + 0.66, Math.max(fitted.nose - 1.75, fitted.cowl + 0.05)];
      if (!grabbed && performance.now() > orbitTill && Math.abs(me.speed) > 1) { // стоим — смотрим сколько хотим
        orbit -= orbit * Math.min(1, dt * 4);
        pitch -= pitch * Math.min(1, dt * 4);
      }
      const wide = camera.aspect > 1;
      // включили правый поворотник — водитель на секунду смотрит в правое зеркало
      const peek = cam === 1 && signal === RIGHT && performance.now() - signalAt < 1500 ? (wide ? 0.42 : 0.3) : 0;
      sideLook += (peek - sideLook) * Math.min(1, dt * 6);
      const turn = me.heading + (behind ? Math.PI : orbit - (cam === 1 ? sideLook : 0)), shake = Math.sin(t * 37) * Math.min(1, Math.abs(me.speed) / 30) * (offroad ? 0.012 : 0.0015);
      camera.position.set(me.x + ex * cos + ez * sin, me.y + ey + shake, me.z - ex * sin + ez * cos);
      camera.lookAt(target.set(camera.position.x + Math.sin(turn) * 30, me.y + ey + Math.sin(climb) * 30 - 30 * Math.tan((cam === 1 ? 0.12 : 0.06) + pitch), camera.position.z + Math.cos(turn) * 30));
      if (cam === 1) {
        camera.fov = wide ? Math.max(47, Math.min(60, 2 * Math.atan(0.88 / camera.aspect) * 180 / Math.PI)) : 80; // вширь около 83°, как видит водитель: руль и приборы крупные, края не тянет
        mirrors.arrange(!wide);
      }
    }
    // в тоннеле камера держится под потолком и между стенами
    under = city.decks.inside(me.x, me.z, me.y);
    if (city.decks.inside(camera.position.x, camera.position.z, me.y)) camera.position.y = Math.min(camera.position.y, city.decks.at(camera.position.x, camera.position.z, me.y, me.heading) + 4.5);
    if (me.y < -1.2) {
      const side = city.decks.wall(camera.position.x, camera.position.z, city.decks.at(camera.position.x, camera.position.z, me.y));
      if (side && side.depth < 8) camera.position.add(target.set(side.x, 0, side.z).multiplyScalar(side.depth + 0.4));
    }
    camera.updateProjectionMatrix();
    sky.follow(me.x, me.z, t);
    const spot = (x, z) => ({ x: me.x + cos * x + sin * z, z: me.z - sin * x + cos * z }); // x — влево от машины
    const four = [[1, fitted.front], [-1, fitted.front], [1, fitted.rear], [-1, fitted.rear]].map(([s, l]) => spot(s * fitted.x, l));
    celebrate(dt);
    service.frame(dt, t, Math.hypot(me.x - before.x, me.z - before.z), { gas: input.gas, offroad, snow: ice });
    frostOver(coat, dt, { falling: climate.now.snow, frost: climate.cold > 0.3, speed: me.speed, deep, wild: drifted, white: climate.now.cover > 0.5, covered: under || crew.on });
    if (drifted) for (const w of four) if (Math.abs(me.speed) > 0.2) ruts.press(w.x, w.z);
    listen(t, { inside: cam === 1, speed: Math.abs(me.speed) });
    if (cam === 1) glass.update(dt, t, climate.now, under, Math.abs(me.speed), night, () => sound.wiper());
    fx.update(dt, camera.position, four, { rut: drifted ? four.map((w) => 0.35 + 0.65 * snowdrift(w.x, w.z)) : null, tyre: [0.1, 0.105, 0.115, 0.14][me.tyres], plow: deep, speed: me.speed, heading: me.heading, steer: me.steer, slip: me.slip, gas: input.gas, spin: me.spin, offroad, under, snowy: (road.segment?.level ?? 4) > 1 && !under, gust, sky: climate.now, inside: cam === 1, renderer, sliding: Math.abs(me.slip) > 0.12 && Math.abs(me.speed) > 5 });
    const pipes = CARS[me.kind].engine.electric ? [] : [-1, 1].map((s) => spot(s * (fitted.pipe ?? 0.55), fitted.tail - 0.05));
    if (!crew.on && !towed && !rescue.dead) for (const p of pipes) fx.exhaust(p.x, p.z, me.heading, me.speed, (input.gas ? 0.9 : Math.max(0.12, 0.45 - Math.abs(me.speed) / 40)) * Math.max(input.gas ? 0.14 : 0.04, climate.cold), dt);
    if (!under) for (const { bot } of cars.values()) if (bot.v > 6 && Math.hypot(bot.x - me.x, bot.z - me.z) < 48) {
      const b = FIT[bot.kind] ?? BUS;
      fx.wake(bot.x + Math.sin(bot.h) * b.tail, bot.y ?? 0, bot.z + Math.cos(bot.h) * b.tail, bot.h, bot.v, climate.now, dt);
    }
    let smoking = climate.cold < 0.15 ? 5 : 0; // в тепло пара из труб не видно
    for (const { bot } of cars.values()) if (!CARS[bot.kind]?.engine.electric && bot.v < 4 && smoking < 5 && Math.hypot(bot.x - me.x, bot.z - me.z) < 34) { // в пробке дымят и соседи
      smoking++;
      const b = FIT[bot.kind] ?? BUS;
      fx.exhaust(bot.x + Math.sin(bot.h) * b.tail - Math.cos(bot.h) * 0.5, bot.z + Math.cos(bot.h) * b.tail + Math.sin(bot.h) * 0.5, bot.h, bot.v, 0.22, dt);
    }

    if (sound.drive({ off: crew.on || towed || rescue.dead, rpm: me.rpm, redline: CARS[me.kind].redline, gas: input.gas, gear: me.gear, speed: me.speed, slip: me.slip, spin: me.spin, ice, steer: me.steer, offroad, inside: cam === 1, tunnel: under, near: walls })) {
      for (const p of pipes) fx.puff(p.x, p.z, me.heading);
      rig.flame();
    }
    if (now4(t, q)) showLight(time);
    if (t - checked > 0.2) {
      checked = t;
      titles(t, road, lotHere);
      walls = [-15, -9, 9, 15].filter((o) => city.blocked(me.x + cos * o, me.z - sin * o)).length / 4;
      const eye = sergek.ahead(me.x, me.z, me.course);
      // на перекрёстке ближайшей бывает поперечная улица: её знак не для нас
      const across = road.segment && limit && Math.abs(me.speed) > 5 && Math.abs(Math.sin(me.course) * road.segment.ux + Math.cos(me.course) * road.segment.uz) < 0.75;
      if (!across || eye) limit = eye ? eye.cam.limit : road.gap < 1 ? limitOf(road.segment.road) : 0;
      guide.update(t, { eye, limit });
      $('d-limit').hidden = !limit;
      $('d-limit').firstElementChild.textContent = limit;
      $('d-eye').hidden = !eye;
      if (eye) $('d-eye').lastElementChild.textContent = `${Math.round(eye.left / 10) * 10} м`;
      const near = aroundMe(me, me.heading);
      if (cam === 1) {
        const say = { clock: astanaClock(now()), fast: Math.round(Math.abs(me.speed) * 3.6), limit, day: night < 0.5, title: radio.title, playing: radio.on, cold: degrees(climate.temp) };
        if (CABINS[CARS[me.kind].cabin].screen) media.draw(near, guide.hint, say), (mediaTexture.needsUpdate = true);
        else phone.draw(near, guide.hint, say), (phoneTexture.needsUpdate = true);
      }
      if (!$('minimap').hidden) view2d.draw($('minimap'), { ...near, span: 380, low: 0.62, size: 15 });
    }
    const shown = { mask, blink, hand: input.hand, drift: settings.drift === 'on', limit, high, scale: q.dials, clock: astanaClock(now()), tank: service.care.fuel, lit: !!(mask & HEAD) || night > 0.4 };
    if (cam === 1) {
      const fast = `${Math.round(Math.abs(me.speed) * 3.6)}`;
      if (fast !== $('d-fast').children[1].textContent) $('d-fast').children[1].textContent = fast;
      $('d-fast').firstElementChild.textContent = lever(me) !== 'D' ? lever(me) : CARS[me.kind].engine.electric || Math.abs(me.speed) < 0.1 ? 'D' : `D${me.gear}`;
      $('d-fast').dataset.over = limit > 0 && fast > limit + 2;
      cabinLive?.(dt, shown.lit, dt > 0 ? (me.speed - before.speed) / dt : 0, dt > 0 ? me.speed * Math.atan2(Math.sin(me.heading - before.heading), Math.cos(me.heading - before.heading)) / dt : 0);
      if (CABINS[CARS[me.kind].cabin].radio && dash.radio.draw(radio.on ? radio.title : 'Радио выкл', shown.clock, shown.lit, radio.on ? (radio.title.length * 7 % 80) / 100 + 0.1 : 0)) radioTexture.needsUpdate = true;
      if (t - dialAt > 0.03 || dialAt > t) { // стрелкам хватает тридцати кадров
      dialAt = t;
      dash.panel(me, CARS[me.kind], shown, me.kind);
      if (dialsWide !== dash.inside.width) {
        dialsWide = dash.inside.width;
        dialsTexture.dispose(); // размер холста сменился — видеокарте нужна новая картинка
      }
      dialsTexture.needsUpdate = true;
      }
    } else if (!q.lite || t - hudAt > 0.05) hudAt = t, dash.hud(me, CARS[me.kind], shown); // слабому телефону хватает 20 раз в секунду
    report(t, mask);
    guide.frame(t);
    homes.frame(camera.position, night);
    rig.care(service.care.dirt, service.care.harm, coat.top, coat.low);
    shoot(dt, t);
    if (cam === 1 && cockpit) mirrors.update(camera, me, fitted, rig, q.mirror, blindSpot(me, [...drivers.values()].map(({ p }) => p.drive).concat([...cars.values()].map(({ bot }) => bot))));
    if (ticket) {
      showTicket(ticket);
      ticket = null;
    }
    if (!$('d-ticket').hidden && performance.now() > ticketTill) $('d-ticket').hidden = true;
  }

  return {
    get active() { return active; },
    get spot() { return here(); },
    cleaned({ sum }) { if (sum) paid(sum), note(`Езда по правилам: премия ${tg(sum)}. ПДД ${pdd.points}`, 3000); },
    // вышли из банка с сумкой: патрули уже рядом
    raid(text) {
      loot = { text };
      view(0);
      police.raid(clockNow, me);
    },
    looted(m) { if (m.sum) paid(m.sum), note(`Оторвались! В сумке было ${tg(m.sum)}`, 5000); else if (m.lost) note('Слишком быстро всё кончилось: сумка потерялась', 4000); },
    link({ vitals, talkie }) {
      body = vitals;
      friends.link(talkie);
    },
    // здоровье кончилось: темнеет в глазах, скорая ставит на ноги рядом с машиной
    faint() {
      if (!active) return note('Вам стало плохо. Скорая уже помогла', 5000);
      me.speed = 0;
      held.clear();
      if (police.stars) police.release(clockNow);
      const el = $('d-veil');
      el?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 3600);
      setTimeout(() => note('Вы потеряли сознание. Скорая вас подлечила', 5000), 2600);
    },
    get walk() { return walk; },
    get state() { return { me, level, night, bots: cars.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
    open() {
      $('garage').hidden = false;
      prepare();
    },
    back: (gate = null) => start().then(() => gate !== null && active && emerge(gate)), // из помещения снова к машине, а из метро — на улицу у входа
    get muted() { return sound.muted; },
    get police() { return settings.police === 'on'; },
    park: (id) => park(VENUES.find((v) => v.id === id)),
    teleport,
    visit,
    frame,
    // игрок танцует на улице
    dance(whose, name) {
      const a = whose === id() ? walk.on && man : drivers.get(whose)?.man;
      if (a) perform(a, name);
    },
    money, paid, plated, fined, job: (m) => jobs?.answer(m), doner: (m) => kitchen.answer(m), traded: (m) => (m.do === 'fly' ? trip.answer(m) : m.do === 'mount' ? stable.answer(m) : journey.answer(m) || market.answer(m)), grown: () => journey.changed(), saluted: () => { party?.play(40); sky2?.year(now(), camera.position); }, tuned: (m) => tuner.answer(m), race: (m) => racer?.answer(m),
    serviced: (m) => service?.answer(m),
    rope: (m) => rescue?.rope(m),
    weather: (m) => m && climate.heard(m),
    wrecked: ({ t, ...m }) => (wreck ? wreck.put(m, m.ago ?? 0) : broken.push(m)),
    dented: (id, list) => scars.set(id, list),
    dressed(id) { // без номера — сам игрок
      if (id === undefined) return redress();
      const t = drivers.get(id);
      if (t?.man) scene.remove(t.man.root), (t.man = null), (t.job = undefined);
    },
    get wreck() { return wreck; },
    get climate() { return climate; },
    homes: (list) => {
      residents.list = list;
      homes?.set(list);
    },
    flat: (m) => {
      residents.own = m.own ?? residents.own;
      homes?.answer(m);
    }, owned: (v) => tuner.own(v), get tuner() { return tuner; },
    get jobs() { return jobs; },
    get signals() { return signals; },
    get radio() { return radio; },
    // телефону: песня, станции, лист с жильём, моя машина и ближайшее место с фотографией
    play(song) {
      radio.live(song);
      showRadio();
    },
    showRadio, askStations, chime: () => sound.order(),
    get kind() { return me.kind; },
    flatsSheet: () => !!homes && (toggle('flats', true), homes.sheet(), true),
    nearPhoto: () => (city ? places().filter((p) => p.id in PLACES).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]?.id : null),
    set onSong(f) { onSong = f; },
    get guide() { return guide; },
    get sergek() { return sergek; },
    get patrol() { return police; },
  };
}
