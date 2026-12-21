#!/usr/bin/env python3
"""5 вариантов врат из разных ресурсов ../game-coiner-resources (не рунные камни):
передний слой 128x184 с прозрачным проёмом, анимация рисуется на клиенте под ним.
"""
import io, os, zipfile
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
RES = os.path.join(ROOT, '..', 'game-coiner-resources')
OUT = os.path.join(os.path.dirname(__file__), 'gates-test')
W, H = 128, 184
os.makedirs(OUT, exist_ok=True)


def fit(img, w, h, nearest=True):
    return img.resize((max(1, int(w)), max(1, int(h))), Image.NEAREST if nearest else Image.LANCZOS)


def paste_fit(canvas, img, x, y, w, h, crop_alpha=True, flip=False):
    if crop_alpha:
        b = img.getbbox()
        if b:
            img = img.crop(b)
    if flip:
        img = ImageOps.mirror(img)
    k = min(w / img.width, h / img.height)
    nw, nh = max(1, round(img.width * k)), max(1, round(img.height * k))
    canvas.alpha_composite(fit(img, nw, nh), (x + (w - nw) // 2, y + (h - nh) // 2))


# ---------- общие ресурсы ----------
castle = Image.open(os.path.join(RES, 'resourses/castle.png')).convert('RGBA')
brick = castle.crop((96, 64, 192, 128)).convert('RGBA')

z_st = zipfile.ZipFile(os.path.join(RES, 'sprites/Stonehenge.zip'))
stone_tex = Image.open(io.BytesIO(z_st.read('Stonehenge_texture.png'))).convert('RGBA').resize((180, 180), Image.LANCZOS)

crystals = Image.open(os.path.join(RES, 'resourses/i/coral.png')).convert('RGBA')
# крупные кластеры кристаллов: зелёный, голубой, красный
cr_green = crystals.crop((181, 898, 279, 1019))
cr_cyan = crystals.crop((293, 898, 391, 1019))
cr_small = [crystals.crop((x0, y0, x1, y1)) for (x0, y0, x1, y1) in [
    (0, 674, 63, 749), (64, 674, 127, 749), (128, 674, 191, 749), (192, 674, 255, 749), (256, 674, 319, 749),
]]

atlas = Image.open(os.path.join(RES, 'map/atlas.png')).convert('RGBA')
rib = atlas.crop((354, 360, 443, 488))
skull = atlas.crop((72, 388, 151, 440))
bone = atlas.crop((128, 452, 191, 512))

tree_a = Image.open(os.path.join(RES, 'resourses/i/tree_00.png')).convert('RGBA')
tree_b = Image.open(os.path.join(RES, 'resourses/i/tree_03.png')).convert('RGBA')
tree_bare = Image.open(os.path.join(RES, 'resourses/i/tree_07.png')).convert('RGBA')


def tile_texture(tex, w, h):
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for yy in range(0, h, tex.height):
        for xx in range(0, w, tex.width):
            out.alpha_composite(tex, (xx, yy))
    return out


def arch_mask(outer, inner=None):
    x0, y0, x1, y1 = outer
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle((x0, y0, x1, y1), radius=(x1 - x0) // 2, fill=255)
    if inner:
        ix0, iy0, ix1, iy1 = inner
        d.rounded_rectangle((ix0, iy0, ix1, iy1), radius=(ix1 - ix0) // 2, fill=0)
    return m


def brick_arch(outer, inner, dark=1.0):
    m = arch_mask(outer, inner)
    tex = tile_texture(brick, W, H)
    if dark != 1.0:
        tex = ImageEnhance.Brightness(tex).enhance(dark)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.paste(tex, (0, 0), m)
    d = ImageDraw.Draw(out)
    x0, y0, x1, y1 = outer
    d.rounded_rectangle((x0, y0, x1, y1), radius=(x1 - x0) // 2, outline=(45, 38, 32, 255), width=2)
    if inner:
        ix0, iy0, ix1, iy1 = inner
        d.rounded_rectangle((ix0, iy0, ix1, iy1), radius=(ix1 - ix0) // 2, outline=(30, 25, 21, 255), width=2)
    return out


# 1. Каменная арка замка (кладка castle.png)
fr = brick_arch((6, 30, 122, 184), (30, 64, 98, 184))
# пара деревянных деталей у основания (порог из двери castle.png)
fr.save(os.path.join(OUT, 'other1.png'))

# 2. Стоунхендж (мегалиты из Stonehenge_texture.png)
fr = Image.new('RGBA', (W, H), (0, 0, 0, 0))


def megalith(points, shade=1.0):
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    tex = tile_texture(stone_tex, W, H)
    if shade != 1.0:
        tex = ImageEnhance.Brightness(tex).enhance(shade)
    layer.paste(tex, (0, 0), mask)
    d = ImageDraw.Draw(layer)
    d.line(points + [points[0]], fill=(37, 38, 30, 255), width=2)
    d.line([points[0], points[1]], fill=(215, 225, 195, 100), width=1)
    return layer


fr.alpha_composite(megalith([(4, 184), (8, 92), (16, 68), (36, 62), (42, 100), (38, 184)], 0.95))
fr.alpha_composite(megalith([(124, 184), (120, 92), (112, 68), (92, 62), (86, 100), (90, 184)], 0.88))
fr.alpha_composite(megalith([(4, 72), (16, 28), (40, 22), (88, 22), (112, 28), (124, 72), (114, 74), (12, 74)], 1.0))
fr.save(os.path.join(OUT, 'other2.png'))

# 3. Кристальные врата (кристаллы coral.png)
fr = Image.new('RGBA', (W, H), (0, 0, 0, 0))
# две колонны из крупных кластеров
paste_fit(fr, cr_green, -2, 96, 46, 88, crop_alpha=True)
paste_fit(fr, cr_green, 2, 132, 42, 52, crop_alpha=True)
paste_fit(fr, cr_cyan, 84, 96, 46, 88, crop_alpha=True, flip=True)
paste_fit(fr, cr_cyan, 84, 132, 42, 52, crop_alpha=True, flip=True)
# верхняя дуга из малых кристаллов
for i, x in enumerate((10, 32, 54, 76)):
    paste_fit(fr, cr_small[i % len(cr_small)], x, 34 + (4 if i % 2 else 0), 28, 34, crop_alpha=True)
fr.save(os.path.join(OUT, 'other3.png'))

# 4. Костяные врата (кости из atlas.png)
fr = Image.new('RGBA', (W, H), (0, 0, 0, 0))
paste_fit(fr, rib, -4, 62, 52, 122, crop_alpha=True)
paste_fit(fr, rib, 80, 62, 52, 122, crop_alpha=True, flip=True)
paste_fit(fr, skull, 38, 22, 52, 42, crop_alpha=True)
# скрещённые длинные кости над проёмом
paste_fit(fr, bone, 18, 46, 42, 32, crop_alpha=True)
paste_fit(fr, bone, 68, 46, 42, 32, crop_alpha=True, flip=True)
fr.save(os.path.join(OUT, 'other4.png'))

# 5. Лесные врата (деревья tree_00/tree_03 + сухие ветви tree_07)
fr = Image.new('RGBA', (W, H), (0, 0, 0, 0))
paste_fit(fr, tree_bare, -10, 16, 58, 168, crop_alpha=True)
paste_fit(fr, tree_bare, 80, 16, 58, 168, crop_alpha=True, flip=True)
paste_fit(fr, tree_a, -18, 44, 72, 140, crop_alpha=True)
paste_fit(fr, tree_b, 74, 44, 72, 140, crop_alpha=True, flip=True)
# листва сверху
paste_fit(fr, tree_a, 22, 6, 84, 58, crop_alpha=True)
fr.save(os.path.join(OUT, 'other5.png'))

print('other gates saved')
