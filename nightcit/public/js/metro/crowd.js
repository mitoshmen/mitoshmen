// Пассажиры метро: ждут у края платформы, входят в открытые двери, выходят из приехавшего поезда и поднимаются по эскалатору.
import { act, makeAvatar, stride } from '../avatar.js';
import { BELT, CARS, DOORS, HALF, LANES, TRACK, WAIT, climb, sideOf, wayOut } from './plan.js';

const FACES = [
  [0, 0, 0x4a5a78], [1, 1, 0xa83a4c], [0, 1, 0x2c2f38], [1, 0, 0x7d6aa8], [0, 2, 0x35604c], [1, 2, 0xc9b48e], [1, 1, 0x3b6f9c], [0, 0, 0x6c4630], [1, 0, 0x9c5a78], [0, 0, 0x8a8f98],
];
const PACE = 1.5, UP = [LANES[1], LANES[2]];

export function createCrowd(root, { few }) {
  const people = [], doors = CARS.flatMap((c) => DOORS.map((d) => c + d));
  let spots = [];

  function make() {
    FACES.slice(0, few() ? 4 : FACES.length).forEach(([g, hair, color], i) => {
      const a = makeAvatar('', { g, outfit: 0, hair, hairColor: i % 2, skin: i % 3, color, hat: false }, { street: true });
      a.root.children[0].scale.setScalar(1.3); // в помещениях все ростом с игрока
      root.add(a.root);
      people.push({ a, i, dir: i % 2, path: [], x: 0, z: 0, turn: 0, state: 'away', at: 0 });
    });
  }
  // зал новый: кто-то ждёт поезда налево, кто-то направо, порознь
  function place(ends) {
    if (!people.length) make();
    spots = doors.filter((z) => z > -21).sort((a, b) => ((a * 7.3) % 5) - ((b * 7.3) % 5));
    for (const p of people) {
      if (ends[p.dir]) p.dir = 1 - p.dir; // на конечной ждут только один путь
      stand(p);
    }
  }
  function stand(p) {
    const s = sideOf(p.dir);
    p.door = spots[(p.i * 5 + p.dir) % spots.length];
    Object.assign(p, { state: 'wait', path: [], x: s * WAIT, z: p.door + ((p.i % 3) - 1) * 0.5, turn: (s * Math.PI) / 2 });
  }

  // trains — [поезд пути 0, поезд пути 1]: { open, here }; hallZ — где сейчас зал
  function frame(dt, { hall, trains, hallZ, eye }) {
    for (const p of people) {
      const train = trains[p.dir], s = sideOf(p.dir);
      if (p.state === 'wait' && train.open && (p.at += dt) > 0.6 + (p.i % 4) * 0.5) Object.assign(p, { state: 'in', at: 0, path: [[s * WAIT, p.door], [s * TRACK, p.door]] });
      else if (p.state === 'away') {
        if (!train.here) p.at = 0;
        else if (train.open && (p.at += dt) > 0.4 + (p.i % 5) * 0.4) Object.assign(p, { state: 'out', at: 0, x: s * TRACK, z: p.door, path: wayOut(hall, p.dir, p.door, UP[p.i % 2]) });
      }
      let speed = 0;
      if (p.path.length) {
        const [x, z] = p.path[0], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), stairs = p.z < -HALF - 0.8;
        speed = stairs ? BELT : PACE;
        const go = Math.min(d, speed * dt);
        if (d > 0.01) p.x += (dx / d) * go, p.z += (dz / d) * go;
        const turn = Math.atan2(dx, dz), off = Math.atan2(Math.sin(turn - p.turn), Math.cos(turn - p.turn));
        if (d > 0.05) p.turn += off * Math.min(1, dt * 8);
        if (d <= go + 0.01) p.path.shift();
        if (stairs) speed = 0; // на эскалаторе стоят
        if (!p.path.length) p.state === 'in' ? Object.assign(p, { state: 'away', at: -40 }) : stand(p); // вышел в город — на его место спустился другой
        if (p.state === 'in' && !train.open && Math.abs(p.x) < 5.5) stand(p); // не успел
      }
      const { root: body } = p.a, z = p.z + hallZ;
      if ((body.visible = p.state !== 'away' && Math.abs(z - eye) < 34)) {
        body.position.set(p.x, climb(p.z), z);
        body.rotation.y = p.turn;
        if (speed) stride(p.a, speed * 1.15, dt);
        else act(p.a, 'idle', dt, 0.8 + (p.i % 3) * 0.2);
      }
    }
  }
  return { place, frame, hide: () => people.forEach((p) => (p.a.root.visible = false)) };
}
