// Салоны: что стоит внутри каждой машины. Модели — в models/cars/cabins (tools/build_cabins.py, build_cabins_own.py, build_cockpit*.py).
// drop и tilt — на сколько руль ниже глаз и как наклонён; dials — рисунок приборов (dials.js); tall — ширина щитка к высоте
export const CABINS = {
  modern: { drop: 0.425, tilt: 0.36, dials: 'modern' },
  classic: { drop: 0.425, tilt: 0.36, dials: 'amber', radio: true, tree: true },
  // свои, из Blender
  retro: { drop: 0.425, tilt: 0.36, dials: 'nineties', radio: true, tree: true },
  sorok: { drop: 0.425, tilt: 0.36, dials: 'optitron', radio: true },
  semdesyat: { drop: 0.425, tilt: 0.36, dials: 'touring' },
  nemec: { drop: 0.425, tilt: 0.36, dials: 'german', radio: true },
  // настоящие салоны открытых моделей
  kobalt: { drop: 0.4, tilt: 0.457, dials: 'digits', radio: true },
  onix: { drop: 0.39, tilt: 0.185, dials: 'digits' },
  korolla: { drop: 0.37, tilt: 0.254, dials: 'touring' },
  kruzak: { drop: 0.4, tilt: 0.318, dials: 'optitron' },
  rafik: { drop: 0.4, tilt: 0.343, dials: 'arcs' },
  matiz: { drop: 0.375, tilt: 0.305, dials: 'nineties', radio: true, tree: true },
  zhiga: { drop: 0.375, tilt: 0.35, dials: 'soviet', tree: true },
  semerka: { drop: 0.37, tilt: 0.347, dials: 'amber' },
  eshka: { drop: 0.37, tilt: 0.419, dials: 'three', tall: 3.27 },
};
