#!/usr/bin/env python3
"""5 вариаций кристальной арки (второй вариант): арка толще, проём 60x100 под анимацию целиком.
Передний слой 128x184 с прозрачным проёмом; анимация рисуется на клиенте под кристаллами.
"""
import math, os, shutil
from PIL import Image, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
RES = os.path.join(ROOT, '..', 'game-coiner-resources')
OUT = os.path.join(os.path.dirname(__file__), 'gates-test')
W, H = 128, 184
os.makedirs(OUT, exist_ok=True)

coral = Image.open(os.path.join(RES, 'resourses/i/coral.png')).convert('RGBA')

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
spire['green2'] = spire['green']
spire['white'] = spire['grey']
mid = {
    'yellow': coral.crop((199, 178, 249, 238)),
    'green': coral.crop((199, 242, 249, 302)),
    'cyan': coral.crop((199, 306, 249, 366)),
    'red': coral.crop((199, 370, 249, 430)),
    'white': coral.crop((199, 434, 248, 494)),
}
mid['green2'] = mid['green']


def layer():
    return Image.new('RGBA', (W, H), (0, 0, 0, 0))


def put(fr, img, x, y, w, h, shade=1.0, flip=False):
    if flip:
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    im = img.resize((max(1, int(w)), max(1, int(h))), Image.LANCZOS if img.width > 80 else Image.NEAREST)
    if shade != 1.0:
        im = ImageEnhance.Brightness(im).enhance(shade)
    fr.alpha_composite(im, (int(round(x)), int(round(y))))


# Общая геометрия: проём x=34..94, y=78..178, полукруг радиусом 30
CX, CY, R_IN = 64, 108, 30


def crystal_arch(name, outer, inner, pillars, outer_count=7, inner_count=9):
    """outer/inner - списки цветов по кругу; pillars - цвета опор (слева, справа)"""
    fr = layer()

    # боковые опоры продолжают те же два ряда, что и верхняя дуга: внешние друзы + внутренние шпили
    outer_left, outer_right = outer[0], outer[-1]
    inner_left, inner_right = inner[0], inner[-1]
    outer_left2, outer_right2 = outer[1], outer[-2]
    inner_left2, inner_right2 = inner[1], inner[-2]

    for side in (0, 1):
        flip = side == 1
        # внешний ряд: средние друзы друг над другом до самого низа
        x_mid = 96 if side else 0
        put(fr, mid[outer_right if side else outer_left], x_mid, 110, 32, 36, flip=flip)
        put(fr, mid[outer_right2 if side else outer_left2], x_mid, 146, 32, 38, flip=flip)
        # внутренний ряд: шпили прямо над ними, у кромки проёма
        x_sp = 94 if side else 10
        put(fr, spire[inner_right if side else inner_left], x_sp, 104, 24, 30, flip=flip)
        put(fr, spire[inner_right2 if side else inner_left2], x_sp, 136, 24, 30, flip=flip)

    # внешний ряд арки — средние друзы
    for i in range(outer_count):
        a = math.pi - (i + 0.5) * math.pi / outer_count
        cx = CX + math.cos(a) * 48
        cy = CY - math.sin(a) * 48
        put(fr, mid[outer[i % len(outer)]], cx - 16, cy - 18, 32, 36)

    # внутренний ряд арки — шпили (делают арку толще и зубчатее)
    for i in range(inner_count):
        a = math.pi - (i + 0.5) * math.pi / inner_count
        cx = CX + math.cos(a) * 41
        cy = CY - math.sin(a) * 41
        put(fr, spire[inner[i % len(inner)]], cx - 12, cy - 15, 24, 30)

    # нижние камни у основания опор
    put(fr, mid[inner[0]], 0, 160, 34, 24)
    put(fr, mid[inner[1]], 94, 160, 34, 24, flip=True)

    fr.save(os.path.join(OUT, name))
    print('saved', name)


# 1. Классическая толстая арка (зелёный/голубой/жёлтый)
crystal_arch('arch1.png',
    ['green', 'cyan', 'yellow', 'cyan', 'green', 'yellow', 'cyan'],
    ['cyan', 'green', 'yellow', 'cyan', 'green', 'yellow', 'green', 'cyan', 'yellow'],
    ['green', 'cyan'])

# 2. Изумрудная арка (зелёные и бирюзовые)
crystal_arch('arch2.png',
    ['green', 'green2', 'green', 'green2', 'green', 'green2', 'green'],
    ['green', 'green2', 'green', 'green2', 'green', 'green2', 'green', 'green2', 'green'],
    ['green', 'green2'])

# 3. Ледяная арка (голубые/белые/серые)
crystal_arch('arch3.png',
    ['cyan', 'white', 'cyan', 'white', 'cyan', 'white', 'cyan'],
    ['white', 'cyan', 'grey', 'cyan', 'white', 'grey', 'cyan', 'white', 'cyan'],
    ['cyan', 'white'])

# 4. Огненная арка (красные/жёлтые)
crystal_arch('arch4.png',
    ['red', 'yellow', 'red', 'yellow', 'red', 'yellow', 'red'],
    ['yellow', 'red', 'yellow', 'red', 'yellow', 'red', 'yellow', 'red', 'yellow'],
    ['red', 'yellow'])

# 5. Радужная арка (все цвета по кругу)
crystal_arch('arch5.png',
    ['yellow', 'green', 'cyan', 'red', 'white', 'yellow', 'green'],
    ['red', 'yellow', 'green', 'cyan', 'white', 'cyan', 'green', 'yellow', 'red'],
    ['cyan', 'yellow'], outer_count=8, inner_count=11)

# Копируем 5 передних слоёв в игру (клиент рисует поверх анимацию и запор)
STATIC = os.path.join(ROOT, 'static/i/gates')
os.makedirs(STATIC, exist_ok=True)
for i in range(1, 6):
    shutil.copyfile(os.path.join(OUT, f'arch{i}.png'), os.path.join(STATIC, f'crystal{i}.png'))
for old in ('gate_open.png', 'gate_closed.png'):
    p = os.path.join(STATIC, old)
    if os.path.exists(p):
        os.remove(p)
print('crystal arches saved')
