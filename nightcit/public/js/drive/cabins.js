// Салоны: что стоит внутри каждой машины. Модели — в models/cars/cabins (tools/build_cabins.py, build_cabins_own.py, build_cockpit*.py).
// drop и tilt — на сколько руль ниже глаз и как наклонён; dials — рисунок приборов (dials.js); tall — ширина щитка к высоте; phone — где держатель телефона;
// lift — на сколько поднять руль, чтобы щиток был ровно в просвете между ободом и подушкой (посчитано из размеров моделей)
export const CABINS = {
  modern: { drop: 0.425, tilt: 0.36, lift: 0.08, dials: 'modern', phone: [-0.27, -0.33, 0.6] },
  classic: { drop: 0.425, tilt: 0.36, lift: 0.087, dials: 'amber', radio: true, tree: true },
  // свои, из Blender
  retro: { drop: 0.425, tilt: 0.36, lift: 0.081, dials: 'nineties', radio: true, tree: true },
  sorok: { drop: 0.425, tilt: 0.36, lift: 0.083, dials: 'optitron', radio: true, phone: [-0.25, -0.225, 0.58] },
  semdesyat: { drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'touring', phone: [-0.24, -0.225, 0.57] },
  eska: { drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'touring', phone: [-0.58, -0.225, 0.62] },
  nemec: { drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'german', radio: true },
  // настоящие салоны открытых моделей
  kobalt: { drop: 0.4, tilt: 0.457, lift: 0.031, dials: 'digits', radio: true },
  onix: { drop: 0.39, tilt: 0.185, lift: -0.017, dials: 'digits' },
  korolla: { drop: 0.37, tilt: 0.254, lift: 0.029, dials: 'touring' },
  kruzak: { drop: 0.4, tilt: 0.318, lift: 0.03, dials: 'optitron', phone: [-0.265, -0.225, 0.57] },
  rafik: { drop: 0.4, tilt: 0.343, lift: 0.089, dials: 'arcs', phone: [-0.24, -0.22, 0.57] },
  matiz: { drop: 0.375, tilt: 0.305, lift: 0.049, dials: 'nineties', radio: true, tree: true },
  zhiga: { drop: 0.375, tilt: 0.35, lift: 0.022, dials: 'soviet', tree: true },
  semerka: { drop: 0.37, tilt: 0.347, lift: 0.013, dials: 'amber', phone: [-0.24, -0.23, 0.57] },
  eshka: { drop: 0.37, tilt: 0.419, lift: 0.027, dials: 'three', tall: 3.27, phone: [-0.235, -0.22, 0.57] },
};
