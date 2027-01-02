// Салоны: что стоит внутри каждой машины. Модели — в models/cars/cabins (tools/build_cabins.py, build_cabins_own.py, build_cockpit*.py).
// drop и tilt — на сколько руль ниже глаз и как наклонён; dials — рисунок приборов (dials.js); phone — где держатель телефона; screen — карта на экране самой машины;
// wheel — какой руль, pod — свой щиток поверх приборного проёма модели: [высота, даль, наклон к водителю, размер] (оба из tools/build_gauges.py)
// rear — у салона свой зад (tools/build_rest.py): дальше какого места за глазами срезать борта модели и где её двери, слева и справа; без rear — общий
// lift — на сколько поднять руль, чтобы щиток был ровно в просвете между ободом и подушкой (посчитано из размеров моделей)
export const CABINS = {
  modern: { wheel: 'sport', drop: 0.425, tilt: 0.36, lift: 0.08, dials: 'modern', screen: true },
  classic: { wheel: 'german', drop: 0.425, tilt: 0.36, lift: 0.087, dials: 'amber', radio: true, tree: true },
  // свои, из Blender
  retro: { wheel: 'nineties', drop: 0.425, tilt: 0.36, lift: 0.081, dials: 'nineties', radio: true, tree: true },
  sorok: { wheel: 'sedan', drop: 0.425, tilt: 0.36, lift: 0.083, dials: 'optitron', radio: true, screen: true },
  semdesyat: { wheel: 'sport', drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'touring', screen: true },
  eska: { drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'touring', screen: true, phone: [-0.58, -0.225, 0.62] },
  sonata: { drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'modern', screen: true, phone: [-0.72, -0.225, 0.62] },
  trista: { drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'modern', screen: true },
  nemec: { wheel: 'german', drop: 0.425, tilt: 0.36, lift: 0.086, dials: 'german', radio: true },
  // настоящие салоны открытых моделей
  kobalt: { wheel: 'sedan', pod: [-0.352, 0.728, 0.1, 0.9], drop: 0.4, tilt: 0.457, lift: 0.031, dials: 'digits', radio: true, rear: [] },
  onix: { wheel: 'sport', pod: [-0.352, 0.668, 0.1, 0.8], drop: 0.39, tilt: 0.185, lift: -0.017, dials: 'digits', screen: true, rear: [0.14, 0.38, -1.19] },
  korolla: { wheel: 'sedan', pod: [-0.3, 0.745, 0.1, 0.9], drop: 0.37, tilt: 0.254, lift: 0.029, dials: 'touring', screen: true, rear: [] },
  kruzak: { wheel: 'wood', pod: [-0.332, 0.735, 0.1, 0.94], drop: 0.4, tilt: 0.318, lift: 0.03, dials: 'optitron', screen: true, rear: [0.1, 0.37, -1.25] },
  rafik: { wheel: 'sport', pod: [-0.27, 0.7, 0.08, 0.86], drop: 0.4, tilt: 0.343, lift: 0.089, dials: 'arcs', screen: true, rear: [0.12, 0.38, -1.19] },
  matiz: { wheel: 'nineties', pod: [-0.29, 0.69, 0.08, 0.84], drop: 0.375, tilt: 0.305, lift: 0.049, dials: 'nineties', radio: true, tree: true, rear: [0.23, 0.34, -1.03] },
  zhiga: { drop: 0.375, tilt: 0.35, lift: 0.022, dials: 'soviet', tree: true, rear: [0.2, 0.39, -1.05] },
  semerka: { wheel: 'german', pod: [-0.325, 0.75, 0.1, 0.94], drop: 0.37, tilt: 0.347, lift: 0.013, dials: 'amber', screen: true, rear: [0.12, 0.4, -1.18] },
  eshka: { wheel: 'estate', pod: [-0.282, 0.69, 0.08, 0.88], drop: 0.37, tilt: 0.419, lift: 0.027, dials: 'three', screen: true, rear: [0.26, 0.39, -1.19] },
};
