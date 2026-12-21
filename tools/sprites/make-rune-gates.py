#!/usr/bin/env python3
"""5 вариантов расположения рунных камней (передний слой 128x184, проём прозрачный).
Анимация в проёме рисуется на клиенте процедурно ПОД камнями.
"""
import io, os, zipfile
from PIL import Image, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
RES = os.path.join(ROOT, '..', 'game-coiner-resources')
OUT = os.path.join(os.path.dirname(__file__), 'gates-test')
W, H = 128, 184
os.makedirs(OUT, exist_ok=True)

z = zipfile.ZipFile(os.path.join(RES, 'sprites/rune-stones.zip'))
STONES = [Image.open(io.BytesIO(z.read(f'rune stones/Stones/Stone{i}.png'))).convert('RGBA') for i in range(1, 17)]


def stone(fr, idx, x, y, w, h, shade=1.0):
    im = STONES[idx % len(STONES)]
    im = im.resize((w, h), Image.NEAREST)
    if shade != 1.0:
        im = ImageEnhance.Brightness(im).enhance(shade)
    fr.alpha_composite(im, (x, y))


def layer():
    return Image.new('RGBA', (W, H), (0, 0, 0, 0))


# 1. П-образные врата: две колонны по 2 крупных камня + цельная перекладина
fr = layer()
for side, x in enumerate((2, 86)):
    for row in range(2):
        stone(fr, 1 + side * 2 + row, x, 54 + row * 62, 40, 62)
# 2 камня перекладины
stone(fr, 5, 34, 26, 32, 28)
stone(fr, 6, 66, 26, 30, 28)
fr.save(os.path.join(OUT, 'rune1.png'))

# 2. Ступенчатая арка: ярусы сужаются кверху
fr = layer()
stone(fr, 7, 2, 142, 42, 42)
stone(fr, 8, 84, 142, 42, 42)
stone(fr, 9, 10, 108, 34, 34)
stone(fr, 10, 84, 108, 34, 34)
stone(fr, 11, 18, 80, 28, 28)
stone(fr, 12, 82, 80, 28, 28)
stone(fr, 13, 46, 50, 36, 30)
fr.save(os.path.join(OUT, 'rune2.png'))

# 3. Кольцо камней: камни по овалу + два передних у основания
fr = layer()
stone(fr, 14, 49, 28, 30, 28)
stone(fr, 15, 16, 46, 30, 30)
stone(fr, 16, 82, 46, 30, 30)
stone(fr, 1, 2, 84, 34, 32)
stone(fr, 2, 92, 84, 34, 32)
stone(fr, 3, 6, 124, 34, 30)
stone(fr, 4, 88, 124, 34, 30)
stone(fr, 5, 14, 156, 34, 24, 0.9)
stone(fr, 6, 80, 156, 34, 24, 0.9)
fr.save(os.path.join(OUT, 'rune3.png'))

# 4. Врата с кронштейнами: колонны по 3 камня, плечи и парящий верхний камень
fr = layer()
for side, x in enumerate((2, 94)):
    for row in range(3):
        stone(fr, 7 + side * 3 + row, x, 64 + row * 40, 32, 40)
stone(fr, 13, 28, 40, 30, 24)
stone(fr, 14, 70, 40, 30, 24)
stone(fr, 15, 50, 14, 28, 28)
fr.save(os.path.join(OUT, 'rune4.png'))

# 5. Ромбовидные врата: камни лесенкой сходятся к вершине
fr = layer()
left = [(2, 150), (14, 122), (26, 94), (38, 66)]
right = [(92, 150), (80, 122), (68, 94), (56, 66)]
for i, (x, y) in enumerate(left):
    stone(fr, 1 + i, x, y, 34, 30)
for i, (x, y) in enumerate(right):
    stone(fr, 6 + i, x, y, 34, 30)
stone(fr, 11, 48, 34, 32, 30)
fr.save(os.path.join(OUT, 'rune5.png'))

print('rune gates saved')
