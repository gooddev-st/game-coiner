#!/usr/bin/env python3
"""5 вариантов врат из кристаллов (resourses/i/coral.png): передний слой 128x184, проём прозрачный.
Анимация в проёме рисуется на клиенте процедурно под кристаллами.
"""
import math, os
from PIL import Image, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
RES = os.path.join(ROOT, '..', 'game-coiner-resources')
OUT = os.path.join(os.path.dirname(__file__), 'gates-test')
W, H = 128, 184
os.makedirs(OUT, exist_ok=True)

coral = Image.open(os.path.join(RES, 'resourses/i/coral.png')).convert('RGBA')

# Кластеры и шпили из листа coral.png
big = {
    'green': coral.crop((181, 898, 279, 1019)),
    'cyan': coral.crop((293, 898, 391, 1019)),
    'red': coral.crop((405, 898, 503, 1019)),
    'green2': coral.crop((181, 770, 279, 891)),
    'yellow': coral.crop((293, 770, 391, 891)),
    'white': coral.crop((405, 770, 503, 891)),
}
spire = {
    'green': coral.crop((0, 674, 63, 749)),
    'yellow': coral.crop((64, 674, 127, 749)),
    'cyan': coral.crop((128, 674, 191, 749)),
    'grey': coral.crop((192, 674, 255, 749)),
    'red': coral.crop((256, 674, 319, 749)),
}
mid = {
    'yellow': coral.crop((199, 178, 249, 238)),
    'green': coral.crop((199, 242, 249, 302)),
    'cyan': coral.crop((199, 306, 249, 366)),
    'red': coral.crop((199, 370, 249, 430)),
    'white': coral.crop((199, 434, 248, 494)),
}


def layer():
    return Image.new('RGBA', (W, H), (0, 0, 0, 0))


def put(fr, img, x, y, w, h, shade=1.0, flip=False):
    if flip:
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    im = img.resize((w, h), Image.LANCZOS if img.width > 80 else Image.NEAREST)
    if shade != 1.0:
        im = ImageEnhance.Brightness(im).enhance(shade)
    fr.alpha_composite(im, (x, y))


# 1. Кристальные столбы: две колонны из крупных друз + верх из трёх шпилей
fr = layer()
put(fr, big['green'], -2, 96, 46, 88)
put(fr, big['cyan'], 0, 138, 44, 46)
put(fr, big['cyan'], 84, 96, 46, 88, flip=True)
put(fr, big['green2'], 84, 138, 44, 46, flip=True)
for i, (x, key) in enumerate(((22, 'green'), (50, 'yellow'), (78, 'cyan'))):
    put(fr, spire[key], x, 34 + (3 if i == 1 else 0), 28, 34)
fr.save(os.path.join(OUT, 'crystal1.png'))

# 2. Кристальная арка: шпили-клинья по дуге + опоры
fr = layer()
for side, x in enumerate((2, 94)):
    put(fr, mid['green' if side == 0 else 'cyan'], x, 104, 30, 38)
    put(fr, spire['cyan' if side == 0 else 'green'], x, 134, 30, 42)
    put(fr, mid['yellow' if side == 0 else 'white'], x + 2, 158, 28, 26)
keys = ['green', 'cyan', 'yellow', 'red', 'grey', 'green', 'cyan', 'yellow', 'red', 'green', 'cyan']
for i in range(11):
    ang = math.pi - i * math.pi / 10
    cx = 64 + math.cos(ang) * 44
    cy = 104 - math.sin(ang) * 44
    put(fr, spire[keys[i]], round(cx - 13), round(cy - 15), 26, 30)
put(fr, mid['yellow'], 46, 26, 34, 36)
fr.save(os.path.join(OUT, 'crystal2.png'))

# 3. Кристальное кольцо: кристаллы по овалу + два передних у основания
fr = layer()
put(fr, mid['yellow'], 48, 22, 32, 34)
put(fr, mid['green'], 14, 44, 32, 34)
put(fr, mid['cyan'], 82, 44, 32, 34, flip=True)
put(fr, big['green'], 0, 82, 36, 54)
put(fr, big['cyan'], 92, 82, 36, 54, flip=True)
put(fr, spire['red'], 2, 128, 34, 40)
put(fr, spire['yellow'], 92, 128, 34, 40, flip=True)
put(fr, mid['white'], 12, 158, 34, 24)
put(fr, mid['red'], 82, 158, 34, 24)
fr.save(os.path.join(OUT, 'crystal3.png'))

# 4. Кристальные шпили: две высокие стопки + парящий кристалл сверху
fr = layer()
for side, x in enumerate((6, 92)):
    put(fr, spire['green' if side == 0 else 'cyan'], x, 74, 30, 46)
    put(fr, spire['cyan' if side == 0 else 'green'], x, 112, 30, 46)
    put(fr, mid['yellow' if side == 0 else 'white'], x + 1, 154, 28, 30)
put(fr, big['red'], 44, 24, 40, 40)
fr.save(os.path.join(OUT, 'crystal4.png'))

# 5. Две кристальные друзы: крупные кластеры по бокам + корона сверху
fr = layer()
put(fr, big['green'], -2, 68, 52, 116)
put(fr, big['cyan'], 78, 68, 52, 116, flip=True)
put(fr, mid['yellow'], 30, 26, 30, 34)
put(fr, mid['red'], 50, 20, 30, 36)
put(fr, mid['white'], 68, 26, 30, 34, flip=True)
fr.save(os.path.join(OUT, 'crystal5.png'))

print('crystal gates saved')
