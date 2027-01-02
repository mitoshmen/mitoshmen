# Здания из almaty-3d

Модели зданий Алматы — программы на Python из github.com/tokkozhin/almaty-3d, лицензия MIT:

> Copyright (c) 2026 tokkozhin. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, subject to the above copyright notice and this permission notice being included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

Готовые данные той карты (рельеф, высоты, цвета) — только для некоммерческого использования, их здесь нет: контуры домов
взяты из Overture Maps / OpenStreetMap, земля ровная, цвета свои, марки и знаки на вывесках заменены (`WORDS` в `run.py`).

1. `a3d_get.py`, `a3d_part.py` — дома и части домов Алматы из Overture; `prep.py`, `split.py`, `split2.py`, `glue.py` — контуры с номерами, как в almaty-3d.
2. `run.py папка districts/*/models/*.py` — сборка моделей (`shim/` подменяет данные исходного проекта, `fix/` — исправленные сценарии).
3. `tools/build_metro_line.py`, `tools/build_blocks.py`, `tools/pack_blocks.mjs` — ось метро, участки и файлы для игры в `public/almaty/blocks`.
